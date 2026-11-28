import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

// Simple safe math evaluator (no eval)
function safeEval(expr) {
  const cleaned = expr.replace(/\s+/g, '');
  if (!/^[\d+\-*/().sqrtpow,]+$/i.test(cleaned.replace(/sqrt|pow/gi, ''))) {
    throw new Error('Invalid characters');
  }
  // Replace sqrt and basic functions
  let e = cleaned
    .replace(/sqrt\(/gi, 'Math.sqrt(')
    .replace(/pow\(/gi, 'Math.pow(');
  // Very limited eval via Function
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
  async execute(input) {
    const t = input.trim().toLowerCase();
    // 20% of 150
    let m = t.match(/^([\d.]+)\s*%\s*of\s*([\d.]+)$/);
    if (m) {
      const res = (Number(m[1]) / 100) * Number(m[2]);
      return { text: `<b>📊 Percentage</b>\n\n${m[1]}% of ${m[2]} = <b>${res}</b>` };
    }
    // what % is 30 of 200
    m = t.match(/^(?:what\s*%\s*is\s*)?([\d.]+)\s*(?:is\s*)?(?:of\s*)?([\d.]+)$/);
    if (m && t.includes('%')) {
      const res = (Number(m[1]) / Number(m[2])) * 100;
      return { text: `<b>📊 Percentage</b>\n\n${m[1]} is <b>${res.toFixed(2)}%</b> of ${m[2]}` };
    }
    // 150 + 20%
    m = t.match(/^([\d.]+)\s*([+-])\s*([\d.]+)\s*%$/);
    if (m) {
      const base = Number(m[1]);
      const pct = Number(m[3]);
      const res = m[2] === '+' ? base * (1 + pct / 100) : base * (1 - pct / 100);
      return { text: `<b>📊 Percentage</b>\n\n${m[1]} ${m[2]} ${m[3]}% = <b>${res}</b>` };
    }
    return { error: 'Unrecognized format. Examples: 20% of 150 | 30 of 200 | 150 + 20%' };
  },
});

const UNITS = {
  // length to meters
  m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, mile: 1609.344, miles: 1609.344,
  ft: 0.3048, feet: 0.3048, in: 0.0254, inch: 0.0254, yd: 0.9144,
  // weight to grams
  g: 1, kg: 1000, mg: 0.001, lb: 453.592, lbs: 453.592, oz: 28.3495,
  // temp handled separately
};

registerTool({
  id: 'unit_converter',
  category: 'utility',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input) {
    const t = input.trim().toLowerCase();
    // temperature
    let m = t.match(/^([\d.]+)\s*(c|f|k|celsius|fahrenheit|kelvin)\s*(?:to|in)\s*(c|f|k|celsius|fahrenheit|kelvin)$/);
    if (m) {
      let val = Number(m[1]);
      const from = m[2][0];
      const to = m[3][0];
      // to C
      if (from === 'f') val = (val - 32) * (5 / 9);
      if (from === 'k') val = val - 273.15;
      // from C
      if (to === 'f') val = val * (9 / 5) + 32;
      if (to === 'k') val = val + 273.15;
      return { text: `<b>📐 Unit Converter</b>\n\nResult: <b>${val.toFixed(4)}</b> ${to.toUpperCase()}` };
    }
    m = t.match(/^([\d.]+)\s*([a-z]+)\s*(?:to|in)\s*([a-z]+)$/);
    if (m) {
      const val = Number(m[1]);
      const from = m[2];
      const to = m[3];
      if (UNITS[from] == null || UNITS[to] == null) {
        return { error: 'Unsupported unit' };
      }
      const base = val * UNITS[from];
      const result = base / UNITS[to];
      return { text: `<b>📐 Unit Converter</b>\n\n${val} ${from} = <b>${result.toFixed(6)}</b> ${to}` };
    }
    return { error: 'Format: 100 km to miles | 32 F to C | 5 kg to lb' };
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
  async execute(input) {
    try {
      const result = safeEval(input.trim());
      return { text: `<b>🧮 Calculator</b>\n\n<code>${escapeHtml(input.trim())}</code> = <b>${result}</b>` };
    } catch {
      return { error: 'Invalid expression' };
    }
  },
});

// In-memory stopwatches per user (lightweight)
const stopwatches = new Map();

registerTool({
  id: 'stopwatch',
  category: 'utility',
  validate(input) {
    return { ok: true };
  },
  async execute(input, ctx) {
    const userId = ctx?.userId || 0;
    const cmd = (input || 'status').trim().toLowerCase();
    if (cmd === 'start') {
      stopwatches.set(userId, Date.now());
      return { text: '▶️ <b>Stopwatch started</b>' };
    }
    if (cmd === 'stop') {
      const start = stopwatches.get(userId);
      if (!start) return { text: 'No running stopwatch.' };
      const elapsed = Date.now() - start;
      stopwatches.delete(userId);
      const sec = (elapsed / 1000).toFixed(2);
      return { text: `⏹ <b>Stopped</b>\n\nElapsed: <b>${sec}s</b>` };
    }
    const start = stopwatches.get(userId);
    if (!start) return { text: 'No running stopwatch. Send <code>start</code> to begin.' };
    const elapsed = Date.now() - start;
    const sec = (elapsed / 1000).toFixed(2);
    return { text: `⏱ <b>Running</b>\n\nElapsed: <b>${sec}s</b>\n\nSend <code>stop</code> to stop.` };
  },
});
