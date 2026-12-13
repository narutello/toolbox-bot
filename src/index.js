import { createBot } from './bot.js';
import { createReactorBot } from './reactorBot.js';
import { getPool, closePool } from './database/connection.js';
import { migrate } from './database/migrate.js';
import { ensureToolsSeeded } from './database/repositories/toolsRepository.js';
import { logger } from './utils/logger.js';
import { settings } from './config/settings.js';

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

/**
 * Validate token with getMe, then start long-polling.
 * Logs clear success/failure so a missing reactor is easy to debug.
 */
async function startReactor(r) {
  const { bot, label, tokenHint } = r;
  logger.info(`Starting ${label}…`, { token: tokenHint });

  try {
    const me = await bot.api.getMe();
    logger.info(`${label} token OK`, {
      username: me.username ? `@${me.username}` : null,
      id: me.id,
      token: tokenHint,
    });
  } catch (err) {
    logger.error(`${label} token invalid or unreachable`, {
      token: tokenHint,
      error: errDetail(err),
    });
    return; // do not start polling
  }

  try {
    await bot.start({
      onStart: (info) => {
        logger.info(`${label} @${info.username} is online (react-only)`, {
          token: tokenHint,
        });
      },
    });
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

  // Main bot + reactors in parallel; one bad reactor must not block others.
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
    ...reactors.map((r) => startReactor(r)),
  ];

  await Promise.all(runners);
}

main().catch((err) => {
  logger.error('Fatal error', { error: err.message });
  process.exit(1);
});
