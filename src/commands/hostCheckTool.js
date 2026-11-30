import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

const BASE = 'https://check-host.net';
const POLL_MS = 1500;
const MAX_POLLS = 8;

/** Named node presets — Iran always in default */
const PRESETS = {
  default: {
    id: 'default',
    fa: '\u0627\u06cc\u0631\u0627\u0646 + \u062c\u0647\u0627\u0646',
    en: 'Iran + World',
    nodes: [
      'ir1.node.check-host.net',
      'ir2.node.check-host.net',
      'tr1.node.check-host.net',
      'de1.node.check-host.net',
      'nl1.node.check-host.net',
      'us1.node.check-host.net',
    ],
  },
  iran: {
    id: 'iran',
    fa: '\u0641\u0642\u0637 \u0627\u06cc\u0631\u0627\u0646',
    en: 'Iran only',
    nodes: [
      'ir1.node.check-host.net',
      'ir2.node.check-host.net',
      'ir3.node.check-host.net',
      'ir5.node.check-host.net',
      'ir6.node.check-host.net',
    ],
  },
  world: {
    id: 'world',
    fa: '\u062c\u0647\u0627\u0646 (\u0628\u062f\u0648\u0646 \u0627\u06cc\u0631\u0627\u0646)',
    en: 'World (no Iran)',
    nodes: [
      'us1.node.check-host.net',
      'us5.node.check-host.net',
      'de1.node.check-host.net',
      'nl1.node.check-host.net',
      'tr1.node.check-host.net',
      'sg1.node.check-host.net',
      'jp1.node.check-host.net',
      'br1.node.check-host.net',
    ],
  },
  neighbors: {
    id: 'neighbors',
    fa: '\u0627\u06cc\u0631\u0627\u0646 + \u0647\u0645\u0633\u0627\u06cc\u0647\u200c\u0647\u0627',
    en: 'Iran + neighbors',
    nodes: [
      'ir1.node.check-host.net',
      'ir5.node.check-host.net',
      'tr1.node.check-host.net',
      'tr2.node.check-host.net',
      'az1.node.check-host.net',
      'ru1.node.check-host.net',
    ],
  },
};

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

function getPreset(id) {
  return PRESETS[id] || PRESETS.default;
}

function sessionPreset(ctx) {
  const id = ctx.session.hostCheckPreset || 'default';
  return getPreset(id);
}

export async function startPingCheck(host, nodeIds) {
  const q = new URLSearchParams({ host });
  for (const n of nodeIds) q.append('node', n);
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
    const pending = Object.values(last).some((v) => v === null);
    if (!pending) return last;
  }
  return last || {};
}

function summarizePing(nodeResult) {
  if (nodeResult == null) return { status: 'pending', avgMs: null };
  if (!Array.isArray(nodeResult) || !nodeResult[0]) return { status: 'error', avgMs: null };
  const attempts = nodeResult[0];
  if (attempts === null || (Array.isArray(attempts) && attempts.length === 1 && attempts[0] === null)) {
    return { status: 'dns', avgMs: null };
  }
  if (!Array.isArray(attempts)) return { status: 'error', avgMs: null };
  let ok = 0;
  let sum = 0;
  let total = 0;
  for (const a of attempts) {
    if (!Array.isArray(a) || !a.length) continue;
    total += 1;
    if (String(a[0] || '').toUpperCase() === 'OK') {
      ok += 1;
      const t = Number(a[1]);
      if (Number.isFinite(t)) sum += t;
    }
  }
  if (total === 0) return { status: 'error', avgMs: null };
  return {
    status: ok > 0 ? 'ok' : 'fail',
    avgMs: ok > 0 ? Math.round((sum / ok) * 1000) : null,
  };
}

function statusLabel(s, lang) {
  const fa = lang === 'fa';
  if (s === 'ok') return fa ? '\u2705 \u0648\u0635\u0644' : '\u2705 OK';
  if (s === 'fail') return fa ? '\u274c \u0642\u0637\u0639' : '\u274c Fail';
  if (s === 'dns') return fa ? '\u26a0\ufe0f DNS' : '\u26a0\ufe0f DNS';
  if (s === 'pending') return fa ? '\u23f3 \u2026' : '\u23f3 \u2026';
  return fa ? '\u2753 \u062e\u0637\u0627' : '\u2753 Err';
}

