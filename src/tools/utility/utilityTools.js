import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';
import { getTranslator } from '../../locales/index.js';

function safeEval(expr) {
  const cleaned = expr.replace(/\s+/g, '');
  if (!/^[\d+\-*/().sqrtpow,]+$/i.test(cleaned.replace(/sqrt|pow/gi, ''))) {
    throw new Error('Invalid characters');
  }
  let e = cleaned.replace(/sqrt\(/gi, 'Math.sqrt(').replace(/pow\(/gi, 'Math.pow(');
  // eslint-disable-next-line no-new-func
  const fn = new Function(`"use strict"; return (${e});`);
  const result = fn();
  if (typeof result !== 'number' || !Number.isFinite(result)) {
    throw new Error('Invalid result');
  }
  return result;
}

registerTool({
  id: 'percentage',
  category: 'utility',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    const raw = input.trim().toLowerCase();
    let m = raw.match(/^([\d.]+)\s*%\s*(?:of|از)\s*([\d.]+)$/);
    if (m) {
      const res = (Number(m[1]) / 100) * Number(m[2]);
      return {
        text:
          `<b>📊 ${escapeHtml(t('utilResults.percentage_title'))}</b>\n\n` +
          `${m[1]}% ${ctx?.lang === 'en' ? 'of' : 'از'} ${m[2]} = <b>${res}</b>`,
        copyText: String(res),
      };
    }
    m = raw.match(/^(?:what\s*%\s*is\s*)?([\d.]+)\s*(?:is\s*)?(?:of|از)\s*([\d.]+)$/);
    if (m) {
      const res = (Number(m[1]) / Number(m[2])) * 100;
      return {
        text:
          `<b>📊 ${escapeHtml(t('utilResults.percentage_title'))}</b>\n\n` +
          (ctx?.lang === 'en'
            ? `${m[1]} is <b>${res.toFixed(2)}%</b> of ${m[2]}`
            : `${m[1]} برابر است با <b>${res.toFixed(2)}٪</b> از ${m[2]}`),
        copyText: res.toFixed(2),
      };
    }
    m = raw.match(/^([\d.]+)\s*([+-])\s*([\d.]+)\s*%$/);
    if (m) {
      const base = Number(m[1]);
      const pct = Number(m[3]);
      const res = m[2] === '+' ? base * (1 + pct / 100) : base * (1 - pct / 100);
      return {
        text:
          `<b>📊 ${escapeHtml(t('utilResults.percentage_title'))}</b>\n\n` +
          `${m[1]} ${m[2]} ${m[3]}% = <b>${res}</b>`,
        copyText: String(res),
      };
    }
    return { error: t('utilResults.percentage_format') };
  },
});

const UNITS = {
  m: 1, km: 1000, cm: 0.01, mm: 0.001,
  mi: 1609.344, mile: 1609.344, miles: 1609.344,
  ft: 0.3048, feet: 0.3048, in: 0.0254, inch: 0.0254, yd: 0.9144,
  g: 1, kg: 1000, mg: 0.001, lb: 453.592, lbs: 453.592, oz: 28.3495,
};

registerTool({
  id: 'unit_converter',
  category: 'utility',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    const raw = input.trim().toLowerCase();
    let m = raw.match(
      /^([\d.]+)\s*(c|f|k|celsius|fahrenheit|kelvin)\s*(?:to|in|به|در)\s*(c|f|k|celsius|fahrenheit|kelvin)$/
    );
    if (m) {
      let val = Number(m[1]);
      const from = m[2][0];
      const to = m[3][0];
      if (from === 'f') val = (val - 32) * (5 / 9);
      if (from === 'k') val = val - 273.15;
      if (to === 'f') val = val * (9 / 5) + 32;
      if (to === 'k') val = val + 273.15;
      return {
        text:
          `<b>📐 ${escapeHtml(t('utilResults.unit_title'))}</b>\n\n` +
          `${escapeHtml(t('utilResults.result'))}: <b>${val.toFixed(4)}</b> ${to.toUpperCase()}`,
        copyText: String(val.toFixed(4)),
      };
    }
    m = raw.match(/^([\d.]+)\s*([a-z]+)\s*(?:to|in|به|در)\s*([a-z]+)$/);
    if (m) {
      const val = Number(m[1]);
      const from = m[2];
      const to = m[3];
      if (UNITS[from] == null || UNITS[to] == null) {
        return { error: t('utilResults.unsupported_unit') };
      }
      const base = val * UNITS[from];
      const result = base / UNITS[to];
      return {
        text:
          `<b>📐 ${escapeHtml(t('utilResults.unit_title'))}</b>\n\n` +
          `${val} ${from} = <b>${result.toFixed(6)}</b> ${to}`,
        copyText: String(result.toFixed(6)),
      };
    }
    return { error: t('utilResults.unit_format') };
  },
});

registerTool({
  id: 'calculator',
  category: 'utility',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    if (input.length > 200) return { ok: false, error: 'too_long' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    try {
      const result = safeEval(input.trim());
      return {
        text:
          `<b>🧮 ${escapeHtml(t('utilResults.calculator_title'))}</b>\n\n` +
          `<code>${escapeHtml(input.trim())}</code> = <b>${result}</b>`,
        copyText: String(result),
      };
    } catch {
      return { error: t('utilResults.invalid_expression') };
    }
  },
});

const stopwatchesLegacy = new Map();

registerTool({
  id: 'stopwatch',
  category: 'utility',
  validate() {
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    const userId = String(ctx?.userId || ctx?.from?.id || 0);
    const cmd = (input || 'status').trim().toLowerCase();
    if (cmd === 'start' || cmd === 'شروع') {
      stopwatchesLegacy.set(userId, Date.now());
      return { text: t('utilResults.sw_started') };
    }
    if (cmd === 'stop' || cmd === 'توقف') {
      const start = stopwatchesLegacy.get(userId);
      if (!start) return { text: t('utilResults.sw_none') };
      const elapsed = Date.now() - start;
      stopwatchesLegacy.delete(userId);
      const sec = (elapsed / 1000).toFixed(2);
      return { text: `${t('utilResults.sw_stopped')}\n\n${t('utilResults.elapsed')}: <b>${sec}s</b>` };
    }
    const start = stopwatchesLegacy.get(userId);
    if (!start) return { text: t('utilResults.sw_hint') };
    const sec = ((Date.now() - start) / 1000).toFixed(2);
    return { text: `${t('utilResults.sw_running')}: <b>${sec}s</b>` };
  },
});
