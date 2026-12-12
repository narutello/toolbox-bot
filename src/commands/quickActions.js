/**
 * Contextual quick actions:
 * - media / album → split, file share
 * - URL → redirect, host check, URL encode/decode
 * - text / JSON → related text tools
 * Only when no interactive tool is pending.
 * Unanswered prompts auto-delete after 5 minutes.
 */
import { InlineKeyboard } from 'grammy';
import { getTool } from '../core/registry.js';
import { followRedirects } from './redirectChainTool.js';
import { startPingCheck, pollResults } from './hostCheckTool.js';
import { logger } from '../utils/logger.js';

/** @type {Map<string, { items: any[], timer: any, ctx: any }>} */
const mediaBuffers = new Map();
const MEDIA_FLUSH_MS = 900;
/** Auto-delete unanswered quick-action prompts after 5 minutes */
const QA_TTL_MS = 5 * 60 * 1000;
/** @type {Map<string, ReturnType<typeof setTimeout>>} */
const qaDeleteTimers = new Map();

function qaMsgKey(chatId, messageId) {
  return `${chatId}:${messageId}`;
}

function cancelQaAutoDelete(chatId, messageId) {
  const key = qaMsgKey(chatId, messageId);
  const t = qaDeleteTimers.get(key);
  if (t) {
    clearTimeout(t);
    qaDeleteTimers.delete(key);
  }
}

function scheduleQaAutoDelete(api, chatId, messageId) {
  if (!chatId || !messageId || !api) return;
  const key = qaMsgKey(chatId, messageId);
  const prev = qaDeleteTimers.get(key);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(() => {
    qaDeleteTimers.delete(key);
    api.deleteMessage(chatId, messageId).catch(() => {});
  }, QA_TTL_MS);
  qaDeleteTimers.set(key, timer);
}

async function sendQaPrompt(ctx, text, extra = {}) {
  const sent = await ctx.reply(text, extra).catch(() => null);
  if (sent?.message_id && ctx.chat?.id) {
    scheduleQaAutoDelete(ctx.api, ctx.chat.id, sent.message_id);
  }
  return sent;
}

function isBusy(session) {
  if (!session) return false;
  return Boolean(
    session.pendingTool ||
      session.pendingPwLength ||
      session.pendingHash ||
      session.pendingCase ||
      session.pendingBase64 ||
      session.pendingUrl ||
      session.pendingJson ||
      session.pendingRsLength ||
      session.pendingRnField ||
      session.pendingUnitValue ||
      session.pendingHostCheck ||
      session.pendingRedirectChain ||
      session.pendingFileShare ||
      session.pendingAlbumSplit ||
      (session.diffStep && session.diffStep !== 'done')
  );
}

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
      fileUniqueId: p.file_unique_id,
      fileSize: p.file_size ?? null,
      fileName: 'photo.jpg',
      mimeType: 'image/jpeg',
      width: p.width,
      height: p.height,
      caption: msg.caption || null,
      messageId: msg.message_id,
    };
  }
  if (msg.video) {
    const v = msg.video;
    return {
      kind: 'video',
      fileId: v.file_id,
      fileUniqueId: v.file_unique_id,
      fileSize: v.file_size ?? null,
      fileName: v.file_name || 'video.mp4',
      mimeType: v.mime_type || null,
      width: v.width,
      height: v.height,
      duration: v.duration,
      caption: msg.caption || null,
      messageId: msg.message_id,
    };
  }
  if (msg.document) {
    const d = msg.document;
    return {
      kind: 'document',
      fileId: d.file_id,
      fileUniqueId: d.file_unique_id,
      fileSize: d.file_size ?? null,
      fileName: d.file_name || 'file',
      mimeType: d.mime_type || null,
      caption: msg.caption || null,
      messageId: msg.message_id,
    };
  }
  if (msg.audio) {
    const a = msg.audio;
    return {
      kind: 'audio',
      fileId: a.file_id,
      fileUniqueId: a.file_unique_id,
      fileSize: a.file_size ?? null,
      fileName: a.file_name || a.title || 'audio',
      mimeType: a.mime_type || null,
      duration: a.duration,
      caption: msg.caption || null,
      messageId: msg.message_id,
    };
  }
  if (msg.animation) {
    const a = msg.animation;
    return {
      kind: 'animation',
      fileId: a.file_id,
      fileUniqueId: a.file_unique_id,
      fileSize: a.file_size ?? null,
      fileName: a.file_name || 'animation.gif',
      mimeType: a.mime_type || null,
      caption: msg.caption || null,
      messageId: msg.message_id,
    };
  }
  return null;
}

