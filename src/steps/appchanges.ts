// What changed in an app's window between two looks at it: the controls that came and went, as the timeline
// keeps them, and the words round them. An app puts each word where it likes: a key in three labels is one
// text to a person, and no mask finds it in any of them. So the texts are those of the window as it is told
// (`toldPage`), where a known secret is masked across its controls, and what stood in a row there goes to the
// reporter, which looks in it for one that is told only later (`onTextRows`).
import type { TextRow } from '../records/index.ts';
import { toldShort } from '../registry/index.ts';
import type { SNode, Snapshot } from '../snapshot/index.ts';
import { toldPage } from './frames.ts';

/** A control that came or went. */
interface Change {
  t: number;
  kind: 'appear' | 'hide';
  text: string;
  name: string;
  role: string;
}

/** As many changes at most are kept of two looks. */
const MOST = 200;
/** So many letters at least are kept of what stands before a control's words, and as many of what comes after them. */
const LETTERS_ROUND = 80;

const seen = (s: Snapshot): SNode[] => s.nodes.filter((n) => n.level !== 'hidden');

/** The controls of a window that another look at it does not have, by what they are and what they are called. */
function newIn(s: Snapshot, other: Snapshot): SNode[] {
  const key = (n: SNode) => `${n.role}\u0001${n.name}`;
  const had = new Map<string, number>();
  for (const n of seen(other)) had.set(key(n), (had.get(key(n)) ?? 0) + 1);
  return seen(s).filter((n) => {
    const left = had.get(key(n)) ?? 0;
    had.set(key(n), left - 1);
    return left <= 0;
  });
}

/** The words of the controls round these, as they follow each other in the window: each stretch of them a row. */
function rowsRound(s: Snapshot, changed: SNode[], t: number): TextRow[] {
  const nodes = seen(s);
  const at = new Map(nodes.map((n, i) => [n.ref, i]));
  /** Up to where, in the order of the window, the controls go that one holds. */
  const endOf = (i: number): number => {
    let end = i + 1;
    while (end < nodes.length && nodes[end]!.depth > nodes[i]!.depth) end++;
    return end;
  };
  // What holds others says their words, or what they are called together, which a value does not stand in.
  const texts = nodes.map((n, i) => (endOf(i) > i + 1 ? '' : n.text || n.value || n.name));
  const kept = new Set<number>();
  const keep = (from: number, step: 1 | -1) => {
    for (let i = from, letters = 0; i >= 0 && i < texts.length && letters < LETTERS_ROUND; i += step) {
      kept.add(i);
      letters += texts[i]!.length;
    }
  };
  for (const c of changed) {
    const from = at.get(c.ref);
    if (from === undefined) continue;
    const end = endOf(from);
    for (let i = from; i < end; i++) kept.add(i);
    keep(from - 1, -1);
    keep(end, 1);
  }
  const rows: string[][] = [[]];
  for (const [i, text] of texts.entries())
    if (!kept.has(i)) rows.push([]);
    else if (text) rows.at(-1)!.push(text);
  return rows.filter((row) => row.length > 1).map((row) => ({ t, texts: row }));
}

/** What came and went between two looks at a window, and the words round it. */
export function windowChanges(
  before: Snapshot,
  now: Snapshot,
  t = Date.now(),
): { changes: Change[]; rows: TextRow[] } {
  const came = newIn(now, before).slice(0, MOST);
  const went = newIn(before, now).slice(0, MOST - came.length);
  const all = (
    [
      [now, came, 'appear'],
      [before, went, 'hide'],
    ] as const
  ).flatMap(([s, changed, kind]) => {
    if (!changed.length) return [];
    const told = toldPage(s);
    const as = changed.map((n) => told.node(n.ref));
    return {
      changes: as.map((n) => ({
        t,
        kind,
        text: toldShort(n.text, MOST),
        name: n.name,
        role: n.role,
      })),
      rows: rowsRound(told, as, t),
    };
  });
  return { changes: all.flatMap((x) => x.changes), rows: all.flatMap((x) => x.rows) };
}
