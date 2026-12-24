// The browsers of a test. A browser is an entity of its own (AGENTS.md principle 16): the test's own page is
// the first one, and "open a new Browser" adds more (each a separate Playwright browser context with its own
// cookies and tabs). Steps act in the browser in focus. A browser remembers which user and step opened it, so
// it can be found by name, title, order, or by who opened it (the "Alice" Browser), but nothing requires that.
import { playwrightProxy } from '../config/index.ts';
import { runFolder } from '../data/index.ts';
import { currentSettings } from '../settings/index.ts';
import { closeSync, mkdirSync, openSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, BrowserContext, Dialog, Page, TestInfo } from '@playwright/test';
import { type Answer, answerDialog, Answers } from './answers.ts';
import { canvasTextHere } from './canvastext.ts';
import {
  appOfFocus,
  browserOf,
  dialogsOver,
  endDialogs,
  type Focus,
  focusHere,
  focusLeft,
  goTo,
  inPage,
  isNowhere,
  tabIn,
  unsureSaid,
  withBrowser,
  withTab,
} from './focus.ts';
import { PbError } from '../registry/index.ts';
import type { OwnDialog } from './surface.ts';
import { userActing } from './users.ts';
import { heardByTest, hearDialogs } from '../watch/index.ts';

export type StepMode = 'human' | 'full';

// ---------- browsers ----------

export interface Session {
  /** "main" for the test's own page, then b2, b3, ... in the order they were opened. */
  key: string;
  /** A name given when it was opened ("open a new Browser as \"Admin\""). */
  name?: string;
  /** The user who acted when it was opened (`I` where none did), and the step that opened it. */
  openedBy: string;
  openedIn?: string;
  context: BrowserContext;
  /** Its open tabs, in the order they opened. Which of them the steps are in goes with the steps (`currentTab`). */
  pages: Page[];
  /** The tab it was opened with, or was first given by. */
  first: Page;
  /** It is closed: it is no browser of the test any more. */
  closed?: true;
  /** What the lines have ready for the page dialogs their phrases open. */
  readonly answers: Answers;
  /** How many page dialogs opened, and who answered the last: the step, a trigger, the test's own code, or the default. */
  dialogs?: number;
  lastDialogBy?: 'step' | 'trigger' | 'test' | 'default';
  lastDialog?: string;
  /** Properties given when it opened or set since (Screen size, Device, ...), as written. */
  props?: Record<string, string>;
  /** Properties fixed when it opened (read-only now). */
  fixed?: string[];
  /** Made by the test's own code, which gave a call a page of it: it is the test's to close. */
  given?: true;
}

interface TestState {
  info?: TestInfo;
  browser?: Browser;
  /** The browsers that are open, in the order they opened. Which of them is in focus goes with the steps (`focus.ts`). */
  browsers: Session[];
  /** How many browsers there have been, for their keys. */
  opened: number;
  /** The tabs its steps were in, each by the name the log has for it. */
  tabs: WeakMap<Page, string>;
  named: number;
}

const states = new WeakMap<object, TestState>();
const NO_TEST = {};

function stateOf(info: TestInfo | undefined): TestState {
  const k = info ?? NO_TEST;
  let s = states.get(k);
  if (!s) {
    s = { info, browsers: [], opened: 0, tabs: new WeakMap(), named: 0 };
    states.set(k, s);
  }
  return s;
}

/**
 * What the log calls a tab: `t1`, `t2`, in the order the test's steps came to them. A page kept and a
 * phrase each say which tab they are of, so what a step left is never looked for in another one.
 */
export function tabKey(info: TestInfo | undefined, page: Page | undefined): string | undefined {
  if (!info || !page) return undefined;
  const st = stateOf(info);
  let key = st.tabs.get(page);
  if (!key) st.tabs.set(page, (key = `t${++st.named}`));
  return key;
}

