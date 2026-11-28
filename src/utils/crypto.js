import { randomBytes, createHash, randomInt, randomUUID } from 'node:crypto';

/**
 * Cryptographically secure random integer in [min, max]
 */
export function secureRandomInt(min, max) {
  return randomInt(min, max + 1);
}

/**
 * Cryptographically secure random bytes as hex
 */
export function secureRandomHex(length) {
  return randomBytes(Math.ceil(length / 2))
    .toString('hex')
    .slice(0, length);
}

/**
 * Generate UUID v4
 */
export function generateUUID() {
  return randomUUID();
}

/**
 * Hash text with specified algorithm
 */
export function hashText(text, algorithm = 'sha256') {
  return createHash(algorithm).update(text, 'utf8').digest('hex');
}

/**
 * Generate password with options
 */
export function generatePassword(options = {}) {
  const {
    length = 16,
    uppercase = true,
    lowercase = true,
    numbers = true,
    symbols = true,
    excludeAmbiguous = true,
  } = options;

  let chars = '';
  if (lowercase) chars += excludeAmbiguous ? 'abcdefghjkmnpqrstuvwxyz' : 'abcdefghijklmnopqrstuvwxyz';
  if (uppercase) chars += excludeAmbiguous ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (numbers) chars += excludeAmbiguous ? '23456789' : '0123456789';
  if (symbols) chars += excludeAmbiguous ? '!@#$%^&*-_=+' : '!@#$%^&*()_+-=[]{}|;:,.<>?';

  if (!chars) {
    throw new Error('At least one character set must be enabled');
  }

  const result = [];
  const charsLength = chars.length;

  for (let i = 0; i < length; i++) {
    result.push(chars[secureRandomInt(0, charsLength - 1)]);
  }

  // Ensure at least one char from each selected set
  const ensure = [];
  if (lowercase) ensure.push(excludeAmbiguous ? 'abcdefghjkmnpqrstuvwxyz' : 'abcdefghijklmnopqrstuvwxyz');
  if (uppercase) ensure.push(excludeAmbiguous ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  if (numbers) ensure.push(excludeAmbiguous ? '23456789' : '0123456789');
  if (symbols) ensure.push(excludeAmbiguous ? '!@#$%^&*-_=+' : '!@#$%^&*()_+-=[]{}|;:,.<>?');

  for (let i = 0; i < ensure.length && i < length; i++) {
    const set = ensure[i];
    result[i] = set[secureRandomInt(0, set.length - 1)];
  }

  // Shuffle
  for (let i = result.length - 1; i > 0; i--) {
    const j = secureRandomInt(0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result.join('');
}

/**
 * Check password strength
 */
export function checkPasswordStrength(password) {
  const feedback = [];
  let score = 0;

  if (!password || password.length === 0) {
    return { score: 0, level: 'very_weak', feedback: ['empty'] };
  }

  if (password.length >= 8) score += 1;
  else feedback.push('too_short');
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;

  if (/[a-z]/.test(password)) score += 1;
  else feedback.push('no_lowercase');
  if (/[A-Z]/.test(password)) score += 1;
  else feedback.push('no_uppercase');
  if (/[0-9]/.test(password)) score += 1;
  else feedback.push('no_numbers');
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;
  else feedback.push('no_symbols');

  // Deduct for common patterns
  if (/(.)\1{2,}/.test(password)) {
    score = Math.max(0, score - 1);
    feedback.push('repeated_chars');
  }
  if (/^(123|abc|qwerty|password|admin)/i.test(password)) {
    score = Math.max(0, score - 2);
    feedback.push('common_pattern');
  }

  let level = 'very_weak';
  if (score >= 8) level = 'very_strong';
  else if (score >= 6) level = 'strong';
  else if (score >= 4) level = 'medium';
  else if (score >= 2) level = 'weak';

  return { score, level, feedback, length: password.length };
}
