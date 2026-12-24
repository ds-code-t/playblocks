// The setting `comparison` names the adverb of every comparison whose line writes none: a check of a value, of
// a thing of the page and of what `it` is, and what tells one thing from another, hold by the setting exactly
// where they hold with the adverb written; and both mean what a type, a profile or code says they mean.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { data, resetTree, withScope } from '../data/index.ts';
import type { Driver } from '../driver/index.ts';
import { defineMeaning, modifierNames, resetDefinitionsFrom } from '../lexicon/index.ts';
import { profile } from '../settings/index.ts';
import { ensureProfile } from './profiles.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

const PAGE = {
  v: 1,
  kind: 'browser',
  viewport: { width: 400, height: 300 },
  html: `<body data-pb-box="0,0,400,300"><h1 data-pb-box="10,10,200,30">Order DONE</h1>
    <label for="c" data-pb-box="10,50,60,20">Code</label><input id="c" value="AB  12" data-pb-box="80,50,100,20">
    <button data-pb-box="10,90,80,30">Coffee</button><button data-pb-box="110,90,80,30">Menu</button>
    <label data-pb-box="10,130,200,20"><input type="checkbox" checked data-pb-box="10,130,15,15">Remember me</label>
    <div data-pb-box="10,160,300,20"><span data-pb-box="10,160,60,20">Ada B</span><button data-pb-box="100,160,60,20">Open</button></div>
    <div data-pb-box="10,190,300,20"><span data-pb-box="10,190,60,20">Di C</span><button data-pb-box="100,190,60,20">Open</button></div></body>`,
};
const on = (page: object) =>
  ({
    kind: 'browser',
    snapshot: async () => page,
    reveal: async () => {},
    act: async () => {},
  }) as unknown as Driver;
const browser = on(PAGE);

/** Whether a line holds; what fails in another way than a check does fails the test. */
const holds = (line: string, driver = browser): Promise<boolean> =>
  runOnDriver(driverHost(driver, process.cwd()), line, { timeout: 0 }).then(
    () => true,
    (e: { code?: string }) => {
      const codes = ['E_ASSERT', 'E_TIMEOUT', 'E_INPUT', 'E_NOT_FOUND'];
      assert.ok(codes.includes(e.code ?? ''), `${line}: ${e}`);
      return false;
    },
  );

// `@` stands where a line writes its adverb.
const LINES = [
  'ensure "{{code}}" is @"AB 12"',
  'ensure "{{code}}" is not @"ab 12"',
  'ensure "{{code}}" is @"x" or "AB 12"',
  'ensure "{{code}}" @contains "b 1"',
  'ensure "{{n}}" is @"5.0"',
  'ensure the Heading is @"order done"',
  'ensure the Heading @contains "order"',
  'ensure the "Code" Textbox is @"AB 12"',
  'ensure the "Code" Textbox @contains "b 1"',
  'ensure every Button @contains "E"',
  'get the "Code" Textbox text, then ensure it is @"AB 12"',
  'if the Heading is @"order done", ensure "a" is "b"',
  'ensure the Heading that @contains "order" exists',
  'ensure the Heading that @starts with "order" is visible',
  'ensure no Button that @contains "MEN" exists',
  'ensure exactly 1 Button that @ends with "NU" exists',
  'ensure the 1st Button after the Textbox that @contains "ab 1" exists',
  'ensure the Textbox whose name @contains "cod" exists',
  // A row the page marks with nothing: the line of its list that says the words.
  'ensure the "Open" Button in the Row that @contains "ada b" exists',
  'ensure the Button whose name is @"menu" exists',
  'ensure the Heading whose name @contains /order/ exists',
  'ensure the Heading @contains /order/',
  'ensure any Text that @contains "order" exists',
];

/** What each line answers, written so. */
async function answers(write: (line: string) => string): Promise<string[]> {
  const out: string[] = [];
  for (const line of LINES) out.push(`${line}: ${await holds(write(line))}`);
  return out;
}

