// The whenever rows that are not on a moment: events, timers and watchdogs. Each is one whenever
// line (whenever <condition>, <step>), put in force by its whenever block while the steps nested
// beneath it run (or, standalone in a profile's body, wherever the profile is in force), and named
// by its line; PlayBlocks' default row "loop limit" is one, switched off by name.
//
// Its condition is one cheap check: a URL change, a page load, a change on the page, a signal, or
// every so many seconds. Only when it holds does the step run. Options: fire at most once, a gap
// between firings, a delay before it starts watching. A row fires at the next safe point after its
// condition is met (after a phrase or a step), so it never acts while a phrase is half done; in the
// run's log it is a step of its own, "trigger: <line>", where it fired. A blocked page is answered
// at once (src/steps/blocked.ts).
//
// Running alongside: a watchdog (a step or the test takes over …, a loop runs over …) watches a step
// or the test while it runs. Past its limit it stops the step at the next phrase or loop pass (never
// with the browser half-acting), and the row's step runs: failing the test, or a cleanup after which
// the test goes on.
import type { Page, TestInfo } from '@playwright/test';
import { cleaningUp, currentScope, hasEnded, type Scope } from '../data/index.ts';
import { documentIn, shot } from '../driver-browser/index.ts';
import { costsNow } from '../own/index.ts';
import {
  currentStepPath,
  decodePicture,
  DEFAULT_SIGNALS,
  effectiveSignals,
  eventsAfter,
  liveEntries,
  lookedForAt,
  recordEvent,
  scanLog,
  scanOwn,
  scanPictures,
  scanText,
  type SignalDef,
} from '../records/index.ts';
import type { HookItem, TriggerItem, Triggers } from '../settings/index.ts';
import { pageWords } from '../snapshot/index.ts';
import { pageFrame } from './capture.ts';
import { tabOpenedAt } from './session.ts';
import { pageOfRow, watchRows } from './watching.ts';
import { later } from '../registry/index.ts';

interface State {
  /** every: the timer that marks it due, and whether it is due now. */
  timer?: ReturnType<typeof setInterval>;
  due?: boolean;
  /** Each page as it was when it last looked: going on to another browser or tab is no load, and no change of a page. */
  pages: WeakMap<Page, SeenPage>;
  /** When the phrase began after which it first looked. */
  since: number;
  /** How often PlayBlocks' own cost had rung its signal when it last looked. */
  rung?: number;
  /** How far the test's log and its pages' rows went when it last looked. */
  read?: Read;
}

interface SeenPage {
  /** The page loads counted till then (noticed at once, acted on at a safe point). */
  loads?: number;
  url?: string;
  doc?: string;
  print?: string;
}

/** How far the test's events (their file) and its pages' watch rows have been read. */
interface Read {
  mark: number;
  row: number;
}

const readTo = (ti: TestInfo): Read => ({
  mark: eventsAfter().mark,
  row: watchRows(ti).at(-1)?.seq ?? 0,
});

const started = new WeakMap<object, number>();
/** How often each whenever line of a test has fired, and when it last did. */
const turns = new WeakMap<object, Map<string, { fired: number; at: number }>>();

/** Whether a whenever line may fire now by its own options: at most once, spaced by, delayed by. */
export function mayFire(ti: TestInfo | undefined, name: string, item: HookItem): boolean {
  if (!ti) return true;
  const now = Date.now();
  if (item.delay && now - (started.get(ti) ?? now) < item.delay) return false;
  const last = turns.get(ti)?.get(name);
  return !last || !(item.once || (item.gap && now - last.at < item.gap));
}

/** A whenever line fires: how often it has, this time in it. */
export function fires(ti: TestInfo | undefined, name: string): number {
  if (!ti) return 1;
  const mine = turns.get(ti) ?? new Map<string, { fired: number; at: number }>();
  turns.set(ti, mine);
  const fired = (mine.get(name)?.fired ?? 0) + 1;
  mine.set(name, { fired, at: Date.now() });
  return fired;
}

/**
 * What each trigger last saw, by the block it stands on (the test, for one above every block): in another block
 * of the same profile it begins anew, since what happened between the two is nothing it watched.
 */
type States = Map<object, Map<string, State>>;
const states = new WeakMap<object, States>();
const statesOf = (ti: TestInfo): States => {
  const its = states.get(ti) ?? new Map();
  states.set(ti, its);
  return its;
};
/** Every block the steps here are in: those whose settings hold there, and those around them whose do not. */
function blocksHere(scope: Scope | undefined, into = new Set<object>()): Set<object> {
  if (!scope || into.has(scope)) return into;
  into.add(scope);
  for (const s of [scope.settingsParent, scope.runsIn, scope.parent]) blocksHere(s, into);
  return into;
}

