// The failure recording. Off at the density light, full at onFailure (plain runs); light keeps slow work, the bell's small pictures and the
// accessibility view; full adds Chrome's performance trace, and the screen at full size only when a
// block asks (dense does). Saved only when a test fails, into its run record's diagnosis folder;
// `records open --perf` reads the trace with the DevTools trace engine.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';

const PAGE = `<!doctype html><title>Slow</title>
<button onclick="const t = Date.now(); while (Date.now() - t < 180); document.body.insertAdjacentHTML('afterbegin', '<p>' + 'moved '.repeat(80) + '</p>')">Slow</button>
<label>Name <input></label> <label>Pin <input type="password"></label>`;

/**
 * The spec, with the diagnosis a test's block sets (a value as code), or `block`: the test light,
 * one step full.
 */
const SPEC = (level: string) => `import { pb, profile, test } from 'playblocks';
test.beforeEach(async ({ page }) => { await page.setContent(${JSON.stringify(PAGE)}); });
test('passes', async () => {
  ${level === 'block' ? "profile({ timeline: 'light' });" : `profile({ timeline: { diagnosis: ${level} } });`}
  await pb('click the "Slow" Button');
});
test('fails', async ({ page }) => {
  ${level === 'block' ? "profile({ timeline: 'light' });" : `profile({ timeline: { diagnosis: ${level} } });`}
  await pb('click the "Slow" Button, then click the "Slow" Button', ${level === 'block' ? "{ profile: { timeline: { diagnosis: 'full' } } }" : '{}'});
  await page.locator('input[type=password]').fill('pin-4417-secret');
  await pb('ensure the "Missing" Button is visible', { timeout: 500 });
});
`;

async function cli(cwd: string, ...argv: string[]): Promise<Envelope> {
  return main(argv, { out: () => {}, cwd, env: {} });
}

function records(dir: string): { title: string; dir: string; record: Record<string, unknown> }[] {
  const res = join(dir, 'playblocks-results');
  const out = [];
  for (const l of readdirSync(res).filter((x) => !x.startsWith('.') && x !== 'exports'))
    for (const d of readdirSync(join(res, l))) {
      const f = join(res, l, d, 'record.json');
      if (!existsSync(f)) continue;
      const record = JSON.parse(readFileSync(f, 'utf8'));
      out.push({ title: record.test.title as string, dir: join(res, l, d), record });
    }
  return out;
}

// The full accessibility tree written on failure: the page's root, its button and its textbox
// with their roles and names, and every other node under a parent.
function assertAxTree(diag: string) {
  const ax = JSON.parse(readFileSync(join(diag, 'ax.json'), 'utf8')) as {
    v: number;
    nodes: { id: string; role: string; name?: string; parent?: string }[];
    ignored: number;
  };
  assert.equal(ax.v, 1);
  const root = ax.nodes.find((n) => n.role === 'RootWebArea');
  assert.ok(root, JSON.stringify(ax.nodes.slice(0, 5)));
  assert.equal(root.parent, undefined);
  const button = ax.nodes.find((n) => n.role === 'button' && n.name === 'Slow');
  assert.ok(button, JSON.stringify(ax.nodes));
  const box = ax.nodes.find((n) => n.role === 'textbox' && n.name === 'Name');
  assert.ok(box, JSON.stringify(ax.nodes));
  // Every other kept node names the node it sits under.
  assert.ok(ax.nodes.length > 2 && ax.nodes.every((n) => n === root || n.parent), JSON.stringify(ax.nodes));
}

async function run(t: test.TestContext, level: string) {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'r.spec.ts': SPEC(level),
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  return dir;
}