/** A dialog's standing answer from a "page blocked" trigger (blocked.ts gives it). */
type BlockedAnswer = (
  page: Page | undefined,
  dialog: { type: string; message: string },
) => Answer | undefined;
let blockedAnswer: BlockedAnswer = () => undefined;
export function onPageBlocked(f: BlockedAnswer): void {
  blockedAnswer = f;
}

/** The browser of the test that runs, by its context: one may outlive its test. */
const sessions = new WeakMap<BrowserContext, Session>();

/** A dialog opened: a line's answer that is ready, else a "page blocked" trigger's, else the test's own code sees to it, else it is dismissed. */
async function answer(d: Dialog, s: Session): Promise<void> {
  s.lastDialog = d.message();
  s.dialogs = (s.dialogs ?? 0) + 1;
  const own = s.answers.give(d.page() ?? undefined);
  const given = own ?? blockedAnswer(d.page() ?? undefined, { type: d.type(), message: d.message() });
  const left = !given && heardByTest(d, s.context);
  s.lastDialogBy = own ? 'step' : given ? 'trigger' : left ? 'test' : 'default';
  // The dialog may be closed already.
  if (!left) await answerDialog(d, given ?? { action: 'dismiss' }).catch(() => {});
}

function watch(page: Page, s: Session): void {
  if ((page as Page & { __pbWatched?: boolean }).__pbWatched) return;
  (page as Page & { __pbWatched?: boolean }).__pbWatched = true;
  page.on('close', () => {
    s.pages = s.pages.filter((p) => p !== page);
  });
}

/** The last dialog of a browser's own: what it said, which is over once the steps here did something else (`moveOn`). */
export const ownDialog = (info: TestInfo | undefined, s: Session | undefined): OwnDialog | undefined =>
  s?.dialogs ? { said: s.lastDialog!, over: s.dialogs <= dialogsOver(info, s) } : undefined;

/** The steps here do something on a page: what a dialog of its browser said before is over once that is done. */
export async function moveOn<T>(
  info: TestInfo | undefined,
  page: Page | undefined,
  does: () => Promise<T>,
): Promise<T> {
  const s = page && stateOf(info).browsers.find((b) => b.context === page.context());
  const before = s?.dialogs;
  try {
    return await does();
  } finally {
    if (before) endDialogs(info, s, before);
  }
}

/** When a tab opened in a browser that was open already (a link that opens one); 0 for any other page. */
const openedAt = new WeakMap<Page, number>();
export const tabOpenedAt = (page: Page): number => openedAt.get(page) ?? 0;

function makeSession(
  key: string,
  context: BrowserContext,
  page: Page,
  extra: Partial<Session> = {},
): Session {
  const s: Session = {
    key,
    openedBy: userActing(),
    context,
    pages: [...context.pages()],
    first: page,
    answers: new Answers(),
    ...extra,
  };
  if (!sessions.has(context)) hearDialogs(context, (d) => answer(d, sessions.get(context)!));
  sessions.set(context, s);
  if (!s.pages.includes(page)) s.pages.push(page);
  for (const p of s.pages) watch(p, s);
  context.on('page', (p) => {
    openedAt.set(p, Date.now());
    if (!s.pages.includes(p)) s.pages.push(p);
    watch(p, s);
  });
  return s;
}

/** The browser in focus where the steps are; with none gone to that is open, the last that is. */
const inFocus = (st: TestState, at = focusHere(st.info)): Session | undefined =>
  browserOf(at) ?? (isNowhere(at) ? undefined : st.browsers.at(-1));

/** The tab of a browser the steps are in. */
export function currentTab(info: TestInfo | undefined, s: Session): Page {
  const at = focusHere(info);
  const tab = tabIn(at, s);
  if (!tab) throw unsureSaid(at, stateOf(info).browsers, s);
  return tab;
}

/** Where the steps are, taken apart: the browser in focus and the tab of it they are in; why not, where that cannot be told. */
export function placeNow(info: TestInfo | undefined): { browser?: Session; tab?: Page; unsure?: PbError } {
  const st = stateOf(info);
  const at = focusHere(info);
  const browser = inFocus(st, at);
  const tab = browser && tabIn(at, browser);
  return { browser, tab, unsure: unsureSaid(at, st.browsers, browser) };
}

