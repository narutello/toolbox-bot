import { z } from 'zod';
import { generatePassword } from '../../utils/crypto.js';
import { registerTool } from '../../core/registry.js';
import { escapeHtml } from '../../utils/keyboard.js';

const schema = z.object({
  length: z.number().int().min(8).max(128).default(16),
  uppercase: z.boolean().default(true),
  lowercase: z.boolean().default(true),
  numbers: z.boolean().default(true),
  symbols: z.boolean().default(true),
  excludeAmbiguous: z.boolean().default(true),
});

function parseInput(input) {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    return schema.parse({});
  }
  if (/^\d+$/.test(trimmed)) {
    return schema.parse({ length: Number(trimmed) });
  }
  const opts = {};
  for (const part of trimmed.split(/\s+/)) {
    const [k, v] = part.split('=');
    if (!k) continue;
    const key = k.toLowerCase();
    if (key === 'length') opts.length = Number(v);
    else if (['upper', 'uppercase'].includes(key)) opts.uppercase = v !== '0' && v !== 'false';
    else if (['lower', 'lowercase'].includes(key)) opts.lowercase = v !== '0' && v !== 'false';
    else if (['num', 'numbers', 'number'].includes(key)) opts.numbers = v !== '0' && v !== 'false';
    else if (['sym', 'symbols', 'symbol'].includes(key)) opts.symbols = v !== '0' && v !== 'false';
    else if (['ambiguous', 'excludeambiguous'].includes(key))
      opts.excludeAmbiguous = v !== '0' && v !== 'false';
  }
  return schema.parse(opts);
}

registerTool({
  id: 'password_generator',
  category: 'security',
  expensive: false,
  validate(input) {
    try {
      parseInput(input);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  },
  async execute(input) {
    const opts = parseInput(input);
    const password = generatePassword(opts);
    return {
      text: `<b>🔐 Generated Password</b>\n\n<code>${escapeHtml(password)}</code>\n\nLength: ${opts.length}`,
    };
  },
});
