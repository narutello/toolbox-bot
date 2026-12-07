import { randomBytes } from 'node:crypto';
import { query } from '../connection.js';

function makeToken() {
  return randomBytes(8).toString('hex');
}

export async function createFileShare({
  fileId,
  fileUniqueId,
  fileType,
  fileName,
  mimeType,
  fileSize,
  ownerTelegramId,
  maxDownloads = null,
  expiresAt = null,
  caption = null,
  sourceMeta = null,
  deleteAfterSend = false,
  messageDeleteAfterSec = 0,
}) {
  for (let i = 0; i < 5; i++) {
    const token = makeToken();
    try {
      const res = await query(
        `INSERT INTO file_shares
          (token, file_id, file_unique_id, file_type, file_name, mime_type, file_size,
           owner_telegram_id, max_downloads, expires_at, caption, source_meta,
           delete_after_send, message_delete_after_sec)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         RETURNING *`,
        [
          token,
          fileId,
          fileUniqueId || null,
          fileType,
          fileName || null,
          mimeType || null,
          fileSize ?? null,
          ownerTelegramId,
          maxDownloads,
          expiresAt,
          caption || null,
          sourceMeta ? JSON.stringify(sourceMeta) : null,
          Boolean(deleteAfterSend),
          Math.max(0, Number(messageDeleteAfterSec) || 0),
        ]
      );
      return res.rows[0];
    } catch (err) {
      if (err?.code === '23505') continue;
      throw err;
    }
  }
  throw new Error('Could not allocate unique token');
}

export async function getShareByToken(token) {
  const res = await query('SELECT * FROM file_shares WHERE token = $1 LIMIT 1', [token]);
  return res.rows[0] || null;
}

export async function consumeShareDownload(token) {
  const res = await query(
    `UPDATE file_shares
     SET download_count = download_count + 1
     WHERE token = $1
       AND is_active = TRUE
       AND (expires_at IS NULL OR expires_at > NOW())
       AND (max_downloads IS NULL OR download_count < max_downloads)
     RETURNING *`,
    [token]
  );
  return res.rows[0] || null;
}

export async function deactivateShareByToken(token) {
  const res = await query(
    `UPDATE file_shares SET is_active = FALSE WHERE token = $1 RETURNING *`,
    [token]
  );
  return res.rows[0] || null;
}

export async function deactivateShare(token, ownerTelegramId) {
  const res = await query(
    `UPDATE file_shares SET is_active = FALSE
     WHERE token = $1 AND owner_telegram_id = $2
     RETURNING *`,
    [token, ownerTelegramId]
  );
  return res.rows[0] || null;
}

export async function deleteShareByIdForOwner(id, ownerTelegramId) {
  const res = await query(
    `DELETE FROM file_shares WHERE id = $1 AND owner_telegram_id = $2 RETURNING *`,
    [id, ownerTelegramId]
  );
  return res.rows[0] || null;
}

export async function countSharesForOwner(ownerTelegramId, { activeOnly = false } = {}) {
  const sql = activeOnly
    ? `SELECT COUNT(*)::int AS c FROM file_shares WHERE owner_telegram_id = $1 AND is_active = TRUE`
    : `SELECT COUNT(*)::int AS c FROM file_shares WHERE owner_telegram_id = $1`;
  const res = await query(sql, [ownerTelegramId]);
  return res.rows[0]?.c || 0;
}

export async function listSharesForOwner(ownerTelegramId, { limit = 10, offset = 0 } = {}) {
  const res = await query(
    `SELECT id, token, file_type, file_name, file_size, owner_telegram_id,
            download_count, max_downloads, expires_at, is_active, created_at
     FROM file_shares
     WHERE owner_telegram_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [ownerTelegramId, limit, offset]
  );
  return res.rows;
}

export default {
  createFileShare,
  getShareByToken,
  consumeShareDownload,
  deactivateShareByToken,
  deactivateShare,
  deleteShareByIdForOwner,
  countSharesForOwner,
  listSharesForOwner,
};
