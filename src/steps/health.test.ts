import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { NETWORK_DEFAULTS } from '../config/index.ts';
import {
  checksAt,
  healthBefore,
  registerHealthCheck,
  runHealth,
  runSummary,
  signalCounts,
} from './health.ts';
import { checkSettings, SETTINGS_DEFAULTS } from '../settings/index.ts';

test('health checks: built in by default, one registry, pass, warn or stop', async (t) => {
  const root = tempDir(t, 'pb-health-');
  assert.deepEqual(Object.keys(SETTINGS_DEFAULTS.health).sort(), [
    'browsers',
    'machines',
    'network',
    'versions',
  ]);
  assert.deepEqual(
    checksAt(SETTINGS_DEFAULTS.health, 'start').map(([n]) => n),
    ['browsers', 'versions'],
  );
  registerHealthCheck('always-bad', async () => ({ ok: false, says: 'down since 10:42' }));
  const ctx = { root, network: NETWORK_DEFAULTS };
  const warned = await runHealth({ svc: { check: 'versions' } }, 'launch', ctx);
  assert.equal(warned[0].name, 'svc');
  await assert.rejects(
    runHealth({ x: { url: 'http://127.0.0.1:9/', onFail: 'stop' } }, 'launch', ctx),
    /health check failed: x: http:\/\/127\.0\.0\.1:9\/ did not answer/,
  );
  assert.throws(
    () => checkSettings({ health: { a: { check: 'nope' } } }, 'here'),
    /"health.a.check" in here is network, browsers, versions or machines/,
  );
  assert.throws(() => checkSettings({ health: { a: { url: 'x', call: 'y' } } }, 'here'), /give one/);
  assert.deepEqual(checkSettings({ health: { network: 'off' } }, 'here'), { health: { network: 'off' } });
});

test('end checks read the run signal counts; the summary names the likely cause', async (t) => {
  const dir = tempDir(t, 'pb-health-');
  mkdirSync(join(dir, 't1'));
  writeFileSync(
    join(dir, 't1', 'signals.jsonl'),
    '{"sig":"account-not-found"}\n{"sig":"account-not-found"}\n',
  );
  assert.deepEqual(signalCounts(dir), { 'account-not-found': 2 });
  const ctx = { root: dir, network: NETWORK_DEFAULTS, launchDir: dir };
  const item = { check: 'versions', at: ['end' as const], ifSignals: { 'account-not-found': 3 } };
  assert.equal((await runHealth({ svc: item }, 'end', ctx)).length, 0);
  assert.equal(
    (await runHealth({ svc: { ...item, ifSignals: { 'account-not-found': 2 } } }, 'end', ctx)).length,
    1,
  );
  const line = runSummary({ failed: 38, passed: 2 }, [
    {
      name: 'account service',
      moment: 'end',
      level: 'warn',
      says: 'down',
      at: new Date(2026, 11, 6, 10, 42).toISOString(),
      ms: 1,
    },
  ]);
  assert.match(line, /^38 failures, 2 passed; likely cause: account service failed at 10:42 \(down\)/);
});

test('checks a test attaches run once per test, before its first step', async (t) => {
  const root = tempDir(t, 'pb-health-');
  const testObj = {};
  let n = 0;
  registerHealthCheck('count', async () => {
    n++;
    return { ok: true, says: 'fine' };
  });
  const health = { ...SETTINGS_DEFAULTS.health, mine: { check: 'versions' } };
  const ctx = { root, network: NETWORK_DEFAULTS };
  assert.equal((await healthBefore(testObj, health, SETTINGS_DEFAULTS.health, ctx)).length, 1);
  assert.equal((await healthBefore(testObj, health, SETTINGS_DEFAULTS.health, ctx)).length, 0);
  assert.equal(n, 0);
});
