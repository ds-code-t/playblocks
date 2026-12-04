// A field trial end to end (Phase 63): the kit, a trial started, every CLI call logged, the agent's
// own words, the report written when it stops, and the dashboard's Trials page data.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

test('a trial: kit, start, calls logged, answers, stop, report, dashboard', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
  });
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (...argv: string[]) => {
    const e = await cli(...argv);
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return (e.items ?? []) as Record<string, unknown>[];
  };
  await ok('trial', 'init');
  assert.match(readFileSync(join(dir, 'trials', 'README.md'), 'utf8'), /Script 1: role-play/);
  assert.ok(existsSync(join(dir, 'trials', 'report.schema.json')));
  // Calls before a trial are not logged.
  await ok('ops');
  const started = (await ok('trial', 'start', '--agent', 'claude', '--script', 'every-tool'))[0];
  assert.equal((await cli('trial', 'start', '--agent', 'again')).err?.code, 'E_STATE');
  await ok('agents', 'guide');
  await ok('parse', 'click the "Save" Button');
  assert.equal((await cli('keys', 'show', 'no.such.key')).ok, false);
  await ok('phrases');
  await ok(
    'trial',
    'report',
    '--answers',
    JSON.stringify({
      cold: true,
      missing: ['which sentence opens a desktop app'],
      wished: [{ tool: 'phrases --verb open', savesSeconds: 15 }],
      score: 4,
      orientation: 2,
    }),
  );
  assert.equal((await cli('trial', 'report', '--answers', '{"cold":"yes"}')).err?.code, 'E_INPUT');
  const stopped = (await ok('trial', 'stop'))[0] as { report: string; calls: number; answered: boolean };
  assert.equal(stopped.answered, true);
  const tdir = join(dir, String(started.dir));
  const calls = readFileSync(join(tdir, 'calls.ndjson'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  // The start call itself, the guide, parse, the failed key, the phrases, the two answers.
  assert.deepEqual(
    calls.map((c: { op: string }) => c.op),
    [
      'trial.start',
      'trial.start',
      'agents.guide',
      'parse',
      'keys.show',
      'phrases',
      'trial.report',
      'trial.report',
    ],
  );
  assert.ok(calls.every((c: { ms: number; bytes: number }) => c.ms >= 0 && c.bytes > 0));
  const report = JSON.parse(readFileSync(join(tdir, 'report.json'), 'utf8'));
  assert.equal(report.version, 1);
  assert.equal(report.trial.cold, true);
  assert.ok(
    report.deadEnds.some(
      (d: { kind: string; call: string }) => d.kind === 'error' && /keys show/.test(d.call),
    ),
  );
  assert.ok(report.tools.some((x: { op: string }) => x.op === 'agents.guide'));
  assert.match(readFileSync(join(dir, stopped.report), 'utf8'), /which sentence opens a desktop app/);
  // After it stops, nothing more is logged.
  await ok('ops');
  assert.equal(readFileSync(join(tdir, 'calls.ndjson'), 'utf8').trim().split('\n').length, calls.length);
  const list = await ok('trial', 'list');
  assert.equal(list.length, 1);
  assert.equal(list[0].score, 4);
  // The dashboard's Trials page.
  await ok('dashboard', 'build', '--out', 'dash');
  const trials = JSON.parse(readFileSync(join(dir, 'dash', 'trials.json'), 'utf8'));
  assert.equal(trials.trials.length, 1);
  assert.equal(trials.trials[0].agent, 'claude');
  assert.ok(existsSync(join(dir, 'dash', trials.trials[0].page)));
});
