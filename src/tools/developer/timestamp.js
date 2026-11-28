import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

registerTool({
  id: 'timestamp',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input) {
    const trimmed = input.trim();
    let date;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      // seconds or milliseconds
      date = new Date(num < 1e12 ? num * 1000 : num);
    } else {
      date = new Date(trimmed);
    }
    if (Number.isNaN(date.getTime())) {
      return { error: 'Invalid timestamp or date' };
    }
    const unix = Math.floor(date.getTime() / 1000);
    const iso = date.toISOString();
    const local = date.toString();
    return {
      text:
        `<b>⏱ Timestamp Converter</b>\n\n` +
        `Unix: <code>${unix}</code>\n` +
        `ISO: <code>${escapeHtml(iso)}</code>\n` +
        `Local: <code>${escapeHtml(local)}</code>`,
    };
  },
});
