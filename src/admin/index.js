import { adminMenuKeyboard } from '../utils/keyboard.js';
import { isAdmin, isOwner } from '../services/user.service.js';
import * as userRepo from '../database/repositories/userRepository.js';
import { getTotalUsage, getTopTools } from '../database/repositories/historyRepository.js';
import { isMaintenanceMode, setMaintenanceMode } from '../database/repositories/settingsRepository.js';
import { listToolsStatus, setToolEnabled } from '../database/repositories/toolsRepository.js';
import { InlineKeyboard } from 'grammy';
import { logger } from '../utils/logger.js';
import { getLocalizedTool } from '../core/registry.js';
import { escapeHtml } from '../utils/keyboard.js';
import { registerFileShareAdmin } from './fileShareAdmin.js';

export function registerAdmin(bot) {
  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) {
      await ctx.reply(ctx.t('admin.unauthorized'));
      return;
    }
    await ctx.reply(`<b>${ctx.t('admin.title')}</b>`, {
      parse_mode: 'HTML',
      reply_markup: adminMenuKeyboard(ctx.t),
    });
  });

  bot.callbackQuery('admin:stats', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) {
      await ctx.answerCallbackQuery({ text: ctx.t('admin.unauthorized') });
      return;
    }
    await ctx.answerCallbackQuery();
    const [totalUsers, activeUsers, newUsers, totalUsage, top] = await Promise.all([
      userRepo.countUsers(),
      userRepo.countActiveUsers(24),
      userRepo.countNewUsers(7),
      getTotalUsage(),
      getTopTools(1),
    ]);
    const topToolId = top[0]?.tool_id || '-';
    const topTool = getLocalizedTool(topToolId, ctx.lang);
    const text = ctx.t('admin.stats_body', {
      totalUsers,
      activeUsers,
      newUsers,
      totalUsage,
      topTool: topTool ? topTool.name : topToolId,
    });
    await ctx.editMessageText(text, {
      parse_mode: 'HTML',
      reply_markup: adminMenuKeyboard(ctx.t),
    });
  });

  bot.callbackQuery('admin:maintenance', async (ctx) => {
    if (!isOwner(ctx.dbUser)) {
      await ctx.answerCallbackQuery({ text: ctx.t('admin.unauthorized') });
      return;
    }
    await ctx.answerCallbackQuery();
    const current = await isMaintenanceMode();
    await setMaintenanceMode(!current);
    await ctx.reply(current ? ctx.t('admin.maintenance_off') : ctx.t('admin.maintenance_on'));
  });

  bot.callbackQuery('admin:tools', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) {
      await ctx.answerCallbackQuery({ text: ctx.t('admin.unauthorized') });
      return;
    }
    await ctx.answerCallbackQuery();
    const tools = await listToolsStatus();
    const kb = new InlineKeyboard();
    for (const tool of tools.slice(0, 20)) {
      const meta = getLocalizedTool(tool.id, ctx.lang);
      const label = `${tool.is_enabled ? '✅' : '❌'} ${meta?.name || tool.id}`;
      kb.text(label, `admin:toggle:${tool.id}`).row();
    }
    kb.text(ctx.t('common.back'), 'menu:main');
    await ctx.editMessageText('🔧 Tools', { reply_markup: kb });
  });

  bot.callbackQuery(/^admin:toggle:(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.dbUser)) {
      await ctx.answerCallbackQuery({ text: ctx.t('admin.unauthorized') });
      return;
    }
    const toolId = ctx.match[1];
    await ctx.answerCallbackQuery();
    const tools = await listToolsStatus();
    const tool = tools.find((t) => t.id === toolId);
    if (tool) {
      await setToolEnabled(toolId, !tool.is_enabled);
      await ctx.reply(`Tool ${toolId} is now ${!tool.is_enabled ? 'enabled' : 'disabled'}`);
    }
  });

  bot.callbackQuery('admin:broadcast', async (ctx) => {
    if (!isOwner(ctx.dbUser)) {
      await ctx.answerCallbackQuery({ text: ctx.t('admin.unauthorized') });
      return;
    }
    await ctx.answerCallbackQuery();
    ctx.session.pendingBroadcast = true;
    await ctx.reply(ctx.t('admin.broadcast_prompt'));
  });

  bot.callbackQuery('admin:users', async (ctx) => {
    if (!isAdmin(ctx.dbUser)) {
      await ctx.answerCallbackQuery({ text: ctx.t('admin.unauthorized') });
      return;
    }
    await ctx.answerCallbackQuery();
    await ctx.reply('Send username or telegram id to search.');
    ctx.session.pendingUserSearch = true;
  });

  registerFileShareAdmin(bot);

  bot.on('message:text', async (ctx, next) => {
    if (ctx.session?.pendingBroadcast && isOwner(ctx.dbUser)) {
      ctx.session.pendingBroadcast = false;
      const text = ctx.message.text;
      await ctx.reply(ctx.t('admin.broadcast_started'));
      try {
        const users = await (async () => {
          const r = await (await import('../database/connection.js')).query(
            'SELECT telegram_id FROM users WHERE is_blocked = FALSE ORDER BY last_seen_at DESC LIMIT 200'
          );
          return r.rows;
        })();
        let ok = 0,
          fail = 0;
        for (const u of users) {
          try {
            await ctx.api.sendMessage(u.telegram_id, text, { parse_mode: 'HTML' });
            ok++;
            await new Promise((r) => setTimeout(r, 50));
          } catch {
            fail++;
          }
        }
        await ctx.reply(ctx.t('admin.broadcast_done', { ok, fail }));
      } catch (err) {
        logger.error('Broadcast error', { error: err.message });
        await ctx.reply(ctx.t('common.error'));
      }
      return;
    }

    if (ctx.session?.pendingUserSearch && isAdmin(ctx.dbUser)) {
      ctx.session.pendingUserSearch = false;
      const term = ctx.message.text.trim();
      const users = await userRepo.searchUsers(term, 10);
      if (users.length === 0) {
        await ctx.reply(ctx.t('common.not_found'));
        return;
      }
      const lines = users.map(
        (u) =>
          `ID: ${u.telegram_id} | @${u.username || '-'} | ${escapeHtml(u.first_name || '')} | ${u.role} | blocked=${u.is_blocked}`
      );
      await ctx.reply(lines.join('\n'));
      return;
    }

    return next();
  });
}
