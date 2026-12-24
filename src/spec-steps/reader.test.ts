// The reader of where a file's step sentences are: what it gives for each way a step is written.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stepCallAt, stepCalls } from './index.ts';

const WORDS = { words: [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }] };
const OWN = { words: [{ key: 'parked', kind: 'state', about: 'Set aside.' }] };

test('a step is a call that holds a sentence: run, asked as a claim, or a named step’s check', () => {
  const text = [
    `await pb('click the "Save" Button');`,
    `if (await pb.test('the "Cookie" Button is visible')) await pb('click it');`,
    `await pb('log in', { name: 'login', reuse: 'run', check: 'ensure the "Hello" Heading is visible' });`,
  ].join('\n');
  assert.deepEqual(
    stepCalls(text).map((c) => [c.how, c.line, c.sentence]),
    [
      ['step', 1, 'click the "Save" Button'],
      ['test', 2, 'the "Cookie" Button is visible'],
      ['step', 2, 'click it'],
      ['step', 3, 'log in'],
      ['check', 3, 'ensure the "Hello" Heading is visible'],
    ],
  );
});

test('a call in a comment or inside a string is not a step; quoted code is read when asked for', () => {
  const text = [
    `// await pb('click the "Commented" Button');`,
    `/* await pb('click the "Blocked" Button'); */`,
    "const spec = `test('t', async () => {\n  await pb('click the \"Quoted\" Button');\n});`;",
    `const pattern = /pb\\('x'\\)/;`,
    `await pb('click the "Real" Button');`,
    `const shown = toString('pb(') + valueOf('x');`,
  ].join('\n');
  assert.deepEqual(
    stepCalls(text).map((c) => c.sentence),
    ['click the "Real" Button'],
  );
  assert.deepEqual(
    stepCalls(text, { quoted: true }).map((c) => [c.line, c.sentence, c.quoted ?? false]),
    [
      [4, 'click the "Quoted" Button', true],
      [7, 'click the "Real" Button', false],
    ],
  );
});

test('a sentence is whole when it is written whole, and in pieces around what the test works out', () => {
  const text = [
    'await pb(`click the "Save" Button`);',
    'await pb(`click the "$' + '{name}" Button`);',
    `await pb('go to "' + site + '/cart"');`,
    `await pb('click ' + 'it');`,
    'await pb(sentence);',
    'await pb(sentence, { dynamic: true });',
  ].join('\n');
  assert.deepEqual(
    stepCalls(text).map((c) => [c.sentence, c.pieces, c.dynamic]),
    [
      ['click the "Save" Button', undefined, false],
      [undefined, ['click the "', '" Button'], false],
      [undefined, ['go to "', '/cart"'], false],
      ['click it', undefined, false],
      [undefined, undefined, false],
      [undefined, undefined, true],
    ],
  );
});

test('a call says where it is: its span, its sentence, its options as data and its nested steps', () => {
  const text = [
    `const row = await pb(`,
    `  'for every Row:',`,
    `  { id: 's1', timeout: 300, onFail: handler, profile: { clickPause: 5 } },`,
    `  async ({ item }) => {`,
    `    await pb('click it');`,
    `  },`,
    `);`,
  ].join('\n');
  const [outer, inner] = stepCalls(text);
  assert.equal(
    text.slice(outer.start, outer.end),
    text.slice(text.indexOf('pb('), text.lastIndexOf(')') + 1),
  );
  assert.equal(text.slice(outer.text.start, outer.text.end), `'for every Row:'`);
  assert.equal(outer.args, 3);
  assert.deepEqual(outer.options?.values, { id: 's1', timeout: 300, profile: { clickPause: 5 } });
  assert.equal(text.slice(outer.options!.start, outer.options!.end).startsWith(`{ id: 's1'`), true);
  assert.equal(text.slice(outer.body!.start, outer.body!.end).trim(), `await pb('click it');`);
  // A nested step lies inside the call it is nested in.
  assert.equal(inner.start > outer.start && inner.end < outer.end, true);
  assert.equal(inner.line, 5);
  assert.equal(stepCallAt(text, text.indexOf('pb('))?.sentence, 'for every Row:');
  assert.equal(stepCallAt(text, 0), undefined);
});

