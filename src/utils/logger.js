import { settings } from '../config/settings.js';

const levels = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = levels[settings.logLevel] ?? 1;

const ICONS = {
  debug: '🔍',
  info: '✅',
  warn: '⚠️',
  error: '❌',
};

/** Iran (Asia/Tehran) time HH:MM:SS for console logs */
function time() {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    const d = new Date();
    // fallback: UTC+3:30 approx without DST edge cases
    const ms = d.getTime() + 3.5 * 60 * 60 * 1000;
    const t = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}`;
  }
}

function formatMeta(meta) {
  if (!meta || Object.keys(meta).length === 0) return '';
  const parts = Object.entries(meta).map(([k, v]) => {
    if (v == null) return `${k}=null`;
    if (typeof v === 'object') return `${k}=${JSON.stringify(v)}`;
    return `${k}=${v}`;
  });
  return ` │ ${parts.join(' · ')}`;
}

function log(level, message, meta = {}) {
  if ((levels[level] ?? 1) < currentLevel) return;
  const line = `${ICONS[level] || '•'} [${time()}] ${message}${formatMeta(meta)}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug(message, meta) {
    log('debug', message, meta);
  },
  info(message, meta) {
    log('info', message, meta);
  },
  warn(message, meta) {
    log('warn', message, meta);
  },
  error(message, meta) {
    log('error', message, meta);
  },
};

export default logger;
