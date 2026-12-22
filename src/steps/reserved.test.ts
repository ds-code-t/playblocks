// `where` is reserved: the grammar keeps its place beside `with` and `containing`, PlayBlocks gives
// it no meaning, and nothing offers it until a profile gives it one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineMeaning, resetDefinitions } from '../lexicon/index.ts';
import { definitionsInForce } from './defs.ts';
import { parseSentence } from './grammar.ts';

test('`where` is refused, and listed nowhere, until a profile gives it a meaning', (t) => {
  const listed = () =>
    definitionsInForce(process.cwd(), undefined).some(
      (e) => e.entry.kind === 'claimverb' && e.entry.key === 'where',
    );
  assert.throws(() => parseSentence('click the Row where "Open"'), /`where` has no meaning in this profile/);
  assert.equal(listed(), false);
  const compare = (have: unknown, want: unknown) => String(have).includes(String(want));
  defineMeaning('coupling:where', { compare }, { from: 'a test' });
  t.after(resetDefinitions);
  assert.ok(parseSentence('click the Row where "Open"').actions.length);
  assert.equal(listed(), true);
});
