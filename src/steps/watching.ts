// Every test's pages are watched: the rows go into the test's run record as
// watch.ndjson, and a failed test also gets diagnosis.md, a short summary for an agent.
// PLAYBLOCKS_WATCH=0 turns it off.
import { writeFileSync } from 'node:fs';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Page, TestInfo } from '@playwright/test';
import { currentTestInfo as testNow, onStepRun, runningStep } from '../data/index.ts';
import {
  begins,
  cutWords,
  followAgain,
  followKnown,
  hearAgain,
  maskPieces,
  maskStamp,
  maskText,
  repeated,
  typed,
  withoutTyped,
  withoutValue,
  withoutWords,
} from '../template/index.ts';
import { eventsAfter, onCutSecrets, recordEvent, type TextRow } from '../records/index.ts';
import { currentSettings, onBlockProfile, timelineOf } from '../settings/index.ts';
import { diagnose, setWatchMasker, Watch, type WatchRow, type WatchStep } from '../watch/index.ts';
import { bellListens, startBell } from './bell.ts';
import { goneTo } from './focus.ts';
import { keptWords } from './frames.ts';
import { failureCopyLines, failureEvidence } from './failurecopy.ts';
import { investigationOf } from './investigate.ts';
import { recordingLines, recordPage } from './recording.ts';
import { tabsHere } from './session.ts';

/**
 * Texts that stand in a row on a page, a part of it and the words round it, as each test's change feed told of
 * them: what is said to be a secret only later may be cut between them, and nobody finds it in a part by itself.
 */
const inRows = new WeakMap<TestInfo, Map<string, string[]>>();
const ROWS_MOST = 5000;
function keepRow(texts: string[]): void {
  const ti = testNow();
  if (!ti) return;
  const rows = inRows.get(ti) ?? new Map<string, string[]>();
  inRows.set(ti, rows);
  if (rows.size < ROWS_MOST) rows.set(texts.join('\0'), texts);
}

setWatchMasker({
  mask: maskText,
  without: withoutValue,
  pieces: (texts) => {
    keepRow(texts);
    return maskPieces(texts);
  },
  typed,
  withoutTyped,
  begins,
  repeated,
  follow: followKnown,
});

const watches = new WeakMap<TestInfo, Watch>();
/** What was masked as each test's watch began: a row may say what is known to be a secret only later. */
const maskedThen = new WeakMap<TestInfo, number>();
const off = () => process.env.PLAYBLOCKS_WATCH === '0';

/** The test's watch (made on first use). */
function testWatch(ti: TestInfo | undefined): Watch | undefined {
  if (!ti || off()) return undefined;
  let w = watches.get(ti);
  if (!w) {
    w = new Watch({ file: ti.outputPath('watch.ndjson'), own: 'step', stepOf: (...at) => stepOn(ti, ...at) });
    watches.set(ti, w);
    maskedThen.set(ti, maskStamp());
  }
  return w;
}

/** The pages the reporter was told of. */
const toldOf = new WeakSet<Page>();

/** Watch a page the test uses (its own, or one a step opened). Safe to call again. */
export async function watchPage(ti: TestInfo | undefined, page: Page | undefined): Promise<void> {
  if (!page || typeof page.on !== 'function') return;
  const w = testWatch(ti);
  const step = runningStep();
  if (step && !openedIn.has(page)) openedIn.set(page, step.ref);
  // Playwright's trace calls the page so: the reporter asks there which of its pages somebody saw.
  if (ti && w && !toldOf.has(page))
    recordEvent({ type: 'watched', page: (page as Page & { _guid?: string })._guid, in: ti.outputPath() });
  toldOf.add(page);
  await w?.attach(page);
  // The timeline in force for the test from its page's start (the master block, the launch block).
  await watchDensity(ti);
  // The bell for something that appears while a step acts or waits.
  if (w && ti) startBell(ti, w, page);
  // The failure recording, when the setting asks for it.
  await recordPage(ti, page).catch(() => undefined);
}

