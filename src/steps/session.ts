// Who acts and where: actors, their browser sessions, tabs, and dialogs.
//
// An actor is a named profile ("Alice") with its own browser context, settings, and login.
// "I" is the default actor: the test's own page. Steps that name an actor run in that actor's
// session, and the actor stays current until another is named or the enclosing actingAs ends.
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Dialog,
  Page,
  TestInfo,
} from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { actorKey, registerActorName } from './grammar.ts';

export type StepMode = 'human' | 'full';

export interface ActorDef {
  /** The word used in sentences; defaults to the key, capitalized. */
  name?: string;
  /** browser (default) or desktop. */
  target?: 'browser' | 'desktop';
  /** Options for the actor's browser context (baseURL, locale, viewport, ...). */
  browser?: BrowserContextOptions;
  mode?: StepMode;
  /** Free data for the login steps ({{actor.credentials.user}}); secrets as {{secret:...}} references. */
  credentials?: Record<string, unknown>;
  login?: {
    /** Sentences run as the actor to log in. */
    steps?: string[];
    /** A check sentence that is true when the saved login still works. */
    check?: string;
    /**
     * Every test starts clean (Dan, 2026-12-02): by default (`test`) the actor logs in fresh in
     * each test and nothing is saved. `run` opts in to sharing one login across the tests of a
     * run (checked before each reuse, and deleted when the next run starts). `never` is `test`.
     */
    reuse?: 'run' | 'test' | 'never';
  };
  color?: string;
}

const defs = new Map<string, ActorDef>();

const cap = (k: string) =>
  k.replace(/(^|[-_ ])(\w)/g, (_m, s: string, c: string) => `${s ? ' ' : ''}${c.toUpperCase()}`);

/** Define an actor by key, for example defineActor('alice', { login: { steps: [...] } }). */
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
  const all = (found[0].endsWith('.json') ? JSON.parse(text) : (await import('yaml')).parse(text)) as Record<
    string,
    ActorDef
  >;
  for (const [key, def] of Object.entries(all ?? {})) defineActor(key, def ?? {});
  loadedFrom = root;
  loadedSig = sig;
}

// ---------- sessions ----------

export interface Session {
  key: string;
  name: string;
  context: BrowserContext;
  pages: Page[];
  current: Page;
  /** Pages in the order they were switched to (for "the previous Tab"). */
  history: Page[];
  armed?: { action: 'accept' | 'dismiss'; text?: string };
  lastDialog?: string;
}

interface TestState {
  info?: TestInfo;
  browser?: Browser;
  actor: string;
  sessions: Map<string, Session>;
}

const states = new WeakMap<object, TestState>();
const NO_TEST = {};

function stateOf(info: TestInfo | undefined): TestState {
  const k = info ?? NO_TEST;
  let s = states.get(k);
  if (!s) {
    s = { info, actor: 'me', sessions: new Map() };
    states.set(k, s);
  }
  return s;
}

function watch(page: Page, s: Session): void {
  if ((page as Page & { __pbWatched?: boolean }).__pbWatched) return;
  (page as Page & { __pbWatched?: boolean }).__pbWatched = true;
  page.on('dialog', async (d: Dialog) => {
    s.lastDialog = d.message();
    const arm = s.armed;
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
    s.history = s.history.filter((p) => p !== page);
    if (s.current === page && s.pages.length) s.current = s.history.at(-1) ?? s.pages[s.pages.length - 1];
  });
}

function makeSession(key: string, name: string, context: BrowserContext, page: Page): Session {
  const s: Session = { key, name, context, pages: [...context.pages()], current: page, history: [page] };
  if (!s.pages.includes(page)) s.pages.push(page);
  for (const p of s.pages) watch(p, s);
  context.on('page', (p) => {
    if (!s.pages.includes(p)) s.pages.push(p);
    watch(p, s);
  });
  return s;
}

/** Register the test's own page as the default actor's session (done by PlayBlocks' test). */
export function registerTestSession(info: TestInfo | undefined, page: Page, browser?: Browser): void {
  const st = stateOf(info);
  st.browser = browser ?? st.browser;
  const old = st.sessions.get('me');
  if (old && old.current === page) return;
  st.sessions.set('me', makeSession('me', 'I', page.context(), page));
}

/** Close every actor context a test opened (the default actor's context belongs to Playwright). */
export async function closeTestSessions(info: TestInfo | undefined): Promise<void> {
  const st = stateOf(info);
  for (const [k, s] of st.sessions) if (k !== 'me') await s.context.close().catch(() => {});
  st.sessions.clear();
  st.actor = 'me';
}

export function hasSession(info: TestInfo | undefined, key: string): boolean {
  return stateOf(info).sessions.has(key);
}

/** Remember the browser for actor sessions (PlayBlocks' test does this for every test). */
export function registerBrowser(info: TestInfo | undefined, browser: Browser): void {
  stateOf(info).browser = browser;
}

