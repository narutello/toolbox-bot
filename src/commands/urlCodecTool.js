import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

function previewText(text, max = 80) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

function modeKeyboard(lang = 'fa', copyPayload = null, active = null) {
  const isFa = lang === 'fa';
  const rows = [
    [
      {
        text: isFa ? '🔒 رمزگذاری' : '🔒 Encode',
        callback_data: 'url:mode:encode',
        style: active === 'encode' ? 'primary' : undefined,
      },
      {
        text: isFa ? '🔓 رمزگشایی' : '🔓 Decode',
        callback_data: 'url:mode:decode',
        style: active === 'decode' ? 'primary' : undefined,
      },
    ],
  ];
  if (copyPayload) {
    rows.push([
      {
        text: isFa ? '📋 کپی نتیجه' : '📋 Copy result',
        copy_text: { text: copyPayload },
        style: 'success',
      },
    ]);
  }
  rows.push([
    { text: isFa ? '✏️ متن جدید' : '✏️ New text', callback_data: 'url:new' },
    { text: isFa ? '⬅️ بازگشت' : '⬅️ Back', callback_data: 'menu:developer' },
  ]);
  return new InlineKeyboard(rows);
}

function buildPrompt(lang) {
  return lang === 'fa'
    ? '<b>🔗 URL Encode/Decode</b>\n\nمتن یا لینک را بفرست، بعد Encode یا Decode را انتخاب کن.'
    : '<b>🔗 URL Encode/Decode</b>\n\nSend text or URL, then choose Encode or Decode.';
}

function buildChoose(text, lang) {
  const p = escapeHtml(previewText(text));
  return lang === 'fa'
    ? `<b>🔗 URL</b>\n\n<b>متن:</b>\n<code>${p}</code>\n\nعملیات را انتخاب کن:`
    : `<b>🔗 URL</b>\n\n<b>Text:</b>\n<code>${p}</code>\n\nChoose an action:`;
}

function buildResult(mode, result, text, lang) {
  const p = escapeHtml(previewText(text));
  const title =
    mode === 'encode'
      ? lang === 'fa'
        ? 'رمزگذاری URL'
        : 'URL Encode'
      : lang === 'fa'
        ? 'رمزگشایی URL'
        : 'URL Decode';
  return lang === 'fa'
    ? `<b>🔗 ${title}</b>\n\n<b>ورودی:</b>\n<code>${p}</code>\n\n<b>نتیجه:</b>\n<code>${escapeHtml(result)}</code>`
    : `<b>🔗 ${title}</b>\n\n<b>Input:</b>\n<code>${p}</code>\n\n<b>Result:</b>\n<code>${escapeHtml(result)}</code>`;
}

export async function openUrlCodecTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingUrl = true;
  ctx.session.urlText = null;
  ctx.session.pendingTool = null;
  const msg = buildPrompt(lang);
  if (ctx.callbackQuery) {
    await ctx.editMessageText(msg, { parse_mode: 'HTML' }).catch(async () => {
      await ctx.reply(msg, { parse_mode: 'HTML' }).catch(() => {});
    });
  } else {
    await ctx.reply(msg, { parse_mode: 'HTML' }).catch(() => {});
  }
}

export function registerUrlCodecTool(bot) {
  bot.callbackQuery('url:new', async (ctx) => {
    await openUrlCodecTool(ctx);
  });

  bot.callbackQuery(/^url:mode:(encode|decode)$/, async (ctx) => {
    const lang = ctx.lang || 'fa';
    const text = ctx.session?.urlText;
    if (!text) {
      await openUrlCodecTool(ctx);
      return;
    }
    const mode = ctx.match[1];
    let result;
    try {
      result = mode === 'encode' ? encodeURIComponent(text) : decodeURIComponent(text);
    } catch {
      await ctx
        .answerCallbackQuery({
          text: lang === 'fa' ? 'کدگذاری نامعتبر است' : 'Invalid encoding',
          show_alert: true,
        })
        .catch(() => {});
      return;
    }
    await ctx
      .editMessageText(buildResult(mode, result, text, lang), {
        parse_mode: 'HTML',
        reply_markup: modeKeyboard(lang, result, mode),
      })
      .catch(async () => {
        await ctx
          .reply(buildResult(mode, result, text, lang), {
            parse_mode: 'HTML',
            reply_markup: modeKeyboard(lang, result, mode),
          })
          .catch(() => {});
      });
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingUrl) return next();
    if (
      ctx.session.pendingPwLength ||
      ctx.session.pendingHash ||
      ctx.session.pendingCase ||
      ctx.session.pendingBase64
    ) {
      return next();
    }
    const lang = ctx.lang || 'fa';
    const text = ctx.message.text || '';
    if (!text.trim()) {
      await ctx.reply(lang === 'fa' ? '❌ متن خالی است.' : '❌ Text is empty.').catch(() => {});
      return;
    }
    ctx.session.urlText = text;
    ctx.session.pendingUrl = false;
    await ctx
      .reply(buildChoose(text, lang), {
        parse_mode: 'HTML',
        reply_markup: modeKeyboard(lang, null, null),
      })
      .catch(() => {});
  });
}
