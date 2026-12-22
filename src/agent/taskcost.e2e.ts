// What an agent pays for a whole task, in Chrome, against its baseline: scripts/agent-tasks.ts runs five
// tasks with each way of seeing the page (screenshots, the outline, the glance), and none may cost
// noticeably more tokens, or lose its answer. Where a change is meant to cost more, or a task got
// cheaper, write the baseline anew with the change: node scripts/agent-tasks.ts --write.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { measure, readBaseline, worse } from '../../scripts/agent-tasks.ts';

test('no task costs an agent noticeably more than its baseline, and every answer is still held', async () => {
  assert.deepEqual(worse(await measure(), readBaseline()), []);
});
