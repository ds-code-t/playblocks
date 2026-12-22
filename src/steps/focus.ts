// Where the steps are: the browser in focus, the tab of each browser, and the app in focus over them.
// It goes with the steps that run one after the other (a strand), not with the test: each line, each step
// with steps in it, each flow and each run in the background is a strand of its own. It begins where the
// steps around it are and moves by its own words alone, so steps that run at once never move each other.
//
// Once it ends, the steps around it are where its words led it; where they led nowhere, they are where they
// were. A run in the background never moves them. Where lines written side by side in code run at once and
// one goes elsewhere (`switch to`), nothing says which of them the next line follows: it is asked to say
// where it is, and never guesses. A step of their own (`step`, a flow) keeps the lines that go together.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Page, TestInfo } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import type { App } from './apps.ts';
import { nth } from './naming.ts';
import type { Session } from './session.ts';

/** Where steps are, as a value: a step that goes elsewhere makes a new one, so the same value is the same place. */
export interface Focus {
  /** The browsers gone to, the latest last; one that closes leaves the one before it in focus. */
  readonly browsers: readonly Session[];
  /** The tabs gone to in each browser, the latest last. */
  readonly tabs: ReadonlyMap<Session, readonly Page[]>;
  /** The apps gone to, the latest last. */
  readonly apps: readonly App[];
  /** The latest app is in focus, over the browser. */
  readonly inApp: boolean;
  /** What cannot be told, beside or after lines that ran at once: the places it may be. */
  readonly either?: {
    readonly front?: readonly Focus[];
    readonly tabs: ReadonlyMap<Session, readonly Page[]>;
  };
  /** The page a call was given. Closed, it leaves the steps nowhere, until their own words lead elsewhere. */
  readonly given?: Page;
}

const NOWHERE: Focus = { browsers: [], tabs: new Map(), apps: [], inApp: false };

/** Steps that run one after the other. */
interface Strand {
  /** The test they are of. */
  of: object;
  around?: Strand;
  /** Where its own steps began: what it moves is told from here. */
  from: Focus;
  now: Focus;
  /** The strands in it that run now, but for those in the background. */
  within: Set<Strand>;
  /** Of these, those that were not given their place: they lead the steps around them. */
  running: Set<Strand>;
  /** Where the strands in it that ran at once ended. */
  ends?: Focus[];
}

const strand = new AsyncLocalStorage<Strand>();
const roots = new WeakMap<object, Strand>();
const NO_TEST = {};

const begun = (of: object, at: Focus, around?: Strand): Strand => ({
  of,
  around,
  from: at,
  now: at,
  within: new Set(),
  running: new Set(),
});

/** The strand of a test that runs here: the innermost one, else the test's own. */
function here(info: TestInfo | undefined): Strand {
  const of = info ?? NO_TEST;
  for (let s = strand.getStore(); s; s = s.around) if (s.of === of) return s;
  let s = roots.get(of);
  if (!s) roots.set(of, (s = begun(of, NOWHERE)));
  return s;
}

const inFront = (f: Focus): Session | App | undefined => (f.inApp ? f.apps.at(-1) : f.browsers.at(-1));
/** The tab of a browser gone to last; none of one that was not gone to. */
const tabOf = (f: Focus, s: Session): Page | undefined =>
  f.tabs.get(s)?.at(-1) ?? (f.browsers.includes(s) ? s.first : undefined);

/** What a strand's own words changed, laid on where the steps around it are. */
function after(base: Focus, from: Focus, now: Focus): Focus {
  if (now === from) return base;
  const tabs = new Map(base.tabs);
  const unsure = new Map(base.either?.tabs);
  for (const [s, gone] of now.tabs)
    if (gone.at(-1) !== tabOf(from, s) || from.either?.tabs.has(s) !== now.either?.tabs.has(s)) {
      tabs.set(s, gone);
      if (!now.either?.tabs.has(s)) unsure.delete(s);
    }
  // Gone to another browser, no app is over it unless one was gone to there; gone to an app alone, it is
  // over the browser the steps around are in.
  const settled = !!from.either?.front && !now.either?.front;
  const browser = settled || now.browsers.at(-1) !== from.browsers.at(-1);
  const front = browser || now.inApp !== from.inApp || now.apps.at(-1) !== from.apps.at(-1) ? now : base;
  const { browsers } = browser ? now : base;
  const either = { front: front.either?.front, tabs: unsure };
  // What the steps around were given they still have, where nothing here left it.
  const { given } = base;
  const kept = !!given && !front.inApp && tabs.get(browsers.at(-1)!)?.at(-1) === given;
  return {
    browsers,
    apps: front.apps,
    inApp: front.inApp,
    tabs,
    ...(either.front || unsure.size ? { either } : {}),
    ...(kept ? { given } : {}),
  };
}

