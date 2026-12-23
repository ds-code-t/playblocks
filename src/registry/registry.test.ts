import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  defineOp,
  inHost,
  editDistance,
  nearBy,
  ERROR_CODES,
  gateLevels,
  highest,
  invoke,
  LEVELS,
  mayRun,
  type OpDef,
  PbError,
  reaches,
  Registry,
  SURFACES,
  surface,
  tagString,
  tellAs,
} from './index.ts';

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
  assert.equal(tagString(both), 'in:h+c view:h+f on:cli,mcp,gui read lvl:o');
  assert.equal(ERROR_CODES.E_TIMEOUT.retry, true);
  assert.equal(ERROR_CODES.E_TIER.retry, false);
});

test('every operation has a level: its own, or one worked out in one place; one without does not register', () => {
  const tags = { input: ['human'], view: ['human'], on: ['cli'], effect: 'read' } as const;
  const run = () => undefined;
  assert.equal(
    defineOp({ name: 'files.read', summary: 'x', group: 'dashboard', tags, run }).tags.level,
    'outside',
  );
  assert.equal(
    defineOp({ name: 'live.look', summary: 'x', group: 'dashboard', tags, host: 'session', run }).tags.level,
    'page',
  );
  const control = { ...tags, input: ['control'] } as const;
  assert.equal(
    defineOp({ name: 'live.poke', summary: 'x', group: 'dashboard', tags: control, host: 'session', run })
      .tags.level,
    'anything',
  );
  const own = defineOp({
    name: 'live.read',
    summary: 'x',
    group: 'dashboard',
    tags: { ...control, level: 'outside' },
    host: 'session',
    run,
  });
  assert.equal(own.tags.level, 'outside');
  assert.match(tagString(own), /lvl:o$/);
  // An operation made without defineOp has no level, and the registry refuses it.
  const bare = { name: 'bare.op', summary: 'x', group: 'dashboard', tags, run } as unknown as OpDef;
  assert.throws(() => new Registry().add(bare), /op bare\.op has no level/);
});

test('a call of a session operation that reads files alone needs no session host', () => {
  const op = {
    host: 'session',
    params: { run: { type: 'string', files: true }, step: { type: 'number' } },
  } as const;
  assert.equal(inHost(op, {}), true);
  assert.equal(inHost(op, { step: 4 }), true);
  assert.equal(inHost(op, { run: 'r1a2b', step: 4 }), false);
  assert.equal(inHost({ params: op.params }, {}), false);
});

test('one rule for every level: a part that needs more than the level in force is refused, saying where it is set', async () => {
  assert.deepEqual(LEVELS, ['outside', 'isolated', 'page', 'anything']);
  assert.ok(reaches('page', 'isolated') && !reaches('isolated', 'page'));
  assert.equal(highest('outside', 'page', 'isolated'), 'page');
  const reach = { level: 'isolated', part: 'steps', from: 'master' } as const;
  assert.doesNotThrow(() => mayRun('a look', 'outside', reach));
  assert.throws(
    () => mayRun('"click the "Go" Button"', 'page', reach),
    (e: PbError) =>
      e.code === 'E_LEVEL' &&
      e.message ===
        '"click the "Go" Button" needs the level page, and the level in force here is isolated (level.steps, from master)' &&
      /says so: level: 'page'$/.test(e.possibleCause ?? ''),
  );
  // Agents: the calls of a process run at the level its gate gives.
  const r = new Registry().add(
    defineOp({
      name: 'live.poke',
      summary: 'x',
      group: 'dashboard',
      tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'write' },
      host: 'session',
      run: () => 'poked',
    }),
  );
  gateLevels(() => ({ level: 'page', part: 'agents', from: 'default' }));
  try {
    const env = await invoke(r, 'live.poke', {}, { surface: surface('cli', 'full') });
    assert.equal(env.err?.code, 'E_LEVEL');
    assert.match(
      env.err!.msg,
      /"live\.poke" needs the level anything, and the level in force here is page \(level\.agents/,
    );
  } finally {
    gateLevels(() => undefined);
  }
  assert.equal((await invoke(r, 'live.poke', {}, { surface: surface('cli', 'full') })).ok, true);
});

test('editDistance counts the letters added, removed or changed, and a cap stops early', () => {
  assert.equal(editDistance('snapp', 'snap'), 1);
  assert.equal(editDistance('kitten', 'sitting'), 3);
  assert.equal(editDistance('', 'abc'), 3);
  assert.equal(editDistance('same', 'same'), 0);
  assert.equal(editDistance('flaw', 'lawn'), 2);
  // Lengths further apart than the cap: more than the cap, without counting.
  assert.equal(editDistance('a', 'abcdef', 2), 3);
  // Within the cap's reach the distance is exact, even past the cap.
  assert.equal(editDistance('abc', 'xyz', 2), 3);
});

test('what an operation on a live session says goes through one place, before it is cut or written; no other does', async (t) => {
  const cwd = tempDir(t, 'pb-told-');
  const said = { name: 'a pin', words: 'x'.repeat(500) };
  const op = (name: string, host?: 'session') =>
    defineOp({
      name,
      group: 'page',
      summary: 'a test',
      tags: { input: ['human'], view: ['human'], on: ['cli'], effect: 'read' },
      ...(host ? { host } : {}),
      params: { fail: { type: 'boolean' } },
      run: (i: { fail?: boolean }) => {
        if (i.fail) throw new PbError('E_STATE', 'no pin', { possibleCause: 'the pin' });
        return [said];
      },
    });
  const reg = new Registry().add(op('live', 'session'), op('files'));
  const change = (v: unknown): unknown => JSON.parse(JSON.stringify(v).replaceAll('pin', '***'));
  tellAs((v) => change(v));
  t.after(() => tellAs((v) => v));
  const live = await invoke(reg, 'live', {}, { cwd, budget: 200 });
  assert.match(readFileSync(live.trunc!.file!, 'utf8'), /"a \*\*\*"/);
  assert.equal((await invoke(reg, 'live', {}, { cwd, where: 'name~pin' })).items!.length, 0);
  const failed = await invoke(reg, 'live', { fail: true }, { cwd });
  assert.deepEqual([failed.err?.code, failed.err?.msg, failed.err?.cause], ['E_STATE', 'no ***', 'the ***']);
  assert.deepEqual((await invoke(reg, 'files', {}, { cwd })).items, [said]);
});

test('a name is near one that matched nothing by a third of its letters, and never by most of them', () => {
  for (const [want, name, far] of [
    ['Archived', 'archive', 1],
    ['Pay', 'Play', 1],
    ['Save changes', 'Save chnages', 2],
    ['Submit the order', 'Submit my orders', 4],
    ['OK', 'Ok', 0],
    ['No', 'Now', 1],
    ['Go', 'OK', undefined],
    ['A', 'R', undefined],
    ['東京', 'J', undefined],
    ['東京', '東京都', 1],
    ['Save', 'Delete', undefined],
  ] as const)
    assert.equal(nearBy(want, name), far, `${want}, ${name}`);
});
