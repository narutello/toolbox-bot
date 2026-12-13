import { createBot } from './bot.js';
import { createReactorBot } from './reactorBot.js';
import { getPool, closePool } from './database/connection.js';
import { migrate } from './database/migrate.js';
import { ensureToolsSeeded } from './database/repositories/toolsRepository.js';
import { logger } from './utils/logger.js';
import { settings } from './config/settings.js';

const GET_ME_TIMEOUT_MS = 12_000;
const START_STAGGER_MS = 400;

function maskToken(token) {
  const t = String(token || '');
  if (t.length < 12) return '***';
  const idPart = t.split(':')[0] || '';
  return `${idPart}:…${t.slice(-4)}`;
}

function errDetail(err) {
  if (!err) return 'unknown';
  const parts = [err.message || String(err)];
  if (err.error_code) parts.push(`code=${err.error_code}`);
  if (err.description) parts.push(err.description);
  if (err.error?.message) parts.push(err.error.message);
  if (err.error?.description) parts.push(err.error.description);
  return parts.filter(Boolean).join(' | ');
}

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Validate token with getMe (timed), then start long-polling.
 */
async function startReactor(r, index) {
  const { bot, label, tokenHint } = r;

  // Small stagger so parallel getMe/start do not pile up on the API
  if (index > 0) await sleep(index * START_STAGGER_MS);

  logger.info(`Starting ${label}…`, { token: tokenHint });

  try {
    const me = await withTimeout(bot.api.getMe(), GET_ME_TIMEOUT_MS, `${label} getMe`);
    logger.info(`${label} token OK`, {
      username: me.username ? `@${me.username}` : null,
      id: me.id,
      token: tokenHint,
    });
  } catch (err) {
    logger.error(`${label} token invalid, unreachable, or timed out`, {
      token: tokenHint,
      error: errDetail(err),
    });
    return; // do not start polling
  }

  try {
    // bot.start() only resolves when the bot stops — that is expected.
    await bot.start({
      onStart: (info) => {
        logger.info(`${label} @${info.username} is online (react-only)`, {
          token: tokenHint,
        });
      },
    });
    // If we ever get here, polling ended
    logger.warn(`${label} polling stopped`);
  } catch (err) {
    logger.error(`${label} failed to start polling`, {
      token: tokenHint,
      error: errDetail(err),
    });
  }
}

async function main() {
  logger.info('Starting Toolbox Bot...', {
    env: settings.nodeEnv,
    admins: settings.adminIds.length,
    reactors: settings.reactorTokens.length,
  });

  if (settings.reactorTokens.length) {
    logger.info('Reactor tokens loaded', {
      count: settings.reactorTokens.length,
      tokens: settings.reactorTokens.map((t, i) => `reactor#${i + 1}=${maskToken(t)}`).join(', '),
    });
  }

  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    logger.info('Database connected');
  } catch (err) {
    logger.error('Database connection failed', { error: err.message });
    process.exit(1);
  }

  try {
    await migrate();
    logger.info('Migrations checked');
  } catch (err) {
    logger.error('Migration failed', { error: err.message });
    process.exit(1);
  }

  try {
    await ensureToolsSeeded();
    logger.info('Tools seeded');
  } catch (err) {
    logger.warn('Tool seeding incomplete', { error: err.message });
  }

  const mainBot = createBot();
  /** @type {{ bot: import('grammy').Bot, label: string, tokenHint: string }[]} */
  const reactors = settings.reactorTokens.map((token, index) => {
    const created = createReactorBot(token, {
      index,
      staggerMs: settings.channelReactStaggerMs,
    });
    return { ...created, tokenHint: maskToken(token) };
  });

  const shutdown = async (signal) => {
    logger.info(`Shutting down (${signal})...`);
    try {
      await Promise.allSettled([
        mainBot.stop(),
        ...reactors.map((r) => r.bot.stop()),
      ]);
      await closePool();
    } catch (err) {
      logger.error('Shutdown error', { error: err.message });
    }
    process.exit(0);
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { reason: String(reason) });
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err.message });
    process.exit(1);
  });

  if (reactors.length) {
    logger.info(`Starting ${reactors.length} reactor bot(s) alongside main...`);
  }

  const runners = [
    mainBot
      .start({
        onStart: (info) => {
          logger.info(`Main bot @${info.username} is online`);
        },
      })
      .catch((err) => {
        logger.error('Main bot failed to start', { error: errDetail(err) });
        process.exit(1);
      }),
    ...reactors.map((r, i) => startReactor(r, i)),
  ];

  await Promise.all(runners);
}

main().catch((err) => {
  logger.error('Fatal error', { error: err.message });
  process.exit(1);
});
