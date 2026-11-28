import { createBot } from './bot.js';
import { getPool, closePool } from './database/connection.js';
import { migrate } from './database/migrate.js';
import { ensureToolsSeeded } from './database/repositories/toolsRepository.js';
import { logger } from './utils/logger.js';
import { settings } from './config/settings.js';

async function main() {
  logger.info('در حال راه‌اندازی Toolbox Bot...', {
    env: settings.nodeEnv,
    admins: settings.adminIds.length,
  });

  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    logger.info('اتصال به دیتابیس برقرار شد');
  } catch (err) {
    logger.error('اتصال به دیتابیس برقرار نشد', { error: err.message });
    process.exit(1);
  }

  try {
    await migrate();
    logger.info('مایگریشن‌ها بررسی شدند');
  } catch (err) {
    logger.error('خطا در مایگریشن', { error: err.message });
    process.exit(1);
  }

  try {
    await ensureToolsSeeded();
    logger.info('ابزارها ثبت شدند');
  } catch (err) {
    logger.warn('ثبت ابزارها کامل نشد', { error: err.message });
  }

  const bot = createBot();

  const shutdown = async (signal) => {
    logger.info(`خاموش شدن ربات (${signal})...`);
    try {
      await bot.stop();
      await closePool();
    } catch (err) {
      logger.error('خطا هنگام خاموش شدن', { error: err.message });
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
      logger.info(`ربات @${info.username} آنلاین شد 🚀`);
    },
  });
}

main().catch((err) => {
  logger.error('خطای بحرانی', { error: err.message });
  process.exit(1);
});
