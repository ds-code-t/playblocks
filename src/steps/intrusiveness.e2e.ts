// The level (intrusiveness): after a soft failure the test carries on and the page is kept as it was
// then, as a frame of the run record (digging happens on that frame, never live); diagnosis at the
// level outside keeps only what is read from outside (the frame and the composite, which DevTools
// reads from outside), and nothing is marked in the page. A step that needs more than the level in force fails and says so, and each
// phrase's entry says the level it ran at.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE =
  '<h1>Orders</h1><p>3 orders</p><button id="go">Go</button><div style="position:fixed;inset:0"></div>';

function recordDirs(dir: string): Map<string, string> {
  const res = join(dir, 'playblocks-results');
  const out = new Map<string, string>();
  for (const l of readdirSync(res).filter((x) => !x.startsWith('.') && x !== 'exports'))
    for (const d of readdirSync(join(res, l))) {
      const f = join(res, l, d, 'record.json');
      if (existsSync(f)) out.set(JSON.parse(readFileSync(f, 'utf8')).test.title, join(res, l, d));
    }
  return out;
}

test('soft failures keep the page at that moment; diagnosis at outside keeps what is read from outside, the composite too', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'i.spec.ts': `import { pb, profile, test } from 'playblocks';
test.beforeEach(async ({ page }) => { await page.setContent(${JSON.stringify(PAGE)}); });
test('soft copy', async ({ page }) => {
  profile({ timeline: { viewer: 'steps' } });
  await page.evaluate(() => document.querySelector('div')?.remove());
  await pb('click the "Go" Button');
  await pb('verify the "3 orders" Text is "4 orders"');
  await pb('ensure the "Orders" Heading is visible');
});
test('outside', async ({ page }) => {
  profile({ intrusiveness: { hardFailure: 'outside', softFailure: 'outside' } });
  await pb('verify the "3 orders" Text is "4 orders"');
  await pb('click the "Go" Button', { timeout: 800 }).catch(() => {});
  // Nothing was marked in the page while diagnosing the click.
  const marked = await page.evaluate(() => document.querySelectorAll('[data-pb-failing]').length);
  if (marked) throw new Error('the page was marked');
});
`,
  });
  await assert.rejects(runTests(dir, {}), /2 failed/);
  const recs = recordDirs(dir);
  // The page at the soft failure, a frame of the run record (stored in the launch's frames).
  const softFrame = (rec: string) => {
    const log = readFileSync(join(rec, 'log.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as { k: string; msg: string; ref?: string[] });
    const e = log.find((x) => x.k === 'frame' && x.msg === 'the page at soft failure 1');
    return e?.ref && join(rec, '..', 'frames', `${e.ref[0].slice(6)}.json.gz`);
  };
  const kept = softFrame(recs.get('soft copy')!);
  assert.ok(kept && existsSync(kept), 'the page at the soft failure');
  // The viewer after each page interaction (timeline.viewer: steps).
  const atts = readdirSync(join(recs.get('soft copy')!, 'attachments'));
  assert.ok(
    atts.some((f) => /viewer-click/.test(f)),
    atts.join(', '),
  );
  const never = recs.get('outside')!;
  // At outside the page is kept too: it is read from outside (the reader in the page is refused there).
  const outsideFrame = softFrame(never);
  assert.ok(outsideFrame && existsSync(outsideFrame), 'the page at the soft failure, read from outside');
  const readBy = (file: string) =>
    (JSON.parse(readFileSync(file, 'utf8')) as { sources: { name: string }[] }).sources.map((s) => s.name);
  assert.ok(!existsSync(join(never, 'diagnosis', 'listeners.json')), 'no listener probing');
  // The same at the end of the failed test: the composite is in its diagnosis, and the note says so.
  const results = readdirSync(join(dir, 'test-results'), { recursive: true }).map(String);
  const md = results.find((f) => /outside/.test(f) && f.endsWith('diagnosis.md'))!;
  const text = readFileSync(join(dir, 'test-results', md), 'utf8');
  assert.match(text, /The composite at the failure, every element with its level and why/);
  assert.doesNotMatch(text, /No composite/);
  const atFailure = readBy(
    join(dir, 'test-results', md.replace(/diagnosis\.md$/, ''), 'diagnosis', 'snapshot.json'),
  );
  assert.ok(atFailure.includes('domsnapshot') && !atFailure.includes('dom'), atFailure.join(', '));
});

test('a step that needs more than the level in force fails and says so; each phrase says the level it ran at', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'l.spec.ts': `import { pb, profile, test } from 'playblocks';
test('locked', async ({ page }) => {
  profile({ intrusiveness: { steps: 'outside' } });
  await page.setContent('<button>Go</button>');
  await pb('log "nothing in the page"');
  await pb('click the "Go" Button');
});
test('free', async ({ page }) => {
  await page.setContent('<button>Go</button>');
  await pb('click the "Go" Button');
});
`,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const recs = recordDirs(dir);
  const phrases = (title: string) =>
    (
      JSON.parse(readFileSync(join(recs.get(title)!, 'record.json'), 'utf8')).events as Record<
        string,
        unknown
      >[]
    ).filter((e) => e.type === 'phrase');
  const locked = phrases('locked');
  assert.deepEqual(
    locked.map((e) => [e.phrase, e.status, e.level, e.needs]),
    [
      ['log "nothing in the page"', 'passed', 'outside', 'outside'],
      ['click the "Go" Button', 'failed', 'outside', 'isolated'],
    ],
  );
  const record = readFileSync(join(recs.get('locked')!, 'record.json'), 'utf8');
  assert.match(
    record,
    /needs the level isolated, and the level in force here is outside \(intrusiveness\.steps, from test \\"locked\\"\)/,
  );
  assert.deepEqual(
    phrases('free').map((e) => [e.status, e.level, e.needs]),
    [['passed', 'isolated', 'isolated']],
  );
});

test('a failure on an element hidden at this size says where it is seen, from its drawing', async (t) => {
  const page = `<style>.narrow { display: none } @media (max-width: 800px) { .narrow { display: inline } }</style>
<h1>Orders</h1><button class="narrow">Menu</button>`;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, use: { viewport: { width: 1280, height: 800 } } });\n",
    's.spec.ts': `import { pb, test } from 'playblocks';
test('hidden here', async ({ page }) => {
  await page.setContent(${JSON.stringify(page)});
  await pb('click the "Menu" Button', { timeout: 800 });
});
`,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const md = readdirSync(join(dir, 'test-results'), { recursive: true })
    .map(String)
    .find((f) => f.endsWith('diagnosis.md'))!;
  const text = readFileSync(join(dir, 'test-results', md), 'utf8');
  assert.match(text, /at other sizes, on its drawing: .*visible at 768x1024, 390x844/);
  // The viewer: the picture with the boxes, a still page.
  const viewer = readFileSync(
    join(dir, 'test-results', md.replace(/diagnosis\.md$/, ''), 'diagnosis', 'viewer.html'),
    'utf8',
  );
  assert.match(viewer, /<img alt="screenshot" src="data:image\/jpeg;base64,/);
  assert.match(viewer, /class="b/);
});
