import { getLocalizedTool, getTool } from '../core/registry.js';
import { toolActionKeyboard, escapeHtml } from '../utils/keyboard.js';
import { isFavorite } from '../database/repositories/favoritesRepository.js';
import { isToolEnabled } from '../database/repositories/toolsRepository.js';
import { recordUsage } from '../database/repositories/historyRepository.js';
import { checkRateLimit, acquireConcurrent, releaseConcurrent } from '../services/rateLimit.service.js';
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

export function registerTools(bot) {
  // Show tool info
  bot.callbackQuery(/^tool:(.+)$/, async (ctx) => {
    const toolId = ctx.match[1];
    const t = ctx.t;
    await ctx.answerCallbackQuery();

    const tool = getLocalizedTool(toolId, ctx.lang);
    if (!tool) {
      await ctx.reply(t('common.not_found'));
      return;
    }

    const enabled = await isToolEnabled(toolId);
    if (!enabled) {
      await ctx.editMessageText(t('tool.disabled'), {
        reply_markup: toolActionKeyboard(toolId, false, t),
      });
      return;
    }

    const fav = await isFavorite(ctx.dbUser.id, toolId);
    const text = `<b>${escapeHtml(tool.name)}</b>\n\n${escapeHtml(tool.description)}`;
    await ctx.editMessageText(text, {
      parse_mode: 'HTML',
      reply_markup: toolActionKeyboard(toolId, fav, t),
    });
  });

  // Run tool -> ask for input
  bot.callbackQuery(/^run:(.+)$/, async (ctx) => {
    const toolId = ctx.match[1];
    const t = ctx.t;
    await ctx.answerCallbackQuery();

    const tool = getLocalizedTool(toolId, ctx.lang);
    if (!tool) {
      await ctx.reply(t('common.not_found'));
      return;
    }

    ctx.session.pendingTool = toolId;
    await ctx.reply(tool.prompt || t('tool.prompt'), {
      parse_mode: 'HTML',
    });
  });

  // Handle text input when a tool is pending
  bot.on('message:text', async (ctx, next) => {
    const toolId = ctx.session?.pendingTool;
    if (!toolId) {
      return next();
    }

    const t = ctx.t;
    const input = ctx.message.text;

    if (input.length > settings.maxInputLength) {
      await ctx.reply(t('common.too_long'));
      return;
    }

    const toolDef = getTool(toolId);
    if (!toolDef) {
      ctx.session.pendingTool = null;
      await ctx.reply(t('common.not_found'));
      return;
    }

    // Rate limit by type
    const limitType = toolDef.expensive ? 'expensive' : 'light';
    if (!checkRateLimit(ctx.dbUser.id, limitType)) {
      await ctx.reply(t('common.rate_limited'));
      return;
    }

    if (!acquireConcurrent(ctx.dbUser.id)) {
      await ctx.reply(t('common.rate_limited'));
      return;
    }

    const start = Date.now();
    try {
      if (toolDef.validate) {
        const v = toolDef.validate(input);
        if (!v.ok) {
          await ctx.reply(t('common.invalid_input') + (v.error ? `\n${v.error}` : ''));
          return;
        }
      }

      await ctx.reply(t('common.loading'));

      const result = await toolDef.execute(input, {
        userId: ctx.dbUser.id,
        lang: ctx.lang,
        t,
      });

      const duration = Date.now() - start;

      if (result.error) {
        await ctx.reply(`❌ ${result.error}`);
        await recordUsage(ctx.dbUser.id, toolId, 'failed', duration);
      } else {
        if (result.photo) {
          await ctx.replyWithPhoto(new (await import('grammy')).InputFile(result.photo, 'qr.png'), {
            caption: result.text,
            parse_mode: 'HTML',
          });
        } else if (result.text) {
          await ctx.reply(result.text, { parse_mode: 'HTML' });
        }
        await recordUsage(ctx.dbUser.id, toolId, 'success', duration);
      }
    } catch (err) {
      logger.error('Tool execution error', { toolId, error: err.message });
      await ctx.reply(t('common.error'));
      await recordUsage(ctx.dbUser.id, toolId, 'failed', Date.now() - start);
    } finally {
      releaseConcurrent(ctx.dbUser.id);
      ctx.session.pendingTool = null;
    }
  });
}
