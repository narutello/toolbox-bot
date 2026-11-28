import { getUserHistory } from '../database/repositories/historyRepository.js';
import { getLocalizedTool } from '../core/registry.js';
import { InlineKeyboard } from 'grammy';
import { settings } from '../config/settings.js';
import { escapeHtml } from '../utils/keyboard.js';

export function registerHistory(bot) {
  bot.callbackQuery('menu:history', async (ctx) => {
    await showHistory(ctx, 0);
  });

  bot.callbackQuery(/^history:(\d+)$/, async (ctx) => {
    const page = Number(ctx.match[1]);
    await showHistory(ctx, page);
  });
}

async function showHistory(ctx, page) {
  const t = ctx.t;
  await ctx.answerCallbackQuery();
  const limit = settings.paginationSize;
  const offset = page * limit;
  const rows = await getUserHistory(ctx.dbUser.id, limit, offset);

  if (rows.length === 0 && page === 0) {
    await ctx.editMessageText(t('history.empty'), {
      reply_markup: new InlineKeyboard().text(t('common.back'), 'menu:main'),
    });
    return;
  }

  const lines = rows.map((r) => {
    const tool = getLocalizedTool(r.tool_id, ctx.lang);
    const name = tool ? tool.name : r.tool_id;
    const status = r.status === 'success' ? t('history.success') : t('history.failed');
    const date = new Date(r.created_at).toLocaleString(ctx.lang === 'fa' ? 'fa-IR' : 'en-US');
    return `• ${escapeHtml(name)} — ${status} — ${date}`;
  });

  const kb = new InlineKeyboard();
  if (page > 0) kb.text('◀️', `history:${page - 1}`);
  if (rows.length === limit) kb.text('▶️', `history:${page + 1}`);
  if (page > 0 || rows.length === limit) kb.row();
  kb.text(t('common.back'), 'menu:main');

  await ctx.editMessageText(`<b>${t('history.title')}</b>\n\n${lines.join('\n')}`, {
    parse_mode: 'HTML',
    reply_markup: kb,
  });
}
