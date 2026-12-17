// The composite snapshot of the Workbench window (GUI plan 8.9; Dan, voice, 2026-12-14, locked
// 4:44 PM). Its main purpose is knowing exactly what the person sees when that matters, above all
// when there is confusion between the agent and the person; also debugging PlayBlocks itself, and
// when the person asks. Not for routine reads: wb.state and the other ops give the state, so it is
// not in the default MCP list. Light by default, with a change counter read first.
import { writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { defineOp, type OpTags, PbError } from '../registry/index.ts';
import { collabOf } from './ops.ts';
import { toPosix } from '../paths/index.ts';

const TAGS: OpTags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
};

export const wbSnap = defineOp({
  name: 'wb.snap',
  summary:
    'The Workbench window as the person sees it, in tagged parts (blocks, pills, rows, tabs, menus, chat, dialogs, focus and caret). For when it matters exactly what the person sees (confusion between you and them), for debugging PlayBlocks, or when the person asks; not for routine reads (wb.state). --since <counter> answers "same" in a few bytes when nothing changed',
  example: 'npx playblocks wb.snap --since 12',
  tags: TAGS,
  host: 'session',
  params: {
    since: { type: 'number', desc: 'the counter from your last wb.snap: "same" when nothing changed since' },
    deep: {
      type: 'boolean',
      desc: 'every block with its fields, every row, hidden parts and boxes (much larger)',
    },
    max: {
      type: 'number',
      desc: 'at most this many parts (default 150; deep 2000). A deep reply without --max is cut to about 50 KB and says how to read the rest',
    },
    within: {
      type: 'number',
      desc: 'at most this many milliseconds reading the window (default 1000; deep 5000); past it the reply says what it left out',
    },
    save: {
      type: 'string',
      desc: 'also write the tagged parts as markup to this file, to read with snapshot.query, select or snapshot.outline',
    },
  },
  async run(i: { since?: number; deep?: boolean; max?: number; within?: number; save?: string }, ctx) {
    const r = (await collabOf(ctx).gui({
      action: 'snap',
      ...(i.since !== undefined ? { since: i.since } : {}),
      ...(i.deep ? { deep: true } : {}),
      ...(i.max ? { max: i.max } : {}),
      ...(i.within ? { within: i.within } : {}),
      ...(i.save ? { html: true } : {}),
    })) as Record<string, unknown>;
    if (i.save && typeof r.html === 'string') {
      const file = resolve(ctx.cwd, i.save);
      const rel = relative(ctx.cwd, file);
      if (rel.startsWith('..')) throw new PbError('E_INPUT', 'save inside the project');
      writeFileSync(file, r.html);
      delete r.html;
      r.saved = toPosix(rel);
    }
    return capDeep(r, i);
  },
});

/** The most a deep wb.snap puts in its reply when no --max is given (agent metrics F2, G220). */
export const DEEP_BUDGET = 50_000;

/**
 * A deep snapshot of a large file was 314 KB (about 78,000 tokens) in one reply. Without --max, its
 * lists are cut to fit the budget, and the reply says how much was left out and how to read all of
 * it (--save and snapshot.query, or --max).
 */
export function capDeep(r: Record<string, unknown>, i: { deep?: boolean; max?: number; save?: string }) {
  if (!i.deep || i.max) return r;
  const size = JSON.stringify(r).length;
  if (size <= DEEP_BUDGET) return r;
  const lists: Record<string, { shown: number; total: number }> = {};
  // 1. The block trees (each editor's blocks, nested as the file is) keep their first blocks in
  //    file order, as many as fit; the rest of each list is left out and counted.
  const trees = Array.isArray(r.blocks) ? r.blocks : [];
  const treeBytes = JSON.stringify(trees).length;
  const nodes = (v: unknown): number =>
    Array.isArray(v)
      ? v.reduce((n: number, x) => n + nodes(x), 0)
      : v && typeof v === 'object'
        ? ('id' in v ? 1 : 0) + Object.values(v).reduce((n: number, x) => n + nodes(x), 0)
        : 0;
  const total = nodes(trees);
  if (total > 0) {
    const perNode = treeBytes / total;
    // The trees get their share of the budget, as they had of the reply; the parts the rest.
    const room = Math.max(10, Math.floor(((DEEP_BUDGET - 4000) * (treeBytes / size)) / perNode));
    let left = room;
    const prune = (v: unknown, path: string): void => {
      if (Array.isArray(v)) {
        let k = 0;
        for (; k < v.length && left > 0; k++) {
          if (v[k] && typeof v[k] === 'object' && 'id' in (v[k] as object)) left--;
          prune(v[k], `${path}[${k}]`);
        }
        if (k < v.length) {
          lists[path] = { shown: k, total: v.length };
          v.splice(k);
        }
      } else if (v && typeof v === 'object')
        for (const [key, x] of Object.entries(v)) prune(x, `${path}.${key}`);
    };
    prune(trees, 'blocks');
    if (room < total) lists.blocks = { shown: room - Math.max(0, left), total };
  }
  // 2. Still too large: the flat list of parts keeps its first ones.
  let now = JSON.stringify(r).length;
  if (now > DEEP_BUDGET && Array.isArray(r.parts) && r.parts.length > 1) {
    const parts = r.parts as unknown[];
    const bytes = JSON.stringify(parts).length;
    const keep = Math.max(0.05, (bytes - (now - DEEP_BUDGET) - 2000) / bytes);
    lists.parts = { shown: Math.max(1, Math.floor(parts.length * keep)), total: parts.length };
    parts.splice(lists.parts.shown);
    now = JSON.stringify(r).length;
  }
  r.cut = {
    lists,
    bytes: size,
    how: r.saved
      ? `all of it is in ${r.saved}: read it with snapshot.query ${r.saved} 'css=[data-pb=block]' (or select, snapshot.outline)`
      : 'add --save <file> and read the file with snapshot.query, or ask for --max <n> parts',
  };
  return r;
}

export const snapOps = [wbSnap];
