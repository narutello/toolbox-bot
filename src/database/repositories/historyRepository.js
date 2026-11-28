import { query } from '../connection.js';

export async function recordUsage(userId, toolId, status = 'success', durationMs = null) {
  await query(
    `INSERT INTO usage_history (user_id, tool_id, status, duration_ms)
     VALUES ($1, $2, $3, $4)`,
    [userId, toolId, status, durationMs]
  );
  await query(
    `INSERT INTO tool_usage (user_id, tool_id, usage_count, last_used_at)
     VALUES ($1, $2, 1, NOW())
     ON CONFLICT (user_id, tool_id) DO UPDATE SET
       usage_count = tool_usage.usage_count + 1,
       last_used_at = NOW()`,
    [userId, toolId]
  );
}

export async function getUserHistory(userId, limit = 20, offset = 0) {
  const res = await query(
    `SELECT h.tool_id, h.status, h.duration_ms, h.created_at
     FROM usage_history h
     WHERE h.user_id = $1
     ORDER BY h.created_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );
  return res.rows;
}

export async function getTotalUsage() {
  const res = await query('SELECT COALESCE(SUM(usage_count), 0)::int AS total FROM tool_usage');
  return res.rows[0].total;
}

export async function getTopTools(limit = 5) {
  const res = await query(
    `SELECT tool_id, SUM(usage_count)::int AS total
     FROM tool_usage
     GROUP BY tool_id
     ORDER BY total DESC
     LIMIT $1`,
    [limit]
  );
  return res.rows;
}

export default { recordUsage, getUserHistory, getTotalUsage, getTopTools };
