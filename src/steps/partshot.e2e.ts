// Pictures of part of the screen (Dan, 2026-12-06, batch 3, G86): one element, cut from the whole
// page so nothing scrolls, attached as an extra picture: never a step picture, never compared step to
// step, and taken even when step pictures are off. A single test's export carries its pictures (G82).
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import { decodePng } from '../select/index.ts';

const PAGE = `<!doctype html><body style="margin:0">
<div style="height:1500px">top</div>
<section aria-label="Total" style="width:200px;height:80px;background:#c00">Total 42</section>
<button>Save</button></body>`;

const SPEC = `import { log, pb, settings, test } from 'playblocks';
test('part pictures', async ({ page }) => {
  await page.setContent(${JSON.stringify(PAGE)});
  settings({ hooks: { afterPhrase: { screenshot: 'off' } } });
  await pb('take a screenshot of the "Total" Section as "The total"');
  await pb('take a screenshot of the "Total" Section reaching 10 pixels around it as "Total, wider"');
  await log('Save button', { screenshot: { of: 'the "Save" Button' } });
  // Nothing scrolled to take them.
  if ((await page.evaluate(() => window.scrollY)) !== 0) throw new Error('the page scrolled');
});
`;

test('a picture of one element, with room around it, from a sentence and from a log step', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'p.spec.ts': SPEC,
  });
  await runTests(dir, {});
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => !x.startsWith('.') && x !== 'exports')!;
  const recDir = readdirSync(join(res, launch)).find((d) => existsSync(join(res, launch, d, 'record.json')))!;
  const record = JSON.parse(readFileSync(join(res, launch, recDir, 'record.json'), 'utf8'));
  const shots = (record.attachments as { name: string; file: string }[]).filter((a) =>
    a.name.startsWith('screenshot: '),
  );
  assert.deepEqual(
    shots.map((a) => a.name),
    ['screenshot: The total', 'screenshot: Total, wider', 'screenshot: Save button'],
  );
  // No step pictures (they were off), so nothing was compared step to step.
  assert.equal(
    (record.attachments as { name: string }[]).filter((a) => a.name.startsWith('after: ')).length,
    0,
  );
  const size = (f: string) => {
    const img = decodePng(readFileSync(join(res, launch, recDir, f)));
    return [img.width, img.height];
  };
  assert.deepEqual(size(shots[0]!.file), [200, 80]);
  assert.deepEqual(size(shots[1]!.file), [220, 100]);
  // A single test's export carries the pictures it points at (G82).
  const ex = await main(['records', 'export', record.id], { out: () => {}, cwd: dir, env: {} });
  assert.ok(ex.ok, JSON.stringify(ex.err));
});
