// Step sentences run on any driver (browser or desktop) through the snapshot engine: each phrase
// finds its element in a fresh snapshot and acts by ref. Saved tests use it for desktop apps
// (apps are contexts like browsers) and the Workbench's `step` tool uses it for its
// sessions, so a phrase means the same thing in both places (AGENTS.md principle 17).
import { withThresholds } from './capture.ts';
import type { Page } from '@playwright/test';
import { type Action, type Driver, resolveKeys } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import { categoryList, type Description, getCategory } from '../element-types/index.ts';
import {
  applyOverrides,
  evidence,
  evidenceLine,
  identityOf,
  MARKER_TYPE,
  markersIn,
  mergeRecords,
  query,
  queryOne,
  replay,
  type RevealAction,
  stateOk,
  revealText,
  Snapshot,
  type SnapshotFile,
  type SNode,
  type SourceRecord,
} from '../snapshot/index.ts';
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
import { formatDescription, type MatchMode, textMatches } from '../element-types/index.ts';
import { parseSentence, type StepAction, type Target, underTheHood, writeAction } from './grammar.ts';
import { ORDER_OPS, orderHolds } from '../lexicon/index.ts';
import { IDENTITY_KEYS } from '../snapshot/index.ts';
import { recordEvent } from '../records/index.ts';
import { isMany, quantityHolds } from './tally.ts';
import { hasPicture } from './pagequery.ts';
import { loadSelectorFiles } from './session.ts';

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
  scope?: string;
  /** What "it" refers to. */
  prev?: string;
}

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

const KEYS: Record<string, string> = {
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  escape: 'Escape',
  esc: 'Escape',
  space: 'Space',
  backspace: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  home: 'Home',
  end: 'End',
  pgup: 'PageUp',
  pgdn: 'PageDown',
  ctrl: 'Control',
  control: 'Control',
  shift: 'Shift',
  alt: 'Alt',
  option: 'Alt',
  meta: 'Meta',
  cmd: 'Meta',
  command: 'Meta',
  win: 'Meta',
};

/** Key names a person types (enter, ctrl+a) in the driver's spelling. */
function driverKey(k: string): string {
  return k
    .split('+')
    .map((p) => KEYS[p.trim().toLowerCase()] ?? p.trim())
    .join('+');
}

/** The same match modes as the browser (element-types/match.ts), the comparing adverb deciding which. */
export function compareValues(
  op: StepAction['op'],
  left: string,
  right: string,
  numeric: boolean,
  mode: MatchMode = 'normal',
): boolean {
  const [ln, rn] = [Number(left), Number(right)];
  switch (op ?? 'is') {
    case 'is':
    case 'equals':
      return numeric ? ln === rn : textMatches(left, right, mode, 'is');
    case 'contains':
      return textMatches(left, right, mode, 'contains');
    case 'starts':
      return textMatches(left, right, mode, 'starts');
    case 'ends':
      return textMatches(left, right, mode, 'ends');
    case 'matches':
      return new RegExp(`^(?:${right})$`, mode === 'ignore-case' ? 'i' : '').test(left);
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
    case 'longer':
    case 'shorter':
      // One rule for the order and length words (the lexicon's).
      return orderHolds(ORDER_OPS[op as string], left, right, mode === 'alphabetical');
  }
}

/** Find one element: a ref from the latest snapshot, or any query on a fresh snapshot. */
/** Every node a query with a picture operand (image=, paint~) matches, scored on the window's picture. */
async function pictureMatches(
  h: DriverHost,
  snap: Snapshot,
  q: string,
  mode: 'human' | 'full',
): Promise<SNode[]> {
  const { decodePng, select } = await import('../select/index.ts');
  const { snapshotBackend } = await import('../snapshot/index.ts');
  const shot = decodePng(await h.driver.screenshot());
  return select(snapshotBackend(snap, { mode, screenshot: shot, cwd: h.cwd }), q).nodes;
}

/**
 * A step's target as a query: the description in words, with a picture operand (`where
 * "paint~..."`) joined by AND, as the page path does (written as a where clause, the picture part
 * is never scored, and every button matches). The ordinal of a picture query is kept apart: it
 * picks among the matches.
 */
