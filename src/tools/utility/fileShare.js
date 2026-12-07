import { registerTool } from '../../core/registry.js';

/** Interactive tool — handled by fileShareTool.js */
registerTool({
  id: 'file_share',
  category: 'utility',
  expensive: false,
  validate() {
    return { ok: true };
  },
  async execute() {
    return { text: 'Use the interactive file share flow.' };
  },
});
