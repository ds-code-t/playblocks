// One window on the timeline: logs, calls, signals, pictures, snapshots and steps, ordered by time.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { type Entry, type Hit, readLog, spans } from '../records/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import { failureComposite, lastPass, reply } from './logtools.ts';
import { categoryTokens, entryInCategory, stepIndexes } from './sentence.ts';
import { nameOf, resultsDir, runOf } from './store.ts';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

interface WindowRow {
  t: number;
  kind: string;
  ptr: string;
  text: string;
}

const KIND_OF: Record<string, string> = {
  log: 'logs',
  error: 'logs',
  console: 'logs',
  pageerror: 'logs',
  note: 'logs',
  call: 'calls',
  net: 'calls',
  step: 'steps',
  shot: 'pictures',
  signal: 'signals',
};

interface SignalRow {
  t: number;
  ptr: string;
  text: string;
}

/** Rows inside `[from, to]`, ordered by time. Kinds limit which sources are kept. */
export function mergeWindow(
  entries: Entry[],
  signals: SignalRow[],
  opts: { from: number; to: number; kinds: string[]; run: string },
): WindowRow[] {
  const want = new Set(opts.kinds);
  const { from, to } = opts;
  const rows: WindowRow[] = [];
  for (const e of entries) {
    const kind = KIND_OF[e.k];
    if (!kind || !want.has(kind)) continue;
    if (e.t < from || e.t > to) continue;
    const ptr = e.k === 'shot' && e.ref?.[0]?.startsWith('img:') ? e.ref[0] : `${opts.run}/e${e.id}`;
    rows.push({ t: e.t, kind, ptr, text: e.msg });
  }
  if (want.has('signals')) {
    for (const s of signals) {
      if (s.t < from || s.t > to) continue;
      rows.push({ t: s.t, kind: 'signals', ptr: s.ptr, text: s.text });
    }
  }
  rows.sort((a, b) => a.t - b.t || a.ptr.localeCompare(b.ptr));
  return rows;
}

/** The 1-based step where this run first differs from the last pass. A different key is only here. */
export function divergeAt(
  ours: { key: string; tpls: string[] }[],
  theirs: { key: string; tpls: string[] }[],
): number | undefined {
  const sp = spans(ours, theirs);
  return sp.differ[0] ?? sp.onlyHere[0];
}

/** When an entry ended: a step or a call covers the time it took. */
const endOf = (e: Entry): number => e.t + (e.ms ?? 0);

/**
 * The run's signals as rows, each at the time of what it was seen in and pointing at it: its log
 * entry, else its picture, else the run (`signals.first`).
 */
function signalsOf(dir: string, run: string, entries: Entry[]): SignalRow[] {
  const file = join(dir, 'signals.jsonl');
  if (!existsSync(file)) return [];
  const out: SignalRow[] = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const h = JSON.parse(line) as Hit;
    const st = Array.isArray(h.st) ? h.st[0] : h.st;
    const seenIn =
      entries.find((e) => h.at === `e${e.id}`) ??
      entries.find((e) => h.img && e.k === 'shot' && e.ref?.includes(h.img)) ??
      entries.find((e) => e.k === 'step' && e.st === st);
    out.push({
      t: h.t ?? seenIn?.t ?? 0,
      ptr: h.at ? `${run}/${h.at}` : (h.img ?? run),
      text: `${h.sig}${h.m ? `: ${h.m}` : ''}`,
    });
  }
  return out;
}

/** What a window is around: a stretch of time, and the entry it is told by. */
interface Anchor {
  from: number;
  to: number;
  entry?: Entry;
}

const around = (e: Entry): Anchor => ({ from: e.t, to: endOf(e), entry: e });

function anchorOf(entries: Entry[], at: string, run: string): Anchor {
  if (at === 'failure') {
    const step = entries.find((e) => e.k === 'step' && e.ok === false);
    const err = entries.find((e) => (step ? e.k === 'error' && e.p === step.id : e.lvl === 'error'));
    const hit = step ?? err ?? entries.find((e) => e.k === 'error');
    if (!hit)
      throw new PbError('E_INPUT', `${run} has no failure`, { possibleCause: 'the run may have passed' });
    // The failing step from its start (a check may have waited for seconds) to its error.
    return { from: hit.t, to: Math.max(endOf(hit), err ? endOf(err) : 0), entry: err ?? hit };
  }
  const entry = /^e(\d+)$/.exec(at) ?? /\/e(\d+)$/.exec(at);
  if (entry) {
    const id = Number(entry[1]);
    const hit = entries.find((e) => e.id === id);
    if (!hit)
      throw new PbError('E_INPUT', `${run} has no entry e${id}`, {
        possibleCause: 'the pointer may name an entry in another run',
      });
    return around(hit);
  }
  const time = /^(?:t)?(\d+)$/.exec(at) ?? /\/t(\d+)/.exec(at);
  if (time) return { from: Number(time[1]), to: Number(time[1]) };
  throw new PbError('E_INPUT', `"${at}" is not a failure, a pointer or a time`, {
    possibleCause: 'the anchor may be failure, e12, or a number of milliseconds',
  });
}

