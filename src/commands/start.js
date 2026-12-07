import { replyMainMenuKeyboard } from '../utils/keyboard.js';
import { handleFileShareStart } from './fileShareTool.js';

export function registerStart(bot) {
  bot.command('start', async (ctx) => {
    const t = ctx.t;
    const payload = (ctx.match || '').trim();

    if (payload) {
      const handled = await handleFileShareStart(ctx, payload);
      if (handled) return;
    }

    await ctx.reply(t('start.welcome'), {
      parse_mode: 'HTML',
      reply_markup: replyMainMenuKeyboard(t),
    });
  });
}
