// What the tests of one run hand each other through files (what is saved to the run, a step kept with
// `reuse: 'run'`) in real runs: it lasts that run, whatever config and reporter it has, and is gone with it,
// also where another run goes on beside it or inside it.
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as later } from 'node:timers/promises';
import { detectBrowsers } from '../config/index.ts';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';

const SECRET = /heron-41/g;

// Each test says by its title what it is run for; `log.txt` counts what a kept step ran.
const SPEC = `import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { data, flow, pb, resolve, test } from 'playblocks';
const later = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (file) => { while (!existsSync(file)) await later(50); };
test.describe.configure({ mode: 'parallel' });
flow('Sign in', async () => { appendFileSync('log.txt', 'ran '); await pb('save "Ada" as "who"'); });

test('one', async () => {
  await pb('ensure "{{run: carried}}" is not saved');
  data.set('plain', ['heron', '41'].join('-'));
  await pb('save "5" to the run as "carried", then save "{{plain}}" kept secret to the run as "pin"');
  await pb('run "Sign in" as "in"', { reuse: 'run' });
});
test('two, in another worker', async () => {
  await pb('wait for "{{run: pin}}", then ensure "{{run: carried}}" is "5"', { timeout: 15_000 });
  await pb('run "Sign in" as "in"', { reuse: 'run' });
  expect(resolve('{{in.who}}')).toBe('Ada');
});
test('held', async () => {
  data.set('plain', ['heron', '41'].join('-'));
  await pb('save "{{plain}}" kept secret to the run as "pin", then save "1" to the run as "mine"');
  writeFileSync('held.txt', '');
  await until('go.txt');
  await pb('ensure "{{run: mine}}" is "1"');
});
test('outer', async () => {
  await pb('save "1" to the run as "mine"');
  await pb('run test "run.spec.ts > inner"');
  await pb('ensure "{{run: mine}}" is "1", and "{{run: theirs}}" is not saved');
});
test('begun', async () => pb('ensure "{{run: carried}}" is "by the setup"'));
test('inner', async () => {
  await pb('ensure "{{run: mine}}" is not saved, then save "2" to the run as "theirs"');
});
`;

/** Who reports a run, and by what config; `ends`: PlayBlocks is told when it is over. */
const WAYS: [name: string, args: string[], ends?: boolean][] = [
  ['by its own reporter', []],
  ['by another reporter', ['--reporter=line']],
  ['with a config of Playwright alone', ['-c', 'plain.config.ts'], false],
  ["with a config of Playwright's that names its reporter", ['-c', 'reporter.config.ts']],
  ['with a config in a folder of its own', ['-c', 'sub/playwright.config.ts']],
];

const project = (t: Parameters<typeof freshProject>[0]): string => {
  const plain = (more: object) =>
    `export default ${JSON.stringify({ use: { channel: detectBrowsers()[0]?.channel }, ...more })};\n`;
  const own = (more: object) =>
    `import { defineConfig } from 'playblocks';\nexport default defineConfig(${JSON.stringify(more)});\n`;
  return freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': own({}),
    'setup.config.ts': own({ globalSetup: './setup.ts' }),
    'sub/playwright.config.ts': own({ testDir: '..' }),
    'plain.config.ts': plain({}),
    'reporter.config.ts': plain({ reporter: 'playblocks/reporter' }),
    'setup.ts':
      'import { pb } from \'playblocks\';\nexport default () => pb(\'save "by the setup" to the run as "carried"\');\n',
    'run.spec.ts': SPEC,
  });
};

/** Start a run of the tests of these titles, as a person does. */
function start(dir: string, titles: string, args: string[]): { child: ChildProcess; over: Promise<string> } {
  const child = spawn(
    process.execPath,
    [join(dir, 'node_modules/@playwright/test/cli.js'), 'test', 'run.spec.ts', '-g', titles, ...args],
    { cwd: dir, env: { ...process.env, FORCE_COLOR: '0' } },
  );
  let said = '';
  for (const s of [child.stdout, child.stderr]) s!.on('data', (d) => (said += d));
  const over = new Promise<string>((ok) =>
    child.on('close', (code) =>
      ok(code ? `${code}: ${said.match(/^.*(?:Error|at step).*$/gm)?.join('\n')}` : ''),
    ),
  );
  return { child, over };
}
const run = (dir: string, titles: string, args: string[]): Promise<string> => start(dir, titles, args).over;
const secretsIn = (dir: string): string[] =>
  standsIn(
    filesLeft(dir).filter(([f]) => !f.startsWith('node_modules')),
    SECRET,
  );
async function until(file: string): Promise<void> {
  for (const end = Date.now() + 30_000; !existsSync(file); await later(50))
    assert.ok(Date.now() < end, `${file} came`);
}

/** The folders of runs that share something, or did and were not cleared. */
const stores = (dir: string): string[] =>
  (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.run-store[\\/][^\\/]+$/.test(f));

for (const [name, args, ends = true] of WAYS)
  test(`it lasts one run, ${name}`, { timeout: 180_000 }, async (t) => {
    const dir = project(t);
    for (const n of [1, 2]) assert.equal(await run(dir, 'one|two', [...args, '--workers=2']), '', `run ${n}`);
    assert.equal(readFileSync(join(dir, 'log.txt'), 'utf8'), 'ran ran ', 'kept for one run');
    // One that is killed leaves what it saved, which goes as the next begins.
    const killed = start(dir, 'held', args);
    await until(join(dir, 'held.txt'));
    const [left, ...more] = stores(dir);
    assert.deepEqual(more, [], 'the runs before it left nothing by now');
    assert.ok(secretsIn(dir).length, 'it is held in the run');
    killed.child.kill('SIGKILL');
    await killed.over;
    writeFileSync(join(dir, 'go.txt'), '');
    assert.equal(await run(dir, 'one', args), '', 'after one that was killed');
    assert.ok(!stores(dir).includes(left), left);
    // Nobody tells of the end of a run that Playwright's own config started: the next one clears after it.
    assert.equal(stores(dir).length, ends ? 0 : 1);
    if (ends) assert.deepEqual(secretsIn(dir), []);
  });

test('a run beside another, and one inside it, share nothing with it', { timeout: 180_000 }, async (t) => {
  const dir = project(t);
  const held = start(dir, 'held', []);
  await until(join(dir, 'held.txt'));
  for (const [, args] of WAYS.slice(0, 3)) assert.equal(await run(dir, 'one', args), '');
  writeFileSync(join(dir, 'go.txt'), '');
  assert.equal(await held.over, '');
  assert.equal(await run(dir, 'outer', []), '');
});

test("what a setup of the project's own saves to the run is there", { timeout: 60_000 }, async (t) => {
  const dir = project(t);
  for (const args of [[], ['--reporter=line']])
    assert.equal(await run(dir, 'begun', ['-c', 'setup.config.ts', ...args]), '');
});
