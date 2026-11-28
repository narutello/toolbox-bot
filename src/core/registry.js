import { getToolMeta } from '../locales/index.js';

/**
 * Tool definition interface:
 * {
 *   id: string,
 *   category: 'security' | 'developer' | 'text' | 'generators' | 'utility',
 *   expensive?: boolean,
 *   validate?: (input: string) => { ok: boolean, error?: string, data?: any },
 *   execute: (input: string, ctx: object) => Promise<{ text?: string, photo?: Buffer, error?: string }>,
 * }
 */

const tools = new Map();

export function registerTool(tool) {
  if (!tool.id || !tool.category || typeof tool.execute !== 'function') {
    throw new Error(`Invalid tool registration: ${tool.id}`);
  }
  tools.set(tool.id, {
    expensive: false,
    validate: null,
    ...tool,
  });
}

export function getTool(id) {
  return tools.get(id) || null;
}

export function getAllTools() {
  return Array.from(tools.values());
}

export function getToolsByCategory(category) {
  return getAllTools().filter((t) => t.category === category);
}

export function getLocalizedTools(category, lang) {
  return getToolsByCategory(category).map((tool) => {
    const meta = getToolMeta(tool.id, lang);
    return {
      id: tool.id,
      category: tool.category,
      name: meta.name,
      description: meta.description,
      expensive: tool.expensive,
    };
  });
}

export function getLocalizedTool(id, lang) {
  const tool = getTool(id);
  if (!tool) return null;
  const meta = getToolMeta(id, lang);
  return {
    ...tool,
    name: meta.name,
    description: meta.description,
    prompt: meta.prompt,
  };
}

export function listCategories() {
  return ['security', 'developer', 'text', 'generators', 'utility'];
}

export default {
  registerTool,
  getTool,
  getAllTools,
  getToolsByCategory,
  getLocalizedTools,
  getLocalizedTool,
  listCategories,
};
