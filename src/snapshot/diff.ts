// Outline diff: a generic core over two compact outlines (principle 21).
// It knows nothing about sessions or run records. Callers hand it the two texts.

/** One outline line that appeared, changed, vanished or moved. */
export interface OutlineChange {
  kind: 'added' | 'changed' | 'removed' | 'moved';
  /** The ref in the later outline, or the earlier ref when the line only vanished. */
  ref?: string;
  /** The later line (the earlier line, for a removal). */
  line: string;
  /** The earlier line, when the line changed or moved. */
  from?: string;
  /** The earlier ref, when the line moved to a new ref. */
  fromRef?: string;
}

export interface OutlineDiff {
  added: OutlineChange[];
  changed: OutlineChange[];
  removed: OutlineChange[];
  moved: OutlineChange[];
  /** One line per change, in the later outline's order, then removals. Capped by max. */
  lines: string[];
  /** Changes past max that were not listed. */
  truncated: number;
}

interface Row {
  ref?: string;
  role?: string;
  name?: string;
  raw: string;
}

/** A snapshot ref: n12, f2n12, w1f2n12. */
const REF = /^(?:w\d+)?(?:f\d+)*n\d+$/;

/** Read one outline line. A section heading or a truncation note has no ref. */
export function parseOutlineLine(raw: string): Row {
  if (raw.startsWith('# ') || raw.startsWith('…')) return { raw };
  const ref = raw.split(' ')[0] ?? '';
  if (!REF.test(ref)) return { raw };
  const rest = raw.slice(ref.length).trimStart();
  const role = rest.split(' ')[0];
  const name = /"((?:[^"\\]|\\.)*)"/.exec(rest)?.[1];
  return { ref, role, name, raw };
}

function rows(text: string): Row[] {
  return text
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0)
    .map(parseOutlineLine);
}

function sameIdentity(a: Row, b: Row): boolean {
  return !!a.role && a.role === b.role && a.name !== undefined && a.name === b.name;
}

/**
 * Compare two outlines. Lines match by ref. The same role and name under a new ref is a move,
 * not a removal plus an addition. max caps the lines returned (default 50).
 */
export function diffOutlines(from: string, to: string, max = 50): OutlineDiff {
  const a = rows(from).filter((r) => r.ref);
  const b = rows(to).filter((r) => r.ref);
  const byA = new Map(a.map((r) => [r.ref!, r]));
  const byB = new Map(b.map((r) => [r.ref!, r]));
  const changed: OutlineChange[] = [];
  const added: Row[] = [];
  const removed: Row[] = [];
  for (const row of b) {
    const prev = byA.get(row.ref!);
    if (!prev) added.push(row);
    else if (prev.raw !== row.raw)
      changed.push({ kind: 'changed', ref: row.ref, line: row.raw, from: prev.raw });
  }
  for (const row of a) if (!byB.has(row.ref!)) removed.push(row);

  const moved: OutlineChange[] = [];
  const used = new Set<number>();
  const stillAdded: Row[] = [];
  for (const row of added) {
    const i = removed.findIndex((r, k) => !used.has(k) && sameIdentity(r, row));
    if (i < 0) {
      stillAdded.push(row);
      continue;
    }
    used.add(i);
    const prev = removed[i]!;
    moved.push({ kind: 'moved', ref: row.ref, fromRef: prev.ref, line: row.raw, from: prev.raw });
  }
  const stillRemoved = removed.filter((_, i) => !used.has(i));

  const addedChanges: OutlineChange[] = stillAdded.map((r) => ({ kind: 'added', ref: r.ref, line: r.raw }));
  const removedChanges: OutlineChange[] = stillRemoved.map((r) => ({
    kind: 'removed',
    ref: r.ref,
    line: r.raw,
  }));
  const order = new Map(b.map((r, i) => [r.ref!, i]));
  const inOrder = [...addedChanges, ...changed, ...moved].sort(
    (x, y) => (order.get(x.ref!) ?? 0) - (order.get(y.ref!) ?? 0),
  );
  const all = [...inOrder, ...removedChanges];
  const cap = max < 0 ? all.length : max;
  const shown = all.slice(0, cap);
  return {
    added: addedChanges,
    changed,
    removed: removedChanges,
    moved,
    lines: shown.map(changeLine),
    truncated: Math.max(0, all.length - shown.length),
  };
}

/**
 * Rebuild the later outline from the earlier text and a diff. The set of ref lines matches.
 * New refs are appended. A truncated diff cannot rebuild what it dropped.
 */
export function applyOutline(from: string, diff: OutlineDiff): string {
  const map = new Map<string, string>();
  for (const row of rows(from)) if (row.ref) map.set(row.ref, row.raw);
  for (const c of diff.removed) if (c.ref) map.delete(c.ref);
  for (const c of diff.moved) if (c.fromRef) map.delete(c.fromRef);
  for (const c of [...diff.changed, ...diff.added, ...diff.moved]) if (c.ref) map.set(c.ref, c.line);
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const row of rows(from)) {
    if (!row.ref || !map.has(row.ref)) continue;
    lines.push(map.get(row.ref)!);
    seen.add(row.ref);
  }
  for (const [ref, line] of map) if (!seen.has(ref)) lines.push(line);
  return lines.join('\n');
}

function changeLine(c: OutlineChange): string {
  if (c.kind === 'added') return `+ ${c.line}`;
  if (c.kind === 'removed') return `- ${c.line}`;
  if (c.kind === 'moved') return `> ${c.fromRef} -> ${c.line}`;
  return `~ ${c.line} (was: ${c.from})`;
}
