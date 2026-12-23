// The tools agents read run logs with: layered logs with reusable query tools. Every reply is short
// lines that end in pointers, with its size and the exact next call as its last lines. The ladder is
// the tool order: runs.summary, then log.tree or log.find or search.text, then log.get, then log.deep
// and shots.get.
//
// Searching is a scan of the plain files (no full-text index): quote styles as
// in steps ("exact case", 'any case', /regex/), plain words in any case.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  DEFAULT_SIGNALS,
  decodePicture,
  effectiveSignals,
  type Entry,
  entryLine,
  compareGrids,
  gridOf,
  regionDiff,
  type Hit,
  type HistoryRun,
  openHistory,
  readLog,
  type RunRecord,
  callsNow,
  failedStep,
  momentAt,
  momentsOf,
  pct,
  pictureOfStep,
  placesOf,
  scanLog,
  scanOwn,
  scanText,
  shotFile,
  type SignalDef,
  spans,
  STEP_PICTURE,
  VISUAL_DEFAULTS,
  firstOfTab,
  listLaunches,
  listRecords,
  inRun,
  ptrOf,
  RUN_REF,
  resultsDir,
  runOf,
  readScreen,
  repeats,
  type Said,
  saidOn,
  type ScreenWords,
} from '../records/index.ts';
import { runCost } from '../own/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import {
  baselineKind,
  definitionLines,
  exportHar,
  exportOtel,
  exportPerfetto,
  loggedSteps,
  pickBaseline,
  runsBaseline,
  runsBeside,
  runsTrend,
  stepsFrom,
} from './trend.ts';
import { matcherOf } from '../search-core/index.ts';
import { runsOwn } from './owncost.ts';
import { failureOf, inTabOf, looksAtFailure, newOnPage, onNone, pageAfter, pagesOf } from './pages.ts';
import { categoryTokens, entryInCategory, stepIndexes } from './sentence.ts';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

/** A reply: lines within a token budget (characters / 4), then "+N more · next: ..." and its size. */
export function reply(lines: string[], tok: number, next?: string): string[] {
  const max = Math.max(200, tok * 4);
  const out: string[] = [];
  let used = 0;
  for (const l of lines) {
    if (used + l.length + 1 > max) break;
    out.push(l);
    used += l.length + 1;
  }
  if (out.length < lines.length)
    out.push(`+${lines.length - out.length} more${next ? ` · next: ${next}` : ''}`);
  else if (next) out.push(`next: ${next}`);
  out.push(`~${Math.ceil(out.join('\n').length / 4)} tok`);
  return out;
}

/** "r1a2b/e212" or "e212" with a run: the run and the entry id. */
function splitRef(ref: string, run?: string): { run: string; id?: number; deep?: boolean } {
  const named = inRun(ref);
  const m = /^([ed])(\d+)$/.exec(named.at ?? ref);
  if (!m) return { run: ref };
  return { run: named.at ? named.run : (run ?? ''), id: Number(m[2]), deep: m[1] === 'd' };
}

const dirOf = (results: string, r: RunRecord) => join(results, r.id);

function jsonl<T>(file: string): T[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .flatMap((l) => {
      try {
        return [JSON.parse(l) as T];
      } catch {
        return [];
      }
    });
}

/** The project's own frames first; tool frames folded. */
function show(e: Entry, run: string, expand = false): string[] {
  const out = [entryLine(e, run)];
  if (e.d !== undefined) {
    const d = e.d as Record<string, unknown>;
    const text = typeof d.stack === 'string' ? d.stack : JSON.stringify(d);
    out.push(...(expand ? text : text.slice(0, 600)).split('\n').map((l) => `  ${l}`));
  }
  if (e.ref?.length) out.push(`  refs: ${e.ref.join(' ')}`);
  return out;
}

function launchOf(results: string, ref?: string): { id: string } {
  const all = listLaunches(results);
  if (!all.length)
    throw new PbError('E_NOT_FOUND', 'no runs yet', { possibleCause: 'no tests may have run here yet' });
  if (!ref) return all[0];
  const l = all.find((x) => x.id === ref || x.id.startsWith(ref));
  if (!l)
    throw new PbError('E_NOT_FOUND', `no launch "${ref}"`, { candidates: all.slice(0, 5).map((x) => x.id) });
  return l;
}

function runsIn(results: string, scope: { run?: string; test?: string; launch?: string }): RunRecord[] {
  if (scope.run) return [runOf(results, scope.run)];
  const launch = launchOf(results, scope.launch).id;
  return listRecords(results, launch).filter(
    (r) => !scope.test || r.test.title.includes(scope.test) || r.test.id.startsWith(scope.test),
  );
}

