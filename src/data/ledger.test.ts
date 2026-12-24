import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { setTimeout as later } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { tempDir } from '../../scripts/testkit.ts';
import { useTextMask } from '../registry/index.ts';
import {
  addToLedger,
  closeLedgerFile,
  data,
  flow,
  gather,
  LEDGER_DIR,
  ledgerFiles,
  ledgerQuery,
  mapNamed,
  onSave,
  saveToLedger,
  saveToRun,
  step,
  ValueMap,
  whenSaved,
  withScope,
} from './index.ts';

afterEach(() => useTextMask((text) => text));

/** A folder that is the project while a test runs, with the launch the test says. */
function project(t: { after(fn: () => void): void }, launch = 'L1'): string {
  const root = tempDir(t, 'pb-ledger-');
  const cwd = process.cwd();
  const { PLAYBLOCKS_LAUNCH_ID: was, PLAYBLOCKS_RESULTS_DIR: results } = process.env;
  const back = (name: string, v: string | undefined) =>
    v === undefined ? delete process.env[name] : (process.env[name] = v);
  process.chdir(root);
  process.env.PLAYBLOCKS_LAUNCH_ID = launch;
  process.env.PLAYBLOCKS_RESULTS_DIR = join(root, 'results');
  t.after(() => {
    process.chdir(cwd);
    back('PLAYBLOCKS_LAUNCH_ID', was);
    back('PLAYBLOCKS_RESULTS_DIR', results);
  });
  return root;
}

test('the ledger: text entries with who, where and when; asked by name and time', (t) => {
  const root = project(t);
  const e = addToLedger('account service', 'down: 503', { test: 'pays', flow: 'checkout/pay' });
  assert.equal(e.launch, 'L1');
  assert.ok(e.initiator.host && e.initiator.user && e.machine.name);
  assert.equal(e.machine.remote, false);
  // Written as it happens (crash-safe), then one file per run at its end.
  assert.ok(existsSync(join(root, LEDGER_DIR, 'open', 'L1.jsonl')));
  assert.equal(ledgerQuery({ key: 'account service', since: '1h' }).length, 1);
  assert.equal(ledgerQuery({ key: 'account service', since: '1h' }, root, Date.now() + 2 * 3.6e6).length, 0);
  assert.equal(ledgerQuery({ text: '503' }).length, 1);
  closeLedgerFile(root, 'L1');
  assert.ok(existsSync(join(root, LEDGER_DIR, 'runs', 'L1.jsonl')));
  assert.equal(ledgerQuery().length, 1);
  // How long ago, or when, is read as a step reads an amount of time and a date.
  for (const since of ['90 minutes', '1h30m', '2 days', '1w'])
    assert.equal(ledgerQuery({ since }).length, 1, since);
  assert.equal(ledgerQuery({ since: '30 minutes' }, root, Date.now() + 1.9e6).length, 0);
  assert.equal(ledgerQuery({ since: '2020-01-01' }).length, 1);
  assert.equal(ledgerQuery({ since: '2999-01-01T10:00Z' }).length, 0);
  assert.throws(() => ledgerQuery({ since: '12/10/2026' }), /it could be 2026-12-10 or 2026-10-12/);
  assert.throws(() => ledgerQuery({ since: '2026-02-30' }), /no calendar has month 2, day 30/);
  assert.throws(() => ledgerQuery({ since: 'lately' }), /since: "lately" cannot be read as date/);
  assert.throws(() => addToLedger('', 'x'), /needs a name/);
});

