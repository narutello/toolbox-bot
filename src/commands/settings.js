import { settingsKeyboard, languageKeyboard } from '../utils/keyboard.js';
import { changeLanguage } from '../services/user.service.js';
import { getTranslator } from '../locales/index.js';

export function registerSettings(bot) {
  bot.callbackQuery('menu:settings', async (ctx) => {
    const t = ctx.t;
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(`<b>${t('settings.title')}</b>`, {
      parse_mode: 'HTML',
      reply_markup: settingsKeyboard(t),
    });
  });

  bot.callbackQuery('settings:language', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageText('🌐', {
      reply_markup: languageKeyboard(ctx.lang),
    });
  });

  bot.callbackQuery(/^lang:(fa|en)$/, async (ctx) => {
    const lang = ctx.match[1];
    await ctx.answerCallbackQuery();
    await changeLanguage(ctx.dbUser.id, lang);
    ctx.lang = lang;
    ctx.t = getTranslator(lang);
    ctx.dbUser.language = lang;
    const t = ctx.t;
    await ctx.editMessageText(t('settings.language_changed'), {
      reply_markup: settingsKeyboard(t),
    });
  });
}
