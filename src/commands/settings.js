import { settingsKeyboard, languageKeyboard } from '../utils/keyboard.js';
import { changeLanguage } from '../services/user.service.js';
import { getTranslator } from '../locales/index.js';

export function registerSettings(bot) {
  bot.callbackQuery('menu:settings', async (ctx) => {
    const t = ctx.t;
    await ctx
      .editMessageText(`<b>${t('settings.title')}</b>`, {
        parse_mode: 'HTML',
        reply_markup: settingsKeyboard(t),
      })
      .catch(() => {});
  });

  bot.callbackQuery('settings:language', async (ctx) => {
    await ctx
      .editMessageText('🌐', {
        reply_markup: languageKeyboard(ctx.lang),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^lang:(fa|en)$/, async (ctx) => {
    const lang = ctx.match[1];

    // Instant: session + memory
    if (ctx.session) ctx.session.lang = lang;
    ctx.lang = lang;
    ctx.t = getTranslator(lang);
    if (ctx.dbUser) ctx.dbUser.language = lang;

    // Persist to DB in background only
    if (ctx.dbUser?.id) {
      changeLanguage(ctx.dbUser.id, lang).catch(() => {});
    }

    const t = ctx.t;
    await ctx
      .editMessageText(t('settings.language_changed'), {
        reply_markup: settingsKeyboard(t),
      })
      .catch(() => {});
  });
}
