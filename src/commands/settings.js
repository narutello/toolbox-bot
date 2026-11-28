import { settingsKeyboard, languageKeyboard } from '../utils/keyboard.js';
import { changeLanguage } from '../services/user.service.js';
import { getTranslator } from '../locales/index.js';

export function registerSettings(bot) {
  bot.callbackQuery('menu:settings', async (ctx) => {
    const t = ctx.t;
    // answerCallbackQuery already called in middleware
    await ctx.editMessageText(`<b>${t('settings.title')}</b>`, {
      parse_mode: 'HTML',
      reply_markup: settingsKeyboard(t),
    }).catch(() => {});
  });

  bot.callbackQuery('settings:language', async (ctx) => {
    await ctx.editMessageText('🌐', {
      reply_markup: languageKeyboard(ctx.lang),
    }).catch(() => {});
  });

  bot.callbackQuery(/^lang:(fa|en)$/, async (ctx) => {
    const lang = ctx.match[1];
    await changeLanguage(ctx.dbUser.id, lang);
    ctx.lang = lang;
    ctx.t = getTranslator(lang);
    ctx.dbUser.language = lang;
    const t = ctx.t;
    await ctx.editMessageText(t('settings.language_changed'), {
      reply_markup: settingsKeyboard(t),
    }).catch(() => {});
  });
}
