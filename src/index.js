import { createBot } from './bot.js';
import { getPool, closePool } from './database/connection.js';
import { ensureToolsSeeded } from './database/repositories/toolsRepository.js';
import { logger } from './utils/logger.js';
import { settings } from './config/settings.js';

async function main() {
  logger.info('Starting Toolbox Bot...', {
    env: settings.nodeEnv,
    admins: settings.adminIds.length,
  });

  // Verify DB connection
  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    logger.info('Database connected');
  } catch (err) {
    logger.error('Database connection failed', { error: err.message });
    logger.error('Run migrations first: npm run migrate');
    process.exit(1);
  }

  // Seed tools
  try {
    await ensureToolsSeeded();
    logger.info('Tools seeded');
  } catch (err) {
    logger.warn('Tool seeding failed (migrations may be needed)', { error: err.message });
  }

  const bot = createBot();

  // Graceful shutdown
  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down...`);
    try {
      await bot.stop();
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
    logger.error('Uncaught exception', { error: err.message, stack: err.stack });
    process.exit(1);
  });

  // Start long polling
  await bot.start({
    onStart: (info) => {
      logger.info(`Bot @${info.username} started`);
    },
  });
}

main().catch((err) => {
  logger.error('Fatal error', { error: err.message, stack: err.stack });
  process.exit(1);
});
