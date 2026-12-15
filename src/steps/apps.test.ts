// Desktop apps as contexts (Phase 61): the Library's sentence runner on a recorded Windows app,
// the app list, and the machine-wide turn every desktop input takes.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import {
  allApps,
  BUILT_IN_PROGRAMS,
  closeApp,
  closeTestApps,
  desktopTurn,
  findApp,
  focusedApp,
  notePersonInput,
  openApp,
  setDesktopDriverFactory,
  switchApp,
} from './apps.ts';
import { parseLegacy, writeAction } from './grammar.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { tempDir } from '../../scripts/testkit.ts';

const FIXTURE = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'notepad.uia.json');
// Removed after the file's tests (round 9, R9-11: it was left in the temp folder).
process.env.PLAYBLOCKS_DESKTOP_DIR = tempDir({ after }, 'pb-desktop-');

async function notepad() {
  const b = RecordedUiaBackend.fromFile(FIXTURE);
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  return { b, d };
}

test('the grammar: apps and the desktop are contexts like browsers', () => {
  const w = (s: string) => parseLegacy(s).actions.map(writeAction).join(' | ');
  assert.equal(w('open the "Calculator" App'), 'open the "Calculator" App');
  assert.equal(w('switch to the "Calculator" App'), 'switch to the "Calculator" App');
  assert.equal(w('switch to the desktop'), 'switch to the desktop');
  assert.equal(w('close the App'), 'close the App');
  assert.equal(w('close the "Notepad" App'), 'close the "Notepad" App');
  assert.equal(
    w('in the "Calculator" App, click the "7" Button, then click the "Plus" Button'),
    'in the "Calculator" App | click the "7" Button | click the "Plus" Button',
  );
  assert.equal(w('on the desktop, click the "Start" Button'), 'on the desktop | click the "Start" Button');
  assert.equal(
    w('click the "7" Button in the "Calculator" App'),
    'click the "7" Button in the "Calculator" App',
  );
  assert.equal(w('click the "Start" Button on the desktop'), 'click the "Start" Button on the desktop');
  // A web app is still navigated to, and "in Alice's Browser" is still a browser.
  assert.equal(parseLegacy('navigate to the "CRM" App').actions[0].place, 'app');
  assert.ok(parseLegacy('click the "Go" Button in the "Admin" Browser').actions[0].inBrowser);
});

test('the Library runner: a sentence on a recorded Notepad acts by real input at element centres', async () => {
  const { b, d } = await notepad();
  const h = driverHost(d);
  const r = await runOnDriver(
    h,
    'enter "hello" into the "Text Editor" Textbox, then ensure the "Text Editor" Textbox is "hello"',
  );
  assert.deepEqual(r.done, ['enter', 'assert']);
  assert.deepEqual(b.calls.at(-1), { fn: 'type', args: ['hello'] });
  // Values pass through the caller's resolver ({{templates}} in tests).
  await runOnDriver(h, 'click the "File" Menu Item, then ensure the "Exit" Menu Item is visible', {
    text: (v) => v.replace('{{x}}', 'Exit'),
  });
  const saved: Record<string, string> = {};
  const s = await runOnDriver(h, 'save the "File" Menu Item as "menu"', { save: (n, v) => (saved[n] = v) });
  assert.equal(s.saved.menu, 'File');
  assert.equal(saved.menu, 'File');
  await assert.rejects(runOnDriver(h, 'navigate to "https://example.com"'), /needs a browser/);
});

