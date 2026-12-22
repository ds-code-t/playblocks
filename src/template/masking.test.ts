import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskBegun, maskWhole } from './masking.ts';

const HARD = `P&s"7<w 0>r'd\\é/€`;
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s: string) => html(s).replace(/"/g, '&quot;');

test('a value is masked in each way a file writes it', () => {
  const ways: Record<string, string> = {
    'as it is': HARD,
    JSON: JSON.stringify(HARD).slice(1, -1),
    'JSON in JSON': JSON.stringify(JSON.stringify(HARD)).slice(1, -1).slice(2, -2),
    markup: html(HARD),
    'an attribute': attr(HARD),
    'markup in JSON': JSON.stringify(html(HARD)).slice(1, -1),
    'an address': encodeURIComponent(HARD),
    "a form's address": new URLSearchParams({ q: HARD }).toString().slice(2),
    'YAML in single quotes': HARD.replaceAll("'", "''"),
    'JSON in a script': JSON.stringify(HARD)
      .slice(1, -1)
      .replace(/[<>&]/g, (c) => `\\u00${c.charCodeAt(0).toString(16)}`),
  };
  for (const [way, text] of Object.entries(ways))
    assert.equal(maskWhole(`a ${text} b`, { value: HARD, anyCase: false }), 'a ****** b', way);
  // JSON stays JSON, whatever stands beside the value.
  const row = JSON.stringify({ a: `\\${HARD}"`, b: 'x' });
  assert.deepEqual(JSON.parse(maskWhole(row, { value: HARD, anyCase: false })), { a: '\\******"', b: 'x' });
  assert.equal(maskWhole('Hunter2 hunter2', { value: 'hunter2', anyCase: false }), 'Hunter2 ******');
  assert.equal(maskWhole('Hunter2 hunter2', { value: 'hunter2', anyCase: true }), '****** ******');
  assert.equal(maskWhole('a.b axb', { value: 'a.b', anyCase: false }), '****** axb');
});

test('how a value begins is masked, as many of its letters as stand there', () => {
  const begun = (text: string, value = 'ZQ7x-Vault9', least = 3) =>
    maskBegun(text, { value, anyCase: false, least });
  assert.equal(begun('found for ZQ7x-Va, asZQ7 and ZQ7x-Vault9!'), 'found for ******, as****** and ******!');
  assert.equal(begun('ZQ of 7'), 'ZQ of 7', 'fewer letters tell nothing');
  assert.equal(begun('Password Password1', 'Password123', 9), 'Password ******', "a word of the page's own");
  assert.equal(begun('/find/P%26s%227', HARD), '/find/******');
  assert.equal(begun('<p>P&amp;s"7&lt;</p>', HARD), '<p>******</p>');
  assert.equal(begun('abc', 'abc'), 'abc', 'the whole of it is the mask of the value');
  assert.equal(maskBegun('found ZQ7X-v', { value: 'zq7x-vault9', anyCase: true, least: 3 }), 'found ******');
  // A long one (a token of some thousand letters) costs one walk over the text.
  const token = Array.from({ length: 4000 }, (_, i) => (i * 7919).toString(36)).join('');
  const t0 = performance.now();
  assert.equal(begun(`${'word '.repeat(50_000)}${token.slice(0, 9000)} end`, token).slice(-10), '****** end');
  assert.ok(performance.now() - t0 < 1000);
});
