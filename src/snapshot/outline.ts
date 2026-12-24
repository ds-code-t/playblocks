// Compact text outline for agents: one line per interesting node, grouped by section.
//   # Orders
//   n12 button "Save"
//   n14 textbox "Email" ="ava@x.test" [required]
//   n20 link "Next" ~scroll page dy=900
//   n31 clickable "Quarterly report" (no name; guessed from the text beside it)
//   n34 button "×" (named "Close" under the hood)
// Every surface that shows an outline (`snap`, `snapshot.outline`, the Workbench's Page tab, the
// changes between two snapshots, the glance) cuts it here, by one slice.
import { rolesOfTypes } from '../element-types/index.ts';
import { lettersIn, PbError } from '../registry/index.ts';
import { guessOf, isClickable, NAME_LENGTH, shortened, VALUE_LENGTH } from './clickable.ts';
import { nodeFp } from './fp.ts';
import { hoodName } from './hoodname.ts';
import { ATTR, type RevealAction, type SNode } from './model.ts';
import { query, queryOne } from './query.ts';
import { contentText, INTERACTIVE, tickedPartly, wholeName } from './roles.ts';
import { REF_FORM, type Snapshot } from './snapshot.ts';
import { wordsOn } from './stylewords.ts';
import { beginningOf, isBody } from './written.ts';

/** What of a page its outline lists, and how each line is written. */
export interface Slice {
  mode?: 'human' | 'full';
  /**
   * Only the part of the page under one element (that element and what it holds): a ref, a
   * fingerprint (`fp:<12 hex>`), or a thing as a step names it (`the "Orders" Table`), which is one.
   */
  under?: string;
  /** Only lines of these roles. */
  roles?: string[];
  /** Only the elements a query finds (a standing view). */
  view?: string;
  /** Maximum lines (default 300). */
  max?: number;
  /** Each line ends with `fp:<12 hex>` (default true). `false` leaves them off. */
  fp?: boolean;
  /** Each line ends with its box, `[x,y,w,h]`, to pair with a screenshot (agents). */
  boxes?: boolean;
  /** Lines in reading order (rows top to bottom, left to right) instead of document order. */
  reading?: boolean;
}

export function revealText(r: RevealAction[]): string {
  return r
    .map((a) => {
      if (a.action === 'scroll')
        return `scroll ${a.target}${a.dx ? ` dx=${a.dx}` : ''}${a.dy ? ` dy=${a.dy}` : ''}`;
      if (a.action === 'resize') return `resize ${a.width}x${a.height}`;
      return `${a.action} ${a.target}`;
    })
    .join(', ');
}

/**
 * What an element's line says a person does first: to see it, or to click a control they do see (a
 * clear sheet over it takes the click, or its style lets a click through).
 */
export function firstText(snap: Snapshot, n: SNode): string {
  if (n.level === 'reachable' && n.cover === n.ref) return ' ~its words are drawn over';
  if (n.level === 'reachable' && n.reveal) return ` ~${revealText(n.reveal)}`;
  if (n.level !== 'visible' || !n.taker || !isControl(snap, n)) return '';
  return snap.byRef.get(n.taker)?.el.contains(n.el) ? ' ~takes no click' : ` ~a click lands on ${n.taker}`;
}

const REF = new RegExp(`^${REF_FORM.source}$`);

const KEEP_ROLES = new Set([
  ...INTERACTIVE,
  'heading',
  'img',
  'dialog',
  'alert',
  'alertdialog',
  'status',
  'cell',
  'columnheader',
]);

/** The attached window, the outermost one when several are nested. */
function rootWindow(snap: Snapshot): SNode | undefined {
  const wins = snap.nodes.filter((n) => n.role === 'window');
  return wins.find((n) => !snap.ancestors(n).some((a) => a.role === 'window')) ?? wins[0];
}

/**
 * What an agent needs before it reads the outline: how many controls it can act on now,
 * and whether the desktop window is on screen. A browser page has no window node.
 */
export function agentFacts(snap: Snapshot): {
  window?: 'minimized' | 'maximized' | 'normal';
  targets: number;
} {
  const root = rootWindow(snap);
  const window = !root
    ? undefined
    : root.states.includes('minimized')
      ? 'minimized'
      : root.states.includes('maximized')
        ? 'maximized'
        : 'normal';
  const targets = snap.nodes.filter((n) => n.level === 'visible' && isControl(snap, n)).length;
  return { ...(window ? { window } : {}), targets };
}

