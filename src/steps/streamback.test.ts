// Whole-run mode streams its records back (batch 4, G100): one finished test's folder, its launch
// file and its pictures (each once), written into the initiator's results folder, never outside it.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { answerMap } from './machinesops.ts';
import { streamFiles } from '../records/index.ts';

test('a finished test streams its folder, launch file and pictures; the initiator writes them inside its results', (t) => {
  const machine = tempDir(t, 'pb-machine-');
  const launch = join(machine, 'L1');
  const run = join(launch, 'checkout-1');
  mkdirSync(join(launch, 'shots'), { recursive: true });
  mkdirSync(run, { recursive: true });
  writeFileSync(join(launch, 'launch.json'), '{"id":"L1"}');
  writeFileSync(join(launch, 'shots', '0123456789ab.png'), 'png-bytes');
  writeFileSync(join(run, 'record.json'), '{"attachments":[{"file":"../shots/0123456789ab.png"}]}');
  writeFileSync(join(run, 'log.jsonl'), '{"k":"shot"}\n');
  const files = streamFiles(machine, run);
  assert.deepEqual(files.map((f) => f.path).sort(), [
    'L1/checkout-1/log.jsonl',
    'L1/checkout-1/record.json',
    'L1/launch.json',
    'L1/shots/0123456789ab.png',
  ]);
  // The same picture again (another test): not sent twice.
  assert.equal(streamFiles(machine, run).filter((f) => f.path.includes('shots/')).length, 0);
  const initiator = tempDir(t, 'pb-initiator-');
  const before = process.env.PLAYBLOCKS_RESULTS_DIR;
  process.env.PLAYBLOCKS_RESULTS_DIR = join(initiator, 'playblocks-results');
  t.after(() => {
    if (before === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = before;
  });
  const r = answerMap(
    {
      op: 'results',
      run: 'w1',
      files: [...files, { path: '../escape.txt', data: Buffer.from('x').toString('base64') }],
    },
    new Map(),
  ) as { written: number };
  assert.equal(r.written, 4);
  assert.equal(
    readFileSync(join(initiator, 'playblocks-results', 'L1', 'shots', '0123456789ab.png'), 'utf8'),
    'png-bytes',
  );
  assert.ok(!existsSync(join(initiator, 'escape.txt')));
});
