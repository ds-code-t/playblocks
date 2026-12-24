// Where the steps are: the browser in focus, the tab of each browser, and the app in focus over them.
// It goes with the steps that run one after the other (a strand), not with the test: each line, each step
// with steps in it, each flow and each run in the background is a strand of its own. It begins where the
// steps around it are and moves by its own words alone, so steps that run at once never move each other.
//
// Once it ends, the steps around it are where its words led it; where they led nowhere, they are where they
// were. A run in the background never moves them. Where lines written side by side in code run at once and
// one goes elsewhere (`switch to`), nothing says which of them the next line follows: each place it may be is
// kept, by the steps around those too, and it is asked to say where it is, and never guesses. Which places
// those are is told when a line asks: what has closed by then leads to what was before it, and where all of
// them lead to one, that is where it is. A step of their own (`step`, a flow) keeps the lines that go together.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Page, TestInfo } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import type { App } from './apps.ts';
import { nth } from './naming.ts';
import type { Session } from './session.ts';

/** One place the steps may be: what they went to. What closes leaves the one gone to before it. */
interface Place {
  /** The browsers gone to, the latest last. */
  readonly browsers: readonly Session[];
  /** The apps gone to, the latest last. */
  readonly apps: readonly App[];
  /** The latest app is in focus, over the browser. */
  readonly inApp: boolean;
  /** The page a call was given. Closed, it leaves the steps nowhere, until their own words lead elsewhere. */
  readonly given?: { readonly page: Page; readonly of: Session };
}

/** The tabs gone to in a browser, the latest last. */
type Gone = readonly Page[];

/** Where steps are, as a value: a step that goes elsewhere makes a new one, so the same value is the same place. */
export interface Focus {
  /** One; several only beside or after lines that ran at once, where nothing says which. */
  readonly places: readonly Place[];
  /** The tabs gone to in each browser, in the same way: several where nothing says which of its tabs it is. */
  readonly tabs: ReadonlyMap<Session, readonly Gone[]>;
}

const NOWHERE: Focus = { places: [{ browsers: [], apps: [], inApp: false }], tabs: new Map() };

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
  /** Another of the strand around it leads those steps, or led them, while it runs. */
  beside?: boolean;
  /** Where the strands in it that ran at once ended. */
  ends?: Focus[];
  /** How many dialogs of each browser are over for its steps, which have done something else since. */
  over: Map<Session, number>;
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
  over: new Map(around?.over),
});

/** The strand of a test that runs here: the innermost one, else the test's own. */
function here(info: TestInfo | undefined): Strand {
  const of = info ?? NO_TEST;
  for (let s = strand.getStore(); s; s = s.around) if (s.of === of) return s;
  let s = roots.get(of);
  if (!s) roots.set(of, (s = begun(of, NOWHERE)));
  return s;
}

const openTab = (p: Page): boolean => !p.isClosed();
const open = (x: { closed?: true }): boolean => !x.closed;

/** What is in front in one place: the page it was given, where that is closed; nothing where it went to none. */
type Front = App | Session | Page;
const isPage = (x: Front): x is Page => 'isClosed' in x;
const isBrowser = (x: Front): x is Session => 'pages' in x;
const browserAt = (p: Place): Session | undefined => p.browsers.findLast(open);
const appAt = (p: Place): App | undefined => (p.inApp ? p.apps.findLast(open) : undefined);
const closedPage = ({ given }: Place): Page | undefined => (given?.page.isClosed() ? given.page : undefined);
const frontAt = (p: Place): Front | undefined => closedPage(p) ?? appAt(p) ?? browserAt(p);

/** What the places lead to: one, where it can be told. */
const each = <T>(f: Focus, at: (p: Place) => T | undefined): T[] => [
  ...new Set(f.places.flatMap((p) => at(p) ?? [])),
];