/** Let go of what a trigger saw that is in force no more: its block is over, or the steps in it are where it is off. */
function letGoOver(ti: TestInfo, list: Placed[]): void {
  const here = blocksHere(currentScope()).add(ti);
  for (const [block, seen] of statesOf(ti)) {
    const over = block !== ti && hasEnded(block as Scope);
    if (!over && !here.has(block)) continue;
    for (const [name, s] of seen) {
      if (!over && list.some((x) => x.name === name && (x.at ?? ti) === block)) continue;
      if (s.timer) clearInterval(s.timer);
      seen.delete(name);
    }
    if (over) statesOf(ti).delete(block);
  }
}

const loadCounts = new WeakMap<Page, number>();
const watched = new WeakSet<Page>();

/** A test started (for delays and the test time): what fired and was seen in a `beforeAll` in front of it is not the test's. */
export function triggerTestStart(ti: TestInfo): void {
  triggerTestEnd(ti);
  turns.delete(ti);
  started.set(ti, Date.now());
}

/** A test ended: its timers stop. */
export function triggerTestEnd(ti: TestInfo): void {
  for (const its of states.get(ti)?.values() ?? [])
    for (const s of its.values()) if (s.timer) clearInterval(s.timer);
  states.delete(ti);
}

// What the page was when the current phrase began: a trigger first checked at the end of
// that phrase takes its baseline from here, so the load or URL change the phrase itself caused
// counts (the first navigation fires a page-load trigger).
const phraseStart = new WeakMap<object, PhraseStart>();
interface PhraseStart {
  at: number;
  page?: Page;
  doc?: string;
  url?: string;
  print?: string;
  read?: Read;
}

/**
 * A phrase begins: note the page's address, how far the log goes when a trigger in force waits for a signal,
 * and, for one that has not looked at this page yet, which document it shows (a load) or what is on it (a
 * change). Each is read only where such a trigger is in force.
 */
export async function notePhraseStart(
  ti: TestInfo | undefined,
  page: Page | undefined,
  inForce: Placed[],
): Promise<void> {
  if (!ti) return;
  letGoOver(ti, inForce);
  const on = (kind: TriggerItem['on'], more = (_: Placed) => true) =>
    inForce.some((t) => t.item.on === kind && more(t));
  const looksFirst = ({ name, item, at }: Placed) =>
    !!page &&
    mayFire(ti, name, { ...item, gap: undefined }) &&
    !states
      .get(ti)
      ?.get(at ?? ti)
      ?.get(name)
      ?.pages.has(page);
  phraseStart.set(ti, {
    at: Date.now(),
    page,
    ...(on('signal') ? { read: readTo(ti) } : {}),
    url: page && !page.isClosed() ? page.url() : undefined,
    // No page yet: the first page this phrase opens and loads is a load, and a change of its address and content.
    ...(!page ? { doc: '', url: '', print: '' } : {}),
    ...(on('page load', looksFirst) ? { doc: page && (await documentIn(page)) } : {}),
    ...(on('page change', looksFirst) ? { print: (await pageNow(page))?.print } : {}),
  });
}

/**
 * Notice a page's events at once (cheap: two listeners): each load is counted and each load and
 * navigation of its main frame is logged when it happens; a whenever row acts at the next safe point.
 */
export function watchLoads(page: Page | undefined): void {
  if (!page || watched.has(page)) return;
  watched.add(page);
  loadCounts.set(page, 0);
  page.on('load', () => {
    loadCounts.set(page, (loadCounts.get(page) ?? 0) + 1);
    recordEvent({ type: 'deep', kind: 'noticed', msg: `page load: ${page.url()}` });
  });
  page.on('framenavigated', (f) => {
    if (f !== page.mainFrame()) return;
    recordEvent({ type: 'deep', kind: 'noticed', msg: `address: ${f.url()}` });
  });
}

/**
 * What a trigger knows of the page it looks at. One it has not looked at yet is as it was when the phrase
 * began on it, or before any was open; a tab opened since the line is in force had nothing before.
 */
