import { checkPasswordStrength } from '../../utils/crypto.js';
import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';
import { getTranslator } from '../../locales/index.js';

registerTool({
  id: 'password_strength',
  category: 'security',
  expensive: false,
  validate(input) {
    if (!input || input.length === 0) return { ok: false, error: 'empty' };
    if (input.length > 512) return { ok: false, error: 'too_long' };
    return { ok: true };
  },
  async execute(input, ctx) {
    const result = checkPasswordStrength(input);
    const t = getTranslator(ctx?.lang || 'fa');
    const levelLabel = t(`strength.${result.level}`);
    const feedbackLines = result.feedback.map((f) => `• ${t(`strength.${f}`)}`).join('\n');

    const title = t('strength.title');
    const scoreLabel = t('strength.score');
    const levelKey = t('strength.level');
    const lengthLabel = t('strength.length');
    const feedbackLabel = t('strength.feedback');
    const good = t('strength.good');

    // Never echo the password back
    return {
      text:
        `<b>🔒 ${escapeHtml(title)}</b>\n\n` +
        `${scoreLabel}: <b>${result.score}/9</b>\n` +
        `${levelKey}: <b>${escapeHtml(levelLabel)}</b>\n` +
        `${lengthLabel}: ${result.length}\n\n` +
        (feedbackLines ? `<b>${escapeHtml(feedbackLabel)}:</b>\n${feedbackLines}` : good),
    };
  },
});