/** The desktop window when it is not in its normal state: minimized or maximized. */
function parkedWindow(snap: Snapshot): SNode | undefined {
  const root = rootWindow(snap);
  return root?.states.some((s) => s === 'minimized' || s === 'maximized') ? root : undefined;
}

/** The words right on it, those its style draws beside them too. */
const ownText = (n: SNode): string => wordsOn(n.el);

/**
 * The elements that have a line in a slice, in the order their lines come. A window that is not in
 * its normal state comes first: the window role is not part of the ordinary outline, and a minimized
 * window is often hidden, so without its line the agent cannot see that the controls it is reading
 * are parked.
 */
export function listed(snap: Snapshot, slice: Slice = {}): SNode[] {
  const mode = slice.mode ?? 'human';
  // The words of a control are its name: what is inside one has no line of its own.
  const insideControl = (n: SNode) =>
    snap.ancestors(n).some((a) => INTERACTIVE.has(a.role) || (isClickable(snap, a) && named(a)));
  const seen = snap.inView(mode);
  let nodes = (slice.reading ? snap.readingOrder(seen) : seen).filter(
    (n) =>
      n.tag !== 'html' &&
      !isBody(n.el) &&
      (KEEP_ROLES.has(n.role) || isClickable(snap, n) || (!!ownText(n) && !insideControl(n))) &&
      !(n.role === 'cell' && !ownText(n) && !isClickable(snap, n)) &&
      !(n.role === 'img' && !n.name && insideControl(n)),
  );
  const parked = parkedWindow(snap);
  if (parked && !nodes.includes(parked)) nodes.unshift(parked);
  if (slice.under) {
    const root = partOf(snap, slice.under, mode);
    nodes = nodes.filter((n) => root.el.contains(n.el));
  }
  if (slice.roles?.length) {
    const want = new Set(slice.roles.map((r) => r.toLowerCase()));
    nodes = nodes.filter((n) => want.has(n.role.toLowerCase()));
  }
  if (slice.view) {
    const refs = new Set(query(snap, slice.view, { mode }).map((h) => h.ref));
    nodes = nodes.filter((n) => refs.has(n.ref));
  }
  return nodes;
}

/** The one element a slice's part is under. */
function partOf(snap: Snapshot, under: string, mode: 'human' | 'full'): SNode {
  const fp = /^fp:([0-9a-f]{12})$/i.exec(under)?.[1]?.toLowerCase();
  const root = fp
    ? snap.nodes.find((n) => nodeFp(snap, n) === fp)
    : REF.test(under)
      ? snap.byRef.get(under)
      : snap.node(queryOne(snap, under, { mode }).ref);
  if (!root)
    throw new PbError('E_NOT_FOUND', `no element ${under} in this snapshot`, {
      possibleCause:
        'the ref may be from an earlier snapshot; an fp: fingerprint stays the same across snapshots',
    });
  return root;
}

/** What a person acts on: a control by its role, or by the click handler on it. */
export const isControl = (snap: Snapshot, n: SNode): boolean =>
  INTERACTIVE.has(n.role) || isClickable(snap, n);

/** The whole of a clickable's words fit in its line. */
const named = (n: SNode): boolean => contentText(n.el).length <= NAME_LENGTH;

/** The roles that say nothing of an element: its text, or the click handler on it, says what it is. */
const PLAIN = new Set(['generic', 'none', 'presentation', 'listitem', 'paragraph', 'text']);

/**
 * What an element's line says of it: its role, its name (or the one guessed for it), the words of its
 * own that the name does not say, its value and its states. In human mode a name nobody reads is told
 * as one, after what is read there.
 */
