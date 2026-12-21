// Every test's pages are watched: the rows go into the test's run record as
// watch.ndjson, and a failed test also gets diagnosis.md, a short summary for an agent.
// PLAYBLOCKS_WATCH=0 turns it off.
import { writeFileSync } from 'node:fs';
import { type Page, type TestInfo, test } from '@playwright/test';
import { maskText } from '../template/index.ts';
import { currentSettings, onBlockProfile, timelineOf } from '../settings/index.ts';
import { diagnose, setWatchMasker, Watch } from '../watch/index.ts';
import { failureCopyLines, failureEvidence } from './failurecopy.ts';
import { investigationOf } from './investigate.ts';
import { recordingLines, recordPage } from './recording.ts';

setWatchMasker(maskText);

const watches = new WeakMap<TestInfo, Watch>();
const off = () => process.env.PLAYBLOCKS_WATCH === '0';

/** The test's watch (made on first use). */
function testWatch(ti: TestInfo | undefined): Watch | undefined {
  if (!ti || off()) return undefined;
  let w = watches.get(ti);
  if (!w) {
    w = new Watch({ file: ti.outputPath('watch.ndjson'), own: 'step' });
    watches.set(ti, w);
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
  // Something notable appeared: its picture and composite at once, while it shows.
  if (w && ti && !onAppear.has(page)) {
    onAppear.add(page);
    w.onRow((row) => {
      if (row.kind === 'dom' && row.sub === 'appeared')
        void captureAppeared(ti, page, `${row.role ?? ''} ${row.target ?? ''}`.trim()).catch(() => undefined);
    });
  }
  // The failure recording, when the setting asks for it.
  await recordPage(ti, page).catch(() => undefined);
}

const onAppear = new WeakSet<Page>();
const lastComposite = new WeakMap<Page, number>();

/**
 * The picture (always, capped by the page side at one per 300 ms) and the page (at most once
 * every 2 s) when something just appeared. The picture joins the step pictures on the timeline; the
 * page is kept as a frame of the run record and gives the page's style fingerprint.
 */
async function captureAppeared(ti: TestInfo, page: Page, what: string): Promise<void> {
  if (page.isClosed()) return;
  const { attachScreenshot } = await import('./run.ts');
  let s: ReturnType<typeof currentSettings> | undefined;
  try {
    s = currentSettings();
  } catch {}
  if (s && !timelineOf(s).keepPictures && s.visual.score === false) return;
  await attachScreenshot(page, `appeared: ${what}`.slice(0, 160));
  const t = Date.now();
  if (t - (lastComposite.get(page) ?? 0) < 2000) return;
  lastComposite.set(page, t);
  const { BrowserDriver, frameDrawing } = await import('../driver-browser/index.ts');
  const { frameOf, Snapshot, styleFingerprint } = await import('../snapshot/index.ts');
  const { recordEvent } = await import('../records/index.ts');
  const { maskText } = await import('../template/index.ts');
  const { keepFrame } = await import('./frames.ts');
  const driver = new BrowserDriver(page);
  const read = await driver.read();
  const file = read.file();
  recordEvent({ type: 'style', ...styleFingerprint(new Snapshot(file).nodes) });
  // The page while it shows, kept as a frame of the run record like every kept page.
  const { drawing, assets } = await frameDrawing(page, read.drawn, read.sheets);
  const frame = frameOf({ ...file, html: maskText(file.html) }, drawing);
  await keepFrame(ti, { frame, assets, ms: Date.now() - t }, { name: `when ${what} appeared`.slice(0, 160) });
}

/** Mark the step that is running, so every row carries it. */
export function watchStep(ti: TestInfo | undefined, title: string): void {
  if (ti && watches.has(ti)) watches.get(ti)!.step(title);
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

/** A step's input on its page: the rows and requests it causes are the step's, not the person's. */
export async function stepInput<T>(fn: () => Promise<T>): Promise<T> {
  const ti = testNow();
  const w = ti && watches.get(ti);
  w?.ownInputStart();
  try {
    return await fn();
  } finally {
    w?.ownInputEnd();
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
      writeFileSync(file, `# ${ti.title}\n${extra.join('\n')}\n`);
      await ti.attach('diagnosis.md', { path: file, contentType: 'text/markdown' });
    }
    return;
  }
  watches.delete(ti);
  await ti.attach('watch.ndjson', {
    path: ti.outputPath('watch.ndjson'),
    contentType: 'application/x-ndjson',
  });
  if (ti.status !== ti.expectedStatus) {
    const file = ti.outputPath('diagnosis.md');
    const err = ti.errors[0];
    writeFileSync(
      file,
      diagnose(w.rows, {
        title: ti.title,
        message: err?.message?.replace(/\u001b\[[0-9;]*m/g, ''),
        step: undefined,
      }) + (extra.length ? `${extra.join('\n')}\n` : ''),
    );
    await ti.attach('diagnosis.md', { path: file, contentType: 'text/markdown' });
  }
}
