import { backKeyboard } from '../utils/keyboard.js';

export function registerHelp(bot) {
  bot.command('help', async (ctx) => {
    const t = ctx.t;
    await ctx.reply(`<b>${t('help.title')}</b>\n\n${t('help.body')}`, {
      parse_mode: 'HTML',
      reply_markup: backKeyboard('menu:main', t('common.back')),
    });
  });

  bot.callbackQuery('menu:help', async (ctx) => {
    const t = ctx.t;
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(`<b>${t('help.title')}</b>\n\n${t('help.body')}`, {
      parse_mode: 'HTML',
      reply_markup: backKeyboard('menu:main', t('common.back')),
    });
  });
}
