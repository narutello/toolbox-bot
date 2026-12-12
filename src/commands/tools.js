import { InlineKeyboard } from 'grammy';
import { getLocalizedTool, getTool } from '../core/registry.js';
import { recordUsage } from '../database/repositories/historyRepository.js';
import { checkRateLimit, acquireConcurrent, releaseConcurrent } from '../services/rateLimit.service.js';
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';
import { openPasswordGenerator } from './passwordGenerator.js';
import { openHashGenerator } from './hashGenerator.js';
import { openCaseConverter } from './caseConverter.js';
import { openBase64Tool } from './base64Tool.js';
import { openUrlCodecTool } from './urlCodecTool.js';
import { openJsonTool } from './jsonTool.js';
import { openRandomStringTool } from './randomStringTool.js';
import { openRandomNumberTool } from './randomNumberTool.js';
import { openLoremTool } from './loremTool.js';
import { openStopwatchTool } from './stopwatchTool.js';
import { openUnitConverterTool } from './unitConverterTool.js';
import { openTextDiffTool } from './textDiffTool.js';
import { openHostCheckTool } from './hostCheckTool.js';
import { openRedirectChainTool } from './redirectChainTool.js';
import { openFileShareTool } from './fileShareTool.js';
import { openAlbumSplitTool } from './albumSplitTool.js';

function copyKeyboard(copyText, lang = 'fa') {
  const label = lang === 'fa' ? '📋 کپی' : '📋 Copy';
  return new InlineKeyboard([
    [{ text: label, copy_text: { text: copyText }, style: 'success' }],
  ]);
}

async function openInteractive(ctx, toolId) {
  if (toolId === 'password_generator') return openPasswordGenerator(ctx);
  if (toolId === 'hash_generator') return openHashGenerator(ctx);
  if (toolId === 'case_converter') return openCaseConverter(ctx);
  if (toolId === 'base64') return openBase64Tool(ctx);
  if (toolId === 'url_codec') return openUrlCodecTool(ctx);
  if (toolId === 'json_formatter' || toolId === 'json_validator' || toolId === 'json_minifier') {
    return openJsonTool(ctx);
  }
  if (toolId === 'random_string') return openRandomStringTool(ctx);
  if (toolId === 'random_number') return openRandomNumberTool(ctx);
  if (toolId === 'lorem_ipsum') return openLoremTool(ctx);
  if (toolId === 'stopwatch') return openStopwatchTool(ctx);
  if (toolId === 'unit_converter') return openUnitConverterTool(ctx);
  if (toolId === 'text_diff') return openTextDiffTool(ctx);
  if (toolId === 'host_check') return openHostCheckTool(ctx);
  if (toolId === 'redirect_chain') return openRedirectChainTool(ctx);
  if (toolId === 'file_share') return openFileShareTool(ctx);
  if (toolId === 'album_split') return openAlbumSplitTool(ctx);
  if (toolId === 'percentage') {
    const isFa = (ctx.lang || 'fa') === 'fa';
    ctx.session.pendingTool = 'percentage';
    await ctx
      .reply(
        isFa
          ? '<b>📊 محاسبه درصد</b>\n\nیکی از این فرمت‌ها را بفرست:\n• <code>20% of 150</code>\n• <code>30 از 200</code>\n• <code>150 + 20%</code>'
          : '<b>📊 Percentage</b>\n\nSend one of:\n• <code>20% of 150</code>\n• <code>30 of 200</code>\n• <code>150 + 20%</code>',
        { parse_mode: 'HTML' }
      )
      .catch(() => {});
    return true;
  }
  return false;
}

export function registerTools(bot) {
  bot.callbackQuery(/^tool:(.+)$/, async (ctx) => {
    const toolId = ctx.match[1];
    const t = ctx.t;
    if ((await openInteractive(ctx, toolId)) !== false) return;

    const tool = getLocalizedTool(toolId, ctx.lang);
    if (!tool) {
      await ctx.reply(t('common.not_found')).catch(() => {});
      return;
    }

    ctx.session.pendingTool = toolId;
    await ctx
      .reply(tool.prompt || t('tool.prompt'), { parse_mode: 'HTML' })
      .catch(() => {});
  });

  bot.callbackQuery(/^run:(.+)$/, async (ctx) => {
    const toolId = ctx.match[1];
    const t = ctx.t;
    if ((await openInteractive(ctx, toolId)) !== false) return;

    const tool = getLocalizedTool(toolId, ctx.lang);
    if (!tool) {
      await ctx.reply(t('common.not_found')).catch(() => {});
      return;
    }

    ctx.session.pendingTool = toolId;
    await ctx
      .reply(tool.prompt || t('tool.prompt'), { parse_mode: 'HTML' })
      .catch(() => {});
  });

  bot.on('message:text', async (ctx, next) => {
    if (
      ctx.session?.pendingPwLength ||
      ctx.session?.pendingHash ||
      ctx.session?.pendingCase ||
      ctx.session?.pendingBase64 ||
      ctx.session?.pendingUrl ||
      ctx.session?.pendingJson ||
      ctx.session?.pendingRsLength ||
      ctx.session?.pendingRnField ||
      ctx.session?.pendingUnitValue ||
      ctx.session?.pendingHostCheck ||
      ctx.session?.pendingRedirectChain ||
      ctx.session?.pendingFileShare ||
      ctx.session?.pendingAlbumSplit ||
      (ctx.session?.diffStep && ctx.session.diffStep !== 'done')
    ) {
      return next();
    }

    const toolId = ctx.session?.pendingTool;
    if (!toolId) return next();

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
        userId: ctx.dbUser?.id || ctx.from?.id,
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
          const opts = { parse_mode: 'HTML' };
          if (result.copyText) {
            opts.reply_markup = copyKeyboard(result.copyText, ctx.lang || 'fa');
          }
          await ctx.reply(result.text, opts).catch(() => {});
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
