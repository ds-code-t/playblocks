// What the reporter writes beside each record when an attempt ends (Dan, voice, 2026-12-06 11:52
// to 12:17, locked; built from docs/research/ai-efficient-logs-deep-research.md, section 12):
// the entry timeline (log.jsonl and, where depth was raised and kept, deep.jsonl.gz), the
// pictures stored once with change scores, the signal scan with the failure back-scan, the
// analysis against earlier passes, the summary (L1) and the index rows. Passive: it reads what the
// test left behind and never changes a test.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { buildEntries, type Entry, entryLine, type Templates, templateOf } from './entries.ts';
import type { History, HistoryRun } from './logindex.ts';
import {
  decodePicture,
  hamming,
  type Pic,
  processShots,
  type ShotRow,
  VISUAL_DEFAULTS,
  type VisualSettings,
  visualLine,
} from './shots.ts';
import {
  effectiveSignals,
  type Hit,
  SIGNAL_SCAN_DEFAULTS,
  type SignalMap,
  type SignalScan,
  scanLog,
  scanPictures,
  scanText,
} from './signals.ts';

export interface EvidenceInput {
  launchDir: string;
  runDir: string;
  runId: string;
  /** Short form of the run id for pointers (r + the folder's hash part). */
  ptr: string;
  launch: string;
  test: { id: string; title: string };
  status: string;
  startedAt: number;
  ms: number;
  steps: { title: string; path: string; start: number; ms: number; ok: boolean; err?: string; id?: string }[];
  events: Record<string, unknown>[];
  errors: { msg: string; stack?: string }[];
  /** Frozen pages kept before element actions: their name ("frozen: <phrase>") and file. */
  frozen: { name: string; file: string }[];
  /** The complete copy kept at a failure, if any. */
  failureCopy?: string;
  machine?: string;
  branch?: string;
  /** The browser's watch stream kept for a failed test. */
  watchFile?: string;
}

export interface Summary {
  status: string;
  line: string;
  first?: {
    sig: string;
    step?: number | [number, number];
    at?: string;
    img?: string;
    stillThere?: boolean;
  }[];
  visual?: string;
  baseline?: string;
  group?: string;
  notChecked?: string[];
  more: string[];
}

export interface EvidenceOutput {
  summary: Summary;
  files: Record<string, unknown>;
  /** The text form of the summary (console and runs.summary --lines). */
  lines: string[];
  entries: Entry[];
  shots: ShotRow[];
  hits: Hit[];
}

const textOfHtml = (html: string) =>
  html
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** Median and median absolute deviation. */
export function medianMad(xs: number[]): { median: number; mad: number } {
  if (!xs.length) return { median: 0, mad: 0 };
  const s = [...xs].sort((a, b) => a - b);
  const med = (a: number[]) =>
    a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
  const median = med(s);
  return { median, mad: med(s.map((x) => Math.abs(x - median)).sort((a, b) => a - b)) };
}

/**
 * Spans of agreement between two step sequences (a longest common subsequence on step key plus
 * its set of templates): "steps 1 to 8 agree; step 9 diverges; 10 to 12 only here".
 */
export function spans(
  a: { key: string; tpls: string[] }[],
  b: { key: string; tpls: string[] }[],
): { agree: [number, number][]; differ: number[]; onlyHere: number[] } {
  const sig = (x: { key: string; tpls: string[] }) => `${x.key}|${[...x.tpls].sort().join(',')}`;
  const sameKey = (i: number, j: number) => a[i].key === b[j].key;
  const n = a.length;
  const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      L[i][j] = sameKey(i, j) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const agree: [number, number][] = [];
  const differ: number[] = [];
  const onlyHere: number[] = [];
  let i = 0;
  let j = 0;
  let run: [number, number] | undefined;
  while (i < n) {
    if (j < m && sameKey(i, j)) {
      if (sig(a[i]) === sig(b[j])) {
        if (run && run[1] === i) run[1] = i + 1;
        else agree.push((run = [i + 1, i + 1]));
      } else {
        differ.push(i + 1);
        run = undefined;
      }
      i++;
      j++;
    } else if (j < m && L[i][j + 1] >= L[i + 1][j]) j++;
    else {
      onlyHere.push(i + 1);
      run = undefined;
      i++;
    }
  }
  return { agree, differ, onlyHere };
}

