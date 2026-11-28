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

    // Never echo the password back
    return {
      text: `<b>🔒 Password Strength</b>\n\n` +
        `Score: <b>${result.score}/9</b>\n` +
        `Level: <b>${escapeHtml(levelLabel)}</b>\n` +
        `Length: ${result.length}\n\n` +
        (feedbackLines ? `<b>Feedback:</b>\n${feedbackLines}` : '✅ Looks good!'),
    };
  },
});
