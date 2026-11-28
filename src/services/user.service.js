import * as userRepo from '../database/repositories/userRepository.js';
import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

export async function ensureUser(ctx) {
  const from = ctx.from;
  if (!from) return null;

  let user = await userRepo.findByTelegramId(from.id);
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
    await userRepo.updateLastSeen(user.id);
    // Promote to owner if in ADMIN_IDS
    if (settings.adminIds.includes(from.id) && user.role === 'user') {
      user = await userRepo.setRole(user.id, 'owner');
    }
  }
  return user;
}

export async function changeLanguage(userId, lang) {
  if (!settings.supportedLanguages.includes(lang)) {
    throw new Error('Unsupported language');
  }
  return userRepo.updateLanguage(userId, lang);
}

export function isAdmin(user) {
  return user && (user.role === 'owner' || user.role === 'admin');
}

export function isOwner(user) {
  return user && user.role === 'owner';
}

export default { ensureUser, changeLanguage, isAdmin, isOwner };
