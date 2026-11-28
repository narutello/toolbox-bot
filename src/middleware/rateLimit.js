import { checkRateLimit } from '../services/rateLimit.service.js';
import { getTranslator } from '../locales/index.js';

export function rateLimitMiddleware(type = 'general') {
  return async (ctx, next) => {
    const userId = ctx.dbUser?.id || ctx.from?.id;
    if (!userId) return next();

    if (!checkRateLimit(userId, type)) {
      const t = ctx.t || getTranslator('fa');
      await ctx.reply(t('common.rate_limited'));
      return;
    }
    return next();
  };
}

export default rateLimitMiddleware;
