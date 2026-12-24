// The run as a whole: the launch name on
// everything, health checks at start, launch and end with the run summary, the ledger written by
// a step and by a failing flow, asked by a later run, and a dead run closed by the next one.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const MASTER = (port: number, stop: boolean) => `import { profile } from 'playblocks';
export default profile({
  launchName: 'Nightly checkout',
  health: {
    'account service': { url: 'http://127.0.0.1:${port}/health', onFail: '${stop ? 'stop' : 'warn'}', about: 'The account service answers' },
    'after the run': { check: 'versions', at: ['end'] },
  },
});
`;

// The ledger is written by a save, in a line and in code, and by a flow's option.
const SPEC = `import { data, flow, ledger, pb, test } from 'playblocks';
const CARD = ['4111', 'Q9z7'].join('-');
const pay = flow('Pay', { ledger: 'payments' }, async () => {
  await pb('save "' + CARD + '" kept secret as "card"');
  throw new Error('card declined ' + data.get('card'));
});
test('writes and reads the ledger', async ({ page }) => {
  await page.setContent('<p>hi</p>');
  await pb('save "' + CARD + '" kept secret as "card"');
  await pb('save "service down: 503 for {{card}}" to the ledger as "account service"');
  data.ledger.set('from code', { card: CARD, ok: false });
  if (!ledger({ key: 'account service', since: '1h' }).length) throw new Error('not in the ledger');
});
test('a failing flow records once', async () => {
  await pay({});
});
`;

const SPEC2 = `import { ledger, pb, test } from 'playblocks';
test('a later run reads what the first wrote', async () => {
  await pb('ensure "{{ledger: payments}}" was saved in the last 1 hour');
  await pb('ensure "{{ledger: payments}}" contains "Pay failed: card declined"');
  await pb('ensure "{{ledger: nothing like this}}" is not saved');
  if (!ledger({ key: 'payments', since: '1h' }).length) throw new Error('payments not in the ledger');
  if (ledger({ key: 'nothing like this', since: '1h' }).length) throw new Error('unexpected entry');
});
`;

test('launch names, health checks with the run summary, the ledger and crash-safe runs', async (t) => {
  let up = true;
  const server = createServer((_q, r) => r.writeHead(up ? 200 : 503).end());
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const port = (server.address() as { port: number }).port;
  up = false;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'profiles/default/profile.ts': MASTER(port, false),
    'ledger.spec.ts': SPEC,
  });
  // A run that died earlier on this machine: the next run closes it, marked interrupted.
  const dead = join(dir, 'playblocks-results', 'dead-run');
  mkdirSync(dead, { recursive: true });
  writeFileSync(
    join(dead, 'launch.json'),
    JSON.stringify({ v: 1, id: 'dead-run', startedAt: new Date().toISOString(), pid: 999999999 }),
  );
  await assert.rejects(runTests(dir, {}));
  const results = join(dir, 'playblocks-results');
  const id = readdirSync(results).find(
    (x) => x !== 'dead-run' && existsSync(join(results, x, 'launch.json')),
  )!;
  const launch = JSON.parse(readFileSync(join(results, id, 'launch.json'), 'utf8'));
  assert.equal(launch.name, 'Nightly checkout');
  assert.ok(launch.initiator.host && launch.initiator.user);
  const health = launch.health as { name: string; moment: string; level: string }[];
  assert.deepEqual(
    health.filter((h) => h.name === 'account service').map((h) => [h.moment, h.level]),
    [['launch', 'warn']],
  );
  assert.ok(health.some((h) => h.name === 'after the run' && h.moment === 'end'));
  assert.ok(health.some((h) => h.name === 'versions' && h.moment === 'start'));
  assert.match(launch.summary, /^1 failure, 1 passed; likely cause: account service failed at \d\d:\d\d/);
  const rec = readdirSync(join(results, id))
    .map((d) => join(results, id, d, 'record.json'))
    .filter(existsSync)
    .map((f) => JSON.parse(readFileSync(f, 'utf8')));
  assert.ok(rec.every((r) => r.launchName === 'Nightly checkout' && r.machine?.name));
  // The ledger: one file for the run, the flow's failure recorded once.
  const runFile = join(dir, '.playblocks', 'ledger', 'runs', `${id}.jsonl`);
  const lines = readFileSync(runFile, 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => l.key).sort(), ['account service', 'from code', 'payments']);
  assert.equal(lines.find((l) => l.key === 'account service').test, 'writes and reads the ledger');
  const failure = lines.find((l) => l.key === 'payments');
  assert.deepEqual([failure.test, failure.flow], ['a failing flow records once', 'Pay']);
  assert.equal(lines.find((l) => l.key === 'from code').text, '{"card":"******","ok":false}');
  // What a test keeps secret is masked in it, so publishing (a copy of this file) shares none.
  assert.equal(lines.find((l) => l.key === 'payments').text, 'Pay failed: card declined ******');
  assert.equal(lines.find((l) => l.key === 'account service').text, 'service down: 503 for ******');
  assert.equal(lines[0].launchName, 'Nightly checkout');
  assert.equal(JSON.parse(readFileSync(join(dead, 'launch.json'), 'utf8')).interrupted, true);
  // A later run asks the ledger; a stopping health check stops a run before any test.
  writeFileSync(join(dir, 'ledger.spec.ts'), SPEC2);
  up = true;
  await runTests(dir, {});
  up = false;
  writeFileSync(join(dir, 'profiles/default/profile.ts'), MASTER(port, true));
  await assert.rejects(runTests(dir, {}), /health check failed: account service/);
});
