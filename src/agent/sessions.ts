// Live sessions: one browser page (or, later, desktop window) per session, with its
// latest snapshot, console logs, and network log.
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { join } from 'node:path';
import type { Browser, BrowserContext, CDPSession, Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { currentScope, getWorkerScope, ownRunFolder, runInScope, Scope } from '../data/index.ts';
import type { Driver } from '../driver/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { PbError } from '../registry/index.ts';
import {
  checkSettings,
  currentSettings,
  FROM_OUTSIDE,
  type Density,
  joinSettings,
  replaceSettings,
  runReachOf,
  type Settings,
  type SettingsPatch,
  timelineOf,
  unreadBySession,
} from '../settings/index.ts';
import {
  applyOverrides,
  type FrameBase,
  frameFile,
  keepSessionAgain,
  keepSessionIndex,
  type SessionSnapshot,
  packFrame,
  Snapshot,
  sessionStore,
  storeFrame,
} from '../snapshot/index.ts';
import {
  Answers,
  keptFrame,
  keptWindow,
  maskedFile,
  needNamed,
  toldPage,
  windowHolds,
  withThresholds,
} from '../steps/index.ts';
import { halfTyped, maskStamp, onBeginnings } from '../template/index.ts';
import { Watch } from '../watch/index.ts';
import { armDenseExceptions } from './livepage.ts';
import { told, toldRow } from './told.ts';

interface LogEntry {
  at: number;
  type: string;
  text: string;
}

interface NetEntry {
  at: number;
  method: string;
  url: string;
  status?: number;
  type: string;
  failed?: string;
}

export interface Session {
  id: string;
  kind: 'browser' | 'desktop';
  driver: Driver;
  page?: Page;
  context?: BrowserContext;
  browser?: Browser;
  /** Latest snapshot. A ref of a capture from outside stays the element's while it lives. */
  last?: Snapshot;
  /** The latest snapshot's id (`s1-3`) and its frame in the session's store. */
  lastId?: string;
  lastFile?: string;
  snaps: number;
  /** The frame each snapshot of the session is, in order; the next is kept as changes against the last. */
  frames: SessionSnapshot[];
  base?: FrameBase;
  /** Which masks what it kept was written with (`maskAgain`). */
  maskedAt?: number;
  logs: LogEntry[];
  network: NetEntry[];
  /** The page's event stream: console, errors, network, input, DOM,... */
  watch?: Watch;
  /** One DevTools session for commands and subscriptions. Not one per call. */
  cdp?: CDPSession;
  /** How many DevTools sessions this page has opened. */
  cdpOpens: number;
  cdpDomains?: Set<string>;
  cdpSubs?: Map<string, (params: unknown) => void>;
  /** Loopback debugging port, set only when the session was started with --debug-port. */
  debugPort?: number;
  /** Performance and Runtime domains already enabled on `cdp`. */
  countersReady?: boolean;
  /** Standing views: a name and the step sentence that was set. */
  views?: Map<string, string>;
  /** Attention keys already shown, so a flag is not repeated. */
  shownFlags?: Set<string>;
  /** The last watch seq breadcrumbs were taken from. */
  attentionAt?: number;
  /** The page as the agent last saw it whole (`snap`, a glance): what the next glance tells changes from. */
  shown?: Snapshot;
  /** The sentences run on it, in order: they line the session up with a saved test. */
  said?: string[];
  /** The block its sentences run in, a test's: what they save, name and set lasts while the session does. */
  readonly block: Scope;
  /** The reply being made tells the page's glance, so it carries no breadcrumbs. */
  glanced?: boolean;
  /** What emulate last set, so the next call can say what it replaced. */
  emulation?: Record<string, string>;
  /** The performance trace perf.trace last wrote. */
  lastTrace?: string;
  /** A trace is being recorded on the session's DevTools connection. */
  tracing?: boolean;
  /**
   * The settings its block was given (`session.start --profile`, `session.profile`, by `giveSettings`), under
   * the run's (the master block, the environment, the Workbench): its sentences read them as a test's steps
   * read the test's.
   */
  profile?: SettingsPatch;
  /**
   * The density dense is in force now (the session's timeline, or one call's): each request's
   * async stack and larger bodies are kept, and locals are read at an uncaught exception before resuming.
   */
  dense?: boolean;
  /** The last plain screenshot this session took: screenshot.diff's default other side. */
  lastScreen?: string;
  /** The step's dialog phrase answered the dialog that was open before the sentence ran. */
  answeredEarly?: boolean;
  /** What the line that runs has ready for the page dialogs its phrases open. */
  readonly answers: Answers;
  /** Locals from the last uncaught pause. The pageerror row consumes them. */
  exceptionLocals?: string;
  /** Debugger.enable has been sent, and a pause always resumes. */
  debuggerArmed?: boolean;
  /** Pause-on-uncaught is set. The page is resumed after the locals are read. */
  exceptionsArmed?: boolean;
  startedAt: string;
}

interface StartOptions {
  url?: string;
  headed?: boolean;
  channel?: string;
  width?: number;
  height?: number;
  /** Open a loopback debugging port on this session's temporary profile. */
  debugPort?: boolean;
  /** Characters kept from each WebSocket or EventSource frame. */
  frameBytes?: number;
  /** The session's own block: settings for this session, such as { timeline: 'dense' }. */
  profile?: SettingsPatch;
}

/** A free loopback port. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

/** Console lines and network entries kept per session: the newest ones. */
export const MAX_LOG = 500;

/** Add an entry, dropping the oldest once the list holds `max`. */
export function pushCapped<T>(list: T[], item: T, max = MAX_LOG): void {
  list.push(item);
  while (list.length > max) list.shift();
}

/** The managers with a session open: a page may be seen to repeat a secret after the call is over. */
const managers = new Set<SessionManager>();
onBeginnings(() =>
  setImmediate(() => {
    for (const m of managers) m.maskAgain();
  }),
);

/** Where this process's sessions keep what their steps save to the run; what one that was ended left goes. */
function holdRun(cwd: string): void {
  const all = join(cwd, '.playblocks', 'sessions-run');
  for (const pid of existsSync(all) ? readdirSync(all) : []) {
    try {
      process.kill(Number(pid), 0);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ESRCH')
        rmSync(join(all, pid), { recursive: true, force: true });
    }
  }
  ownRunFolder(join(all, String(process.pid)));
}

export class SessionManager {
  readonly sessions = new Map<string, Session>();
  current?: string;
  #n = 0;
  readonly cwd: string;
  /** Optional input gate (the Workbench uses it for shared control). Throws to refuse. */
  gate?: (s: Session, actor: 'agent' | 'person') => void;
  /** Optional wrapper around agent input (the Workbench marks agent input in the page). */
  wrapInput?: <T>(s: Session, fn: () => Promise<T>) => Promise<T>;
  /**
   * The pages an in-page tool of the Workbench is open in (its overlay: placements, pointing,
   * recording), each with the number of the snapshot whose refs it holds. Such a tool looks refs up
   * in the page, so each snap hands them over there; in any other page a snap writes nothing.
   */
  readonly #refsIn = new WeakMap<Page, number>();

  /** An in-page tool opened in the session's page: from here on it is handed each snapshot's refs. */
  wantRefs(s: Session): void {
    if (s.page && !this.#refsIn.has(s.page)) this.#refsIn.set(s.page, -1);
  }

  /**
   * Hand the latest snapshot's refs to the page's in-page tool (a map in the page's own world),
   * unless it holds them already. Nothing is written to a page no such tool is open in.
   */
  async handRefs(s: Session): Promise<void> {
    if (!s.page || !this.#refsIn.has(s.page) || this.#refsIn.get(s.page) === s.snaps) return;
    this.#refsIn.set(s.page, s.snaps);
    const pub = (s.driver as { publishRefs?: () => Promise<number> }).publishRefs;
    if (pub) await pub.call(s.driver).catch(() => 0);
  }

  readonly #chains = new Map<string, Promise<unknown>>();

  /**
   * Run agent input through the wrapper, if any, one at a time per session: a second caller's
   * input waits for the first instead of interleaving with it (checked typing reads back and
   * retypes in a loop). Input whose caller has gone away while it waited is dropped. Reads
   * (snap, find) and waits are not queued.
   */
  input<T>(s: Session, fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const run = async (): Promise<T> => {
      if (signal?.aborted) throw new PbError('E_STATE', 'the call was cancelled (the client went away)');
      // Input rows the page reports while this runs are the agent's, not the person's.
      s.watch?.ownInputStart(s.page);
      try {
        return await (this.wrapInput ? this.wrapInput(s, fn) : fn());
      } finally {
        s.watch?.ownInputEnd();
      }
    };
    const prev = this.#chains.get(s.id) ?? Promise.resolve();
    const p = prev.then(run, run);
    const tail = p.catch(() => {});
    this.#chains.set(s.id, tail);
    void tail.then(() => {
      if (this.#chains.get(s.id) === tail) this.#chains.delete(s.id);
    });
    return p;
  }

  constructor(cwd = process.cwd()) {
    this.cwd = cwd;
  }

  /** Add a session for a driver someone else created (desktop drivers, tests). */
  adopt(driver: Driver, extra: Partial<Session> = {}): Session {
    const id = `s${++this.#n}`;
    const s: Session = {
      id,
      kind: driver.kind,
      driver,
      snaps: 0,
      frames: [],
      answers: new Answers(),
      logs: [],
      network: [],
      cdpOpens: 0,
      block: new Scope('test', id, getWorkerScope()),
      views: new Map(),
      shownFlags: new Set(),
      emulation: {},
      startedAt: new Date().toISOString(),
      maskedAt: maskStamp(),
      ...extra,
    };
    this.sessions.set(id, s);
    if (!managers.size) holdRun(this.cwd);
    managers.add(this);
    this.current = id;
    return s;
  }

  /** Start a desktop session on a Windows app or window. */
  async startDesktop(target: { app?: string; window?: string; pid?: number }): Promise<Session> {
    // Windows, Mac or Linux: the platform's accessibility API behind one desktop driver.
    const { desktopDriver } = await import('../steps/index.ts');
    const driver = await desktopDriver(target);
    return this.adopt(driver);
  }

  async startBrowser(o: StartOptions = {}): Promise<Session> {
    const { chromium } = await import('@playwright/test');
    const found = detectBrowsers()[0];
    const channel =
      o.channel ??
      process.env.PLAYBLOCKS_CHANNEL ??
      (found && found.channel !== 'chromium' ? found.channel : undefined);
    const debugPort = o.debugPort ? await freePort() : undefined;
    // The port is opt-in, loopback, and random. Playwright's own profile is temporary and
    // goes away when this browser closes. This never attaches to a Chrome that is already open.
    // A live session for agents keeps Chrome's back-forward cache, as a person's Chrome has it:
    // with Playwright's default switch every history navigation misses it only because it is off,
    // and the page's own reason never shows (the attention rule). Saved test runs keep
    // Playwright's defaults.
    const browser = await chromium.launch({
      headless: !o.headed,
      channel,
      ignoreDefaultArgs: ['--disable-back-forward-cache'],
      ...(debugPort
        ? { args: [`--remote-debugging-port=${debugPort}`, '--remote-debugging-address=127.0.0.1'] }
        : {}),
    });
    const context = await browser.newContext({
      viewport: { width: o.width ?? 1280, height: o.height ?? 720 },
    });
    const page = await context.newPage();
    const s = this.adopt(new BrowserDriver(page), { page, context, browser });
    if (debugPort) s.debugPort = debugPort;
    try {
      if (o.profile) giveSettings(s, o.profile);
      // Text drawn on a canvas is noted as it is drawn, from the first page on, where canvas text is on, as in tests.
      await this.#canvasText(s, page);
    } catch (e) {
      await this.stop(s.id);
      throw e;
    }
    s.watch = new Watch({
      file: join(this.cwd, '.playblocks', 'watch', `${s.id}-${Date.now()}.ndjson`),
      bodyDir: join(this.cwd, '.playblocks', 'bodies'),
      ...(o.frameBytes ? { frameBytes: o.frameBytes } : {}),
      backForwardCache: true,
    });
    await s.watch.attach(page);
    this.#wire(s, page);
    await keepTimeline(s);
    if (o.url) await page.goto(o.url);
    return s;
  }

  /**
   * Reopen a browser session's page as another device (for agents): a new context with
   * the device's size, touch, mobile flag and browser identity, at the same address. The old one closes.
   */
  async reopenAs(s: Session, options: Record<string, unknown>): Promise<void> {
    if (!s.browser || !s.page) throw new PbError('E_UNSUPPORTED', 'devices work on browser sessions');
    const url = s.page.url();
    const old = s.context;
    const context = await s.browser.newContext(options);
    const page = await context.newPage();
    await this.#canvasText(s, page);
    // The old page's DevTools session ends with its context.
    s.cdp = undefined;
    s.cdpDomains = undefined;
    s.cdpSubs = undefined;
    s.countersReady = undefined;
    s.debuggerArmed = undefined;
    s.exceptionsArmed = undefined;
    s.exceptionLocals = undefined;
    s.page = page;
    s.context = context;
    s.driver = new BrowserDriver(page);
    s.last = undefined;
    await s.watch?.attach(page);
    this.#wire(s, page);
    if (url && url !== 'about:blank') await page.goto(url);
    await old?.close().catch(() => undefined);
  }

  #wire(s: Session, page: Page): void {
    page.on('console', (m) => {
      pushCapped(s.logs, { at: Date.now(), type: m.type(), text: toldRow(m.text()).slice(0, 1000) });
    });
    page.on('pageerror', (e) => {
      const extra = s.exceptionLocals ? ` locals ${s.exceptionLocals}` : '';
      s.exceptionLocals = undefined;
      const text = toldRow(`${e.message}${extra}`).slice(0, 1000);
      pushCapped(s.logs, { at: Date.now(), type: 'pageerror', text });
    });
    // A page opened again (another device) keeps the density in force.
    if (s.dense) void armDenseExceptions(s).catch(() => {});
    page.on('requestfinished', async (r) => {
      const res = await r.response().catch(() => null);
      pushCapped(s.network, {
        at: Date.now(),
        method: r.method(),
        url: toldRow(r.url()),
        status: res?.status(),
        type: r.resourceType(),
      });
    });
    page.on('requestfailed', (r) => {
      pushCapped(s.network, {
        at: Date.now(),
        method: r.method(),
        url: toldRow(r.url()),
        type: r.resourceType(),
        failed: r.failure()?.errorText,
      });
    });
  }

  get(id?: string): Session {
    const key = id ?? this.current;
    const s = key ? this.sessions.get(key) : undefined;
    if (!s) {
      throw new PbError('E_STATE', id ? `no session "${id}"` : 'no session is running', {
        possibleCause: 'no session may have been started here yet (playblocks session start starts one)',
        candidates: [...this.sessions.keys()],
      });
    }
    return s;
  }

  /** Canvas text on a session's page where the run switches it on (the setting canvasText). */
  async #canvasText(s: Session, page: Page): Promise<void> {
    if (!settingsOn(s).canvasText) return;
    const { recordCanvasText } = await import('../steps/index.ts');
    await recordCanvasText(page, runReachOf('agents', this.cwd));
  }

  /**
   * What a session kept before, with what is masked by now: a value may be found to be a secret (a line
   * that types it, a page that repeats how it begins) after a page or a row that holds it was kept.
   */
  maskAgain(): void {
    const stamp = maskStamp();
    for (const s of this.sessions.values()) {
      if (s.maskedAt === stamp) continue;
      s.maskedAt = stamp;
      s.watch?.maskAgain();
      for (const row of s.logs) row.text = told(row.text);
      for (const row of s.network) row.url = told(row.url);
      const store = sessionStore(this.cwd, s.id);
      const again = keepSessionAgain(store, s.frames, maskedFile);
      if (!again) continue;
      s.frames = again.snapshots;
      s.base = again.base;
      const last = s.frames.at(-1)?.frame;
      s.lastFile = last ? frameFile(store, last) : undefined;
    }
  }

  /**
   * A picture of what is on the session's screen, to keep: no known secret shows in it. A page's is
   * covered as it is taken; an app's window by what its tree says stands there.
   */
  async picture(s: Session, o: { fullPage?: boolean } = {}): Promise<Buffer> {
    if (s.kind !== 'desktop') return s.driver.screenshot(o);
    return (await keptWindow({ snap: () => this.snap(s), driver: s.driver })).png;
  }

  /** The page now, as it may be told: every line and every file said of it is made from this one. */
  async look(s: Session): Promise<Snapshot> {
    return toldPage(await this.snap(s));
  }

  /**
   * Read the page, for a step to find and check in: what it holds is told by `look` alone. It is the
   * session's latest, and its frame is kept on disk with every known secret masked.
   */
  async snap(s: Session): Promise<Snapshot> {
    blockedBy(s);
    this.maskAgain();
    // A page is read in the page only where the agents' level reaches page.
    const read = () =>
      s.driver instanceof BrowserDriver
        ? s.driver.snapshot(undefined, {
            reach: runReachOf('agents', this.cwd),
            canvasText: settingsOn(s).canvasText,
          })
        : s.driver.snapshot();
    const gone = (e: Error): never => {
      // The page went away while it was read (closed a moment ago): named as blockedBy names it.
      if (/has been closed|Target closed/i.test(e.message) && s.kind === 'browser')
        throw new PbError('E_STATE', `the page of session ${s.id} was closed`, {
          possibleCause:
            'the person may have closed the window, or the browser went away: session stop then session start opens it again',
        });
      throw e;
    };
    let file = await read().catch(gone);
    // Another call types a secret into the page now: it is read again once the letters are in.
    while (halfTyped()(file.html)) {
      await new Promise((r) => setTimeout(r, 50));
      file = await read().catch(gone);
    }
    // What a person sees is told by the cut-offs and the corrections in force, as in a test.
    file = withThresholds(applyOverrides(file), settingsOn(s).visibility);
    const snap = new Snapshot(file);
    windowHolds(s, snap);
    s.last = snap;
    s.snaps++;
    // The Workbench's in-page tools look refs up in the page: while one is open there, it gets them.
    await this.handRefs(s);
    // Kept as a frame of the session's store, as a run record keeps its pages: whole, or as its
    // changes against the snapshot before.
    const store = sessionStore(this.cwd, s.id);
    s.lastId = `${s.id}-${s.snaps}`;
    try {
      const frame = keptFrame(file);
      const packed = packFrame(frame, s.base);
      storeFrame(store, packed.bytes);
      s.base = { id: packed.id, frame, depth: packed.depth };
      s.frames.push({ frame: packed.id, ...(file.meta?.document ? { document: file.meta.document } : {}) });
      s.lastFile = frameFile(store, packed.id);
    } catch {
      // A capture that is no frame of the canonical tree is not kept: its id names nothing on disk.
      s.frames.push({ frame: '' });
      s.lastFile = undefined;
    }
    keepSessionIndex(store, s.frames);
    return snap;
  }

  async stop(id?: string): Promise<string> {
    const s = this.get(id);
    this.maskAgain();
    this.sessions.delete(s.id);
    if (!this.sessions.size) managers.delete(this);
    // What its steps saved to the run ends with the last session, as what they saved for the test does.
    if (!managers.size) ownRunFolder(undefined);
    if (this.current === s.id) this.current = [...this.sessions.keys()].at(-1);
    // Its DevTools session ends with the page.
    s.cdp = undefined;
    if (s.browser) await s.browser.close().catch(() => {});
    else await s.driver.close().catch(() => {});
    // The session's snapshots go with it.
    rmSync(sessionStore(this.cwd, s.id), { recursive: true, force: true });
    return s.id;
  }

  async stopAll(): Promise<void> {
    for (const id of [...this.sessions.keys()]) await this.stop(id);
  }

  list(): {
    id: string;
    kind: string;
    url?: string;
    current: boolean;
    startedAt: string;
    closed?: boolean;
    blocked?: string;
  }[] {
    return [...this.sessions.values()].map((s) => {
      const closed = s.kind === 'browser' && !!s.page?.isClosed?.();
      const dialog = closed ? undefined : dialogLine(s);
      return {
        id: s.id,
        kind: s.kind,
        url: closed ? undefined : s.page?.url(),
        current: s.id === this.current,
        startedAt: s.startedAt,
        // What a person would see at a glance: the window gone, or a dialog waiting.
        ...(closed ? { closed: true } : {}),
        ...(dialog ? { blocked: dialog } : {}),
      };
    });
  }
}

/** Something is done on the session's page: what its own last dialog said before is over with it. */
export const moveOn = <T>(s: Session, does: () => Promise<T>): Promise<T> =>
  s.watch ? s.watch.lastDialog.moveOn(does) : does();

/** The one line that names an open page dialog: `dialog alert "Leave?" [blocking]`. */
export function dialogLine(s: Session): string | undefined {
  const d = s.watch?.openDialog;
  return d ? `dialog ${d.type} ${JSON.stringify(d.message)} [blocking] watch:${d.seq}` : undefined;
}

/**
 * A page dialog is a blocking state: the page answers nothing until it is answered, so a call
 * that needs the page fails at once and names it, instead of hanging until its timeout.
 */
export function blockedBy(s: Session): void {
  // A browser session whose page was closed (the person closed the window, or it crashed) says so
  // at once, not with the driver's own words.
  if (s.kind === 'browser' && s.page?.isClosed?.())
    throw new PbError('E_STATE', `the page of session ${s.id} was closed`, {
      possibleCause:
        'the person may have closed the window, or the browser went away: session stop then session start opens it again',
    });
  const line = dialogLine(s);
  if (!line) return;
  throw new PbError('E_STATE', `the page is blocked: ${line}`, {
    possibleCause:
      'the page may be waiting for an answer to its dialog: dialog accept or dialog dismiss (OK or Cancel)',
  });
}

/** Give a session's block its settings, in place of those it had. */
export function giveSettings(s: Session, patch: SettingsPatch): void {
  replaceSettings(s.block, patch, 'the session');
  try {
    runInScope(s.block, needNamed);
  } catch (e) {
    replaceSettings(s.block, s.profile ?? {}, 'the session');
    throw e;
  }
  s.profile = patch;
}

/** The settings in force on a session: the run's, its block's and what its lines set; in a line of it, the line's. */
export const settingsOn = (s: Session): Settings =>
  currentSettings(currentScope().find('test') === s.block ? undefined : s.block);

/**
 * Keep what the density in force asks for on a browser session: dense keeps each request's async
 * stack, bodies up to 4 MB, and locals at an uncaught exception. It never changes what a step sees,
 * waits on or decides.
 */
export async function keepTimeline(s: Session, call?: SettingsPatch): Promise<Density> {
  const d = timelineOf(joinSettings(settingsOn(s), call)).density;
  s.dense = d === 'dense';
  await s.watch?.keep(s.dense);
  if (s.dense) await armDenseExceptions(s).catch(() => undefined);
  return d;
}

/** The option a call takes for its own profile (step, act, batch). */
export const PROFILE_PARAM = {
  type: 'json',
  desc: 'settings for this call alone, under the session\'s, e.g. {"timeline":"dense"} to keep the async stack of the requests it starts',
} as const;

/**
 * Run one call with its own profile (`step`, `act`, `batch` take `profile`): its timeline for that
 * call alone, then the session's again. What of it no line of a session reads is told with what the call
 * gives back, or why it failed.
 */
export async function withCallProfile<T extends object>(
  s: Session,
  profile: SettingsPatch | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  if (!profile) return fn();
  checkSettings(profile, 'the call', FROM_OUTSIDE);
  const place = s.block.child('step', 'the call');
  replaceSettings(place, profile, 'the call');
  runInScope(place, needNamed);
  const unread = unreadBySession(profile, process.cwd());
  await keepTimeline(s, profile);
  try {
    const r = await fn();
    return unread ? { ...r, unread } : r;
  } catch (e) {
    if (unread && e instanceof Error)
      e.message += `\nNo line of a session reads ${Object.entries(unread)
        .map(([key, why]) => `${key} (${why})`)
        .join(', ')}`;
    throw e;
  } finally {
    await keepTimeline(s).catch(() => undefined);
  }
}
