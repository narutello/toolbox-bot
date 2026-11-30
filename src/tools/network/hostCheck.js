import { registerTool } from '../../core/registry.js';

registerTool({
  id: 'host_check',
  category: 'network',
  expensive: true,
  validate(input) {
    if (!input || !String(input).trim()) return { ok: false, error: 'empty' };
    return { ok: true };
  },
  async execute() {
    return { text: 'Use interactive host check.' };
  },
});
