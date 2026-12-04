// Operations the coverage map (Phase 62) found with no test calling them by name. Each is called
// the way an agent calls it (the CLI), on a small project, and its answer checked.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from './index.ts';
import type { Envelope } from '../registry/index.ts';

function cliIn(cwd: string) {
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const ok = async (...argv: string[]) => {
    const e = await cli(...argv);
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return (e.items ?? []) as unknown[];
  };
  return { cli, ok };
}

const PROJECT = {
  'package.json': '{ "type": "module" }\n',
  'playwright.config.ts':
    "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
  'a.spec.ts':
    "import { test, expect, pb } from 'playblocks';\ntest('a', async () => { await pb('log \"one\"', { name: 'First' }); expect(1).toBe(2); });\n",
  'data/suites/quick.yaml': 'tests: [a]\n',
};

test('sandbox ops: create, write, read, delete, diff, list, run, promote, drop, clean', async (t) => {
  const dir = freshProject(t, PROJECT);
  const { cli, ok } = cliIn(dir);
  await ok('sandbox', 'create', 'fix', '--owner', 'agent');
  await ok(
    'sandbox',
    'write',
    'fix',
    'a.spec.ts',
    '--text',
    "import { test, expect } from 'playblocks';\ntest('a', () => { expect(1).toBe(1); });\n",
  );
  await ok('sandbox', 'write', 'fix', 'notes.txt', '--text', 'x');
  const read = (await ok('sandbox', 'read', 'fix', 'a.spec.ts'))[0] as { text: string };
  assert.match(read.text, /toBe\(1\)/);
  await ok('sandbox', 'delete', 'fix', 'notes.txt');
  const diff = (await ok('sandbox', 'diff', 'fix')) as { path: string; change: string }[];
  assert.deepEqual(
    diff.map((d) => `${d.change} ${d.path}`),
    ['update a.spec.ts'],
  );
  const list = (await ok('sandbox', 'list')) as { name: string }[];
  assert.deepEqual(
    list.map((s) => s.name),
    ['fix'],
  );
  // The documented form: the spec files after the name (round 8, R8-17).
  const run = (await ok('sandbox.run', 'fix', 'a.spec.ts'))[0] as { passed: number };
  assert.equal(run.passed, 1);
  // The form with no files runs the whole sandbox (kept alongside, round 9 test-change note).
  const whole = (await ok('sandbox', 'run', 'fix'))[0] as { passed: number };
  assert.equal(whole.passed, 1);
  // The name as a flag keeps the file word (R9-10): a file that is not there says so.
  const flagged = (await ok('sandbox', 'run', '--name', 'fix', 'a.spec.ts'))[0] as { passed: number };
  assert.equal(flagged.passed, 1);
  const missingFile = await cli('sandbox', 'run', '--name', 'fix', 'nothing-here.spec.ts');
  assert.equal(missingFile.ok, false, 'the file word is used, not dropped');
  assert.equal(missingFile.err?.code, 'E_CONFIG', JSON.stringify(missingFile.err));
  // The project is untouched until the change is promoted.
  assert.match(readFileSync(join(dir, 'a.spec.ts'), 'utf8'), /toBe\(2\)/);
  await ok('sandbox', 'promote', 'fix');
  assert.match(readFileSync(join(dir, 'a.spec.ts'), 'utf8'), /toBe\(1\)/);
  await ok('sandbox', 'create', 'old', '--ttl', '0');
  await ok('sandbox', 'clean');
  await ok('sandbox', 'drop', 'fix');
  assert.equal(((await ok('sandbox', 'list')) as unknown[]).length, 0);
  assert.equal((await cli('sandbox', 'read', 'gone', 'a.spec.ts')).ok, false);
});

test('records, dashboard, suites, the guide and the query tools by name', async (t) => {
  const dir = freshProject(t, PROJECT);
  const { ok } = cliIn(dir);
  await ok('test').catch(() => {}); // the one test fails: a record to read
  const launches = (await ok('records', 'launches')) as { id: string }[];
  assert.equal(launches.length, 1);
  const built = (await ok('dashboard', 'build', '--out', 'dash'))[0] as { out: string };
  assert.equal(built.out, 'dash');
  assert.ok(existsSync(join(dir, 'dash', 'index.html')));
  const steps = (await ok('dashboard', 'steps', '--name', 'First')) as unknown[];
  assert.ok(Array.isArray(steps));
  const suite = (await ok('suite', 'show', 'quick'))[0] as { grep: string };
  assert.ok(typeof suite.grep === 'string');
  const first = (await ok('agents', 'guide'))[0];
  assert.match(JSON.stringify(first), /PlayBlocks/);
  const chapter = (await ok('agents', 'guide', 'writing'))[0];
  assert.match(JSON.stringify(chapter), /in the \\"Calculator\\" App/);
  const catalog = (await ok('guide', 'catalog')) as unknown[];
  assert.ok(catalog.length > 0);
  const cats = (await ok('describe', 'categories')) as unknown[];
  assert.ok(cats.length > 10);
  const tree = (await ok('select', 'parse', 'role=button AND NOT text=Nope'))[0];
  const back = (
    await ok('select', 'format', '--tree', JSON.stringify((tree as { tree?: unknown }).tree ?? tree))
  )[0];
  assert.match(String(back), /role=button AND NOT text=Nope/);
});

test('session tools: vitals and a screen picture of a browser session', async (t) => {
  const server = createServer((_q, r) =>
    r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>V</title><h1>Vitals</h1>'),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, PROJECT);
  const { cli, ok } = cliIn(dir);
  try {
    await ok('session', 'start', url);
    const v = (await ok('vitals'))[0] as Record<string, unknown>;
    assert.ok(v && typeof v === 'object', JSON.stringify(v));
    const shot = (await ok('capture', 'screen', 'home'))[0] as { file: string };
    assert.ok(existsSync(join(dir, shot.file)) || existsSync(shot.file), JSON.stringify(shot));
  } finally {
    await ok('session', 'stop', '--all');
    // The host the CLI started for the session goes too (round 8, R8-8).
    await cli('host', 'stop');
  }
});
