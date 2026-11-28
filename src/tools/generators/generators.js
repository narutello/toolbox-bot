import { randomInt } from 'node:crypto';
import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';
import QRCode from 'qrcode';
import { getTranslator } from '../../locales/index.js';

registerTool({
  id: 'random_number',
  category: 'generators',
  validate() {
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    let min = 1;
    let max = 100;
    let count = 1;
    const raw = (input || '').trim();
    if (/^\d+-\d+$/.test(raw)) {
      const [a, b] = raw.split('-').map(Number);
      min = a;
      max = b;
    } else {
      for (const part of raw.split(/\s+/)) {
        const [k, v] = part.split('=');
        if (k === 'min') min = Number(v);
        if (k === 'max') max = Number(v);
        if (k === 'count') count = Number(v);
      }
    }
    if (min > max) [min, max] = [max, min];
    count = Math.min(20, Math.max(1, count || 1));
    const nums = Array.from({ length: count }, () => randomInt(min, max + 1));
    return {
      text: `<b>🎲 ${escapeHtml(t('genResults.random_number_title'))}</b>\n\n${nums
        .map((n) => `<code>${n}</code>`)
        .join(', ')}`,
      copyText: nums.join(', '),
    };
  },
});

registerTool({
  id: 'random_string',
  category: 'generators',
  validate() {
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    let length = 16;
    let charset = 'alnum';
    const raw = (input || '').trim();
    if (/^\d+$/.test(raw)) length = Number(raw);
    else {
      for (const part of raw.split(/\s+/)) {
        const [k, v] = part.split('=');
        if (k === 'length') length = Number(v);
        if (k === 'charset') charset = v;
      }
    }
    length = Math.min(128, Math.max(1, length || 16));
    let chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    if (charset === 'alpha') chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (charset === 'num') chars = '0123456789';
    if (charset === 'hex') chars = '0123456789abcdef';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars[randomInt(0, chars.length)];
    }
    return {
      text: `<b>🔤 ${escapeHtml(t('genResults.random_string_title'))}</b>\n\n<code>${escapeHtml(result)}</code>`,
      copyText: result,
    };
  },
});

const LOREM =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.';

registerTool({
  id: 'lorem_ipsum',
  category: 'generators',
  validate() {
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    const n = Math.min(10, Math.max(1, Number((input || '1').trim()) || 1));
    const paras = Array.from({ length: n }, () => LOREM).join('\n\n');
    return {
      text: `<b>📄 ${escapeHtml(t('genResults.lorem_title'))}</b>\n\n${escapeHtml(paras)}`,
      copyText: paras,
    };
  },
});

registerTool({
  id: 'qr_code',
  category: 'generators',
  expensive: true,
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    if (input.length > 2000) return { ok: false, error: 'too_long' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    try {
      const buffer = await QRCode.toBuffer(input.trim(), {
        type: 'png',
        width: 300,
        margin: 2,
        errorCorrectionLevel: 'M',
      });
      return {
        text: `<b>📱 ${escapeHtml(t('genResults.qr_title'))}</b>\n\n<code>${escapeHtml(input.trim().slice(0, 100))}</code>`,
        photo: buffer,
      };
    } catch {
      return { error: t('genResults.qr_failed') };
    }
  },
});
