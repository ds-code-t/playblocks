import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { definitionOf } from '../lexicon/index.ts';
import { stepEngine } from './core.ts';

// Dan, 2026-12-14 1:47 PM: one profile and inheritance system for every word. A profile's
// grammar.json adds or takes out words on top of the profiles above it, proved with the whole
// chain; its meanings apply where the profile is in force.
const dir = mkdtempSync(join(tmpdir(), 'pb-pgram-'));
mkdirSync(join(dir, 'profiles', 'Pega', 'Claims'), { recursive: true });
after(() => rmSync(dir, { recursive: true, force: true }));
const run = async (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
const LINE = 'click the Button near the Table';
const reads = (chain: string[]) => read(stepEngine(dir, chain), LINE).ok;

test('a word taken out in a profile is gone there and in the profiles inside it, and only there', async () => {
  assert.ok(reads(['default']));
  const e = await run('profile.grammar', 'Pega', '--action', 'remove', '--key', 'near');
  assert.ok(e.ok, JSON.stringify(e));
  assert.equal(reads(['default', 'Pega']), false);
  assert.equal(reads(['default', 'Pega', 'Pega/Claims']), false);
  assert.ok(reads(['default']));
  // Put back, it reads again.
  assert.ok((await run('profile.grammar', 'Pega', '--action', 'restore', '--key', 'near')).ok);
  assert.ok(reads(['default', 'Pega']));
});

test('a change the proof refuses is never written: a clash, a fixed or structure word', async () => {
  const before = JSON.stringify((await run('profile.grammar', 'Pega')).items);
  const relation = JSON.stringify({ uses: [{ template: 'relation', accepts: { Obj: 'Any' } }] });
  const clash = await run(
    'profile.grammar',
    'Pega',
    '--action',
    'word',
    '--key',
    'click',
    '--kind',
    'relation',
    '--value',
    relation,
  );
  assert.equal(clash.ok, false);
  assert.match(JSON.stringify(clash), /not changed/);
  const fixed = await run('profile.grammar', 'Pega', '--action', 'remove', '--key', 'is');
  assert.equal(fixed.ok, false);
  assert.equal(JSON.stringify((await run('profile.grammar', 'Pega')).items), before);
  // A new word is fine, and the profile inside inherits it.
  assert.ok(
    (
      await run(
        'profile.grammar',
        'Pega',
        '--action',
        'word',
        '--key',
        'beside',
        '--kind',
        'relation',
        '--value',
        relation,
      )
    ).ok,
  );
  assert.ok(
    read(stepEngine(dir, ['default', 'Pega', 'Pega/Claims']), 'click the Button beside the Table').ok,
  );
  assert.equal(read(stepEngine(dir, ['default']), 'click the Button beside the Table').ok, false);
  assert.match(readFileSync(join(dir, 'profiles', 'Pega', 'grammar.json'), 'utf8'), /"beside"/);
});

test('a meaning set in a profile applies where it is in force; a bad one is refused whole', async () => {
  assert.ok(
    (
      await run(
        'profile.grammar',
        'Pega/Claims',
        '--action',
        'meaning',
        '--key',
        'acting:verify',
        '--value',
        '{"soft":false}',
      )
    ).ok,
  );
  assert.ok(
    (
      await run(
        'profile.grammar',
        'Pega/Claims',
        '--action',
        'meaning',
        '--key',
        'quantifier:any',
        '--value',
        '{"atLeast":2}',
      )
    ).ok,
  );
  assert.deepEqual(definitionOf('acting', 'verify', { profiles: ['Pega', 'Pega/Claims'] })?.def, {
    soft: false,
  });
  assert.deepEqual(definitionOf('acting', 'verify', { profiles: ['Pega'] })?.def, { soft: true });
  const any = definitionOf('quantifier', 'any', { profiles: ['Pega/Claims'] })!.def;
  assert.equal(any.check!(1, 3), false);
  assert.equal(any.check!(2, 3), true);
  for (const bad of ['{"soft":"no"}', '{"like":"nothing-like-it"}', '{"soft":true,"like":"verify"}']) {
    const e = await run(
      'profile.grammar',
      'Pega/Claims',
      '--action',
      'meaning',
      '--key',
      'acting:ensure',
      '--value',
      bad,
    );
    assert.equal(e.ok, false, bad);
  }
  assert.equal(definitionOf('acting', 'ensure', { profiles: ['Pega/Claims'] })?.from, 'PlayBlocks');
  // Dropped, the inherited meaning comes back.
  assert.ok((await run('profile.grammar', 'Pega/Claims', '--action', 'drop', '--key', 'acting:verify')).ok);
  stepEngine(dir, ['default', 'Pega', 'Pega/Claims']);
  assert.deepEqual(definitionOf('acting', 'verify', { profiles: ['Pega', 'Pega/Claims'] })?.def, {
    soft: true,
  });
});
