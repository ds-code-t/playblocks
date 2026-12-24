// A long value in an app's window: a step reads all of it, as on a page, and what is kept of the window
// holds its beginning alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentScope, withScope } from '../data/index.ts';
import { addSecret } from '../template/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

type Node = RecordedUiaBackend['states'][number];

const LINE = 'one more line of the log, ';
const LONG = LINE.repeat(40);
const TOKEN = 'x'.repeat(2500);

const at = (i: number, type: string, more: Partial<Node>): Node => ({
  type,
  runtimeId: `1.${i}`,
  rect: [10, 40 * i, 300, 24],
  ...more,
});
const window: Node = {
  ...at(0, 'Window', { name: 'Log' }),
  rect: [0, 0, 800, 600],
  children: [
    at(1, 'Edit', { name: 'Name', value: `${LONG}done` }),
    at(2, 'Document', { name: 'Notes', value: `${LONG}\r\ndone` }),
    at(3, 'Edit', { name: 'Token', value: TOKEN }),
    at(4, 'ComboBox', { name: 'Kind', value: `${LONG}done` }),
    // A classic combo box says what is chosen in it as its name.
    at(5, 'Pane', { className: 'COMBOBOX', name: `${LONG}done` }),
    at(6, 'DataGrid', {
      name: 'Orders',
      children: [
        at(6, 'Custom', {
          runtimeId: '1.6.1',
          localType: 'row',
          name: 'Row 0',
          children: [
            at(6, 'Custom', {
              runtimeId: '1.6.2',
              localType: 'cell',
              name: 'Note Row 0',
              value: `${LONG}done`,
            }),
          ],
        }),
      ],
    }),
    at(7, 'Text', { name: 'Status', winText: `${LONG}done` }),
    // Windows gives no value for one, whatever stands in it.
    at(8, 'Edit', { name: 'Password', password: true }),
  ],
};

const opened = async () =>
  driverHost(await new WindowsDriver(new RecordedUiaBackend([window]), { app: 'log.exe' }).attach());

test("a check reads the whole of what an app's field, document, list, cell or label says", async () => {
  const h = await opened();
  const run = (line: string) => runOnDriver(h, line, { timeout: 0 });
  for (const thing of [
    'the "Name" Textbox',
    'the "Notes" Textbox',
    'the "Kind" Dropdown',
    'the 2nd Dropdown',
    'the 1st Cell',
    'the "Status" Text',
  ]) {
    await run(`ensure ${thing} contains "done"`);
    await assert.rejects(run(`ensure ${thing} does not contain "done"`), /done/, thing);
  }
  await run('ensure the "Name" Textbox text ends with "done"');
  // A failure says how it begins and how long it is.
  await assert.rejects(run('ensure the "Name" Textbox is "done"'), /one more line .*…" \(1044 letters\)/);
});

test('a value of one long word is that word, and what is saved of a field is all of it', async () => {
  const h = await opened();
  await withScope('test', 'long values in an app', async () => {
    const run = (line: string) => runOnDriver(h, line, { timeout: 0 });
    currentScope().set('token', TOKEN);
    await run('ensure the "Token" Textbox is "{{token}}"');
    await assert.rejects(run('ensure the "Token" Textbox is "…"'), /2500 letters/);
    await run('save the "Name" Textbox as "name"');
    assert.equal(`${currentScope().get('name')}`, `${LONG}done`);
    await run('click the "Name" Textbox as "box"');
    await run('ensure "{{box.value}}" contains "done"');
  });
});

test('what is kept of the window holds the beginning of a long value and says how long it is', async () => {
  const h = await opened();
  const { file, nodes } = await h.snap();
  const name = nodes.find((n) => n.name === 'Name')!;
  assert.match(name.value ?? '', /^one more line .*log, one$/);
  assert.ok(name.value!.length <= 500, `${name.value!.length} letters`);
  assert.deepEqual([name.cut, name.valueLength], ['value', 1044]);
  assert.ok(!JSON.stringify(file).includes(TOKEN.slice(0, 600)));
});

test('what stands in a password box of an app is told by nobody, so no check of it holds or fails', async () => {
  const h = await opened();
  const run = (line: string) => runOnDriver(h, line, { timeout: 0 });
  const box = 'the "Password" Textbox';
  for (const line of [
    `ensure ${box} is ""`,
    `ensure ${box} is empty`,
    `ensure ${box} is not empty`,
    `ensure ${box} is blank`,
    `ensure ${box} is filled`,
    `ensure ${box} contains "x"`,
    `ensure ${box} does not contain "x"`,
    `ensure ${box} is not "x"`,
    `if ${box} is empty, click the "Name" Textbox`,
  ])
    await assert.rejects(
      run(line),
      /cannot tell .*an app says to nobody what stands in its password box/,
      line,
    );
  // Dots are no words, so every Text of the window can be asked, and a loop goes over the box.
  await run('ensure no Text contains "hunter2", then ensure any Text contains "done"');
  await run('ensure exactly 4 Textboxes are visible, then for every Textbox, click it');
  // It is there, it is a field, and a person types in it.
  await run(`ensure ${box} is visible`);
  await run(`ensure ${box} is enabled`);
  await run('ensure the "Name" Textbox is filled');
  await run('ensure exactly 4 Textboxes are visible');
  await withScope('test', 'a password box', async () => {
    await run(`click ${box} as "box"`);
    await run('ensure {{box}} is visible, then enter "x" into {{box}}');
    await assert.rejects(run('ensure {{box}} is ""'), /cannot tell the value/);
    const { saved } = await run(`save ${box} as "typed"`);
    assert.match(saved.typed!, /^cannot tell the value of this textbox/);
    await assert.rejects(run('ensure "{{typed}}" is ""'), /cannot tell the value/);
    // Kept as a secret, there is nothing to mask.
    addSecret(currentScope().get('typed'));
  });
});

test('a reply says how a long value begins and how long it is, and the test keeps all of it', async () => {
  const h = await opened();
  await withScope('test', 'long replies', async () => {
    const run = (line: string) => runOnDriver(h, line, { timeout: 0 });
    const { saved } = await run('save the "Name" Textbox as "name"');
    assert.match(saved.name!, /^"one more line .*…" \(1044 letters\)$/);
    assert.ok(saved.name!.length < 540, saved.name);
    assert.equal(`${currentScope().get('name')}`, `${LONG}done`);
    for (const line of ['log "{{name}}"', 'get "{{name}}"']) {
      const { done } = await run(line);
      assert.match(done.at(-1)!, /^\w+: "one more line .*…" \(1044 letters\)$/, line);
    }
    // A short one stands as it is.
    assert.equal((await run('save the "Kind" Dropdown\'s label as "of"')).saved.of, 'Kind');
  });
});
