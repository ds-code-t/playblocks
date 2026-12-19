import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineOp, invoke, PbError, Registry, SURFACES } from '../registry/index.ts';
import { batch } from './ops.ts';

function regOf() {
  const seen: string[] = [];
  const one = defineOp({
    name: 'a.one',
    group: 'tools',
    summary: 'first',
    tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
    run: () => {
      seen.push('a');
      return { n: 1 };
    },
  });
  const two = defineOp({
    name: 'b.two',
    group: 'tools',
    summary: 'fails',
    tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
    run: () => {
      seen.push('b');
      throw new PbError('E_STATE', 'nope');
    },
  });
  const three = defineOp({
    name: 'c.three',
    group: 'tools',
    summary: 'third',
    tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
    run: () => {
      seen.push('c');
      return { n: 3 };
    },
  });
  const fullOnly = defineOp({
    name: 'only.full',
    group: 'tools',
    summary: 'full access',
    tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
    run: () => {
      seen.push('full');
      return { v: 1 };
    },
  });
  const reg = new Registry().add(batch, one, two, three, fullOnly);
  return { reg, seen };
}

function ctx(reg: Registry, surface = SURFACES.agent) {
  return {
    surface,
    services: { registry: reg, surface },
    cwd: process.cwd(),
  };
}

test('batch runs entries in order and stops on the first error', async () => {
  const { reg, seen } = regOf();
  const stopped = await invoke(
    reg,
    'batch',
    { entries: [{ op: 'a.one' }, { op: 'b.two' }, { op: 'c.three' }] },
    ctx(reg),
  );
  assert.equal(stopped.ok, true);
  assert.deepEqual(seen, ['a', 'b']);
  const items = stopped.items as { op: string; ok: boolean }[];
  assert.equal(items.length, 2);
  assert.equal(items[0]?.ok, true);
  assert.equal(items[1]?.ok, false);
  seen.length = 0;
  const went = await invoke(
    reg,
    'batch',
    { entries: [{ op: 'a.one' }, { op: 'b.two' }, { op: 'c.three' }], onError: 'continue' },
    ctx(reg),
  );
  assert.deepEqual(seen, ['a', 'b', 'c']);
  assert.equal((went.items as { ok: boolean }[]).length, 3);
  assert.equal((went.items as { ok: boolean }[])[2]?.ok, true);
});

test('batch refuses a nested batch, and a human surface cannot widen', async () => {
  const { reg, seen } = regOf();
  const nested = await invoke(reg, 'batch', { entries: [{ op: 'batch', input: { entries: [] } }] }, ctx(reg));
  assert.equal(nested.ok, false);
  assert.equal(nested.err?.code, 'E_INPUT');
  assert.match(nested.err?.msg ?? '', /nested batch/);
  assert.deepEqual(seen, []);
  const human = await invoke(
    reg,
    'batch',
    { entries: [{ op: 'a.one' }, { op: 'only.full' }, { op: 'c.three' }] },
    ctx(reg, SURFACES.mcpHuman),
  );
  assert.equal(human.ok, true);
  const items = human.items as { op: string; ok: boolean; err?: { code: string } }[];
  assert.equal(items[0]?.ok, true);
  assert.equal(items[1]?.ok, false);
  assert.equal(items[1]?.err?.code, 'E_TIER');
  assert.equal(items.length, 2);
  assert.deepEqual(seen, ['a']);
});

test('a batch entry may be a CLI word list, parsed as the CLI parses it', async () => {
  const { reg, seen } = regOf();
  const env = await invoke(
    reg,
    'batch',
    {
      entries: [
        ['a', 'one'],
        ['c', 'three'],
      ],
    },
    ctx(reg),
  );
  assert.equal(env.ok, true, JSON.stringify(env.err));
  assert.deepEqual(seen, ['a', 'c']);
  assert.deepEqual(
    (env.items as { op: string; ok: boolean }[]).map((r) => [r.op, r.ok]),
    [
      ['a.one', true],
      ['c.three', true],
    ],
  );
  const bad = await invoke(reg, 'batch', { entries: [['nope']] }, ctx(reg));
  assert.equal(bad.err?.code, 'E_INPUT');
});
