// The Library's runner on a driver: what it says when a reveal does not work.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { data, getWorkerScope, runInScope, Scope, withScope } from '../data/index.ts';
import type { Driver } from '../driver/index.ts';
import type { PbError } from '../registry/index.ts';
import { useGrammar } from './core.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { registerCategory } from '../element-types/index.ts';
import { setSettings } from '../settings/index.ts';
import { resolve } from '../template/index.ts';

const SHOP = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'snapshot', 'fixtures', 'shop.json'), 'utf8'),
);

test('reveal: a step does not close a cover on its own unless the setting allows it', async () => {
  const done: string[] = [];
  const driver = {
    kind: 'browser',
    snapshot: async () => SHOP,
    reveal: async (steps: { action: string }[]) => void done.push(...steps.map((s) => s.action)),
    act: async () => {},
  } as unknown as Driver;
  await assert.rejects(
    runOnDriver(driverHost(driver, process.cwd()), 'click the 2nd "Save" Button', {
      mode: 'full',
      timeout: 300,
    }),
    (e: Error & { possibleCause?: string }) => {
      // A cover often goes by itself: it is waited for until the step's time, then said.
      assert.match(
        e.message,
        /is covered by promo \(div "Promo"\): a person would wait for it to go, or close it first/,
      );
      assert.match(e.possibleCause ?? '', /reveal: \{ dismiss: true \} would let steps do it on their own/);
      return true;
    },
  );
  assert.deepEqual(done, []);
});

test('a cover with no name is told by the first words on it, and one with no words by its tag', async () => {
  const page = (cover: string) => ({
    v: 1,
    kind: 'browser',
    viewport: { width: 400, height: 300 },
    html: `<body data-pb-box="0,0,400,300"><button data-pb-box="10,10,80,30" data-pb-hit="0" data-pb-cover="banner">Pay</button>
      <div data-pb-id="banner" data-pb-box="0,0,400,300" data-pb-hit="5">${cover}</div></body>`,
  });
  const words = 'We use cookies to keep you signed in and to remember what is in your basket';
  for (const [cover, said] of [
    [
      `<p data-pb-box="0,0,400,30">${words}</p>`,
      '(div "We use cookies to keep you signed in and to remember what is…")',
    ],
    ['', '(div)'],
  ]) {
    const driver = {
      kind: 'browser',
      snapshot: async () => page(cover),
      reveal: async () => {},
      act: async () => {},
    } as unknown as Driver;
    await assert.rejects(
      runOnDriver(driverHost(driver, process.cwd()), 'click the "Pay" Button', { timeout: 300 }),
      (e: Error) => {
        assert.ok(e.message.includes(`is covered by banner ${said}: a person would wait`), e.message);
        return true;
      },
    );
  }
});

test('a cover that does not go away: the fix is not the reveal that just failed', async () => {
  const { profile } = await import('../settings/index.ts');
  profile({ reveal: { dismiss: true } });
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
    (e: Error & { possibleCause?: string }) => {
      assert.match(e.message, /still not visible after: dismiss/);
      assert.doesNotMatch(e.possibleCause ?? '', /^dismiss .* has not been tried/);
      assert.match(e.possibleCause ?? '', /its own button closes it/);
      return true;
    },
  );
  assert.ok(done.length >= 1);
});

test('a reduced desktop tree: the step looks at the pixels before failing', async () => {
  const { encodePng } = await import('../select/index.ts');
  const reduced = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'snapshot', 'corpus', 'desktop-notepad.uia.json'), 'utf8'),
  );
  const { uiaToMarkup } = await import('../driver-windows/index.ts');
  const c = uiaToMarkup(reduced.states[0]);
  const flat = { width: 4, height: 4, data: new Uint8Array(64).fill(255) };
  const busy = {
    width: 4,
    height: 4,
    data: new Uint8Array(64).map((_, i) => (i % 4 === 3 || i % 8 >= 4 ? 255 : 0)),
  };
  for (const [img, said] of [
    [flat, /one flat colour too/],
    [busy, /shows content the tree does not/],
  ] as const) {
    const driver = {
      kind: 'desktop',
      snapshot: async () => ({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html }),
      screenshot: async () => encodePng(img as never),
      act: async () => {},
    } as unknown as Driver;
    await assert.rejects(runOnDriver(driverHost(driver), 'click the "File" Menu Item'), (e: Error) => {
      assert.match(e.message, /looks reduced/);
      assert.match(e.message, said);
      return true;
    });
  }
});

test('a correction a profile defines fixes a bad desktop tree for steps', async (t) => {
  const { writeFileSync } = await import('node:fs');
  const dir = tempDir(t, 'pb-ovr-');
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  const parts = { find: 'css=[automationid="105"]', role: 'button', name: 'Save' };
  defineIn(dir, 'tree correction', 'The Save pane is a button', parts);
  const acted: string[] = [];
  const driver = {
    kind: 'desktop',
    snapshot: async () => ({
      v: 1,
      kind: 'desktop',
      viewport: { width: 400, height: 300 },
      html: `<pb-window aria-label="Legacy" data-pb-box="0,0,400,300"><pb-pane automationid="105" data-pb-box="10,10,80,30" data-pb-hit="5"></pb-pane><button aria-label="Other" data-pb-box="100,10,80,30" data-pb-hit="5">Other</button></pb-window>`,
    }),
    act: async (ref: string) => void acted.push(ref),
  } as unknown as Driver;
  const h = driverHost(driver, dir);
  await runOnDriver(h, 'click the "Save" Button');
  assert.equal(acted.length, 1);
  assert.equal(h.last?.node(acted[0]).from?.name, 'override');
});

test('a reduced desktop tree tries OCR first: the word becomes a node, acted on by position', async () => {
  const reduced = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'snapshot', 'corpus', 'desktop-notepad.uia.json'), 'utf8'),
  );
  const { uiaToMarkup } = await import('../driver-windows/index.ts');
  const c = uiaToMarkup(reduced.states[0]);
  const acted: string[] = [];
  const found = new Map<string, number[]>();
  const driver = {
    kind: 'desktop',
    snapshot: async () => ({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html }),
    ocrRecords: async () => [
      { source: 'ocr', key: 'w0', name: 'File', text: 'File', box: { x: 10, y: 35, w: 30, h: 16 } },
      { source: 'ocr', key: 'w1', name: 'Edit', text: 'Edit', box: { x: 50, y: 35, w: 30, h: 16 } },
    ],
    adoptFound: (f: { html: string }) => {
      for (const m of f.html.matchAll(/<pb-found\b[^>]*data-pb-id="([^"]+)"/g)) found.set(m[1], []);
    },
    act: async (ref: string) => void acted.push(ref),
  } as unknown as Driver;
  const h = driverHost(driver);
  await runOnDriver(h, 'click the "File" Text');
  assert.equal(acted.length, 1);
  assert.ok(found.has(acted[0]), 'acted on the node OCR found');
  assert.equal(h.last?.node(acted[0]).src, 'ocr');
});

