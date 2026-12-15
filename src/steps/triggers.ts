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
import { currentScope, type Scope } from '../data/index.ts';
import { effectiveSignals, recordEvent, textMatcher } from '../records/index.ts';
import type { HookItem } from './settings.ts';

export const TRIGGER_ON = [
  'url change',
  'page load',
  'page change',
  'every',
  'step time',
  'test time',
  'loop',
  'signal',
  // The page is blocked: a dialog that freezes it (alert,
  // confirm, prompt, "leave this page?"). It fires the moment one opens, not at a safe point: the
  // page answers nothing until then. Its step is the answer: accept, dismiss or answer "…" to the Dialog.
  'page blocked',
] as const;
export type TriggerOn = (typeof TRIGGER_ON)[number];

export interface TriggerItem extends HookItem {
  on: TriggerOn;
  /** every: how often, in seconds. */
  seconds?: number;
  /** Fire at most once (per test). */
  once?: boolean;
  /** At least this many ms between firings. */
  gap?: number;
  /** Start checking only this many ms after the test started. */
  delay?: number;
  /** step time, test time: the limit in ms. loop: the time limit of one loop, in ms. */
  over?: number;
  /** loop: the most passes of one loop. */
  passes?: number;
  /** step time, test time, loop: what follows when the limit is reached. */
  onLimit?: 'fail' | 'end step';
  /** With onLimit: end step, a sentence to run after the step is stopped. */
  cleanup?: string;
  /** signal: the signal it reacts to; it pays for checking it live, after each step, on the text the page shows. */
  signal?: string;
}

export type Triggers = Record<string, TriggerItem | 'off'>;

/** PlayBlocks' default whenever row that is not on a moment (DEFAULT_ROWS says what it is). */
export const DEFAULT_TRIGGERS: Triggers = {
  'loop limit': {
    on: 'loop',
    passes: 1000,
    over: 10 * 60_000,
    onLimit: 'fail',
  },
};

/** Merge triggers by name, as hooks merge: add, merge into an inherited one, or switch one off. */
export function mergeTriggers(into: Triggers, p: Triggers | undefined): Triggers {
  if (!p) return into;
  const out: Triggers = { ...into };
  for (const [name, it] of Object.entries(p)) {
    const had = out[name];
    out[name] = it !== 'off' && had && had !== 'off' ? { ...had, ...it } : it;
  }
  return out;
}

// ---------- at run time ----------

interface State {
  fired: number;
  lastAt: number;
  /** every: the timer that marks it due, and whether it is due now. */
  timer?: ReturnType<typeof setInterval>;
  due?: boolean;
  /** The page loads counted when it last looked (noticed at once, acted on at a safe point). */
  loads?: number;
  url?: string;
  doc?: number;
  print?: string;
}

const started = new WeakMap<object, number>();
const states = new WeakMap<object, Map<string, State>>();
const loadCounts = new WeakMap<Page, number>();
const watched = new WeakSet<Page>();

/** A test started (for delays and the test time). */
export function triggerTestStart(ti: TestInfo): void {
  started.set(ti, Date.now());
  states.set(ti, new Map());
}

/** A test ended: its timers stop. */
export function triggerTestEnd(ti: TestInfo): void {
  for (const s of states.get(ti)?.values() ?? []) if (s.timer) clearInterval(s.timer);
  states.delete(ti);
}

// What the page was when the current phrase began: a trigger first checked at the end of
// that phrase takes its baseline from here, so the load or URL change the phrase itself caused
// counts (the first navigation fires a page-load trigger).
const phraseStart = new WeakMap<object, { doc?: number; url?: string; noPage?: boolean }>();

/** Which document a page shows: a new one after every load (its time origin). */
const docOf = (page: Page | undefined): Promise<number | undefined> =>
  page && !page.isClosed()
    ? page.evaluate(() => performance.timeOrigin).catch(() => undefined)
    : Promise.resolve(undefined);

/**
 * A phrase begins: note the page's address, and which document it shows when a page-load trigger
 * is in force (one quick page call then; none otherwise).
 */