test('a check that names no adverb is made by the one the setting names, whatever it asks', async () => {
  await withScope('test', 'comparison', async () => {
    profile({ conditionLook: 0 });
    data.step.set('code', 'AB  12');
    data.step.set('n', '5');
    const plain = (line: string) => line.replace('@', '');
    const usual = await answers(plain);
    const changed = new Set<string>();
    for (const adverb of modifierNames()) {
      const set = await withScope('step', 'a block', () => {
        profile({ comparison: adverb });
        return answers(plain);
      });
      assert.deepEqual(set, await answers((line) => line.replace('@', `${adverb} `)), adverb);
      for (const [i, line] of LINES.entries()) if (set[i] !== usual[i]) changed.add(line);
    }
    assert.deepEqual([...changed].sort(), [...LINES].sort(), 'an adverb changes the answer of each line');
  });
});

test('an adverb of a named profile compares by what that profile says, written and named by the setting', async (t) => {
  const dir = tempDir(t, 'pb-comparison-');
  const blindly = { appliesTo: { comparison: '' }, meaning: { like: 'loosely' } };
  defineIn(dir, 'adverb', 'blindly', blindly, 'Shop');
  const was = process.cwd();
  process.chdir(dir);
  resetTree();
  t.after(() => {
    process.chdir(was);
    resetTree();
    ensureProfile('');
  });
  await withScope('test', 'Shop', async () => {
    profile('Shop');
    for (const line of [
      'ensure "Ada" is @"ada"',
      'ensure the Heading is @"order done"',
      'ensure the Heading that @contains "order" exists',
      'ensure the Heading whose name is @"order done" exists',
      'ensure the Heading whose name @contains /order/ exists',
    ]) {
      assert.equal(await holds(line.replace('@', '')), false, line);
      assert.equal(await holds(line.replace('@', 'blindly ')), true, line);
      await withScope('step', 'a block', async () => {
        profile({ comparison: 'blindly' });
        assert.equal(await holds(line.replace('@', '')), true, line);
      });
    }
  });
});

/** Whether each of the lines holds, with a word put for `@`. */
const each = async (lines: string[], word: string) => {
  const out: string[] = [];
  for (const line of lines) if (await holds(line.replace('@', word))) out.push(line);
  return out;
};

test('a check and a filter of a thing compare by what its type says the word means', async (t) => {
  defineMeaning('coupling:contains', { like: 'starts with', type: 'Heading' }, { from: 'a test' });
  t.after(() => resetDefinitionsFrom('a test'));
  const lines = [
    'ensure the Heading contains "@"',
    'ensure the Heading tidily contains "@"',
    'ensure any Heading contains "@"',
    'ensure the Heading that contains "@" exists',
    'ensure the Heading containing "@" exists',
    'ensure the Heading that tidily contains "@" exists',
    'ensure the Heading whose name contains "@" exists',
    'ensure the Heading whose name contains /@/ exists',
    'get the Heading, then ensure it contains "@"',
    'get the Heading, then ensure it tidily contains "@"',
  ];
  assert.deepEqual(await each(lines, 'Order'), lines);
  assert.deepEqual(await each(lines, 'DONE'), []);
  assert.equal(await holds('ensure "Order DONE" contains "DONE"'), true);
  assert.equal(await holds('ensure the Button containing "nu" exists'), true);
  defineMeaning('coupling:is', { like: 'ends with', type: 'Heading' }, { from: 'a test' });
  const is = ['ensure the Heading is "@"', 'ensure the Heading whose name is "@" exists'];
  assert.deepEqual(await each(is, 'DONE'), is);
  assert.deepEqual(await each(is, 'Order'), []);
});

