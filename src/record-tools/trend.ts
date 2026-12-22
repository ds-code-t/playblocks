// Baselines, the trend of one test, and export. The index stores none of this: a tag is on the
// record, and a script version is the hash of the steps the record already has.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  diverge,
  type DiffStep,
  type Entry,
  harOf,
  type HarRow,
  otelOf,
  perfettoOf,
  readLog,
  type RunRecord,
  scriptVersion,
  findLaunch,
  listLaunches,
  listRecords,
  resultsDir,
  runOf,
} from '../records/index.ts';
import { runCost } from '../own/index.ts';
import { defineOp, PbError } from '../registry/index.ts';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

/** Step rows from a log, with no sentence or definition hash (the log does not keep them). */
export function loggedSteps(entries: Entry[]): DiffStep[] {
  return entries
    .filter((e) => e.k === 'step')
    .map((s) => ({
      key: s.key ?? s.msg,
      title: s.msg,
      ok: s.ok !== false,
      ms: s.ms ?? 0,
      ...(s.ok === false ? { err: s.msg } : {}),
    }));
}

/**
 * The record's steps (they carry the hashes) with the log's outcome laid on top.
 * A log-only step is appended. With no log, the record stands.
 */
export function stepsFrom(r: RunRecord, entries?: Entry[]): DiffStep[] {
  const logged = loggedSteps(entries ?? []);
  const fromRecord: DiffStep[] = r.steps.map((s) => ({
    key: s.id ?? `${s.file ?? ''}:${s.line ?? 0}:${s.hash ?? ''}`,
    title: s.title,
    ok: s.ok,
    ms: s.ms,
    ...(s.hash ? { hash: s.hash } : {}),
    ...(s.err ? { err: s.err } : {}),
  }));
  if (!logged.length) return fromRecord;
  if (!fromRecord.length) return logged;
  // Both have the steps in the order they began: of a line that ran several times each takes the next.
  const left = [...logged];
  const out = fromRecord.map((s) => {
    const i = left.findIndex((x) => x.key === s.key);
    if (i < 0) return s;
    const [log] = left.splice(i, 1);
    return {
      key: s.key,
      title: log.title && log.title !== s.key ? log.title : s.title,
      ok: log.ok,
      ms: log.ms,
      ...(s.hash ? { hash: s.hash } : {}),
      ...(log.err ? { err: log.err } : {}),
    };
  });
  return [...out, ...left];
}

/** last-pass, golden, or rolling:N (the Nth earlier pass, 1 being the last). */
export function pickBaseline(results: string, r: RunRecord, kind: string): RunRecord | undefined {
  return chooseBaseline(listRecords(results), r, kind);
}

