import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readFrame } from './frames.ts';
import { dirname, join, resolve } from 'node:path';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { evidence } from './evidence.ts';
import { focusOf } from './focus.ts';
import { identityOf, replay } from './identity.ts';
import type { SnapshotFile } from './model.ts';
import { outline } from './outline.ts';
import { query, toMatch } from './query.ts';
import { snapshotBackend } from './select.ts';
import {
  decodePng,
  explainText,
  formatQuery,
  grouping,
  type Node,
  parseQuery,
  select,
} from '../select/index.ts';
import { parseBox, Snapshot } from './snapshot.ts';
import { viewerHtml } from './viewer.ts';

export function loadSnapshot(file: string, cwd = process.cwd()): Snapshot {
  const path = resolve(cwd, file);
  let text: string;
  try {
    const bytes = readFileSync(path);
    // A stored frame (`frames/<id>.json.gz`, whole or kept as changes) is a snapshot: it reads as one.
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) return new Snapshot(readFrame(path));
    text = bytes.toString('utf8');
  } catch (e) {
    if (e instanceof PbError) throw e;
    throw new PbError('E_NOT_FOUND', `no snapshot file ${file}`);
  }
  if (/^\s*</.test(text))
    return new Snapshot({ v: 1, kind: 'browser', viewport: { width: 1280, height: 720 }, html: text });
  return new Snapshot(JSON.parse(text) as SnapshotFile);
}

/** The picture saved beside a snapshot: its file's name, as a PNG (a kept frame has none). */
const pictureBeside = (path: string) => `${path.replace(/\.(json(\.gz)?|html?)$/i, '')}.png`;

const READ = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

const queryOp = defineOp({
  name: 'snapshot.query',
  group: 'snapshots',
  summary: 'Query a saved snapshot (CSS, XPath, role=, text=, ref, or an element description)',
  tags: READ,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    q: { type: 'string', required: true, pos: 1 },
    level: { type: 'string', enum: ['visible', 'reachable', 'hidden'] },
  },
  run(i: { file: string; q: string; level?: 'visible' | 'reachable' | 'hidden' }, ctx) {
    return query(loadSnapshot(i.file, ctx.cwd), i.q, { mode: ctx.mode, level: i.level });
  },
});

const selectOp = defineOp({
  name: 'select',
  group: 'snapshots',
  summary:
    'Run a query (AND, OR, NOT, >>, colours, named selectors) on a saved snapshot, with an explanation',
  tags: READ,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    q: { type: 'string', required: true, pos: 1 },
    explain: { type: 'boolean' },
    screenshot: {
      type: 'string',
      desc: "PNG taken with the snapshot (default: the snapshot's own, or <file>.png)",
    },
  },
  run(i: { file: string; q: string; explain?: boolean; screenshot?: string }, ctx) {
    const snap = loadSnapshot(i.file, ctx.cwd);
    const png = [
      i.screenshot,
      snap.file.screenshot && join(dirname(resolve(ctx.cwd, i.file)), snap.file.screenshot),
      pictureBeside(resolve(ctx.cwd, i.file)),
    ].find((f) => f && existsSync(resolve(ctx.cwd, f)));
    const screenshot = png ? decodePng(readFileSync(resolve(ctx.cwd, png))) : undefined;
    const r = select(snapshotBackend(snap, { mode: ctx.mode, screenshot, cwd: ctx.cwd }), i.q);
    const out = { matches: r.nodes.map(toMatch), parsed: r.parsed, warnings: r.warnings };
    return i.explain ? { ...out, stages: r.stages, text: explainText(r) } : out;
  },
});

const selectParse = defineOp({
  name: 'select.parse',
  group: 'snapshots',
  summary: 'Read a query into its tree (operands, AND, OR, NOT, >>), for query blocks',
  tags: READ,
  params: { q: { type: 'string', required: true, pos: 0 } },
  run: (i: { q: string }) => ({ tree: parseQuery(i.q), parsed: grouping(parseQuery(i.q)) }),
});

const selectFormat = defineOp({
  name: 'select.format',
  group: 'snapshots',
  summary: 'Write a query tree back as text, with parentheses only where they are needed',
  tags: READ,
  params: { tree: { type: 'json', required: true } },
  run(i: { tree: Node }) {
    const q = formatQuery(i.tree);
    parseQuery(q); // never hand back text that does not parse
    return q;
  },
});

const outlineOp = defineOp({
  name: 'snapshot.outline',
  group: 'snapshots',
  summary: 'Compact outline of a saved snapshot',
  tags: READ,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    max: { type: 'number' },
    boxes: { type: 'boolean', desc: 'end each line with its box [x,y,w,h], to pair with a screenshot' },
    reading: {
      type: 'boolean',
      desc: 'lines in reading order (rows, left to right) instead of document order',
    },
  },
  run(i: { file: string; max?: number; boxes?: boolean; reading?: boolean }, ctx) {
    return outline(loadSnapshot(i.file, ctx.cwd), {
      mode: ctx.mode,
      max: i.max,
      boxes: i.boxes,
      reading: i.reading,
    });
  },
});

