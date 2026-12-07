import { InlineKeyboard, Keyboard } from 'grammy';

export function replyMainMenuKeyboard(t) {
  return new Keyboard()
    .text(t('menu.security'))
    .text(t('menu.developer'))
    .row()
    .text(t('menu.text'))
    .text(t('menu.generators'))
    .row()
    .text(t('menu.utility'))
    .text(t('menu.network'))
    .row()
    .text(t('menu.favorites'))
    .text(t('menu.history'))
    .row()
    .text(t('menu.settings'))
    .text(t('menu.help'))
    .resized();
}

export function mainMenuKeyboard(t) {
  return new InlineKeyboard()
    .text(t('menu.security'), 'menu:security')
    .text(t('menu.developer'), 'menu:developer')
    .row()
    .text(t('menu.text'), 'menu:text')
    .text(t('menu.generators'), 'menu:generators')
    .row()
    .text(t('menu.utility'), 'menu:utility')
    .text(t('menu.network'), 'menu:network')
    .row()
    .text(t('menu.favorites'), 'menu:favorites')
    .text(t('menu.history'), 'menu:history')
    .row()
    .text(t('menu.settings'), 'menu:settings')
    .text(t('menu.help'), 'menu:help');
}

export function categoryKeyboard(tools, category, t, page = 0, pageSize = 8) {
  const kb = new InlineKeyboard();
  const start = page * pageSize;
  const slice = tools.slice(start, start + pageSize);
  const columns = category === 'security' ? 1 : 2;

  for (let i = 0; i < slice.length; i++) {
    const tool = slice[i];
    kb.text(tool.name, `tool:${tool.id}`);
    if ((i + 1) % columns === 0) kb.row();
  }
  if (slice.length % columns !== 0) kb.row();

  if (page > 0 || start + pageSize < tools.length) {
    if (page > 0) kb.text('\u25c0\ufe0f', `cat:${category}:${page - 1}`);
    kb.text(`${page + 1}`, `cat:${category}:${page}`);
    if (start + pageSize < tools.length) kb.text('\u25b6\ufe0f', `cat:${category}:${page + 1}`);
    kb.row();
  }

  kb.text(t('common.back'), 'menu:main');
  return kb;
}

export function toolActionKeyboard(toolId, isFavorite, t) {
  return new InlineKeyboard([
    [
      { text: t('tool.run'), callback_data: `run:${toolId}`, style: 'primary' },
      { text: isFavorite ? t('tool.unfavorite') : t('tool.favorite'), callback_data: `fav:${toolId}` },
    ],
    [{ text: t('common.back'), callback_data: 'menu:main' }],
  ]);
}

export function backKeyboard(callback = 'menu:main', label) {
  return new InlineKeyboard([[{ text: label || '\u2b05\ufe0f Back', callback_data: callback }]]);
}

export function confirmKeyboard(yesCb, noCb, t) {
  return new InlineKeyboard([
    [
      { text: t('common.yes'), callback_data: yesCb, style: 'success' },
      { text: t('common.no'), callback_data: noCb, style: 'danger' },
    ],
  ]);
}

export function languageKeyboard(current) {
  return new InlineKeyboard()
    .text(current === 'fa' ? '\u2705 \u0641\u0627\u0631\u0633\u06cc' : '\u0641\u0627\u0631\u0633\u06cc', 'lang:fa')
    .text(current === 'en' ? '\u2705 English' : 'English', 'lang:en')
    .row()
    .text('\u2b05\ufe0f Back', 'menu:settings');
}

export function settingsKeyboard(t) {
  return new InlineKeyboard()
    .text(t('settings.language'), 'settings:language')
    .row()
    .text(t('common.back'), 'menu:main');
}

export function adminMenuKeyboard(t) {
  return new InlineKeyboard()
    .text(t('admin.stats'), 'admin:stats')
    .text(t('admin.users'), 'admin:users')
    .row()
    .text(t('admin.tools'), 'admin:tools')
    .text(t('admin.broadcast'), 'admin:broadcast')
    .row()
    .text(t('admin.fileshare') || '📎 File Share', 'admin:fileshare')
    .text(t('admin.maintenance'), 'admin:maintenance')
    .row()
    .text(t('common.back'), 'menu:main');
}

export function escapeHtml(text) {
  if (text == null) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
