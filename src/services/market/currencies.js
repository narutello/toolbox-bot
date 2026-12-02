/** Currency catalog adapted from Arzhub for Toolbox Bot */

export const CURRENCIES = [
  { code: 'USD', nameFa: '\u062f\u0644\u0627\u0631 \u0622\u0645\u0631\u06cc\u06a9\u0627', nameEn: 'US Dollar', flag: '\ud83c\uddfa\ud83c\uddf8', tgjuKey: 'price_dollar_rl', bonbastKey: 'usd', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u062f\u0644\u0627\u0631', 'dollar', 'usd', '\u062f\u0644\u0627\u0631 \u0622\u0645\u0631\u06cc\u06a9\u0627'] },
  { code: 'EUR', nameFa: '\u06cc\u0648\u0631\u0648', nameEn: 'Euro', flag: '\ud83c\uddea\ud83c\uddfa', tgjuKey: 'price_eur', bonbastKey: 'eur', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u06cc\u0648\u0631\u0648', 'euro', 'eur'] },
  { code: 'GBP', nameFa: '\u067e\u0648\u0646\u062f \u0627\u0646\u06af\u0644\u06cc\u0633', nameEn: 'British Pound', flag: '\ud83c\uddec\ud83c\udde7', tgjuKey: 'price_gbp', bonbastKey: 'gbp', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u067e\u0648\u0646\u062f', 'pound', 'gbp', 'sterling'] },
  { code: 'AED', nameFa: '\u062f\u0631\u0647\u0645 \u0627\u0645\u0627\u0631\u0627\u062a', nameEn: 'UAE Dirham', flag: '\ud83c\udde6\ud83c\uddea', tgjuKey: 'price_aed', bonbastKey: 'aed', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u062f\u0631\u0647\u0645', 'dirham', 'aed', '\u0627\u0645\u0627\u0631\u0627\u062a'] },
  { code: 'TRY', nameFa: '\u0644\u06cc\u0631 \u062a\u0631\u06a9\u06cc\u0647', nameEn: 'Turkish Lira', flag: '\ud83c\uddf9\ud83c\uddf7', tgjuKey: 'price_try', bonbastKey: 'try', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u0644\u06cc\u0631', 'lira', 'try', '\u062a\u0631\u06a9\u06cc\u0647'] },
  { code: 'CNY', nameFa: '\u06cc\u0648\u0627\u0646 \u0686\u06cc\u0646', nameEn: 'Chinese Yuan', flag: '\ud83c\udde8\ud83c\uddf3', tgjuKey: 'price_cny', bonbastKey: 'cny', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u06cc\u0648\u0627\u0646', 'yuan', 'cny', '\u0686\u06cc\u0646'] },
  { code: 'CHF', nameFa: '\u0641\u0631\u0627\u0646\u06a9 \u0633\u0648\u0626\u06cc\u0633', nameEn: 'Swiss Franc', flag: '\ud83c\udde8\ud83c\udded', tgjuKey: 'price_chf', bonbastKey: 'chf', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u0641\u0631\u0627\u0646\u06a9', 'franc', 'chf'] },
  { code: 'JPY', nameFa: '\u06cc\u0646 \u0698\u0627\u067e\u0646', nameEn: 'Japanese Yen', flag: '\ud83c\uddef\ud83c\uddf5', tgjuKey: 'price_jpy', bonbastKey: 'jpy', quoteUnit: 100, quoteUnitLabel: '\u0647\u0631 \u06f1\u06f0\u06f0 \u06cc\u0646', featured: true, decimals: 0, kind: 'fx', aliases: ['\u06cc\u0646', 'yen', 'jpy'] },
  { code: 'CAD', nameFa: '\u062f\u0644\u0627\u0631 \u06a9\u0627\u0646\u0627\u062f\u0627', nameEn: 'Canadian Dollar', flag: '\ud83c\udde8\ud83c\udde6', tgjuKey: 'price_cad', bonbastKey: 'cad', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u06a9\u0627\u0646\u0627\u062f\u0627', 'cad'] },
  { code: 'AUD', nameFa: '\u062f\u0644\u0627\u0631 \u0627\u0633\u062a\u0631\u0627\u0644\u06cc\u0627', nameEn: 'Australian Dollar', flag: '\ud83c\udde6\ud83c\uddfa', tgjuKey: 'price_aud', bonbastKey: 'aud', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u0627\u0633\u062a\u0631\u0627\u0644\u06cc\u0627', 'aud'] },
  { code: 'SAR', nameFa: '\u0631\u06cc\u0627\u0644 \u0633\u0639\u0648\u062f\u06cc', nameEn: 'Saudi Riyal', flag: '\ud83c\uddf8\ud83c\udde6', tgjuKey: 'price_sar', bonbastKey: 'sar', quoteUnit: 1, featured: true, decimals: 0, kind: 'fx', aliases: ['\u0631\u06cc\u0627\u0644 \u0633\u0639\u0648\u062f\u06cc', 'sar', '\u0633\u0639\u0648\u062f\u06cc'] },
  { code: 'IQD', nameFa: '\u062f\u06cc\u0646\u0627\u0631 \u0639\u0631\u0627\u0642', nameEn: 'Iraqi Dinar', flag: '\ud83c\uddee\ud83c\uddf6', tgjuKey: 'price_iqd', bonbastKey: 'iqd', quoteUnit: 1, featured: false, decimals: 0, kind: 'fx', aliases: ['\u062f\u06cc\u0646\u0627\u0631', 'iqd', '\u0639\u0631\u0627\u0642'] },
  { code: 'RUB', nameFa: '\u0631\u0648\u0628\u0644 \u0631\u0648\u0633\u06cc\u0647', nameEn: 'Russian Ruble', flag: '\ud83c\uddf7\ud83c\uddfa', tgjuKey: 'price_rub', bonbastKey: 'rub', quoteUnit: 1, featured: false, decimals: 0, kind: 'fx', aliases: ['\u0631\u0648\u0628\u0644', 'ruble', 'rub'] },
  { code: 'XAU18', nameFa: '\u0637\u0644\u0627\u06cc \u06f1\u06f8 \u0639\u06cc\u0627\u0631', nameEn: '18K Gold', flag: '\ud83e\udd47', tgjuKey: 'geram18', quoteUnit: 1, quoteUnitLabel: '\u0647\u0631 \u06af\u0631\u0645', featured: true, decimals: 0, kind: 'metal', aliases: ['\u0637\u0644\u0627', '\u0637\u0644\u0627\u06cc \u06f1\u06f8', 'gold', 'geram18', '\u0639\u06cc\u0627\u0631'] },
  { code: 'MESG', nameFa: '\u0645\u062b\u0642\u0627\u0644 \u0637\u0644\u0627', nameEn: 'Gold Mesghal', flag: '\ud83e\udd47', tgjuKey: 'mesghal', quoteUnit: 1, featured: false, decimals: 0, kind: 'metal', aliases: ['\u0645\u062b\u0642\u0627\u0644', 'mesghal'] },
  { code: 'SEKEE', nameFa: '\u0633\u06a9\u0647 \u0627\u0645\u0627\u0645\u06cc', nameEn: 'Emami Coin', flag: '\ud83e\ude99', tgjuKey: 'sekee', quoteUnit: 1, featured: true, decimals: 0, kind: 'metal', aliases: ['\u0633\u06a9\u0647', '\u0627\u0645\u0627\u0645\u06cc', 'sekee', '\u0633\u06a9\u0647 \u0627\u0645\u0627\u0645\u06cc'] },
  { code: 'SEKEB', nameFa: '\u0633\u06a9\u0647 \u0628\u0647\u0627\u0631 \u0622\u0632\u0627\u062f\u06cc', nameEn: 'Bahar Azadi', flag: '\ud83e\ude99', tgjuKey: 'sekeb', quoteUnit: 1, featured: false, decimals: 0, kind: 'metal', aliases: ['\u0628\u0647\u0627\u0631', '\u0622\u0632\u0627\u062f\u06cc', 'sekeb'] },
  { code: 'NIM', nameFa: '\u0646\u06cc\u0645 \u0633\u06a9\u0647', nameEn: 'Half Coin', flag: '\ud83e\ude99', tgjuKey: 'nim', quoteUnit: 1, featured: false, decimals: 0, kind: 'metal', aliases: ['\u0646\u06cc\u0645', 'nim'] },
  { code: 'ROB', nameFa: '\u0631\u0628\u0639 \u0633\u06a9\u0647', nameEn: 'Quarter Coin', flag: '\ud83e\ude99', tgjuKey: 'rob', quoteUnit: 1, featured: false, decimals: 0, kind: 'metal', aliases: ['\u0631\u0628\u0639', 'rob'] },
  { code: 'BTC', nameFa: '\u0628\u06cc\u062a\u200c\u06a9\u0648\u06cc\u0646', nameEn: 'Bitcoin', flag: '\u20bf', tgjuKey: 'crypto-bitcoin-irr', tgjuUsdKey: 'crypto-bitcoin', quoteUnit: 1, featured: true, decimals: 0, decimalsUsd: 2, kind: 'crypto', aliases: ['\u0628\u06cc\u062a\u06a9\u0648\u06cc\u0646', 'bitcoin', 'btc', '\u0628\u06cc\u062a'] },
  { code: 'ETH', nameFa: '\u0627\u062a\u0631\u06cc\u0648\u0645', nameEn: 'Ethereum', flag: '\u039e', tgjuKey: 'crypto-ethereum-irr', tgjuUsdKey: 'crypto-ethereum', quoteUnit: 1, featured: true, decimals: 0, decimalsUsd: 2, kind: 'crypto', aliases: ['\u0627\u062a\u0631\u06cc\u0648\u0645', 'ethereum', 'eth'] },
  { code: 'USDT', nameFa: '\u062a\u062a\u0631', nameEn: 'Tether', flag: '\u20ae', tgjuKey: 'crypto-tether-irr', tgjuUsdKey: 'crypto-tether', quoteUnit: 1, featured: true, decimals: 0, decimalsUsd: 4, kind: 'crypto', aliases: ['\u062a\u062a\u0631', 'tether', 'usdt', 'USDT'] },
  { code: 'GRAM', nameFa: '\u062a\u0648\u0646 (\u06af\u0631\u0627\u0645)', nameEn: 'TON', flag: '\ud83d\udc8e', tgjuKey: 'crypto-toncoin-irr', tgjuUsdKey: 'crypto-toncoin', quoteUnit: 1, featured: true, decimals: 0, decimalsUsd: 4, kind: 'crypto', aliases: ['\u062a\u0648\u0646', 'ton', 'gram', '\u06af\u0631\u0627\u0645', 'toncoin'] },
];

export const CURRENCY_BY_CODE = Object.fromEntries(CURRENCIES.map((c) => [c.code, c]));

export function searchCurrencies(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return CURRENCIES.filter((c) => c.featured);
  const compact = q.replace(/\s+/g, '');
  return CURRENCIES.filter((c) => {
    if (c.code.toLowerCase().includes(compact)) return true;
    if (c.nameFa.includes(q) || c.nameEn.toLowerCase().includes(q)) return true;
    return (c.aliases || []).some((a) => a.toLowerCase().includes(q) || q.includes(a.toLowerCase()));
  });
}
