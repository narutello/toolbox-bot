/**
 * Send a log message when the bot is added to / removed from a group or channel.
 * Requires LOG_CHANNEL_ID in env and bot ability to post there.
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
  return map[status] || status;
}

function isJoined(oldStatus, newStatus) {
  const wasOut = oldStatus === 'left' || oldStatus === 'kicked';
  const isIn = newStatus === 'member' || newStatus === 'administrator' || newStatus === 'restricted';
  return wasOut && isIn;
}

function isLeft(oldStatus, newStatus) {
  const wasIn = oldStatus === 'member' || oldStatus === 'administrator' || oldStatus === 'restricted';
  const isOut = newStatus === 'left' || newStatus === 'kicked';
  return wasIn && isOut;
}

function formatActor(user) {
  if (!user) return '—';
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || '—';
  const uname = user.username ? `@${user.username}` : `id:${user.id}`;
  return `${escapeHtml(name)} (${escapeHtml(uname)})`;
}

function buildMessage(ctx, kind) {
  const chat = ctx.chat;
  const upd = ctx.myChatMember;
  const oldS = upd?.old_chat_member?.status;
  const newS = upd?.new_chat_member?.status;
  const title = chat?.title || chat?.username || String(chat?.id);
  const link = chat?.username ? `https://t.me/${chat.username}` : null;

  const header =
    kind === 'join'
      ? '✅ <b>ربات به چت اضافه شد</b>'
      : '❌ <b>ربات از چت حذف شد</b>';

  const lines = [
    header,
    '',
    `🏷 <b>نام:</b> ${escapeHtml(title)}`,
    `📁 <b>نوع:</b> ${chatTypeFa(chat?.type)}`,
    `🆔 <b>آیدی:</b> <code>${chat?.id}</code>`,
  ];

  if (link) lines.push(`🔗 <b>لینک:</b> ${link}`);
  lines.push(`📌 <b>وضعیت:</b> ${statusLabel(oldS)} → ${statusLabel(newS)}`);
  lines.push(`👤 <b>توسط:</b> ${formatActor(upd?.from)}`);

  return lines.join('\n');
}

export function registerJoinNotify(bot) {
  bot.on('my_chat_member', async (ctx) => {
    try {
      const logId = settings.logChannelId;
      if (!logId) return;

      const upd = ctx.myChatMember;
      if (!upd) return;

      // Only care about the bot itself
      const me = upd.new_chat_member?.user;
      if (!me?.is_bot) return;

      const oldS = upd.old_chat_member?.status;
      const newS = upd.new_chat_member?.status;

      let kind = null;
      if (isJoined(oldS, newS)) kind = 'join';
      else if (isLeft(oldS, newS)) kind = 'leave';
      else return; // promote/demote etc. — skip noise

      const text = buildMessage(ctx, kind);
      await ctx.api.sendMessage(logId, text, {
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      });

      logger.info('join notify sent', {
        kind,
        chatId: ctx.chat?.id,
        status: `${oldS}->${newS}`,
      });
    } catch (err) {
      logger.warn('join notify failed', {
        error: err?.message || String(err),
        chatId: ctx.chat?.id,
      });
    }
  });
}

export default registerJoinNotify;
