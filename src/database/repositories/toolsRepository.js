import { query } from '../connection.js';
import { getAllTools } from '../../core/registry.js';

export async function ensureToolsSeeded() {
  const tools = getAllTools();
  for (const tool of tools) {
    await query(
      `INSERT INTO tools (id, category, is_enabled)
       VALUES ($1, $2, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [tool.id, tool.category]
    );
  }
}

export async function isToolEnabled(toolId) {
  const res = await query('SELECT is_enabled FROM tools WHERE id = $1', [toolId]);
  if (res.rowCount === 0) return true;
  return res.rows[0].is_enabled;
}

export async function setToolEnabled(toolId, enabled) {
  await query('UPDATE tools SET is_enabled = $1 WHERE id = $2', [enabled, toolId]);
}

export async function listToolsStatus() {
  const res = await query('SELECT id, category, is_enabled FROM tools ORDER BY category, id');
  return res.rows;
}

export default { ensureToolsSeeded, isToolEnabled, setToolEnabled, listToolsStatus };
