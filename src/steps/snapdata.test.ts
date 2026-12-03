import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { resetTree } from '../data/index.ts';
import { resolve } from '../template/index.ts';
import './run.ts';

test('a saved snapshot in the data tree reads as its elements', (t) => {
  const dir = tempDir(t, 'pb-snapdata-');
  mkdirSync(join(dir, 'data', 'shots'), { recursive: true });
  const html =
    '<main><label><input type="checkbox" checked> Email</label><label><input type="checkbox"> SMS</label><button>Save</button></main>';
  writeFileSync(
    join(dir, 'data', 'shots', 'prefs.json'),
    JSON.stringify({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html,
      meta: { title: 'Prefs' },
    }),
  );
  const cwd = process.cwd();
  process.chdir(dir);
  resetTree();
  t.after(() => {
    process.chdir(cwd);
    resetTree();
  });
  assert.equal(resolve('{{shots.prefs.title}}'), 'Prefs');
  assert.deepEqual(resolve('{{shots.prefs.elements[role="checkbox" and checked].name}}'), 'Email');
  assert.equal(resolve('{{$count(shots.prefs.elements[role="checkbox"])}}'), 2);
  assert.equal(
    resolve('{{$count(shots.prefs.tree.**[role="checkbox"])}}'),
    2,
    'the nested tree holds the same elements',
  );
});