registerCategory('Red Button', { query: 'role=button AND paint~#d32f2f>40%' });

test('a picture operand on the desktop is scored: one red Danger button, not 7', async () => {
  const dir = join(import.meta.dirname, 'fixtures');
  const file = JSON.parse(readFileSync(join(dir, 'desktop-testapp.json'), 'utf8'));
  const png = readFileSync(join(dir, 'desktop-testapp.png'));
  const acted: string[] = [];
  const driver = {
    kind: 'desktop',
    snapshot: async () => file,
    screenshot: async () => png,
    act: async (ref: string) => void acted.push(ref),
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  await runOnDriver(h, 'click the Red Button', { mode: 'human' });
  assert.equal(acted.length, 1);
  assert.equal(h.last?.node(acted[0]).name, 'Danger');
  // The same with every: only the red one; and a check sees it too.
  acted.length = 0;
  await runOnDriver(h, 'click every Red Button', { mode: 'human' });
  assert.deepEqual(
    acted.map((r) => h.last?.node(r).name),
    ['Danger'],
  );
  await runOnDriver(h, 'ensure the Red Button is "Danger"', {
    mode: 'human',
  });
});

test('a desktop dialog already open is answered by "the Dialog"; with none open the step fails clearly', async () => {
  const withDialog = {
    v: 1,
    kind: 'desktop',
    viewport: { width: 400, height: 300 },
    html: `<pb-window data-pb-id="n0" aria-label="App" data-pb-box="0,0,400,300">
      <pb-window role="dialog" data-pb-id="n1" aria-label="Confirm" data-pb-box="100,100,200,100">
        <button data-pb-id="n2" aria-label="OK" data-pb-box="110,160,60,20">OK</button></pb-window></pb-window>`,
  };
  const bare = {
    ...withDialog,
    html: '<pb-window data-pb-id="n0" aria-label="App" data-pb-box="0,0,400,300"></pb-window>',
  };
  let open = true;
  const keys: string[] = [];
  const driver = {
    kind: 'desktop',
    snapshot: async () => (open ? withDialog : bare),
    act: async (_ref: string, a: { keys?: string }) => {
      if (a.keys !== undefined) {
        keys.push(a.keys);
        open = false;
      }
    },
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  await runOnDriver(h, 'dismiss the Dialog', { mode: 'human' });
  assert.deepEqual(keys, ['Escape']);
  assert.equal(h.answers?.ready, false);
  await assert.rejects(
    runOnDriver(h, 'accept the Dialog', { mode: 'human', settings: { dialogWait: 300 } }),
    /no dialog is open to accept/,
  );
  // No longer than the step's own time.
  const start = Date.now();
  await assert.rejects(
    runOnDriver(h, 'accept the Dialog', { mode: 'human', timeout: 200 }),
    /no dialog is open to accept/,
  );
  assert.ok(Date.now() - start < 1500, `${Date.now() - start} ms`);
});

test('a window still drawing: the step looks again until its timeout', async () => {
  // The first two snapshots have no menu bar yet (a fresh Notepad shows its tab strip first).
  const empty = {
    ...SHOP,
    html: '<html><body><div data-pb-id="n1" data-pb-box="0,0,10,10">x</div></body></html>',
  };
  let n = 0;
  const acted: string[] = [];
  const driver = {
    kind: 'desktop',
    snapshot: async () => (++n <= 2 ? empty : SHOP),
    reveal: async () => {},
    act: async (ref: string) => void acted.push(ref),
  } as unknown as Driver;
  await runOnDriver(driverHost(driver, process.cwd()), 'click the 1st "Save" Button', {
    mode: 'full',
    timeout: 3000,
  });
  assert.equal(acted.length, 1);
  assert.ok(n >= 3);
  // Nothing ever matches: it fails at its timeout, not at once.
  const t0 = Date.now();
  const never = { ...driver, snapshot: async () => empty } as unknown as Driver;
  await assert.rejects(
    runOnDriver(driverHost(never, process.cwd()), 'click the "Save" Button', { timeout: 800 }),
    /nothing matches/,
  );
  assert.ok(Date.now() - t0 >= 600, 'waited for its timeout');
});

test('a name that differs only in letter case: the possible cause says so', async () => {
  const driver = { kind: 'desktop', snapshot: async () => SHOP, act: async () => {} } as unknown as Driver;
  await assert.rejects(
    runOnDriver(driverHost(driver, process.cwd()), 'click the 1st "SAVE" Button', { timeout: 300 }),
    (e: Error & { possibleCause?: string }) => {
      assert.match(
        e.possibleCause ?? '',
        /the step's words may differ only in letter case: the page says "Save"$/m,
      );
      return true;
    },
  );
});

test('outcome verbs in an app: expand and collapse a tree item, minimize, maximize and close a window', async () => {
  const { uiaToMarkup } = await import('../driver-windows/index.ts');
  // A small app whose clicks do what a person sees: refs n0 to n6 in tree order.
  const app = { win: 'Normal' as string, docs: 'Collapsed', open: true };
  const tree = () => ({
    type: 'Window',
    name: 'Untitled - Notepad',
    runtimeId: '1',
    rect: [0, 0, 800, 600],
    winState: app.win,
    children: [
      {
        type: 'TitleBar',
        runtimeId: '2',
        rect: [0, 0, 800, 30],
        children: [
          {
            type: 'Button',
            name: 'Minimize',
            runtimeId: '3',
            rect: [650, 0, 40, 30],
          },
          {
            type: 'Button',
            name: app.win === 'Maximized' ? 'Restore' : 'Maximize',
            runtimeId: '4',
            rect: [700, 0, 40, 30],
          },
          {
            type: 'Button',
            name: 'Close',
            runtimeId: '5',
            rect: [750, 0, 40, 30],
          },
        ],
      },
      {
        type: 'Tree',
        runtimeId: '6',
        rect: [0, 40, 200, 400],
        children: [
          {
            type: 'TreeItem',
            name: 'Docs',
            expand: app.docs,
            runtimeId: '7',
            rect: [0, 40, 200, 20],
          },
        ],
      },
    ],
  });
  const clicks: string[] = [];
  const driver = {
    kind: 'desktop',
    snapshot: async () => {
      const c = uiaToMarkup((app.open ? tree() : { type: 'Pane', runtimeId: '0' }) as never);
      return { v: 1, kind: 'desktop', viewport: c.viewport, html: c.html };
    },
    reveal: async () => {},
    act: async (ref: string) => {
      clicks.push(ref);
      if (ref === 'n2') app.win = 'Minimized';
      if (ref === 'n3') app.win = 'Maximized';
      if (ref === 'n4') app.open = false;
      if (ref === 'n6') app.docs = app.docs === 'Collapsed' ? 'Expanded' : 'Collapsed';
    },
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  const run = (s: string) => runOnDriver(h, s, { mode: 'full', timeout: 1500 });
  await run('expand the "Docs" Tree Item');
  await run('expand the "Docs" Tree Item'); // already expanded: no click
  await run('collapse the "Docs" Tree Item');
  assert.deepEqual(clicks, ['n6', 'n6']);
  await run('maximize the "Untitled - Notepad" Window');
  await run('maximize the "Untitled - Notepad" Window'); // already maximized
  await run('minimize the "Untitled - Notepad" Window');
  await run('close the "Untitled - Notepad" Window');
  assert.deepEqual(clicks, ['n6', 'n6', 'n3', 'n2', 'n4']);
  // A thing with no sign of how it opens says so.
  app.open = true;
  await assert.rejects(run('expand the "Close" Button'), /does not say how it is expanded/);
});

test('close the 1st window of a name clicks that window, not every window of the name', async () => {
  const { uiaToMarkup } = await import('../driver-windows/index.ts');
  const gone = new Set<string>();
  const win = (name: string, id: string, closeId: string) => ({
    type: 'Window',
    name,
    runtimeId: id,
    rect: [0, 0, 400, 300],
    children: [
      {
        type: 'Button',
        name: 'Close',
        runtimeId: closeId,
        rect: [360, 0, 40, 30],
      },
    ],
  });
  const tree = () => ({
    type: 'Window',
    name: 'Desktop session',
    runtimeId: '1',
    rect: [0, 0, 800, 600],
    children: [win('Calculator', '2', '3'), win('Calculator', '4', '5')].filter(
      (w) => !gone.has(w.runtimeId),
    ),
  });
  const clicks: string[] = [];
  const driver = {
    kind: 'desktop',
    snapshot: async () => {
      const c = uiaToMarkup(tree() as never);
      return { v: 1, kind: 'desktop', viewport: c.viewport, html: c.html };
    },
    reveal: async () => {},
    act: async (ref: string) => {
      clicks.push(ref);
      // Drop both so the name is gone and the step can finish. The assertion is which button was clicked.
      gone.add('2');
      gone.add('4');
    },
  } as unknown as Driver;
  await runOnDriver(driverHost(driver, process.cwd()), 'close the 1st "Calculator" Window', {
    mode: 'full',
    timeout: 1500,
  });
  assert.deepEqual(clicks, ['n2']);
});

test('closing the session window is not done when it only renames', async () => {
  const { uiaToMarkup } = await import('../driver-windows/index.ts');
  const app = { name: 'Untitled - Notepad' };
  const tree = () => ({
    type: 'Window',
    name: app.name,
    runtimeId: '1',
    rect: [0, 0, 800, 600],
    children: [
      {
        type: 'TitleBar',
        runtimeId: '2',
        rect: [0, 0, 800, 30],
        children: [{ type: 'Button', name: 'Close', runtimeId: '5', rect: [750, 0, 40, 30] }],
      },
    ],
  });
  const driver = {
    kind: 'desktop',
    snapshot: async () => {
      const c = uiaToMarkup(tree() as never);
      return { v: 1, kind: 'desktop', viewport: c.viewport, html: c.html };
    },
    reveal: async () => {},
    act: async () => {
      app.name = '*notes - Notepad';
    },
  } as unknown as Driver;
  await assert.rejects(
    runOnDriver(driverHost(driver, process.cwd()), 'close the "Untitled - Notepad" Window', {
      mode: 'full',
      timeout: 600,
    }),
    /did not become closed/,
  );
});

test('a live session reads `next` and `previous` from `it`, as a test run does', async () => {
  const page = {
    v: 1,
    kind: 'browser',
    viewport: { width: 400, height: 300 },
    html: `<html><body>
      <button data-pb-id="a" data-pb-box="10,10,60,20">A</button>
      <button data-pb-id="b" data-pb-box="80,10,60,20">B</button>
      <button data-pb-id="c" data-pb-box="150,10,60,20">C</button></body></html>`,
  };
  const acted: string[] = [];
  const driver = {
    kind: 'browser',
    snapshot: async () => page,
    act: async (ref: string) => void acted.push(ref),
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  await runOnDriver(h, 'click the "B" Button, then click the next Button', { mode: 'full' });
  await runOnDriver(h, 'click the "B" Button, then click the previous Button', { mode: 'full' });
  assert.deepEqual(acted, ['b', 'c', 'b', 'a']);
});

test('a check with a quantity in an app tallies every match, as a page does', async () => {
  const boxes = (checked: boolean[]) => ({
    v: 1,
    kind: 'desktop',
    viewport: { width: 400, height: 300 },
    html: `<pb-window data-pb-id="n0" aria-label="App" data-pb-box="0,0,400,300">${checked
      .map(
        (c, i) =>
          `<input type="checkbox" data-pb-id="n${i + 1}" aria-label="Box ${i + 1}" data-pb-box="10,${10 + 30 * i},20,20"${c ? ' checked' : ''}>`,
      )
      .join('')}</pb-window>`,
  });
  let now = boxes([true, false, true]);
  const driver = { kind: 'desktop', snapshot: async () => now, act: async () => {} } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  const run = (s: string) => runOnDriver(h, s, { mode: 'full', timeout: 300 });
  // The first match alone is checked: every and no would both have passed on it.
  await assert.rejects(run('ensure every Checkbox is checked'), /holds for 2 of 3/);
  await run('ensure any Checkbox is checked');
  await assert.rejects(run('ensure no Checkbox is checked'), /no Checkbox is checked: it holds for 2 of 3/);
  await run('ensure exactly 2 Checkboxes are checked');
  await assert.rejects(run('ensure the Checkboxes are checked'), /holds for 2 of 3/);
  now = boxes([false, false]);
  await run('ensure no Checkbox is checked');
  await assert.rejects(run('ensure any Checkbox is checked'), /holds for 0 of 2/);
});

test('a message box Windows centres on the monitor, outside its app, is visible: judged against its own window', async () => {
  const { uiaToMarkup } = await import('../driver-windows/index.ts');
  const app = {
    type: 'Window',
    name: 'App',
    runtimeId: 'r0',
    rect: [0, 0, 400, 300] as [number, number, number, number],
    children: [
      {
        type: 'Window',
        className: '#32770',
        name: 'Confirm',
        runtimeId: 'r1',
        rect: [700, 500, 300, 150] as [number, number, number, number],
        children: [
          {
            type: 'Button',
            name: 'OK',
            runtimeId: 'r2',
            rect: [760, 600, 80, 24] as [number, number, number, number],
          },
        ],
      },
    ],
  };
  const c = uiaToMarkup(app as never);
  assert.match(c.html, /data-pb-own-window="1"/);
  const driver = {
    kind: 'desktop',
    snapshot: async () => ({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html }),
    act: async () => {},
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  await runOnDriver(h, 'ensure the Dialog is visible', { mode: 'human', timeout: 300 });
  await runOnDriver(h, 'ensure the "OK" Button is visible', { mode: 'human', timeout: 300 });
  await runOnDriver(h, 'ensure no Dialog is not visible', { mode: 'human', timeout: 300 });
});

/** The recorded form named Orders, and what a line did in it. */
async function orders() {
  const { RecordedUiaBackend, WindowsDriver } = await import('../driver-windows/index.ts');
  const file = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'orders.uia.json');
  const backend = RecordedUiaBackend.fromFile(file);
  const driver = await new WindowsDriver(backend, { app: 'orders.exe' }).attach();
  const h = driverHost(driver);
  return {
    /** Run a line; what it saved, and each press by its place in the window. */
    async run(line: string) {
      const before = backend.calls.length;
      const { saved, done } = await runOnDriver(h, line, { timeout: 400 });
      const pressed = backend.calls
        .slice(before)
        .filter((c) => c.fn === 'click' || c.fn === 'drag')
        .map((c) => c.args.filter((x) => typeof x === 'number').join(','));
      return { saved, done, pressed };
    },
  };
}
const SAVE = '60,172';
const CANCEL = '150,172';
const EDIT = '60,262';
const OPEN = ['270,372', '270,402', '270,432'];

test('a value the evaluator reads is saved, logged and given back, never an empty text', async () => {
  const { run } = await orders();
  assert.deepEqual((await run('save "2026-03-01" date as "s"')).saved, { s: '2026-03-01' });
  assert.deepEqual((await run('save the "Name" Textbox value as "n"')).saved, { n: 'Ada' });
  assert.deepEqual((await run(`save the Rows' count as "c"`)).saved, { c: '3' });
  assert.deepEqual((await run(`save the Button whose name contains "Sav" as "b"`)).saved, {
    b: 'Save',
  });
  assert.deepEqual((await run('log the "Name" Textbox value')).done, ['log: Ada']);
  assert.equal(JSON.parse((await run('save the Rows as "rows"')).saved.rows).length, 3);
  assert.deepEqual((await run('get the Rows as "all", then log "{{$count(all)}}"')).saved, {});
  // What is not there is said, not kept as nothing.
  await assert.rejects(run('save the "Nope" Textbox value as "x"'), /nothing was found/);
  await assert.rejects(run('log the "Nope" Textbox value'), /nothing was found/);
});

test('an element only the evaluator finds is acted on, and is `it` after', async () => {
  const { run } = await orders();
  const press = async (line: string) => (await run(line)).pressed;
  assert.deepEqual(await press(`click the Button whose name contains "Sav"`), [SAVE]);
  assert.deepEqual(await press(`click the Button whose name contains "Sav", then click it`), [SAVE, SAVE]);
  assert.deepEqual(await press('click the 2nd "Open" Button, then click it'), [OPEN[1], OPEN[1]]);
  assert.deepEqual(await press('click the 2nd "Open" Button, then click the next Button'), [
    OPEN[1],
    OPEN[2],
  ]);
  assert.deepEqual(await press(`drag the Row whose name contains "Row 1" to the "Row 2" Row`), [
    '270,375,270,405',
  ]);
  assert.deepEqual((await run('click no Button')).pressed, []);
});

test('so many things are dragged as so many are clicked, and one thing to each of several places', async () => {
  const { run } = await orders();
  const press = async (line: string) => (await run(line)).pressed;
  assert.deepEqual(await press('drag 2 Rows to the "Cancel" Button'), [
    `270,375,${CANCEL}`,
    `270,405,${CANCEL}`,
  ]);
  assert.deepEqual(await press('drag the "Row 1" Row to 2 "Open" Buttons'), [
    `270,375,${OPEN[0]}`,
    `270,375,${OPEN[1]}`,
  ]);
  assert.deepEqual(
    await press('drag the "Row 1" Row to every "Open" Button'),
    OPEN.map((to) => `270,375,${to}`),
  );
  assert.deepEqual(await press('drag no Row to the "Cancel" Button'), []);
  await assert.rejects(run('drag 9 Rows to the "Cancel" Button'), /3 found, and it needs 9/);
});

test('a list of things: each, the first that is ready, one that holds, none that does', async () => {
  const { run } = await orders();
  assert.deepEqual((await run('click the "Cancel" Button and the "Save" Button')).pressed, [CANCEL, SAVE]);
  assert.deepEqual((await run('click the "Nope" Button or the "Save" Button')).pressed, [SAVE]);
  assert.deepEqual((await run('wait for the "Nope" Button or the "Save" Button, then click it')).pressed, [
    SAVE,
  ]);
  await run('ensure any of (the "Nope" Button or the "Save" Button) is visible');
  await run('ensure none of (the "Nope" Button and the "Gone" Button) are visible');
  await assert.rejects(
    run('ensure none of (the "Nope" Button and the "Save" Button) are visible'),
    /it holds for Button "Save"/,
  );
  await assert.rejects(run('click the "Nope" Button or the "Gone" Button'), /none of the 2 items passed/);
});

test('a wait with a time beside it ends either way, and one with none fails naming its thing', async () => {
  const { run } = await orders();
  await run('wait for the "Nope" Button or 1 second');
  await assert.rejects(run('wait for the "Nope" Button'), /Button "Nope" did not appear/);
  await run('wait for the Loading');
});

test('a wait with a time beside it, as a condition: its time running out is no, with `able to` too', async () => {
  const { run } = await orders();
  const took = async (cond: string) => {
    const { pressed } = await run(`if ${cond}, click the "Save" Button, else click the "Cancel" Button`);
    return pressed.join() === SAVE ? 'yes' : pressed.join() === CANCEL ? 'no' : pressed;
  };
  for (const able of ['', 'able to ']) {
    assert.equal(await took(`${able}wait for the "Nope" Button or 300 milliseconds`), 'no', able);
    assert.equal(await took(`${able}wait for the "Save" Button or 300 milliseconds`), 'yes', able);
    assert.equal(await took(`${able}wait for "{{nobody}}" or 300 milliseconds`), 'no', able);
    assert.equal(await took(`${able}wait for the "Nope" Button or "0.3 seconds" duration`), 'no', able);
  }
});

test('contexts: several at once, left out, by its place in the order, and one that is not there', async () => {
  const { run } = await orders();
  const press = async (line: string) => (await run(line)).pressed;
  assert.deepEqual(await press('in the "Lines" Group and below the "Save" Button, click the "Edit" Button'), [
    EDIT,
  ]);
  await assert.rejects(run('not in the "Lines" Group, click the "Edit" Button'), /nothing matches/);
  assert.deepEqual(await press('in the 2nd Row, click the "Open" Button'), [OPEN[1]]);
  assert.deepEqual(await press(`in the 1st Row whose name contains "Row 3", click the "Open" Button`), [
    OPEN[2],
  ]);
  await assert.rejects(run('in the "Nope" Group, ensure no Button is visible'), /Group "Nope"/);
  // Each pass of a loop looks for its place where the line stands, not in the place of the pass before.
  assert.deepEqual(await press('2 times, in the 2nd Row, click the "Open" Button'), [OPEN[1], OPEN[1]]);
  // A session is one browser or one app: a line that goes to another is refused, never run in this one.
  for (const line of [
    'in the "Alice" Browser, click the "Save" Button',
    'click the "Save" Button in the "Alice" Browser',
    'in the "Orders" App, click the "Save" Button',
    'click the "Save" Button in the "Orders" App',
    'if the "Save" Button in the "Alice" Browser is visible then click the "Cancel" Button',
    'for every Row in the "Alice" Browser, click the "Open" Button',
    'click the "Save" Button in the 2nd Browser',
    'ensure the 1st Row text equals the 1st Row text in the "Alice" Browser',
    'ensure the 1st Row text does not equal the 1st Row text in the "Orders" App',
    'ensure the "Save" Button is not in the "Alice" Browser',
    'switch to the "Alice" Browser',
    'close the Browser',
    'switch to the "Orders" App',
  ])
    await assert.rejects(run(line), /a session is one browser or app/, line);
  // The place the line started in is this one: at the end of a thing, in a loop and in a comparison.
  assert.deepEqual(
    await press(
      'in the 2nd Row, click the "Save" Button in the Default Context, then click the "Open" Button',
    ),
    [SAVE, OPEN[1]],
  );
  assert.deepEqual(await press('for every Row, click the "Save" Button in the Default Context'), [
    SAVE,
    SAVE,
    SAVE,
  ]);
  await run(
    'in the 2nd Row, ensure the 1st Button text equals the 2nd "Open" Button text in the Default Context',
  );
  // Of two sides of which one says that place, the other is where the line is, whichever comes first.
  for (const [row, holds] of [
    ['1st', true],
    ['2nd', false],
  ] as const)
    for (const claim of [
      'the 1st Cell text in the Default Context equals the 1st Cell text',
      'the 1st Cell text equals the 1st Cell text in the Default Context',
      'the 1st Cell in the Default Context is the 1st Cell',
      'the 1st Cell is the 1st Cell in the Default Context',
    ]) {
      const done = run(`in the ${row} Row, ensure ${claim}`);
      await (holds ? done : assert.rejects(done, /it holds for 0 of 1/, claim));
    }
  await run('in the 3rd Row, ensure the 1st Cell in the Default Context is above the 1st Cell');
  await run('ensure the 1st Row contains the 1st Cell in the Default Context');
  await assert.rejects(run('ensure the 2nd Row contains the 1st Cell in the Default Context'), /0 of 1/);
});

test('a mode word on the only phrase after an opener says what its failure does', async () => {
  const { run } = await orders();
  const nope = 'click the "Nope" Button';
  for (const opener of [
    'in the 2nd Row,',
    'for every Row,',
    '2 times,',
    'if "1" is "1",',
    'if "1" is "2", log "a", else',
  ]) {
    await assert.rejects(run(`${opener} ${nope}`), /Nope/, opener);
    await run(`${opener} try ${nope}`);
    await run(`${opener} verify ${nope}`);
  }
});

test('conditions look once, and what they found is `it`; loops go through what the evaluator finds', async () => {
  const { run } = await orders();
  const press = async (line: string) => (await run(line)).pressed;
  assert.deepEqual(await press('if the "Nope" Button or the "Save" Button is visible then click it'), [SAVE]);
  assert.deepEqual(await press('if the "Save" Button is before the "Cancel" Button then click it'), [SAVE]);
  assert.deepEqual(await press(`for every Row whose name contains "Row", click the "Open" Button`), OPEN);
  assert.deepEqual(await press('in every Row containing "Milk", click the "Open" Button'), [OPEN[1]]);
  await assert.rejects(run('for every "Nope" Row, click the "Open" Button'), /nothing to repeat for/);
});

test('a name kept on a live session is the same element later, in the line and as a place', async (t) => {
  const { run } = await orders();
  // A driver points back to itself, and what walks a saved value never follows it there.
  const { namedElement, thingKept } = await import('../data/index.ts');
  const press = async (line: string) => (await run(line)).pressed;
  assert.deepEqual(await press('click the "Save" Button as "s", then click the "Cancel" Button'), [
    SAVE,
    CANCEL,
  ]);
  assert.deepEqual(await press('click {{s}}'), [SAVE]);
  await run('save the "Save" Button as "kept"');
  assert.deepEqual(Object.keys(thingKept(namedElement('kept')!).key as object), []);
  // `as` after a relation names the nearest thing: the Row.
  await run('click the "Open" Button in the Row containing "Milk" as "m"');
  assert.deepEqual(await press('click the "Open" Button in {{m}}'), [OPEN[1]]);
  assert.deepEqual(await press('for every Row as "r", click the "Open" Button in {{r}}'), OPEN);
  // By its description too: looked for where the loop looked, each pass its own place in the set, and
  // the name never falls back to the element itself.
  setSettings(data.scope, { namedFallback: 'error' });
  t.after(() => setSettings(data.scope, { namedFallback: 'warn' }));
  assert.deepEqual(await press('for every "Open" Button as "o", click {{o.query}}'), OPEN);
  assert.deepEqual(await press('for every Row as "r", click the "Open" Button in {{r.query}}'), OPEN);
  assert.deepEqual(await press('in the 2nd Row, for every "Open" Button as "o", click {{o.query}}'), [
    OPEN[1],
  ]);
});

test('what a line on a session saves to the step ends with it, and a name it gives never takes the place of a save', () =>
  withScope('test', 'a session', async () => {
    const { run } = await orders();
    const is = async (name: string): Promise<string> => (await run(`log "{{${name}}}"`)).done[0]!;
    await run('save "ours" as "x"');
    const [own] = (await run('save "own" to the step as "x", then log "{{x}}"')).done.slice(-1);
    assert.equal(own, 'log: own');
    assert.equal(await is('x'), 'log: ours');
    // A name stays for the lines after it, over what was saved under it, which stands with its history.
    await run('save "1" as "y", then save "2" as "y"');
    await run('get "read" as "y"');
    assert.equal(await is('y'), 'log: read');
    assert.deepEqual(resolve('{{$all(y)}}'), ['1', '2']);
    await run('get "again" as "y"');
    assert.equal(await is('$count($all(y))'), 'log: 1', 'given again it is what was read then alone');
    // Saved after it, the name is the save's.
    await run('save "3" as "y"');
    assert.equal(await is('y'), 'log: 3');
    assert.deepEqual(resolve('{{$all(y)}}'), ['1', '2', '3']);
    await run('get "gone" as "y", then forget "y"');
    assert.equal(await is('y'), 'log: 3');
  }));

test('set, insert and forget on a session work on the name a read finds, and what is saved under it stays', () =>
  withScope('test', 'a session', async () => {
    const { run } = await orders();
    const is = async (name: string): Promise<string> => (await run(`log "{{${name}}}"`)).done[0]!;
    await run('save "a" as "x"');
    for (const name of ['given "x" is "G"', 'get "G" as "x"']) {
      /** What is read after a line that changes the name, and once the name is let go. */
      const after = async (line: string, read = 'x'): Promise<string[]> => {
        await run(name);
        await run(line);
        const now = await is(read);
        if (!line.startsWith('forget')) await run('forget "x"');
        return [now, await is('x'), await is('$count($all(x))')];
      };
      assert.deepEqual(await after('set "x" to "S"'), ['log: S', 'log: a', 'log: 1'], name);
      assert.deepEqual(
        await after('insert "S" into "x"', '$all(x)[0]'),
        ['log: G', 'log: a', 'log: 1'],
        name,
      );
      assert.deepEqual(await after('forget "x"'), ['log: a', 'log: a', 'log: 1'], name);
    }
    // A save that is refused leaves the name.
    await run('given "n" is "G"');
    await run('get "G" as "m"');
    for (const name of ['n', 'm']) {
      await assert.rejects(run(`save "word" requiring numbers as "${name}"`), /takes numbers values only/);
      assert.equal(await is(name), 'log: G', name);
    }
    // Given twice over, one name is let go at once.
    await run('given "x" is "G"');
    await run('get "N" as "x", then forget "x"');
    assert.equal(await is('x'), 'log: a');
    // A part is saved in what is saved, as in a test, where the next line has no such name.
    await run('save "old" as "order.status"');
    await run('get "N" as "order"');
    await run('save "paid" as "order.status"');
    assert.equal(await is('order.status'), 'log: paid');
    assert.deepEqual(data.get('order'), { status: 'paid' });
  }));

test('a check on a session gives what it gives in a test, and one of an `it` that is nothing is refused', async () => {
  const { run } = await orders();
  assert.deepEqual((await run('ensure "1" is "1", then log it')).done.at(-1), 'log: true');
  assert.deepEqual((await run('verify "1" is "2", then log it')).done.at(-1), 'log: false');
  // A step that failed gave nothing, and what was given before it is not taken for it.
  await assert.rejects(
    run('get "5", then verify click the "Nope" Button, then log it'),
    /the phrase before \(verify click the "Nope" Button\) returned nothing/,
  );
  for (const line of [
    'ensure it is visible',
    'ensure it is not visible',
    'ensure it is "x"',
    'if it is visible, log "a"',
  ])
    await assert.rejects(run(line), /"it" has nothing to refer to/, line);
});

test('a phrase that says `immediately` looks once on a driver too, and the next one has its time again', async () => {
  const driver = {
    kind: 'browser',
    snapshot: async () => SHOP,
    reveal: async () => {},
    act: async () => {},
  } as unknown as Driver;
  const run = async (line: string) => {
    const t0 = Date.now();
    await assert.rejects(
      runOnDriver(driverHost(driver, process.cwd()), line, { mode: 'full', timeout: 600 }),
    );
    return Date.now() - t0;
  };
  assert.ok((await run('immediately click the "Nobody" Button')) < 400);
  assert.ok((await run('try immediately click the "Nobody" Button, then click the "Nobody" Button')) >= 600);
});

test('the tabs of an app: the other one, and one by its place, clicked as a person does', async () => {
  const did: string[] = [];
  const window = (names: string[], at: number) => ({
    v: 1,
    kind: 'desktop',
    viewport: { width: 400, height: 300 },
    html: `<pb-window data-pb-id="n0" aria-label="App" data-pb-box="0,0,400,300">${names
      .map(
        (name, i) =>
          `<div role="tab" data-pb-id="t${i + 1}" aria-label="${name}" aria-selected="${i === at}" data-pb-box="${10 + 80 * i},10,70,20" data-pb-hit="5"></div>`,
      )
      .join('')}</pb-window>`,
  });
  const app = (names: string[], at: number) =>
    driverHost(
      {
        kind: 'desktop',
        snapshot: async () => window(names, at),
        reveal: async () => {},
        act: async (ref: string, g: { keys?: string }) => void did.push(g.keys ?? ref),
      } as unknown as Driver,
      process.cwd(),
    );
  await runOnDriver(app(['One', 'Two'], 1), 'switch to the other Tab');
  await runOnDriver(app(['One', 'Two', 'Three'], 0), 'switch to the last Tab, then switch to the 2nd Tab');
  await runOnDriver(app(['One', 'Two'], 0), 'close the other Tab');
  assert.deepEqual(did, ['t1', 't3', 't2', 't2', 'Control+W']);
  await assert.rejects(
    runOnDriver(app(['One', 'Two', 'Three'], 0), 'switch to the other Tab'),
    /could be any of 2/,
  );
});

test('a mode word with a name says how its phrases went, on a live session too', async () => {
  const app = driverHost(
    {
      kind: 'desktop',
      snapshot: async () => ({
        v: 1,
        kind: 'desktop',
        viewport: { width: 400, height: 300 },
        html: '<pb-window data-pb-id="n0" aria-label="App" data-pb-box="0,0,400,300"><button data-pb-id="n1" aria-label="OK" data-pb-box="10,10,60,20" data-pb-hit="5"></button></pb-window>',
      }),
      reveal: async () => {},
      act: async () => {},
    } as unknown as Driver,
    process.cwd(),
  );
  const values = new Scope('test', 'a session', getWorkerScope());
  const run = (line: string) => runOnDriver(app, line, { timeout: 200, scope: values });
  const went = async (thing: string) =>
    (await run(`try as "there": click the "${thing}" Button`)).saved.there;
  const said = async (what: string) => (await run(`log "${what}"`)).done;
  assert.equal(await went('Nope'), 'false');
  assert.match(
    (await said('{{there}}, {{there.$status}}: {{there.$error.message}}'))[0],
    /^log: false, failed: nothing matches Button "Nope"/,
  );
  assert.equal(await went('OK'), 'true');
  assert.deepEqual(await said("{{there}}, {{there.$status}}{{$default(there.$error, '')}}"), [
    'log: true, passed',
  ]);
  await run('verify as "sure": ensure "a" is "b"');
  assert.deepEqual(await said('{{sure.$status}}: {{sure.$error.message}}'), [
    'log: soft-failed: expected "a" to be "b"',
  ]);
  // What a line gives back is told with it.
  assert.deepEqual((await run('save "abc" as "x", then return "{{x}}d"')).done, ['save', 'return: abcd']);
});

test("a project's own verb runs its steps on what it acts on, and `it` is that thing on each line and after", async (t) => {
  t.after(() => useGrammar(undefined));
  useGrammar({
    words: [
      {
        key: 'pay from',
        kind: 'verb',
        about: 'Pays with a card.',
        uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
        way: 'click the "Pay" Button in it, then ensure it is visible',
      },
    ],
  });
  const acted: string[] = [];
  const driver = {
    kind: 'browser',
    snapshot: async () => ({
      v: 1,
      kind: 'browser',
      viewport: { width: 400, height: 300 },
      html: `<body data-pb-box="0,0,400,300"><form aria-label="Visa" data-pb-id="visa" data-pb-box="0,0,200,100" data-pb-hit="5">
        <button data-pb-id="b1" data-pb-box="10,10,80,30" data-pb-hit="5">Pay</button></form>
        <form aria-label="Amex" data-pb-id="amex" data-pb-box="0,120,200,100" data-pb-hit="5">
        <button data-pb-id="b2" data-pb-box="10,130,80,30" data-pb-hit="5">Pay</button>
        <button data-pb-id="b3" data-pb-box="100,130,80,30" data-pb-hit="5">Change</button></form></body>`,
    }),
    reveal: async () => {},
    act: async (ref: string) => void acted.push(ref),
  } as unknown as Driver;
  const host = driverHost(driver, process.cwd());
  const run = (line: string) => runOnDriver(host, line, { mode: 'full', timeout: 300 });
  await run('pay from the "Amex" Form, then click the "Change" Button in it');
  assert.deepEqual(acted, ['b2', 'b3']);
  await assert.rejects(run('pay from the "Visa" Button'), /no Button is called "Visa"|nothing/);
});

test('`them` after a wait for several is each of them, though the page draws them anew between two looks', async () => {
  const at = (y: number, x = 10) => `data-pb-box="${x},${y},80,20" data-pb-hit="5"`;
  /** Rows with nothing that tells them but their words, all with other ids from its `k`th read on. */
  const pressedWhen = async (k: number): Promise<string[]> => {
    let reads = 0;
    const pressed: string[] = [];
    const driver = {
      kind: 'browser',
      snapshot: async () => {
        const id = ++reads < k ? 'was' : 'now';
        const rows = ['Ada', 'Bo', 'Cy'].map(
          (n, i) => `<tr data-pb-id="r-${n}-${id}" data-pb-box="0,${40 * i},300,30" data-pb-hit="5">
            <td data-pb-id="c-${n}-${id}" ${at(40 * i)}>${n}</td><td data-pb-id="d-${n}-${id}" ${at(40 * i, 100)}>
            <button data-pb-id="${n}-${id}" ${at(40 * i, 110)}>Pick</button></td></tr>`,
        );
        return {
          v: 1,
          kind: 'browser',
          viewport: { width: 400, height: 300 },
          html: `<body data-pb-box="0,0,400,300"><table data-pb-id="t-${id}" data-pb-box="0,0,300,130" data-pb-hit="5">${rows.join('')}</table>
            <button data-pb-id="Stay-${id}" ${at(200)}>Stay</button></body>`,
        };
      },
      reveal: async () => {},
      act: async (ref: string) => void pressed.push(ref.split('-')[0]!),
    } as unknown as Driver;
    const line =
      'wait for 3 "Pick" Buttons and the "Stay" Button and the "Pick" Button in the Row containing "Bo", then click them';
    await runOnDriver(driverHost(driver, process.cwd()), line, { mode: 'full', timeout: 400 });
    return pressed;
  };
  for (const k of [1, 2, 3, 4, 5])
    assert.deepEqual(await pressedWhen(k), ['Ada', 'Bo', 'Cy', 'Stay'], `drawn anew at read ${k}`);
});

test('what narrows `anything` narrows it', async () => {
  const { run } = await orders();
  await run('ensure anything containing "Zebra" is hidden');
  await assert.rejects(run('ensure anything containing "Milk" is hidden'), /is not hidden/);
  assert.deepEqual((await run('click anything containing "Save"')).pressed, [SAVE]);
});

test('on a live session a user a line names is current after, or refused; full access has nothing to step out of', async (t) => {
  const cwd = tempDir(t, 'pb-users-');
  defineIn(cwd, 'user', 'Alice', { values: { city: 'Oslo' } });
  const acted: string[] = [];
  const driver = {
    kind: 'browser',
    snapshot: async () => SHOP,
    reveal: async () => {},
    act: async (ref: string) => void acted.push(ref),
  } as unknown as Driver;
  const h = driverHost(driver, cwd);
  const scope = new Scope('test', 'a session', getWorkerScope());
  const line = (sentence: string) => runOnDriver(h, sentence, { mode: 'full', timeout: 300, scope });
  await line('User "Alice" clicks the 1st "Save" Button');
  // The lines after it are the same user's.
  await line('save "{{$USER.city}}" as "city"');
  assert.equal(
    runInScope(scope, () => resolve('{{city}} {{$USER.name}}')),
    'Oslo Alice',
  );
  assert.equal(acted.length, 1);
  await assert.rejects(line('User "Zed" clicks the 1st "Save" Button'), /there is no user "Zed"/);
  assert.equal(acted.length, 1);
  await runOnDriver(h, 'under the hood, click the 1st "Save" Button', { mode: 'full', timeout: 300 });
  assert.equal(acted.length, 2);
  await assert.rejects(
    runOnDriver(h, 'under the hood, click the 1st "Save" Button', { mode: 'human', timeout: 300 }),
    (e: PbError) => e.code === 'E_TIER' && /--mode full/.test(String(e.possibleCause)),
  );
  assert.equal(acted.length, 2);
});

test('a set a phrase only reads is told from the one frame it was counted in', async () => {
  let looks = 0;
  const cells = Array.from(
    { length: 30 },
    (_, i) => `<td data-pb-box="${(i % 10) * 40},${Math.floor(i / 10) * 20},40,20" data-pb-hit="5">${i}</td>`,
  );
  const driver = {
    kind: 'browser',
    snapshot: async () => {
      looks++;
      const html = `<body data-pb-box="0,0,400,300"><table data-pb-box="0,0,400,60"><tr data-pb-box="0,0,400,60">${cells.join('')}</tr></table></body>`;
      return { v: 1, kind: 'browser', viewport: { width: 400, height: 300 }, html };
    },
    act: async () => {},
    reveal: async () => {},
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  for (const line of [
    'ensure every Cell is visible',
    'ensure no Cell is empty',
    'save every Cell as "all"',
  ]) {
    looks = 0;
    await runOnDriver(h, line, { timeout: 0, scope: new Scope('test', 'one frame') });
    assert.ok(looks <= 2, `${line}: ${looks} looks`);
  }
  // Acted on, each is looked for again before its turn.
  looks = 0;
  await runOnDriver(h, 'click every Cell', { timeout: 0 });
  assert.ok(looks >= 29, `${looks} looks`);
});

test('`it` after a check on a session is the very element, wherever the app has moved it since', async () => {
  const pressed: string[] = [];
  let names = ['Ada', 'Bo', 'Cy'];
  const driver = {
    kind: 'browser',
    snapshot: async () => {
      const buttons = names.map(
        (n, i) =>
          `<button data-pb-id="${n}${pressed.length}" data-pb-box="0,${i * 30},80,20" data-pb-hit="5">${n}</button>`,
      );
      // The app goes on by itself: the last comes to the top at each look.
      names = [names[2]!, names[0]!, names[1]!];
      const html = `<body data-pb-box="0,0,400,300">${buttons.join('')}</body>`;
      return { v: 1, kind: 'browser', viewport: { width: 400, height: 300 }, html };
    },
    act: async (ref: string) => void pressed.push(ref.replace(/\d+$/, '')),
    reveal: async () => {},
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  await runOnDriver(h, 'ensure the 2nd Button is visible, then click it, then click it', { timeout: 0 });
  assert.deepEqual(pressed, ['Bo', 'Bo']);
});

test('a box on a session holds whether it is ticked, and a picture with no words is part of nothing', async () => {
  const html = `<body data-pb-box="0,0,400,300">
    <input type="checkbox" aria-label="Terms" data-pb-checked="true" data-pb-box="0,0,20,20" data-pb-hit="5">
    <input type="checkbox" aria-label="News" data-pb-checked="false" data-pb-box="0,30,20,20" data-pb-hit="5">
    <img alt="Logo" data-pb-box="0,60,40,40" data-pb-hit="5"></body>`;
  const driver = {
    kind: 'browser',
    snapshot: async () => ({ v: 1, kind: 'browser', viewport: { width: 400, height: 300 }, html }),
  } as unknown as Driver;
  const h = driverHost(driver, process.cwd());
  const run = (line: string) => runOnDriver(h, line, { mode: 'full', timeout: 0 });
  for (const [holds, fails] of [
    ['ensure the "Terms" Checkbox is "true"', 'ensure the "Terms" Checkbox is ""'],
    ['ensure the "Terms" Checkbox is filled', 'ensure the "Terms" Checkbox is empty'],
    ['ensure the "News" Checkbox is "false"', 'ensure any Checkbox is ""'],
    ['ensure "a, b" contains no Checkbox', 'ensure "a, b" contains the "Terms" Checkbox'],
    ['ensure "a, b" does not contain the "Logo" Image', 'ensure "a, b" contains the "Logo" Image'],
  ]) {
    await run(holds!);
    await assert.rejects(run(fails!), { code: 'E_ASSERT' }, fails);
  }
});

test('a thing that is not there is a no to a condition, whatever word asks; a value read off it stops the line', async () => {
  const driver = {
    kind: 'browser',
    snapshot: async () => SHOP,
    reveal: async () => {},
    act: async () => {},
  } as unknown as Driver;
  const run = (line: string) => runOnDriver(driverHost(driver, process.cwd()), line, { timeout: 0 });
  const claims = ['contains "x"', 'ends with "x"', 'loosely contains "x"', 'does not end with "x"', 'is /x/'];
  for (const claim of claims) {
    const { done } = await run(`if the "Nobody" Heading ${claim}, get "yes"`);
    assert.deepEqual(done, ['if:not held', 'skipped get'], claim);
  }
  await assert.rejects(run('if the "Nobody" Heading number is greater than 2, get "yes"'), /no Heading/);
});
