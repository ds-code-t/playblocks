import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRegistry, PREFIX_OWNER } from '../cli/index.ts';
import { SURFACES } from '../registry/index.ts';
import { inputSchema, toolList, toolName } from './index.ts';

test('every op has a catalog owner for lazy loading', async () => {
  const reg = await loadRegistry();
  for (const op of reg.list()) assert.ok(PREFIX_OWNER[op.name.split('.')[0]], op.name);
});

test('schemas and tool lists', async () => {
  assert.deepEqual(
    inputSchema({
      q: { type: 'string', required: true, desc: 'query' },
      n: { type: 'number' },
      l: { type: 'strings' },
    }),
    {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'query' },
        n: { type: 'number' },
        l: { type: 'array', items: { type: 'string' } },
      },
      required: ['q'],
    },
  );
  assert.equal(toolName('records.list'), 'records_list');
  const reg = await loadRegistry();
  const full = toolList(reg, SURFACES.mcp).map((t) => t.name);
  const human = toolList(reg, SURFACES.mcpHuman).map((t) => t.name);
  assert.ok(human.every((n) => full.includes(n)));
  assert.ok(full.includes('eval') && !human.includes('eval'));
  assert.ok(!full.includes('host_serve'));
});
