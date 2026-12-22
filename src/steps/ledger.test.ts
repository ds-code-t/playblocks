import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { addSecret } from '../template/index.ts';
import {
  closeLedgerFile,
  LEDGER_DIR,
  ledgerKeys,
  ledgerQuery,
  ledgerWrite,
  recordIfFails,
} from './ledger.ts';
import { interruptedLaunches, recoverInterrupted } from './runrecover.ts';

test('the ledger: text entries with who, where and when; keys shared; asked by key and time', async (t) => {
  const root = tempDir(t, 'pb-ledger-');
  const was = process.env.PLAYBLOCKS_LAUNCH_ID;
  process.env.PLAYBLOCKS_LAUNCH_ID = 'L1';
  t.after(() => {
    if (was === undefined) delete process.env.PLAYBLOCKS_LAUNCH_ID;
    else process.env.PLAYBLOCKS_LAUNCH_ID = was;
  });
  const e = ledgerWrite('account service', 'down: 503', { root, test: 'pays', flow: 'checkout/pay' });
  assert.equal(e.launch, 'L1');
  assert.ok(e.initiator.host && e.initiator.user && e.machine.name);
  assert.equal(e.machine.remote, false);
  assert.deepEqual(ledgerKeys(root), ['account service']);
  // Written as it happens (crash-safe), then one file per run at its end.
  assert.ok(existsSync(join(root, LEDGER_DIR, 'open', 'L1.jsonl')));
  assert.equal(ledgerQuery({ key: 'account service', since: '1h' }, root).length, 1);
  assert.equal(ledgerQuery({ key: 'account service', since: '1h' }, root, Date.now() + 2 * 3.6e6).length, 0);
  assert.equal(ledgerQuery({ text: '503' }, root).length, 1);
  closeLedgerFile(root, 'L1');
  assert.ok(existsSync(join(root, LEDGER_DIR, 'runs', 'L1.jsonl')));
  assert.equal(ledgerQuery({}, root).length, 1);
  // How long ago, or when, is read as a step reads an amount of time and a date.
  for (const since of ['90 minutes', '1h30m', '2 days', '1w'])
    assert.equal(ledgerQuery({ since }, root).length, 1, since);
  assert.equal(ledgerQuery({ since: '30 minutes' }, root, Date.now() + 1.9e6).length, 0);
  assert.equal(ledgerQuery({ since: '2020-01-01' }, root).length, 1);
  assert.equal(ledgerQuery({ since: '2999-01-01T10:00Z' }, root).length, 0);
  assert.throws(() => ledgerQuery({ since: '12/10/2026' }, root), /it could be 2026-12-10 or 2026-10-12/);
  assert.throws(() => ledgerQuery({ since: '2026-02-30' }, root), /no calendar has month 2, day 30/);
  assert.throws(() => ledgerQuery({ since: 'lately' }, root), /since: "lately" cannot be read as date/);
  // Recorded once where it fails, not again at each level it passes through.
  await assert.rejects(
    recordIfFails(
      'payments',
      () => recordIfFails('payments', async () => Promise.reject(new Error('boom')), { root } as never),
      { root } as never,
    ),
  );
  assert.throws(() => ledgerWrite('', 'x', { root }));
});

test('the ledger holds no secret, and a long entry says it was cut', (t) => {
  const root = tempDir(t, 'pb-ledger-');
  const card = 'ZQ7x-Vault9';
  addSecret(card);
  ledgerWrite(`card ${card}`, `declined for ${card}`, { root, test: `pays ${card}`, flow: `pay/${card}` });
  // The secret stands where the cut falls: masked first, so no part of it is left.
  const long = ledgerWrite('long', `${'x'.repeat(1996)}${card}${'y'.repeat(100)}`, { root });
  assert.equal(long.text, `${'x'.repeat(1996)}****… (cut: 2,000 of 2,102 characters)`);
  const dir = join(root, LEDGER_DIR);
  for (const f of (readdirSync(dir, { recursive: true }) as string[]).filter((x) => /\.jsonl?$/.test(x)))
    assert.ok(!readFileSync(join(dir, f), 'utf8').includes('ZQ7'), f);
  // Asked with the secret itself, it is found: what is asked is masked as what was written.
  assert.equal(ledgerQuery({ key: `card ${card}`, text: `for ${card}` }, root).length, 1);
});

test('crash-safe: a run that died is found by the next run on this machine and marked interrupted', async (t) => {
  const root = tempDir(t, 'pb-ledger-');
  const results = join(root, 'playblocks-results');
  mkdirSync(join(results, 'dead'), { recursive: true });
  writeFileSync(
    join(results, 'dead', 'launch.json'),
    JSON.stringify({ id: 'dead', startedAt: new Date().toISOString(), pid: 999999999 }),
  );
  mkdirSync(join(results, 'live'), { recursive: true });
  writeFileSync(join(results, 'live', 'launch.json'), JSON.stringify({ id: 'live', pid: process.pid }));
  mkdirSync(join(root, LEDGER_DIR, 'open'), { recursive: true });
  writeFileSync(
    join(root, LEDGER_DIR, 'open', 'dead.jsonl'),
    '{"id":"dead/1","key":"k","text":"t","at":"2026-12-06T10:00:00Z"}\n',
  );
  assert.deepEqual(interruptedLaunches(results, 'now'), ['dead']);
  assert.deepEqual(await recoverInterrupted(results, root, 'now'), ['dead']);
  const l = JSON.parse(readFileSync(join(results, 'dead', 'launch.json'), 'utf8'));
  assert.equal(l.interrupted, true);
  assert.ok(l.endedAt);
  assert.match(readFileSync(join(root, LEDGER_DIR, 'runs', 'dead.jsonl'), 'utf8'), /"interrupted":true/);
  assert.deepEqual(interruptedLaunches(results, 'now'), []);
});
