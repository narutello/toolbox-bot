import { randomInt } from 'node:crypto';
import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';
import { secureRandomHex } from '../../utils/crypto.js';
import QRCode from 'qrcode';

registerTool({
  id: 'random_number',
  category: 'generators',
  validate(input) {
    return { ok: true };
  },
  async execute(input) {
    let min = 1, max = 100, count = 1;
    const t = (input || '').trim();
    if (/^\d+-\d+$/.test(t)) {
      const [a, b] = t.split('-').map(Number);
      min = a; max = b;
    } else {
      for (const part of t.split(/\s+/)) {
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
      text: `<b>🎲 Random Number</b>\n\n${nums.map((n) => `<code>${n}</code>`).join(', ')}`,
    };
  },
});

registerTool({
  id: 'random_string',
  category: 'generators',
  validate(input) {
    return { ok: true };
  },
  async execute(input) {
    let length = 16;
    let charset = 'alnum';
    const t = (input || '').trim();
    if (/^\d+$/.test(t)) length = Number(t);
    else {
      for (const part of t.split(/\s+/)) {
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
    return { text: `<b>🔤 Random String</b>\n\n<code>${escapeHtml(result)}</code>` };
  },
});

const LOREM = `Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.`;

registerTool({
  id: 'lorem_ipsum',
  category: 'generators',
  validate(input) {
    return { ok: true };
  },
  async execute(input) {
    const n = Math.min(10, Math.max(1, Number((input || '1').trim()) || 1));
    const paras = Array.from({ length: n }, () => LOREM);
    return { text: `<b>📄 Lorem Ipsum</b>\n\n${escapeHtml(paras.join('\n\n'))}` };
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
  async execute(input) {
    try {
      const buffer = await QRCode.toBuffer(input.trim(), {
        type: 'png',
        width: 300,
        margin: 2,
        errorCorrectionLevel: 'M',
      });
      return {
        text: `<b>📱 QR Code</b>\n\n<code>${escapeHtml(input.trim().slice(0, 100))}</code>`,
        photo: buffer,
      };
    } catch (err) {
      return { error: 'Failed to generate QR code' };
    }
  },
});
