import { InlineKeyboard } from 'grammy';
import { randomInt } from 'node:crypto';
import { escapeHtml } from '../utils/keyboard.js';

const DEFAULT = { length: 16, charset: 'alnum' };

const CHARSETS = {
  alnum: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  alpha: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
  num: '0123456789',
  hex: '0123456789abcdef',
};

function getOpts(session) {
  if (!session.rsOpts) session.rsOpts = { ...DEFAULT };
  return session.rsOpts;
}

function generate(opts) {
  const length = Math.min(128, Math.max(1, opts.length || 16));
  const chars = CHARSETS[opts.charset] || CHARSETS.alnum;
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[randomInt(0, chars.length)];
  }
  return result;
}

function onOff(active) {
  return active ? '• ' : '';
}

function buildKeyboard(opts, lang = 'fa', result = null) {
  const isFa = lang === 'fa';
  const rows = [];

  rows.push([
    {
      text: isFa ? '🎲 ساخت' : '🎲 Generate',
      callback_data: 'rs:generate',
      style: 'primary',
    },
  ]);

  if (result) {
    rows.push([
      {
        text: isFa ? '📋 کپی' : '📋 Copy',
        copy_text: { text: result },
        style: 'success',
      },
    ]);
  }

  const lengths = [8, 16, 32, 64];
  rows.push(
    lengths.map((n) => ({
      text: `${opts.length === n ? '• ' : ''}${n}`,
      callback_data: `rs:len:${n}`,
      style: opts.length === n ? 'primary' : undefined,
    }))
  );

  rows.push([
    {
      text: isFa ? `📏 طول سفارشی: ${opts.length}` : `📏 Custom length: ${opts.length}`,
      callback_data: 'rs:len:custom',
    },
  ]);

  const sets = [
    { id: 'alnum', fa: 'حرف+عدد', en: 'Alnum' },
    { id: 'alpha', fa: 'فقط حرف', en: 'Alpha' },
    { id: 'num', fa: 'فقط عدد', en: 'Num' },
    { id: 'hex', fa: 'هگز', en: 'Hex' },
  ];
  rows.push(
    sets.map((s) => ({
      text: `${onOff(opts.charset === s.id)}${isFa ? s.fa : s.en}`,
      callback_data: `rs:cs:${s.id}`,
      style: opts.charset === s.id ? 'primary' : undefined,
    }))
  );

  rows.push([
    {
      text: isFa ? '⬅️ بازگشت' : '⬅️ Back',
      callback_data: 'menu:generators',
    },
  ]);

  return new InlineKeyboard(rows);
}

function buildMessage(opts, result, lang = 'fa') {
  const isFa = lang === 'fa';
  const lines = [];
  lines.push(isFa ? '<b>🔤 رشته تصادفی</b>' : '<b>🔤 Random String</b>');
  lines.push('');
  if (result) {
    lines.push(isFa ? '<b>نتیجه:</b>' : '<b>Result:</b>');
    lines.push(`<code>${escapeHtml(result)}</code>`);
    lines.push('');
  }
  const csLabel =
    {
      alnum: isFa ? 'حرف+عدد' : 'alnum',
      alpha: isFa ? 'فقط حرف' : 'alpha',
      num: isFa ? 'فقط عدد' : 'num',
      hex: isFa ? 'هگز' : 'hex',
    }[opts.charset] || opts.charset;
  lines.push(
    isFa
      ? `طول: <b>${opts.length}</b> | مجموعه: <b>${csLabel}</b>`
      : `Length: <b>${opts.length}</b> | Charset: <b>${csLabel}</b>`
  );
  lines.push('');
  lines.push(
    isFa
      ? 'دکمه <b>ساخت</b> را بزن یا طول/مجموعه را عوض کن.'
      : 'Press <b>Generate</b> or change options.'
  );
  return lines.join('\n');
}

export async function openRandomStringTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  ctx.session.pendingRsLength = false;
  const opts = getOpts(ctx.session);
  const result = ctx.session.lastRandomString || null;
  const text = buildMessage(opts, result, lang);
  const kb = buildKeyboard(opts, lang, result);
  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  } else {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export function registerRandomStringTool(bot) {
  bot.callbackQuery('rs:generate', async (ctx) => {
    const opts = getOpts(ctx.session);
    const lang = ctx.lang || 'fa';
    const result = generate(opts);
    ctx.session.lastRandomString = result;
    await ctx
      .editMessageText(buildMessage(opts, result, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, result),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^rs:len:(8|16|32|64)$/, async (ctx) => {
    const opts = getOpts(ctx.session);
    opts.length = Number(ctx.match[1]);
    const lang = ctx.lang || 'fa';
    const result = ctx.session.lastRandomString || null;
    await ctx
      .editMessageText(buildMessage(opts, result, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, result),
      })
      .catch(() => {});
  });

  bot.callbackQuery('rs:len:custom', async (ctx) => {
    const lang = ctx.lang || 'fa';
    ctx.session.pendingRsLength = true;
    await ctx
      .reply(
        lang === 'fa'
          ? 'طول را بین <b>۱</b> تا <b>۱۲۸</b> وارد کن:'
          : 'Enter length between <b>1</b> and <b>128</b>:',
        { parse_mode: 'HTML' }
      )
      .catch(() => {});
  });

  bot.callbackQuery(/^rs:cs:(alnum|alpha|num|hex)$/, async (ctx) => {
    const opts = getOpts(ctx.session);
    opts.charset = ctx.match[1];
    const lang = ctx.lang || 'fa';
    const result = ctx.session.lastRandomString || null;
    await ctx
      .editMessageText(buildMessage(opts, result, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, result),
      })
      .catch(() => {});
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingRsLength) return next();
    const lang = ctx.lang || 'fa';
    const n = Number((ctx.message.text || '').trim());
    if (!Number.isInteger(n) || n < 1 || n > 128) {
      await ctx
        .reply(lang === 'fa' ? '❌ عدد بین ۱ تا ۱۲۸ وارد کن.' : '❌ Enter an integer 1–128.')
        .catch(() => {});
      return;
    }
    ctx.session.pendingRsLength = false;
    const opts = getOpts(ctx.session);
    opts.length = n;
    const result = ctx.session.lastRandomString || null;
    await ctx
      .reply(buildMessage(opts, result, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, result),
      })
      .catch(() => {});
  });
}
