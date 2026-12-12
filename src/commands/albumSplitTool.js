/**
 * Split a Telegram media group (album) into separate messages with size info.
 */
import { logger } from '../utils/logger.js';

/** @type {Map<string, { items: any[], timer: any, ctx: any, isFa: boolean }>} */
const buffers = new Map();

const FLUSH_MS = 900;

function formatBytes(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const b = Number(n);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function extractMedia(msg) {
  if (msg.photo?.length) {
    const p = msg.photo[msg.photo.length - 1];
    return {
      kind: 'photo',
      fileId: p.file_id,
      fileSize: p.file_size ?? null,
      width: p.width,
      height: p.height,
      caption: msg.caption || null,
    };
  }
  if (msg.video) {
    const v = msg.video;
    return {
      kind: 'video',
      fileId: v.file_id,
      fileSize: v.file_size ?? null,
      width: v.width,
      height: v.height,
      duration: v.duration,
      fileName: v.file_name || null,
      mimeType: v.mime_type || null,
      caption: msg.caption || null,
    };
  }
  if (msg.document) {
    const d = msg.document;
    return {
      kind: 'document',
      fileId: d.file_id,
      fileSize: d.file_size ?? null,
      fileName: d.file_name || null,
      mimeType: d.mime_type || null,
      caption: msg.caption || null,
    };
  }
  if (msg.audio) {
    const a = msg.audio;
    return {
      kind: 'audio',
      fileId: a.file_id,
      fileSize: a.file_size ?? null,
      fileName: a.file_name || a.title || null,
      duration: a.duration,
      mimeType: a.mime_type || null,
      caption: msg.caption || null,
    };
  }
  if (msg.animation) {
    const a = msg.animation;
    return {
      kind: 'animation',
      fileId: a.file_id,
      fileSize: a.file_size ?? null,
      fileName: a.file_name || null,
      caption: msg.caption || null,
    };
  }
  return null;
}

function buildCaption(item, index, total, isFa) {
  const parts = [];
  parts.push(isFa ? `📎 فایل ${index}/${total}` : `📎 File ${index}/${total}`);
  parts.push(isFa ? `📦 حجم: ${formatBytes(item.fileSize)}` : `📦 Size: ${formatBytes(item.fileSize)}`);
  if (item.kind === 'video' || item.kind === 'photo') {
    if (item.width && item.height) {
      parts.push(isFa ? `🖼 ${item.width}×${item.height}` : `🖼 ${item.width}×${item.height}`);
    }
  }
  if (item.duration != null) {
    parts.push(isFa ? `⏱ ${item.duration}ث` : `⏱ ${item.duration}s`);
  }
  if (item.fileName) parts.push(`📄 ${item.fileName}`);
  if (item.mimeType) parts.push(`🏷️ ${item.mimeType}`);
  if (item.caption) parts.push(String(item.caption).slice(0, 800));
  return parts.join('\n').slice(0, 1024);
}

async function sendOne(ctx, item, index, total, isFa) {
  const caption = buildCaption(item, index, total, isFa);
  switch (item.kind) {
    case 'photo':
      return ctx.replyWithPhoto(item.fileId, { caption });
    case 'video':
      return ctx.replyWithVideo(item.fileId, { caption });
    case 'audio':
      return ctx.replyWithAudio(item.fileId, { caption });
    case 'animation':
      return ctx.replyWithAnimation(item.fileId, { caption });
    case 'document':
    default:
      return ctx.replyWithDocument(item.fileId, { caption });
  }
}

async function flushBuffer(key) {
  const buf = buffers.get(key);
  if (!buf) return;
  buffers.delete(key);
  if (buf.timer) clearTimeout(buf.timer);

  const { items, ctx, isFa } = buf;
  if (!items.length) return;

  // Keep original album order by message_id
  items.sort((a, b) => (a.messageId || 0) - (b.messageId || 0));

  try {
    await ctx
      .reply(
        isFa
          ? `✅ <b>${items.length}</b> فایل جدا شد:`
          : `✅ Split into <b>${items.length}</b> file(s):`,
        { parse_mode: 'HTML' }
      )
      .catch(() => {});

    for (let i = 0; i < items.length; i++) {
      await sendOne(ctx, items[i], i + 1, items.length, isFa);
      // small gap to avoid flood limits
      if (i < items.length - 1) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  } catch (err) {
    logger.error('album split flush failed', { error: err.message });
    await ctx
      .reply(isFa ? '❌ جداسازی آلبوم ناموفق بود.' : '❌ Failed to split album.')
      .catch(() => {});
  }
}

function bufferKey(userId, groupId) {
  return `${userId}:${groupId || 'single'}`;
}

export async function openAlbumSplitTool(ctx) {
  const isFa = (ctx.lang || 'fa') === 'fa';
  ctx.session.pendingAlbumSplit = true;
  ctx.session.pendingTool = null;
  ctx.session.pendingFileShare = false;

  await ctx
    .reply(
      isFa
        ? '<b>📂 جداسازی آلبوم</b>\n\nیک یا چند عکس/ویدیو را <b>به‌صورت گروهی (آلبوم)</b> بفرست.\nربات هر فایل را جداگانه با <b>حجم و جزئیات</b> برمی‌گرداند.'
        : '<b>📂 Split Album</b>\n\nSend a <b>media group</b> (album) of photos/videos.\nThe bot will resend each file separately with <b>size & details</b>.',
      { parse_mode: 'HTML' }
    )
    .catch(() => {});
  return true;
}

export function registerAlbumSplitTool(bot) {
  bot.on(
    ['message:photo', 'message:video', 'message:document', 'message:audio', 'message:animation'],
    async (ctx, next) => {
      if (!ctx.session?.pendingAlbumSplit) return next();

      // Don't steal file-share flow if somehow both set
      if (ctx.session?.pendingFileShare) return next();

      const isFa = (ctx.lang || 'fa') === 'fa';
      const media = extractMedia(ctx.message);
      if (!media) {
        await ctx
          .reply(isFa ? 'این نوع رسانه پشتیبانی نمی‌شود.' : 'This media type is not supported.')
          .catch(() => {});
        return;
      }

      media.messageId = ctx.message.message_id;
      const userId = ctx.from?.id;
      const groupId = ctx.message.media_group_id || null;

      // Single media (not album): send immediately
      if (!groupId) {
        ctx.session.pendingAlbumSplit = false;
        try {
          await ctx
            .reply(isFa ? '✅ ۱ فایل:' : '✅ 1 file:', { parse_mode: 'HTML' })
            .catch(() => {});
          await sendOne(ctx, media, 1, 1, isFa);
        } catch (err) {
          logger.error('album split single failed', { error: err.message });
          await ctx.reply(isFa ? '❌ ارسال ناموفق بود.' : '❌ Failed to send.').catch(() => {});
        }
        return;
      }

      const key = bufferKey(userId, groupId);
      let buf = buffers.get(key);
      if (!buf) {
        buf = { items: [], timer: null, ctx, isFa };
        buffers.set(key, buf);
      }
      buf.items.push(media);
      buf.ctx = ctx;
      buf.isFa = isFa;

      if (buf.timer) clearTimeout(buf.timer);
      buf.timer = setTimeout(() => {
        // end pending after album flushed
        if (ctx.session) ctx.session.pendingAlbumSplit = false;
        flushBuffer(key);
      }, FLUSH_MS);
    }
  );
}

export default registerAlbumSplitTool;
