import { defineOp, type OpDef } from '../registry/index.ts';
import { maskDeep, maskValue } from '../template/index.ts';
import { call, definitionEffect, listDefinitions, protocolOf } from './call.ts';

const listOp = defineOp({
  name: 'calls.list',
  group: 'calls',
  summary: 'List service call definitions with protocol and effect',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run: (_i, ctx) =>
    listDefinitions(ctx.cwd).map((d) => ({
      name: d.name,
      protocol: d.run ? 'code' : protocolOf(d),
      effect: definitionEffect(d),
      endpoint: d.endpoint,
      description: d.description,
    })),
});

const callOp = defineOp({
  name: 'call',
  group: 'calls',
  summary: 'Run a named service call (REST, SOAP, database)',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0 },
    params: { type: 'json', desc: 'JSON object of parameters', default: {} },
    readOnly: { type: 'boolean', desc: 'refuse calls that write' },
  },
  async run(i: { name: string; params: Record<string, unknown>; readOnly?: boolean }, ctx) {
    const res = await call(i.name, i.params ?? {}, { cwd: ctx.cwd, readOnly: i.readOnly });
    return maskDeep({
      ...res,
      headers: ctx.verbose ? res.headers : undefined,
      body: maskValue(res.body),
      rows: maskValue(res.rows),
    });
  },
});

export const ops: OpDef[] = [listOp, callOp];
