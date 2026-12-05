// The composite corpus may only get better: per case, no fewer right answers and no more wrong
// ones than docs/regression/composite-baseline.json. After an improvement, write a new baseline
// with node scripts/composite-metrics.ts --write and commit it with the change.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BASELINE, type Counts, runCorpus } from './composite-metrics.ts';

test('the composite corpus does not get worse than its baseline', () => {
  const base = JSON.parse(readFileSync(BASELINE, 'utf8')).cases as Record<
    string,
    { queries: Counts; refind: Record<string, Counts> }
  >;
  const problems: string[] = [];
  const check = (what: string, now: Counts, was: Counts | undefined) => {
    if (!was) return;
    if (now.right < was.right) problems.push(`${what}: ${now.right} right, baseline ${was.right}`);
    if (now.wrong > was.wrong) problems.push(`${what}: ${now.wrong} wrong, baseline ${was.wrong}`);
  };
  for (const m of runCorpus()) {
    const b = base[m.name];
    assert.ok(b, `${m.name} has no baseline: node scripts/composite-metrics.ts --write`);
    check(`${m.name} queries`, m.queries, b.queries);
    for (const [k, c] of Object.entries(m.refind)) check(`${m.name} refind ${k}`, c, b.refind[k]);
  }
  assert.deepEqual(problems, []);
});
