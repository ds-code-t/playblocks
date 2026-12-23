// The error and warning signs of a failed test are found in what its pictures show, not in what changed
// from one to the next alone: one drawn while the last step waits, and a large one on a dense screen, whose
// pictures are in the screen's own dots.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({
  projects: [
    { name: 'plain', testMatch: /late|clean/ },
    { name: 'dense', testMatch: /large/, use: { launchOptions: { args: ['--force-device-scale-factor=2'] } } },
  ],
});
`;
/** A test that ends at a check that never holds. */
const spec = (html: string) => `import { pb, profile, test } from 'playblocks';
test('fails', async ({ page }) => {
  profile({ waitTime: 2500 });
  await page.setContent(${JSON.stringify(html)});
  await pb('click the "Pay" Button');
  await pb('ensure the "Paid" Text is visible');
});
`;
const cross = (size: number) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#d32f2f"/><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>`;
/** Drawn on a canvas, it is no change of the page's markup, and no step takes a picture of it. */
const LATE = `<button onclick="setTimeout(draw, 1200)">Pay</button><p><canvas id="c" width="60" height="60"></canvas></p>
<script>
  function draw() {
    const x = c.getContext('2d');
    x.fillStyle = '#d32f2f';
    x.beginPath();
    x.arc(30, 30, 16, 0, 7);
    x.fill();
    x.strokeStyle = '#fff';
    x.lineWidth = 3.4;
    x.lineCap = 'round';
    x.stroke(new Path2D('M24 24l12 12M36 24l-12 12'));
  }
</script>`;
const LARGE = `<button onclick="d.hidden = false">Pay</button><div id="d" hidden>${cross(80)}<h2>Not paid</h2></div>`;
const CLEAN = '<button onclick="d.hidden = false">Pay</button><div id="d" hidden><h2>One moment</h2></div>';

test('a sign rings after the run wherever a picture of it was kept', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    'late.spec.ts': spec(LATE),
    'large.spec.ts': spec(LARGE),
    'clean.spec.ts': spec(CLEAN),
  });
  let said = '';
  await runTests(dir, {}).catch((e) => (said = String((e as Error).message)));
  assert.match(said, /3 failed/);
  const rung: Record<string, { sig: string; img: string; box: number[] }[]> = {};
  for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    if (!f.endsWith('record.json') || f.includes('node_modules')) continue;
    const at = join(dir, f, '..');
    const { file } = JSON.parse(readFileSync(join(dir, f), 'utf8')).test as { file: string };
    const signals = join(at, 'signals.jsonl');
    rung[file.replace(/^.*[\\/]|\.spec\.ts$/g, '')] = (
      existsSync(signals) ? readFileSync(signals, 'utf8').split('\n').filter(Boolean) : []
    )
      .map((l) => JSON.parse(l))
      .filter((h) => h.src === 'image');
  }
  assert.deepEqual(
    Object.entries(rung)
      .map(([name, hits]) => [name, ...hits.map((h) => h.sig)])
      .sort(),
    [['clean'], ['large', 'red-error-icon'], ['late', 'red-error-icon']],
  );
  // Where it stands is told in the picture's own dots.
  assert.ok(rung.large![0]!.box[2]! > 130, String(rung.large![0]!.box));
});
