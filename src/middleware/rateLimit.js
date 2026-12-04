import { checkRateLimit } from '../services/rateLimit.service.js';
import { getTranslator } from '../locales/index.js';

export function rateLimitMiddleware(type = 'general') {
  return async (ctx, next) => {
    // Lightweight / system updates — never block
    if (ctx.inlineQuery) return next();
    if (ctx.channelPost || ctx.editedChannelPost) return next();
    if (ctx.myChatMember) return next();

    const userId = ctx.dbUser?.id || ctx.from?.id;
    if (!userId) return next();

    if (!checkRateLimit(userId, type)) {
      const t = ctx.t || getTranslator('fa');
      await ctx.reply(t('common.rate_limited')).catch(() => {});
      return;
    }
    return next();
  };
}

export default rateLimitMiddleware;
