import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/tools/index.js';
import { getTool, getAllTools, getToolsByCategory } from '../../src/core/registry.js';

describe('tool registry', () => {
  it('has registered tools', () => {
    const tools = getAllTools();
    assert.ok(tools.length >= 20);
  });

  it('has security tools', () => {
    const tools = getToolsByCategory('security');
    assert.ok(tools.some((t) => t.id === 'password_generator'));
    assert.ok(tools.some((t) => t.id === 'uuid_generator'));
  });

  it('password generator works', async () => {
    const tool = getTool('password_generator');
    const result = await tool.execute('16');
    assert.ok(result.text.includes('Generated Password'));
  });

  it('uuid generator works', async () => {
    const tool = getTool('uuid_generator');
    const result = await tool.execute('3');
    assert.ok(result.text.includes('UUID'));
  });

  it('hash generator works', async () => {
    const tool = getTool('hash_generator');
    const result = await tool.execute('hello');
    assert.ok(result.text.includes('2cf24dba'));
  });

  it('base64 encode/decode', async () => {
    const tool = getTool('base64');
    const enc = await tool.execute('hello');
    assert.ok(enc.text.includes('aGVsbG8='));
    const dec = await tool.execute('decode:aGVsbG8=');
    assert.ok(dec.text.includes('hello'));
  });

  it('json formatter works', async () => {
    const tool = getTool('json_formatter');
    const result = await tool.execute('{"a":1}');
    assert.ok(result.text.includes('"a"'));
  });

  it('json validator rejects invalid', async () => {
    const tool = getTool('json_validator');
    const result = await tool.execute('{bad');
    assert.ok(result.text.includes('Invalid'));
  });

  it('word counter works', async () => {
    const tool = getTool('word_counter');
    const result = await tool.execute('hello world test');
    assert.ok(result.text.includes('3'));
  });

  it('calculator works', async () => {
    const tool = getTool('calculator');
    const result = await tool.execute('2+3*4');
    assert.ok(result.text.includes('14'));
  });

  it('color converter works', async () => {
    const tool = getTool('color_converter');
    const result = await tool.execute('#ff0000');
    assert.ok(result.text.includes('rgb(255, 0, 0)'));
  });
});