/** The tabs gone to in a browser: its first in one that was not gone to. */
const goneIn = (f: Focus, s: Session): readonly Gone[] => f.tabs.get(s) ?? [[s.first]];
/** The tab they lead to: the latest that is open, else the browser's last. */
const tabAt = (gone: Gone, s: Session): Page =>
  gone.findLast(openTab) ?? s.pages.at(-1) ?? gone.at(-1) ?? s.first;
/** The tabs of a browser it may be in: one, where it can be told. */
const tabsIn = (f: Focus, s: Session): Page[] => [...new Set(goneIn(f, s).map((g) => tabAt(g, s)))];

const sameList = <T>(a: readonly T[], b: readonly T[]): boolean =>
  a.length === b.length && a.every((x, i) => x === b[i]);
/** The same tabs gone to, whatever has closed since. */
const sameGone = (a: readonly Gone[], b: readonly Gone[]): boolean =>
  a === b || (a.length === b.length && a.every((g, i) => sameList(g.filter(openTab), b[i].filter(openTab))));
/** The same now, and whatever closes. */
const samePlace = (a: Place, b: Place): boolean =>
  a.inApp === b.inApp &&
  a.given?.page === b.given?.page &&
  sameList(a.browsers, b.browsers) &&
  sameList(a.apps, b.apps);
const once = <T>(all: readonly T[], same: (a: T, b: T) => boolean): T[] =>
  all.filter((x, i) => all.findIndex((y) => same(x, y)) === i);

/** What a strand's own words changed, laid on where the steps around it are. */
function after(base: Focus, from: Focus, now: Focus): Focus {
  if (now === from) return base;
  if (base === from) return now;
  // Its steps began elsewhere than the steps around it are: what is still as it was there is no move of theirs.
  const tabs = new Map(base.tabs);
  const left = new Set<Session>();
  for (const [s, gone] of now.tabs) {
    if (sameGone(gone, goneIn(from, s))) continue;
    const was = tabsIn(from, s);
    const moved = was.length > 1 ? gone : gone.filter((g) => tabAt(g, s) !== was[0]);
    if (!moved.length) continue;
    const all = moved.length === gone.length;
    tabs.set(s, all ? moved : once([...goneIn(base, s), ...moved], sameList));
    if (all) left.add(s);
  }
  // What the steps around were given they still have, where nothing here left it.
  const around = base.places.map((p) => (p.given && left.has(p.given.of) ? { ...p, given: undefined } : p));
  const [browser, ...others] = each(from, browserAt);
  const [app] = each(from, appAt);
  const places = now.places.flatMap((p) => {
    const elsewhere = appAt(p) !== app;
    // Gone to another browser, no app is over it unless one was gone to there; gone to an app alone, it is
    // over the browser the steps around are in.
    if (browserAt(p) && (others.length ? elsewhere : browserAt(p) !== browser)) return p;
    if (!elsewhere) return around;
    const { apps, inApp } = p;
    return around.map((b) => ({ ...b, apps, inApp, given: inApp ? undefined : b.given }));
  });
  const end = once(places, samePlace);
  return sameList(end, base.places) && sameList([...tabs.values()], [...base.tabs.values()])
    ? base
    : { places: end, tabs };
}

/** Every place it may be, each once; what has closed is left out, for nothing leads back there. */
function joined(ends: readonly Focus[]): Focus {
  const [one, ...more] = ends;
  if (more.every((f) => f === one)) return one;
  const places = ends.flatMap((f) =>
    f.places.map((p) => ({ ...p, browsers: p.browsers.filter(open), apps: p.apps.filter(open) })),
  );
  const tabs = new Map<Session, readonly Gone[]>();
  for (const s of new Set(ends.flatMap((f) => [...f.tabs.keys()]))) {
    if (s.closed) continue;
    const gone = ends.flatMap((f) => goneIn(f, s).map((g) => g.filter(openTab)));
    tabs.set(s, once(gone, sameList));
  }
  return { places: once(places, samePlace), tabs };
}

