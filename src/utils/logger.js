import { settings } from '../config/settings.js';

const levels = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = levels[settings.logLevel] ?? 1;

function formatMessage(level, message, meta = {}) {
  const timestamp = new Date().toISOString();
  const base = { timestamp, level, message };
  if (Object.keys(meta).length > 0) {
    return JSON.stringify({ ...base, ...meta });
  }
  return JSON.stringify(base);
}

export const logger = {
  debug(message, meta) {
    if (currentLevel <= 0) console.debug(formatMessage('debug', message, meta));
  },
  info(message, meta) {
    if (currentLevel <= 1) console.info(formatMessage('info', message, meta));
  },
  warn(message, meta) {
    if (currentLevel <= 2) console.warn(formatMessage('warn', message, meta));
  },
  error(message, meta) {
    if (currentLevel <= 3) console.error(formatMessage('error', message, meta));
  },
};

export default logger;
