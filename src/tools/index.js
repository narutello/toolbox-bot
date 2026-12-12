// Import all tools to register them
import './security/passwordGenerator.js';
import './security/passwordStrength.js';
import './security/uuidGenerator.js';
import './security/hashGenerator.js';
import './developer/base64.js';
import './developer/urlCodec.js';
import './developer/jsonTools.js';
import './developer/timestamp.js';
import './developer/colorConverter.js';
import './developer/jwtDecoder.js';
import './text/textTools.js';
import './generators/generators.js';
import './utility/utilityTools.js';
import './utility/fileShare.js';
import './utility/albumSplit.js';
import './network/hostCheck.js';
import './network/redirectChain.js';

export { getAllTools, getTool, getToolsByCategory, getLocalizedTools, getLocalizedTool, listCategories } from '../core/registry.js';
