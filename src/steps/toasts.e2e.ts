// The bell, proved by running: a toast that shows for a moment inside an open shadow root, a closed
// shadow root and a frame from another site is logged and kept (its picture and the page while it
// shows) while a step acts or waits, and a spinner turning beside them does not ring again and again.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const TOAST =
  "const t = document.createElement('div'); t.setAttribute('role', 'status'); t.textContent = WORDS;" +
  " t.style.cssText = 'position:fixed;top:20px;right:20px;padding:12px 20px;background:#222;color:#fff;font:16px sans-serif';" +
  ' ROOT.append(t); setTimeout(() => t.remove(), 1200);';

const FRAME = `<!doctype html><body style="margin:0"><script>
addEventListener('message', () => setTimeout(() => { const WORDS = 'Sent from the frame'; const ROOT = document.body; ${TOAST} }, 300));
</script></body>`;

const DESK = `<!doctype html><html><body style="margin:0;font:16px sans-serif">
<h1>Desk</h1>
<button id="o">Open root</button> <button id="c">Closed root</button> <button id="f">Frame</button>
<div style="width:30px;height:30px;margin:20px;border:5px solid #ccc;border-top-color:#36c;border-radius:50%;animation:s 1s linear infinite"></div>
<style>@keyframes s{to{transform:rotate(360deg)}}</style>
<div id="open"></div><div id="closed"></div>
<iframe src="https://other.test/" style="position:fixed;bottom:0;right:0;width:420px;height:200px;border:0"></iframe>
<script>
const openRoot = document.getElementById('open').attachShadow({ mode: 'open' });
const closedRoot = document.getElementById('closed').attachShadow({ mode: 'closed' });
const later = (WORDS, ROOT) => setTimeout(() => { ${TOAST} }, 300);
document.getElementById('o').onclick = () => later('Saved in the open root', openRoot);
document.getElementById('c').onclick = () => later('Saved in the closed root', closedRoot);
document.getElementById('f').onclick = () => document.querySelector('iframe').contentWindow.postMessage('show', '*');
</script></body></html>`;

const SPEC = `import { pb, test } from 'playblocks';

test('toasts out of the document', async ({ page }) => {
  await page.context().route('https://desk.test/', (r) => r.fulfill({ contentType: 'text/html', body: ${JSON.stringify(DESK)} }));
  await page.context().route('https://other.test/', (r) => r.fulfill({ contentType: 'text/html', body: ${JSON.stringify(FRAME)} }));
  await page.goto('https://desk.test/');
  await pb('click the "Open root" Button');
  await page.waitForTimeout(2000);
  await pb('click the "Closed root" Button');
  await page.waitForTimeout(2000);
  await pb('click the "Frame" Button');
  await page.waitForTimeout(2000);
});
`;

for (const bell of ['light', 'heavy'] as const)
  test(`a toast in an open or a closed shadow root or a frame from another site is logged and kept (the ${bell} bell)`, async (t) => {
    const dir = freshProject(t, {
      'playwright.config.ts':
        "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
      'toasts.spec.ts': SPEC,
    });
    await runTests(dir, {}, { ...process.env, PLAYBLOCKS_TIMELINE_BELL: bell });
    const res = join(dir, 'playblocks-results');
    const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
    const recDir = join(
      res,
      launch,
      readdirSync(join(res, launch)).find((d) => existsSync(join(res, launch, d, 'record.json')))!,
    );
    const record = JSON.parse(readFileSync(join(recDir, 'record.json'), 'utf8'));
    assert.equal(record.status, 'passed', JSON.stringify(record.errors ?? record.error ?? ''));
    const log = readFileSync(join(recDir, 'log.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    const shots = log.filter((e) => e.k === 'shot' && /^appeared: /.test(e.msg)).map((e) => e.msg as string);
    const rows = log.filter((e) => e.k === 'dom' && /^appeared:/.test(e.msg)).map((e) => e.msg as string);
    const frames = log.filter((e) => e.k === 'frame' && /^when /.test(e.msg)).map((e) => e.msg as string);
    const seen = JSON.stringify({ shots, rows, frames });
    // Each toast is logged and pictured while it shows, named by what it says.
    for (const words of ['Saved in the open root', 'Saved in the closed root', 'Sent from the frame']) {
      assert.ok(
        rows.some((m) => m.includes(`status "${words}"`)),
        seen,
      );
      assert.ok(
        shots.some((m) => m.includes(`status "${words}"`)),
        seen,
      );
    }
    // Nothing else: the spinner was there before, and a toast going away is nothing new.
    assert.equal(shots.length, 3, seen);
    assert.equal(rows.length, 3, seen);
    // The page is kept as a frame while each shows (at most one every 2 seconds).
    assert.ok(frames.length >= 3, seen);
  });
