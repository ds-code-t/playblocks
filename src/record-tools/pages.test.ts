// The pages a run kept, by step: which one a step left, which one it acted on, and the pointers to them.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Entry } from '../records/index.ts';
import { frameOf, loadSnapshot, outline, packFrame, storeFrame } from '../snapshot/index.ts';
import { pageAfter, pageBefore, pagesOf, resultsDir, runOf } from './index.ts';

const page = (words: string) =>
  frameOf({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<html data-pb-id="n1" data-pb-box="0,0,800,600"><body data-pb-id="n2" data-pb-box="0,0,800,600"><p data-pb-id="n3" data-pb-box="0,0,200,20">${words}</p></body></html>`,
  });

/** A run of a project with these log entries; a `frame` entry names its page by the words on it. */
function project(t: TestContext, entries: (Partial<Entry> & { t: number; k: string; page?: string })[]) {
  const cwd = tempDir(t, 'pb-pages-');
  const launch = join(resultsDir(cwd), '20261221-100000-ab12');
  const run = join(launch, 'pay-64e7b26f-r0');
  mkdirSync(run, { recursive: true });
  const at = '2026-12-21T10:00:00.000Z';
  writeFileSync(
    join(launch, 'launch.json'),
    JSON.stringify({ v: 1, id: '20261221-100000-ab12', startedAt: at }),
  );
  const record = { v: 1, id: '20261221-100000-ab12/pay-64e7b26f-r0', launch: '20261221-100000-ab12' };
  writeFileSync(
    join(run, 'record.json'),
    JSON.stringify({ ...record, test: { id: '64e7b26f', title: 'pay' }, retry: 0, startedAt: at, steps: [] }),
  );
  const lines = entries.map(({ page: words, ...e }, i) => {
    const ref = words && [`frame:${storeFrame(launch, packFrame(page(words)).bytes)}`];
    return JSON.stringify({ id: i + 1, msg: '', ...e, ...(ref ? { ref } : {}) });
  });
  writeFileSync(join(run, 'log.jsonl'), lines.join('\n'));
  const results = resultsDir(cwd);
  return { cwd, pages: pagesOf(results, runOf(results, 'pay-64e7b26f')) };
}
const step = (st: number, t: number, ms: number) => ({ t, k: 'step', st, ms });
const kept = (t: number, st: number, words: string) => ({
  t,
  k: 'frame',
  st,
  page: words,
  d: { sentence: 's' },
});
const words = (p: { file: string } | undefined) => p && outline(loadSnapshot(p.file), { fp: false });

test('a step left the first page kept once it was over; the next step acts on it', (t) => {
  const { pages, cwd } = project(t, [
    step(1, 0, 100),
    kept(10, 1, 'empty'),
    step(2, 200, 100),
    kept(210, 2, 'typed'),
    // A check keeps no page of its own; the page at the failure is kept after it.
    step(3, 400, 1000),
    { t: 1500, k: 'frame', page: 'declined' },
  ]);
  assert.match(words(pageAfter(pages, 1))!, /"typed"/);
  assert.match(words(pageBefore(pages, 1))!, /"empty"/);
  assert.match(words(pageAfter(pages, 2))!, /"declined"/);
  assert.match(words(pageAfter(pages, 3))!, /"declined"/);
  // The check acted on nothing: the last page before it is the one step 2 acted on.
  const before = pageBefore(pages, 3)!;
  assert.match(words(before)!, /"typed"/);
  assert.equal(before.st, 2);
  assert.equal(pageAfter(pages, 9), undefined);
  // The same page by its pointer, as an operation on a saved snapshot takes it.
  assert.match(outline(loadSnapshot('snap:pay-64e7b26f.st1', cwd)), /"typed"/);
  assert.throws(() => loadSnapshot('snap:pay-64e7b26f.st9', cwd), /no snapshot/);
});

test('a page kept after something else acted is not the page a step left', (t) => {
  const { pages } = project(t, [
    step(1, 0, 100),
    kept(10, 1, 'empty'),
    { t: 50, k: 'frame', st: 1, page: 'a toast', msg: 'when status "Saved" appeared' },
    step(2, 200, 100),
    { t: 250, k: 'pw', st: 2, msg: 'Navigate (a.spec.ts:4)' },
    step(3, 400, 100),
    kept(410, 3, 'another page'),
  ]);
  // Nothing was kept between step 1 and the navigation but the page as the toast showed on it.
  assert.match(words(pageAfter(pages, 1))!, /"a toast"/);
  assert.match(words(pageAfter(pages, 2))!, /"another page"/);
  assert.equal(pageAfter(pages, 3), undefined);
});
