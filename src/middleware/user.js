import { ensureUser } from '../services/user.service.js';
import { getTranslator } from '../locales/index.js';
import { logger } from '../utils/logger.js';

export async function userMiddleware(ctx, next) {
  try {
    // Answer callback queries ASAP to avoid Telegram timeout on slow hosts
    if (ctx.callbackQuery) {
      ctx.answerCallbackQuery().catch(() => {});
    }

    const user = await ensureUser(ctx);
    if (!user) {
      return;
    }
    if (user.is_blocked) {
      const t = getTranslator(user.language);
      await ctx.reply(t('common.blocked')).catch(() => {});
      return;
    }
    ctx.dbUser = user;
    ctx.lang = user.language || 'fa';
    ctx.t = getTranslator(ctx.lang);
    await next();
  } catch (err) {
    const msg = err?.message || String(err);
    // Ignore expired callback queries (common on slow free DB hosts)
    if (msg.includes('query is too old') || msg.includes('query ID is invalid')) {
      return;
    }
    logger.error('userMiddleware error', { error: msg });
    throw err;
  }
}

export default userMiddleware;
