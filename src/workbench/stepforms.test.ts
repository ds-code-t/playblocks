// Step forms opened in the Workbench (verify and try before an action, "if able to", "run test", "with"
// parts, "has a value", "as" names and more): a spec using them opens as blocks with no step marked
// unreadable and no stray hint, and saves back byte for byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRegistry } from '../cli/index.ts';
import { invoke, SURFACES } from '../registry/index.ts';
import { compareWords, parseSentence, pathWords, withFailureSlot, writeSentence } from '../steps/index.ts';
import { groupShown } from './ops.ts';
import { emitSpec, parseSpec } from './spec.ts';

const SENTENCES = [
  'verify click the "Save" Button',
  'try click the "Dismiss" Button',
  'try the Toast is hidden',
  'if able to click the "Close" Button then click the "OK" Button',
  'if verified the Dialog is visible then click the "OK" Button',
  'run test "checkout as a guest"',
  'run flow "login"',
  // `with` takes parts; `where` is freed.
  'click the Textbox with a "Name" label',
  'click the Field with an identifier containing "Case"',
  'ensure the "Name" Textbox has a value',
  'ensure the "Notes" Textbox has no value',
  'ensure the Cell duration is less than 2 hours',
  'hover over the "Save" Button as "b", click {{b}}',
  'ensure the Cell contains a number',
  'ensure the Status is "Open"',
];

const SPEC = [
  "import { pb, test } from 'playblocks';",
  '',
  "test('held forms', async () => {",
  ...SENTENCES.map((s) => `  await pb(${JSON.stringify(s)});`),
  '  await pb(\'wait for the "Add" Button as "b":\', async () => {',
  "    await pb('click {{b}}');",
  '  });',
  '});',
  '',
].join('\n');

test('every held form reads and is written back as typed', () => {
  for (const s of SENTENCES) {
    const p = parseSentence(s);
    assert.equal(withFailureSlot(s, writeSentence(p.actions, p.raw, p.actions)), s, s);
  }
});

test('a one-line until-then group is shown in the writer words and saved as typed', () => {
  const sentence =
    'until the Spinner is hidden, or the Step duration is greater than 5 seconds then wait for 1 second';
  const p = parseSentence(sentence);
  assert.deepEqual(groupShown(p.actions), {
    lines: [
      'until the Loading is hidden, or the Step duration is greater than 5 seconds',
      'wait for 1 second',
    ],
    joins: [' then '],
  });
  assert.equal(withFailureSlot(sentence, writeSentence(p.actions, p.raw, p.actions)), sentence);
});

test('the compare and path menus are the adverbs the binder reads, one row per stored value', async () => {
  assert.deepEqual(compareWords(), [
    ['(no adverb) / numerically', 'normal'],
    ['loosely', 'ignore-case'],
    ['literally / precisely', 'exact'],
    ['alphanumerically', 'letters'],
  ]);
  // The path menu is the grammar's path words, each stored as itself.
  const [none, ...paths] = pathWords();
  assert.deepEqual(none, ['(default path)', 'default']);
  assert.ok(paths.length && paths.every(([w, v]) => w === v), JSON.stringify(paths));
  // Every word offered reads in the grammar with the value its row stores.
  for (const [label, value] of compareWords())
    for (const w of label.split(' / ').filter((x) => x !== '(no adverb)')) {
      const p = parseSentence(`ensure "a" ${w} equals "a"`);
      assert.equal(p.actions[0]?.compare ?? 'normal', value === 'normal' ? 'normal' : value, `${w}`);
    }
  // And the writer writes each back as the grammar reads it.
  for (const [w, value] of paths) {
    const line = `${w} hover over the "Save" Button`;
    const p = parseSentence(line);
    assert.equal(p.actions[0]?.path, value, w);
    assert.equal(writeSentence(p.actions), line);
  }
  const reg = await loadRegistry();
  const out = (await invoke(reg, 'phrases.schema', {}, { surface: SURFACES.agent, cwd: process.cwd() })) as {
    items: { compare: [string, string][] }[];
  };
  assert.deepEqual(out.items[0].compare, compareWords());
});

test('a spec with the held forms opens as blocks and saves back byte for byte', () => {
  const m = parseSpec(SPEC);
  assert.equal(emitSpec(m), SPEC);
});
