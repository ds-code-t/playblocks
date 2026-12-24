// What changed between two snapshots of one page, as outline lines. The changes are the frames' own
// (`changes.ts`): an element added, changed, moved under another element or gone, by its ref, which
// a capture from outside makes from the live element. An element is listed when its own record
// changed, when its line says something else now (a button whose words are in a part of it), or when
// its line came into the outline or left it; so a scroll or a row added above lists the few elements
// that moved, not every line whose box moved with them.
import { PbError } from '../registry/index.ts';
import { changedRefs } from './changes.ts';
import type { SNode } from './model.ts';
import { changedPast, lineOf, listed, saidOfNode, type Slice } from './outline.ts';
import type { Snapshot } from './snapshot.ts';

/** One element that differs: `was` is the element as it was, in the earlier snapshot. */
export type Change =
  | { kind: 'added'; n: SNode }
  | { kind: 'changed' | 'moved'; n: SNode; was: SNode }
  | { kind: 'gone'; was: SNode };

interface OutlineChanges {
  added: string[];
  changed: string[];
  removed: string[];
  moved: string[];
  /** One line per change, in the later outline's order, then removals. Capped by max. */
  lines: string[];
  /** Changes past max that were not listed. */
  truncated: number;
}

/** The elements a slice lists, by ref; a part the earlier page did not have holds none. */
function byRef(snap: Snapshot, slice: Slice, earlier: boolean): Map<string, SNode> {
  let nodes: SNode[] = [];
  try {
    nodes = listed(snap, slice);
  } catch (e) {
    if (!earlier || !(e instanceof PbError) || e.code !== 'E_NOT_FOUND') throw e;
  }
  return new Map(nodes.map((n) => [n.ref, n]));
}

/**
 * Whether two snapshots are of one document, so that a ref names the same element in both: the
 * document each says it was of, else (a stored page) the same root element on the same site.
 */
export function sameDocument(a: Snapshot, b: Snapshot): boolean {
  const [x, y] = [a.file.meta, b.file.meta];
  if (x?.document && y?.document) return x.document === y.document;
  const site = (url = '') => /^\w+:\/\/[^/]*/.exec(url)?.[0];
  return a.nodes[0]?.ref === b.nodes[0]?.ref && site(x?.url) === site(y?.url);
}

/** The elements of a slice that differ from `earlier` to `later`, in the later one's order, then those gone. */
export function changesBetween(earlier: Snapshot, later: Snapshot, slice: Slice = {}): Change[] {
  const a = byRef(earlier, slice, true);
  const b = byRef(later, slice, false);
  // Another document: everything on it is new, whatever its numbers.
  if (!sameDocument(earlier, later))
    return [
      ...[...b.values()].map((n): Change => ({ kind: 'added', n })),
      ...[...a.values()].map((was): Change => ({ kind: 'gone', was })),
    ];
  const bare = { ...slice, fp: false };
  const differs = (was: SNode, n: SNode) =>
    lineOf(earlier, was, bare) !== lineOf(later, n, bare) || !!changedPast(was, n);
  const c = changedRefs(earlier.file, later.file);
  const moved = new Set(c?.moved);
  const changed = c && new Set(c.changed);
  /** Those in which something changed, came or went: a name of theirs may go on another way past what a line says. */
  const round = new Set<string>();
  const addRound = (snap: Snapshot, refs: string[] = []) => {
    for (const ref of refs)
      for (let up = snap.byRef.get(ref)?.parent; up && !round.has(up); up = snap.byRef.get(up)?.parent)
        round.add(up);
  };
  addRound(earlier, [...(c?.gone ?? []), ...moved]);
  addRound(later, [...(c?.changed ?? []), ...(c?.added ?? []), ...moved]);
  const out: Change[] = [];
  for (const [ref, n] of b) {
    const was = a.get(ref);
    if (!was) out.push({ kind: 'added', n });
    else if (moved.has(ref)) out.push({ kind: 'moved', n, was });
    // Markup that cannot be taken apart is compared line by line.
    else if (
      changed && !changed.has(ref)
        ? saidOfNode(earlier, was) !== saidOfNode(later, n) || (round.has(ref) && !!changedPast(was, n))
        : differs(was, n)
    )
      out.push({ kind: 'changed', n, was });
  }
  for (const [ref, was] of a) if (!b.has(ref)) out.push({ kind: 'gone', was });
  return out;
}

/**
 * What changed from `earlier` to `later`, as the lines a slice of their outlines gives those
 * elements. `max` caps the lines listed (default 50; a negative one lists them all).
 */
export function snapshotChanges(
  earlier: Snapshot,
  later: Snapshot,
  slice: Slice = {},
  max = 50,
): OutlineChanges {
  const all = changesBetween(earlier, later, slice);
  const cap = max < 0 ? all.length : max;
  const refs = (kind: Change['kind']) =>
    all.filter((c) => c.kind === kind).map((c) => (c.kind === 'gone' ? c.was : c.n).ref);
  const bare = { ...slice, fp: false };
  const was = (n: SNode) => lineOf(earlier, n, bare);
  return {
    added: refs('added'),
    changed: refs('changed'),
    removed: refs('gone'),
    moved: refs('moved'),
    lines: all.slice(0, cap).map((c) => {
      if (c.kind === 'gone') return `- ${lineOf(earlier, c.was, slice)}`;
      const line = lineOf(later, c.n, slice);
      if (c.kind === 'added') return `+ ${line}`;
      if (c.kind === 'moved') return `> ${line} (moved; was: ${was(c.was)})`;
      const before = was(c.was);
      const past = before === lineOf(later, c.n, bare) && changedPast(c.was, c.n);
      return `~ ${line} (${past || `was: ${before}`})`;
    }),
    truncated: Math.max(0, all.length - cap),
  };
}
