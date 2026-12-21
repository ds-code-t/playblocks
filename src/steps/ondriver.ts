// Step sentences run on any driver (browser or desktop) through the snapshot engine: each phrase
// finds its element in a fresh snapshot and acts by ref. Saved tests use it for desktop apps
// (apps are contexts like browsers) and the Workbench's `step` tool uses it for its
// sessions, so a phrase means the same thing in both places (AGENTS.md principle 17).
import { resolve } from 'node:path';
import { withThresholds } from './capture.ts';
import type { Page } from '@playwright/test';
import { type Driver, type Gesture, resolveKeys } from '../driver/index.ts';
import { driverSurface } from './driveradapter.ts';
import { type DoKit, doerOf } from './doers.ts';
import './input.ts';
import './page.ts';
import './fields.ts';
import './flow.ts';
import './values.ts';
import './checks.ts';
import './outcomeverbs.ts';
import { PbError } from '../registry/index.ts';
import { categoryList, type Description, getCategory } from '../element-types/index.ts';
import {
  applyOverrides,
  evidence,
  evidenceLine,
  identityOf,
  mergeRecords,
  type Query,
  query,
  queryOne,
  replay,
  type RevealAction,
  revealText,
  Snapshot,
  type SnapshotFile,
  type SNode,
  type SourceRecord,
  thingQuery,
} from '../snapshot/index.ts';
import { formatQuery, type Node, parseQuery } from '../select/index.ts';
import { describeOperand } from './bind.ts';
import { currentSettings } from '../settings/index.ts';
import { identityFallback, trustedKeys, warnIfDistrusted } from './profiles.ts';

/** The attributes an identity may rest on here: the usual ones, with the profile's trust. */
/** The trusted list in force (the profile's order over `IDENTITY_KEYS`) and the identity setting's limits. */
/** The identity setting's limits. */
const limits = () => {
  const { rows, spots } = trusted();
  return { rows, spots };
};
/** A lower entry of the trusted list pointing elsewhere is a note in the run log. */
const noted = <T extends { note?: string }>(r: T): T => {
  if (r.note) recordEvent({ type: 'log', level: 'info', msg: `finding it again: ${r.note}` });
  return r;
};
/** The trusted list in force and the identity limits, as the one "same element" takes them. */
export const trusted = () => {
  const set = currentSettings().identity as Partial<{ rows: number; spots: number }> | undefined;
  return { trusted: trustedKeys(IDENTITY_KEYS), rows: set?.rows ?? 3000, spots: set?.spots ?? 60 };
};
import { parseSentence, said, type StepAction, type Target, underTheHood, word } from './grammar.ts';
import { definitionOf } from '../lexicon/index.ts';
import { IDENTITY_KEYS } from '../snapshot/index.ts';
import { recordEvent } from '../records/index.ts';
import { data } from '../data/index.ts';
import { references } from '../template/index.ts';
import { hasPicture } from './pagequery.ts';
import { loadSelectorFiles } from './session.ts';
import { holds, type Kept, type LoopSide, runPlan } from './loop.ts';
import type { IfItFails } from './modes.ts';

/** What a sentence needs from where it runs: a driver, fresh snapshots, and a way to give input. */
export interface DriverHost {
  driver: Driver;
  kind: 'browser' | 'desktop';
  /** The project folder (selector files, picture operands). */
  cwd: string;
  page?: Page;
  /** The latest snapshot, for refs. */
  last?: Snapshot;
  /** Take a fresh snapshot (and keep it as the latest). */
  snap(): Promise<Snapshot>;
  /** Give input: the place to take turns (the desktop lock) or check shared control. */
  input<T>(fn: () => Promise<T>): Promise<T>;
  /** A dialog phrase on a desktop: the answer for the dialog that opens. */
  armed?: { action: 'accept' | 'dismiss'; text?: string };
  /** A dialog the step's host answered before the sentence ran (it was open already). */
  answeredEarly?: boolean;
}

/** What carries over from one phrase to the next in a sentence (or a pb() call). */
export interface DriverState {
  /** A leading context phrase ("in the X Table, ...") scopes the rest. */
  scope?: Query;
  /** What "it" refers to. */
  prev?: Query;
}

/** A query as a tree: one given as text is read as text. */
const asNode = (q: Query): Node => (typeof q === 'string' ? parseQuery(q) : q);
/** A query inside another (`>>`). */
const within = (scope: Query, inner: Query): Query => ({
  op: 'within',
  scope: asNode(scope),
  inner: asNode(inner),
});
/** A query in a message: its text, or the labels of its operands. */
const saidOf = (q: Query): string => (typeof q === 'string' ? q : formatQuery(q));
/** A query as a key, to know it again. */
const keyOf = (q: Query): string => (typeof q === 'string' ? q : JSON.stringify(q));
/** Whether a query has a picture operand (image=, paint~): those are scored on the window's picture. */
const pictured = (q: Query): boolean => {
  if (typeof q === 'string') return hasPicture(q);
  if (q.op === 'operand') return q.thing === undefined && hasPicture(q.src);
  if (q.op === 'not') return pictured(q.arg);
  if (q.op === 'within') return pictured(q.scope) || pictured(q.inner);
  return q.args.some(pictured);
};
/** The description a query holds, when it names one thing: what `it` is, after a step that found it. */
const thingOf = (q: Query | undefined): Description | undefined =>
  !q || typeof q === 'string'
    ? undefined
    : q.op === 'operand'
      ? (q.thing as Description | undefined)
      : q.op === 'within'
        ? thingOf(q.inner)
        : undefined;

