// One window on the timeline: logs, calls, signals, pictures, snapshots and steps, ordered by time.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { type Entry, readLog, spans } from '../records/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import { failureComposite, lastPass, ptrOf, reply, runOf } from './logtools.ts';
import { categoryTokens, entryInCategory, stepIndexes } from './sentence.ts';
import { resultsDir } from './store.ts';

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

/** Rows inside `[at - before, at + after]`, ordered by time. Kinds limit which sources are kept. */
export function mergeWindow(
  entries: Entry[],
  signals: SignalRow[],
  opts: { at: number; before: number; after: number; kinds: string[]; run: string },
): WindowRow[] {
  const want = new Set(opts.kinds);
  const from = opts.at - opts.before;
  const to = opts.at + opts.after;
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

function signalsOf(dir: string, run: string): SignalRow[] {
  const file = join(dir, 'signals.jsonl');
  if (!existsSync(file)) return [];
  const out: SignalRow[] = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const h = JSON.parse(line) as { t?: number; at?: string; sig?: string; m?: string; st?: number };
    const t = typeof h.t === 'number' ? h.t : 0;
    out.push({
      t,
      ptr: h.at ? `${run}/${h.at}` : `${run}/signal`,
      text: `${h.sig ?? 'signal'}${h.m ? `: ${h.m}` : ''}`,
    });
  }
  return out;
}

function anchorOf(entries: Entry[], at: string, run: string): number {
  if (at === 'failure') {
    const step = entries.find((e) => e.k === 'step' && e.ok === false);
    const err = entries.find((e) => e.k === 'error' || e.lvl === 'error');
    const hit = step ?? err;
    if (!hit)
      throw new PbError('E_INPUT', `${run} has no failure`, { possibleCause: 'the run may have passed' });
    return hit.t;
  }
  const entry = /^e(\d+)$/.exec(at) ?? /\/e(\d+)$/.exec(at);
  if (entry) {
    const id = Number(entry[1]);
    const hit = entries.find((e) => e.id === id);
    if (!hit)
      throw new PbError('E_INPUT', `${run} has no entry e${id}`, {
        possibleCause: 'the pointer may name an entry in another run',
      });
    return hit.t;
  }
  const time = /^(?:t)?(\d+)$/.exec(at) ?? /\/t(\d+)/.exec(at);
  if (time) return Number(time[1]);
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
    'One window on the timeline around a failure, a pointer or a time: logs, calls, signals, pictures and steps, in order. --back moves the window to where the run diverged from the last pass',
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
    let entries = readLog(dir);
    if (i.sentence) {
      const steps = stepIndexes(entries, i.sentence);
      entries = entries.filter((e) => e.st !== undefined && steps.has(e.st));
    }
    if (i.category) {
      const tokens = categoryTokens(i.category);
      entries = entries.filter((e) => entryInCategory(e, tokens));
    }
    let at = anchorOf(entries.length ? entries : readLog(dir), i.at, r.id);
    if (i.back) {
      const other = lastPass(ctx.cwd, results, r);
      if (other) {
        const steps = (es: Entry[]) =>
          es.filter((e) => e.k === 'step').map((s) => ({ key: s.key ?? s.msg, tpls: [] as string[] }));
        const full = readLog(dir);
        const theirs = other.entries
          ? steps(other.entries)
          : (other.hist?.steps ?? []).map((s) => ({ key: s.key ?? '', tpls: s.tpls }));
        const n = divergeAt(steps(full), theirs);
        const step = full.filter((e) => e.k === 'step')[(n ?? 0) - 1];
        if (step) at = step.t;
      }
    }
    const kinds = i.kinds?.length ? i.kinds : ['logs', 'calls', 'signals', 'pictures', 'snapshots', 'steps'];
    const rows = mergeWindow(entries, signalsOf(dir, r.id), {
      at,
      before: i.before,
      after: i.after,
      kinds,
      run: r.id,
    });
    const comp =
      kinds.includes('pictures') || kinds.includes('snapshots')
        ? await failureComposite(dir, ptrOf(r))
        : undefined;
    if (comp) {
      const fail = readLog(dir).find((e) => e.k === 'error' || (e.k === 'step' && e.ok === false));
      const t = fail?.t ?? at;
      if (t >= at - i.before && t <= at + i.after) {
        // One row: the snapshot's structure and its picture, so a hit carries both pointers.
        rows.push({
          t,
          kind: 'snapshots',
          ptr: comp.snap,
          text: `${comp.img ? `${comp.img} ` : ''}${comp.head.slice(0, 160)}`,
        });
        rows.sort((a, b) => a.t - b.t || a.ptr.localeCompare(b.ptr));
      }
    }
    const lines = rows.length
      ? rows.map((row) => `t=${row.t} kind=${row.kind} ${row.ptr} ${row.text}`)
      : ['nothing in that window'];
    return reply(lines, i.tok, rows[0] ? `log.get ${rows[0].ptr}` : `runs.cause ${r.id}`);
  },
});