/** Write a deep log as gzip members of 256 entries, so one member is read at a time. */
function writeDeep(
  file: string,
  deep: Entry[],
): { members: { from: number; offset: number; size: number }[] } {
  const parts: Buffer[] = [];
  const members: { from: number; offset: number; size: number }[] = [];
  let offset = 0;
  for (let i = 0; i < deep.length; i += 256) {
    const gz = gzipSync(
      Buffer.from(
        `${deep
          .slice(i, i + 256)
          .map((e) => JSON.stringify(e))
          .join('\n')}\n`,
      ),
    );
    members.push({ from: deep[i].id, offset, size: gz.length });
    parts.push(gz);
    offset += gz.length;
  }
  writeFileSync(file, Buffer.concat(parts));
  return { members };
}

/** Write log.jsonl with an offset table (every 64th entry's byte position). */
function writeLog(file: string, entries: Entry[]): { entries: number; offsets: [number, number][] } {
  let pos = 0;
  const offsets: [number, number][] = [];
  const lines: string[] = [];
  entries.forEach((e, i) => {
    const line = `${JSON.stringify(e)}\n`;
    if (i % 64 === 0) offsets.push([e.id, pos]);
    pos += Buffer.byteLength(line);
    lines.push(line);
  });
  writeFileSync(file, lines.join(''));
  return { entries: entries.length, offsets };
}

