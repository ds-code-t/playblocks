// Triggers: a flow attached to a test, a flow or any
// block that runs when something happens, instead of at a fixed point like a hook. Hooks and
// triggers share one machinery: a trigger is a cascading setting (`triggers`, items by name, like
// `hooks`), and its action is a hook item (a sentence to run, a flow, or a built-in item).
//
// Its first part is one cheap condition (`on`): each phrase, each step, a URL change, a page load,
// a change on the page, or every so many seconds. Only when it holds does the rest run. Built-in
// limits: fire at most once, a minimum gap between firings, a delay before it starts checking. A
// trigger fires at the next safe point after its condition is met (after a phrase or a step), so
// it never acts while a phrase is half done; in the run's log it is a step of its own,
// "trigger: <name>", where it fired.
//
// Running alongside: a trigger on "step time" or "test time" watches a step or the test while it
// runs. Past its limit it stops the step at the next phrase or loop pass (never with the browser
// half-acting), then fails the test with a clear "took too long", or ends just that step, runs its
// cleanup and goes on. The default limits are built-in triggers on the master block ("loop limit":
// the repeat block's 1000 passes and 10 minutes), inherited, overridable and removable.
//
// Reach (a small option on any trigger): this step only, its nested steps (the default), or the
// steps after it.
import type { Page, TestInfo } from '@playwright/test';
import { currentScope, type Scope } from '../data/index.ts';
import { effectiveSignals, recordEvent, textMatcher } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { refreshReserved, resolve, truthy } from '../template/index.ts';
import type { HookItem } from './settings.ts';

export const TRIGGER_ON = [
  'each phrase',
  'each step',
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
  /** What it is for. */
  about?: string;
  /** How it is set. */
  example?: string;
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
  /**
   * signal: the signal it reacts to (Dan, 2026-12-06, locked: triggers are separate; a trigger may
   * react to a signal and pays for checking it live, at each step, on the text the page shows).
   */
  signal?: string;
  /** this step only, its nested steps (default), or the steps after it. */
  reach?: 'this' | 'nested' | 'after';
}

export type Triggers = Record<string, TriggerItem | 'off'>;

/** The built-in triggers, on the master block by default. */
export const DEFAULT_TRIGGERS: Triggers = {
  'loop limit': {
    about: 'Stops a loop that runs too long: more than 1000 passes or 10 minutes fails the step.',
    example: "triggers: { 'loop limit': { on: 'loop', passes: 50, over: 60000, onLimit: 'fail' } }",
    on: 'loop',
    passes: 1000,
    over: 10 * 60_000,
    onLimit: 'fail',
  },
};

const KEYS = new Set([
  'about',
  'example',
  'on',
  'seconds',
  'once',
  'gap',
  'delay',
  'over',
  'passes',
  'onLimit',
  'cleanup',
  'reach',
  'do',
  'step',
  'run',
  'caption',
  'message',
  'ms',
  'categories',
  'if',
  'ifItFails',
  'signal',
]);

/** Check a triggers setting: each item names its condition and has known fields. */
export function checkTriggers(v: unknown, where: string): void {
  if (v === null || typeof v !== 'object' || Array.isArray(v))
    throw new PbError('E_INPUT', `setting "triggers" in ${where} is a map of named triggers`);
  for (const [name, it] of Object.entries(v)) {
    if (it === 'off') continue;
    if (it === null || typeof it !== 'object' || Array.isArray(it))
      throw new PbError('E_INPUT', `trigger "${name}" in ${where} is a map (on, step, …) or off`);
    for (const k of Object.keys(it))
      if (!KEYS.has(k))
        throw new PbError('E_INPUT', `trigger "${name}" in ${where} has an unknown field "${k}"`, {
          candidates: [...KEYS],
        });
    const t = it as TriggerItem;
    if (!(TRIGGER_ON as readonly string[]).includes(t.on))
      throw new PbError('E_INPUT', `trigger "${name}" in ${where}: on is one of ${TRIGGER_ON.join(', ')}`);
    if (t.on === 'signal' && (typeof t.signal !== 'string' || !t.signal))
      throw new PbError('E_INPUT', `trigger "${name}" in ${where}: signal needs the signal's name`);
    if (t.on === 'every' && !(Number(t.seconds) > 0))
      throw new PbError('E_INPUT', `trigger "${name}" in ${where}: every needs seconds`);
    if ((t.on === 'step time' || t.on === 'test time') && !(Number(t.over) > 0))
      throw new PbError('E_INPUT', `trigger "${name}" in ${where}: ${t.on} needs over (ms)`);
    if (t.onLimit && !['fail', 'end step'].includes(t.onLimit))
      throw new PbError('E_INPUT', `trigger "${name}" in ${where}: onLimit is fail or end step`);
    if (t.on === 'page blocked' && typeof (t as { step?: unknown }).step !== 'string')
      throw new PbError(
        'E_INPUT',
        `trigger "${name}" in ${where}: page blocked answers with one step: accept the Dialog, dismiss the Dialog, or answer "…" to the Dialog`,
      );
    if (t.reach && !['this', 'nested', 'after'].includes(t.reach))
      throw new PbError('E_INPUT', `trigger "${name}" in ${where}: reach is this, nested or after`);
  }
}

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

/** Count page loads on a page (cheap: one listener). */
export function watchLoads(page: Page | undefined): void {
  if (!page || watched.has(page)) return;
  watched.add(page);
  loadCounts.set(page, 0);
  page.on('load', () => loadCounts.set(page, (loadCounts.get(page) ?? 0) + 1));
}

/** Where a trigger was defined: its reach decides whether it applies here. */
export type Placed = { name: string; item: TriggerItem; at?: Scope };

/** The triggers in force here, with the scope each was defined on (for reach). */
export function triggersHere(
  effective: Triggers,
  definedAt: Record<string, Scope | undefined>,
  here: Scope = currentScope(),
): Placed[] {
  const out: Placed[] = [];
  for (const [name, item] of Object.entries(effective)) {
    if (item === 'off') continue;
    const at = definedAt[name];
    if (item.reach === 'this' && at && at !== here) continue;
    out.push({ name, item, at });
  }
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
      s = { fired: 0, lastAt: 0, ...(base ? { doc: base.doc, url: base.url } : {}) };
      st.set(name, s);
    }
    const now = Date.now();
    if (item.delay && now - t0 < item.delay) continue;
    if (item.once && s.fired) continue;
    let holds = false;
    switch (item.on) {
      case 'each phrase':
        holds = point === 'phrase';
        break;
      case 'each step':
        holds = point === 'step';
        break;
      case 'url change': {
        const url = kit.page && !kit.page.isClosed() ? kit.page.url() : undefined;
        holds = s.url !== undefined && url !== s.url;
        s.url = url;
        break;
      }
      case 'page load': {
        // A new document since the last look is a load (its time origin is new). Read from the
        // page, not from Playwright's load event, which can arrive after the navigation returns.
        const d = await docOf(kit.page);
        holds = s.doc !== undefined && d !== undefined && d !== s.doc;
        if (d !== undefined) s.doc = d;
        break;
      }
      case 'page change': {
        const p = kit.page && !kit.page.isClosed() ? await pageFingerprint(kit.page) : '';
        holds = s.print !== undefined && p !== s.print;
        s.print = p;
        break;
      }
      case 'every':
        holds = now - (s.lastAt || t0) >= (item.seconds ?? 0) * 1000;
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
    if (item.if !== undefined) {
      if (/\$[A-Z]/.test(item.if)) await refreshReserved(item.if, 0);
      if (!truthy(resolve(item.if))) continue;
    }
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
