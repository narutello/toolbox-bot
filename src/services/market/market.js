/**
 * Market rates — Arzhub logic (TGJU primary, Bonbast fallback).
 * Prices in Iranian Toman. Output uses Telegram Rich Message tables.
 */
import { CURRENCIES } from './currencies.js';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const TGJU_LIVE = 'https://call.tgju.org/ajax.json';
const BONBAST_HOME = 'https://www.bonbast.com/';
const RATES_TTL_MS = 90_000;

/** @type {{ at: number, value: object } | null} */
let ratesCache = null;

export function parseNum(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (raw == null || typeof raw !== 'string') return NaN;
  const cleaned = raw.replace(/,/g, '').replace(/[^\d.-]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') return NaN;
  return Number(cleaned);
}

export function rialToToman(rial) {
  return rial / 10;
}

export function directionOf(change) {
  if (change > 0) return 'up';
  if (change < 0) return 'down';
  return 'flat';
}

function isSameTehranDay(iso) {
  if (!iso) return false;
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(new Date(iso)) === fmt.format(new Date());
  } catch {
    return false;
  }
}

async function fetchJson(url, init) {
  const res = await fetch(url, {
    ...init,
    headers: {
      'User-Agent': UA,
      Accept: 'application/json,text/javascript,*/*;q=0.8',
      ...(init?.headers || {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function quotesFromTgju(current) {
  const quotes = [];
  for (const currency of CURRENCIES) {
    const tick = current[currency.tgjuKey];
    if (!tick) continue;
    const priceRial = parseNum(tick.p);
    if (!Number.isFinite(priceRial) || priceRial <= 0) continue;
    const highRial = parseNum(tick.h);
    const lowRial = parseNum(tick.l);
    const changeRial = parseNum(tick.d);
    const changePercent = parseNum(tick.dp);
    const price = rialToToman(priceRial);
    const change = Number.isFinite(changeRial) ? rialToToman(changeRial) : 0;
    let direction = directionOf(change);
    if (direction === 'flat' && tick.dt === 'high') direction = 'up';
    if (direction === 'flat' && tick.dt === 'low') direction = 'down';

    let priceUsd = null;
    if (currency.tgjuUsdKey) {
      const usdTick = current[currency.tgjuUsdKey];
      if (usdTick) {
        const usd = parseNum(usdTick.p);
        if (Number.isFinite(usd) && usd > 0) priceUsd = usd;
      }
    }

    quotes.push({
      code: currency.code,
      currency,
      price,
      priceUsd,
      change,
      changePercent: Number.isFinite(changePercent) ? changePercent : 0,
      high: Number.isFinite(highRial) ? rialToToman(highRial) : null,
      low: Number.isFinite(lowRial) ? rialToToman(lowRial) : null,
      updatedAt: tick.ts || null,
      direction,
    });
  }
  return quotes;
}

async function fetchTgjuSnapshot() {
  const payload = await fetchJson(TGJU_LIVE);
  const current = payload?.current;
  if (!current || typeof current !== 'object') {
    throw new Error('TGJU payload incomplete');
  }
  const quotes = quotesFromTgju(current);
  if (quotes.length < 4) throw new Error('Not enough quotes from TGJU');
  const newest = quotes.reduce((b, q) => (q.updatedAt && (!b || q.updatedAt > b) ? q.updatedAt : b), null);
  const marketOpen = isSameTehranDay(newest);
  return {
    quotes,
    sourceName: 'TGJU',
    sourceUrl: 'https://www.tgju.org/',
    fetchedAt: new Date().toISOString(),
    marketOpen,
    note: marketOpen ? null : 'بازار امروز تعطیل — آخرین نرخ',
  };
}

async function fetchBonbastSnapshot() {
  const home = await fetch(BONBAST_HOME, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(12_000),
  });
  if (!home.ok) throw new Error('Bonbast unavailable');
  const html = await home.text();
  const param = html.match(/param:\s*"([^"]+)"/)?.[1];
  if (!param) throw new Error('Bonbast param not found');
  const cookies = home.headers.getSetCookie?.() ?? [];
  const cookie = cookies.map((c) => c.split(';')[0]).join('; ');
  const body = new URLSearchParams({ param });
  const json = await fetchJson('https://www.bonbast.com/json', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      Referer: BONBAST_HOME,
      Origin: 'https://www.bonbast.com',
      Cookie: cookie,
    },
    body,
  });
  if (json.rest || !json.usd1) throw new Error('Bonbast returned no rates');
  const updatedAt = json.last_modified ? new Date(json.last_modified).toISOString() : null;
  const quotes = [];
  for (const currency of CURRENCIES) {
    if (!currency.bonbastKey) continue;
    const sell = parseNum(json[`${currency.bonbastKey}1`]);
    if (!Number.isFinite(sell) || sell <= 0) continue;
    let price = sell;
    if (currency.code === 'JPY') price = sell * 10;
    quotes.push({
      code: currency.code,
      currency,
      price,
      priceUsd: null,
      change: 0,
      changePercent: 0,
      high: null,
      low: null,
      updatedAt,
      direction: 'flat',
    });
  }
  if (quotes.length < 4) throw new Error('Not enough Bonbast quotes');
  return {
    quotes,
    sourceName: 'Bonbast',
    sourceUrl: 'https://www.bonbast.com/',
    fetchedAt: new Date().toISOString(),
    marketOpen: isSameTehranDay(updatedAt),
    note: null,
  };
}

async function loadFreshSnapshot() {
  try {
    return await fetchTgjuSnapshot();
  } catch (primary) {
    try {
      return await fetchBonbastSnapshot();
    } catch {
      const reason = primary instanceof Error ? primary.message : 'unknown';
      throw new Error(`rates update failed: ${reason}`);
    }
  }
}

export async function fetchSnapshot() {
  if (ratesCache && Date.now() - ratesCache.at < RATES_TTL_MS) {
    return { ok: true, stale: false, error: null, snapshot: ratesCache.value };
  }
  try {
    const snapshot = await loadFreshSnapshot();
    ratesCache = { at: Date.now(), value: snapshot };
    return { ok: true, stale: false, error: null, snapshot };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'rates update failed';
    if (ratesCache) {
      return { ok: false, stale: true, error, snapshot: ratesCache.value };
    }
    return { ok: false, stale: false, error, snapshot: null };
  }
}

/** Latin digits for clean table alignment */
export function formatToman(n, decimals = 0) {
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
  }).format(Math.round(n * 10 ** decimals) / 10 ** decimals);
}

