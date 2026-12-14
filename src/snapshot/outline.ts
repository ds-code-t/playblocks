// Compact text outline for agents: one line per interesting node, grouped by section.
//   # Orders
//   n12 button "Save"
//   n14 textbox "Email" ="ava@x.test" [required]
//   n20 link "Next" ~scroll page dy=900
import { nodeFp } from './fp.ts';
import type { RevealAction, SNode } from './model.ts';
import { INTERACTIVE } from './roles.ts';
import type { Snapshot } from './snapshot.ts';

export interface OutlineOptions {
  mode?: 'human' | 'full';
  /** Each line ends with `fp:<12 hex>` (A29, default true). `false` leaves them off (opt-in, A45). */
  fp?: boolean;
  /** Maximum lines (default 300). */
  max?: number;
  /** Include plain text lines (default true). */
  text?: boolean;
  /** Show provenance: added by a source (@pixels), suspect fields (?name), cuts (default: full view). */
  provenance?: boolean;
  /** Each line ends with its box, `[x,y,w,h]`, to pair with a screenshot (agents; C12). */
  boxes?: boolean;
  /** Lines in reading order (rows top to bottom, left to right) instead of document order (C12). */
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
 * What an agent needs before it reads the outline (C69): how many controls it can act on now,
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
  const targets = snap.nodes.filter((n) => n.level === 'visible' && INTERACTIVE.has(n.role)).length;
  return { ...(window ? { window } : {}), targets };
}

/**
 * One outline line for a window that is not in its normal state. The window role is not part of
 * the ordinary outline, and a minimized window is often hidden, so without this line the agent
 * cannot see that the controls it is reading are parked.
 */
export function windowLine(snap: Snapshot): string | undefined {
  const root = rootWindow(snap);
  if (!root) return undefined;
  const state = root.states.includes('minimized')
    ? 'minimized'
    : root.states.includes('maximized')
      ? 'maximized'
      : undefined;
  if (!state) return undefined;
  const name = root.name ? ` ${JSON.stringify(root.name.slice(0, 80))}` : '';
  return `${root.ref} window${name} [${state}] fp:${nodeFp(snap, root)}`;
}

function ownText(n: SNode): string {
  return [...n.el.childNodes]
    .filter((c) => c.nodeType === 3)
    .map((c) => c.textContent)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function outline(snap: Snapshot, opts: OutlineOptions = {}): string {
  const mode = opts.mode ?? 'human';
  const max = opts.max ?? 300;
  const lines: string[] = [];
  let section: string | undefined;
  let shown = 0;
  const insideInteractive = (n: SNode) => snap.ancestors(n).some((a) => INTERACTIVE.has(a.role));
  const nodes = opts.reading ? snap.readingOrder(snap.inView(mode)) : snap.inView(mode);
  for (const n of nodes) {
    const keep = KEEP_ROLES.has(n.role) || (opts.text !== false && !!ownText(n) && !insideInteractive(n));
    if (!keep || n.tag === 'html' || n.tag === 'body') continue;
    if (n.role === 'cell' && !ownText(n)) continue;
    if (shown >= max) {
      lines.push(`… ${snap.inView(mode).length - n.order} more nodes (raise --max or query instead)`);
      break;
    }
    if (n.section !== section) {
      section = n.section;
      if (section) lines.push(`# ${section}`);
    }
    let line = `${n.ref} ${n.role === 'generic' ? 'text' : n.role}`;
    const name = n.role === 'generic' ? ownText(n) : n.name;
    if (name) line += ` ${JSON.stringify(name.slice(0, 80))}`;
    if (n.value !== undefined && n.value !== '' && n.value !== name)
      line += ` =${JSON.stringify(n.value.slice(0, 60))}`;
    const st = n.states.filter((s) => {
      if (s === 'unchecked') return ['checkbox', 'radio', 'switch'].includes(n.role);
      if (s === 'collapsed') return n.role === 'button' || n.role === 'group';
      return true;
    });
    if (st.length) line += ` [${st.join(',')}]`;
    if (n.label && n.label.score < 1) line += ` (label ${n.label.ref} ${n.label.score})`;
    if (n.level === 'reachable' && n.reveal) line += ` ~${revealText(n.reveal)}`;
    if (n.level === 'hidden') line += ' !hidden';
    if (opts.boxes && n.box) line += ` [${[n.box.x, n.box.y, n.box.w, n.box.h].map(Math.round).join(',')}]`;
    if (opts.provenance ?? mode === 'full') {
      if (n.src) line += ` @${n.src}`;
      // A field another source corrected (an override, OCR, pixels): which source gave it.
      else if (n.from && Object.keys(n.from).length)
        line += ` @${Object.entries(n.from)
          .map(([k, v]) => `${k}=${v}`)
          .join(',')}`;
      if (n.suspect?.length) line += ` ?${n.suspect.join(',')}`;
      if (n.cut) line += ` cut:${n.cut}`;
    }
    // The stable name (A9), after everything else so the role stays the second word.
    if (opts.fp !== false) line += ` fp:${nodeFp(snap, n)}`;
    lines.push(line);
    shown++;
  }
  return lines.join('\n');
}
