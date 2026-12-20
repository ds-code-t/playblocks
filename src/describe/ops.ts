import { defineOp, type OpDef } from '../registry/index.ts';
import { categoryNames } from './categories.ts';

const categoriesOp = defineOp({
  name: 'describe.categories',
  group: 'snapshots',
  summary: 'List element categories',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run: () => categoryNames(),
});

export const ops: OpDef[] = [categoriesOp];
