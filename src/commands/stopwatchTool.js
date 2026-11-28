import { InlineKeyboard } from 'grammy';

const stopwatches = new Map();

function keyOf(ctx) {
  return String(ctx.from?.id || ctx.dbUser?.id || 0);
}

function formatElapsed(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const cs = Math.floor((ms % 1000) / 10);
  const pad = (n) => String(n).padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(cs)}`;
  return `${pad(m)}:${pad(s)}.${pad(cs)}`;
}

function stateOf(ctx) {
  return stopwatches.get(keyOf(ctx)) || null;
}

function buildKeyboard(running, lang = 'fa') {
  const isFa = lang === 'fa';
  const rows = [];
  if (!running) {
    rows.push([
      {
        text: isFa ? '▶️ شروع' : '▶️ Start',
        callback_data: 'sw:start',
        style: 'primary',
      },
    ]);
  } else {
    rows.push([
      {
        text: isFa ? '⏹ توقف' : '⏹ Stop',
        callback_data: 'sw:stop',
        style: 'danger',
      },
      {
        text: isFa ? '⏱ وضعیت' : '⏱ Status',
        callback_data: 'sw:status',
      },
    ]);
    rows.push([
      {
        text: isFa ? '🔄 ریست' : '🔄 Reset',
        callback_data: 'sw:reset',
      },
    ]);
  }
  rows.push([
    {
      text: isFa ? '⬅️ بازگشت' : '⬅️ Back',
      callback_data: 'menu:utility',
    },
  ]);
  return new InlineKeyboard(rows);
}

function buildMessage(ctx, lang = 'fa', extra = null) {
  const isFa = lang === 'fa';
  const st = stateOf(ctx);
  const lines = [];
  lines.push(isFa ? '<b>⏱ کرونومتر</b>' : '<b>⏱ Stopwatch</b>');
  lines.push('');
  if (st?.running) {
    const elapsed = Date.now() - st.startedAt;
    lines.push(isFa ? 'وضعیت: <b>در حال اجرا</b> 🟢' : 'Status: <b>Running</b> 🟢');
    lines.push(
      isFa
        ? `سپری‌شده: <code>${formatElapsed(elapsed)}</code>`
        : `Elapsed: <code>${formatElapsed(elapsed)}</code>`
    );
  } else if (st?.lastElapsed != null) {
    lines.push(isFa ? 'وضعیت: <b>متوقف</b> ⏹' : 'Status: <b>Stopped</b> ⏹');
    lines.push(
      isFa
        ? `آخرین زمان: <code>${formatElapsed(st.lastElapsed)}</code>`
        : `Last: <code>${formatElapsed(st.lastElapsed)}</code>`
    );
  } else {
    lines.push(isFa ? 'وضعیت: <b>آماده</b>' : 'Status: <b>Ready</b>');
    lines.push(isFa ? 'برای شروع دکمه ▶️ را بزن.' : 'Press ▶️ to start.');
  }
  if (extra) {
    lines.push('');
    lines.push(extra);
  }
  return lines.join('\n');
}

async function render(ctx, extra = null) {
  const lang = ctx.lang || 'fa';
  const st = stateOf(ctx);
  const running = !!(st && st.running);
  const text = buildMessage(ctx, lang, extra);
  const kb = buildKeyboard(running, lang);
  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(async () => {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
    });
  } else {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export async function openStopwatchTool(ctx) {
  ctx.session.pendingTool = null;
  await render(ctx);
}

export function registerStopwatchTool(bot) {
  bot.callbackQuery('sw:start', async (ctx) => {
    const lang = ctx.lang || 'fa';
    const k = keyOf(ctx);
    stopwatches.set(k, { running: true, startedAt: Date.now(), lastElapsed: null });
    await render(ctx, lang === 'fa' ? '▶️ کرونومتر شروع شد.' : '▶️ Stopwatch started.');
  });

  bot.callbackQuery('sw:stop', async (ctx) => {
    const lang = ctx.lang || 'fa';
    const k = keyOf(ctx);
    const st = stopwatches.get(k);
    if (!st?.running) {
      await render(ctx, lang === 'fa' ? 'کرونومتری در حال اجرا نیست.' : 'No running stopwatch.');
      return;
    }
    const elapsed = Date.now() - st.startedAt;
    stopwatches.set(k, { running: false, startedAt: null, lastElapsed: elapsed });
    await render(
      ctx,
      lang === 'fa'
        ? `⏹ متوقف شد — <b>${formatElapsed(elapsed)}</b>`
        : `⏹ Stopped — <b>${formatElapsed(elapsed)}</b>`
    );
  });

  bot.callbackQuery('sw:status', async (ctx) => {
    await render(ctx);
  });

  bot.callbackQuery('sw:reset', async (ctx) => {
    const lang = ctx.lang || 'fa';
    stopwatches.delete(keyOf(ctx));
    await render(ctx, lang === 'fa' ? '🔄 ریست شد.' : '🔄 Reset.');
  });
}