interface DriverRunOptions {
  mode?: 'human' | 'full';
  /** ms for waits and checks. */
  timeout?: number;
  /** ms a dialog phrase waits for a desktop dialog (the dialogWait setting; 3000). */
  dialogWait?: number;
  /** Resolve a value as written ({{templates}}); the Workbench passes values through as they are. */
  text?: (v: string) => string;
  /** Where a "save ... as" phrase keeps its value. */
  save?: (name: string, value: string, a: StepAction) => void;
  /** Where a "log ..." phrase's message goes (the step's reply lists them). */
  log?: (message: string) => void;
  state?: DriverState;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Find one element: a ref from the latest snapshot, or any query on a fresh snapshot. */
/** Every node a query with a picture operand (image=, paint~) matches, scored on the window's picture. */
async function pictureMatches(
  h: DriverHost,
  snap: Snapshot,
  q: Query,
  mode: 'human' | 'full',
): Promise<SNode[]> {
  const { decodePng, select } = await import('../select/index.ts');
  const { snapshotBackend } = await import('../snapshot/index.ts');
  const shot = decodePng(await h.driver.screenshot());
  return select(snapshotBackend(snap, { mode, screenshot: shot, cwd: h.cwd }), q).nodes;
}

/** A Tab by its name, as a person picks it in an app. */
const tabNamed = (name: string): Query =>
  thingQuery({ exact: true, states: [], context: [], category: 'Tab', text: name });

/**
 * A step's target as a query: the description itself, with a picture operand (`where
 * "paint~..."`) joined by AND, as the page path does (written as a where clause, the picture part
 * is never scored, and every button matches). The ordinal of a picture query is kept apart: it
 * picks among the matches.
 */
function targetQuery(t: Exclude<Target, { it: true }>, readingOrder = false): { q: Query; ordinal?: number } {
  // A type defined by a query with a picture operand (a query is part of a type's definition) is
  // scored the same way.
  const own = !t.selector && t.category ? getCategory(t.category)?.query : undefined;
  const fromType = own && hasPicture(own) ? own : undefined;
  const pic = t.selector ? `@${t.selector}` : fromType;
  if (pic && hasPicture(pic)) {
    const rest =
      fromType && t.text !== undefined
        ? thingQuery({ ...t, category: undefined, ordinal: undefined, every: false })
        : undefined;
    const q: Query = rest ? { op: 'and', args: [rest, parseQuery(pic)] } : pic;
    return { q, ordinal: t.every ? undefined : t.ordinal };
  }
  // On a desktop the ordinal counts the drawn boxes in reading order, so it is kept apart
  // and picked from every match; on a page the query's own order stays.
  if (readingOrder && t.ordinal !== undefined && !t.every)
    return { q: thingQuery({ ...t, ordinal: undefined, every: false }), ordinal: t.ordinal };
  return { q: thingQuery({ ...t, every: false }) };
}

/**
 * On a desktop, matches are counted in reading order of their drawn boxes (rows from the top, each
 * left to right), never in the order of the app's tree, which follows how the program added its
 * controls. A page keeps its own order.
 */
function inReadingOrder(h: DriverHost, snap: Snapshot, nodes: SNode[]): SNode[] {
  return h.kind === 'desktop' && nodes.length > 1 ? snap.readingOrder(nodes) : nodes;
}

/** The ordinal's pick among matches already in order: 1-based, -1 the last. */
function pickOrdinal(all: SNode[], ordinal: number, target: Query): SNode {
  const n = ordinal === -1 ? all.at(-1) : all[ordinal - 1];
  if (!n)
    throw new PbError(
      'E_NOT_FOUND',
      `nothing matches ${saidOf(target)} (number ${ordinal === -1 ? 'last' : ordinal} of ${all.length})`,
    );
  return n;
}

export async function locateOn(
  h: DriverHost,
  target: Query,
  mode: 'human' | 'full',
  ordinal?: number,
): Promise<{ snap: Snapshot; node: SNode }> {
  const isRef = typeof target === 'string' && /^(w\d+)?(f\d+)*n\d+$/.test(target);
  await loadSelectorFiles(h.cwd);
  const snap = isRef && h.last ? h.last : await h.snap();
  if (isRef && !snap.byRef.has(target as string))
    throw new PbError('E_STALE_REF', `no element ${target} in the latest snapshot`, {
      possibleCause: 'the ref may be from an earlier snapshot (snap gives current refs)',
    });
  if (!isRef && pictured(target)) {
    // Picture operands score crops of the screenshot (the viewport, or the app's window).
    const all = inReadingOrder(h, snap, await pictureMatches(h, snap, target, mode));
    if (ordinal !== undefined) return { snap, node: pickOrdinal(all, ordinal, target) };
    if (all.length === 1) return { snap, node: all[0] };
    if (!all.length)
      throw new PbError('E_NOT_FOUND', `nothing matches ${saidOf(target)}`, {
        possibleCause: 'no part of the screen scored close enough to the picture (it may not be shown yet)',
      });
    throw new PbError('E_AMBIGUOUS', `${all.length} elements match ${saidOf(target)}`, {
      possibleCause: 'the description may match several elements (AND, an ordinal or >> narrows it)',
      candidates: all.slice(0, 8).map((n) => `${n.ref} ${n.role} "${n.name}"`),
    });
  }
  if (!isRef && ordinal !== undefined && h.kind === 'desktop') {
    // Every match, in reading order of the drawn boxes, then the ordinal's pick.
    const all = snap.readingOrder(query(snap, target, { mode }).map((x) => snap.node(x.ref)));
    if (all.length) return { snap, node: pickOrdinal(all, ordinal, target) };
  }
  try {
    const match = queryOne(snap, target, { mode });
    return { snap, node: snap.node(match.ref) };
  } catch (e) {
    // A reduced tree: look at the window's pixels before failing, and say what they show.
    if ((e as PbError).code !== 'E_NOT_FOUND' || !snap.reduced) throw e;
    // A reduced tree tries OCR first: words read from the window become
    // nodes of their own, found as in human mode and acted on by position.
    const viaOcr = await ocrFallback(h, snap, target, mode).catch((x: Error) => x);
    if (viaOcr && !(viaOcr instanceof Error)) return viaOcr;
    const seen = await windowPixels(h).catch(() => undefined);
    if (viaOcr instanceof Error) (e as PbError).message += `; OCR: ${viaOcr.message}`;
    if (seen) (e as PbError).message += `; ${seen}`;
    throw e;
  }
}

/** The reduced tree with the window's OCR words merged in, and the target found there. */
async function ocrFallback(
  h: DriverHost,
  snap: Snapshot,
  target: Query,
  mode: 'human' | 'full',
): Promise<{ snap: Snapshot; node: SNode } | undefined> {
  const d = h.driver as unknown as {
    ocrRecords?: () => Promise<SourceRecord[] | undefined>;
    adoptFound?: (f: SnapshotFile) => void;
  };
  const recs = await d.ocrRecords?.();
  if (!recs?.length) return undefined;
  const t0 = Date.now();
  const merged = mergeRecords(snap.file, recs, { name: 'ocr', ms: Date.now() - t0, nodes: recs.length }).file;
  d.adoptFound?.(merged);
  const fresh = new Snapshot(merged);
  h.last = fresh;
  const m = queryOne(fresh, target, { mode });
  return { snap: fresh, node: fresh.node(m.ref) };
}

/** What a desktop window's picture shows, in a few words, when its tree is reduced. */
async function windowPixels(h: DriverHost): Promise<string> {
  const { decodePng, spread } = await import('../select/index.ts');
  const s = spread(decodePng(await h.driver.screenshot()));
  return s < 2
    ? "the window's picture is one flat colour too: nothing is drawn (a locked or minimized desktop?)"
    : "the window's picture shows content the tree does not: text from the picture needs the OCR plugin";
}

/**
 * Perform reveal actions, re-snapshot, and find the same element again. Revealing can uncover
 * new steps (expanding a section can push content below the fold), so this repeats a few times.
 */
export async function revealOn(
  h: DriverHost,
  snap: Snapshot,
  node: SNode,
  allow?: Partial<Record<RevealAction['action'], boolean>>,
  query?: (snap: Snapshot) => Promise<SNode[]>,
): Promise<{ snap: Snapshot; node: SNode; did: string }> {
  const did: string[] = [];
  let cur = { snap, node };
  for (let round = 0; round < 4; round++) {
    if (cur.node.level === 'visible' || !cur.node.reveal) return { ...cur, did: did.join(', ') };
    const id = identityOf(cur.snap, cur.node.ref, {
      ...trusted(),
      live: h.driver.liveOf?.()?.(cur.node.ref),
    });
    const steps = cur.node.reveal;
    // What a step may do on its own (setting "reveal"): a reveal that is off is the test's to say.
    const off = allow ? steps.filter((s) => allow[s.action] === false) : [];
    if (off.length) {
      const say = off.map((s) => revealWords(cur.snap, s)).join(', then ');
      throw new PbError('E_STATE', `${describeNode(cur.node)} is not visible: a person would first ${say}`, {
        possibleCause: `the test may not ${say} first, and the setting reveal keeps steps from doing it on their own (reveal: { ${[...new Set(off.map((s) => `${s.action}: true`))].join(', ')} } would allow it)`,
      });
    }
    // Each time a step opens something by itself, the run log says so; a
    // failure below says what it tried ("still not visible after: ...").
    const opens = steps.filter((x) => x.action !== 'scroll');
    if (opens.length)
      recordEvent({
        type: 'log',
        level: 'warn',
        msg: `opened by itself (reveal: ${[...new Set(opens.map((x) => x.action))].join(', ')} on): ${opens.map((x) => revealWords(cur.snap, x)).join(', then ')}`,
      });
    await h.input(() => h.driver.reveal(steps));
    did.push(revealText(cur.node.reveal));
    const fresh = await h.snap();
    const asWritten = query ? await query(fresh) : undefined;
    cur = {
      snap: fresh,
      node: fresh.node(
        noted(replay(fresh, id, { ...limits(), liveOf: h.driver.liveOf?.(), query: asWritten })).ref,
      ),
    };
  }
  if (cur.node.level === 'visible') return { ...cur, did: did.join(', ') };
  // Never suggest what was just tried and failed ("try: dismiss n40" after four dismisses had
  // failed).
  const next = cur.node.reveal ? revealText(cur.node.reveal) : undefined;
  const tried = next !== undefined && did.includes(next);
  const ev = evidenceLine(evidence(cur.snap, cur.node.ref));
  throw new PbError(
    'E_STATE',
    `${node.ref} is still not visible after: ${did.join(', ')}${ev ? ` (${ev})` : ''}`,
    {
      possibleCause:
        next && !tried
          ? `${next} has not been tried yet`
          : 'what covers it does not go away by itself (its own button closes it)',
    },
  );
}

/** A node in the words a test uses: the "Save" Button. */
function describeNode(n: SNode): string {
  // The project's own element type when one fits (a Toggle), else the role.
  const own = categoryList()
    .filter((c) => c.source === 'project')
    .find((c) => {
      const css = getCategory(c.name)?.css;
      try {
        return !!css && n.el.matches(css);
      } catch {
        return false;
      }
    });
  const kind = own
    ? own.name.replace(/\b\w/g, (x) => x.toUpperCase())
    : n.role
      ? n.role[0].toUpperCase() + n.role.slice(1)
      : n.tag;
  return n.name ? `the "${n.name}" ${kind}` : `${n.ref} (${kind})`;
}

/** One reveal step as a person would say it: click the "More" Button, hover over the "Menu" Button. */
export function revealWords(snap: Snapshot, s: RevealAction): string {
  const t = snap.byRef.get(s.target);
  const what = t ? describeNode(t) : s.target;
  switch (s.action) {
    case 'scroll':
      return s.target === 'page' ? 'scroll the page' : `scroll ${what}`;
    case 'hover':
      return `hover over ${what}`;
    case 'dismiss':
      return `close ${what}`;
    case 'resize':
      return `make the window ${s.width}x${s.height}`;
    default:
      return `click ${what}`;
  }
}

/** Whether a disabled element refuses this gesture (it waits to be enabled): all but moving over, focusing and scrolling. */
const usesEnabled = (g: Gesture) =>
  !('focus' in g || 'scroll' in g || ('pointer' in g && g.pointer === 'move'));

/** Whether a check word fails softly (its definition's say; `verify` when nothing says). */
function softly(w: string): boolean {
  const d = definitionOf('acting', w);
  return d ? d.def.soft : w === 'verify';
}

/** A host over a bare driver (tests, scripts): snapshots kept in memory, input given straight away. */
export function driverHost(driver: Driver, cwd = process.cwd(), page?: Page): DriverHost {
  const h: DriverHost = {
    driver,
    kind: driver.kind,
    cwd,
    page,
    async snap() {
      h.last = new Snapshot(withThresholds(applyOverrides(await driver.snapshot())));
      return h.last;
    },
    input: (fn) => fn(),
  };
  return h;
}

/** Run one sentence (or parsed phrases) on a driver, by the one loop. Returns the words done and the values saved. */
export async function runOnDriver(
  h: DriverHost,
  sentence: string | StepAction[],
  opts: DriverRunOptions = {},
): Promise<{ done: string[]; saved: Record<string, string> }> {
  const actions = typeof sentence === 'string' ? parseSentence(sentence).actions : sentence;
  const run = await onDriver(h, opts);
  await runPlan(actions, run.side, opts.state ?? {});
  return { done: run.done, saved: run.saved };
}

/** One phrase on a driver, in a line the page's loop runs (a desktop app in a test). */
export async function phraseOnDriver(
  h: DriverHost,
  a: StepAction,
  opts: DriverRunOptions = {},
): Promise<unknown> {
  return (await onDriver(h, opts)).side.phrase(a, opts.state ?? {});
}

/** The driver's side of the one loop: its phrases, its conditions and what it keeps as it goes. */
async function onDriver(
  h: DriverHost,
  opts: DriverRunOptions,
): Promise<{ side: LoopSide<DriverState>; done: string[]; saved: Record<string, string> }> {
  const mode = opts.mode ?? 'human';
  const timeout = opts.timeout ?? 5000;
  const T = (v: string | undefined) => (v === undefined ? '' : opts.text ? opts.text(v) : v);
  /** The place the phrase in progress runs in: what a context scoped, what `it` is. */
  let st: DriverState = opts.state ?? {};
  const done: string[] = [];
  const saved: Record<string, string> = {};
  const ordinals = new Map<string, number>();
  const words = (t: Target): Query => {
    if ('it' in t) {
      if (!st.prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
      return st.prev;
    }
    // The description itself, in what a context scoped; the snapshot query reads it.
    const { q: d, ordinal } = targetQuery(t, h.kind === 'desktop');
    const q = st.scope ? within(st.scope, d) : d;
    if (ordinal !== undefined) ordinals.set(keyOf(q), ordinal);
    return q;
  };
  /** Every node a query matches: picture operands are scored on the window's picture. */
  const matchAll = async (snap: Snapshot, q: Query, m: 'human' | 'full' = mode): Promise<SNode[]> =>
    inReadingOrder(
      h,
      snap,
      pictured(q)
        ? await pictureMatches(h, snap, q, m)
        : query(snap, q, { mode: m }).map((x) => snap.node(x.ref)),
    );
  const desc = (a: StepAction, t = a.target): Query => {
    if (!t) throw new PbError('E_INPUT', `"${a.word}" needs an element`);
    // A description the locked grammar reads with "it" in it (`the Button after it`, and `the next
    // Button`, which is the same): "it" is the element the step before found. Without this the
    // live runner would act on "it" itself (`click the Button after it` would click B again, where
    // a test run clicks C).
    if ('it' in t && t === a.target && a.lex?.query && hasIt(a.lex.query)) {
      if (!st.prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
      const before = thingOf(st.prev);
      if (!before)
        throw new PbError(
          'E_UNSUPPORTED',
          `"${said(a)}" needs the step before to describe its element, not a ref`,
          {
            possibleCause:
              'the step before may have acted on a ref (n12): describe that element in words instead',
          },
        );
      const d = describeOperand(a.lex.query, before);
      if (!d)
        throw new PbError('E_UNSUPPORTED', `"${said(a)}" runs in a test`, {
          possibleCause:
            'this may be because what it names is found by the lexicon, which a live session does not run',
        });
      st.prev = thingQuery(d);
      return st.prev;
    }
    st.prev = words(t);
    return st.prev;
  };
  // A description that matches nothing yet is looked for again until the step's timeout, on a
  // fresh snapshot each time, as Playwright waits on a page (a fresh window's menu bar, and an
  // Electron app's web content, arrive after the window).
  const findWaiting = async (q: Query) => {
    const end = Date.now() + timeout;
    const isRef = typeof q === 'string' && /^(w\d+)?(f\d+)*n\d+$/.test(q);
    for (;;) {
      try {
        return await locateOn(h, q, mode, ordinals.get(keyOf(q)));
      } catch (e) {
        // A slow snapshot must not end the wait while time remains (the step looks until its timeout).
        if ((e as PbError).code !== 'E_NOT_FOUND' || isRef || Date.now() >= end) throw e;
        await sleep(Math.min(250, end - Date.now()));
      }
    }
  };
  const target = async (q: Query) => {
    const loc = await findWaiting(q);
    // The step's query as written is the identity check's last link after a reveal, only where it
    // named one thing and found exactly one: a pick by position is never run again.
    const once = ordinals.get(keyOf(q)) === undefined && (await matchAll(loc.snap, q, mode)).length === 1;
    const asWritten = once ? (s: Snapshot): Promise<SNode[]> => matchAll(s, q, 'full') : undefined;
    return (await revealOn(h, loc.snap, loc.node, currentSettings().reveal, asWritten)).node;
  };
  /** The element a thing names, or each one it names every one of (each found again before its turn). */
  const each = async (a: StepAction, thing: Target, visit: (n: SNode) => Promise<unknown>) => {
    const q = desc(a, thing);
    const any = !('it' in thing) && thing.quantity === 'any';
    if (!('it' in thing) && (thing.every || any)) {
      // The set is picked once; each element is found again by its identity before its turn, so a
      // window that redraws as it goes acts on each original element once. `any` acts on each one
      // there is, or the one at its place, and on none without failing.
      let first = await h.snap();
      const pickOf = (all: SNode[]) => {
        const o = ordinals.get(keyOf(q));
        if (o === undefined) return all;
        const n = o === -1 ? all.at(-1) : all[o - 1];
        return n ? [n] : [];
      };
      let nodes = pickOf(await matchAll(first, q));
      for (const end = Date.now() + timeout; !nodes.length && !any && Date.now() < end; ) {
        await sleep(Math.min(250, end - Date.now()));
        first = await h.snap();
        nodes = pickOf(await matchAll(first, q));
      }
      if (!nodes.length && any) return;
      if (!nodes.length)
        throw new PbError('E_NOT_FOUND', `nothing matches ${saidOf(q)}`, {
          possibleCause: `none may have appeared within ${timeout} ms (snap shows what is there)`,
        });
      const live = h.driver.liveOf?.();
      const ids = nodes.map((n) => identityOf(first, n.ref, { ...trusted(), live: live?.(n.ref) }));
      for (const [i, id] of ids.entries()) {
        const now = i ? await h.snap() : first;
        let ref: string;
        try {
          ref = noted(replay(now, id, { ...limits(), liveOf: h.driver.liveOf?.() })).ref;
          if (i && id.fallback) identityFallback(`every: element ${i + 1} of ${ids.length}`);
        } catch (e) {
          // Gone before its turn: skipped with a note. Two alike: stop rather than guess.
          if (/could be any of/.test((e as Error).message)) throw e;
          continue;
        }
        await visit(now.node(ref));
      }
      return;
    }
    await visit(await target(q));
  };
  /** What each element was found by (its description and place among the matches), to find it again. */
  const foundBy = new WeakMap<SNode, { q: Query; i: number }>();
  const surface = driverSurface(h, {
    each: (a, thing, visit) =>
      each(a, thing, (n) => {
        if (!foundBy.has(n) && st.prev) foundBy.set(n, { q: st.prev, i: 0 });
        return visit(n);
      }),
    count: async (a, thing) => query(await h.snap(), desc(a, thing), { mode }).length,
    async now(a, thing, m = mode) {
      const q = desc(a, thing);
      const all = await matchAll(await h.snap(), q, m);
      const o = ordinals.get(keyOf(q));
      const nodes =
        o === undefined ? all : [o === -1 ? all.at(-1) : all[o - 1]].filter((n): n is SNode => !!n);
      for (const [i, n] of nodes.entries()) foundBy.set(n, { q, i: o === undefined ? i : all.indexOf(n) });
      return nodes;
    },
    async again(n) {
      const f = foundBy.get(n);
      const snap = await h.snap();
      if (!f) return snap.byRef.has(n.ref) ? { snap, node: snap.node(n.ref) } : undefined;
      const node = (await matchAll(snap, f.q, 'full'))[f.i];
      if (node) foundBy.set(node, f);
      return node && { snap, node };
    },
    async isA(n, types) {
      const f = foundBy.get(n);
      const snap = await h.snap();
      const node = f ? (await matchAll(snap, f.q, 'full'))[f.i] : snap.byRef.get(n.ref);
      if (!node) return undefined;
      for (const type of types) {
        const all = thingQuery({ category: type, states: [], context: [], exact: false, every: true });
        if ((await matchAll(snap, all, 'full')).includes(node)) return type;
      }
      return undefined;
    },
    async inside(n, q) {
      const f = foundBy.get(n);
      const snap = await h.snap();
      const hit = query(snap, within(f ? f.q : `ref=${n.ref}`, q), { mode: 'full' })[0];
      return hit && snap.node(hit.ref);
    },
    ready: (n, g) => (usesEnabled(g) ? enabled(n, st.prev ?? n.ref) : Promise.resolve(n)),
    root: async () => (st.scope ? target(st.scope) : undefined),
  });
  /** What the phrase before gave (`it`). */
  let it: unknown;
  const kit: DoKit = {
    surface,
    mode,
    timeout,
    failSoftly(a, err) {
      if (!softly(a.word)) return false;
      recordEvent({ type: 'soft-failure', message: err.message });
      opts.log?.(`soft failure: ${err.message}`);
      return true;
    },
    holds: (a) => holds(a, side, st),
    unfilled: (v) => references(T(v)).map((r) => `{{${r.raw}}}`),
    text: T,
    value: T,
    path: (p) => resolve(h.cwd, p),
    it: () => it,
    keep(a, v) {
      const kept = typeof v === 'string' ? v : JSON.stringify(v);
      saved[a.saveAs!] = kept;
      opts.save?.(a.saveAs!, kept, a);
    },
    forget(name) {
      delete saved[name];
    },
    say(level, msg) {
      recordEvent({ type: 'log', level: level as 'info', msg });
      opts.log?.(msg);
    },
  };
  /**
   * A disabled element takes no input: wait for it to be enabled, as Playwright does on a page,
   * instead of reporting a click that did nothing (the form behind an open message box is
   * disabled, and clicks on it would "pass").
   */
  const enabled = async (n: SNode, q: Query): Promise<SNode> => {
    const end = Date.now() + timeout;
    while (n.states.includes('disabled')) {
      if (Date.now() > end)
        throw new PbError('E_STATE', `${saidOf(q)} is disabled`, {
          possibleCause:
            'a dialog in front of it may need an answer first (accept or dismiss the Dialog), or it may still be disabled',
        });
      await sleep(200);
      n = await target(q);
    }
    return n;
  };
  const key = (k: string) => {
    return surface.input(undefined, { keys: k });
  };
  /** A phrase of the driver's own: a doer, or one the driver does its own way. */
  const phrase = async (a: StepAction): Promise<unknown> => {
    // Named under the hood: allowed in human mode, and noted in the run log.
    const hood = mode === 'human' ? underTheHood(a) : undefined;
    if (hood) {
      recordEvent({ type: 'log', level: 'info', msg: `under the hood: names ${hood}` });
      warnIfDistrusted(hood);
    }
    // The network, the clock, passkeys, the Browser's storage, downloads and kept pictures are the
    // browser runner's.
    if (a.net || a.clock || a.passkey || a.browserOp || a.download || a.kept)
      throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in a browser`);
    // A count check in the grammar's words, on the snapshot.
    if (a.lex?.check && (a.word === 'ensure' || a.word === 'verify') && (await lexCount(a))) {
      done.push(a.word);
      return undefined;
    }
    // Accepting, dismissing and answering a Dialog are its answers, done one way.
    const doer = a.dialog ? undefined : doerOf(a);
    if (doer) {
      it = await doer(a, kit);
      done.push(a.level !== undefined ? `log: ${T(a.value)}` : a.word);
      return it;
    }
    await own(a);
    done.push(a.word);
    return undefined;
  };
  /** A failure slot on a live session: a soft failure is a line in the run log, a try gives false. */
  const guard = async (how: IfItFails, fn: () => Promise<unknown>): Promise<Kept> => {
    try {
      return { ok: true, value: await fn() };
    } catch (e) {
      if (how === 'stop') throw e;
      recordEvent({
        type: how === 'soft' ? 'soft-failure' : 'attempt-failed',
        message: (e as Error).message,
      });
      return { ok: false };
    }
  };
  const side: LoopSide<DriverState> = {
    phrase: (a, c) => {
      st = c;
      return phrase(a);
    },
    async check(cond, c) {
      st = c;
      try {
        await doerOf({ ...cond, word: word('ensure') })!(
          { ...cond, word: word('ensure') },
          { ...kit, timeout: 0 },
        );
        return true;
      } catch (e) {
        const code = (e as PbError).code;
        if (code === 'E_ASSERT' || code === 'E_TIMEOUT' || code === 'E_NOT_FOUND') return false;
        throw e;
      }
    },
    attempt: (a, c) => side.phrase(a, c),
    truth: (a) => {
      const v = T(a.value);
      if (a.truth === 'value' || a.truth === 'resolved') return v !== '';
      if (a.truth === 'novalue') return v === '';
      const t = !/^(|false|no|0)$/i.test(v.trim());
      return a.truth === 'false' ? !t : t;
    },
    soft: (err) => recordEvent({ type: 'soft-failure', message: err.message }),
    decided(a, held) {
      const said = a.word === 'else' && (a.cond || a.works || a.truth || a.chain) ? 'else if' : a.word;
      recordEvent({ type: 'condition', text: said, holds: held });
      done.push(`${said}:${held ? 'held' : 'not held'}`);
    },
    passedOver(a, _c, yes) {
      if (yes) done.push(`skipped ${a.word}`);
    },
    enter: (c) => ({ ...c }),
    leave() {},
    keep(name, v) {
      saved[name] = typeof v === 'string' ? v : JSON.stringify(v);
      opts.save?.(name, saved[name], { word: 'save', saveAs: name } as StepAction);
    },
    guard,
    async eachContext(many, c, rest) {
      st = c;
      const each1 = { word: 'in', target: many } as StepAction;
      await each(each1, { ...many, every: true, plural: false }, (n) =>
        rest({ ...c, scope: `ref=${n.ref}`, prev: undefined }),
      );
    },
    async repeatEach(a, c, body) {
      st = c;
      const e = a.each!;
      if (e.need === 'no') {
        recordEvent({ type: 'log', level: 'info', msg: `${e.what}: no ${e.what} runs nothing` });
        return;
      }
      const d = a.lex?.query?.kind === 'thing' ? describeOperand(a.lex.query) : undefined;
      if (d === undefined)
        throw new PbError('E_UNSUPPORTED', `repeating for each ${e.what} runs in a test`, {
          possibleCause:
            'this may be because the members are values, which a live session does not hold, or are found by the lexicon',
        });
      const q = thingQuery(d);
      const scoped = st.scope ? within(st.scope, q) : q;
      const nodes = await matchAll(await h.snap(), scoped);
      if (!nodes.length && e.need === 'every')
        throw new PbError('E_NOT_FOUND', `for every ${e.what}: there is nothing to repeat for`, {
          possibleCause: `this may be because "every" needs at least one; "for any ${e.what}" is the form that allows none`,
        });
      for (const [k, n] of nodes.entries()) {
        side.pass(k + 1);
        await body?.(
          e.context || e.as
            ? { ...c, scope: `ref=${n.ref}`, prev: `ref=${n.ref}` }
            : { ...c, prev: `ref=${n.ref}` },
        );
      }
    },
    pass: (k) => data.set('$loop', k),
    inBody: (c) => c,
    async ahead(a, next) {
      // "click X, then accept the Dialog": the answer is set before the click, so the dialog the
      // click opens is answered the moment it opens (as a test run does).
      if (next.dialog && !a.dialog && h.kind !== 'desktop') {
        h.armed = { action: next.dialog, text: next.value !== undefined ? T(next.value) : undefined };
        (next as { preArmed?: boolean }).preArmed = true;
      }
      return false;
    },
    async after(a) {
      if (h.armed && !a.dialog) await answerDialog();
    },
    times(t) {
      const n = Number(T(t));
      if (!Number.isInteger(n) || n < 0) throw new PbError('E_INPUT', `"${t}" is not a number of times`);
      return n;
    },
  };
  return { side, done, saved };

  /** A phrase the driver does its own way (contexts, switching, outcome verbs, a Dialog, waits, checks). */
  async function own(a: StepAction): Promise<void> {
    const doing = a.dialog ? 'answer' : a.word;
    switch (doing) {
      case 'in':
        if (a.contexts) throw new PbError('E_UNSUPPORTED', 'a list of contexts runs only in a browser');
        st.scope = words(a.target!);
        st.prev = undefined;
        break;
      case 'switch to':
        // Tabs inside an app (Notepad's tabs on Windows 11): click the tab, as a person does.
        if (a.kind === 'tab' && a.value !== undefined) {
          const n = await target(tabNamed(T(a.value)));
          await surface.input(n, { pointer: 'press' });
          break;
        }
        if (a.kind === 'tab' && a.tab) {
          await key(a.tab === 'previous' ? 'Control+Shift+Tab' : 'Control+Tab');
          break;
        }
        throw new PbError(
          'E_UNSUPPORTED',
          `"${a.word}" to a ${a.kind ?? 'window'} is not a step inside an app`,
        );
      case 'close':
      case 'dismiss':
        // An app's own window by its name: its Close button, as a person closes it.
        if (a.kind === 'window' && a.value !== undefined && h.kind === 'desktop') {
          await phrase({
            ...a,
            kind: 'element',
            value: undefined,
            target: {
              exact: true,
              states: [],
              context: [],
              text: T(a.value),
              category: 'Window',
              // "close the 1st \"Calculator\" Window" parses the ordinal as index.
              // Dropping it matches every window of that name.
              ...(a.index !== undefined ? { ordinal: a.index } : {}),
            } as Description,
          });
          break;
        }
        if (a.kind === 'tab') {
          if (a.value !== undefined) {
            const n = await target(tabNamed(T(a.value)));
            await surface.input(n, { pointer: 'press' });
          }
          await key(resolveKeys('Close tab') ?? 'Control+W');
          break;
        }
        throw new PbError('E_UNSUPPORTED', `closing a ${a.kind ?? 'window'} is not a step inside an app`);
      case 'answer':
        // A browser's own dialogs: a saved test's page handler answers them (pb()). On a live session
        // the answer is armed on the host, and the agent's step answers the next page dialog the
        // moment it opens. An open dialog is answered with `dialog`.
        if (h.kind !== 'desktop') {
          // The dialog open now (answered by the host before the sentence ran), the one the phrase
          // before opened (armed before it), or one that opens within the step's wait.
          if (h.answeredEarly) {
            h.answeredEarly = false;
            break;
          }
          if (!(a as { preArmed?: boolean }).preArmed)
            h.armed = { action: a.dialog!, text: a.value !== undefined ? T(a.value) : undefined };
          const end = Date.now() + timeout;
          while (h.armed && Date.now() < end) await sleep(100);
          if (h.armed) {
            h.armed = undefined;
            throw new PbError('E_NOT_FOUND', `no dialog opened to ${a.dialog}`, {
              possibleCause:
                'this may be because the step that opens it goes after the answer; it goes before the answer, in the same sentence: click the "Delete" Button, then accept the Dialog',
            });
          }
          break;
        }
        h.armed = { action: a.dialog!, text: a.value !== undefined ? T(a.value) : undefined };
        // A dialog already open is answered now; otherwise the step waits for one and fails when
        // none shows.
        if (await dialogOpen()) await answerDialog();
        else if (a.now) {
          await answerDialog();
          if (h.armed) {
            h.armed = undefined;
            throw new PbError('E_NOT_FOUND', `no dialog is open to ${a.dialog}`, {
              possibleCause:
                'this may be because nothing opened one: the step that opens it goes before the answer, in the same sentence',
            });
          }
        }
        break;
      case 'wait for': {
        if (a.ms !== undefined) {
          await sleep(a.ms);
          break;
        }
        const d = a.loading ? 'css=[aria-busy="true"], [role="progressbar"], .loading, .spinner' : desc(a);
        const gone = a.loading || a.gone;
        const end = Date.now() + (a.timeout ?? timeout);
        for (;;) {
          const hits = query(await h.snap(), d, { mode });
          if (gone ? hits.length === 0 : hits.length > 0) break;
          if (Date.now() > end)
            throw new PbError('E_TIMEOUT', `"${saidOf(d)}" did not ${gone ? 'disappear' : 'appear'}`);
          await sleep(200);
        }
        break;
      }
      case 'open':
        throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in tests (pb())`);
      default:
        throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in a browser`);
    }
  }

  /**
   * A count check in the locked grammar on a driver (the Rows count is checked here): true when it
   * was one and held, false when it is not a count check.
   */
  async function lexCount(a: StepAction): Promise<boolean> {
    const c = a.lex!.check!;
    if (c.subject.kind !== 'thing' || c.subject.vtype !== 'count' || c.claim.kind !== 'couple') return false;
    const { compareValues } = await import('../lexicon/index.ts');
    const d = describeOperand({ ...c.subject, vtype: undefined, countAfter: undefined });
    if (!d) throw new PbError('E_UNSUPPORTED', `"${said(a)}" runs in a test`);
    const described = thingQuery(d);
    const want = c.claim.object.kind === 'value' ? Number(c.claim.object.text) : Number.NaN;
    const end = Date.now() + (opts.timeout ?? currentSettings().waitTime ?? 5000);
    for (;;) {
      const n = query(await h.snap(), described, { mode }).length;
      const holds = compareValues(c.claim.is ? 'is' : c.claim.word, n, want) !== !!c.claim.not;
      if (holds) return true;
      if (Date.now() > end) throw new PbError('E_ASSERT', `${said(a)}: there are ${n}`);
      await sleep(200);
    }
  }

  /**
   * A desktop dialog is a window inside the app's tree: once the phrase after "accept the next
   * Dialog" is done, wait briefly for one, type the answer if asked, and press Enter (accept) or
   * Escape (dismiss). No dialog in that time leaves the answer armed for the next phrase.
   */
  async function dialogOpen(): Promise<boolean> {
    return h.kind === 'desktop' && query(await h.snap(), 'Dialog', { mode }).length > 0;
  }

  async function answerDialog(): Promise<void> {
    if (h.kind !== 'desktop') return;
    const arm = h.armed!;
    const end = Date.now() + (opts.dialogWait ?? 3000);
    for (;;) {
      const hit = query(await h.snap(), 'Dialog', { mode }).at(-1);
      if (hit) {
        h.armed = undefined;
        const typed = arm.text;
        if (typed !== undefined) await surface.input(undefined, { text: typed, how: 'type' });
        await key(arm.action === 'accept' ? 'Enter' : 'Escape');
        return;
      }
      if (Date.now() > end) return;
      await sleep(200);
    }
  }
}

/**
 * The input track on a desktop: each input PlayBlocks sends to
 * an app, with its time and, for an element, the middle of its box. Typed text is counted, never
 * kept. On a page the watch stream records trusted input of every kind instead.
 */
/** Whether a locked-grammar operand refers to "it" anywhere (a relation's other side). */
function hasIt(q: unknown): boolean {
  if (!q || typeof q !== 'object') return false;
  const o = q as { kind?: string; word?: string };
  if (o.kind === 'it' && o.word !== 'them') return true;
  return Object.values(q).some((v) => (Array.isArray(v) ? v.some(hasIt) : typeof v === 'object' && hasIt(v)));
}
