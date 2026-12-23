import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  PlaywrightTestArgs,
  PlaywrightTestOptions,
  PlaywrightWorkerArgs,
  PlaywrightWorkerOptions,
  TestInfo,
  TestType,
} from '@playwright/test';
import {
  type DataFixtures,
  data,
  expect,
  getTestScope,
  test as dataTest,
  type LongTextOptions,
  longText as rawLongText,
  rowsToRun,
  table,
  writeKept,
} from '../data/index.ts';
import {
  chooseCertificate,
  chooseProxy,
  type DoctorLine,
  networkDoctor,
  playwrightProxy,
} from '../config/index.ts';
import { PbError } from '../registry/index.ts';
import { beginTest, endTest } from '../own/index.ts';
import { dropMasks, dropMaskStore, forgetTyped, maskDeep, resolve } from '../template/index.ts';
import { writeHeldFrames } from './frames.ts';
import { finishPictures } from './pictured.ts';
import { keepProfile } from './phrasecost.ts';
import { recordDeltas, type StepMode, usePage } from './run.ts';
import { allBrowsers, closeTestSessions, registerBrowser, registerTestSession } from './session.ts';
import { closeTestApps } from './apps.ts';
import { coverRunnersPictures } from './maskshot.ts';
import { ensureProfile } from './profiles.ts';
import { settleBackground } from './background.ts';
import { afterEnd, softFail } from './outcome.ts';
import { runAfterTest } from './pacing.ts';
import { diagnoseUpTo, finishWatch, watchPage } from './watching.ts';
import { finishRecording } from './recording.ts';
import { finishAudits } from './auditblock.ts';
import { launchProfile, runMasterBody, startSettings } from '../settings/index.ts';
import { releaseTestLocks } from './lock.ts';
import { dropNewFiles } from './newfile.ts';
import { currentSettings, settingsByBlocks, timelineOf, triggersInForce } from '../settings/index.ts';
import { feedOf } from '../watch/index.ts';
import { closeMachineClients, remoteConnectOptions, remoteTestEnd, remoteTestStart } from './remote.ts';
import {
  triggerTestEnd,
  triggerTestStart,
  triggersHere,
  unwatchStep,
  watchLoads,
  watchStep,
} from './triggers.ts';
import { answerBlockedPages } from './blocked.ts';

interface StepFixtures {
  /** Internal: what every test starts and ends with, whether it asks for a page or not. */
  _pbTest: undefined;
  /** "human" (default) or "full"; set per project in playwright.config.ts: use: { playblocksMode: 'full' }. */
  playblocksMode: StepMode;
}

/** In an ordered suite, what this test saved goes into the suite map, under its run step. */
function recordForSuite(info: TestInfo): void {
  const file = process.env.PLAYBLOCKS_SUITE_MAP;
  const name = process.env.PLAYBLOCKS_SUITE_STEP;
  if (!file || !name || !existsSync(file)) return;
  try {
    const map = JSON.parse(readFileSync(file, 'utf8'));
    const saved = getTestScope(info)?.map.values() ?? {};
    map.tests[name] = {
      ...(map.tests[name] ?? {}),
      saved: writeKept(saved),
      status: info.status,
    };
    writeFileSync(file, JSON.stringify(map, null, 1));
  } catch {
    // The suite map is a convenience for later tests; never fail the test over it.
  }
}

/** Playwright's test with scoped data and the page registered for pb(). */
// Records are written by PlayBlocks' reporter; a --reporter on the command line replaces the
// config's reporters, and with them the records, as a config not made with defineConfig may leave it out.
// Said once per worker.
let recordsChecked = false;
function warnIfNoRecords(info: TestInfo): void {
  if (recordsChecked) return;
  recordsChecked = true;
  const names = (info.config.reporter ?? []).map((r) => String(Array.isArray(r) ? r[0] : r));
  const ours = names.some(
    (n) =>
      /playblocks[\\/]reporter|records[\\/]reporter\.[cm]?[jt]s$|^playblocks\/reporter$/.test(n) ||
      n === REPORTER_PATH,
  );
  if (!ours)
    process.emitWarning(
      `PlayBlocks records are off: the reporters (${names.join(', ') || 'none'}) do not include PlayBlocks' own, so no run records, dashboard or triage for this run. A --reporter on the command line replaces the config's; add 'playblocks/reporter' to keep them (--reporter line,playblocks/reporter).`,
      { code: 'PLAYBLOCKS_NO_RECORDS' },
    );
}

