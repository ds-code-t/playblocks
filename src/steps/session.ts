// Users and browsers: two separate kinds of entity that may refer to each other but never
// depend on each other (AGENTS.md principle 16).
//
// A user ("User Alice" in a sentence; called an actor in the code and in actors.yaml) is
// information only: a name, credentials, settings, any other fields. Naming a user makes that
// information the current user ({{user.*}}) for the steps that follow, until another is named or
// the enclosing actingAs ends. "I" and a plain "User" are the test's own default user.
//
// A browser is its own entity: the test's own page is the first one, and "open a new Browser"
// adds more (each a separate Playwright browser context with its own cookies and tabs). Steps act
// in the browser in focus. A browser remembers which user and step opened it, so it can be found
// by name, title, order, or by who opened it ("in Alice's Browser"), but nothing requires that.
import { memberDef, type Members, VALUE_PARTS, type ValueTypeDef, wrongMembers } from '../lexicon/index.ts';
import { playwrightProxy } from '../config/index.ts';
import { currentSettings } from '../settings/index.ts';
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Dialog,
  Page,
  TestInfo,
} from '@playwright/test';
import { canvasTextHere } from './canvastext.ts';
import {
  appOfFocus,
  browserOf,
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
import { chainTo, profileFiles, profileFolders } from './profilefiles.ts';
import { later, PbError } from '../registry/index.ts';
import { KIND_FOLDERS, treeValue } from '../data/index.ts';
import { actorKey, registerActorName, unknownUser } from './grammar.ts';
import type { RefusedType } from './tags.ts';

export type StepMode = 'human' | 'full';

export interface ActorDef {
  /** The word used in sentences; defaults to the key, capitalized. */
  name?: string;
  /** browser (default) or desktop. */
  target?: 'browser' | 'desktop';
  /**
   * Browser settings as information (baseURL, locale, viewport, ...): a browser opened while this
   * user is current starts with them.
   */
  browser?: BrowserContextOptions;
  mode?: StepMode;
  /** Credentials ({{user.credentials.password}}); secrets as {{secret:...}} references. */
  credentials?: Record<string, unknown>;
  color?: string;
  /** Any other information about the user ({{user.app}}, {{user.endpoint}}, ...). */
  [key: string]: unknown;
}

const defs = new Map<string, ActorDef>();

const cap = (k: string) =>
  k.replace(/(^|[-_ ])(\w)/g, (_m, s: string, c: string) => `${s ? ' ' : ''}${c.toUpperCase()}`);

/** Define a user by key, for example defineActor('alice', { credentials: { user: 'alice' } }). */
export function defineActor(key: string, def: ActorDef = {}): void {
  if (key === 'me') {
    defs.set('me', def);
    return;
  }
  registerActorName(def.name ?? cap(key), key);
  defs.set(key, def);
}

export function actorDef(key: string): ActorDef | undefined {
  return defs.get(key);
}

let loadedFrom: string | undefined;
let loadedSig: string | undefined;
let scannedAt = 0;

/**
 * Load actors from an actors.yaml / actors.json data file in the project. Inside a test worker
 * this happens once; elsewhere (the workbench) the file is rescanned at most every 3 s, so edits
 * show up. A file that fails to load is tried again next time.
 */
export async function loadActorFiles(root: string): Promise<void> {
  const inWorker = process.env.TEST_WORKER_INDEX !== undefined;
  if (loadedFrom === root && (inWorker || Date.now() - scannedAt < 3000)) return;
  scannedAt = Date.now();
  const skip = new Set(['node_modules', '.git', 'playblocks-results', 'test-results', '.playblocks', 'dist']);
  const found: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 4) return;
    let entries: import('node:fs').Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory() && !skip.has(e.name) && !e.name.startsWith('.')) walk(join(dir, e.name), depth + 1);
      else if (/^actors\.(ya?ml|json)$/.test(e.name)) found.push(join(dir, e.name));
    }
  };
  walk(root, 0);
  if (found.length > 1) throw new PbError('E_INPUT', `two actors files: ${found.join(' and ')}`);
  if (!found.length) {
    loadedFrom = root;
    return;
  }
  const sig = `${found[0]}:${statSync(found[0]).mtimeMs}`;
  if (loadedFrom === root && sig === loadedSig) return;
  const text = readFileSync(found[0], 'utf8');
  const all = (
    found[0].endsWith('.json') ? JSON.parse(text) : (await later(() => import('yaml'))).parse(text)
  ) as Record<string, ActorDef>;
  for (const [key, def] of Object.entries(all ?? {})) defineActor(key, def ?? {});
  loadedFrom = root;
  loadedSig = sig;
}

