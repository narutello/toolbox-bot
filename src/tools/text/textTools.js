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
    const words = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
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
    const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const allLines = normalized === '' ? [] : normalized.split('\n');
    const lineCount = allLines.length;
    const nonEmpty = allLines.filter((l) => l.trim().length > 0).length;
    const visual =
      lineCount === 1 && normalized.length > 70 ? Math.ceil(normalized.length / 70) : null;

    let body =
      `${escapeHtml(t('textResults.lines'))}: <b>${lineCount}</b>\n` +
      `${escapeHtml(t('textResults.non_empty_lines') || 'Non-empty')}: <b>${nonEmpty}</b>`;
    if (visual) {
      body +=
        `\n${escapeHtml(t('textResults.visual_lines') || 'Approx')}: <b>${visual}</b>` +
        `\n<i>${escapeHtml(
          t('textResults.one_line_note') ||
            'Text is a single physical line (no Enter).'
        )}</i>`;
    }
    return {
      text: `<b>📝 ${escapeHtml(t('textResults.line_title'))}</b>\n\n${body}`,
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
        result = text.toLowerCase().replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase());
        break;
      case 'snake':
        result = text.replace(/\W+/g, ' ').trim().toLowerCase().replace(/\s+/g, '_');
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
      copyText: reversed,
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
    const linesA = a.split(/\r\n|\r|\n/);
    const linesB = b.split(/\r\n|\r|\n/);
    const max = Math.max(linesA.length, linesB.length);
    const diffs = [];
    for (let i = 0; i < max; i++) {
      const la = linesA[i] ?? '';
      const lb = linesB[i] ?? '';
      if (la !== lb) diffs.push(`L${i + 1}:\n\u2212 ${escapeHtml(la)}\n+ ${escapeHtml(lb)}`);
    }
    if (diffs.length === 0) return { text: t('textResults.identical') };
    return {
      text: `<b>📊 ${escapeHtml(t('textResults.diff_title'))}</b>\n\n${diffs.slice(0, 30).join('\n\n')}${diffs.length > 30 ? '\n\n...' : ''}`,
    };
  },
});