function seenPage(s: State, page: Page, base: PhraseStart | undefined): SeenPage {
  let seen = s.pages.get(page);
  if (!seen) {
    const opened = tabOpenedAt(page) > s.since && page.url() !== 'about:blank';
    const from =
      base && (!base.page || base.page === page)
        ? base
        : opened
          ? { doc: '', url: '', print: '' }
          : undefined;
    seen = { doc: from?.doc, url: from?.url, print: from?.print, loads: loadCounts.get(page) ?? 0 };
    s.pages.set(page, seen);
  }
  return seen;
}

/** A trigger in force, with the block it stands on: none for one above every block of the test. */
export type Placed = { name: string; item: TriggerItem; at?: Scope };

/** The triggers in force here, with the block each stands on. */
export function triggersHere(effective: Triggers, definedAt: Record<string, Scope | undefined>): Placed[] {
  const out: Placed[] = [];
  for (const [name, item] of Object.entries(effective))
    if (item !== 'off') out.push({ name, item, at: definedAt[name] });
  return out;
}

interface TriggerKit {
  ti?: TestInfo;
  /** The page the steps are on. */
  page?: Page;
  /** At a step's end, the other pages its phrases were on, in turn. */
  others?: Page[];
  /** The steps are in an app, over that page: what is of no page is of there. */
  inApp?: boolean;
  /**
   * Run a trigger's action (its sentence, flow or built-in item), as a step titled "trigger: name": on the
   * page its condition was met on, else where the steps are.
   */
  fire: (name: string, item: TriggerItem, page: Page | undefined) => Promise<void>;
}

/**
 * What the page says and how much is on it, from the frame the steps read (the next phrase finds in
 * the same one while nothing changed), so a trigger puts nothing into the page. Undefined when the
 * page cannot be read now.
 */
async function pageNow(page: Page | undefined): Promise<{ text: string; print: string } | undefined> {
  if (!page || page.isClosed()) return undefined;
  try {
    const { snap } = await pageFrame(page);
    const text = snap.nodes.find((n) => n.tag === 'body')?.text ?? '';
    return { text, print: `${snap.file.meta?.title ?? ''}|${snap.nodes.length}|${text}` };
  } catch {
    return undefined;
  }
}

/** The triggers of a test whose step has failed. */
const failedBy = new WeakMap<TestInfo, Set<string>>();

/** At a safe point (after a phrase or a step): fire every trigger whose condition holds now. */
export async function fireTriggersAt(
  point: 'phrase' | 'step',
  list: Placed[],
  kit: TriggerKit,
): Promise<void> {
  const ti = kit.ti;
  if (!ti) return;
  letGoOver(ti, list);
  const fire = async (name: string, item: TriggerItem, page: Page | undefined) => {
    if (!mayFire(ti, name, item)) return;
    // One that has failed the test does not stop what cleans up after it.
    const told = failedBy.get(ti) ?? new Set<string>();
    if (told.has(name) && cleaningUp()) return;
    recordEvent({ type: 'trigger', name, on: item.on, fired: fires(ti, name) });
    try {
      await kit.fire(name, item, page);
    } catch (e) {
      failedBy.set(ti, told.add(name));
      throw e;
    }
  };
  for (const { name, item, at = ti } of list) {
    if (['step time', 'test time', 'loop', 'page blocked'].includes(item.on)) continue;
    const st = statesOf(ti).get(at) ?? new Map<string, State>();
    statesOf(ti).set(at, st);
    let s = st.get(name);
    const base = phraseStart.get(ti);
    if (!s) {
      s = { pages: new WeakMap(), since: base?.at ?? Date.now(), read: base?.read };
      // every is a timer: it marks the row due on time; the row acts at the next safe point.
      if (item.on === 'every' && item.seconds) {
        const mine = s;
        mine.timer = setInterval(() => (mine.due = true), item.seconds * 1000);
        mine.timer.unref?.();
      }
      st.set(name, s);
    }
    // While its gap runs it still looks: what comes in it is let go by.
    if (!mayFire(ti, name, { ...item, gap: undefined })) continue;
    let holds = false;
    const open = kit.page && !kit.page.isClosed() ? kit.page : undefined;
    const p = open ? seenPage(s, open, base) : {};
    switch (item.on) {
      case 'url change': {
        // Noticed at once (each main-frame navigation is logged when it happens); here the address
        // is read: a navigation that came back to the same address is no change.
        const url = open?.url();
        holds = p.url !== undefined && url !== p.url;
        p.url = url;
        break;
      }
      case 'page load': {
        // Noticed at once (the load event), and read from the page too: Playwright's event can
        // arrive after the navigation returns, while a new document is there at once.
        const d = open && (await documentIn(open));
        const loads = open ? (loadCounts.get(open) ?? 0) : 0;
        holds =
          (p.doc !== undefined && d !== undefined && d !== p.doc) ||
          (d === undefined && p.loads !== undefined && loads > p.loads);
        if (d !== undefined) p.doc = d;
        p.loads = loads;
        break;
      }
      case 'page change': {
        const shown = await pageNow(open);
        if (!shown) break;
        holds = p.print !== undefined && shown.print !== p.print;
        p.print = shown.print;
        break;
      }
      case 'every': {
        const { due } = s;
        s.due = false;
        if (due) await fire(name, item, kit.inApp ? undefined : kit.page);
        break;
      }
      case 'signal': {
        if (point !== 'step' || !item.signal) break;
        const { currentSettings } = await later(() => import('../settings/index.ts'));
        const signals = currentSettings().signals;
        const def = effectiveSignals(signals)[item.signal];
        if (!def) {
          // Switched off here it is not looked for; one nobody defined is a line that can never do anything.
          if (!unknown.has(s) && signals?.[item.signal] !== 'off' && !DEFAULT_SIGNALS[item.signal])
            recordEvent({
              type: 'log',
              level: 'warn',
              msg: `no signal is called "${item.signal}", so "${name}" never fires (signals.registry lists them)`,
            });
          unknown.add(s);
          break;
        }
        for await (const { page, said, none } of signalSeen(item.signal, def, s, ti, [
          kit.page,
          ...(kit.others ?? []),
        ])) {
          recordEvent({
            type: 'log',
            level: 'warn',
            msg: `signal ${item.signal} seen live (trigger ${name}): ${said}`,
          });
          await fire(name, item, none && kit.inApp ? undefined : page);
        }
        // What this line writes and does is no sign of the signal itself.
        s.read = readTo(ti);
        break;
      }
    }
    if (holds) await fire(name, item, kit.page);
  }
}