test('a save to the ledger adds an entry, which a later run reads by its name', async (t) => {
  const root = project(t);
  const told: [string, unknown, string][] = [];
  onSave((s) => {
    if (s.map.kind === 'ledger') told.push([s.key, s.value, s.map.kind]);
  });
  await withScope('test', 'pays', async () => {
    data.ledger.set('account service', 'down');
    await step(
      'pay',
      async () => {
        await flow('Charge', async () => data.ledger.set('account service', 'up again'))();
      },
      { name: 'pay' },
    );
    // No other look-up reads it, and a step's own map holds none of it.
    assert.equal(data.get('account service'), undefined);
    assert.equal(data.has('account service'), false);
    assert.equal(mapNamed('pay')?.has('account service'), false);
    assert.deepEqual(Object.keys(data.all()), ['pay']);
    const leaves = new ValueMap('step');
    gather({ own: [leaves] }, () => {
      data.ledger.set('own', 'x');
      data.set('mine', 'y');
    });
    assert.deepEqual(leaves.names(), ['mine']);
  });
  assert.deepEqual(told, [
    ['account service', 'down', 'ledger'],
    ['account service', 'up again', 'ledger'],
    ['own', 'x', 'ledger'],
  ]);
  assert.equal(data.ledger.get('account service'), 'up again');
  assert.equal(data.ledger.get('account service[0]'), 'down');
  assert.equal(data.ledger.get('account service[2]'), undefined);
  assert.equal(data.ledger.get('nothing'), undefined);
  assert.equal(ledgerQuery({ key: 'account service' })[0].flow, 'Charge');
  // A run on another machine: what publishing brought back.
  closeLedgerFile(root, 'L1');
  const at = new Date(Date.now() - 3 * 3.6e6).toISOString();
  const shared = join(root, LEDGER_DIR, 'shared');
  mkdirSync(shared, { recursive: true });
  writeFileSync(
    join(shared, 'L0.jsonl'),
    `${JSON.stringify({ id: 'L0/1', key: 'account service', text: 'slow', at })}\n`,
  );
  assert.equal(data.ledger.get('account service[0]'), 'slow');
  assert.equal(data.ledger.get('account service'), 'up again');
  assert.equal(whenSaved('account service', { ledger: true })?.holds?.value, 'up again');
});

test('what no run holds is there after any run, on every machine', async (t) => {
  const root = project(t);
  delete process.env.PLAYBLOCKS_LAUNCH_ID;
  const runs = join(root, LEDGER_DIR, 'runs');
  const texts = () => ledgerQuery({ key: 'sess' }).map((e) => e.text);
  // A session that goes on while runs come: each closes what was saved until then, as a file of its own.
  for (const text of ['1', '2', '3']) {
    await later(2);
    data.ledger.set('sess', text);
    assert.deepEqual(texts()[0], text);
    assert.ok(closeLedgerFile(root));
  }
  assert.equal(closeLedgerFile(root), undefined);
  assert.deepEqual(texts(), ['3', '2', '1']);
  assert.equal(readdirSync(runs).length, 3);
  // Publishing copies files by their names: another machine's session, in a process of this one's number.
  const there = tempDir(t, 'pb-ledger-');
  const code = `Object.defineProperty(process, 'pid', { value: ${process.pid} });
    const { data, closeLedgerFile } = await import(${JSON.stringify(pathToFileURL(join(import.meta.dirname, 'index.ts')).href)});
    for (let n = 0; n < 60; n++) data.ledger.set('far', n);
    closeLedgerFile(process.cwd());`;
  const far = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: there,
    encoding: 'utf8',
  });
  assert.equal(far.status, 0, far.stderr);
  cpSync(join(there, LEDGER_DIR, 'runs'), join(root, LEDGER_DIR, 'shared'), { recursive: true });
  for (const f of readdirSync(join(root, LEDGER_DIR, 'shared'))) assert.ok(!existsSync(join(runs, f)), f);
  assert.deepEqual(texts(), ['3', '2', '1']);
  assert.equal(ledgerQuery({ key: 'far' }).length, 60);
});

test('a file that is closed is never written over', async (t) => {
  const root = project(t);
  for (const text of ['1', '2']) {
    await later(2);
    addToLedger('late', text);
    assert.ok(closeLedgerFile(root, 'L1'));
  }
  assert.deepEqual(
    ledgerQuery({ key: 'late' }).map((e) => e.text),
    ['2', '1'],
  );
  // A secret that is told late is masked in every file of the run, and in no other's.
  addToLedger('late', '3');
  process.env.PLAYBLOCKS_LAUNCH_ID = 'L11';
  addToLedger('late', '4');
  assert.equal(ledgerFiles('L1', root).length, 3);
  assert.ok(ledgerFiles('L1', root).every((f) => !f.includes('L11')));
});

