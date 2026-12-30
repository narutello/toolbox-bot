/**
 * Auto-react to new channel posts after a delay.
 * Timing: delay = DELAY_MS * (FACTOR ^ order)
 *   order 0 = main bot, order 1 = reactor#1, ...
 * Example DELAY=30000 FACTOR=1.5 → 30s, 45s, 67.5s, 101s, ...
 */
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

function reactionList() {
  const list = settings.channelReactEmojis;
  return Array.isArray(list) && list.length ? list : ['❤', '😍', '👍', '🔥', '👏'];
}

function pickReaction(chatId, messageId) {
  const list = reactionList();
  const a = Number(chatId) || 0;
  const b = Number(messageId) || 0;
  const idx = Math.abs(a + b * 31) % list.length;
  return list[idx];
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

/** Geometric (or linear if factor===1) delay from post time */
function computeDelayMs(order) {
  const base = settings.channelReactDelayMs ?? 30_000;
  const factor = settings.channelReactDelayFactor ?? 1.5;
  const o = Math.max(0, Number(order) || 0);

  if (factor <= 1) {
    const stagger = settings.channelReactStaggerMs ?? 0;
    return Math.round(base + o * stagger);
  }

  return Math.round(base * factor ** o);
}

function escapeHtml(text) {
  if (text == null) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function postLink(chat, messageId) {
  const username = chat?.username;
  if (username && messageId) return `https://t.me/${username}/${messageId}`;
  const id = chat?.id;
  if (id != null && messageId && String(id).startsWith('-100')) {
    return `https://t.me/c/${String(id).replace(/^-100/, '')}/${messageId}`;
  }
  return null;
}

function iranTimeStr() {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      dateStyle: 'short',
      timeStyle: 'medium',
      hour12: false,
    }).format(new Date());
  } catch {
    return new Date().toISOString();
  }
}

async function notifyLogChannel(api, payload) {
  const logId = settings.logChannelId;
  if (!logId || !api) return;

  const {
    ok,
    botLabel,
    botUsername,
    chat,
    chatId,
    messageId,
    emoji,
    delayMs,
    error,
  } = payload;

  const title = chat?.title || chat?.username || String(chatId);
  const link = postLink(chat, messageId);
  const botTag = botUsername ? `@${botUsername}` : botLabel || '—';

  const lines = [
    ok ? '✅ <b>ریکشن زده شد</b>' : '❌ <b>ریکشن ناموفق</b>',
    '',
    `🤖 <b>ربات:</b> ${escapeHtml(botTag)} <i>(${escapeHtml(botLabel || '—')})</i>`,
    `📢 <b>کانال:</b> ${escapeHtml(title)}`,
    `🆔 <b>چت:</b> <code>${chatId}</code>`,
    `📨 <b>پیام:</b> <code>${messageId}</code>`,
  ];

  if (link) lines.push(`🔗 <b>لینک:</b> ${escapeHtml(link)}`);
  if (emoji) lines.push(`😊 <b>ایموجی:</b> ${escapeHtml(emoji)}`);
  if (delayMs != null) lines.push(`⏱ <b>تأخیر:</b> ${Math.round(delayMs / 1000)}ث`);
  lines.push(`🕐 <b>زمان:</b> ${escapeHtml(iranTimeStr())}`);
  if (!ok && error) lines.push(`⚠️ <b>خطا:</b> <code>${escapeHtml(error)}</code>`);

  try {
    await api.sendMessage(logId, lines.join('\n'), {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    });
  } catch (err) {
    logger.warn('reaction log channel notify failed', {
      error: err?.message || String(err),
      chatId,
      messageId,
    });
  }
}

/**
 * @param {import('grammy').Bot} bot
 * @param {{ order?: number, label?: string }} [opts]
 */
export function registerChannelReact(bot, opts = {}) {
  const order = Number(opts.order) || 0;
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

      const delayMs = computeDelayMs(order);
      const emoji = pickReaction(chatId, messageId);
      const chat = ctx.chat;

      (async () => {
        let botUsername = null;
        try {
          botUsername = ctx.me?.username || null;
          if (!botUsername) {
            const me = await ctx.api.getMe().catch(() => null);
            botUsername = me?.username || null;
          }
        } catch {
          // ignore
        }

        try {
          if (delayMs > 0) await sleep(delayMs);
          await ctx.api.setMessageReaction(chatId, messageId, [
            { type: 'emoji', emoji },
          ]);
          logger.info('channel reaction set', {
            bot: label,
            order,
            chatId,
            messageId,
            emoji,
            delayMs,
          });
          await notifyLogChannel(ctx.api, {
            ok: true,
            botLabel: label,
            botUsername,
            chat,
            chatId,
            messageId,
            emoji,
            delayMs,
          });
        } catch (err) {
          const error = err?.message || String(err);
          logger.warn('channel reaction failed', {
            bot: label,
            order,
            error,
            chatId,
            messageId,
            delayMs,
          });
          await notifyLogChannel(ctx.api, {
            ok: false,
            botLabel: label,
            botUsername,
            chat,
            chatId,
            messageId,
            emoji,
            delayMs,
            error,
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
