import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Params, validate } from '../registry/index.ts';
import { parseArgs, toInput } from './args.ts';

// Grok r3 (item 8): `test --only` takes whole sentences. One sentence stays one item on every
// platform, two --only flags give two items, and a JSON list works; nothing splits at spaces or commas.
const P: Params = { only: { type: 'strings', items: 'sentences' }, tags: { type: 'strings' } };
const read = (argv: string[], platform: string) => {
  const { flags } = parseArgs(argv, P);
  return validate(P, toInput(P, [], flags, platform));
};

test('a sentence list keeps each sentence whole, on Windows too', () => {
  for (const os of ['win32', 'linux']) {
    assert.deepEqual(read(['--only', 'save "2" as "b"'], os).only, ['save "2" as "b"'], os);
    assert.deepEqual(
      read(['--only', 'save "2" as "b"', '--only', 'enter "a, b" into the "Name" Textbox'], os).only,
      ['save "2" as "b"', 'enter "a, b" into the "Name" Textbox'],
      os,
    );
    assert.deepEqual(read(['--only', '["save \\"2\\" as \\"b\\"", "save \\"3\\" as \\"c\\""]'], os).only, [
      'save "2" as "b"',
      'save "3" as "c"',
    ]);
  }
});

test('an ordinary list still splits at commas, adds repeated flags, and keeps the Windows rule', () => {
  assert.deepEqual(read(['--tags', 'a,b'], 'linux').tags, ['a', 'b']);
  assert.deepEqual(read(['--tags', 'a', '--tags', 'b'], 'linux').tags, ['a', 'b']);
  assert.deepEqual(read(['--tags', 'Yes No'], 'win32').tags, ['Yes', 'No']);
});

test('a sentence ending in a comma (the old Windows habit) is the sentence without it', () => {
  for (const os of ['win32', 'linux']) {
    assert.deepEqual(read(['--only', 'save "3" as "c",'], os).only, ['save "3" as "c"'], os);
    assert.deepEqual(read(['--only', 'save "2" as "b",', '--only', 'save "3" as "c"'], os).only, [
      'save "2" as "b"',
      'save "3" as "c"',
    ]);
  }
});
