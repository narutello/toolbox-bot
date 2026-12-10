import { createBot } from './bot.js';
import { createReactorBot } from './reactorBot.js';
import { getPool, closePool } from './database/connection.js';
import { migrate } from './database/migrate.js';
import { ensureToolsSeeded } from './database/repositories/toolsRepository.js';
import { logger } from './utils/logger.js';
import { settings } from './config/settings.js';

async function main() {
  logger.info('Starting Toolbox Bot...', {
    env: settings.nodeEnv,
    admins: settings.adminIds.length,
    reactors: settings.reactorTokens.length,
  });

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
  /** @type {{ bot: import('grammy').Bot, label: string }[]} */
  const reactors = settings.reactorTokens.map((token, index) =>
    createReactorBot(token, {
      index,
      staggerMs: settings.channelReactStaggerMs,
    })
  );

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

  // bot.start() runs long-polling and only resolves when the bot stops.
  // Start main + all reactors in parallel, otherwise reactors never come online.
  const runners = [
    mainBot.start({
      onStart: (info) => {
        logger.info(`Main bot @${info.username} is online`);
      },
    }),
    ...reactors.map((r) =>
      r.bot
        .start({
          onStart: (info) => {
            logger.info(`${r.label} @${info.username} is online (react-only)`);
          },
        })
        .catch((err) => {
          logger.error(`Failed to start ${r.label}`, { error: err.message });
        })
    ),
  ];

  if (reactors.length) {
    logger.info(`Starting ${reactors.length} reactor bot(s) alongside main...`);
  }

  await Promise.all(runners);
}

main().catch((err) => {
  logger.error('Fatal error', { error: err.message });
  process.exit(1);
});
