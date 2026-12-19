import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRegistry, PREFIX_OWNER } from '../cli/index.ts';
import { asLines, defineOp, Registry, SURFACES } from '../registry/index.ts';
import { inputSchema, serveMcp, toolList, toolName } from './index.ts';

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

test('the human tool list has what ask needs, and a tool outside the tier says so', async () => {
  const { PassThrough } = await import('node:stream');
  const { serveMcp } = await import('./index.ts');
  const reg = await loadRegistry();
  const core = toolList(reg, SURFACES.mcpHuman, 'core').map((t) => t.name);
  for (const t of ['ask', 'events_wait', 'guide_place']) assert.ok(core.includes(t), t);
  const input = new PassThrough();
  const output = new PassThrough();
  const lines: string[] = [];
  output.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean)));
  const done = serveMcp({ registry: reg, human: true, input, output, cwd: process.cwd() });
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'eval', arguments: { js: '1' } } })}\n`,
  );
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'nope_nope', arguments: {} } })}\n`,
  );
  input.end();
  await done;
  const env = (id: number) =>
    JSON.parse(JSON.parse(lines.find((l) => JSON.parse(l).id === id)!).result.content[0].text);
  assert.equal(env(1).err.code, 'E_TIER');
  assert.equal(env(1).err.retry, false);
  assert.ok(env(1).err.msg && env(1).err.cause);
  assert.equal(env(2).err.code, 'E_UNKNOWN_OP');
});

test('tools/list documents encoding once, and tools/call encoding lines matches asLines', async () => {
  const { PassThrough } = await import('node:stream');
  const reg = new Registry().add(
    defineOp({
      name: 'a.echo',
      group: 'tools',
      summary: 'echo',
      tags: { input: ['human'], view: ['human'], on: ['mcp', 'cli'], effect: 'read' },
      run: () => ({ a: 1 }),
    }),
  );
  const input = new PassThrough();
  const output = new PassThrough();
  const lines: string[] = [];
  output.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean)));
  const done = serveMcp({ registry: reg, input, output, tools: 'all' });
  input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })}\n`);
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'a_echo', arguments: {}, encoding: 'lines' } })}\n`,
  );
  input.end();
  await done;
  const list = JSON.parse(lines.find((l) => JSON.parse(l).id === 1)!).result;
  assert.match(list.encoding, /encoding "lines"/);
  assert.equal(JSON.stringify(list.tools).includes('"encoding"'), false);
  const text = JSON.parse(lines.find((l) => JSON.parse(l).id === 2)!).result.content[0].text as string;
  assert.match(text, /^ok=true op=a\.echo ms=\d+\na=1$/);
  const ms = Number(/^ok=true op=a\.echo ms=(\d+)/.exec(text)?.[1]);
  assert.equal(text, asLines({ ok: true, op: 'a.echo', ms, items: [{ a: 1 }] }));
});
