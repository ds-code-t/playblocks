// The pages a run kept, by step: which one a step left, which one it acted on, and the pointers to them.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { type Entry, resultsDir, runOf } from '../records/index.ts';
import type { PbError } from '../registry/index.ts';
import { frameOf, loadSnapshot, outline, packFrame, storeFrame } from '../snapshot/index.ts';
import { baselineOfSentences, baselineOfStep, onNone, pageAfter, pageBefore, pagesOf } from './index.ts';
import { appearedAfter } from './pages.ts';

const page = (words: string) =>
  frameOf({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<html data-pb-id="n1" data-pb-box="0,0,800,600"><body data-pb-id="n2" data-pb-box="0,0,800,600"><p data-pb-id="n3" data-pb-box="0,0,200,20">${words}</p></body></html>`,
  });

type Line = Partial<Entry> & { t: number; k: string; page?: string };
/** Keep a run of a test with these log entries; a `frame` entry names its page by the words on it. */
function keep(
  cwd: string,
  entries: Line[],
  o: { day?: number; status?: string; tags?: string[]; test?: string } = {},
) {
  const test = o.test ?? 'pay';
  const id = `2025122${o.day ?? 1}-100000-ab12`;
  const launch = join(resultsDir(cwd), id);
  const run = `${test}-64e7b26f-r0`;
  mkdirSync(join(launch, run), { recursive: true });
  const at = `2025-12-2${o.day ?? 1}T10:00:00.000Z`;
  writeFileSync(join(launch, 'launch.json'), JSON.stringify({ v: 1, id, startedAt: at }));
  const steps = entries.filter((e) => e.k === 'step').map((e) => ({ title: e.msg }));
  const record = { v: 1, id: `${id}/${run}`, launch: id, retry: 0, startedAt: at, steps, tags: o.tags ?? [] };
  writeFileSync(
    join(launch, run, 'record.json'),
    JSON.stringify({ ...record, test: { id: `64e7b26f${test}`, title: test }, status: o.status ?? 'passed' }),
  );
  const lines = entries.map(({ page: words, ...e }, i) => {
    const ref = words && [`frame:${storeFrame(launch, packFrame(page(words)).bytes)}`];
    return JSON.stringify({ id: i + 1, msg: '', ...e, ...(ref ? { ref } : {}) });
  });
  writeFileSync(join(launch, run, 'log.jsonl'), lines.join('\n'));
  return runOf(resultsDir(cwd), `${id}/${run}`);
}
function project(t: TestContext, entries: Line[]) {
  const cwd = tempDir(t, 'pb-pages-');
  const run = keep(cwd, entries);
  return { cwd, pages: pagesOf(resultsDir(cwd), run) };
}
const step = (st: number, t: number, ms: number, msg = '') => ({ t, k: 'step', st, ms, msg });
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
});

test('a step or a page a run does not have is refused with why, and with what it has', (t) => {
  const { cwd } = project(t, [
    step(1, 0, 100, 'open the shop'),
    kept(10, 1, 'empty'),
    step(2, 200, 100, 'type the card'),
    kept(210, 2, 'typed'),
    step(3, 400, 10, 'see it'),
  ]);
  const refusal = (ref: string) => {
    try {
      loadSnapshot(ref, cwd);
    } catch (e) {
      const { code, message, candidates, possibleCause } = e as PbError;
      return { code, message, candidates, possibleCause };
    }
    throw new Error(`${ref} was read`);
  };
  const run = 'pay-64e7b26f';
  const no = refusal(`snap:${run}.st9`);
  assert.equal(no.code, 'E_NOT_FOUND');
  assert.equal(no.message, `${run} has no step 9`);
  assert.equal(no.possibleCause, 'it ran steps 1 to 3');
  const unkept = refusal(`snap:${run}.st3`);
  assert.equal(unkept.message, `step 3 of ${run} (see it): the run kept no page after it`);
  assert.match(unkept.possibleCause!, /it is the last step/);
  // The pointers it does have, each read as it is given.
  for (const { candidates } of [no, unkept]) {
    assert.equal(candidates?.length, 1);
    assert.match(outline(loadSnapshot(candidates![0]!, cwd)), /"typed"/);
  }
  assert.match(refusal(`snap:${run}.failure`).possibleCause!, /it passed/);
});

test('why no page was kept after a step: the ones after it only looked, or one of them acted', (t) => {
  const why = (...after: Line[]) => {
    const { cwd } = project(t, [step(1, 0, 100, 'save it'), kept(10, 1, 'empty'), ...after]);
    try {
      loadSnapshot('snap:pay-64e7b26f.st1', cwd);
    } catch (e) {
      return (e as PbError).possibleCause;
    }
    return undefined;
  };
  const look = step(2, 200, 30, 'see it');
  assert.match(why(look)!, /^the steps after it only looked, and nothing appeared on the page/);
  const click = { t: 210, k: 'input', st: 2, msg: 'click button "Save" at 3,4' };
  assert.match(why(look, click)!, /^something else acted on the page before one was kept again/);
});

test("a check at a test's end has the page, or the words, the step before it left", (t) => {
  const appeared = (t0: number, ...texts: string[]) => ({
    t: t0,
    k: 'delta',
    d: { changes: texts.map((text) => ({ t: t0, text, kind: 'change' })) },
  });
  const click = (t0: number, st: number) => ({ t: t0, k: 'input', st, msg: 'click button "Save" at 3,4' });
  const kept1 = project(t, [
    step(1, 0, 100, 'save it'),
    appeared(5, 'the shop'),
    kept(10, 1, 'empty'),
    click(20, 1),
    { t: 50, k: 'frame', st: 1, page: 'Saved' },
    step(2, 120, 30, 'see it'),
  ]).pages;
  assert.match(words(pageAfter(kept1, 1))!, /"Saved"/);
  assert.match(words(pageAfter(kept1, 2))!, /"Saved"/);
  // What it is compared with is the page the click met, not the one the check left.
  assert.match(words(pageBefore(kept1, 2))!, /"empty"/);
  const noted = project(t, [
    step(1, 0, 100, 'save it'),
    appeared(5, 'the shop'),
    kept(10, 1, 'empty'),
    click(20, 1),
    appeared(60, 'Saved'),
    step(2, 120, 30, 'see it'),
  ]).pages;
  assert.equal(pageAfter(noted, 2), undefined);
  assert.deepEqual(appearedAfter(noted, 2), ['Saved']);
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

test('a step that was on no page left none, and no words, whatever is kept of the failure', (t) => {
  const { pages } = project(t, [
    step(1, 0, 100),
    kept(10, 1, 'empty'),
    { t: 90, k: 'frame', st: 1, page: 'saved' },
    step(2, 200, 100),
    { t: 210, k: 'delta', st: 2, d: { changes: [{ t: 220, kind: 'text', text: 'later' }] } },
    { t: 290, k: 'nowhere', st: 2, msg: 'the page this step was given is closed' },
    { t: 290, k: 'frame', st: 2, page: 'another', d: { aside: 'the page this step was given is closed' } },
  ]);
  assert.equal(pageAfter(pages, 2), undefined);
  assert.equal(pageBefore(pages, 2), undefined);
  assert.deepEqual(appearedAfter(pages, 2), []);
  assert.match(words(pages.aside)!, /"another"/);
  assert.equal(onNone(pages, 2), 'the page this step was given is closed');
  assert.equal(onNone(pages, 1), undefined);
  assert.match(words(pageAfter(pages, 1))!, /"saved"/, 'nor is it the page of the step before');
});

test('a step in another tab left the page of that tab, whichever was kept next', (t) => {
  const phrase = (t0: number, st: number, p: number, tab: string) => ({
    t: t0,
    k: 'phrase',
    st,
    p,
    d: { tab },
  });
  const of = (tab: string, line: Line) => ({ ...line, d: { ...(line.d as object), tab } });
  const lines = [
    step(1, 0, 100, 'type the card'),
    of('t1', kept(10, 1, 'empty')),
    phrase(90, 1, 1, 't1'),
    // Step 2 is in the other tab, and fails there; what runs after it is in the first one.
    step(2, 200, 100, 'in the "Alice" Browser, click the "Nope" Button'),
    phrase(290, 2, 4, 't2'),
    step(3, 400, 100, 'click the "Add" Button'),
    of('t1', kept(410, 3, 'typed')),
    phrase(490, 3, 6, 't1'),
  ];
  const { pages } = project(t, lines);
  assert.match(words(pageAfter(pages, 1))!, /"typed"/);
  assert.match(words(pageBefore(pages, 3))!, /"typed"/);
  assert.equal(pageAfter(pages, 2), undefined);
  // It acted on nothing in its tab, and no page of that tab was kept before.
  assert.equal(pageBefore(pages, 2), undefined);
  const told = project(t, [...lines, of('t2', { t: 1500, k: 'frame', page: "Alice's" })]).pages;
  assert.match(words(pageAfter(told, 2))!, /"Alice's"/);
  assert.match(words(pageAfter(told, 1))!, /"typed"/);
  // A step with steps in it was where the last of them was.
  const nested = project(t, [
    step(1, 0, 300, 'pay'),
    { ...step(2, 10, 200, 'in the "Alice" Browser, click the "Pay" Button'), p: 1 },
    phrase(200, 2, 2, 't2'),
    of('t1', kept(400, 0, 'typed')),
    of('t2', kept(500, 0, 'paid')),
  ]).pages;
  assert.match(words(pageAfter(nested, 1))!, /"paid"/);
});

const TYPE = 'enter "4242" into the "Card number" Textbox';
const PAY = 'click the "Pay" Button';
const OK = 'ensure the "Order placed" Text is visible';
/** A run of the test: it types, pays and checks; `extra` is a step that only this one has, before them. */
const paid = (left: string, extra?: string): Line[] => {
  const from = extra ? 1 : 0;
  return [
    ...(extra ? [step(1, 0, 10, extra), kept(5, 1, 'signed out')] : []),
    step(from + 1, 100, 50, TYPE),
    kept(110, from + 1, 'empty'),
    step(from + 2, 200, 50, PAY),
    kept(210, from + 2, 'typed'),
    step(from + 3, 300, 1000, OK),
    { t: 1400, k: 'frame', page: left },
  ];
};
const seen = (b: ReturnType<typeof baselineOfStep>) =>
  b && [
    b.said,
    ...b.pages.map((p) => /"(.*)"/.exec(p.page ? words({ file: p.page })! : '')?.[1] ?? p.texts.join('|')),
  ];

test('a step is lined up by its sentence with the last passes, and with the golden run where one is marked', (t) => {
  const cwd = tempDir(t, 'pb-baseline-');
  const results = resultsDir(cwd);
  for (const day of [1, 2, 3, 4]) keep(cwd, paid(`placed ${day}`), { day });
  keep(cwd, paid('declined'), { day: 5, status: 'failed' });
  // This run has a step the others do not: its fourth step is their third.
  const run = keep(cwd, paid('declined', 'click the "Sign in" Button'), { day: 6, status: 'failed' });
  assert.deepEqual(seen(baselineOfStep(results, run, 4)), [
    'the last 3 passes',
    'placed 4',
    'placed 3',
    'placed 2',
  ]);
  assert.deepEqual(seen(baselineOfStep(results, run, 2)), ['the last 3 passes', 'typed', 'typed', 'typed']);
  assert.equal(baselineOfStep(results, run, 1), undefined);
  keep(cwd, paid('placed for good'), { day: 1, tags: ['golden'] });
  // The last passes are asked beside it: what they show another of each time is no news.
  assert.deepEqual(seen(baselineOfStep(results, run, 4)), [
    'the golden run',
    'placed for good',
    'placed 4',
    'placed 3',
    'placed 2',
  ]);
});

test('where a passing run kept no page after a step, the words that came up are what is left of it', (t) => {
  const cwd = tempDir(t, 'pb-baseline-');
  const changes = (t: number, ...texts: string[]) => ({
    t,
    k: 'delta',
    d: { changes: texts.map((text) => ({ t, text, kind: 'change' })) },
  });
  keep(cwd, [
    step(1, 100, 50, TYPE),
    changes(120, 'a hint'),
    kept(110, 1, 'empty'),
    step(2, 200, 50, PAY),
    kept(210, 2, 'typed'),
    changes(400, 'Order placed'),
  ]);
  const run = keep(cwd, paid('declined'), { day: 4, status: 'failed' });
  const results = resultsDir(cwd);
  assert.deepEqual(seen(baselineOfStep(results, run, 2)), ['the last pass', 'Order placed']);
  // A golden run that kept its page there is alone with it: its controls are compared with nothing.
  keep(cwd, paid('placed'), { day: 2, tags: ['golden'] });
  const beside = baselineOfStep(results, run, 2);
  assert.deepEqual(seen(beside), ['the golden run', 'placed']);
  assert.equal(beside?.shoutsAlone, true);
  keep(cwd, paid('placed again'), { day: 3 });
  assert.equal(baselineOfStep(results, run, 2)?.shoutsAlone, undefined);
});

test("a live session's sentences find the test that holds the last one and lines up with the most", (t) => {
  const cwd = tempDir(t, 'pb-baseline-');
  const results = resultsDir(cwd);
  assert.equal(baselineOfSentences(results, [PAY]), undefined);
  keep(cwd, paid('placed'), { day: 1 });
  keep(cwd, [step(1, 0, 10, PAY), kept(5, 1, 'a'), step(2, 20, 10, 'go back'), kept(25, 2, 'b')], {
    day: 2,
    test: 'other',
  });
  assert.deepEqual(seen(baselineOfSentences(results, [PAY])), ['the last pass', 'b']);
  assert.deepEqual(seen(baselineOfSentences(results, [TYPE, PAY])), ['the last pass', 'placed']);
  assert.equal(baselineOfSentences(results, [TYPE, 'click the "Cancel" Button']), undefined);
});
