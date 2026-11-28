import { InlineKeyboard } from 'grammy';
import { generatePassword } from '../utils/crypto.js';
import { escapeHtml } from '../utils/keyboard.js';

const DEFAULT_OPTS = {
  length: 16,
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbols: true,
  excludeAmbiguous: true,
};

function getOpts(session) {
  if (!session.pwOpts) {
    session.pwOpts = { ...DEFAULT_OPTS };
  }
  return session.pwOpts;
}

function onOff(flag) {
  return flag ? '✅' : '❌';
}

function buildKeyboard(opts, lang = 'fa', password = null) {
  const isFa = lang === 'fa';
  const rows = [];

  rows.push([
    {
      text: isFa ? '🔐 ساخت رمز' : '🔐 Generate',
      callback_data: 'pw:generate',
      style: 'primary',
    },
  ]);

  if (password) {
    rows.push([
      {
        text: isFa ? '📋 کپی رمز' : '📋 Copy password',
        copy_text: { text: password },
        style: 'success',
      },
    ]);
  }

  rows.push([
    {
      text: `${onOff(opts.uppercase)} ${isFa ? 'حروف بزرگ' : 'Uppercase'}`,
      callback_data: 'pw:toggle:uppercase',
    },
    {
      text: `${onOff(opts.lowercase)} ${isFa ? 'حروف کوچک' : 'Lowercase'}`,
      callback_data: 'pw:toggle:lowercase',
    },
  ]);
  rows.push([
    {
      text: `${onOff(opts.numbers)} ${isFa ? 'اعداد' : 'Numbers'}`,
      callback_data: 'pw:toggle:numbers',
    },
    {
      text: `${onOff(opts.symbols)} ${isFa ? 'نمادها' : 'Symbols'}`,
      callback_data: 'pw:toggle:symbols',
    },
  ]);
  rows.push([
    {
      text: `${onOff(opts.excludeAmbiguous)} ${isFa ? 'بدون مبهم' : 'No ambiguous'}`,
      callback_data: 'pw:toggle:excludeAmbiguous',
    },
  ]);

  rows.push([
    {
      text: isFa ? `📏 طول: ${opts.length}` : `📏 Length: ${opts.length}`,
      callback_data: 'pw:length',
    },
  ]);

  rows.push([
    {
      text: isFa ? '⬅️ بازگشت' : '⬅️ Back',
      callback_data: 'menu:security',
    },
  ]);

  return new InlineKeyboard(rows);
}

function buildMessage(opts, password, lang = 'fa') {
  const isFa = lang === 'fa';
  const lines = [];

  lines.push(isFa ? '<b>🔐 تولید رمز عبور</b>' : '<b>🔐 Password Generator</b>');
  lines.push('');

  if (password) {
    lines.push(isFa ? '<b>رمز ساخته‌شده:</b>' : '<b>Generated:</b>');
    lines.push(`<code>${escapeHtml(password)}</code>`);
    lines.push('');
  }

  lines.push(isFa ? '<b>تنظیمات فعلی:</b>' : '<b>Current settings:</b>');
  lines.push(
    isFa
      ? `طول: <b>${opts.length}</b> | بزرگ: ${onOff(opts.uppercase)} | کوچک: ${onOff(opts.lowercase)}\nعدد: ${onOff(opts.numbers)} | نماد: ${onOff(opts.symbols)} | بدون مبهم: ${onOff(opts.excludeAmbiguous)}`
      : `Length: <b>${opts.length}</b> | Upper: ${onOff(opts.uppercase)} | Lower: ${onOff(opts.lowercase)}\nNumbers: ${onOff(opts.numbers)} | Symbols: ${onOff(opts.symbols)} | No ambiguous: ${onOff(opts.excludeAmbiguous)}`
  );
  lines.push('');
  lines.push(
    isFa
      ? 'دکمه <b>ساخت رمز</b> را بزن یا تنظیمات را تغییر بده.'
      : 'Press <b>Generate</b> or change the options below.'
  );

  return lines.join('\n');
}

function ensureAtLeastOneCharset(opts) {
  if (!opts.uppercase && !opts.lowercase && !opts.numbers && !opts.symbols) {
    opts.lowercase = true;
  }
  return opts;
}

export async function openPasswordGenerator(ctx) {
  const opts = getOpts(ctx.session);
  const lang = ctx.lang || 'fa';
  const password = ctx.session.lastPassword || null;
  const text = buildMessage(opts, password, lang);
  const kb = buildKeyboard(opts, lang, password);

  if (ctx.callbackQuery) {
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  } else {
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }).catch(() => {});
  }
}

export function registerPasswordGenerator(bot) {
  bot.callbackQuery('tool:password_generator', async (ctx) => {
    await openPasswordGenerator(ctx);
  });

  bot.callbackQuery('run:password_generator', async (ctx) => {
    await openPasswordGenerator(ctx);
  });

  bot.callbackQuery('pw:generate', async (ctx) => {
    const opts = ensureAtLeastOneCharset(getOpts(ctx.session));
    const lang = ctx.lang || 'fa';
    let password = null;
    try {
      password = generatePassword(opts);
      ctx.session.lastPassword = password;
    } catch {
      password = null;
      ctx.session.lastPassword = null;
    }
    const text = buildMessage(opts, password, lang);
    await ctx
      .editMessageText(text, {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, password),
      })
      .catch(() => {});
  });

  bot.callbackQuery(/^pw:toggle:(uppercase|lowercase|numbers|symbols|excludeAmbiguous)$/, async (ctx) => {
    const key = ctx.match[1];
    const opts = getOpts(ctx.session);
    opts[key] = !opts[key];
    ensureAtLeastOneCharset(opts);
    const lang = ctx.lang || 'fa';
    const password = ctx.session.lastPassword || null;
    await ctx
      .editMessageText(buildMessage(opts, password, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, password),
      })
      .catch(() => {});
  });

  bot.callbackQuery('pw:length', async (ctx) => {
    const lang = ctx.lang || 'fa';
    ctx.session.pendingPwLength = true;
    const msg =
      lang === 'fa'
        ? 'طول رمز را بین <b>۸</b> تا <b>۱۲۸</b> وارد کن:\n(مثال: <code>20</code>)'
        : 'Enter password length between <b>8</b> and <b>128</b>:\n(example: <code>20</code>)';
    await ctx.reply(msg, { parse_mode: 'HTML' }).catch(() => {});
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingPwLength) {
      return next();
    }

    const lang = ctx.lang || 'fa';
    const raw = (ctx.message.text || '').trim();
    const n = Number(raw);

    if (!Number.isInteger(n) || n < 8 || n > 128) {
      await ctx
        .reply(
          lang === 'fa'
            ? '❌ عدد صحیح بین ۸ تا ۱۲۸ وارد کن.'
            : '❌ Enter an integer between 8 and 128.'
        )
        .catch(() => {});
      return;
    }

    ctx.session.pendingPwLength = false;
    const opts = getOpts(ctx.session);
    opts.length = n;
    const password = ctx.session.lastPassword || null;

    await ctx
      .reply(buildMessage(opts, password, lang), {
        parse_mode: 'HTML',
        reply_markup: buildKeyboard(opts, lang, password),
      })
      .catch(() => {});
  });
}
