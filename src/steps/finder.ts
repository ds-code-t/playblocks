// Finding an element in the frame, by the one engine: a description is a query over the latest
// snapshot, its matches counted in order, picked by an ordinal, waited for until the step's time,
// revealed as a person would (scrolled to, opened), and found again by the one identity check
// (`identityOf` and `replay`). Both adapters find this way: a driver acting by ref (`ondriver.ts`)
// and a Playwright page (`pagefind.ts`), which acts on the node found through Playwright.
import type { Page } from '@playwright/test';
import type { Driver, Gesture, Hands } from '../driver/index.ts';
import { later, PbError, valueShort } from '../registry/index.ts';
import { atPlace, compares, type Description, getCategory } from '../element-types/index.ts';
import {
  evidence,
  evidenceLine,
  mergeRecords,
  type LookMode,
  type Query,
  query,
  cutName,
  queryOne,
  replay,
  type RevealAction,
  revealText,
  Snapshot,
  type SnapshotFile,
  type SNode,
  type SourceRecord,
  isOfType,
  thingQuery,
  unmarkedRow,
} from '../snapshot/index.ts';
import { formatQuery, type Node, parseQuery } from '../select/index.ts';
import { forUse, hasReference, onlyReference, resolve } from '../template/index.ts';
import { own } from '../own/index.ts';
import { currentSettings, timelineOf } from '../settings/index.ts';
import { recordEvent } from '../records/index.ts';
import type { LastDialog } from '../watch/index.ts';
import { profilesInForce } from './core.ts';
import type { StepAction, Target } from './grammar.ts';
import type { Gave } from './itvalue.ts';
import {
  frameOn,
  eachHeld,
  heldBy,
  HeldNode,
  heldQuery,
  heldTogether,
  identityIn,
  inputsTo,
  labelIn,
  limits,
  noted,
  placesOf,
  type PlaceWords,
  wordsOn,
} from './held.ts';
import { thingsHeld } from './named.ts';
import { byTypeAlone, ledOf, ledTo, saidBy } from './led.ts';
import { type ItPlace, together } from './lists.ts';
import {
  asNode,
  inHeld,
  inMainArea,
  inWholePage,
  looksAnywhere,
  mainAreaOf,
  saysWhere,
  within,
} from './lookin.ts';
import { typeOf } from './naming.ts';
import type { Answers } from './answers.ts';
import { profilesOn } from './packs.ts';
import { hasPicture } from './pagequery.ts';
import { identityFallback } from './profiles.ts';
import { needDefinitions } from './profiles.ts';
import { refuseGap } from './slots.ts';
import { isMany, needsOne, noneWillDo, notSeveral } from './tally.ts';
import { eachOfThem, type Stands, themInLoop } from './them.ts';
import type { LoopNodes, PageNode } from './lexrun.ts';
import { operates } from './still.ts';
import { heldTurns, inTurn } from './turns.ts';

/** What a sentence needs from where it runs: a driver, fresh snapshots, and a way to give input. */
export interface DriverHost {
  driver: Driver;
  kind: 'browser' | 'desktop';
  /** The live session it stands for, whose steps each have a host of their own. */
  session?: object;
  /** The project folder (its definitions, picture operands). */
  cwd: string;
  page?: Page;
  /** The latest snapshot, for refs. */
  last?: Snapshot;
  /** A frame stands until the app changes, so a look reads nothing anew (a test's page). */
  keepsFrames?: true;
  /** The page as it stood at a moment that is over: what is not in it was not there yet, or no more. */
  past?: true;
  /** Take a fresh snapshot (and keep it as the latest). */
  snap(): Promise<Snapshot>;
  /**
   * After a scroll: whether nothing but the scroll changed since the snapshot was taken and the element
   * now shows whole, so the snapshot still stands. Where a host cannot tell, a fresh one is taken.
   */
  scrolledTo?(snap: Snapshot, n: SNode): Promise<boolean>;
  /**
   * Give input, in turn with whatever else gives any there (`withHands`): also the place for the desktop's lock and
   * for shared control. `button` is what it does with the mouse's.
   */
  input<T>(fn: (hands: Hands) => Promise<T>, button?: 'down' | 'up'): Promise<T>;
  /** A phrase changed a setting: what the host itself does by the settings follows. */
  settingChanged?(): Promise<unknown>;
  /** The answers its lines have ready for a page's dialogs. */
  answers?: Answers;
  /** Ends the line where it stands, once it was stopped at a page's dialog: nothing it does counts any more. */
  stopped?(): void;
  /** The page's own last dialog, on a live session. */
  lastDialog?: LastDialog;
  /** A dialog the step's host answered before the sentence ran (it was open already). */
  answeredEarly?: boolean;
}

/** What carries over from one phrase to the next in a sentence (or a pb() call). */
export interface DriverState {
  /** A leading context phrase ("in the X Table, ...") scopes the rest. */
  scope?: Query;
  /** What "it" refers to. */
  prev?: Query;
  /** What the phrase before gave the next one as a value, on a live session (a test's line keeps its own). */
  gave?: Gave;
  /** Where a context places the rest (`under the "Total" Text, …`): a relation each description gets. */
  with?: Description['context'];
  /** What a context leaves out (`not in the "Ads" Section, …`, `not near …`): each a relation no match may have. */
  apart?: Description['context'];
  /** Where the line's contexts were looked for themselves: the place before them. */
  from?: DriverState;
}

/** A query in a message: its text, or the labels of its operands. */
const saidOf = (q: Query): string => (typeof q === 'string' ? q : formatQuery(q));
/** Whether a query has a picture operand (image=, paint~): those are scored on the window's picture. */
const pictured = (q: Query): boolean => {
  if (typeof q === 'string') return hasPicture(q);
  if (q.op === 'operand') return q.thing === undefined && hasPicture(q.src);
  if (q.op === 'not') return pictured(q.arg);
  if (q.op === 'within') return pictured(q.scope) || pictured(q.inner);
  return q.args.some(pictured);
};
/**
 * The pick of a query whose ordinal is kept apart from it (the 2nd of the matches, in reading
 * order), and the groups checks found (`it` holds a query for them, and a phrase on `them` visits
 * each): kept with the query, so what a phrase found is the same for the phrase after it.
 */
const picks = new WeakMap<object, number>();
const groups = new WeakSet<object>();
const pickOf = (q: Query): number | undefined => (typeof q === 'object' ? picks.get(q) : undefined);
/** The matches a query names: all of them, or the one at its place. */
export const picked = (q: Query, all: SNode[]): SNode[] => {
  const o = pickOf(q);
  if (o === undefined) return all;
  const n = atPlace(all, o);
  return n ? [n] : [];
};

