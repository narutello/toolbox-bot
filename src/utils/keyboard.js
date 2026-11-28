import { InlineKeyboard, Keyboard } from 'grammy';

/**
 * Persistent Reply Keyboard (buttons under chat input)
 */
export function replyMainMenuKeyboard(t) {
  return new Keyboard()
    .text(t('menu.security'))
    .text(t('menu.developer'))
    .row()
    .text(t('menu.text'))
    .text(t('menu.generators'))
    .row()
    .text(t('menu.utility'))
    .row()
    .text(t('menu.favorites'))
    .text(t('menu.history'))
    .row()
    .text(t('menu.settings'))
    .text(t('menu.help'))
    .resized()
    .persistent();
}

/**
 * Inline main menu (for editing messages / back buttons)
 */
export function mainMenuKeyboard(t) {
  return new InlineKeyboard()
    .text(t('menu.security'), 'menu:security')
    .text(t('menu.developer'), 'menu:developer')
    .row()
    .text(t('menu.text'), 'menu:text')
    .text(t('menu.generators'), 'menu:generators')
    .row()
    .text(t('menu.utility'), 'menu:utility')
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

  for (let i = 0; i < slice.length; i++) {
    const tool = slice[i];
    kb.text(tool.name, `tool:${tool.id}`);
    if (i % 2 === 1) kb.row();
  }
  if (slice.length % 2 === 1) kb.row();

  if (page > 0 || start + pageSize < tools.length) {
    if (page > 0) kb.text('◀️', `cat:${category}:${page - 1}`);
    kb.text(`${page + 1}`, `cat:${category}:${page}`);
    if (start + pageSize < tools.length) kb.text('▶️', `cat:${category}:${page + 1}`);
    kb.row();
  }

  kb.text(t('common.back'), 'menu:main');
  return kb;
}

export function toolActionKeyboard(toolId, isFavorite, t) {
  const kb = new InlineKeyboard();
  kb.text(t('tool.run'), `run:${toolId}`);
  kb.text(isFavorite ? t('tool.unfavorite') : t('tool.favorite'), `fav:${toolId}`);
  kb.row();
  kb.text(t('common.back'), 'menu:main');
  return kb;
}

export function backKeyboard(callback = 'menu:main', label) {
  return new InlineKeyboard().text(label || '⬅️ Back', callback);
}

export function confirmKeyboard(yesCb, noCb, t) {
  return new InlineKeyboard().text(t('common.yes'), yesCb).text(t('common.no'), noCb);
}

export function languageKeyboard(current) {
  return new InlineKeyboard()
    .text(current === 'fa' ? '✅ فارسی' : 'فارسی', 'lang:fa')
    .text(current === 'en' ? '✅ English' : 'English', 'lang:en')
    .row()
    .text('⬅️ Back', 'menu:settings');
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
