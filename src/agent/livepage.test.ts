import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoke, PbError, Registry } from '../registry/index.ts';
import {
  attachLocals,
  clearRoutes,
  formatRules,
  heapGrowth,
  HEAP_CAP,
  installRoute,
  logpointCondition,
  livePageOps,
  ruleNote,
  summariseHeap,
} from './livepage.ts';

const HEAP = {
  snapshot: {
    meta: {
      node_fields: ['type', 'name', 'id', 'self_size', 'edge_count', 'detachedness'],
      edge_fields: ['type', 'name_or_index', 'to_node'],
    },
  },
  nodes: [0, 0, 1, 8, 2, 0, 1, 1, 2, 100, 1, 1, 1, 2, 3, 40, 0, 0, 1, 1, 4, 20, 0, 0],
  edges: [0, 0, 6, 0, 0, 12, 0, 0, 18],
  strings: ['(roots)', 'Widget', 'Leaf'],
};

test('logpoint.set condition logs and does not pause', () => {
  assert.equal(logpointCondition('secret'), '(console.info(secret), false)');
  assert.equal(logpointCondition('  cart.total '), '(console.info(cart.total), false)');
  assert.throws(
    () => logpointCondition('  '),
    (e: unknown) => e instanceof PbError && e.code === 'E_INPUT' && /may/.test(e.possibleCause ?? ''),
  );
});

test('mem.snapshot summary ranks classes, detached nodes and retainers', () => {
  const report = summariseHeap(JSON.stringify(HEAP));
  assert.equal(report.detached, 1);
  assert.deepEqual(report.classes[0], { name: 'Widget', self: 120, count: 2 });
  assert.equal(report.classes[1].name, 'Leaf');
  assert.equal(report.retainers[0].name, '(roots)');
  assert.equal(report.retainers[0].retained, 140);
  assert.equal(report.retainers.find((r) => r.name === 'Widget')?.retained, 20);
});

test('a heap over the cap is not parsed', () => {
  assert.equal(HEAP_CAP, 48 * 1024 * 1024);
  const report = summariseHeap('{"nodes":[]}', 8);
  assert.match(report.note ?? '', /not summarised/);
  assert.deepEqual(report.classes, []);
  assert.throws(
    () => summariseHeap('{'),
    (e: unknown) => e instanceof PbError && e.code === 'E_INPUT' && /may/.test(e.possibleCause ?? ''),
  );
});

test('mem.diff names the classes that grew', () => {
  const rows = heapGrowth(
    [
      { name: 'Widget', self: 10, count: 1 },
      { name: 'Leaf', self: 5, count: 1 },
    ],
    [
      { name: 'Widget', self: 40, count: 2 },
      { name: 'Leaf', self: 5, count: 1 },
      { name: 'Extra', self: 7, count: 1 },
    ],
  );
  assert.deepEqual(rows, [
    { name: 'Widget', before: 10, after: 40, growth: 30, count: 1 },
    { name: 'Extra', before: 0, after: 7, growth: 7, count: 1 },
  ]);
});

test('mem.diff the operation compares two class lists', async () => {
  const diff = livePageOps.find((o) => o.name === 'mem.diff');
  assert.ok(diff);
  const reg = new Registry();
  reg.add(diff);
  const env = await invoke(reg, 'mem.diff', {
    a: JSON.stringify([{ name: 'Widget', self: 10, count: 1 }]),
    b: JSON.stringify([{ name: 'Widget', self: 40, count: 2 }]),
  });
  assert.equal(env.ok, true, JSON.stringify(env.err));
  assert.deepEqual(env.items?.[0], { name: 'Widget', before: 10, after: 40, growth: 30, count: 1 });
});

test('net.mock, net.block, net.throttle, net.rules and net.clear own only their handlers', async () => {
  const names = livePageOps.map((o) => o.name);
  for (const name of ['net.mock', 'net.block', 'net.throttle', 'net.rules', 'net.clear'])
    assert.ok(names.includes(name), name);
  const handlers: ((route: {
    fulfill(o: { status?: number; body?: string }): Promise<void>;
    abort(): Promise<void>;
    fallback(): Promise<void>;
  }) => Promise<void>)[] = [];
  const unrouted: unknown[] = [];
  const page = {
    async route(_url: string, handler: (typeof handlers)[number]) {
      handlers.push(handler);
    },
    async unroute(_url: string, handler: unknown) {
      unrouted.push(handler);
    },
  };
  const mock = await installRoute(page, { kind: 'mock', url: '**/api', status: 500, body: 'no' });
  const slow = await installRoute(page, { kind: 'throttle', url: '**/slow', ms: 0 });
  assert.equal(ruleNote(page), 'mock:**/api,throttle:**/slow');
  const seen: string[] = [];
  const route = {
    async fulfill(o: { status?: number; body?: string }) {
      seen.push(`fulfill ${o.status} ${o.body}`);
    },
    async abort() {
      seen.push('abort');
    },
    async fallback() {
      seen.push('fallback');
    },
  };
  await handlers[0](route);
  await handlers[1](route);
  assert.deepEqual(seen, ['fulfill 500 no', 'fallback']);
  assert.equal(await clearRoutes(page, mock.id), 1);
  assert.deepEqual(unrouted, [handlers[0]]);
  assert.equal(ruleNote(page), 'throttle:**/slow');
  assert.equal(await clearRoutes(page), 1);
  assert.equal(unrouted[1], handlers[1]);
  assert.equal(ruleNote(page), '');
  assert.equal(slow.ms, 0);
  assert.equal(formatRules([{ kind: 'mock', url: 'a,b' }]), 'mock:a%2Cb');
});

test('logpoint.list and logpoint.drop are operations, and a late pageerror keeps the locals', () => {
  const names = livePageOps.map((o) => o.name);
  for (const name of ['logpoint.set', 'logpoint.list', 'logpoint.drop', 'mem.snapshot', 'mem.counters'])
    assert.ok(names.includes(name), name);
  const s = {
    logs: [{ at: Date.now(), type: 'pageerror', text: 'boom' }],
    exceptionLocals: undefined as string | undefined,
  };
  attachLocals(s, 'secret=42');
  assert.equal(s.logs[0].text, 'boom locals secret=42');
  assert.equal(s.exceptionLocals, 'secret=42');
  const old = { logs: [{ at: Date.now() - 5000, type: 'pageerror', text: 'old' }] };
  attachLocals(old, 'secret=1');
  assert.equal(old.logs[0].text, 'old');
});