/** The queries of things nothing says where to look for: a frame is asked each in its Main Area, when one shows. */
const unplaced = new WeakSet<object>();
/** The place each query was made in, for a place to know that something was found in it. */
const madeIn = new WeakMap<object, DriverState>();
/** The thing each query names, its references filled. */
const thingIn = new WeakMap<object, Description>();
/** Elements a query found: what it said goes with each, to tell it from the next of its kind. */
function wasLedTo(snap: Snapshot, q: Query, nodes: readonly SNode[]): void {
  const d = typeof q === 'object' ? thingIn.get(q) : undefined;
  // What an element held was found by goes with it already.
  if (!d || d.held) return;
  const at = madeIn.get(q as object);
  const places = () => placesOf({ scope: at?.scope }).flatMap((p) => (p.tells ? p.in(snap) : []));
  for (const n of nodes) ledTo(n, () => saidBy(snap, n, d, places()));
}
/** What a query names was found: the places it was looked for in are those very elements once the phrase is over. */
function wasFound(q: Query): void {
  const at = typeof q === 'object' ? madeIn.get(q) : undefined;
  if (at) for (const place of placesOf(at)) place.use();
}
/** The queries whose Main Area the deep log told. */
const told = new WeakSet<object>();

/** A query as a frame is asked it: in the Main Area there, where nothing says where to look (so with the place a phrase looks in). */
function asked(snap: Snapshot, q: Query): Query {
  if (typeof q === 'object' && q.op === 'within') {
    const scope = asked(snap, q.scope);
    return scope === q.scope ? q : { ...q, scope: asNode(scope) };
  }
  if (typeof q === 'object' && (q.op === 'and' || q.op === 'or') && !unplaced.has(q)) {
    const args = q.args.map((x) => asNode(asked(snap, x)));
    return args.some((x, i) => x !== q.args[i]) ? { ...q, args } : q;
  }
  const main = typeof q === 'object' && unplaced.has(q) ? mainAreaOf(snap) : undefined;
  if (!main) return q;
  if (!told.has(q as object) && timelineOf(currentSettings()).logDepth !== 'normal')
    recordEvent({ type: 'deep', kind: 'find', msg: `in the Main Area (${main.tag})` });
  told.add(q as object);
  return inMainArea(snap, main, q);
}

/** Where a thing that names no place is looked for, when that is the Main Area, and whether it stands outside it. */
function lookedIn(snap: Snapshot, q: Query, mode: LookMode): { place: string; outside?: string } | undefined {
  const main = typeof q === 'object' && unplaced.has(q) ? mainAreaOf(snap) : undefined;
  if (!main) return undefined;
  const place = `in the Main Area (${main.ref}, ${main.tag})`;
  if (!query(snap, q, { mode }).length) return { place };
  const from = getCategory('Main Area') ? undefined : profilesOn(snap).mainArea?.from;
  const gives = from
    ? ` (the built-in profile ${from} gives this page one; builtInProfiles: { ${from}: 'off' } takes it away)`
    : '';
  return {
    place,
    outside: `this may be because it stands outside the Main Area, where a step looks when nothing says where to look${gives}; \`… in the Default Context\` looks on the whole page`,
  };
}

