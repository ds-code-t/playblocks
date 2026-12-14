// The run as a whole (Dan, voice, 2026-12-06 12:29 to 13:06, locked; batch 2): the launch name on
// everything, health checks at start, launch and end with the run summary, the ledger written by
// a step and by a failing flow, asked by a later run, and a dead run closed by the next one.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const MASTER = (port: number, stop: boolean) => `import { master } from 'playblocks';
export default master({
  launchName: 'Nightly checkout',
  health: {
    'account service': { url: 'http://127.0.0.1:${port}/health', onFail: '${stop ? 'stop' : 'warn'}', about: 'The account service answers' },
    'after the run': { check: 'versions', at: ['end'] },
  },
});
`;

// The ledger's step wordings (record … in the ledger, the ledger has …) have no grammar template
// yet (tech debt, docs/plan.md); the tests use the public calls.
const SPEC = `import { flow, ledger, recordInLedger, test } from 'playblocks';
const pay = flow('Pay', { ledger: 'payments' }, async () => { throw new Error('card declined'); });
test('writes and reads the ledger', async ({ page }) => {
  await page.setContent('<p>hi</p>');
  recordInLedger('account service', 'service down: 503');
  if (!ledger({ key: 'account service', since: '1h' }).length) throw new Error('not in the ledger');
});
test('a failing flow records once', async () => {
  await pay({});
});
`;

const SPEC2 = `import { ledger, test } from 'playblocks';
test('a later run reads what the first wrote', async () => {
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
    'pb_settings/master.ts': MASTER(port, false),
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
  assert.deepEqual(lines.map((l) => l.key).sort(), ['account service', 'payments']);
  assert.match(lines.find((l) => l.key === 'payments').text, /Pay failed: card declined/);
  assert.equal(lines[0].launchName, 'Nightly checkout');
  assert.equal(JSON.parse(readFileSync(join(dead, 'launch.json'), 'utf8')).interrupted, true);
  // A later run asks the ledger; a stopping health check stops a run before any test.
  writeFileSync(join(dir, 'ledger.spec.ts'), SPEC2);
  up = true;
  await runTests(dir, {});
  up = false;
  writeFileSync(join(dir, 'pb_settings/master.ts'), MASTER(port, true));
  await assert.rejects(runTests(dir, {}), /health check failed: account service/);
});
