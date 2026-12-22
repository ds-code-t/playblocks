// What a cost is, how it is said, and what a run's log says PlayBlocks cost it, summed when somebody
// asks. The record tools and the dashboard's page read the same functions, so this file uses nothing
// of Node (`src/views/lib.ts` serves it).

/** The parts PlayBlocks' own work is counted by, each with its name in a line and what it covers. */
const OWN_PARTS = {
  read: {
    name: 'reading',
    about: 'reading the page from outside: the questions to Chrome, their answers, and what is made of them',
  },
  tree: { name: 'the tree', about: 'writing what was read as markup and building the snapshot from it' },
  find: { name: 'finding', about: 'finding elements in the snapshot, and finding them again' },
  hold: { name: 'holding', about: "holding an element for Playwright's input" },
  keep: {
    name: 'keeping the page',
    about: 'keeping the page as a frame of the run record: its drawing, and packing it',
  },
  picture: { name: 'pictures', about: 'the pictures of a step' },
  bell: {
    name: 'the bell',
    about: 'the bell: listening for what appears while a step acts or waits, and what it reads when it rings',
  },
  watch: {
    name: 'the change log',
    about: "the change feed's stamp, the change log and Chrome's counters",
  },
  write: { name: 'the log', about: 'the log and what is attached to the test' },
} as const;
export type OwnPart = keyof typeof OWN_PARTS;

/** What an account came to: its time in ms (a moment counts once), the same by part, and its DevTools calls. */
export interface Cost {
  ms: number;
  /** The parts of 1 ms and more, the largest first. */
  parts: Partial<Record<OwnPart, number>>;
  calls: number;
  /** The step's budget (ms), where the work went past it. */
  over?: number;
  /** The page's address (no query), where it is another than the phrase's before it. */
  page?: string;
}

/** What was left of the heap (bytes) after a full collection: the lowest of each stretch (`heap.ts`). */
export interface Heap {
  /** The test's own stretches: one, or one for each 50 phrases of a long test. */
  heap: number[];
  /** The stretches right before them in the same process, where each rose and the test's went on rising. */
  before: number[];
}

/** What the test's entry says beside its own cost outside the phrases (`own`). */
interface TestSays extends Partial<Heap> {
  own?: Cost;
  /** PlayBlocks' own work in the whole test (ms): a moment counts once, whichever phrases' it was. */
  all?: number;
}

/** A log entry, as far as a cost is read from it. */
interface LogEntry {
  id: number;
  t?: number;
  k: string;
  p?: number;
  st?: number;
  ms?: number;
  msg: string;
  d?: unknown;
  ref?: string[];
}

/** One phrase's cost, where the log has it. */
export interface PhraseCost {
  own: Cost;
  /** The page it ran on. */
  page?: string;
  st?: number;
  /** Its entry. */
  e?: number;
  t?: number;
}

/** What one step's own phrases cost. A step nested in it says its own. */
interface StepCost extends Cost {
  /** The step's number in the test. */
  st: number;
  title: string;
  /** How long the step took (ms). */
  took: number;
}

/** What a run's log says of PlayBlocks' own cost. */
interface RunCost extends Heap {
  /** How long the test took (ms). */
  took: number;
  /** PlayBlocks' own work in it (ms), a moment counted once; undefined where the log does not say. */
  own?: number;
  calls: number;
  phrases: PhraseCost[];
  /** The steps with phrases of their own, in the test's order. */
  steps: StepCost[];
  /** The pages and pictures kept (bytes), each file once. */
  kept: number;
}

const ownOf = (e: LogEntry): Cost | undefined => (e.d as { own?: Cost } | undefined)?.own;

/** Add costs up: their parts by name, the largest first. */
function sum(costs: Cost[]): Cost {
  const parts = new Map<OwnPart, number>();
  let ms = 0;
  let calls = 0;
  for (const c of costs) {
    ms += c.ms;
    calls += c.calls;
    for (const [p, n] of Object.entries(c.parts)) parts.set(p as OwnPart, (parts.get(p as OwnPart) ?? 0) + n);
  }
  return { ms, parts: Object.fromEntries([...parts].sort((a, b) => b[1] - a[1])), calls };
}

