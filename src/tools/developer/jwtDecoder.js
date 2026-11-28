import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';
import { getTranslator } from '../../locales/index.js';

function decodePart(part) {
  const padded = part + '='.repeat((4 - (part.length % 4)) % 4);
  return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}

registerTool({
  id: 'jwt_decoder',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = getTranslator(ctx?.lang || 'fa');
    const parts = input.trim().split('.');
    if (parts.length < 2) {
      return { error: t('devResults.invalid_jwt') };
    }
    try {
      const header = JSON.parse(decodePart(parts[0]));
      const payload = JSON.parse(decodePart(parts[1]));
      const headerStr = JSON.stringify(header, null, 2);
      const payloadStr = JSON.stringify(payload, null, 2);
      return {
        text:
          `<b>🔑 ${escapeHtml(t('devResults.jwt_title'))}</b>\n\n` +
          `<i>⚠️ ${escapeHtml(t('devResults.jwt_warning'))}</i>\n\n` +
          `<b>${escapeHtml(t('devResults.header'))}:</b>\n<pre>${escapeHtml(headerStr)}</pre>\n\n` +
          `<b>${escapeHtml(t('devResults.payload'))}:</b>\n<pre>${escapeHtml(payloadStr)}</pre>`,
        copyText: payloadStr,
      };
    } catch {
      return { error: t('devResults.jwt_decode_failed') };
    }
  },
});
