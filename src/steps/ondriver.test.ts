// The Library's runner on a driver: what it says when a reveal does not work (round 8, R8-19a).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Driver } from '../driver/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

const SHOP = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'snapshot', 'fixtures', 'shop.json'), 'utf8'),
);

test('a cover that does not go away: the fix is not the reveal that just failed', async () => {
  const done: string[] = [];
  // The promo dialog covers the second Save button and stays, whatever is done.
  const driver = {
    kind: 'browser',
    snapshot: async () => SHOP,
    reveal: async (steps: { action: string }[]) => void done.push(...steps.map((s) => s.action)),
    act: async () => {},
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  await assert.rejects(
    runOnDriver(h, 'click the 2nd "Save" Button', { mode: 'full' }),
    (e: Error & { fix?: string }) => {
      assert.match(e.message, /still not visible after: dismiss/);
      assert.doesNotMatch(e.fix ?? '', /^try: dismiss/);
      assert.match(e.fix ?? '', /close it with its own button/);
      return true;
    },
  );
  assert.ok(done.length >= 1);
});
