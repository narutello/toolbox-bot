/**
 * Auto-react to new channel posts after a delay.
 * All bots (main + reactors) use the SAME emoji for a given post.
 */
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

const REACTIONS = ['❤', '😍', '👍', '🔥', '👏'];

/** Same post => same emoji on every bot instance */
function pickReaction(chatId, messageId) {
  const a = Number(chatId) || 0;
  const b = Number(messageId) || 0;
  // stable non-negative index
  const idx = Math.abs(a + b * 31) % REACTIONS.length;
  return REACTIONS[idx];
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

/**
 * @param {import('grammy').Bot} bot
 * @param {{ staggerOffsetMs?: number, label?: string }} [opts]
 */
export function registerChannelReact(bot, opts = {}) {
  const staggerOffsetMs = Number(opts.staggerOffsetMs) || 0;
  const label = opts.label || 'main';

  bot.on('channel_post', async (ctx) => {
    try {
      const chatId = ctx.chat?.id;
      const messageId = ctx.channelPost?.message_id;
      if (chatId == null || messageId == null) return;
      if (!isAllowedChannel(chatId)) return;

      if (ctx.channelPost?.new_chat_members || ctx.channelPost?.left_chat_member) {
        return;
      }

      const baseDelay = settings.channelReactDelayMs ?? 60_000;
      const delayMs = baseDelay + staggerOffsetMs;
      const emoji = pickReaction(chatId, messageId);

      (async () => {
        try {
          if (delayMs > 0) await sleep(delayMs);
          await ctx.api.setMessageReaction(chatId, messageId, [
            { type: 'emoji', emoji },
          ]);
          logger.info('channel reaction set', {
            bot: label,
            chatId,
            messageId,
            emoji,
            delayMs,
          });
        } catch (err) {
          logger.warn('channel reaction failed', {
            bot: label,
            error: err?.message || String(err),
            chatId,
            messageId,
            delayMs,
          });
        }
      })();
    } catch (err) {
      logger.warn('channel reaction schedule failed', {
        bot: label,
        error: err?.message || String(err),
        chatId: ctx.chat?.id,
        messageId: ctx.channelPost?.message_id,
      });
    }
  });
}

export default registerChannelReact;
