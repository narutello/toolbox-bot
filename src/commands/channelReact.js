/**
 * Auto-react to new channel posts with a random emoji.
 * - CHANNEL_REACT_BLACKLIST: never react
 * - CHANNEL_REACT_IDS: if set, only react on these (minus blacklist)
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

  // Blacklist always wins
  if (settings.channelReactBlacklist.includes(id)) return false;

  // Optional allowlist
  const allowed = settings.channelReactIds;
  if (allowed.length && !allowed.includes(id)) return false;

  return true;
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

      const emoji = pickReaction();
      await ctx.api.setMessageReaction(chatId, messageId, [
        { type: 'emoji', emoji },
      ]);

      logger.info('channel reaction set', {
        chatId,
        messageId,
        emoji,
      });
    } catch (err) {
      logger.warn('channel reaction failed', {
        error: err?.message || String(err),
        chatId: ctx.chat?.id,
        messageId: ctx.channelPost?.message_id,
      });
    }
  });
}

export default registerChannelReact;
