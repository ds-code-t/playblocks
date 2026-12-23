// The setting `comparison` names the adverb of every check whose line writes none: a check of a value, of a
// thing of the page and of what `it` is holds by the setting exactly where it holds with the adverb written.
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
    <button data-pb-box="10,90,80,30">Coffee</button><button data-pb-box="110,90,80,30">Menu</button></body>`,
};
const browser = {
  kind: 'browser',
  snapshot: async () => PAGE,
  reveal: async () => {},
  act: async () => {},
} as unknown as Driver;

/** Whether a line holds; what fails in another way than a check does fails the test. */
const holds = (line: string): Promise<boolean> =>
  runOnDriver(driverHost(browser, process.cwd()), line, { timeout: 0 }).then(
    () => true,
    (e: { code?: string }) => {
      assert.ok(['E_ASSERT', 'E_TIMEOUT', 'E_INPUT'].includes(e.code ?? ''), `${line}: ${e}`);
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
    for (const line of ['ensure "Ada" is @"ada"', 'ensure the Heading is @"order done"']) {
      assert.equal(await holds(line.replace('@', '')), false, line);
      assert.equal(await holds(line.replace('@', 'blindly ')), true, line);
      await withScope('step', 'a block', async () => {
        profile({ comparison: 'blindly' });
        assert.equal(await holds(line.replace('@', '')), true, line);
      });
    }
  });
});

test('a check of a thing compares by what its type says the word means', async (t) => {
  defineMeaning('coupling:contains', { like: 'starts with', type: 'Heading' }, { from: 'a test' });
  t.after(() => resetDefinitionsFrom('a test'));
  assert.equal(await holds('ensure the Heading contains "Order"'), true);
  assert.equal(await holds('ensure the Heading contains "DONE"'), false);
  assert.equal(await holds('ensure "Order DONE" contains "DONE"'), true);
});
