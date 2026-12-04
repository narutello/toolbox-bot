import { ensureUser } from '../services/user.service.js';
import { getTranslator } from '../locales/index.js';
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

/**
 * Lightweight user middleware.
 * - Answers callbacks immediately
 * - Prefers session language (no DB)
 * - Only hits DB when user is not cached
 * - Inline / channel / my_chat_member get a fast path
 */
export async function userMiddleware(ctx, next) {
  try {
    if (ctx.callbackQuery) {
      ctx.answerCallbackQuery().catch(() => {});
    }

    // Inline queries must not be blocked by DB / reply side-effects
    if (ctx.inlineQuery) {
      ctx.lang = settings.defaultLanguage;
      ctx.t = getTranslator(ctx.lang);
      if (ctx.from) {
        ensureUser(ctx).catch(() => {});
      }
      return next();
    }

    // Channel posts & membership updates: no private user session / DB needed
    if (ctx.channelPost || ctx.editedChannelPost || ctx.myChatMember) {
      ctx.lang = settings.defaultLanguage;
      ctx.t = getTranslator(ctx.lang);
      return next();
    }

    // Language from session first (zero DB)
    const sessionLang = ctx.session?.lang;
    if (sessionLang && settings.supportedLanguages.includes(sessionLang)) {
      ctx.lang = sessionLang;
      ctx.t = getTranslator(sessionLang);
    } else {
      ctx.lang = settings.defaultLanguage;
      ctx.t = getTranslator(ctx.lang);
    }

    // User from cache / DB
    try {
      const user = await ensureUser(ctx);
      if (!user) {
        return next();
      }

      if (user.is_blocked) {
        await ctx.reply(ctx.t('common.blocked')).catch(() => {});
        return;
      }

      ctx.dbUser = user;
      if (!sessionLang && user.language) {
        ctx.lang = user.language;
        ctx.t = getTranslator(ctx.lang);
        if (ctx.session) ctx.session.lang = user.language;
      }
    } catch (err) {
      logger.warn('User lookup failed, continuing without DB user', {
        error: err.message,
      });
      ctx.dbUser = {
        id: 0,
        telegram_id: ctx.from?.id,
        language: ctx.lang,
        role: settings.adminIds.includes(ctx.from?.id) ? 'owner' : 'user',
        is_blocked: false,
      };
    }

    await next();
  } catch (err) {
    const msg = err?.message || String(err);
    if (msg.includes('query is too old') || msg.includes('query ID is invalid')) {
      return;
    }
    logger.error('userMiddleware error', { error: msg });
    throw err;
  }
}

export default userMiddleware;
