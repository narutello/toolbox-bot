import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

const LOREM =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.';

function buildKeyboardWithCopy(count, lang, result) {
  const isFa = lang === 'fa';
  const rows = [
    [1, 2, 3, 5].map((n) => ({
      text: `${count === n ? '\u2022 ' : ''}${n}`,
      callback_data: `lorem:n:${n}`,
      style: count === n ? 'primary' : undefined,
    })),
  ];
  rows.push([
    {
      text: isFa ? '\ud83d\udcc4 \u0633\u0627\u062e\u062a' : '\ud83d\udcc4 Generate',
      callback_data: 'lorem:generate',
      style: 'primary',
    },
  ]);
  if (result) {
    rows.push([
      {
        text: isFa ? '\ud83d\udccb \u06a9\u067e\u06cc' : '\ud83d\udccb Copy',
        copy_text: { text: result.slice(0, 256) },
        style: 'success',
      },
    ]);
  }
  rows.push([
    {
      text: isFa ? '\u2b05\ufe0f \u0628\u0627\u0632\u06af\u0634\u062a' : '\u2b05\ufe0f Back',
      callback_data: 'menu:generators',
    },
  ]);
  return new InlineKeyboard(rows);
}

function buildMessage(count, result, lang = 'fa') {
  const isFa = lang === 'fa';
  if (result) {
    const header = isFa
      ? `<b>\ud83d\udcc4 \u0644\u0648\u0631\u0645 \u0627\u06cc\u067e\u0633\u0648\u0645</b> (${count} \u067e\u0627\u0631\u0627\u06af\u0631\u0627\u0641)\n\n`
      : `<b>\ud83d\udcc4 Lorem Ipsum</b> (${count} paragraphs)\n\n`;
    let body = result;
    if (body.length > 3500) body = body.slice(0, 3500) + '\u2026';
    return header + `<code>${escapeHtml(body)}</code>`;
  }
  return isFa
    ? `<b>\ud83d\udcc4 \u0644\u0648\u0631\u0645 \u0627\u06cc\u067e\u0633\u0648\u0645</b>\n\n\u062a\u0639\u062f\u0627\u062f \u067e\u0627\u0631\u0627\u06af\u0631\u0627\u0641: <b>${count}</b>\n\u062f\u06a9\u0645\u0647 <b>\u0633\u0627\u062e\u062a</b> \u0631\u0627 \u0628\u0632\u0646.`
    : `<b>\ud83d\udcc4 Lorem Ipsum</b>\n\nParagraphs: <b>${count}</b>\nPress <b>Generate</b>.`;
}

async function safeEdit(ctx, text, kb) {
  try {
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
  } catch {
    try {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb });
    } catch {
      // ignore
    }
  }
}

export async function openLoremTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  if (!ctx.session.loremCount) ctx.session.loremCount = 1;
  const count = ctx.session.loremCount;
  const result = ctx.session.lastLorem || null;
  const text = buildMessage(count, result, lang);
  const kb = buildKeyboardWithCopy(count, lang, result);
  if (ctx.callbackQuery) {
    await safeEdit(ctx, text, kb);
  } else {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export function registerLoremTool(bot) {
  bot.callbackQuery(/^lorem:n:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const n = Math.min(10, Math.max(1, Number(ctx.match[1])));
    ctx.session.loremCount = n;
    const lang = ctx.lang || 'fa';
    const result = ctx.session.lastLorem || null;
    await safeEdit(ctx, buildMessage(n, result, lang), buildKeyboardWithCopy(n, lang, result));
  });

  bot.callbackQuery('lorem:generate', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const lang = ctx.lang || 'fa';
    const count = Math.min(10, Math.max(1, ctx.session.loremCount || 1));
    const result = Array.from({ length: count }, () => LOREM).join('\n\n');
    ctx.session.lastLorem = result;
    await safeEdit(ctx, buildMessage(count, result, lang), buildKeyboardWithCopy(count, lang, result));
  });
}