/** The rows of the test's pages after one (all of them with none given). */
export const watchRows = (ti: TestInfo, after = 0): WatchRow[] =>
  watches.get(ti)?.rows.filter((r) => r.seq > after) ?? [];

/** The page a row of the test's pages comes from. */
export const pageOfRow = (ti: TestInfo, row: WatchRow): Page | undefined => watches.get(ti)?.pageOf(row);

/** The last row that has to do with each test's failure. */
const upTo = new WeakMap<TestInfo, number>();

/**
 * The failure is kept now: what the pages do from here on (the test's cleanups) has nothing to do with it,
 * nor what they did from the first step that began after it (a hook's), where it is known when that was.
 */
export function diagnoseUpTo(ti: TestInfo, failedAt?: string): void {
  const rows = watches.get(ti)?.rows;
  if (!rows) return;
  const next = failedAt === undefined ? undefined : rows.find((r) => r.kind === 'step' && r.at > failedAt);
  upTo.set(ti, next ? next.seq - 1 : (rows.at(-1)?.seq ?? 0));
}

/** A step that runs now, and the tabs it is at: the one it acts in, then the one it goes back to. */
interface Running extends WatchStep {
  tabs: () => (Page | undefined)[];
}
/** The steps of each test that run now, in the order they began. */
const running = new WeakMap<TestInfo, Set<Running>>();
/** The step each page was opened in. */
const openedIn = new WeakMap<Page, number>();

onStepRun(({ title, ref }) => {
  const ti = testNow();
  if (!ti) return () => {};
  const here = AsyncLocalStorage.snapshot();
  const step: Running = { title, ref, at: Date.now(), tabs: () => here(() => tabsHere(ti)) };
  const all = running.get(ti) ?? new Set();
  running.set(ti, all.add(step));
  watches.get(ti)?.begins(title);
  return () => void all.delete(step);
});

/**
 * The step a page's rows are of: the innermost that runs there now, a step that acts there before one that
 * will come back to it, else the one that opened it. A page that another one opened (a popup, a link's new
 * tab) is of the step on that one, until a step has gone to it. Where there is none, what the page does is of
 * no step, whichever other tab of its browser one is in.
 */
function stepOn(ti: TestInfo, page: Page, opener?: Page): WatchStep | undefined {
  const all = [...(running.get(ti) ?? [])].reverse().map((step) => ({ step, tabs: step.tabs() }));
  const on = (p: Page) => all.find(({ tabs }) => tabs[0] === p) ?? all.find(({ tabs }) => tabs[1] === p);
  const found =
    on(page) ??
    (opener && !goneTo(page) ? on(opener) : undefined) ??
    all.find(({ step }) => step.ref === openedIn.get(page));
  return found?.step;
}

/**
 * The step's density on its watch: at dense each request's async stack is kept, so its row says
 * who started it (the step's input, or the background). Read once the step's own profile is on.
 */
export async function watchDensity(ti: TestInfo | undefined = testNow()): Promise<void> {
  const w = ti && watches.get(ti);
  if (!w) return;
  let dense = false;
  try {
    dense = timelineOf(currentSettings()).density === 'dense';
  } catch {}
  await w.keep(dense).catch(() => undefined);
}

// A block's own profile may change the timeline: the test's watch follows it from then on.
onBlockProfile(() => void watchDensity().catch(() => undefined));

/**
 * A step's input on its page: the rows and requests it causes are the step's, not the person's, and
 * the page's bell listens for what the input brings up.
 */
export async function stepInput<T>(page: Page, fn: () => Promise<T>): Promise<T> {
  const ti = testNow();
  const w = ti && watches.get(ti);
  w?.ownInputStart(page);
  bellListens(page, true);
  try {
    return await fn();
  } finally {
    w?.ownInputEnd();
    bellListens(page, true);
  }
}

