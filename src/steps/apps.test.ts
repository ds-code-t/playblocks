// Desktop apps as contexts: the Library's sentence runner on a recorded Windows app,
// the app list, and the machine-wide turn every desktop input takes.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { Scope } from '../data/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import {
  allApps,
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
import { driverHost, runOnDriver } from './ondriver.ts';
import { BUILT_IN_PROGRAMS } from './programs.ts';
import { tempDir } from '../../scripts/testkit.ts';

const FIXTURE = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'notepad.uia.json');
// Removed after the file's tests.
process.env.PLAYBLOCKS_DESKTOP_DIR = tempDir({ after }, 'pb-desktop-');

async function notepad() {
  const b = RecordedUiaBackend.fromFile(FIXTURE);
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  return { b, d };
}

test('the Library runner: a sentence on a recorded Notepad acts by real input at element centres', async () => {
  const { b, d } = await notepad();
  const h = driverHost(d);
  const r = await runOnDriver(
    h,
    'enter "hello" into the "Text Editor" Textbox, then ensure the "Text Editor" Textbox is "hello"',
  );
  assert.deepEqual(r.done, ['enter', 'ensure']);
  assert.deepEqual(b.calls.at(-1), { fn: 'type', args: ['hello'] });
  // A reference reads what the scope holds, and what a line saves goes there.
  const scope = new Scope('test', 'a session');
  scope.set('x', 'Exit');
  await runOnDriver(h, 'click the "File" Menu Item, then ensure the "{{x}}" Menu Item is visible', { scope });
  const s = await runOnDriver(h, 'save the "File" Menu Item as "menu"', { scope });
  assert.equal(s.saved.menu, 'File');
  assert.equal(String(scope.get('menu')), 'File');
  await assert.rejects(runOnDriver(h, 'navigate to "https://example.com"'), /needs a browser/);
});

test('drag, tabs and dialogs on a desktop app', async () => {
  const { b, d } = await notepad();
  const h = driverHost(d);
  await runOnDriver(h, 'drag the "File" Item by \'30, 0\'');
  const drag = b.calls.find((c) => c.fn === 'drag');
  assert.ok(drag, JSON.stringify(b.calls));
  assert.equal((drag.args[2] as number) - (drag.args[0] as number), 30);
  await runOnDriver(h, 'drag the "File" Item to the "Help" Menu Item');
  assert.equal(b.calls.filter((c) => c.fn === 'drag').length, 2);
  await runOnDriver(h, 'close the Tab');
  assert.deepEqual(b.calls.at(-1), { fn: 'keys', args: ['Control+W'] });
  await runOnDriver(h, 'switch to the next Tab');
  assert.deepEqual(b.calls.at(-1), { fn: 'keys', args: ['Control+Tab'] });
  // No dialog appears after the click: the answer fails once the dialogWait setting runs out (not
  // the step timeout), and the click was made.
  const t0 = Date.now();
  await assert.rejects(
    runOnDriver(h, 'click the "File" Menu Item, then accept the Dialog', {
      timeout: 5000,
      settings: { dialogWait: 300 },
    }),
    /no dialog is open to accept/,
  );
  assert.ok(Date.now() - t0 < 2500, `looked ${Date.now() - t0} ms`);
  assert.equal(h.answers?.ready, false);
  assert.ok(b.calls.some((c) => c.fn === 'click'));
});

test('lines at once in one app share its mouse and keyboard: what one gives in parts stands together', async () => {
  const { b, d } = await notepad();
  // Each a host of its own, as each line of a test has, on the one app; each input takes a moment.
  const line = (sentence: string) => runOnDriver(driverHost(d), sentence);
  for (const name of ['click', 'keys', 'type'] as const) {
    const was = b[name].bind(b) as (...a: unknown[]) => Promise<void>;
    Object.assign(b, {
      [name]: async (...a: unknown[]) => {
        await new Promise((r) => setTimeout(r, 5));
        await was(...a);
      },
    });
  }
  await Promise.all([
    line('enter "hello" into the "Text Editor" Textbox'),
    line('click the "File" Menu Item'),
    line('enter "more" into the "Text Editor" Textbox; press "Enter"'),
  ]);
  const given = b.calls.map(({ fn, args }) => (fn === 'type' || fn === 'keys' ? `${fn} ${args[0]}` : fn));
  assert.equal(given.length, 9);
  for (const whole of ['click,keys End,type hello', 'click,keys End,type more,keys Enter'])
    assert.ok(given.join().includes(whole), given.join());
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
