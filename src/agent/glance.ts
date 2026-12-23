// The glance: a page as a person sees it at a glance after a step, as a few lines. Where it is; what
// shouts, the worst first; what came, went or changed; then the controls it can act on. Each line of a
// change says what it is compared with: the page before the step, or the step's baseline.
//
//   page: Checkout, step 4, acted on n7 [16,157,54,22]
//   ! new n26 text "Card declined" turned red (error) since last step
//   ! missing text "Order placed" (success) baseline: shown at this step in the last pass
//   - gone n12 progressbar "Loading" since last step: page ready
//   ~ changed n44 button "Pay" [disabled] baseline: not disabled at this step
//   n31 textbox "Card number" ="4242"
//
// It is a view of the frames there are (a session's last snapshots, the pages a run kept); it reads
// nothing from a page itself.
import {
  type Change,
  changedPast,
  changesBetween,
  isControl,
  lineOf,
  listed,
  type SNode,
  type Snapshot,
  saidOfNode,
  sameDocument,
} from '../snapshot/index.ts';
import type { WatchRow } from '../watch/index.ts';
import { type AttentionFlag, type FlagRule, type Rank, RANKS } from './attention.ts';
import { overlaysOf, saysToWait, saysWait, type Shout, shoutsBetween, shoutsOn } from './pageattention.ts';
import { againstBaseline, type BaselineSide } from './pagebaseline.ts';

export interface GlanceFacts {
  now: Snapshot;
  /** The page as it was last seen; without one, nothing is told as new or gone, only as there. */
  before?: Snapshot;
  /** The page is not the step's, which was on none. */
  aside?: boolean;
  /** Nothing was told of the page yet, though it was read before (`before`): what shouts on it all along is told as there. */
  untold?: boolean;
  /** The page last told of, where it is another one than the page before. */
  from?: Snapshot;
  /** The pages read while the step ran (a check that waits looks again and again), the oldest first. */
  between?: Snapshot[];
  rules: FlagRule[];
  /** How many lines in all. */
  lines: number;
  step?: number;
  /** The step's sentence, where the reader did not write it (a step of a run). */
  sentence?: string;
  acted?: { ref: string; box?: string };
  /** Rows of the event stream since the last look that a rule points out, and the stream they are in. */
  flags?: AttentionFlag[];
  rows?: WatchRow[];
  baseline?: BaselineSide;
  /** What it is compared with, as a line says it (`since last step`). */
  since?: string;
  /** The operation that gives what does not fit (`snap`), and the one that finds one thing (`find`). */
  rest?: string;
  find?: string;
  /** The controls: listed though nothing changed (asked for), or left out (another step follows at once). */
  controls?: 'always' | 'never';
}

/** The lines of what shouts are never cut to fit; past this many, the last says how many more. */
const SHOUTS = 10;
const SINCE = 'since last step';
const bare = { fp: false } as const;