/** Clean-up when a run starts: one worker per launch, by the root profile's cleanUp setting. */
function pruneOldRecords(info: TestInfo): void {
  const id = process.env.PLAYBLOCKS_LAUNCH_ID;
  if (!id) return;
  const root = info.config.configFile ? dirname(info.config.configFile) : info.config.rootDir;
  const dir = process.env.PLAYBLOCKS_RESULTS_DIR
    ? resolvePath(root, process.env.PLAYBLOCKS_RESULTS_DIR)
    : join(root, RESULTS_DIR);
  try {
    // The root profile's cleanUp setting.
    cleanUp(root, dir, 'run', { launch: id });
  } catch (e) {
    process.emitWarning(`old run records were not pruned: ${(e as Error).message}`, {
      code: 'PLAYBLOCKS_PRUNE',
    });
  }
}

/**
 * What a failed test keeps of its pages: its audits are finished, the page its failure was on is kept as
 * a frame and the composite, as it was read when it failed, and the failure recording is saved.
 */
async function keepFailure(info: TestInfo, own?: Page): Promise<void> {
  await finishAudits(info).catch(() => undefined);
  const { page, read, at, stopped, aside } = failedPages(info, own);
  // Secrets typed into the pages' fields are masked in every file about the failure.
  for (const p of new Set([own, page])) await maskFieldSecrets(p, info).catch(() => 0);
  await keepFailureCopy(info, page, { held: read, aside }).catch(() => undefined);
  if (stopped) await keepStoppedAt(info, stopped).catch(() => undefined);
  await finishRecording(info).catch(() => undefined);
  diagnoseUpTo(info, at);
}

/** The pages open now in the browsers of a test. */
const openPages = (info: TestInfo): Page[] =>
  allBrowsers(info).sessions.flatMap((s) => s.pages.filter((p) => !p.isClosed()));

const ended = new WeakSet<TestInfo>();
/** When each test began, its hooks and fixtures with it: its time counts from there. */
const began = new WeakMap<TestInfo, number>();
/** When a test's time is over, which began then. */
const timeOver = (info: TestInfo, from: number): number =>
  info.timeout ? from + info.timeout : Number.POSITIVE_INFINITY;

/**
 * A test ends, while its pages are open: whichever of the fixtures that hold them is given up first
 * asks. What the test left runs on the pages as it left them: its background runs finish (and a lost
 * failure is told), then its cleanups run, and what one of these leaves in its turn, until nothing is
 * left; asked again, what a fixture given up since has left. The first failure, the test's own or one of
 * these, is kept at once, before anything else touches its page.
 */
async function endOfTest(info: TestInfo, own?: Page, context = own?.context()): Promise<void> {
  const first = !ended.has(info);
  ended.add(info);
  if (first) {
    unwatchStep(getTestScope(info)!);
    triggerTestEnd(info);
    // What Playwright pictured of the open pages as the test ended, while they are as it saw them.
    const open = [...(context?.pages() ?? []), ...openPages(info)];
    await coverRunnersPictures(info, [...new Set(open)]).catch(() => undefined);
  }
  let kept = !first;
  const keep = async () => {
    if (kept || info.status === info.expectedStatus) return;
    kept = true;
    await keepFailure(info, own);
  };
  await keep();
  const settle = async (from: number) => {
    for (const e of await settleBackground(info, timeOver(info, from))) softFail(e);
    await keep();
  };
  await settle(began.get(info) ?? Date.now());
  // What a cleanup leaves in its turn has that long again.
  await afterEnd(async () => {
    while (await runAfterTest(info, keep)) await settle(Date.now());
  });
  if (!first) return;
  if (own) {
    // What the test added, removed or changed in cookies and storage.
    await stateAtEnd(own.context()).catch(() => undefined);
    // The last changes on the page since its last picture.
    await recordDeltas(own).catch(() => undefined);
  }
  await finishAudits(info).catch(() => undefined);
  await finishRecording(info).catch(() => undefined);
  // Asked once more, so that what a page's script made of a typed secret at the very end is known to
  // be one before the test's rows are written and the runner's own files are masked.
  for (const p of openPages(info)) await feedOf(p).stamp();
}

