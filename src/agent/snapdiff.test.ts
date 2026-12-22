import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { OpContext } from '../registry/index.ts';
import {
  frameOf,
  keepSessionIndex,
  packFrame,
  type SnapshotFile,
  sessionStore,
  storeFrame,
} from '../snapshot/index.ts';
import { snapDiff } from './ops.ts';

test('snap.diff reads two stored snapshots and returns only the changes', async (t) => {
  const cwd = tempDir(t, 'pb-snapdiff-');
  const raw = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'snapshot', 'fixtures', 'shop.json'), 'utf8'),
  ) as SnapshotFile;
  // A frame holds no scripts: the fixture's own is left out, as a capture leaves it out.
  const shop = { ...raw, html: raw.html.replace(/<script>[\s\S]*?<\/script>/g, '') };
  // A session's store, as the session writes it: each snapshot a frame, the second kept as changes.
  const store = sessionStore(cwd, 's1');
  const first = frameOf(shop);
  const second = frameOf({ ...shop, html: shop.html.replace('>Home<', '>Homepage<') });
  const a = packFrame(first);
  const b = packFrame(second, { id: a.id, frame: first, depth: 0 });
  storeFrame(store, a.bytes);
  storeFrame(store, b.bytes);
  keepSessionIndex(store, [{ frame: a.id }, { frame: b.id }]);
  const lines = (await snapDiff.run({ from: 'snap:s1-1', to: 's1-2', max: 20 }, {
    cwd,
    mode: 'human',
    surface: 'agent',
    verbose: false,
    services: {},
  } as OpContext)) as string[];
  assert.match(lines[0] ?? '', /1 changed/);
  assert.ok(lines.some((l) => l.startsWith('~ ') && l.includes('Homepage') && l.includes('was:')));
  const same = (await snapDiff.run({ from: 's1-1', to: 'snap:s1-1/n1', max: 20 }, {
    cwd,
    mode: 'human',
    surface: 'agent',
    verbose: false,
    services: {},
  } as OpContext)) as string[];
  assert.match(same[0] ?? '', /0 added, 0 changed, 0 removed, 0 moved/);
  assert.equal(same[1], 'no changes');
  // The list keeps the document each was of: the same numbers in another one are other elements.
  keepSessionIndex(store, [
    { frame: a.id, document: 'A' },
    { frame: b.id, document: 'B' },
  ]);
  const other = (await snapDiff.run({ from: 's1-1', to: 's1-2', max: 20 }, {
    cwd,
    mode: 'human',
    surface: 'agent',
    verbose: false,
    services: {},
  } as OpContext)) as string[];
  assert.match(other[0] ?? '', / 0 changed/);
  assert.doesNotMatch(other[0] ?? '', /^0 added|, 0 removed/);
});
