/**
 * Log when any bot instance is added / removed / promoted / demoted in a chat.
 * Requires LOG_CHANNEL_ID and that this bot can post there.
 */
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

function escapeHtml(text) {
  if (text == null) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function chatTypeFa(type) {
  if (type === 'channel') return 'کانال';
  if (type === 'supergroup') return 'سوپرگروه';
  if (type === 'group') return 'گروه';
  if (type === 'private') return 'خصوصی';
  return type || '—';
}

function statusLabel(status) {
  const map = {
    member: 'عضو',
    administrator: 'ادمین',
    restricted: 'محدود',
    left: 'خارج',
    kicked: 'اخراج',
  };
  return map[status] || status || '—';
}

function isIn(status) {
  return status === 'member' || status === 'administrator' || status === 'restricted';
}

function isOut(status) {
  return status === 'left' || status === 'kicked';
}

/** @returns {'join'|'leave'|'promote'|'demote'|'kick'|'change'|null} */
function classify(oldS, newS) {
  if (isOut(oldS) && isIn(newS)) return 'join';
  if (isIn(oldS) && newS === 'kicked') return 'kick';
  if (isIn(oldS) && isOut(newS)) return 'leave';
  if (oldS !== 'administrator' && newS === 'administrator') return 'promote';
  if (oldS === 'administrator' && newS === 'member') return 'demote';
  if (oldS === 'administrator' && newS === 'restricted') return 'demote';
  if (oldS !== newS) return 'change';
  return null;
}

function kindHeader(kind) {
  switch (kind) {
    case 'join':
      return '✅ <b>ربات به چت اضافه شد</b>';
    case 'leave':
      return '🚪 <b>ربات از چت خارج شد</b>';
    case 'kick':
      return '🚫 <b>ربات از چت اخراج شد</b>';
    case 'promote':
      return '⬆️ <b>ربات ادمین شد</b>';
    case 'demote':
      return '⬇️ <b>ربات از ادمینی درآمد</b>';
    default:
      return 'ℹ️ <b>تغییر وضعیت ربات در چت</b>';
  }
}

function formatActor(user) {
  if (!user) return '—';
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || '—';
  const uname = user.username ? `@${user.username}` : `id:${user.id}`;
  return `${escapeHtml(name)} (${escapeHtml(uname)})`;
}

function buildMessage(ctx, kind, botLabel) {
  const chat = ctx.chat;
  const upd = ctx.myChatMember;
  const oldS = upd?.old_chat_member?.status;
  const newS = upd?.new_chat_member?.status;
  const botUser = upd?.new_chat_member?.user;
  const title = chat?.title || chat?.username || String(chat?.id);
  const link = chat?.username ? `https://t.me/${chat.username}` : null;
  const botTag = botUser?.username
    ? `@${botUser.username}`
    : botUser?.id
      ? `id:${botUser.id}`
      : botLabel || '—';

  const lines = [
    kindHeader(kind),
    '',
    `🤖 <b>ربات:</b> ${escapeHtml(botTag)}${botLabel ? ` <i>(${escapeHtml(botLabel)})</i>` : ''}`,
    `🏷 <b>نام چت:</b> ${escapeHtml(title)}`,
    `📁 <b>نوع:</b> ${chatTypeFa(chat?.type)}`,
    `🆔 <b>آیدی:</b> <code>${chat?.id}</code>`,
  ];

  if (link) lines.push(`🔗 <b>لینک:</b> ${link}`);
  lines.push(`📌 <b>وضعیت:</b> ${statusLabel(oldS)} → ${statusLabel(newS)}`);
  lines.push(`👤 <b>توسط:</b> ${formatActor(upd?.from)}`);

  return lines.join('\n');
}

/**
 * @param {import('grammy').Bot} bot
 * @param {{ label?: string }} [opts]
 */
export function registerJoinNotify(bot, opts = {}) {
  const botLabel = opts.label || 'main';

  bot.on('my_chat_member', async (ctx) => {
    try {
      const logId = settings.logChannelId;
      if (!logId) return;

      const upd = ctx.myChatMember;
      if (!upd) return;

      const me = upd.new_chat_member?.user;
      if (!me?.is_bot) return;

      const oldS = upd.old_chat_member?.status;
      const newS = upd.new_chat_member?.status;
      const kind = classify(oldS, newS);
      if (!kind) return;

      const text = buildMessage(ctx, kind, botLabel);
      await ctx.api.sendMessage(logId, text, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      });

      logger.info('membership notify sent', {
        bot: botLabel,
        kind,
        chatId: ctx.chat?.id,
        status: `${oldS}->${newS}`,
      });
    } catch (err) {
      logger.warn('membership notify failed', {
        bot: botLabel,
        error: err?.message || String(err),
        chatId: ctx.chat?.id,
      });
    }
  });
}

export default registerJoinNotify;