/** One place of several it may be: what all of them say, and no guess for the rest. */
function joined(ends: readonly Focus[]): Focus {
  const [one, ...more] = ends;
  if (more.every((f) => f === one)) return one;
  const tabs = new Map<Session, readonly Page[]>();
  const unsure = new Map<Session, readonly Page[]>();
  for (const s of new Set(ends.flatMap((f) => [...f.tabs.keys()]))) {
    const all = [...new Set(ends.flatMap((f) => tabOf(f, s) ?? []))];
    const split = all.length > 1 || ends.some((f) => f.either?.tabs.has(s));
    if (split) unsure.set(s, all);
    tabs.set(s, ends.findLast((f) => f.tabs.has(s))!.tabs.get(s)!);
  }
  const split = ends.some((f) => f.either?.front || inFront(f) !== inFront(one));
  const either = { ...(split ? { front: ends.flatMap((f) => f.either?.front ?? f) } : {}), tabs: unsure };
  return { ...one, tabs, either: split || unsure.size ? either : undefined };
}

/** Where the steps of a strand are now. */
function nowIn(s: Strand): Focus {
  if (!s.ends) return s.now;
  if (s.running.size) return joined([s.now, ...s.ends]);
  s.now = joined(s.ends);
  s.ends = undefined;
  return s.now;
}

/**
 * Run steps as a strand of their own. `at` is the place it is given, else it begins where the steps around
 * it are. One that runs in the `background` leaves those where they are.
 */
export async function ownStrand<T>(
  info: TestInfo | undefined,
  fn: () => T | Promise<T>,
  { at, background }: { at?: Focus; background?: boolean } = {},
): Promise<T> {
  const around = here(info);
  const since = nowIn(around);
  const me = begun(around.of, at ?? since, around);
  const beside = !at && !background;
  if (!background) around.within.add(me);
  if (beside) {
    if (around.running.size) around.ends ??= [];
    around.running.add(me);
  }
  try {
    return await strand.run(me, fn);
  } finally {
    around.within.delete(me);
    around.running.delete(me);
    const now = nowIn(me);
    // One given its place has no part in where the steps around it are, unless it went on from there.
    if (beside || (at && now !== me.from)) {
      if (around.running.size) around.ends ??= [];
      const end = after(since, me.from, now);
      if (!around.ends) around.now = end;
      else if (!around.ends.includes(end)) around.ends.push(end);
    }
  }
}

/** The steps here begin at a place: getting there is no move of theirs. */
export function beginAt(info: TestInfo | undefined, at: Focus): void {
  Object.assign(here(info), { from: at, now: at, ends: undefined });
}

/** Where the steps here are. */
export const focusHere = (info: TestInfo | undefined): Focus => nowIn(here(info));

/** Where the steps here are, or, while one of them runs, where that one is: where it was stopped, once it was. */
export function focusLeft(info: TestInfo | undefined): Focus {
  let s = here(info);
  for (let next: Strand | undefined = s; next; next = [...next.within].at(-1)) s = next;
  return nowIn(s);
}

/** The steps here go elsewhere. */
export function goTo(info: TestInfo | undefined, at: Focus): void {
  Object.assign(here(info), { now: at, ends: undefined });
}

/** No browser is in focus and none stands in for it: that cannot be told, or the page given is closed. */
export const isNowhere = (f: Focus): boolean => !!f.either?.front || !!f.given?.isClosed();

