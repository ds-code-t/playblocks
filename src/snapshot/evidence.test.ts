import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evidence, evidenceLine } from './evidence.ts';
import { mergeRecords } from './merge.ts';
import { queryOne } from './query.ts';
import { Snapshot } from './snapshot.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const page = {
  v: 1 as const,
  kind: 'browser' as const,
  viewport: { width: 800, height: 600 },
  html: `<html><body data-pb-box="0,0,800,600">
    <button data-pb-id="n1" data-pb-box="10,10,80,30" data-pb-hit="5">Save</button>
    <button data-pb-id="n2" data-pb-box="10,50,80,30">Send</button>
    <div data-pb-id="n3" data-pb-display="none"><button data-pb-id="n4">Gone</button></div>
    <div data-pb-id="n5" data-pb-opacity="0.01"><button data-pb-id="n6" data-pb-box="10,90,80,30">Faint</button></div>
  </body></html>`,
};

test('claims: every source keeps its word beside the resolved value (K1)', () => {
  const merged = mergeRecords(page, [{ source: 'ocr', key: 'k', nativeId: 'n1', name: 'Submit' }]).file;
  const snap = new Snapshot(merged);
  const n = snap.node('n1');
  // The markup keeps the tree's name; both claims are kept.
  assert.equal(n.name, 'Save');
  assert.deepEqual(
    n.claims?.name.map((c) => c.s),
    ['dom', 'ocr'],
  );
  const e = evidence(snap, 'n1');
  assert.match(evidenceLine(e), /name: dom says "Save", ocr says "Submit"/);
});

test('evidence: facts behind the level, the reason, and what was not checked', () => {
  const snap = new Snapshot(page);
  assert.equal(evidence(snap, 'n4').why, 'display none');
  const faint = evidence(snap, 'n6');
  assert.equal(faint.level, 'hidden');
  assert.equal(faint.why, 'transparent');
  assert.deepEqual(
    faint.facts.find((f) => f.fact === 'opacity'),
    { fact: 'opacity', value: 0.01, s: 'dom' },
  );
  // Honest unknowns: no hit test for n2 and no screenshot in this capture.
  const send = evidence(snap, 'n2');
  assert.ok(send.unknown.some((u) => u.startsWith('whether something covers it')));
  assert.ok(send.unknown.some((u) => u.startsWith('whether it is drawn')));
});

test('a hidden match says why it is hidden', () => {
  const snap = new Snapshot(page);
  assert.throws(
    () => queryOne(snap, 'the "Faint" Button'),
    (e: { possibleCause?: string }) => /not visible or reachable.*transparent/.test(e.possibleCause ?? ''),
  );
});

test("the CLI shows one node's evidence (snapshot evidence)", async (t) => {
  const { tempDir } = await import('../../scripts/testkit.ts');
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { main } = await import('../cli/index.ts');
  const cwd = tempDir(t, 'pb-ev-');
  writeFileSync(join(cwd, 's.json'), JSON.stringify(page));
  const r = await main(['snapshot', 'evidence', 's.json', 'n6', '--mode', 'full'], {
    out: () => {},
    cwd,
    env: {},
  });
  assert.ok(JSON.stringify(r).includes('transparent'), JSON.stringify(r).slice(0, 300));
});

test('the source contract picks the cheapest sources that can tell, within the level', async () => {
  const { pickSources, registerSource } = await import('./sources.ts');
  const out = pickSources(['structure', 'name', 'hit', 'pixels'], {
    surface: 'browser',
    engine: 'chromium',
    level: 'outside',
  });
  assert.deepEqual(
    out.use.map((s) => s.name),
    ['domsnapshot', 'ax-browser', 'pixels'],
  );
  // Nothing at the level outside gives hit tests on Chromium yet: an honest gap.
  assert.deepEqual(out.missing, ['hit']);
  assert.deepEqual(
    pickSources(['structure'], { surface: 'browser', engine: 'firefox', level: 'outside' }).missing,
    ['structure'],
  );
  assert.equal(pickSources(['structure'], { surface: 'desktop', engine: 'linux' }).use[0].name, 'atspi');
  // A new input plugs in by declaring what it tells; nothing else changes.
  registerSource({
    name: 'test-vision',
    surfaces: ['browser', 'desktop'],
    cost: 'cheap',
    what: 'a test',
    facts: ['hit'],
    level: 'outside',
  });
  assert.deepEqual(
    pickSources(['hit'], { surface: 'browser', engine: 'chromium', level: 'outside' }).use.map((s) => s.name),
    ['test-vision'],
  ); // Below a source's level it is never picked: the observer in the page is not used at isolated.
  assert.deepEqual(
    pickSources(['past'], { surface: 'browser', engine: 'firefox', level: 'isolated' }).missing,
    ['past'],
  );
  // A source with no level does not register: nothing reads the app without saying how far it reaches.
  assert.throws(
    () => registerSource({ name: 'test-blind', surfaces: ['browser'], cost: 'cheap', what: 'x' } as never),
    /source test-blind has no level/,
  );
});

test('visibility cut-offs come from the file (setting "visibility"), defaults otherwise', () => {
  assert.equal(new Snapshot(page).node('n6').level, 'hidden');
  const loose = new Snapshot({ ...page, thresholds: { opacity: 0.005 } });
  assert.equal(loose.node('n6').level, 'visible');
});

test('the viewer: the picture with the boxes, as a still page (snapshot viewer, call 12)', async (t) => {
  const { tempDir } = await import('../../scripts/testkit.ts');
  const { readFileSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { main } = await import('../cli/index.ts');
  const cwd = tempDir(t, 'pb-viewer-');
  writeFileSync(
    join(cwd, 's.json'),
    JSON.stringify({
      v: 1,
      kind: 'desktop',
      viewport: { width: 400, height: 300 },
      frame: { scroll: { x: 0, y: 0 }, origin: { x: -1559, y: 90 }, treeAt: 0 },
      screenshot: 'data:image/png;base64,AAAA',
      html: '<html><body><button data-pb-id="n1" data-pb-box="110,60,80,30">Save</button><div role="tab" aria-selected="false" data-pb-id="n2" data-pb-box="200,60,80,30">Other</div></body></html>',
    }),
  );
  const r = await main(['snapshot', 'viewer', 's.json'], { out: () => {}, cwd, env: {} });
  assert.ok(r.ok, JSON.stringify(r.err));
  const html = readFileSync(join(cwd, 'viewer.html'), 'utf8');
  assert.match(html, /<img alt="screenshot" src="data:image\/png;base64,AAAA">/);
  // Desktop boxes are already relative to the window, as is its picture: the window's place on
  // the screen (here on a monitor to the left) moves nothing.
  assert.match(html, /class="b act" style="left:110px;top:60px;width:80px;height:30px"/);
  assert.match(html, /its content was not captured/);
});
