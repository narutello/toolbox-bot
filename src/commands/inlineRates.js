/**
 * Telegram Inline Mode — type @toolbox_bot دلار in any chat.
 */
import { searchCurrencies } from '../services/market/currencies.js';
import {
  fetchSnapshot,
  formatQuoteMessage,
  formatFeaturedSummary,
  formatToman,
} from '../services/market/market.js';
import { logger } from '../utils/logger.js';

function arrow(dir) {
  if (dir === 'up') return '📈';
  if (dir === 'down') return '📉';
  return '➡️';
}

function buildResults(query, market) {
  const results = [];
  const snapshot = market.snapshot;

  if (!snapshot) {
    results.push({
      type: 'article',
      id: 'error',
      title: '❌ نرخ در دسترس نیست',
      description: market.error || 'لطفاً بعداً تلاش کنید',
      input_message_content: {
        message_text: `❌ دریافت نرخ ناموفق بود.\n${market.error || ''}`.trim(),
      },
    });
    return results;
  }

  const q = String(query || '').trim();
  const matches = searchCurrencies(q);
  const byCode = Object.fromEntries(snapshot.quotes.map((x) => [x.code, x]));

  if (!q || /^(ارز|نرخ|قیمت|rate|price|all|همه)$/i.test(q)) {
    results.push({
      type: 'article',
      id: 'summary',
      title: '💱 نرخ‌های مهم',
      description: market.stale ? 'کش قدیمی' : 'بازار آزاد تهران',
      input_message_content: {
        message_text: formatFeaturedSummary(snapshot),
        parse_mode: 'HTML',
      },
    });
  }

  let rank = 0;
  for (const currency of matches) {
    const quote = byCode[currency.code];
    if (!quote) continue;
    rank += 1;
    if (rank > 20) break;
    const unitHint = currency.quoteUnitLabel || '';
    const descParts = [
      `${formatToman(quote.price, currency.decimals)} تومان`,
      unitHint,
      quote.changePercent
        ? `${quote.changePercent > 0 ? '+' : ''}${quote.changePercent.toFixed(2)}٪`
        : '',
    ].filter(Boolean);

    results.push({
      type: 'article',
      id: `rate:${currency.code}`,
      title: `${currency.flag} ${currency.nameFa} (${currency.code})`,
      description: `${arrow(quote.direction)} ${descParts.join(' · ')}`,
      input_message_content: {
        message_text: formatQuoteMessage(quote, snapshot),
        parse_mode: 'HTML',
      },
    });
  }

  if (!results.length) {
    results.push({
      type: 'article',
      id: 'empty',
      title: 'چیزی پیدا نشد',
      description: 'مثلاً: دلار، یورو، طلا، تتر، BTC',
      input_message_content: {
        message_text: '❌ ارزی با این نام پیدا نشد.\nمثال: دلار · یورو · طلا · تتر · بیتکوین',
      },
    });
  }

  return results;
}

export function registerInlineRates(bot) {
  bot.on('inline_query', async (ctx) => {
    try {
      const query = ctx.inlineQuery.query || '';
      const market = await fetchSnapshot();
      const results = buildResults(query, market);
      await ctx.answerInlineQuery(results, {
        cache_time: market.ok && !market.stale ? 60 : 10,
        is_personal: false,
      });
    } catch (err) {
      logger.error('inline_query error', { error: err.message });
      try {
        await ctx.answerInlineQuery(
          [
            {
              type: 'article',
              id: 'fail',
              title: 'خطا',
              description: 'دریافت نرخ ناموفق',
              input_message_content: {
                message_text: '❌ خطا در دریافت نرخ ارز. بعداً دوباره تلاش کنید.',
              },
            },
          ],
          { cache_time: 5 }
        );
      } catch {
        // ignore
      }
    }
  });
}
