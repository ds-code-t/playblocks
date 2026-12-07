// The repeatable efficiency trial (batch 4, G103): the demo project runs and each task's answer can
// be found with PlayBlocks' own tools; answers are scored when the trial stops.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

test('efficiency trial: demo runs, answers found with the tools, scored on stop', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
  });
  const cli = (cwd: string, ...argv: string[]): Promise<Envelope> =>
    main(argv, { out: () => {}, cwd, env: {} });
  const ok = async (cwd: string, ...argv: string[]) => {
    const e = await cli(cwd, ...argv);
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return (e.items ?? []) as Record<string, unknown>[];
  };
  await ok(dir, 'trial', 'init');
  const started = (
    await ok(dir, 'trial', 'start', '--agent', 'test', '--script', 'efficiency', '--variant', 'plain')
  )[0]!;
  assert.equal((started.tasks as string[]).length, 4);
  const demo = join(dir, 'trials', 'efficiency-demo');
  const ran = await cli(demo, 'test');
  const text = JSON.stringify(ran);
  // Two tests fail (checkout, search), two pass.
  assert.match(text, /checkout/);
  assert.match(text, /search/);
  // Each answer is in the records: the covering banner in checkout's summary, the brief message
  // (shown for one second) caught as a notable appearance in save's log.
  const all = (d: string): string[] =>
    readdirSync(d).flatMap((f) => {
      const p = join(d, f);
      return statSync(p).isDirectory() ? all(p) : /\.(json|ndjson)$/.test(f) ? [readFileSync(p, 'utf8')] : [];
    });
  const records = all(join(demo, '.playblocks')).join('\n');
  assert.match(records, /Saved for later/, 'the brief message is in the records');
  assert.match(records, /We use cookies|intercepts pointer events/, 'the covering banner is in the records');
  await ok(dir, 'trial', 'answer', 'why-failed', 'a cookie banner covers the Pay button');
  await ok(dir, 'trial', 'answer', 'find-value', '4417');
  await ok(dir, 'trial', 'answer', 'brief-message', 'nothing');
  const last = (await ok(dir, 'trial', 'answer', 'fix-selector', 'click the "Find" Button'))[0]!;
  assert.equal(last.next, 'trial stop');
  await ok(dir, 'trial', 'stop');
  const reportDir = join(dir, String(started.dir));
  const r = JSON.parse(readFileSync(join(reportDir, 'report.json'), 'utf8'));
  assert.equal(r.variant, 'plain');
  assert.deepEqual(
    r.tasks.map((x: { id: string; right: boolean }) => [x.id, x.right]),
    [
      ['why-failed', true],
      ['find-value', true],
      ['brief-message', false],
      ['fix-selector', true],
    ],
  );
});