export function saidOfNode(snap: Snapshot, n: SNode, mode: 'human' | 'full' = 'human'): string {
  const clicked = isClickable(snap, n);
  const guess = guessOf(snap, n);
  const hood = mode === 'human' && !guess ? hoodName(n) : undefined;
  let line = clicked && PLAIN.has(n.role) ? 'clickable' : n.role === 'generic' ? 'text' : n.role;
  const own = ownText(n);
  const name = guess?.name ?? (n.role === 'generic' ? own : hood?.shows || n.name);
  if (name) line += ` ${JSON.stringify(shortened(name))}`;
  // The loose words of a part that is called something else (a dialog's question beside its buttons).
  if (own && n.role !== 'generic' && !INTERACTIVE.has(n.role) && !name.includes(own))
    line += ` says ${JSON.stringify(shortened(own))}`;
  if (n.value !== undefined && n.value !== '' && n.value !== name) {
    line += ` =${JSON.stringify(shortened(n.value, VALUE_LENGTH))}`;
    // How long one is that the line cuts, so that one that grew is told.
    if (n.value.length > VALUE_LENGTH) line += ` (${n.valueLength ?? lettersIn(n.value)} letters)`;
  }
  // Closed is said only of what opens in place: the roles of the types that carry `expandable`.
  const st = n.states.filter((s) => s !== 'collapsed' || rolesOfTypes('expandable').has(n.role));
  if (tickedPartly(n.el)) st.push('partly checked');
  if (clicked && !PLAIN.has(n.role)) st.push('clickable');
  if (st.length) line += ` [${st.join(',')}]`;
  if (hood)
    line += hood.shows
      ? ` (named ${JSON.stringify(shortened(hood.name))} under the hood)`
      : ' (under the hood)';
  // Its own text is what a person calls it; any other guess is no name a step finds it by.
  if (guess)
    line += ` (${guess.from[0] === 'its text' ? '' : 'no name; '}guessed from ${guess.from.join(' and ')}${guess.alike ? `; ${guess.alike} read alike` : ''})`;
  return line;
}

/**
 * What changed of what an element says and holds that its line does not show, since that has the beginning alone:
 * past which letter, and of what. Undefined where nothing did.
 */
export function changedPast(was: SNode, n: SNode): string | undefined {
  const after = (what: string, letters: number) =>
    `${what} changed${letters ? ` after its first ${letters} letters` : ''}`;
  const other = (what: string, a: string, b: string) => {
    if (a === b) return undefined;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return after(what, i);
  };
  const held = (x: SNode) => x.el.getAttribute(ATTR.valueHash) ?? x.value;
  // Of one long word the page keeps `…` alone.
  const value = (x: SNode) => beginningOf(x.value ?? '');
  return (
    other('its value', value(was), value(n)) ??
    (held(was) === held(n) ? undefined : after('its value', value(n).length)) ??
    other('its text', ownText(was), ownText(n)) ??
    other('its name', wholeName(was), wholeName(n))
  );
}

/** One element's line. */
export function lineOf(snap: Snapshot, n: SNode, slice: Slice = {}): string {
  let line = `${n.ref} ${saidOfNode(snap, n, slice.mode)}`;
  if (n.label?.near) line += ` (label ${n.label.ref})`;
  line += firstText(snap, n);
  if (n.level === 'hidden' && slice.mode === 'full') line += ' !hidden';
  if (slice.boxes && n.box) line += ` [${[n.box.x, n.box.y, n.box.w, n.box.h].map(Math.round).join(',')}]`;
  // The full view says where a node came from: added by a source (@pixels), suspect fields (?name), cuts.
  if (slice.mode === 'full') {
    if (n.src) line += ` @${n.src}`;
    // A field another source corrected (an override, OCR, pixels): which source gave it.
    else if (n.from && Object.keys(n.from).length)
      line += ` @${Object.entries(n.from)
        .map(([k, v]) => `${k}=${v}`)
        .join(',')}`;
    if (n.suspect?.length) line += ` ?${n.suspect.join(',')}`;
    if (n.cut) line += ` cut:${n.cut}`;
  }
  // The stable name, after everything else so the role stays the second word.
  if (slice.fp !== false) line += ` fp:${nodeFp(snap, n)}`;
  return line;
}

/**
 * The outline's lines. The whole page is grouped by its sections, each named by a line of its own; a
 * part of it (`under`, `roles`, `view`) is its elements' lines alone. Past `max`, the last line says
 * how many more there are.
 */
export function outlineLines(snap: Snapshot, slice: Slice = {}): string[] {
  const nodes = listed(snap, slice);
  const max = slice.max ?? 300;
  const whole = !slice.under && !slice.roles?.length && !slice.view;
  const lines: string[] = [];
  let section: string | undefined;
  for (const n of nodes.slice(0, max)) {
    if (whole && n.role !== 'window' && n.section !== section) {
      section = n.section;
      if (section) lines.push(`# ${section}`);
    }
    lines.push(lineOf(snap, n, slice));
  }
  if (nodes.length > max) lines.push(`… ${nodes.length - max} more lines (raise --max or query instead)`);
  return lines;
}

/** The outline as text. */
export const outline = (snap: Snapshot, slice: Slice = {}): string => outlineLines(snap, slice).join('\n');
