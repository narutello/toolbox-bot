import { registerTool } from '../../core/registry.js';

/** Interactive — handled by albumSplitTool.js */
registerTool({
  id: 'album_split',
  category: 'utility',
  expensive: false,
  validate() {
    return { ok: true };
  },
  async execute() {
    return { text: 'Use the interactive album split flow.' };
  },
});