/** Where the steps of a strand are now. */
function nowIn(s: Strand): Focus {
  if (!s.ends) return s.now;
  if (s.running.size) return joined([s.now, ...s.ends]);
  s.now = joined(s.ends);
  s.ends = undefined;
  return s.now;
}

/** Other steps lead, or led, the ones around these while they run. */
const besides = (around: Strand): void => {
  for (const s of around.within) s.beside = true;
};

/** A strand led the steps around it somewhere: there or, where others led them beside it, to one more place they may be. */
function lead(around: Strand, me: Strand, end: Focus): void {
  besides(around);
  if (around.running.size) around.ends ??= [];
  else if (me.beside) around.ends = [nowIn(around)];
  if (around.ends) around.ends = [joined([...around.ends, end])];
  else around.now = end;
}

const letOver = (me: Strand, s: Session, n: number): void =>
  void me.over.set(s, Math.max(n, me.over.get(s) ?? 0));

/**
 * Run steps as a strand of their own. `at` is the place it is given, else it begins where the steps around
 * it are. One that runs in the `background` leaves those where they are. A dialog that is over for its steps is
 * over for those around it too, but for one in the background or `aside` (a hook's, a trigger's).
 */
export async function ownStrand<T>(
  info: TestInfo | undefined,
  fn: () => T | Promise<T>,
  { at, background, aside = background }: { at?: Focus; background?: boolean; aside?: boolean } = {},
): Promise<T> {
  const around = here(info);
  const since = nowIn(around);
  const me = begun(around.of, at ?? since, around);
  me.beside = around.running.size > 0;
  if (!at && !background) {
    besides(around);
    around.running.add(me);
  }
  if (!background) around.within.add(me);
  try {
    return await strand.run(me, fn);
  } finally {
    around.within.delete(me);
    around.running.delete(me);
    if (!aside) for (const [s, n] of me.over) letOver(around, s, n);
    const end = after(since, me.from, nowIn(me));
    // One given its place has no part in where the steps around it are, unless it went on from there.
    if (!background && !(at && end === since)) lead(around, me, end);
  }
}

/** So many dialogs of a browser are over for the steps here: they have done something else since. */
export const endDialogs = (info: TestInfo | undefined, s: Session, n: number): void =>
  letOver(here(info), s, n);
/** How many are. */
export const dialogsOver = (info: TestInfo | undefined, s: Session): number => here(info).over.get(s) ?? 0;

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
export const isNowhere = (f: Focus): boolean =>
  f.places.some(closedPage) || each(f, frontAt).length > 1 || each(f, browserAt).length > 1;

/** The browser in focus, open or the one before it; none where the steps are nowhere. */
export const browserOf = (f: Focus): Session | undefined =>
  isNowhere(f) ? undefined : each(f, browserAt)[0];

/** The app in focus; one that closes leaves the app before it in focus, else the browser. */
export const appOfFocus = (f: Focus): App | undefined =>
  each(f, frontAt).length > 1 ? undefined : each(f, appAt)[0];

/** The tab of a browser the steps are in: the latest gone to that is open, else its last; none where that cannot be told. */
export function tabIn(f: Focus, s: Session): Page | undefined {
  const [tab, ...others] = tabsIn(f, s);
  return others.length ? undefined : tab;
}

/** The same with a browser in focus, and no app over it, unless it comes in `under` the one there is. */
export const withBrowser = (f: Focus, s: Session, { under = false } = {}): Focus => ({
  ...f,
  places: once(
    f.places.map(({ browsers, apps, inApp }) => ({
      browsers: [...browsers.filter((b) => b !== s && open(b)), s],
      apps,
      inApp: under && inApp,
    })),
    samePlace,
  ),
});

/** The same with an app in focus. */
export const withApp = (f: Focus, app: App): Focus => ({
  ...f,
  places: once(
    f.places.map(({ browsers, apps }) => ({
      browsers,
      apps: [...apps.filter((a) => a !== app && open(a)), app],
      inApp: true,
    })),
    samePlace,
  ),
});

