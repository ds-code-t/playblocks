// A word a project adds and gives no meaning says nothing, so a line that holds one is refused as it
// is read, naming the word: never read as if the word were not there. Each kind of word gets its
// meaning its own way, and one that has it reads.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { DEFINITIONS, EXAMPLES, read, type WordDef } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { resetCatalog } from '../data/index.ts';
import { codeText } from '../registry/index.ts';
import { query, Snapshot } from '../snapshot/index.ts';
import { stepEngine, useGrammar } from './core.ts';
import { parseSentence } from './grammar.ts';
import { seenOf } from './seen.ts';
// The grammar the queries read descriptions with is put together by the steps module.
import './index.ts';

const compares = { appliesTo: { comparison: '' } };
const words = [
  { key: 'blindly', kind: 'adverb', about: 'Compares as a tester would.', tags: ['comparing'], ...compares },
  { key: 'gently', kind: 'adverb', about: 'Softly.', appliesTo: { action: '' } },
  { key: 'archived', kind: 'state', about: 'Moved to the archive.' },
  {
    key: 'beside',
    kind: 'relation',
    about: 'Next to.',
    uses: [{ template: 'relation', accepts: { Obj: 'Any' } }],
  },
  {
    key: 'outweighs',
    kind: 'claimverb',
    about: 'Weighs more than.',
    forms: { ing: 'outweighing', one: 'outweighs', many: 'outweigh' },
    uses: [{ template: 'claimverb' }],
  },
  { key: 'yon', kind: 'article', about: 'That one.' },
  { key: 'most', kind: 'quantifier', about: 'More than half of them.', forms: { group: 'most' } },
  {
    key: 'heavier than',
    kind: 'order',
    about: 'Weighs more.',
    forms: { word: 'heavier than', count: 'heavier than' },
    uses: [{ template: 'order.claim' }, { template: 'order.count' }, { template: 'order.of' }],
  },
  { key: 'middle', kind: 'position', about: 'The one in the middle.' },
  { key: 'Robot', kind: 'actor', about: 'A machine does it.', uses: [{ template: 'actor.self' }] },
  { key: 'boldly', kind: 'mode', about: 'The step may do as it likes.' },
  { key: 'kept warm', kind: 'saveoption', about: 'Saved warm.', tags: ['how'] },
  { key: 'at leisure', kind: 'runoption', about: 'Runs slowly.' },
  { key: 'quietly', kind: 'endoption', about: 'Ends with no word.' },
  { key: 'that was lost', kind: 'trackoption', about: 'It is gone.' },
  { key: 'fortnight', kind: 'unit', about: 'Two weeks.' },
  { key: 'stone', kind: 'measure', about: 'Fourteen pounds.', forms: { many: 'stones' } },
  { key: 'zone', kind: 'valuetype', about: 'A zone of the city.' },
  { key: 'Gizmo', kind: 'type', about: 'A little machine.' },
];