/** The whenever lines told already that nobody defined their signal. */
const unknown = new WeakSet<State>();

/**
 * The pages a signal shows on now, one after the other, each with what says so: PlayBlocks' own cost since
 * the last look, a line logged since then (PlayBlocks' log, the page's console, errors and requests), words
 * on the page, or the screen itself (a picture on it, or nothing). Each is asked as the signals of a run are
 * after it, and only what the signal is on is read. What no page of these logged is told once, on the first
 * where the signal is looked for (`none`).
 */
async function* signalSeen(
  name: string,
  def: SignalDef,
  s: State,
  ti: TestInfo,
  pages: (Page | undefined)[],
): AsyncGenerator<{ page?: Page; said: string; none: boolean }> {
  const { on } = def;
  const one = { [name]: { ...def, where: undefined } };
  let ofNone: string | undefined;
  if (on.own) {
    // The numbers are at hand: nothing is read from the page.
    const hits = scanOwn(one, costsNow(), 'live');
    if (hits.length > (s.rung ?? 0)) ofNone = hits.at(-1)?.m;
    s.rung = hits.length;
  }
  const { mark, row } = s.read ?? readTo(ti);
  const rows = on.log ? watchRows(ti, row) : [];
  const logged = (of: (page: Page | undefined) => boolean, events: Record<string, unknown>[] = []) =>
    scanLog(
      one,
      liveEntries(
        events,
        rows.filter((r) => of(pageOfRow(ti, r))),
      ),
      'live',
    )[0]?.m;
  if (on.log) ofNone ??= logged((p) => !p || !pages.includes(p), eventsAfter(mark).events);
  for (const page of pages) {
    const open = page && !page.isClosed() ? page : undefined;
    const at = { ...(open ? { url: open.url() } : {}) };
    if (!lookedForAt(name, def, at, () => ({ ...at, steps: currentStepPath().split(' > ') }))) continue;
    const none = ofNone !== undefined;
    const said = ofNone ?? (page && logged((p) => p === page)) ?? (open && (await shownOn(open, one, on)));
    ofNone = undefined;
    if (said !== undefined) yield { page: open, said, none };
  }
}

