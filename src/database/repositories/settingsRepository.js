import { query } from '../connection.js';

// In-memory cache for settings (reduces slow DB hits on free hosts)
const cache = new Map();
const CACHE_TTL_MS = 30_000; // 30 seconds

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function setCache(key, value) {
  cache.set(key, { value, at: Date.now() });
}

export async function getSetting(key, defaultValue = null) {
  const cached = getCached(key);
  if (cached !== undefined) return cached;

  const res = await query('SELECT value FROM bot_settings WHERE key = $1', [key]);
  if (res.rowCount === 0) {
    setCache(key, defaultValue);
    return defaultValue;
  }
  const value = res.rows[0].value;
  setCache(key, value);
  return value;
}

export async function setSetting(key, value) {
  await query(
    `INSERT INTO bot_settings (key, value, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, JSON.stringify(value)]
  );
  setCache(key, value);
}

export async function isMaintenanceMode() {
  const val = await getSetting('maintenance_mode', false);
  return val === true || val === 'true';
}

export async function setMaintenanceMode(enabled) {
  await setSetting('maintenance_mode', enabled);
}

export default { getSetting, setSetting, isMaintenanceMode, setMaintenanceMode };
