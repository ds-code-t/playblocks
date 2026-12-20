// What changed between two snapshots, as outline lines. The changes are the frames' own (`changes.ts`):
// an element added, changed, moved under another element or gone, by its ref, which a capture from
// outside makes from the live element. An element is listed only when its own record changed or its
// line came into the outline or left it, so a scroll or a row added above lists the few elements that
// moved, not every line whose box moved with them.
import { changedRefs } from './changes.ts';
import type { Snapshot } from './snapshot.ts';

/** A snapshot ref: n12, f2n12, w1f2n12. */
const REF = /^(?:w\d+)?(?:f\d+)*n\d+$/;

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

/** An outline's lines by the ref they start with. */
function byRef(lines: string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of lines) {
    const ref = l.split(' ')[0] ?? '';
    if (REF.test(ref)) out.set(ref, l);
  }
  return out;
}

/**
 * What changed from `earlier` to `later`, as lines of their outlines (`lines` writes a snapshot's
 * outline lines). `max` caps the lines listed (default 50; a negative one lists them all).
 */
export function snapshotChanges(
  earlier: Snapshot,
  later: Snapshot,
  lines: (sn: Snapshot) => string[],
  max = 50,
): OutlineChanges {
  const a = byRef(lines(earlier));
  const bLines = lines(later);
  const b = byRef(bLines);
  // Markup that cannot be taken apart is compared line by line, by ref.
  const c = changedRefs(earlier.file, later.file) ?? {
    added: [...b.keys()].filter((r) => !a.has(r)),
    changed: [...b.keys()].filter((r) => a.has(r) && a.get(r) !== b.get(r)),
    gone: [...a.keys()].filter((r) => !b.has(r)),
    moved: [],
  };
  const added = new Set(c.added);
  const changed = new Set(c.changed);
  const moved = new Set(c.moved);
  const out = {
    added: [] as string[],
    changed: [] as string[],
    removed: [] as string[],
    moved: [] as string[],
  };
  const listed: string[] = [];
  for (const line of bLines) {
    const ref = line.split(' ')[0] ?? '';
    if (!b.has(ref)) continue;
    const was = a.get(ref);
    if (added.has(ref) || was === undefined) {
      out.added.push(ref);
      listed.push(`+ ${line}`);
    } else if (moved.has(ref)) {
      out.moved.push(ref);
      listed.push(`> ${line} (moved; was: ${was})`);
    } else if (changed.has(ref) && was !== line) {
      out.changed.push(ref);
      listed.push(`~ ${line} (was: ${was})`);
    }
  }
  for (const [ref, line] of a)
    if (!b.has(ref)) {
      out.removed.push(ref);
      listed.push(`- ${line}`);
    }
  const cap = max < 0 ? listed.length : max;
  return { ...out, lines: listed.slice(0, cap), truncated: Math.max(0, listed.length - cap) };
}
