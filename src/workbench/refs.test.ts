import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { reference } from '../template/index.ts';

const code = readFileSync(join(import.meta.dirname, 'site', 'refs.js'), 'utf8');
function load(): { referencesOf(m: unknown): string[]; shortName(f: string): string } {
  const ctx = {
    // The page loads the template module's reader as window.pbRef; here it is imported.
    window: { pbRef: reference } as {
      pbRef: unknown;
      pbRefs?: { referencesOf(m: unknown): string[]; shortName(f: string): string };
    },
  };
  runInNewContext(code, ctx);
  return ctx.window.pbRefs!;
}

test('references are read from strings, unescaped and listed once (P7)', () => {
  const { referencesOf } = load();
  const inner = '{{page: elements[role="checkbox"]}}';
  const model = {
    blocks: [
      { kind: 'step', sentence: `click ${inner}` },
      // The same reference inside a string that is itself serialized JSON, twice over.
      { kind: 'code', text: JSON.stringify({ s: inner }) },
      { kind: 'code', text: JSON.stringify(JSON.stringify({ s: inner })) },
      { kind: 'data', name: 'users.alice', body: [{ kind: 'step', sentence: 'enter {{users.alice.name}}' }] },
    ],
  };
  assert.deepEqual(
    [...referencesOf(model)],
    ['page: elements[role="checkbox"]', 'users.alice.name', 'users.alice'],
  );
});

test('a reference is what the template module reads as one: no space just inside a brace', () => {
  const { referencesOf } = load();
  const model = {
    blocks: [{ kind: 'step', sentence: 'enter "{{price * 2}}" and "{{ price }}" and "{{a}} {{b}}"' }],
  };
  assert.deepEqual([...referencesOf(model)], ['price * 2', 'a', 'b']);
});

test('a short name drops the folders and the spec suffix', () => {
  const { shortName } = load();
  assert.equal(
    shortName('examples/consumer/tests/playblocks-self-tests/S1-references.spec.ts'),
    'S1-references',
  );
  assert.equal(shortName('flows\\checkout.ts'), 'checkout');
  assert.equal(shortName('data/users/admin.yaml'), 'admin');
});
