// A try's files written again once it is over, under a mask that knows more by then: where each part of its log
// stands is told as it is now, and what the history held is gone from its file.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { tempDir } from '../../scripts/testkit.ts';
import type { Entry } from './entries.ts';
import { keepLogAgain } from './evidence.ts';
import { openHistory } from './logindex.ts';

const KEY = 'Quokka-99-wombat-77';
const without = (text: string) => text.replaceAll(KEY, '******');

test('a log written again says where its parts stand now', (t) => {
  const dir = tempDir(t, 'pb-evidence-');
  const entries = Array.from({ length: 700 }, (_, i) => ({
    id: i + 1,
    t: i,
    k: 'log',
    msg: `line ${i} ${KEY}`,
  }));
  const rows = `${entries.map((e) => JSON.stringify(e)).join('\n')}\n`;
  writeFileSync(join(dir, 'log.jsonl'), rows);
  writeFileSync(join(dir, 'deep.jsonl.gz'), gzipSync(rows));
  const files = keepLogAgain(
    dir,
    {
      log: { entries: 700, offsets: [] },
      deep: { file: 'deep.jsonl.gz', count: 700, members: [] },
      shots: 1,
    },
    (all: Entry[]) => JSON.parse(without(JSON.stringify(all))),
  ) as {
    log: { entries: number; offsets: [number, number][] };
    deep: { count: number; members: { from: number; offset: number; size: number }[] };
    shots: number;
  };
  const log = readFileSync(join(dir, 'log.jsonl'));
  assert.ok(!log.includes(KEY));
  assert.deepEqual(
    files.log.offsets.map(([id]) => id),
    [1, 65, 129, 193, 257, 321, 385, 449, 513, 577, 641],
  );
  const at = (from: number) => JSON.parse(log.subarray(from, log.indexOf(10, from)).toString('utf8'));
  for (const [id, from] of files.log.offsets) assert.equal(at(from).id, id);
  const deep = readFileSync(join(dir, 'deep.jsonl.gz'));
  assert.deepEqual(
    files.deep.members.map((m) => m.from),
    [1, 257, 513],
  );
  for (const { from, offset, size } of files.deep.members) {
    const part = gunzipSync(deep.subarray(offset, offset + size)).toString('utf8');
    assert.ok(!part.includes(KEY));
    assert.equal(JSON.parse(part.split('\n')[0]!).id, from);
  }
  assert.deepEqual([files.deep.count, files.shots], [700, 1]);
  // A try that kept no deep log has none.
  assert.deepEqual(
    keepLogAgain(dir, { shots: 1 }, (all) => all),
    { shots: 1 },
  );
});

test("a run's row in the history is written over, and what it held is gone from the file", (t) => {
  const root = tempDir(t, 'pb-evidence-');
  const history = openHistory(root);
  const row = (run: string) => ({
    ...{
      run,
      launch: 'L1',
      testId: 'a',
      title: `pays with ${KEY}`,
      status: 'passed',
      at: '2026-01-01',
      ms: 5,
    },
    steps: [{ key: 'k', title: `enter "${KEY}"`, ms: 1, tpls: [`log ${KEY}`] }],
    ...{ tpls: { [`log ${KEY}`]: 2 }, pairs: [`log ${KEY} -> b`], shots: [] },
  });
  history.add(row('L1/a'));
  history.again('L1/a', without);
  history.again('L1/none', without);
  const [now] = history.baseline('a', '2026-02-01');
  assert.equal(now!.title, 'pays with ******');
  assert.equal(now!.steps[0]!.title, 'enter "******"');
  assert.deepEqual(now!.tpls, { 'log ******': 2 });
  assert.deepEqual(now!.pairs, ['log ****** -> b']);
  history.close();
  assert.ok(!readFileSync(join(root, '.playblocks', 'history.db')).includes(KEY));
});
