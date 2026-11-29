import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

function preview(text, max = 120) {
  const t = (text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}\u2026`;
}

function buildKeyboard(lang, step) {
  const isFa = lang === 'fa';
  const rows = [];
  if (step === 'done') {
    rows.push([
      {
        text: isFa ? '\ud83d\udd01 \u0645\u0642\u0627\u06cc\u0633\u0647 \u062f\u0648\u0628\u0627\u0631\u0647' : '\ud83d\udd01 Compare again',
        callback_data: 'diff:new',
        style: 'primary',
      },
    ]);
  }
  rows.push([
    {
      text: isFa ? '\u2b05\ufe0f \u0628\u0627\u0632\u06af\u0634\u062a' : '\u2b05\ufe0f Back',
      callback_data: 'menu:text',
    },
  ]);
  return new InlineKeyboard(rows);
}

function computeDiff(a, b) {
  const linesA = a.split(/\r\n|\r|\n/);
  const linesB = b.split(/\r\n|\r|\n/);
  const max = Math.max(linesA.length, linesB.length);
  const diffs = [];
  for (let i = 0; i < max; i++) {
    const la = linesA[i] ?? '';
    const lb = linesB[i] ?? '';
    if (la !== lb) diffs.push({ line: i + 1, a: la, b: lb });
  }
  return diffs;
}

function formatDiff(diffs, lang) {
  const isFa = lang === 'fa';
  if (!diffs.length) return isFa ? '\u2705 \u0645\u062a\u0646\u200c\u0647\u0627 \u06cc\u06a9\u0633\u0627\u0646 \u0647\u0633\u062a\u0646\u062f.' : '\u2705 Texts are identical.';
  const parts = diffs.slice(0, 25).map((d) => {
    return isFa
      ? `<b>\u062e\u0637 ${d.line}:</b>\n\u2212 <code>${escapeHtml(d.a)}</code>\n+ <code>${escapeHtml(d.b)}</code>`
      : `<b>Line ${d.line}:</b>\n\u2212 <code>${escapeHtml(d.a)}</code>\n+ <code>${escapeHtml(d.b)}</code>`;
  });
  if (diffs.length > 25) {
    parts.push(isFa ? `\u2026 \u0648 ${diffs.length - 25} \u062a\u0641\u0627\u0648\u062a \u062f\u06cc\u06af\u0631` : `\u2026 and ${diffs.length - 25} more`);
  }
  return parts.join('\n\n');
}

async function safeEdit(ctx, text, kb) {
  try {
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
  } catch {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export async function openTextDiffTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  ctx.session.diffStep = 'a';
  ctx.session.diffA = null;
  ctx.session.diffB = null;
  const text =
    lang === 'fa'
      ? '<b>\ud83d\udcca \u0645\u0642\u0627\u06cc\u0633\u0647 \u0645\u062a\u0646</b>\n\n\u06af\u0627\u0645 \u06f1 \u0627\u0632 \u06f2\n\u0645\u062a\u0646 <b>\u0627\u0648\u0644</b> \u0631\u0627 \u0628\u0641\u0631\u0633\u062a.'
      : '<b>\ud83d\udcca Text Diff</b>\n\nStep 1 of 2\nSend the <b>first</b> text.';
  const kb = buildKeyboard(lang, 'a');
  if (ctx.callbackQuery) await safeEdit(ctx, text, kb);
  else await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
}

export function registerTextDiffTool(bot) {
  bot.callbackQuery('diff:new', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    await openTextDiffTool(ctx);
  });

  bot.on('message:text', async (ctx, next) => {
    const step = ctx.session?.diffStep;
    if (!step || step === 'done') return next();
    if (
      ctx.session.pendingPwLength ||
      ctx.session.pendingHash ||
      ctx.session.pendingCase ||
      ctx.session.pendingBase64 ||
      ctx.session.pendingUrl ||
      ctx.session.pendingJson ||
      ctx.session.pendingRsLength ||
      ctx.session.pendingRnField ||
      ctx.session.pendingUnitValue
    ) {
      return next();
    }

    const lang = ctx.lang || 'fa';
    const text = ctx.message.text || '';

    if (step === 'a') {
      ctx.session.diffA = text;
      ctx.session.diffStep = 'b';
      await ctx
        .reply(
          lang === 'fa'
            ? `<b>\ud83d\udcca \u0645\u0642\u0627\u06cc\u0633\u0647 \u0645\u062a\u0646</b>\n\n\u06af\u0627\u0645 \u06f2 \u0627\u0632 \u06f2\n\u0645\u062a\u0646 \u0627\u0648\u0644:\n<code>${escapeHtml(preview(text))}</code>\n\n\u062d\u0627\u0644\u0627 \u0645\u062a\u0646 <b>\u062f\u0648\u0645</b> \u0631\u0627 \u0628\u0641\u0631\u0633\u062a.`
            : `<b>\ud83d\udcca Text Diff</b>\n\nStep 2 of 2\nFirst text:\n<code>${escapeHtml(preview(text))}</code>\n\nNow send the <b>second</b> text.`,
          { parse_mode: 'HTML', reply_markup: buildKeyboard(lang, 'b') }
        )
        .catch(() => {});
      return;
    }

    if (step === 'b') {
      ctx.session.diffB = text;
      ctx.session.diffStep = 'done';
      const a = ctx.session.diffA || '';
      const diffs = computeDiff(a, text);
      const body = formatDiff(diffs, lang);
      const msg = (lang === 'fa' ? '<b>\ud83d\udcca \u0646\u062a\u06cc\u062c\u0647 \u0645\u0642\u0627\u06cc\u0633\u0647</b>\n\n' : '<b>\ud83d\udcca Diff result</b>\n\n') + body;
      await ctx.reply(msg, { parse_mode: 'HTML', reply_markup: buildKeyboard(lang, 'done') }).catch(() => {});
    }
  });
}
