// A secret in a file that a test attaches, whatever the file is called: a record of the network, a `.env`, a
// file with no ending, a log in two bytes a letter, cut in a letter or with a zero in it, one in an old
// alphabet, an answer that holds it as a number, a record with a film in it. No report and no
// record of the run holds it, known from the first line or by the last alone, and what is no text is as it was.
// A file of the project's own, attached where it stands, stays as it is: the reports show a copy.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const KEY = 'Zqfhxk-7731-wmvtr';
const CARD = '4929187655283071';
/** One whose letters an old alphabet writes in other bytes. */
const WORD = 'Grüvqz-wölp';

const SPEC = `import { rmSync, writeFileSync } from 'node:fs';
import { data, pb, test } from 'playblocks';
// Put together from its letters, so that no piece of it stands in a file of the project.
const key = ${JSON.stringify([...KEY])}.join('');
const card = ${JSON.stringify([...CARD])}.join('');
const word = ${JSON.stringify([...WORD])}.join('');
const order = '{"key":"' + key + '","card":' + card + ',"n":2}';
for (const known of [true, false])
  test(known ? 'known' : 'late', async ({}, info) => {
    const keep = async () => {
      data.set('raw', { key, card, word });
      await pb('save {{raw.key}} kept secret as "key"');
      await pb('save {{raw.card}} kept secret as "card"');
      await pb('save {{raw.word}} kept secret as "word"');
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
