// How much a picture covers: with no desktop (a headless run) a wider reach falls
// back to the page and says so once in the log; the setting is checked like every other.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { pb, profile, test } from 'playblocks';
test('reach', async ({ page }) => {
  profile({ timeline: { pictureReach: 'screen' } });
  await page.setContent('<button>Go</button>');
  await pb('click the "Go" Button');
  await pb('click the "Go" Button');
});
`;

test('a wider reach with no desktop falls back to the page, said once', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'r.spec.ts': SPEC,
  });
  await runTests(dir, {});
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
  const rd = join(
    res,
    launch,
    readdirSync(join(res, launch)).find((d) => existsSync(join(res, launch, d, 'record.json')))!,
  );
  const log = readFileSync(join(rd, 'log.jsonl'), 'utf8');
  assert.equal(log.match(/timeline.pictureReach screen: no desktop here/g)?.length, 1);
  assert.ok(log.includes('"k":"shot"'));
});
