import { defineOp, type OpDef } from '../registry/index.ts';
import { showConfig } from './project.ts';
import { runTests } from './runner.ts';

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
  },
  run(
    i: {
      files?: string[];
      grep?: string;
      project?: string;
      headed?: boolean;
      workers?: number;
      stream?: boolean;
    },
    ctx,
  ) {
    return runTests(ctx.cwd, {
      ...i,
      stream: i.stream ?? (ctx.surface === 'agent' && !!process.stdout.isTTY),
    });
  },
});

export const ops: OpDef[] = [configShow, testRun];
