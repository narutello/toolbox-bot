import { InlineKeyboard } from 'grammy';
import { isAdmin } from '../services/user.service.js';
import { getFileShareConfig, updateFileShareConfig } from '../services/fileShareConfig.js';
import {
  listShares,
  countShares,
  deleteShareById,
} from '../database/repositories/fileShareRepository.js';
import { escapeHtml } from '../utils/keyboard.js';

const PAGE_SIZE = 8;

const TTL_PRESETS = [1, 3, 7, 30, 0]; // 0 = never
const MAX_PRESETS = [1, 10, 50, 100, 0]; // 0 = unlimited
const MSG_DEL_PRESETS = [0, 30, 60, 120, 300]; // seconds

function cycle(list, current) {
  const i = list.indexOf(current);
  return list[(i === -1 ? 0 : i + 1) % list.length];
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

async function renderConfigKeyboard(fa) {
  const c = await getFileShareConfig();
  const kb = new InlineKeyboard();
  kb.text(
    `${c.enabled ? '✅' : '❌'} ${fa ? 'وضعیت' : 'Enabled'}`,
    'admin:fs:toggle'
  ).row();
  kb.text(
    `⏱ ${fa ? 'اعتبار' : 'TTL'}: ${labelTtl(c.ttlDays, fa)}`,
    'admin:fs:ttl'
  ).row();
  kb.text(
    `🔢 ${fa ? 'سقف دانلود' : 'Max DL'}: ${labelMax(c.maxDownloads, fa)}`,
    'admin:fs:max'
  ).row();
  kb.text(
    `🧹 ${fa ? 'حذف پیام' : 'Msg delete'}: ${labelMsgDel(c.messageDeleteAfterSec, fa)}`,
    'admin:fs:msgdel'
  ).row();
  kb.text(
    `${c.deleteAfterSend ? '✅' : '❌'} ${fa ? 'باطل شدن لینک بعد ارسال' : 'Invalidate after send'}`,
    'admin:fs:linkdel'
  ).row();
  kb.text(fa ? '📋 لیست لینک‌ها' : '📋 List links', 'admin:fs:list:0').row();
  kb.text(fa ? '⬅️ بازگشت' : '⬅️ Back', 'admin:fileshare_back');
  return { c, kb };
}

async function configText(fa) {
  const c = await getFileShareConfig();
  const total = await countShares();
  const active = await countShares({ activeOnly: true });
  if (fa) {
    return (
      `<b>📎 مدیریت اشتراک فایل</b>\n\n` +
      `وضعیت: ${c.enabled ? 'روشن' : 'خاموش'}\n` +
      `اعتبار لینک: ${labelTtl(c.ttlDays, true)}\n` +
      `سقف دانلود: ${labelMax(c.maxDownloads, true)}\n` +
      `حذف خودکار پیام فایل: ${labelMsgDel(c.messageDeleteAfterSec, true)}\n` +
      `باطل شدن لینک بعد ارسال: ${c.deleteAfterSend ? 'بله' : 'خیر'}\n\n` +
      `📊 کل لینک‌ها: ${total} · فعال: ${active}\n\n` +
      `برای تغییر، روی دکمه‌ها بزن (مقدار بعدی از لیست انتخاب می‌شود).`
    );
  }
  return (
    `<b>📎 File Share Admin</b>\n\n` +
    `Enabled: ${c.enabled ? 'yes' : 'no'}\n` +
    `TTL: ${labelTtl(c.ttlDays, false)}\n` +
    `Max downloads: ${labelMax(c.maxDownloads, false)}\n` +
    `Msg auto-delete: ${labelMsgDel(c.messageDeleteAfterSec, false)}\n` +
    `Invalidate after send: ${c.deleteAfterSend ? 'yes' : 'no'}\n\n` +
    `📊 Links: ${total} · active: ${active}\n\n` +
    `Tap buttons to cycle values.`
  );
}

async function listTextAndKb(page, fa) {
  const total = await countShares();
  const offset = page * PAGE_SIZE;
  const rows = await listShares({ limit: PAGE_SIZE, offset });
  const kb = new InlineKeyboard();

  if (!rows.length) {
    kb.text(fa ? '⬅️ بازگشت' : '⬅️ Back', 'admin:fileshare');
    return {
      text: fa ? 'لیست خالی است.' : 'No links yet.',
      kb,
    };
  }

  const lines = rows.map((r) => {
    const name = escapeHtml((r.file_name || r.file_type || 'file').slice(0, 32));
    const st = r.is_active ? '✅' : '❌';
    const dl = `${r.download_count}/${r.max_downloads ?? '∞'}`;
    return `${st} <code>#${r.id}</code> ${name}\n   dl:${dl} · <code>${r.token}</code>`;
  });

  for (const r of rows) {
    kb.text(`🗑 #${r.id}`, `admin:fs:del:${r.id}:${page}`).row();
  }

  if (page > 0) kb.text('◀️', `admin:fs:list:${page - 1}`);
  kb.text(`${page + 1}`, `admin:fs:list:${page}`);
  if (offset + PAGE_SIZE < total) kb.text('▶️', `admin:fs:list:${page + 1}`);
  kb.row();
  kb.text(fa ? '⬅️ تنظیمات' : '⬅️ Settings', 'admin:fileshare');

  return {
    text:
      (fa ? `<b>📋 لینک‌ها</b> (${total})\n\n` : `<b>📋 Links</b> (${total})\n\n`) +
      lines.join('\n\n'),
    kb,
  };
}

export function registerFileShareAdmin(bot) {
  bot.callbackQuery('admin:fileshare', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) {
      await ctx.answerCallbackQuery({ text: ctx.t('admin.unauthorized') });
      return;
    }
    await ctx.answerCallbackQuery();
    const fa = (ctx.lang || 'fa') === 'fa';
    const { kb } = await renderConfigKeyboard(fa);
    await ctx.editMessageText(await configText(fa), { parse_mode: 'HTML', reply_markup: kb }).catch(
      async () => {
        await ctx.reply(await configText(fa), { parse_mode: 'HTML', reply_markup: kb });
      }
    );
  });

  bot.callbackQuery('admin:fileshare_back', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) return ctx.answerCallbackQuery();
    await ctx.answerCallbackQuery();
    const { adminMenuKeyboard } = await import('../utils/keyboard.js');
    await ctx.editMessageText(`<b>${ctx.t('admin.title')}</b>`, {
      parse_mode: 'HTML',
      reply_markup: adminMenuKeyboard(ctx.t),
    }).catch(() => {});
  });

  bot.callbackQuery('admin:fs:toggle', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) return ctx.answerCallbackQuery();
    const c = await getFileShareConfig();
    await updateFileShareConfig({ enabled: !c.enabled });
    await ctx.answerCallbackQuery({ text: !c.enabled ? 'ON' : 'OFF' });
    const fa = (ctx.lang || 'fa') === 'fa';
    const { kb } = await renderConfigKeyboard(fa);
    await ctx.editMessageText(await configText(fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery('admin:fs:ttl', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) return ctx.answerCallbackQuery();
    const c = await getFileShareConfig();
    const next = cycle(TTL_PRESETS, c.ttlDays);
    await updateFileShareConfig({ ttlDays: next });
    await ctx.answerCallbackQuery({ text: String(next) });
    const fa = (ctx.lang || 'fa') === 'fa';
    const { kb } = await renderConfigKeyboard(fa);
    await ctx.editMessageText(await configText(fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery('admin:fs:max', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) return ctx.answerCallbackQuery();
    const c = await getFileShareConfig();
    const next = cycle(MAX_PRESETS, c.maxDownloads);
    await updateFileShareConfig({ maxDownloads: next });
    await ctx.answerCallbackQuery({ text: String(next) });
    const fa = (ctx.lang || 'fa') === 'fa';
    const { kb } = await renderConfigKeyboard(fa);
    await ctx.editMessageText(await configText(fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery('admin:fs:msgdel', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) return ctx.answerCallbackQuery();
    const c = await getFileShareConfig();
    const next = cycle(MSG_DEL_PRESETS, c.messageDeleteAfterSec);
    await updateFileShareConfig({ messageDeleteAfterSec: next });
    await ctx.answerCallbackQuery({ text: String(next) });
    const fa = (ctx.lang || 'fa') === 'fa';
    const { kb } = await renderConfigKeyboard(fa);
    await ctx.editMessageText(await configText(fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery('admin:fs:linkdel', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) return ctx.answerCallbackQuery();
    const c = await getFileShareConfig();
    await updateFileShareConfig({ deleteAfterSend: !c.deleteAfterSend });
    await ctx.answerCallbackQuery();
    const fa = (ctx.lang || 'fa') === 'fa';
    const { kb } = await renderConfigKeyboard(fa);
    await ctx.editMessageText(await configText(fa), { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery(/^admin:fs:list:(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.dbUser)) return ctx.answerCallbackQuery();
    await ctx.answerCallbackQuery();
    const page = Number(ctx.match[1]) || 0;
    const fa = (ctx.lang || 'fa') === 'fa';
    const { text, kb } = await listTextAndKb(page, fa);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });

  bot.callbackQuery(/^admin:fs:del:(\d+):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.dbUser)) return ctx.answerCallbackQuery();
    const id = Number(ctx.match[1]);
    const page = Number(ctx.match[2]) || 0;
    await deleteShareById(id);
    await ctx.answerCallbackQuery({ text: 'Deleted' });
    const fa = (ctx.lang || 'fa') === 'fa';
    const { text, kb } = await listTextAndKb(page, fa);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  });
}

export default registerFileShareAdmin;
