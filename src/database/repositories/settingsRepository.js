import { query } from '../connection.js';

export async function getSetting(key, defaultValue = null) {
  const res = await query('SELECT value FROM bot_settings WHERE key = $1', [key]);
  if (res.rowCount === 0) return defaultValue;
  return res.rows[0].value;
}

export async function setSetting(key, value) {
  await query(
    `INSERT INTO bot_settings (key, value, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, JSON.stringify(value)]
  );
}

export async function isMaintenanceMode() {
  const val = await getSetting('maintenance_mode', false);
  return val === true || val === 'true';
}

export async function setMaintenanceMode(enabled) {
  await setSetting('maintenance_mode', enabled);
}

export default { getSetting, setSetting, isMaintenanceMode, setMaintenanceMode };
