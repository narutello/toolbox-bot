import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

const PAIRS = [
  { id: 'km_mi', a: 'km', b: 'mi', factor: 0.621371 },
  { id: 'm_ft', a: 'm', b: 'ft', factor: 3.28084 },
  { id: 'cm_in', a: 'cm', b: 'in', factor: 0.393701 },
  { id: 'kg_lb', a: 'kg', b: 'lb', factor: 2.20462 },
  { id: 'g_oz', a: 'g', b: 'oz', factor: 0.035274 },
  { id: 'c_f', a: 'C', b: 'F', temp: true },
];

function convert(value, pair, reversed) {
  if (pair.temp) {
    if (!reversed) return value * (9 / 5) + 32;
    return (value - 32) * (5 / 9);
  }
  if (!reversed) return value * pair.factor;
  return value / pair.factor;
}

function label(pair, reversed) {
  const left = reversed ? pair.b : pair.a;
  const right = reversed ? pair.a : pair.b;
  return `${left} \u2192 ${right}`;
}

function buildKeyboard(lang, reversed, hasValue) {
  const isFa = lang === 'fa';
  const rows = [];
  if (hasValue) {
    for (let i = 0; i < PAIRS.length; i += 2) {
      const row = [];
      for (const p of PAIRS.slice(i, i + 2)) {
        row.push({ text: label(p, reversed), callback_data: `unit:go:${p.id}` });
      }
      rows.push(row);
    }
    rows.push([
      {
        text: isFa ? '\ud83d\udd04 \u0628\u0631\u0639\u06a9\u0633 \u06a9\u0631\u062f\u0646 \u062c\u0647\u062a' : '\ud83d\udd04 Swap direction',
        callback_data: 'unit:swap',
        style: 'primary',
      },
    ]);
  }
  rows.push([
    { text: isFa ? '\u270f\ufe0f \u0645\u0642\u062f\u0627\u0631 \u062c\u062f\u06cc\u062f' : '\u270f\ufe0f New value', callback_data: 'unit:new' },
    { text: isFa ? '\u2b05\ufe0f \u0628\u0627\u0632\u06af\u0634\u062a' : '\u2b05\ufe0f Back', callback_data: 'menu:utility' },
  ]);
  return new InlineKeyboard(rows);
}

function buildMessage(lang, value, reversed, resultLine) {
  const isFa = lang === 'fa';
  const lines = [];
  lines.push(isFa ? '<b>\ud83d\udcd0 \u062a\u0628\u062f\u06cc\u0644 \u0648\u0627\u062d\u062f</b>' : '<b>\ud83d\udcd0 Unit Converter</b>');
  lines.push('');
  if (value == null) {
    lines.push(
      isFa
        ? '\u06cc\u06a9 <b>\u0639\u062f\u062f</b> \u0628\u0641\u0631\u0633\u062a (\u0645\u062b\u0644\u0627\u064b <code>100</code>).\n\u0628\u0639\u062f \u0627\u0632 \u062f\u06a9\u0645\u0647\u200c\u0647\u0627 \u062a\u0628\u062f\u06cc\u0644 \u0631\u0627 \u0627\u0646\u062a\u062e\u0627\u0628 \u06a9\u0646.\n\u0628\u0627 \ud83d\udd04 \u062c\u0647\u062a \u0639\u0648\u0636 \u0645\u06cc\u200c\u0634\u0648\u062f.'
        : 'Send a <b>number</b> (e.g. <code>100</code>).\nThen pick a conversion.\nUse \ud83d\udd04 to swap direction.'
    );
  } else {
    lines.push(isFa ? `\u0645\u0642\u062f\u0627\u0631: <code>${escapeHtml(String(value))}</code>` : `Value: <code>${escapeHtml(String(value))}</code>`);
    lines.push(
      isFa
        ? `\u062c\u0647\u062a: <b>${reversed ? '\u0628\u0631\u0639\u06a9\u0633' : '\u0639\u0627\u062f\u06cc'}</b> \u2014 \u06cc\u06a9 \u062a\u0628\u062f\u06cc\u0644 \u0631\u0627 \u0627\u0646\u062a\u062e\u0627\u0628 \u06a9\u0646:`
        : `Direction: <b>${reversed ? 'reversed' : 'normal'}</b> \u2014 pick a conversion:`
    );
  }
  if (resultLine) {
    lines.push('');
    lines.push(resultLine);
  }
  return lines.join('\n');
}