/** The tab a test's steps were in as it ended: where it was stopped in a line, that line's. */
export function tabLeft(info: TestInfo | undefined): Page | undefined {
  const at = focusLeft(info);
  const browser = inFocus(stateOf(info), at);
  return browser && tabIn(at, browser);
}

/**
 * The tabs a step is at that runs here: the one it acts in, where a line of it may lead elsewhere, then the
 * one it goes back to; none in an app.
 */
export function tabsHere(info: TestInfo | undefined): (Page | undefined)[] {
  const st = stateOf(info);
  return [focusLeft(info), focusHere(info)].map((at) => {
    const browser = appOfFocus(at) ? undefined : inFocus(st, at);
    return browser && tabIn(at, browser);
  });
}

/** A page as the place where steps begin that are given it: its browser and its tab alone, and no app over them. */
export function pagePlace(info: TestInfo | undefined, page: Page): Focus {
  const s = sessionWith(info, page);
  return inPage(focusHere(info), s, page);
}

/** The steps here go to a tab of a browser: it is in front of the others. */
export async function showTab(info: TestInfo | undefined, s: Session, tab: Page): Promise<void> {
  goTo(info, withTab(focusHere(info), s, tab));
  await tab.bringToFront().catch(() => {});
}

/** Register the test's own page as the first browser (done by PlayBlocks' test, and by `usePage`). */
export function registerTestSession(info: TestInfo | undefined, page: Page, browser?: Browser): void {
  const st = stateOf(info);
  st.browser = browser ?? st.browser;
  const old = st.browsers.find((b) => b.key === 'main');
  const at = focusHere(info);
  if (old && tabIn(at, old) === page) return;
  const was = inFocus(st);
  const s = makeSession('main', page.context(), page);
  st.opened ||= 1;
  st.browsers = [s, ...st.browsers.filter((b) => b.key !== 'main')];
  if (old) old.closed = true;
  if (!was || was === old) goTo(info, withBrowser(at, s, { under: true }));
}

/**
 * The browser a page is in, for a call that was given the page: the one it is a tab of, or, for a page of
 * a context the test made itself, one beside those that are open. What is in focus stays in focus. In a
 * test that has none yet, it is the test's own. One that is closed already makes no browser of the test.
 */
function sessionWith(info: TestInfo | undefined, page: Page): Session {
  const st = stateOf(info);
  const gone = page.isClosed?.();
  if (!st.browsers.length && !gone) registerTestSession(info, page);
  const context = page.context();
  const there = st.browsers.find((b) => b.context === context);
  if (there) return there;
  if (gone) return makeSession('closed', context, page, { given: true, closed: true });
  const s = makeSession(`b${++st.opened}`, context, page, { given: true });
  st.browsers.push(s);
  // With its last page it is gone, whoever closes that.
  const left = () => void (s.pages.length || leave(st, s));
  for (const p of s.pages) p.on('close', left);
  context.on('page', (p) => void p.on('close', left));
  return s;
}

/** A browser is closed: wherever it was in focus, the one before it is again. */
function leave(st: TestState, s: Session): void {
  st.browsers = st.browsers.filter((b) => b !== s);
  s.closed = true;
}

/** Close every browser a test opened (the test's own belongs to Playwright, and one of its code's making to that). */
export async function closeTestSessions(info: TestInfo | undefined): Promise<void> {
  const st = stateOf(info);
  for (const s of st.browsers) if (s.key !== 'main' && !s.given) await s.context.close().catch(() => {});
  for (const s of st.browsers) s.closed = true;
  st.browsers = [];
}

/** Remember Playwright's browser, for opening more browser contexts (PlayBlocks' test does this). */
export function registerBrowser(info: TestInfo | undefined, browser: Browser): void {
  stateOf(info).browser = browser;
}

