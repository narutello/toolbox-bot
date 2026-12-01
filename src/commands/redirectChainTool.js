import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

const MAX_HOPS = 12;
const TIMEOUT_MS = 12000;
const UA = 'Mozilla/5.0 (compatible; ToolboxBot/1.0; +https://t.me/toollbox_bot)';

function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function resolveRedirect(current, location) {
  try {
    return new URL(location, current).toString();
  } catch {
    return null;
  }
}

export async function followRedirects(startUrl) {
  const chain = [];
  let url = startUrl;
  const seen = new Set();

  for (let i = 0; i < MAX_HOPS; i++) {
    if (seen.has(url)) {
      chain.push({ url, status: null, error: 'loop', final: true });
      break;
    }
    seen.add(url);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      const status = res.status;
      const loc = res.headers.get('location');
      const isRedirect = status >= 300 && status < 400 && loc;

      chain.push({ url, status, location: loc || null, final: !isRedirect });

      if (!isRedirect) break;

      const next = resolveRedirect(url, loc);
      if (!next) {
        chain.push({ url: loc, status: null, error: 'bad_location', final: true });
        break;
      }
      url = next;
    } catch (err) {
      clearTimeout(timer);
      const msg = err?.name === 'AbortError' ? 'timeout' : 'network';
      chain.push({ url, status: null, error: msg, final: true });
      break;
    }
  }

  if (chain.length >= MAX_HOPS && !chain[chain.length - 1]?.final) {
    chain[chain.length - 1].final = true;
    chain[chain.length - 1].error = chain[chain.length - 1].error || 'max_hops';
  }

  return chain;
}

function statusText(hop, lang) {
  const fa = lang === 'fa';
  if (hop.error === 'timeout') return fa ? '\u23f1 \u062a\u0627\u06cc\u0645\u200c\u0627\u0648\u062a' : '\u23f1 Timeout';
  if (hop.error === 'loop') return fa ? '\ud83d\udd01 \u062d\u0644\u0642\u0647' : '\ud83d\udd01 Loop';
  if (hop.error === 'network') return fa ? '\u274c \u0634\u0628\u06a9\u0647' : '\u274c Network';
  if (hop.error === 'bad_location') return fa ? '\u26a0\ufe0f \u0622\u062f\u0631\u0633 \u0628\u062f' : '\u26a0\ufe0f Bad URL';
  if (hop.error === 'max_hops') return fa ? '\u26a0\ufe0f \u0633\u0642\u0641 \u0631\u06cc\u062f\u0627\u06cc\u0631\u06a9\u062a' : '\u26a0\ufe0f Max hops';
  if (hop.status == null) return '\u2014';
  const code = String(hop.status);
  if (hop.status >= 200 && hop.status < 300) return `${code} \u2705`;
  if (hop.status >= 300 && hop.status < 400) return `${code} \u2192`;
  if (hop.status >= 400) return `${code} \u26a0`;
  return code;
}

function shortUrl(u, max = 48) {
  if (!u) return '\u2014';
  if (u.length <= max) return u;
  return `${u.slice(0, max - 1)}\u2026`;
}

function buildMarkdown(start, chain, lang) {
  const isFa = lang === 'fa';
  const title = isFa ? '\u0632\u0646\u062c\u06cc\u0631\u0647 \u0631\u06cc\u062f\u0627\u06cc\u0631\u06a9\u062a' : 'Redirect chain';
  const header = isFa ? '| # | \u06a9\u062f | \u0622\u062f\u0631\u0633 |' : '| # | Code | URL |';
  const sep = '|--:|:----:|:-----|';
  const rows = chain.map((hop, i) => {
    const code = statusText(hop, lang).replace(/\|/g, '/');
    const u = shortUrl(hop.url, 42).replace(/\|/g, '/');
    return `| ${i + 1} | ${code} | \`${u}\` |`;
  });
  const final = chain.find((h) => h.final) || chain[chain.length - 1];
  const finalLine = final
    ? isFa
      ? `\n\n**\u0645\u0642\u0635\u062f \u0646\u0647\u0627\u06cc\u06cc:** \`${final.url}\``
      : `\n\n**Final URL:** \`${final.url}\``
    : '';
  return `**${title}**\n\`${shortUrl(start, 60)}\`\n\n${header}\n${sep}\n${rows.join('\n')}${finalLine}`;
}

function buildHtml(start, chain, lang) {
  const isFa = lang === 'fa';
  const lines = [
    isFa ? `<b>\ud83d\udd17 \u0632\u0646\u062c\u06cc\u0631\u0647 \u0631\u06cc\u062f\u0627\u06cc\u0631\u06a9\u062a</b>` : `<b>\ud83d\udd17 Redirect chain</b>`,
    `<code>${escapeHtml(start)}</code>`,
    '',
  ];
  chain.forEach((hop, i) => {
    lines.push(`<b>${i + 1}.</b> ${statusText(hop, lang)}\n<code>${escapeHtml(hop.url)}</code>`);
  });
  const final = chain.find((h) => h.final) || chain[chain.length - 1];
  if (final?.url) {
    lines.push('');
    lines.push(
      isFa
        ? `<b>\u0645\u0642\u0635\u062f \u0646\u0647\u0627\u06cc\u06cc:</b>\n<code>${escapeHtml(final.url)}</code>`
        : `<b>Final URL:</b>\n<code>${escapeHtml(final.url)}</code>`
    );
  }
  return lines.join('\n');
}

