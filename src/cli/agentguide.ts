// The guide for the AI agents (and people) working in a project that uses PlayBlocks (Dan,
// 2026-12-03, locked at 21:58 to 22:14; Phase 59). It ships inside the package (`guide/`), so it
// always matches the installed version: a first page read every time (what PlayBlocks is, the
// Workbench boundary, a task-to-first-tool table) and chapters read only when a task needs them.
// The operations chapter is generated from the registry. guide/tools.md is the layered map
// (the ops index, look, isolate, see, compare, control, and the devtools group);
// guideChapters() picks that file up with the others. A consumer project's AGENTS.md and
// CLAUDE.md hold only a pointer to it (`playblocks init`), never a copy that goes stale.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { MASTER_FILE, masterPath, writeMasterHeader } from '../steps/index.ts';
import { loadRegistry } from './catalog.ts';

/** The guide's folder in the package (the same from src/cli and dist/cli). */
export const GUIDE_DIR = join(import.meta.dirname, '..', '..', 'guide');

/** The chapters, by name (README is the first page). */
export function guideChapters(): string[] {
  return [
    ...readdirSync(GUIDE_DIR)
      .filter((f) => f.endsWith('.md') && f !== 'README.md')
      .map((f) => f.slice(0, -3))
      .sort(),
    'operations',
  ];
}

/** The operations chapter: every operation of this installed version, from the registry. */
export async function operationsChapter(): Promise<string> {
  const reg = await loadRegistry();
  const lines = [
    '# Every operation',
    '',
    'Generated from this installed version. CLI: `npx playblocks <name with spaces for dots>`; MCP: the name with `_` for `.` (or the generic `op` tool).',
    '',
  ];
  const ops = reg.list().sort((a, b) => a.name.localeCompare(b.name));
  let group = '';
  for (const o of ops) {
    const g = o.name.split('.')[0];
    if (g !== group) {
      group = g;
      lines.push(`## ${g}`, '');
    }
    const where = o.tags.on.filter((x) => x !== 'library').join(', ');
    lines.push(`- \`${o.name}\` (${o.tags.effect}; ${where}): ${o.summary}`);
  }
  return `${lines.join('\n')}\n`;
}

/** One page of the guide: the first page, or a chapter by name. */
export async function guidePage(chapter?: string): Promise<string> {
  if (!chapter) return readFileSync(join(GUIDE_DIR, 'README.md'), 'utf8');
  const name = chapter.toLowerCase().replace(/\.md$/, '');
  if (name === 'operations') return operationsChapter();
  const file = join(GUIDE_DIR, `${name}.md`);
  if (!existsSync(file))
    throw new PbError('E_NOT_FOUND', `no guide chapter "${chapter}"`, { candidates: guideChapters() });
  return readFileSync(file, 'utf8');
}

/** The pointer a consumer project keeps in its AGENTS.md and CLAUDE.md (never a copy of the guide). */
export const POINTER = `## PlayBlocks

This project tests its app with PlayBlocks (Playwright tests whose steps are plain sentences, plus the Workbench, a separate tool). Before working on tests, read \`node_modules/playblocks/guide/README.md\` (or run \`npx playblocks agents guide\`): it matches the installed version and names the first tool and the chapter for each task. To isolate a failure, keep one session open and rerun one sentence with \`npx playblocks step "<sentence>"\` (\`--mode full\` for full access). \`session start --window "<title>"\` does not close that window when the session stops. The PlayBlocks MCP server is in \`.mcp.json\` (\`npx playblocks mcp\`). Nothing saved in a test may need the Workbench to run.
`;

const START = '<!-- playblocks:start (written by `playblocks init`; edit outside these markers) -->';
const OLD_START =
  '<!-- playblocks:start (written by `playblocks agents guide --write`; edit outside these markers) -->';
const END = '<!-- playblocks:end -->';

