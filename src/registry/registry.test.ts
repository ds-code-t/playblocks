import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { defineOp, ERROR_CODES, invoke, PbError, Registry, SURFACES, surface, tagString } from './index.ts';

const human = defineOp({
  name: 'page.click',
  group: 'dashboard',
  summary: 'click like a person',
  tags: { input: ['human'], view: ['human'], on: ['library', 'cli', 'mcp', 'gui'], effect: 'write' },
  run: (_i, ctx) => ({ mode: ctx.mode }),
});
const both = defineOp({
  name: 'page.find',
  group: 'dashboard',
  summary: 'find in either mode',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { q: { type: 'string', required: true, pos: 0 } },
  run: (i: { q: string }, ctx) => ({ q: i.q, mode: ctx.mode }),
});
const control = defineOp({
  name: 'page.cdp',
  group: 'dashboard',
  summary: 'raw CDP',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp'], effect: 'write' },
  run: () => 'ok',
});
const libOnly = defineOp({
  name: 'data.set',
  group: 'data',
  summary: 'library only',
  tags: { input: ['control'], view: ['full'], on: ['library'], effect: 'write' },
  run: () => 1,
});
const many = defineOp({
  name: 'list.many',
  group: 'tools',
  summary: 'many items',
  tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
  run: () =>
    Array.from({ length: 50 }, (_, i) => ({ id: i, name: `item-${i}`, tag: i % 2 ? 'odd' : 'even' })),
});
const fail = defineOp({
  name: 'boom',
  group: 'tools',
  summary: 'fails',
  tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
  run: () => {
    throw new PbError('E_NOT_FOUND', 'nothing', { possibleCause: 'try again', candidates: ['a'] });
  },
});

const reg = new Registry().add(human, both, control, libOnly, many, fail);
const names = (s: (typeof SURFACES)[keyof typeof SURFACES]) => reg.list(s).map((o) => o.name);

test('each surface gets exactly the right operations', () => {
  assert.deepEqual(names(SURFACES.agent), ['boom', 'list.many', 'page.cdp', 'page.click', 'page.find']);
  assert.deepEqual(names(SURFACES.agentHuman), ['page.click', 'page.find']);
  assert.deepEqual(names(SURFACES.mcp), ['page.cdp', 'page.click', 'page.find']);
  assert.deepEqual(names(SURFACES.mcpHuman), ['page.click', 'page.find']);
  assert.deepEqual(names(SURFACES.gui), ['page.click', 'page.find']);
  assert.deepEqual(names(SURFACES.guiHuman), ['page.click', 'page.find']);
  assert.deepEqual(names(SURFACES.library), ['data.set', 'page.click']);
  assert.deepEqual(names(surface('library', 'human')), ['page.click']);
});

test('human mode is a subset of full access on every availability', () => {
  for (const on of ['library', 'cli', 'mcp', 'gui'] as const) {
    const full = new Set(names(surface(on, 'full')));
    for (const n of names(surface(on, 'human'))) assert.ok(full.has(n), `${n} on ${on}`);
  }
});

test('mode is fixed by the surface; human surface cannot widen', async () => {
  const r1 = await invoke(reg, 'page.find', { q: 'x' }, { surface: SURFACES.agentHuman });
  assert.deepEqual(r1.items, [{ q: 'x', mode: 'human' }]);
  const r2 = await invoke(reg, 'page.find', { q: 'x' }, { surface: SURFACES.agentHuman, mode: 'full' });
  assert.equal(r2.err?.code, 'E_TIER');
  const r3 = await invoke(reg, 'page.cdp', {}, { surface: SURFACES.agentHuman });
  assert.equal(r3.err?.code, 'E_TIER');
  const r4 = await invoke(reg, 'page.find', { q: 'x' }, { surface: SURFACES.agent, mode: 'full' });
  assert.deepEqual(r4.items, [{ q: 'x', mode: 'full' }]);
  const r5 = await invoke(reg, 'page.cdp', {}, { surface: SURFACES.agent, mode: 'human' });
  assert.equal(r5.err?.code, 'E_TIER');
});

test('envelope shape for success and error', async () => {
  const ok = await invoke(reg, 'page.click');
  assert.deepEqual(Object.keys(ok).sort(), ['items', 'ms', 'ok', 'op']);
  const bad = await invoke(reg, 'boom');
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.err, {
    code: 'E_NOT_FOUND',
    msg: 'nothing',
    retry: false,
    cause: 'try again',
    candidates: ['a'],
  });
  const unknown = await invoke(reg, 'page.clik');
  assert.equal(unknown.err?.code, 'E_UNKNOWN_OP');
  const missing = await invoke(reg, 'page.find', {});
  assert.equal(missing.err?.code, 'E_INPUT');
  const extra = await invoke(reg, 'page.find', { q: 'a', zz: 1 });
  assert.equal(extra.err?.code, 'E_INPUT');
});

test('read options: where, fields, limit and next', async () => {
  const r = await invoke(reg, 'list.many', {}, { where: 'tag=odd,name~item-1', fields: ['id'], limit: 3 });
  assert.deepEqual(r.items, [{ id: 1 }, { id: 11 }, { id: 13 }]);
  assert.equal(r.next, '3');
  const r2 = await invoke(
    reg,
    'list.many',
    {},
    { where: 'tag=odd,name~item-1', fields: ['id'], limit: 3, next: '3' },
  );
  assert.deepEqual(r2.items, [{ id: 15 }, { id: 17 }, { id: 19 }]);
});

test('budget truncates and writes the full output to a file', async (t) => {
  const cwd = tempDir(t, 'pb-');
  const r = await invoke(reg, 'list.many', {}, { budget: 300, cwd });
  assert.ok(JSON.stringify(r).length <= 300);
  assert.equal(r.trunc?.total, 50);
  assert.ok(r.trunc!.at > 0 && r.trunc!.at < 50);
  assert.ok(r.trunc?.file && existsSync(r.trunc.file));
  assert.equal(JSON.parse(readFileSync(r.trunc.file, 'utf8')).length, 50);
});

test('tag strings and error code table', () => {
  assert.equal(tagString(both), 'in:h+c view:h+f on:cli,mcp,gui read');
  assert.equal(ERROR_CODES.E_TIMEOUT.retry, true);
  assert.equal(ERROR_CODES.E_TIER.retry, false);
});
