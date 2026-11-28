import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

registerTool({
  id: 'json_formatter',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input) {
    try {
      const obj = JSON.parse(input);
      const pretty = JSON.stringify(obj, null, 2);
      return { text: `<b>✨ JSON Formatted</b>\n\n<pre>${escapeHtml(pretty)}</pre>` };
    } catch (err) {
      return { error: `Invalid JSON: ${err.message}` };
    }
  },
});

registerTool({
  id: 'json_validator',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input) {
    try {
      JSON.parse(input);
      return { text: '✅ <b>Valid JSON</b>' };
    } catch (err) {
      return { text: `❌ <b>Invalid JSON</b>\n\n${escapeHtml(err.message)}` };
    }
  },
});

registerTool({
  id: 'json_minifier',
  category: 'developer',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input) {
    try {
      const obj = JSON.parse(input);
      const min = JSON.stringify(obj);
      return { text: `<b>📦 JSON Minified</b>\n\n<code>${escapeHtml(min)}</code>` };
    } catch (err) {
      return { error: `Invalid JSON: ${err.message}` };
    }
  },
});