/** What a run's log says PlayBlocks cost it, by step and in all. */
export function runCost(entries: LogEntry[]): RunCost {
  const test = entries.find((e) => e.k === 'test');
  const says = (test?.d ?? {}) as TestSays;
  let page: string | undefined;
  const phrases: PhraseCost[] = [];
  const of = new Map<number, Cost[]>();
  const files = new Map<string, number>();
  for (const e of entries) {
    const bytes = (e.d as { bytes?: number } | undefined)?.bytes;
    if (bytes && e.ref?.[0]) files.set(e.ref[0], bytes);
    const own = e.k === 'phrase' ? ownOf(e) : undefined;
    if (!own) continue;
    page = own.page ?? page;
    phrases.push({ own, page, st: e.st, e: e.id, t: e.t });
    if (e.p !== undefined) of.set(e.p, [...(of.get(e.p) ?? []), own]);
  }
  return {
    took: test?.ms ?? 0,
    own: says.all,
    calls: sum([...phrases.map((p) => p.own), ...(says.own ? [says.own] : [])]).calls,
    phrases,
    steps: entries
      .filter((e) => e.k === 'step' && of.has(e.id))
      .map((e) => ({ st: e.st ?? 0, title: e.msg, took: e.ms ?? 0, ...sum(of.get(e.id)!) })),
    kept: [...files.values()].reduce((a, b) => a + b, 0),
    heap: says.heap ?? [],
    before: says.before ?? [],
  };
}

/** The middle one of some numbers. */
export function middle(numbers: number[]): number | undefined {
  const s = [...numbers].sort((a, b) => a - b);
  const half = s.length >> 1;
  return s.length ? (s.length % 2 ? s[half] : Math.round((s[half - 1] + s[half]) / 2)) : undefined;
}

/** A whole number with a comma at each thousand. */
const whole = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');

/** A time as a person reads it: `340 ms`, `3.1 s`. */
export const timeText = (ms: number): string =>
  ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;

/** A size as a person reads it: `12 kB`, `4.9 MB`. */
export const sizeText = (bytes: number): string =>
  bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.round(bytes / 1000)} kB`;

const mb = (bytes: number): string => String(Math.round(bytes / 1_000_000));

/** What the heap came down to: `66 to 77 MB`; empty where no full collection ran. */
export function heapText(heap: number[]): string {
  if (!heap.length) return '';
  const [low, high] = [mb(Math.min(...heap)), mb(Math.max(...heap))];
  return `${low === high ? low : `${low} to ${high}`} MB`;
}

/** The largest parts of a cost: `the tree 420, reading 310`. A part under a tenth of it is left out. */
export function partsText(c: Cost, most = 3): string {
  return (Object.entries(c.parts) as [OwnPart, number][])
    .filter(([, ms]) => ms * 10 >= c.ms)
    .slice(0, most)
    .map(([p, ms]) => `${OWN_PARTS[p]?.name ?? p} ${whole(ms)}`)
    .join(', ');
}

/** A cost in a line: `1,009 ms of its own work: the tree 420, reading 310; 64 calls`. */
export function costText(c: Cost): string {
  const parts = partsText(c);
  return `${whole(c.ms)} ms of its own work${parts ? `: ${parts}` : ''}; ${c.calls} call${c.calls === 1 ? '' : 's'}`;
}

/** A run in a line: `3.1 s of 22.0 s · kept 4.9 MB · memory 66 to 77 MB`. */
export function runCostText(c: RunCost): string {
  return [
    c.own === undefined ? '' : `${timeText(c.own)} of ${timeText(c.took)}`,
    c.kept ? `kept ${sizeText(c.kept)}` : '',
    c.heap.length ? `memory ${heapText(c.heap)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * How far the heap climbed: the longest rise, one stretch after another, that ends in one of the
 * test's own stretches (or, live, in the last one of the process).
 */
export function climbOf(h: Heap): { lows: number[]; bytes: number } {
  const all = [...h.before, ...h.heap];
  let best: number[] = [];
  let run: number[] = [];
  all.forEach((low, i) => {
    run = run.length && low > run.at(-1)! ? [...run, low] : [low];
    if ((i >= h.before.length || !h.heap.length) && run.length > best.length) best = run;
  });
  return { lows: best, bytes: best.length ? best.at(-1)! - best[0] : 0 };
}
