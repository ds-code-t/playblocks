import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { definitionOf } from '../lexicon/index.ts';
import { stepEngine } from './core.ts';

// One profile and inheritance system for every word. A profile's grammar.json adds or takes out
// words on top of the profiles above it, proved with the whole chain; its meanings apply where the
// profile is in force.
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
  // (Whether anything gives it a meaning is another question: meaning.test.ts.)
  const reads = (chain: string[]) =>
    read(stepEngine(dir, chain), 'click the Button beside the Table', { fits: false }).ok;
  assert.ok(reads(['default', 'Pega', 'Pega/Claims']));
  assert.equal(reads(['default']), false);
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
        'mode:verify',
        '--value',
        '{"ifItFails":"stop"}',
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
  assert.deepEqual(definitionOf('mode', 'verify', { profiles: ['Pega', 'Pega/Claims'] })?.def, {
    ifItFails: 'stop',
  });
  assert.deepEqual(definitionOf('mode', 'verify', { profiles: ['Pega'] })?.def, { ifItFails: 'soft' });
  const any = definitionOf('quantifier', 'any', { profiles: ['Pega/Claims'] })!.def;
  assert.equal(any.check!(1, 3), false);
  assert.equal(any.check!(2, 3), true);
  for (const bad of [
    '{"ifItFails":"no"}',
    '{"like":"nothing-like-it"}',
    '{"ifItFails":"soft","like":"verify"}',
  ]) {
    const e = await run(
      'profile.grammar',
      'Pega/Claims',
      '--action',
      'meaning',
      '--key',
      'mode:ensure',
      '--value',
      bad,
    );
    assert.equal(e.ok, false, bad);
  }
  assert.equal(definitionOf('mode', 'ensure', { profiles: ['Pega/Claims'] })?.from, 'PlayBlocks');
  // Dropped, the inherited meaning comes back.
  assert.ok((await run('profile.grammar', 'Pega/Claims', '--action', 'drop', '--key', 'mode:verify')).ok);
  stepEngine(dir, ['default', 'Pega', 'Pega/Claims']);
  assert.deepEqual(definitionOf('mode', 'verify', { profiles: ['Pega', 'Pega/Claims'] })?.def, {
    ifItFails: 'soft',
  });
});

test('a value type given in a profile is in force there and in the profiles inside it, over the project and PlayBlocks', async () => {
  const { valueTypeDef, isOf, useProfilesInForce } = await import('../lexicon/index.ts');
  const save = (...a: string[]) => run('valuetypes.save', ...a);
  assert.ok((await save('order-id', 'ORD-\\d{4}')).ok);
  const own = await save(
    'order-id',
    'PEGA-\\d{6}',
    '--profile',
    'Pega',
    '--reads',
    '{"PEGA-123456":"PEGA-123456"}',
  );
  assert.ok(own.ok, JSON.stringify(own));
  // A shipped type may be given again in a profile (never in the project file).
  assert.ok((await save('number', '\\d+', '--profile', 'Pega/Claims')).ok);
  assert.equal((await save('number', '\\d+')).ok, false);
  assert.deepEqual(valueTypeDef('order-id', [])?.writings, ['ORD-\\d{4}']);
  assert.deepEqual(valueTypeDef('order-id', ['Pega'])?.writings, ['PEGA-\\d{6}']);
  assert.deepEqual(valueTypeDef('order-id', ['Pega', 'Pega/Claims'])?.writings, ['PEGA-\\d{6}']);
  assert.equal(valueTypeDef('number', ['Pega'])?.from, undefined);
  // The lookup the evaluator uses asks who is in force.
  useProfilesInForce(() => ['Pega']);
  assert.ok(isOf('PEGA-123456', 'order-id'));
  useProfilesInForce(() => []);
  assert.ok(isOf('ORD-1234', 'order-id'));
  const list = (await run('valuetypes.list', '--profile', 'Pega')).items as {
    name: string;
    profile?: string;
  }[];
  assert.equal(list.find((v) => v.name === 'order-id')?.profile, 'Pega');
  assert.ok((await run('valuetypes.remove', 'order-id', '--profile', 'Pega')).ok);
  assert.deepEqual(valueTypeDef('order-id', ['Pega'])?.writings, ['ORD-\\d{4}']);
  assert.match(
    readFileSync(join(dir, 'profiles', 'Pega', 'Claims', 'valuetypes.selectors.yaml'), 'utf8'),
    /number/,
  );
});
