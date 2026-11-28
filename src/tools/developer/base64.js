import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

registerTool({
  id: 'base64',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    if (input.length > 10000) return { ok: false, error: 'too_long' };
    return { ok: true };
  },
  async execute(input) {
    const trimmed = input.trim();
    if (trimmed.toLowerCase().startsWith('decode:')) {
      const data = trimmed.slice(7).trim();
      try {
        const decoded = Buffer.from(data, 'base64').toString('utf8');
        return { text: `<b>🔓 Base64 Decode</b>\n\n<code>${escapeHtml(decoded)}</code>` };
      } catch {
        return { error: 'Invalid Base64' };
      }
    }
    const encoded = Buffer.from(trimmed, 'utf8').toString('base64');
    return { text: `<b>🔒 Base64 Encode</b>\n\n<code>${escapeHtml(encoded)}</code>` };
  },
});
