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
        callback_data: 'b64:mode:encode',
        style: active === 'encode' ? 'primary' : undefined,
      },
      {
        text: isFa ? '🔓 رمزگشایی' : '🔓 Decode',
        callback_data: 'b64:mode:decode',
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
    { text: isFa ? '✏️ متن جدید' : '✏️ New text', callback_data: 'b64:new' },
    { text: isFa ? '⬅️ بازگشت' : '⬅️ Back', callback_data: 'menu:developer' },
  ]);
  return new InlineKeyboard(rows);
}

function buildPrompt(lang) {
  return lang === 'fa'
    ? '<b>🔒 Base64</b>\n\nمتن را بفرست، بعد Encode یا Decode را انتخاب کن.'
    : '<b>🔒 Base64</b>\n\nSend text, then choose Encode or Decode.';
}

function buildChoose(text, lang) {
  const p = escapeHtml(previewText(text));
  return lang === 'fa'
    ? `<b>🔒 Base64</b>\n\n<b>متن:</b>\n<code>${p}</code>\n\nعملیات را انتخاب کن:`
    : `<b>🔒 Base64</b>\n\n<b>Text:</b>\n<code>${p}</code>\n\nChoose an action:`;
}

function buildResult(mode, result, text, lang) {
  const p = escapeHtml(previewText(text));
  const title =
    mode === 'encode'
      ? lang === 'fa'
        ? 'رمزگذاری Base64'
        : 'Base64 Encode'
      : lang === 'fa'
        ? 'رمزگشایی Base64'
        : 'Base64 Decode';
  return lang === 'fa'
    ? `<b>🔒 ${title}</b>\n\n<b>ورودی:</b>\n<code>${p}</code>\n\n<b>نتیجه:</b>\n<code>${escapeHtml(result)}</code>`
    : `<b>🔒 ${title}</b>\n\n<b>Input:</b>\n<code>${p}</code>\n\n<b>Result:</b>\n<code>${escapeHtml(result)}</code>`;
}

export async function openBase64Tool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingBase64 = true;
  ctx.session.base64Text = null;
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

export function registerBase64Tool(bot) {
  bot.callbackQuery('b64:new', async (ctx) => {
    await openBase64Tool(ctx);
  });

  bot.callbackQuery(/^b64:mode:(encode|decode)$/, async (ctx) => {
    const lang = ctx.lang || 'fa';
    const text = ctx.session?.base64Text;
    if (!text) {
      await openBase64Tool(ctx);
      return;
    }
    const mode = ctx.match[1];
    let result;
    try {
      if (mode === 'encode') {
        result = Buffer.from(text, 'utf8').toString('base64');
      } else {
        result = Buffer.from(text, 'base64').toString('utf8');
      }
    } catch {
      await ctx
        .answerCallbackQuery({
          text: lang === 'fa' ? 'Base64 نامعتبر است' : 'Invalid Base64',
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
    if (!ctx.session?.pendingBase64) return next();
    if (ctx.session.pendingPwLength || ctx.session.pendingHash || ctx.session.pendingCase) {
      return next();
    }
    const lang = ctx.lang || 'fa';
    const text = ctx.message.text || '';
    if (!text.trim()) {
      await ctx.reply(lang === 'fa' ? '❌ متن خالی است.' : '❌ Text is empty.').catch(() => {});
      return;
    }
    if (text.length > 10000) {
      await ctx.reply(lang === 'fa' ? '❌ متن خیلی طولانی است.' : '❌ Text is too long.').catch(() => {});
      return;
    }
    ctx.session.base64Text = text;
    ctx.session.pendingBase64 = false;
    await ctx
      .reply(buildChoose(text, lang), {
        parse_mode: 'HTML',
        reply_markup: modeKeyboard(lang, null, null),
      })
      .catch(() => {});
  });
}
