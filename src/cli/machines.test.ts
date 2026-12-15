import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadRegistry } from './catalog.ts';
import { invoke, SURFACES } from '../registry/index.ts';
import { tempDir } from '../../scripts/testkit.ts';

async function op(name: string, input: Record<string, unknown>, cwd: string) {
  const reg = await loadRegistry(name.split('.'));
  const e = await invoke(reg, name, input, { surface: SURFACES.agent, cwd });
  // One answer comes back as a list of one.
  return {
    ...e,
    items:
      Array.isArray(e.items) &&
      e.items.length === 1 &&
      !Array.isArray(e.items[0]) &&
      name !== 'machine.log' &&
      name !== 'machines.list' &&
      name !== 'desktop.scan'
        ? e.items[0]
        : e.items,
  };
}

test("the machine's own commands: status when not running, pause and resume locally, the log, the installer", async (t) => {
  const dir = tempDir(t, 'pb-mops-');
  const state = join(dir, 'state');
  const st = await op('machine.status', { stateDir: state, port: 1 }, dir);
  assert.equal(st.ok, true);
  assert.equal((st.items as { running: boolean }).running, false);
  const p = await op('machine.pause', { reason: 'patching', stateDir: state }, dir);
  assert.match(JSON.stringify(p.items), /"where":"local"/);
  const r = await op('machine.resume', { stateDir: state }, dir);
  assert.deepEqual(r.items, {});
  mkdirSync(state, { recursive: true });
  writeFileSync(
    join(state, 'log.jsonl'),
    `${JSON.stringify({ login: 'dan', op: 'desktop.call' })}\n${JSON.stringify({ login: 'eve', op: 'facts' })}\n`,
  );
  const log = await op('machine.log', { who: 'eve', stateDir: state }, dir);
  assert.deepEqual(log.items, [{ login: 'eve', op: 'facts' }]);
  const inst = await op(
    'machine.install',
    { allow: '10.0.0.0/8', org: 'acme', version: '1.0.0', plan: true },
    dir,
  );
  assert.equal(inst.ok, true, JSON.stringify(inst));
  const plan = inst.items as { planned: boolean; serve: string[]; dir: string };
  assert.equal(plan.planned, true);
  assert.ok(plan.serve.includes('machine.serve'));
  assert.ok(!existsSync(join(dir, 'machine-setup')), 'no script is written');
});

test('the machines list, its control (told or not), the pick, the desktop scan and the data names check', async (t) => {
  const dir = tempDir(t, 'pb-mlist-');
  process.env.PLAYBLOCKS_MACHINES_STATE = join(dir, '.playblocks', 'machines.json');
  t.after(() => delete process.env.PLAYBLOCKS_MACHINES_STATE);
  const add = await op(
    'machines.add',
    { name: 'vdi-07', address: '127.0.0.1', port: 1, tags: 'edge,finance', min: 2 },
    dir,
  );
  assert.equal(add.ok, true, JSON.stringify(add));
  assert.match(readFileSync(join(dir, 'profiles', 'default', 'profile.ts'), 'utf8'), /vdi-07/);
  const quick = await op('machines.list', { quick: true }, dir);
  assert.equal((quick.items as { name: string }[])[0]?.name, 'vdi-07');
  const full = await op('machines.list', {}, dir);
  assert.equal((full.items as { reachable: boolean }[])[0].reachable, false);
  for (const name of ['machines.pause', 'machines.resume', 'machines.bench', 'machines.unbench']) {
    const c = await op(name, { name: 'vdi-07' }, dir);
    assert.equal(c.ok, true, `${name}: ${JSON.stringify(c)}`);
    assert.equal(
      (c.items as { told: boolean }).told,
      false,
      'an unreachable machine is noted here, not told',
    );
  }
  const pick = await op('machines.pick', { requirement: 'tag:finance' }, dir);
  assert.equal((pick.items as { pick: unknown }).pick, null);
  assert.match(JSON.stringify(pick.items), /vdi-07: not reachable/);
  const rm = await op('machines.remove', { name: 'vdi-07' }, dir);
  assert.equal(rm.ok, true);
  // The desktop scan: a test that opens an app, one that calls a flow that does, one that may.
  mkdirSync(join(dir, 'tests'), { recursive: true });
  mkdirSync(join(dir, 'flows'), { recursive: true });
  writeFileSync(
    join(dir, 'flows', 'calc.ts'),
    "export const addUp = flow('Add up', async () => { await pb('open the \"Calculator\" App'); });\n",
  );
  writeFileSync(
    join(dir, 'tests', 'a.spec.ts'),
    [
      'test(\'direct\', async () => { await pb(\'in the "Notepad" App, enter "x"\'); });',
      "test('through a flow', async () => { await pb('run \"Add up\"'); });",
      "test('maybe', async () => { await pb('run \"{{which}}\"'); });",
      "test('browser only', async () => { await pb('click the \"Save\" Button'); });",
    ].join('\n'),
  );
  const scan = (await op('desktop.scan', {}, dir)).items as {
    test: string;
    desktop: boolean;
    may: string[];
  }[];
  const by = Object.fromEntries(scan.map((x) => [x.test, x]));
  assert.equal(by.direct.desktop, true);
  assert.equal(by['through a flow'].desktop, true);
  assert.equal(by.maybe.desktop, false);
  assert.match(by.maybe.may[0], /run "\{\{which\}\}"/);
  assert.equal(by['browser only'].desktop, false);
  // data.names: a clash fails; --install writes the pre-push hook.
  mkdirSync(join(dir, 'data', 'users'), { recursive: true });
  mkdirSync(join(dir, '.git'), { recursive: true });
  writeFileSync(join(dir, 'data', 'users', 'alice.yaml'), 'a: 1\n');
  const good = await op('data.names', { install: true }, dir);
  assert.equal(good.ok, true, JSON.stringify(good));
  assert.match(readFileSync(join(dir, '.git', 'hooks', 'pre-push'), 'utf8'), /playblocks data\.names/);
  writeFileSync(join(dir, 'data', 'users', 'Alice.json'), '{}');
  const bad = await op('data.names', {}, dir);
  assert.equal(bad.ok, false);
  assert.match(bad.err!.msg, /alice\.yaml and Alice\.json|Alice\.json and alice\.yaml/);
});