test('the failure recording: off, light, full, the screen, and raised by one step', async (t) => {
  // Off (the density light): no recording; a failed test keeps only the page at the failure (a frame of the run record)
  // and the composite (timeline.failureDiagnosis, on by default), and a passing test keeps nothing.
  {
    const dir = await run(t, "'off'");
    const recs = records(dir);
    assert.ok(!existsSync(join(recs.find((r) => r.title === 'passes')!.dir, 'diagnosis')));
    const failed = recs.find((r) => r.title === 'fails')!;
    assert.deepEqual(readdirSync(join(failed.dir, 'diagnosis')).sort(), [
      'ax.json',
      'snapshot.json',
      'viewer.html',
    ]);
    const att = (failed.record.attachments as { name: string; file: string }[]).find(
      (a) => a.name === 'diagnosis.md',
    )!;
    assert.match(readFileSync(join(failed.dir, att.file), 'utf8'), /The page at the failure/);
    // No known cause explains "Missing" not being there: the record is marked for a closer look.
    const inv = (failed.record.attachments as { name: string; file: string }[]).find(
      (a) => a.name === 'needs investigation',
    );
    assert.ok(inv, 'a needs-investigation marker');
    assert.match(readFileSync(join(failed.dir, inv.file), 'utf8'), /"needed": true/);
    assert.match(
      readFileSync(join(failed.dir, att.file), 'utf8'),
      /kept as frame [0-9a-f]{12} of the run record/,
    );
    assertAxTree(join(failed.dir, 'diagnosis'));
  }
  // Light: slow work, the bell's small pictures and the accessibility view, no screen, no trace;
  // nothing kept for the passing test.
  {
    const dir = await run(t, "'light'");
    const recs = records(dir);
    assert.ok(!existsSync(join(recs.find((r) => r.title === 'passes')!.dir, 'diagnosis')));
    const failed = recs.find((r) => r.title === 'fails')!;
    const files = readdirSync(join(failed.dir, 'diagnosis')).sort();
    assert.deepEqual(files, [
      'aria.yaml',
      'ax.json',
      'pictures',
      'pictures.html',
      'slow-work.json',
      'snapshot.json',
      'viewer.html',
    ]);
    // The small pictures: PNGs at most 160 wide, taken as the page changed while the steps acted.
    const small = readdirSync(join(failed.dir, 'diagnosis', 'pictures'));
    assert.ok(small.length >= 1 && small.every((f) => f.endsWith('.png')), small.join(','));
    const png = readFileSync(join(failed.dir, 'diagnosis', 'pictures', small[0]));
    assert.ok(png.readUInt32BE(16) <= 160, `${png.readUInt32BE(16)} wide`);
    assertAxTree(join(failed.dir, 'diagnosis'));
    const aria = readFileSync(join(failed.dir, 'diagnosis', 'aria.yaml'), 'utf8');
    assert.match(aria, /button "Slow"/);
    // A password field's value is never written (Playwright's view shows it).
    assert.ok(!aria.includes('pin-4417') && aria.includes('[redacted]'), aria);
    const slow = JSON.parse(readFileSync(join(failed.dir, 'diagnosis', 'slow-work.json'), 'utf8'));
    assert.ok(
      slow.some((e: { kind: string }) => e.kind === 'frame'),
      JSON.stringify(slow).slice(0, 300),
    );
    const md = (failed.record.attachments as { name: string; file: string }[]).find(
      (a) => a.name === 'diagnosis.md',
    )!;
    const text = readFileSync(join(failed.dir, md.file), 'utf8');
    assert.match(text, /## Failure recording \(light\)/);
    assert.match(text, /slow frame \d+ ms/);
  }
  // Full: also Chrome's trace, and the small pictures, not the screen at full size; --perf reads it.
  {
    const dir = await run(t, "'full'");
    const failed = records(dir).find((r) => r.title === 'fails')!;
    const files = readdirSync(join(failed.dir, 'diagnosis')).sort();
    assert.ok(files.includes('perf-trace.json.gz'), files.join(','));
    assert.ok(files.includes('pictures.html') && !files.includes('screen.html'), files.join(','));
    assert.ok(files.includes('ax.json'), files.join(','));
    assertAxTree(join(failed.dir, 'diagnosis'));
    const env = await cli(dir, 'records', 'open', failed.record.id as string, '--perf');
    assert.ok(env.ok, JSON.stringify(env.err));
    // One command: the record with its diagnosis.
    const item = (env.items![0] as { diagnosis: { perf: string; text: string } }).diagnosis;
    assert.match(item.text, /Failure recording \(full\)/);
    assert.match(item.perf, /^- /);
  }
  // The screen at full size when a block asks for it: a flip-book of at most five a second.
  {
    const dir = await run(t, "{ level: 'full', screen: true }");
    const failed = records(dir).find((r) => r.title === 'fails')!;
    const files = readdirSync(join(failed.dir, 'diagnosis')).sort();
    assert.ok(files.includes('screen.html') && files.includes('screen'), files.join(','));
    const screen = readdirSync(join(failed.dir, 'diagnosis', 'screen'));
    assert.ok(screen.length >= 1 && screen.every((f) => f.endsWith('.jpg')), screen.join(','));
  }
  // A single step raises it for itself: the test is light (no recording), the step is full.
  {
    const dir = await run(t, 'block');
    const failed = records(dir).find((r) => r.title === 'fails')!;
    assert.ok(readdirSync(join(failed.dir, 'diagnosis')).includes('perf-trace.json.gz'));
  }
});

test('a failed phrase records what listens to the element it acted on (G18)', async (t) => {
  const page = `<!doctype html><title>Covered</title>
<button id="go">Go</button><div style="position:fixed;inset:0;background:transparent"></div>
<script>document.getElementById('go').addEventListener('click', function onGo() {});
document.addEventListener('pointerdown', function track() {}, true);</script>`;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'r.spec.ts': `import { pb, profile, test } from 'playblocks';
test('covered', async ({ page }) => {
  profile({ timeline: { diagnosis: 'light' } });
  await page.setContent(${JSON.stringify(page)});
  await pb('click the "Go" Button', { timeout: 800 });
});
`,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const failed = records(dir)[0];
  const listeners = JSON.parse(readFileSync(join(failed.dir, 'diagnosis', 'listeners.json'), 'utf8')) as {
    element: string;
    listeners: { type: string; handler: string; capture: boolean }[];
  }[];
  const go = listeners.find((x) => x.element === 'button#go');
  assert.ok(
    go?.listeners.some((l) => l.type === 'click' && /onGo/.test(l.handler)),
    JSON.stringify(listeners),
  );
  const doc = listeners.find((x) => x.element === 'document');
  assert.ok(
    doc?.listeners.some((l) => l.type === 'pointerdown' && l.capture),
    JSON.stringify(listeners),
  );
});
