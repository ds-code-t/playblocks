// Operations on the project library (.playblocks/library.db): its history, what a launch
// changed, branches from a run, restoring files, and a portable export.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, relative, resolve } from 'node:path';
import {
  branchFrom,
  history,
  type Library,
  launchDiff,
  libraryFile,
  openLibrary,
  restore,
  zip,
} from '../records/index.ts';
import { defineOp, type OpContext, PbError } from '../registry/index.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const WRITE = { ...READ, effect: 'write' } as const;

async function withLibrary<T>(ctx: OpContext, fn: (lib: Library) => T): Promise<T> {
  const lib = await openLibrary(ctx.cwd);
  try {
    return fn(lib);
  } finally {
    lib.close();
  }
}

const libraryLog = defineOp({
  name: 'library.log',
  group: 'records',
  summary: 'The project library history: launches, runs, and edits (newest first)',
  tags: READ,
  params: { max: { type: 'number', default: 30 } },
  run: (i: { max: number }, ctx) =>
    withLibrary(ctx, (lib) => ({
      versioned: lib.versioned,
      launches: (
        lib.db
          .prepare('SELECT id, git_commit, dirty, commit_hash FROM launches ORDER BY id DESC')
          .all() as Record<string, unknown>[]
      ).slice(0, i.max),
      commits: history(lib).slice(0, i.max),
    })),
});

const libraryDiff = defineOp({
  name: 'library.diff',
  group: 'records',
  summary: 'What a launch changed against its Git commit (the uncommitted changes it ran with)',
  tags: READ,
  params: {
    launch: { type: 'string', required: true, pos: 0 },
    full: { type: 'boolean', desc: 'include file contents' },
  },
  run: (i: { launch: string; full?: boolean }, ctx) =>
    withLibrary(ctx, (lib) =>
      launchDiff(lib, i.launch).map((d) => (i.full ? d : { path: d.path, change: d.change })),
    ),
});

const libraryRestore = defineOp({
  name: 'library.restore',
  group: 'records',
  summary: 'Write the project files as a launch (or a branch) ran them into a folder',
  tags: WRITE,
  params: {
    launch: { type: 'string', pos: 0 },
    branch: { type: 'string' },
    out: { type: 'string', required: true },
  },
  run: (i: { launch?: string; branch?: string; out: string }, ctx) =>
    withLibrary(ctx, (lib) => {
      if (!i.launch && !i.branch) throw new PbError('E_INPUT', 'give a launch or --branch');
      const out = resolve(ctx.cwd, i.out);
      return {
        files: restore(lib, { launch: i.launch, branch: i.branch }, out),
        out: relative(ctx.cwd, out) || '.',
      };
    }),
});

const libraryBranch = defineOp({
  name: 'library.branch',
  group: 'records',
  summary: 'Start a branch at a launch, for edits made from one of its runs',
  tags: WRITE,
  params: {
    launch: { type: 'string', required: true, pos: 0 },
    name: { type: 'string', required: true, pos: 1 },
  },
  run: (i: { launch: string; name: string }, ctx) =>
    withLibrary(ctx, (lib) => ({ branch: branchFrom(lib, i.launch, i.name) })),
});

const libraryExport = defineOp({
  name: 'library.export',
  group: 'records',
  summary: 'Pack the project library and the files kept beside it into one portable zip',
  tags: WRITE,
  params: { out: { type: 'string', default: 'playblocks-library.zip' } },
  run: (i: { out: string }, ctx) =>
    withLibrary(ctx, (lib) => {
      const side = lib.db.prepare('SELECT hash, path FROM side').all() as { hash: string; path: string }[];
      const entries = [{ name: 'library.db', data: readFileSync(libraryFile(ctx.cwd)) }];
      for (const s of side) {
        try {
          entries.push({ name: `side/${s.hash}-${basename(s.path)}`, data: readFileSync(s.path) });
        } catch {}
      }
      const out = resolve(ctx.cwd, i.out);
      writeFileSync(out, zip(entries));
      return { file: relative(ctx.cwd, out), entries: entries.length };
    }),
});

export const libraryOps = [libraryLog, libraryDiff, libraryRestore, libraryBranch, libraryExport];