/** Nothing found in the Main Area: the failure says that is where the step looked, and what stands outside it. */
function notInMain(snap: Snapshot, q: Query, mode: LookMode, e: unknown): unknown {
  if (!(e instanceof PbError) || e.code !== 'E_NOT_FOUND') return e;
  const at = lookedIn(snap, q, mode);
  return new PbError('E_NOT_FOUND', `nothing matches ${saidOf(q)}${at ? ` ${at.place}` : ''}`, {
    possibleCause: at?.outside ?? e.possibleCause,
    candidates: e.candidates,
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every node a query with a picture operand (image=, paint~) matches, scored on the window's picture. */
async function pictureMatches(h: DriverHost, snap: Snapshot, q: Query, mode: LookMode): Promise<SNode[]> {
  const { decodePng, select } = await later(() => import('../select/index.ts'));
  const { snapshotBackend } = await later(() => import('../snapshot/index.ts'));
  // Of a page as it stood there is no picture: an XPath 3 needs none, and what does need one says so.
  const shot = h.past ? undefined : decodePng(await h.driver.screenshot({ measured: true }));
  return select(snapshotBackend(snap, { mode, screenshot: shot, cwd: h.cwd }), q).nodes;
}

/** A Tab by its name, as a person picks it in an app. */
export const tabNamed = (name: string): Query =>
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
  if (t.selector && !hasPicture(pic!)) {
    // A named selector (`the @kitchen.viewButton`): its query, with what the description adds (a
    // context, a state) as a description of any element.
    const rest: Description = {
      ...t,
      selector: undefined,
      category: undefined,
      ordinal: undefined,
      every: false,
    };
    const plain = !rest.context.length && !rest.states.length && rest.text === undefined;
    const named = parseQuery(pic!);
    const q: Query = plain ? named : { op: 'and', args: [named, thingQuery(rest)] };
    return { q, ordinal: t.every ? undefined : t.ordinal };
  }
  if (pic && hasPicture(pic)) {
    const rest =
      fromType && t.text !== undefined
        ? thingQuery({ ...t, category: undefined, ordinal: undefined, every: false })
        : undefined;
    const drawn = parseQuery(pic);
    const q: Query = rest ? { op: 'and', args: [rest, drawn] } : drawn;
    return { q, ordinal: t.every ? undefined : t.ordinal };
  }
  // On a desktop the ordinal counts the drawn boxes in reading order, so it is kept apart
  // and picked from every match; on a page the query's own order stays.
  const all = { ...t, every: false, plural: isMany(t) };
  if (readingOrder && t.ordinal !== undefined && !t.every)
    return { q: thingQuery({ ...all, ordinal: undefined }), ordinal: t.ordinal };
  return { q: thingQuery(all) };
}

/**
 * On a desktop, matches are counted in reading order of their drawn boxes (rows from the top, each
 * left to right), never in the order of the app's tree, which follows how the program added its
 * controls. A page keeps its own order.
 */
function inReadingOrder(h: Pick<DriverHost, 'kind'>, snap: Snapshot, nodes: SNode[]): SNode[] {
  return h.kind === 'desktop' && nodes.length > 1 ? snap.readingOrder(nodes) : nodes;
}

/**
 * Whether a place's words are its name, or its type alone: what answers to them later is that place still. An
 * order, a state and what a place holds may say another one once a phrase has changed the page.
 */
const lasts = (t: Target): boolean => {
  if ('it' in t) return false;
  const d = t as Description;
  if (d.held) return true;
  const named = d.text === undefined || d.exact;
  const more = d.ordinal ?? d.group ?? d.item ?? d.selector ?? d.quantity;
  return (
    named &&
    more === undefined &&
    !d.states.length &&
    !isMany(d) &&
    d.context.every((c) => c.rel === 'in' && lasts(c.target))
  );
};

/** The words a place was found by: none of an element held, nor where a picture is part of them, which is scored on the screen of the moment. */
function placeWords(q: Query, t: Target, kind: DriverHost['kind'], mode: LookMode): PlaceWords | undefined {
  if ('it' in t || (t as Description).held || pictured(q)) return undefined;
  return {
    said: saidOf(q),
    last: lasts(t),
    bare: byTypeAlone(t as Description),
    find(snap) {
      const all = query(snap, asked(snap, q), { mode }).map((m) => snap.node(m.ref));
      const hits = picked(q, inReadingOrder({ kind }, snap, all));
      wasLedTo(snap, q, hits);
      return hits.length === 1 ? hits[0] : undefined;
    },
  };
}

/** The ordinal's pick among matches already in order. */
function pickOrdinal(all: SNode[], ordinal: number, target: Query): SNode {
  const n = atPlace(all, ordinal);
  if (n) return n;
  const place = ordinal < 0 ? `${-ordinal} from last` : ordinal;
  throw new PbError(
    'E_NOT_FOUND',
    `nothing matches ${saidOf(target)} (number ${ordinal === -1 ? 'last' : place} of ${all.length})`,
  );
}

export async function locateOn(
  h: DriverHost,
  target: Query,
  mode: LookMode,
  ordinal?: number,
): Promise<{ snap: Snapshot; node: SNode }> {
  const isRef = typeof target === 'string' && /^(w\d+)?(f\d+)*n\d+$/.test(target);
  needDefinitions(h.cwd);
  const snap = isRef && h.last ? h.last : frameOn(h, await h.snap());
  const placed = asked(snap, target);
  if (isRef && !snap.byRef.has(target as string))
    throw new PbError('E_STALE_REF', `no element ${target} in the latest snapshot`, {
      possibleCause: 'the ref may be from an earlier snapshot (snap gives current refs)',
    });
  if (!isRef && pictured(target)) {
    // Picture operands score crops of the screenshot (the viewport, or the app's window).
    const all = inReadingOrder(h, snap, await pictureMatches(h, snap, placed, mode));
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
  if (!isRef && ordinal !== undefined) {
    // Every match, in order (on a desktop the reading order of the drawn boxes), then the ordinal's pick.
    const all = inReadingOrder(
      h,
      snap,
      query(snap, placed, { mode }).map((x) => snap.node(x.ref)),
    );
    if (all.length) return { snap, node: pickOrdinal(all, ordinal, target) };
  }
  try {
    const match = queryOne(snap, placed, { mode });
    return { snap, node: snap.node(match.ref) };
  } catch (e) {
    if (placed !== target) throw notInMain(snap, target, mode, e);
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
  mode: LookMode,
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
  const { decodePng, spread } = await later(() => import('../select/index.ts'));
  const s = spread(decodePng(await h.driver.screenshot({ measured: true })));
  return s < 2
    ? "the window's picture is one flat colour too: nothing is drawn (a locked or minimized desktop?)"
    : "the window's picture shows content the tree does not: text from the picture needs the OCR plugin";
}

/** Something that a step may not close came over an element as it was brought into view: it is waited for, as one that was there before. */
class CameOver extends Error {}

/**
 * Perform reveal actions, re-snapshot, and find the same element again. Revealing can uncover
 * new steps (expanding a section can push content below the fold), so this repeats a few times.
 */
export async function revealOn(
  h: DriverHost,
  snap: Snapshot,
  node: SNode,
  allow?: Partial<Record<RevealAction['action'], boolean>>,
  query?: (snap: Snapshot) => Promise<SNode[] | undefined>,
  opened?: (said: string) => void,
): Promise<{ snap: Snapshot; node: SNode; did: string }> {
  const did: string[] = [];
  let cur = { snap, node };
  const shows = () => cur.node.level === 'visible' || !cur.node.reveal;
  /** The same element in a look of now. */
  const lookAgain = async () => {
    const at = cur;
    const id = own('find', () => identityIn(at.snap, at.node, h.driver.liveOf?.(), ledOf(at.node)?.()));
    const fresh = frameOn(h, await h.snap());
    const again = (asWritten?: SNode[]) =>
      own('find', () => replay(fresh, id, { ...limits(), liveOf: h.driver.liveOf?.(), query: asWritten }));
    let found: ReturnType<typeof replay>;
    try {
      found = again();
    } catch (e) {
      // The chain's last link, looked up only when nothing before it says which one it is.
      const asWritten = await query?.(fresh);
      if (!asWritten) throw e;
      found = again(asWritten);
    }
    cur = { snap: fresh, node: fresh.node(noted(found).ref) };
    ledTo(cur.node, () => id);
  };
  /** What a step may do on its own (setting "reveal"): a reveal that is off is the test's to say. */
  const mayDo = () => {
    const steps = cur.node.reveal!;
    const off = allow ? steps.filter((s) => allow[s.action] === false) : [];
    if (!off.length) return steps;
    if (cur.snap !== snap && coverOn(cur, 0, allow)) throw new CameOver();
    const say = off.map((s) => revealWords(cur.snap, s)).join(', then ');
    const allowLine = `reveal: { ${[...new Set(off.map((s) => `${s.action}: true`))].join(', ')} } would let steps do it on their own`;
    throw new PbError(
      'E_STATE',
      `${describeNode(cur.snap, cur.node)} is not visible: a person would first ${say}`,
      {
        // Hover-only content is not displayed until hovered: "appears on hover".
        possibleCause: off.some((s) => s.action === 'hover')
          ? `appears on hover: it may show only while the mouse is over it, and the test may not ${say} first (${allowLine})`
          : `the test may not ${say} first, and the setting reveal keeps steps from doing it on their own (${allowLine})`,
      },
    );
  };
  const bringUp = async (steps: RevealAction[]) => {
    // Each time a step opens something by itself, the run log says so; a
    // failure below says what it tried ("still not visible after: ...").
    const opens = steps.filter((x) => x.action !== 'scroll');
    if (opens.length) {
      const said = opens.map((x) => revealWords(cur.snap, x)).join(', then ');
      recordEvent({
        type: 'log',
        level: 'warn',
        msg: `opened by itself (reveal: ${[...new Set(opens.map((x) => x.action))].join(', ')} on): ${said}`,
      });
      opened?.(said);
    }
    await h.driver.reveal(steps);
    did.push(revealText(steps));
  };
  for (let round = 0; round < 4; round++) {
    if (shows()) return { ...cur, did: did.join(', ') };
    mayDo();
    // How far to scroll, the scroll and the look after it are one input: a line beside this one scrolls the page too.
    const stands = await h.input(async (hands) => {
      const now = async () => {
        if (hands.waited) await lookAgain();
        return shows() ? [] : mayDo();
      };
      const steps = await now().catch((e) => {
        hands.none();
        throw e;
      });
      const scrolls = steps.every((s) => s.action === 'scroll');
      // Nothing goes on from a scroll: what comes over the thing meanwhile is waited for with the hands free.
      if (scrolls) hands.none();
      if (!steps.length) return;
      await bringUp(steps);
      if (scrolls && (await h.scrolledTo?.(cur.snap, cur.node))) return true;
      await lookAgain();
    });
    if (stands) return { ...cur, did: did.join(', ') };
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
function describeNode(snap: Snapshot, n: SNode): string {
  const kind = typeOf(snap, n) ?? (n.role ? n.role[0].toUpperCase() + n.role.slice(1) : n.tag);
  return n.name ? `the "${n.name}" ${kind}` : `${n.ref} (${kind}${quoted(wordsOn(n))})`;
}

const quoted = (words: string): string => (words ? ` "${words}"` : '');

/** What covers an element, as a message says it: n4 (div "We use cookies"), or its own drawing. */
export function coverSaid(snap: Snapshot, ref: string, of?: SNode): string {
  if (ref === of?.ref) return 'what its own style draws over its words';
  const c = snap.byRef.get(ref);
  return c ? `${ref} (${c.tag}${quoted(wordsOn(c))})` : ref;
}

/** Where a click on an element goes, where a person sees the element and the click is not its own. */
export function takerSaid(snap: Snapshot, n: SNode): string | undefined {
  if (n.level !== 'visible' || !n.taker) return undefined;
  return snap.byRef.get(n.taker)?.el.contains(n.el)
    ? `seen, but a click on it goes to ${coverSaid(snap, n.taker)}, which holds it: its style lets a click through, or a clear sheet lies over it`
    : `seen, but a click on it lands on ${coverSaid(snap, n.taker)}, which lies clear over it: a person would click that, or wait for it to go`;
}

/** One reveal step as a person would say it: click the "More" Button, hover over the "Menu" Button. */
export function revealWords(snap: Snapshot, s: RevealAction): string {
  const t = snap.byRef.get(s.target);
  const what = t ? describeNode(snap, t) : s.target;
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
export const usesEnabled = (g: Gesture): boolean =>
  !('focus' in g || 'scroll' in g || ('pointer' in g && g.pointer === 'move'));

/**
 * Whether something clear lies over a node, or over what the page draws for it, that a press there lands on: a
 * dialog's backdrop that dims nothing. What holds the node is none: the press may be the node's all the same.
 */
function underClear(snap: Snapshot, n: SNode): boolean {
  const drawn = n.press === undefined ? undefined : snap.byRef.get(n.press);
  return [n, drawn].some((x) => {
    const taker = x?.taker === undefined ? undefined : snap.byRef.get(x.taker)?.el;
    return !!taker && !taker.contains(x!.el) && !(drawn && drawn.el.contains(taker));
  });
}

/** Whether a press gets to a node as it stands, or would once the wheel brings it into view, where `scrolls`. */
export function inReach({ snap, node: n }: { snap: Snapshot; node: SNode }, scrolls: boolean): boolean {
  if (n.level === 'visible') return !underClear(snap, n);
  return scrolls && !!n.reveal?.length && n.reveal.every((r) => r.action === 'scroll');
}

/** Why one that stayed disabled took no input, as the line calls it. */
export const switchedOff = (said: string): PbError =>
  new PbError('E_STATE', `${said} is disabled`, {
    possibleCause:
      'this may be because a dialog in front of it needs an answer first (accept or dismiss the Dialog), or because the page enables it only once something else is done',
  });

/**
 * What covers a node, when all that stands between a person and it is a cover a step may not close, or
 * one nobody can: what its own style draws over its words.
 */
function coveredBy(n: SNode, allow: Partial<Record<RevealAction['action'], boolean>>): string | undefined {
  const steps = n.level === 'visible' ? [] : (n.reveal ?? []);
  const cover = steps.find((x) => x.action === 'dismiss')?.target;
  if (!cover || (allow.dismiss !== false && cover !== n.ref)) return undefined;
  return steps.every((x) => x.action === 'dismiss' || x.action === 'scroll') ? cover : undefined;
}

/**
 * Why a node takes nothing, where something a step may not close is still over it once it was waited for that long
 * (ms); `what`, as the line calls it.
 */
export function coverOn(
  at: { snap: Snapshot; node: SNode },
  timeout: number,
  allow: Parameters<typeof coveredBy>[1] = currentSettings().reveal,
  what = () => labelIn(at),
): PbError | undefined {
  const { snap, node: n } = at;
  const cover = coveredBy(n, allow);
  if (!cover) return undefined;
  return new PbError(
    'E_TIMEOUT',
    `timed out after ${timeout} ms: ${what()}. The composite: ${n.ref} (${n.role}${n.name ? ` "${n.name}"` : ''}) is covered by ${coverSaid(snap, cover, n)}: a person would wait for it to go${cover === n.ref ? '' : ', or close it first'}`,
    {
      possibleCause:
        cover === n.ref
          ? 'the page may still be at work on it, or its style always hides its words'
          : 'what covers it may not go away by itself; the setting reveal keeps steps from closing it on their own (reveal: { dismiss: true } would let steps do it on their own)',
    },
  );
}

/** The place a query was looked for in, as a message says that it is on the page no more; undefined while it is there. */
function placeGone(snap: Snapshot, q: Query): string | undefined {
  const at = typeof q === 'object' ? madeIn.get(q) : undefined;
  if (!at) return undefined;
  const isGone = (x: HeldNode) => !x.in(snap).length;
  const areas = placesOf({ scope: at.scope });
  if (areas.length && areas.every(isGone))
    return `${saidOf(heldQuery(areas[0]!))}, where it is looked for, was removed`;
  const by = placesOf({ with: at.with }).find(isGone);
  return by && `${saidOf(heldQuery(by))}, which says where it is looked for, was removed`;
}

/** Why a query of an element held finds nothing: it, or the place it is looked for in, is on the page no more. */
function goneFrom(snap: Snapshot | undefined, q: Query): PbError | undefined {
  if (!snap || typeof q !== 'object') return undefined;
  const anew =
    'wrote another in its place, or drew it again with nothing that tells it from others (no id, no row key, no words of its own); a step that names it again finds it fresh';
  if (heldBy(q) && !heldBy(q)!.in(snap).length)
    return new PbError('E_STALE_REF', `${saidOf(q)} was removed`, {
      possibleCause: `this may be because the page removed it, or ${anew}`,
    });
  const place = placeGone(snap, q);
  return place === undefined
    ? undefined
    : new PbError('E_NOT_FOUND', `nothing matches ${saidOf(q)}`, {
        possibleCause: `this may be because ${place}, or the page ${anew}`,
      });
}

/** How a finder runs: the mode, the step's time and the place it finds in (what a context scoped, what `it` is). */
export interface FinderOptions {
  mode: LookMode;
  /** ms a description waits to match. */
  timeout: number;
  /** The place the phrase in progress finds in; it sets `prev` as it finds. */
  state(): DriverState;
  /** What a step may do on its own to bring an element into view: the setting `reveal`, unless the caller says. */
  reveal?(): Partial<Record<RevealAction['action'], boolean>>;
  /** Told each time a step opens something by itself to reach its element, in a person's words. */
  opened?(said: string): void;
  /** A description's words with their references filled, when the step runs (lazily, as a value is). */
  fill?(text: string): string;
  /** Told at each look as a person of what it looked for, and whether a look that falls back finds it. */
  unseen?(what: string, is: boolean): void;
}

/**
 * The words a reference puts in a thing's name. An empty text is in every name, and a list or a map is
 * none, so what holds one names nothing: whether that is there cannot be asked.
 */
function wordsFilled(d: Description, fill: (text: string) => string): string {
  const text = fill(d.text!);
  refuseGap();
  const type = d.category ?? 'thing';
  const ref = onlyReference(d.text!);
  const holds = ref === undefined || d.category ? undefined : forUse(resolve(d.text!));
  const none = (what: string, why: string) =>
    new PbError('E_INPUT', `${d.text} holds ${what}, which names no ${type} on the page`, {
      possibleCause: `this may be because ${why}`,
    });
  if (ref !== undefined && !d.category && thingsHeld({ kind: 'value', quote: 'template', text: ref }))
    throw new PbError('E_INPUT', `${d.text} holds several things, and one is meant here`, {
      possibleCause: `this may be because one of them says it ({{${ref}[0]}}), or each does in turn (for all of ${d.text} as "one", …)`,
    });
  if ((typeof holds === 'object' && holds) || typeof holds === 'boolean')
    throw none(
      `a value (${valueShort(holds)})`,
      'a thing is meant: a line that saves one (save the "…" Row as "row") keeps it under its name',
    );
  if (!text.trim())
    throw none('an empty text', 'nothing was read into it, or what it was read from is empty');
  return text;
}

/**
 * A description as the line means it now, with those of the things it is placed by: every reference in its
 * words filled, and what a comparing word that names no adverb goes by, as a check does.
 */
export function asMeantNow(d: Description, fill: (text: string) => string): Description {
  const text = d.text !== undefined && hasReference(d.text) ? wordsFilled(d, fill) : d.text;
  const context = d.context.map((c) => ({ ...c, target: asMeantNow(c.target, fill) }));
  const adverb = d.adverb ?? currentSettings().comparison;
  const how = compares(d) ? { ...(adverb ? { adverb } : {}), profiles: profilesInForce() } : {};
  return { ...d, ...(text !== undefined ? { text } : {}), ...how, context };
}

/** What a finder gives each adapter: the elements a step names, found in the frame. */
export interface Finder {
  /** A step's thing as a query, in what a context scoped (`it` is what the step before found). */
  words(t: Target): Query;
  /** The query a phrase's thing names, kept as `it` for the phrase after. */
  desc(a: StepAction, t?: Target): Query;
  /** Every node a query matches, in order (picture operands scored on the window's picture). */
  matchAll(snap: Snapshot, q: Query, m?: LookMode): Promise<SNode[]>;
  /** The one element a query names, waited for and revealed. */
  target(q: Query): Promise<SNode>;
  /**
   * The one element a place names (`in the 2nd Row, …`), in the latest frame: waited for, never revealed or
   * waited out from under a cover. It is held for the phrases that look in it.
   */
  place(t: Target): Promise<{ place: HeldNode; node: SNode }>;
  /** What `it` is now, in the frame it is in; undefined when nothing is, or it is gone. */
  it(): Promise<{ snap: Snapshot; node: SNode } | undefined>;
  /** Every element `it` or `them` holds now: the group a check found, or the one element. */
  held(): Promise<{ snap: Snapshot; node: SNode }[]>;
  /** What a loop over `them` goes through: each of what `it` is, waited for as a phrase on them waits. */
  theirs(): Promise<LoopNodes>;
  /** The element a thing names, or each one of a set (each found again by its identity before its turn). */
  each(a: StepAction, thing: Target, visit: (n: SNode) => Promise<unknown>): Promise<void>;
  /** The element a phrase that gives a name acted on, the last of a set, in the frame it was found in. */
  acted(a: StepAction): { snap: Snapshot; node: SNode } | undefined;
  /** What a check found, as `it` and `them` for the phrase after: one element, a group, or none. */
  them(nodes: SNode[]): void;
  /** How many of those `it` stands for the last look, which gave these, did not give. */
  gone(nodes: SNode[]): number;
  /** Of how many in the last look one of those it did not give could be any, where nothing tells which. */
  mayBe(nodes: SNode[]): number;
  /** How many elements a thing names now. */
  count(a: StepAction, thing: Target): Promise<number>;
  /** The elements a thing names now, without waiting or revealing. */
  now(a: StepAction, thing: Target, m?: LookMode): Promise<SNode[]>;
  /** Why a thing not found may stand somewhere else: it names no place, so it is looked for in the Main Area. */
  elsewhere(thing: Target): Promise<string | undefined>;
  /** The same element in a fresh frame, and that frame; undefined when it is gone. */
  again(n: SNode): Promise<{ snap: Snapshot; node: SNode } | undefined>;
  /** The element in the frame it was found in: how it stood when a look gave it. */
  there(n: SNode): { snap: Snapshot; node: SNode } | undefined;
  /** The same element found anew and brought into view: the page drew it again since it was found. */
  same(n: SNode): Promise<SNode>;
  /**
   * What the phrase that found an element names now, for one the page drew away before it was given anything, with
   * nothing that tells it from others: as if the phrase began now. Undefined of `it`, of one kept, of one of a set,
   * and where the words name none or several.
   */
  named(n: SNode): Promise<{ snap: Snapshot; node: SNode } | undefined>;
  /** Whether an element is one of these types (the first that it is). */
  isA(n: SNode, types: readonly string[]): Promise<string | undefined>;
  /** The first element inside one that a query names. */
  inside(n: SNode, q: string): Promise<SNode | undefined>;
  /** The element as it is when it may take a gesture: a disabled one is waited for until it is enabled. */
  ready(n: SNode, g: Gesture): Promise<SNode>;
  /** The element in a fresh frame, where it would take a gesture as it stands there; undefined where it would not. */
  takes(n: SNode, g: Gesture): Promise<SNode | undefined>;
  /** The context's element, if any. */
  root(): Promise<SNode | undefined>;
}

/** `it` where a finder finds: a query of what is held there. */
export const itIn = (h: Pick<DriverHost, 'last'>, state: () => DriverState): ItPlace<Query> => ({
  it: () => state().prev,
  among(q) {
    for (const held of eachHeld(q)) held.letGo(h.last);
  },
  itIs(all) {
    const held = all.flatMap(eachHeld);
    const q = held.length > 1 ? heldTogether(held) : all.at(-1);
    if (held.length > 1) groups.add(q as object);
    state().prev = q;
  },
  asNow() {
    const { prev } = state();
    return () => {
      state().prev = prev;
    };
  },
});

/** What the phrases that give a name acted on last, each by the name it gives. */
const actedOn = new WeakMap<object, { snap: Snapshot; node: SNode }>();

/** `it` or `them` where no phrase before found anything: refused in a check too, which would hold over nothing. */
export const noIt = (): PbError =>
  new PbError('E_INPUT', '"it" has nothing to refer to', {
    possibleCause:
      'this may be because "it" is the thing an earlier phrase of the same line was on, or the one the steps are nested under; a thing kept by a name reaches further (save the "Save" Button as "save", then in a later line click {{save}})',
  });

/** The one way an element is found in the frame, for any host. */
export function finder(h: DriverHost, o: FinderOptions): Finder {
  const { mode, timeout } = o;
  const words = (t: Target): Query => {
    const at = o.state();
    if ('it' in t) {
      if (!at.prev) throw noIt();
      return at.prev;
    }
    // An element held is itself wherever it is, and one says where to look in place of a context.
    const d0 = t as Description;
    const st: DriverState =
      looksAnywhere(d0) || inWholePage(d0) || d0.held ? {} : inHeld(d0) ? { ...at, scope: undefined } : at;
    // The description itself, its references filled, placed where a context put it, in what a
    // context scoped; the snapshot query reads it. What a context left out is no match.
    const t1 = o.fill ? asMeantNow(t as Description, o.fill) : t;
    const placed = st.with?.length ? { ...t1, context: [...t1.context, ...st.with] } : t1;
    // Counted among what is left once a context has left something out (`not in the 1st Row, …`).
    const { q: d, ordinal } = targetQuery(placed, h.kind === 'desktop' || !!st.apart?.length);
    const inScope = st.scope ? within(st.scope, d) : d;
    const out = (st.apart ?? []).map(
      (c): Node => ({
        op: 'not',
        arg: thingQuery({ ...t1, ordinal: undefined, every: false, context: [...t1.context, c] }),
      }),
    );
    const q: Query = out.length ? { op: 'and', args: [asNode(inScope), ...out] } : inScope;
    if (typeof q === 'object') {
      thingIn.set(q, placed);
      if (ordinal !== undefined) picks.set(q, ordinal);
      if (!st.scope && !saysWhere(t as Description)) unplaced.add(q);
      if (st.scope || st.with?.length || st.apart?.length) madeIn.set(q, { ...st });
    }
    return q;
  };
  const look = async () => frameOn(h, await h.snap());
  const matchAll = (snap: Snapshot, q: Query, m: LookMode = mode): Promise<SNode[]> =>
    own('find', async () => {
      const placed = asked(frameOn(h, snap), q);
      const nodes = pictured(q)
        ? await pictureMatches(h, snap, placed, m)
        : query(snap, placed, { mode: m }).map((x) => snap.node(x.ref));
      if (m === 'human')
        o.unseen?.(
          saidOf(q),
          !nodes.length && !pictured(q) && !!query(snap, placed, { mode: 'fallback' }).length,
        );
      if (nodes.length) wasFound(q);
      else {
        // Of a name an outline cut, nothing is there or not there: the page has the whole one.
        const cut = cutName(snap, q, true);
        if (cut) throw new PbError('E_INPUT', `${saidOf(q)} says a name cut short`, { possibleCause: cut });
        // Nor of a row on a page that draws its rows with no markup for one.
        const { said, ...why } = unmarkedRow(snap, placed, m) ?? {};
        if (said) throw new PbError('E_AMBIGUOUS', said, why);
      }
      wasLedTo(snap, q, nodes);
      return inReadingOrder(h, snap, nodes);
    });
  const desc = (a: StepAction, t = a.target): Query => {
    const st = o.state();
    if (!t) throw new PbError('E_INPUT', `"${a.word}" needs an element`);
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
        const found = await own('find', () => locateOn(h, q, mode, pickOf(q)));
        wasLedTo(found.snap, q, [found.node]);
        return found;
      } catch (e) {
        // A slow snapshot must not end the wait while time remains (the step looks until its timeout).
        if ((e as PbError).code !== 'E_NOT_FOUND' || isRef) throw e;
        if (Date.now() >= end) {
          if (o.unseen && h.last) await matchAll(h.last, q);
          throw goneFrom(h.last, q) ?? e;
        }
        await sleep(Math.min(250, end - Date.now()));
      }
    }
  };
  const target = async (q: Query) => {
    const end = Date.now() + timeout;
    for (;;) {
      const loc = await findWaiting(q);
      wasFound(q);
      // The step's query as written is the identity check's last link after a reveal, only where it
      // named one thing and found exactly one: a pick by position is never run again.
      let once: boolean | undefined;
      const asWritten = async (s: Snapshot): Promise<SNode[] | undefined> => {
        once ??= pickOf(q) === undefined && (await matchAll(loc.snap, q, mode)).length === 1;
        return once ? matchAll(s, q, 'full') : undefined;
      };
      const allow = o.reveal?.() ?? currentSettings().reveal;
      // Covered by something a step may not close on its own: a cover often goes by itself, so it
      // is waited for until the step's time, then said.
      const covered = coverOn(loc, timeout, allow, () => saidOf(q));
      if (!covered)
        try {
          return (await revealOn(h, loc.snap, loc.node, allow, asWritten, o.opened)).node;
        } catch (e) {
          if (!(e instanceof CameOver)) throw e;
        }
      if (covered && Date.now() >= end) throw covered;
      await sleep(Math.min(200, end - Date.now()));
    }
  };
  /**
   * Each element given to a phrase: held, to find it again, the frame it was found in, and what it was found
   * by (its description and place among the matches).
   */
  const foundBy = new WeakMap<SNode, { held: HeldNode; snap: Snapshot; q: Query; i: number }>();
  /** What the phrase now on an element names it by, where it names one and no element held. */
  const namedNow = new WeakMap<SNode, Query>();
  /** The place of the one a query names among its matches, as `at` counts: the last is -1. */
  const placeOf = (q: Query): number => {
    const pick = pickOf(q) ?? 1;
    return pick < 0 ? pick : pick - 1;
  };
  const holdOn = (n: SNode, q: Query, i: number): HeldNode => {
    const held = new HeldNode(h, h.last!, n);
    foundBy.set(n, { held, snap: h.last!, q, i });
    return held;
  };
  const them = (nodes: SNode[]) => {
    const held = nodes.map((n) => heldQuery(foundBy.get(n)?.held ?? new HeldNode(h, h.last!, n)));
    o.state().prev = held[0];
    if (held[1]) itIn(h, o.state).itIs(held);
  };
  const notIn = (nodes: SNode[]) =>
    eachHeld(o.state().prev).filter((x) => !x.in(h.last!).some((n) => nodes.includes(n)));
  const gone = (nodes: SNode[]): number => notIn(nodes).length;
  /** Why one of several takes nothing from a phrase that works it, while something is over it. */
  const covered = (a: StepAction, at: PageNode): PbError | undefined =>
    mode === 'human' && operates(a.word) ? coverOn(at, timeout, o.reveal?.()) : undefined;
  /** Several held, as a phrase (`a`) or a loop on them looks at them. */
  const looksAt = (q: Query, a?: StepAction) => {
    let snap: Snapshot | undefined;
    let shows = new Set<SNode>();
    let given = 0;
    return {
      timeout,
      async look(again: boolean) {
        // What a phrase only reads is told from one frame: nothing was done, and nothing looked at, since it.
        if (!again && !h.keepsFrames && a?.word !== 'in' && h.last === snap && inputsTo(h) === given) return;
        snap = await look();
        given = inputsTo(h);
        shows = new Set(await matchAll(snap, q));
      },
      async stands(x: HeldNode): Promise<Stands<PageNode & { x: HeldNode }>> {
        const node = x.in(snap!)[0];
        if (!node || !shows.has(node)) return node || x.hides(snap!) ? 'hidden' : 'gone';
        const at = { snap: snap!, node, x };
        return { at, key: node, covered: a && covered(a, at) };
      },
      mayBe: async (x: HeldNode) => x.mayBe(snap!),
    };
  };
  /** `them`: each of several held that is there, by its identity; after it `it` is those it was on. */
  const eachHeldNow = async (a: StepAction, q: Query, visit: (n: SNode) => Promise<unknown>) => {
    const all = eachHeld(q);
    const on = await eachOfThem(a, all, looksAt(q, a), ({ x, snap, node }) => {
      foundBy.set(node, { held: x, snap, q: heldQuery(x), i: 0 });
      if (a.nameAs) actedOn.set(a.nameAs, { snap, node });
      return visit(node);
    });
    if (on.length === all.length) o.state().prev = q;
    else itIn(h, o.state).itIs(on.map(heldQuery));
  };
  const each = async (a: StepAction, thing: Target, visit: (n: SNode) => Promise<unknown>) => {
    const q = desc(a, thing);
    if ('it' in thing && typeof q === 'object' && groups.has(q)) return eachHeldNow(a, q, visit);
    const st = o.state();
    const seen = (n: SNode, i = placeOf(q)) => {
      const held = foundBy.get(n)?.held ?? holdOn(n, q, i);
      // `it` for the phrase after is this very element, wherever the page takes it: never what its words name then.
      st.prev = heldQuery(held);
      if (a.nameAs) actedOn.set(a.nameAs, { snap: h.last!, node: n });
      return visit(n);
    };
    const any = !('it' in thing) && thing.quantity === 'any';
    if (!('it' in thing) && (thing.every || any)) {
      // The set is picked once; each element is found again by its identity before its turn, so a
      // page that redraws as it goes acts on each original element once. `any` acts on each one
      // there is, or the one at its place, and on none without failing.
      const set = async () => {
        const snap = await look();
        const all = await matchAll(snap, q);
        return { first: snap, all, nodes: picked(q, all) };
      };
      let { first, all, nodes } = await set();
      const waits = !any && needsOne();
      for (const end = Date.now() + timeout; !nodes.length && waits && Date.now() < end; ) {
        await sleep(Math.min(250, end - Date.now()));
        ({ first, all, nodes } = await set());
      }
      if (!nodes.length && any) return;
      if (!nodes.length) {
        const gone = goneFrom(first, q);
        if (!gone && noneWillDo(`every ${saidOf(q)}`)) return;
        throw (
          gone ??
          new PbError('E_NOT_FOUND', `nothing matches ${saidOf(q)}`, {
            possibleCause: `none may have appeared within ${timeout} ms (snap shows what is there)`,
          })
        );
      }
      const places = new Map(all.map((n, i) => [n, i]));
      const held = nodes.map((n) => holdOn(n, q, places.get(n)!));
      const named = async () => {
        const snap = h.last!;
        return (await matchAll(snap, q)).map((node) => ({ snap, node }));
      };
      const turns = heldTurns(h, held, timeout, named);
      const given = inputsTo(h);
      const done = together(itIn(h, o.state));
      for await (const i of turns.order()) {
        await a.turn?.next();
        const place = places.get(nodes[i]!)!;
        // A set a phrase only reads is told from one frame: nothing was done, and nothing looked at, since it.
        const still = !h.keepsFrames && a.word !== 'in' && h.last === first && inputsTo(h) === given;
        for (let looked = !i || still, end = Date.now() + timeout; ; looked = false) {
          const byLooks = !looked && !!held[i]!.known.fallback;
          const now = await inTurn(turns, i, { what: 'every: element', any, looked });
          if (!now) break;
          const over = covered(a, now);
          if (over) {
            if (Date.now() >= end) throw over;
            await sleep(100);
            continue;
          }
          if (byLooks) identityFallback(`every: element ${i + 1} of ${held.length}`);
          foundBy.set(now.node, { held: now.held, snap: now.snap, q, i: place });
          if (!(await turns.tried(i, () => seen(now.node, place), a))) continue;
          done.turn();
          break;
        }
      }
      // `it` after a phrase on several is all of them.
      done.end();
      return;
    }
    const n = await target(q);
    // A plural alone is no one thing, and says neither how many nor each of them: several stopped it by now.
    if (!('it' in thing) && thing.plural && thing.quantity === undefined) throw notSeveral(thing, 1);
    if (heldBy(q)) namedNow.delete(n);
    else namedNow.set(n, q);
    await seen(n);
    // `it` is that very element from here on, whatever the step made of the words it was found by.
    const f = foundBy.get(n);
    if (f) st.prev = heldQuery(f.held);
  };
  /**
   * A disabled element takes no input: wait for it to be enabled, as Playwright does on a page,
   * instead of reporting a click that did nothing (the form behind an open message box is
   * disabled, and clicks on it would "pass").
   */
  const enabled = async (n: SNode, q: Query): Promise<SNode> => {
    const end = Date.now() + timeout;
    while (n.states.includes('disabled')) {
      if (Date.now() > end) throw switchedOff(saidOf(q));
      await sleep(200);
      n = await target(q);
    }
    return n;
  };
  /** The element itself in a fresh frame; one nothing tells any more, by what it was found by. */
  const again = async (n: SNode) => {
    const f = foundBy.get(n);
    const snap = await look();
    const node = f
      ? (f.held.in(snap)[0] ?? (await matchAll(snap, f.q, 'full')).at(f.i))
      : snap.byRef.get(n.ref);
    if (f && node) foundBy.set(node, { ...f, snap });
    return node && { snap, node };
  };
  const named = async (n: SNode) => {
    const [q, itself] = [namedNow.get(n), foundBy.get(n)?.held];
    if (!q && !itself) return undefined;
    const snap = await look();
    const still = itself?.in(snap)[0];
    if (still) return { snap, node: still };
    if (!q) return undefined;
    const [node, more] = picked(q, await matchAll(snap, q));
    if (!node || more) return undefined;
    const held = foundBy.get(n)?.held ?? new HeldNode(h, snap, node);
    held.isNow(snap, node);
    for (const x of [n, node]) foundBy.set(x, { held, snap, q, i: placeOf(q) });
    namedNow.set(node, q);
    return { snap, node };
  };
  /** The element as it stood in the frame it was found in. */
  const there = (n: SNode) => {
    const snap = foundBy.get(n)?.snap;
    return snap && { snap, node: n };
  };
  const held = async () => {
    const q = o.state().prev;
    if (!q) return [];
    const snap = await look();
    const all = picked(q, await matchAll(snap, q, 'full'));
    // Several are in the order the phrase before was on them.
    const turns = [...new Set(eachHeld(q).flatMap((x) => [...x.in(snap)]))];
    return (turns.length > 1 ? turns.filter((n) => all.includes(n)) : all).map((node) => ({ snap, node }));
  };
  return {
    words,
    desc,
    matchAll,
    target,
    async place(t) {
      const q = words(t);
      const { node } = await findWaiting(q);
      return { place: new HeldNode(h, h.last!, node, placeWords(q, t, h.kind, mode)), node };
    },
    it: async () => (await held())[0],
    held,
    async theirs() {
      const q = o.state().prev;
      if (!q) throw noIt();
      const all = eachHeld(q);
      return all.length ? themInLoop(all, looksAt(q)) : { nodes: await held() };
    },
    each,
    acted: (a) => a.nameAs && actedOn.get(a.nameAs),
    them,
    gone,
    mayBe: (nodes) => notIn(nodes).reduce((n, x) => n || x.mayBe(h.last!), 0),
    async count(a, thing) {
      const q = desc(a, thing);
      const snap = await look();
      return query(snap, asked(snap, q), { mode }).length;
    },
    async now(a, thing, m = mode) {
      const q = desc(a, thing);
      const all = await matchAll(await look(), q, m);
      const nodes = picked(q, all);
      const place = new Map(all.map((n, i) => [n, i]));
      const [first] = nodes.map((n) => holdOn(n, q, place.get(n)!));
      if (first && !('it' in thing)) o.state().prev = heldQuery(first);
      return nodes;
    },
    async elsewhere(thing) {
      if ('it' in thing) return undefined;
      const snap = await look();
      const q = words(thing);
      const gone = placeGone(snap, q);
      if (gone) return `this may be because ${gone}`;
      const cut = cutName(snap, q) ?? unmarkedRow(snap, asked(snap, q), mode)?.possibleCause;
      if (cut) return cut;
      const at = lookedIn(snap, q, mode);
      return at && (at.outside ?? `it is looked for ${at.place}, where a step looks when nothing says where`);
    },
    again,
    there,
    async same(n) {
      const held = foundBy.get(n)?.held ?? new HeldNode(h, h.last!, n);
      if (!held.in(await look()).length) await named(n);
      return target(heldQuery(held));
    },
    named,
    async isA(n, types) {
      const at = await again(n);
      if (!at) return undefined;
      return types.find((type) => isOfType(at.snap, at.node, type));
    },
    async inside(n, q) {
      const at = await again(n);
      const hit = at && query(at.snap, within(`ref=${at.node.ref}`, q), { mode: 'full' })[0];
      return hit && at.snap.node(hit.ref);
    },
    ready: (n, g) => {
      const f = foundBy.get(n);
      // One of a set is asked for by itself: its words name them all.
      const q = namedNow.get(n) ?? (f && heldQuery(f.held)) ?? o.state().prev ?? n.ref;
      return usesEnabled(g) ? enabled(n, q) : Promise.resolve(n);
    },
    async takes(n, g) {
      const at = await again(n);
      if (!at || (usesEnabled(g) && at.node.states.includes('disabled'))) return undefined;
      // On a page a press brings its element into view.
      return mode !== 'human' || inReach(at, !!h.page) ? at.node : undefined;
    },
    root: async () => {
      const scope = o.state().scope;
      return scope ? target(scope) : undefined;
    },
  };
}