/** Every browser the test has open, the one in focus marked. */
export function allBrowsers(info: TestInfo | undefined): {
  sessions: Session[];
  focus?: Session;
  type?: string;
  version?: string;
} {
  const st = stateOf(info);
  let type: string | undefined;
  let version: string | undefined;
  try {
    type = st.browser?.browserType().name();
    version = st.browser?.version();
  } catch {}
  return { sessions: st.browsers, focus: inFocus(st), type, version };
}

/** The browser in focus, if any. */
export function focusedBrowser(info: TestInfo | undefined): Session | undefined {
  return inFocus(stateOf(info));
}

/** Open a new browser (a new context with one page) and focus it. */
export async function openBrowser(
  info: TestInfo | undefined,
  opts: {
    name?: string;
    step?: string;
    /** Context options from the opening step's properties (Device, Time zone, ...). */
    options?: Record<string, unknown>;
    props?: Record<string, string>;
  } = {},
): Promise<Session> {
  const st = stateOf(info);
  if (opts.name && st.browsers.some((b) => b.name === opts.name))
    throw new PbError('E_INPUT', `there is already a Browser named "${opts.name}"`);
  const browser = st.browser ?? st.browsers[0]?.context.browser() ?? undefined;
  if (!browser)
    throw new PbError('E_STATE', 'cannot open a browser here', {
      possibleCause:
        "this may be because the test uses Playwright's own test, so PlayBlocks does not know its browser (import { test } from 'playblocks')",
    });
  // A browser names the proxy entry it uses (a "Proxy" property), else the map's default.
  const options: Record<string, unknown> = { ...(opts.options ?? {}) };
  if (typeof options.proxy === 'string' || options.proxy === undefined) {
    const proxy = playwrightProxy(currentSettings().network, options.proxy as string | undefined);
    if (proxy) options.proxy = proxy;
    else delete options.proxy;
  }
  const context = await browser.newContext(options);
  const page = await context.newPage();
  // Canvas text, where the block in force switches it on, is noted as it is drawn (steps/canvastext.ts).
  await canvasTextHere(page);
  const s = makeSession(`b${++st.opened}`, context, page, {
    name: opts.name,
    openedIn: opts.step,
    ...(opts.props ? { props: opts.props, fixed: Object.keys(opts.props) } : {}),
  });
  st.browsers.push(s);
  // Whoever closes it: a step, or the test's own code.
  context.on('close', () => leave(st, s));
  goTo(info, withBrowser(focusHere(info), s));
  return s;
}

/** Which browser: by name or title, else the one a user of that name opened last; by order; by its place from the one in use. */
export interface BrowserPick {
  /** The browser's own key (main, b2, ...). */
  key?: string;
  name?: string;
  index?: number;
  which?: 'new' | FromHere;
}

/** A place told from the tab or the browser in use. */
export type FromHere = 'next' | 'previous' | 'other';

/**
 * The tab or the browser at a place told from the one in use, in the order they opened: the one after
 * it, the one before it, or the one there is besides it. `named` is those its name leaves.
 */
export function fromHere<T>(
  all: readonly T[],
  here: T | undefined,
  where: FromHere,
  kind: string,
  named: readonly T[] = all,
): T {
  const at = here === undefined ? -1 : all.indexOf(here);
  if (where !== 'other') {
    const t =
      at < 0
        ? undefined
        : where === 'next'
          ? named.find((x) => all.indexOf(x) > at)
          : named.findLast((x) => all.indexOf(x) < at);
    if (t !== undefined) return t;
    throw new PbError(
      'E_NOT_FOUND',
      `there is no ${kind} ${where === 'next' ? 'after' : 'before'} this one`,
      {
        possibleCause: `this may be because each ${kind} stands in the order it opened (${all.length} open)`,
      },
    );
  }
  const others = named.filter((x) => x !== here);
  if (others.length === 1) return others[0];
  if (!others.length)
    throw new PbError('E_NOT_FOUND', `there is no other ${kind} (${all.length} open)`, {
      possibleCause: `this may be because the step that opens it has not run, or it is closed`,
    });
  throw new PbError('E_AMBIGUOUS', `"the other ${kind}" could be any of ${others.length}`, {
    possibleCause: `this may be because "other" means the one there is besides this one, and ${all.length} are open; its place or its name says which`,
  });
}

