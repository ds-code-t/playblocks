// Batch 13, G153: a desktop window with several red buttons in different places, picked by ordinal
// (the 1st, the 2nd, the last, every), counted in reading order of the drawn boxes, not in the
// order of the app's tree. The window is the test app's "Red buttons" tab
// (examples/consumer/winapp/TestApp.cs) drawn here as a snapshot and a picture; the real window is
// checked on Windows (attended, examples/consumer/tests/playblocks-self-tests/S45-windows-apps.spec.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Driver } from '../driver/index.ts';
import { encodePng } from '../select/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { registerCategory } from '../describe/index.ts';

// The tree order is how the program added them (scrambled on purpose); reading order is
// Top left, Top right, Middle, Bottom left, Bottom right. "Plain" is grey.
const BUTTONS = [
  { name: 'Bottom right', x: 300, y: 220, red: true },
  { name: 'Top right', x: 300, y: 20, red: true },
  { name: 'Plain', x: 160, y: 20, red: false },
  { name: 'Middle', x: 160, y: 120, red: true },
  { name: 'Bottom left', x: 20, y: 224, red: true },
  { name: 'Top left', x: 20, y: 24, red: true },
];
const W = 400;
const H = 300;

function picture(): Buffer {
  const data = new Uint8Array(W * H * 4).fill(240);
  for (const b of BUTTONS)
    for (let y = b.y; y < b.y + 40; y++)
      for (let x = b.x; x < b.x + 90; x++) {
        const i = (y * W + x) * 4;
        data.set(b.red ? [0xd3, 0x2f, 0x2f, 255] : [200, 200, 200, 255], i);
      }
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return encodePng({ width: W, height: H, data });
}

const SNAP = {
  v: 1,
  kind: 'desktop',
  viewport: { width: W, height: H },
  html: `<pb-window data-pb-id="n0" aria-label="PlayBlocks Test App" data-pb-box="0,0,${W},${H}">${BUTTONS.map(
    (b, i) =>
      `<button data-pb-id="n${i + 1}" aria-label="${b.name}" data-pb-box="${b.x},${b.y},90,40">${b.name}</button>`,
  ).join('')}</pb-window>`,
};

function host(kind: 'desktop' | 'browser' = 'desktop') {
  const acted: string[] = [];
  const png = picture();
  const driver = {
    kind,
    snapshot: async () => SNAP,
    screenshot: async () => png,
    act: async (ref: string) => void acted.push(ref),
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  const names = () => acted.map((r) => h.last?.node(r).name);
  return { h, acted, names };
}

// A query is part of a type's definition (`where the query is` was dropped 2026-12-13 01:01).
registerCategory('Red Button', { query: 'role=button AND paint~#d32f2f>40%' });
const RED = 'Red Button';

test('G153: the 1st, the 2nd and the last red Button are counted in reading order of the drawn boxes', async () => {
  for (const [ordinal, want] of [
    ['1st', 'Top left'],
    ['2nd', 'Top right'],
    ['3rd', 'Middle'],
    ['4th', 'Bottom left'],
    ['last', 'Bottom right'],
  ]) {
    const { h, names } = host();
    await runOnDriver(h, `click the ${ordinal} ${RED}`, { mode: 'human' });
    assert.deepEqual(names(), [want], ordinal);
  }
});

test('G153: every red Button, in reading order; the grey one is left out', async () => {
  const { h, names } = host();
  await runOnDriver(h, `click every ${RED}`, { mode: 'human' });
  assert.deepEqual(names(), ['Top left', 'Top right', 'Middle', 'Bottom left', 'Bottom right']);
});

test('G153: a plain ordinal on the desktop counts the drawn boxes too; a check picks the same one', async () => {
  const { h, names } = host();
  await runOnDriver(h, 'click the 2nd Button', { mode: 'human' });
  await runOnDriver(h, 'click the 3rd Button', { mode: 'human' });
  assert.deepEqual(names(), ['Plain', 'Top right']);
  await runOnDriver(h, 'ensure the last Button is "Bottom right"', { mode: 'human' });
  await runOnDriver(h, `ensure the 3rd ${RED} is "Middle"`, { mode: 'human' });
  // Past the end: says how many there are.
  await assert.rejects(
    runOnDriver(h, `click the 6th ${RED}`, { mode: 'human', timeout: 300 }),
    /number 6 of 5/,
  );
});

test('G153: two boxes whose middles are within half a height share a row (Top left is 4 px lower)', async () => {
  const { h, names } = host();
  await runOnDriver(h, `click the 1st ${RED}`, { mode: 'human' });
  await runOnDriver(h, `click the 4th ${RED}`, { mode: 'human' });
  assert.deepEqual(names(), ['Top left', 'Bottom left']);
});

test('G153: on a page (the Workbench step tool on a browser) the order stays the page order', async () => {
  const { h, names } = host('browser');
  await runOnDriver(h, 'click the 2nd Button', { mode: 'human' });
  assert.deepEqual(names(), ['Top right']);
  const { h: h2, names: n2 } = host('browser');
  await runOnDriver(h2, 'click the 1st Button', { mode: 'human' });
  assert.deepEqual(n2(), ['Bottom right']);
});
