// The composite snapshot of the Workbench window (GUI plan 8.9; Dan, voice, 2026-12-14, locked
// 4:44 PM). Its main purpose is knowing exactly what the person sees when that matters, above all
// when there is confusion between the agent and the person; also debugging PlayBlocks itself, and
// when the person asks. Not for routine reads: wb.state and the other ops give the state, so it is
// not in the default MCP list. Light by default, with a change counter read first.
import { writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { defineOp, type OpTags, PbError } from '../registry/index.ts';
import { collabOf } from './ops.ts';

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
  tags: TAGS,
  host: 'session',
  params: {
    since: { type: 'number', desc: 'the counter from your last wb.snap: "same" when nothing changed since' },
    deep: {
      type: 'boolean',
      desc: 'every block with its fields, every row, hidden parts and boxes (much larger)',
    },
    max: { type: 'number', desc: 'at most this many parts (default 150; deep 2000)' },
    save: {
      type: 'string',
      desc: 'also write the tagged parts as markup to this file, to read with snapshot.query, select or snapshot.outline',
    },
  },
  async run(i: { since?: number; deep?: boolean; max?: number; save?: string }, ctx) {
    const r = (await collabOf(ctx).gui({
      action: 'snap',
      ...(i.since !== undefined ? { since: i.since } : {}),
      ...(i.deep ? { deep: true } : {}),
      ...(i.max ? { max: i.max } : {}),
      ...(i.save ? { html: true } : {}),
    })) as Record<string, unknown>;
    if (i.save && typeof r.html === 'string') {
      const file = resolve(ctx.cwd, i.save);
      const rel = relative(ctx.cwd, file);
      if (rel.startsWith('..')) throw new PbError('E_INPUT', 'save inside the project');
      writeFileSync(file, r.html);
      delete r.html;
      r.saved = rel.split(sep).join('/');
    }
    return r;
  },
});

export const snapOps = [wbSnap];
