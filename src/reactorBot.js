/**
 * Lightweight bot instance: only channel auto-reactions (no toolbox UI / DB users).
 */
import { Bot } from 'grammy';
import { registerChannelReact } from './commands/channelReact.js';
import { logger } from './utils/logger.js';

/**
 * @param {string} token
 * @param {{ index?: number, staggerMs?: number }} [opts]
 */
export function createReactorBot(token, opts = {}) {
  const index = Number(opts.index) || 0;
  const staggerMs = Number(opts.staggerMs) || 0;
  const label = `reactor#${index + 1}`;

  const bot = new Bot(token);

  bot.catch((err) => {
    const msg = err.error?.message || String(err.error);
    if (msg.includes('query is too old') || msg.includes('query ID is invalid')) return;
    logger.error('Reactor bot error', { bot: label, error: msg });
  });

  // Only channel posts — skip everything else silently
  bot.use(async (ctx, next) => {
    if (ctx.channelPost || ctx.editedChannelPost) return next();
    // ignore private/group messages on reactor bots
    return;
  });

  registerChannelReact(bot, {
    staggerOffsetMs: index * staggerMs,
    label,
  });

  return { bot, label };
}

export default createReactorBot;
