import { mainMenuKeyboard, categoryKeyboard } from '../utils/keyboard.js';
import { getLocalizedTools } from '../core/registry.js';
import { settings } from '../config/settings.js';

export function registerMenus(bot) {
  bot.callbackQuery('menu:main', async (ctx) => {
    const t = ctx.t;
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(t('start.welcome'), {
      parse_mode: 'HTML',
      reply_markup: mainMenuKeyboard(t),
    });
  });

  const categories = ['security', 'developer', 'text', 'generators', 'utility'];

  for (const cat of categories) {
    bot.callbackQuery(`menu:${cat}`, async (ctx) => {
      const t = ctx.t;
      await ctx.answerCallbackQuery();
      const tools = getLocalizedTools(cat, ctx.lang);
      await ctx.editMessageText(t(`categories.${cat}`), {
        parse_mode: 'HTML',
        reply_markup: categoryKeyboard(tools, cat, t, 0, settings.paginationSize),
      });
    });

    bot.callbackQuery(new RegExp(`^cat:${cat}:(\\d+)$`), async (ctx) => {
      const t = ctx.t;
      const page = Number(ctx.match[1]);
      await ctx.answerCallbackQuery();
      const tools = getLocalizedTools(cat, ctx.lang);
      await ctx.editMessageText(t(`categories.${cat}`), {
        parse_mode: 'HTML',
        reply_markup: categoryKeyboard(tools, cat, t, page, settings.paginationSize),
      });
    });
  }
}
