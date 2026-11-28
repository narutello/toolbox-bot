import { ensureUser } from '../services/user.service.js';
import { getTranslator } from '../locales/index.js';
import { logger } from '../utils/logger.js';

export async function userMiddleware(ctx, next) {
  try {
    const user = await ensureUser(ctx);
    if (!user) {
      return;
    }
    if (user.is_blocked) {
      const t = getTranslator(user.language);
      await ctx.reply(t('common.blocked'));
      return;
    }
    ctx.dbUser = user;
    ctx.lang = user.language || 'fa';
    ctx.t = getTranslator(ctx.lang);
    await next();
  } catch (err) {
    logger.error('userMiddleware error', { error: err.message });
    throw err;
  }
}

export default userMiddleware;
