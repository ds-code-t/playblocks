// A secret that only a test's last line says is one, after the test printed it, named a step by it, typed it
// and attached it, and one that a test before it had: Playwright's own reports hold none, the one that shards are merged from among them,
// though it is told of each step as the step ends. What that report holds beside is as it was, so the
// shards merge.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const config = (blob: string) => `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter'],
  ['json', { outputFile: 'own.json' }], ['junit', { outputFile: 'junit.xml' }],
  ['html', { open: 'never', outputFolder: 'html' }], ${blob}] });
`;

const SPEC = `import { rmSync, writeFileSync } from 'node:fs';
import { pb, test } from 'playblocks';
const keyOf = (name) => ['Kv7', name, 'qZ9x'].join('-');
// A file under a name with the key in it, which its text says too: Playwright's copy of it alone stays.
const attachFile = async (info, key, name, text) => {
  const path = info.outputPath(name);
  writeFileSync(path, text);
  await info.attach(name + ' of ' + key, { path });
  rmSync(path);
};
test.beforeAll(() => console.log('begun with ' + keyOf('late')));
test('late', async ({ page }, info) => {
  const key = keyOf('late');
  await page.setContent('<label>Note <input id="note"></label>');
  console.log('made ' + key + ' now');
  console.error({ key });
  process.stdout.write(Buffer.from('raw ' + key + ' caf\\u00e9\\n'));
  await test.step('use ' + key, async () => page.fill('#note', key));
  await page.click('text=' + key, { timeout: 200 }).catch(() => {});
  await test.step('not now', async (step) => step.skip(true, 'for want of ' + key));
  await info.attach('about ' + key, { body: 'it is ' + key, contentType: 'text/plain' });
  await info.attach('answer', { body: JSON.stringify({ key }), contentType: 'application/json' });
  await info.attach('picture', { body: await page.screenshot(), contentType: 'image/png' });
  await attachFile(info, key, 'note.txt', 'it says ' + key);
  await attachFile(info, key, 'note.json', JSON.stringify({ says: key }));
  await pb('save "' + key + '" kept secret as "key"');
});
// Known before it begins.
test('again', async ({}, info) => {
  const key = keyOf('late');
  await test.step('not again', async (step) => step.skip(true, 'for want of ' + key));
  await attachFile(info, key, 'more.txt', 'it still says ' + key);
});
test('plain', async () => console.log('nothing to hide'));
`;

/** A test before it that says the key too, where only the report that is put together as the run ends can know. */
const EARLIER = `test('earlier', async ({}, info) => {
  info.annotations.push({ type: 'about', description: 'for ' + keyOf('late') });
  await test.step('ask for ' + keyOf('late'), async () => {
    throw new Error('no ' + keyOf('late'));
  }).catch(() => {});
});
test('refused', async () => {
  test.fail();
  throw new Error('no answer to ' + keyOf('late'));
});
`;

/** What is told of no test: a worker's own end, before any test says what the secret is. */
const WORKER = `import { test as base } from 'playblocks';
const test = base.extend({ hold: [async ({}, use) => {
  await use('');
  throw new Error('no end for ' + ['Kv7', 'late', 'qZ9x'].join('-'));
}, { scope: 'worker', auto: true }] });
test('held', async () => {});
`;

/** What a report merged from the blob says of each test: its steps, what it printed, and what is attached. */
interface Merged {
  suites: {
    specs: {
      title: string;
      tests: {
        results: {
          steps: { title: string }[];
          stdout: { text?: string; buffer?: string }[];
          attachments: { name: string; contentType: string; body?: string; path?: string }[];
        }[];
      }[];
    }[];
  }[];
}

test("a secret known at a test's end is in none of Playwright's reports, and the shards' one merges as it did", async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': config("['blob', { outputDir: 'blob' }]"),
    't.spec.ts': SPEC,
  });
  await runTests(dir, {});
  const files = filesLeft(dir);
  assert.ok(files.some(([p, text]) => p.startsWith('blob/') && text.includes('use ******')));
  assert.deepEqual(standsIn(files, /Kv7-late/g), []);

  const cli = join(dir, 'node_modules', '@playwright', 'test', 'cli.js');
  const merged = JSON.parse(
    execFileSync(process.execPath, [cli, 'merge-reports', '--reporter=json', 'blob'], {
      cwd: dir,
      encoding: 'utf8',
      maxBuffer: 1e9,
    }),
  ) as Merged;
  const { specs } = merged.suites[0];
  const [late, again, plain] = specs.map((s) => s.tests[0].results[0]);
  assert.deepEqual(
    late.steps.map((s) => s.title).filter((s) => s.startsWith('use')),
    ['use ******'],
  );
  const printed = late.stdout.map(({ text, buffer }) => text ?? Buffer.from(buffer!, 'base64').toString());
  assert.ok(printed.includes('made ****** now\n') && printed.includes('raw ****** café\n'), printed.join());
  assert.deepEqual(plain.stdout, [{ text: 'nothing to hide\n' }]);
  const body = (name: string) => Buffer.from(late.attachments.find((a) => a.name === name)!.body!, 'base64');
  // The files stand in what was merged, each as it was but for the key.
  const text = (of: typeof late, name: string) =>
    readFileSync(of.attachments.find((a) => a.name === `${name} of ******`)!.path!, 'utf8');
  assert.equal(text(late, 'note.txt'), 'it says ******');
  assert.equal(text(late, 'note.json'), '{"says":"******"}');
  assert.equal(text(again, 'more.txt'), 'it still says ******');
  assert.equal(body('about ******').toString(), 'it is ******');
  assert.equal(body('answer').toString(), '{"key":"******"}');
  assert.equal(body('picture').subarray(1, 4).toString(), 'PNG');
});

test('nor where the report stands under a name or in a folder that the project or the environment gives', async (t) => {
  const zipsIn = (dir: string) =>
    (existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith('.zip')).map((f) => join(dir, f));
  for (const [blob, env, where] of [
    ["['blob']", {}, 'blob-report'],
    ["['blob', { outputFile: 'out/shard.zip' }]", {}, 'out'],
    ["['blob', { fileName: 'mine.zip' }]", { PLAYWRIGHT_BLOB_OUTPUT_DIR: 'given' }, 'given'],
  ] as const) {
    const dir = freshProject(t, {
      'package.json': '{}',
      'playwright.config.ts': config(blob),
      'a.spec.ts': WORKER,
      't.spec.ts': SPEC.replace("test('late'", `${EARLIER}$&`),
    });
    await assert.rejects(runTests(dir, {}, { ...process.env, ...env }), /no end for/);
    assert.equal(zipsIn(join(dir, where)).length, 1, `${blob}: ${readdirSync(dir)}`);
    assert.ok(readFileSync(zipsIn(join(dir, where))[0]).length > 1000);
    assert.deepEqual(standsIn(filesLeft(join(dir, where)), /Kv7-late/g), [], blob);
  }
});