export function plainPrice(n, decimals = 0) {
  if (!Number.isFinite(n)) return '';
  const v = Math.round(n * 10 ** decimals) / 10 ** decimals;
  return String(decimals > 0 ? v : Math.round(v));
}

function formatTehranTime(iso) {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    }).format(new Date(iso));
  } catch {
    return null;
  }
}

function dirArrow(direction) {
  if (direction === 'up') return '↑';
  if (direction === 'down') return '↓';
  return '·';
}

function pctCell(quote) {
  if (!quote.changePercent || Math.abs(quote.changePercent) < 0.005) return '—';
  const sign = quote.changePercent > 0 ? '+' : '';
  return `${sign}${quote.changePercent.toFixed(2)}%`;
}

/**
 * Rich Markdown for native Telegram tables (InputRichMessage.markdown).
 */
export function formatQuoteRichMarkdown(quote, snapshot) {
  const c = quote.currency;
  const unit =
    c.quoteUnitLabel || (c.quoteUnit > 1 ? `x${c.quoteUnit}` : '1');
  const kind =
    c.kind === 'metal' ? 'Metal' : c.kind === 'crypto' ? 'Crypto' : 'FX';

  const lines = [
    `# ${c.flag} ${c.nameFa}`,
    `\\`${c.code}\\` · ${kind} · بازار آزاد`,
    '',
    '| Field | Value |',
    '|:------|------:|',
    `| **Price** | **${formatToman(quote.price, c.decimals)}** Toman |`,
    `| Unit | ${unit} |`,
  ];

  if (quote.priceUsd != null) {
    lines.push(`| USD | ${quote.priceUsd} |`);
  }
  lines.push(`| Change | ${dirArrow(quote.direction)} ${pctCell(quote)} |`);
  if (quote.change) {
    const sign = quote.change > 0 ? '+' : '';
    lines.push(`| Δ | ${sign}${formatToman(quote.change, c.decimals)} |`);
  }
  if (quote.high != null) {
    lines.push(`| High | ${formatToman(quote.high, c.decimals)} |`);
  }
  if (quote.low != null) {
    lines.push(`| Low | ${formatToman(quote.low, c.decimals)} |`);
  }

  const when = formatTehranTime(quote.updatedAt || snapshot?.fetchedAt);
  lines.push('');
  if (when) lines.push(`Updated: ${when} (Tehran)`);
  if (snapshot?.note) lines.push(`> ${snapshot.note}`);
  lines.push(`Source: ${snapshot?.sourceName || '—'}`);

  return lines.join('\n');
}

export function formatFeaturedRichMarkdown(snapshot) {
  const featured = ['USD', 'EUR', 'AED', 'TRY', 'USDT', 'XAU18', 'SEKEE', 'BTC'];
  const byCode = Object.fromEntries((snapshot.quotes || []).map((q) => [q.code, q]));

  const lines = [
    '# 💱 نرخ‌های مهم',
    'بازار آزاد · تومان',
    '',
    '| | Code | Price | Chg |',
    '|:--|:-----|------:|----:|',
  ];

  for (const code of featured) {
    const q = byCode[code];
    if (!q) continue;
    const name = String(q.currency.nameFa).replace(/\|/g, '/');
    lines.push(
      `| ${q.currency.flag} ${name} | ${code} | ${formatToman(q.price, q.currency.decimals)} | ${dirArrow(q.direction)} ${pctCell(q)} |`
    );
  }

  const when = formatTehranTime(snapshot.fetchedAt);
  lines.push('');
  if (when) lines.push(`Updated: ${when} (Tehran)`);
  if (snapshot.note) lines.push(`> ${snapshot.note}`);
  lines.push(`Source: ${snapshot.sourceName}`);

  return lines.join('\n');
}

/** @deprecated use formatQuoteRichMarkdown */
export function formatQuoteMessage(quote, snapshot) {
  return formatQuoteRichMarkdown(quote, snapshot);
}

/** @deprecated use formatFeaturedRichMarkdown */
export function formatFeaturedSummary(snapshot) {
  return formatFeaturedRichMarkdown(snapshot);
}

export function quoteReplyMarkup(quote, snapshot) {
  const priceText = plainPrice(quote.price, quote.currency.decimals);
  const rows = [
    [
      {
        text: '📋 Copy price',
        copy_text: { text: priceText.slice(0, 256) },
        style: 'success',
      },
    ],
  ];
  if (snapshot?.sourceUrl) {
    rows.push([{ text: '🌐 Source', url: snapshot.sourceUrl }]);
  }
  return { inline_keyboard: rows };
}

export function summaryReplyMarkup(snapshot) {
  if (!snapshot?.sourceUrl) return undefined;
  return {
    inline_keyboard: [[{ text: '🌐 Source', url: snapshot.sourceUrl }]],
  };
}