function targetQuery(
  t: Exclude<Target, { it: true }>,
  readingOrder = false,
): { q: string; ordinal?: number } {
  // A type defined by a query with a picture operand (a query is part of a type's definition) is
  // scored the same way.
  const own = !t.selector && t.category ? getCategory(t.category)?.query : undefined;
  const fromType = own && hasPicture(own) ? own : undefined;
  const pic = t.selector ? `@${t.selector}` : fromType;
  if (pic && hasPicture(pic)) {
    const rest =
      fromType && t.text !== undefined
        ? formatDescription({ ...t, category: undefined, ordinal: undefined, every: false })
        : undefined;
    const q = rest ? `${rest} AND (${pic})` : pic;
    return { q, ordinal: t.every ? undefined : t.ordinal };
  }
  // On a desktop the ordinal counts the drawn boxes in reading order, so it is kept apart
  // and picked from every match; on a page the query's own order stays.
  if (readingOrder && t.ordinal !== undefined && !t.every)
    return { q: formatDescription({ ...t, ordinal: undefined, every: false }), ordinal: t.ordinal };
  return { q: formatDescription({ ...t, every: false }) };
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
function pickOrdinal(all: SNode[], ordinal: number, target: string): SNode {
  const n = ordinal === -1 ? all.at(-1) : all[ordinal - 1];
  if (!n)
    throw new PbError(
      'E_NOT_FOUND',
      `nothing matches ${target} (number ${ordinal === -1 ? 'last' : ordinal} of ${all.length})`,
    );
  return n;
}

export async function locateOn(
  h: DriverHost,
  target: string,
  mode: 'human' | 'full',
  ordinal?: number,
): Promise<{ snap: Snapshot; node: SNode }> {
  const isRef = /^(w\d+)?(f\d+)*n\d+$/.test(target);
  await loadSelectorFiles(h.cwd);
  const snap = isRef && h.last ? h.last : await h.snap();
  if (isRef && !snap.byRef.has(target))
    throw new PbError('E_STALE_REF', `no element ${target} in the latest snapshot`, {
      possibleCause: 'the ref may be from an earlier snapshot (snap gives current refs)',
    });
  if (!isRef && hasPicture(target)) {
    // Picture operands score crops of the screenshot (the viewport, or the app's window).
    const all = inReadingOrder(h, snap, await pictureMatches(h, snap, target, mode));
    if (ordinal !== undefined) return { snap, node: pickOrdinal(all, ordinal, target) };
    if (all.length === 1) return { snap, node: all[0] };
    if (!all.length)
      throw new PbError('E_NOT_FOUND', `nothing matches ${target}`, {
        possibleCause: 'no part of the screen scored close enough to the picture (it may not be shown yet)',
      });
    throw new PbError('E_AMBIGUOUS', `${all.length} elements match ${target}`, {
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
  target: string,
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

/** Actions a disabled element cannot take: they wait for it to be enabled. */
const USES_ENABLED = new Set([
  'click',
  'dblclick',
  'rightclick',
  'type',
  'paste',
  'clear',
  'fill',
  'press',
  'check',
  'uncheck',
  'select',
  'upload',
]);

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

/** Run one sentence (or parsed phrases) on a driver. Returns the verbs done and the values saved. */
export async function runOnDriver(
  h: DriverHost,
  sentence: string | StepAction[],
  opts: DriverRunOptions = {},
): Promise<{ done: string[]; saved: Record<string, string> }> {
  const mode = opts.mode ?? 'human';
  const timeout = opts.timeout ?? 5000;
  const T = (v: string | undefined) => (v === undefined ? '' : opts.text ? opts.text(v) : v);
  const actions = typeof sentence === 'string' ? parseSentence(sentence).actions : sentence;
  const lexicon = actions.some((a) => a.lex?.query) ? await import('../lexicon/index.ts') : undefined;
  const st = opts.state ?? {};
  const done: string[] = [];
  const saved: Record<string, string> = {};
  const ordinals = new Map<string, number>();
  const words = (t: Target): string => {
    if ('it' in t) {
      if (!st.prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
      return st.prev;
    }
    // The description written back in words, context and all; the snapshot query reads it.
    const { q: d, ordinal } = targetQuery(t, h.kind === 'desktop');
    const q = st.scope ? `${st.scope} >> ${d}` : d;
    if (ordinal !== undefined) ordinals.set(q, ordinal);
    return q;
  };
  /** Every node a query matches: picture operands are scored on the window's picture. */
  const matchAll = async (snap: Snapshot, q: string, m: 'human' | 'full' = mode): Promise<SNode[]> =>
    inReadingOrder(
      h,
      snap,
      hasPicture(q)
        ? await pictureMatches(h, snap, q, m)
        : query(snap, q, { mode: m }).map((x) => snap.node(x.ref)),
    );
  const desc = (a: StepAction, t = a.target): string => {
    if (!t) throw new PbError('E_INPUT', `"${a.word}" needs an element`);
    // A description the locked grammar reads with "it" in it (`the Button after it`, and `the next
    // Button`, which is the same): "it" is the element the step before found. Without this the
    // live runner would act on "it" itself (`click the Button after it` would click B again, where
    // a test run clicks C).
    if ('it' in t && t === a.target && a.lex?.query && lexicon && hasIt(a.lex.query)) {
      if (!st.prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
      if (/^(w\d+)?(f\d+)*n\d+$/.test(st.prev))
        throw new PbError(
          'E_UNSUPPORTED',
          `"${a.lex.text}" needs the step before to describe its element, not a ref`,
          {
            possibleCause:
              'the step before may have acted on a ref (n12): describe that element in words instead',
          },
        );
      const mark = '\u0001it\u0001';
      const written = lexicon.writeOperand(withIt(a.lex.query, mark) as never);
      st.prev = written.split(`"${mark}"`).join(st.prev);
      return st.prev;
    }
    st.prev = words(t);
    return st.prev;
  };
  // A description that matches nothing yet is looked for again until the step's timeout, on a
  // fresh snapshot each time, as Playwright waits on a page (a fresh window's menu bar, and an
  // Electron app's web content, arrive after the window).
  const findWaiting = async (q: string) => {
    const end = Date.now() + timeout;
    const isRef = /^(w\d+)?(f\d+)*n\d+$/.test(q);
    for (;;) {
      try {
        return await locateOn(h, q, mode, ordinals.get(q));
      } catch (e) {
        // A slow snapshot must not end the wait while time remains (the step looks until its timeout).
        if ((e as PbError).code !== 'E_NOT_FOUND' || isRef || Date.now() >= end) throw e;
        await sleep(Math.min(250, end - Date.now()));
      }
    }
  };
  const target = async (q: string) => {
    const loc = await findWaiting(q);
    // The step's query as written is the identity check's last link after a reveal, only where it
    // named one thing and found exactly one: a pick by position is never run again.
    const once = ordinals.get(q) === undefined && (await matchAll(loc.snap, q, mode)).length === 1;
    const asWritten = once ? (s: Snapshot): Promise<SNode[]> => matchAll(s, q, 'full') : undefined;
    return (await revealOn(h, loc.snap, loc.node, currentSettings().reveal, asWritten)).node;
  };
  const act = async (a: StepAction, action: Action) => {
    const q = desc(a);
    if (a.target && !('it' in a.target) && a.target.every) {
      // The set is picked once; each element is found again by its identity before its turn, so a
      // window that redraws as it goes acts on each original element once.
      let first = await h.snap();
      let nodes = await matchAll(first, q);
      for (const end = Date.now() + timeout; !nodes.length && Date.now() < end; ) {
        await sleep(Math.min(250, end - Date.now()));
        first = await h.snap();
        nodes = await matchAll(first, q);
      }
      if (!nodes.length)
        throw new PbError('E_NOT_FOUND', `nothing matches ${q}`, {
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
        noteInput(h.kind, action);
        await h.input(() => h.driver.act(ref, action));
      }
      return;
    }
    let n = await target(q);
    // A disabled element takes no input: wait for it to be enabled, as Playwright does on a page,
    // instead of reporting a click that did nothing (the form behind an open message box is
    // disabled, and clicks on it would "pass").
    if (USES_ENABLED.has(action.name) && n.states.includes('disabled')) {
      const end = Date.now() + timeout;
      while (n.states.includes('disabled')) {
        if (Date.now() > end)
          throw new PbError('E_STATE', `${q} is disabled`, {
            possibleCause:
              'a dialog in front of it may need an answer first (accept or dismiss the Dialog), or it may still be disabled',
          });
        await sleep(200);
        n = await target(q);
      }
    }
    noteInput(h.kind, action, n.box);
    await h.input(() => h.driver.act(n.ref, action));
  };
  const until = async (what: string, ok: () => Promise<boolean>, seen?: () => string | undefined) => {
    const end = Date.now() + timeout;
    for (;;) {
      if (await ok()) return;
      if (Date.now() > end) {
        // Say what was there, not only what was expected.
        const got = seen?.();
        throw new PbError('E_ASSERT', got ? `${what}, but ${got}` : what);
      }
      await sleep(200);
    }
  };
  const browserOnly = (verb: string) => {
    if (!h.page)
      throw new PbError('E_UNSUPPORTED', `"${verb}" needs a browser; this is a ${h.kind} app`, {
        possibleCause:
          'the step may be running in an app, not a browser ("switch to the 1st Browser" moves to one)',
      });
    return h.page;
  };
  const key = (k: string) => {
    noteInput(h.kind, { name: 'press', key: driverKey(k) });
    return h.input(() => h.driver.act('page', { name: 'press', key: driverKey(k) }));
  };
  /**
   * An outcome verb on an element (open, close, expand, collapse, minimize, maximize) in an app or
   * a driver session: the same rules as on a page (run.ts outcomeVerb), on the snapshot's signs. A
   * disclosure (expanded or collapsed) is clicked open or shut; a window's Minimize, Maximize or
   * Close button inside it is clicked. Then the step waits for the verb's state and fails clearly
   * when it never comes (desktop outcome verbs).
   */
  const outcome = async (a: StepAction) => {
    const q = desc(a);
    const said = writeAction(a);
    const n = await target(q);
    // The session's own window (nothing above it is a window). Closing it is done when that
    // window is gone, not when its title changes: Notepad renames itself and asks to save.
    const seenSnap = h.last;
    const closingTop =
      !!seenSnap &&
      seenSnap.byRef.get(n.ref) === n &&
      !seenSnap.ancestors(n).some((a) => a.role === 'window');
    const opens = a.word === 'open' || a.word === 'expand';
    // Dismissing a thing that is no Dialog closes it.
    const shuts = a.word === 'close' || a.word === 'dismiss' || a.word === 'collapse';
    const fresh = async () => (await matchAll(await h.snap(), q, 'full'))[0];
    const click = async (ref: string, box?: SNode['box']) => {
      noteInput(h.kind, { name: 'click' }, box);
      await h.input(() => h.driver.act(ref, { name: 'click' }));
    };
    const disclosure = n.states.includes('expanded') || n.states.includes('collapsed');
    if ((opens || shuts) && disclosure) {
      const state = opens ? 'expanded' : 'collapsed';
      if (!n.states.includes(state)) await click(n.ref, n.box);
      await until(
        `${said}: it did not become ${state}`,
        async () => !!(await fresh())?.states.includes(state),
      );
      recordEvent({
        type: 'log',
        level: 'info',
        msg: `${said}: it is ${state}`,
      });
      return;
    }
    if (a.word === 'open')
      throw new PbError('E_INPUT', `${said}: it does not say how it is opened`, {
        possibleCause:
          'this may be because it is neither expanded nor collapsed (a tree item, a combo box); click what opens it, or give its type an open verb in its definition',
      });
    if (a.word === 'expand' || a.word === 'collapse')
      throw new PbError('E_INPUT', `${said}: it is neither expanded nor collapsed`, {
        possibleCause: `this may be because it ${a.word}s another way; give its type a ${a.word} verb in its definition`,
      });
    // A window: its own button (a title bar's Minimize, Maximize or Close).
    const state = shuts ? 'gone' : a.word === 'minimize' ? 'minimized' : 'maximized';
    if (state !== 'gone' && n.states.includes(state)) {
      recordEvent({
        type: 'log',
        level: 'info',
        msg: `${said}: it is already ${state}`,
      });
      return;
    }
    const name = shuts ? 'Close' : a.word === 'minimize' ? 'Minimize' : 'Maximize';
    const snapNow = await h.snap();
    const btns = query(snapNow, `${q} >> the "${name}" Button`, {
      mode: 'full',
    });
    if (!btns.length)
      throw new PbError('E_NOT_FOUND', `${said}: no ${name} button in it`, {
        possibleCause: `this may be because it ${a.word}s another way (give its type a ${a.word} verb in its definition, or click the button meant)`,
      });
    await click(btns[0]!.ref, snapNow.node(btns[0]!.ref).box);
    await until(
      `${said}: it did not become ${state === 'gone' ? 'closed' : state}`,
      async () => {
        if (state === 'gone') {
          // One snapshot: the old name going away is not enough when this is the session
          // window. A save prompt renames it and leaves it open.
          let snap: Snapshot;
          try {
            snap = await h.snap();
          } catch {
            return true;
          }
          const m = (await matchAll(snap, q, 'full'))[0];
          if (m?.level === 'visible') return false;
          if (!closingTop) return true;
          const windows = snap.nodes.filter((w) => w.role === 'window' && w.level === 'visible');
          // A second window is a prompt (Notepad's save dialog). It will not close on its own.
          if (windows.length > 1)
            throw new PbError('E_ASSERT', `${said}: it did not become closed, but the window is still open`, {
              possibleCause: 'a prompt in the window may need an answer first (for example a save dialog)',
            });
          return windows.length === 0;
        }
        const m = await fresh();
        // A minimized window may leave the tree, or stay with its state.
        if (state === 'minimized') return !m || m.states.includes('minimized');
        return (
          !!m?.states.includes('maximized') ||
          (!!m &&
            query(await h.snap(), `${q} >> the "Restore" Button`, {
              mode: 'full',
            }).length > 0)
        );
      },
      () =>
        state === 'gone' &&
        closingTop &&
        h.last?.nodes.some((w) => w.role === 'window' && w.level === 'visible')
          ? 'the window is still open'
          : undefined,
    );
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `${said}: it is ${state === 'gone' ? 'closed' : state}`,
    });
  };
  // Inline ifs, as a test run reads them: the if covers the rest of the line, split by else if and
  // else; phrases before it always run.
  let inIf = false;
  let active = true;
  let taken = false;
  const holds = async (c: StepAction): Promise<boolean> => {
    const cond = c.cond as StepAction | undefined;
    if (!cond) return false;
    try {
      await check({ ...cond, timeout: 0 } as StepAction);
      return true;
    } catch (e) {
      if (
        (e as PbError).code === 'E_ASSERT' ||
        (e as PbError).code === 'E_TIMEOUT' ||
        (e as PbError).code === 'E_NOT_FOUND'
      )
        return false;
      throw e;
    }
  };
  for (const [i, a] of actions.entries()) {
    if (a.word === 'if' || a.word === 'else') {
      const elseIf = a.word === 'else' && (a.cond || a.works || a.truth || a.chain);
      if (a.word === 'if') {
        inIf = true;
        active = await holds(a);
      } else if (elseIf) active = !taken && (await holds(a));
      else active = !taken;
      taken ||= active;
      const said = elseIf ? 'else if' : a.word;
      recordEvent({ type: 'condition', text: said, holds: active });
      done.push(`${said}:${active ? 'held' : 'not held'}`);
      continue;
    }
    if (inIf && !active) {
      done.push(`skipped ${a.word}`);
      continue;
    }
    // A group (what an opener or a condition covers) runs its own phrases in order.
    if (a.word === 'group') {
      const r = await runOnDriver(h, a.group ?? [], { ...opts, state: st });
      done.push(...r.done);
      Object.assign(saved, r.saved);
      continue;
    }
    if (a.level !== undefined) {
      const msg = T(a.value);
      recordEvent({ type: 'log', level: (a.level as 'info') ?? 'info', msg });
      opts.log?.(msg);
      done.push(`log: ${msg}`);
      continue;
    }
    // "click X, then accept the Dialog": the answer is set before the click, so the dialog the
    // click opens is answered the moment it opens (as a test run does).
    const after = actions[i + 1];
    if (after?.dialog && !a.dialog && h.kind !== 'desktop') {
      h.armed = { action: after.dialog!, text: after.value !== undefined ? T(after.value) : undefined };
      (after as { preArmed?: boolean }).preArmed = true;
    }
    // Named under the hood: allowed in human mode, and noted in the run log.
    const hood = mode === 'human' ? underTheHood(a) : undefined;
    if (hood) {
      recordEvent({ type: 'log', level: 'info', msg: `under the hood: names ${hood}` });
      warnIfDistrusted(hood);
    }
    // The network, the clock, passkeys, the Browser's storage, downloads and kept pictures are the
    // browser runner's.
    if (a.net || a.clock || a.passkey || a.browserOp || a.download || a.kept || a.outcome || a.get)
      throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in a browser`);
    // Accepting, dismissing and answering a Dialog are its answers, done one way.
    const doing = a.dialog ? 'answer' : a.word;
    switch (doing) {
      case 'navigate to':
        await browserOnly('navigate').goto(T(a.value));
        break;
      case 'go back':
        await browserOnly('go back').goBack();
        break;
      case 'go forward':
        await browserOnly('go forward').goForward();
        break;
      case 'reload the page':
        await browserOnly('reload').reload();
        break;
      case 'in':
        if (a.contexts) throw new PbError('E_UNSUPPORTED', 'a list of contexts runs only in a browser');
        st.scope = words(a.target!);
        st.prev = undefined;
        break;
      case 'hover over': {
        // The mouse path: the phrase's, else its element type's default (a menu item: horizontally).
        const t = a.target && !('it' in a.target) ? (a.target as Description) : undefined;
        const path = a.path ?? (t?.category ? getCategory(t.category)?.mousePath : undefined);
        await act(a, { name: 'hover', ...(path ? { path } : {}) });
        break;
      }
      case 'click':
      case 'middle-click':
      case 'shift-click':
      case 'control-click':
      case 'alt-click':
      case 'meta-click':
      case 'accept':
        await act(a, { name: 'click' });
        break;
      case 'double-click':
        await act(a, { name: 'dblclick' });
        break;
      case 'right-click':
        await act(a, { name: 'rightclick' });
        break;
      case 'clear':
        await act(a, { name: 'clear' });
        break;
      case 'enter':
        if (!a.target) {
          noteInput(h.kind, { name: 'type', text: T(a.value) });
          await h.input(() => h.driver.act('page', { name: 'type', text: T(a.value) }));
          break;
        }
        await act(a, { name: mode === 'full' ? 'fill' : 'type', text: T(a.value) });
        break;
      case 'paste':
        await act(a, { name: 'paste', text: T(a.value) });
        break;
      case 'set':
        if (a.saveAs !== undefined) {
          saved[a.saveAs] = T(a.value);
          opts.save?.(a.saveAs, T(a.value), a);
          break;
        }
        await act(a, { name: 'clear' });
        await act(a, { name: mode === 'full' ? 'fill' : 'type', text: T(a.value) });
        break;
      case 'select':
        await act(a, { name: 'select', values: a.values?.map(T) ?? [T(a.value)] });
        break;
      case 'press': {
        const by = a.keysBySystem
          ? Object.fromEntries(Object.entries(a.keysBySystem).map(([k, v]) => [k, T(v)]))
          : undefined;
        const keys = resolveKeys(T(a.value), by);
        for (let k = 0; keys !== undefined && k < (a.times ?? 1); k++)
          for (const one of keys.trim().split(/\s+/).map(driverKey)) {
            if (a.target) await act(a, { name: 'press', key: one });
            else await key(one);
          }
        break;
      }
      case 'scroll':
      case 'scroll up':
      case 'scroll down':
      case 'scroll left':
      case 'scroll right':
        if (a.target) await target(desc(a));
        else
          await h.input(() =>
            h.driver.act('page', { name: 'scroll', dy: (a.direction === 'up' ? -1 : 1) * (a.amount ?? 600) }),
          );
        break;
      case 'attach':
        await act(a, { name: 'upload', files: [T(a.value)] });
        break;
      case 'drag': {
        if (!h.driver.drag) throw new PbError('E_UNSUPPORTED', `this ${h.kind} driver cannot drag`);
        const from = await target(desc(a));
        const to = a.to ? await target(desc(a, a.to)) : undefined;
        // The mouse path (the page rule): the phrase's, else the destination type's.
        const dest = a.to && !('it' in a.to) ? (a.to as Description) : undefined;
        const path = a.path ?? (dest?.category ? getCategory(dest.category)?.mousePath : undefined);
        await h.input(() =>
          h.driver.drag!(
            from.ref,
            to
              ? { ref: to.ref, ...(path ? { path } : {}) }
              : { dx: a.by?.x ?? 0, dy: a.by?.y ?? 0, ...(path ? { path } : {}) },
          ),
        );
        st.prev = undefined;
        break;
      }
      case 'switch to':
        // Tabs inside an app (Notepad's tabs on Windows 11): click the tab, as a person does.
        if (a.kind === 'tab' && a.value !== undefined) {
          const n = await target(`the ${JSON.stringify(T(a.value))} Tab`);
          await h.input(() => h.driver.act(n.ref, { name: 'click' }));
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
      case 'expand':
      case 'collapse':
      case 'minimize':
      case 'maximize':
        await outcome(a);
        break;
      case 'close':
      case 'dismiss':
        if (a.kind === 'element') {
          await outcome(a);
          break;
        }
        // An app's own window by its name: its Close button, as a person closes it.
        if (a.kind === 'window' && a.value !== undefined && h.kind === 'desktop') {
          await outcome({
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
            const n = await target(`the ${JSON.stringify(T(a.value))} Tab`);
            await h.input(() => h.driver.act(n.ref, { name: 'click' }));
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
            throw new PbError('E_TIMEOUT', `"${d}" did not ${gone ? 'disappear' : 'appear'}`);
          await sleep(200);
        }
        break;
      }
      case 'ensure':
      case 'verify':
        if (a.lex?.check && (await lexCount(a))) break;
        await check(a);
        break;
      case 'save': {
        let v: string;
        if (a.expect === 'count') v = String(query(await h.snap(), desc(a), { mode }).length);
        else if (a.target) {
          // What a person reads: a field's value, else the element's name, else its text.
          const n = await target(desc(a));
          const field = /^(textbox|searchbox|combobox|spinbutton)$/.test(n.role);
          // A label reads as its caption (a WinForms label named "Status" shows "Ready").
          v = (field ? (n.value ?? '') : n.role === 'text' ? n.text || n.name : n.name || n.text).trim();
        } else v = T(a.value);
        saved[a.saveAs!] = v;
        opts.save?.(a.saveAs!, v, a);
        break;
      }
      case 'open':
      case 'run':
      case 'run test':
      case 'run flow':
        if (a.word === 'open' && a.kind === 'element') {
          await outcome(a);
          break;
        }
        throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in tests (pb())`);
      default:
        throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in a browser`);
    }
    if (h.armed && !a.dialog) await answerDialog();
    done.push(a.word);
  }
  return { done, saved };

  /**
   * A count check in the locked grammar on a driver (the Rows count is checked here): true when it
   * was one and held, false when it is not a count check.
   */
  async function lexCount(a: StepAction): Promise<boolean> {
    const c = a.lex!.check!;
    if (c.subject.kind !== 'thing' || c.subject.vtype !== 'count' || c.claim.kind !== 'couple') return false;
    const { compareValues, writeOperand } = await import('../lexicon/index.ts');
    const described = writeOperand({ ...c.subject, vtype: undefined, countAfter: undefined });
    const want = c.claim.object.kind === 'value' ? Number(c.claim.object.text) : Number.NaN;
    const end = Date.now() + (opts.timeout ?? currentSettings().waitTime ?? 5000);
    for (;;) {
      const n = query(await h.snap(), described, { mode }).length;
      const holds = compareValues(c.claim.is ? 'is' : c.claim.word, n, want) !== !!c.claim.not;
      if (holds) return true;
      if (Date.now() > end) throw new PbError('E_ASSERT', `${a.lex!.text}: there are ${n}`);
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
        if (arm.text !== undefined)
          await h.input(() => h.driver.act('page', { name: 'type', text: arm.text }));
        await key(arm.action === 'accept' ? 'Enter' : 'Escape');
        return;
      }
      if (Date.now() > end) return;
      await sleep(200);
    }
  }

  async function check(a: StepAction): Promise<void> {
    const not = !!a.not;
    const v = T(a.value);
    switch (a.expect) {
      case 'title':
      case 'url': {
        const snap = await h.snap();
        const have = String((a.expect === 'title' ? snap.file.meta?.title : snap.file.meta?.url) ?? '');
        if (compareValues(a.op, have, v, false, a.compare) === not)
          throw new PbError('E_ASSERT', `the ${a.expect} is "${have}"`);
        return;
      }
      case 'compare': {
        const numeric = !!a.numbers?.includes('value');
        const subject = T(a.subject);
        if (compareValues(a.op, subject, v, numeric, a.compare) === not)
          throw new PbError('E_ASSERT', `"${subject}" ${not ? 'not ' : ''}${a.op} "${v}" is false`);
        return;
      }
      case 'count': {
        const d = desc(a);
        return until(`the number of ${d} is not ${a.op ?? 'is'} ${v}`, async () => {
          const n = query(await h.snap(), d, { mode }).length;
          return compareValues(a.op === 'is' || !a.op ? 'equals' : a.op, String(n), v, true) !== not;
        });
      }
      case 'none': {
        const d = desc(a);
        return until(`${d} is still there`, async () =>
          query(await h.snap(), d, { mode: 'full' }).every((x) => x.level !== 'visible'),
        );
      }
      case 'dialog':
        throw new PbError('E_UNSUPPORTED', 'dialog checks run only in a browser');
    }
    let last: string | undefined;
    const t = a.target;
    // Several elements (`no Dialog is visible`, every, any, a count): each is tested with the one
    // predicate below and tallied by the page's rule (tally.ts), never the first match alone.
    if (t && !('it' in t) && isMany(t)) {
      const one = { ...t, every: false, plural: false, quantity: undefined } as Description;
      const d = desc(a, one);
      let found = 0;
      let passed = 0;
      return until(
        `expected ${writeAction(a)}`,
        async () => {
          const snap = await h.snap();
          const all = await matchAll(snap, d, 'full');
          found = all.length;
          passed = 0;
          for (const n of all) if ((await holdsFor(snap, n)) !== not) passed++;
          return quantityHolds(t, found, passed);
        },
        () => `it holds for ${passed} of ${found}`,
      );
    }
    const d = desc(a);
    return until(
      `expected ${d} ${not ? 'not ' : ''}to be ${a.expect}${a.value !== undefined ? ` "${v}"` : ''}`,
      async () => {
        const snap = await h.snap();
        const all = await matchAll(snap, d, 'full');
        const o = ordinals.get(d);
        const n = o === undefined ? all[0] : o === -1 ? all.at(-1) : all[o - 1];
        return (await holdsFor(snap, n)) !== not;
      },
      () => last,
    );

    /** Does one element (or none found) hold the check, before `not`? Notes what it saw in `last`. */
    async function holdsFor(snap: Snapshot, n: SNode | undefined): Promise<boolean> {
      // A text field's text is what is typed in it.
      const field = !!n && /^(textbox|searchbox|combobox|spinbutton)$/.test(n.role);
      const text = `${n?.text || (field ? (n?.value ?? '') : '')}`.trim();
      last = !n
        ? 'nothing matches it'
        : `it has ${n.value !== undefined && n.value !== '' ? `value "${n.value}"` : `text "${text}"`} and is ${n.level}${n.states.length ? `, ${n.states.join(', ')}` : ''}`;
      let ok: boolean;
      switch (a.expect) {
        case 'exists':
          ok = !!n;
          break;
        case 'hidden':
          ok = n?.level !== 'visible';
          break;
        case 'visible':
          ok = n?.level === 'visible';
          break;
        case 'contains':
          ok = !!n && (text.includes(v) || (n.value ?? '').includes(v));
          break;
        case 'text':
          ok = !!n && compareValues(a.op ?? 'is', text, v, false, a.compare);
          break;
        case 'value':
          ok = !!n && (n.value ?? '') === v;
          break;
        // is "x" (has text and has value are dropped): a field's value, else its text.
        case 'shows':
          ok =
            !!n &&
            compareValues(
              'is',
              field || (n.value ?? '') !== '' ? (n.value ?? text) : text,
              v,
              false,
              a.compare,
            );
          break;
        case 'attribute': {
          const have = n?.el.getAttribute(a.attr ?? '') ?? null;
          ok = have !== null && (a.value === undefined || textMatches(have, v, a.compare ?? 'exact'));
          break;
        }
        case 'marker': {
          const kind = a.marker ?? 'error';
          const m = n
            ? markersIn(snap, n, kind, getCategory(MARKER_TYPE[kind])?.css)
            : { words: [], invalid: false };
          if (m.words.length) last += `; ${kind} markers: ${JSON.stringify(m.words)}`;
          ok =
            !!n &&
            (a.value !== undefined
              ? m.words.some((w) => w.includes(v) || textMatches(w, v, a.compare ?? 'normal'))
              : m.words.length > 0 || m.invalid);
          break;
        }
        default:
          ok = !!n && stateOk(n, a.expect!);
      }
      return ok;
    }
  }
}

/**
 * The input track on a desktop: each input PlayBlocks sends to
 * an app, with its time and, for an element, the middle of its box. Typed text is counted, never
 * kept. On a page the watch stream records trusted input of every kind instead.
 */
function noteInput(
  kind: string,
  action: { name: string; key?: string; text?: string },
  box?: { x: number; y: number; w: number; h: number },
): void {
  if (kind !== 'desktop') return;
  recordEvent({
    type: 'input',
    sub: action.name,
    t: Date.now(),
    ...(box ? { x: Math.round(box.x + box.w / 2), y: Math.round(box.y + box.h / 2) } : {}),
    ...(action.key ? { key: action.key } : {}),
    ...(action.text !== undefined ? { chars: action.text.length } : {}),
  });
}

/** Whether a locked-grammar operand refers to "it" anywhere (a relation's other side). */
function hasIt(q: unknown): boolean {
  if (!q || typeof q !== 'object') return false;
  const o = q as { kind?: string; word?: string };
  if (o.kind === 'it' && o.word !== 'them') return true;
  return Object.values(q).some((v) => (Array.isArray(v) ? v.some(hasIt) : typeof v === 'object' && hasIt(v)));
}

/** The operand with each "it" written as a quoted mark, put back as the earlier element's words. */
function withIt(q: unknown, mark: string): unknown {
  if (!q || typeof q !== 'object') return q;
  if (Array.isArray(q)) return q.map((x) => withIt(x, mark));
  const o = q as { kind?: string; word?: string };
  if (o.kind === 'it' && o.word !== 'them') return { kind: 'value', quote: 'double', text: mark };
  return Object.fromEntries(Object.entries(q).map(([k, v]) => [k, withIt(v, mark)]));
}