/** Lines that hold each of them, in every place it may stand. */
const LINES: Record<string, string[]> = {
  blindly: [
    'ensure "a" blindly equals "a"',
    'ensure "a" is blindly "a"',
    'ensure the "Save" Button text blindly equals "Save"',
    'click the Button whose name blindly equals "Save"',
    'if "a" blindly contains "b" then click the "Save" Button',
    'until "a" blindly contains "b" then click the "Save" Button',
  ],
  gently: ['gently click the "Save" Button', 'try gently click the "Save" Button'],
  archived: [
    'ensure the "Case 7" Row is archived',
    'ensure the "Case 7" Row is not archived',
    'ensure the "Case 7" Row is visible and archived',
    'ensure the Row and the Table are not archived',
    'ensure no archived Row exists',
    'click the Row that is not archived',
    'in the archived Table, click the "Save" Button',
    'click the Button in the archived Row',
    'click the "Save" Button, then ensure it is not archived',
    'ensure {{x}} is not archived',
    'ensure "Case 7" is not archived',
  ],
  beside: ['ensure the "A" Button is not beside the "B" Button', 'click the Button beside the Table'],
  outweighs: ['ensure "a" does not outweigh "b"', 'click the Row outweighing "b"'],
  yon: ['click yon Row', 'ensure yon Row is visible', 'click the Button in yon Row'],
  most: ['ensure most Rows are visible', 'ensure most of the Rows are visible'],
  'heavier than': [
    `ensure the Rows' count is heavier than 3`,
    'ensure heavier than 3 Rows are visible',
    'ensure heavier than 3 of the Rows are visible',
    'ensure no Row with heavier than 3 Cells exists',
  ],
  middle: ['click the middle Row', 'switch to the middle Tab', 'click the middle 2 Rows'],
  Robot: ['Robot clicks the "A" Button', 'Robot ensures the "A" Button is visible'],
  boldly: ['boldly click the "A" Button', 'boldly the "A" Button is visible'],
  'kept warm': ['save "a" kept warm as "x"', 'save "a" to the test kept warm as "x"'],
  'at leisure': ['run "Checkout" at leisure', 'run "Checkout" at leisure in the background'],
  quietly: ['pass the test quietly', 'pass the test anyway quietly'],
  'that was lost': ['track "1" under "order" that was lost'],
  fortnight: [
    'wait for 900 fortnights',
    'wait for the Toast or 2 fortnights',
    'ensure "3 days" is less than 2 fortnights',
    'in the last 2 fortnights, ensure the Toast was visible',
    'whenever every 2 fortnights, click the "A" Button',
  ],
  stone: ['ensure the "A" Text is less than 3 stones'],
  zone: ['ensure the "A" Text is a zone', 'save the "A" Text zone as "z"', 'ensure "a" zone is "a"'],
  Gizmo: [
    'ensure no Gizmo exists',
    'click the Gizmo',
    'click the "A" Button in the Gizmo',
    'ensure the "A" Button is a Gizmo',
  ],
};
/** The kinds a word of which is there with its meaning: a type file's. A block's own grammar may still name one. */
const IN_FILES = ['type', 'valuetype'];
/** The kinds a project adds no word to, and those whose meaning is the template its word stands in. */
const NO_LINE: Record<string, string> = {
  verb: 'it says the steps it runs, or its profile does not load',
  be: 'a rule of the grammar',
  do: 'a rule of the grammar',
  reference: 'a rule of the grammar',
  condition: 'the branch or the loop its template says',
  member: 'the type it is a part of says how it is read, or has none by that name',
};

/** A project of its own as the working folder, with these words and what is given of their meanings, by key. */
async function project(
  t: TestContext,
  meanings: Record<string, object> = {},
  files: Record<string, string> = {},
) {
  const dir = tempDir(t, 'pb-meaning-');
  const home = process.cwd();
  process.chdir(dir);
  t.after(() => {
    process.chdir(home);
    resetCatalog();
  });
  const all: Record<string, string> = {
    'package.json': '{ "type": "module" }\n',
    ...files,
  };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  for (const { key, kind, ...parts } of words.filter((w) => !IN_FILES.includes(w.kind)))
    defineIn(dir, kind, key, { ...parts, ...(meanings[key] ? { meaning: meanings[key] } : {}) });
  resetCatalog();
  const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
  // The project's own types are read, as a run reads them.
  await run('parse', 'click the 1st Row');
  return run;
}

const refused = (line: string, word: string) =>
  assert.throws(
    () => parseSentence(line),
    (e: Error & { possibleCause?: string }) => {
      assert.match(e.message, new RegExp(`\`${word}\` has no meaning `), line);
      assert.match(e.possibleCause ?? '', /^this may be because /, line);
      return true;
    },
  );

test('a word nothing gives a meaning is refused wherever it stands in a line', async (t) => {
  await project(t);
  const inFiles = words.filter((w) => IN_FILES.includes(w.kind));
  for (const w of words) if (!inFiles.includes(w)) for (const line of LINES[w.key]) refused(line, w.key);
  useGrammar({ words: inFiles as WordDef[] });
  t.after(() => useGrammar(undefined));
  for (const { key } of inFiles) for (const line of LINES[key]) refused(line, key);
});

test('every kind of word there is has a word among them, or says why it has none', () => {
  const tried = new Set(words.map((w) => w.kind));
  for (const { id } of DEFINITIONS.kinds)
    assert.ok(
      tried.has(id) !== !!NO_LINE[id],
      `${id}: a word of it here with its lines, or a reason in NO_LINE`,
    );
});

test('a word that has its meaning reads, in every place it may stand', async (t) => {
  await project(
    t,
    { blindly: { like: 'loosely' }, outweighs: { compare: codeText('(a, b) => a > b') } },
    { 'a.selectors.yaml': 'categories:\n  Case Row:\n    css: .case\n    states: { archived: .gone }\n' },
  );
  const compared = parseSentence('ensure "a" blindly equals "a"').actions[0];
  assert.equal(compared.compare, 'blindly');
  // A state is told by the type that says how it shows, and by no other.
  parseSentence('ensure the "7" Case Row is not archived');
  refused('ensure the "7" Row is not archived', 'archived');
  assert.throws(() => parseSentence('click the archived Button'), {
    possibleCause: /only Case Row says how it shows/,
  });
  parseSentence('ensure "a" does not outweigh "b"');
  // What is asked of something known only when the step runs is asked again there.
  parseSentence('click the "7" Case Row, then ensure it is archived');
});