test('the scope of a step is the grammar the blocks around it give, outermost first', () => {
  const text = [
    `test('t', async () => {`,
    `  await pb('click the "First" Button');`,
    `  profile(${JSON.stringify({ grammar: WORDS })});`,
    `  await pb('click the "Second" Button');`,
    `  await log('group', async () => {`,
    `    await pb('click the "Third" Button', { profile: ${JSON.stringify({ grammar: OWN })} });`,
    `    if (ready) await pb('click the "Fourth" Button');`,
    `  }, { profile: ${JSON.stringify({ grammar: OWN })} });`,
    `});`,
    `test('u', async () => {`,
    `  await pb('click the "Fifth" Button');`,
    `});`,
  ].join('\n');
  assert.deepEqual(
    stepCalls(text).map((c) => c.grammar),
    [[], [WORDS], [WORDS, OWN, OWN], [WORDS, OWN], []],
  );
});

test('options that an object of the file gives are read as if they stood in the call', () => {
  const text = [
    `const SHOP = { profile: 'Shop', dynamic: true } as const;`,
    `const TWICE = { profile: 'Pega' };`,
    `{ const TWICE = { profile: 'Bank' }; }`,
    `const made = make({ profile: 'Pega' });`,
    `await pb('click it', SHOP);`,
    `await log('group', async () => pb('click it'), SHOP);`,
    `await pb('click it', TWICE);`,
    `await pb('click it', made);`,
    `await pb('click it', imported);`,
  ].join('\n');
  // A name that says two things, or that code makes, is no plain data.
  assert.deepEqual(
    stepCalls(text).map((c) => [c.profile, c.dynamic]),
    [
      ['Shop', true],
      ['Shop', false],
      [undefined, false],
      [undefined, false],
      [undefined, false],
    ],
  );
});

test('a step knows the named profile its file switches on around it', () => {
  const text = [
    `await pb('click the "None" Button');`,
    `test('t', async () => {`,
    `  profile('Pega');`,
    `  await pb('click the "First" Button');`,
    `  await log('claims', async () => {`,
    `    await pb('click the "Second" Button');`,
    `    await pb('click the "Third" Button', { profile: { clickPause: 5 } });`,
    `  }, { profile: 'Pega/Claims' });`,
    `  await pb('click the "Fourth" Button', { profile: 'Shop' });`,
    `  profile({ profile: 'Bank', grammar: {} });`,
    `  await pb('click the "Fifth" Button');`,
    `});`,
    `test.describe('shop', () => {`,
    `  test('u', async () => {`,
    `    await pb('click the "Sixth" Button');`,
    `  });`,
    `  test.beforeEach(async () => {`,
    `    profile('Shop');`,
    `  });`,
    `});`,
    `test('v', async () => {`,
    `  profile(name);`,
    `  await pb('click the "Last" Button');`,
    `});`,
  ].join('\n');
  assert.deepEqual(
    stepCalls(text).map((c) => c.profile),
    [undefined, 'Pega', 'Pega/Claims', 'Pega/Claims', 'Shop', 'Bank', 'Shop', undefined],
  );
});

test('text that is not TypeScript gives no step and says where it stops', () => {
  const stops: { line: number; why: string }[] = [];
  assert.deepEqual(
    stepCalls(`await pb('click it');\nawait pb('click it'`, { unread: (at) => stops.push(at) }),
    [],
  );
  assert.equal(stops.length, 1);
  assert.equal(stops[0].line, 2);
  assert.deepEqual(stepCalls(`await pb('click it'`), []);
});
