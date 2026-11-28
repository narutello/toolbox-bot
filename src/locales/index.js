import fa from './fa.js';
import en from './en.js';
import { settings } from '../config/settings.js';

const locales = { fa, en };

/**
 * Get translator for a language
 */
export function getTranslator(lang = settings.defaultLanguage) {
  const dict = locales[lang] || locales[settings.defaultLanguage];

  return function t(key, params = {}) {
    const parts = key.split('.');
    let value = dict;
    for (const part of parts) {
      if (value == null || typeof value !== 'object') {
        value = null;
        break;
      }
      value = value[part];
    }
    if (typeof value !== 'string') {
      // Fallback to English
      value = en;
      for (const part of parts) {
        if (value == null || typeof value !== 'object') {
          return key;
        }
        value = value[part];
      }
      if (typeof value !== 'string') return key;
    }
    return value.replace(/\{(\w+)\}/g, (_, name) => {
      return params[name] != null ? String(params[name]) : `{${name}}`;
    });
  };
}

export function getToolMeta(toolId, lang) {
  const t = getTranslator(lang);
  return {
    name: t(`tools.${toolId}.name`),
    description: t(`tools.${toolId}.description`),
    prompt: t(`tools.${toolId}.prompt`),
  };
}

export default { getTranslator, getToolMeta, locales };