const letGo = (f: Focus, page = (_: Page) => true): Focus => ({
  ...f,
  places: once(
    f.places.map((p) => (p.given && page(p.given.page) ? { ...p, given: undefined } : p)),
    samePlace,
  ),
});

const been = new WeakSet<Page>();
/** Whether steps have gone to a tab by their own words, or were given it. */
export const goneTo = (tab: Page): boolean => been.has(tab);

/** The same with a tab in front of its browser. */
export function withTab(f: Focus, s: Session, tab: Page): Focus {
  been.add(tab);
  const gone = goneIn(f, s).map((g) => [...g.filter((p) => p !== tab && openTab(p)), tab]);
  return { ...letGo(f), tabs: new Map(f.tabs).set(s, once(gone, sameList)) };
}

/** A page that is given: its browser and its tab alone, and no app over them. */
export function inPage(f: Focus, s: Session, page: Page): Focus {
  const at = withTab(withBrowser(f, s), s, page);
  return { ...at, places: at.places.map((p) => ({ ...p, given: { page, of: s } })) };
}

/** Steps close a page by their own words: where it is the one they were given, they go on where they were before. */
export async function closing<T>(info: TestInfo | undefined, close: () => Promise<T>): Promise<T> {
  const given = focusHere(info).places.flatMap((p) => (closedPage(p) ? [] : (p.given?.page ?? [])));
  const r = await close();
  if (given.some((p) => p.isClosed()))
    goTo(
      info,
      letGo(focusHere(info), (p) => p.isClosed() && given.includes(p)),
    );
  return r;
}

const nowhere = new WeakSet<object>();
/** Whether an error says that a step had no page to be on, or that nothing says which of several it is. */
export const onNoPage = (e: unknown): boolean => nowhere.has(e as object);
/** An error that leaves its step on no page. */
export function ledNowhere<E>(e: E): E {
  if (e && typeof e === 'object') nowhere.add(e);
  return e;
}
const leftNowhere = (...said: ConstructorParameters<typeof PbError>): PbError =>
  ledNowhere(new PbError(...said));

/** A page given on purpose is where the steps go, or nowhere. */
export const givenClosed = (): PbError =>
  leftNowhere('E_STATE', 'the page this step was given is closed', {
    possibleCause:
      'this may be because the page closed itself, or the test closed it; a step that goes on elsewhere says where (in the 1st Browser, …)',
  });

/**
 * Why steps have no browser, or no tab of the one that is said, to act in: the page they were given is closed,
 * or of lines that run at once, one went elsewhere. Undefined where they have. `all` is the browsers that are
 * open, in the order they opened.
 */
export function unsureSaid(f: Focus, all: readonly Session[], s = browserOf(f)): PbError | undefined {
  const fronts = each(f, frontAt);
  if (!s && fronts.length && fronts.every(isPage)) return givenClosed();
  const said = (x: Front): string => {
    if (isPage(x)) return 'the page it was given, which is closed';
    if (isBrowser(x)) return x.name ? `the "${x.name}" Browser` : `the ${nth(all.indexOf(x) + 1)} Browser`;
    return x.desktop ? 'the Root Context' : `the "${x.name}" App`;
  };
  const places = s
    ? tabsIn(f, s).map((p) => `the ${nth(s.pages.indexOf(p) + 1)} Tab`)
    : (fronts.length > 1 ? fronts : each(f, browserAt)).map(said);
  if (places.length < 2) return undefined;
  return leftNowhere(
    'E_AMBIGUOUS',
    `of lines that run at once, one went elsewhere: this line could be in ${[...new Set(places)].join(' or ')}`,
    {
      possibleCause:
        "this may be because lines written side by side in the code are not in a step of their own (step('…', async () => { … }) keeps those that go together); or this line can say where it is (in the 1st Browser, …)",
    },
  );
}
