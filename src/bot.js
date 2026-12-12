import { Bot, session } from 'grammy';
import { settings } from './config/settings.js';
import { logger } from './utils/logger.js';
import { userMiddleware } from './middleware/user.js';
import { rateLimitMiddleware } from './middleware/rateLimit.js';
import { getTranslator } from './locales/index.js';
import './tools/index.js';

import { registerStart } from './commands/start.js';
import { registerHelp } from './commands/help.js';
import { registerMenus } from './commands/menus.js';
import { registerTools } from './commands/tools.js';
import { registerPasswordGenerator } from './commands/passwordGenerator.js';
import { registerHashGenerator } from './commands/hashGenerator.js';
import { registerCaseConverter } from './commands/caseConverter.js';
import { registerBase64Tool } from './commands/base64Tool.js';
import { registerUrlCodecTool } from './commands/urlCodecTool.js';
import { registerJsonTool } from './commands/jsonTool.js';
import { registerRandomStringTool } from './commands/randomStringTool.js';
import { registerRandomNumberTool } from './commands/randomNumberTool.js';
import { registerLoremTool } from './commands/loremTool.js';
import { registerStopwatchTool } from './commands/stopwatchTool.js';
import { registerUnitConverterTool } from './commands/unitConverterTool.js';
import { registerTextDiffTool } from './commands/textDiffTool.js';
import { registerHostCheckTool } from './commands/hostCheckTool.js';
import { registerRedirectChainTool } from './commands/redirectChainTool.js';
import { registerFileShareTool } from './commands/fileShareTool.js';
import { registerAlbumSplitTool } from './commands/albumSplitTool.js';
import { registerQuickActions } from './commands/quickActions.js';
import { registerInlineRates } from './commands/inlineRates.js';
import { registerChannelReact } from './commands/channelReact.js';
import { registerJoinNotify } from './commands/joinNotify.js';
import { registerFavorites } from './commands/favorites.js';
import { registerHistory } from './commands/history.js';
import { registerSettings } from './commands/settings.js';
import { registerAdmin } from './admin/index.js';

/** @param {string} [token] defaults to primary BOT_TOKEN */
export function createBot(token = settings.botToken) {
  const bot = new Bot(token);

  bot.use(
    session({
      initial: () => ({
        pendingTool: null,
        lang: null,
        pwOpts: null,
        pendingPwLength: false,
        pendingHash: false,
        hashText: null,
        pendingCase: false,
        caseText: null,
        pendingBase64: false,
        base64Text: null,
        pendingUrl: false,
        urlText: null,
        pendingJson: false,
        jsonText: null,
        rsOpts: null,
        pendingRsLength: false,
        lastRandomString: null,
        rnOpts: null,
        pendingRnField: null,
        lastRandomNumbers: null,
        loremCount: 1,
        lastLorem: null,
        pendingUnitValue: false,
        unitValue: null,
        unitReversed: false,
        diffStep: null,
        diffA: null,
        diffB: null,
        pendingHostCheck: false,
        hostCheckPreset: 'default',
        pendingRedirectChain: false,
        pendingFileShare: false,
        pendingAlbumSplit: false,
        qa: null,
        lastPassword: null,
        lastHash: null,
      }),
      getSessionKey: (ctx) => {
        if (ctx.from?.id != null) return String(ctx.from.id);
        if (ctx.chat?.id != null) return String(ctx.chat.id);
        return undefined;
      },
    })
  );

  bot.catch((err) => {
    const msg = err.error?.message || String(err.error);
    if (msg.includes('query is too old') || msg.includes('query ID is invalid')) {
      return;
    }
    const ctx = err.ctx;
    logger.error('Bot error', {
      error: msg,
      update: ctx?.update?.update_id,
    });
    try {
      if (ctx?.inlineQuery) return;
      if (ctx?.channelPost || ctx?.editedChannelPost) return;
      if (ctx?.myChatMember) return;
      const t = ctx?.t || getTranslator('fa');
      ctx?.reply(t('common.error')).catch(() => {});
    } catch {
      // ignore
    }
  });

  bot.use(async (ctx, next) => {
    if (ctx.inlineQuery) return next();
    if (ctx.channelPost || ctx.editedChannelPost) return next();
    if (ctx.myChatMember) return next();
    if (settings.maintenanceMode) {
      const fromId = ctx.from?.id;
      if (!settings.adminIds.includes(fromId)) {
        const t = getTranslator('fa');
        await ctx.reply(t('common.maintenance')).catch(() => {});
        return;
      }
    }
    return next();
  });

  bot.use(userMiddleware);
  bot.use(rateLimitMiddleware('general'));

  registerJoinNotify(bot, { label: 'main' });
  registerChannelReact(bot, { label: 'main', staggerOffsetMs: 0 });
  registerInlineRates(bot);

  registerStart(bot);
  registerHelp(bot);
  registerMenus(bot);
  registerPasswordGenerator(bot);
  registerHashGenerator(bot);
  registerCaseConverter(bot);
  registerBase64Tool(bot);
  registerUrlCodecTool(bot);
  registerJsonTool(bot);
  registerRandomStringTool(bot);
  registerRandomNumberTool(bot);
  registerLoremTool(bot);
  registerStopwatchTool(bot);
  registerUnitConverterTool(bot);
  registerTextDiffTool(bot);
  registerHostCheckTool(bot);
  registerRedirectChainTool(bot);
  registerFileShareTool(bot);
  registerAlbumSplitTool(bot);
  registerTools(bot);
  registerFavorites(bot);
  registerHistory(bot);
  registerSettings(bot);
  registerAdmin(bot);

  // After tool handlers so pending flows win; QA only on free messages
  registerQuickActions(bot);

  return bot;
}

export default createBot;
