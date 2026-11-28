import { InlineKeyboard } from 'grammy';
import { randomInt } from 'node:crypto';

const DEFAULT = { min: 1, max: 100, count: 1 };

function getOpts(session) {
  if (!session.rnOpts) session.rnOpts = { ...DEFAULT };
  return session.rnOpts;
}

function generate(opts) {
  let { min, max, count } = opts;
  if (min > max) [min, max] = [max, min];
  count = Math.min(20, Math.max(1, count || 1));
  return Array.from({ length: count }, () => randomInt(min, max + 1));
}

function buildKeyboard(opts, lang = 'fa', nums = null) {
  const isFa = lang === 'fa';
  const rows = [];

  rows.push([
    {
      text: isFa ? '🎲 ساخت' : '🎲 Generate',
      callback_data: 'rn:generate',
      style: 'primary',
    },
  ]);

  if (nums && nums.length) {
    rows.push([
      {
        text: isFa ? '📋 کپی' : '📋 Copy',
        copy_text: { text: nums.join(', ') },
        style: 'success',
      },
    ]);
  }

  const presets = [
    { id: '1-100', min: 1, max: 100 },
    { id: '1-1000', min: 1, max: 1000 },
    { id: '0-9', min: 0, max: 9 },
    { id: '1-6', min: 1, max: 6 },
  ];
  rows.push(
    presets.map((p) => ({
      text: opts.min === p.min && opts.max === p.max ? `• ${p.id}` : p.id,
      callback_data: `rn:range:${p.min}:${p.max}`,
      style: opts.min === p.min && opts.max === p.max ? 'primary' : undefined,
    }))
  );

  rows.push([
    {
      text: isFa ? `📉 حداقل: ${opts.min}` : `📉 Min: ${opts.min}`,
      callback_data: 'rn:set:min',
    },
    {
      text: isFa ? `📈 حداکثر: ${opts.max}` : `📈 Max: ${opts.max}`,
      callback_data: 'rn:set:max',
    },
  ]);

  rows.push(
    [1, 3, 5, 10].map((c) => ({
      text: `${opts.count === c ? '• ' : ''}${isFa ? `${c} عدد` : `×${c}`}`,
      callback_data: `rn:count:${c}`,
      style: opts.count === c ? 'primary' : undefined,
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

function buildMessage(opts, nums, lang = 'fa') {
  const isFa = lang === 'fa';
  const lines = [];
  lines.push(isFa ? '<b>🎲 عدد تصادفی</b>' : '<b>🎲 Random Number</b>');
  lines.push('');
  if (nums && nums.length) {
    lines.push(isFa ? '<b>نتیجه:</b>' : '<b>Result:</b>');
    lines.push(nums.map((n) => `<code>${n}</code>`).join(', '));
    lines.push('');
  }
  lines.push(
    isFa
      ? `بازه: <b>${opts.min}</b> تا <b>${opts.max}</b> | تعداد: <b>${opts.count}</b>`
      : `Range: <b>${opts.min}</b>–<b>${opts.max}</b> | Count: <b>${opts.count}</b>`
  );
  lines.push('');
  lines.push(
    isFa
      ? 'دکمه <b>ساخت</b> را بزن یا تنظیمات را عوض کن.'
      : 'Press <b>Generate</b> or change options.'
  );
  return lines.join('\n');
}

export async function openRandomNumberTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  ctx.session.pendingRnField = null;
  const opts = getOpts(ctx.session);
  const nums = ctx.session.lastRandomNumbers || null;
  const text = buildMessage(opts, nums, lang);
  const kb = buildKeyboard(opts, lang, nums);
  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  } else {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export function registerRandomNumberTool(bot) {
  bot.callbackQuery('rn:generate', async (ctx) => {
    const opts = getOpts(ctx.session);
    const lang = ctx.lang || 'fa';
    const nums = generate(opts);
    ctx.session.lastRandomNumbers = nums;
    await ctx
      .editMessageText(buildMessage(opts, nums, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, nums),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^rn:range:(-?\d+):(-?\d+)$/, async (ctx) => {
    const opts = getOpts(ctx.session);
    opts.min = Number(ctx.match[1]);
    opts.max = Number(ctx.match[2]);
    const lang = ctx.lang || 'fa';
    const nums = ctx.session.lastRandomNumbers || null;
    await ctx
      .editMessageText(buildMessage(opts, nums, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, nums),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^rn:count:(\d+)$/, async (ctx) => {
    const opts = getOpts(ctx.session);
    opts.count = Math.min(20, Math.max(1, Number(ctx.match[1])));
    const lang = ctx.lang || 'fa';
    const nums = ctx.session.lastRandomNumbers || null;
    await ctx
      .editMessageText(buildMessage(opts, nums, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, nums),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^rn:set:(min|max)$/, async (ctx) => {
    const field = ctx.match[1];
    ctx.session.pendingRnField = field;
    const lang = ctx.lang || 'fa';
    await ctx
      .reply(
        lang === 'fa'
          ? `مقدار <b>${field === 'min' ? 'حداقل' : 'حداکثر'}</b> را وارد کن:`
          : `Enter <b>${field}</b> value:`,
        { parse_mode: 'HTML' }
      )
      .catch(() => {});
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingRnField) return next();
    const field = ctx.session.pendingRnField;
    const lang = ctx.lang || 'fa';
    const n = Number((ctx.message.text || '').trim());
    if (!Number.isFinite(n) || !Number.isInteger(n)) {
      await ctx
        .reply(lang === 'fa' ? '❌ یک عدد صحیح وارد کن.' : '❌ Enter an integer.')
        .catch(() => {});
      return;
    }
    const opts = getOpts(ctx.session);
    opts[field] = n;
    ctx.session.pendingRnField = null;
    const nums = ctx.session.lastRandomNumbers || null;
    await ctx
      .reply(buildMessage(opts, nums, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, nums),
      })
      .catch(() => {});
  });
}