const atOp = defineOp({
  name: 'snapshot.at',
  group: 'snapshots',
  summary: 'What is at a point of a saved snapshot: the nodes there, top-most first',
  tags: READ,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    x: { type: 'number', required: true, pos: 1 },
    y: { type: 'number', required: true, pos: 2 },
    count: { type: 'number', desc: 'at most this many (default all)' },
    buffer: { type: 'number', desc: 'widen each box by this many pixels' },
  },
  run(i: { file: string; x: number; y: number; count?: number; buffer?: number }, ctx) {
    const snap = loadSnapshot(i.file, ctx.cwd);
    return snap
      .at(i.x, i.y, { all: ctx.mode === 'full', count: i.count, buffer: i.buffer })
      .map((n) => ({ ref: n.ref, role: n.role, name: n.name, level: n.level, box: n.box }));
  },
});

const nodeOp = defineOp({
  name: 'snapshot.node',
  group: 'snapshots',
  summary: 'Details of one node: role, name, level, reveal, label, identity',
  tags: READ,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    ref: { type: 'string', required: true, pos: 1 },
  },
  run(i: { file: string; ref: string }, ctx) {
    const snap = loadSnapshot(i.file, ctx.cwd);
    const n = snap.node(i.ref);
    if (ctx.mode === 'human' && n.level === 'hidden')
      throw new PbError('E_TIER', `${i.ref} is not visible or reachable`);
    const { el: _el, ...rest } = n;
    return { ...rest, identity: identityOf(snap, i.ref).strategies };
  },
});

const replayOp = defineOp({
  name: 'snapshot.replay',
  group: 'snapshots',
  summary: 'Find a node of one snapshot in another (reports the strategy that matched)',
  tags: READ,
  params: {
    from: { type: 'string', required: true, pos: 0 },
    ref: { type: 'string', required: true, pos: 1 },
    to: { type: 'string', required: true, pos: 2 },
  },
  run(i: { from: string; ref: string; to: string }, ctx) {
    const id = identityOf(loadSnapshot(i.from, ctx.cwd), i.ref);
    return replay(loadSnapshot(i.to, ctx.cwd), id);
  },
});

const evidenceOp = defineOp({
  name: 'snapshot.evidence',
  group: 'snapshots',
  summary:
    "One node's evidence: every source's claim, the facts behind its level, and what could not be checked",
  tags: { ...READ, view: ['full'] },
  params: {
    file: { type: 'string', required: true, pos: 0 },
    ref: { type: 'string', required: true, pos: 1 },
  },
  run(i: { file: string; ref: string }, ctx) {
    return evidence(loadSnapshot(i.file, ctx.cwd), i.ref);
  },
});

const viewerOp = defineOp({
  name: 'snapshot.viewer',
  group: 'snapshots',
  summary:
    'Write the viewer for a stored snapshot: its picture with every element drawn over it as a box to click (a still page; it never touches the app or page)',
  tags: { ...READ, effect: 'write' },
  params: {
    file: { type: 'string', required: true, pos: 0 },
    out: { type: 'string', desc: 'where to write it (default: next to the snapshot, viewer.html)' },
  },
  run(i: { file: string; out?: string }, ctx) {
    const snap = loadSnapshot(i.file, ctx.cwd);
    const out = resolve(ctx.cwd, i.out ?? join(dirname(i.file), 'viewer.html'));
    writeFileSync(out, viewerHtml(snap.file));
    return { file: out, picture: !!snap.file.screenshot };
  },
});

export const focusOp = defineOp({
  name: 'snapshot.focus',
  group: 'snapshots',
  summary:
    "The focus mode: a mini composite of one element (a ref) or region (x,y,w,h) of a saved snapshot, linked to it: its box within the parent, the parent's refs, order and boxes kept, so what is found in it maps straight back. Saved beside the parent as <file>.focus-<ref>.json; replies with its outline",
  tags: { ...READ, effect: 'write' },
  params: {
    file: { type: 'string', required: true, pos: 0 },
    ref: { type: 'string', pos: 1, desc: 'the element to focus on' },
    box: { type: 'string', desc: 'a region instead: x,y,w,h in the parent snapshot' },
    margin: { type: 'number', desc: 'widen the region by this many pixels on every side' },
    out: { type: 'string', desc: 'where to save it (default beside the parent)' },
    max: { type: 'number', desc: 'maximum outline lines' },
  },
  run(i: { file: string; ref?: string; box?: string; margin?: number; out?: string; max?: number }, ctx) {
    const parent = loadSnapshot(i.file, ctx.cwd);
    const box = i.box ? parseBox(i.box) : undefined;
    if (i.box && !box)
      throw new PbError('E_INPUT', `"${i.box}" is not a region`, {
        possibleCause: 'the region may be written in another form (x,y,w,h, as numbers)',
      });
    const f = focusOf(parent, { ref: i.ref, box, margin: i.margin, parentFile: i.file });
    const out =
      i.out ??
      `${i.file.replace(/\.(snapshot\.)?json$/i, '')}.focus-${(i.ref ?? i.box ?? 'region').replace(/[^\w.-]+/g, '_')}.json`;
    writeFileSync(resolve(ctx.cwd, out), JSON.stringify(f));
    return {
      file: out,
      focus: f.focus,
      outline: outline(new Snapshot(f), { mode: ctx.mode, max: i.max }).split('\n'),
    };
  },
});

export const ops: OpDef[] = [
  focusOp,
  viewerOp,
  queryOp,
  selectOp,
  selectParse,
  selectFormat,
  outlineOp,
  atOp,
  nodeOp,
  evidenceOp,
  replayOp,
];
