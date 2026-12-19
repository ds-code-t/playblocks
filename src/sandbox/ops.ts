import { readFileSync } from 'node:fs';
import { defineOp, type OpDef } from '../registry/index.ts';
import {
  cleanSandboxes,
  createSandbox,
  deleteSandboxFile,
  diffSandbox,
  dropSandbox,
  listSandboxes,
  promoteSandbox,
  readSandboxFile,
  runSandbox,
  writeSandboxFile,
} from './sandbox.ts';

const READ = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;
const WRITE = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' } as const;
const name = { type: 'string', required: true, pos: 0, desc: 'the sandbox' } as const;

const sandboxCreate = defineOp({
  name: 'sandbox.create',
  group: 'running',
  summary:
    'Make a sandbox: a throw-away branch of the project files inside .playblocks/sandboxes/ (owner, time to live)',
  tags: WRITE,
  params: {
    name,
    owner: { type: 'string' },
    ttl: { type: 'number', desc: 'hours until it may be cleaned (24)' },
  },
  run: (i: { name: string; owner?: string; ttl?: number }, ctx) =>
    createSandbox(ctx.cwd, i.name, { owner: i.owner, ttlHours: i.ttl }),
});

const sandboxList = defineOp({
  name: 'sandbox.list',
  group: 'running',
  summary: 'The sandboxes, with their owner, age, changes and whether they have expired',
  tags: READ,
  run: (_i, ctx) => listSandboxes(ctx.cwd).map(({ base: _b, ...s }) => s),
});

const sandboxWrite = defineOp({
  name: 'sandbox.write',
  group: 'running',
  summary:
    "Put a file's new text into a sandbox (the project's own file is untouched); --from copies a file's text",
  tags: WRITE,
  params: {
    name,
    path: { type: 'string', required: true, pos: 1, desc: 'project-relative path' },
    text: { type: 'string', desc: 'the new text' },
    from: { type: 'string', desc: 'read the new text from this file' },
  },
  run: (i: { name: string; path: string; text?: string; from?: string }, ctx) => ({
    path: writeSandboxFile(ctx.cwd, i.name, i.path, i.from ? readFileSync(i.from, 'utf8') : (i.text ?? '')),
  }),
});

const sandboxRead = defineOp({
  name: 'sandbox.read',
  group: 'running',
  summary: 'A file as the sandbox sees it (its own copy, or the project file)',
  tags: READ,
  params: { name, path: { type: 'string', required: true, pos: 1 } },
  run: (i: { name: string; path: string }, ctx) => ({
    text: readSandboxFile(ctx.cwd, i.name, i.path) ?? null,
  }),
});

const sandboxDelete = defineOp({
  name: 'sandbox.delete',
  group: 'running',
  summary: 'Delete a file in a sandbox only (a tombstone)',
  tags: WRITE,
  params: { name, path: { type: 'string', required: true, pos: 1 } },
  run: (i: { name: string; path: string }, ctx) => ({ path: deleteSandboxFile(ctx.cwd, i.name, i.path) }),
});

const sandboxDiff = defineOp({
  name: 'sandbox.diff',
  group: 'running',
  summary:
    'What a sandbox changes (add, update, delete), and which files the project changed since (conflicts)',
  tags: READ,
  params: { name },
  run: (i: { name: string }, ctx) => diffSandbox(ctx.cwd, i.name),
});

const sandboxRun = defineOp({
  name: 'sandbox.run',
  group: 'running',
  summary:
    "Run tests on the project with a sandbox's changes applied; the records join the project's results",
  tags: WRITE,
  params: {
    name,
    files: { type: 'strings', rest: true, desc: 'spec files (also as words after the name)' },
    grep: { type: 'string' },
  },
  run: (i: { name: string; files?: string[]; grep?: string }, ctx) =>
    runSandbox(ctx.cwd, i.name, { files: i.files, grep: i.grep }),
});

const sandboxPromote = defineOp({
  name: 'sandbox.promote',
  group: 'running',
  summary:
    "Copy a sandbox's changes into the project (refuses files the project changed since, unless --force)",
  tags: WRITE,
  params: { name, force: { type: 'boolean' } },
  run: (i: { name: string; force?: boolean }, ctx) => promoteSandbox(ctx.cwd, i.name, { force: i.force }),
});

const sandboxDrop = defineOp({
  name: 'sandbox.drop',
  group: 'running',
  summary: 'Delete a sandbox and everything in it',
  tags: WRITE,
  params: { name },
  run: (i: { name: string }, ctx) => {
    dropSandbox(ctx.cwd, i.name);
    return { dropped: i.name };
  },
});

const sandboxClean = defineOp({
  name: 'sandbox.clean',
  group: 'running',
  summary: 'Drop every expired sandbox',
  tags: WRITE,
  run: (_i, ctx) => ({ dropped: cleanSandboxes(ctx.cwd) }),
});

export const ops: OpDef[] = [
  sandboxCreate,
  sandboxList,
  sandboxWrite,
  sandboxRead,
  sandboxDelete,
  sandboxDiff,
  sandboxRun,
  sandboxPromote,
  sandboxDrop,
  sandboxClean,
];