function buildMarkdownTable(host, nodesMeta, results, lang, presetLabel) {
  const isFa = lang === 'fa';
  const title = isFa
    ? `\u0628\u0631\u0631\u0633\u06cc \u0627\u062a\u0635\u0627\u0644: \`${host}\`\n_${presetLabel}_`
    : `Host check: \`${host}\`\n_${presetLabel}_`;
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

function buildHtmlFallback(host, nodesMeta, results, lang, presetLabel) {
  const isFa = lang === 'fa';
  const lines = [
    isFa
      ? `<b>\ud83c\udf10 \u0628\u0631\u0631\u0633\u06cc \u0627\u062a\u0635\u0627\u0644</b>\n<code>${escapeHtml(host)}</code>\n<i>${escapeHtml(presetLabel)}</i>\n`
      : `<b>\ud83c\udf10 Host Check</b>\n<code>${escapeHtml(host)}</code>\n<i>${escapeHtml(presetLabel)}</i>\n`,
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

function presetKeyboard(lang, activeId) {
  const isFa = lang === 'fa';
  const rows = [];
  const ids = Object.keys(PRESETS);
  for (let i = 0; i < ids.length; i += 2) {
    const row = [];
    for (const id of ids.slice(i, i + 2)) {
      const p = PRESETS[id];
      const label = isFa ? p.fa : p.en;
      row.push({
        text: `${activeId === id ? '\u2022 ' : ''}${label}`,
        callback_data: `hostcheck:preset:${id}`,
        style: activeId === id ? 'primary' : undefined,
      });
    }
    rows.push(row);
  }
  rows.push([
    {
      text: isFa ? '\u2b05\ufe0f \u0628\u0627\u0632\u06af\u0634\u062a' : '\u2b05\ufe0f Back',
      callback_data: 'menu:network',
    },
  ]);
  return new InlineKeyboard(rows);
}

function resultKeyboard(permanentLink, lang) {
  const isFa = lang === 'fa';
  return new InlineKeyboard([
    [{ text: isFa ? '\ud83d\udd17 \u06af\u0632\u0627\u0631\u0634 \u06a9\u0627\u0645\u0644' : '\ud83d\udd17 Full report', url: permanentLink }],
    [{ text: isFa ? '\ud83d\udd01 \u0628\u0631\u0631\u0633\u06cc \u062f\u0648\u0628\u0627\u0631\u0647' : '\ud83d\udd01 Check again', callback_data: 'hostcheck:new', style: 'primary' }],
    [{ text: isFa ? '\ud83c\udf0d \u062a\u063a\u06cc\u06cc\u0631 \u06a9\u0634\u0648\u0631\u0647\u0627' : '\ud83c\udf0d Change regions', callback_data: 'hostcheck:presets' }],
    [{ text: isFa ? '\u2b05\ufe0f \u0628\u0627\u0632\u06af\u0634\u062a' : '\u2b05\ufe0f Back', callback_data: 'menu:network' }],
  ]);
}

async function sendResult(ctx, host, nodesMeta, results, permanentLink, lang, presetLabel) {
  const md = buildMarkdownTable(host, nodesMeta, results, lang, presetLabel);
  const kb = resultKeyboard(permanentLink, lang);
  try {
    await ctx.api.raw.sendRichMessage({
      chat_id: ctx.chat.id,
      rich_message: { markdown: md, is_rtl: lang === 'fa' },
      reply_markup: kb,
    });
    return;
  } catch {
    const html = buildHtmlFallback(host, nodesMeta, results, lang, presetLabel);
    await ctx.reply(
      html + `\n\n<a href="${escapeHtml(permanentLink)}">${lang === 'fa' ? '\u06af\u0632\u0627\u0631\u0634 \u06a9\u0627\u0645\u0644' : 'Full report'}</a>`,
      { parse_mode: 'HTML', reply_markup: kb, link_preview_options: { is_disabled: true } }
    );
  }
}

function openMessage(lang, preset) {
  const isFa = lang === 'fa';
  const label = isFa ? preset.fa : preset.en;
  if (isFa) {
    return (
      `<b>\ud83c\udf10 \u0628\u0631\u0631\u0633\u06cc \u0627\u062a\u0635\u0627\u0644</b>\n\n` +
      `\u0645\u0646\u0627\u0637\u0642 \u0641\u0639\u0627\u0644: <b>${escapeHtml(label)}</b>\n` +
      `\u062f\u0627\u0645\u0646\u0647 \u06cc\u0627 IP \u0631\u0627 \u0628\u0641\u0631\u0633\u062a (\u0645\u062b\u0644\u0627\u064b <code>google.com</code>).\n\n` +
      `\u0628\u0627 \u062f\u06a9\u0645\u0647\u200c\u0647\u0627\u06cc \u0632\u06cc\u0631 \u0645\u06cc\u200c\u062a\u0648\u0627\u0646\u06cc \u06a9\u0634\u0648\u0631\u0647\u0627 \u0631\u0627 \u0639\u0648\u0636 \u06a9\u0646\u06cc. \u0627\u06cc\u0631\u0627\u0646 \u0628\u0647\u200c\u0635\u0648\u0631\u062a \u067e\u06cc\u0634\u200c\u0641\u0631\u0636 \u0641\u0639\u0627\u0644 \u0627\u0633\u062a.`
    );
  }
  return (
    `<b>\ud83c\udf10 Host Check</b>\n\n` +
    `Active regions: <b>${escapeHtml(label)}</b>\n` +
    `Send a domain or IP (e.g. <code>google.com</code>).\n\n` +
    `Use the buttons below to change countries. Iran is included by default.`
  );
}

export async function openHostCheckTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  ctx.session.pendingHostCheck = true;
  if (!ctx.session.hostCheckPreset) ctx.session.hostCheckPreset = 'default';
  const preset = sessionPreset(ctx);
  const text = openMessage(lang, preset);
  const kb = presetKeyboard(lang, preset.id);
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

  bot.callbackQuery('hostcheck:presets', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    await openHostCheckTool(ctx);
  });

  bot.callbackQuery(/^hostcheck:preset:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    const id = ctx.match[1];
    if (!PRESETS[id]) return;
    ctx.session.hostCheckPreset = id;
    ctx.session.pendingHostCheck = true;
    const lang = ctx.lang || 'fa';
    const preset = getPreset(id);
    const text = openMessage(lang, preset);
    const kb = presetKeyboard(lang, id);
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    } catch {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
    }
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
    const preset = sessionPreset(ctx);
    const presetLabel = lang === 'fa' ? preset.fa : preset.en;

    await ctx
      .reply(lang === 'fa' ? `\u23f3 \u062f\u0631 \u062d\u0627\u0644 \u0628\u0631\u0631\u0633\u06cc (${presetLabel})\u2026` : `\u23f3 Checking (${presetLabel})\u2026`)
      .catch(() => {});

    try {
      const started = await startPingCheck(host, preset.nodes);
      const results = await pollResults(started.requestId);
      await sendResult(ctx, host, started.nodes, results, started.permanentLink, lang, presetLabel);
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