/** The browser a step names, among the open ones. */
export async function findBrowser(info: TestInfo | undefined, pick: BrowserPick): Promise<Session> {
  const st = stateOf(info);
  const all = st.browsers;
  const at = focusHere(info);
  const titleOf = (b: Session) => (tabIn(at, b) ?? b.first).title().catch(() => '');
  if (!all.length)
    throw new PbError('E_STATE', 'no browser is open', {
      possibleCause: 'this may be because no browser is open yet',
    });
  let s: Session | undefined;
  if (pick.key !== undefined) s = all.find((b) => b.key === pick.key);
  else if (pick.index !== undefined) s = all.at(pick.index > 0 ? pick.index - 1 : pick.index);
  else if (pick.which === 'new') s = all.at(-1);
  else if (pick.which) s = fromHere(all, inFocus(st), pick.which, 'Browser');
  else if (pick.name !== undefined) {
    const want = pick.name.toLowerCase();
    s = all.find((b) => b.name?.toLowerCase() === want);
    if (!s)
      for (const b of all) {
        const t = (await titleOf(b)).toLowerCase();
        if (t === want || t.startsWith(want)) {
          s = b;
          break;
        }
      }
    // With no browser of that name or title, the one the user of that name opened last.
    s ??= all.findLast((b) => b.openedBy === pick.name);
  }
  if (!s) {
    const names = await Promise.all(
      all.map(async (b, i) => `${i + 1}: ${b.name ?? (await titleOf(b)) ?? b.key}`),
    );
    throw new PbError('E_NOT_FOUND', 'no such Browser', {
      possibleCause: `this may be because no open browser has that name; the open ones are ${names.join('; ')}`,
    });
  }
  return s;
}

/** Go to the browser a step names. */
export async function switchBrowser(info: TestInfo | undefined, pick: BrowserPick): Promise<Session> {
  const s = await findBrowser(info, pick);
  goTo(info, withBrowser(focusHere(info), s));
  await tabIn(focusHere(info), s)
    ?.bringToFront()
    .catch(() => {});
  return s;
}

/** Close the browser given, else the one in focus (not the test's own); closing that one goes to the one before it. */
export async function closeBrowser(
  info: TestInfo | undefined,
  s = focusedBrowser(info),
): Promise<Session | undefined> {
  const st = stateOf(info);
  if (!s) throw new PbError('E_STATE', 'no browser is open');
  if (s.key === 'main')
    throw new PbError('E_INPUT', "the test's own browser is closed by Playwright", {
      possibleCause:
        'this may be because a browser the test fixture opened is closed by the fixture (its tabs can be closed)',
    });
  await s.context.close().catch(() => {});
  leave(st, s);
  return inFocus(st);
}

// ---------- reuse within a run ----------

/** Where what a step left is kept for the tests after it: beside the run's map, and gone with it. */
export function reuseFile(name: string): string {
  return join(runFolder(), 'reuse', `${name.replace(/[^\w.-]+/g, '_')}.json`);
}

/** Run fn holding a lock on file, so parallel workers take turns (stale locks expire). */
export async function withLock<T>(file: string, fn: () => Promise<T>): Promise<T> {
  mkdirSync(join(file, '..'), { recursive: true });
  const lock = `${file}.lock`;
  const start = Date.now();
  for (;;) {
    try {
      closeSync(openSync(lock, 'wx'));
      break;
    } catch {
      try {
        if (Date.now() - statSync(lock).mtimeMs > 120_000) rmSync(lock, { force: true });
      } catch {
        // gone already
      }
      if (Date.now() - start > 120_000)
        throw new PbError('E_TIMEOUT', `waited too long for the lock ${lock}`);
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(lock, { force: true });
  }
}
