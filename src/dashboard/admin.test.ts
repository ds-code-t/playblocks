import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  applyToData,
  checkRequest,
  deletionPrUrl,
  pruneLedger,
  RETENTION_DEFAULTS,
  readRequests,
  readRetention,
  writeRequest,
} from './admin.ts';
import { repoIsPublic } from './publish.ts';

test('retention per store, from the file on main; requests apply to the published data', (t) => {
  const root = tempDir(t, 'pb-admin-');
  assert.deepEqual(readRetention(root), RETENTION_DEFAULTS);
  mkdirSync(join(root, 'pb_settings'));
  writeFileSync(join(root, 'pb_settings', 'retention.json'), '{"ledger":{"days":7}}');
  assert.equal(readRetention(root).ledger.days, 7);
  assert.equal(readRetention(root).dashboard.days, 3);
  writeFileSync(join(root, 'pb_settings', 'retention.json'), '{"other":{}}');
  assert.throws(() => readRetention(root), /unknown store/);
  // A request, written into the project to go through a pull request.
  const f = writeRequest(root, { launches: ['L1'], entries: ['L2/1'], reason: 'test data' });
  assert.ok(existsSync(f));
  assert.deepEqual(readRequests(root).launches, ['L1']);
  assert.throws(() => checkRequest({ launches: ['../x y'] }, 'here'), /list of ids/);
  assert.match(
    deletionPrUrl('o/r', { launches: ['L1'] }),
    /^https:\/\/github\.com\/o\/r\/new\/main\?filename=pb_settings%2Fdeletions%2F/,
  );
  // The published data: records and ledger files.
  const data = join(root, 'data');
  mkdirSync(join(data, 'records', 'L1'), { recursive: true });
  mkdirSync(join(data, 'records', 'L2'), { recursive: true });
  mkdirSync(join(data, 'ledger'), { recursive: true });
  const now = new Date().toISOString();
  writeFileSync(
    join(data, 'ledger', 'L2.jsonl'),
    `${JSON.stringify({ id: 'L2/1', key: 'k', text: 'a', at: now })}\n${JSON.stringify({ id: 'L2/2', key: 'k', text: 'b', at: now })}\n`,
  );
  writeFileSync(
    join(data, 'ledger', 'L0.jsonl'),
    `${JSON.stringify({ id: 'L0/1', key: 'k', text: 'old', at: '2020-01-01T00:00:00Z' })}\n`,
  );
  const r = applyToData(data, readRequests(root), RETENTION_DEFAULTS);
  assert.deepEqual(r, { launches: 1, entries: 2 });
  assert.ok(!existsSync(join(data, 'records', 'L1')));
  assert.ok(existsSync(join(data, 'records', 'L2')));
  assert.match(readFileSync(join(data, 'ledger', 'L2.jsonl'), 'utf8'), /L2\/2/);
  assert.equal(pruneLedger(join(data, 'ledger'), { size: 1 }), 1);
});

test('a public repository is said plainly before publishing to it', async () => {
  const fake = (body: unknown, status = 200) =>
    (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  assert.equal(await repoIsPublic('o/r', undefined, fake({ private: false })), true);
  assert.equal(await repoIsPublic('o/r', 'tok', fake({ private: true })), false);
  assert.equal(await repoIsPublic('o/r', undefined, fake({}, 404)), undefined);
});

test('admin.request, admin.apply and admin.retention through the operations', async (t) => {
  const root = tempDir(t, 'pb-admin-');
  const { adminApplyOp, adminRequestOp, adminRetentionOp } = await import('./ops.ts');
  assert.equal(adminApplyOp.name, 'admin.apply');
  // admin.apply on a folder target: nothing requested, nothing changed.
  const target = join(root, 'published');
  mkdirSync(join(target, 'records'), { recursive: true });
  assert.equal(
    (
      (await adminApplyOp.run({ to: `folder:${target}`, dryRun: true }, { cwd: root } as never)) as {
        dryRun: boolean;
      }
    ).dryRun,
    true,
  );
  const ctx = { cwd: root } as never;
  const r = (await adminRequestOp.run({ launches: 'L1,L2', reason: 'old', repo: 'o/r' }, ctx)) as {
    file: string;
    pullRequest: string;
  };
  assert.match(r.file, /pb_settings[\\/]deletions[\\/]/);
  assert.match(r.pullRequest, /github\.com\/o\/r\/new\/main/);
  assert.deepEqual(readRequests(root).launches, ['L1', 'L2']);
  assert.equal(adminRetentionOp.name, 'admin.retention');
  assert.equal(((await adminRetentionOp.run({}, ctx)) as { ledger: { days: number } }).ledger.days, 90);
});
