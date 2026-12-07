/**
 * Public file share — user sends a file, gets a deep link.
 * Anyone opening https://t.me/<bot>?start=f_<token> receives the file.
 */
import { InlineKeyboard } from 'grammy';
import { createFileShare, getShareByToken, consumeShareDownload } from '../database/repositories/fileShareRepository.js';
import { logger } from '../utils/logger.js';

const DEFAULT_TTL_DAYS = 7;
const DEFAULT_MAX_DOWNLOADS = 100;

function deepLink(username, token) {
  return `https://t.me/${username}?start=f_${token}`;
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

async function sendSharedFile(ctx, share) {
  const id = share.file_id;
  const caption = share.file_name ? `📎 ${share.file_name}` : undefined;
  switch (share.file_type) {
    case 'photo':
      return ctx.replyWithPhoto(id, { caption });
    case 'video':
      return ctx.replyWithVideo(id, { caption });
    case 'audio':
      return ctx.replyWithAudio(id, { caption });
    case 'voice':
      return ctx.replyWithVoice(id);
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

export async function openFileShareTool(ctx) {
  const isFa = (ctx.lang || 'fa') === 'fa';
  ctx.session.pendingFileShare = true;
  ctx.session.pendingTool = null;
  await ctx
    .reply(
      isFa
        ? '<b>📎 اشتراک فایل</b>\n\nفایل را همین‌جا بفرست (سند، عکس، ویدیو، صوت...).\nیک لینک عمومی می‌گیری که هرکس باز کند فایل را دریافت می‌کند.\n\n⏱ اعتبار لینک: ۷ روز\n🔢 حداکثر دانلود: ۱۰۰'
        : '<b>📎 File Share</b>\n\nSend a file here (document, photo, video, audio...).\nYou get a public link — anyone who opens it receives the file.\n\n⏱ Link TTL: 7 days\n🔢 Max downloads: 100',
      { parse_mode: 'HTML' }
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
      const extracted = extractFile(ctx.message);
      if (!extracted) {
        await ctx.reply(isFa ? 'این نوع فایل پشتیبانی نمی‌شود.' : 'This file type is not supported.').catch(() => {});
        return;
      }

      try {
        const expiresAt = new Date(Date.now() + DEFAULT_TTL_DAYS * 24 * 60 * 60 * 1000);
        const share = await createFileShare({
          ...extracted,
          ownerTelegramId: ctx.from.id,
          maxDownloads: DEFAULT_MAX_DOWNLOADS,
          expiresAt,
        });

        const username = ctx.me?.username || (await ctx.api.getMe()).username;
        const link = deepLink(username, share.token);

        ctx.session.pendingFileShare = false;

        const kb = new InlineKeyboard()
          .url(isFa ? '🔗 باز کردن لینک' : '🔗 Open link', link)
          .row()
          .text(isFa ? '📋 کپی لینک' : '📋 Copy link', `fscopy:${share.token}`);

        // copy_text button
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

        await ctx.reply(
          isFa
            ? `<b>✅ لینک آماده شد</b>\n\n📁 <code>${share.file_name || 'file'}</code>\n🔗 <code>${link}</code>\n\n⏱ تا: ${expiresAt.toISOString().slice(0, 10)}\n🔢 حداکثر دانلود: ${DEFAULT_MAX_DOWNLOADS}`
            : `<b>✅ Link ready</b>\n\n📁 <code>${share.file_name || 'file'}</code>\n🔗 <code>${link}</code>\n\n⏱ Until: ${expiresAt.toISOString().slice(0, 10)}\n🔢 Max downloads: ${DEFAULT_MAX_DOWNLOADS}`,
          { parse_mode: 'HTML', reply_markup: copyKb }
        );
      } catch (err) {
        logger.error('file share create failed', { error: err.message });
        await ctx.reply(isFa ? '❌ ساخت لینک ناموفق بود.' : '❌ Failed to create link.').catch(() => {});
      }
    }
  );
}

/** Handle /start f_TOKEN deep links */
export async function handleFileShareStart(ctx, payload) {
  if (!payload || !payload.startsWith('f_')) return false;
  const token = payload.slice(2).trim();
  if (!token || token.length > 32) return false;

  const isFa = (ctx.lang || 'fa') === 'fa';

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
    if (
      existing.max_downloads != null &&
      existing.download_count >= existing.max_downloads
    ) {
      await ctx.reply(isFa ? '❌ سقف دانلود این لینک پر شده است.' : '❌ Download limit reached.');
      return true;
    }

    const share = await consumeShareDownload(token);
    if (!share) {
      await ctx.reply(isFa ? '❌ امکان دریافت فایل نیست.' : '❌ Unable to deliver this file.');
      return true;
    }

    await sendSharedFile(ctx, share);
  } catch (err) {
    logger.error('file share deliver failed', { error: err.message, token });
    await ctx.reply(isFa ? '❌ ارسال فایل ناموفق بود.' : '❌ Failed to send file.').catch(() => {});
  }
  return true;
}

export default registerFileShareTool;