export function currentActor(info: TestInfo | undefined): string {
  return stateOf(info).actor;
}

export function setActor(info: TestInfo | undefined, key: string): void {
  stateOf(info).actor = key;
}

/** Resolve an actor as written in a sentence ("I", "Alice") to its key. */
export function keyOf(name: string): string {
  const k = actorKey(name);
  if (!k) throw new PbError('E_INPUT', `unknown actor "${name}"`);
  return k;
}

function authDir(): string {
  return join(process.env.PLAYBLOCKS_RESULTS_DIR ?? join(process.cwd(), 'playblocks-results'), '.auth');
}

async function withLock<T>(file: string, fn: () => Promise<T>): Promise<T> {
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
        throw new PbError('E_TIMEOUT', `waited too long for the login lock ${lock}`);
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(lock, { force: true });
  }
}

export type LoginRunner = (
  sentence: string,
  session: Session,
  def: ActorDef,
  check: boolean,
) => Promise<unknown>;

/** The session for an actor in the current test, created (and logged in) on first use. */
export async function sessionFor(
  info: TestInfo | undefined,
  key: string,
  run: LoginRunner,
): Promise<Session> {
  const st = stateOf(info);
  const have = st.sessions.get(key);
  if (have) return have;
  if (key === 'me')
    throw new PbError('E_STATE', 'the default actor has no page', {
      fix: "import test from 'playblocks', or pass { page }",
    });
  const def = defs.get(key);
  if (!def) throw new PbError('E_INPUT', `unknown actor "${key}"`);
  if (def.target === 'desktop')
    throw new PbError(
      'E_UNSUPPORTED',
      `actor "${key}" is a desktop actor; desktop actors run through the desktop driver (playblocks step --session)`,
    );
  const browser = st.browser ?? st.sessions.get('me')?.context.browser() ?? undefined;
  if (!browser)
    throw new PbError('E_STATE', `cannot open a browser for actor "${key}"`, {
      fix: "use PlayBlocks' test so the browser is known",
    });
  const name = def.name ?? cap(key);
  const file = join(authDir(), `${key}.json`);
  const reuse = def.login?.reuse ?? 'test';
  const open = async (state?: string) => {
    const context = await browser.newContext({
      ...(def.browser ?? {}),
      ...(state ? { storageState: state } : {}),
    });
    const page = await context.newPage();
    const s = makeSession(key, name, context, page);
    st.sessions.set(key, s);
    return s;
  };
  if (!def.login?.steps?.length) return open();
  const login = async () => {
    let s: Session | undefined;
    if (reuse === 'run' && existsSync(file)) {
      s = await open(file);
      if (!def.login?.check || (await run(def.login.check, s, def, true))) return s;
      await s.context.close();
      st.sessions.delete(key);
    }
    s = await open();
    for (const sentence of def.login?.steps ?? []) await run(sentence, s, def, false);
    if (def.login?.check && !(await run(def.login.check, s, def, true)))
      throw new PbError(
        'E_STATE',
        `actor "${name}" logged in, but the check "${def.login.check}" is still false`,
      );
    if (reuse === 'run') await s.context.storageState({ path: file });
    return s;
  };
  return reuse === 'run' ? withLock(file, login) : login();
}

// ---------- selector files ----------

let selectorsFrom: string | undefined;
let selectorsSig: string | undefined;

/**
 * Load named selectors and categories from *.selectors.yaml / .json files (query decision 6,
 * data-model decision 1). In checkout.selectors.yaml, "saveIcon: image=icons/save.png@0.8" is the
 * named selector @checkout.saveIcon; a "categories:" map registers categories by query, and a
 * "thresholds:" map gives image thresholds per selector.
 */
export async function loadSelectorFiles(root: string): Promise<void> {
  const { catalog, entryValue } = await import('../data/index.ts');
  // The catalog rescans on its own schedule; reload only when the selector files changed.
  const files = [...catalog(root).values()].filter((e) => e.kind === 'selectors');
  const sig = files.map((e) => `${e.file}:${statSync(e.file).mtimeMs}`).join('|');
  if (selectorsFrom === root && sig === selectorsSig) return;
  const { registerSelector } = await import('../select/index.ts');
  const { registerCategory } = await import('../describe/index.ts');
  for (const e of files) {
    const v = (entryValue(e, root) ?? {}) as Record<string, unknown>;
    const thresholds = (v.thresholds ?? {}) as Record<string, number>;
    for (const [k, q] of Object.entries(v)) {
      if (k === 'categories' || k === 'thresholds') continue;
      if (typeof q !== 'string')
        throw new PbError('E_INPUT', `${e.file}: selector "${k}" must be a query string`);
      registerSelector(`${e.key}.${k}`, q, thresholds[k] !== undefined ? { threshold: thresholds[k] } : {});
    }
    for (const [name, q] of Object.entries((v.categories ?? {}) as Record<string, string>))
      registerCategory(name, { query: q });
  }
  selectorsFrom = root;
  selectorsSig = sig;
}
