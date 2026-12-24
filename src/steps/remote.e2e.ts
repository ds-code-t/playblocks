// Remote machines over loopback: a machine server and a relay started through the
// CLI, an initiator's tests in remote mode (browsers through the machine's Playwright server, an
// app through its desktop backend, the slot and the desktop lease, a desktop step with nothing
// reserved failing at once), and the guards (version, allowlist, pinning, driver commands only).
// Real VDIs, a GitHub organisation check with a real token and a Selenium Grid machine are attended.
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freePort, freshProject, REPO, tempDir } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { saveToRun } from '../data/index.ts';
import { fingerprintOf, MachineClient, startMachineServer } from '../remote/index.ts';
import { holdRunMap } from './machinesops.ts';

const BIN = join(REPO, 'src', 'cli', 'bin.ts');
const FIXTURE = join(REPO, 'src', 'driver-windows', 'fixtures', 'notepad.uia.json');

function cli(
  t: { after(fn: () => unknown): void },
  args: string[],
  env: Record<string, string>,
): Promise<ChildProcess> {
  const child = spawn(process.execPath, [BIN, ...args], {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => child.kill());
  return new Promise((done, fail) => {
    let err = '';
    child.stderr!.on('data', (d) => {
      err += String(d);
      if (/PlayBlocks (machine server|relay)/.test(err)) done(child);
    });
    child.once('exit', (c) => fail(new Error(`exited ${c}: ${err}`)));
    setTimeout(() => fail(new Error(`no start in 30 s: ${err}`)), 30_000).unref();
  });
}

test("remote mode: tests on the initiator drive a machine's browser and app; slot, lease, fail fast", async (t) => {
  const state = tempDir(t, 'pb-machine-');
  const port = await freePort();
  await cli(
    t,
    [
      'machine.serve',
      '--port',
      String(port),
      '--host',
      '127.0.0.1',
      '--allow',
      '127.0.0.1',
      '--name',
      'loop-vdi',
      '--state-dir',
      state,
      '--slots',
      '2',
    ],
    {
      PLAYBLOCKS_UIA_FIXTURE: FIXTURE,
    },
  );
  const fingerprint = fingerprintOf(readFileSync(join(state, 'cert.pem'), 'utf8'));
  const dir = freshProject(t, {
    'profiles/default/profile.ts': `import { profile } from 'playblocks';
export default profile({ machines: { 'loop-vdi': { address: '127.0.0.1', port: ${port}, fingerprint: '${fingerprint}' } }, runOn: 'loop-vdi' });
`,
    'flows/notes.ts': `import { flow, pb } from 'playblocks';
export const openIt = flow('Open it', async () => { await pb('open the "Notepad" App'); });
`,
    'tests/remote.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
test('browser on the machine', async ({ page }) => {
  await page.setContent('<h1>From the machine</h1><button>Save</button>');
  await pb('ensure the "Save" Button is visible');
  await pb('ensure "{{$MACHINE.name}}" is "loop-vdi", then ensure "{{$MACHINE.here}}" is "false"');
  await pb('ensure "{{$INITIATOR.name}}" is not ""');
  await pb('ensure "{{$MACHINES[name = \\'loop-vdi\\'].name}}" is "loop-vdi"');
});
test('app on the machine', async () => {
  await pb('open the "Notepad" App');
  await pb('enter "hello" into the "Text Editor" Textbox, then ensure the "Text Editor" Textbox is "hello"');
  await pb('ensure "{{$APP.machine}}" is "loop-vdi"');
});
test('a desktop step with nothing reserved', async () => {
  await pb('save "Open it" as "which"');
  await expect(pb('run "{{which}}"')).rejects.toThrow(/no desktop reserved/);
});
`,
  });
  const s = await runTests(dir, { workers: 1 }).catch((e) => e as Error & { summary?: unknown });
  let report = '';
  try {
    report = readFileSync(join(dir, '.playblocks', 'last-run.json'), 'utf8');
  } catch {}
  const errors = [...report.matchAll(/"message": "((?:[^"\\]|\\.){0,400})/g)].map((m) => m[1]).join(' | ');
  const results = `${JSON.stringify(s)} ${errors}`;
  assert.ok(!(s instanceof Error), `the tests failed: ${results.slice(0, 1500)}`);
  assert.equal((s as { passed: number }).passed, 3, results.slice(0, 800));
  // The server's log says who sent what; typed text is masked.
  const log = readFileSync(join(state, 'log.jsonl'), 'utf8');
  assert.match(log, /"type":"session.start"/);
  assert.match(log, /"fn":"type","args":\["<5 characters>"/);
  assert.match(log, /"target":"playwright"/);
  assert.match(log, /"type":"queue.enter".*"kind":"desktop"/);
});

test('the guards: version mismatch, allowlist, a changed certificate, driver commands only; and the relay', async (t) => {
  const state = tempDir(t, 'pb-guard-');
  const s = await startMachineServer({
    port: 0,
    host: '127.0.0.1',
    allow: ['127.0.0.1'],
    github: false,
    stateDir: state,
    name: 'guard',
  });
  t.after(() => s.stop());
  const known = join(state, 'known.json');
  const entry = { name: 'guard', address: '127.0.0.1', port: s.port };
  process.env.PLAYBLOCKS_VERSION_OVERRIDE = '9.9.9';
  try {
    await assert.rejects(
      new MachineClient(entry, { run: 'v', knownFile: known }).connect(),
      /PlayBlocks .* runs on guard, but .* has 9\.9\.9/,
    );
  } finally {
    delete process.env.PLAYBLOCKS_VERSION_OVERRIDE;
  }
  const c = new MachineClient({ ...entry, fingerprint: s.fingerprint }, { run: 'g', knownFile: known });
  await c.connect();
  await assert.rejects(c.call('eval', { code: '1' }), /"eval" is not a machine command/);
  await assert.rejects(c.call('desktop.call', { handle: 'x', fn: 'tree' }), /not attached/);
  await c.close();
  await assert.rejects(
    new MachineClient({ ...entry, fingerprint: 'AA:BB' }, { run: 'g', knownFile: known }).connect(),
    /different certificate/,
  );
  // An address that is not on the list is dropped before TLS.
  const other = await startMachineServer({
    port: 0,
    host: '127.0.0.1',
    allow: ['10.9.9.9'],
    github: { org: 'acme' },
    stateDir: tempDir(t, 'pb-guard2-'),
  });
  t.after(() => other.stop());
  await assert.rejects(
    new MachineClient(
      { name: 'x', address: '127.0.0.1', port: other.port },
      { run: 'g', knownFile: known },
    ).connect(),
    /not reachable/,
  );
  // The relay: a machine that dials out, an initiator that asks for it by name.
  const relayPort = await freePort();
  const key = 'k'.repeat(24);
  await cli(t, ['machine.relay', '--port', String(relayPort), '--host', '127.0.0.1'], {
    PLAYBLOCKS_RELAY_KEY: key,
  });
  const behind = await startMachineServer({
    relayOnly: true,
    allow: ['127.0.0.1'],
    github: false,
    stateDir: tempDir(t, 'pb-relayed-'),
    name: 'behind-nat',
    relay: { address: `127.0.0.1:${relayPort}`, key, pool: 2 },
  });
  t.after(() => behind.stop());
  await new Promise((r) => setTimeout(r, 500));
  const r = new MachineClient(
    { name: 'behind-nat', relay: `127.0.0.1:${relayPort}` },
    { run: 'r', relayKey: key, knownFile: known },
  );
  assert.equal((await r.connect()).machine.name, 'behind-nat');
  await r.close();
  await assert.rejects(
    new MachineClient(
      { name: 'behind-nat', relay: `127.0.0.1:${relayPort}` },
      { run: 'r', relayKey: 'wrong-key-wrong-key', knownFile: known },
    ).connect(),
    /bad key|not reachable|closed/,
  );
});

test("a value is waited for in a run's map another machine holds, by one request left open there", async (t) => {
  const state = tempDir(t, 'pb-map-');
  const port = await freePort();
  await cli(
    t,
    [
      'machine.serve',
      '--port',
      String(port),
      '--host',
      '127.0.0.1',
      '--allow',
      '127.0.0.1',
      '--name',
      'map-vdi',
      '--state-dir',
      state,
    ],
    {},
  );
  const fingerprint = fingerprintOf(readFileSync(join(state, 'cert.pem'), 'utf8'));
  const WAIT = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
test('waits', async () => {
  const from = Date.now();
  expect(await pb('wait for "{{run: token}}"')).toBe('T-1');
  expect(Date.now() - from).toBeGreaterThan(1000);
  expect(Date.now() - from).toBeLessThan(15_000);
  expect(await pb('wait for "{{run: token}}" or 1 second')).toBe('T-1');
  expect(await pb('wait for "{{run: never}}" or 1 second')).toBe(false);
});
`;
  const env = (run: string) => ({
    ...process.env,
    PLAYBLOCKS_RESULTS_DIR: undefined,
    PLAYBLOCKS_RUN_MAP: `https://127.0.0.1:${port}`,
    PLAYBLOCKS_RUN_MAP_KEY: readFileSync(join(state, 'local.key'), 'utf8').trim(),
    PLAYBLOCKS_RUN_MAP_FP: fingerprint,
    PLAYBLOCKS_RUN_MAP_RUN: run,
  });
  const files = {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2 });\n",
    'waits.spec.ts': WAIT,
  };
  // Held by the machine's own server, where the run's own tests save to it.
  const own = freshProject(t, {
    ...files,
    'saves.spec.ts': `import { pb, test } from 'playblocks';
test('saves', async () => {
  await pb('wait for 3 seconds, then save "T-1" to the run as "token"');
});
`,
  });
  assert.equal((await runTests(own, {}, env('own'))).failed, 0);

  // Held by the computer that started the run, where another of its tests saves to it.
  const before = process.env.PLAYBLOCKS_RESULTS_DIR;
  process.env.PLAYBLOCKS_RESULTS_DIR = join(tempDir(t, 'pb-initiator-'), 'results');
  t.after(() => {
    if (before === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = before;
  });
  const c = new MachineClient(
    { name: 'map-vdi', address: '127.0.0.1', port, fingerprint },
    { run: 'held', knownFile: join(state, 'known.json') },
  );
  await c.connect();
  t.after(() => c.close());
  // Which requests came for the map. The value is saved here once another test there has saved one of its
  // own, which it can only while the open request keeps no other waiting.
  const asked: string[] = [];
  const seen: Pick<MachineClient, 'call'> = {
    async call<T>(op: string, args?: Record<string, unknown>, ms?: number): Promise<T> {
      const r = await c.call<T>(op, args, ms);
      for (const q of (r as { requests?: { op: string }[] } | null)?.requests ?? []) {
        if (q.op === 'write') setTimeout(() => saveToRun('token', 'T-1'), 1000);
        asked.push(q.op);
      }
      return r;
    },
  };
  let going = true;
  t.after(() => {
    going = false;
  });
  // What was saved here before it is none of that run's.
  saveToRun('token', 'T-0');
  const held = holdRunMap(seen, 'held', async () => going);
  const there = freshProject(t, {
    ...files,
    'other.spec.ts': `import { pb, test } from 'playblocks';
test('another', async () => {
  await pb('wait for 2 seconds, then save "x" to the run as "other"');
});
`,
  });
  const s = await runTests(there, {}, env('held'));
  going = false;
  assert.equal(s.failed, 0);
  await held;
  assert.deepEqual(
    readdirSync(join(process.env.PLAYBLOCKS_RESULTS_DIR!, '.run-store')),
    [],
    'and it is over',
  );
  // It looked ten times a second for three seconds, and read the map only as it began and as it changed.
  const reads = asked.filter((op) => op === 'read').length;
  assert.ok(reads < 10, `${reads} reads: ${asked.join(' ')}`);
});

test("a machine that holds the run's map and goes away: a wait goes on for its time, and has the value once it is back", async (t) => {
  if (process.platform === 'win32') return t.skip('no process is held still there');
  const state = tempDir(t, 'pb-away-');
  const port = await freePort();
  const serve = () =>
    cli(
      t,
      `machine.serve --port ${port} --host 127.0.0.1 --allow 127.0.0.1 --name away-vdi --state-dir`
        .split(' ')
        .concat(state),
      {},
    );
  const machine = await serve();
  // Killed once, it is there again a second later; killed again, it stays away.
  let again: Promise<ChildProcess> | undefined;
  const back = () => {
    again = new Promise((ok) => setTimeout(ok, 1000)).then(serve);
  };
  machine.once('exit', back);
  // One that a test which failed left standing still ends only once it goes on, and nothing takes its place.
  t.after(async () => {
    machine.off('exit', back);
    machine.kill('SIGCONT');
    (await again?.catch(() => undefined))?.kill();
  });
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'away.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test('a machine that stands still, goes away and comes back', async () => {
  const machine = ${machine.pid};
  // One that does not answer holds up nothing else the test does.
  process.kill(machine, 'SIGSTOP');
  let ticks = 0;
  const clock = setInterval(() => ticks++, 100);
  const from = Date.now();
  expect(await pb('wait for "{{run: never}}" or 1 second')).toBe(false);
  expect(Date.now() - from).toBeLessThan(6000);
  expect(ticks).toBeGreaterThan(15);
  await expect(pb('wait for "{{run: never}}"', { timeout: 500 })).rejects.toThrow(
    /has no value yet: timed out after 500 ms.*the machine that holds what is saved to the run is not reached/s,
  );
  // What the test itself holds is found all the same.
  setTimeout(() => void pb('save "here" as "mine"'), 300);
  expect(await pb('wait for "{{mine}}" or 5 seconds')).toBe('here');
  clearInterval(clock);
  process.kill(machine, 'SIGCONT');
  // Gone while a wait goes on, and there again within its time.
  setTimeout(() => process.kill(machine, 'SIGKILL'), 500);
  const got = pb('wait for "{{run: token}}" or 25 seconds');
  await wait(1500);
  for (let saved = false; !saved; await wait(500))
    saved = await pb('try save "T-1" to the run as "token"');
  expect(await got).toBe('T-1');
});
`,
  });
  const s = await runTests(
    dir,
    {},
    {
      ...process.env,
      PLAYBLOCKS_RESULTS_DIR: undefined,
      PLAYBLOCKS_RUN_MAP: `https://127.0.0.1:${port}`,
      PLAYBLOCKS_RUN_MAP_KEY: readFileSync(join(state, 'local.key'), 'utf8').trim(),
      PLAYBLOCKS_RUN_MAP_FP: fingerprintOf(readFileSync(join(state, 'cert.pem'), 'utf8')),
      PLAYBLOCKS_RUN_MAP_RUN: 'away',
    },
  );
  assert.equal(s.failed, 0);
  await again;
});