test('drag, tabs and dialogs on a desktop app', async () => {
  const { b, d } = await notepad();
  const h = driverHost(d);
  await runOnDriver(h, 'drag the "File" Menu Item by \'30, 0\'');
  const drag = b.calls.find((c) => c.fn === 'drag');
  assert.ok(drag, JSON.stringify(b.calls));
  assert.equal((drag.args[2] as number) - (drag.args[0] as number), 30);
  await runOnDriver(h, 'drag the "File" Menu Item to the "Help" Menu Item');
  assert.equal(b.calls.filter((c) => c.fn === 'drag').length, 2);
  await runOnDriver(h, 'close the Tab');
  assert.deepEqual(b.calls.at(-1), { fn: 'keys', args: ['Control+W'] });
  await runOnDriver(h, 'switch to the next Tab');
  assert.deepEqual(b.calls.at(-1), { fn: 'keys', args: ['Control+Tab'] });
  // No dialog appears after the click: the answer fails once the dialogWait setting runs out (not
  // the step timeout), and the click was made.
  const t0 = Date.now();
  await assert.rejects(
    runOnDriver(h, 'click the "File" Menu Item, then accept the Dialog', { timeout: 5000, dialogWait: 300 }),
    /no dialog is open to accept/,
  );
  assert.ok(Date.now() - t0 < 2500, `looked ${Date.now() - t0} ms`);
  assert.equal(h.armed, undefined);
  assert.ok(b.calls.some((c) => c.fn === 'click'));
});

test('apps: open, find by title, switch, close; launched ones close at the end, found ones stay', async () => {
  const made: { t: object; closed: boolean }[] = [];
  setDesktopDriverFactory(async (t) => {
    const d = await new WindowsDriver(RecordedUiaBackend.fromFile(FIXTURE), t).attach();
    const rec = { t, closed: false };
    made.push(rec);
    const close = d.close.bind(d);
    d.close = async () => {
      rec.closed = true;
      return close();
    };
    return d;
  });
  try {
    const info = {} as never;
    const o = { by: 'me', cwd: process.cwd() };
    const np = await openApp(info, { name: 'Notepad', ...o });
    // Notepad is the platform's own text editor (notepad.exe, TextEdit, gedit).
    assert.deepEqual(made[0].t, { app: BUILT_IN_PROGRAMS[process.platform].notepad });
    assert.equal(np.title, 'Untitled - Notepad');
    assert.equal(focusedApp(info), np);
    // Found by its window's title, without launching another.
    assert.equal(await findApp(info, { name: 'Untitled' }, o), np);
    // A window the test did not open is found by title and left open.
    const other = await findApp(info, { name: 'Paint' }, o);
    assert.deepEqual(made[1].t, { window: 'Paint' });
    assert.equal(other.launched, false);
    switchApp(info, other);
    assert.equal(focusedApp(info), other);
    const desk = await findApp(info, { desktop: true }, o);
    assert.deepEqual(made[2].t, { desktop: true });
    assert.equal(allApps(info).apps.length, 3);
    // Closing the one in focus puts the one before it back in focus.
    assert.equal(await closeApp(info), np);
    assert.equal(made[1].closed, true);
    await closeTestApps(info);
    assert.equal(made[0].closed, true);
    assert.equal(allApps(info).apps.length, 0);
    assert.ok(desk);
  } finally {
    setDesktopDriverFactory(undefined);
  }
});

test('desktop input takes turns across workers and waits while the person uses the machine', async () => {
  const order: string[] = [];
  const slow = (name: string) =>
    desktopTurn(async () => {
      order.push(`${name}+`);
      await new Promise((r) => setTimeout(r, 80));
      order.push(`${name}-`);
    });
  await Promise.all([slow('a'), slow('b')]);
  // One at a time: each finishes before the other starts.
  assert.ok(
    order.join() === 'a+,a-,b+,b-' || order.join() === 'b+,b-,a+,a-',
    `the turns overlapped: ${order.join()}`,
  );
  process.env.PLAYBLOCKS_PERSON_IDLE_MS = '400';
  notePersonInput();
  const t0 = Date.now();
  await desktopTurn(async () => {});
  assert.ok(Date.now() - t0 >= 300, 'the step did not wait for the person');
  delete process.env.PLAYBLOCKS_PERSON_IDLE_MS;
});
