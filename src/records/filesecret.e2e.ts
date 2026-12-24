// A secret in a file that a test attaches, whatever the file is called: a record of the network, a `.env`, a
// file with no ending, a log in two bytes a letter, cut in a letter or with a zero in it, one in an old
// alphabet, of two bytes a letter too, an answer that holds it as a number, a record with a film in it. No report and no
// record of the run holds it, known from the first line or by the last alone, and what is no text is as it was.
// A file of the project's own, attached where it stands, stays as it is: the reports show a copy. One that a test
// writes into its own output folder and attaches is masked there too, once the test is over.
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject, readTree, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const KEY = 'Zqfhxk-7731-wmvtr';
const CARD = '4929187655283071';
/** One whose letters an old alphabet writes in other bytes. */
const WORD = 'Grüvqz-wölp';
/** One that an old alphabet of Japan writes in two bytes a letter: as a file has it, and an old page's address. */
const DOOR = '合鍵7号';
const DOOR_BYTES = [0x8d, 0x87, 0x8c, 0xae, 0x37, 0x8d, 0x86];
const DOOR_ASKED = '%8D%87%8C%AE7%8D%86';

const SPEC = `import { rmSync, writeFileSync } from 'node:fs';
import { data, pb, test } from 'playblocks';
// Put together from its letters, so that no piece of it stands in a file of the project.
const key = ${JSON.stringify([...KEY])}.join('');
const card = ${JSON.stringify([...CARD])}.join('');
const word = ${JSON.stringify([...WORD])}.join('');
const door = ${JSON.stringify([...DOOR])}.join('');
const order = '{"key":"' + key + '","card":' + card + ',"n":2}';
for (const known of [true, false])
  test(known ? 'known' : 'late', async ({}, info) => {
    const keep = async () => {
      data.set('raw', { key, card, word, door });
      await pb('save {{raw.key}} kept secret as "key"');
      await pb('save {{raw.card}} kept secret as "card"');
      await pb('save {{raw.word}} kept secret as "word"');
      await pb('save {{raw.door}} kept secret as "door"');
    };
    if (known) await keep();
    const attach = async (name, text) => {
      writeFileSync(info.outputPath(name), text);
      await info.attach(name, { path: info.outputPath(name) });
      // Playwright's copy of it alone stays.
      rmSync(info.outputPath(name));
    };
    await attach('shop.har', JSON.stringify({ log: [{ url: 'https://shop.test/?q=' + key, card: Number(card) }] }));
    for (const name of ['shop.env', 'rows.ndjson', 'shop.properties', 'noending', 'shop.sql', 'shop.pem', 'own.ts'])
      await attach(name, name === 'rows.ndjson' ? order + '\\n' + order : 'key=' + key + '\\ncard=' + card);
    await attach('powershell.out', Buffer.from('\\ufeffkey is ' + key, 'utf16le'));
    for (const name of ['crash.log', 'crash.out']) await attach(name, 'key is ' + key + '\\0\\nword is ' + word);
    for (const name of ['cut.log', 'cut.out'])
      await attach(name, Buffer.concat([Buffer.from('word is ' + word + ' '), Buffer.from([0xc3])]));
    for (const name of ['old.txt', 'old.properties'])
      await attach(name, Buffer.from('wört=' + word + '\\nkey=' + key, 'latin1'));
    const bytes = ${JSON.stringify(DOOR_BYTES)};
    for (const name of ['rooms.csv', 'rooms'])
      await attach(name, Buffer.from([...bytes.slice(0, 4), 0x92, 0xa0, 0x3d, ...bytes, 0x0a, ...bytes.slice(0, 2)]));
    await attach('old.har', JSON.stringify({ url: '/find?q=' + ${JSON.stringify([...DOOR_ASKED])}.join('') + '&n=%8D%87' }));
    await attach('loose.json', "{ key: '" + key + "', card: " + card + ' }');
    await attach('order.json', order);
    await attach('film.bin', Buffer.concat([Buffer.from([1, 0, 255]), Buffer.from('as it was')]));
    await info.attach('yaml', { body: 'key: ' + key, contentType: 'application/yaml' });
    await info.attach('left', { body: Buffer.from('\\0key is ' + key), contentType: 'text/plain' });
    await info.attach('answer', { body: order, contentType: 'application/json' });
    info.attachments.push({ name: 'own', path: process.env.OWN, contentType: 'application/octet-stream' });
    data.set('order', JSON.parse(order));
    await pb('log "for {{order.card}}"');
    await pb('save {{order}} as "bought"');
    if (!known) await keep();
  });
`;

/** What Playwright's JSON report says of what a test attached. */
interface Reported {
  suites: {
    specs: { tests: { results: { attachments: { name: string; path?: string }[] }[] }[] }[];
  }[];
}

