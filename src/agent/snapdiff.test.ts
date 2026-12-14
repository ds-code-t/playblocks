import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { OpContext } from '../registry/index.ts';
import type { SnapshotFile } from '../snapshot/index.ts';
import { snapDiff } from './ops.ts';

test('snap.diff reads two stored snapshots and returns only the changes', async (t) => {
  const cwd = tempDir(t, 'pb-snapdiff-');
  const shop = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'snapshot', 'fixtures', 'shop.json'), 'utf8'),
  ) as SnapshotFile;
  const dir = join(cwd, '.playblocks', 'snapshots');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 's1-1.json'), JSON.stringify(shop));
  writeFileSync(
    join(dir, 's1-2.json'),
    JSON.stringify({ ...shop, html: shop.html.replace('>Home<', '>Homepage<') }),
  );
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
});
