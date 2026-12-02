import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostSpawnOptions } from './host.ts';

test('the session host starts detached and silent, without a console window on Windows', () => {
  const o = hostSpawnOptions('/project', { PATH: 'p' });
  assert.equal(o.cwd, '/project');
  assert.equal(o.detached, true);
  assert.equal(o.stdio, 'ignore');
  assert.equal(o.windowsHide, true);
  assert.deepEqual(o.env, { PATH: 'p', PLAYBLOCKS_IN_HOST: '1' });
});