const config = (keep: string) => `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, preserveOutput: '${keep}', reporter: [['playblocks/reporter'],
  ['json', { outputFile: 'own.json' }], ['html', { open: 'never' }], ['blob', { outputDir: 'blob' }]] });
`;

test('a secret is in no file a test attaches, whatever that is called, nor is one that is a number', async (t) => {
  const dir = freshProject(t, { 'playwright.config.ts': config('always'), 't.spec.ts': SPEC });
  const outside = freshProject(t, { 'mine.env': `key=${KEY}\n` });
  const own = join(outside, 'mine.env');
  await runTests(dir, {}, { ...process.env, OWN: own });
  const files = filesLeft(dir);
  assert.deepEqual(standsIn(files, new RegExp(`Zqfhxk|wmvtr|vqz-w|${CARD}|${[...KEY].join('\0')}`, 'g')), []);
  assert.equal(readFileSync(own, 'utf8'), `key=${KEY}\n`, "a file of the project's own stays as it is");
  // Playwright names its copy by what the file is attached as.
  const kept = (name: string) =>
    files
      .filter(([p]) =>
        new RegExp(`/attachments/\\d+-${name.replace('.', '[-.]')}(?:-[0-9a-f]{40}|$)`).test(p),
      )
      .filter(([p]) => p.startsWith('playblocks-results/'));
  for (const [name, text] of [
    ['shop.har', '{"log":[{"url":"https://shop.test/?q=******","card":"******"}]}'],
    ['shop.env', 'key=******\ncard=******'],
    ['order.json', '{"key":"******","card":"******","n":2}'],
    ['loose.json', "{ key: '******', card: ****** }"],
    ['mine.env', 'key=******\n'],
    ['film.bin', Buffer.from([1, 0, 255]).toString('utf8') + 'as it was'],
    ['crash.log', 'key is ******\0\nword is ******'],
    ['crash.out', 'key is ******\0\nword is ******'],
    ['cut.log', 'word is ****** \ufffd'],
    ['cut.out', 'word is ****** \ufffd'],
    ['old.txt', 'w\ufffdrt=******\nkey=******'],
    ['old.properties', 'w\ufffdrt=******\nkey=******'],
    ['rooms.csv', `${'\ufffd'.repeat(6)}=******\n\ufffd\ufffd`],
    ['rooms', `${'\ufffd'.repeat(6)}=******\n\ufffd\ufffd`],
    ['old.har', '{"url":"/find?q=******&n=%8D%87"}'],
  ] as const)
    assert.deepEqual(
      kept(name).map(([, said]) => said),
      [text, text],
      name,
    );
  assert.equal(kept('powershell.out')[0][1].replaceAll('\0', '').slice(-13), 'key is ******');
  // The reports show the copy of the project's own file.
  assert.ok(!files.some(([p]) => p.includes('/attached/')), 'what stood in for it is gone');
  const told = JSON.parse(files.find(([p]) => p === 'own.json')![1]) as Reported;
  for (const { tests } of told.suites[0].specs) {
    const { path } = tests[0].results[0].attachments.find((a) => a.name === 'own')!;
    assert.equal(readFileSync(path!, 'utf8'), 'key=******\n');
  }
  // A record's own numbers stay numbers.
  const records = files.filter(([p]) => p.endsWith('record.json')).map(([, text]) => JSON.parse(text));
  assert.deepEqual(
    records.map((r) => typeof r.ms),
    ['number', 'number'],
  );
});

test('nor is one in the name of an attached file that Playwright did not keep', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': config('never'),
    't.spec.ts': `import { writeFileSync } from 'node:fs';
import { data, pb, test } from 'playblocks';
const key = ${JSON.stringify([...KEY])}.join('');
test('late', async ({}, info) => {
  writeFileSync(info.outputPath('a.txt'), 'plain');
  await info.attach('text of ' + key, { path: info.outputPath('a.txt') });
  data.set('raw', key);
  await pb('save {{raw}} kept secret as "key"');
});
`,
  });
  await runTests(dir, {});
  const files = filesLeft(dir);
  assert.deepEqual(standsIn(files, /Zqfhxk|wmvtr/g), []);
  assert.match(files.find(([p]) => p === 'own.json')![1], /attachments\/text-of--[0-9a-f]{40}\.txt/);
});

