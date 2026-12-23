// A step keeps the page it acts on: the step reads it, and the markup is written at the attempt's
// end. Each kept page is in the run record at the moment and step it was read, in order, the chain of
// changes whole; a step that needs the snapshot in between gets the same page.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE = `<!doctype html><body>
<h1>Orders</h1>
<label>Note <input id="note"></label>
<button onclick="document.getElementById('out').textContent = 'Saved ' + document.getElementById('note').value">Save</button>
<p id="out"></p>
</body>`;

const SPEC = `import { pb, test } from 'playblocks';
test('three element steps', async ({ page }) => {
  await page.setContent(${JSON.stringify(PAGE)});
  await pb('enter "abc" into the "Note" Textbox');
  await pb('click the "Save" Button');
  await pb('ensure the "Saved abc" Text is visible');
  await pb('click the "Orders" Heading');
});
`;

test('pages read in the steps are written at the end, in order, at the moment each was read', async (t) => {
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
  const steps = log.filter((e) => e.k === 'step');
  // Beside what the bell keeps by itself (the text the click brought up).
  const frames = log.filter((e) => e.k === 'frame' && e.d.sentence);
  // One page for each step that acts on an element, in the step it was read in, at that moment.
  assert.deepEqual(
    frames.map((f) => f.st),
    [1, 2, 4],
    JSON.stringify(frames),
  );
  for (const f of frames) {
    const step = steps.find((s) => s.st === f.st);
    const next = steps.find((s) => s.st === f.st + 1);
    assert.equal(f.d.sentence, step.msg);
    assert.ok(
      f.t >= step.t && (!next || f.t <= next.t),
      `read in its step: ${JSON.stringify([f, step, next])}`,
    );
  }
  for (const f of frames) {
    const file = join(recDir, '..', 'frames', `${f.ref[0].slice(6)}.json.gz`);
    assert.ok(existsSync(file), file);
    assert.ok(gunzipSync(readFileSync(file)).length > 0);
  }
});

const LATE = `import { pb, test } from 'playblocks';
test('a late message', async ({ page }) => {
  await page.setContent(\`<!doctype html><h1>Order</h1><button onclick="setTimeout(() => { out.textContent = 'Card declined' }, 1200); setTimeout(() => { next.hidden = false }, 2400)">Pay</button>
    <button id="next" hidden>Next</button><p id="out" role="alert"></p>\`);
  await pb('click the "Pay" Button');
  await pb('click the "Next" Button');
});
`;

test('a message that comes while a step waits is kept beside its page, which still says what the step acted on', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': LATE,
  });
  await runTests(dir, {});
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
  const run = readdirSync(join(res, launch)).find((d) => existsSync(join(res, launch, d, 'record.json')))!;
  const frames = readFileSync(join(res, launch, run, 'log.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
    .filter((e) => e.k === 'frame');
  assert.deepEqual(
    frames.map((f) => f.msg),
    ['click the "Pay" Button', 'click the "Next" Button', 'when alert "Card declined" appeared'],
  );
  assert.ok(
    frames.slice(0, 2).every((f) => /^n\d+$/.test(f.d.acted)),
    JSON.stringify(frames),
  );
  assert.ok(frames[1].t <= frames[2].t && frames[2].st === 2);
});
