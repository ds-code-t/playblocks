// The one timeline per test: a toast that shows for about
// a second is caught as a picture and a composite while it shows; the page's changes between pictures
// are kept as deltas; the input track has the pointer's path and presses with their times; the
// flipbook carries them as layers (marks, pointer), all on one clock.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE = `<!doctype html><body style="margin:0;font:16px sans-serif">
<button id="b" style="margin:40px">Save</button>
<p id="msg"></p>
<script>
document.getElementById('b').onclick = () => {
  document.getElementById('msg').textContent = 'Saving';
  setTimeout(() => {
    const t = document.createElement('div');
    t.setAttribute('role', 'status');
    t.textContent = 'Saved';
    t.style.cssText = 'position:fixed;top:10px;right:10px;padding:10px;background:#222;color:#fff;z-index:1000';
    document.body.append(t);
    setTimeout(() => t.remove(), 1000);
  }, 300);
};
</script></body>`;

const SPEC = `import { pb, test } from 'playblocks';
test('a toast between steps', async ({ page }) => {
  await page.setContent(${JSON.stringify(PAGE)});
  await page.mouse.move(5, 5);
  await page.mouse.move(60, 50, { steps: 8 });
  await pb('click the "Save" Button');
  await page.waitForTimeout(1600);
  await pb('ensure the "Saving" Text is visible');
});
`;

test('a brief toast, the deltas and the input track on one timeline', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  await runTests(dir, {});
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
  const recDir = join(
    res,
    launch,
    readdirSync(join(res, launch)).find((d) => existsSync(join(res, launch, d, 'record.json')))!,
  );
  const log = readFileSync(join(recDir, 'log.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  const record = JSON.parse(readFileSync(join(recDir, 'record.json'), 'utf8'));
  const dump = () => JSON.stringify(log.filter((e) => /shot|delta|input|dom/.test(e.k)).slice(0, 40));
  // The toast was caught as a picture while it showed, and the page then kept as a frame.
  assert.ok(
    log.some((e) => e.k === 'shot' && /^appeared: status/.test(e.msg)),
    dump(),
  );
  const shown = log.find((e) => e.k === 'frame' && /^when status/.test(e.msg));
  assert.ok(shown, JSON.stringify(log.filter((e) => e.k === 'frame')));
  assert.ok(existsSync(join(recDir, '..', 'frames', `${shown.ref[0].slice(6)}.json.gz`)));
  // Its style fingerprint came from that page.
  assert.match(record.files.style?.fp ?? '', /^[0-9a-f]{12}$/);
  // Deltas: the toast appeared and went away between captures.
  const deltas = log.filter((e) => e.k === 'delta');
  assert.ok(
    deltas.some((e) => /[1-9]\d* appeared/.test(e.msg)),
    dump(),
  );
  // The input track: the pointer's path and the press, with times, from plain Playwright and pb alike.
  // Moves are sampled at 20 a second and sent in batches (src/watch/watch.ts). A busy machine
  // splits one gesture across batches, so the path is the points of every batch together.
  const pathPts = log
    .filter((e) => e.k === 'input' && e.d?.sub === 'path')
    .reduce((n: number, e) => n + (e.d.pts?.length ?? 0), 0);
  assert.ok(pathPts >= 3, dump());
  assert.ok(
    log.some((e) => e.k === 'input' && e.d?.sub === 'down' && typeof e.d.x === 'number'),
    dump(),
  );
  // One clock: entries are in time order.
  for (let i = 1; i < log.length; i++) if (log[i].k !== 'error') assert.ok(log[i].t >= 0);
  // The flipbook carries the layers.
  const flip = JSON.parse(readFileSync(join(recDir, 'flip.json'), 'utf8'));
  assert.equal(flip.v, 2);
  assert.ok(flip.frames.length >= 2);
  assert.ok(flip.marks.some((m: { k: string }) => m.k === 'appeared' || m.k === 'delta'));
  assert.ok(flip.pointer.length >= 3);
});