export async function notePhraseStart(
  ti: TestInfo | undefined,
  page: Page | undefined,
  loads: boolean,
): Promise<void> {
  if (!ti) return;
  phraseStart.set(ti, {
    url: page && !page.isClosed() ? page.url() : undefined,
    // No page yet: the first page this phrase opens and loads is a load (and a URL change).
    ...(!page ? { noPage: true, doc: 0, url: '' } : {}),
    ...(loads && page ? { doc: await docOf(page) } : {}),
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

/** A trigger in force, with the scope its whenever block put it on. */
export type Placed = { name: string; item: TriggerItem; at?: Scope };

/** The triggers in force here, with the scope each was put on. */
export function triggersHere(effective: Triggers, definedAt: Record<string, Scope | undefined>): Placed[] {
  const out: Placed[] = [];
  for (const [name, item] of Object.entries(effective))
    if (item !== 'off') out.push({ name, item, at: definedAt[name] });
  return out;
}

export interface TriggerKit {
  ti?: TestInfo;
  page?: Page;
  /** Run a trigger's action (its sentence, flow or built-in item) as a step titled "trigger: name". */
  fire: (name: string, item: TriggerItem) => Promise<void>;
}

const pageFingerprint = (page: Page): Promise<string> =>
  page
    .evaluate(() => {
      const b = document.body;
      return b ? `${document.title}|${b.innerText.length}|${b.getElementsByTagName('*').length}` : '';
    })
    .catch(() => '');

/** At a safe point (after a phrase or a step): fire every trigger whose condition holds now. */
export async function fireTriggersAt(
  point: 'phrase' | 'step',
  list: Placed[],
  kit: TriggerKit,
): Promise<void> {
  const ti = kit.ti;
  if (!ti) return;
  const st = states.get(ti) ?? new Map<string, State>();
  states.set(ti, st);
  const t0 = started.get(ti) ?? Date.now();
  for (const { name, item } of list) {
    if (['step time', 'test time', 'loop', 'page blocked'].includes(item.on)) continue;
    let s = st.get(name);
    if (!s) {
      const base = phraseStart.get(ti);
      s = {
        fired: 0,
        lastAt: 0,
        ...(base ? { doc: base.doc, url: base.url } : {}),
        ...(kit.page ? { loads: loadCounts.get(kit.page) ?? 0 } : {}),
      };
      // every is a timer: it marks the row due on time; the row acts at the next safe point.
      if (item.on === 'every' && item.seconds) {
        const mine = s;
        mine.timer = setInterval(() => (mine.due = true), item.seconds * 1000);
        mine.timer.unref?.();
      }
      st.set(name, s);
    }
    const now = Date.now();
    if (item.delay && now - t0 < item.delay) continue;
    if (item.once && s.fired) continue;
    let holds = false;
    switch (item.on) {
      case 'url change': {
        // Noticed at once (each main-frame navigation is logged when it happens); here the address
        // is read: a navigation that came back to the same address is no change.
        const url = kit.page && !kit.page.isClosed() ? kit.page.url() : undefined;
        holds = s.url !== undefined && url !== s.url;
        s.url = url;
        break;
      }
      case 'page load': {
        // Noticed at once (the load event), and read from the page too: Playwright's event can
        // arrive after the navigation returns, while a new document (its time origin) is there at once.
        const d = await docOf(kit.page);
        const loads = kit.page ? (loadCounts.get(kit.page) ?? 0) : 0;
        holds =
          (s.doc !== undefined && d !== undefined && d !== s.doc) ||
          (d === undefined && s.loads !== undefined && loads > s.loads);
        if (d !== undefined) s.doc = d;
        s.loads = loads;
        break;
      }
      case 'page change': {
        const p = kit.page && !kit.page.isClosed() ? await pageFingerprint(kit.page) : '';
        holds = s.print !== undefined && p !== s.print;
        s.print = p;
        break;
      }
      case 'every':
        holds = !!s.due;
        s.due = false;
        break;
      case 'signal': {
        if (point !== 'step' || !item.signal || !kit.page || kit.page.isClosed()) break;
        const { currentSettings } = await import('./settings.ts');
        const def = effectiveSignals(currentSettings().signals)[item.signal];
        const pats = def?.on.text ?? [];
        if (!pats.length) break;
        const text = (await kit.page
          .evaluate(() => document.body?.innerText ?? '')
          .catch(() => '')) as string;
        holds = pats.some((p) => !!textMatcher(p)(text));
        if (holds)
          recordEvent({
            type: 'log',
            level: 'warn',
            msg: `signal ${item.signal} seen live (trigger ${name})`,
          });
        break;
      }
    }
    if (!holds) continue;
    if (item.gap && s.lastAt && now - s.lastAt < item.gap) continue;
    s.fired++;
    s.lastAt = now;
    recordEvent({ type: 'trigger', name, on: item.on, fired: s.fired });
    await kit.fire(name, item);
  }
}

// ---------- running alongside: the watchdogs ----------

/** Thrown at the next phrase or loop pass once a watchdog stopped the step. */
export class TriggerStop extends Error {
  readonly trigger: string;
  readonly item: TriggerItem;
  readonly ms: number;
  /** The step (or test) the watchdog watched: the one that stops. */
  readonly scope: Scope;
  constructor(trigger: string, item: TriggerItem, ms: number, scope: Scope) {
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

/** Start the watchdogs of a step (step time) and keep the test's (test time). */
export function watchStep(scope: Scope, list: Placed[], ti?: TestInfo): void {
  const w: Watch = { timers: [] };
  for (const { name, item } of list) {
    if (item.on === 'step time') {
      const t0 = Date.now();
      w.timers.push(
        setTimeout(() => {
          w.stop ??= new TriggerStop(name, item, Date.now() - t0, scope);
          recordEvent({ type: 'trigger', name, on: item.on, stopped: true });
        }, item.over),
      );
    }
    if (item.on === 'test time' && ti) {
      const t0 = started.get(ti) ?? Date.now();
      const left = (item.over ?? 0) - (Date.now() - t0);
      const fire = () => {
        w.stop ??= new TriggerStop(name, item, Date.now() - t0, scope);
        recordEvent({ type: 'trigger', name, on: item.on, stopped: true });
      };
      if (left <= 0) fire();
      else w.timers.push(setTimeout(fire, left));
    }
  }
  if (w.timers.length || w.stop) watches.set(scope, w);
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
