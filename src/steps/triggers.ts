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
import { documentOf, outside } from '../driver-browser/index.ts';
import { costsNow } from '../own/index.ts';
import { effectiveSignals, recordEvent, scanOwn, textMatcher } from '../records/index.ts';
import type { TriggerItem, Triggers } from '../settings/index.ts';
import { pageFrame } from './capture.ts';

interface State {
  fired: number;
  lastAt: number;
  /** every: the timer that marks it due, and whether it is due now. */
  timer?: ReturnType<typeof setInterval>;
  due?: boolean;
  /** The page loads counted when it last looked (noticed at once, acted on at a safe point). */
  loads?: number;
  url?: string;
  doc?: string;
  print?: string;
  /** How often PlayBlocks' own cost had rung its signal when it last looked. */
  rung?: number;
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
const phraseStart = new WeakMap<object, { doc?: string; url?: string; noPage?: boolean }>();

/** Which document a page shows, asked from outside: a new one after every load. */
async function docOf(page: Page | undefined): Promise<string | undefined> {
  if (!page || page.isClosed()) return undefined;
  const cdp = await outside(page);
  return cdp && documentOf(cdp);
}

/**
 * A phrase begins: note the page's address, and which document it shows when a page-load trigger
 * is in force (one quick call to the browser then; none otherwise).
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
    ...(!page ? { noPage: true, doc: '', url: '' } : {}),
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
type Placed = { name: string; item: TriggerItem; at?: Scope };

/** The triggers in force here, with the scope each was put on. */
export function triggersHere(effective: Triggers, definedAt: Record<string, Scope | undefined>): Placed[] {
  const out: Placed[] = [];
  for (const [name, item] of Object.entries(effective))
    if (item !== 'off') out.push({ name, item, at: definedAt[name] });
  return out;
}

interface TriggerKit {
  ti?: TestInfo;
  page?: Page;
  /** Run a trigger's action (its sentence, flow or built-in item) as a step titled "trigger: name". */
  fire: (name: string, item: TriggerItem) => Promise<void>;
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
        // arrive after the navigation returns, while a new document is there at once.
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
        const shown = await pageNow(kit.page);
        if (!shown) break;
        holds = s.print !== undefined && shown.print !== s.print;
        s.print = shown.print;
        break;
      }
      case 'every':
        holds = !!s.due;
        s.due = false;
        break;
      case 'signal': {
        if (point !== 'step' || !item.signal) break;
        const { currentSettings } = await import('../settings/index.ts');
        const def = effectiveSignals(currentSettings().signals)[item.signal];
        const pats = def?.on.text ?? [];
        let said = '';
        if (def?.on.own) {
          // The numbers are at hand: nothing is read from the page.
          const hits = scanOwn({ [item.signal]: def }, costsNow(), 'live');
          holds = hits.length > (s.rung ?? 0);
          s.rung = hits.length;
          said = `: ${hits.at(-1)?.m}`;
        }
        if (!holds && pats.length) {
          const text = (await pageNow(kit.page))?.text ?? '';
          holds = pats.some((p) => !!textMatcher(p)(text));
          said = '';
        }
        if (holds)
          recordEvent({
            type: 'log',
            level: 'warn',
            msg: `signal ${item.signal} seen live (trigger ${name})${said}`,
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
