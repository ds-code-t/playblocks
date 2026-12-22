// A word a project adds and gives no meaning says nothing, so a line that holds one is refused as it
// is read, naming the word: never read as if the word were not there. Each kind of word gets its
// meaning its own way, and one that has it reads.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { DEFINITIONS, EXAMPLES, read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { resetCatalog } from '../data/index.ts';
import { defineDefinition, resetDefinition } from '../lexicon/index.ts';
import { query, Snapshot } from '../snapshot/index.ts';
import { stepEngine } from './core.ts';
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
];

/** A project of its own as the working folder, with these words and what is given of their meanings. */
async function project(t: TestContext, meanings: object = {}, files: Record<string, string> = {}) {
  const dir = tempDir(t, 'pb-meaning-');
  const home = process.cwd();
  process.chdir(dir);
  t.after(() => {
    process.chdir(home);
    resetCatalog();
  });
  const all: Record<string, string> = {
    'package.json': '{ "type": "module" }\n',
    'grammar.json': `${JSON.stringify({ words, meanings })}\n`,
    ...files,
  };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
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
  for (const [word, lines] of Object.entries({
    blindly: [
      'ensure "a" blindly equals "a"',
      'ensure "a" is blindly "a"',
      'ensure the "Save" Button text blindly equals "Save"',
      'click the Button with an identifier that blindly equals "Save"',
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
  }))
    for (const line of lines) refused(line, word);
});

test('a word that has its meaning reads, in every place it may stand', async (t) => {
  await project(
    t,
    { 'modifier:blindly': { like: 'loosely' } },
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
  // A comparing word's meaning is code.
  defineDefinition('coupling', 'outweighs', (a, b) => String(a).length > String(b).length);
  t.after(() => resetDefinition('coupling', 'outweighs'));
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

test("a word the project's code names is not refused where that code has not run", async (t) => {
  const line = 'ensure "a" blindly equals "a"';
  const run = await project(
    t,
    {},
    { 'blocks/words.ts': "defineDefinition('modifier', 'blindly', () => true);\n" },
  );
  const env = await run('parse', line);
  assert.ok(env.ok, JSON.stringify(env.err));
  // The plan keeps the word: the one that runs compares by it.
  assert.match(JSON.stringify(env.items), /"compare":"blindly"/);
  const other = await run('parse', 'ensure the "Case 7" Row is archived');
  assert.match(String(other.err?.msg), /`archived` has no meaning for a Row/);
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