let doctorLines: Promise<DoctorLine[]> | undefined;

/**
 * Say in the run log which proxy and certificate entries are used, and where they came from; once per
 * worker, the cheap checks (certificates expiring soon, a named proxy that does not answer), whose
 * warnings go into each test's log.
 */
async function noteNetwork(): Promise<void> {
  try {
    const st = currentSettings().network;
    // Its own kind of event: in the run record, not among the test's log lines.
    recordEvent({
      type: 'network',
      proxy: chooseProxy(st).source,
      certificates: chooseCertificate(st).source,
    });
    doctorLines ??= networkDoctor(st, { reach: st.proxies[st.proxy] !== 'system' }).catch(() => []);
    for (const l of await doctorLines)
      if (l.level !== 'ok') recordEvent({ type: 'network', level: l.level, text: l.text, fix: l.fix });
  } catch (e) {
    recordEvent({ type: 'network', level: 'error', text: (e as Error).message });
  }
}

/** PlayBlocks' `test`: Playwright's, with the data fixtures and the steps' own. */
export const test: TestType<
  PlaywrightTestArgs & PlaywrightTestOptions & DataFixtures & StepFixtures,
  PlaywrightWorkerArgs & PlaywrightWorkerOptions
> = dataTest.extend<StepFixtures>({
  playblocksMode: ['human', { option: true }],
  // Remote mode: with runOn in force when the worker starts, its browsers run on the
  // chosen machine, through a tunnel to the Playwright server behind its machine server.
  connectOptions: [
    async ({ connectOptions, launchOptions, channel, headless, playwright, browserName }, use) => {
      if (connectOptions) return use(connectOptions);
      const remote = await remoteConnectOptions(
        // As Playwright's own browser fixture sends them to a remote server.
        { ...(launchOptions as Record<string, unknown>), ...(channel ? { channel } : {}), headless },
        playwright[browserName] as never,
      );
      await use(remote ?? connectOptions);
      await closeMachineClients();
    },
    { scope: 'worker' },
  ],
  _pbTest: [
    async ({ browser }, use, info) => {
      began.set(info, Date.now());
      beginTest();
      registerBrowser(info, browser);
      warnIfNoRecords(info);
      // The root profile's settings given by references are filled for this test, or it does not start.
      await startSettings(getTestScope(info)!);
      // The master block's body runs first, inside the master block, then that of a profile the launch
      // switches on, in the launch block: every test runs nested in both.
      await runMasterBody(info, launchProfile());
      // Which proxy and certificates this test uses, and where they came from.
      await noteNetwork();
      // On a machine: the test's slot by priority, and its desktop when it controls one.
      await remoteTestStart(info);
      pruneOldRecords(info);
      // Triggers: delays count from here; a "test time" watchdog watches the test.
      const testScope = getTestScope(info)!;
      {
        const { triggers, definedAt } = triggersInForce(testScope);
        const placed = triggersHere(triggers, definedAt);
        triggerTestStart(info);
        answerBlockedPages(info, placed);
        const dogs = triggersHere(triggers, definedAt).filter((x) => x.item.on === 'test time');
        if (dogs.length) watchStep(testScope, dogs, info);
      }
      try {
        await use(undefined);
      } finally {
        // A test that asked for no page of its own still has the browsers its steps opened.
        await endOfTest(info);
        // The pages and pictures its steps kept go into its run record now, without any secret it knows.
        await writeHeldFrames(info).catch(() => {});
        await finishPictures(info).catch(() => {});
        recordForSuite(info);
        // What the reporter needs to keep and scan this test: its timeline (the density the record
        // states), the signals and the visual settings, as the test's own blocks have them; what a line
        // changed on the way is told where it did.
        try {
          const st = settingsByBlocks(testScope);
          const tl = timelineOf(st);
          recordEvent({
            type: 'signals-settings',
            signals: st.signals,
            signalScan: st.signalScan,
            visual: { ...st.visual, keepPictures: tl.keepPictures },
            timeline: tl,
          });
        } catch {}
        // The publish block: the test's own, the run's, and the local dashboard,
        // noted in the record; the reporter publishes once the record is written.
        try {
          notePublishAtTestEnd(testScope);
        } catch (e) {
          process.emitWarning(`publishing was not noted: ${(e as Error).message}`, {
            code: 'PLAYBLOCKS_PUBLISH',
          });
        }
        // An error thrown outside every step: Playwright's own reports show it without its secrets.
        info.errors.forEach((e, i) => {
          info.errors[i] = maskDeep(e);
        });
        await finishWatch(info).catch(() => {});
        await keepProfile(info).catch(() => {});
        // The test's own masked values leave the mask map; the run's stay.
        const own = getTestScope(info);
        if (own) {
          forgetTyped(own);
          dropMasks(own);
          // The texts behind its mask keys go with it too.
          dropMaskStore(own);
        }
        // What PlayBlocks itself cost the test outside its phrases, and what it did for a phrase after
        // the phrase's entry was written.
        recordEvent({ type: 'own', ...endTest() });
        await closeTestSessions(info);
        dropNewFiles(info);
        // Apps the test launched are closed; windows it only found stay open.
        await closeTestApps(info);
        // The locks the test held for itself (the machine's desktop) go with it.
        releaseTestLocks(info);
        // Its slot and lease on a machine go back; how it went feeds the machine's record.
        await remoteTestEnd(info).catch(() => undefined);
        dropUnread(info);
      }
    },
    { auto: true },
  ],
  // The proxy map's chosen entry for the test's own browser ("system": the machine's own, unchanged).
  contextOptions: async ({ contextOptions }, use) => {
    let proxy: ReturnType<typeof playwrightProxy>;
    try {
      proxy = playwrightProxy(currentSettings().network);
    } catch {
      proxy = undefined;
    }
    await use(proxy && !contextOptions?.proxy ? { ...contextOptions, proxy } : contextOptions);
  },
  // A test that takes a context and opens its pages itself: they close with the context.
  context: async ({ context }, use, info) => {
    await use(context);
    await endOfTest(info, undefined, context);
  },
  page: async ({ page, browser }, use, info) => {
    usePage(page, info);
    watchLoads(page);
    // The page is watched by the rules in force (which fields hold a secret); what is wrong with a
    // profile is said by the first step.
    try {
      ensureProfile(currentSettings().profile);
    } catch {}
    // Canvas text, where the settings in force switch it on, is noted as it is drawn, so from
    // before the first page loads; the change log is kept from here too (the change feed's
    // observer, in a world of its own), so it covers the first page from its first moment.
    await canvasTextHere(page);
    await recordChanges(page);
    await watchPage(info, page);
    registerTestSession(info, page, browser);
    // What the context already holds before the test (principle 15), by name and hash.
    await stateAtStart(page.context()).catch(() => undefined);
    await use(page);
    await endOfTest(info, page);
    try {
      const st = currentSettings();
      // The ReportPortal block's pictures choice as this test has it (a test or its blocks may
      // override the run's): its reporter reads it from this annotation.
      if (st.reportPortal !== 'off' && st.reportPortal.pictures)
        info.annotations.push({ type: RP_PICTURES_ANNOTATION, description: st.reportPortal.pictures });
    } catch {}
  },
});