function extractUrls(text) {
  const re = /https?:\/\/[^\s<>"']+/gi;
  const found = text.match(re) || [];
  const bare = text.match(/\bwww\.[^\s<>"']+/gi) || [];
  const all = [...found, ...bare.map((u) => (u.startsWith('http') ? u : `https://${u}`))];
  return [...new Set(all.map((u) => u.replace(/[),.]+$/, '')))];
}

function looksLikeJson(text) {
  const t = text.trim();
  if (!(t.startsWith('{') || t.startsWith('['))) return false;
  try {
    JSON.parse(t);
    return true;
  } catch {
    return false;
  }
}

function hostFromUrl(url) {
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`);
    return u.hostname;
  } catch {
    return null;
  }
}

function mediaKeyboard(isFa, count) {
  const kb = new InlineKeyboard();
  if (count > 1) {
    kb.text(isFa ? '📂 جداسازی آلبوم' : '📂 Split album', 'qa:album_split').row();
  }
  kb.text(isFa ? '📎 اشتراک فایل' : '📎 File share', 'qa:file_share').row();
  kb.text(isFa ? '✖️ بستن' : '✖️ Dismiss', 'qa:dismiss');
  return kb;
}

function urlKeyboard(isFa) {
  return new InlineKeyboard()
    .text(isFa ? '🔗 زنجیره ریدایرکت' : '🔗 Redirect chain', 'qa:redirect')
    .row()
    .text(isFa ? '🌐 بررسی هاست' : '🌐 Host check', 'qa:host')
    .row()
    .text(isFa ? '🔒 URL Encode' : '🔒 URL Encode', 'qa:url_encode')
    .text(isFa ? '🔓 URL Decode' : '🔓 URL Decode', 'qa:url_decode')
    .row()
    .text(isFa ? '✖️ بستن' : '✖️ Dismiss', 'qa:dismiss');
}

function textKeyboard(isFa, isJson) {
  const kb = new InlineKeyboard();
  if (isJson) {
    kb.text(isFa ? '🧩 فرمت JSON' : '🧩 Format JSON', 'qa:json_format').row();
    kb.text(isFa ? '✅ اعتبارسنج JSON' : '✅ Validate JSON', 'qa:json_validate').row();
  }
  kb.text(isFa ? '🔐 هش' : '🔐 Hash', 'qa:hash')
    .text(isFa ? '📦 Base64' : '📦 Base64', 'qa:base64')
    .row();
  kb.text(isFa ? '🔢 شمارش کلمات' : '🔢 Word count', 'qa:word_count').row();
  kb.text(isFa ? '✖️ بستن' : '✖️ Dismiss', 'qa:dismiss');
  return kb;
}

async function sendMediaItem(ctx, item, index, total, isFa) {
  const parts = [
    isFa ? `📎 فایل ${index}/${total}` : `📎 File ${index}/${total}`,
    isFa ? `📦 حجم: ${formatBytes(item.fileSize)}` : `📦 Size: ${formatBytes(item.fileSize)}`,
  ];
  if (item.width && item.height) parts.push(`🖼 ${item.width}×${item.height}`);
  if (item.duration != null) parts.push(isFa ? `⏱ ${item.duration}ث` : `⏱ ${item.duration}s`);
  if (item.fileName) parts.push(`📄 ${item.fileName}`);
  const caption = parts.join('\n').slice(0, 1024);
  switch (item.kind) {
    case 'photo':
      return ctx.replyWithPhoto(item.fileId, { caption });
    case 'video':
      return ctx.replyWithVideo(item.fileId, { caption });
    case 'audio':
      return ctx.replyWithAudio(item.fileId, { caption });
    case 'animation':
      return ctx.replyWithAnimation(item.fileId, { caption });
    default:
      return ctx.replyWithDocument(item.fileId, { caption });
  }
}

async function offerMediaActions(ctx, items) {
  const isFa = (ctx.lang || 'fa') === 'fa';
  items.sort((a, b) => (a.messageId || 0) - (b.messageId || 0));
  ctx.session.qa = { type: 'media', items };

  const sizes = items.map((it) => formatBytes(it.fileSize)).join(' · ');
  const text = isFa
    ? `<b>⚡ اقدام سریع — رسانه</b>\n\n${items.length} فایل\n📦 ${sizes}\n\nچه کاری انجام شود؟`
    : `<b>⚡ Quick action — media</b>\n\n${items.length} file(s)\n📦 ${sizes}\n\nWhat next?`;

  await sendQaPrompt(ctx, text, { parse_mode: 'HTML', reply_markup: mediaKeyboard(isFa, items.length) });
}

function bufferKey(userId, groupId) {
  return `${userId}:${groupId}`;
}

async function flushMediaBuffer(key) {
  const buf = mediaBuffers.get(key);
  if (!buf) return;
  mediaBuffers.delete(key);
  if (buf.timer) clearTimeout(buf.timer);
  if (!buf.items.length || isBusy(buf.ctx.session)) return;
  await offerMediaActions(buf.ctx, buf.items);
}

export function registerQuickActions(bot) {
  bot.on(
    ['message:photo', 'message:video', 'message:document', 'message:audio', 'message:animation'],
    async (ctx, next) => {
      if (isBusy(ctx.session)) return next();
      if (ctx.chat?.type && ctx.chat.type !== 'private') return next();

      const media = extractMedia(ctx.message);
      if (!media) return next();

      const groupId = ctx.message.media_group_id;
      if (!groupId) {
        await offerMediaActions(ctx, [media]);
        return;
      }

      const key = bufferKey(ctx.from?.id, groupId);
      let buf = mediaBuffers.get(key);
      if (!buf) {
        buf = { items: [], timer: null, ctx };
        mediaBuffers.set(key, buf);
      }
      buf.items.push(media);
      buf.ctx = ctx;
      if (buf.timer) clearTimeout(buf.timer);
      buf.timer = setTimeout(() => flushMediaBuffer(key), MEDIA_FLUSH_MS);
    }
  );

  bot.on('message:text', async (ctx, next) => {
    if (isBusy(ctx.session)) return next();
    if (ctx.chat?.type && ctx.chat.type !== 'private') return next();

    const text = (ctx.message.text || '').trim();
    if (!text) return next();
    if (text.startsWith('/')) return next();

    const isFa = (ctx.lang || 'fa') === 'fa';
    const urls = extractUrls(text);

    if (urls.length) {
      ctx.session.qa = { type: 'url', text, urls };
      const preview = urls[0].length > 80 ? `${urls[0].slice(0, 77)}…` : urls[0];
      await sendQaPrompt(
        ctx,
        isFa
          ? `<b>⚡ اقدام سریع — لینک</b>\n\n<code>${preview.replace(/</g, '<')}</code>\n\nچه کاری انجام شود؟`
          : `<b>⚡ Quick action — link</b>\n\n<code>${preview.replace(/</g, '<')}</code>\n\nWhat next?`,
        { parse_mode: 'HTML', reply_markup: urlKeyboard(isFa), link_preview_options: { is_disabled: true } }
      );
      return;
    }

    if (text.length < 2) return next();

    const isJson = looksLikeJson(text);
    ctx.session.qa = { type: 'text', text, isJson };
    const preview = text.length > 120 ? `${text.slice(0, 117)}…` : text;
    await sendQaPrompt(
      ctx,
      isFa
        ? `<b>⚡ اقدام سریع — متن</b>\n\n<code>${preview.replace(/&/g, '&').replace(/</g, '<')}</code>\n\nچه کاری انجام شود؟`
        : `<b>⚡ Quick action — text</b>\n\n<code>${preview.replace(/&/g, '&').replace(/</g, '<')}</code>\n\nWhat next?`,
      { parse_mode: 'HTML', reply_markup: textKeyboard(isFa, isJson) }
    );
  });

  bot.callbackQuery('qa:dismiss', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    ctx.session.qa = null;
    await ctx.deleteMessage().catch(async () => {
      await ctx.editMessageText((ctx.lang || 'fa') === 'fa' ? 'بسته شد.' : 'Dismissed.').catch(() => {});
    });
  });

  bot.callbackQuery('qa:album_split', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    const isFa = (ctx.lang || 'fa') === 'fa';
    const items = ctx.session?.qa?.items;
    if (!items?.length) {
      await ctx.reply(isFa ? 'رسانه‌ای در حافظه نیست. دوباره بفرست.' : 'No media in memory. Send again.').catch(() => {});
      return;
    }
    await ctx.editMessageText(isFa ? '📂 در حال جداسازی…' : '📂 Splitting…').catch(() => {});
    try {
      for (let i = 0; i < items.length; i++) {
        await sendMediaItem(ctx, items[i], i + 1, items.length, isFa);
        if (i < items.length - 1) await new Promise((r) => setTimeout(r, 350));
      }
      await ctx.deleteMessage().catch(() => {});
    } catch (err) {
      logger.error('qa album_split failed', { error: err.message });
      await ctx.reply(isFa ? '❌ جداسازی ناموفق بود.' : '❌ Split failed.').catch(() => {});
    }
  });

  bot.callbackQuery('qa:file_share', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    const isFa = (ctx.lang || 'fa') === 'fa';
    const items = ctx.session?.qa?.items;
    if (!items?.length) {
      await ctx.reply(isFa ? 'رسانه‌ای در حافظه نیست. دوباره بفرست.' : 'No media in memory. Send again.').catch(() => {});
      return;
    }
    ctx.session.pendingFileShare = true;
    ctx.session.pendingAlbumSplit = false;
    ctx.session.pendingTool = null;
    await ctx
      .editMessageText(
        isFa
          ? '📎 <b>اشتراک فایل</b>\n\nهمان فایل/آلبوم را <b>دوباره بفرست یا فوروارد کن</b> تا لینک ساخته شود.'
          : '📎 <b>File share</b>\n\nPlease <b>send or forward</b> the same file/album again to create a link.',
        { parse_mode: 'HTML' }
      )
      .catch(() => {});
  });

  bot.callbackQuery('qa:redirect', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    const isFa = (ctx.lang || 'fa') === 'fa';
    const url = ctx.session?.qa?.urls?.[0];
    if (!url) {
      await ctx.reply(isFa ? 'لینکی نیست.' : 'No URL.').catch(() => {});
      return;
    }
    await ctx.editMessageText(isFa ? '⏳ دنبال‌کردن ریدایرکت‌ها…' : '⏳ Following redirects…').catch(() => {});
    try {
      const chain = await followRedirects(url);
      const lines = chain.map((h, i) => {
        const code = h.status ?? h.error ?? '—';
        return `${i + 1}. <code>${code}</code> — <code>${String(h.url).replace(/</g, '<')}</code>`;
      });
      await ctx.deleteMessage().catch(() => {});
      await ctx
        .reply(`<b>🔗 ${isFa ? 'زنجیره ریدایرکت' : 'Redirect chain'}</b>\n\n${lines.join('\n')}`, {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
        })
        .catch(() => {});
    } catch (err) {
      logger.error('qa redirect failed', { error: err.message });
      await ctx.reply(isFa ? '❌ خطا در بررسی لینک.' : '❌ Failed to analyze URL.').catch(() => {});
    }
  });

  bot.callbackQuery('qa:host', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    const isFa = (ctx.lang || 'fa') === 'fa';
    const url = ctx.session?.qa?.urls?.[0] || ctx.session?.qa?.text;
    const host = hostFromUrl(url || '') || String(url || '')
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .trim();
    if (!host) {
      await ctx.reply(isFa ? 'هاست معتبر نیست.' : 'Invalid host.').catch(() => {});
      return;
    }
    await ctx.editMessageText(isFa ? `⏳ بررسی ${host}…` : `⏳ Checking ${host}…`).catch(() => {});
    try {
      const nodes = [
        'ir1.node.check-host.net',
        'ir2.node.check-host.net',
        'de1.node.check-host.net',
        'nl1.node.check-host.net',
        'us1.node.check-host.net',
      ];
      const started = await startPingCheck(host, nodes);
      const results = await pollResults(started.requestId);
      const lines = [];
      for (const [nodeId, meta] of Object.entries(started.nodes || {})) {
        const country = Array.isArray(meta) ? meta[1] || nodeId : nodeId;
        const city = Array.isArray(meta) ? meta[2] || '—' : '—';
        const raw = results?.[nodeId];
        let st = '—';
        if (raw == null) st = '…';
        else if (Array.isArray(raw?.[0])) {
          const ok = raw[0].some((a) => Array.isArray(a) && String(a[0]).toUpperCase() === 'OK');
          st = ok ? '✅' : '❌';
        }
        lines.push(`• <b>${country}</b> (${city}): ${st}`);
      }
      await ctx.deleteMessage().catch(() => {});
      await ctx
        .reply(
          `<b>🌐 ${isFa ? 'بررسی هاست' : 'Host check'}</b>\n<code>${host}</code>\n\n${lines.join('\n')}\n\n<a href="${started.permanentLink}">${isFa ? 'گزارش کامل' : 'Full report'}</a>`,
          { parse_mode: 'HTML', link_preview_options: { is_disabled: true } }
        )
        .catch(() => {});
    } catch (err) {
      logger.error('qa host failed', { error: err.message });
      await ctx.reply(isFa ? '❌ بررسی ناموفق بود.' : '❌ Check failed.').catch(() => {});
    }
  });

  bot.callbackQuery('qa:url_encode', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    const isFa = (ctx.lang || 'fa') === 'fa';
    const text = ctx.session?.qa?.urls?.[0] || ctx.session?.qa?.text;
    if (!text) return;
    const result = encodeURIComponent(text);
    await ctx.deleteMessage().catch(() => {});
    await ctx
      .reply(`<b>🔒 URL Encode</b>\n\n<code>${result.replace(/</g, '<')}</code>`, {
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[{ text: isFa ? '📋 کپی' : '📋 Copy', copy_text: { text: result.slice(0, 256) } }]],
        },
      })
      .catch(() => {});
  });

  bot.callbackQuery('qa:url_decode', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    const isFa = (ctx.lang || 'fa') === 'fa';
    const text = ctx.session?.qa?.urls?.[0] || ctx.session?.qa?.text;
    if (!text) return;
    let result;
    try {
      result = decodeURIComponent(text);
    } catch {
      await ctx.reply(isFa ? '❌ قابل decode نیست.' : '❌ Cannot decode.').catch(() => {});
      return;
    }
    await ctx.deleteMessage().catch(() => {});
    await ctx
      .reply(`<b>🔓 URL Decode</b>\n\n<code>${result.replace(/&/g, '&').replace(/</g, '<')}</code>`, {
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[{ text: isFa ? '📋 کپی' : '📋 Copy', copy_text: { text: result.slice(0, 256) } }]],
        },
      })
      .catch(() => {});
  });

  async function runTextTool(ctx, toolId) {
    const isFa = (ctx.lang || 'fa') === 'fa';
    const text = ctx.session?.qa?.text;
    if (!text) {
      await ctx.reply(isFa ? 'متنی نیست.' : 'No text.').catch(() => {});
      return;
    }
    const tool = getTool(toolId);
    if (!tool) {
      await ctx.reply(isFa ? 'ابزار یافت نشد.' : 'Tool not found.').catch(() => {});
      return;
    }
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    try {
      const result = await tool.execute(text, {
        userId: ctx.dbUser?.id || ctx.from?.id,
        lang: ctx.lang || 'fa',
        t: ctx.t,
      });
      if (result?.error) {
        await ctx.reply(`❌ ${result.error}`).catch(() => {});
        return;
      }
      await ctx.deleteMessage().catch(() => {});
      const opts = { parse_mode: 'HTML' };
      if (result.copyText) {
        opts.reply_markup = {
          inline_keyboard: [
            [{ text: isFa ? '📋 کپی' : '📋 Copy', copy_text: { text: String(result.copyText).slice(0, 256) } }],
          ],
        };
      }
      await ctx.reply(result.text || 'OK', opts).catch(() => {});
    } catch (err) {
      logger.error('qa text tool failed', { toolId, error: err.message });
      await ctx.reply(isFa ? '❌ خطا' : '❌ Error').catch(() => {});
    }
  }

  bot.callbackQuery('qa:hash', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    const text = ctx.session?.qa?.text;
    if (!text) return;
    const crypto = await import('node:crypto');
    const algorithms = ['md5', 'sha1', 'sha256', 'sha512'];
    const isFa = (ctx.lang || 'fa') === 'fa';
    const lines = algorithms.map((a) => {
      const h = crypto.createHash(a).update(text, 'utf8').digest('hex');
      return `<b>${a}</b>\n<code>${h}</code>`;
    });
    await ctx.deleteMessage().catch(() => {});
    await ctx
      .reply(`<b>🔐 ${isFa ? 'هش' : 'Hash'}</b>\n\n${lines.join('\n\n')}`, { parse_mode: 'HTML' })
      .catch(() => {});
  });

  bot.callbackQuery('qa:base64', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    cancelQaAutoDelete(ctx.chat?.id, ctx.callbackQuery?.message?.message_id);
    const isFa = (ctx.lang || 'fa') === 'fa';
    const text = ctx.session?.qa?.text;
    if (!text) return;
    const encoded = Buffer.from(text, 'utf8').toString('base64');
    await ctx.deleteMessage().catch(() => {});
    await ctx
      .reply(`<b>📦 Base64 Encode</b>\n\n<code>${encoded.replace(/</g, '<')}</code>`, {
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[{ text: isFa ? '📋 کپی' : '📋 Copy', copy_text: { text: encoded.slice(0, 256) } }]],
        },
      })
      .catch(() => {});
  });

  bot.callbackQuery('qa:word_count', async (ctx) => runTextTool(ctx, 'word_counter'));
  bot.callbackQuery('qa:json_format', async (ctx) => runTextTool(ctx, 'json_formatter'));
  bot.callbackQuery('qa:json_validate', async (ctx) => runTextTool(ctx, 'json_validator'));
}

export default registerQuickActions;
