/**
 * Market rates — logic ported from Arzhub (TGJU primary, Bonbast fallback).
 * Prices stored in Iranian Toman.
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
    sourceName: '\u0634\u0628\u06a9\u0647 \u0627\u0637\u0644\u0627\u0639\u200c\u0631\u0633\u0627\u0646\u06cc \u0637\u0644\u0627 \u0648 \u0627\u0631\u0632 (TGJU)',
    sourceUrl: 'https://www.tgju.org/',
    fetchedAt: new Date().toISOString(),
    marketOpen,
    note: marketOpen ? null : '\u0628\u0627\u0632\u0627\u0631 \u0627\u0645\u0631\u0648\u0632 \u062a\u0639\u0637\u06cc\u0644 \u0627\u0633\u062a\u061b \u0622\u062e\u0631\u06cc\u0646 \u0646\u0631\u062e \u0645\u0639\u0627\u0645\u0644\u0627\u062a\u06cc \u0646\u0645\u0627\u06cc\u0634 \u062f\u0627\u062f\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f.',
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

export function formatToman(n, decimals = 0) {
  if (!Number.isFinite(n)) return '\u2014';
  return new Intl.NumberFormat('fa-IR', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
  }).format(Math.round(n * 10 ** decimals) / 10 ** decimals);
}

export function formatQuoteMessage(quote, snapshot) {
  const c = quote.currency;
  const arrow = quote.direction === 'up' ? '\ud83d\udcc8' : quote.direction === 'down' ? '\ud83d\udcc9' : '\u27a1\ufe0f';
  const unit = c.quoteUnitLabel || (c.quoteUnit > 1 ? `\u0647\u0631 ${c.quoteUnit}` : '\u0647\u0631 \u0648\u0627\u062d\u062f');
  const lines = [
    `${c.flag} <b>${c.nameFa}</b> (${c.code})`,
    '',
    `\ud83d\udcb0 <b>${formatToman(quote.price, c.decimals)}</b> \u062a\u0648\u0645\u0627\u0646`,
    `<i>${unit}</i>`,
  ];
  if (quote.priceUsd != null) {
    lines.push(`\ud83d\udcb5 ${quote.priceUsd} USD`);
  }
  if (quote.change || quote.changePercent) {
    const sign = quote.change > 0 ? '+' : '';
    lines.push(
      `${arrow} \u062a\u063a\u06cc\u06cc\u0631: ${sign}${formatToman(quote.change, c.decimals)} (${sign}${quote.changePercent.toFixed(2)}\u066a)`
    );
  }
  if (quote.high != null && quote.low != null) {
    lines.push(`\u0628\u0627\u0644\u0627: ${formatToman(quote.high, c.decimals)} \u00b7 \u067e\u0627\u06cc\u06cc\u0646: ${formatToman(quote.low, c.decimals)}`);
  }
  if (snapshot?.note) lines.push('', `\u26a0\ufe0f ${snapshot.note}`);
  lines.push('', `\u0645\u0646\u0628\u0639: ${snapshot?.sourceName || '\u2014'}`);
  return lines.join('\n');
}

export function formatFeaturedSummary(snapshot) {
  const featured = ['USD', 'EUR', 'AED', 'TRY', 'USDT', 'XAU18', 'SEKEE'];
  const byCode = Object.fromEntries((snapshot.quotes || []).map((q) => [q.code, q]));
  const lines = ['\ud83d\udcb1 <b>\u0646\u0631\u062e\u200c\u0647\u0627\u06cc \u0645\u0647\u0645 \u0628\u0627\u0632\u0627\u0631 \u0622\u0632\u0627\u062f</b>', ''];
  for (const code of featured) {
    const q = byCode[code];
    if (!q) continue;
    const arrow = q.direction === 'up' ? '\u2191' : q.direction === 'down' ? '\u2193' : '\u00b7';
    lines.push(
      `${q.currency.flag} <b>${q.currency.nameFa}</b>: ${formatToman(q.price, q.currency.decimals)} \u062a\u0648\u0645\u0627\u0646 ${arrow}`
    );
  }
  if (snapshot.note) lines.push('', `\u26a0\ufe0f ${snapshot.note}`);
  lines.push('', `\u0645\u0646\u0628\u0639: ${snapshot.sourceName}`);
  return lines.join('\n');
}
