import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import { noteStep, scopeVerdict, takeRequest } from './breakpoints.ts';

// Q19 and the playhead: a Workbench run plays from a step (the steps before it leading up),
// or only the selected steps and then ends; pause and stop between steps from outside; the trail.

test('a selection plays only its steps, in order, then ends the test', () => {
  process.env.PLAYBLOCKS_SCOPE = JSON.stringify({ only: ['b', 'd'] });
  assert.deepEqual(
    ['a', 'b', 'c', 'd', 'e'].map((s) => scopeVerdict(s)),
    ['skip', 'run', 'skip', 'run', 'end'],
  );
  delete process.env.PLAYBLOCKS_SCOPE;
});

test('the playhead plays from its step on, the steps before it leading up quickly; inside a loop the later passes run whole', () => {
  process.env.PLAYBLOCKS_SCOPE = JSON.stringify({ from: 'b' });
  // a loop of a, b, c twice: a leads up to b (every run starts in a fresh browser), the second pass runs whole.
  assert.deepEqual(
    ['a', 'b', 'c', 'a', 'b', 'c'].map((s) => scopeVerdict(s)),
    ['lead', 'run', 'run', 'run', 'run', 'run'],
  );
  process.env.PLAYBLOCKS_SCOPE = JSON.stringify({ from: 'b', only: ['b', 'c'] });
  assert.deepEqual(
    ['a', 'b', 'c', 'd'].map((s) => scopeVerdict(s)),
    ['skip', 'run', 'run', 'end'],
  );
  delete process.env.PLAYBLOCKS_SCOPE;
  assert.equal(scopeVerdict('anything'), 'run', 'a plain run plays everything');
});

test('pause.request and trail.state: a pause or stop asked between steps, and the last three steps', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-play-'));
  const run = async (...a: string[]) => {
    const e = await main(a, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e));
    return (e.items as Record<string, unknown>[])[0];
  };
  const kind = process.env.PLAYBLOCKS_RUN_KIND;
  try {
    process.env.PLAYBLOCKS_RUN_KIND = 'workbench';
    await run('pause.request', 'stop');
    assert.equal(takeRequest(dir), 'stop');
    assert.equal(takeRequest(dir), undefined, 'asked once');
    await run('pause.request', 'pause');
    assert.equal(takeRequest(dir), 'pause');
    for (const s of ['one', 'two', 'three', 'four']) noteStep(s, undefined, dir);
    const t = (await run('trail.state')) as { trail: { sentence: string }[]; paused: null };
    assert.deepEqual(
      t.trail.map((x) => x.sentence),
      ['four', 'three', 'two'],
    );
    process.env.PLAYBLOCKS_RUN_KIND = '';
    await run('pause.request', 'stop');
    assert.equal(takeRequest(dir), undefined, 'a plain run never reads the request');
  } finally {
    if (kind === undefined) delete process.env.PLAYBLOCKS_RUN_KIND;
    else process.env.PLAYBLOCKS_RUN_KIND = kind;
    rmSync(dir, { recursive: true, force: true });
  }
});
