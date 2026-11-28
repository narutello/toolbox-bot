import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

const LOREM =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.';

function buildKeyboard(count, lang = 'fa', text = null) {
  const isFa = lang === 'fa';
  const rows = [];
  rows.push(
    [1, 2, 3, 5].map((n) => ({
      text: `${count === n ? '• ' : ''}${isFa ? `${n} پاراگراف` : `${n} para`}`,
      callback_data: `lorem:n:${n}`,
      style: count === n ? 'primary' : undefined,
    }))
  );
  rows.push([
    {
      text: isFa ? '📄 ساخت' : '📄 Generate',
      callback_data: 'lorem:generate',
      style: 'primary',
    },
  ]);
  if (text) {
    rows.push([
      {
        text: isFa ? '📋 کپی' : '📋 Copy',
        copy_text: { text },
        style: 'success',
      },
    ]);
  }
  rows.push([
    {
      text: isFa ? '⬅️ بازگشت' : '⬅️ Back',
      callback_data: 'menu:generators',
    },
  ]);
  return new InlineKeyboard(rows);
}

function buildMessage(count, result, lang = 'fa') {
  const isFa = lang === 'fa';
  if (result) {
    return (
      (isFa
        ? `<b>📄 لورم ایپسوم</b> (${count} پاراگراف)\n\n`
        : `<b>📄 Lorem Ipsum</b> (${count} paragraphs)\n\n`) + escapeHtml(result)
    );
  }
  return isFa
    ? `<b>📄 لورم ایپسوم</b>\n\nتعداد پاراگراف: <b>${count}</b>\nدکمه ساخت را بزن.`
    : `<b>📄 Lorem Ipsum</b>\n\nParagraphs: <b>${count}</b>\nPress Generate.`;
}

export async function openLoremTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  if (!ctx.session.loremCount) ctx.session.loremCount = 1;
  const count = ctx.session.loremCount;
  const result = ctx.session.lastLorem || null;
  const text = buildMessage(count, result, lang);
  const kb = buildKeyboard(count, lang, result);
  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  } else {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export function registerLoremTool(bot) {
  bot.callbackQuery(/^lorem:n:(\d+)$/, async (ctx) => {
    const n = Math.min(10, Math.max(1, Number(ctx.match[1])));
    ctx.session.loremCount = n;
    const lang = ctx.lang || 'fa';
    const result = ctx.session.lastLorem || null;
    await ctx
      .editMessageText(buildMessage(n, result, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(n, lang, result),
      })
      .catch(() => {});
  });

  bot.callbackQuery('lorem:generate', async (ctx) => {
    const lang = ctx.lang || 'fa';
    const count = Math.min(10, Math.max(1, ctx.session.loremCount || 1));
    const result = Array.from({ length: count }, () => LOREM).join('\n\n');
    ctx.session.lastLorem = result;
    await ctx
      .editMessageText(buildMessage(count, result, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(count, lang, result),
      })
      .catch(() => {});
  });
}
