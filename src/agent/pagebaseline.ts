// A page against its baseline: the same step's page in the golden run, or in the last passes. Only
// what matters is compared: what shouts, headings and controls. An element is known by its identity
// (`keysAcrossRuns`: its attributes, never its words), so a date or an order number is no difference;
// what shouts and has no identity is known by how it ranks. A thing is missing only when every one of
// the passes had it.
import {
  isControl,
  keysAcrossRuns,
  lineOf,
  NAME_LENGTH,
  type SNode,
  type Snapshot,
} from '../snapshot/index.ts';
import type { FlagRule, Rank } from './attention.ts';
import { marksOf, rankOfElement, rankOfWords, said, shoutsBetween } from './pageattention.ts';

/** The baseline's side of a step: one page a run, or the words that came up where none was kept. */
export interface BaselineSide {
  said: string;
  pages: { page?: Snapshot; before?: Snapshot; texts: string[] }[];
  /** Nothing says which controls are others in each run (`StepBaseline`): they are not compared. */
  shoutsAlone?: true;
}

interface AgainstBaseline {
  /** The step left another page than this in the baseline: nothing on it is compared. */
  elsewhere?: string;
  /** What shouted there and does not here. */
  silent: { said: string; rank: Rank }[];
  /** The controls and headings that are there and not here. */
  missing: string[];
  /** The ones that are in another state here. */
  changed: { n: SNode; states: string[]; was: string }[];
}

/** One thing that shouted at the step in a baseline run. */
interface Voice {
  said: string;
  rank: Rank;
  keys: string[];
}

const pathOf = (s: Snapshot) => (s.file.meta?.url ?? '').replace(/[?#].*$/, '').replace(/^\w+:\/\/[^/]*/, '');
/** Whether two pages are the same one, by where they are or what they are called. */
export const samePage = (a: Snapshot, b: Snapshot): boolean =>
  pathOf(a) === pathOf(b) || (!!a.file.meta?.title && a.file.meta.title === b.file.meta?.title);

const shown = (n: SNode) => n.level !== 'hidden';
/** A state that comes and goes with where the person is, not with what the page did. */
const PASSING = new Set(['current', 'busy', 'inert']);
const statesOf = (n: SNode) => n.states.filter((s) => !PASSING.has(s));

/** What shouted when the step was over, in one baseline run: what waits to be over is left out. */
function voicesOf(rules: FlagRule[], p: BaselineSide['pages'][number]): Voice[] {
  if (!p.page) {
    const best = new Map<Rank, string>();
    for (const t of p.texts) {
      const r = rankOfWords(rules, t);
      if (!r || r.rule.gone) continue;
      // The part that says it, not what holds it.
      const have = best.get(r.rank);
      if (!have || t.length < have.length) best.set(r.rank, t);
    }
    return [...best].map(([rank, t]) => ({ said: JSON.stringify(t.slice(0, NAME_LENGTH)), rank, keys: [] }));
  }
  const waits = new Set(rules.filter((r) => r.gone).map((r) => r.id));
  const found = new Map<SNode, Rank>();
  for (const [n, mine] of marksOf(rules, p.page))
    if (!mine.every((r) => waits.has(r.id))) found.set(n, rankOfElement(rules, n, mine));
  if (p.before)
    for (const s of shoutsBetween(rules, p.before, p.page))
      if (s.how !== 'gone' && s.n && !waits.has(s.rule)) found.set(s.n, s.rank);
  const keys = keysAcrossRuns([...found.keys()]);
  return [...found].map(([n, rank]) => ({ said: said(p.page!, n, false), rank, keys: keys.get(n) ?? [] }));
}

const share = (a: string[], b: string[]) => a.some((k) => b.includes(k));

export function againstBaseline(rules: FlagRule[], now: Snapshot, base: BaselineSide): AgainstBaseline {
  const none: AgainstBaseline = { silent: [], missing: [], changed: [] };
  const newest = base.pages[0]!;
  const elsewhere = base.pages.every((p) => p.page && !samePage(p.page, now));
  if (elsewhere) {
    const meta = newest.page!.file.meta;
    return { ...none, elsewhere: JSON.stringify(meta?.title || pathOf(newest.page!)) };
  }
  // What shouts here: whatever says so now, new or not.
  const here = now.nodes.filter(shown);
  const marks = marksOf(rules, now);
  const loud = here.flatMap((n) => {
    const rank = marks.has(n) ? rankOfElement(rules, n, marks.get(n)!) : rankOfElement(rules, n);
    return rank ? [{ n, rank }] : [];
  });
  const loudKeys = keysAcrossRuns(loud.map((l) => l.n));
  const sides = base.pages.map((p) => voicesOf(rules, p));
  const silent = sides[0]!.filter((v) => {
    const inEach = sides.every((s) =>
      s.some((w) => w.rank === v.rank && (!v.keys.length || !w.keys.length || share(v.keys, w.keys))),
    );
    const heard = loud.some(
      (l) => l.rank === v.rank && (!v.keys.length || share(v.keys, loudKeys.get(l.n) ?? [])),
    );
    return inEach && !heard;
  });

  // Controls and headings, by their keys, on every page the baseline kept.
  const pages = base.pages.flatMap((p) => (p.page ? [p.page] : []));
  if (base.shoutsAlone || !pages.length || pages.length < base.pages.length) return { ...none, silent };
  const significant = (s: Snapshot) =>
    s.nodes.filter((n) => shown(n) && (n.role === 'heading' || isControl(s, n)));
  const books = pages.map((p) => bookOf(significant(p)));
  const mine = bookOf(significant(now));
  const missing: string[] = [];
  const changed: AgainstBaseline['changed'] = [];
  for (const [n, keys] of books[0]!.keys) {
    const theirs = books.map((b) => b.find(keys));
    if (theirs.some((t) => !t)) continue;
    const ours = mine.find(keys);
    if (!ours) {
      missing.push(lineOf(pages[0]!, n, { fp: false }).replace(/^\S+ /, '').replace(/ ~.*$/, ''));
      continue;
    }
    const states = statesOf(ours);
    const [first, ...rest] = theirs.map((t) => statesOf(t!));
    if (rest.some((r) => r.join() !== first!.join()) || first!.join() === states.join()) continue;
    const came = states.filter((s) => !first!.includes(s)).map((s) => `not ${s}`);
    const went = first!.filter((s) => !states.includes(s));
    changed.push({ n: ours, states, was: [...went, ...came].join(', ') });
  }
  return { silent, missing, changed };
}

/** Elements by their keys. One that nothing identifies is in no book: it is not compared. */
function bookOf(nodes: SNode[]) {
  const keys = new Map([...keysAcrossRuns(nodes)].filter(([, k]) => k.length));
  const by = new Map<string, SNode>();
  for (const [n, ks] of keys) for (const k of ks) if (!by.has(k)) by.set(k, n);
  return {
    keys,
    find: (ks: string[]) => {
      for (const k of ks) if (by.has(k)) return by.get(k);
      return undefined;
    },
  };
}
