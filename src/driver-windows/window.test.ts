// Grok's Casita retest, round 3: a replaced first window, the scale facts, the window's own picture.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { viewerHtml } from '../snapshot/index.ts';
import type { WindowInfo } from './backend.ts';
import { REPLACED_NOTE, scaleFacts } from './driver.ts';
import { RecordedUiaBackend, type UiaNode, WindowsDriver } from './index.ts';
const SOURCE = readFileSync(join(import.meta.dirname, '..', 'win-helper', 'PlayBlocksWin.cs'), 'utf8');

const notepad = (
  JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'notepad.uia.json'), 'utf8')) as {
    states: UiaNode[];
  }
).states[0];
const tabStrip: UiaNode = {
  type: 'Window',
  name: 'Notepad',
  runtimeId: '7.1',
  rect: [0, 0, 400, 40],
  children: [{ type: 'Tab', name: 'Tabs', runtimeId: '7.2', rect: [0, 0, 400, 40] } as UiaNode],
} as UiaNode;

/** A program whose first window is replaced: the tab strip until the main window is read again. */
class Replacing extends RecordedUiaBackend {
  mainCalls = 0;
  roots: string[] = [];
  #root = '7.1';
  info?: WindowInfo;
  shot?: Buffer;
  override async tree(root?: string): Promise<UiaNode> {
    this.roots.push(root ?? '');
    return structuredClone(root === '42.1' ? notepad : tabStrip);
  }
  override async attach() {
    return { pid: 9, root: this.#root };
  }
  async mainWindow() {
    this.mainCalls++;
    const changed = this.#root !== '42.1';
    this.#root = '42.1';
    return { root: '42.1', changed };
  }
  async windowInfo(): Promise<WindowInfo> {
    if (!this.info) throw new Error('none');
    return this.info;
  }
  async windowShot(): Promise<Buffer> {
    if (!this.shot) throw new Error('PrintWindow did not draw the window');
    return this.shot;
  }
}

test('a fresh window that was replaced is read again from the main window, and the log says so', async () => {
  const b = new Replacing([tabStrip]);
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  const notes: string[] = [];
  d.onNote = (m) => notes.push(m);
  const file = await d.snapshot();
  assert.equal(d.root, '42.1');
  assert.match(file.html, /Untitled - Notepad/);
  assert.deepEqual(notes, [REPLACED_NOTE]);
  assert.match(file.sources?.[0].note ?? '', /the window was replaced/);
  // The full tree now: no second look.
  await d.snapshot();
  assert.equal(b.mainCalls, 1);
  assert.deepEqual(notes, [REPLACED_NOTE]);
});

test('a full tree never asks for the main window', async () => {
  const b = new Replacing([notepad]);
  const d = new WindowsDriver(b, { app: 'notepad.exe' });
  d.root = '42.1';
  await d.snapshot();
  assert.equal(b.mainCalls, 0);
});

test('the scale facts: 100%, 125% and 150% for an unaware helper; 1 for a per-monitor aware one', () => {
  assert.equal(scaleFacts({ dpi: 96, aware: 0 }).scale, 1);
  assert.equal(scaleFacts({ dpi: 120, aware: 0 }).scale, 1.25);
  assert.equal(scaleFacts({ dpi: 144, aware: 0 }).scale, 1.5);
  assert.equal(scaleFacts({ dpi: 144, aware: 2 }).scale, 1);
  assert.equal(scaleFacts({ dpi: 144, aware: 1, systemDpi: 120 }).scale, 1.2);
  assert.deepEqual(scaleFacts({ dpi: 96, aware: 0, screen: [0, 0, 1920, 1040] }).screen, {
    x: 0,
    y: 0,
    w: 1920,
    h: 1040,
  });
  assert.deepEqual(scaleFacts(undefined), {});
});

test('the desktop snapshot records frame.scale, frame.screen, meta.dpi and meta.dpiAware', async () => {
  const b = new Replacing([notepad]);
  b.info = { dpi: 120, aware: 0, screen: [0, 0, 1536, 824] };
  const d = new WindowsDriver(b, { app: 'notepad.exe' });
  d.root = '42.1';
  const file = await d.snapshot();
  assert.equal(file.frame?.scale, 1.25);
  assert.deepEqual(file.frame?.screen, { x: 0, y: 0, w: 1536, h: 824 });
  assert.equal(file.meta?.dpi, 120);
  assert.equal(file.meta?.dpiAware, 'unaware');
});

test("the window's own picture is used, and the screen copy when it cannot draw itself", async () => {
  const b = new Replacing([notepad]);
  const d = new WindowsDriver(b, { app: 'notepad.exe' });
  d.root = '42.1';
  await d.snapshot();
  b.shot = Buffer.from('own picture');
  assert.equal((await d.screenshot()).toString(), 'own picture');
  b.shot = undefined;
  const fallback = await d.screenshot();
  assert.equal(fallback.subarray(1, 4).toString(), 'PNG');
});

test('a minimized window is clicked where the control is after it is restored, not where it was parked', async () => {
  const close = (rect: [number, number, number, number]): UiaNode =>
    ({ type: 'Button', name: 'Close', runtimeId: '5', rect }) as UiaNode;
  const parked: UiaNode = {
    type: 'Window',
    name: 'Untitled - Notepad',
    runtimeId: '1',
    winState: 'Minimized',
    rect: [-32000, -32000, 160, 28],
    // The button still reports the on-screen box from before Minimize.
    children: [close([1760, 8, 46, 30])],
  };
  const restored: UiaNode = {
    type: 'Window',
    name: 'Untitled - Notepad',
    runtimeId: '1',
    winState: 'Normal',
    rect: [100, 80, 800, 600],
    children: [close([850, 100, 46, 30])],
  };
  let shown = false;
  class Parked extends RecordedUiaBackend {
    override async tree(): Promise<UiaNode> {
      return structuredClone(shown ? restored : parked);
    }
    async front(): Promise<void> {
      shown = true;
    }
    override async click(x: number, y: number): Promise<void> {
      this.calls.push({ fn: 'click', args: [x, y] });
    }
  }
  const b = new Parked([parked]);
  const d = new WindowsDriver(b, { window: 'Untitled - Notepad' });
  d.root = '1';
  const file = await d.snapshot();
  const ref = /<button\b[^>]*data-pb-id="(n\d+)"[^>]*aria-label="Close"/.exec(file.html)?.[1];
  assert.ok(ref, file.html.slice(0, 500));
  await d.act(ref, { name: 'click' });
  const click = b.calls.find((c) => c.fn === 'click');
  // Restored Close is at 850,100 size 46x30. The parked box would have been 1783,23.
  assert.deepEqual(click?.args.slice(0, 2), [873, 115]);
});

test('boxes past the screen edge are marked off screen in the viewer', async () => {
  const b = new Replacing([notepad]);
  // The window sits at 100,50 (800 x 600); the screen ends at y 500, so its lower part is off screen.
  b.info = { dpi: 96, aware: 0, screen: [0, 0, 1920, 500] };
  const d = new WindowsDriver(b, { app: 'notepad.exe' });
  d.root = '42.1';
  const html = viewerHtml(await d.snapshot());
  assert.match(html, /class="b[^"]* off"/);
  assert.match(html, /off screen/);
  // The boxes on the screen (the title bar) are not marked.
  const all = html.match(/<div class="b[ "]/g)?.length ?? 0;
  const off = html.match(/<div class="b[^"]* off"/g)?.length ?? 0;
  assert.ok(off > 0 && off < all, `${off} of ${all} boxes off screen`);
});

test('the helper has the window commands: main window, window facts, PrintWindow with full content', () => {
  assert.match(SOURCE, /case "mainwindow":/);
  assert.match(SOURCE, /case "windowinfo":/);
  assert.match(SOURCE, /case "windowshot":/);
  assert.match(SOURCE, /PrintWindow\(h, dc, 2\)/);
  assert.match(SOURCE, /SetThreadDpiAwarenessContext\(\(IntPtr\)\(-4\)\)/);
});
