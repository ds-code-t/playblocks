// A person's own choices for Workbench runs are kept by the Workbench that is open, and by nothing else.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openWorkbenchLaunch, setWorkbenchLaunch, workbenchLaunch } from './launch.ts';

test('a choice is taken where a Workbench is open to keep it, and goes with it', () => {
  const set = () => setWorkbenchLaunch('/shop', { headed: true });
  assert.throws(set, /no Workbench is open in this folder, so nothing would keep the choice/);
  const close = openWorkbenchLaunch('/shop');
  assert.deepEqual(set(), { headed: true });
  assert.deepEqual(workbenchLaunch('/shop'), { headed: true });
  assert.throws(() => setWorkbenchLaunch('/other', {}), /no Workbench is open/);
  close();
  assert.deepEqual(workbenchLaunch('/shop'), {});
  assert.throws(set, /no Workbench is open/);
});
