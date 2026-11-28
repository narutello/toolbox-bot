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
        text: isFa ? '✨ فرمت' : '✨ Format',
        callback_data: 'json:mode:format',
        style: active === 'format' ? 'primary' : undefined,
      },
      {
        text: isFa ? '✅ اعتبارسنجی' : '✅ Validate',
        callback_data: 'json:mode:validate',
        style: active === 'validate' ? 'primary' : undefined,
      },
    ],
    [
      {
        text: isFa ? '📦 فشرده‌سازی' : '📦 Minify',
        callback_data: 'json:mode:minify',
        style: active === 'minify' ? 'primary' : undefined,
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
    { text: isFa ? '✏️ JSON جدید' : '✏️ New JSON', callback_data: 'json:new' },
    { text: isFa ? '⬅️ بازگشت' : '⬅️ Back', callback_data: 'menu:developer' },
  ]);
  return new InlineKeyboard(rows);
}

function buildPrompt(lang) {
  return lang === 'fa'
    ? '<b>📄 ابزار JSON</b>\n\nمتن JSON را بفرست، بعد فرمت / اعتبارسنجی / فشرده‌سازی را انتخاب کن.'
    : '<b>📄 JSON Tools</b>\n\nSend JSON text, then choose Format / Validate / Minify.';
}

function buildChoose(text, lang) {
  const p = escapeHtml(previewText(text));
  return lang === 'fa'
    ? `<b>📄 JSON</b>\n\n<b>ورودی:</b>\n<code>${p}</code>\n\nعملیات را انتخاب کن:`
    : `<b>📄 JSON</b>\n\n<b>Input:</b>\n<code>${p}</code>\n\nChoose an action:`;
}

export async function openJsonTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingJson = true;
  ctx.session.jsonText = null;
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

export function registerJsonTool(bot) {
  bot.callbackQuery('json:new', async (ctx) => {
    await openJsonTool(ctx);
  });

  bot.callbackQuery(/^json:mode:(format|validate|minify)$/, async (ctx) => {
    const lang = ctx.lang || 'fa';
    const text = ctx.session?.jsonText;
    if (!text) {
      await openJsonTool(ctx);
      return;
    }
    const mode = ctx.match[1];
    let body;
    let copyPayload = null;

    try {
      const obj = JSON.parse(text);
      if (mode === 'format') {
        const pretty = JSON.stringify(obj, null, 2);
        copyPayload = pretty;
        body =
          lang === 'fa'
            ? `<b>✨ JSON فرمت‌شده</b>\n\n<pre>${escapeHtml(pretty)}</pre>`
            : `<b>✨ JSON Formatted</b>\n\n<pre>${escapeHtml(pretty)}</pre>`;
      } else if (mode === 'minify') {
        const min = JSON.stringify(obj);
        copyPayload = min;
        body =
          lang === 'fa'
            ? `<b>📦 JSON فشرده</b>\n\n<code>${escapeHtml(min)}</code>`
            : `<b>📦 JSON Minified</b>\n\n<code>${escapeHtml(min)}</code>`;
      } else {
        body = lang === 'fa' ? '✅ <b>JSON معتبر است</b>' : '✅ <b>Valid JSON</b>';
      }
    } catch (err) {
      if (mode === 'validate') {
        body =
          lang === 'fa'
            ? `❌ <b>JSON نامعتبر</b>\n\n${escapeHtml(err.message)}`
            : `❌ <b>Invalid JSON</b>\n\n${escapeHtml(err.message)}`;
      } else {
        await ctx
          .answerCallbackQuery({
            text: lang === 'fa' ? 'JSON نامعتبر است' : 'Invalid JSON',
            show_alert: true,
          })
          .catch(() => {});
        return;
      }
    }

    await ctx
      .editMessageText(body, {
        parse_mode: 'HTML',
        reply_markup: modeKeyboard(lang, copyPayload, mode),
      })
      .catch(async () => {
        await ctx
          .reply(body, {
            parse_mode: 'HTML',
            reply_markup: modeKeyboard(lang, copyPayload, mode),
          })
          .catch(() => {});
      });
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingJson) return next();
    if (
      ctx.session.pendingPwLength ||
      ctx.session.pendingHash ||
      ctx.session.pendingCase ||
      ctx.session.pendingBase64 ||
      ctx.session.pendingUrl
    ) {
      return next();
    }
    const lang = ctx.lang || 'fa';
    const text = ctx.message.text || '';
    if (!text.trim()) {
      await ctx.reply(lang === 'fa' ? '❌ متن خالی است.' : '❌ Text is empty.').catch(() => {});
      return;
    }
    ctx.session.jsonText = text;
    ctx.session.pendingJson = false;
    await ctx
      .reply(buildChoose(text, lang), {
        parse_mode: 'HTML',
        reply_markup: modeKeyboard(lang, null, null),
      })
      .catch(() => {});
  });
}
