// Every Playwright call in the log (batch 4, G98), plain code included, with its source line; with
// the project's trace on, each call's waiting log too (a passing click that waited says why).
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

// The button stays hidden for 2 seconds. A short delay is already over before Playwright's
// actionability check starts, when this file runs beside other browser tests, so the trace never
// records that the click waited. The assertion still requires that "not visible" line.
const SPEC = `import { test } from 'playblocks';
test('plain calls', async ({ page }) => {
  await page.setContent('<button style="display:none" id="b">Go</button><script>setTimeout(() => (document.getElementById("b").style.display = "block"), 2000)</script>');
  await page.click('#b');
});
`;

test('plain Playwright calls are logged, with the waiting log from the trace', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, use: { trace: 'on' } });\n",
    'p.spec.ts': SPEC,
  });
  await runTests(dir, {});
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
  const rd = join(
    res,
    launch,
    readdirSync(join(res, launch)).find((d) => existsSync(join(res, launch, d, 'record.json')))!,
  );
  const log = readFileSync(join(rd, 'log.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  const click = log.find((e) => e.k === 'pw' && /^Click/.test(e.msg));
  const rec = JSON.parse(readFileSync(join(rd, 'record.json'), 'utf8'));
  assert.ok(
    click,
    JSON.stringify({
      log: log.filter((e) => e.k === 'pw').map((e) => e.msg),
      ev: rec.events
        .filter((e: { type: string }) => e.type === 'pw')
        .map((e: { title: string; at: number }) => [e.title, e.at]),
      start: rec.startedAt,
      ms: rec.ms,
    }),
  );
  assert.match(click.msg, /p\.spec\.ts:4\)/);
  assert.ok(
    (click.d?.waited ?? []).some((l: string) => /not visible/.test(l)),
    JSON.stringify(click),
  );
});