async function safeEdit(ctx, text, kb) {
  try {
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
  } catch {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export async function openUnitConverterTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  ctx.session.pendingUnitValue = true;
  ctx.session.unitValue = null;
  if (ctx.session.unitReversed == null) ctx.session.unitReversed = false;
  const text = buildMessage(lang, null, ctx.session.unitReversed, null);
  const kb = buildKeyboard(lang, ctx.session.unitReversed, false);
  if (ctx.callbackQuery) await safeEdit(ctx, text, kb);
  else await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
}

export function registerUnitConverterTool(bot) {
  bot.callbackQuery('unit:new', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    await openUnitConverterTool(ctx);
  });

  bot.callbackQuery('unit:swap', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    ctx.session.unitReversed = !ctx.session.unitReversed;
    const lang = ctx.lang || 'fa';
    const value = ctx.session.unitValue;
    const text = buildMessage(lang, value, ctx.session.unitReversed, null);
    const kb = buildKeyboard(lang, ctx.session.unitReversed, value != null);
    await safeEdit(ctx, text, kb);
  });

  bot.callbackQuery(/^unit:go:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const lang = ctx.lang || 'fa';
    const value = ctx.session.unitValue;
    if (value == null || Number.isNaN(value)) {
      await openUnitConverterTool(ctx);
      return;
    }
    const id = ctx.match[1];
    const pair = PAIRS.find((p) => p.id === id);
    if (!pair) return;
    const reversed = !!ctx.session.unitReversed;
    const out = convert(value, pair, reversed);
    const fromU = reversed ? pair.b : pair.a;
    const toU = reversed ? pair.a : pair.b;
    const rounded = Number.isInteger(out) ? String(out) : out.toFixed(6).replace(/\.?0+$/, '');
    const resultLine =
      lang === 'fa'
        ? `<b>\u0646\u062a\u06cc\u062c\u0647:</b> <code>${escapeHtml(String(value))}</code> ${fromU} = <b>${escapeHtml(rounded)}</b> ${toU}`
        : `<b>Result:</b> <code>${escapeHtml(String(value))}</code> ${fromU} = <b>${escapeHtml(rounded)}</b> ${toU}`;
    const text = buildMessage(lang, value, reversed, resultLine);
    const kb = buildKeyboard(lang, reversed, true);
    kb.inline_keyboard.splice(kb.inline_keyboard.length - 1, 0, [
      {
        text: lang === 'fa' ? '\ud83d\udccb \u06a9\u067e\u06cc \u0646\u062a\u06cc\u062c\u0647' : '\ud83d\udccb Copy result',
        copy_text: { text: rounded },
        style: 'success',
      },
    ]);
    await safeEdit(ctx, text, kb);
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingUnitValue) return next();
    if (
      ctx.session.pendingPwLength ||
      ctx.session.pendingHash ||
      ctx.session.pendingCase ||
      ctx.session.pendingBase64 ||
      ctx.session.pendingUrl ||
      ctx.session.pendingJson ||
      ctx.session.pendingRsLength ||
      ctx.session.pendingRnField
    ) {
      return next();
    }
    const lang = ctx.lang || 'fa';
    const raw = (ctx.message.text || '').trim().replace(/,/g, '');
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      await ctx
        .reply(lang === 'fa' ? '\u274c \u06cc\u06a9 \u0639\u062f\u062f \u0645\u0639\u062a\u0628\u0631 \u0628\u0641\u0631\u0633\u062a.' : '\u274c Send a valid number.')
        .catch(() => {});
      return;
    }
    ctx.session.unitValue = n;
    ctx.session.pendingUnitValue = false;
    if (ctx.session.unitReversed == null) ctx.session.unitReversed = false;
    const text = buildMessage(lang, n, ctx.session.unitReversed, null);
    const kb = buildKeyboard(lang, ctx.session.unitReversed, true);
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });
}
