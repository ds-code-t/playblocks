import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  definitionsInForce,
  ofProfiles,
  onProfileRead,
  type ProfileDefinition,
  putDefinitions,
} from './index.ts';

const defs = (...keys: string[]): ProfileDefinition[] => [
  ...keys.map((key) => ({ kind: 'shortcut', key, parts: {} })),
  { kind: 'icon', key: 'bin' },
];

test('whoever reads what a profile defines has its own profile in force first, and it is made once for each', (t) => {
  let made = 0;
  const keys = ofProfiles('shortcut', (of: readonly ProfileDefinition[]) => {
    made++;
    return of.map((d) => d.key).join();
  });
  const [ours, theirs] = [defs('a', 'b'), defs('c')];
  let mine = ours;
  t.after(() => {
    onProfileRead(() => {});
    putDefinitions([]);
  });
  onProfileRead(() => putDefinitions(mine));
  // A block beside this one puts its own there at any time.
  putDefinitions(theirs);
  assert.equal(keys(), 'a,b');
  mine = theirs;
  assert.equal(keys(), 'c');
  mine = ours;
  assert.equal(keys(), 'a,b');
  assert.equal(made, 2);
  assert.equal(definitionsInForce(), ours);
});
