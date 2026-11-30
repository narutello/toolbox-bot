import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

const BASE = 'https://check-host.net';
const MAX_NODES = 6;
const POLL_MS = 1500;
const MAX_POLLS = 8;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'ToolboxBot/1.0' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function startPingCheck(host) {
  const q = new URLSearchParams({ host, max_nodes: String(MAX_NODES) });
  const data = await fetchJson(`${BASE}/check-ping?${q}`);
  if (!data?.ok || !data.request_id) throw new Error('check_start_failed');
  return {
    requestId: data.request_id,
    nodes: data.nodes || {},
    permanentLink: data.permanent_link || `${BASE}/check-report/${data.request_id}`,
  };
}

export async function pollResults(requestId) {
  let last = null;
  for (let i = 0; i < MAX_POLLS; i++) {
    await sleep(POLL_MS);
    last = await fetchJson(`${BASE}/check-result/${requestId}`);
    if (!last || typeof last !== 'object') continue;
    const values = Object.values(last);
    const pending = values.some((v) => v === null);
    if (!pending) return last;
  }
  return last || {};
}

function summarizePing(nodeResult) {
  if (nodeResult == null) return { status: 'pending', ok: 0, total: 0, avgMs: null, ip: null };
  if (!Array.isArray(nodeResult) || !nodeResult[0]) {
    return { status: 'error', ok: 0, total: 0, avgMs: null, ip: null };
  }
  const attempts = nodeResult[0];
  if (attempts === null || (Array.isArray(attempts) && attempts.length === 1 && attempts[0] === null)) {
    return { status: 'dns', ok: 0, total: 0, avgMs: null, ip: null };
  }
  if (!Array.isArray(attempts)) {
    return { status: 'error', ok: 0, total: 0, avgMs: null, ip: null };
  }
  let ok = 0;
  let total = 0;
  let sum = 0;
  let ip = null;
  for (const a of attempts) {
    if (!Array.isArray(a) || !a.length) continue;
    total += 1;
    const tag = String(a[0] || '').toUpperCase();
    if (tag === 'OK') {
      ok += 1;
      const t = Number(a[1]);
      if (Number.isFinite(t)) sum += t;
      if (a[2] && !ip) ip = String(a[2]);
    }
  }
  if (total === 0) return { status: 'error', ok: 0, total: 0, avgMs: null, ip: null };
  return {
    status: ok > 0 ? 'ok' : 'fail',
    ok,
    total,
    avgMs: ok > 0 ? Math.round((sum / ok) * 1000) : null,
    ip,
  };
}

function statusLabel(s, lang) {
  const fa = lang === 'fa';
  switch (s) {
    case 'ok':
      return fa ? '\u2705 \u0648\u0635\u0644' : '\u2705 OK';
    case 'fail':
      return fa ? '\u274c \u0642\u0637\u0639' : '\u274c Fail';
    case 'dns':
      return fa ? '\u26a0\ufe0f DNS' : '\u26a0\ufe0f DNS';
    case 'pending':
      return fa ? '\u23f3 \u2026' : '\u23f3 \u2026';
    default:
      return fa ? '\u2753 \u062e\u0637\u0627' : '\u2753 Err';
  }
}

function buildMarkdownTable(host, nodesMeta, results, lang) {
  const isFa = lang === 'fa';
  const title = isFa ? `\u0628\u0631\u0631\u0633\u06cc \u0627\u062a\u0635\u0627\u0644: \`${host}\`` : `Host check: \`${host}\``;
  const header = isFa
    ? '| \u06a9\u0634\u0648\u0631 | \u0634\u0647\u0631 | \u0648\u0636\u0639\u06cc\u062a | \u062a\u0623\u062e\u06cc\u0631 |'
    : '| Country | City | Status | Latency |';
  const sep = '|:------|:-----|:------:|-------:|';
  const rows = [];
  for (const [nodeId, meta] of Object.entries(nodesMeta || {})) {
    const country = Array.isArray(meta) ? meta[1] || meta[0] || nodeId : nodeId;
    const city = Array.isArray(meta) ? meta[2] || '\u2014' : '\u2014';
    const sum = summarizePing(results?.[nodeId]);
    const st = statusLabel(sum.status, lang);
    const lat = sum.avgMs != null ? `${sum.avgMs} ms` : '\u2014';
    rows.push(`| ${country} | ${city} | ${st} | ${lat} |`);
  }
  if (!rows.length) {
    rows.push(isFa ? '| \u2014 | \u2014 | \u0628\u062f\u0648\u0646 \u0646\u062a\u06cc\u062c\u0647 | \u2014 |' : '| \u2014 | \u2014 | No data | \u2014 |');
  }
  return `${title}\n\n${header}\n${sep}\n${rows.join('\n')}`;
}

function buildHtmlFallback(host, nodesMeta, results, lang) {
  const isFa = lang === 'fa';
  const lines = [
    isFa
      ? `<b>\ud83c\udf10 \u0628\u0631\u0631\u0633\u06cc \u0627\u062a\u0635\u0627\u0644</b>\n<code>${escapeHtml(host)}</code>\n`
      : `<b>\ud83c\udf10 Host Check</b>\n<code>${escapeHtml(host)}</code>\n`,
  ];
  for (const [nodeId, meta] of Object.entries(nodesMeta || {})) {
    const country = Array.isArray(meta) ? meta[1] || meta[0] || nodeId : nodeId;
    const city = Array.isArray(meta) ? meta[2] || '\u2014' : '\u2014';
    const sum = summarizePing(results?.[nodeId]);
    const st = statusLabel(sum.status, lang);
    const lat = sum.avgMs != null ? `${sum.avgMs} ms` : '\u2014';
    lines.push(`\u2022 <b>${escapeHtml(String(country))}</b> (${escapeHtml(String(city))}): ${st} \u2014 ${lat}`);
  }
  return lines.join('\n');
}

