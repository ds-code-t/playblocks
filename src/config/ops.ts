import { defineOp, type OpDef } from '../registry/index.ts';
import { showConfig } from './project.ts';
import { runTests } from './runner.ts';
import { runSuite, suiteDefinition, suiteGrep, suiteNames } from './suite.ts';

export const configShow = defineOp({
  name: 'config.show',
  summary: 'Show the merged configuration and where each value came from',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { key: { type: 'string', pos: 0, desc: 'only keys starting with this' } },
  async run(i: { key?: string }, ctx) {
    const all = await showConfig(ctx.cwd);
    return i.key ? all.filter((v) => v.key.startsWith(i.key!)) : all;
  },
});

export const testRun = defineOp({
  name: 'test',
  summary: 'Run Playwright tests with the PlayBlocks defaults merged with the project config',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    files: { type: 'strings', pos: 0, desc: 'spec files or filters' },
    grep: { type: 'string' },
    project: { type: 'string' },
    headed: { type: 'boolean' },
    workers: { type: 'number' },
    stream: { type: 'boolean', desc: "show Playwright's own output live (default in a terminal)" },
    rows: {
      type: 'string',
      desc: 'only these rows of table-driven tests, counted from 1: "1 2 5 7-11" (sets PLAYBLOCKS_ROWS)',
    },
    breakpoints: {
      type: 'string',
      desc: 'Workbench runs: steps to stop before, as JSON [{"sentence": "...", "test": "..."}] (sets PLAYBLOCKS_BREAKPOINTS)',
    },
  },
  run(
    i: {
      files?: string[];
      grep?: string;
      project?: string;
      headed?: boolean;
      workers?: number;
      stream?: boolean;
      rows?: string;
      breakpoints?: string;
    },
    ctx,
  ) {
    const { rows, breakpoints, ...rest } = i;
    return runTests(
      ctx.cwd,
      { ...rest, stream: i.stream ?? (ctx.surface === 'agent' && !!process.stdout.isTTY) },
      {
        ...process.env,
        ...(rows ? { PLAYBLOCKS_ROWS: rows } : {}),
        ...(breakpoints ? { PLAYBLOCKS_BREAKPOINTS: breakpoints } : {}),
      },
    );
  },
});

export const suiteRun = defineOp({
  name: 'suite.run',
  summary: 'Run a suite (data/suites/<name>.yaml): each test on its own, grouped under one launch',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', pos: 0, required: true, desc: 'the suite' },
    project: { type: 'string' },
    headed: { type: 'boolean' },
    workers: { type: 'number' },
  },
  run(i: { name: string; project?: string; headed?: boolean; workers?: number }, ctx) {
    const { name, ...rest } = i;
    return runSuite(ctx.cwd, name, rest);
  },
});

export const suiteShow = defineOp({
  name: 'suite.show',
  summary: 'Show what a suite picks and the filter it runs with',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { name: { type: 'string', pos: 0, required: true, desc: 'the suite' } },
  run(i: { name: string }, ctx) {
    const d = suiteDefinition(ctx.cwd, i.name);
    return { ...d, grep: suiteGrep(d) };
  },
});

export const suiteList = defineOp({
  name: 'suite.list',
  summary: 'The suites in the data tree (data/suites/)',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {},
  run(_i: Record<string, never>, ctx) {
    return suiteNames(ctx.cwd);
  },
});

export const ops: OpDef[] = [configShow, testRun, suiteRun, suiteShow, suiteList];
