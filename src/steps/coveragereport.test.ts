// The coverage report: the scrubber, the refusing check, and report.coverage over a
// catalog map, with nothing of the app's own words, text or addresses left in it.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { resetCatalog } from '../data/index.ts';
import { refusals, Scrubber } from './coveragereport.ts';
import { profileMapOp, reportCoverageOp } from './ops.ts';
import { ensureProfile } from './profiles.ts';

test('the scrubber keeps PlayBlocks words and platform prefixes, replaces the rest', () => {
  const s = new Scrubber();
  assert.equal(s.text('css=.acmeClaimGrid button.pzSave'), 'css=.w1w2Grid button.pzSave');
  assert.equal(s.text('acme-row 1234567'), 'w1-row N');
  assert.deepEqual(s.value({ query: 'css=[data-claim]' }), { query: 'css=[data-w2]' });
});

test('the refusing check names URLs, hosts, e-mails, long numbers, denied names and page words', () => {
  const r = refusals(
    'see https://x.example and a@b.co, 10.0.0.1, host.corp, 123456, Acme Corp, ledger',
    ['Acme Corp'],
    new Set(['ledger']),
  );
  for (const what of [
    'a URL',
    'an e-mail',
    'an IP address',
    'a host name',
    'more than four digits',
    'deny list',
    'page text',
  ])
    assert.ok(
      r.some((x) => x.includes(what)),
      `${what}: ${r.join(' | ')}`,
    );
  assert.deepEqual(refusals('type: button, result: default worked', [], new Set()), []);
});

test('report.coverage: from the catalog map to two files, scrubbed; refused while it holds a denied name', async (t) => {
  assert.equal(reportCoverageOp.name, 'report.coverage');
  const cwd = tempDir(t, 'pb-cov-');
  const ctx = { cwd } as never;
  t.after(() => {
    ensureProfile('', cwd);
    resetCatalog();
  });
  writeFileSync(
    join(cwd, 'a.json'),
    JSON.stringify({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html:
        '<button data-pb-box="0,0,50,20">Submit claim</button><div role="button" class="acmeAct" data-pb-box="0,30,50,20">Approve</div>' +
        '<div class="ledgerLine" data-pb-box="0,60,90,10">Policy 1</div><div class="ledgerLine" data-pb-box="0,80,90,10">Policy 2</div><div class="ledgerLine" data-pb-box="0,100,90,10">Policy 3</div>',
    }),
  );
  mkdirSync(join(cwd, 'profiles', 'Claims'), { recursive: true });
  writeFileSync(join(cwd, 'profiles', 'Claims', 'profile.ts'), 'export default profile({});\n');
  writeFileSync(
    join(cwd, 'profiles', 'Claims', 'types.selectors.yaml'),
    'categories:\n  Button: css=.acmeAct\n',
  );
  await profileMapOp.run({ app: 'Claims', files: ['a.json'] }, ctx);
  const r = (await reportCoverageOp.run({}, ctx)) as { files: string[]; removed: string[] };
  assert.deepEqual(r.files, ['coverage-report/coverage-report.yaml', 'coverage-report/notes.md']);
  const text = readFileSync(join(cwd, r.files[0]), 'utf8');
  assert.match(text, /^# PlayBlocks coverage report/);
  assert.match(text, /type: button\n\s+result: needed override/);
  // Nothing of the app's own: its class words, its page text.
  for (const w of ['acme', 'ledger', 'Policy', 'Submit claim', 'Approve', 'Claims'])
    assert.ok(!text.includes(w), w);
  assert.match(text, /query: css=\.w\d+w\d+\n/);
  // Words are scrubbed; what the scrubber cannot take out (an address in a definition) stops it.
  writeFileSync(
    join(cwd, 'profiles', 'Claims', 'types.selectors.yaml'),
    'categories:\n  Button: css=[data-host="10.20.30.40"]\n',
  );
  await assert.rejects(
    async () => reportCoverageOp.run({ out: 'second' }, ctx),
    /was not written: it still holds/,
  );
  assert.ok(!existsSync(join(cwd, 'second')));
});