/** What on a page says that a signal shows there: its words, or the screen itself. */
async function shownOn(
  page: Page,
  one: Record<string, SignalDef>,
  on: SignalDef['on'],
): Promise<string | undefined> {
  if (on.text?.length) {
    // What a person reads on the whole page, its frames too, as a run's kept pages are asked after it.
    const words = await pageFrame(page).then(
      ({ snap }) => pageWords(snap),
      () => undefined,
    );
    const said = words && scanText(one, [words], 'live')[0]?.m;
    if (said !== undefined) return said;
  }
  // A page no step has opened yet shows nothing, and is no blank screen.
  if (!on.image && !(on.blank && page.url() !== 'about:blank')) return undefined;
  const png = await shot(page, { measured: true, scale: 'css' }).catch(() => undefined);
  const now = png && decodePicture(png);
  const shown = [
    { img: 'before', chg: 0, same: true },
    { img: 'now', chg: 1 },
  ];
  return now ? scanPictures(one, shown, () => now, 'live').hits[0]?.m : undefined;
}

// ---------- running alongside: the watchdogs ----------

/** Thrown at the next phrase or loop pass once a watchdog stopped the step, the block or the test. */
export class TriggerStop extends Error {
  readonly trigger: string;
  readonly item: TriggerItem;
  readonly ms: number;
  /** What the watchdog watched, and stops: a step, or the steps of a whenever block; none for the whole test. */
  readonly scope?: Scope;
  constructor(trigger: string, item: TriggerItem, ms: number, scope?: Scope) {
    super(`took too long: the "${trigger}" trigger stopped it after ${Math.round(ms / 100) / 10} s`);
    this.trigger = trigger;
    this.item = item;
    this.ms = ms;
    this.scope = scope;
  }
}

interface Watch {
  stop?: TriggerStop;
  timers: ReturnType<typeof setTimeout>[];
}

const watches = new WeakMap<Scope, Watch>();

/** Start the watchdogs on a step's time. */
export function watchStep(scope: Scope, list: Placed[], ti?: TestInfo): void {
  const w: Watch = { timers: [] };
  for (const { name, item } of list) {
    if (item.on !== 'step time') continue;
    const t0 = Date.now();
    w.timers.push(
      setTimeout(() => {
        if (w.stop || !mayFire(ti, name, item)) return;
        fires(ti, name);
        w.stop = new TriggerStop(name, item, Date.now() - t0, scope);
        recordEvent({ type: 'trigger', name, on: item.on, stopped: true });
      }, item.over),
    );
  }
  if (w.timers.length) watches.set(scope, w);
}

/** The step's watchdogs are done. */
export function unwatchStep(scope: Scope): void {
  const w = watches.get(scope);
  if (w) for (const t of w.timers) clearTimeout(t);
  watches.delete(scope);
}

/** At a phrase boundary or a loop pass: stop here if a watchdog said so (innermost step first). */
export function stopIfTold(scope: Scope = currentScope()): void {
  for (let s: Scope | undefined = scope; s; s = s.parent) {
    const w = watches.get(s);
    if (w?.stop) throw w.stop;
  }
}

/** The whenever blocks with steps under them: a limit on the test's time there stops those alone. */
const wheneverBlocks = new WeakSet<Scope>();
export function limitsItsSteps(block: Scope): void {
  wheneverBlocks.add(block);
}

/** Why each limit on the test's time that is over stopped what it watches: a whenever block, or the test. */
const overTime = new WeakMap<object, Map<string, unknown>>();

/**
 * As a phrase or a loop pass begins: a limit on the test's time that is over stops what it watches, wherever on
 * the way it came in force. Of a whenever block that is its steps, and the block runs the row's step after them.
 * Else it is the test: the row's step runs first, once (`act`), and whatever goes on all the same under that
 * row is told so again. What cleans up after the test is not stopped.
 */
export async function stopOverTime(
  list: Placed[],
  ti: TestInfo | undefined,
  act: (item: TriggerItem) => Promise<unknown>,
): Promise<void> {
  const from = ti && started.get(ti);
  if (from === undefined) return;
  for (const { name, item, at } of list) {
    const ms = Date.now() - from;
    if (item.on !== 'test time' || ms <= (item.over ?? 0) || !mayFire(ti, name, item)) continue;
    if (cleaningUp()) return;
    const block = at && wheneverBlocks.has(at) ? at : undefined;
    const of: object = block ?? ti!;
    const why = overTime.get(of) ?? new Map<string, unknown>();
    overTime.set(of, why);
    if (!why.has(name)) {
      why.set(name, new TriggerStop(name, item, ms, block));
      recordEvent({ type: 'trigger', name, on: item.on, stopped: true });
      if (!block) await act(item).catch((e: unknown) => why.set(name, e));
    }
    throw why.get(name);
  }
}