test('a state asked of an element is told by a type the element is, or by none', async (t) => {
  await project(
    t,
    {},
    {
      'a.selectors.yaml':
        'categories:\n  Case Row:\n    css: .case\n    states: { archived: css=.gone AND NOT css=.kept }\n',
    },
  );
  stepEngine();
  const snap = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 800, height: 600 },
    html: '<p class="case gone">One</p><p class="case gone kept">Two</p><button>Three</button>',
  });
  const [one, two] = query(snap, 'the Case Rows').map((m) => snap.node(m.ref));
  const three = snap.node(query(snap, 'the "Three" Button')[0].ref);
  const told = (n: typeof one) => seenOf(snap, n).state('archived');
  // `it` names no type: the element's own says how the state shows, here by a query.
  assert.equal(await told(one), true);
  assert.equal(await told(two), false);
  // Nothing tells it of a Button: neither archived nor not.
  await assert.rejects(told(three), /nothing says how `archived` shows on this button/);
});

test('a state of a value is not asked of what is on the page, where it would say `not` of anything', () => {
  refused('ensure the "Save" Button is true', 'true');
  refused('ensure the "Save" Button is not truthy', 'truthy');
  parseSentence('ensure the "Save" Button text is true');
  parseSentence('ensure the "status" Data Cell of the 1st Data Row in {{orders}} is true');
  parseSentence('ensure {{done}} is not true');
});

test('a word whose meaning is code reads where that code has not run, and says so when it is asked', async (t) => {
  const line = 'ensure "a" blindly equals "a"';
  const run = await project(t, { blindly: { compare: codeText('() => true') } });
  const env = await run('parse', line);
  assert.ok(env.ok, JSON.stringify(env.err));
  // The plan keeps the word: the one that runs compares by it.
  assert.match(JSON.stringify(env.items), /"compare":"blindly"/);
  const other = await run('parse', 'ensure the "Case 7" Row is archived');
  assert.match(String(other.err?.msg), /`archived` has no meaning for a Row/);
  const { definitionOf } = await import('../lexicon/index.ts');
  const told = definitionOf('modifier', 'blindly', {})!.def as unknown as () => boolean;
  assert.throws(told, /is code \(profiles\/default\/adverbs\/blindly\.ts\), and it runs only in a test/);
  // Imported, as a run does before it reads a line that says the word, it is what the code says.
  const { meaningsReady } = await import('./core.ts');
  await meaningsReady('ensure "a" equals "a"');
  assert.throws(definitionOf('modifier', 'blindly', {})!.def as unknown as () => boolean, /only in a test/);
  // (A unit test has no installed package: the file takes PlayBlocks from its source here.)
  const file = join(process.cwd(), 'profiles/default/adverbs/blindly.ts');
  const { pathToFileURL } = await import('node:url');
  const { readFileSync } = await import('node:fs');
  const from = pathToFileURL(join(import.meta.dirname, '..', 'index.ts')).href;
  writeFileSync(file, readFileSync(file, 'utf8').replace("'playblocks'", `'${from}'`));
  await meaningsReady(line);
  stepEngine();
  assert.equal((definitionOf('modifier', 'blindly', {})!.def as unknown as () => boolean)(), true);
});

test("a type the project's code makes may tell a state where that code has not run", async (t) => {
  const run = await project(
    t,
    {},
    { 'blocks/types.ts': "registerCategory('Ticket', { css: '.t', states: { archived: '.gone' } });\n" },
  );
  assert.ok((await run('parse', 'ensure the "7" Row is archived')).ok);
  const other = await run('parse', 'ensure "a" blindly equals "a"');
  assert.match(String(other.err?.msg), /`blindly` has no meaning/);
});

test('every word PlayBlocks ships means something where its examples put it', () => {
  const engine = stepEngine();
  const reserved = DEFINITIONS.words.filter((w) => w.tags?.includes('reserved')).map((w) => w.key);
  const lines = [...EXAMPLES, ...DEFINITIONS.words.flatMap((w) => (w.example ? [w.example] : []))];
  for (const x of new Set(lines)) {
    const line = typeof x === 'string' ? x : x.text;
    const r = read(engine, line);
    if (!r.ok && r.unmeant) assert.ok(reserved.includes(r.unmeant.word), `${line}: ${r.unmeant.message}`);
  }
});
