import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { flow, LEDGER_DIR, ledgerQuery } from '../data/index.ts';
import { addSecret } from '../template/index.ts';
import { parseSentence } from './grammar.ts';
import { hintsFor } from './hints.ts';
import { recordIfFails } from './ledger.ts';
import { namesChecked, namesGiven } from './namecheck.ts';
import { interruptedLaunches, recoverInterrupted } from './runrecover.ts';

test('a failure is recorded once, where it happens, and stays the failure it is', async (t) => {
  const root = tempDir(t, 'pb-ledger-');
  const cwd = process.cwd();
  process.chdir(root);
  t.after(() => process.chdir(cwd));
  const boom = () => Promise.reject(new Error('boom'));
  await assert.rejects(
    recordIfFails('payments', () => recordIfFails('payments', boom, { flow: 'Pay' })),
    /^Error: boom$/,
  );
  assert.deepEqual(
    ledgerQuery({ key: 'payments' }).map((e) => e.text),
    ['Pay failed: boom'],
  );
  await assert.rejects(flow('Ship', { ledger: 'shipping' }, boom)(), /boom/);
  assert.equal(ledgerQuery({ key: 'shipping' })[0].text, 'Ship failed: boom');
  // What the ledger refuses takes nothing from the failure.
  addSecret('ZQ7x-Vault9');
  await assert.rejects(flow('Bill', { ledger: { key: 'bills', text: 'ZQ7x-Vault9' } }, boom)(), /boom/);
  await assert.rejects(recordIfFails('ZQ7x-Vault9', boom), /boom/);
  assert.equal(ledgerQuery({ key: 'bills' }).length, 0);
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
  // What no run held is closed with it: nothing of it was interrupted.
  writeFileSync(
    join(root, LEDGER_DIR, 'open', 'local.jsonl'),
    '{"id":"local/1","key":"k","text":"s","at":"2026-12-06T11:00:00Z"}\n',
  );
  assert.deepEqual(interruptedLaunches(results, 'now'), ['dead']);
  assert.deepEqual(await recoverInterrupted(results, root, 'now'), ['dead']);
  const l = JSON.parse(readFileSync(join(results, 'dead', 'launch.json'), 'utf8'));
  assert.equal(l.interrupted, true);
  assert.ok(l.endedAt);
  assert.match(readFileSync(join(root, LEDGER_DIR, 'runs', 'dead.jsonl'), 'utf8'), /"interrupted":true/);
  assert.deepEqual(interruptedLaunches(results, 'now'), []);
  assert.deepEqual(readdirSync(join(root, LEDGER_DIR, 'open')), []);
  assert.deepEqual(
    ledgerQuery({ key: 'k' }, root).map((e) => [e.text, e.interrupted]),
    [
      ['s', undefined],
      ['t', true],
    ],
  );
});

test('a line names the ledger, which only adds, and asks a name whether it was saved', () => {
  const act = (line: string) => {
    const [{ reading: _, ...a }] = parseSentence(line).actions;
    return a;
  };
  assert.deepEqual(act('save "down" to the ledger as "account service"'), {
    word: 'save',
    value: 'down',
    saveHow: {},
    saveTo: 'ledger',
    saveAs: 'account service',
  });
  assert.deepEqual(act('ensure "{{ledger: account service}}" was not saved in the last 1 hour'), {
    word: 'ensure',
    expect: 'saved',
    subject: '{{ledger: account service}}',
    tense: 'past',
    within: 3.6e6,
    not: true,
  });
  assert.deepEqual(act('ensure "{{a}}" and {{b}} are saved').chain, {
    by: 'and',
    items: ['{{a}}', '{{b}}'].map((subject) => ({ cond: { word: 'ensure', expect: 'saved', subject } })),
  });
  const refused: [line: string, why: RegExp][] = [
    ['save "x" to the ledger kept secret as "a"', /the ledger keeps no secret/],
    ['save "x" to the ledger kept single as "a"', /the ledger only adds entries/],
    ['save "x" to the ledger kept constant as "a"', /the ledger only adds entries/],
    ['save "x" to the ledger kept per writer as "a"', /the ledger only adds entries/],
    ['save "x" to the ledger keeping the last 3 as "a"', /the ledger only adds entries/],
    ['save "x" to the ledger as "order.status"', /is a path, and the ledger keeps whole entries/],
    ['save "x" to the run to the ledger as "a"', /a save goes to one place/],
    ['set {{ledger: a}} to "5"', /the ledger only adds entries, and none is changed or let go/],
    ['insert "5" into {{ledger: a}}', /the ledger only adds entries, and none is changed or let go/],
    ['forget {{ledger: a}}', /the ledger only adds entries, and none is changed or let go/],
    ...['"x"', '"Hi {{a}}"', 'it', '{{it}}', '"{{a}}" date', '"{{a[0]}}"', '"{{$count(a)}}"'].map(
      (x): [string, RegExp] => [`ensure ${x} is saved`, /`saved` is asked of a name/],
    ),
    ...['env: HOME', 'data: users', 'file: a.yaml'].map((x): [string, RegExp] => [
      `ensure "{{${x}}}" is saved`,
      /`saved` is asked of a name/,
    ]),
    ['ensure the "Name" Textbox is saved', /`saved` has no meaning for a Textbox/],
  ];
  for (const [line, why] of refused) assert.throws(() => parseSentence(line), why, line);
});

test('a name in the ledger is none of the test, to a hint and to the check of names', () => {
  const save = 'save "down" to the ledger as "service"';
  assert.deepEqual(namesGiven(parseSentence(save).actions).saves, []);
  assert.deepEqual(hintsFor([save]), []);
  assert.deepEqual(hintsFor([save, 'ensure "{{ledger: service}}" is "down"']), []);
  // Asked whether it is saved, a name nothing gives is no slip.
  const asks = 'ensure "{{token}}" is not saved';
  assert.deepEqual(namesChecked(asks, parseSentence(asks).actions), ['token']);
  assert.deepEqual(hintsFor(['save "1" as "one"', 'ensure "{{one}}" is "1"', asks]), []);
  const reads = ['save "1" as "one"', 'ensure "{{one}}" is "1"', save, 'log "{{service}}"'];
  assert.match(hintsFor(reads)[0]?.message ?? '', /\{\{service\}\} is not saved before this step/);
});