export const runsWindow = defineOp({
  name: 'runs.window',
  group: 'records',
  guide: {
    layer: 'isolate',
    rank: 4,
    next: '`state_digest` or `signals_first` when the question is what an earlier step left behind',
  },
  summary:
    'One window on the timeline around a failure (its step from start to error), a pointer or a time: logs, calls, signals, pictures and steps, in order. --back moves the window to where the run diverged from the last pass',
  tags,
  params: {
    run: { type: 'string', required: true, pos: 0 },
    at: { type: 'string', required: true, desc: 'failure, a pointer (e12 or r1/e12), or milliseconds' },
    before: { type: 'number', default: 2000, desc: 'ms before the anchor' },
    after: { type: 'number', default: 500, desc: 'ms after the anchor' },
    kinds: { type: 'strings', desc: 'logs, calls, signals, pictures, snapshots, steps (default: all)' },
    back: { type: 'boolean', desc: 'anchor on the step that diverged from the last pass' },
    sentence: { type: 'string', desc: 'only entries of the step this sentence reads as' },
    category: { type: 'string', desc: 'error, network, console, signal, call or pw' },
    tok: { type: 'number', default: 800 },
  },
  async run(
    i: {
      run: string;
      at: string;
      before: number;
      after: number;
      kinds?: string[];
      back?: boolean;
      sentence?: string;
      category?: string;
      tok: number;
    },
    ctx,
  ) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const dir = join(results, r.id);
    const name = nameOf(results, r);
    let entries = readLog(dir);
    if (i.sentence) {
      const steps = stepIndexes(entries, i.sentence);
      entries = entries.filter((e) => e.st !== undefined && steps.has(e.st));
    }
    if (i.category) {
      const tokens = categoryTokens(i.category);
      entries = entries.filter((e) => entryInCategory(e, tokens));
    }
    const full = readLog(dir);
    let anchor = anchorOf(entries.length ? entries : full, i.at, r.id);
    if (i.back) {
      const other = lastPass(ctx.cwd, results, r);
      if (other) {
        const steps = (es: Entry[]) =>
          es.filter((e) => e.k === 'step').map((s) => ({ key: s.key ?? s.msg, tpls: [] as string[] }));
        const theirs = other.entries
          ? steps(other.entries)
          : (other.hist?.steps ?? []).map((s) => ({ key: s.key ?? '', tpls: s.tpls }));
        const n = divergeAt(steps(full), theirs);
        const step = full.filter((e) => e.k === 'step')[(n ?? 0) - 1];
        if (step) anchor = around(step);
      }
    }
    const kinds = i.kinds?.length ? i.kinds : ['logs', 'calls', 'signals', 'pictures', 'snapshots', 'steps'];
    const from = anchor.from - i.before;
    const to = anchor.to + i.after;
    const rows = mergeWindow(entries, signalsOf(dir, name, full), { from, to, kinds, run: name });
    const comp =
      kinds.includes('pictures') || kinds.includes('snapshots')
        ? await failureComposite(dir, name)
        : undefined;
    let failed: string | undefined;
    if (comp) {
      const fail = full.find((e) => e.k === 'step' && e.ok === false) ?? full.find((e) => e.k === 'error');
      const t = fail ? endOf(fail) : anchor.to;
      if (t >= from && t <= to) {
        // One row: the page kept at the failure, whose pointer gives its structure and its picture.
        rows.push({ t, kind: 'snapshots', ptr: comp.snap, text: comp.head.slice(0, 160) });
        rows.sort((a, b) => a.t - b.t || a.ptr.localeCompare(b.ptr));
        if (comp.picture) failed = `shots.get ${comp.snap} --as file`;
      }
    }
    const lines = rows.length
      ? rows.map((row) => `t=${row.t} kind=${row.kind} ${row.ptr} ${row.text}`)
      : ['nothing in that window'];
    const next = [
      ...(anchor.entry ? [`log.get ${name}/e${anchor.entry.id} --around 3`] : []),
      ...(failed ? [failed] : []),
    ];
    return reply(lines, i.tok, next.join(' | ') || `runs.cause ${name}`);
  },
});
