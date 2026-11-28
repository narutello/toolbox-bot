import { query } from '../connection.js';

export async function addFavorite(userId, toolId) {
  await query(
    `INSERT INTO favorites (user_id, tool_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [userId, toolId]
  );
}

export async function removeFavorite(userId, toolId) {
  await query('DELETE FROM favorites WHERE user_id = $1 AND tool_id = $2', [userId, toolId]);
}

export async function isFavorite(userId, toolId) {
  const res = await query(
    'SELECT 1 FROM favorites WHERE user_id = $1 AND tool_id = $2',
    [userId, toolId]
  );
  return res.rowCount > 0;
}

export async function listFavorites(userId) {
  const res = await query(
    'SELECT tool_id FROM favorites WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );
  return res.rows.map((r) => r.tool_id);
}

export default { addFavorite, removeFavorite, isFavorite, listFavorites };
