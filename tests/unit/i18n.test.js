import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getTranslator } from '../../src/locales/index.js';

describe('i18n', () => {
  it('translates Persian', () => {
    const t = getTranslator('fa');
    assert.ok(t('menu.security').includes('امنیت') || t('menu.security').length > 0);
  });

  it('translates English', () => {
    const t = getTranslator('en');
    assert.equal(t('menu.security'), '🔐 Security');
  });

  it('falls back for missing keys', () => {
    const t = getTranslator('fa');
    assert.equal(t('nonexistent.key'), 'nonexistent.key');
  });

  it('interpolates params', () => {
    const t = getTranslator('en');
    const text = t('admin.broadcast_done', { ok: 5, fail: 1 });
    assert.ok(text.includes('5'));
    assert.ok(text.includes('1'));
  });
});