export { expect };
import { cleanUp, dropUnread, recordEvent, REPORTER_PATH, RESULTS_DIR } from '../records/index.ts';
import { canvasTextHere } from './canvastext.ts';
import { RP_PICTURES_ANNOTATION } from './rpannotation.ts';
import { failedPages } from './failedpage.ts';
import { keepFailureCopy, keepStoppedAt, maskFieldSecrets } from './failurecopy.ts';
import { stateAtEnd, stateAtStart } from './teststate.ts';
import { notePublishAtTestEnd } from './publishblock.ts';
import { recordChanges } from './tense.ts';

import type { APIRequestContext, Browser, BrowserContext, Page } from '@playwright/test';

/** What a row test receives (Playwright needs the fixtures named, so these are the usual ones). */
interface RowFixtures {
  page: Page;
  context: BrowserContext;
  browser: Browser;
  request: APIRequestContext;
}
type Fixtures = RowFixtures;

/**
 * Run a test once for each row of some data: each row is its own
 * Playwright test, starting clean and listed separately in the report. The rows are a list of
 * records, a table (rows of cells, header on top), or a data key read from the data tree. The title
 * is a template over the row ({{row.name}} or {{name}}); inside, {{row}} and {{row.name}} read it.
 */
export function eachRow<R extends Record<string, unknown>>(
  rows: R[] | unknown[][] | string,
  title: string,
  fn: (args: Fixtures & { row: R }, testInfo: TestInfo) => Promise<void>,
): void {
  const list = (
    typeof rows === 'string'
      ? resolve(`{{data:${rows}}}`)
      : Array.isArray(rows) && rows.every((r) => Array.isArray(r))
        ? table(rows as unknown[][])
        : rows
  ) as R[] | null;
  if (!Array.isArray(list))
    throw new PbError(
      'E_INPUT',
      `no rows to run: ${typeof rows === 'string' ? `nothing in the data tree at "${rows}"` : 'not a list'}`,
      {
        possibleCause:
          'this may be because the rows are not a list of records, a table, or a data key that holds one',
      },
    );
  const seen = new Map<string, number>();
  const define = testAtCaller();
  // Rows to run (PLAYBLOCKS_ROWS, or playblocks test --rows): only those, counted from 1.
  const only = rowsToRun();
  list.forEach((row, i) => {
    if (only && !only.has(i + 1)) return;
    let t = String(resolve(title, { values: { ...row, row } }));
    // Two rows with one title would clash in Playwright: the later ones say which row they are.
    const n = (seen.get(t) ?? 0) + 1;
    seen.set(t, n);
    if (n > 1) t = `${t} (row ${i + 1})`;
    define(t, async ({ page, context, browser, request }, testInfo) => {
      // A row switched off stays listed, as skipped.
      testInfo.skip(!!(row as Record<string, unknown>).$skip, 'this row is switched off');
      data.scope.set('row', row);
      await fn({ page, context, browser, request, row }, testInfo);
    });
  });
}

