// The coverage map: tests for every feature wherever it runs.
// Every feature PlayBlocks offers, and where a test exercises it:
//   - every template, word and member of the grammar (each with its own example), as a consumer test (examples/consumer: through the
//     public package) and from the Workbench (its e2e tests: the step tool, blocks, runs);
//   - every operation (CLI, MCP, the Workbench's buttons all call these);
//   - every setting.
// It reads the test sources, so it needs no run. `playblocks coverage` writes
// docs/regression/coverage.md; src/cli/coverage.test.ts fails when something has no test at all and
// is not in docs/regression/coverage-exceptions.md with a reason.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lex, parse, type Reading, read } from '../backbone/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import { stepEngine } from '../steps/index.ts';
import { loadRegistry } from './catalog.ts';
import { relativePosix } from '../paths/index.ts';
import { SETTINGS_DEFAULTS } from '../settings/index.ts';
import { stepCalls } from '../spec-steps/index.ts';

type Place = 'consumer' | 'workbench' | 'other';

interface CoverageRow {
  kind: 'template' | 'word' | 'member' | 'op' | 'setting';
  /** The template's id, the word's or member's key, the op's name, the setting's key. */
  name: string;
  /** Its own example (a template, a word, a member), or the summary (ops). */
  example: string;
  /** Test files that exercise it, by where they run. */
  where: Record<Place, string[]>;
  /** Why it has no test, from the exceptions file. */
  excused?: string;
}

const SKIP = new Set(['node_modules', 'dist', '.git', 'playblocks-results', 'test-results', '.playblocks']);

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(test|e2e|spec)\.ts$/.test(e.name) || /flows?\/.*\.(ya?ml|ts)$/.test(p)) out.push(p);
  }
  return out;
}

