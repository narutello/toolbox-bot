import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../utils/keyboard.js';

const MODES = [
  { id: 'upper', fa: 'بزرگ (UPPER)', en: 'UPPER' },
  { id: 'lower', fa: 'کوچک (lower)', en: 'lower' },
  { id: 'title', fa: 'عنوان (Title)', en: 'Title Case' },
  { id: 'camel', fa: 'کمل (camelCase)', en: 'camelCase' },
  { id: 'snake', fa: 'اسنیک (snake_case)', en: 'snake_case' },
];

function convert(text, mode) {
  switch (mode) {
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    case 'camel':
      return text
        .toLowerCase()
        .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase());
    case 'snake':
      return text
        .replace(/\W+/g, ' ')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_');
    case 'upper':
    default:
      return text.toUpperCase();
  }
}

function previewText(text, max = 80) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

function modeKeyboard(lang = 'fa', copyPayload = null, activeMode = null) {
  const isFa = lang === 'fa';
  const rows = [];

  for (let i = 0; i < MODES.length; i += 2) {
    const row = [];
    for (let j = i; j < i + 2 && j < MODES.length; j++) {
      const m = MODES[j];
      const label = isFa ? m.fa : m.en;
      row.push({
        text: activeMode === m.id ? `• ${label}` : label,
        callback_data: `case:mode:${m.id}`,
        style: activeMode === m.id ? 'primary' : undefined,
      });
    }
    rows.push(row);
  }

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
      callback_data: 'case:new',
    },
    {
      text: isFa ? '⬅️ بازگشت' : '⬅️ Back',
      callback_data: 'menu:text',
    },
  ]);

  return new InlineKeyboard(rows);
}

function buildPrompt(lang = 'fa') {
  if (lang === 'fa') {
    return (
      '<b>🔤 تبدیل حروف</b>\n\n' +
      'متنی که می‌خوای تبدیل بشه رو بفرست.\n' +
      'بعدش نوع تبدیل رو با دکمه انتخاب می‌کنی.'
    );
  }
  return (
    '<b>🔤 Case Converter</b>\n\n' +
    'Send the text you want to convert.\n' +
    'Then pick a case style with the buttons.'
  );
}

function buildChooseMode(text, lang = 'fa') {
  const preview = escapeHtml(previewText(text));
  if (lang === 'fa') {
    return (
      `<b>🔤 تبدیل حروف</b>\n\n` +
      `<b>متن:</b>\n<code>${preview}</code>\n\n` +
      `نوع تبدیل رو انتخاب کن:`
    );
  }
  return (
    `<b>🔤 Case Converter</b>\n\n` +
    `<b>Text:</b>\n<code>${preview}</code>\n\n` +
    `Choose a case style:`
  );
}

function buildResult(mode, result, text, lang = 'fa') {
  const preview = escapeHtml(previewText(text));
  const modeMeta = MODES.find((m) => m.id === mode);
  const modeLabel = lang === 'fa' ? modeMeta?.fa || mode : modeMeta?.en || mode;
  if (lang === 'fa') {
    return (
      `<b>🔤 تبدیل حروف (${escapeHtml(modeLabel)})</b>\n\n` +
      `<b>متن اصلی:</b>\n<code>${preview}</code>\n\n` +
      `<b>نتیجه:</b>\n<code>${escapeHtml(result)}</code>\n\n` +
      `می‌تونی حالت دیگه‌ای هم امتحان کنی یا نتیجه را کپی کنی.`
    );
  }
  return (
    `<b>🔤 Case Converter (${escapeHtml(modeLabel)})</b>\n\n` +
    `<b>Original:</b>\n<code>${preview}</code>\n\n` +
    `<b>Result:</b>\n<code>${escapeHtml(result)}</code>\n\n` +
    `Try another style or copy the result.`
  );
}

export async function openCaseConverter(ctx) {
  const lang = ctx.lang || 'fa';
  ctx.session.pendingCase = true;
  ctx.session.caseText = null;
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

export function registerCaseConverter(bot) {
  bot.callbackQuery('case:new', async (ctx) => {
    await openCaseConverter(ctx);
  });

  bot.callbackQuery(/^case:mode:(upper|lower|title|camel|snake)$/, async (ctx) => {
    const lang = ctx.lang || 'fa';
    const text = ctx.session?.caseText;
    if (!text) {
      await openCaseConverter(ctx);
      return;
    }

    const mode = ctx.match[1];
    const result = convert(text, mode);

    await ctx
      .editMessageText(buildResult(mode, result, text, lang), {
        parse_mode: 'HTML',
        reply_markup: modeKeyboard(lang, result, mode),
      })
      .catch(async () => {
        await ctx
          .reply(buildResult(mode, result, text, lang), {
            parse_mode: 'HTML',
            reply_markup: modeKeyboard(lang, result, mode),
          })
          .catch(() => {});
      });
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.session?.pendingCase) {
      return next();
    }

    if (
      ctx.session.pendingPwLength ||
      ctx.session.pendingHash ||
      (ctx.session.pendingTool && ctx.session.pendingTool !== 'case_converter')
    ) {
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

    ctx.session.caseText = text;
    ctx.session.pendingCase = false;

    await ctx
      .reply(buildChooseMode(text, lang), {
        parse_mode: 'HTML',
        reply_markup: modeKeyboard(lang, null, null),
      })
      .catch(() => {});
  });
}