type TestBody = (args: RowFixtures, testInfo: TestInfo) => Promise<void>;

/**
 * test(), placed at the line that called eachRow, so the report lists each row test in the spec
 * file and line that made it (and suites pick it by folder). Playwright takes a test's place from
 * the frame that calls test(); its internal test type takes the place as an argument. When that
 * internal is not there (another Playwright version), the test is created normally.
 */
function testAtCaller(): (title: string, body: TestBody) => void {
  const here = import.meta.filename ?? '';
  const frames = (new Error().stack ?? '').split('\n').slice(1);
  const caller = frames
    .map((f) => /\(?((?:file:\/\/)?[^()\s]+?):(\d+):(\d+)\)?\s*$/.exec(f))
    .find((m) => m && !m[1].endsWith(here.split(/[\\/]/).pop()!) && !m[1].includes('node:'));
  const sym = Object.getOwnPropertySymbols(test).find((x) => x.description === 'testType');
  const impl = sym
    ? (test as unknown as Record<symbol, { _createTest?: (...a: unknown[]) => void }>)[sym]
    : undefined;
  if (!caller || typeof impl?._createTest !== 'function')
    return (t, body) => test(t, body as unknown as Parameters<typeof test>[2]);
  const file = caller[1].startsWith('file://') ? fileURLToPath(caller[1]) : caller[1];
  const location = { file, line: Number(caller[2]), column: Number(caller[3]) };
  return (t, body) => impl._createTest!('default', location, t, body);
}

/** Long text, literal by default; references: true resolves its {{ }} when it is made. */
export function longText(text: string, opts?: LongTextOptions): string;
export function longText(
  text: string,
  opts: LongTextOptions & { encoding: NonNullable<LongTextOptions['encoding']> },
): Buffer;
export function longText(text: string, opts: LongTextOptions = {}): string | Buffer {
  const o: LongTextOptions = {
    ...opts,
    references: opts.references === true ? (t: string) => String(resolve(t) ?? '') : opts.references,
  };
  return (rawLongText as (t: string, o: LongTextOptions) => string | Buffer)(text, o);
}
