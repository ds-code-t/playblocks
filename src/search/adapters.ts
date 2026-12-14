// Adapters (Dan, voice, 2026-12-06 14:46: the search core is decoupled; generic.ts): each source
// becomes a generic input with a pointer per item. A run's log, deep log, what was on screen and
// OCR text become a sequence; a composite snapshot becomes a tree; a picture becomes an image.
//
// Unified search for agents (Dan, voice, 2026-12-06 14:44): one search core, three tiers, over
// every kind of data PlayBlocks keeps: composite snapshots (the universal form; a live page is
// searched through its snapshot), logs and deep logs, and screenshots (by the text a person saw at
// that step, and OCR where an engine exists; never pixels in tier 1).
//
// - Tier 1, find anywhere (Ctrl+F): a flat, normalised text view of each source (lower case,
//   whitespace and punctuation folded, diacritics folded; "double quotes keep case", 'single quotes
//   ignore case', /regex/ on the raw text) searched by a scan; only coarse hits: a count, then a
//   pointer and a few words of context per hit, repeats folded, within a token budget.
// - Tier 2, narrow: a query inside one pointer: a snapshot subtree, a log span (two entries, one
//   step, one test), a time range, or a picture region.
// - Tier 3, exact: the source's own matcher inside that scope: the composite query engine (CSS,
//   XPath, role and name, descriptions), log entry fields, the grid change test, or a sub-image
//   template search inside a given box.
//
// One pointer format (the logs' own): r1a2b (a test attempt), r1a2b/e212 (an entry),
// r1a2b/e10..e40 (a span), r1a2b/st9 (a step), r1a2b/t1000..5000 (a time range), r1a2b/d4 (a deep
// entry), snap:<key> and snap:<key>/n12 (a snapshot and a node), img:<id>@x,y,w,h (a picture region).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { type Entry, readLog, type RunRecord } from '../records/index.ts';
import { listLaunches, listRecords, resultsDir } from '../record-tools/index.ts';
import { PbError } from '../registry/index.ts';
import { decodePicture, sha12 } from '../records/index.ts';
import { loadSnapshot, type Snapshot, type SNode } from '../snapshot/index.ts';
import {
  type Img,
  range,
  type SeqItem,
  type TextItem,
  type TreeNode,
  treeItems,
} from '../search-core/index.ts';

/** One searchable line of a source, with its pointer. */
export interface Line {
  ptr: string;
  /** Which source: log, deep, screen, snapshot, ocr. */
  src: string;
  text: string;
  /** For narrowing: the run, the step, the time, the entry id, the snapshot node. */
  run?: string;
  st?: number;
  t?: number;
  id?: number;
  node?: string;
}

/** The short pointer of a run. */
export const ptrOf = (r: RunRecord) => `r${r.test.id.slice(0, 4)}${r.retry ? `.${r.retry}` : ''}`;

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

/** OCR seam: an engine registered by a driver or a plugin; results cached by picture hash. */
type Ocr = (png: Uint8Array) => Promise<{ text: string; box?: [number, number, number, number] }[]>;
let ocrEngine: Ocr | undefined;
export function registerOcr(fn: Ocr | undefined): void {
  ocrEngine = fn;
}
export function hasOcr(): boolean {
  return !!ocrEngine;
}

