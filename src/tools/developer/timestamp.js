import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';
import { getTranslator } from '../../locales/index.js';

registerTool({
  id: 'timestamp',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    const trimmed = input.trim();
    let date;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      date = new Date(num < 1e12 ? num * 1000 : num);
    } else {
      date = new Date(trimmed);
    }
    if (Number.isNaN(date.getTime())) {
      return { error: t('devResults.invalid_timestamp') };
    }
    const unix = Math.floor(date.getTime() / 1000);
    const iso = date.toISOString();
    const local = date.toString();
    return {
      text:
        `<b>⏱ ${escapeHtml(t('devResults.timestamp_title'))}</b>\n\n` +
        `${escapeHtml(t('devResults.unix'))}: <code>${unix}</code>\n` +
        `${escapeHtml(t('devResults.iso'))}: <code>${escapeHtml(iso)}</code>\n` +
        `${escapeHtml(t('devResults.local'))}: <code>${escapeHtml(local)}</code>`,
      copyText: String(unix),
    };
  },
});
