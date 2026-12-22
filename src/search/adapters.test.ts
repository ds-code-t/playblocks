// A snapshot pointer: a session's snapshot by its id, and an element by its ref, at any frame level.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  frameOf,
  keepSessionIndex,
  packFrame,
  type SnapshotFile,
  sessionStore,
  storeFrame,
} from '../snapshot/index.ts';
import { scopeOf, snapshotFiles } from './adapters.ts';

test("a pointer finds a session's snapshot in its store, and an element in a frame of a frame", (t) => {
  const cwd = tempDir(t, 'pb-pointer-');
  const raw = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'snapshot', 'fixtures', 'shop.json'), 'utf8'),
  ) as SnapshotFile;
  const frame = frameOf({ ...raw, html: raw.html.replace(/<script>[\s\S]*?<\/script>/g, '') });
  const store = sessionStore(cwd, 's1');
  const id = storeFrame(store, packFrame(frame).bytes);
  keepSessionIndex(store, [{ frame: '' }, { frame: id }]);
  const noRun = () => {
    throw new Error('no run');
  };
  assert.deepEqual(
    snapshotFiles(cwd, join(cwd, 'playblocks-results')).map((s) => s.key),
    ['s1-2'],
    'a capture that is no frame names nothing',
  );
  for (const ref of ['n5', 'f812n35', 'f812f40n50', 'w0f812n35']) {
    const s = scopeOf(cwd, `snap:s1-2/${ref}`, noRun);
    assert.equal(s.kind, 'node', ref);
    assert.equal(s.node, ref);
    assert.ok(s.snapFile?.endsWith(`${id}.json.gz`));
  }
  assert.equal(scopeOf(cwd, 'snap:s1-2', noRun).kind, 'snapshot');
  assert.throws(() => scopeOf(cwd, 'snap:s1-1', noRun), /no snapshot "s1-1"/);
});
