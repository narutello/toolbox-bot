import { hashText } from '../../utils/crypto.js';
import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

const ALGOS = ['sha256', 'sha512', 'md5'];

registerTool({
  id: 'hash_generator',
  category: 'security',
  expensive: false,
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    if (input.length > 10000) return { ok: false, error: 'too_long' };
    return { ok: true };
  },
  async execute(input) {
    let algo = 'sha256';
    let text = input.trim();
    const match = text.match(/^(sha256|sha512|md5):/i);
    if (match) {
      algo = match[1].toLowerCase();
      text = text.slice(match[0].length);
    }
    if (!ALGOS.includes(algo)) algo = 'sha256';

    const digest = hashText(text, algo);
    return {
      text: `<b>#️⃣ Hash (${algo.toUpperCase()})</b>\n\n<code>${escapeHtml(digest)}</code>`,
    };
  },
});
