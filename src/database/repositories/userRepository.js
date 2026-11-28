import { query } from '../connection.js';

export async function findByTelegramId(telegramId) {
  const res = await query('SELECT * FROM users WHERE telegram_id = $1', [telegramId]);
  return res.rows[0] || null;
}

export async function createUser({ telegramId, username, firstName, language = 'fa', role = 'user' }) {
  const res = await query(
    `INSERT INTO users (telegram_id, username, first_name, language, role)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (telegram_id) DO UPDATE SET
       username = EXCLUDED.username,
       first_name = EXCLUDED.first_name,
       last_seen_at = NOW()
     RETURNING *`,
    [telegramId, username, firstName, language, role]
  );
  return res.rows[0];
}

export async function updateLastSeen(userId) {
  await query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [userId]);
}

export async function updateLanguage(userId, language) {
  const res = await query(
    'UPDATE users SET language = $1 WHERE id = $2 RETURNING *',
    [language, userId]
  );
  return res.rows[0];
}

export async function setBlocked(userId, blocked) {
  const res = await query(
    'UPDATE users SET is_blocked = $1 WHERE id = $2 RETURNING *',
    [blocked, userId]
  );
  return res.rows[0];
}

export async function setRole(userId, role) {
  const res = await query(
    'UPDATE users SET role = $1 WHERE id = $2 RETURNING *',
    [role, userId]
  );
  return res.rows[0];
}

export async function countUsers() {
  const res = await query('SELECT COUNT(*)::int AS count FROM users');
  return res.rows[0].count;
}

export async function countActiveUsers(hours = 24) {
  const res = await query(
    `SELECT COUNT(*)::int AS count FROM users WHERE last_seen_at > NOW() - INTERVAL '1 hour' * $1`,
    [hours]
  );
  return res.rows[0].count;
}

export async function countNewUsers(days = 7) {
  const res = await query(
    `SELECT COUNT(*)::int AS count FROM users WHERE created_at > NOW() - INTERVAL '1 day' * $1`,
    [days]
  );
  return res.rows[0].count;
}

export async function searchUsers(term, limit = 10) {
  const res = await query(
    `SELECT * FROM users
     WHERE username ILIKE $1 OR first_name ILIKE $1 OR telegram_id::text = $2
     ORDER BY last_seen_at DESC LIMIT $3`,
    [`%${term}%`, term, limit]
  );
  return res.rows;
}

export default {
  findByTelegramId,
  createUser,
  updateLastSeen,
  updateLanguage,
  setBlocked,
  setRole,
  countUsers,
  countActiveUsers,
  countNewUsers,
  searchUsers,
};
