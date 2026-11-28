import { Bot, session } from 'grammy';
import { settings } from './config/settings.js';
import { logger } from './utils/logger.js';
import { userMiddleware } from './middleware/user.js';
import { rateLimitMiddleware } from './middleware/rateLimit.js';
import { isMaintenanceMode } from './database/repositories/settingsRepository.js';
import { getTranslator } from './locales/index.js';
import './tools/index.js'; // register tools

import { registerStart } from './commands/start.js';
import { registerHelp } from './commands/help.js';
import { registerMenus } from './commands/menus.js';
import { registerTools } from './commands/tools.js';
import { registerFavorites } from './commands/favorites.js';
import { registerHistory } from './commands/history.js';
import { registerSettings } from './commands/settings.js';
import { registerAdmin } from './admin/index.js';

export function createBot() {
  const bot = new Bot(settings.botToken);

  // Session for conversation state (pending tool input)
  bot.use(
    session({
      initial: () => ({
        pendingTool: null,
      }),
    })
  );

  // Global error handler – ignore expired callback queries
  bot.catch((err) => {
    const msg = err.error?.message || String(err.error);
    if (msg.includes('query is too old') || msg.includes('query ID is invalid')) {
      return; // normal on slow hosts, ignore
    }
    const ctx = err.ctx;
    logger.error('Bot error', {
      error: msg,
      update: ctx?.update?.update_id,
    });
    try {
      const t = ctx?.t || getTranslator('fa');
      ctx?.reply(t('common.error')).catch(() => {});
    } catch {
      // ignore
    }
  });

  // Maintenance check (cached in settingsRepository)
  bot.use(async (ctx, next) => {
    try {
      const maintenance = await isMaintenanceMode();
      if (maintenance) {
        const fromId = ctx.from?.id;
        const isAdminUser = settings.adminIds.includes(fromId);
        if (!isAdminUser) {
          const t = getTranslator('fa');
          await ctx.reply(t('common.maintenance')).catch(() => {});
          return;
        }
      }
    } catch {
      // if DB down, continue
    }
    return next();
  });

  bot.use(userMiddleware);
  bot.use(rateLimitMiddleware('general'));

  // Register handlers
  registerStart(bot);
  registerHelp(bot);
  registerMenus(bot);
  registerTools(bot);
  registerFavorites(bot);
  registerHistory(bot);
  registerSettings(bot);
  registerAdmin(bot);

  return bot;
}

export default createBot;