/** Put the pointer in a Markdown file, between markers, replacing an older PlayBlocks section. */
export function writePointer(file: string): { file: string; updated: boolean } {
  const block = `${START}\n${POINTER}${END}\n`;
  const was = existsSync(file) ? readFileSync(file, 'utf8') : '';
  let at = was.indexOf(START);
  if (at < 0) at = was.indexOf(OLD_START);
  const end = was.indexOf(END);
  const next =
    at >= 0 && end > at
      ? `${was.slice(0, at)}${block}${was.slice(end + END.length).replace(/^\n/, '')}`
      : `${was}${was && !was.endsWith('\n\n') ? (was.endsWith('\n') ? '\n' : '\n\n') : ''}${block}`;
  writeFileSync(file, next);
  return { file, updated: at >= 0 };
}

export const agentsGuide = defineOp({
  name: 'agents.guide',
  summary:
    "The guide for AI agents in a project that uses PlayBlocks: the first page (what it is, the Workbench boundary, the first tool for each task), or a chapter (running, writing, design, blocks, workbench, debugging, triage, strategies, operations); --write puts a pointer to it in the project's AGENTS.md",
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    chapter: { type: 'string', pos: 0, desc: 'a chapter; none for the first page' },
    write: { type: 'boolean', desc: "write the pointer into the project's AGENTS.md (its own section)" },
  },
  async run(i: { chapter?: string; write?: boolean }, ctx) {
    if (i.write) {
      const r = writePointer(join(ctx.cwd, 'AGENTS.md'));
      return { file: 'AGENTS.md', updated: r.updated };
    }
    return { text: await guidePage(i.chapter), chapters: guideChapters() };
  },
});

/** The euro countries, by their region code (the eu locale profile). */
const EURO = new Set('AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES'.split(' '));

/**
 * The locale profile for a machine's locale (`en-US` → us, `en-GB` → uk, `de-DE` → eu); undefined
 * where none fits. Init writes it into a new project's default profile (Dan, 2026-12-18).
 */
export function localeFor(tag: string): string | undefined {
  const region = /[-_]([A-Za-z]{2})\b/.exec(tag)?.[1]?.toUpperCase();
  if (region === 'US') return 'us';
  if (region === 'GB') return 'uk';
  if (region === 'AU') return 'au';
  if (region === 'CA') return 'ca';
  if (region && EURO.has(region)) return 'eu';
  return undefined;
}

export const initOp = defineOp({
  name: 'init',
  summary:
    "Set up a project for PlayBlocks in one go: a pointer to the installed guide in AGENTS.md and CLAUDE.md, the PlayBlocks MCP server in .mcp.json (both kept up to date when run again), and, when the project has none, a default profile that includes the machine's locale profile (builtin:us, uk, au, ca or eu)",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  run(_i, ctx) {
    const out: Record<string, unknown> = {};
    // A new project reads dates, numbers and money the way this machine's locale writes them.
    if (!existsSync(masterPath(ctx.cwd))) {
      const loc = localeFor(Intl.DateTimeFormat().resolvedOptions().locale);
      writeMasterHeader(ctx.cwd, loc ? { includes: [`builtin:${loc}`] } : {});
      out[MASTER_FILE] = loc ? `added (includes builtin:${loc})` : 'added';
    }
    for (const f of ['AGENTS.md', 'CLAUDE.md'])
      out[f] = writePointer(join(ctx.cwd, f)).updated ? 'updated' : 'added';
    const mcpFile = join(ctx.cwd, '.mcp.json');
    let mcp: { mcpServers?: Record<string, unknown> } = {};
    if (existsSync(mcpFile)) {
      try {
        mcp = JSON.parse(readFileSync(mcpFile, 'utf8'));
      } catch {
        throw new PbError('E_INPUT', '.mcp.json is not valid JSON', {
          possibleCause:
            'the file may have been edited by hand or by another tool (init reads it again once it is valid or gone)',
        });
      }
    }
    const had = !!mcp.mcpServers?.playblocks;
    mcp.mcpServers = {
      ...(mcp.mcpServers ?? {}),
      playblocks: { command: 'npx', args: ['playblocks', 'mcp'] },
    };
    writeFileSync(mcpFile, `${JSON.stringify(mcp, null, 2)}\n`);
    out['.mcp.json'] = had ? 'updated' : 'added';
    return out;
  },
});

export const guideOps: OpDef[] = [agentsGuide, initOp];
