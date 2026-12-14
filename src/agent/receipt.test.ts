import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Driver } from '../driver/index.ts';
import type { OpContext } from '../registry/index.ts';
import type { SnapshotFile } from '../snapshot/index.ts';
import { stepOp } from './drivestep.ts';
import { SessionManager } from './sessions.ts';

const shop = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'snapshot', 'fixtures', 'shop.json'), 'utf8'),
) as SnapshotFile;

test('step adds a receipt line, and --receipt false leaves it off', async (t) => {
  const cwd = tempDir(t, 'pb-receipt-');
  let clicked = false;
  const after: SnapshotFile = { ...shop, html: shop.html.replace('>Home<', '>Home now<') };
  const driver = {
    kind: 'browser',
    snapshot: async () => (clicked ? after : shop),
    act: async () => {
      clicked = true;
    },
    reveal: async () => {},
    wait: async () => {},
    screenshot: async () => Buffer.alloc(0),
    close: async () => {},
    find: async () => 0,
  } as unknown as Driver;
  const m = new SessionManager(cwd);
  m.adopt(driver);
  const ctx = {
    mode: 'human',
    surface: 'agent',
    verbose: false,
    cwd,
    services: { sessions: m },
  } as OpContext;
  const on = (await stepOp.run({ sentence: 'click the "Home" Link', timeout: 3000, receipt: true }, ctx)) as [
    { done: string[] },
    string,
  ];
  assert.deepEqual(on[0].done, ['click']);
  assert.match(on[1], /^receipt ref=n\d+ box=\d+,\d+,\d+,\d+ changed=true$/);
  clicked = false;
  const off = await stepOp.run({ sentence: 'click the "Home" Link', timeout: 3000, receipt: false }, ctx);
  assert.ok(!Array.isArray(off));
  assert.deepEqual((off as { done: string[] }).done, ['click']);
});
