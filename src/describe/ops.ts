import { defineOp, type OpDef } from '../registry/index.ts';
import { categoryNames } from './categories.ts';
import { parseDescription } from './parse.ts';

const parseOp = defineOp({
  name: 'describe.parse',
  group: 'snapshots',
  summary: 'Parse an element description into its parts',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { text: { type: 'string', required: true, pos: 0 } },
  run: (i: { text: string }) => parseDescription(i.text),
});

const categoriesOp = defineOp({
  name: 'describe.categories',
  group: 'snapshots',
  summary: 'List element categories',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run: () => categoryNames(),
});

export const ops: OpDef[] = [parseOp, categoriesOp];