function resultKeyboard(finalUrl, lang) {
  const isFa = lang === 'fa';
  const rows = [];
  if (finalUrl) {
    rows.push([
      {
        text: isFa ? '\ud83d\udccb \u06a9\u067e\u06cc \u0645\u0642\u0635\u062f \u0646\u0647\u0627\u06cc\u06cc' : '\ud83d\udccb Copy final URL',
        copy_text: { text: finalUrl.slice(0, 256) },
        style: 'success',
      },
    ]);
    try {
      const u = new URL(finalUrl);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        rows.push([{ text: isFa ? '\ud83c\udf10 \u0628\u0627\u0632 \u06a9\u0631\u062f\u0646' : '\ud83c\udf10 Open', url: finalUrl }]);
      }
    } catch {
      // ignore
    }
  }
  rows.push([
    {
      text: isFa ? '\ud83d\udd01 \u0644\u06cc\u0646\u06a9 \u062c\u062f\u06cc\u062f' : '\ud83d\udd01 New URL',
      callback_data: 'redirect:new',
      style: 'primary',
    },
  ]);
  rows.push([
    {
      text: isFa ? '\u2b05\ufe0f \u0628\u0627\u0632\u06af\u0634\u062a' : '\u2b05\ufe0f Back',
      callback_data: 'menu:network',
    },
  ]);
  return new InlineKeyboard(rows);
}

async function sendResult(ctx, start, chain, lang) {
  const final = chain.find((h) => h.final) || chain[chain.length - 1];
  const finalUrl = final?.url || null;
  const kb = resultKeyboard(finalUrl, lang);
  const md = buildMarkdown(start, chain, lang);

  try {
    await ctx.api.raw.sendRichMessage({
      chat_id: ctx.chat.id,
      rich_message: { markdown: md, is_rtl: lang === 'fa' },
      reply_markup: kb,
    });
    return;
  } catch {
    await ctx
      .reply(buildHtml(start, chain, lang), {
        parse_mode: 'HTML',
        reply_markup: kb,
        link_preview_options: { is_disabled: true },
      })
      .catch(() => {});
  }
}

export async function openRedirectChainTool(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingTool = null;
  ctx.session.pendingRedirectChain = true;
  const text =
    lang === 'fa'
      ? '<b>\ud83d\udd17 \u0632\u0646\u062c\u06cc\u0631\u0647 \u0631\u06cc\u062f\u0627\u06cc\u0631\u06a9\u062a</b>\n\n\u06cc\u06a9 \u0644\u06cc\u0646\u06a9 \u0628\u0641\u0631\u0633\u062a \u062a\u0627 \u0645\u0633\u06cc\u0631 \u06a9\u0627\u0645\u0644 \u0631\u06cc\u062f\u0627\u06cc\u0631\u06a9\u062a\u200c\u0647\u0627 \u0631\u0627 \u0628\u0628\u06cc\u0646\u06cc.\n\u0645\u062b\u0627\u0644:\n<code>https://bit.ly/example</code>'
      : '<b>\ud83d\udd17 Redirect chain</b>\n\nSend a URL to see the full redirect path.\nExample:\n<code>https://bit.ly/example</code>';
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

export function registerRedirectChainTool(bot) {
  bot.callbackQuery('redirect:new', async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => {});
    await openRedirectChainTool(ctx);
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingRedirectChain) return next();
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
      ctx.session.pendingHostCheck ||
      (ctx.session.diffStep && ctx.session.diffStep !== 'done')
    ) {
      return next();
    }

    const lang = ctx.lang || 'fa';
    const url = normalizeUrl(ctx.message.text);
    if (!url) {
      await ctx
        .reply(lang === 'fa' ? '\u274c \u0644\u06cc\u0646\u06a9 \u0645\u0639\u062a\u0628\u0631 \u0628\u0641\u0631\u0633\u062a.' : '\u274c Send a valid URL.')
        .catch(() => {});
      return;
    }

    ctx.session.pendingRedirectChain = false;
    await ctx
      .reply(lang === 'fa' ? '\u23f3 \u062f\u0631 \u062d\u0627\u0644 \u062f\u0646\u0628\u0627\u0644 \u06a9\u0631\u062f\u0646 \u0631\u06cc\u062f\u0627\u06cc\u0631\u06a9\u062a\u200c\u0647\u0627\u2026' : '\u23f3 Following redirects\u2026')
      .catch(() => {});

    try {
      const chain = await followRedirects(url);
      await sendResult(ctx, url, chain, lang);
    } catch {
      await ctx
        .reply(lang === 'fa' ? '\u274c \u062e\u0637\u0627 \u062f\u0631 \u0628\u0631\u0631\u0633\u06cc \u0644\u06cc\u0646\u06a9.' : '\u274c Failed to analyze URL.')
        .catch(() => {});
    }
  });
}
