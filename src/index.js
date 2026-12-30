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

function section(title) {
  logger.info(`── ${title} ${'─'.repeat(Math.max(0, 40 - title.length))}`);
}

function padLabel(label, width = 12) {
  return String(label).padEnd(width);
}

/**
 * Shared startup status board — one place to read online / failed counts.
 */
function createStartupBoard(reactorCount) {
  const state = {
    main: { status: 'STARTING', username: null, error: null },
    reactors: Array.from({ length: reactorCount }, (_, i) => ({
      label: `reactor#${i + 1}`,
      status: 'PENDING',
      username: null,
      error: null,
    })),
    reactorOnline: 0,
    reactorFailed: 0,
    reactorDone: 0,
    summaryPrinted: false,
  };

  function reactorLine(r) {
    const name = r.username ? `@${r.username}` : '—';
    if (r.status === 'ONLINE') return `${padLabel(r.label)} ${name.padEnd(18)} ONLINE`;
    if (r.status === 'FAILED') return `${padLabel(r.label)} ${name.padEnd(18)} FAILED`;
    if (r.status === 'STARTING') return `${padLabel(r.label)} ${name.padEnd(18)} STARTING`;
    return `${padLabel(r.label)} ${'—'.padEnd(18)} PENDING`;
  }

  function logReactorProgress() {
    logger.info(
      `Reactors online: ${state.reactorOnline}/${reactorCount}  ·  failed: ${state.reactorFailed}  ·  pending: ${reactorCount - state.reactorDone}`
    );
  }

  function trySummary() {
    if (state.summaryPrinted) return;
    const mainReady = state.main.status === 'ONLINE' || state.main.status === 'FAILED';
    if (!mainReady) return;
    if (state.reactorDone < reactorCount) return;

    state.summaryPrinted = true;
    const mainOk = state.main.status === 'ONLINE' ? 1 : 0;
    const totalOk = mainOk + state.reactorOnline;
    const total = 1 + reactorCount;

    section('Startup summary');
    logger.info(`Main bot:      ${mainOk}/1`);
    logger.info(`Reactor bots:  ${state.reactorOnline}/${reactorCount}`);
    logger.info(`Total bots:    ${totalOk}/${total}`);

    if (state.main.status === 'ONLINE') {
      logger.info(`${padLabel('main')} @${state.main.username || '—'}`.padEnd(32) + ' ONLINE');
    } else {
      logger.error(`${padLabel('main')} ${'—'.padEnd(18)} FAILED`);
    }

    for (const r of state.reactors) {
      if (r.status === 'ONLINE') logger.info(reactorLine(r));
      else if (r.status === 'FAILED') logger.error(reactorLine(r));
      else logger.warn(reactorLine(r));
    }

    if (state.reactorFailed > 0) {
      logger.warn(`${state.reactorFailed} reactor(s) failed — see error lines above`);
    }
  }

  return {
    setMainStarting() {
      state.main.status = 'STARTING';
    },
    setMainOnline(username) {
      state.main.status = 'ONLINE';
      state.main.username = username || null;
      logger.info(`${padLabel('main')} @${username || '—'}`.padEnd(32) + ' ONLINE');
      trySummary();
    },
    setMainFailed(error) {
      state.main.status = 'FAILED';
      state.main.error = error;
      logger.error(`${padLabel('main')} ${'—'.padEnd(18)} FAILED`);
      logger.error('Main bot error detail', { error });
      trySummary();
    },
    setReactorStarting(index) {
      const r = state.reactors[index];
      if (!r) return;
      r.status = 'STARTING';
      logger.info(`${padLabel(r.label)} ${'—'.padEnd(18)} STARTING`);
    },
    setReactorOnline(index, username) {
      const r = state.reactors[index];
      if (!r || r.status === 'ONLINE' || r.status === 'FAILED') return;
      r.status = 'ONLINE';
      r.username = username || null;
      state.reactorOnline += 1;
      state.reactorDone += 1;
      logger.info(`${padLabel(r.label)} @${username || '—'}`.padEnd(32) + ' ONLINE');
      logReactorProgress();
      trySummary();
    },
    setReactorFailed(index, error) {
      const r = state.reactors[index];
      if (!r || r.status === 'ONLINE' || r.status === 'FAILED') return;
      r.status = 'FAILED';
      r.error = error;
      state.reactorFailed += 1;
      state.reactorDone += 1;
      logger.error(`${padLabel(r.label)} ${'—'.padEnd(18)} FAILED`);
      logger.error(`${r.label} error detail`, { error });
      logReactorProgress();
      trySummary();
    },
  };
}

/**
 * Validate token with getMe (timed), then start long-polling.
 * Returns a never-resolving promise while polling (same as before).
 */
async function startReactor(r, index, board) {
  const { bot, label } = r;

  if (index > 0) await sleep(index * START_STAGGER_MS);

  board.setReactorStarting(index);

  let username = null;
  try {
    const me = await withTimeout(bot.api.getMe(), GET_ME_TIMEOUT_MS, `${label} getMe`);
    username = me.username || null;
  } catch (err) {
    board.setReactorFailed(index, errDetail(err));
    return;
  }

  try {
    await bot.start({
      onStart: (info) => {
        board.setReactorOnline(index, info.username || username);
      },
    });
    logger.warn(`${label} polling stopped`);
  } catch (err) {
    board.setReactorFailed(index, errDetail(err));
  }
}

async function main() {
  const reactorCount = settings.reactorTokens.length;
  const board = createStartupBoard(reactorCount);

  section('Toolbox Bot');
  logger.info(`env=${settings.nodeEnv}  ·  admins=${settings.adminIds.length}  ·  reactors=${reactorCount}`);

  section('Database');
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

  section('Main bot');
  board.setMainStarting();

  section('Reactor bots');
  if (reactorCount === 0) {
    logger.info('No reactor tokens configured');
  }

  const runners = [
    mainBot
      .start({
        onStart: (info) => {
          board.setMainOnline(info.username);
        },
      })
      .catch((err) => {
        board.setMainFailed(errDetail(err));
        process.exit(1);
      }),
    ...reactors.map((r, i) => startReactor(r, i, board)),
  ];

  await Promise.all(runners);
}

main().catch((err) => {
  logger.error('Fatal error', { error: err.message });
  process.exit(1);
});
