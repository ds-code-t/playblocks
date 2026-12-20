// The Mac and Linux backends' trees in the one desktop shape, checked on recorded trees through the
// same snapshot queries a test uses. The Linux backend also runs on real apps
// (src/driver-linux/linux.e2e.ts); the Mac one waits for a Mac (docs/desktop-mac.md).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { atspiToUia } from '../driver-linux/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { queryOne, Snapshot } from '../snapshot/index.ts';
import { type AxNode, axToUia } from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const CALC: AxNode = {
  id: '0',
  role: 'AXWindow',
  title: 'Calculator',
  rect: [100, 100, 230, 400],
  children: [
    { id: '0.0', role: 'AXStaticText', value: '15', rect: [110, 120, 200, 40] },
    { id: '0.1', role: 'AXButton', description: 'seven', identifier: 'Seven', rect: [110, 200, 50, 50] },
    { id: '0.2', role: 'AXCheckBox', title: 'Scientific', value: '1', rect: [110, 260, 100, 20] },
    {
      id: '0.3',
      role: 'AXTextField',
      subrole: 'AXSecureTextField',
      title: 'Password',
      value: 'x',
      rect: [110, 290, 100, 20],
    },
    {
      id: '0.4',
      role: 'AXTabGroup',
      rect: [110, 320, 200, 30],
      children: [
        { id: '0.4.0', role: 'AXRadioButton', title: 'Basic', value: '1', rect: [110, 320, 60, 30] },
        { id: '0.4.1', role: 'AXRadioButton', title: 'Programmer', value: '0', rect: [170, 320, 80, 30] },
      ],
    },
    { id: '0.5', role: 'AXWindow', subrole: 'AXDialog', title: 'Save?', rect: [150, 150, 100, 60] },
  ],
};

async function snapOf(root: ReturnType<typeof axToUia>) {
  const d = await new WindowsDriver(new RecordedUiaBackend([root]), { app: 'x' }).attach();
  return { d, snap: new Snapshot(await d.snapshot()) };
}

test('Mac: AX roles read as the same elements as on Windows', async () => {
  const { d, snap } = await snapOf(axToUia(CALC));
  assert.equal(snap.node(queryOne(snap, 'the "seven" Button').ref).role, 'button');
  assert.equal(snap.node(queryOne(snap, 'the "15" Text').ref).name, '15');
  assert.ok(snap.node(queryOne(snap, 'the "Scientific" Checkbox').ref).states.includes('checked'));
  assert.equal(snap.node(queryOne(snap, 'the "Programmer" Tab').ref).role, 'tab');
  assert.ok(snap.node(queryOne(snap, 'the "Basic" Tab').ref).states.includes('selected'));
  assert.equal(snap.node(queryOne(snap, 'the "Save?" Dialog').ref).role, 'dialog');
  // A password's value is never shown.
  assert.match(snap.file.html, /data-pb-value="\*\*\*\*\*\*"/);
  await d.act(queryOne(snap, 'the "seven" Button').ref, { pointer: 'press' });
});

test('Linux: AT-SPI roles and states read as the same elements', async () => {
  const root = atspiToUia({
    id: '0',
    role: 'frame',
    name: 'Untitled - gedit',
    rect: [0, 0, 900, 700],
    states: ['enabled', 'showing', 'visible'],
    children: [
      {
        id: '0.0',
        role: 'push button',
        name: 'Save',
        rect: [10, 10, 60, 30],
        states: ['enabled', 'showing'],
      },
      {
        id: '0.1',
        role: 'text',
        rect: [0, 50, 900, 600],
        states: ['enabled', 'showing', 'multi-line', 'focused'],
        value: 'hi',
      },
      {
        id: '0.2',
        role: 'check box',
        name: 'Wrap',
        rect: [10, 660, 60, 20],
        states: ['enabled', 'showing', 'checked'],
      },
      { id: '0.3', role: 'push button', name: 'Hidden', rect: [-100, -100, 10, 10], states: ['enabled'] },
      { id: '0.4', role: 'push button', name: 'Off', rect: [80, 10, 60, 30], states: ['showing'] },
      {
        id: '0.5',
        role: 'label',
        value: 'Ln 1, Col 3',
        rect: [700, 680, 100, 20],
        states: ['enabled', 'showing'],
      },
    ],
  });
  const { snap } = await snapOf(root);
  assert.equal(snap.node(queryOne(snap, 'the 1st Textbox').ref).value, 'hi');
  assert.ok(snap.node(queryOne(snap, 'the "Wrap" Checkbox').ref).states.includes('checked'));
  assert.ok(snap.node(queryOne(snap, 'the "Off" Button', { mode: 'full' }).ref).states.includes('disabled'));
  // Not showing: hidden, not somewhere to scroll to.
  assert.notEqual(snap.node(queryOne(snap, 'the "Hidden" Button', { mode: 'full' }).ref).level, 'visible');
  assert.equal(snap.node(queryOne(snap, 'the "Ln 1, Col 3" Text').ref).role, 'text');
});

test('the helper scripts are well formed (the JXA one parses as JavaScript; the Python one compiles)', async () => {
  const { JXA_SPEC } = await import('./index.ts');
  assert.doesNotThrow(() => new Function(JXA_SPEC.script));
  const { ATSPI_SPEC } = await import('../driver-linux/index.ts');
  const { spawnSync } = await import('node:child_process');
  const py = spawnSync('python3', ['-c', 'import ast, sys; ast.parse(sys.stdin.read())'], {
    input: ATSPI_SPEC.script,
  });
  if (py.error) return; // no Python here: nothing to check it with
  assert.equal(py.status, 0, String(py.stderr));
});

test('the helper presses the real Control key for Control and Command for Meta (keys by system)', () => {
  const jxa = readFileSync(join(import.meta.dirname, 'helper.jxa'), 'utf8');
  const mods = /const MODS = (\{[^}]*\})/.exec(jxa)?.[1] ?? '';
  assert.match(mods, /control: 'control down'/);
  assert.match(mods, /meta: 'command down'/);
  assert.doesNotMatch(jxa, /maccontrol/i);
});

test('Mac: a button with only an identifier is named from it, in words (the real Calculator)', () => {
  const ui = axToUia({
    id: '0',
    role: 'AXWindow',
    title: 'Calculator',
    rect: [0, 0, 230, 400],
    children: [
      { id: '0.0', role: 'AXButton', identifier: 'Seven', rect: [10, 10, 48, 48] },
      { id: '0.1', role: 'AXButton', identifier: 'AllClear', rect: [60, 10, 48, 48] },
      { id: '0.2', role: 'AXButton', identifier: '_NS:123', rect: [110, 10, 48, 48] },
    ],
  });
  assert.deepEqual(
    ui.children?.map((c) => c.name),
    ['Seven', 'All Clear', undefined],
  );
});

test('the Mac helper starts programs from a list of arguments, never through a shell', () => {
  const jxa = readFileSync(join(import.meta.dirname, 'helper.jxa'), 'utf8');
  assert.doesNotMatch(jxa, /doShellScript/);
  assert.match(jxa, /run\('\/usr\/bin\/open', env\.concat\(\['-a', String\(a\.app\)\], args\)\)/);
  assert.match(jxa, /\['--args'\]\.concat\(a\.args/);
  // Node parses the helper the way osascript's JavaScript does (ObjC calls are plain property reads).
  assert.doesNotThrow(() => new Function(jxa.replace(/^ObjC\.import.*$/gm, '')));
});