function resultKeyboard(permanentLink, lang) {
  const isFa = lang === 'fa';
  return new InlineKeyboard([
    [{ text: isFa ? '\ud83d\udd17 \u06af\u0632\u0627\u0631\u0634 \u06a9\u0627\u0645\u0644' : '\ud83d\udd17 Full report', url: permanentLink }],
    [{ text: isFa ? '\ud83d\udd01 \u0628\u0631\u0631\u0633\u06cc \u062f\u0648\u0628\u0627\u0631\u0647' : '\ud83d\udd01 Check again', callback_data: 'hostcheck:new', style: 'primary' }],
    [{ text: isFa ? '\u2b05\ufe0f \u0628\u0627\u0632\u06af\u0634\u062a' : '\u2b05\ufe0f Back', callback_data: 'menu:network' }],
  ]);
}

async function sendResult(ctx, host, nodesMeta, results, permanentLink, lang) {
  const md = buildMarkdownTable(host, nodesMeta, results, lang);
  const kb = resultKeyboard(permanentLink, lang);
  try {
    await ctx.api.raw.sendRichMessage({
      chat_id: ctx.chat.id,
      rich_message: { markdown: md, is_rtl: lang === 'fa' },
      reply_markup: kb,
    });
    return;
  } catch {
    const html = buildHtmlFallback(host, nodesMeta, results, lang);
    await ctx.reply(
      html + `\n\n<a href="${escapeHtml(permanentLink)}">${lang === 'fa' ? '\u06af\u0632\u0627\u0631\u0634 \u06a9\u0627\u0645\u0644' : 'Full report'}</a>`,
      { parse_mode: 'HTML', reply_markup: kb, link_preview_options: { is_disabled: true } }
    );
  }
}

export async function openHostCheckTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  ctx.session.pendingHostCheck = true;
  const text =
    lang === 'fa'
      ? '<b>\ud83c\udf10 \u0628\u0631\u0631\u0633\u06cc \u0627\u062a\u0635\u0627\u0644</b>\n\n\u062f\u0627\u0645\u0646\u0647 \u06cc\u0627 IP \u0631\u0627 \u0628\u0641\u0631\u0633\u062a (\u0645\u062b\u0644\u0627\u064b <code>google.com</code>).\n\u0646\u062a\u06cc\u062c\u0647 \u0627\u0632 \u0686\u0646\u062f \u06a9\u0634\u0648\u0631 \u0628\u0647 \u0635\u0648\u0631\u062a \u062c\u062f\u0648\u0644 \u0646\u0645\u0627\u06cc\u0634 \u062f\u0627\u062f\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f.'
      : '<b>\ud83c\udf10 Host Check</b>\n\nSend a domain or IP (e.g. <code>google.com</code>).\nResults from multiple countries will be shown as a table.';
  const kb = new InlineKeyboard([
    [{ text: lang === 'fa' ? '\u2b05\ufe0f \u0628\u0627\u0632\u06af\u0634\u062a' : '\u2b05\ufe0f Back', callback_data: 'menu:network' }],
  ]);
  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    } catch {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
    }
  } else {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export function registerHostCheckTool(bot) {
  bot.callbackQuery('hostcheck:new', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    await openHostCheckTool(ctx);
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingHostCheck) return next();
    if (
      ctx.session.pendingPwLength ||
      ctx.session.pendingHash ||
      ctx.session.pendingCase ||
      ctx.session.pendingBase64 ||
      ctx.session.pendingUrl ||
      ctx.session.pendingJson ||
      ctx.session.pendingRsLength ||
      ctx.session.pendingRnField ||
      ctx.session.pendingUnitValue ||
      (ctx.session.diffStep && ctx.session.diffStep !== 'done')
    ) {
      return next();
    }

    const lang = ctx.lang || 'fa';
    let host = (ctx.message.text || '').trim();
    host = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim();
    if (!host || host.length > 200 || /\s/.test(host)) {
      await ctx
        .reply(lang === 'fa' ? '\u274c \u062f\u0627\u0645\u0646\u0647 \u06cc\u0627 IP \u0645\u0639\u062a\u0628\u0631 \u0628\u0641\u0631\u0633\u062a.' : '\u274c Send a valid domain or IP.')
        .catch(() => {});
      return;
    }

    ctx.session.pendingHostCheck = false;
    await ctx
      .reply(lang === 'fa' ? '\u23f3 \u062f\u0631 \u062d\u0627\u0644 \u0628\u0631\u0631\u0633\u06cc \u0627\u0632 \u0686\u0646\u062f \u06a9\u0634\u0648\u0631\u2026' : '\u23f3 Checking from multiple countries\u2026')
      .catch(() => {});

    try {
      const started = await startPingCheck(host);
      const results = await pollResults(started.requestId);
      await sendResult(ctx, host, started.nodes, results, started.permanentLink, lang);
    } catch {
      await ctx
        .reply(
          lang === 'fa'
            ? '\u274c \u062e\u0637\u0627 \u062f\u0631 \u0628\u0631\u0631\u0633\u06cc. \u0628\u0639\u062f\u0627\u064b \u062f\u0648\u0628\u0627\u0631\u0647 \u062a\u0644\u0627\u0634 \u06a9\u0646.'
            : '\u274c Check failed. Please try again later.'
        )
        .catch(() => {});
    }
  });
}