/** Where a test file runs: through the public package, through the Workbench, or elsewhere. */
export function placeOf(rel: string): Place {
  if (rel.startsWith('examples/consumer/')) return 'consumer';
  if (/^src\/(workbench|agent|mcp|sandbox)\//.test(rel)) return 'workbench';
  return 'other';
}

/**
 * Sentences written in a test: its step calls (the ones in the spec files it holds as text too), the
 * step tool's sentence, steps in flows and blocks.
 */
export function sentencesIn(text: string): string[] {
  const out = stepCalls(text, { quoted: true }).flatMap((c) => c.sentence ?? c.pieces?.join('x') ?? []);
  const q = String.raw`(['"\x60])((?:\\.|(?!\1)[^\\])*?)\1`;
  for (const re of [
    new RegExp(String.raw`'step',\s*${q}`, 'g'),
    new RegExp(String.raw`\bsentence:\s*${q}`, 'g'),
    new RegExp(String.raw`\bstep:\s*${q}`, 'g'),
    new RegExp(String.raw`^\s*-\s+${q}\s*$`, 'gm'),
  ])
    for (const m of text.matchAll(re)) out.push(m[2].replace(/\\(['"\\])/g, '$1'));
  return out;
}

function exceptions(root: string): Map<string, string> {
  const f = join(root, 'docs', 'regression', 'coverage-exceptions.md');
  const m = new Map<string, string>();
  if (!existsSync(f)) return m;
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    const r = /^\|\s*`([^`]+)`\s*\|\s*(template|word|member|op|setting)\s*\|\s*(.+?)\s*\|$/.exec(line);
    if (r) m.set(`${r[2]} ${r[1]}`, r[3]);
  }
  return m;
}

/** Build the map from the test sources under root. */
export async function coverageMap(root: string): Promise<CoverageRow[]> {
  const files = walk(root);
  const texts = files.map((f) => ({
    rel: relativePosix(root, f),
    text: readFileSync(f, 'utf8'),
  }));
  // The Workbench's and the dashboard's own pages call ops by name; their e2e tests drive those pages,
  // so an op a page calls counts as tested from the Workbench (or the dashboard).
  const pages: { rel: string; text: string }[] = [];
  for (const d of ['src/workbench/site', 'src/dashboard/site'])
    if (existsSync(join(root, d)))
      for (const f of readdirSync(join(root, d)).filter((x) => x.endsWith('.js')))
        pages.push({ rel: `${d}/${f}`, text: readFileSync(join(root, d, f), 'utf8') });
  const empty = (): Record<Place, string[]> => ({ consumer: [], workbench: [], other: [] });
  const add = (w: Record<Place, string[]>, rel: string) => {
    const p = placeOf(rel);
    if (!w[p].includes(rel)) w[p].push(rel);
  };
  // The grammar's templates and words, each with its own example: a sentence in a test covers every
  // template its parse went through and every word in it, as a token or as a value of its reading.
  // The custom steps a test writes are its own project's: any is read.
  const { customSteps: _own, ...engine } = stepEngine(root);
  const templates = new Map<string, CoverageRow>(
    engine.defs.templates.map((t) => [
      t.id,
      { kind: 'template', name: t.id, example: t.example ?? '', where: empty() },
    ]),
  );
  const words = new Map<string, CoverageRow>(
    engine.defs.words.map((w) => [
      w.key,
      { kind: 'word', name: w.key, example: w.example ?? '', where: empty() },
    ]),
  );
  const members = new Map<string, CoverageRow>(
    (engine.defs.members ?? []).map((w) => [
      w.key,
      { kind: 'member', name: w.key, example: w.example ?? '', where: empty() },
    ]),
  );
  type Tree = {
    id?: string;
    term?: string;
    text?: string;
    info?: { key?: unknown; kind?: unknown };
    children?: Tree[];
  };
  const visit = (n: Tree, rel: string): void => {
    // A production's id is its template's, or the template's with a suffix: its shape after a slash
    // (`is/now`), its form after ~ or :.
    const t = n.id && templates.get(n.id.split(/[~:/]/)[0]!);
    if (t) add(t.where, rel);
    // A word: the key the lexer found, or a word written as itself ('the', 'some').
    const key = n.info?.key ?? (n.term?.startsWith("'") ? n.text : undefined);
    const w = typeof key === 'string' && (n.info?.kind === 'member' ? members : words).get(key);
    if (w) add(w.where, rel);
    for (const c of n.children ?? []) visit(c, rel);
  };
  // A word the reading holds as a value (a word of several, 'greater than').
  const leaves = (r: Reading, rel: string): void => {
    if (typeof r === 'string') {
      const w = words.get(r);
      if (w) add(w.where, rel);
    } else
      for (const [k, v] of Object.entries(r))
        if (k !== 'is' && k !== 'at' && k !== 'member')
          for (const x of Array.isArray(v) ? v : [v]) if (typeof x !== 'number') leaves(x, rel);
  };
  for (const { rel, text } of texts)
    for (const s of sentencesIn(text)) {
      const reading = read(engine, s);
      if (!reading.ok) continue;
      leaves(reading.reading, rel);
      const lexed = lex(engine, s);
      const tree = lexed.ok ? parse(engine.tables, lexed.tokens) : undefined;
      if (tree?.ok) visit(tree.tree as Tree, rel);
    }
  // Operations: their name as written in a test (CLI words, MCP name, or the op's own name).
  const reg = await loadRegistry();
  const ops: CoverageRow[] = reg
    .list()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((o) => ({ kind: 'op' as const, name: o.name, example: o.summary, where: empty() }));
  for (const row of ops) {
    const segs = row.name.split('.').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(
      [
        `['"\`]${segs.join('\\.')}['"\`]`,
        `['"\`]${segs.join(`['"\`]\\s*,\\s*['"\`]`)}['"\`]`,
        `\\b${segs.join('_')}\\b`,
        `playblocks ${segs.join(' ')}\\b`,
      ].join('|'),
    );
    for (const { rel, text } of texts) if (re.test(text)) add(row.where, rel);
    for (const { rel, text } of pages)
      if (re.test(text)) {
        const w = rel.startsWith('src/dashboard') ? 'other' : 'workbench';
        if (!row.where[w].includes(rel)) row.where[w].push(rel);
      }
  }
  // Settings.
  const settings: CoverageRow[] = Object.keys(SETTINGS_DEFAULTS)
    .sort()
    .map((k) => ({ kind: 'setting' as const, name: k, example: '', where: empty() }));
  for (const row of settings) {
    const re = new RegExp(`\\b${row.name}\\s*:`);
    // A setting is set on a profile (profile({ ... }), profile: { ... }) or through the settings ops.
    for (const { rel, text } of texts)
      if (re.test(text) && /settings|Settings|\bprofile\(|\bprofile:\s*\{/.test(text)) add(row.where, rel);
  }
  const ex = exceptions(root);
  const rows = [...templates.values(), ...words.values(), ...members.values(), ...ops, ...settings];
  for (const r of rows) {
    const why = ex.get(`${r.kind} ${r.name}`);
    if (why) r.excused = why;
  }
  return rows;
}

const tested = (r: CoverageRow) =>
  r.where.consumer.length + r.where.workbench.length + r.where.other.length > 0;

/** The map as markdown. */
export function coverageMarkdown(rows: CoverageRow[]): string {
  const count = (kind: CoverageRow['kind']) => {
    const all = rows.filter((r) => r.kind === kind);
    return `${all.filter(tested).length} of ${all.length}`;
  };
  const cell = (xs: string[]) => (xs.length ? `${xs.length}` : '');
  const lines = [
    '# Coverage map',
    '',
    'Generated by `playblocks coverage --write` from the test sources (no run needed). Each row is a feature and the number of test files that exercise it: **consumer** (`examples/consumer`, through the public package), **Workbench** (the Workbench, agent, MCP and sandbox tests), **other** (unit and e2e tests elsewhere). `src/cli/coverage.test.ts` fails when a feature has no test and is not excused in `coverage-exceptions.md`.',
    '',
    `Templates tested: ${count('template')}. Words tested: ${count('word')}. Members tested: ${count('member')}. Operations tested: ${count('op')}. Settings tested: ${count('setting')}.`,
    '',
  ];
  const section = (kind: CoverageRow['kind'], title: string, head: string) => {
    lines.push(
      `## ${title}`,
      '',
      `| ${head} | consumer | Workbench | other | note |`,
      '|---|---|---|---|---|',
    );
    for (const r of rows.filter((x) => x.kind === kind)) {
      const label =
        r.example && kind !== 'op' && kind !== 'setting'
          ? `\`${r.name}\` (${r.example.replace(/\|/g, '\\|')})`
          : `\`${r.name}\``;
      const note = tested(r) ? '' : r.excused ? `excused: ${r.excused}` : '**no test**';
      lines.push(
        `| ${label} | ${cell(r.where.consumer)} | ${cell(r.where.workbench)} | ${cell(r.where.other)} | ${note} |`,
      );
    }
    lines.push('');
  };
  section('template', 'Templates', 'template (its example)');
  section('word', 'Words', 'word (its example)');
  section('member', 'Members', 'member (its example)');
  section('op', 'Operations', 'operation');
  section('setting', 'Settings', 'setting');
  return lines.join('\n');
}

/** Features with no test that are not excused. */
export function uncovered(rows: CoverageRow[]): CoverageRow[] {
  return rows.filter((r) => !tested(r) && !r.excused);
}

/**
 * The strict full-coverage check: run only when asked, never on every
 * build. Every sentence form and every setting needs a test in the demo project (written as a user
 * would) and one through the Workbench; every operation needs one through the Workbench, the agent
 * tools or MCP (operations are not something a demo test calls). An excuse still counts.
 */
export function strictGaps(rows: CoverageRow[]): { kind: string; name: string; missing: string[] }[] {
  return rows
    .filter((r) => !r.excused)
    .map((r) => {
      const missing: string[] = [];
      if (r.kind !== 'op' && !r.where.consumer.length) missing.push('consumer');
      if (!r.where.workbench.length) missing.push('workbench');
      return { kind: r.kind, name: r.name, missing };
    })
    .filter((g) => g.missing.length);
}

export const coverageOp = defineOp({
  name: 'coverage',
  group: 'running',
  summary:
    "Where each of PlayBlocks' features is tested (the grammar's templates, words and members, operations, settings), from the test sources; --write saves docs/regression/coverage.md",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp'], effect: 'read' },
  params: {
    write: { type: 'boolean', desc: 'write docs/regression/coverage.md' },
    missing: { type: 'boolean', desc: 'only the features with no test' },
    strict: {
      type: 'boolean',
      desc: 'the full-coverage check, run on request: features without a test in the demo project and through the Workbench',
    },
  },
  async run(i: { write?: boolean; missing?: boolean; strict?: boolean }, ctx) {
    const root = ctx.cwd;
    const rows = await coverageMap(root);
    if (i.strict) {
      // A gate: it fails while anything is short of full coverage, as
      // `npm run regression:coverage` does.
      const gaps = strictGaps(rows);
      if (gaps.length)
        throw new PbError('E_ASSERT', `${gaps.length} features short of full coverage`, {
          possibleCause:
            'some features may not have a test in the demo project and one through the Workbench yet',
          candidates: gaps.map((g) => `${g.kind} ${g.name}: no ${g.missing.join(' and no ')} test`),
        });
      return [];
    }
    if (i.write) writeFileSync(join(root, 'docs', 'regression', 'coverage.md'), coverageMarkdown(rows));
    const show = i.missing ? uncovered(rows) : rows;
    return show.map((r) => ({
      kind: r.kind,
      name: r.name,
      consumer: r.where.consumer.length,
      workbench: r.where.workbench.length,
      other: r.where.other.length,
      ...(r.excused ? { excused: r.excused } : {}),
    }));
  },
});
