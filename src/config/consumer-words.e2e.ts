// The demo consumer project's tests of every word: a kind of thing, a state, a comparison, a value, an
// ending and a trigger each, in tests/playblocks-self-tests/every-word. They are a file apart from
// consumer.e2e.ts because the two together would pass the per-file time limit.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { failureReport, freePort, freshProject, logTimings, readTree } from '../../scripts/testkit.ts';
import { runTests } from './index.ts';

const DEMO = join(import.meta.dirname, '..', '..', 'examples', 'consumer');

test('the demo consumer project uses every word, and each does what it says or is expected to fail', async (t) => {
  const dir = freshProject(t, readTree(DEMO));
  const port = String(await freePort());
  const t0 = Date.now();
  const s = await runTests(
    dir,
    { files: ['tests/playblocks-self-tests/every-word'] },
    { ...process.env, PLAYBLOCKS_DEMO_PORT: port },
  ).catch((e) => {
    // Show each failed test's errors from its run record. A test marked as expected to fail that passes
    // is a failure too: what it waited for is done, so its mark goes.
    const res = join(dir, 'playblocks-results');
    for (const l of readdirSync(res).filter((x) => !x.startsWith('.')))
      for (const d of readdirSync(join(res, l))) {
        try {
          const r = JSON.parse(readFileSync(join(res, l, d, 'record.json'), 'utf8'));
          if (!r.ok) console.log(failureReport(r, join(res, l, d)));
        } catch {}
      }
    throw e;
  });
  logTimings('consumer: every word', t0, s.report, 90);
  assert.equal(s.failed, 0);
  assert.ok(s.passed >= 90, `passed ${s.passed}`);
});