/**
 * Every failed test (a rule for all of PlayBlocks): when no known cause explains it, or
 * the sources disagree, or something could not be checked, a "needs investigation" marker goes into
 * its record (investigate.json, attached) and its diagnosis.
 */
async function markInvestigation(ti: TestInfo): Promise<string[]> {
  if (ti.status === ti.expectedStatus) return [];
  const { evidence, files } = failureEvidence(ti);
  const inv = investigationOf(
    ti.errors.map((e) => (e.message ?? '').replace(/\u001b\[[0-9;]*m/g, '')),
    evidence,
    files,
  );
  if (!inv) return [];
  const file = ti.outputPath('investigate.json');
  writeFileSync(file, maskText(JSON.stringify(inv, null, 1)));
  await ti
    .attach('needs investigation', { path: file, contentType: 'application/json' })
    .catch(() => undefined);
  return [
    '',
    '### Needs investigation',
    '',
    ...inv.why.map((w) => `- ${w}`),
    ...(inv.known.length ? [`- Known: ${inv.known.join('; ')}`] : []),
    '',
  ];
}

/**
 * What a test's pages said is heard again with the secrets it knows by now, before anything the test's end writes
 * is masked. What was typed in plain and kept secret by a later line may stand there up to some letter; and a page
 * may have said one in its own way in its address, in its console or between two looks alone, or letter by letter.
 */
export function hearPagesAgain(ti: TestInfo): void {
  const w = watches.get(ti);
  hearAgain(function* () {
    for (const e of eventsAfter(0).events)
      if (e.type === 'delta') for (const { t, ...said } of e.changes as { t: number }[]) yield [t, said];
      else if (e.type === 'around') for (const { t, texts } of e.around as TextRow[]) yield [t, texts];
      else if (e.kind === 'noticed') yield [e.at as number, e.msg];
    for (const { at, ...row } of w?.rows ?? []) yield [Date.parse(at), row];
    yield* keptWords(ti);
  });
  if (!w || maskStamp() === maskedThen.get(ti)) return;
  followAgain();
  w.hearAgain();
}

/** At the end of a test: attach the rows, and a diagnosis when it failed. */
export async function finishWatch(ti: TestInfo): Promise<void> {
  const w = watches.get(ti);
  const extra = [
    ...recordingLines(ti),
    ...failureCopyLines(ti),
    ...(await markInvestigation(ti).catch(() => [])),
  ];
  if (!w || !w.seq) {
    if (w) watches.delete(ti);
    // No watch rows (watching off), but a failure recording: its own short diagnosis.
    if (extra.length && ti.status !== ti.expectedStatus) {
      const file = ti.outputPath('diagnosis.md');
      writeFileSync(file, maskText(`# ${ti.title}\n${extra.join('\n')}\n`));
      await ti.attach('diagnosis.md', { path: file, contentType: 'text/markdown' });
    }
    return;
  }
  watches.delete(ti);
  if (maskStamp() !== maskedThen.get(ti)) {
    const cut = [...new Set([...(inRows.get(ti)?.values() ?? [])].flatMap((texts) => cutWords(texts)))];
    w.maskAgain((text) => withoutWords(text, cut));
    onCutSecrets(cut);
  }
  await ti.attach('watch.ndjson', {
    path: ti.outputPath('watch.ndjson'),
    contentType: 'application/x-ndjson',
  });
  if (ti.status !== ti.expectedStatus) {
    const file = ti.outputPath('diagnosis.md');
    const err = ti.errors[0];
    const last = upTo.get(ti) ?? w.seq;
    const lines = diagnose(
      w.rows.filter((r) => r.seq <= last),
      {
        title: ti.title,
        message: err?.message?.replace(/\u001b\[[0-9;]*m/g, ''),
        step: undefined,
      },
    );
    writeFileSync(file, maskText(lines + (extra.length ? `${extra.join('\n')}\n` : '')));
    await ti.attach('diagnosis.md', { path: file, contentType: 'text/markdown' });
  }
}
