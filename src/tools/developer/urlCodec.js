import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

registerTool({
  id: 'url_codec',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input) {
    const trimmed = input.trim();
    if (trimmed.toLowerCase().startsWith('decode:')) {
      const data = trimmed.slice(7).trim();
      try {
        const decoded = decodeURIComponent(data);
        return { text: `<b>🔓 URL Decode</b>\n\n<code>${escapeHtml(decoded)}</code>` };
      } catch {
        return { error: 'Invalid URL encoding' };
      }
    }
    const encoded = encodeURIComponent(trimmed);
    return { text: `<b>🔒 URL Encode</b>\n\n<code>${escapeHtml(encoded)}</code>` };
  },
});
