import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { parseSentence, runPartsOf, runWords, stepEngine } from './index.ts';
import { type RunParts, runText } from './runtext.ts';

const engine = stepEngine();
const words = runWords(engine);
const partsOf = (line: string): RunParts | undefined => runPartsOf(parseSentence(line), engine);

test('the line of every set of parts reads back as those parts, for each verb that runs something', () => {
  assert.deepEqual(Object.keys(words).sort(), ['call', 'run', 'run flow', 'run test']);
  for (const [word, w] of Object.entries(words)) {
    const all = Object.keys(w.options);
    const parts: [keyof RunParts, unknown[]][] = [
      ['map', [undefined, '"{{buyer}}"']],
      [
        'inputs',
        [
          [],
          [{ name: '"size"', value: '"Large"' }],
          [
            { name: '"size"', value: '5' },
            { name: '"buyer"', value: 'the "Ada" Row' },
            { name: '"row"', value: '(the 1st Row in the "Orders" Table)' },
          ],
        ],
      ],
      ['options', [[], ...all.map((o) => [o]), all]],
      ['profile', w.profile ? [undefined, '"admin"'] : [undefined]],
      ['as', [undefined, '"first"']],
    ];
    const every = parts.reduce<Record<string, unknown>[]>(
      (some, [key, values]) =>
        some.flatMap((p) => values.map((v) => (v === undefined ? p : { ...p, [key]: v }))),
      [{ word, name: '"Checkout"' }],
    );
    for (const p of every as unknown as RunParts[])
      assert.deepEqual(partsOf(runText(w, p)), p, runText(w, p));
  }
});

test('a run option that nothing says what it does is no part of a line, and the shipped ones stay', (t) => {
  const dir = tempDir(t, 'pb-runline');
  defineIn(dir, 'run option', 'quietly', {});
  const project = stepEngine(dir);
  assert.ok(project.defs.words.some((w) => w.key === 'quietly'));
  assert.deepEqual(runWords(project), words);
});

test('a line that says more than its parts, or runs nothing by itself, has none', () => {
  for (const line of [
    'User "Bob" runs "Checkout"',
    'run "Checkout", then click the "Save" Button',
    'if {{late}}, run "Checkout"',
    'call "getPrice"',
    'click the "Save" Button',
  ])
    assert.equal(partsOf(line), undefined, line);
  // Two `passing` are one list; the line means the same.
  const two = partsOf('run "Checkout" passing "a" set to 1 passing "b" set to it as "c"');
  assert.deepEqual(two?.inputs, [
    { name: '"a"', value: '1' },
    { name: '"b"', value: 'it' },
  ]);
  assert.equal(runText(words.run, two!), 'run "Checkout" passing "a" set to 1 and "b" set to it as "c"');
  // So does another order of them.
  const other = partsOf('run "Checkout" in the background passing "a" set to 1 passing "{{m}}"');
  assert.equal(
    runText(words.run, other!),
    'run "Checkout" passing "{{m}}" passing "a" set to 1 in the background',
  );
});
