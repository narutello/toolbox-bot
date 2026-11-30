import { InlineKeyboard } from 'grammy';
import { mainMenuKeyboard, categoryKeyboard, replyMainMenuKeyboard, settingsKeyboard } from '../utils/keyboard.js';
import { getLocalizedTools, getLocalizedTool } from '../core/registry.js';
import { settings } from '../config/settings.js';
import { listFavorites } from '../database/repositories/favoritesRepository.js';
import { getUserHistory } from '../database/repositories/historyRepository.js';

const CATEGORY_KEYS = {
  security: 'menu.security',
  developer: 'menu.developer',
  text: 'menu.text',
  generators: 'menu.generators',
  utility: 'menu.utility',
  network: 'menu.network',
};

export function registerMenus(bot) {
  bot.callbackQuery('menu:main', async (ctx) => {
    const t = ctx.t;
    await ctx
      .editMessageText(t('start.welcome'), {
        parse_mode: 'HTML',
        reply_markup: mainMenuKeyboard(t),
      })
      .catch(async () => {
        await ctx.reply(t('start.welcome'), {
          parse_mode: 'HTML',
          reply_markup: replyMainMenuKeyboard(t),
        });
      });
  });

  const categories = ['security', 'developer', 'text', 'generators', 'utility', 'network'];

  for (const cat of categories) {
    bot.callbackQuery(`menu:${cat}`, async (ctx) => {
      const t = ctx.t;
      const tools = getLocalizedTools(cat, ctx.lang);
      await ctx
        .editMessageText(t(`categories.${cat}`), {
          parse_mode: 'HTML',
          reply_markup: categoryKeyboard(tools, cat, t, 0, settings.paginationSize),
        })
        .catch(async () => {
          await ctx.reply(t(`categories.${cat}`), {
            parse_mode: 'HTML',
            reply_markup: categoryKeyboard(tools, cat, t, 0, settings.paginationSize),
          });
        });
    });

    bot.callbackQuery(new RegExp(`^cat:${cat}:(\\d+)$`), async (ctx) => {
      const t = ctx.t;
      const page = Number(ctx.match[1]);
      const tools = getLocalizedTools(cat, ctx.lang);
      await ctx
        .editMessageText(t(`categories.${cat}`), {
          parse_mode: 'HTML',
          reply_markup: categoryKeyboard(tools, cat, t, page, settings.paginationSize),
        })
        .catch(() => {});
    });
  }

  bot.on('message:text', async (ctx, next) => {
    if (
      ctx.session?.pendingTool ||
      ctx.session?.pendingPwLength ||
      ctx.session?.pendingHash ||
      ctx.session?.pendingCase ||
      ctx.session?.pendingBase64 ||
      ctx.session?.pendingUrl ||
      ctx.session?.pendingJson ||
      ctx.session?.pendingRsLength ||
      ctx.session?.pendingRnField ||
      ctx.session?.pendingUnitValue ||
      ctx.session?.pendingHostCheck ||
      (ctx.session?.diffStep && ctx.session.diffStep !== 'done')
    ) {
      return next();
    }

    const text = (ctx.message.text || '').trim();
    const t = ctx.t;
    const lang = ctx.lang || 'fa';

    for (const [cat, key] of Object.entries(CATEGORY_KEYS)) {
      if (text === t(key)) {
        const tools = getLocalizedTools(cat, lang);
        await ctx.reply(t(`categories.${cat}`), {
          parse_mode: 'HTML',
          reply_markup: categoryKeyboard(tools, cat, t, 0, settings.paginationSize),
        });
        return;
      }
    }

    if (text === t('menu.favorites')) {
      if (!ctx.dbUser?.id) {
        await ctx.reply(t('tool.no_favorites') || t('common.not_found'));
        return;
      }
      try {
        const favs = await listFavorites(ctx.dbUser.id);
        if (!favs.length) {
          await ctx.reply(t('tool.no_favorites') || t('common.not_found'));
          return;
        }
        const kb = new InlineKeyboard();
        for (const f of favs) {
          const tool = getLocalizedTool(f.tool_id, lang);
          if (tool) kb.text(tool.name, `tool:${tool.id}`).row();
        }
        kb.text(t('common.back'), 'menu:main');
        await ctx.reply(`⭐ ${t('menu.favorites')}`, { reply_markup: kb });
      } catch {
        await ctx.reply(t('common.error'));
      }
      return;
    }

    if (text === t('menu.history')) {
      if (!ctx.dbUser?.id) {
        await ctx.reply(t('history.empty'));
        return;
      }
      try {
        const rows = await getUserHistory(ctx.dbUser.id, 10, 0);
        if (!rows.length) {
          await ctx.reply(t('history.empty'));
          return;
        }
        const lines = rows.map((r, i) => {
          const tool = getLocalizedTool(r.tool_id, lang);
          const name = tool?.name || r.tool_id;
          const status =
            r.status === 'success' ? t('history.success') : t('history.failed');
          return `${i + 1}. ${name} — ${status}`;
        });
        await ctx.reply(`<b>${t('history.title')}</b>\n\n${lines.join('\n')}`, {
          parse_mode: 'HTML',
        });
      } catch {
        await ctx.reply(t('common.error'));
      }
      return;
    }

    if (text === t('menu.settings')) {
      await ctx.reply(`<b>${t('settings.title')}</b>`, {
        parse_mode: 'HTML',
        reply_markup: settingsKeyboard(t),
      });
      return;
    }

    if (text === t('menu.help')) {
      await ctx.reply(t('help.body'), {
        parse_mode: 'HTML',
        reply_markup: replyMainMenuKeyboard(t),
      });
      return;
    }

    return next();
  });
}