/** The OCR words of a kept picture, from the cache (filled after a run, or by search.exact). */
export function ocrCached(
  cwd: string,
  img: string,
): { text: string; box?: [number, number, number, number] }[] | undefined {
  const f = join(cwd, '.playblocks', 'ocr', `${img}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : undefined;
}

export async function ocrPicture(
  cwd: string,
  img: string,
  file: string,
): Promise<{ text: string; box?: [number, number, number, number] }[] | undefined> {
  const hit = ocrCached(cwd, img);
  if (hit) return hit;
  if (!ocrEngine) return undefined;
  const words = await ocrEngine(readFileSync(file));
  const { mkdirSync, writeFileSync } = await import('node:fs');
  mkdirSync(join(cwd, '.playblocks', 'ocr'), { recursive: true });
  writeFileSync(join(cwd, '.playblocks', 'ocr', `${img}.json`), JSON.stringify(words));
  return words;
}

/** Lines of one test attempt: its log, deep log (when kept), what was on screen, OCR of its pictures. */
export function runLines(cwd: string, results: string, r: RunRecord): Line[] {
  const d = join(results, r.id);
  const p = ptrOf(r);
  const out: Line[] = [];
  for (const e of readLog(d))
    out.push({
      ptr: `${p}/e${e.id}`,
      src: e.src ?? 'log',
      text: e.msg,
      run: p,
      ...(e.st ? { st: e.st } : {}),
      t: e.t,
      id: e.id,
    });
  const deep = join(d, 'deep.jsonl.gz');
  if (existsSync(deep))
    for (const line of gunzipSync(readFileSync(deep)).toString('utf8').split('\n')) {
      if (!line.trim()) continue;
      const e = JSON.parse(line) as Entry;
      out.push({
        ptr: `${p}/d${e.id}`,
        src: 'deep',
        text: e.msg,
        run: p,
        ...(e.st ? { st: e.st } : {}),
        t: e.t,
      });
    }
  for (const s of jsonl<{ st?: number; text: string; t?: number; at?: string }>(join(d, 'screen.jsonl')))
    out.push({
      ptr: `${p}/st${s.st ?? 0}`,
      src: 'screen',
      text: s.text,
      run: p,
      ...(s.st ? { st: s.st } : {}),
      ...(s.t !== undefined ? { t: s.t } : {}),
    });
  // OCR text of the kept pictures, where an engine filled the cache.
  for (const e of readLog(d)) {
    if (e.k !== 'shot' || !e.ref?.[0]) continue;
    const img = e.ref[0].replace(/^img:/, '');
    const words = ocrCached(cwd, img);
    if (words?.length)
      out.push({
        ptr: `img:${img}`,
        src: 'ocr',
        text: words.map((w) => w.text).join(' '),
        run: p,
        ...(e.st ? { st: e.st } : {}),
        t: e.t,
      });
  }
  return out;
}

/** Snapshot files PlayBlocks keeps: the agents' session snapshots and each failure's composite. */
export function snapshotFiles(
  cwd: string,
  results: string,
  run?: RunRecord,
): { key: string; file: string }[] {
  const out: { key: string; file: string }[] = [];
  if (!run) {
    const sd = join(cwd, '.playblocks', 'snapshots');
    if (existsSync(sd))
      for (const f of readdirSync(sd)
        .filter((x) => x.endsWith('.json'))
        .sort())
        out.push({ key: basename(f, '.json'), file: join(sd, f) });
  }
  for (const r of run ? [run] : listRecords(results, listLaunches(results)[0]?.id)) {
    const f = join(results, r.id, 'diagnosis', 'snapshot.json');
    if (existsSync(f)) out.push({ key: `${ptrOf(r)}.failure`, file: f });
  }
  return out;
}

const snapCache = new Map<string, Snapshot>();
export function snapshotOf(file: string): Snapshot {
  let s = snapCache.get(file);
  if (!s) {
    s = loadSnapshot(file);
    snapCache.set(file, s);
    if (snapCache.size > 20) snapCache.delete(snapCache.keys().next().value!);
  }
  return s;
}

/** What a pointer names, for narrowing. */
export interface Scope {
  kind: 'run' | 'entry' | 'span' | 'step' | 'time' | 'deep' | 'snapshot' | 'node' | 'picture';
  run?: RunRecord;
  from?: number;
  to?: number;
  snapKey?: string;
  snapFile?: string;
  node?: string;
  img?: string;
  box?: [number, number, number, number];
}

/** Read a pointer. Unknown forms say which forms there are. */
export function scopeOf(cwd: string, ptr: string, runOf: (results: string, ref: string) => RunRecord): Scope {
  const results = resultsDir(cwd);
  let m = /^snap:([^/]+)(?:\/((?:f\d+)?n\d+))?$/.exec(ptr);
  if (m) {
    const f =
      snapshotFiles(cwd, results).find((s) => s.key === m![1]) ??
      snapshotFiles(cwd, results, runIfFailure(results, m[1], runOf)).find((s) => s.key === m![1]);
    if (!f)
      throw new PbError('E_NOT_FOUND', `no snapshot "${m[1]}"`, {
        candidates: snapshotFiles(cwd, results)
          .map((s) => `snap:${s.key}`)
          .slice(0, 8),
      });
    return {
      kind: m[2] ? 'node' : 'snapshot',
      snapKey: m[1],
      snapFile: f.file,
      ...(m[2] ? { node: m[2] } : {}),
    };
  }
  m = /^img:([0-9a-f]{12})(?:@(\d+),(\d+),(\d+),(\d+))?$/.exec(ptr);
  if (m)
    return {
      kind: 'picture',
      img: m[1],
      ...(m[2]
        ? {
            box: [Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])] as [number, number, number, number],
          }
        : {}),
    };
  m = /^([^/]+)(?:\/(.+))?$/.exec(ptr);
  if (!m) throw badPtr(ptr);
  const run = runOf(results, m[1]);
  const rest = m[2];
  if (!rest) return { kind: 'run', run };
  let x = /^e(\d+)\.\.e(\d+)$/.exec(rest);
  if (x) return { kind: 'span', run, from: Number(x[1]), to: Number(x[2]) };
  x = /^e(\d+)$/.exec(rest);
  if (x) return { kind: 'entry', run, from: Number(x[1]), to: Number(x[1]) };
  x = /^st(\d+)$/.exec(rest);
  if (x) return { kind: 'step', run, from: Number(x[1]), to: Number(x[1]) };
  x = /^t(\d+)\.\.(\d+)$/.exec(rest);
  if (x) return { kind: 'time', run, from: Number(x[1]), to: Number(x[2]) };
  x = /^d(\d+)$/.exec(rest);
  if (x) return { kind: 'deep', run, from: Number(x[1]), to: Number(x[1]) };
  throw badPtr(ptr);
}

function runIfFailure(
  results: string,
  key: string,
  runOf: (results: string, ref: string) => RunRecord,
): RunRecord | undefined {
  const m = /^(r[0-9a-f]{4}(?:\.\d+)?)\.failure$/.exec(key);
  if (!m) return undefined;
  try {
    return runOf(results, m[1]);
  } catch {
    return undefined;
  }
}

const badPtr = (p: string) =>
  new PbError('E_INPUT', `"${p}" is not a pointer`, {
    possibleCause:
      'the pointer may be written in another form (r1a2b, r1a2b/e212, r1a2b/e10..e40, r1a2b/st9, r1a2b/t1000..5000, snap:<key>/n12, img:<id>@x,y,w,h)',
  });

/** A run as a sequence (the generic input for timelines and ranges). */
export function runSequence(
  cwd: string,
  results: string,
  r: RunRecord,
): (SeqItem & { st?: number; src: string })[] {
  return runLines(cwd, results, r).map((l) => ({
    ptr: l.ptr,
    t: l.t ?? 0,
    text: l.text,
    kind: l.src,
    src: l.src,
    ...(l.id !== undefined ? { id: l.id } : {}),
    ...(l.st !== undefined ? { st: l.st } : {}),
  }));
}

/** A composite snapshot as a tree (the generic input): role, name, own text and naming attributes. */
export function snapshotTree(key: string, snap: Snapshot): TreeNode {
  const nodes = new Map<SNode, TreeNode>();
  let root: TreeNode | undefined;
  for (const n of snap.nodes) {
    const attrs: Record<string, string> = {};
    for (const a of ['id', 'data-testid', 'name', 'placeholder', 'title', 'aria-label', 'href']) {
      const v = n.el.getAttribute(a);
      if (v) attrs[a] = v;
    }
    const own = Array.from(n.el.childNodes)
      .filter((c) => c.nodeType === 3)
      .map((c) => c.textContent ?? '')
      .join(' ')
      .trim();
    const t: TreeNode = {
      ptr: `snap:${key}/${n.ref}`,
      text: [n.role !== 'generic' ? n.role : '', n.name, own].filter(Boolean).join(' | '),
      attrs,
      children: [],
    };
    nodes.set(n, t);
    const parent = n.parent ? snap.byRef.get(n.parent) : undefined;
    const pt = parent ? nodes.get(parent) : undefined;
    if (pt) pt.children!.push(t);
    else if (!root) root = t;
    else (root.children ??= []).push(t);
  }
  return root ?? { ptr: `snap:${key}` };
}

/** A kept picture as an image (the generic input). */
export function pictureImage(file: string): Img {
  const p = decodePicture(readFileSync(file));
  return { width: p.width, height: p.height, data: p.data };
}

/** Every source of the newest launch (or one run) as text items: tier 1's input. */
export function everything(
  cwd: string,
  scope: { run?: RunRecord; launch?: string; in?: string[] } = {},
): TextItem[] {
  const results = resultsDir(cwd);
  const want = scope.in;
  const items: TextItem[] = [];
  const runs = scope.run ? [scope.run] : listRecords(results, scope.launch ?? listLaunches(results)[0]?.id);
  const keep = (k: string) =>
    !want || want.includes(k) || (want.includes('log') && !['deep', 'screen', 'snapshot', 'ocr'].includes(k));
  if (!want || want.some((w) => w !== 'snapshot'))
    for (const r of runs)
      for (const x of runSequence(cwd, results, r))
        if (keep(x.src)) items.push({ ptr: x.ptr, text: x.text, kind: x.src });
  if (keep('snapshot'))
    for (const f of snapshotFiles(cwd, results, scope.run)) {
      try {
        items.push(...treeItems(snapshotTree(f.key, snapshotOf(f.file)), undefined, 'snapshot'));
        const png = f.file.replace(/\.json$/i, '.png');
        if (existsSync(png))
          items.push({
            ptr: `img:${sha12(readFileSync(png))}`,
            text: `picture of snap:${f.key}`,
            kind: 'picture',
          });
      } catch {}
    }
  return items;
}

/** What a scope holds, as text items (tier 2's input), through the generic functions. */
export function itemsIn(cwd: string, s: Scope): TextItem[] {
  const results = resultsDir(cwd);
  if (s.kind === 'snapshot' || s.kind === 'node') {
    const tree = snapshotTree(s.snapKey!, snapshotOf(s.snapFile!));
    return treeItems(tree, s.node ? `snap:${s.snapKey}/${s.node}` : undefined, 'snapshot');
  }
  if (s.kind === 'picture') {
    const words = ocrCached(cwd, s.img!) ?? [];
    const inBox = (b?: [number, number, number, number]) =>
      !s.box ||
      !b ||
      (b[0] < s.box[0] + s.box[2] &&
        b[0] + b[2] > s.box[0] &&
        b[1] < s.box[1] + s.box[3] &&
        b[1] + b[3] > s.box[1]);
    return words
      .filter((w) => inBox(w.box))
      .map((w) => ({ ptr: `img:${s.img}${w.box ? `@${w.box.join(',')}` : ''}`, text: w.text, kind: 'ocr' }));
  }
  const seq = runSequence(cwd, results, s.run!);
  const as = (xs: typeof seq) => xs.map((x) => ({ ptr: x.ptr, text: x.text, kind: x.src }));
  switch (s.kind) {
    case 'run':
      return as(seq);
    case 'time':
      return as(range(seq, { from: s.from, to: s.to }) as typeof seq);
    case 'step':
      return as(seq.filter((x) => x.st === s.from));
    case 'deep':
      return as(seq.filter((x) => x.src === 'deep' && x.ptr.endsWith(`/d${s.from}`)));
    case 'entry':
    case 'span': {
      const log = readLog(join(results, s.run!.id));
      const ids = new Set<number>();
      const kids = (p: number) => {
        for (const e of log)
          if (e.p === p && !ids.has(e.id)) {
            ids.add(e.id);
            kids(e.id);
          }
      };
      for (const e of log)
        if (e.id >= s.from! && e.id <= s.to!) {
          ids.add(e.id);
          if (s.kind === 'entry') kids(e.id);
        }
      return as(
        seq.filter((x) => x.id !== undefined && x.src !== 'deep' && x.src !== 'screen' && ids.has(x.id)),
      );
    }
  }
  return as(seq);
}
