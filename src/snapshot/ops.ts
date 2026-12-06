import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { evidence } from './evidence.ts';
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
import { type FrozenLike, fromFrozen } from './frozen.ts';
import { Snapshot } from './snapshot.ts';
import { viewerHtml } from './viewer.ts';

export function loadSnapshot(file: string, cwd = process.cwd()): Snapshot {
  const path = resolve(cwd, file);
  let text: string;
  try {
    const bytes = readFileSync(path);
    // A frozen page (`.page.gz`) reads as a snapshot too: the frozen snapshot.
    text = (bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes).toString('utf8');
  } catch {
    throw new PbError('E_NOT_FOUND', `no snapshot file ${file}`);
  }
  if (/^\s*</.test(text))
    return new Snapshot({ v: 1, kind: 'browser', viewport: { width: 1280, height: 720 }, html: text });
  const data = JSON.parse(text) as SnapshotFile | FrozenLike;
  return new Snapshot('v' in data ? data : fromFrozen(data));
}

const READ = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

export const queryOp = defineOp({
  name: 'snapshot.query',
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

export const selectOp = defineOp({
  name: 'select',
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
      resolve(ctx.cwd, i.file).replace(/\.(json|html?)$/i, '.png'),
    ].find((f) => f && existsSync(resolve(ctx.cwd, f)));
    const screenshot = png ? decodePng(readFileSync(resolve(ctx.cwd, png))) : undefined;
    const r = select(snapshotBackend(snap, { mode: ctx.mode, screenshot, cwd: ctx.cwd }), i.q);
    const out = { matches: r.nodes.map(toMatch), parsed: r.parsed, warnings: r.warnings };
    return i.explain ? { ...out, stages: r.stages, text: explainText(r) } : out;
  },
});

export const selectParse = defineOp({
  name: 'select.parse',
  summary: 'Read a query into its tree (operands, AND, OR, NOT, >>), for query blocks',
  tags: READ,
  params: { q: { type: 'string', required: true, pos: 0 } },
  run: (i: { q: string }) => ({ tree: parseQuery(i.q), parsed: grouping(parseQuery(i.q)) }),
});

export const selectFormat = defineOp({
  name: 'select.format',
  summary: 'Write a query tree back as text, with parentheses only where they are needed',
  tags: READ,
  params: { tree: { type: 'json', required: true } },
  run(i: { tree: Node }) {
    const q = formatQuery(i.tree);
    parseQuery(q); // never hand back text that does not parse
    return q;
  },
});

export const outlineOp = defineOp({
  name: 'snapshot.outline',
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

export const atOp = defineOp({
  name: 'snapshot.at',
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

export const nodeOp = defineOp({
  name: 'snapshot.node',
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

export const replayOp = defineOp({
  name: 'snapshot.replay',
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

export const evidenceOp = defineOp({
  name: 'snapshot.evidence',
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

export const viewerOp = defineOp({
  name: 'snapshot.viewer',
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

export const ops: OpDef[] = [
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
