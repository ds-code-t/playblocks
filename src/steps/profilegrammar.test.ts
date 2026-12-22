import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { defineIn } from '../../scripts/testkit.ts';
import { read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { definitionOf } from '../lexicon/index.ts';
import { stepEngine } from './core.ts';

// One profile and inheritance system for every word. A profile defines words of its own or switches
// some off, on top of the profiles above it, proved with the whole chain; what its words mean applies
// where the profile is in force.
const dir = mkdtempSync(join(tmpdir(), 'pb-pgram-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const run = async (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
const add = (at: string, kind: string, key: string, value: object, ...more: string[]) =>
  run('defs.add', at, '--kind', kind, '--key', key, '--value', JSON.stringify(value), ...more);
const change = (at: string, action: string) => run('defs.change', at, '--action', action);
const LINE = 'click the Button near the Table';
const reads = (chain: string[], line = LINE) => read(stepEngine(dir, chain), line).ok;
const CLAIMS = ['default', 'Pega', 'Pega/Claims'];
await run('profile.new', 'Pega');
await run('profile.new', 'Pega/Claims');

test('a word switched off in a profile is gone there and in the profiles inside it, and only there', async () => {
  assert.ok(reads(['default']));
  const e = await change('project/Pega/relation/near', 'off');
  assert.ok(e.ok, JSON.stringify(e));
  assert.equal(
    readFileSync(join(dir, 'profiles/Pega/place-words/near.ts'), 'utf8'),
    "import { define } from 'playblocks';\n\nexport default define('place word', 'near', 'off');\n",
  );
  assert.equal(reads(['default', 'Pega']), false);
  assert.equal(reads(CLAIMS), false);
  assert.ok(reads(['default']));
  // Taken back, it reads again.
  assert.ok((await change('project/Pega/relation/near', 'inherit')).ok);
  assert.ok(reads(['default', 'Pega']));
});

test('a change the proof refuses is never written: a clash, a fixed or structure word, a word that is not there', async () => {
  const own = async () => JSON.stringify((await run('profile.grammar', 'Pega')).items);
  const before = await own();
  const relation = { uses: [{ template: 'relation', accepts: { Obj: 'Any' } }] };
  const clash = await add('project/Pega', 'place word', 'click', relation);
  assert.match(String(clash.err?.msg), /not changed: .*click/);
  assert.match(String((await change('project/Pega/be/is', 'off')).err?.msg), /not changed: .*is/);
  assert.match(
    String((await change('project/Pega/verb/juggle', 'off')).err?.msg),
    /there is no verb "juggle" above it to switch off/,
  );
  assert.equal(await own(), before);
  assert.equal(existsSync(join(dir, 'profiles/Pega/verbs')), false);
  // A new word is fine, and the profile inside inherits it.
  assert.ok((await add('project/Pega', 'relation', 'beside', relation)).ok);
  // (Whether anything gives it a meaning is another question: meaning.test.ts.)
  const besides = (chain: string[]) =>
    read(stepEngine(dir, chain), 'click the Button beside the Table', { fits: false }).ok;
  assert.ok(besides(CLAIMS));
  assert.equal(besides(['default']), false);
});

test('a definition stands alone, or starts from the one above it, or from a layer by its name', async () => {
  const word = (chain: string[], key: string) =>
    stepEngine(dir, chain).defs.words.find((w) => w.key === key)!;
  // Over the shipped word: only what it says changes, a tag PlayBlocks locks stays with it.
  assert.ok((await add('project', 'verb', 'click', { above: true, about: 'Press it.' })).ok);
  assert.equal(word(['default'], 'click').about, 'Press it.');
  assert.deepEqual(word(['default'], 'click').tags, word([], 'click').tags);
  // The layer by its name, past the one between.
  assert.ok((await add('project/Pega', 'verb', 'click', { above: 'PlayBlocks', example: 'click it' })).ok);
  assert.equal(word(['default', 'Pega'], 'click').about, word([], 'click').about);
  assert.equal(word(['default', 'Pega'], 'click').example, 'click it');
  // Only what is given changes in a definition that is there.
  assert.ok((await add('project/Pega', 'verb', 'click', { about: 'Tap.' }, '--keep')).ok);
  assert.equal(word(['default', 'Pega'], 'click').example, 'click it');
  const none = await add('project/Pega', 'adverb', 'nimbly', { above: true });
  assert.match(String(none.err?.msg), /starts from the adverb "nimbly" above it, and there is none/);
  const layer = await add('project/Pega', 'verb', 'click', { above: 'Shop' });
  assert.match(String(layer.err?.msg), /"Shop", which is no layer above the profile Pega/);
  // In force only while something holds.
  assert.ok(
    (await add('project/Pega', 'place word', 'near', { above: true, while: '{{false}}', about: 'Never.' }))
      .ok,
  );
  assert.notEqual(word(['default', 'Pega'], 'near').about, 'Never.');
  assert.ok((await add('project/Pega', 'place word', 'near', { while: '{{true}}' }, '--keep')).ok);
  assert.equal(word(['default', 'Pega'], 'near').about, 'Never.');
  for (const at of ['project/verb/click', 'project/Pega/verb/click', 'project/Pega/relation/near'])
    assert.ok((await change(at, 'inherit')).ok, at);
});

test("a verb of the project's own says the steps it runs, or its profile does not load", async () => {
  const uses = [{ template: 'action.do', accepts: { Obj: 'ActThing' } }];
  const none = await add('project', 'verb', 'archive', { uses });
  assert.match(String(none.err?.msg), /the verb `archive` says nothing of what it does: its `way`/);
  // Written by hand, the file is refused where it is read.
  defineIn(dir, 'verb', 'archive', { uses });
  assert.throws(
    () => stepEngine(dir, ['default']),
    /profiles\/default\/verbs\/archive\.ts: the verb `archive`/,
  );
  const way = 'click the "More" Button in it';
  defineIn(dir, 'verb', 'archive', { uses, way });
  await undefined;
  assert.ok(reads(['default'], 'archive the "Ada" Row'));
  // A shipped verb is done another way by a verb way, never by a `way` of its own.
  const ours = await add('project', 'verb', 'click', { above: true, way });
  assert.match(
    String(ours.err?.msg),
    /`click` is PlayBlocks' own verb: another way of doing it is a verb way/,
  );
  // One in a block's own profile is refused the same way.
  assert.throws(
    () => stepEngine(dir, ['default'], [{ words: [{ key: 'nudge', kind: 'verb', uses }] }]),
    /the verb "nudge" says nothing of what it does/,
  );
  assert.ok((await change('project/verb/archive', 'inherit')).ok);
});

test('what a word means in a profile applies where it is in force; a bad meaning is refused whole', async () => {
  const means = (kind: string, key: string, meaning: object) =>
    add('project/Pega/Claims', kind, key, { above: true, meaning });
  const at = (profiles: string[]) => (kind: 'mode' | 'quantifier', word: string) =>
    definitionOf(kind, word, { profiles })!;
  const e = await means('mode word', 'verify', { ifItFails: 'stop' });
  assert.ok(e.ok, JSON.stringify(e.err));
  assert.ok((await means('how-many word', 'any', { atLeast: 2 })).ok);
  assert.deepEqual(at(CLAIMS.slice(1))('mode', 'verify').def, { ifItFails: 'stop' });
  assert.deepEqual(at(['Pega'])('mode', 'verify').def, { ifItFails: 'soft' });
  const any = at(['Pega/Claims'])('quantifier', 'any').def as { check(a: number, b: number): boolean };
  assert.equal(any.check(1, 3), false);
  assert.equal(any.check(2, 3), true);
  for (const bad of [
    { ifItFails: 'no' },
    { like: 'nothing-like-it' },
    { ifItFails: 'soft', like: 'verify' },
    { compare: '() => true' },
  ])
    assert.equal((await means('mode word', 'ensure', bad)).ok, false, JSON.stringify(bad));
  assert.equal(at(['Pega/Claims'])('mode', 'ensure').from, 'PlayBlocks');
  // Taken back, the inherited meaning is there again.
  assert.ok((await change('project/Pega/Claims/mode/verify', 'inherit')).ok);
  stepEngine(dir, CLAIMS);
  assert.deepEqual(at(CLAIMS.slice(1))('mode', 'verify').def, { ifItFails: 'soft' });
});

test('a kind of word, a template and a tag of the project; a word that carries the tag', async () => {
  const no = await add('project', 'tag', 'money', { about: 'An amount.', words: ['Pricey'] });
  assert.match(String(no.err?.msg), /"Pricey" is tagged, but it is not a word/);
  const yes = await add('project', 'tag', 'money', { about: 'An amount.', words: ['Cell'] });
  assert.ok(yes.ok, JSON.stringify(yes.err));
  const tagsOf = () => stepEngine(dir, ['default']).defs.words.find((w) => w.key === 'Cell')?.tags ?? [];
  assert.ok(tagsOf().includes('money'));
  assert.match(String((await change('project/tag/money', 'off')).err?.msg), /a tag is never switched off/);
  assert.match(
    String((await add('project', 'tag', 'metadata', { above: true, menus: false })).err?.msg),
    /locks|no word tag|none/,
  );
  const kind = {
    layer: 'vocabulary',
    about: 'How a finger moves.',
    roles: [{ id: 'word', what: 'x', make: 'key' }],
  };
  assert.ok((await add('project', 'word kind', 'gesture', kind)).ok);
  const wiggle = await add('project', 'gesture', 'wiggle', { about: 'To and fro.' });
  assert.ok(wiggle.ok, JSON.stringify(wiggle.err));
  assert.ok(existsSync(join(dir, 'profiles/default/gestures/wiggle.ts')));
  const wrong = await add('project', 'gesture', 'wave', { colour: 'red' });
  assert.match(String(wrong.err?.msg), /"colour" is no part of a gesture/);
  // The registry lists them, each with its file.
  const words = (await run('grammar.words', '--from', 'project')).items![0] as {
    entries: { key: string; kind: string; where: { file: string }[] }[];
  };
  assert.deepEqual(
    words.entries.map((e) => [e.kind, e.key, e.where.at(-1)!.file]),
    [
      ['word kind', 'gesture', 'profiles/default/word-kinds/gesture.ts'],
      ['tag', 'money', 'profiles/default/tags/money.ts'],
      ['gesture', 'wiggle', 'profiles/default/gestures/wiggle.ts'],
    ],
  );
  for (const x of ['gesture/wiggle', 'word-kind/gesture', 'tag/money'])
    assert.ok((await change(`project/${x}`, 'inherit')).ok, x);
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
