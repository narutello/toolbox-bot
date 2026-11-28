import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';
import { getTranslator } from '../../locales/index.js';

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToRgb(h, s, l) {
  h /= 360; s /= 100; l /= 100;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
}

registerTool({
  id: 'color_converter',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    const raw = input.trim().toLowerCase();
    let r, g, b;
    if (raw.startsWith('#')) {
      ({ r, g, b } = hexToRgb(raw));
    } else if (raw.startsWith('rgb')) {
      const m = raw.match(/rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
      if (!m) return { error: t('devResults.invalid_rgb') };
      r = Number(m[1]); g = Number(m[2]); b = Number(m[3]);
    } else if (raw.startsWith('hsl')) {
      const m = raw.match(/hsl\s*\(\s*(\d+)\s*,\s*(\d+)%?\s*,\s*(\d+)%?\s*\)/);
      if (!m) return { error: t('devResults.invalid_hsl') };
      ({ r, g, b } = hslToRgb(Number(m[1]), Number(m[2]), Number(m[3])));
    } else {
      return { error: t('devResults.unsupported_color') };
    }
    const hex = rgbToHex(r, g, b);
    const hsl = rgbToHsl(r, g, b);
    return {
      text:
        `<b>🎨 ${escapeHtml(t('devResults.color_title'))}</b>\n\n` +
        `HEX: <code>${escapeHtml(hex)}</code>\n` +
        `RGB: <code>rgb(${r}, ${g}, ${b})</code>\n` +
        `HSL: <code>hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)</code>`,
      copyText: hex,
    };
  },
});
