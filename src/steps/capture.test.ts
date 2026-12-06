import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noteFindsHeld } from './capture.ts';

test('held finds are said once per page, whatever the find time', () => {
  const said: string[] = [];
  const page = {};
  assert.equal(
    noteFindsHeld(page, 612, (m) => said.push(m)),
    true,
  );
  assert.equal(
    noteFindsHeld(page, 900, (m) => said.push(m)),
    false,
  );
  noteFindsHeld({}, 540, (m) => said.push(m));
  assert.deepEqual(said, [
    'finding an element on this page took 612 ms: each element found is held for the rest of its step',
    'finding an element on this page took 540 ms: each element found is held for the rest of its step',
  ]);
});
