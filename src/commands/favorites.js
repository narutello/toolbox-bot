import { listFavorites, addFavorite, removeFavorite, isFavorite } from '../database/repositories/favoritesRepository.js';
import { getLocalizedTool } from '../core/registry.js';
import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

export function registerFavorites(bot) {
  bot.callbackQuery('menu:favorites', async (ctx) => {
    const t = ctx.t;
    await ctx.answerCallbackQuery();
    const favs = await listFavorites(ctx.dbUser.id);
    if (favs.length === 0) {
      await ctx.editMessageText(t('tool.no_favorites'), {
        reply_markup: new InlineKeyboard().text(t('common.back'), 'menu:main'),
      });
      return;
    }
    const kb = new InlineKeyboard();
    for (const id of favs) {
      const tool = getLocalizedTool(id, ctx.lang);
      if (tool) {
        kb.text(tool.name, `tool:${id}`).row();
      }
    }
    kb.text(t('common.back'), 'menu:main');
    await ctx.editMessageText(`⭐ <b>${t('menu.favorites')}</b>`, {
      parse_mode: 'HTML',
      reply_markup: kb,
    });
  });

  bot.callbackQuery(/^fav:(.+)$/, async (ctx) => {
    const toolId = ctx.match[1];
    const t = ctx.t;
    await ctx.answerCallbackQuery();
    const currently = await isFavorite(ctx.dbUser.id, toolId);
    if (currently) {
      await removeFavorite(ctx.dbUser.id, toolId);
      await ctx.reply(t('tool.unfavorited'));
    } else {
      await addFavorite(ctx.dbUser.id, toolId);
      await ctx.reply(t('tool.favorited'));
    }
  });
}
