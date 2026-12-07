/**
 * Per-user file share preferences (stored in user_settings.settings.fileShare).
 */
import { query } from '../database/connection.js';
import { settings } from '../config/settings.js';

const DEFAULTS = () => {
  const e = settings.fileShare || {};
  return {
    ttlDays: e.ttlDays ?? 7,
    maxDownloads: e.maxDownloads ?? 100,
    deleteAfterSend: Boolean(e.deleteAfterSend),
    messageDeleteAfterSec: Number(e.messageDeleteAfterSec) > 0 ? Number(e.messageDeleteAfterSec) : 0,
  };
};

function normalize(raw) {
  const base = DEFAULTS();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ttlDays: Number.isFinite(Number(raw.ttlDays)) ? Math.max(0, Number(raw.ttlDays)) : base.ttlDays,
    maxDownloads: Number.isFinite(Number(raw.maxDownloads))
      ? Math.max(0, Number(raw.maxDownloads))
      : base.maxDownloads,
    deleteAfterSend: Boolean(raw.deleteAfterSend),
    messageDeleteAfterSec: Number.isFinite(Number(raw.messageDeleteAfterSec))
      ? Math.max(0, Number(raw.messageDeleteAfterSec))
      : base.messageDeleteAfterSec,
  };
}

/**
 * @param {number} userId internal users.id (ctx.dbUser.id)
 */
export async function getUserFileShareConfig(userId) {
  if (!userId) return DEFAULTS();
  const res = await query('SELECT settings FROM user_settings WHERE user_id = $1', [userId]);
  const all = res.rows[0]?.settings || {};
  return normalize(all.fileShare);
}

export async function updateUserFileShareConfig(userId, patch) {
  if (!userId) throw new Error('userId required');
  const current = await getUserFileShareConfig(userId);
  const next = normalize({ ...current, ...patch });

  await query(
    `INSERT INTO user_settings (user_id, settings, updated_at)
     VALUES ($1, jsonb_build_object('fileShare', $2::jsonb), NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       settings = COALESCE(user_settings.settings, '{}'::jsonb) || jsonb_build_object('fileShare', $2::jsonb),
       updated_at = NOW()`,
    [userId, JSON.stringify(next)]
  );

  return next;
}

// Back-compat helpers (unused globally; prefer per-user)
export async function getFileShareConfig() {
  return { enabled: true, ...DEFAULTS() };
}

export default {
  getUserFileShareConfig,
  updateUserFileShareConfig,
  getFileShareConfig,
};
