// A picture of a desktop app's window is kept with every masked value painted over, where the app's
// tree shows it.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { decodePng, encodePng } from '../select/index.ts';
import { addSecret } from '../template/index.ts';
import { keptWindow } from './maskshot.ts';
import { driverHost } from './ondriver.ts';

const WINDOW = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'orders.uia.json');

test("a masked value in an app's window is painted over, and nothing else is", async () => {
  const d = await new WindowsDriver(RecordedUiaBackend.fromFile(WINDOW), { app: 'orders.exe' }).attach();
  const snap = await driverHost(d).snap();
  const white = encodePng({
    width: 800,
    height: 600,
    data: new Uint8Array(800 * 600 * 4).fill(255),
  } as never);
  // Nothing is masked yet: the picture is as it came.
  assert.equal(keptWindow(white, snap), white);
  // The date in the Due box is a secret.
  addSecret('2026-03-01');
  const img = decodePng(keptWindow(white, snap));
  const painted = (x: number, y: number) => img.data[(y * img.width + x) * 4] !== 255;
  assert.ok(painted(25, 75) && painted(215, 90), 'the box that holds it');
  for (const [x, y] of [
    [25, 45],
    [60, 172],
    [400, 300],
    [225, 80],
  ])
    assert.ok(!painted(x, y), `${x},${y}`);
});
