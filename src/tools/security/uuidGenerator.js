import { generateUUID } from '../../utils/crypto.js';
import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

registerTool({
  id: 'uuid_generator',
  category: 'security',
  expensive: false,
  validate(input) {
    const n = Number((input || '1').trim()) || 1;
    if (n < 1 || n > 20) return { ok: false, error: 'count must be 1-20' };
    return { ok: true, data: n };
  },
  async execute(input) {
    const count = Number((input || '1').trim()) || 1;
    const safeCount = Math.min(20, Math.max(1, count));
    const uuids = Array.from({ length: safeCount }, () => generateUUID());
    const plain = uuids.join('\n');
    return {
      text: `<b>🆔 UUID v4</b>\n\n${uuids.map((u) => `<code>${escapeHtml(u)}</code>`).join('\n')}`,
      copyText: plain,
    };
  },
});
