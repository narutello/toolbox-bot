import { settings } from '../config/settings.js';

const levels = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = levels[settings.logLevel] ?? 1;

const ICONS = {
  debug: '🔍',
  info: '✅',
  warn: '⚠️',
  error: '❌',
};

function pad(n) {
  return String(n).padStart(2, '0');
}

function time() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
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
