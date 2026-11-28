import { createBot } from './bot.js';
import { getPool, closePool } from './database/connection.js';
import { migrate } from './database/migrate.js';
import { ensureToolsSeeded } from './database/repositories/toolsRepository.js';
import { logger } from './utils/logger.js';
import { settings } from './config/settings.js';

async function main() {
  logger.info('Starting Toolbox Bot...', {
    env: settings.nodeEnv,
    admins: settings.adminIds.length,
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

  const bot = createBot();

  const shutdown = async (signal) => {
    logger.info(`Shutting down (${signal})...`);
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
    logger.error('Uncaught exception', { error: err.message });
    process.exit(1);
  });

  await bot.start({
    onStart: (info) => {
      logger.info(`Bot @${info.username} is online`);
    },
  });
}

main().catch((err) => {
  logger.error('Fatal error', { error: err.message });
  process.exit(1);
});
