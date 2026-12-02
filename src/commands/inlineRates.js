/**
 * Telegram Inline Mode — type @toollbox_bot دلار in any chat.
 * Uses HTML cards, expandable blockquotes, copy_text & styled buttons.
 */
import { searchCurrencies } from '../services/market/currencies.js';
import {
  fetchSnapshot,
  formatQuoteMessage,
  formatFeaturedSummary,
  formatToman,
  quoteReplyMarkup,
  summaryReplyMarkup,
} from '../services/market/market.js';
import { logger } from '../utils/logger.js';

function arrow(dir) {
  if (dir === 'up') return '📈';
  if (dir === 'down') return '📉';
  return '➡️';
}

function failResults(message) {
  return [
    {
      type: 'article',
      id: 'fail',
      title: '❌ خطا در دریافت نرخ',
      description: message || 'بعداً دوباره تلاش کنید',
      input_message_content: {
        message_text: `❌ ${message || 'خطا در دریافت نرخ ارز. بعداً دوباره تلاش کنید.'}`,
      },
    },
  ];
}

function buildResults(query, market) {
  const results = [];
  const snapshot = market.snapshot;

  if (!snapshot) {
    return failResults(market.error || 'نرخ در دسترس نیست');
  }

  const q = String(query || '').trim();
  const matches = searchCurrencies(q);
  const byCode = Object.fromEntries(snapshot.quotes.map((x) => [x.code, x]));

  if (!q || /^(ارز|نرخ|قیمت|rate|price|all|همه)$/i.test(q)) {
    results.push({
      type: 'article',
      id: 'summary',
      title: '💱 نرخ‌های مهم بازار',
      description: market.stale ? '⚠️ دادهٔ کش‌شده' : 'دلار · یورو · طلا · تتر · …',
      input_message_content: {
        message_text: formatFeaturedSummary(snapshot),
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      },
      reply_markup: summaryReplyMarkup(snapshot),
    });
  }

  let rank = 0;
  for (const currency of matches) {
    const quote = byCode[currency.code];
    if (!quote) continue;
    rank += 1;
    if (rank > 20) break;

    const pct =
      quote.changePercent && Math.abs(quote.changePercent) >= 0.01
        ? ` ${quote.changePercent > 0 ? '+' : ''}${quote.changePercent.toFixed(1)}٪`
        : '';
    const desc = `${arrow(quote.direction)} ${formatToman(quote.price, currency.decimals)} تومان${pct}`;

    results.push({
      type: 'article',
      id: `rate-${currency.code}`,
      title: `${currency.flag} ${currency.nameFa}`.slice(0, 64),
      description: desc.slice(0, 120),
      input_message_content: {
        message_text: formatQuoteMessage(quote, snapshot),
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      },
      reply_markup: quoteReplyMarkup(quote, snapshot),
    });
  }

  if (!results.length) {
    results.push({
      type: 'article',
      id: 'empty',
      title: 'چیزی پیدا نشد',
      description: 'دلار · یورو · طلا · تتر · BTC',
      input_message_content: {
        message_text:
          '❌ ارزی با این نام پیدا نشد.\n\nامتحان کنید: <b>دلار</b> · <b>یورو</b> · <b>طلا</b> · <b>تتر</b> · <b>BTC</b>',
        parse_mode: 'HTML',
      },
    });
  }

  return results;
}

async function fetchSnapshotWithTimeout(ms = 8000) {
  let timer;
  try {
    return await Promise.race([
      fetchSnapshot(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function registerInlineRates(bot) {
  bot.on('inline_query', async (ctx) => {
    try {
      const query = ctx.inlineQuery.query || '';
      let market;
      try {
        market = await fetchSnapshotWithTimeout(8000);
      } catch (err) {
        logger.warn('inline market timeout/error', { error: err.message });
        await ctx.answerInlineQuery(failResults('دریافت نرخ طول کشید یا قطع شد'), {
          cache_time: 5,
          is_personal: false,
        });
        return;
      }

      const results = buildResults(query, market);
      await ctx.answerInlineQuery(results, {
        cache_time: market.ok && !market.stale ? 45 : 10,
        is_personal: false,
      });
    } catch (err) {
      logger.error('inline_query error', { error: err.message });
      try {
        await ctx.answerInlineQuery(failResults(err.message), { cache_time: 5 });
      } catch {
        // ignore
      }
    }
  });
}