test('the ledger keeps what a value says, whole, and never a part of one', (t) => {
  project(t);
  // A list is an entry for each item, as in every map; one kept whole is one entry.
  saveToLedger('rows', ['a', 5, { id: 7 }]);
  assert.deepEqual(
    ledgerQuery({ key: 'rows' }).map((e) => e.text),
    ['{"id":7}', '5', 'a'],
  );
  saveToLedger('rows', ['a', 'b'], { oneEntry: true });
  assert.equal(data.ledger.get('rows'), '["a","b"]');
  // The rules of a save hold for that save alone.
  saveToLedger('names', ['Ada', ' ', 'Bo'], { mark: { ignore: ['non-blank'] } });
  assert.equal(ledgerQuery({ key: 'names' }).length, 2);
  saveToLedger('names', ' ');
  assert.equal(ledgerQuery({ key: 'names' }).length, 3);
  assert.throws(
    () => saveToLedger('names', '', { mark: { rules: ['non-blank'] } }),
    /takes non-blank values only/,
  );
  for (const path of ['order.status', 'rows[0]'])
    assert.throws(() => data.ledger.set(path, 'x'), /is a path, and the ledger keeps whole entries/);
  data.ledger.set('`api.example`', 'x');
  assert.equal(data.ledger.get('`api.example`'), 'x');
  // Nothing is no text, and of several with one that is nothing none is added.
  for (const v of [null, undefined, ['c', null]])
    assert.throws(() => saveToLedger('rows', v), /this one is nothing/);
  assert.equal(ledgerQuery({ key: 'rows' }).length, 4);
});

test('the ledger holds no secret, and a long entry says it was cut', (t) => {
  const root = project(t);
  const card = 'ZQ7x-Vault9';
  useTextMask((text) => text.replaceAll(card, '******'));
  addToLedger(`card ${card}`, `declined for ${card}`, { test: `pays ${card}`, flow: `pay/${card}` });
  data.ledger.set(`card ${card}`, { [card]: `again ${card}` });
  assert.equal(data.ledger.get(`card ${card}`), '{"******":"again ******"}');
  // The secret stands where the cut falls: masked first, so no part of it is left.
  data.ledger.set('long', `${'x'.repeat(1996)}${card}${'y'.repeat(100)}`);
  assert.equal(data.ledger.get('long'), `${'x'.repeat(1996)}****… (cut: 2,000 of 2,102 characters)`);
  // A value that is one, or more of them, and a name that is.
  for (const v of [card, ` ${card} `, `${card} ${card}`, ['fine', card]])
    assert.throws(() => saveToLedger('pin', v), /keeps no secret, and this value is one/);
  assert.throws(() => addToLedger(card, 'x'), /the name of a ledger entry is a secret/);
  assert.equal(ledgerQuery({ key: 'pin' }).length, 0);
  const dir = join(root, LEDGER_DIR);
  for (const f of (readdirSync(dir, { recursive: true }) as string[]).filter((x) => /\.jsonl?$/.test(x)))
    assert.ok(!readFileSync(join(dir, f), 'utf8').includes('ZQ7'), f);
  // Asked with the secret itself, it is found: what is asked is masked as what was written.
  assert.equal(ledgerQuery({ key: `card ${card}`, text: `for ${card}` }).length, 1);
});

test('when a name was saved last, in every map', async (t) => {
  project(t);
  const saved = (path: string, o?: Parameters<typeof whenSaved>[1]) => {
    const w = whenSaved(path, o);
    return w && [w.holds?.value, w.part ?? false, Date.now() - Date.parse(w.at) < 5000];
  };
  saveToRun('token', 'T-1');
  await withScope('test', 'when', async () => {
    data.set('empty', '');
    data.set('order', { status: 'open' });
    await step('make', async () => data.set('total', 5), { name: 'checkout' });
    assert.deepEqual(saved('empty'), ['', false, true]);
    assert.deepEqual(saved('token'), ['T-1', false, true]);
    assert.deepEqual(saved('token', { layers: ['run'] }), ['T-1', false, true]);
    assert.equal(saved('token', { layers: ['test'] }), undefined);
    assert.equal(saved('empty', { layers: ['run'] }), undefined);
    assert.equal(saved('empty', { ledger: true }), undefined);
    assert.deepEqual(saved('checkout.total'), [5, false, true]);
    assert.equal(saved('checkout.nothing'), undefined);
    assert.equal(whenSaved('checkout')?.holds?.value, mapNamed('checkout'));
    // A part of a value has no time of its own.
    assert.deepEqual(saved('order.status'), ['open', true, true]);
    assert.equal(saved('order.nothing'), undefined);
    assert.equal(saved('nothing'), undefined);
    // One let go is saved no more, and was: here, in the run's map, and as another worker reads that.
    data.forget('empty');
    data.forget('token');
    assert.deepEqual(saved('empty'), [undefined, false, true]);
    assert.deepEqual(saved('token'), [undefined, false, true]);
    data.set('empty', 'again');
    assert.deepEqual(saved('empty'), ['again', false, true]);
    // What a step gives by a definition is saved by nobody.
    await step('given', async () => assert.equal(saved('order'), undefined), { defines: { order: () => 1 } });
  });
});