/** The same, from records read already. */
export function chooseBaseline(
  records: RunRecord[],
  r: Pick<RunRecord, 'id' | 'test' | 'startedAt'>,
  kind: string,
): RunRecord | undefined {
  const all = records.filter((x) => x.test.id === r.test.id && x.id !== r.id);
  if (kind === 'golden') {
    const gold = all
      .filter((x) => (x.tags ?? []).includes('golden'))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return gold.find((x) => x.startedAt < r.startedAt) ?? gold[0];
  }
  const passes = all
    .filter((x) => x.status === 'passed' && x.startedAt < r.startedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  if (kind === 'last-pass') return passes[0];
  const n = /^rolling:(\d+)$/.exec(kind);
  if (!n) return undefined;
  return passes[Number(n[1]) - 1];
}

export function baselineKind(raw: string | undefined): string {
  const kind = raw ?? 'last-pass';
  if (kind === 'last-pass' || kind === 'golden' || /^rolling:[1-9]\d*$/.test(kind)) return kind;
  throw new PbError('E_INPUT', `baseline "${raw}" is not last-pass, golden, or rolling:N`, {
    possibleCause: 'the baseline may be last-pass, golden, or rolling:N',
  });
}

/** Lines a diff adds once both step lists are known. Empty when there is nothing to say. */
export function definitionLines(a: DiffStep[], b: DiffStep[]): string[] {
  const d = diverge(a, b);
  const lines = [`script ${d.versionA} vs ${d.versionB}`];
  if (d.otherDefinition) lines.push('baseline is of another definition');
  if (d.added.length) lines.push(`added: ${d.added.join(', ')}`);
  if (d.removed.length) lines.push(`removed: ${d.removed.join(', ')}`);
  if (d.changed.length) lines.push(`changed: ${d.changed.join(', ')}`);
  if (d.diverge) lines.push(`diverges at step ${d.diverge.step} ${d.diverge.title} (${d.diverge.why})`);
  return lines;
}

function recordFile(results: string, r: RunRecord): string {
  return join(results, r.id, 'record.json');
}

export const runsBaseline = defineOp({
  name: 'runs.baseline',
  group: 'records',
  guide: { layer: 'compare', rank: 2, next: '`runs_diff --baseline golden`' },
  summary: 'Mark a run as the golden baseline, or clear that mark. The mark is a tag on the record',
  tags: { ...tags, effect: 'write' },
  params: {
    run: { type: 'string', required: true, pos: 0 },
    action: {
      type: 'string',
      required: true,
      pos: 1,
      enum: ['set', 'clear'],
      desc: 'set the mark, or clear it',
    },
    tag: { type: 'string', default: 'golden' },
  },
  async run(i: { run: string; action: string; tag: string }, ctx) {
    if (i.action !== 'set' && i.action !== 'clear')
      throw new PbError('E_INPUT', 'action must be set or clear', {
        possibleCause: 'the action may be set or clear',
      });
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const file = recordFile(results, r);
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { tags?: string[] };
    const tagsNow = new Set(raw.tags ?? []);
    if (i.action === 'set') tagsNow.add(i.tag);
    else tagsNow.delete(i.tag);
    raw.tags = [...tagsNow];
    writeFileSync(file, JSON.stringify(raw));
    return { run: r.id, tags: raw.tags };
  },
});

export const runsBeside = defineOp({
  name: 'runs.beside',
  group: 'records',
  guide: { layer: 'compare', rank: 4, next: '`runs_diff` with the one to compare with' },
  summary:
    "The other runs of a run's test that it is compared with: the latest, the last pass before it and the golden run, each by its id",
  tags,
  params: { run: { type: 'string', required: true, pos: 0 } },
  async run(i: { run: string }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const all = listRecords(results);
    const latest = all
      .filter((x) => x.test.id === r.test.id && x.id !== r.id)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    const pass = chooseBaseline(all, r, 'last-pass');
    const golden = chooseBaseline(all, r, 'golden');
    return {
      run: r.id,
      ...(latest ? { latest: latest.id } : {}),
      ...(pass ? { pass: pass.id } : {}),
      ...(golden ? { golden: golden.id } : {}),
    };
  },
});

export const runsTrend = defineOp({
  name: 'runs.trend',
  group: 'records',
  guide: { layer: 'compare', rank: 3, next: '`runs_diff` on the first fail in that table' },
  summary:
    "One test over its last runs: result, duration, PlayBlocks' own work in it (own), script version, commit, and where it diverged",
  tags,
  params: {
    test: { type: 'string', required: true, pos: 0, desc: 'a test id, or the start of one' },
    last: { type: 'number', default: 8 },
    tok: { type: 'number', default: 500 },
  },
  async run(i: { test: string; last: number; tok: number }, ctx) {
    const { reply } = await import('./logtools.ts');
    const results = resultsDir(ctx.cwd);
    const rows = listRecords(results)
      .filter((r) => r.test.id === i.test || r.test.id.startsWith(i.test))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, Math.max(1, i.last));
    if (!rows.length)
      throw new PbError('E_NOT_FOUND', `no runs of "${i.test}"`, {
        possibleCause: 'the id may be a test id (records list shows them)',
      });
    const launches = new Map(listLaunches(results).map((l) => [l.id, l]));
    const commitOf = (id: string) => (launches.get(id)?.git?.commit ?? '').slice(0, 7);
    const lines = rows.map((r) => {
      const log = readLog(join(results, r.id));
      const steps = stepsFrom(r, log);
      const commit = commitOf(r.launch);
      const { own } = runCost(log);
      return `${r.id} ${r.status} ${r.ms}ms${own === undefined ? '' : ` own:${own}ms`} script:${scriptVersion(steps)}${commit ? ` commit:${commit}` : ''}`;
    });
    const newestFail = rows.find((r) => r.status !== 'passed' && r.status !== 'skipped');
    const passBefore = newestFail
      ? rows.find((r) => r.status === 'passed' && r.startedAt < newestFail.startedAt)
      : undefined;
    if (newestFail && passBefore) {
      const d = diverge(
        stepsFrom(newestFail, readLog(join(results, newestFail.id))),
        stepsFrom(passBefore, readLog(join(results, passBefore.id))),
      );
      const ca = commitOf(newestFail.launch);
      const cb = commitOf(passBefore.launch);
      const diff = launches.get(newestFail.launch)?.git?.diffFile;
      const what = [
        ca && cb && ca !== cb ? `commit ${cb}..${ca}` : '',
        diff ? `diff ${diff}` : '',
        d.changed.length ? `changed ${d.changed.join(', ')}` : '',
        d.added.length ? `added ${d.added.join(', ')}` : '',
        d.removed.length ? `removed ${d.removed.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('; ');
      lines.push(
        `between ${passBefore.id} and ${newestFail.id}: ${what || 'the same steps'}${d.diverge ? `; diverges at step ${d.diverge.step} (${d.diverge.why})` : ''}`,
      );
    }
    return reply(lines, i.tok);
  },
});

const METHOD = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/;

function harRows(entries: Entry[]): HarRow[] {
  const rows: HarRow[] = [];
  for (const e of entries) {
    if (e.k !== 'net' && e.src !== 'net') continue;
    const d = (e.d ?? {}) as {
      url?: string;
      method?: string;
      status?: number;
      headers?: Record<string, string>;
      ms?: number;
    };
    const url = d.url ?? e.msg.match(/https?:\/\/\S+/)?.[0];
    if (!url) continue;
    rows.push({
      url: url.replace(/[",)]+$/, ''),
      ...(d.method || METHOD.test(e.msg) ? { method: d.method ?? e.msg.slice(0, e.msg.indexOf(' ')) } : {}),
      ...(typeof d.status === 'number' ? { status: d.status } : {}),
      ...(d.headers ? { headers: d.headers } : {}),
      ...(typeof d.ms === 'number' ? { ms: d.ms } : {}),
    });
  }
  return rows;
}

export const exportHar = defineOp({
  name: 'export.har',
  group: 'records',
  guide: { layer: 'devtools', rank: 19 },
  summary:
    'Write a HAR of one run beside the run and return its path: the file is the result, not the reply. Secret headers are redacted. No network call',
  tags,
  params: { run: { type: 'string', required: true, pos: 0 } },
  async run(i: { run: string }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const rows = harRows(readLog(join(results, r.id)));
    const file = join(results, r.id, 'export.har');
    mkdirSync(join(results, r.id), { recursive: true });
    writeFileSync(file, JSON.stringify(harOf(rows, r.startedAt)));
    return { file, entries: rows.length };
  },
});

export const exportPerfetto = defineOp({
  name: 'export.perfetto',
  group: 'records',
  guide: { layer: 'devtools', rank: 21 },
  summary:
    'Write a Perfetto trace (Trace Event JSON, trace.perfetto.json beside the run or launch) of a run or a launch: steps, phrases and calls as nested slices, logs as instants, a lane per run; open it in ui.perfetto.dev. No network call',
  tags,
  params: { run: { type: 'string', required: true, pos: 0, desc: 'a run id or a launch id' } },
  async run(i: { run: string }, ctx) {
    const results = resultsDir(ctx.cwd);
    const launch = listLaunches(results).find((l) => l.id === i.run);
    const runs = launch ? listRecords(results, launch.id) : [runOf(results, i.run)];
    if (!runs.length) throw new PbError('E_NOT_FOUND', `no runs in "${i.run}"`);
    const dir = join(results, launch ? launch.id : runs[0].id);
    mkdirSync(dir, { recursive: true });
    const trace = perfettoOf(
      runs.map((r) => ({
        id: r.id,
        title: r.test.title,
        startedAt: r.startedAt,
        entries: readLog(join(results, r.id)),
      })),
    );
    const file = join(dir, 'trace.perfetto.json');
    writeFileSync(file, JSON.stringify(trace));
    return { file, runs: runs.length, events: trace.traceEvents.length, open: 'https://ui.perfetto.dev' };
  },
});

export const exportOtel = defineOp({
  name: 'export.otel',
  group: 'records',
  guide: { layer: 'devtools', rank: 20 },
  summary:
    'Write OTLP-JSON traces and logs for a run or a launch beside it and return the path. No network call',
  tags,
  params: { run: { type: 'string', required: true, pos: 0, desc: 'a run id or a launch id' } },
  async run(i: { run: string }, ctx) {
    const results = resultsDir(ctx.cwd);
    const launch = listLaunches(results).find((l) => l.id === i.run);
    let runs: RunRecord[];
    if (launch) runs = listRecords(results, launch.id);
    else {
      try {
        runs = [runOf(results, i.run)];
      } catch (e) {
        if (!(e instanceof PbError) || e.code !== 'E_NOT_FOUND') throw e;
        runs = listRecords(results, findLaunch(results, i.run).id);
      }
    }
    if (!runs.length)
      throw new PbError('E_NOT_FOUND', `no runs in "${i.run}"`, {
        possibleCause: 'the id may be a run or a launch (records list shows them)',
      });
    const exactRun = runs.length === 1 && runs[0].id === i.run;
    const dir = join(results, exactRun ? runs[0].id : runs[0].launch);
    mkdirSync(dir, { recursive: true });
    const traces: unknown[] = [];
    const logs: unknown[] = [];
    for (const r of runs) {
      const entries = readLog(join(results, r.id));
      const steps = r.steps.map((s) => ({
        title: s.title,
        ms: s.ms,
        ok: s.ok,
        ...(s.err ? { err: s.err } : {}),
        ...(s.file ? { file: s.file } : {}),
        ...(s.line ? { line: s.line } : {}),
        ...(s.cat === 'agent' ? { tool: s.title } : {}),
      }));
      const built = otelOf(
        { id: r.id, title: r.test.title, ms: r.ms, startedAt: r.startedAt },
        steps,
        entries
          .filter((e) => e.k !== 'step' && e.k !== 'test')
          .map((e) => ({ ms: e.t, msg: e.msg, ...(e.st ? { step: e.st } : {}) })),
      );
      traces.push(built.traces);
      logs.push(built.logs);
    }
    const traceFile = join(dir, 'otel-traces.json');
    const logFile = join(dir, 'otel-logs.json');
    // A launch is a list, even of one run. Naming one run writes one document.
    writeFileSync(traceFile, JSON.stringify(exactRun ? traces[0] : traces));
    writeFileSync(logFile, JSON.stringify(exactRun ? logs[0] : logs));
    return { traces: traceFile, logs: logFile, runs: runs.length };
  },
});
