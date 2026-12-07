/**
 * Public file share with runtime config (admin UI) + optional message auto-delete.
 */
import { InlineKeyboard } from 'grammy';
import { getFileShareConfig } from '../services/fileShareConfig.js';
import { isAdmin } from '../services/user.service.js';
import {
  createFileShare,
  getShareByToken,
  consumeShareDownload,
  deactivateShareByToken,
} from '../database/repositories/fileShareRepository.js';
import { logger } from '../utils/logger.js';

function deepLink(username, token) {
  return `https://t.me/${username}?start=f_${token}`;
}

function escapeHtml(text) {
  if (text == null) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBytes(n) {
  if (n == null || Number.isNaN(Number(n))) return null;
  const b = Number(n);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function extractFile(msg) {
  if (msg.document) {
    const d = msg.document;
    return {
      fileId: d.file_id,
      fileUniqueId: d.file_unique_id,
      fileType: 'document',
      fileName: d.file_name || 'file',
      mimeType: d.mime_type || null,
      fileSize: d.file_size ?? null,
    };
  }
  if (msg.photo?.length) {
    const p = msg.photo[msg.photo.length - 1];
    return {
      fileId: p.file_id,
      fileUniqueId: p.file_unique_id,
      fileType: 'photo',
      fileName: 'photo.jpg',
      mimeType: 'image/jpeg',
      fileSize: p.file_size ?? null,
    };
  }
  if (msg.video) {
    const v = msg.video;
    return {
      fileId: v.file_id,
      fileUniqueId: v.file_unique_id,
      fileType: 'video',
      fileName: v.file_name || 'video.mp4',
      mimeType: v.mime_type || null,
      fileSize: v.file_size ?? null,
    };
  }
  if (msg.audio) {
    const a = msg.audio;
    return {
      fileId: a.file_id,
      fileUniqueId: a.file_unique_id,
      fileType: 'audio',
      fileName: a.file_name || a.title || 'audio',
      mimeType: a.mime_type || null,
      fileSize: a.file_size ?? null,
    };
  }
  if (msg.voice) {
    const v = msg.voice;
    return {
      fileId: v.file_id,
      fileUniqueId: v.file_unique_id,
      fileType: 'voice',
      fileName: 'voice.ogg',
      mimeType: v.mime_type || null,
      fileSize: v.file_size ?? null,
    };
  }
  if (msg.animation) {
    const a = msg.animation;
    return {
      fileId: a.file_id,
      fileUniqueId: a.file_unique_id,
      fileType: 'animation',
      fileName: a.file_name || 'animation.gif',
      mimeType: a.mime_type || null,
      fileSize: a.file_size ?? null,
    };
  }
  if (msg.sticker) {
    const s = msg.sticker;
    return {
      fileId: s.file_id,
      fileUniqueId: s.file_unique_id,
      fileType: 'sticker',
      fileName: 'sticker',
      mimeType: null,
      fileSize: s.file_size ?? null,
    };
  }
  if (msg.video_note) {
    const v = msg.video_note;
    return {
      fileId: v.file_id,
      fileUniqueId: v.file_unique_id,
      fileType: 'video_note',
      fileName: 'video_note',
      mimeType: null,
      fileSize: v.file_size ?? null,
    };
  }
  return null;
}

function extractSourceMeta(msg) {
  const caption = msg.caption || msg.text || null;
  let title = null;
  let username = null;
  let chatId = null;
  let messageId = null;
  let date = null;
  let kind = null;

  const origin = msg.forward_origin;
  if (origin) {
    if (origin.type === 'channel') {
      kind = 'channel';
      title = origin.chat?.title || null;
      username = origin.chat?.username || null;
      chatId = origin.chat?.id ?? null;
      messageId = origin.message_id ?? null;
      date = origin.date ?? null;
    } else if (origin.type === 'chat') {
      kind = 'group';
      title = origin.sender_chat?.title || origin.chat?.title || null;
      username = origin.sender_chat?.username || origin.chat?.username || null;
      chatId = origin.sender_chat?.id ?? origin.chat?.id ?? null;
      messageId = origin.message_id ?? null;
      date = origin.date ?? null;
    } else if (origin.type === 'user') {
      kind = 'user';
      const u = origin.sender_user;
      title = [u?.first_name, u?.last_name].filter(Boolean).join(' ') || null;
      username = u?.username || null;
      chatId = u?.id ?? null;
      date = origin.date ?? null;
    } else if (origin.type === 'hidden_user') {
      kind = 'hidden';
      title = origin.sender_user_name || null;
      date = origin.date ?? null;
    }
  } else if (msg.forward_from_chat) {
    const ch = msg.forward_from_chat;
    kind = ch.type === 'channel' ? 'channel' : 'group';
    title = ch.title || null;
    username = ch.username || null;
    chatId = ch.id ?? null;
    messageId = msg.forward_from_message_id ?? null;
    date = msg.forward_date ?? null;
  } else if (msg.forward_from) {
    kind = 'user';
    const u = msg.forward_from;
    title = [u.first_name, u.last_name].filter(Boolean).join(' ') || null;
    username = u.username || null;
    chatId = u.id ?? null;
    date = msg.forward_date ?? null;
  } else if (msg.forward_sender_name) {
    kind = 'hidden';
    title = msg.forward_sender_name;
    date = msg.forward_date ?? null;
  }

  let link = null;
  if (username && messageId) {
    link = `https://t.me/${username}/${messageId}`;
  } else if (chatId && messageId && String(chatId).startsWith('-100')) {
    const internal = String(chatId).replace(/^-100/, '');
    link = `https://t.me/c/${internal}/${messageId}`;
  }

  if (!kind && !caption) return null;
  return { kind, title, username, chatId, messageId, date, link, caption: caption || null };
}

function buildDeliveryCaption(share) {
  const parts = [];
  if (share.file_name) parts.push(`📎 ${share.file_name}`);
  const meta = share.source_meta;
  if (meta && typeof meta === 'object') {
    if (meta.title) {
      const uname = meta.username ? ` (@${meta.username})` : '';
      parts.push(`📢 ${meta.title}${uname}`);
    }
    if (meta.link) parts.push(`🔗 ${meta.link}`);
    if (meta.caption) parts.push(String(meta.caption).slice(0, 800));
  } else if (share.caption) {
    parts.push(String(share.caption).slice(0, 800));
  }
  const text = parts.join('\n');
  return text ? text.slice(0, 1024) : undefined;
}

async function sendSharedFile(ctx, share) {
  const id = share.file_id;
  const caption = buildDeliveryCaption(share);
  switch (share.file_type) {
    case 'photo':
      return ctx.replyWithPhoto(id, { caption });
    case 'video':
      return ctx.replyWithVideo(id, { caption });
    case 'audio':
      return ctx.replyWithAudio(id, { caption });
    case 'voice':
      return ctx.replyWithVoice(id, { caption });
    case 'animation':
      return ctx.replyWithAnimation(id, { caption });
    case 'sticker':
      return ctx.replyWithSticker(id);
    case 'video_note':
      return ctx.replyWithVideoNote(id);
    case 'document':
    default:
      return ctx.replyWithDocument(id, { caption });
  }
}

function scheduleMessageDelete(api, chatId, messageId, afterSec) {
  if (!afterSec || afterSec <= 0 || !chatId || !messageId) return;
  setTimeout(() => {
    api.deleteMessage(chatId, messageId).catch(() => {});
  }, afterSec * 1000);
}

function formatSourceBlock(source, isFa) {
  if (!source) return '';
  const lines = [];
  if (source.title) {
    const uname = source.username ? ` (@${source.username})` : '';
    lines.push(
      isFa
        ? `📢 <b>منبع:</b> ${escapeHtml(source.title)}${escapeHtml(uname)}`
        : `📢 <b>Source:</b> ${escapeHtml(source.title)}${escapeHtml(uname)}`
    );
  }
  if (source.link) {
    lines.push(isFa ? `🔗 <b>پست:</b> ${escapeHtml(source.link)}` : `🔗 <b>Post:</b> ${escapeHtml(source.link)}`);
  }
  if (source.caption) {
    const c = escapeHtml(String(source.caption).slice(0, 300));
    lines.push(isFa ? `💬 <b>کپشن:</b> ${c}` : `💬 <b>Caption:</b> ${c}`);
  }
  return lines.length ? '\n' + lines.join('\n') : '';
}

async function limitsText(isFa) {
  const c = await getFileShareConfig();
  const ttl =
    c.ttlDays === 0 ? (isFa ? 'بدون انقضا' : 'never') : isFa ? `${c.ttlDays} روز` : `${c.ttlDays}d`;
  const max =
    c.maxDownloads === 0 ? (isFa ? 'نامحدود' : 'unlimited') : String(c.maxDownloads);
  const msgDel =
    c.messageDeleteAfterSecSec > 0
      ? isFa
        ? `${c.messageDeleteAfterSec} ثانیه بعد از ارسال`
        : `${c.messageDeleteAfterSec}s after send`
      : isFa
        ? 'خاموش'
        : 'off';
  const linkDel = c.deleteAfterSend
    ? isFa
      ? 'بله (لینک بعد از ارسال باطل)'
      : 'yes (link dies after delivery)'
    : isFa
      ? 'خیر'
      : 'no';

  return isFa
    ? `⏱ اعتبار: ${ttl}\n🔢 حداکثر دانلود: ${max}\n🧹 حذف پیام فایل ربات: ${msgDel}\n🗑 باطل شدن لینک: ${linkDel}`
    : `⏱ TTL: ${ttl}\n🔢 Max downloads: ${max}\n🧹 Delete bot file msg: ${msgDel}\n🗑 Invalidate link: ${linkDel}`;
}

export async function openFileShareTool(ctx) {
  const isFa = (ctx.lang || 'fa') === 'fa';
  const c = await getFileShareConfig();
  if (!c.enabled) {
    await ctx
      .reply(isFa ? '❌ اشتراک فایل فعلاً غیرفعال است.' : '❌ File share is currently disabled.')
      .catch(() => {});
    return true;
  }

  ctx.session.pendingFileShare = true;
  ctx.session.pendingTool = null;
  const limits = await limitsText(isFa);

  const kb = new InlineKeyboard();
  if (isAdmin(ctx.dbUser)) {
    kb.text(isFa ? '⚙️ تنظیمات اشتراک فایل' : '⚙️ File share settings', 'admin:fileshare');
  }

  await ctx
    .reply(
      isFa
        ? `<b>📎 اشتراک فایل</b>\n\nفایل را بفرست یا از کانال/گروه <b>فوروارد</b> کن.\n\n${limits}`
        : `<b>📎 File Share</b>\n\nSend a file or <b>forward</b> from a channel/group.\n\n${limits}`,
      {
        parse_mode: 'HTML',
        reply_markup: kb.inline_keyboard.length ? kb : undefined,
      }
    )
    .catch(() => {});
  return true;
}

export function registerFileShareTool(bot) {
  bot.on(
    [
      'message:document',
      'message:photo',
      'message:video',
      'message:audio',
      'message:voice',
      'message:animation',
      'message:sticker',
      'message:video_note',
    ],
    async (ctx, next) => {
      if (!ctx.session?.pendingFileShare) return next();

      const isFa = (ctx.lang || 'fa') === 'fa';
      const c = await getFileShareConfig();

      if (!c.enabled) {
        ctx.session.pendingFileShare = false;
        await ctx
          .reply(isFa ? '❌ اشتراک فایل فعلاً غیرفعال است.' : '❌ File share is currently disabled.')
          .catch(() => {});
        return;
      }

      const extracted = extractFile(ctx.message);
      if (!extracted) {
        await ctx
          .reply(isFa ? 'این نوع فایل پشتیبانی نمی‌شود.' : 'This file type is not supported.')
          .catch(() => {});
        return;
      }

      const source = extractSourceMeta(ctx.message);

      try {
        const expiresAt =
          c.ttlDays > 0 ? new Date(Date.now() + c.ttlDays * 24 * 60 * 60 * 1000) : null;
        const maxDownloads = c.maxDownloads > 0 ? c.maxDownloads : null;

        const share = await createFileShare({
          ...extracted,
          ownerTelegramId: ctx.from.id,
          maxDownloads,
          expiresAt,
          caption: source?.caption || ctx.message.caption || null,
          sourceMeta: source,
        });

        const username = ctx.me?.username || (await ctx.api.getMe()).username;
        const link = deepLink(username, share.token);
        ctx.session.pendingFileShare = false;

        const sizeStr = formatBytes(extracted.fileSize);
        const sizeLine = sizeStr
          ? isFa
            ? `\n📦 حجم: ${sizeStr}`
            : `\n📦 Size: ${sizeStr}`
          : '';
        const typeLine = isFa
          ? `\n📂 نوع: <code>${escapeHtml(extracted.fileType)}</code>`
          : `\n📂 Type: <code>${escapeHtml(extracted.fileType)}</code>`;

        const copyKb = {
          inline_keyboard: [
            [{ text: isFa ? '🔗 باز کردن لینک' : '🔗 Open link', url: link }],
            [
              {
                text: isFa ? '📋 کپی لینک' : '📋 Copy link',
                copy_text: { text: link.slice(0, 256) },
                style: 'success',
              },
            ],
          ],
        };

        const ttlLine =
          expiresAt == null
            ? isFa
              ? '⏱ بدون انقضا'
              : '⏱ Never expires'
            : isFa
              ? `⏱ تا: ${expiresAt.toISOString().slice(0, 10)}`
              : `⏱ Until: ${expiresAt.toISOString().slice(0, 10)}`;

        const maxLine =
          maxDownloads == null
            ? isFa
              ? '🔢 دانلود: نامحدود'
              : '🔢 Downloads: unlimited'
            : isFa
              ? `🔢 حداکثر دانلود: ${maxDownloads}`
              : `🔢 Max downloads: ${maxDownloads}`;

        const msgDelLine =
          c.messageDeleteAfterSec > 0
            ? isFa
              ? `🧹 پیام فایل ربات بعد از ${c.messageDeleteAfterSec}ث حذف می‌شود`
              : `🧹 Bot file message deleted after ${c.messageDeleteAfterSec}s`
            : '';

        await ctx.reply(
          isFa
            ? `<b>✅ لینک آماده شد</b>\n\n📁 <code>${escapeHtml(share.file_name || 'file')}</code>${typeLine}${sizeLine}${formatSourceBlock(source, true)}\n\n🔗 <code>${escapeHtml(link)}</code>\n\n${ttlLine}\n${maxLine}${msgDelLine ? '\n' + msgDelLine : ''}`
            : `<b>✅ Link ready</b>\n\n📁 <code>${escapeHtml(share.file_name || 'file')}</code>${typeLine}${sizeLine}${formatSourceBlock(source, false)}\n\n🔗 <code>${escapeHtml(link)}</code>\n\n${ttlLine}\n${maxLine}${msgDelLine ? '\n' + msgDelLine : ''}`,
          { parse_mode: 'HTML', reply_markup: copyKb }
        );
      } catch (err) {
        logger.error('file share create failed', { error: err.message });
        await ctx.reply(isFa ? '❌ ساخت لینک ناموفق بود.' : '❌ Failed to create link.').catch(() => {});
      }
    }
  );
}

export async function handleFileShareStart(ctx, payload) {
  if (!payload || !payload.startsWith('f_')) return false;
  const token = payload.slice(2).trim();
  if (!token || token.length > 32) return false;

  const isFa = (ctx.lang || 'fa') === 'fa';
  const c = await getFileShareConfig();

  if (!c.enabled) {
    await ctx.reply(isFa ? '❌ اشتراک فایل فعلاً غیرفعال است.' : '❌ File share is currently disabled.');
    return true;
  }

  try {
    const existing = await getShareByToken(token);
    if (!existing || !existing.is_active) {
      await ctx.reply(isFa ? '❌ لینک نامعتبر یا غیرفعال است.' : '❌ Invalid or inactive link.');
      return true;
    }
    if (existing.expires_at && new Date(existing.expires_at) <= new Date()) {
      await ctx.reply(isFa ? '❌ اعتبار این لینک تمام شده است.' : '❌ This link has expired.');
      return true;
    }
    if (existing.max_downloads != null && existing.download_count >= existing.max_downloads) {
      await ctx.reply(isFa ? '❌ سقف دانلود این لینک پر شده است.' : '❌ Download limit reached.');
      return true;
    }

    const share = await consumeShareDownload(token);
    if (!share) {
      await ctx.reply(isFa ? '❌ امکان دریافت فایل نیست.' : '❌ Unable to deliver this file.');
      return true;
    }

    const sent = await sendSharedFile(ctx, share);

    // Auto-delete the message the bot just sent (delivered file)
    if (c.messageDeleteAfterSec > 0 && sent?.message_id) {
      scheduleMessageDelete(ctx.api, ctx.chat.id, sent.message_id, c.messageDeleteAfterSec);
    }

    if (c.deleteAfterSend) {
      await deactivateShareByToken(token).catch(() => {});
    }
  } catch (err) {
    logger.error('file share deliver failed', { error: err.message, token });
    await ctx.reply(isFa ? '❌ ارسال فایل ناموفق بود.' : '❌ Failed to send file.').catch(() => {});
  }
  return true;
}

export default registerFileShareTool;
