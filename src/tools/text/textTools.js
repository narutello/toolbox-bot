import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';
import { getTranslator } from '../../locales/index.js';

function tr(ctx) {
  return getTranslator(ctx?.lang || 'fa');
}

registerTool({
  id: 'word_counter',
  category: 'text',
  validate(input) {
    if (input == null) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = tr(ctx);
    const text = input || '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return {
      text: `<b>📝 ${escapeHtml(t('textResults.word_title'))}</b>\n\n${escapeHtml(t('textResults.words'))}: <b>${words}</b>`,
    };
  },
});

registerTool({
  id: 'char_counter',
  category: 'text',
  validate(input) {
    if (input == null) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = tr(ctx);
    const text = input || '';
    return {
      text:
        `<b>📝 ${escapeHtml(t('textResults.char_title'))}</b>\n\n` +
        `${escapeHtml(t('textResults.total'))}: <b>${text.length}</b>\n` +
        `${escapeHtml(t('textResults.without_spaces'))}: <b>${text.replace(/\s/g, '').length}</b>`,
    };
  },
});

registerTool({
  id: 'line_counter',
  category: 'text',
  validate(input) {
    if (input == null) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = tr(ctx);
    const text = input || '';
    const lines = text === '' ? 0 : text.split(/\r\n|\r|\n/).length;
    return {
      text: `<b>📝 ${escapeHtml(t('textResults.line_title'))}</b>\n\n${escapeHtml(t('textResults.lines'))}: <b>${lines}</b>`,
    };
  },
});

registerTool({
  id: 'case_converter',
  category: 'text',
  validate(input) {
    if (!input || !input.trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = tr(ctx);
    let mode = 'upper';
    let text = input.trim();
    const m = text.match(/^(upper|lower|title|camel|snake):/i);
    if (m) {
      mode = m[1].toLowerCase();
      text = text.slice(m[0].length);
    }
    let result;
    switch (mode) {
      case 'lower':
        result = text.toLowerCase();
        break;
      case 'title':
        result = text.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
        break;
      case 'camel':
        result = text
          .toLowerCase()
          .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase());
        break;
      case 'snake':
        result = text
          .replace(/\W+/g, ' ')
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '_');
        break;
      default:
        result = text.toUpperCase();
        mode = 'upper';
    }
    const modeLabel = t(`textResults.mode_${mode}`) || mode;
    return {
      text: `<b>🔤 ${escapeHtml(t('textResults.case_title'))} (${escapeHtml(modeLabel)})</b>\n\n<code>${escapeHtml(result)}</code>`,
    };
  },
});

registerTool({
  id: 'text_reverser',
  category: 'text',
  validate(input) {
    if (input == null) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = tr(ctx);
    const reversed = [...(input || '')].reverse().join('');
    return {
      text: `<b>🔄 ${escapeHtml(t('textResults.reverse_title'))}</b>\n\n<code>${escapeHtml(reversed)}</code>`,
    };
  },
});

registerTool({
  id: 'text_diff',
  category: 'text',
  validate(input) {
    if (!input || !input.includes('---')) return { ok: false, error: 'Need two texts separated by ---' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const t = tr(ctx);
    const [a, b] = input.split('---').map((s) => s.trim());
    const linesA = a.split('\n');
    const linesB = b.split('\n');
    const max = Math.max(linesA.length, linesB.length);
    const diffs = [];
    for (let i = 0; i < max; i++) {
      const la = linesA[i] ?? '';
      const lb = linesB[i] ?? '';
      if (la !== lb) {
        diffs.push(`L${i + 1}:\n- ${escapeHtml(la)}\n+ ${escapeHtml(lb)}`);
      }
    }
    if (diffs.length === 0) {
      return { text: t('textResults.identical') };
    }
    return {
      text: `<b>📊 ${escapeHtml(t('textResults.diff_title'))}</b>\n\n${diffs.slice(0, 30).join('\n\n')}${diffs.length > 30 ? '\n\n...' : ''}`,
    };
  },
});