test('a file that a test wrote into its own folder and attached is masked there, and none that a link leads to', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': config('always'),
    't.spec.ts': `import { appendFileSync, chmodSync, linkSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { data, expect, pb, test } from 'playblocks';
// One of each test's own, which stands nowhere else: the last is told only when its test is over.
const keyOf = (when) => ${JSON.stringify([...KEY])}.join('') + when.length;
const keep = async (key) => {
  data.set('raw', key);
  await pb('save {{raw}} kept secret as "key"');
};
for (const when of ['known', 'late', 'told later'])
  test(when, async ({}, info) => {
    const key = keyOf(when);
    const own = (name) => join(process.env.OWN, when, name);
    if (when === 'known') await keep(key);
    const write = (name) => {
      const file = info.outputPath(name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, name + ' key=' + key);
      return file;
    };
    await info.attach('top', { path: write('top.env') });
    await info.attach('deep', { path: write('logs/deep.log') });
    const locked = write('logs/locked.log');
    chmodSync(locked, 0o444);
    await info.attach('locked', { path: locked });
    await info.attach('bytes', { body: readFileSync(write('logs/bytes.har')), contentType: 'application/json' });
    const moved = write('moved.log');
    await info.attach('moved', { path: moved });
    renameSync(moved, info.outputPath('logs/moved.log'));
    // What a test writes on after it attached a file is in no copy.
    const [grown, near] = ['grown.log', 'near.log'].map(write);
    await info.attach('grown', { path: grown });
    await info.attach('near', { path: relative('', near) });
    for (const file of [grown, near]) appendFileSync(file, '\\nand ' + key);
    // Windows lets no plain user link a file but so.
    (process.platform === 'win32' ? linkSync : symlinkSync)(own('linked.txt'), info.outputPath('linked.txt'));
    linkSync(own('hard.txt'), info.outputPath('hard.txt'));
    for (const name of ['linked.txt', 'hard.txt']) await info.attach(name, { path: info.outputPath(name) });
    symlinkSync(own('folder'), info.outputPath('folder'), 'junction');
    const read = readFileSync(info.outputPath('logs/bytes.har'), 'utf8');
    if (read !== 'logs/bytes.har key=' + key) throw new Error('masked while its test may read it');
    if (when === 'late') await keep(key);
  });
test('a text alone', async ({}, info) => {
  const [file, key] = [info.outputPath('only.har'), keyOf('a text alone')];
  writeFileSync(file, 'key=' + key);
  await info.attach('only', { body: readFileSync(file, 'utf8') });
  await keep(key);
});
test('tells', async ({}, info) => {
  // Those of a test that is over are masked by now, or in a moment.
  for (const file of ['t-known/logs/bytes.har', 't-late/logs/deep.log', 't-a-text-alone/only.har'])
    await expect.poll(() => readFileSync(join(info.project.outputDir, file), 'utf8')).not.toContain(keyOf('').slice(0, 5));
  await keep(keyOf('told later'));
});
`,
  });
  const tests = ['known', 'late', 'told later'];
  const theirs = Object.fromEntries(
    tests.flatMap((name) =>
      ['linked.txt', 'hard.txt', 'folder/theirs.txt'].map((f) => [
        `${name}/${f}`,
        `key=${KEY}${name.length}`,
      ]),
    ),
  );
  const outside = freshProject(t, theirs);
  await runTests(dir, {}, { ...process.env, OWN: outside });
  assert.deepEqual(readTree(outside), theirs, "the project's own files stay as they are");
  for (const name of tests) {
    const own = join(dir, 'test-results', `t-${name.replace(' ', '-')}`);
    rmSync(join(own, 'folder'));
    const said = (file: string) => readFileSync(join(own, file), 'utf8');
    for (const file of ['top.env', 'logs/deep.log', 'logs/locked.log', 'logs/bytes.har'])
      assert.equal(said(file), `${file} key=******`, name);
    assert.equal(said('logs/moved.log'), 'moved.log key=******', name);
    for (const file of ['linked.txt', 'hard.txt']) assert.equal(said(file), 'key=******', `${name}: ${file}`);
    for (const file of ['grown.log', 'near.log'])
      assert.equal(said(file), `${file} key=******\nand ******`, name);
  }
  assert.deepEqual(standsIn(filesLeft(dir), /Zqfhxk|wmvtr/g), []);
});

test('a record of the network with a film in it is masked too, and its test is recorded', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': config('always'),
    't.spec.ts': `import { rmSync, writeFileSync } from 'node:fs';
import { data, pb, test } from 'playblocks';
const key = ${JSON.stringify([...KEY])}.join('');
test('film', async ({}, info) => {
  data.set('raw', key);
  await pb('save {{raw}} kept secret as "key"');
  const file = info.outputPath('film.har');
  // Of more letters than the engine can go back over.
  writeFileSync(file, JSON.stringify({ film: 'A'.repeat(20_000_000), url: '/?q=' + key }));
  await info.attach('film.har', { path: file });
  rmSync(file);
});
`,
  });
  await runTests(dir, {});
  const files = filesLeft(dir);
  assert.deepEqual(standsIn(files, /Zqfhxk|wmvtr/g), []);
  assert.equal(files.filter(([p]) => p.endsWith('record.json')).length, 1);
  const kept = files.filter(([p]) => /^playblocks-results\/.*film-har/.test(p));
  assert.deepEqual(
    kept.map(([, text]) => text.slice(-24)),
    ['AAA","url":"/?q=******"}'],
  );
});