function titleOf(snap: Snapshot): string {
  const meta = snap.file.meta;
  const path = (meta?.url ?? '').replace(/^\w+:\/\/[^/]*/, '').replace(/[?#].*$/, '');
  return (meta?.title || path || 'untitled').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** The first line: where it is, which step, and what the step acted on. */
export function headOf(
  f: Pick<GlanceFacts, 'now' | 'before' | 'from' | 'step' | 'sentence' | 'acted' | 'aside'>,
): string {
  const other = f.before && !sameDocument(f.before, f.now) ? f.before : f.from;
  const from = !other
    ? ''
    : titleOf(other) === titleOf(f.now)
      ? ' (loaded again)'
      : ` (new page, from ${JSON.stringify(titleOf(other))})`;
  return [
    `${f.aside ? 'another page of the test' : 'page'}: ${titleOf(f.now)}${from}`,
    ...(f.step ? [`step ${f.step}${f.sentence ? ` ${f.sentence}` : ''}`] : []),
    ...(f.acted ? [`acted on ${f.acted.ref}${f.acted.box ? ` [${f.acted.box}]` : ''}`] : []),
  ].join(', ');
}

/** What a row of the event stream says: `POST /pay 500`, the message of an error. */
function rowSays(row: WatchRow, rows: WatchRow[]): string {
  if (row.kind === 'net') {
    const sent = rows.find((r) => r.kind === 'net' && r.sub === 'request' && r.id === row.id) ?? row;
    const url = String(row.url ?? sent.url ?? '').replace(/^\w+:\/\/[^/]*/, '');
    return [sent.method, url.slice(0, 80), row.status ?? row.text].filter(Boolean).join(' ');
  }
  return String(row.text ?? row.url ?? row.code ?? '')
    .replace(/\s+/g, ' ')
    .slice(0, 120);
}

/** A row that calls for attention, as the glance says it. */
export function flagLine(
  flag: AttentionFlag,
  rows: WatchRow[] = [],
): { rank: Rank; line: string; by: number } {
  const cause = flag.row.cause;
  const when =
    cause === 'step'
      ? 'started by the step'
      : cause === 'background'
        ? 'in the background'
        : flag.earlier
          ? SINCE
          : 'during the step';
  const says = rowSays(flag.row, rows);
  return {
    rank: flag.rank,
    by: cause === 'background' ? 1 : 0,
    line: `! new ${flag.ptr} ${flag.reason}${says ? `: ${says}` : ''} (${flag.rank}) ${when}`,
  };
}

const more = (n: number, what: string) => `… ${n} more ${what}`;
/** A line of the glance, and the element on the page now it tells of. */
interface Told {
  line: string;
  n?: SNode;
}
/** At most `max` lines, the last of which says how many are left out. */
function cut(lines: Told[], max: number, what: string): Told[] {
  if (lines.length <= max) return lines;
  return max < 1 ? [] : [...lines.slice(0, max - 1), { line: more(lines.length - max + 1, what) }];
}

/** What came up and went again while the step waited: only a page read in between shows it. */
function passing(f: GlanceFacts): Shout[] {
  const out = new Map<string, Shout>();
  let prev = f.before;
  for (const page of f.between ?? []) {
    if (prev && page !== prev)
      for (const s of shoutsBetween(f.rules, prev, page)) {
        const left = s.n && f.now.byRef.get(s.n.ref);
        const same = left && left.level !== 'hidden' && left.text === s.n!.text;
        const waits = f.rules.find((r) => r.id === s.rule)?.gone || (s.n && saysWait(f.rules, s.n));
        if (s.how !== 'gone' && s.n && !same && !waits)
          out.set(`${s.n.ref} ${s.said}`, { ...s, passed: true });
      }
    prev = page;
  }
  return [...out.values()];
}

/** What came, went or changed and calls for no attention, one line each; a new row is one line, not its cells. */
function changeLines(f: GlanceFacts, all: Change[], told: Set<SNode>): Told[] {
  const { before, now, since = SINCE } = f;
  if (!before) return [];
  const lines: Told[] = [];
  const within = (snap: Snapshot, n: SNode) => [n, ...snap.ancestors(n)].some((a) => told.has(a));
  /** The largest new (or gone) part a thing is in that is short enough to read on one line. */
  const partOf = (snap: Snapshot, other: Snapshot, n: SNode): SNode =>
    snap
      .ancestors(n)
      .filter((a) => !other.byRef.has(a.ref) && !isControl(snap, a) && a.text.length <= 160)
      .at(-1) ?? n;
  const parts = new Set<SNode>();
  const grouped = (snap: Snapshot, other: Snapshot, n: SNode, sign: string, word: string) => {
    const part = isControl(snap, n) ? n : partOf(snap, other, n);
    if (parts.has(part)) return;
    parts.add(part);
    const says =
      part === n
        ? lineOf(snap, n, bare)
        : `${part.ref} ${part.role === 'generic' ? 'text' : part.role} ${JSON.stringify(part.text.replace(/\s+/g, ' ').trim())}`;
    lines.push({ line: `${sign} ${word} ${says} ${since}`, n });
  };
  for (const c of all) {
    if (c.kind === 'gone') {
      if (!within(before, c.was)) grouped(before, now, c.was, '-', 'gone');
      continue;
    }
    if (within(now, c.n)) continue;
    if (c.kind === 'added') {
      grouped(now, before, c.n, '+', 'new');
      continue;
    }
    const was = saidOfNode(before, c.was);
    // Only what it says: where it is, and how to reach it, is on its own line.
    const past = was === saidOfNode(now, c.n) ? changedPast(c.was, c.n) : undefined;
    if (c.kind === 'changed' && was === saidOfNode(now, c.n) && !past) continue;
    const says = lineOf(now, c.n, bare);
    lines.push({
      line:
        c.kind === 'moved'
          ? `> moved ${says} ${since}`
          : `~ changed ${says} ${since} (${past ?? `was: ${was}`})`,
      n: c.n,
    });
  }
  return lines;
}

/** The parts that hold many of a kind, by role: what one of them is to a step, and what a line counts. */
const ROWS = { thing: 'Row', counted: 'rows' };
const HOLDERS: Record<string, { thing: string; counted: string }> = {
  table: ROWS,
  grid: ROWS,
  treegrid: ROWS,
  list: { thing: 'List Item', counted: 'items' },
};
/** The parts a page with no control names, at most. */
const PARTS = 3;

/**
 * What a page with no control has to ask for instead: its tables and lists, the longest first, each
 * with how one thing in it is found; else how much text there is.
 */
function heldLines(f: GlanceFacts): string[] {
  const { now } = f;
  const seen = now.inView('human');
  const held = new Map<SNode, Set<SNode>>();
  for (const n of seen) {
    // A row counts by its cells, so a row of titles does not.
    const row = /^(cell|gridcell|rowheader)$/.test(n.role);
    if (!row && n.role !== 'listitem') continue;
    const above = now.ancestors(n);
    const one = row ? above.find((a) => a.role === 'row') : n;
    const part = above.find((a) => HOLDERS[a.role] && (a.role === 'list') !== row);
    if (!one || !part) continue;
    const all = held.get(part);
    if (all) all.add(one);
    else held.set(part, new Set([one]));
  }
  const parts = [...held].filter(([, all]) => all.size > 1).sort((a, b) => b[1].size - a[1].size);
  if (parts.length)
    return parts.slice(0, PARTS).map(([part, all]) => {
      const { thing, counted } = HOLDERS[part.role]!;
      return `${lineOf(now, part, bare)} of ${all.size} ${counted} (${f.find ?? 'find'} 'the ${thing} containing "…"')`;
    });
  const texts = listed(now, { mode: 'human' }).length;
  return [
    texts
      ? `no controls, ${texts} line${texts > 1 ? 's' : ''} of text (${f.rest ?? 'snap'})`
      : 'nothing on it that a person can see',
  ];
}

/**
 * The controls, in the page's order; for a page that has none, what it holds instead. While something
 * modal lies over the page, or covers most of its controls, only its own; while something covers a part
 * of it, its own first. What only a script could reach is counted.
 */
function controlLines(f: GlanceFacts, shown: Set<SNode | undefined>, max: number): string[] {
  const { now } = f;
  const all = listed(now, { mode: 'human' }).filter((n) => isControl(now, n));
  // Told once: when it is asked for, and on a page not seen before.
  const first = f.controls === 'always' || !!f.from || !f.before || !sameDocument(f.before, now);
  const only = all.length || !first ? [] : heldLines(f);
  const overlays = overlaysOf(now);
  const on = (n: SNode) => overlays.some((o) => o === n || o.el.contains(n.el));
  const own = all.filter(on);
  const rest = all.filter((n) => !on(n));
  const covered = rest.filter((n) => n.taker || n.reveal?.some((r) => r.action === 'dismiss'));
  const closed = own.length > 0 && covered.length > rest.length / 2;
  const tell = (closed ? own : [...own, ...rest]).filter((n) => !shown.has(n));
  const scripts = now.nodes.filter((n) => n.level === 'hidden' && isControl(now, n)).length;
  const tail = [
    ...(closed && rest.length ? [`${rest.length} more control${rest.length > 1 ? 's' : ''} behind it`] : []),
    ...(scripts ? [`${scripts} control${scripts > 1 ? 's' : ''} only a script can reach`] : []),
  ];
  const room = max - (tail.length ? 1 : 0);
  // What a person sees now goes before what takes a scroll, where not all of it fits.
  const ordered =
    tell.length > room
      ? [...tell.filter((n) => n.level === 'visible'), ...tell.filter((n) => n.level !== 'visible')]
      : tell;
  return [
    ...only.slice(0, Math.max(0, room)),
    ...cut(
      ordered.map((n) => ({ line: lineOf(now, n, bare) })),
      room,
      `controls (${f.rest ?? 'snap'} lists them all)`,
    ).map((l) => l.line),
    ...(tail.length && max > 0 ? [tail.join('; ')] : []),
  ];
}

/** What differs between the page as it was last seen and now, before it is worded. */
interface Seen {
  shouts: Shout[];
  changes: Told[];
  /** The page is another one, or something on it came, went or changed. */
  changed: boolean;
  /** What changed says to wait: the page's answer is still to come. */
  waits: boolean;
}

export function look(f: GlanceFacts): Seen {
  const { before, now, rules } = f;
  const fresh = !before || !sameDocument(before, now);
  const all = fresh || before === now ? [] : changesBetween(before, now, bare);
  const came = [
    ...(before && before !== now ? shoutsBetween(rules, before, now, fresh ? undefined : all) : []),
    ...passing(f),
  ];
  const told = new Set(came.flatMap((s) => (s.n ? [s.n] : [])));
  const there =
    !before || (f.untold && !fresh) ? shoutsOn(rules, now).filter((s) => !s.n || !told.has(s.n)) : [];
  const changes = changeLines(f, all, told);
  return {
    shouts: [...came, ...there],
    changes,
    changed: fresh || came.some((s) => !s.passed) || changes.length > 0,
    waits: !fresh && saysToWait(rules, before, now, all, came, f.acted?.ref),
  };
}

/** The glance's lines. */
export function glance(f: GlanceFacts, seen = look(f)): string[] {
  const { shouts, changes } = seen;
  const changed = seen.changed || !!f.from;
  const since = f.since ?? SINCE;
  const base = f.baseline && againstBaseline(f.rules, f.now, f.baseline);
  const at = f.baseline && `at this step in ${f.baseline.said}`;

  // What shouts, the worst first; a success that is missing is as bad as an error.
  const loud = [
    ...shouts
      .filter((s) => s.how !== 'gone')
      .map((s) => ({
        rank: s.rank,
        by: 0,
        line: `! ${s.passed ? 'came and went' : s.how} ${s.said} (${s.rank})${s.passed ? ' while the step waited' : s.how === 'there' ? '' : ` ${since}`}`,
      })),
    ...(f.flags ?? []).map((x) => flagLine(x, f.rows)),
    ...(base?.elsewhere
      ? [{ rank: 'error' as const, by: 2, line: `! another page (error) baseline: ${base.elsewhere} ${at}` }]
      : []),
    ...(base?.silent ?? []).map((v) => ({
      rank: v.rank === 'success' ? ('error' as const) : ('info' as const),
      by: 2,
      line: `! missing ${v.said} (${v.rank}) baseline: shown ${at}`,
    })),
  ].sort((a, b) => RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank) || a.by - b.by);

  const quieter: Told[] = [
    ...shouts
      .filter((s) => s.how === 'gone')
      .map((s) => ({ line: `- gone ${s.said} ${since}${s.means ? `: ${s.means}` : ''}` })),
    ...(base?.changed ?? []).map((c) => ({
      line: `~ changed ${lineOf(f.now, c.n, bare)} baseline: ${c.was} ${at}`,
      n: c.n,
    })),
    ...(base?.missing ?? []).map((m) => ({ line: `- missing ${m} baseline: there ${at}` })),
    ...changes,
  ];
  const head = headOf(f);
  if (!changed && !loud.length && !quieter.length && f.controls !== 'always')
    return [`${head}: nothing changed`];

  const lines = [
    head,
    ...loud.slice(0, SHOUTS).map((l) => l.line),
    ...(loud.length > SHOUTS ? [more(loud.length - SHOUTS, 'that shout')] : []),
  ];
  // The changes leave the controls at least half of what is left.
  const room = Math.max(1, Math.ceil((f.lines - lines.length) / 2));
  const kept = cut(quieter, room, `changes (${f.rest ?? 'snap.diff'} lists them all)`);
  lines.push(...kept.map((l) => l.line));
  // A control that a change tells of has its line there.
  const shown = new Set(kept.map((l) => l.n));
  if (f.controls === 'always' || (changed && f.controls !== 'never'))
    lines.push(...controlLines(f, shown, f.lines - lines.length));
  return lines;
}
