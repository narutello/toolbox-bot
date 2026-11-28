import * as userRepo from '../database/repositories/userRepository.js';
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

// Simple in-memory user cache to avoid slow DB on every update
const userCache = new Map(); // telegramId -> { user, at }
const USER_CACHE_TTL = 60_000; // 1 minute
const LAST_SEEN_THROTTLE = 5 * 60_000; // update last_seen at most every 5 minutes
const lastSeenMap = new Map(); // userId -> timestamp

function getCachedUser(telegramId) {
  const entry = userCache.get(telegramId);
  if (!entry) return null;
  if (Date.now() - entry.at > USER_CACHE_TTL) {
    userCache.delete(telegramId);
    return null;
  }
  return entry.user;
}

function setCachedUser(telegramId, user) {
  userCache.set(telegramId, { user, at: Date.now() });
}

export function invalidateUserCache(telegramId) {
  userCache.delete(telegramId);
}

export async function ensureUser(ctx) {
  const from = ctx.from;
  if (!from) return null;

  // Fast path: cache hit
  let user = getCachedUser(from.id);
  if (user) {
    // Throttled last_seen update (fire-and-forget)
    const last = lastSeenMap.get(user.id) || 0;
    if (Date.now() - last > LAST_SEEN_THROTTLE) {
      lastSeenMap.set(user.id, Date.now());
      userRepo.updateLastSeen(user.id).catch(() => {});
    }
    return user;
  }

  // Cache miss → DB
  user = await userRepo.findByTelegramId(from.id);
  if (!user) {
    const isAdmin = settings.adminIds.includes(from.id);
    user = await userRepo.createUser({
      telegramId: from.id,
      username: from.username || null,
      firstName: from.first_name || null,
      language: settings.defaultLanguage,
      role: isAdmin ? 'owner' : 'user',
    });
    logger.info('New user registered', { telegramId: from.id });
  } else {
    // Throttled last_seen
    const last = lastSeenMap.get(user.id) || 0;
    if (Date.now() - last > LAST_SEEN_THROTTLE) {
      lastSeenMap.set(user.id, Date.now());
      userRepo.updateLastSeen(user.id).catch(() => {});
    }
    if (settings.adminIds.includes(from.id) && user.role === 'user') {
      user = await userRepo.setRole(user.id, 'owner');
    }
  }

  setCachedUser(from.id, user);
  return user;
}

export async function changeLanguage(userId, lang) {
  if (!settings.supportedLanguages.includes(lang)) {
    throw new Error('Unsupported language');
  }
  const user = await userRepo.updateLanguage(userId, lang);
  // Invalidate any cached entry for this user
  if (user?.telegram_id) invalidateUserCache(user.telegram_id);
  return user;
}

export function isAdmin(user) {
  return user && (user.role === 'owner' || user.role === 'admin');
}

export function isOwner(user) {
  return user && user.role === 'owner';
}

export default { ensureUser, changeLanguage, isAdmin, isOwner, invalidateUserCache };