/**
 * Users are ordinary data: `User Alice` reads users.alice from the data tree
 * (data/users/alice.yaml, or an alice entry in data/users.yaml). Their names are registered so
 * sentences can name them; their fields are read when they are named.
 */
export async function loadUsersFromData(root: string): Promise<void> {
  let users: unknown;
  try {
    users = treeValue(KIND_FOLDERS.user, root);
  } catch {
    return; // a clash is reported when a user is named
  }
  if (!users || typeof users !== 'object' || Array.isArray(users)) return;
  for (const [key, def] of Object.entries(users as Record<string, ActorDef>)) {
    const k = key.toLowerCase();
    const name = typeof def?.name === 'string' && /^[A-Z]/.test(def.name) ? def.name : cap(key);
    if (!defs.has(k))
      try {
        registerActorName(name, k);
      } catch {
        // a name that is a sentence keyword can still be read as users.<key>
      }
    dataUsers.set(k, { root, key });
  }
}

/** Users found in the data tree: where to read their information. */
const dataUsers = new Map<string, { root: string; key: string }>();

// ---------- browsers ----------

export interface Session {
  /** "main" for the test's own page, then b2, b3, ... in the order they were opened. */
  key: string;
  /** A name given when it was opened ("open a new Browser as \"Admin\""). */
  name?: string;
  /** The user that was current when it was opened, and the step that opened it. */
  openedBy: string;
  openedIn?: string;
  context: BrowserContext;
  /** Its open tabs, in the order they opened. Which of them the steps are in goes with the steps (`currentTab`). */
  pages: Page[];
  /** The tab it was opened with, or was first given by. */
  first: Page;
  /** It is closed: it is no browser of the test any more. */
  closed?: true;
  armed?: { action: 'accept' | 'dismiss'; text?: string };
  /** How many page dialogs opened, and who answered the last: the step, a trigger, or the default. */
  dialogs?: number;
  lastDialogBy?: 'step' | 'trigger' | 'default';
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
  user: string;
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
    s = { info, user: 'me', browsers: [], opened: 0, tabs: new WeakMap(), named: 0 };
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

/** A dialog's standing answer from a "page blocked" trigger (triggers.ts sets it). */
type BlockedAnswer = (d: {
  type: string;
  message: string;
}) => { action: 'accept' | 'dismiss'; text?: string } | undefined;
let blockedAnswer: BlockedAnswer = () => undefined;
export function onPageBlocked(f: BlockedAnswer): void {
  blockedAnswer = f;
}

function watch(page: Page, s: Session): void {
  if ((page as Page & { __pbWatched?: boolean }).__pbWatched) return;
  (page as Page & { __pbWatched?: boolean }).__pbWatched = true;
  page.on('dialog', async (d: Dialog) => {
    s.lastDialog = d.message();
    s.dialogs = (s.dialogs ?? 0) + 1;
    // The answer armed by the step, else a "page blocked" trigger's standing answer, else dismiss.
    const arm = s.armed ?? blockedAnswer({ type: d.type(), message: d.message() });
    s.lastDialogBy = s.armed ? 'step' : arm ? 'trigger' : 'default';
    s.armed = undefined;
    try {
      if (arm?.action === 'accept') await d.accept(arm.text);
      else await d.dismiss();
    } catch {
      // the dialog may already be closed
    }
  });
  page.on('close', () => {
    s.pages = s.pages.filter((p) => p !== page);
  });
}

/** When a tab opened in a browser that was open already (a link that opens one); 0 for any other page. */
const openedAt = new WeakMap<Page, number>();
export const tabOpenedAt = (page: Page): number => openedAt.get(page) ?? 0;

function makeSession(
  key: string,
  context: BrowserContext,
  page: Page,
  by: string,
  extra: Partial<Session> = {},
): Session {
  const s: Session = {
    key,
    openedBy: by,
    context,
    pages: [...context.pages()],
    first: page,
    ...extra,
  };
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
  const s = makeSession('main', page.context(), page, 'me');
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
  if (gone) return makeSession('closed', context, page, st.user, { given: true, closed: true });
  const s = makeSession(`b${++st.opened}`, context, page, st.user, { given: true });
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
  st.user = 'me';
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
    by?: string;
    /** Context options from the opening step's properties (Device, Time zone, ...). */
    options?: Record<string, unknown>;
    props?: Record<string, string>;
  } = {},
): Promise<Session> {
  const st = stateOf(info);
  const by = opts.by ?? st.user;
  if (opts.name && st.browsers.some((b) => b.name === opts.name))
    throw new PbError('E_INPUT', `there is already a Browser named "${opts.name}"`);
  const browser = st.browser ?? st.browsers[0]?.context.browser() ?? undefined;
  if (!browser)
    throw new PbError('E_STATE', 'cannot open a browser here', {
      possibleCause:
        "this may be because the test uses Playwright's own test, so PlayBlocks does not know its browser (import { test } from 'playblocks')",
    });
  // The current user's browser settings are information the new browser starts with.
  // A browser names the proxy entry it uses (a "Proxy" property), else the map's default.
  const options: Record<string, unknown> = {
    ...((userInfo(by).browser as object | undefined) ?? {}),
    ...(opts.options ?? {}),
  };
  if (typeof options.proxy === 'string' || options.proxy === undefined) {
    const proxy = playwrightProxy(currentSettings().network, options.proxy as string | undefined);
    if (proxy) options.proxy = proxy;
    else delete options.proxy;
  }
  const context = await browser.newContext(options);
  const page = await context.newPage();
  // Canvas text, where the block in force switches it on, is noted as it is drawn (steps/canvastext.ts).
  await canvasTextHere(page);
  const s = makeSession(`b${++st.opened}`, context, page, by, {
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

/** Which browser: by name or title, by order, by its place from the one in use, or the one a user opened. */
export interface BrowserPick {
  /** The browser's own key (main, b2, ...). */
  key?: string;
  name?: string;
  index?: number;
  which?: 'new' | FromHere;
  user?: string;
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
  else if (pick.user) s = [...all].reverse().find((b) => b.openedBy === pick.user);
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
    const user = s ? undefined : actorKey(pick.name);
    if (user) s = all.findLast((b) => b.openedBy === user);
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

// ---------- users ----------

/**
 * Who is current, by level: naming a user marks the group the sentence
 * runs in, so it holds for the rest of that group and the groups nested in it. When the group
 * ends its mark goes with it, and the user of the level above is current again, without any step
 * naming it. A later group at the same depth is a different group: it starts from its parent.
 */
const userMarks = new WeakMap<object, string>();

export function currentActor(info: TestInfo | undefined, scope?: { parent?: unknown }): string {
  for (let s = scope as { parent?: unknown } | undefined; s; s = s.parent as typeof s)
    if (userMarks.has(s)) return userMarks.get(s)!;
  return stateOf(info).user;
}

export function setActor(info: TestInfo | undefined, key: string, scope?: object): void {
  if (scope) userMarks.set(scope, key);
  else stateOf(info).user = key;
}

/** Resolve a user as written in a sentence ("I", "User", "Alice") to its key. */
export function keyOf(name: string): string {
  const k = actorKey(name);
  if (!k) throw unknownUser(name);
  return k;
}

/** A user's information as data ({{user.*}}): its fields, with its key and name. */
export function userInfo(key: string): Record<string, unknown> {
  const fromData = dataUsers.get(key);
  let def: Record<string, unknown> = defs.get(key) ?? {};
  if (fromData) {
    // Read at use time, so an edited file is seen (and references in it resolve later).
    const all = treeValue(KIND_FOLDERS.user, fromData.root) as Record<string, Record<string, unknown>>;
    def = { ...def, ...(all?.[fromData.key] ?? {}) };
  }
  return { ...def, key, name: (def.name as string) ?? (key === 'me' ? 'I' : cap(key)) };
}

// ---------- reuse within a run ----------

function reuseDir(): string {
  return join(process.env.PLAYBLOCKS_RESULTS_DIR ?? join(process.cwd(), 'playblocks-results'), '.reuse');
}

export function reuseFile(name: string): string {
  return join(reuseDir(), `${name.replace(/[^\w.-]+/g, '_')}.json`);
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

// ---------- selector files ----------

let selectorsFrom: string | undefined;
let selectorsSig: string | undefined;

/**
 * Load named selectors and categories from *.selectors.yaml / .json files. In
 * checkout.selectors.yaml, "saveIcon: image=icons/save.png@0.8" is the named selector
 * @checkout.saveIcon; a "categories:" map registers categories by query, and a "thresholds:" map
 * gives image thresholds per selector.
 */
const fileCategories = new Set<string>();

/** The value type files of the profiles, each with its profile. */
const profileValueTypeFiles = (root: string): { file: string; profile: string }[] =>
  profileFolders(root).flatMap((profile) =>
    profileFiles(root, profile)
      .filter((f) => basename(f) === 'valuetypes.selectors.yaml')
      .map((file) => ({ file, profile })),
  );

const WHAT_PART: Record<string, string> = {
  text: 'a text',
  number: 'a number, 0 or more',
  list: 'a list',
  csv: 'a list',
  'map-number': '{ word: size }, each size above 0',
  'map-text': '{ word: text }',
};

/**
 * A file's value types: valueTypes: { order-id: { writings, members, of, about, plural, reads, refuses,
 * currency, tolerance, near, step, unit, units } }. A file in a profile folder gives that profile's
 * own (profiles/default: the project's). What a file can say is data, and nothing else is taken: a
 * spelling of a type is a variant of it, read by its parent (a money sign's variant says which
 * currency its sign stands for); with no generator of its own, a type makes one up from what it reads.
 */
export function valueTypeFromFile(file: string, name: string, d: unknown): ValueTypeDef {
  const bad = (what: string) => new PbError('E_INPUT', `${file}: value type "${name}": ${what}`);
  const known = new Set(VALUE_PARTS.map((p) => p.key.split('.')[0]));
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw bad(`is { ${[...known].join(', ')} }`);
  const def = d as Record<string, unknown>;
  const extra = Object.keys(def).filter((k) => !known.has(k));
  if (extra.length)
    throw bad(`has ${extra.join(', ')}, which a value type does not take (${[...known].join(', ')})`);
  // Every part is read by its kind, as the value type parts table says (src/lexicon/valueparts.ts).
  const out: Record<string, unknown> = {};
  const every = (v: unknown, of: (x: unknown) => boolean) =>
    v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(of);
  for (const p of VALUE_PARTS) {
    const [top, sub] = p.key.split('.');
    const holder = sub === undefined ? def : (def[top] as Record<string, unknown> | undefined);
    const v = holder && typeof holder === 'object' ? holder[sub ?? top] : undefined;
    if (v === undefined) continue;
    let ok: unknown;
    if (p.kind === 'text') ok = typeof v === 'string' ? v : undefined;
    else if (p.kind === 'number') ok = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
    else if (p.kind === 'list' || p.kind === 'csv') ok = Array.isArray(v) ? v.map(String) : undefined;
    else if (p.kind === 'map-number') ok = every(v, (x) => typeof x === 'number' && x > 0) ? v : undefined;
    else if (p.kind === 'map-member') {
      const wrong = wrongMembers(v, 'value');
      if (wrong) throw bad(wrong);
      ok = Object.fromEntries(Object.entries(v as Members).map(([k, m]) => [k, memberDef(m, 'value')]));
    } else if (p.kind === 'map-text')
      ok = every(v, (x) => typeof x !== 'object')
        ? Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, String(x)]))
        : undefined;
    if (ok === undefined) throw bad(`${p.key} (${p.label}) is ${WHAT_PART[p.kind]}`);
    if (sub === undefined) out[top] = ok;
    else out[top] = { ...((out[top] as object) ?? {}), [sub]: ok };
  }
  if (!(out.writings as string[] | undefined)?.length && !out.of)
    throw bad('needs the ways it is written (writings), or the type it is a variant of (of)');
  if (def.near !== undefined) {
    const subs = VALUE_PARTS.filter((p) => p.key.startsWith('near.')).map((p) => p.key.slice(5));
    const n = def.near as Record<string, unknown>;
    if (!n || typeof n !== 'object' || Object.keys(n).some((x) => !subs.includes(x)))
      throw bad(
        `near is { ${subs.join(', ')} } (what "about" allows: a fraction of the value, and at least by)`,
      );
  }
  if (out.plural !== undefined && !/^[a-z][\w-]*$/.test(String(out.plural)))
    throw bad('plural is one word in lowercase (case-ids), as its name is');
  if (out.currency !== undefined && (typeof out.currency !== 'string' || !/^[A-Z]{3}$/.test(out.currency)))
    throw bad('currency is a three-letter currency code (USD, CAD …): the currency a sign stands for');
  const made = Object.keys((out.reads as object | undefined) ?? {});
  return {
    ...(out as Omit<ValueTypeDef, 'name' | 'from'>),
    name,
    // Made up from what it reads, when it says any.
    ...(made.length ? { generate: () => made[Math.floor(Math.random() * made.length)]! } : {}),
    from: file,
  };
}

/** Take in a type; one that is refused is told of, and the others are taken in all the same. */
async function takeIn(
  refused: RefusedType[],
  { kind, name, file }: Pick<RefusedType, 'kind' | 'name' | 'file'>,
  take: () => void | Promise<void>,
): Promise<void> {
  try {
    await take();
  } catch (e) {
    if (!(e instanceof PbError)) throw e;
    refused.push({ kind, name, file, error: e });
  }
}

async function defineValueTypesFrom(
  root: string,
  file: string,
  valueTypes: unknown,
  refused: RefusedType[],
  profile?: string,
): Promise<void> {
  if (valueTypes === undefined) return;
  const { defineValueType, withProfiles, wrongExamples } = await later(() => import('../lexicon/index.ts'));
  // One name, one meaning: a value type spelt like a word of another kind (a verb, a state …) in
  // the grammar in force is refused, and nothing runs until it is renamed.
  const { stepDefinitions, stepEngine } = await later(() => import('./core.ts'));
  const chain = profile && profile !== 'default' ? chainTo(root, profile) : undefined;
  const engine = chain ? stepEngine(root, chain) : stepEngine(root);
  const define = (name: string, d: unknown) => {
    const { plural } = (d ?? {}) as { plural?: unknown };
    const spelt = [name, ...(typeof plural === 'string' ? [plural] : [])].map((x) => x.toLowerCase());
    const clash = engine.compiled.forms.find((f) => spelt.includes(f.text) && f.kind !== 'valuetype');
    if (clash)
      throw new PbError(
        'E_CONFIG',
        `${relative(root, file)}: the value type "${name}" is spelt like the ${clash.kind} "${clash.key}": one name, one meaning`,
        {
          possibleCause: `this may be because the name is taken by the grammar; give the value type another name`,
        },
      );
    const def = valueTypeFromFile(file, name, d);
    // Its tags are tags of the library in force.
    // The merged definitions' library (an engine is shared by grammars that read alike, whatever their tags).
    const library = (chain ? stepDefinitions(root, chain) : stepDefinitions(root)).tags ?? {};
    const unknown = (def.tags ?? []).filter((t) => !library[t]);
    if (unknown.length)
      throw new PbError(
        'E_CONFIG',
        `${relative(root, file)}: the value type "${name}" carries the tag "${unknown[0]}", which is not in the tag library`,
        {
          candidates: Object.entries(library)
            .filter(([, x]) => !x.hidden && !x.locked)
            .map(([k]) => k),
          possibleCause:
            'this may be because the tag is spelt another way, or because no profile in force adds it (a profile defines a tag of its own)',
        },
      );
    defineValueType(def, profile && profile !== 'default' ? { profile } : {});
  };
  const kind = 'valuetype' as const;
  for (const [name, d] of Object.entries(valueTypes as Record<string, unknown>))
    await takeIn(refused, { kind, name, file }, () => define(name, d));
  // Its examples hold, once every type of the file is there (a variant may stand before its parent).
  const checked = (name: string) => {
    const wrong = withProfiles(chain?.slice(1) ?? [], () => wrongExamples(name));
    if (wrong.length)
      throw new PbError(
        'E_CONFIG',
        `${relative(root, file)}: the value type "${name}" does not do what its examples say: ${wrong[0]}`,
        {
          candidates: wrong.slice(1),
          possibleCause:
            'this may be because an example is not a value of the type, or because a writing is too narrow or too wide',
        },
      );
  };
  for (const name of Object.keys(valueTypes as object))
    if (!refused.some((r) => r.kind === kind && r.name === name && r.file === file))
      await takeIn(refused, { kind, name, file }, () => checked(name));
}

/** Load the project's selector files, types and value types, as a run does: one that is refused stops it. */
export async function loadSelectorFiles(root: string): Promise<void> {
  const [first] = await loadTypes(root);
  if (first) throw first.error;
}

/**
 * The same for what shows and writes definitions (the definition editor, `categories.show`): every
 * type that loads is there, and those refused are given back, each with its reason.
 */
export async function loadTypes(root: string): Promise<RefusedType[]> {
  const { catalog, entryValue } = await later(() => import('../data/index.ts'));
  // The catalog rescans on its own schedule; reload only when the selector files changed.
  const files = [...catalog(root).values()].filter((e) => e.kind === 'selectors');
  // A profile's own value types (profiles/<name>/valuetypes.selectors.yaml): the catalog leaves
  // profile folders to the profile loader, which reads element types, not value types, so they are
  // read here, each scoped to its profile.
  const profileTypes = profileValueTypeFiles(root);
  const sig = [...files.map((e) => e.file), ...profileTypes.map((f) => f.file)]
    .map((f) => `${f}:${statSync(f).mtimeMs}`)
    .join('|');
  if (selectorsFrom === root && sig === selectorsSig) return [];
  const refused: RefusedType[] = [];
  const { registerSelector } = await later(() => import('../select/index.ts'));
  const { registerCategory, unregisterCategory } = await later(() => import('../element-types/index.ts'));
  // A category removed from a file (reset to its defaults) must not linger.
  for (const n of fileCategories) unregisterCategory(n);
  fileCategories.clear();
  // Overrides for bad trees: `overrides:` in any selectors file, laid on every snapshot.
  const { setOverrides } = await later(() => import('../snapshot/index.ts'));
  const overrides: import('../snapshot/index.ts').Override[] = [];
  for (const { file, profile } of profileTypes) {
    const v = ((await later(() => import('yaml'))).default.parse(readFileSync(file, 'utf8')) ?? {}) as Record<
      string,
      unknown
    >;
    await defineValueTypesFrom(root, file, v.valueTypes, refused, profile);
  }
  for (const e of files) {
    const v = (entryValue(e, root) ?? {}) as Record<string, unknown>;
    if (v.overrides !== undefined) {
      if (!Array.isArray(v.overrides))
        throw new PbError('E_INPUT', `${e.file}: overrides must be a list`, {
          possibleCause:
            'overrides may be written as a single value (a list: overrides:\n  - find: \'css=[automationid="105"]\'\n    role: button\n    name: Save)',
        });
      for (const o of v.overrides as Record<string, unknown>[]) {
        if (!o || (typeof o.find !== 'string' && !Array.isArray(o.at)))
          throw new PbError('E_INPUT', `${e.file}: each override needs find (a query) or at (x, y, w, h)`);
        overrides.push({ ...(o as object), file: e.file } as import('../snapshot/index.ts').Override);
      }
    }
    // A project's own value types: valueTypes: { order-id: { writings, of, reads … } }.
    await defineValueTypesFrom(root, e.file, v.valueTypes, refused);
    const thresholds = (v.thresholds ?? {}) as Record<string, number>;
    for (const [k, q] of Object.entries(v)) {
      if (k === 'categories' || k === 'thresholds' || k === 'overrides' || k === 'valueTypes') continue;
      if (typeof q !== 'string')
        throw new PbError('E_INPUT', `${e.file}: selector "${k}" must be a query string`);
      registerSelector(`${e.key}.${k}`, q, thresholds[k] !== undefined ? { threshold: thresholds[k] } : {});
    }
    // A category is a query, or a definition block as data: { query, where,
    // aliases, plural, variants (references `usual: <built-in>` and queries, with when, unless and
    // keep), routes, words (a query per comparison word, $words standing for the quoted words),
    // states, hiddenNames, mousePath, look, fingerprints, copied }, or `removed` to take a built-in
    // type out of this project. extends, also and only are gone: the error shows the
    // reference that replaces them.
    const take = async (name: string, q: unknown) => {
      // What a type name may hold, for names a project writes.
      const { builtinCategory, checkTypeName, lacksRule } = await later(() =>
        later(() => import('../element-types/index.ts')),
      );
      try {
        if (!builtinCategory(name)) checkTypeName(name);
      } catch (err) {
        throw new PbError('E_INPUT', `${e.file}: ${(err as Error).message}`, {
          possibleCause: (err as PbError).possibleCause,
        });
      }
      const def = (typeof q === 'string' ? { query: q } : q) as Record<string, unknown> & {
        query?: string;
        where?: string;
        variants?: unknown[];
      };
      if (lacksRule(name, def))
        throw new PbError(
          'E_INPUT',
          `${e.file}: category "${name}" needs a query, roles, a css selector or variants`,
          {
            possibleCause: `the type may be missing its find rule (${name}: css=.card   or   ${name}: { query: css=.card, where: anywhere }   or   ${name}: { variants: [{ usual: Checkbox }, { query: role=switch }] })`,
          },
        );
      // Its parts are parts of a type, and its tags, states and mouse path (and its variants') words in force.
      const { checkType } = await later(() => import('./tags.ts'));
      checkType(name, def, e.file, root);
      // Every part with choices takes one of them (the type parts in force: where, mousePath, waitFor …).
      const { typePartsHere } = await later(() => import('./core.ts'));
      for (const p of typePartsHere(root))
        if (p.kind === 'choice' && p.on !== 'variant' && p.values) {
          const v = (def as Record<string, unknown>)[p.key];
          if (v !== undefined && !p.values.includes(v as string))
            throw new PbError(
              'E_INPUT',
              `${e.file}: category "${name}": ${p.key} is ${(p.values as string[]).map((x) => `"${x}"`).join(' or ')}`,
            );
        }
      registerCategory(name, def as Parameters<typeof registerCategory>[1]);
      fileCategories.add(name);
    };
    for (const [name, q] of Object.entries((v.categories ?? {}) as Record<string, unknown>))
      await takeIn(refused, { kind: 'type', name, file: e.file }, () => take(name, q));
  }
  setOverrides(overrides);
  selectorsFrom = root;
  // One refused is asked again: what it was refused for may stand in another file (a tag, a state).
  selectorsSig = refused.length ? '' : sig;
  (await later(() => import('./core.ts'))).typesReadOf(root);
  return refused;
}
