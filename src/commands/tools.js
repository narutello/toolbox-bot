import { getLocalizedTool, getTool } from '../core/registry.js';
import { toolActionKeyboard, escapeHtml } from '../utils/keyboard.js';
import { isFavorite } from '../database/repositories/favoritesRepository.js';
import { recordUsage } from '../database/repositories/historyRepository.js';
import { checkRateLimit, acquireConcurrent, releaseConcurrent } from '../services/rateLimit.service.js';
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';
import { openPasswordGenerator } from './passwordGenerator.js';

const INTERACTIVE_TOOLS = new Set(['password_generator']);

export function registerTools(bot) {
  bot.callbackQuery(/^tool:(.+)$/, async (ctx) => {
    const toolId = ctx.match[1];
    const t = ctx.t;

    if (INTERACTIVE_TOOLS.has(toolId)) {
      if (toolId === 'password_generator') {
        await openPasswordGenerator(ctx);
      }
      return;
    }

    const tool = getLocalizedTool(toolId, ctx.lang);
    if (!tool) {
      await ctx.reply(t('common.not_found')).catch(() => {});
      return;
    }

    let fav = false;
    if (ctx.dbUser?.id) {
      try {
        fav = await Promise.race([
          isFavorite(ctx.dbUser.id, toolId),
          new Promise((r) => setTimeout(() => r(false), 800)),
        ]);
      } catch {
        fav = false;
      }
    }

    const text = `<b>${escapeHtml(tool.name)}</b>\n\n${escapeHtml(tool.description)}`;
    await ctx
      .editMessageText(text, {
        parse_mode: 'HTML',
        reply_markup: toolActionKeyboard(toolId, fav, t),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^run:(.+)$/, async (ctx) => {
    const toolId = ctx.match[1];
    const t = ctx.t;

    if (INTERACTIVE_TOOLS.has(toolId)) {
      if (toolId === 'password_generator') {
        await openPasswordGenerator(ctx);
      }
      return;
    }

    const tool = getLocalizedTool(toolId, ctx.lang);
    if (!tool) {
      await ctx.reply(t('common.not_found')).catch(() => {});
      return;
    }

    ctx.session.pendingTool = toolId;
    await ctx
      .reply(tool.prompt || t('tool.prompt'), {
        parse_mode: 'HTML',
      })
      .catch(() => {});
  });

  bot.on('message:text', async (ctx, next) => {
    if (ctx.session?.pendingPwLength) {
      return next();
    }

    const toolId = ctx.session?.pendingTool;
    if (!toolId) {
      return next();
    }

    const t = ctx.t;
    const input = ctx.message.text;

    if (input.length > settings.maxInputLength) {
      await ctx.reply(t('common.too_long')).catch(() => {});
      return;
    }

    const toolDef = getTool(toolId);
    if (!toolDef) {
      ctx.session.pendingTool = null;
      await ctx.reply(t('common.not_found')).catch(() => {});
      return;
    }

    const limitType = toolDef.expensive ? 'expensive' : 'light';
    const userKey = ctx.dbUser?.id || ctx.from?.id;
    if (!checkRateLimit(userKey, limitType)) {
      await ctx.reply(t('common.rate_limited')).catch(() => {});
      return;
    }

    if (!acquireConcurrent(userKey)) {
      await ctx.reply(t('common.rate_limited')).catch(() => {});
      return;
    }

    const start = Date.now();
    try {
      if (toolDef.validate) {
        const v = toolDef.validate(input);
        if (!v.ok) {
          await ctx
            .reply(t('common.invalid_input') + (v.error ? `\n${v.error}` : ''))
            .catch(() => {});
          return;
        }
      }

      await ctx.reply(t('common.loading')).catch(() => {});

      const result = await toolDef.execute(input, {
        userId: ctx.dbUser?.id,
        lang: ctx.lang,
        t,
      });

      const duration = Date.now() - start;

      if (result.error) {
        await ctx.reply(`❌ ${result.error}`).catch(() => {});
        if (ctx.dbUser?.id) {
          recordUsage(ctx.dbUser.id, toolId, 'failed', duration).catch(() => {});
        }
      } else {
        if (result.photo) {
          await ctx
            .replyWithPhoto(new (await import('grammy')).InputFile(result.photo, 'qr.png'), {
              caption: result.text,
              parse_mode: 'HTML',
            })
            .catch(() => {});
        } else if (result.text) {
          await ctx.reply(result.text, { parse_mode: 'HTML' }).catch(() => {});
        }
        if (ctx.dbUser?.id) {
          recordUsage(ctx.dbUser.id, toolId, 'success', duration).catch(() => {});
        }
      }
    } catch (err) {
      logger.error('Tool execution error', { toolId, error: err.message });
      await ctx.reply(t('common.error')).catch(() => {});
      if (ctx.dbUser?.id) {
        recordUsage(ctx.dbUser.id, toolId, 'failed', Date.now() - start).catch(() => {});
      }
    } finally {
      releaseConcurrent(userKey);
      ctx.session.pendingTool = null;
    }
  });
}
