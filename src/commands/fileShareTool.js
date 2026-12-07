/**
 * Public file share — each user configures their own defaults.
 * Users only see / manage their own links.
 */
import { InlineKeyboard } from 'grammy';
import {
  getUserFileShareConfig,
  updateUserFileShareConfig,
} from '../services/fileShareConfig.js';
import {
  createFileShare,
  getShareByToken,
  consumeShareDownload,
  deactivateShareByToken,
  listSharesForOwner,
  countSharesForOwner,
  deleteShareByIdForOwner,
} from '../database/repositories/fileShareRepository.js';
import { logger } from '../utils/logger.js';

const PAGE_SIZE = 8;
const TTL_PRESETS = [1, 3, 7, 30, 0];
const MAX_PRESETS = [1, 10, 50, 100, 0];
const MSG_DEL_PRESETS = [0, 30, 60, 120, 300];

function cycle(list, current) {
  const i = list.indexOf(current);
  return list[(i === -1 ? 0 : i + 1) % list.length];
}

function deepLink(username, token) {
  return `https://t.me/${username}?start=f_${token}`;
}

function escapeHtml(text) {
  if (text == null) return '';
  return String(text)
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function formatBytes(n) {
  if (n == null || Number.isNaN(Number(n))) return null;
  const b = Number(n);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function labelTtl(days, fa) {
  if (days === 0) return fa ? 'بدون انقضا' : 'never';
  return fa ? `${days} روز` : `${days}d`;
}

function labelMax(n, fa) {
  if (n === 0) return fa ? 'نامحدود' : '∞';
  return String(n);
}

function labelMsgDel(sec, fa) {
  if (!sec) return fa ? 'خاموش' : 'off';
  if (sec < 60) return fa ? `${sec}ث` : `${sec}s`;
  return fa ? `${Math.round(sec / 60)}د` : `${Math.round(sec / 60)}m`;
}

function formatDeleteWarning(sec, isFa) {
  if (!sec || sec <= 0) return null;
  if (sec < 60) {
    return isFa
      ? `⚠️ این فایل تا <b>${sec} ثانیه</b> دیگر به‌صورت خودکار حذف می‌شود.`
      : `⚠️ This file will be auto-deleted in <b>${sec} second(s)</b>.`;
  }
  const m = Math.round(sec / 60);
  return isFa
    ? `⚠️ این فایل تا <b>${m} دقیقه</b> دیگر به‌صورت خودکار حذف می‌شود.`
    : `⚠️ This file will be auto-deleted in <b>${m} minute(s)</b>.`;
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
  if (username && messageId) link = `https://t.me/${username}/${messageId}`;
  else if (chatId && messageId && String(chatId).startsWith('-100')) {
    link = `https://t.me/c/${String(chatId).replace(/^-100/, '')}/${messageId}`;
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

async function limitsText(userId, isFa) {
  const c = await getUserFileShareConfig(userId);
  const ttl = labelTtl(c.ttlDays, isFa);
  const max = labelMax(c.maxDownloads, isFa);
  const msgDel = labelMsgDel(c.messageDeleteAfterSec, isFa);
  const linkDel = c.deleteAfterSend ? (isFa ? 'بله' : 'yes') : isFa ? 'خیر' : 'no';
  return isFa
    ? `⏱ اعتبار: ${ttl}\n🔢 حداکثر دانلود: ${max}\n🧹 حذف پیام فایل ربات: ${msgDel}\n🗑 باطل شدن لینک بعد ارسال: ${linkDel}`
    : `⏱ TTL: ${ttl}\n🔢 Max downloads: ${max}\n🧹 Delete bot file msg: ${msgDel}\n🗑 Invalidate after send: ${linkDel}`;
}

async function settingsKeyboard(userId, fa) {
  const c = await getUserFileShareConfig(userId);
  const kb = new InlineKeyboard();
  kb.text(`⏱ ${fa ? 'اعتبار' : 'TTL'}: ${labelTtl(c.ttlDays, fa)}`, 'fs:cfg:ttl').row();
  kb.text(`🔢 ${fa ? 'سقف دانلود' : 'Max DL'}: ${labelMax(c.maxDownloads, fa)}`, 'fs:cfg:max').row();
  kb.text(
    `🧹 ${fa ? 'حذف پیام ربات' : 'Msg delete'}: ${labelMsgDel(c.messageDeleteAfterSec, fa)}`,
    'fs:cfg:msgdel'
  ).row();
  kb.text(
    `${c.deleteAfterSend ? '✅' : '❌'} ${fa ? 'باطل شدن لینک بعد ارسال' : 'Invalidate after send'}`,
    'fs:cfg:linkdel'
  ).row();
  kb.text(fa ? '📋 لینک‌های من' : '📋 My links', 'fs:list:0').row();
  kb.text(fa ? '⬅️ بازگشت' : '⬅️ Back', 'fs:back');
  return kb;
}

async function settingsText(userId, fa) {
  const body = await limitsText(userId, fa);
  return fa
    ? `<b>⚙️ تنظیمات اشتراک فایل (فقط برای تو)</b>\n\n${body}\n\nبا زدن دکمه‌ها مقدار بعدی انتخاب می‌شود. روی لینک‌های جدید اعمال می‌شود.`
    : `<b>⚙️ File share settings (yours only)</b>\n\n${body}\n\nTap to cycle. Applies to new links.`;
}

async function listOwnTextAndKb(ownerTelegramId, page, fa) {
  const total = await countSharesForOwner(ownerTelegramId);
  const offset = page * PAGE_SIZE;
  const rows = await listSharesForOwner(ownerTelegramId, { limit: PAGE_SIZE, offset });
  const kb = new InlineKeyboard();

  if (!rows.length) {
    kb.text(fa ? '⬅️ تنظیمات' : '⬅️ Settings', 'fs:cfg');
    return { text: fa ? 'هنوز لینکی نساختی.' : 'You have no links yet.', kb };
  }

  const lines = rows.map((r) => {
    const name = escapeHtml((r.file_name || r.file_type || 'file').slice(0, 32));
    const st = r.is_active ? '✅' : '❌';
    const dl = `${r.download_count}/${r.max_downloads ?? '∞'}`;
    return `${st} <code>#${r.id}</code> ${name}\n   dl:${dl} · <code>${r.token}</code>`;
  });

  for (const r of rows) {
    kb.text(`🗑 #${r.id}`, `fs:del:${r.id}:${page}`).row();
  }
  if (page > 0) kb.text('◀️', `fs:list:${page - 1}`);
  kb.text(`${page + 1}`, `fs:list:${page}`);
  if (offset + PAGE_SIZE < total) kb.text('▶️', `fs:list:${page + 1}`);
  kb.row();
  kb.text(fa ? '⬅️ تنظیمات' : '⬅️ Settings', 'fs:cfg');

  return {
    text: (fa ? `<b>📋 لینک‌های من</b> (${total})\n\n` : `<b>📋 My links</b> (${total})\n\n`) + lines.join('\n\n'),
    kb,
  };
}

export async function openFileShareTool(ctx) {
  const isFa = (ctx.lang || 'fa') === 'fa';
  const userId = ctx.dbUser?.id;
  ctx.session.pendingFileShare = true;
  ctx.session.pendingTool = null;

  const limits = await limitsText(userId, isFa);
  const kb = new InlineKeyboard()
    .text(isFa ? '⚙️ تنظیمات من' : '⚙️ My settings', 'fs:cfg')
    .text(isFa ? '📋 لینک‌های من' : '📋 My links', 'fs:list:0');

  await ctx
    .reply(
      isFa
        ? `<b>📎 اشتراک فایل</b>\n\nفایل را بفرست یا از کانال/گروه <b>فوروارد</b> کن.\n\n${limits}`
        : `<b>📎 File Share</b>\n\nSend a file or <b>forward</b> from a channel/group.\n\n${limits}`,
      { parse_mode: 'HTML', reply_markup: kb }
    )
    .catch(() => {});
  return true;
}

export function registerFileShareTool(bot) {
  bot.callbackQuery('fs:cfg', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const fa = (ctx.lang || 'fa') === 'fa';
    const userId = ctx.dbUser?.id;
    if (!userId) {
      await ctx.reply(fa ? 'لطفاً /start بزن.' : 'Please /start first.').catch(() => {});
      return;
    }
    const kb = await settingsKeyboard(userId, fa);
    const text = await settingsText(userId, fa);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(async () => {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb });
    });
  });

  bot.callbackQuery('fs:back', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const isFa = (ctx.lang || 'fa') === 'fa';
    const userId = ctx.dbUser?.id;
    ctx.session.pendingFileShare = true;
    ctx.session.pendingTool = null;
    const limits = await limitsText(userId, isFa);
    const kb = new InlineKeyboard()
      .text(isFa ? '⚙️ تنظیمات من' : '⚙️ My settings', 'fs:cfg')
      .text(isFa ? '📋 لینک‌های من' : '📋 My links', 'fs:list:0');
    const body = isFa
      ? `<b>📎 اشتراک فایل</b>\n\nفایل را بفرست یا از کانال/گروه <b>فوروارد</b> کن.\n\n${limits}`
      : `<b>📎 File Share</b>\n\nSend a file or <b>forward</b> from a channel/group.\n\n${limits}`;
    await ctx.editMessageText(body, { parse_mode: 'HTML', reply_markup: kb }).catch(async () => {
      await ctx.reply(body, { parse_mode: 'HTML', reply_markup: kb });
    });
  });

  bot.callbackQuery('fs:cfg:ttl', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const userId = ctx.dbUser?.id;
    if (!userId) return;
    const c = await getUserFileShareConfig(userId);
    await updateUserFileShareConfig(userId, { ttlDays: cycle(TTL_PRESETS, c.ttlDays) });
    const fa = (ctx.lang || 'fa') === 'fa';
    const kb = await settingsKeyboard(userId, fa);
    await ctx.editMessageText(await settingsText(userId, fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery('fs:cfg:max', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const userId = ctx.dbUser?.id;
    if (!userId) return;
    const c = await getUserFileShareConfig(userId);
    await updateUserFileShareConfig(userId, { maxDownloads: cycle(MAX_PRESETS, c.maxDownloads) });
    const fa = (ctx.lang || 'fa') === 'fa';
    const kb = await settingsKeyboard(userId, fa);
    await ctx.editMessageText(await settingsText(userId, fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery('fs:cfg:msgdel', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const userId = ctx.dbUser?.id;
    if (!userId) return;
    const c = await getUserFileShareConfig(userId);
    await updateUserFileShareConfig(userId, {
      messageDeleteAfterSec: cycle(MSG_DEL_PRESETS, c.messageDeleteAfterSec),
    });
    const fa = (ctx.lang || 'fa') === 'fa';
    const kb = await settingsKeyboard(userId, fa);
    await ctx.editMessageText(await settingsText(userId, fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery('fs:cfg:linkdel', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const userId = ctx.dbUser?.id;
    if (!userId) return;
    const c = await getUserFileShareConfig(userId);
    await updateUserFileShareConfig(userId, { deleteAfterSend: !c.deleteAfterSend });
    const fa = (ctx.lang || 'fa') === 'fa';
    const kb = await settingsKeyboard(userId, fa);
    await ctx.editMessageText(await settingsText(userId, fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery(/^fs:list:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const page = Number(ctx.match[1]) || 0;
    const fa = (ctx.lang || 'fa') === 'fa';
    const owner = ctx.from?.id;
    if (!owner) return;
    const { text, kb } = await listOwnTextAndKb(owner, page, fa);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery(/^fs:del:(\d+):(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const id = Number(ctx.match[1]);
    const page = Number(ctx.match[2]) || 0;
    const owner = ctx.from?.id;
    const fa = (ctx.lang || 'fa') === 'fa';
    if (!owner) return;
    await deleteShareByIdForOwner(id, owner);
    const { text, kb } = await listOwnTextAndKb(owner, page, fa);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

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
      const userId = ctx.dbUser?.id;
      const c = await getUserFileShareConfig(userId);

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
          deleteAfterSend: c.deleteAfterSend,
          messageDeleteAfterSec: c.messageDeleteAfterSec,
        });

        const username = ctx.me?.username || (await ctx.api.getMe()).username;
        const link = deepLink(username, share.token);
        ctx.session.pendingFileShare = false;

        const sizeStr = formatBytes(extracted.fileSize);
        const sizeLine = sizeStr ? (isFa ? `\n📦 حجم: ${sizeStr}` : `\n📦 Size: ${sizeStr}`) : '';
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

    const msgDel = Number(share.message_delete_after_sec) || 0;
    if (msgDel > 0 && sent?.message_id) {
      scheduleMessageDelete(ctx.api, ctx.chat.id, sent.message_id, msgDel);
      const warn = formatDeleteWarning(msgDel, isFa);
      if (warn) {
        const warnMsg = await ctx.reply(warn, { parse_mode: 'HTML' }).catch(() => null);
        if (warnMsg?.message_id) {
          scheduleMessageDelete(ctx.api, ctx.chat.id, warnMsg.message_id, msgDel + 2);
        }
      }
    }

    if (share.delete_after_send) {
      await deactivateShareByToken(token).catch(() => {});
    }
  } catch (err) {
    logger.error('file share deliver failed', { error: err.message, token });
    await ctx.reply(isFa ? '❌ ارسال فایل ناموفق بود.' : '❌ Failed to send file.').catch(() => {});
  }
  return true;
}

export default registerFileShareTool;