export function writeEvidence(inp: EvidenceInput, tpl: Templates, history?: History): EvidenceOutput {
  const settings = (inp.events.find((e) => e.type === 'signals-settings') ?? {}) as {
    signals?: SignalMap;
    signalScan?: Partial<SignalScan>;
    visual?: Partial<VisualSettings>;
    logDepth?: string;
    keepDeep?: string;
  };
  const failed = inp.status !== 'passed' && inp.status !== 'skipped';
  // 1. Entries.
  const { entries, deep } = buildEntries(
    {
      title: inp.test.title,
      status: inp.status,
      startedAt: inp.startedAt,
      ms: inp.ms,
      steps: inp.steps,
      events: inp.events,
      errors: inp.errors,
      watch: readWatch(inp.watchFile),
    },
    tpl,
  );
  const files: Record<string, unknown> = {};
  // The page's style fingerprint, the last one the test recorded (batch 3, G84).
  const style = [...inp.events].reverse().find((e) => e.type === 'style') as
    | { fp?: string; parts?: Record<string, string> }
    | undefined;
  if (style?.fp) files.style = { fp: style.fp, parts: style.parts ?? {} };
  files.log = writeLog(join(inp.runDir, 'log.jsonl'), entries);
  // Deep entries are kept only where they may matter: a failed test, or keepDeep: always.
  if (deep.length && (failed || settings.keepDeep === 'always'))
    files.deep = {
      file: 'deep.jsonl.gz',
      count: deep.length,
      ...writeDeep(join(inp.runDir, 'deep.jsonl.gz'), deep),
    };
  // 2. Pictures: each step's shot, stored once, scored against the step before.
  const visual = { ...VISUAL_DEFAULTS, ...(settings.visual ?? {}) };
  // Only the step pictures (after: ...) make the timeline; a captioned picture or a picture of part
  // of the screen is an extra and is never compared (batch 3, G86).
  const stepShots = entries
    .filter((e) => e.k === 'shot' && /^(after|appeared): /.test(String(e.msg)))
    .map((e) => {
      const id = (e.ref?.[0] ?? '').replace(/^img:/, '');
      const d = (e.d ?? {}) as { file?: string; keep?: boolean };
      // A dropped picture (score only, G85) is read from where the worker left it.
      const file =
        d.keep === false
          ? d.file && existsSync(d.file)
            ? d.file
            : undefined
          : id
            ? shotFile(inp.launchDir, id)
            : undefined;
      return { e, file, keep: d.keep !== false };
    })
    .filter((x): x is typeof x & { file: string } => !!x.file);
  const pics = stepShots.map((x) => ({ file: x.file, st: x.e.st, at: x.e.t, keep: x.keep }));
  const { rows: shots, notes } = processShots(inp.launchDir, pics, visual);
  for (const x of stepShots) if (!x.keep) rmSync(x.file, { force: true });
  if (shots.length)
    files.shots = {
      count: shots.length,
      distinct: new Set(shots.map((s) => s.img).filter(Boolean)).size,
      ...(shots.some((s) => !s.img) ? { dropped: shots.filter((s) => !s.img).length } : {}),
      notes,
    };
  // Each shot entry carries its change score.
  shots.forEach((s, i) => {
    const e = stepShots[i]?.e;
    if (!e) return;
    const d = { ...(e.d as object) } as Record<string, unknown>;
    delete d.file;
    e.d = {
      ...d,
      ...(s.unscored ? { unscored: true } : { chg: Math.round(s.chg * 100000) / 100000 }),
      ...(s.self ? { self: Math.round(s.self * 1000) / 1000 } : {}),
      ...(s.big ? { big: true } : {}),
      ...(s.same ? { same: true } : {}),
      ...(s.boxes?.length ? { boxes: s.boxes } : {}),
      ...(s.dhash ? { ph: s.dhash } : {}),
      ...(s.pal ? { pal: s.pal } : {}),
    };
    e.ref = s.img ? [`img:${s.img}`] : [];
  });
  files.log = writeLog(join(inp.runDir, 'log.jsonl'), entries);
  // The flipbook (Grok's session C): a manifest over the pictures already kept, played by the
  // still viewer with a playhead. Each frame shows from its own time until the next one's.
  if (shots.length) {
    const frames = shots
      .filter((r, i) => r.img && (i === 0 || !r.same))
      .map((r, i, all) => ({
        img: r.img,
        ...(r.st !== undefined ? { st: r.st } : {}),
        t: r.at ?? 0,
        dur: Math.max(0, (all[i + 1]?.at ?? inp.ms) - (r.at ?? 0)),
        chg: Math.round(r.chg * 1000) / 1000,
        ...(r.boxes?.length ? { boxes: r.boxes } : {}),
      }));
    writeFileSync(
      join(inp.runDir, 'flip.json'),
      JSON.stringify({
        v: 2,
        ...(stepShots.some((x) => (x.e.d as { masked?: boolean } | undefined)?.masked)
          ? { masked: true }
          : {}),
        w: shots[0].w,
        h: shots[0].h,
        frames,
        // The one timeline (batch 3, G90, G91): what happened between pictures, on the same clock:
        // changes on the page, what appeared, and the input track; the player draws them as layers.
        marks: entries
          .filter((e) => e.k === 'delta' || e.k === 'input' || (e.k === 'dom' && /^appeared:/.test(e.msg)))
          .filter((e) => !(e.k === 'input' && (e.d as { sub?: string })?.sub === 'path'))
          .slice(0, 2000)
          .map((e) => ({
            t: e.t,
            k: e.k === 'dom' ? 'appeared' : e.k,
            msg: e.msg,
            ...(typeof (e.d as { x?: number })?.x === 'number'
              ? { x: (e.d as { x: number }).x, y: (e.d as { y: number }).y }
              : {}),
          })),
        // The composite kept before each element step (the frozen page): the timeline's view of the
        // page at that moment (batch 3, G92), by the step's time.
        pages: inp.frozen
          .map((f) => {
            const phrase = f.name.replace(/^frozen: /, '').slice(0, 160);
            const e = entries.find((x) => x.k === 'phrase' && x.msg === phrase);
            return e
              ? { t: e.t, st: e.st, file: relative(inp.runDir, f.file).replaceAll('\\', '/') }
              : undefined;
          })
          .filter(Boolean),
        pointer: entries
          .filter((e) => e.k === 'input')
          .flatMap((e) => {
            const d = (e.d ?? {}) as { pts?: [number, number, number][]; x?: number; y?: number };
            return d.pts ?? (typeof d.x === 'number' ? [[e.t, d.x, d.y as number]] : []);
          })
          .slice(0, 20000),
      }),
    );
    files.flip = 'flip.json';
  }
  // 3. Text a person saw: frozen pages before element actions, the failure's copy.
  const texts: { st?: number; at?: string; img?: string; text: string; t?: number }[] = [];
  for (const f of inp.frozen) {
    try {
      const raw = readFileSync(f.file);
      const html = raw[0] === 0x1f ? gunzipSync(raw).toString('utf8') : raw.toString('utf8');
      const phrase = f.name.replace(/^frozen: /, '');
      const e = entries.find((x) => x.k === 'phrase' && x.msg === phrase.slice(0, 160));
      texts.push({
        ...(e?.st ? { st: e.st } : {}),
        ...(e ? { at: `e${e.id}`, t: e.t } : {}),
        text: textOfHtml(html).slice(0, 50000),
      });
    } catch {}
  }
  if (inp.failureCopy && existsSync(inp.failureCopy)) {
    const lastStep = [...entries].reverse().find((e) => e.k === 'step');
    texts.push({
      ...(lastStep?.st ? { st: lastStep.st } : {}),
      at: 'failure',
      text: textOfHtml(readFileSync(inp.failureCopy, 'utf8')).slice(0, 50000),
      t: inp.ms,
    });
  }
  // 4. Signals, for failed tests (always) and passed ones when signalScan.passed is end.
  const scan = { ...SIGNAL_SCAN_DEFAULTS, ...(settings.signalScan ?? {}) };
  const signals = effectiveSignals(settings.signals);
  let hits: Hit[] = [];
  const notChecked: string[] = [];
  if (failed || scan.passed === 'end') {
    const deadline = Date.now() + scan.budgetMs;
    hits.push(...scanLog(signals, entries, 'end'));
    if (Date.now() < deadline) hits.push(...scanText(signals, texts, 'end'));
    else notChecked.push('on-screen text (budget)');
    const cache = new Map<string, Pic | undefined>();
    const load = (img: string) => {
      if (!cache.has(img)) {
        try {
          const f = shotFile(inp.launchDir, img);
          cache.set(img, f ? decodePicture(readFileSync(f)) : undefined);
        } catch {
          cache.set(img, undefined);
        }
      }
      return cache.get(img);
    };
    if (Date.now() < deadline) {
      const p = scanPictures(signals, shots, load, 'end', deadline);
      hits.push(...p.hits);
      notChecked.push(...p.notChecked);
    } else notChecked.push('pictures (budget)');
    notChecked.push('on-screen text in pictures (no OCR engine in plain runs)');
    // A picture shared by several steps: the hit names the range.
    hits = hits.map((h, i) => {
      const out: Hit = { ...h, id: `g${i + 1}` };
      if (typeof h.st === 'number') {
        const k = shots.findIndex((s) => s.st === h.st);
        if (k >= 0) {
          let j = k;
          while (j + 1 < shots.length && shots[j + 1].same) j++;
          if (j > k && shots[j].st !== undefined) out.st = [h.st, shots[j].st as number];
        }
      }
      return out;
    });
    writeFileSync(
      join(inp.runDir, 'signals.jsonl'),
      hits.map((h) => JSON.stringify(h)).join('\n') + (hits.length ? '\n' : ''),
    );
    files.signals = { count: hits.length, ...(notChecked.length ? { notChecked } : {}) };
  }
  // 5. Analysis against the last passes of the same test (history.db).
  const stepRows = entries
    .filter((e) => e.k === 'step')
    .map((s) => ({
      key: s.key ?? `${s.msg}`,
      title: s.msg,
      ms: s.ms ?? 0,
      tpls: [...new Set(entries.filter((e) => e.p === s.id && e.tpl).map((e) => e.tpl!))],
    }));
  const tplCounts: Record<string, number> = {};
  for (const e of entries) if (e.tpl) tplCounts[e.tpl] = (tplCounts[e.tpl] ?? 0) + (e.n ?? 1);
  const at = new Date(inp.startedAt).toISOString();
  const baseline: HistoryRun[] = history ? history.baseline(inp.test.id, at, 10) : [];
  const analysis: Record<string, unknown> = { baselineRuns: baseline.map((b) => b.run) };
  let baselineLine: string | undefined;
  if (baseline.length) {
    const last = baseline[0];
    const sp = spans(stepRows, last.steps);
    analysis.spans = sp;
    const seen = new Set(baseline.flatMap((b) => Object.keys(b.tpls).map((t) => patternOfId(tpl, t) ?? t)));
    const newTpls = Object.keys(tplCounts).filter((t) => !seen.has(patternOfId(tpl, t) ?? t));
    analysis.newTemplates = newTpls;
    const slow: string[] = [];
    for (const s of stepRows) {
      const prev = baseline
        .map((b) => b.steps.find((x) => x.key === s.key)?.ms)
        .filter((x): x is number => typeof x === 'number');
      if (prev.length < 3) continue;
      const { median, mad } = medianMad(prev);
      if (s.ms > median * 4 && s.ms - median > Math.max(500, 5 * mad))
        slow.push(
          `${s.title.slice(0, 40)}: ${(s.ms / 1000).toFixed(1)} s, usually ${(median / 1000).toFixed(1)} s`,
        );
    }
    analysis.slow = slow;
    // "This run changed" (Grok's session D, measured): three rules, each saying which fired. A
    // template never seen in the baseline; a count above the baseline's highest; a pair of
    // templates in a row the baseline never had.
    const changes: { rule: 'new template' | 'count above baseline' | 'unseen pair'; what: string }[] = [];
    for (const t of newTpls)
      changes.push({ rule: 'new template', what: `${t}: ${patternOfId(tpl, t) ?? ''}`.slice(0, 160) });
    for (const [t, n] of Object.entries(tplCounts)) {
      const pat = patternOfId(tpl, t) ?? t;
      const max = Math.max(0, ...baseline.map((b) => b.tpls[pat] ?? 0));
      if (max > 0 && n > max)
        changes.push({ rule: 'count above baseline', what: `${t} ×${n} (at most ${max} before)` });
    }
    const seenPairs = new Set(baseline.flatMap((b) => b.pairs));
    for (const pr of pairsOf(entries, tpl))
      if (seenPairs.size && !seenPairs.has(pr)) changes.push({ rule: 'unseen pair', what: pr.slice(0, 160) });
    analysis.changes = changes.slice(0, 50);
    const bursts = changes.filter((c) => c.rule === 'count above baseline').map((c) => c.what);
    analysis.bursts = bursts;
    const visualDiff: number[] = [];
    for (const s of shots) {
      const b = last.shots.find((x) => x.st === s.st);
      if (b?.dhash && s.dhash && hamming(b.dhash, s.dhash) > 10) visualDiff.push(s.st ?? 0);
    }
    analysis.visualDiff = visualDiff;
    const firstAgree = sp.agree[0];
    const diverge = sp.differ[0] ?? sp.onlyHere[0];
    baselineLine = `vs last pass ${last.run.split('/').pop()?.slice(-12)}: ${firstAgree ? `steps ${firstAgree[0]} to ${firstAgree[1]} agree` : 'no steps agree'}${diverge ? `; step ${diverge} diverges` : '; same steps'}${changes.length ? `; ${changes.length} change${changes.length > 1 ? 's' : ''} (${[...new Set(changes.map((c) => c.rule))].join(', ')})` : ''}${slow.length ? `; slow: ${slow[0]}` : ''}`;
  }
  writeFileSync(join(inp.runDir, 'analysis.json'), JSON.stringify(analysis, null, 1));
  files.analysis = 'analysis.json';
  // 6. Summary (L1).
  const failEntry =
    entries.find((e) => e.k === 'error') ??
    [...entries].reverse().find((e) => e.ok === false && e.k !== 'test');
  const failStep = failEntry ? entries.find((e) => e.id === failEntry.p && e.k === 'step') : undefined;
  const nSteps = entries.filter((e) => e.k === 'step').length;
  const sig = failEntry?.sig;
  let group: string | undefined;
  if (sig && history) {
    const same = history.bySig(sig).filter((r) => r.testId !== inp.test.id);
    if (same.length)
      group = `same failure in ${new Set(same.map((r) => r.testId)).size} other test${same.length > 1 ? 's' : ''} (sig:${sig})`;
  }
  const first: NonNullable<Summary['first']> = [];
  for (const h of hits) {
    const stillThere =
      h.src === 'text' ? texts.at(-1)?.text.toLowerCase().includes(h.m.toLowerCase()) : undefined;
    first.push({
      sig: h.sig,
      ...(h.st !== undefined ? { step: h.st } : {}),
      ...(h.at ? { at: h.at } : {}),
      ...(h.img ? { img: h.img } : {}),
      ...(stillThere !== undefined ? { stillThere } : {}),
    });
  }
  const vline = visualLine(shots);
  const line = failed
    ? `FAIL at step ${failStep?.st ?? '?'}/${nSteps}${failEntry ? ` (e${failEntry.id})` : ''}: ${(failStep?.msg ?? '').slice(0, 80)}${failEntry ? `: ${failEntry.msg.slice(0, 100)}` : ''}`
    : `${inp.status.toUpperCase()} ${nSteps} steps`;
  const more = [
    ...(failEntry ? [`log.get ${inp.ptr}/e${failEntry.id} around=3`] : []),
    ...(hits.length ? [`signals.first ${inp.ptr}`] : []),
    ...(shots.length ? [`shots.timeline ${inp.ptr}`] : []),
    ...(baseline.length && failed ? [`runs.diff ${inp.ptr}`] : []),
  ];
  const summary: Summary = {
    status: inp.status,
    line,
    ...(first.length ? { first } : {}),
    ...(vline ? { visual: vline } : {}),
    ...(baselineLine && failed ? { baseline: baselineLine } : {}),
    ...(group ? { group } : {}),
    ...(notChecked.length ? { notChecked } : {}),
    more,
  };
  const lines = summaryLines(inp, summary, entries);
  // 7. Index rows and history.
  const machine = inp.machine;
  // What a person saw, by step: the text tools (shots.at, search.first) read it here.
  if (texts.length)
    writeFileSync(join(inp.runDir, 'screen.jsonl'), `${texts.map((t) => JSON.stringify(t)).join('\n')}\n`);
  history?.add({
    run: inp.runId,
    launch: inp.launch,
    testId: inp.test.id,
    title: inp.test.title,
    status: inp.status,
    at,
    ms: inp.ms,
    steps: stepRows,
    tpls: Object.fromEntries(Object.entries(tplCounts).map(([k, v]) => [patternOfId(tpl, k) ?? k, v])),
    pairs: pairsOf(entries, tpl),
    shots: shots.map((s) => ({ st: s.st, chg: s.chg, dhash: s.dhash })),
    ...(sig ? { sig } : {}),
    ...(machine ? { machine } : {}),
    ...(inp.branch ? { branch: inp.branch } : {}),
  });
  return { summary, files, lines, entries, shots, hits };
}

