import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clashMessage, type ProfileFolder, readInclude, resolveProfile } from './profiles.ts';

const folders: Record<string, ProfileFolder> = {
  claims: {
    name: 'Claims',
    types: { 'Case card': { def: { css: '.case' }, file: 'profiles/Claims/types.selectors.yaml' } },
    includes: [{ profile: 'Pega' }, { profile: 'Common' }],
  },
  pega: {
    name: 'Pega',
    types: {
      Field: { def: { css: '.dataValueRead' }, file: 'profiles/Pega/types.selectors.yaml' },
      Toast: { def: { css: '.pz-toast' }, file: 'profiles/Pega/types.selectors.yaml' },
    },
    includes: [{ pack: 'pega' }],
  },
  common: {
    name: 'Common',
    types: { Field: { def: { css: '.field' }, file: 'profiles/Common/types.selectors.yaml' } },
    includes: [],
  },
};
const read = (n: string) => folders[n.toLowerCase()];
const packs = (n: string) =>
  n === 'pega' ? { section: { css: '.layout' }, field: { css: '.pack-field' } } : undefined;

test('profiles: own definitions win, includes resolve, a clash is named until settled (item 10, G116)', () => {
  // Pega's own Field wins over the pack's; Claims includes Pega and Common, which both define Field.
  const r = resolveProfile('Claims', read, packs, '1.0.0');
  assert.deepEqual(
    r.clashes.map((c) => [c.profile, c.type, c.candidates.map((x) => x.include)]),
    [['Claims', 'field', ['Pega', 'Common']]],
  );
  const m = clashMessage(r.clashes[0]);
  assert.match(m.msg, /"Pega" \(profiles\/Pega\/types.selectors.yaml\) and "Common"/);
  assert.match(m.cause, /winners: \{ field: Pega \}/);
  // The rest is in force: its own, Pega's own, the pack's through Pega.
  const by = Object.fromEntries(r.types.map((t) => [t.name, t]));
  assert.deepEqual(by['case card'].from, ['Claims']);
  assert.deepEqual(by.toast.from, ['Claims', 'Pega']);
  assert.deepEqual(by.section.from, ['Claims', 'Pega', 'builtin:pega']);
  // A winner per type settles it.
  folders.claims.winners = { Field: 'Common' };
  assert.equal(
    resolveProfile('Claims', read, packs, '1.0.0').types.find((t) => t.name === 'field')?.def.css,
    '.field',
  );
  delete folders.claims.winners;
  // Or the includes list's order.
  folders.claims.ordered = true;
  const o = resolveProfile('Claims', read, packs, '1.0.0');
  assert.equal(o.clashes.length, 0);
  assert.equal(o.types.find((t) => t.name === 'field')?.def.css, '.dataValueRead');
  delete folders.claims.ordered;
  // Or the profile's own definition.
  folders.claims.types.Field = { def: { css: '.mine' }, file: 'x' };
  assert.equal(resolveProfile('Claims', read, packs, '1.0.0').clashes.length, 0);
  delete folders.claims.types.Field;
});

test('profiles: a pinned pack notes the version; loops and unknown packs fail', () => {
  folders.pega.includes = [{ pack: 'pega', version: '0.9.0' }];
  assert.match(
    resolveProfile('Pega', read, packs, '1.0.0').notes[0],
    /pins the built-in profile "pega" to 0.9.0/,
  );
  folders.pega.includes = [{ pack: 'nope' }];
  assert.throws(() => resolveProfile('Pega', read, packs, '1.0.0'), /not shipped/);
  folders.pega.includes = [{ profile: 'Claims' }];
  assert.throws(() => resolveProfile('Claims', read, packs, '1.0.0'), /loop: Claims > Pega > Claims/);
  folders.pega.includes = [{ pack: 'pega' }];
  assert.deepEqual(readInclude('builtin:pega'), { pack: 'pega' });
  assert.deepEqual(readInclude('pack:pega'), { profile: 'pack:pega' });
  assert.deepEqual(readInclude({ profile: 'Common' }), { profile: 'Common' });
  assert.equal(readInclude({ profile: 'A', pack: 'b' }), undefined);
});
