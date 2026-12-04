/**
 * Auto-react to new channel posts with a random emoji after a delay.
 * - CHANNEL_REACT_BLACKLIST: never react
 * - CHANNEL_REACT_IDS: if set, only react on these (minus blacklist)
 * - CHANNEL_REACT_DELAY_MS: wait before reacting (default 60000)
 */
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

/** Telegram-supported reaction emoji set */
const REACTIONS = ['❤', '😍', '👍', '🔥', '👏'];

function pickReaction() {
  return REACTIONS[Math.floor(Math.random() * REACTIONS.length)];
}

function isAllowedChannel(chatId) {
  const id = Number(chatId);
  if (Number.isNaN(id)) return false;

  if (settings.channelReactBlacklist.includes(id)) return false;

  const allowed = settings.channelReactIds;
  if (allowed.length && !allowed.includes(id)) return false;

  return true;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function registerChannelReact(bot) {
  bot.on('channel_post', async (ctx) => {
    try {
      const chatId = ctx.chat?.id;
      const messageId = ctx.channelPost?.message_id;
      if (chatId == null || messageId == null) return;
      if (!isAllowedChannel(chatId)) return;

      if (ctx.channelPost?.new_chat_members || ctx.channelPost?.left_chat_member) {
        return;
      }

      const delayMs = settings.channelReactDelayMs ?? 60_000;
      const emoji = pickReaction();

      // Fire-and-forget so handler returns quickly; reaction happens after delay
      (async () => {
        try {
          if (delayMs > 0) await sleep(delayMs);
          await ctx.api.setMessageReaction(chatId, messageId, [
            { type: 'emoji', emoji },
          ]);
          logger.info('channel reaction set', {
            chatId,
            messageId,
            emoji,
            delayMs,
          });
        } catch (err) {
          logger.warn('channel reaction failed', {
            error: err?.message || String(err),
            chatId,
            messageId,
            delayMs,
          });
        }
      })();
    } catch (err) {
      logger.warn('channel reaction schedule failed', {
        error: err?.message || String(err),
        chatId: ctx.chat?.id,
        messageId: ctx.channelPost?.message_id,
      });
    }
  });
}

export default registerChannelReact;
