import { InlineKeyboard } from 'grammy';
import { hashText } from '../utils/crypto.js';
import { escapeHtml } from '../utils/keyboard.js';

const ALGOS = [
  { id: 'md5', label: 'MD5' },
  { id: 'sha1', label: 'SHA-1' },
  { id: 'sha256', label: 'SHA-256' },
  { id: 'sha512', label: 'SHA-512' },
];

function algoKeyboard(lang = 'fa') {
  const isFa = lang === 'fa';
  const kb = new InlineKeyboard();
  kb.text('MD5', 'hash:algo:md5')
    .text('SHA-1', 'hash:algo:sha1')
    .row()
    .text('SHA-256', 'hash:algo:sha256')
    .text('SHA-512', 'hash:algo:sha512')
    .row()
    .text(isFa ? '📋 همه الگوریتم‌ها' : '📋 All algorithms', 'hash:algo:all')
    .row()
    .text(isFa ? '✏️ متن جدید' : '✏️ New text', 'hash:new')
    .text(isFa ? '⬅️ بازگشت' : '⬅️ Back', 'menu:security');
  return kb;
}

function previewText(text, max = 80) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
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
      `می‌تونی الگوریتم دیگه‌ای هم امتحان کنی.`
    );
  }
  return (
    `<b>#️⃣ Hash ${algoLabel}</b>\n\n` +
    `<b>Text:</b>\n<code>${preview}</code>\n\n` +
    `<b>Result:</b>\n<code>${escapeHtml(digest)}</code>\n\n` +
    `You can try another algorithm.`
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

export async function openHashGenerator(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingHash = true;
  ctx.session.hashText = null;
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
    if (algo === 'all') {
      body = buildAllResults(text, lang);
    } else {
      const digest = hashText(text, algo);
      body = buildResult(algo, digest, text, lang);
    }

    await ctx
      .editMessageText(body, {
        parse_mode: 'HTML',
        reply_markup: algoKeyboard(lang),
      })
      .catch(async () => {
        await ctx
          .reply(body, {
            parse_mode: 'HTML',
            reply_markup: algoKeyboard(lang),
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

    await ctx
      .reply(buildChooseAlgo(text, lang), {
        parse_mode: 'HTML',
        reply_markup: algoKeyboard(lang),
      })
      .catch(() => {});
  });
}