test('a filter compares by an adverb that is code, and by a word whose meaning is code', async (t) => {
  t.after(() => resetDefinitionsFrom('a test'));
  const vowels = (s: string) => s.replace(/[aeiou]/gi, '');
  const compare = (have: string, want: string, _word: string, plain: (h: string, w: string) => boolean) =>
    plain(vowels(have), vowels(want));
  defineMeaning('modifier:vowelless', { compare }, { from: 'a test' });
  await withScope('test', 'by code', async () => {
    profile({ conditionLook: 0, comparison: 'vowelless' });
    assert.equal(await holds('ensure the Button starting with "Cff" exists'), true);
    assert.equal(await holds('ensure the Button containing "C-ff" exists'), false);
    assert.equal(await holds('ensure no Button containing "Mn" exists'), false);
    assert.equal(await holds('ensure the "Cff" Button exists'), false, 'a name is no comparison');
  });
  defineMeaning(
    'coupling:contains',
    { compare: (have: unknown, want: unknown) => vowels(String(have)).endsWith(String(want)) },
    { from: 'a test' },
  );
  assert.equal(await holds('ensure the Button containing "ff" exists'), true);
  assert.equal(await holds('ensure the Button containing "C" exists'), false);
});

test('a filter reads the same words with its adverb written and without', async () => {
  for (const line of ['exists', 'is visible', 'is checked'])
    assert.equal(await holds(`ensure the Checkbox that loosely contains "remember" ${line}`), true, line);
  assert.equal(await holds('ensure no Checkbox that loosely contains "remember" exists'), false);
});

test('a name, and a pattern in front of a type, are no comparison: the setting leaves them as they are', async () => {
  await withScope('test', 'names', async () => {
    profile({ conditionLook: 0, comparison: 'loosely' });
    const lines = ['ensure the "@" Button exists', 'ensure the /@/ Button exists'];
    assert.deepEqual(await each(lines, 'Menu'), lines);
    assert.deepEqual(await each(lines, 'menu'), []);
  });
});

test('a pattern after `whose name` is held against what a thing is called as a check holds one against its words', async () => {
  await withScope('test', 'patterns', async () => {
    profile({ conditionLook: 0 });
    data.step.set('re', /ORDER/i);
    const words = ['contains', 'starts with', 'ends with', 'is'];
    const patterns = ['/order/', '/ORDER/i', '/D.*e/', '/order done/i', '/Order  DONE/', '{{re}}'];
    for (const adverb of ['', ...modifierNames().map((m) => `${m} `)])
      for (const word of words)
        for (const pattern of patterns) {
          const claim = word === 'is' ? `is ${adverb}${pattern}` : `${adverb}${word} ${pattern}`;
          const said = await holds(`ensure the Heading ${claim}`);
          assert.equal(await holds(`ensure the Heading whose name ${claim} exists`), said, claim);
        }
    // In front of a type it names a part of the name, with its flags.
    for (const [line, is] of [
      ['ensure the /menu/i Button exists', true],
      ['ensure the /menu/ Button exists', false],
    ] as const)
      assert.equal(await holds(line), is, line);
    // A line that a name breaks is a space there.
    data.step.set('broken', 'Order\n  DONE');
    assert.equal(await holds('ensure the "{{broken}}" Heading exists'), true);
  });
});

test('a thing whose name is empty is one that is called nothing', async () => {
  const nameless = on({
    ...PAGE,
    html: `<body data-pb-box="0,0,400,300"><h1 data-pb-box="10,10,200,30">Order</h1>
      <button data-pb-box="10,90,80,30">Coffee</button><button data-pb-box="110,90,80,30"></button></body>`,
  });
  await withScope('test', 'no name', async () => {
    data.step.set('none', '');
    for (const line of [
      'ensure exactly 1 Button whose name is "" exists',
      'ensure exactly 1 Button whose name is "{{none}}" exists',
      'ensure exactly 1 Button whose name is not "" exists',
      'ensure exactly 2 Buttons whose name contains "" exist',
      'ensure no Heading whose name is "" exists',
    ])
      assert.equal(await holds(line, nameless), true, line);
  });
});
