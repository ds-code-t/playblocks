import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { defineIn } from '../../scripts/testkit.ts';
import { read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { compare, definitionOf } from '../lexicon/index.ts';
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

test('a name is one word: a definition takes the place of one of its own kind, never of another kind', async () => {
  const taken = async (kind: string, key: string, value: object, by: string) => {
    const e = await add('project', kind, key, value);
    assert.match(String(e.err?.msg), new RegExp(`\\.ts: "${key}" is already ${by}, so it cannot be`), key);
  };
  const shows = { about: 'x', meaning: { shows: '.x' } };
  await taken('state', 'near', shows, 'a place word');
  await taken('state', 'drag', shows, 'a verb');
  await taken('unit', 'Button', { about: 'x' }, 'an element type');
  await taken('state', 'open', shows, 'a verb');
  assert.ok(reads(['default']));
  // Two of the project's own, each in a file; the later one is named, with the file of the other.
  defineIn(dir, 'state', 'glowing', shows);
  defineIn(dir, 'unit', 'glowing', { about: 'x' });
  await undefined;
  assert.throws(
    () => stepEngine(dir, ['default']),
    /units\/glowing\.ts: "glowing" is already a state \(profiles\/default\/states\/glowing\.ts\)/,
  );
  rmSync(join(dir, 'profiles/default/units'), { recursive: true });
  // Out of the way first, and the name is free: a step says it, and what the verb alone took is gone.
  assert.ok((await change('project/Pega/verb/open', 'off')).ok);
  const open = await add('project/Pega', 'state', 'open', {
    ...shows,
    example: 'ensure the "Note" Dialog is open',
  });
  assert.ok(open.ok, JSON.stringify(open.err));
  assert.ok(reads(['default', 'Pega'], 'ensure the "Note" Dialog is open'));
  assert.ok(reads(['default'], 'open the "Note" Dialog'));
  // A word of the project's own is switched off too, and keeps its parts beside it.
  assert.ok(reads(['default'], 'ensure the Button is glowing'));
  const off = await change('project/state/glowing', 'off');
  assert.ok(off.ok, JSON.stringify(off.err));
  assert.equal(reads(['default'], 'ensure the Button is glowing'), false);
  assert.match(readFileSync(join(dir, 'profiles/default/states/glowing.ts'), 'utf8'), /parked\(\{/);
  // The verb comes back once the state has given its name up.
  assert.match(
    String((await change('project/Pega/verb/open', 'inherit')).err?.msg),
    /"open" is already a verb/,
  );
  for (const at of ['project/Pega/state/open', 'project/Pega/verb/open', 'project/state/glowing'])
    assert.ok((await change(at, 'inherit')).ok, at);
});

test('a layer by its name gives back what is in force there: the word, what rests on it, and what it means', async () => {
  const verify = (profiles: string[]) => definitionOf('mode', 'verify', { profiles })?.def.ifItFails;
  const busy = 'ensure the Button is busy';
  assert.ok(
    (await add('project', 'mode word', 'verify', { above: true, meaning: { ifItFails: 'ignore' } })).ok,
  );
  assert.ok((await change('project/Pega/state/busy', 'off')).ok);
  assert.ok((await change('project/Pega/verb/click', 'off')).ok);
  for (const line of [busy, LINE, 'middle-click the Button'])
    assert.equal(reads(['default', 'Pega'], line), false);
  for (const [kind, key] of [
    ['state', 'busy'],
    ['verb', 'click'],
    ['mode word', 'verify'],
  ])
    assert.ok((await add('project/Pega/Claims', kind, key, { above: 'PlayBlocks' })).ok, key);
  // The verb is there with its variants, as where nothing was switched off.
  for (const line of [busy, LINE, 'middle-click the Button']) assert.ok(reads(CLAIMS, line), line);
  for (const line of [busy, LINE]) assert.equal(reads(['default', 'Pega'], line), false);
  assert.equal(verify(CLAIMS.slice(1)), 'soft');
  assert.equal(verify(['Pega']), 'ignore');
  assert.equal(verify([]), 'ignore');
  // The project's by its name, past what stands between.
  assert.ok(
    (await add('project/Pega', 'mode word', 'verify', { above: true, meaning: { ifItFails: 'stop' } })).ok,
  );
  assert.ok((await add('project/Pega/Claims', 'mode word', 'verify', { above: 'default' })).ok);
  stepEngine(dir, CLAIMS);
  assert.deepEqual([verify(CLAIMS.slice(1)), verify(['Pega'])], ['ignore', 'stop']);
  // A meaning for one type further out does not reach past a definition that takes its place.
  const only = { above: true, meaning: { type: 'Cell', like: 'any' } };
  assert.ok((await add('project', 'how-many word', 'every', only)).ok);
  assert.ok((await add('project/Pega', 'how-many word', 'every', { above: 'PlayBlocks' })).ok);
  stepEngine(dir, ['default', 'Pega']);
  const every = (profiles: string[]) => definitionOf('quantifier', 'every', { profiles, type: 'Cell' })?.from;
  assert.deepEqual([every([]), every(['Pega'])], ['the project', 'PlayBlocks']);
  // One that gives a meaning alone leaves the word as it is.
  assert.ok((await add('project', 'adverb', 'loosely', { meaning: { like: 'precisely' } })).ok);
  const loosely = (chain: string[]) => stepEngine(dir, chain).defs.words.find((w) => w.key === 'loosely');
  assert.deepEqual(loosely(['default']), loosely([]));
  for (const at of [
    'project/adverb/loosely',
    'project/mode/verify',
    'project/quantifier/every',
    'project/Pega/quantifier/every',
    'project/Pega/mode/verify',
    'project/Pega/state/busy',
    'project/Pega/verb/click',
    'project/Pega/Claims/state/busy',
    'project/Pega/Claims/verb/click',
    'project/Pega/Claims/mode/verify',
  ])
    assert.ok((await change(at, 'inherit')).ok, at);
});

test('a mistake that only a step would show is told where the definition is written', async () => {
  const uses = [{ template: 'action.do', accepts: { Obj: 'ActThing' } }];
  const compares = [{ template: 'claimverb', accepts: { Obj: 'Value' } }];
  const roles = [{ id: 'word', what: 'x', make: 'key' }];
  const refused: [string, string, object, RegExp][] = [
    [
      'verb',
      'tidy',
      { uses, way: 'clikc it' },
      /the way to tidy has a line the grammar does not read: "clikc it"/,
    ],
    ['verb', 'tidy', { uses, way: 'click it, then tidy it' }, /the way to tidy never ends: tidy does tidy/],
    ['verb way', 'click', { way: 'hovre over it' }, /the way to click has a line .* "hovre over it"/],
    ['tag', 'odd', { about: 'x', verbs: { click: 'prss it' } }, /the way to click has a line .* "prss it"/],
    [
      'state',
      'glowing',
      { about: 'x', example: 'glowing is it' },
      /its example does not read: "glowing is it"/,
    ],
    ['shortcut', 'Glow', { otherwise: 'Control+G', while: '{{((}}' }, /its `while` cannot be read/],
    ['word kind', 'gesture', { layer: 'vocabulary', about: 'x' }, /"roles" is needed/],
    ['template', 'my.act', { makes: 'Action', pattern: 'Thing:obj', about: 'x' }, /is filled by a verb/],
    [
      'comparing word',
      'resembles',
      { uses: compares, meaning: { like: 'near' } },
      /resembles\.ts: .*compares no two values/,
    ],
  ];
  for (const [kind, key, value, why] of refused)
    assert.match(String((await add('project', kind, key, value)).err?.msg), why, `${kind} ${key}`);
  for (const [rush, why] of [
    [{ kind: 'nmber' }, /its input "rush" is of no kind there is/],
    [{ kind: 'number', default: 'soon' }, /the default of its input "rush" is a number, and this is "soon"/],
  ] as const) {
    const value = JSON.stringify({ inputs: { rush } });
    const at = ['defs.add', 'project', '--kind', 'template function', '--key', 'fee'];
    const fee = await run(...at, '--value', value, '--code', '{"run":"() => 1"}');
    assert.match(String(fee.err?.msg), why);
  }
  assert.equal(existsSync(join(dir, 'profiles/default/verbs')), false);
  // One that does itself only where something holds ends, and one that does it through another does not.
  const some = { uses, way: 'if the Button in it is visible, tidy it' };
  assert.ok((await add('project', 'verb', 'tidy', some)).ok);
  assert.ok((await add('project', 'verb', 'sweep', { uses, way: 'tidy it' })).ok);
  const round = await add('project', 'verb', 'tidy', { uses, way: 'sweep it' });
  assert.match(String(round.err?.msg), /the way to tidy never ends: tidy does sweep does tidy/);
  for (const v of ['tidy', 'sweep']) assert.ok((await change(`project/verb/${v}`, 'inherit')).ok, v);
  // A template given over PlayBlocks' own is asked as the whole it makes: what it does not say is there above.
  const over = (parts: object) => add('project', 'template', 'action.do', { above: true, ...parts });
  assert.ok((await over({ makes: 'Action' })).ok);
  assert.match(String((await over({ boundTo: 'noun' })).err?.msg), /is filled by a verb/);
  assert.ok((await change('project/template/action.do', 'inherit')).ok);
  // A kind of word with its roles is one.
  assert.ok((await add('project', 'word kind', 'gesture', { layer: 'vocabulary', about: 'x', roles })).ok);
  assert.ok((await change('project/word-kind/gesture', 'inherit')).ok);
});

test('code is given beside the value, a comparing word is like one of PlayBlocks, kinds go by the names people say', async () => {
  const uses = [{ template: 'claimverb', accepts: { Obj: 'Value' } }];
  const code = '(have, want) => String(have).length > String(want).length';
  const given = await add(
    'project',
    'comparing word',
    'outweighs',
    { uses },
    '--code',
    JSON.stringify({ 'meaning.compare': code }),
  );
  assert.ok(given.ok, JSON.stringify(given.err));
  const file = readFileSync(join(dir, 'profiles/default/comparing-words/outweighs.ts'), 'utf8');
  assert.ok(file.includes(`compare: ${code},`), file);
  const bad = await add(
    'project',
    'comparing word',
    'outweighs',
    { uses },
    '--code',
    '{"meaning.compare":"(a, b => 1"}',
  );
  assert.match(String(bad.err?.msg), /this is no piece of code/);
  // Like a shipped word: as that word compares, with what the step says beside it.
  assert.ok((await add('project', 'comparing word', 'resembles', { uses, meaning: { like: 'equals' } })).ok);
  assert.ok((await add('project', 'order word', 'beyond', { meaning: { like: 'greater than' } })).ok);
  stepEngine(dir, ['default']);
  assert.deepEqual(
    [
      compare('resembles', '5', 5),
      compare('resembles', 'Ada', 'ada'),
      compare('resembles', 'Ada', 'ada', { adverb: 'loosely' }),
    ],
    [true, false, true],
  );
  assert.deepEqual([compare('beyond', '$10', '$9'), compare('beyond', 9, 10)], [true, false]);
  const own = await run('grammar.words', '--here', '--kind', 'comparing word', '--find', 'resembles');
  assert.equal((own.items![0] as { count: number }).count, 1);
  for (const at of ['comparing-word/outweighs', 'claimverb/resembles', 'order word/beyond'])
    assert.ok((await change(`project/${at}`, 'inherit')).ok, at);
});

test('a word says of itself what its innermost definition says; a whenever line is added once and taken back', async () => {
  assert.ok((await add('project', 'verb', 'click', { above: true, about: 'Press it.' })).ok);
  const about = async (...a: string[]) => {
    const e = await run('grammar.words', '--kind', 'verb', '--find', 'click', ...a);
    const { entries } = e.items![0] as { entries: { key: string; about: string }[] };
    return entries.find((x) => x.key === 'click')?.about;
  };
  assert.equal(await about('--here'), 'Press it.');
  assert.notEqual(await about(), 'Press it.');
  assert.ok((await change('project/verb/click', 'inherit')).ok);
  const line = 'whenever a step ends, log "x"';
  const block = join(dir, 'profiles/Pega/profile.ts');
  const was = readFileSync(block, 'utf8');
  for (let n = 0; n < 2; n++) assert.ok((await add('project/Pega', 'trigger', line, {})).ok);
  assert.equal(readFileSync(block, 'utf8').split('whenever a step ends').length, 2);
  const listed = await run('grammar.words', '--kind', 'trigger', '--from', 'Pega');
  assert.deepEqual(
    (listed.items![0] as { entries: { key: string }[] }).entries.map((x) => x.key),
    [line],
  );
  assert.match(
    String((await change(`project/Pega/trigger/${line}`, 'off')).err?.msg),
    /has no name to switch it off by/,
  );
  const back = await change(`project/Pega/trigger/${line}`, 'inherit');
  assert.ok(back.ok, JSON.stringify(back.err));
  const now = readFileSync(block, 'utf8');
  assert.equal(now.includes('whenever'), false, now);
  assert.match(
    String((await change(`project/Pega/trigger/${line}`, 'inherit')).err?.msg),
    /gives no such whenever line/,
  );
  writeFileSync(block, was);
});

test('a value type given in a profile is in force there and in the profiles inside it, over the project and PlayBlocks', async () => {
  const { valueTypeDef, isOf, useProfilesInForce } = await import('../lexicon/index.ts');
  const save = (at: string, key: string, value: object) =>
    run('defs.add', at, '--kind', 'value type', '--key', key, '--value', JSON.stringify(value));
  assert.ok((await save('project', 'order-id', { writings: ['ORD-\\d{4}'] })).ok);
  const own = await save('project/Pega', 'order-id', {
    writings: ['PEGA-\\d{6}'],
    reads: { 'PEGA-123456': 'PEGA-123456' },
  });
  assert.ok(own.ok, JSON.stringify(own));
  // A type PlayBlocks ships may be given again.
  assert.ok((await save('project/Pega/Claims', 'number', { writings: ['\\d+'] })).ok);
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
  assert.ok((await run('defs.change', 'project/Pega/value-type/order-id', '--action', 'inherit')).ok);
  await run('valuetypes.list', '--profile', 'Pega');
  assert.deepEqual(valueTypeDef('order-id', ['Pega'])?.writings, ['ORD-\\d{4}']);
});
