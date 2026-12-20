// The guide for the AI agents (and people) working in a project that uses PlayBlocks.
// It ships inside the package (`guide/`), so it
// always matches the installed version: a first page read every time (what PlayBlocks is, the
// Workbench boundary, a task-to-first-tool table) and chapters read only when a task needs them.
// The operations chapter is generated from the registry. guide/tools.md, the layered map, is written
// from each operation's `guide` (its layer and the call that comes next) by `npm run backbone`
// (src/cli/toolsguide.ts), the blocks page from the table of structures (src/cli/blocksguide.ts) and the
// grammar chapter, writing.md, with a page for each kind of word in guide/grammar/, from the grammar's
// words (src/cli/grammarguide.ts); guideChapters() picks those files up with the others. A consumer project's AGENTS.md and
// CLAUDE.md hold only a pointer to it (`playblocks init`), never a copy that goes stale.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { loadRegistry } from './catalog.ts';
import { MASTER_FILE, masterPath, writeMasterHeader } from '../settings/index.ts';

/** The guide's folder in the package (the same from src/cli and dist/cli). */
export const GUIDE_DIR = join(import.meta.dirname, '..', '..', 'guide');

/** The chapters, by name (README is the first page); a chapter's own pages are named by its folder (`grammar/verb`). */
export function guideChapters(): string[] {
  const pages = (dir: string, prefix: string): string[] =>
    readdirSync(join(GUIDE_DIR, dir), { withFileTypes: true }).flatMap((f) =>
      f.isDirectory()
        ? pages(join(dir, f.name), `${prefix}${f.name}/`)
        : f.name.endsWith('.md') && !(prefix === '' && f.name === 'README.md')
          ? [`${prefix}${f.name.slice(0, -3)}`]
          : [],
    );
  return [...pages('', '').sort(), 'operations'];
}

/** The operations chapter: every operation of this installed version, from the registry. */
async function operationsChapter(): Promise<string> {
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
  if (!guideChapters().includes(name) || !existsSync(file))
    throw new PbError('E_NOT_FOUND', `no guide chapter "${chapter}"`, { candidates: guideChapters() });
  return readFileSync(file, 'utf8');
}

/** The pointer a consumer project keeps in its AGENTS.md and CLAUDE.md (never a copy of the guide). */
const POINTER = `## PlayBlocks

This project tests its app with PlayBlocks (Playwright tests whose steps are plain sentences, plus the Workbench, a separate tool). Before working on tests, read \`node_modules/playblocks/guide/README.md\` (or run \`npx playblocks agents guide\`): it matches the installed version and names the first tool and the chapter for each task. To isolate a failure, keep one session open and rerun one sentence with \`npx playblocks step "<sentence>"\` (\`--mode full\` for full access). \`session start --window "<title>"\` does not close that window when the session stops. The PlayBlocks MCP server is in \`.mcp.json\` (\`npx playblocks mcp\`). Nothing saved in a test may need the Workbench to run.
`;

const START = '<!-- playblocks:start (written by `playblocks init`; edit outside these markers) -->';
const END = '<!-- playblocks:end -->';

/** Put the pointer in a Markdown file, between markers, in place of the PlayBlocks section already there. */
function writePointer(file: string): { file: string; updated: boolean } {
  const block = `${START}\n${POINTER}${END}\n`;
  const was = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const at = was.indexOf(START);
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
  group: 'setup',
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

export const initOp = defineOp({
  name: 'init',
  group: 'setup',
  summary:
    'Set up a project for PlayBlocks in one go: a pointer to the installed guide in AGENTS.md and CLAUDE.md, the PlayBlocks MCP server in .mcp.json (both kept up to date when run again), and, when the project has none, its default profile, with no locale until one is chosen',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  run(_i, ctx) {
    const out: Record<string, unknown> = {};
    // A new project has its default profile from the start; no locale is guessed from the machine
    // (a team abroad may test a site of another country): one is chosen when it matters.
    if (!existsSync(masterPath(ctx.cwd))) {
      writeMasterHeader(ctx.cwd, {});
      out[MASTER_FILE] = 'added';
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
