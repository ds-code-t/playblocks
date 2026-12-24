// What a test is made of, for agents: the block
// structure of a test or flow before it runs, one level at a time like log.tree, and everything in
// force at one block with the layer each value came from, as keys.explain does for one reference.
// Each block carries the same key the run log uses for a step (file:line:hash), so an agent goes
// from a failing log entry to its block and back. Read only, small replies.
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { shortHash } from '../records/index.ts';
import { defineOp, type OpContext, PbError, type Registry } from '../registry/index.ts';
import { type Block, parseSpec } from './spec.ts';
import { relativePosix } from '../paths/index.ts';

function safePath(cwd: string, file: string): string {
  const p = resolve(cwd, file);
  const r = relative(cwd, p);
  if (r.startsWith('..') || resolve(r) === r) throw new PbError('E_INPUT', 'file must be inside the project');
  return p;
}

const READ = {
  input: ['control', 'human'],
  view: ['full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

/** One block as the tree shows it. */
interface TreeRow {
  /** Its pointer in the file: child indexes from the top, `2/0/3`; an else branch adds `e` (`3/e0`). */
  at: string;
  kind: Block['kind'];
  label: string;
  /** A flow's own name, the one a step runs it by. */
  title?: string;
  /** The line it starts on (the line a run log names for a step). */
  line?: number;
  /** The run log's key for a step: file:line:hash. */
  key?: string;
  /** How many blocks are inside it (open it with --at). */
  inside?: number;
  /** skip, soft, ignore, invalid, table, settings, saves. */
  flags?: string[];
}

const clip = (s: string, n = 90) => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

function labelOf(b: Block): string {
  switch (b.kind) {
    case 'step':
      return b.sentence;
    case 'test':
    case 'describe':
    case 'group':
      return b.title;
    case 'flow':
      return `${b.name}(${Object.keys(b.inputs ?? {}).join(', ')})`;
    case 'loop':
      return `${b.keyword} ${b.head_}`;
    case 'repeat':
      return `${b.slot} ${b.value}`;
    case 'if':
      return `${b.form ?? 'if'} ${b.cond}`;
    case 'log':
      return b.message;
    case 'call':
      return `${b.name}(${b.args})`;
    case 'screen':
      return b.name;
    case 'lock':
      return b.key;
    case 'data':
      return `${b.name} (${b.format})`;
    case 'table':
      return `table as ${b.saveAs}`;
    case 'code':
      return b.code.split('\n').find((l) => l.trim()) ?? '';
    case 'parked':
      return 'parked, never run';
  }
}

const kidsOf = (b: Block): { at: string; b: Block }[] => {
  const out: { at: string; b: Block }[] = [];
  const body = (b as { body?: Block[] }).body ?? [];
  for (const [k, c] of body.entries()) out.push({ at: String(k), b: c });
  if (b.kind === 'if') for (const [k, c] of (b.else ?? []).entries()) out.push({ at: `e${k}`, b: c });
  // A log block's steps for when it is done (d) and when it fails (f).
  if (b.kind === 'log') {
    for (const [k, c] of (b.doneSteps ?? []).entries()) out.push({ at: `d${k}`, b: c });
    for (const [k, c] of (b.failedSteps ?? []).entries()) out.push({ at: `f${k}`, b: c });
  }
  return out;
};

function flagsOf(b: Block): string[] {
  const f: string[] = [];
  const x = b as unknown as Record<string, unknown>;
  if (x.skip) f.push('skip');
  if (x.ifItFails) f.push(String(x.ifItFails));
  if (x.invalid) f.push('invalid');
  if (x.table) f.push('table');
  if (x.settings && Object.keys(x.settings as object).length) f.push('settings');
  if (x.saveAs) f.push(`saves ${x.saveAs}`);
  return f;
}

/** The line each block starts on, found by walking the source in order (the parse keeps exact text). */
function placeLines(src: string, blocks: Block[]): Map<Block, number> {
  const lines = new Map<Block, number>();
  let cursor = 0;
  const lineAt = (pos: number) => src.slice(0, pos).split('\n').length;
  // The first line of a piece that is code, not blank and not a comment.
  const codeStart = (text: string, at: number) => {
    let off = 0;
    for (const l of text.split('\n')) {
      const t = l.trim();
      if (t && !t.startsWith('//') && !t.startsWith('/*') && !t.startsWith('*'))
        return at + off + l.indexOf(t);
      off += l.length + 1;
    }
    return at;
  };
  const walk = (list: Block[]) => {
    for (const b of list) {
      const c = b as {
        head?: string;
        raw?: string;
        body?: Block[];
        close?: string;
        around?: { body?: { tail: string } };
      };
      const lead = c.body ? (c.head ?? c.raw) : c.raw;
      if (lead) {
        const pos = src.indexOf(lead, cursor);
        if (pos >= 0) {
          lines.set(b, lineAt(codeStart(lead, pos)));
          cursor = pos + lead.length;
        }
      }
      if (c.body) {
        walk(c.body);
        if (b.kind === 'if') walk(b.else ?? []);
        if (b.kind === 'log') {
          walk(b.doneSteps ?? []);
          walk(b.failedSteps ?? []);
        }
        for (const t of [c.around?.body?.tail, c.close]) {
          if (!t) continue;
          const pos = src.indexOf(t, cursor);
          if (pos >= 0) cursor = pos + t.length;
        }
      }
    }
  };
  walk(blocks);
  return lines;
}

/** Read a spec and find a block by pointer, with the blocks that enclose it, outermost first. */
function specAt(
  cwd: string,
  file: string,
  at = '',
): {
  rel: string;
  src: string;
  blocks: Block[];
  lines: Map<Block, number>;
  path: Block[];
  here: { at: string; b: Block }[];
} {
  const full = safePath(cwd, file);
  const src = readFileSync(full, 'utf8');
  const { blocks } = parseSpec(src);
  const lines = placeLines(src, blocks);
  const rel = relativePosix(cwd, full);
  let here = blocks.map((b, k) => ({ at: String(k), b }));
  const path: Block[] = [];
  const segs = at.split('/').filter(Boolean);
  for (const [k, seg] of segs.entries()) {
    const hit = here.find((h) => h.at.split('/').at(-1) === seg);
    if (!hit)
      throw new PbError('E_NOT_FOUND', `no block ${segs.slice(0, k + 1).join('/')} in ${rel}`, {
        candidates: here.map((h) => h.at),
      });
    path.push(hit.b);
    const prefix = segs.slice(0, k + 1).join('/');
    here = kidsOf(hit.b).map((c) => ({ at: `${prefix}/${c.at}`, b: c.b }));
  }
  return { rel, src, blocks, lines, path, here };
}

function rowOf(rel: string, lines: Map<Block, number>, at: string, b: Block): TreeRow {
  const line = lines.get(b);
  const inside = kidsOf(b).length;
  const flags = flagsOf(b);
  return {
    at,
    kind: b.kind,
    label: clip(labelOf(b)),
    // A flow's own name, the one a step runs it by ("Fill the name").
    ...(b.kind === 'flow' ? { title: b.title } : {}),
    ...(line ? { line } : {}),
    ...(b.kind === 'step' && line ? { key: `${rel}:${line}:${shortHash(b.sentence)}` } : {}),
    ...(inside ? { inside } : {}),
    ...(flags.length ? { flags } : {}),
  };
}

const specTree = defineOp({
  name: 'spec.tree',
  group: 'sentences',
  summary:
    'A test or flow file as its blocks, one level at a time (like log.tree): each block with its pointer, kind, short label, line and, for a step, the run log key (file:line:hash); --at opens one block, --find lists every block whose label holds the text',
  example: 'npx playblocks spec.tree tests/checkout.spec.ts --find "Pay"',
  tags: READ,
  params: {
    file: { type: 'string', required: true, pos: 0, desc: 'the spec or flow file' },
    at: { type: 'string', desc: 'a block pointer to open (2/0/3); empty: the top' },
    depth: { type: 'number', default: 1, desc: 'levels to list under it (deeper ones show as counts)' },
    find: { type: 'string', desc: 'every block at any depth whose label holds this text (any case)' },
    kind: { type: 'strings', desc: 'only these kinds (step, test, flow, if, repeat …)' },
    code: { type: 'boolean', desc: 'list code blocks too (left out by default: imports and plain code)' },
    line: { type: 'number', desc: 'the block on this line (as a run log names it), with its pointer' },
  },
  async run(
    i: {
      file: string;
      at?: string;
      depth?: number;
      find?: string;
      kind?: string[];
      code?: boolean;
      line?: number;
    },
    _ctx,
  ) {
    const ctx = _ctx as OpContext;
    const { rel, lines, here } = specAt(ctx.cwd, i.file, i.at ?? '');
    const keep = (b: Block) => (i.code || b.kind !== 'code') && (!i.kind?.length || i.kind.includes(b.kind));
    const all = (list: { at: string; b: Block }[], out: { at: string; b: Block }[] = []) => {
      for (const h of list) {
        out.push(h);
        all(
          kidsOf(h.b).map((c) => ({ at: `${h.at}/${c.at}`, b: c.b })),
          out,
        );
      }
      return out;
    };
    if (i.line !== undefined) {
      const hit = all(here)
        .filter((h) => (lines.get(h.b) ?? -1) <= (i.line as number) && h.b.kind !== 'code')
        .sort((a, b) => (lines.get(b.b) ?? 0) - (lines.get(a.b) ?? 0))[0];
      if (!hit) throw new PbError('E_NOT_FOUND', `no block on line ${i.line} of ${rel}`);
      return { file: rel, rows: [rowOf(rel, lines, hit.at, hit.b)] };
    }
    if (i.find) {
      const q = i.find.toLowerCase();
      const rows = all(here)
        .filter((h) => keep(h.b) && labelOf(h.b).toLowerCase().includes(q))
        .slice(0, 60)
        .map((h) => rowOf(rel, lines, h.at, h.b));
      return { file: rel, find: i.find, rows };
    }
    const rows: (TreeRow & { depth?: number })[] = [];
    const list = (items: { at: string; b: Block }[], d: number) => {
      for (const h of items) {
        if (!keep(h.b)) continue;
        rows.push({ ...rowOf(rel, lines, h.at, h.b), ...(d > 1 ? { depth: d } : {}) });
        if (d < (i.depth ?? 1))
          list(
            kidsOf(h.b).map((c) => ({ at: `${h.at}/${c.at}`, b: c.b })),
            d + 1,
          );
      }
    };
    list(here, 1);
    return { file: rel, ...(i.at ? { at: i.at } : {}), rows: rows.slice(0, 200) };
  },
});

/** One setting or definition in force at a block, with the layer that gave it. */
interface ScopeRow {
  key: string;
  value: unknown;
  /** default, master, launch, env, or the enclosing block (`block 2/0: test …`) that set it. */
  from: string;
}

const specScope = defineOp({
  name: 'spec.scope',
  group: 'sentences',
  summary:
    'Everything in force at one block: each setting with the layer it came from (defaults, master block, launch, each enclosing block), the profile chain, and the given lines fused to it (those just above it); --run adds what the last run resolved there, each value with its layer',
  example: 'npx playblocks spec.scope tests/checkout.spec.ts 2/0 --run',
  tags: READ,
  params: {
    file: { type: 'string', required: true, pos: 0, desc: 'the spec or flow file' },
    at: { type: 'string', pos: 1, desc: 'the block pointer (from spec.tree); or use --line' },
    line: { type: 'number', desc: 'the block on this line (as a run log names it)' },
    key: { type: 'string', desc: 'only settings whose name holds this text' },
    changed: { type: 'boolean', desc: 'only settings that are not PlayBlocks defaults' },
    run: { type: 'boolean', desc: "add the last run's resolved values and result at this block" },
  },
  async run(
    i: { file: string; at?: string; line?: number; key?: string; changed?: boolean; run?: boolean },
    _ctx,
  ) {
    const ctx = _ctx as OpContext;
    const reg = ctx.services.registry as Registry | undefined;
    if (!reg) throw new PbError('E_STATE', 'spec.scope needs the op registry');
    let at = i.at ?? '';
    if (!at && i.line !== undefined) {
      const t = (await reg.get('spec.tree').run({ file: i.file, line: i.line } as never, ctx)) as {
        rows: TreeRow[];
      };
      at = t.rows[0].at;
    }
    if (!at)
      throw new PbError('E_INPUT', 'spec.scope needs a block: a pointer (spec.tree lists them) or --line');
    const segs = at.split('/');
    const { rel, path, lines } = specAt(ctx.cwd, i.file, at);
    const block = path.at(-1)!;
    // The settings cascade: PlayBlocks defaults, the master block, the launch block, then each
    // enclosing block that sets something, outermost first.
    const launch = (await reg.get('launch.show').run({} as never, ctx)) as {
      rows: { key: string; value: unknown; from: string }[];
    };
    const rows = new Map<string, ScopeRow>(
      launch.rows.map((r) => [r.key, { key: r.key, value: r.value, from: r.from }]),
    );
    path.forEach((b, k) => {
      const s = (b as { settings?: Record<string, unknown> }).settings;
      for (const [key, value] of Object.entries(s ?? {}))
        rows.set(key, {
          key,
          value,
          from: `block ${segs.slice(0, k + 1).join('/')}: ${clip(labelOf(b), 40)}`,
        });
    });
    let settings = [...rows.values()];
    if (i.changed) settings = settings.filter((r) => r.from !== 'default');
    if (i.key) settings = settings.filter((r) => r.key.toLowerCase().includes(i.key!.toLowerCase()));
    // Given lines fused to a block: the given lines just before it at the same level; for each
    // enclosing block too, outermost first (lazy: shown as written).
    const defs: { name: string; text: string; for: string }[] = [];
    const parentsOf = (k: number) =>
      k === 0 ? specAt(ctx.cwd, i.file, '').blocks : kidsOf(path[k - 1]).map((c) => c.b);
    // Which lines are given lines is the grammar's own reading, not their text.
    const { parseSentence } = await import('../steps/index.ts');
    const fused = (s: Block) => {
      if (s.kind !== 'step') return undefined;
      try {
        const a = parseSentence(s.sentence).actions;
        return a.length === 1 ? a[0].define : undefined;
      } catch {
        return undefined;
      }
    };
    path.forEach((b, k) => {
      const sibs = parentsOf(k);
      const me = sibs.indexOf(b);
      const at = segs.slice(0, k + 1).join('/');
      const before: typeof defs = [];
      for (let j = me - 1; j >= 0; j--) {
        const s = sibs[j];
        if (s.kind === 'code') continue;
        const d = fused(s);
        if (!d) break;
        before.unshift({ name: d.name, text: d.text, for: at });
      }
      defs.push(...before);
    });
    const { profileChain } = await import('../steps/index.ts');
    const out: Record<string, unknown> = {
      file: rel,
      at,
      kind: block.kind,
      label: clip(labelOf(block)),
      ...(lines.get(block) ? { line: lines.get(block) } : {}),
      inside: path
        .slice(0, -1)
        .map((b, k) => ({ at: segs.slice(0, k + 1).join('/'), kind: b.kind, label: clip(labelOf(b), 50) })),
      profiles: profileChain(),
      settings,
      ...(defs.length ? { definitions: defs } : {}),
    };
    if (i.run) {
      const runs = (await reg.get('runs.log').run({ file: i.file } as never, ctx)) as {
        tests: {
          title: string;
          status: string;
          steps: { ok: boolean; err?: string; line?: number }[];
          values: { st?: number; ref: string; value: unknown; layers?: unknown }[];
        }[];
      };
      const line = lines.get(block);
      const hits = runs.tests.flatMap((t) =>
        t.steps
          .map((s, i) => ({ test: t.title, s, values: t.values.filter((v) => v.st === i + 1) }))
          .filter(({ s }) => s.line === line),
      );
      out.run = hits.length
        ? hits.slice(0, 3).map((h) => ({
            test: h.test,
            ok: h.s.ok,
            ...(h.s.err ? { err: clip(h.s.err, 200) } : {}),
            values: h.values.slice(0, 30),
          }))
        : 'no run of this block in the latest records';
    }
    return out;
  },
});

export const specReadOps = [specTree, specScope];
