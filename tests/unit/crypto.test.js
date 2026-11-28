import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePassword,
  checkPasswordStrength,
  generateUUID,
  hashText,
  secureRandomInt,
} from '../../src/utils/crypto.js';

describe('crypto utils', () => {
  it('generates password of requested length', () => {
    const pwd = generatePassword({ length: 20 });
    assert.equal(pwd.length, 20);
  });

  it('generates different passwords', () => {
    const a = generatePassword({ length: 16 });
    const b = generatePassword({ length: 16 });
    assert.notEqual(a, b);
  });

  it('password strength detects empty', () => {
    const r = checkPasswordStrength('');
    assert.equal(r.level, 'very_weak');
  });

  it('password strength scores strong password', () => {
    const r = checkPasswordStrength('Str0ng!Pass#2024');
    assert.ok(r.score >= 6);
  });

  it('generates valid UUID v4', () => {
    const uuid = generateUUID();
    assert.match(uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('hashes with sha256', () => {
    const h = hashText('hello', 'sha256');
    assert.equal(h, '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
  });

  it('secureRandomInt in range', () => {
    for (let i = 0; i < 50; i++) {
      const n = secureRandomInt(1, 10);
      assert.ok(n >= 1 && n <= 10);
    }
  });
});
