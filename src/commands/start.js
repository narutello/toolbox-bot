import { replyMainMenuKeyboard } from '../utils/keyboard.js';

export function registerStart(bot) {
  bot.command('start', async (ctx) => {
    const t = ctx.t;
    await ctx.reply(t('start.welcome'), {
      parse_mode: 'HTML',
      reply_markup: replyMainMenuKeyboard(t),
    });
  });
}
