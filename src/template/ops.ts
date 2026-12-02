import { defineOp, type OpDef } from '../registry/index.ts';
import { resolve } from './resolve.ts';

export const resolveOp = defineOp({
  name: 'resolve',
  summary: 'Resolve a {{...}} template (secrets masked)',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    template: { type: 'string', required: true, pos: 0 },
    values: { type: 'json', desc: 'JSON object of values to resolve against' },
    config: { type: 'json', desc: 'JSON object for config: references' },
  },
  run(i: { template: string; values?: Record<string, unknown>; config?: Record<string, unknown> }, ctx) {
    const value = resolve(i.template, { values: i.values, config: i.config, cwd: ctx.cwd, display: true });
    return { value };
  },
});

export const ops: OpDef[] = [resolveOp];