/** The browser in focus, open or the one before it; none where the steps are nowhere. */
export const browserOf = (f: Focus): Session | undefined =>
  isNowhere(f) ? undefined : f.browsers.findLast((s) => !s.closed);

/** The app in focus; one that closes leaves the app before it in focus, else the browser. */
export const appOfFocus = (f: Focus): App | undefined =>
  f.inApp && !f.either?.front ? f.apps.findLast((a) => !a.closed) : undefined;

/** The tab of a browser the steps are in: the latest gone to that is open, else its last; none where that cannot be told. */
export function tabIn(f: Focus, s: Session): Page | undefined {
  if (f.either?.tabs.has(s)) return undefined;
  const gone = f.tabs.get(s) ?? [s.first];
  return gone.findLast((p) => !p.isClosed()) ?? s.pages.at(-1) ?? gone.at(-1);
}

/** The same with a browser in focus, and no app over it. */
export const withBrowser = (f: Focus, s: Session): Focus => ({
  ...f,
  browsers: [...f.browsers.filter((b) => b !== s && !b.closed), s],
  inApp: false,
  either: f.either?.tabs.size ? { tabs: f.either.tabs } : undefined,
  given: undefined,
});

/** The same with an app in focus. */
export const withApp = (f: Focus, app: App): Focus => ({
  ...f,
  apps: [...f.apps.filter((a) => a !== app && !a.closed), app],
  inApp: true,
  either: f.either?.tabs.size ? { tabs: f.either.tabs } : undefined,
  given: undefined,
});

/** The same with a tab in front of its browser. */
export function withTab(f: Focus, s: Session, tab: Page): Focus {
  const unsure = new Map(f.either?.tabs);
  unsure.delete(s);
  const either = f.either?.front || unsure.size ? { ...f.either, tabs: unsure } : undefined;
  const gone = (f.tabs.get(s) ?? [s.first]).filter((p) => p !== tab && !p.isClosed());
  return { ...f, tabs: new Map(f.tabs).set(s, [...gone, tab]), either, given: undefined };
}

/** Steps close a page by their own words: where it is the one they were given, they go on where they were before. */
export async function closing<T>(info: TestInfo | undefined, close: () => Promise<T>): Promise<T> {
  const { given } = focusHere(info);
  const open = given && !given.isClosed();
  const r = await close();
  if (open && given.isClosed()) goTo(info, { ...focusHere(info), given: undefined });
  return r;
}

/** A page given on purpose is where the steps go, or nowhere. */
export const givenClosed = (): PbError =>
  new PbError('E_STATE', 'the page this step was given is closed', {
    possibleCause:
      'this may be because the page closed itself, or the test closed it; a step that goes on elsewhere says where (in the 1st Browser, …)',
  });

/**
 * Why steps have no browser, or no tab of one, to act in: the page they were given is closed, or of lines
 * that run at once, one went elsewhere. Undefined where they have. `all` is the browsers that are open, in
 * the order they opened.
 */
export function unsureSaid(f: Focus, all: readonly Session[], s = browserOf(f)): PbError | undefined {
  if (f.given?.isClosed()) return givenClosed();
  const tabs = s && f.either?.tabs.get(s);
  const places = f.either?.front
    ? f.either.front.flatMap((x) => {
        const app = appOfFocus(x);
        const b = browserOf(x);
        if (app) return app.desktop ? 'the Root Context' : `the "${app.name}" App`;
        return b ? (b.name ? `the "${b.name}" Browser` : `the ${nth(all.indexOf(b) + 1)} Browser`) : [];
      })
    : tabs?.map((p) => `the ${nth(s!.pages.indexOf(p) + 1)} Tab`);
  if (!places) return undefined;
  const each = [...new Set(places)];
  return new PbError(
    'E_AMBIGUOUS',
    `of lines that run at once, one went elsewhere: this line could be in ${each.join(' or ')}`,
    {
      possibleCause:
        "this may be because lines written side by side in the code are not in a step of their own (step('…', async () => { … }) keeps those that go together); or this line can say where it is (in the 1st Browser, …)",
    },
  );
}
