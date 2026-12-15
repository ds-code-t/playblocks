import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capDeep, DEEP_BUDGET } from './snapops.ts';

// Agent metrics F2 (2026-12-14 evening): a deep wb.snap of a 240-step file was 314 KB in one reply.
test('a deep wb.snap is cut to the budget and says how to read all of it', () => {
  const big = () => ({
    counter: 3,
    parts: Array.from({ length: 2000 }, (_, k) => ({ kind: 'block', id: `b${k}`, label: 'x'.repeat(100) })),
    blocks: Array.from({ length: 800 }, (_, k) => ({ id: `b${k}`, fields: 'y'.repeat(120) })),
  });
  const cut = capDeep(big(), { deep: true }) as { parts: unknown[]; blocks: unknown[]; cut: any };
  assert.ok(JSON.stringify(cut).length <= DEEP_BUDGET);
  assert.equal(cut.cut.lists.parts.total, 2000);
  assert.equal(cut.cut.lists.parts.shown, cut.parts.length);
  assert.match(cut.cut.how, /--save/);
  const saved = capDeep({ ...big(), saved: 'wb.html' }, { deep: true, save: 'wb.html' }) as { cut: any };
  assert.match(saved.cut.how, /snapshot\.query wb\.html/);
  // --max is the agent's own budget; a lean snap and a small deep one are left as they are.
  assert.equal((capDeep(big(), { deep: true, max: 2000 }) as { cut?: unknown }).cut, undefined);
  assert.equal((capDeep(big(), {}) as { cut?: unknown }).cut, undefined);
  assert.equal((capDeep({ parts: [1, 2] }, { deep: true }) as { cut?: unknown }).cut, undefined);
});

test('the block trees are cut first, in file order, and the parts are kept when that is enough', () => {
  // As the real reply: one editor whose top block holds tests that hold steps.
  const step = (k: number) => ({ id: `s${k}`, type: 'pb_phrase', label: 'z'.repeat(110), children: [] });
  const tests = [0, 1, 2].map((t) => ({
    id: `t${t}`,
    type: 'pb_test',
    children: Array.from({ length: 300 }, (_, k) => step(t * 300 + k)),
  }));
  const r = {
    parts: Array.from({ length: 60 }, (_, k) => ({ kind: 'tab', id: `p${k}` })),
    blocks: [{ ws: 'canvas', top: [{ id: 'm', type: 'pb_master', children: tests }] }],
  };
  const cut = capDeep(r, { deep: true }) as any;
  assert.ok(JSON.stringify(cut).length <= DEEP_BUDGET, String(JSON.stringify(cut).length));
  assert.equal(cut.parts.length, 60, 'the parts are all kept');
  assert.equal(cut.cut.lists.blocks.total, 904);
  assert.ok(cut.cut.lists.blocks.shown > 100, JSON.stringify(cut.cut.lists.blocks));
  assert.equal(cut.blocks[0].top[0].children[0].children[0].id, 's0', 'the first steps stay, in file order');
});