const runsSummary = defineOp({
  name: 'runs.summary',
  group: 'records',
  summary:
    'Start here: a launch in a few lines (failed tests, failure groups, signals), or one test with its failing step, first signs, baseline differences and next calls',
  example: 'npx playblocks runs.summary --run r42',
  tags,
  params: {
    run: { type: 'string', desc: RUN_REF },
    launch: { type: 'string', desc: 'a launch (default: the newest)' },
    status: { type: 'string', desc: 'only tests with this status' },
    tok: { type: 'number', default: 400, desc: 'reply budget in tokens' },
  },
  async run(i: { run?: string; launch?: string; status?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    if (i.run) {
      const r = runOf(results, i.run);
      const s = (r as RunRecord & { summary?: Record<string, unknown> }).summary;
      if (!s)
        return reply(
          [`${r.status.toUpperCase()} ${r.test.title} ${ptrOf(r)} (its record holds no summary)`],
          i.tok,
          `log.find ${ptrOf(r)}`,
        );
      const page = newAtFailure(ctx.cwd, results, r);
      const lines = [
        `${String(s.status).toUpperCase()} ${r.test.title}  ${(r.ms / 1000).toFixed(1)}s  ${ptrOf(r)}`,
        `  ${s.line}`,
        ...(page ? [`  ${page}`] : []),
      ];
      for (const f of (s.first as { sig: string; step?: unknown; at?: string; img?: string }[]) ?? [])
        lines.push(
          `  first sign: ${f.sig} at step ${Array.isArray(f.step) ? f.step.join(' to ') : (f.step ?? '?')} (${[f.at, f.img].filter(Boolean).join(', ')})`,
        );
      for (const k of ['baseline', 'group', 'visual'])
        if (s[k]) lines.push(`  ${k === 'visual' ? 'visual: ' : ''}${s[k]}`);
      if ((s.notChecked as string[])?.length)
        lines.push(`  not checked: ${(s.notChecked as string[]).join(', ')}`);
      const more = [...looksAtFailure(results, r).slice(0, 1), ...callsNow(r, (s.more as string[]) ?? [])];
      return reply(lines, i.tok, more.slice(0, 4).join(' | '));
    }
    const l = launchOf(results, i.launch);
    const launch = JSON.parse(readFileSync(join(results, l.id, 'launch.json'), 'utf8'));
    const runs = listRecords(results, l.id).filter((r) => !i.status || r.status === i.status);
    const failed = runs.filter((r) => r.status !== 'passed' && r.status !== 'skipped');
    const lines = [
      `${l.id} ${launch.name ?? ''}: ${runs.length} tests, ${failed.length} failed${launch.summary ? `; ${launch.summary}` : ''}`,
      ...failed
        .slice(0, 10)
        .map(
          (r) =>
            `  FAIL ${ptrOf(r)} ${r.test.title}: ${String((r as { summary?: { line?: string } }).summary?.line ?? r.errors[0]?.msg ?? '').slice(0, 120)}`,
        ),
      ...(failed.length > 10 ? [`  +${failed.length - 10} more failed`] : []),
    ];
    for (const g of launch.overview?.groups ?? [])
      lines.push(`  group sig:${g.sig}: ${g.tests} test${g.tests > 1 ? 's' : ''}, ${g.msg}`);
    const sig = Object.entries(launch.overview?.signals ?? {});
    if (sig.length) lines.push(`  signals: ${sig.map(([k, v]) => `${k} ×${v}`).join(', ')}`);
    // Why the first one failed, and the page it left.
    const next = failed[0] && [`runs.cause ${ptrOf(failed[0])}`, ...looksAtFailure(results, failed[0])];
    return reply(lines, i.tok, next?.join(' | '));
  },
});

export const logFind = defineOp({
  name: 'log.find',
  group: 'look',
  summary:
    "Entry heads in one test's log (or a launch's), filtered by kind, source, step, level, text or time; repeats folded",
  example: 'npx playblocks log.find --run r42 --level error --text "timeout"',
  tags,
  params: {
    run: { type: 'string', desc: 'a test attempt (r1a2b); or launch' },
    launch: { type: 'string' },
    kind: { type: 'string', desc: 'step, phrase, log, error, shot, call, save, net, console, ...' },
    src: { type: 'string' },
    step: { type: 'number' },
    level: { type: 'string' },
    text: { type: 'string', desc: 'words, "exact case", \'any case\', or /regex/' },
    from: { type: 'number', desc: 'ms from the start' },
    to: { type: 'number' },
    category: { type: 'string', desc: 'error, network, console, signal, call or pw' },
    sentence: { type: 'string', desc: 'only the step this sentence reads as, matched by its key hash' },
    tok: { type: 'number', default: 1200 },
  },
  async run(
    i: {
      run?: string;
      launch?: string;
      kind?: string;
      src?: string;
      step?: number;
      level?: string;
      text?: string;
      from?: number;
      to?: number;
      category?: string;
      sentence?: string;
      tok: number;
    },
    ctx,
  ) {
    const results = resultsDir(ctx.cwd);
    const m = i.text ? matcherOf(i.text) : undefined;
    const tokens = i.category ? categoryTokens(i.category) : undefined;
    const lines: string[] = [];
    for (const r of runsIn(results, { run: i.run, launch: i.launch })) {
      const entries = readLog(dirOf(results, r));
      const steps = i.sentence ? stepIndexes(entries, i.sentence) : undefined;
      for (const e of entries) {
        if (i.kind && e.k !== i.kind) continue;
        if (i.src && e.src !== i.src) continue;
        if (tokens && !entryInCategory(e, tokens)) continue;
        if (steps && (e.st === undefined || !steps.has(e.st))) continue;
        if (i.step && e.st !== i.step) continue;
        if (i.level && (e.lvl ?? 'info') !== i.level) continue;
        if (i.from !== undefined && e.t < i.from) continue;
        if (i.to !== undefined && e.t > i.to) continue;
        if (m && !m(e.msg)) continue;
        lines.push(entryLine(e, ptrOf(r)));
      }
      if ((!i.kind || i.kind === 'snap') && !i.src && !i.level && i.step === undefined && !tokens) {
        // A composite snapshot is one entry: the structure and its picture, by one pointer.
        const comp = await failureComposite(results, r);
        if (comp && (!m || m(comp.text))) lines.push(`${ptrOf(r)} ${comp.snap} ${comp.head.slice(0, 160)}`);
      }
    }
    if (!lines.length)
      return reply(['no entries match'], i.tok, i.run ? `log.tree ${i.run}` : 'runs.summary');
    return reply(lines, i.tok, 'log.get <pointer> --around 2');
  },
});

const logGet = defineOp({
  name: 'log.get',
  group: 'look',
  summary:
    "Full entries by pointer (r1a2b/e212), with entries around them; stacks folded to the project's own frames",
  example: 'npx playblocks log.get r42:118 --around 3',
  tags,
  params: {
    ref: { type: 'string', required: true, pos: 0, desc: 'r1a2b/e212, or several separated by commas' },
    around: { type: 'number', default: 0 },
    expand: { type: 'boolean', desc: 'values and stacks in full' },
    tok: { type: 'number', default: 1500 },
  },
  async run(i: { ref: string; around: number; expand?: boolean; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const lines: string[] = [];
    let lastRun = '';
    for (const one of i.ref.split(',').map((x) => x.trim())) {
      const sr = splitRef(one, lastRun);
      if (!sr.run || sr.id === undefined)
        throw new PbError('E_INPUT', `"${one}" is not an entry pointer`, {
          possibleCause: 'the pointer may be written in another form (r1a2b/e212)',
        });
      lastRun = sr.run;
      const r = runOf(results, sr.run);
      const all = readLog(dirOf(results, r));
      const k = all.findIndex(
        (e) => e.id === sr.id || (e.last !== undefined && sr.id! >= e.id && sr.id! <= e.last),
      );
      if (k < 0) {
        lines.push(`no entry e${sr.id} in ${ptrOf(r)}: it has ${all.at(-1)?.id ?? 0} entries`);
        continue;
      }
      for (const e of all.slice(Math.max(0, k - i.around), k + i.around + 1))
        lines.push(...show(e, ptrOf(r), i.expand));
    }
    return reply(lines, i.tok, `log.tree ${lastRun}`);
  },
});

const logTree = defineOp({
  name: 'log.tree',
  group: 'look',
  summary:
    'A test, step or block as a tree: one line per child with status, time and counts; expand one level at a time',
  example: 'npx playblocks log.tree r42 --depth 2',
  tags,
  params: {
    ref: { type: 'string', required: true, pos: 0, desc: 'a run (r1a2b) or an entry in it (r1a2b/e12)' },
    depth: { type: 'number', default: 1 },
    tok: { type: 'number', default: 800 },
  },
  async run(i: { ref: string; depth: number; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const sr = splitRef(i.ref);
    const r = runOf(results, sr.run);
    const all = readLog(dirOf(results, r));
    const root = sr.id ?? all[0]?.id;
    const kids = (p: number) => all.filter((e) => e.p === p);
    const lines: string[] = [];
    const walk = (p: number, d: number, ind: string) => {
      for (const e of kids(p)) {
        const c = kids(e.id);
        const errs = c.filter((x) => x.k === 'error').length;
        const counts = c.length
          ? `, ${c.length} inside${errs ? `, ${errs} error${errs > 1 ? 's' : ''}` : ''}`
          : '';
        lines.push(`${ind}${entryLine(e, ptrOf(r))}${e.ms !== undefined ? ` ${e.ms} ms` : ''}${counts}`);
        if (d > 1) walk(e.id, d - 1, `${ind}  `);
      }
    };
    walk(root, i.depth, '');
    const failed = failedStep(all);
    return reply(
      lines.length ? lines : ['nothing inside'],
      i.tok,
      failed ? `log.tree ${ptrOf(r)}/e${failed.id}` : undefined,
    );
  },
});

const logDeep = defineOp({
  name: 'log.deep',
  group: 'look',
  summary:
    'Deep entries (timeline.logDepth: deep; onFailure and dense) of a test, or under one entry: finding, waiting, hooks, triggers',
  tags,
  params: {
    ref: { type: 'string', required: true, pos: 0 },
    kind: { type: 'string' },
    tok: { type: 'number', default: 1500 },
  },
  async run(i: { ref: string; kind?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const sr = splitRef(i.ref);
    const r = runOf(results, sr.run);
    const f = join(dirOf(results, r), 'deep.jsonl.gz');
    if (!existsSync(f))
      return reply(
        [
          `no deep log for ${ptrOf(r)} (the log was normal, at the density light, or the test passed with timeline.keepDeep onFailure)`,
        ],
        i.tok,
      );
    const deep = gunzipSync(readFileSync(f))
      .toString('utf8')
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as Entry)
      .filter((e) => (sr.id === undefined || e.p === sr.id) && (!i.kind || e.k === i.kind));
    return reply(
      deep.map((e) => `d${e.id} t${e.t} ${e.k}: ${e.msg}`),
      i.tok,
    );
  },
});

const logPatterns = defineOp({
  name: 'log.patterns',
  group: 'look',
  summary:
    "The log's repeated shapes (templates) in a test or launch, by count, with one example each; new: only those the last passes never had",
  tags,
  params: {
    run: { type: 'string' },
    launch: { type: 'string' },
    new: { type: 'boolean', desc: 'only templates new against the baseline (needs run)' },
    min: { type: 'number', default: 1 },
    tok: { type: 'number', default: 800 },
  },
  async run(i: { run?: string; launch?: string; new?: boolean; min: number; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const by = new Map<string, { n: number; ex: string }>();
    for (const r of runsIn(results, { run: i.run, launch: i.launch }))
      for (const e of readLog(dirOf(results, r))) {
        if (!e.tpl) continue;
        const g = by.get(e.tpl) ?? { n: 0, ex: `${ptrOf(r)}/e${e.id}: ${e.msg}` };
        g.n += e.n ?? 1;
        by.set(e.tpl, g);
      }
    let only: Set<string> | undefined;
    if (i.new && i.run) {
      const a = JSON.parse(
        readFileSync(join(dirOf(results, runOf(results, i.run)), 'analysis.json'), 'utf8'),
      );
      only = new Set<string>(a.newTemplates ?? []);
    }
    const lines = [...by]
      .filter(([t, g]) => g.n >= i.min && (!only || only.has(t)))
      .sort((a, b) => b[1].n - a[1].n)
      .map(([t, g]) => `${t} ×${g.n}  ${g.ex}`);
    return reply(lines.length ? lines : ['no patterns'], i.tok, 'search.across --tpl <T..>');
  },
});

const logFiles = defineOp({
  name: 'log.files',
  group: 'look',
  summary: "A test's files and their sizes, for reading them directly when really needed",
  tags,
  params: { run: { type: 'string', required: true, pos: 0 } },
  async run(i: { run: string }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const d = dirOf(results, r);
    return readdirSync(d, { withFileTypes: true }).map((f) =>
      f.isDirectory()
        ? `${join(d, f.name)}/ (folder)`
        : `${join(d, f.name)} ${statSync(join(d, f.name)).size} B`,
    );
  },
});

/** Text scan over a launch's logs and what a person saw on screen, in time order. */
/** Where a text was found: an entry of a run's log, or a page the run kept. */
interface Found {
  r: RunRecord;
  m: string;
  e?: Entry;
  page?: ScreenWords;
  said?: Said;
}

/** Where a person read words: in the window, or further on the page, and whether that page was the step's. */
const onScreen = (page: ScreenWords, beyond?: boolean) =>
  `${page.aside ? 'on another page of the test, ' : ''}${beyond ? 'on the page, out of the window' : 'on screen'}`;

function scanRuns(results: string, runs: RunRecord[], q: string, inWhat: string[]): Found[] {
  const m = matcherOf(q);
  const out: Found[] = [];
  for (const r of runs) {
    const d = dirOf(results, r);
    if (inWhat.includes('log'))
      for (const e of readLog(d)) {
        const hit = m(e.msg);
        if (hit) out.push({ r, e, m: hit });
      }
    if (inWhat.includes('screen'))
      for (const page of readScreen(d)) {
        const said = saidOn(page, m);
        if (said) out.push({ r, page, said, m: said.m });
      }
  }
  return out;
}

const findText = defineOp({
  name: 'search.text',
  group: 'look',
  summary:
    'Search logs (and what was on screen) by words, "exact case", \'any case\' or /regex/: pointer rows with the match',
  example: 'npx playblocks search.text "Out of stock" --run r42',
  tags,
  params: {
    q: { type: 'string', required: true, pos: 0 },
    run: { type: 'string' },
    launch: { type: 'string' },
    in: { type: 'string', default: 'log,screen', desc: 'log, screen' },
    kind: { type: 'string' },
    tok: { type: 'number', default: 1000 },
  },
  async run(i: { q: string; run?: string; launch?: string; in: string; kind?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const runs = runsIn(results, { run: i.run, launch: i.launch });
    const hits = scanRuns(results, runs, i.q, i.in.split(','))
      .filter((h) => !i.kind || h.e?.k === i.kind)
      .map((h) =>
        h.e
          ? `${entryLine(h.e, ptrOf(h.r))}  [${h.m}]`
          : `${ptrOf(h.r)} ${onScreen(h.page!, h.said!.beyond)} at step ${h.page!.st ?? '?'} (${h.page!.at ?? ''}): …${snippet(h.said!.text, h.m)}…`,
      );
    return reply(
      hits.length
        ? [
            `${hits.length} match${hits.length > 1 ? 'es' : ''} in ${runs.length} test${runs.length > 1 ? 's' : ''} (scanned)`,
            ...hits,
          ]
        : [`no match in ${runs.length} test${runs.length > 1 ? 's' : ''}`],
      i.tok,
      'log.get <pointer> --around 2',
    );
  },
});

function snippet(text: string, m: string): string {
  const k = text.toLowerCase().indexOf(m.toLowerCase());
  return text.slice(Math.max(0, k - 40), k + m.length + 40);
}

const findFirst = defineOp({
  name: 'search.first',
  group: 'look',
  summary:
    'Where a text first appeared in a test: in the log, the network and console, and on screen, in time order',
  tags,
  params: {
    q: { type: 'string', required: true, pos: 0 },
    run: { type: 'string', required: true },
    tok: { type: 'number', default: 500 },
  },
  async run(i: { q: string; run: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const hits = scanRuns(results, [r], i.q, ['log', 'screen']);
    const bySrc = new Map<string, (typeof hits)[number]>();
    for (const h of hits) {
      const k = h.e ? (h.e.src ?? 'log') : 'screen';
      if (!bySrc.has(k)) bySrc.set(k, h);
    }
    const t = (h: Found) => h.e?.t ?? h.page?.t ?? 0;
    const lines = [...bySrc]
      .sort((a, b) => t(a[1]) - t(b[1]))
      .map(([k, h]) =>
        h.e
          ? `${k}: step ${h.e.st ?? '?'} ${ptrOf(r)}/e${h.e.id} at ${h.e.t} ms: ${h.e.msg}`
          : `${onScreen(h.page!, h.said!.beyond)}: step ${h.page!.st ?? '?'} (${h.page!.at ?? ''}) at ${t(h)} ms`,
      );
    return reply(lines.length ? lines : [`"${i.q}" does not appear in ${ptrOf(r)}`], i.tok);
  },
});

const findAcross = defineOp({
  name: 'search.across',
  group: 'look',
  summary:
    'The same failure, template or text across tests and runs: grouped by test with counts, first and last seen',
  tags,
  params: {
    sig: { type: 'string', desc: 'a failure signature (sig:9c2e1f04 or 9c2e1f04)' },
    tpl: { type: 'string', desc: 'a template id of the launch ("T17")' },
    q: { type: 'string', desc: 'text' },
    launch: { type: 'string' },
    tok: { type: 'number', default: 800 },
  },
  async run(i: { sig?: string; tpl?: string; q?: string; launch?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const sig = i.sig?.replace(/^sig:/, '');
    const m = i.q ? matcherOf(i.q) : undefined;
    const groups = new Map<string, { n: number; first: string; last: string; ptr: string }>();
    const runs = i.launch ? runsIn(results, { launch: i.launch }) : listRecords(results);
    for (const r of runs)
      for (const e of readLog(dirOf(results, r))) {
        if (sig && e.sig !== sig) continue;
        if (i.tpl && e.tpl !== i.tpl) continue;
        if (m && !m(e.msg)) continue;
        if (!sig && !i.tpl && !m) continue;
        const g = groups.get(r.test.title) ?? {
          n: 0,
          first: r.startedAt,
          last: r.startedAt,
          ptr: `${ptrOf(r)}/e${e.id}`,
        };
        g.n++;
        if (r.startedAt < g.first) g.first = r.startedAt;
        if (r.startedAt > g.last) g.last = r.startedAt;
        groups.set(r.test.title, g);
      }
    if (sig) {
      try {
        const h = openHistory(ctx.cwd);
        for (const x of h.bySig(sig))
          if (!groups.has(x.title)) groups.set(x.title, { n: 1, first: x.at, last: x.at, ptr: x.run });
        h.close();
      } catch {}
    }
    const lines = [...groups]
      .sort((a, b) => b[1].n - a[1].n)
      .map(
        ([t, g]) => `${t}: ×${g.n}, first ${g.first.slice(0, 16)}, last ${g.last.slice(0, 16)} (${g.ptr})`,
      );
    return reply(lines.length ? lines : ['nothing found'], i.tok);
  },
});

/** Jaccard over 3-word shingles, estimated with 64 MinHash rows (no package). */
function minhash(text: string): number[] {
  const words = text.toLowerCase().split(/\W+/).filter(Boolean);
  const sh = new Set<string>();
  for (let k = 0; k + 2 < Math.max(3, words.length); k++) sh.add(words.slice(k, k + 3).join(' '));
  const out: number[] = [];
  for (let s = 0; s < 64; s++) {
    let min = 0xffffffff;
    for (const x of sh) {
      let h = 2166136261 ^ s;
      for (let c = 0; c < x.length; c++) h = Math.imul(h ^ x.charCodeAt(c), 16777619) >>> 0;
      if (h < min) min = h;
    }
    out.push(min);
  }
  return out;
}

const findSimilar = defineOp({
  name: 'search.similar',
  group: 'look',
  summary:
    'Entries like one (an error, say): the same template first, then near matches by MinHash, marked same or similar',
  tags,
  params: {
    ref: { type: 'string', required: true, pos: 0 },
    launch: { type: 'string' },
    tok: { type: 'number', default: 800 },
  },
  async run(i: { ref: string; launch?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const sr = splitRef(i.ref);
    const r0 = runOf(results, sr.run);
    const e0 = readLog(dirOf(results, r0)).find((e) => e.id === sr.id);
    if (!e0) throw new PbError('E_NOT_FOUND', `no entry ${i.ref}`);
    const h0 = minhash(e0.msg);
    const lines: string[] = [];
    for (const r of runsIn(results, { launch: i.launch }))
      for (const e of readLog(dirOf(results, r))) {
        if (r.id === r0.id && e.id === e0.id) continue;
        if (e.tpl && e.tpl === e0.tpl) lines.push(`same    ${entryLine(e, ptrOf(r))}`);
        else {
          const h = minhash(e.msg);
          const j = h.filter((x, k) => x === h0[k]).length / 64;
          if (j >= 0.5) lines.push(`similar ${Math.round(j * 100)}% ${entryLine(e, ptrOf(r))}`);
        }
      }
    return reply(lines.length ? lines : ['nothing similar'], i.tok);
  },
});

/** The last pass of a test before a run, from history (else from the records). */
export function lastPass(
  cwd: string,
  results: string,
  r: RunRecord,
): { ptr: string; entries?: Entry[]; hist?: HistoryRun; rec?: RunRecord } | undefined {
  const rec = listRecords(results).find(
    (x) => x.test.id === r.test.id && x.status === 'passed' && x.startedAt < r.startedAt,
  );
  if (rec) return { ptr: ptrOf(rec), entries: readLog(dirOf(results, rec)), rec };
  try {
    const h = openHistory(cwd);
    const b = h.baseline(r.test.id, r.startedAt, 1)[0];
    h.close();
    return b ? { ptr: b.run, hist: b } : undefined;
  } catch {
    return undefined;
  }
}

export const runsDiff = defineOp({
  name: 'runs.diff',
  group: 'records',
  guide: { layer: 'compare', rank: 1, next: '`runs_window --back` on that step' },
  summary:
    'Two runs side by side (last pass, or --baseline last-pass|golden|rolling:N): where the script and the steps diverge. A line that says the baseline is of another definition means the sentences changed',
  example: 'npx playblocks runs.diff r42',
  tags,
  params: {
    a: { type: 'string', required: true, pos: 0 },
    b: { type: 'string' },
    baseline: { type: 'string', desc: 'last-pass, golden, or rolling:N' },
    tok: { type: 'number', default: 700 },
  },
  async run(i: { a: string; b?: string; baseline?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const ra = runOf(results, i.a);
    const ea = readLog(dirOf(results, ra));
    const picked = i.baseline ? pickBaseline(results, ra, baselineKind(i.baseline)) : undefined;
    const named = i.b ? runOf(results, i.b) : undefined;
    const other = named
      ? { ptr: i.b as string, entries: readLog(dirOf(results, named)), rec: named }
      : picked
        ? { ptr: ptrOf(picked), entries: readLog(dirOf(results, picked)), rec: picked }
        : i.baseline
          ? undefined
          : lastPass(ctx.cwd, results, ra);
    if (!other)
      return reply(
        [
          i.baseline
            ? `no baseline ${i.baseline} for ${ptrOf(ra)}`
            : `no earlier pass of "${ra.test.title}" to compare with`,
        ],
        i.tok,
        `runs.summary --run ${ptrOf(ra)}`,
      );
    const stepsOf = (es: Entry[]) =>
      es
        .filter((e) => e.k === 'step')
        .map((s) => ({
          key: s.key ?? s.msg,
          tpls: [...new Set(es.filter((e) => e.p === s.id && e.tpl).map((e) => templateText(es, e)))],
        }));
    const sa = stepsOf(ea);
    const sb = other.entries
      ? stepsOf(other.entries)
      : (other.hist?.steps ?? []).map((s) => ({ key: s.key, tpls: s.tpls }));
    const sp = spans(sa, sb);
    const left = stepsFrom(ra, ea);
    const right = other.rec
      ? stepsFrom(other.rec, other.entries)
      : other.entries?.some((e) => e.k === 'step')
        ? loggedSteps(other.entries)
        : other.hist?.steps?.length
          ? other.hist.steps.map((s) => ({ key: s.key, title: s.title, ok: true, ms: s.ms }))
          : undefined;
    const lines = [
      `${ra.id} vs ${other.rec?.id ?? other.ptr}`,
      ...densityLines(ra, other.rec),
      ...(right ? definitionLines(left, right) : []),
    ];
    for (const [x, y] of sp.agree) lines.push(`  steps ${x}${y !== x ? ` to ${y}` : ''} agree`);
    for (const d of sp.differ) lines.push(`  step ${d} diverges: ${sa[d - 1]?.key ?? ''}`);
    if (sp.onlyHere.length) lines.push(`  only here: steps ${sp.onlyHere.join(', ')}`);
    try {
      const a = JSON.parse(readFileSync(join(dirOf(results, ra), 'analysis.json'), 'utf8'));
      for (const c of (a.changes ?? []).slice(0, 8)) lines.push(`  ${c.rule}: ${c.what}`);
      for (const s of a.slow ?? []) lines.push(`  slow: ${s}`);
      if (a.visualDiff?.length) lines.push(`  looks different at steps ${a.visualDiff.join(', ')}`);
    } catch {}
    return reply(
      lines,
      i.tok,
      sp.differ[0] ? `log.find --run ${ptrOf(ra)} --step ${sp.differ[0]}` : undefined,
    );
  },
});

/**
 * Two runs kept at different densities (their timelines): what is in one and not the other may be
 * the capture's, and so may a difference in time (dense reads use Chrome's time).
 */
function densityLines(a: RunRecord, b: RunRecord | undefined): string[] {
  if (!b || !a.timeline || !b.timeline || a.timeline === b.timeline) return [];
  return [
    `  timeline: ${a.timeline} here, ${b.timeline} there: a difference between them may be the capture's`,
  ];
}

function templateText(_es: Entry[], e: Entry): string {
  return e.msg.replace(/\b\d+\b/g, '<n>').replace(/"[^"]*"/g, '"*"');
}

const failuresGroups = defineOp({
  name: 'failures.groups',
  group: 'look',
  summary:
    'Failures of a launch grouped by signature (the same failure in many tests), with counts, first seen and machines',
  tags,
  params: { launch: { type: 'string' }, tok: { type: 'number', default: 800 } },
  async run(i: { launch?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const g = new Map<
      string,
      { tests: Set<string>; first: string; msg: string; machines: Set<string>; ptr: string }
    >();
    for (const r of runsIn(results, { launch: i.launch })) {
      const e = readLog(dirOf(results, r)).find((x) => x.k === 'error' && x.sig);
      if (!e?.sig) continue;
      const x = g.get(e.sig) ?? {
        tests: new Set(),
        first: r.startedAt,
        msg: e.msg,
        machines: new Set(),
        ptr: `${ptrOf(r)}/e${e.id}`,
      };
      x.tests.add(r.test.title);
      const mach = (r as { machine?: { name?: string } }).machine?.name;
      if (mach) x.machines.add(mach);
      if (r.startedAt < x.first) x.first = r.startedAt;
      g.set(e.sig, x);
    }
    const lines = [...g]
      .sort((a, b) => b[1].tests.size - a[1].tests.size)
      .map(
        ([sig, x]) =>
          `sig:${sig} ${x.tests.size} test${x.tests.size > 1 ? 's' : ''}, first ${x.first.slice(11, 16)}${x.machines.size ? `, on ${[...x.machines].join(', ')}` : ''}: ${x.msg.slice(0, 100)} (${x.ptr})`,
      );
    return reply(lines.length ? lines : ['no failures'], i.tok, 'search.across --sig <sig>');
  },
});

const shotsTimeline = defineOp({
  name: 'shots.timeline',
  group: 'look',
  summary:
    "A test's pictures step by step: the share of the screen each step changed, steps that look the same folded, areas ignored as volatile",
  tags,
  params: { run: { type: 'string', required: true, pos: 0 }, tok: { type: 'number', default: 600 } },
  async run(i: { run: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const shots = readLog(dirOf(results, r)).filter((e) => e.k === 'shot');
    const said = shots.map(
      (s) =>
        (s.d ?? {}) as {
          tab?: string;
          chg?: number;
          same?: boolean;
          boxes?: unknown;
          self?: number;
          unscored?: boolean;
        },
    );
    // A change is told against the picture before in the same tab or app, so where there are several each is named.
    const several = new Set(said.flatMap((d) => d.tab ?? [])).size > 1;
    const lines: string[] = [];
    for (let k = 0; k < shots.length; k++) {
      const s = shots[k];
      const d = said[k];
      if (repeats(said, k)) {
        let j = k;
        while (repeats(said, j + 1)) j++;
        lines.push(`  steps ${s.st}${j > k ? ` to ${shots[j].st}` : ''}: same picture`);
        k = j;
        continue;
      }
      lines.push(
        `  step ${s.st ?? '?'} ${s.ref?.[0] ?? ''}${several && d.tab ? ` in ${d.tab}` : ''}: ${firstOfTab(said, k) ? 'first picture' : `changed ${d.unscored ? '(not scored)' : pct(d.chg)}${d.self ? ` (${pct(d.self)} by itself)` : ''}`}${d.boxes ? ` at ${JSON.stringify(d.boxes)}` : ''}`,
      );
    }
    const rec = r as { files?: { shots?: { notes?: string[] } } };
    for (const n of rec.files?.shots?.notes ?? []) lines.push(`  ${n}`);
    return reply(
      [`${ptrOf(r)} ${r.test.title}: ${shots.length} step pictures`, ...lines],
      i.tok,
      'shots.at <run> --step <n>',
    );
  },
});

export const shotsAt = defineOp({
  name: 'shots.at',
  group: 'look',
  summary:
    'What was on screen at a step (or a time): the picture as a pointer, what changed, and the text a person saw there',
  tags,
  params: {
    run: { type: 'string', required: true, pos: 0 },
    step: { type: 'number' },
    t: { type: 'number', desc: 'ms from the start' },
    tok: { type: 'number', default: 500 },
  },
  async run(i: { run: string; step?: number; t?: number; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const kept = pagesOf(results, r);
    const none = i.step === undefined ? undefined : onNone(kept, i.step);
    if (none)
      return reply([`no picture by step ${i.step} in ${ptrOf(r)}: it was on no page (${none})`], i.tok);
    // What a step left is on the tab it was in: another one's picture and page are not of it.
    const m = momentsOf((i.step === undefined ? kept : inTabOf(kept, i.step)).entries);
    const f = i.step !== undefined ? pictureOfStep(m, i.step) : momentAt(m, i.t ?? 0).picture;
    if (!f)
      return reply(
        [`no picture ${i.step !== undefined ? `by step ${i.step}` : `by ${i.t} ms`} in ${ptrOf(r)}`],
        i.tok,
      );
    // The words are those of the page the step left, else of the last one kept by then.
    const after = i.step === undefined ? undefined : pageAfter(kept, i.step)?.entry.id;
    const e = after ?? momentAt(m, i.t ?? f.t).page?.e;
    const page = readScreen(dirOf(results, r)).find((x) => x.at === `e${e}`);
    const which = i.step !== undefined && after === undefined ? 'last page kept by then, ' : 'page kept ';
    return reply(
      [
        `img:${f.img} from step ${f.st ?? '?'} at ${f.t} ms for ${f.dur} ms; changed ${pct(f.chg)}${f.boxes ? ` at ${JSON.stringify(f.boxes)}` : ''}`,
        page
          ? `text on the ${which}at ${page.t} ms: ${page.text.slice(0, 600)}`
          : 'text on screen: no page kept by then',
        ...(page?.beyond ? [`out of the window, by scrolling: ${page.beyond.slice(0, 200)}`] : []),
      ],
      i.tok,
      `shots.get img:${f.img} --as file`,
    );
  },
});

const shotsFind = defineOp({
  name: 'shots.find',
  group: 'look',
  summary:
    'The first step whose screen showed a text (from the pages kept before element actions and the failure copy)',
  tags,
  params: {
    run: { type: 'string', required: true, pos: 0 },
    q: { type: 'string', required: true },
    tok: { type: 'number', default: 300 },
  },
  async run(i: { run: string; q: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const m = matcherOf(i.q);
    const hits = readScreen(dirOf(results, r)).flatMap((page) => {
      const said = saidOn(page, m);
      return said ? [{ page, said }] : [];
    });
    // Seen in the window comes before words a person would have had to scroll to.
    const hit = hits.find((h) => !h.said.beyond) ?? hits[0];
    return reply(
      [
        hit
          ? `first ${onScreen(hit.page, hit.said.beyond)} at step ${hit.page.st ?? '?'} (${hit.page.at ?? ''}): …${snippet(hit.said.text, hit.said.m)}…`
          : `"${i.q}" was not seen on screen in ${ptrOf(r)} (what was kept: pages before element actions, the failure copy)`,
      ],
      i.tok,
    );
  },
});

/** A picture's file: a step picture by its id, or the one the page kept at a failure holds. */
function picOf(results: string, ref: string, cwd: string): string {
  const failure = /^snap:(.+)\.failure$/.exec(ref);
  if (failure) return failurePicture(results, runOf(results, failure[1]), cwd);
  const id = ref.replace(/^img:/, '').split('@')[0];
  for (const l of listLaunches(results)) {
    const f = shotFile(join(results, l.id), id);
    if (f) return f;
  }
  throw new PbError('E_NOT_FOUND', `no picture ${ref}`, {
    possibleCause: `the picture may belong to a launch that is no longer kept under ${cwd}`,
  });
}

/**
 * The picture of the page at a run's failure: the composite kept there holds it, and it is written
 * as a file to open under `.playblocks/screens` (a record is never changed).
 */
function failurePicture(results: string, r: RunRecord, cwd: string): string {
  const { file: kept, picture } = failureOf(results, pagesOf(results, r)) ?? {};
  if (picture) return picOf(results, picture, cwd);
  const held = kept?.endsWith('.json')
    ? /^data:image\/(png|jpeg);base64,(.+)$/s.exec(
        (JSON.parse(readFileSync(kept, 'utf8')) as { screenshot?: string }).screenshot ?? '',
      )
    : null;
  if (!held)
    throw new PbError('E_NOT_FOUND', `no picture of the page at the failure of ${ptrOf(r)}`, {
      possibleCause:
        'the run may have passed, or its failure diagnosis may be off (timeline.failureDiagnosis)',
    });
  const dir = join(cwd, '.playblocks', 'screens');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${r.id.replace(/[^\w-]+/g, '_')}.failure.${held[1] === 'png' ? 'png' : 'jpg'}`);
  writeFileSync(file, Buffer.from(held[2], 'base64'));
  return file;
}

const shotsDiff = defineOp({
  name: 'shots.diff',
  group: 'look',
  guide: { layer: 'see', rank: 4, next: '`screenshot_diff` on the live page when the session is still open' },
  summary: 'How two pictures differ: the share changed and up to 4 boxes (no image)',
  tags,
  params: {
    a: { type: 'string', required: true, pos: 0 },
    b: { type: 'string', required: true, pos: 1 },
    box: { type: 'string', desc: 'x,y,w,h: only this region' },
    tok: { type: 'number', default: 400 },
  },
  async run(i: { a: string; b: string; box?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const pa = decodePicture(readFileSync(picOf(results, i.a, ctx.cwd)));
    const pb = decodePicture(readFileSync(picOf(results, i.b, ctx.cwd)));
    const box = i.box ? (i.box.split(',').map(Number) as [number, number, number, number]) : undefined;
    if (box && (box.length !== 4 || box.some((n) => Number.isNaN(n))))
      throw new PbError('E_INPUT', `"${i.box}" is not x,y,w,h`, {
        possibleCause: 'the box may be four numbers separated by commas',
      });
    const c = regionDiff(pa, pb, box);
    return reply(
      [
        `changed ${Math.round(c.changed * 1000) / 10}% kind=${c.kind}${c.boxes.length ? ` at ${JSON.stringify(c.boxes)}` : ''}`,
      ],
      i.tok,
    );
  },
});

const shotsText = defineOp({
  name: 'shots.text',
  group: 'look',
  guide: { layer: 'see', rank: 2, next: '`find` the control those words name' },
  summary:
    'Words read from a picture by the Windows OCR engine (another platform says it cannot), with their boxes. A path, an img: id, or the live session when neither is given',
  tags,
  params: {
    ref: { type: 'string', pos: 0, desc: 'img:<id> or a png path; omit for the live session picture' },
    box: { type: 'string', desc: 'x,y,w,h inside the picture' },
    session: { type: 'string', desc: 'session id when reading the live picture' },
    tok: { type: 'number', default: 800 },
  },
  async run(i: { ref?: string; box?: string; session?: string; tok: number }, ctx) {
    if (process.platform !== 'win32')
      throw new PbError('E_UNSUPPORTED', 'shots.text needs the Windows OCR engine', {
        possibleCause: 'this computer may not be running Windows',
      });
    const box = i.box ? (i.box.split(',').map(Number) as [number, number, number, number]) : undefined;
    if (box && (box.length !== 4 || box.some((n) => Number.isNaN(n))))
      throw new PbError('E_INPUT', `"${i.box}" is not x,y,w,h`, {
        possibleCause: 'the box may be four numbers separated by commas',
      });
    let file: string;
    if (!i.ref) {
      const sessions = ctx.services.sessions as
        | { get: (id?: string) => object; picture: (session: object) => Promise<Uint8Array> }
        | undefined;
      if (!sessions)
        throw new PbError('E_STATE', 'shots.text needs a picture or a live session', {
          possibleCause: 'the call may pass a png path, or run where a session is open',
        });
      const buf = await sessions.picture(sessions.get(i.session));
      const dir = join(ctx.cwd, '.playblocks', 'screens');
      mkdirSync(dir, { recursive: true });
      file = join(dir, `ocr-${Date.now()}.png`);
      writeFileSync(file, buf);
    } else if (existsSync(resolve(ctx.cwd, i.ref))) file = resolve(ctx.cwd, i.ref);
    else file = picOf(resultsDir(ctx.cwd), i.ref, ctx.cwd);
    const { WinHelperBackend } = await import('../driver-windows/index.ts');
    const backend = new WinHelperBackend();
    try {
      const words = await backend.ocrFile(file, box);
      const lines = words.length ? words.map((w) => `${w.text} @${w.rect.join(',')}`) : ['no words'];
      return reply(lines, i.tok);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/not available/i.test(msg))
        throw new PbError('E_UNSUPPORTED', msg, {
          possibleCause: 'the Windows OCR language may not be installed',
        });
      throw e;
    } finally {
      backend.end();
    }
  },
});

export const shotsGet = defineOp({
  name: 'shots.get',
  group: 'look',
  summary:
    'A picture (a step picture, or the page at a failure): its metadata (default), or the file to open, only when its meaning matters',
  example: 'npx playblocks shots.get snap:r1a2b.failure --as file',
  tags,
  params: {
    ref: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'img:<id>, or snap:<run>.failure for the page at the failure',
    },
    as: { type: 'string', enum: ['meta', 'file'], default: 'meta' },
  },
  async run(i: { ref: string; as: string }, ctx) {
    const results = resultsDir(ctx.cwd);
    const file = picOf(results, i.ref, ctx.cwd);
    if (i.as === 'file') return [file];
    const bytes = readFileSync(file);
    const size = file.endsWith('.png') ? decodePicture(bytes) : undefined;
    return [
      `${i.ref}: ${size ? `${size.width} by ${size.height}, ` : ''}${bytes.length} B`,
      `next: shots.get ${i.ref} --as file`,
    ];
  },
});

const indexRebuild = defineOp({
  name: 'index.rebuild',
  group: 'look',
  summary:
    'Rebuild the history (baselines across launches) from the run records; the files themselves are the source',
  tags: { ...tags, effect: 'write' },
  params: {},
  async run(_i: Record<string, never>, ctx) {
    const results = resultsDir(ctx.cwd);
    const h = openHistory(ctx.cwd);
    let n = 0;
    try {
      for (const r of listRecords(results)) {
        const es = readLog(dirOf(results, r));
        if (!es.length) continue;
        const steps = es
          .filter((e) => e.k === 'step')
          .map((s) => ({
            key: s.key ?? s.msg,
            title: s.msg,
            ms: s.ms ?? 0,
            tpls: [...new Set(es.filter((e) => e.p === s.id && e.tpl).map((e) => e.tpl!))],
          }));
        const tpls: Record<string, number> = {};
        for (const e of es) if (e.tpl) tpls[e.tpl] = (tpls[e.tpl] ?? 0) + (e.n ?? 1);
        h.add({
          run: r.id,
          launch: r.launch,
          testId: r.test.id,
          title: r.test.title,
          status: r.status,
          at: r.startedAt,
          ms: r.ms,
          steps,
          tpls,
          shots: [],
          ...(es.find((e) => e.sig)?.sig ? { sig: es.find((e) => e.sig)!.sig } : {}),
        });
        n++;
      }
    } finally {
      h.close();
    }
    return { runs: n, file: '.playblocks/history.db' };
  },
});

function hitsOf(results: string, r: RunRecord): Hit[] {
  return jsonl<Hit>(join(dirOf(results, r), 'signals.jsonl'));
}

const signalsFirst = defineOp({
  name: 'signals.first',
  group: 'look',
  summary:
    'For a failed test: where each signal first appeared, and whether it was still there at the failure',
  tags,
  params: { run: { type: 'string', required: true, pos: 0 }, tok: { type: 'number', default: 500 } },
  async run(i: { run: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const s = (r as { summary?: { first?: { sig: string; step?: unknown; stillThere?: boolean }[] } })
      .summary;
    const hits = hitsOf(results, r);
    const lines = hits.map((h) => {
      const f = s?.first?.find((x) => x.sig === h.sig);
      return `${h.id} ${h.sig} (${h.src}) first at step ${Array.isArray(h.st) ? h.st.join(' to ') : (h.st ?? '?')} ${[h.at, h.img, h.box ? `@${h.box.join(',')}` : ''].filter(Boolean).join(' ')}: "${h.m}"${h.beyond ? ', out of the window' : ''}${f?.stillThere === false ? ', gone by the failure' : f?.stillThere ? ', still there at the failure' : ''}`;
    });
    return reply(
      lines.length ? lines : [`no signals in ${ptrOf(r)}`],
      i.tok,
      hits[0]?.at ? `log.get ${ptrOf(r)}/${hits[0].at} --around 2` : undefined,
    );
  },
});

const signalsList = defineOp({
  name: 'signals.list',
  group: 'look',
  summary: 'Signal hits across a launch (or since a time), counted, with pointers; by signal or machine',
  tags,
  params: {
    launch: { type: 'string' },
    sig: { type: 'string' },
    machine: { type: 'string' },
    tok: { type: 'number', default: 800 },
  },
  async run(i: { launch?: string; sig?: string; machine?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const lines: string[] = [];
    const counts = new Map<string, number>();
    for (const r of runsIn(results, { launch: i.launch })) {
      if (i.machine && (r as { machine?: { name?: string } }).machine?.name !== i.machine) continue;
      for (const h of hitsOf(results, r)) {
        if (i.sig && h.sig !== i.sig) continue;
        counts.set(h.sig, (counts.get(h.sig) ?? 0) + 1);
        lines.push(
          `${ptrOf(r)}/${h.id} ${h.sig} step ${Array.isArray(h.st) ? h.st.join('-') : (h.st ?? '?')} ${r.test.title}: "${h.m}"`,
        );
      }
    }
    return reply(
      [`${[...counts].map(([k, v]) => `${k} ×${v}`).join(', ') || 'no hits'}`, ...lines],
      i.tok,
      'signals.first <run>',
    );
  },
});

const signalsRegistry = defineOp({
  name: 'signals.registry',
  group: 'look',
  summary:
    "The signals in force (PlayBlocks' own and the project's, from the master block), each with what it means",
  tags,
  params: { tok: { type: 'number', default: 800 } },
  async run(i: { tok: number }, ctx) {
    const own = projectSignals(ctx.cwd);
    const all = effectiveSignals(own);
    return reply(
      Object.entries(all).map(
        ([k, s]) =>
          `${k} (${s.level ?? 'info'}, ${k in DEFAULT_SIGNALS && !(own && k in own) ? 'built in' : 'project'}): ${s.about}`,
      ),
      i.tok,
    );
  },
});

/** The root profile's own signals (its header, profiles/default/profile.ts), read without running it. */
function projectSignals(cwd: string): Record<string, SignalDef | 'off'> | undefined {
  const f = join(cwd, 'profiles', 'default', 'profile.ts');
  if (!existsSync(f)) return undefined;
  const m = /signals\s*:\s*(\{[\s\S]*?\n {2}\})/.exec(readFileSync(f, 'utf8'));
  if (!m) return undefined;
  try {
    // A plain-values header: JSON once keys and quotes are normalised.
    return JSON.parse(
      m[1]
        .replace(/([{,]\s*)([A-Za-z_$][\w$-]*)\s*:/g, '$1"$2":')
        .replace(/'/g, '"')
        .replace(/,(\s*[}\]])/g, '$1'),
    );
  } catch {
    return undefined;
  }
}

/** The signals a test's own blocks switched off: they stay off in a later scan of it. */
function switchedOff(r: RunRecord): Record<string, 'off'> {
  const own = r.events.find((e) => e.type === 'signals-settings') as
    | { signals?: Record<string, SignalDef | 'off'> }
    | undefined;
  return Object.fromEntries(
    Object.entries(own?.signals ?? {}).filter((e): e is [string, 'off'] => e[1] === 'off'),
  );
}

const signalsScan = defineOp({
  name: 'signals.scan',
  group: 'look',
  summary:
    'Scan a test or a whole launch for signals now (passed tests too): writes the hits, never changes a test',
  tags: { ...tags, effect: 'write' },
  params: { run: { type: 'string' }, launch: { type: 'string' }, tok: { type: 'number', default: 600 } },
  async run(i: { run?: string; launch?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const project = projectSignals(ctx.cwd);
    const lines: string[] = [];
    let n = 0;
    for (const r of runsIn(results, { run: i.run, launch: i.launch })) {
      const signals = effectiveSignals(project, switchedOff(r));
      const d = dirOf(results, r);
      const known = hitsOf(results, r);
      const log = readLog(d);
      const places = placesOf(log);
      const fresh = [
        ...scanLog(signals, log, 'later', places),
        ...scanOwn(signals, runCost(log), 'later', places),
        ...scanText(signals, readScreen(d), 'later', places),
      ].filter((h) => !known.some((k) => k.sig === h.sig));
      if (!fresh.length) continue;
      const all = [...known, ...fresh.map((h, k) => ({ ...h, id: `g${known.length + k + 1}` }))];
      const { writeFileSync } = await import('node:fs');
      writeFileSync(join(d, 'signals.jsonl'), `${all.map((h) => JSON.stringify(h)).join('\n')}\n`);
      n += fresh.length;
      for (const h of fresh) lines.push(`${ptrOf(r)} ${h.sig} at step ${h.st ?? '?'}: "${h.m}"`);
    }
    return reply([`${n} new hit${n === 1 ? '' : 's'}`, ...lines], i.tok);
  },
});

const signalsTry = defineOp({
  name: 'signals.try',
  group: 'look',
  summary: 'Dry run of a signal definition on a run or launch: what it would hit (for writing new signals)',
  tags,
  params: {
    def: {
      type: 'string',
      required: true,
      desc: 'the signal as JSON: {"about":"...","on":{"text":["\'oops\'"]}}',
    },
    run: { type: 'string' },
    launch: { type: 'string' },
    tok: { type: 'number', default: 600 },
  },
  async run(i: { def: string; run?: string; launch?: string; tok: number }, ctx) {
    let def: SignalDef;
    try {
      def = JSON.parse(i.def);
    } catch (e) {
      throw new PbError('E_INPUT', `the signal is not JSON: ${(e as Error).message}`);
    }
    const results = resultsDir(ctx.cwd);
    const lines: string[] = [];
    for (const r of runsIn(results, { run: i.run, launch: i.launch })) {
      const d = dirOf(results, r);
      const log = readLog(d);
      const places = placesOf(log);
      for (const h of [
        ...scanLog({ trial: def }, log, 'later', places),
        ...scanOwn({ trial: def }, runCost(log), 'later', places),
        ...scanText({ trial: def }, readScreen(d), 'later', places),
      ])
        lines.push(`${ptrOf(r)} step ${h.st ?? '?'} ${h.at ?? ''}: "${h.m}"`);
    }
    return reply(lines.length ? lines : ['it would hit nothing'], i.tok);
  },
});

const visualCompare = defineOp({
  name: 'visual.compare',
  group: 'look',
  summary:
    "A test's step pictures against its last pass: steps that look different, and steps whose change pattern differs (information only)",
  tags,
  params: { run: { type: 'string', required: true, pos: 0 }, tok: { type: 'number', default: 500 } },
  async run(i: { run: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const prev = listRecords(results).find(
      (x) => x.test.id === r.test.id && x.status === 'passed' && x.startedAt < r.startedAt,
    );
    if (!prev) return reply([`no earlier pass of "${r.test.title}"`], i.tok);
    // The step pictures alone: a pass has none of a failure.
    const pictures = (x: RunRecord) =>
      momentsOf(readLog(dirOf(results, x))).pictures.filter((p) => STEP_PICTURE.test(p.name));
    const fa = pictures(r);
    const fb = pictures(prev);
    const lines: string[] = [`${ptrOf(r)} vs ${ptrOf(prev)}`];
    for (const f of fa) {
      const g = fb.find((x) => x.st === f.st);
      if (!g) continue;
      try {
        const pa = decodePicture(readFileSync(picOf(results, f.img, ctx.cwd)));
        const pb = decodePicture(readFileSync(picOf(results, g.img, ctx.cwd)));
        const c = compareGrids(gridOf(pb), gridOf(pa), pa, VISUAL_DEFAULTS);
        if (c.chg > 0)
          lines.push(
            `  step ${f.st}: looks ${Math.round(c.chg * 1000) / 10}% different${c.boxes.length ? ` at ${JSON.stringify(c.boxes)}` : ''}`,
          );
      } catch {}
    }
    return reply(lines.length > 1 ? lines : [...lines, '  every step looks the same'], i.tok);
  },
});

/**
 * Rough isolation first: troubleshoot like a plumber, ruling
 * out what is unrelated before looking closely. Keeps a window round each anchor (a shortcut or any
 * search), drops what went as in the last pass and the noise, and says what it cut and why, so the
 * cut can be widened again. Nothing is deleted: it is a view.
 */
export function cutLog(
  entries: Entry[],
  anchors: Set<number>,
  o: { entries?: number; ms?: number; dropSteps?: Set<number>; dropNoise?: boolean },
): { kept: [number, number][]; cut: Record<string, number>; anchors: number } {
  const byId = new Map(entries.map((e, i) => [e.id, i]));
  const keep = new Array(entries.length).fill(false);
  const cut: Record<string, number> = {};
  const n = o.entries ?? (o.ms ? 0 : 5);
  for (const id of anchors) {
    const i = byId.get(id);
    if (i === undefined) continue;
    const t = entries[i].t;
    for (let j = Math.max(0, i - n); j <= Math.min(entries.length - 1, i + n); j++) keep[j] = true;
    if (o.ms) for (let j = 0; j < entries.length; j++) if (Math.abs(entries[j].t - t) <= o.ms) keep[j] = true;
  }
  if (!anchors.size) keep.fill(true);
  for (let j = 0; j < entries.length; j++) {
    if (!keep[j]) {
      cut['outside the window'] = (cut['outside the window'] ?? 0) + 1;
      continue;
    }
    const e = entries[j];
    if (anchors.has(e.id)) continue;
    if (o.dropSteps && e.st !== undefined && o.dropSteps.has(e.st)) {
      keep[j] = false;
      cut['went as in the last pass'] = (cut['went as in the last pass'] ?? 0) + 1;
    } else if (o.dropNoise && ((e as { n?: number }).n ?? 1) > 1 && e.k !== 'error') {
      keep[j] = false;
      cut['repeated noise'] = (cut['repeated noise'] ?? 0) + 1;
    }
  }
  const kept: [number, number][] = [];
  for (let j = 0; j < entries.length; j++) {
    if (!keep[j]) continue;
    const last = kept.at(-1);
    if (last && byId.get(last[1]) === j - 1) last[1] = entries[j].id;
    else kept.push([entries[j].id, entries[j].id]);
  }
  return { kept, cut, anchors: anchors.size };
}

const logCut = defineOp({
  name: 'log.cut',
  group: 'look',
  summary:
    "Cut a test's log down first: keep a window round each anchor (errors, failure, signals, calls, or any search: text, /regex/, an account number, a pointer), drop what went as in the last pass and the noise; says what it cut",
  example: 'npx playblocks log.cut r42 --around failure --drop same-as-pass,noise',
  tags,
  params: {
    run: { type: 'string', required: true, pos: 0, desc: 'a test attempt (r1a2b)' },
    around: {
      type: 'string',
      default: 'errors',
      desc: 'errors | failure | signals | calls | a search (words, "exact", /regex/) | a pointer (r1a2b/e12)',
    },
    entries: { type: 'number', desc: 'entries kept before and after each anchor (default 5)' },
    secs: { type: 'number', desc: 'or seconds before and after each anchor' },
    drop: { type: 'string', desc: 'same-as-pass, noise (comma-separated)' },
    tok: { type: 'number', default: 700 },
  },
  async run(
    i: { run: string; around: string; entries?: number; secs?: number; drop?: string; tok: number },
    ctx,
  ) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const es = readLog(dirOf(results, r));
    const ptr = ptrOf(r);
    const anchors = new Set<number>();
    const a = i.around.trim();
    const isCall = (e: Entry) => e.k === 'call' || e.k === 'net';
    if (a === 'errors') for (const e of es) (e.k === 'error' || e.lvl === 'error') && anchors.add(e.id);
    else if (a === 'failure') {
      const f = [...es].reverse().find((e) => e.k === 'error' || e.ok === false);
      if (f) anchors.add(f.id);
    } else if (a === 'calls') for (const e of es) isCall(e) && anchors.add(e.id);
    else if (a === 'signals') {
      for (const h of jsonl<Hit>(join(dirOf(results, r), 'signals.jsonl'))) {
        const id = Number(String(h.at ?? '').replace(/^.*\/e/, ''));
        if (id) anchors.add(id);
        else if (typeof h.st === 'number')
          for (const e of es) if (e.st === h.st && e.k === 'step') anchors.add(e.id);
      }
    } else if (/^r[0-9a-f]{4}(\.\d+)?\/e\d+$/.test(a)) anchors.add(Number(a.split('/e')[1]));
    else {
      const m = matcherOf(a);
      for (const e of es) if (m(e.msg) || (e.d !== undefined && m(JSON.stringify(e.d)))) anchors.add(e.id);
    }
    const drops = new Set(
      (i.drop ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    );
    let dropSteps: Set<number> | undefined;
    if (drops.has('same-as-pass')) {
      const other = lastPass(ctx.cwd, results, r);
      if (other) {
        const stepsOf = (x: Entry[]) =>
          x
            .filter((e) => e.k === 'step')
            .map((s) => ({
              key: s.key ?? s.msg,
              tpls: [...new Set(x.filter((e) => e.p === s.id && e.tpl).map((e) => templateText(x, e)))],
            }));
        const sp = spans(
          stepsOf(es),
          other.entries
            ? stepsOf(other.entries)
            : (other.hist?.steps ?? []).map((s) => ({ key: s.key, tpls: s.tpls })),
        );
        dropSteps = new Set();
        for (const [x, y] of sp.agree) for (let k = x; k <= y; k++) dropSteps.add(k);
      }
    }
    const c = cutLog(es, anchors, {
      entries: i.entries,
      ms: i.secs ? i.secs * 1000 : undefined,
      dropSteps,
      dropNoise: drops.has('noise'),
    });
    const keptCount = c.kept.reduce((n, [x, y]) => n + es.filter((e) => e.id >= x && e.id <= y).length, 0);
    const lines = [
      `${ptr}: kept ${keptCount} of ${es.length} entries round ${c.anchors} anchor${c.anchors === 1 ? '' : 's'} (${a})${
        !c.anchors ? ': nothing matched, so nothing was cut' : ''
      }`,
      ...Object.entries(c.cut).map(([why, n]) => `  cut ${n}: ${why}`),
      ...(drops.has('same-as-pass') && !dropSteps
        ? ['  no earlier pass to compare with: nothing cut for it']
        : []),
      ...c.kept.map(([x, y]) => `${ptr}/e${x}${y !== x ? `..e${y}` : ''}`),
    ];
    const first = c.kept[0];
    return reply(
      lines,
      i.tok,
      first ? `search.narrow ${ptr}/e${first[0]}..e${first[1]} --q "<text>"` : `runs.summary --run ${ptr}`,
    );
  },
});

/** What is new on the page a failed run left, by its failing step (`newOnPage`). */
function newAtFailure(cwd: string, results: string, r: RunRecord): string | undefined {
  if (r.status === 'passed' || r.status === 'skipped') return undefined;
  const pages = pagesOf(results, r);
  const st = failedStep(pages.entries)?.st;
  return st === undefined ? undefined : newOnPage(pages, st, cwd);
}

export const runsCause = defineOp({
  name: 'runs.cause',
  group: 'records',
  guide: { layer: 'isolate', rank: 3, next: '`runs_window <run> --at failure --back`' },
  summary:
    'Why a run failed, in one small reply: the first failing step, what is new on the page it left, the earlier step where it diverged from the last pass, and the first signal',
  tags,
  params: {
    run: { type: 'string', required: true, pos: 0, desc: RUN_REF },
    tok: { type: 'number', default: 200 },
  },
  async run(i: { run: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const ptr = ptrOf(r);
    const es = readLog(dirOf(results, r));
    const failed = failedStep(es);
    const failing = failed ? `step ${failed.st} ${failed.msg}` : (r.errors[0]?.msg ?? 'no failing step');
    const stepsOf = (entries: Entry[]) =>
      entries
        .filter((e) => e.k === 'step')
        .map((s) => ({
          key: s.key ?? s.msg,
          tpls: [...new Set(entries.filter((e) => e.p === s.id && e.tpl).map((e) => e.tpl!))],
        }));
    const ours = es.some((e) => e.k === 'step')
      ? stepsOf(es)
      : r.steps.map((s) => ({ key: s.id ?? s.title, tpls: [] as string[] }));
    const other = lastPass(ctx.cwd, results, r);
    let diverged = 'no earlier pass';
    let divergeStep: number | undefined;
    if (other) {
      const theirs = other.entries
        ? stepsOf(other.entries)
        : (other.hist?.steps ?? []).map((s) => ({ key: s.key ?? '', tpls: s.tpls }));
      const sp = spans(ours, theirs);
      divergeStep = sp.differ[0];
      diverged = divergeStep
        ? `step ${divergeStep} ${ours[divergeStep - 1]?.key ?? ''}`
        : 'no step diverges from the last pass';
    }
    // What PlayBlocks itself cost is no sign of what went wrong.
    const hit = hitsOf(results, r).find((h) => h.src !== 'own');
    const first = (r.summary as { first?: { sig: string; step?: unknown }[] } | undefined)?.first?.[0];
    const signal = hit
      ? `${hit.sig} at step ${Array.isArray(hit.st) ? hit.st.join(' to ') : (hit.st ?? '?')}: ${hit.m}`
      : first
        ? `${first.sig} at step ${Array.isArray(first.step) ? first.step.join(' to ') : (first.step ?? '?')}`
        : 'none';
    const page = newAtFailure(ctx.cwd, results, r);
    const next = divergeStep
      ? `log.find --run ${ptr} --step ${divergeStep}`
      : hit?.at
        ? `log.get ${ptr}/${hit.at} --around 2`
        : (looksAtFailure(results, r)[0] ?? `runs.summary --run ${ptr}`);
    return reply(
      [
        `${ptr} ${r.status} ${r.test.title}`,
        `failing: ${failing}`,
        ...(page ? [page] : []),
        `diverged: ${diverged}`,
        `signal: ${signal}`,
      ],
      i.tok,
      next,
    );
  },
});

export const logOps = [
  runsSummary,
  runsCause,
  logCut,
  logFind,
  logGet,
  logTree,
  logDeep,
  logPatterns,
  logFiles,
  findText,
  findFirst,
  findAcross,
  findSimilar,
  runsDiff,
  runsBaseline,
  runsBeside,
  runsTrend,
  runsOwn,
  exportHar,
  exportOtel,
  exportPerfetto,
  failuresGroups,
  shotsTimeline,
  shotsAt,
  shotsFind,
  shotsDiff,
  shotsText,
  shotsGet,
  indexRebuild,
  signalsFirst,
  signalsList,
  signalsRegistry,
  signalsScan,
  signalsTry,
  visualCompare,
];

/**
 * The failure's composite snapshot as one timeline entry: its pointer (`snap:<run>.failure`, by
 * which `shots.get` gives its picture too), the first line of what a person saw there, and the whole
 * outline to search. Undefined when there is none or it does not read.
 */
export async function failureComposite(
  results: string,
  r: RunRecord,
): Promise<{ snap: string; picture: boolean; aside?: true; head: string; text: string } | undefined> {
  const ptr = ptrOf(r);
  const { file: snapFile, picture, aside } = failureOf(results, pagesOf(results, r)) ?? {};
  if (!snapFile) return undefined;
  try {
    const { loadSnapshot, outline } = await import('../snapshot/index.ts');
    const kept = loadSnapshot(snapFile);
    const seen = outline(kept, { mode: 'human' });
    const head = seen.split('\n').find((l) => l && !l.startsWith('#')) ?? 'nothing a person sees';
    return {
      snap: `snap:${ptr}.failure`,
      picture: !!(picture ?? kept.file.screenshot),
      ...(aside ? { aside } : {}),
      head,
      text: outline(kept, { mode: 'full' }),
    };
  } catch {
    // A snapshot that does not read is skipped. The log entries still stand.
    return undefined;
  }
}
