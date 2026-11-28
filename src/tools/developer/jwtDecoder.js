import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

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
  async execute(input) {
    const parts = input.trim().split('.');
    if (parts.length < 2) {
      return { error: 'Invalid JWT format' };
    }
    try {
      const header = JSON.parse(decodePart(parts[0]));
      const payload = JSON.parse(decodePart(parts[1]));
      return {
        text:
          `<b>🔑 JWT Decoder</b>\n\n` +
          `<i>⚠️ Signature is NOT verified</i>\n\n` +
          `<b>Header:</b>\n<pre>${escapeHtml(JSON.stringify(header, null, 2))}</pre>\n\n` +
          `<b>Payload:</b>\n<pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>`,
      };
    } catch {
      return { error: 'Failed to decode JWT' };
    }
  },
});
