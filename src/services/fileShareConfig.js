import { getSetting, setSetting } from '../database/repositories/settingsRepository.js';
import { settings } from '../config/settings.js';

const KEY = 'file_share_config';

function envDefaults() {
  const e = settings.fileShare || {};
  return {
    enabled: e.enabled !== false,
    ttlDays: e.ttlDays ?? 7,
    maxDownloads: e.maxDownloads ?? 100,
    /** Deactivate link after successful delivery */
    deleteAfterSend: Boolean(e.deleteAfterSend),
    /** Delete the bot-delivered file message after N seconds (0 = off) */
    messageDeleteAfterSec: Number(e.messageDeleteAfterSec) >= 0 ? Number(e.messageDeleteAfterSec) : 0,
  };
}

export async function getFileShareConfig() {
  const stored = await getSetting(KEY, null);
  const base = envDefaults();
  if (!stored || typeof stored !== 'object') return base;
  return {
    enabled: stored.enabled !== false,
    ttlDays: Number.isFinite(Number(stored.ttlDays)) ? Number(stored.ttlDays) : base.ttlDays,
    maxDownloads: Number.isFinite(Number(stored.maxDownloads))
      ? Number(stored.maxDownloads)
      : base.maxDownloads,
    deleteAfterSend: Boolean(stored.deleteAfterSend),
    messageDeleteAfterSec: Number.isFinite(Number(stored.messageDeleteAfterSec))
      ? Math.max(0, Number(stored.messageDeleteAfterSec))
      : base.messageDeleteAfterSec,
  };
}

export async function updateFileShareConfig(patch) {
  const current = await getFileShareConfig();
  const next = { ...current, ...patch };
  await setSetting(KEY, next);
  return next;
}

export default { getFileShareConfig, updateFileShareConfig };
