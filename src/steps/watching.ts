// Every test's pages are watched: the rows go into the test's run record as
// watch.ndjson, and a failed test also gets diagnosis.md, a short summary for an agent.
// PLAYBLOCKS_WATCH=0 turns it off.
import { writeFileSync } from 'node:fs';
import { type Page, type TestInfo, test } from '@playwright/test';
import { runningStep } from '../data/index.ts';
import { begins, maskPieces, maskStamp, maskText, repeated, typed, withoutTyped } from '../template/index.ts';
import { currentSettings, onBlockProfile, timelineOf } from '../settings/index.ts';
import { diagnose, setWatchMasker, Watch, type WatchRow } from '../watch/index.ts';
import { bellListens, startBell } from './bell.ts';
import { failureCopyLines, failureEvidence } from './failurecopy.ts';
import { investigationOf } from './investigate.ts';
import { recordingLines, recordPage } from './recording.ts';

setWatchMasker({
  mask: maskText,
  pieces: (texts) => maskPieces(texts),
  typed,
  withoutTyped,
  begins,
  repeated,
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
    w = new Watch({ file: ti.outputPath('watch.ndjson'), own: 'step' });
    watches.set(ti, w);
    maskedThen.set(ti, maskStamp());
  }
  return w;
}

/** Watch a page the test uses (its own, or one a step opened). Safe to call again. */
export async function watchPage(ti: TestInfo | undefined, page: Page | undefined): Promise<void> {
  if (!page || typeof page.on !== 'function') return;
  const w = testWatch(ti);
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

/** Mark the step that is running, so every row carries it. */
export function watchStep(ti: TestInfo | undefined, title: string): void {
  if (ti && watches.has(ti)) watches.get(ti)!.step(title, runningStep()?.ref);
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

/** The test running now, if any. */
function testNow(): TestInfo | undefined {
  try {
    return test.info();
  } catch {
    return undefined;
  }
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
  w?.ownInputStart();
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
  if (maskStamp() !== maskedThen.get(ti)) w.maskAgain();
  await ti.attach('watch.ndjson', {
    path: ti.outputPath('watch.ndjson'),
    contentType: 'application/x-ndjson',
  });
  if (ti.status !== ti.expectedStatus) {
    const file = ti.outputPath('diagnosis.md');
    const err = ti.errors[0];
    const lines = diagnose(w.rows, {
      title: ti.title,
      message: err?.message?.replace(/\u001b\[[0-9;]*m/g, ''),
      step: undefined,
    });
    writeFileSync(file, maskText(lines + (extra.length ? `${extra.join('\n')}\n` : '')));
    await ti.attach('diagnosis.md', { path: file, contentType: 'text/markdown' });
  }
}
