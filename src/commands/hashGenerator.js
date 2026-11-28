import { InlineKeyboard } from 'grammy';
import { hashText } from '../utils/crypto.js';
import { escapeHtml } from '../utils/keyboard.js';

const ALGOS = [
  { id: 'md5', label: 'MD5' },
  { id: 'sha1', label: 'SHA-1' },
  { id: 'sha256', label: 'SHA-256' },
  { id: 'sha512', label: 'SHA-512' },
];

function previewText(text, max = 80) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

function algoKeyboard(lang = 'fa', copyPayload = null, activeAlgo = null) {
  const isFa = lang === 'fa';
  const rows = [];

  const algoRow = (a, b) =>
    [a, b].map((algo) => ({
      text: activeAlgo === algo.id ? `• ${algo.label}` : algo.label,
      callback_data: `hash:algo:${algo.id}`,
      style: activeAlgo === algo.id ? 'primary' : undefined,
    }));

  rows.push(algoRow(ALGOS[0], ALGOS[1]));
  rows.push(algoRow(ALGOS[2], ALGOS[3]));

  rows.push([
    {
      text: isFa ? '📋 همه الگوریتم‌ها' : '📋 All algorithms',
      callback_data: 'hash:algo:all',
      style: activeAlgo === 'all' ? 'primary' : undefined,
    },
  ]);

  if (copyPayload) {
    rows.push([
      {
        text: isFa ? '📋 کپی نتیجه' : '📋 Copy result',
        copy_text: { text: copyPayload },
        style: 'success',
      },
    ]);
  }

  rows.push([
    {
      text: isFa ? '✏️ متن جدید' : '✏️ New text',
      callback_data: 'hash:new',
    },
    {
      text: isFa ? '⬅️ بازگشت' : '⬅️ Back',
      callback_data: 'menu:security',
    },
  ]);

  return new InlineKeyboard(rows);
}

function buildPrompt(lang = 'fa') {
  if (lang === 'fa') {
    return (
      '<b>#️⃣ تولید هش</b>\n\n' +
      'متنی که می‌خوای هش بشه رو بفرست.\n' +
      'بعدش الگوریتم رو با دکمه انتخاب می‌کنی.'
    );
  }
  return (
    '<b>#️⃣ Hash Generator</b>\n\n' +
    'Send the text you want to hash.\n' +
    'Then pick an algorithm with the buttons.'
  );
}

function buildChooseAlgo(text, lang = 'fa') {
  const preview = escapeHtml(previewText(text));
  if (lang === 'fa') {
    return (
      `<b>#️⃣ تولید هش</b>\n\n` +
      `<b>متن:</b>\n<code>${preview}</code>\n\n` +
      `الگوریتم رو انتخاب کن:`
    );
  }
  return (
    `<b>#️⃣ Hash Generator</b>\n\n` +
    `<b>Text:</b>\n<code>${preview}</code>\n\n` +
    `Choose an algorithm:`
  );
}

function buildResult(algo, digest, text, lang = 'fa') {
  const preview = escapeHtml(previewText(text));
  const algoLabel = algo.toUpperCase();
  if (lang === 'fa') {
    return (
      `<b>#️⃣ هش ${algoLabel}</b>\n\n` +
      `<b>متن:</b>\n<code>${preview}</code>\n\n` +
      `<b>نتیجه:</b>\n<code>${escapeHtml(digest)}</code>\n\n` +
      `می‌تونی الگوریتم دیگه‌ای هم امتحان کنی یا نتیجه را کپی کنی.`
    );
  }
  return (
    `<b>#️⃣ Hash ${algoLabel}</b>\n\n` +
    `<b>Text:</b>\n<code>${preview}</code>\n\n` +
    `<b>Result:</b>\n<code>${escapeHtml(digest)}</code>\n\n` +
    `Try another algorithm or copy the result.`
  );
}

function buildAllResults(text, lang = 'fa') {
  const preview = escapeHtml(previewText(text));
  const lines = ALGOS.map((a) => {
    const dig = hashText(text, a.id);
    return `<b>${a.label}</b>\n<code>${escapeHtml(dig)}</code>`;
  });
  if (lang === 'fa') {
    return (
      `<b>#️⃣ همه هش‌ها</b>\n\n` +
      `<b>متن:</b>\n<code>${preview}</code>\n\n` +
      lines.join('\n\n')
    );
  }
  return (
    `<b>#️⃣ All Hashes</b>\n\n` +
    `<b>Text:</b>\n<code>${preview}</code>\n\n` +
    lines.join('\n\n')
  );
}

function allDigestsPlain(text) {
  return ALGOS.map((a) => `${a.label}: ${hashText(text, a.id)}`).join('\n');
}

export async function openHashGenerator(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingHash = true;
  ctx.session.hashText = null;
  ctx.session.lastHash = null;
  ctx.session.pendingTool = null;

  const msg = buildPrompt(lang);
  if (ctx.callbackQuery) {
    await ctx.editMessageText(msg, { parse_mode: 'HTML' }).catch(async () => {
      await ctx.reply(msg, { parse_mode: 'HTML' }).catch(() => {});
    });
  } else {
    await ctx.reply(msg, { parse_mode: 'HTML' }).catch(() => {});
  }
}

export function registerHashGenerator(bot) {
  bot.callbackQuery('hash:new', async (ctx) => {
    await openHashGenerator(ctx);
  });

  bot.callbackQuery(/^hash:algo:(md5|sha1|sha256|sha512|all)$/, async (ctx) => {
    const lang = ctx.lang || 'fa';
    const text = ctx.session?.hashText;
    if (!text) {
      await openHashGenerator(ctx);
      return;
    }

    const algo = ctx.match[1];
    let body;
    let copyPayload = null;

    if (algo === 'all') {
      body = buildAllResults(text, lang);
      copyPayload = allDigestsPlain(text);
      ctx.session.lastHash = copyPayload;
    } else {
      const digest = hashText(text, algo);
      body = buildResult(algo, digest, text, lang);
      copyPayload = digest;
      ctx.session.lastHash = digest;
    }

    await ctx
      .editMessageText(body, {
        parse_mode: 'HTML',
        reply_markup: algoKeyboard(lang, copyPayload, algo),
      })
      .catch(async () => {
        await ctx
          .reply(body, {
            parse_mode: 'HTML',
            reply_markup: algoKeyboard(lang, copyPayload, algo),
          })
          .catch(() => {});
      });
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingHash) {
      return next();
    }

    if (ctx.session.pendingPwLength || (ctx.session.pendingTool && ctx.session.pendingTool !== 'hash_generator')) {
      return next();
    }

    const lang = ctx.lang || 'fa';
    const text = ctx.message.text || '';

    if (!text.trim()) {
      await ctx
        .reply(lang === 'fa' ? '❌ متن خالی است.' : '❌ Text is empty.')
        .catch(() => {});
      return;
    }

    if (text.length > 10000) {
      await ctx
        .reply(lang === 'fa' ? '❌ متن خیلی طولانی است.' : '❌ Text is too long.')
        .catch(() => {});
      return;
    }

    ctx.session.hashText = text;
    ctx.session.pendingHash = false;
    ctx.session.lastHash = null;

    await ctx
      .reply(buildChooseAlgo(text, lang), {
        parse_mode: 'HTML',
        reply_markup: algoKeyboard(lang, null, null),
      })
      .catch(() => {});
  });
}