/** Template patterns that follow each other in the log ("a -> b"), each once. */
export function pairsOf(entries: Entry[], tpl: Templates): string[] {
  const out = new Set<string>();
  let prev: string | undefined;
  for (const e of entries) {
    if (!e.tpl) continue;
    const pat = patternOfId(tpl, e.tpl) ?? e.tpl;
    if (prev) out.add(`${prev} -> ${pat}`);
    prev = pat;
  }
  return [...out];
}

/** The history keeps template patterns, not launch-local ids (T ids are per launch). */
function patternOfId(tpl: Templates, id: string): string | undefined {
  return tpl.patternOf(id);
}

/** The text form: a passed test is one line, a failed one about six, every line ends in pointers. */
export function summaryLines(
  inp: { test: { title: string }; ms: number; ptr: string },
  s: Summary,
  entries: Entry[],
): string[] {
  const head = `${s.status === 'passed' ? 'PASS' : s.status === 'skipped' ? 'SKIP' : 'FAIL'} ${inp.test.title}  ${(inp.ms / 1000).toFixed(1)}s  ${inp.ptr}`;
  if (s.status === 'passed' || s.status === 'skipped') return [head];
  const out = [head, `  ${s.line.replace(/^FAIL /, '')}`];
  for (const f of (s.first ?? []).slice(0, 2)) {
    const st = Array.isArray(f.step)
      ? `steps ${f.step[0]} to ${f.step[1]}`
      : f.step !== undefined
        ? `step ${f.step}`
        : '';
    out.push(`  first sign: ${f.sig}${st ? ` at ${st}` : ''} (${[f.at, f.img].filter(Boolean).join(', ')})`);
  }
  if (s.baseline) out.push(`  ${s.baseline}`);
  if (s.group) out.push(`  ${s.group}`);
  if (s.visual) out.push(`  visual: ${s.visual}`);
  out.push(`  next: ${s.more.slice(0, 3).join(' | ')}`);
  void entries;
  void entryLine;
  void templateOf;
  return out;
}

function readWatch(file: string | undefined): Record<string, unknown>[] | undefined {
  for (const f of file ? [file] : []) {
    if (!existsSync(f)) continue;
    try {
      return readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l));
    } catch {}
  }
  return undefined;
}

/** A stored picture's file in the launch's shots folder (PNG, or JPEG from older runs). */
export function shotFile(launchDir: string, id: string): string | undefined {
  for (const ext of ['png', 'jpg']) {
    const f = join(launchDir, 'shots', `${id}.${ext}`);
    if (existsSync(f)) return f;
  }
  return undefined;
}
