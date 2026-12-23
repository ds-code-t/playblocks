import assert from 'node:assert/strict';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { SessionManager } from '../agent/index.ts';
import { loadRegistry } from '../cli/index.ts';
import { invoke, type PbError, SURFACES } from '../registry/index.ts';
import { identityOf, outline, query, queryOne, replay, Snapshot } from '../snapshot/index.ts';
import {
  graphemes,
  RecordedUiaBackend,
  sendKeysChord,
  sendKeysText,
  type UiaNode,
  uiaToMarkup,
  WindowsDriver,
} from './index.ts';
import { asciiJson, helperSpawnOptions } from '../win-helper/index.ts';
import { overlaySpec, WinHelperBackend } from './winbackend.ts';

/** The Windows helper's source (src/win-helper/PlayBlocksWin.cs). */
const SOURCE = readFileSync(join(import.meta.dirname, '..', 'win-helper', 'PlayBlocksWin.cs'), 'utf8');

const fx = (n: string) => join(import.meta.dirname, 'fixtures', n);
const states = (n: string) => (JSON.parse(readFileSync(fx(n), 'utf8')) as { states: UiaNode[] }).states;

async function driver(file: string) {
  const b = new RecordedUiaBackend(states(file));
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  return { b, d };
}

test('UI Automation tree converts into canonical markup', () => {
  const c = uiaToMarkup(states('notepad.uia.json')[0]);
  const snap = new Snapshot({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html });
  assert.equal(c.viewport.width, 800);
  const close = queryOne(snap, 'the "Close" Button');
  assert.deepEqual(snap.node(close.ref).box, { x: 770, y: 0, w: 30, h: 30 });
  assert.equal(
    snap.node(close.ref).el.getAttribute('data-pb-path'),
    "/Window[@Name='Untitled - Notepad']/TitleBar[@AutomationId='TitleBar']/Button[@AutomationId='Close']",
  );
  const editor = queryOne(snap, 'the "Text Editor" Textbox');
  assert.equal(snap.node(editor.ref).value, '');
  assert.equal(queryOne(snap, 'css=[automationid="15"]').ref, editor.ref);
  assert.equal(queryOne(snap, 'the "File" Menu Item').level, 'visible');
  assert.equal(c.refs.get(close.ref), '42.1.1.3');
});

test('levels and reveal on desktop markup: collapsed items, scrolled lists, disabled, password', () => {
  const c = uiaToMarkup(states('settings.uia.json')[0]);
  const s = new Snapshot({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html });
  const lang = queryOne(s, 'the "Language" Combobox');
  assert.deepEqual(queryOne(s, 'the "Deutsch" Option').reveal, [{ action: 'expand', target: lang.ref }]);
  const devices = queryOne(s, 'the "Devices" Listbox');
  assert.equal(queryOne(s, 'the "Device 1" Option').level, 'visible');
  assert.deepEqual(queryOne(s, 'the "Device 15" Option').reveal, [
    { action: 'scroll', target: devices.ref, dx: 0, dy: 300 },
  ]);
  const docs = queryOne(s, 'the "Documents" Tree Item');
  assert.deepEqual(queryOne(s, 'the "Reports" Tree Item').reveal, [{ action: 'expand', target: docs.ref }]);
  assert.ok(s.node(queryOne(s, 'the "Apply" Button').ref).states.includes('disabled'));
  assert.equal(query(s, 'the enabled "Apply" Button').length, 0);
  assert.ok(s.node(queryOne(s, 'the unchecked "Dark mode" Checkbox').ref));
  const password = s.node(queryOne(s, 'the "Password" Textbox').ref);
  assert.deepEqual([password.secret, password.value], [true, '']);
  assert.match(outline(s), /option "Device 15" ~scroll n\d+ dy=300/);
});

test('a shut menu, a shut tree and a shut list say in nothing round them what they hold', () => {
  const text = (file: string, k: number, name: string) => {
    const c = uiaToMarkup(states(file)[k]!);
    const s = new Snapshot({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html });
    return s.nodes.find((n) => n.name === name)?.text;
  };
  assert.equal(text('notepad.uia.json', 0, 'File'), 'File');
  assert.equal(text('notepad.uia.json', 0, 'Application'), 'File Edit Help');
  assert.equal(text('notepad.uia.json', 0, 'New'), 'New');
  assert.equal(text('settings.uia.json', 0, 'Folders'), 'Documents Pictures');
  assert.doesNotMatch(text('settings.uia.json', 0, 'Settings') ?? '', /Deutsch|Reports/);
});

test('a label named "Status" shows its own caption as its text', () => {
  const root: UiaNode = {
    type: 'Window',
    name: 'Test App',
    runtimeId: '1',
    rect: [0, 0, 400, 300],
    children: [
      { type: 'Text', name: 'Status', winText: 'Saved Ada', runtimeId: '2', rect: [10, 10, 200, 20] },
    ],
  };
  const snap = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 400, height: 300 },
    html: uiaToMarkup(root).html,
  });
  const status = snap.node(queryOne(snap, 'the "Status" Text').ref);
  assert.equal(status.text, 'Saved Ada');
  assert.match(SOURCE, /WM_GETTEXT|0x000D/);
  assert.match(SOURCE, /psi\.FileName = "explorer\.exe"; psi\.Arguments = app;/);
});

test('a message box (#32770) in the app is a dialog; the app window itself never is', () => {
  const root: UiaNode = {
    type: 'Window',
    name: 'Test App',
    className: '#32770',
    runtimeId: '1',
    rect: [0, 0, 400, 300],
    enabled: false,
    children: [
      {
        type: 'Window',
        name: 'Confirm',
        className: '#32770',
        runtimeId: '2',
        rect: [100, 100, 200, 100],
        children: [{ type: 'Button', name: 'OK', runtimeId: '3', rect: [110, 160, 60, 20] }],
      },
    ],
  };
  const snap = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 400, height: 300 },
    html: uiaToMarkup(root).html,
  });
  assert.deepEqual(
    query(snap, 'Dialog', { mode: 'full' }).map((m) => m.name),
    ['Confirm'],
  );
});

test('a renamed desktop element is the same live element (its runtime id)', () => {
  const [a] = states('notepad.uia.json');
  const s1 = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 800, height: 600 },
    html: uiaToMarkup(a).html,
  });
  const changed = structuredClone(a);
  changed.children![1].children![0].automationId = undefined;
  changed.children![1].children![0].name = 'Datei';
  const m2 = uiaToMarkup(changed);
  const s2 = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 800, height: 600 },
    html: m2.html,
  });
  const m1 = uiaToMarkup(a);
  const file = queryOne(s1, 'the "File" Menu Item');
  // Renamed, its AutomationId gone: the same live element (its runtime id) is still it.
  const r = replay(s2, identityOf(s1, file.ref, { live: m1.refs.get(file.ref) }), {
    liveOf: (ref) => m2.refs.get(ref),
  });
  assert.equal(s2.node(r.ref).name, 'Datei');
  assert.equal(r.by, 'live');
  // Without the live element, its text keys still say which it is: the items inside it, which no
  // other menu item has.
  const k = replay(s2, identityOf(s1, file.ref));
  assert.equal(k.by, 'text');
  assert.equal(s2.node(k.ref).name, 'Datei');
  // Its items renamed too: nothing says it is the same one, refused, not guessed.
  const bare = structuredClone(changed);
  for (const item of bare.children![1].children![0].children ?? []) item.name = `${item.name} (2)`;
  const s3 = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 800, height: 600 },
    html: uiaToMarkup(bare).html,
  });
  assert.throws(
    () => replay(s3, identityOf(s1, file.ref)),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
});

test('actions use real input at element centers; fill uses the Value pattern', async () => {
  const { b, d } = await driver('notepad.uia.json');
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  await d.act(editor, { text: 'hello', how: 'type' });
  // The editor already has the keyboard focus: no click, which would move the caret.
  assert.deepEqual(b.calls.at(-1), { fn: 'type', args: ['hello'] });
  assert.equal(b.calls.at(-2)?.fn, 'attach');
  const after = new Snapshot(await d.snapshot());
  assert.equal(after.node(queryOne(after, 'the "Text Editor" Textbox').ref).value, 'hello');
  await d.act(queryOne(after, 'the "File" Menu Item').ref, { pointer: 'press' });
  const menu = new Snapshot(await d.snapshot());
  assert.equal(queryOne(menu, 'the "Exit" Menu Item').level, 'visible');
  await d.act(queryOne(menu, 'the "Text Editor" Textbox').ref, { text: 'x', how: 'set' });
  assert.deepEqual(b.calls.at(-1), { fn: 'setValue', args: ['42.1.3', 'x'] });
  await d.act('page', { keys: 'Control+S' });
  assert.deepEqual(b.calls.at(-1), { fn: 'keys', args: ['Control+S'] });
  await d.reveal([
    { action: 'resize', target: 'window', width: 900, height: 700 },
    { action: 'dismiss', target: 'x' },
  ]);
  assert.deepEqual(
    b.calls.slice(-2).map((c) => c.fn),
    ['resize', 'keys'],
  );
  assert.equal(await d.find("/Window[@Name='*Untitled - Notepad']/MenuBar[@AutomationId='MenuBar']/*"), 7);
  assert.ok((await d.screenshot()).length > 10);
  await assert.rejects(
    d.act('n999', { pointer: 'press' }),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
});

test('press and scroll on the settings window', async () => {
  const b = new RecordedUiaBackend(states('settings.uia.json'));
  const d = await new WindowsDriver(b, { window: 'Settings' }).attach();
  const s = new Snapshot(await d.snapshot());
  await d.act(queryOne(s, 'the "Dark mode" Checkbox').ref, { pointer: 'press' });
  assert.equal(b.calls.at(-1)?.fn, 'click');
  const list = queryOne(s, 'the "Devices" Listbox').ref;
  await d.reveal([{ action: 'scroll', target: list, dx: 0, dy: 300 }]);
  assert.deepEqual(b.calls.at(-1), { fn: 'wheel', args: [245, 220, 0, 300] });
});

test('SendKeys translation', () => {
  assert.equal(sendKeysText('a+b (c)'), 'a{+}b {(}c{)}');
  assert.equal(sendKeysChord('Control+Shift+S'), '^+s');
  assert.equal(sendKeysChord('Enter'), '{ENTER}');
  assert.equal(sendKeysChord('Alt+F4'), '%{F4}');
});

test('the same agent operations work on a desktop session (recorded Notepad)', async () => {
  const reg = await loadRegistry(['snap']);
  const sessions = new SessionManager(process.cwd());
  const b = new RecordedUiaBackend(states('notepad.uia.json'));
  sessions.adopt(await new WindowsDriver(b, { app: 'notepad.exe' }).attach());
  const run = (op: string, input: Record<string, unknown>, surface = SURFACES.agentHuman) =>
    invoke(reg, op, input, { surface, services: { registry: reg, sessions } });
  const snap = await run('snap', {});
  assert.ok(
    (snap.items as unknown[]).some((l) => typeof l === 'string' && l.includes('textbox "Text Editor"')),
  );
  const found = await run('find', { q: 'the "Text Editor" Textbox' });
  assert.match(String(found.items![0]), /textbox "Text Editor"/);
  const typed = await run('act', { action: 'type', target: 'the "Text Editor" Textbox', text: 'hello' });
  assert.ok(typed.ok, JSON.stringify(typed.err));
  assert.deepEqual(b.calls.at(-1), { fn: 'type', args: ['hello'] });
  const menu = await run('act', { action: 'click', target: 'the "File" Menu Item' });
  assert.ok(menu.ok, JSON.stringify(menu.err));
  assert.equal((await run('find', { q: 'the "Exit" Menu Item' })).items?.length, 1);
  assert.equal(
    (await run('act', { action: 'fill', target: 'the "Text Editor" Textbox', text: 'x' })).err?.code,
    'E_TIER',
  );
  assert.ok((await run('wait', { text: 'Exit' })).ok);
  assert.ok((await run('screenshot', { path: '.playblocks/test-notepad.png' })).ok);
  const stopped = await run('session.stop', {});
  assert.ok(stopped.ok);
  assert.equal(b.calls.at(-1)?.fn, 'close');
});

test('the Windows helper is its own program: started directly, over stdio pipes, without a console window', async () => {
  assert.deepEqual(helperSpawnOptions(), { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const started: { cmd: string; args: string[] }[] = [];
  const b = new WinHelperBackend({
    platform: 'win32',
    file: 'C:\\pb\\playblocks-win.exe',
    spawn: (cmd, args) => {
      started.push({ cmd, args });
      return new FakeHelper() as unknown as ChildProcessWithoutNullStreams;
    },
  });
  await b.attach({ window: 'Untitled' });
  assert.deepEqual(started, [{ cmd: 'C:\\pb\\playblocks-win.exe', args: [] }]);
  // No script host, no compiler at run time.
  const code = SOURCE.replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /powershell|csc\.exe|CSharpCodeProvider|CompileAssembly/i);
});

/** A field that loses keys and Shift the way a busy Notepad did, for the checked typing. */
class FlakyField extends RecordedUiaBackend {
  text = 'start ';
  faults: ((t: string) => string)[] = [];
  typed: string[] = [];
  /** An app that is behind: for this long after each type, the value lacks the newest characters. */
  lag = 0;
  #lagUntil = 0;
  #shown = '';
  /** What a paste puts in (the pasted text by default). */
  pasteFault?: (t: string) => string;
  value() {
    return Promise.resolve(Date.now() < this.#lagUntil ? this.#shown : this.text);
  }
  override async paste(text: string, landed?: () => Promise<void>) {
    this.text += this.pasteFault ? this.pasteFault(text) : text;
    return super.paste(text, landed);
  }
  override type(t: string) {
    this.typed.push(t);
    if (this.lag) {
      this.#shown = this.text;
      this.#lagUntil = Date.now() + this.lag;
    }
    // One Backspace removes one user-perceived character (a whole emoji), as on Windows.
    for (const ch of t) {
      if (ch === '\b') this.text = graphemes(this.text).slice(0, -1).join('');
    }
    const plain = t.replace(/\x08/g, '');
    const f = plain ? this.faults.shift() : undefined;
    this.text += f ? f(plain) : plain;
    return Promise.resolve();
  }
}

test('typing is read back: lost keys and lost Shift are fixed, and a field that never takes it fails', async () => {
  const b = new FlakyField(states('notepad.uia.json'));
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  const want = 'Hello World, a!b?c(d)e "q" {r} '.repeat(4);
  // First chunk: Shift lost on two characters; second: the end of the chunk dropped.
  b.faults.push(
    (t) => t.replace('W', 'w').replace('(', '9'),
    (t) => t.slice(0, t.length - 5),
  );
  await d.act(editor, { text: want, how: 'type' });
  assert.equal(b.text, `start ${want}`);
  assert.ok(
    b.typed.some((t) => t.startsWith('\b')),
    'wrong characters were removed with Backspace',
  );
  // A field that keeps dropping the text: act fails and says how much arrived.
  const c = new FlakyField(states('notepad.uia.json'));
  c.faults = Array.from({ length: 20 }, () => (t: string) => t.slice(0, 3));
  const d2 = await new WindowsDriver(c, { app: 'notepad.exe' }).attach();
  await d2.snapshot();
  await assert.rejects(
    d2.act(editor, { text: 'abcdefghijklmnopqrstuvwxyz', how: 'type' }),
    /typed text did not arrive: \d+ of 26/,
  );
});

test('typing counts whole characters: emoji-dense text arrives exactly, and chunks never split one', async () => {
  const b = new FlakyField(states('notepad.uia.json'));
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  const want = 'ab cd 😀 ef 👍🏽 gh 🇺🇸 ij 👨‍👩‍👧 kl é '.repeat(8);
  // Drop the last three characters of the first chunk once: the fix must remove only what is wrong.
  b.faults.push((t) => graphemes(t).slice(0, -3).join(''));
  await d.act(editor, { text: want, how: 'type' });
  assert.equal(b.text, `start ${want}`);
  for (const t of b.typed) {
    const plain = t.replace(/\x08/g, '');
    assert.equal(graphemes(plain).join(''), plain);
    assert.ok(
      !/[\ud800-\udbff]$/.test(plain),
      `a chunk ended inside an emoji: ${JSON.stringify(plain.slice(-4))}`,
    );
  }
  // Chunks start small (64 characters) and never exceed 256.
  assert.ok(graphemes(b.typed[0]).length <= 64);
  assert.ok(b.typed.every((t) => graphemes(t).length <= 256));
});

test('broken halves of an emoji in the field are removed, with the character before them', async () => {
  const b = new FlakyField(states('notepad.uia.json'));
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  const want = 'wx yz 12 ❤️ gh ij café ok 34 👨‍👩‍👧 qr st uv 🇺🇸 中 ';
  // Notepad got the flag's two low halves where the whole flag belongs (DDFA DDFA D83C DDF8),
  // and a replacement character before the family.
  b.faults.push((t) => t.replace('🇺🇸', '\udDFA\uDDFA\uD83C\uDDF8').replace('👨', '\uFFFD\uFFFD👨'));
  await d.act(editor, { text: want, how: 'type' });
  assert.equal(b.text, `start ${want}`);
  const { broken, rightPrefix } = await import('./driver.ts');
  assert.ok(broken('\uDDFA') && broken('\uFFFD') && !broken('🇺🇸'));
  // The grapheme before a broken half is not trusted either.
  assert.equal(rightPrefix(['a', 'b', '\uDDFA', 'c'], ['a', 'b', '🇺🇸', 'c']), 1);
  assert.equal(rightPrefix(['a', 'b', 'x'], ['a', 'b', 'c']), 2);
});

test('the catch-up wait: an app that is behind is waited for, not repaired', async () => {
  const b = new FlakyField(states('notepad.uia.json'));
  b.lag = 400;
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  const want = 'the quick brown fox jumps over the lazy dog. '.repeat(3);
  await d.act(editor, { text: want, how: 'type' });
  assert.equal(b.text, `start ${want}`);
  assert.ok(!b.typed.some((t) => t.includes('\b')), 'nothing was deleted: the driver waited');
});

test('chunks grow from 64 to 128 to 256 after three clean chunks each', async () => {
  const b = new FlakyField(states('notepad.uia.json'));
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  await d.act(editor, { text: 'a'.repeat(64 * 3 + 128 * 3 + 256 * 2), how: 'type' });
  assert.deepEqual(
    b.typed.map((t) => t.length),
    [64, 64, 64, 128, 128, 128, 256, 256],
  );
  // A mismatch starts again with smaller chunks.
  const c = new FlakyField(states('notepad.uia.json'));
  const d2 = await new WindowsDriver(c, { app: 'notepad.exe' }).attach();
  await d2.snapshot();
  c.faults.push(
    (t) => t,
    (t) => t,
    (t) => t,
    (t) => t.slice(0, -1),
  );
  await d2.act(editor, { text: 'b'.repeat(600), how: 'type' });
  assert.equal(c.text, `start ${'b'.repeat(600)}`);
  const lens = c.typed.filter((t) => !t.includes('\b')).map((t) => t.length);
  assert.ok(lens[4] < 128, `after a mismatch the next chunk is smaller (${lens.join(',')})`);
});

test('paste: the exact text must arrive (text already there does not count); the clipboard comes back after', async () => {
  const b = new FlakyField(states('notepad.uia.json'));
  b.text = 'hello world';
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  await d.act(editor, { text: ' ok', how: 'paste' });
  assert.equal(b.text, 'hello world ok');
  // A text put in at once where the focus is goes the same way.
  await d.act('page', { text: '!', how: 'set' });
  assert.equal(b.text, 'hello world ok!');
  const calls = b.calls.map((c) => c.fn);
  assert.ok(
    calls.indexOf('pasteDone') > calls.indexOf('paste'),
    'the clipboard is given back after the paste',
  );
  // "world" is already in the field, but the paste lost a character: an error, not ok.
  b.pasteFault = (t) => t.slice(1);
  await assert.rejects(
    d.act(editor, { text: 'world', how: 'paste' }),
    (e: PbError) => e.code === 'E_STATE' && /did not arrive as sent/.test(e.message),
  );
  assert.equal(b.calls.at(-1)?.fn, 'pasteDone', 'the clipboard is given back after a failed paste too');
});

test('a cancelled type stops between chunks', async () => {
  const b = new FlakyField(states('notepad.uia.json'));
  const d = await new WindowsDriver(b, { app: 'notepad.exe' }).attach();
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  const ctrl = new AbortController();
  const orig = b.type.bind(b);
  b.type = (t: string) => {
    ctrl.abort();
    return orig(t);
  };
  await assert.rejects(
    d.act(editor, { text: 'x'.repeat(1000), how: 'type', signal: ctrl.signal }),
    /cancelled/,
  );
  assert.equal(b.typed.length, 1);
});

test('stopping a session closes a window it launched, and leaves a window it attached to open', async () => {
  const launched = new RecordedUiaBackend(states('notepad.uia.json'));
  await (await new WindowsDriver(launched, { app: 'notepad.exe' }).attach()).close();
  assert.equal(launched.calls.at(-1)?.fn, 'close');
  const attached = new RecordedUiaBackend(states('notepad.uia.json'));
  await (await new WindowsDriver(attached, { window: 'Untitled' }).attach()).close();
  assert.equal(attached.calls.at(-1)?.fn, 'detach');
  assert.ok(!attached.calls.some((c) => c.fn === 'close'));
  // An app start that ended in a window already open (Windows 11 Notepad adds a tab to it) is not
  // launched: stopping lets it go and never closes someone's tabs.
  const merged = new RecordedUiaBackend(states('notepad.uia.json'));
  merged.preexisting = true;
  const driver = await new WindowsDriver(merged, { app: 'notepad.exe' }).attach();
  assert.equal(driver.preexisting, true);
  await driver.close();
  assert.equal(merged.calls.at(-1)?.fn, 'detach');
  assert.ok(!merged.calls.some((c) => c.fn === 'close'));
});

test('requests to the helper are plain ASCII: other characters go as \\u escapes', async () => {
  const j = asciiJson({ text: 'café 中文 😀' });
  assert.ok(/^[\x20-\x7e]*$/.test(j), j);
  assert.deepEqual(JSON.parse(j), { text: 'café 中文 😀' });
});

// A fake helper process that speaks the helper's JSON lines, so the backend's lifecycle (time
// limits, restarts, spawn errors, close) is tested on any OS.
class FakeHelper extends EventEmitter {
  stdin: PassThrough;
  stdout = new PassThrough();
  stderr = new PassThrough();
  killed = false;
  requests: { id: number; cmd: string; args: Record<string, unknown> }[] = [];
  /** Commands that never answer. */
  stuck = new Set<string>();
  constructor() {
    super();
    this.stdin = new PassThrough();
    createInterface({ input: this.stdin }).on('line', (line) => {
      const q = JSON.parse(line) as { id: number; cmd: string; args: Record<string, unknown> };
      this.requests.push(q);
      if (this.stuck.has(q.cmd)) return;
      const result = q.cmd === 'attach' ? { pid: 7, root: '1.2' } : null;
      this.stdout.write(`${JSON.stringify({ id: q.id, ok: true, result })}\n`);
    });
    this.stdin.on('finish', () => this.exit());
  }
  kill() {
    this.killed = true;
    this.exit();
    return true;
  }
  exit() {
    if (this.listenerCount('exit')) setImmediate(() => this.emit('exit', 0));
  }
}

function fakeBackend(opts: { timeout?: number } = {}) {
  const helpers: FakeHelper[] = [];
  const b = new WinHelperBackend({
    platform: 'win32',
    file: 'playblocks-win.exe',
    spawn: () => {
      const h = new FakeHelper();
      helpers.push(h);
      return h as unknown as ChildProcessWithoutNullStreams;
    },
    timeout: opts.timeout ? () => opts.timeout! : undefined,
  });
  return { b, helpers };
}

test('the desktop helper: a command that never answers fails with E_TIMEOUT and stops the helper', async () => {
  const { b, helpers } = fakeBackend({ timeout: 50 });
  await b.attach({ app: 'notepad.exe' });
  helpers[0].stuck.add('tree');
  await assert.rejects(b.tree('1.2'), (e: PbError) => e.code === 'E_TIMEOUT' && /"tree"/.test(e.message));
  assert.ok(helpers[0].killed);
});

test('the desktop helper: after it dies an attached session is dead, and input never goes to an unchecked window', async () => {
  const { b, helpers } = fakeBackend();
  await b.attach({ window: 'Untitled' });
  helpers[0].kill();
  await new Promise((r) => setImmediate(r));
  await assert.rejects(
    b.click(10, 10),
    (e: PbError) => e.code === 'E_STATE' && /start the session again/.test(e.message),
  );
  assert.equal(helpers.length, 1, 'no new helper was started for the click');
});

test('the desktop helper: a spawn failure is a PbError, not an uncaught exception', async () => {
  const failing = (code: string) =>
    new WinHelperBackend({
      platform: 'win32',
      file: 'playblocks-win.exe',
      spawn: () => {
        const h = new FakeHelper();
        setImmediate(() =>
          h.emit('error', Object.assign(new Error(`spawn playblocks-win.exe ${code}`), { code })),
        );
        h.stuck.add('attach');
        return h as unknown as ChildProcessWithoutNullStreams;
      },
    });
  await assert.rejects(
    failing('ENOENT').attach({ app: 'notepad.exe' }),
    (e: PbError) => e.code === 'E_UNSUPPORTED' && /helper is missing/.test(e.message),
  );
  // A security policy refusing the program says so and names where to allow it.
  await assert.rejects(
    failing('EACCES').attach({ app: 'notepad.exe' }),
    (e: PbError) =>
      e.code === 'E_UNSUPPORTED' && /did not let/.test(e.message) && /AppLocker/.test(e.possibleCause ?? ''),
  );
});

test('the desktop helper: stopping leaves an attached window open and ends even a stuck helper', async () => {
  const { b, helpers } = fakeBackend();
  await b.attach({ window: 'Untitled' });
  helpers[0].stuck.add('close');
  await b.close('1.2');
  assert.ok(!helpers[0].requests.some((q) => q.cmd === 'close'), 'an attached window is not closed');
  const launched = fakeBackend();
  await launched.b.attach({ app: 'notepad.exe' });
  await launched.b.close('1.2', { launched: true });
  assert.ok(launched.helpers[0].requests.some((q) => q.cmd === 'close'));
});

test('stopping a dead session still closes the window it launched (by its process)', async () => {
  const closed: number[] = [];
  const helpers: FakeHelper[] = [];
  const b = new WinHelperBackend({
    platform: 'win32',
    file: 'playblocks-win.exe',
    spawn: () => {
      const h = new FakeHelper();
      helpers.push(h);
      return h as unknown as ChildProcessWithoutNullStreams;
    },
    closePid: (pid) => closed.push(pid),
  });
  await b.attach({ app: 'notepad.exe' });
  helpers[0].kill();
  await new Promise((r) => setImmediate(r));
  await b.close('1.2', { launched: true });
  assert.deepEqual(closed, [7]);
  // A window the session only attached to is never closed, dead or not.
  const c = fakeBackend();
  await c.b.attach({ window: 'Untitled' });
  c.helpers[0].kill();
  await new Promise((r) => setImmediate(r));
  await c.b.close('1.2');
});

test('the helper: Unicode packets go one at a time, and paste keeps every clipboard format', () => {
  assert.match(SOURCE, /WaitForInputIdle/);
  assert.match(
    SOURCE,
    /Send\(list, 2, 0\);\s*Idle\(proc, 250\)/,
    'one UTF-16 unit per packet, then wait for the app',
  );
  assert.match(SOURCE, /GetFormats\(false\)/, 'every clipboard format is kept, not only text');
  assert.match(SOURCE, /case "pasteDone": PasteDone\(\);/);
  assert.doesNotMatch(
    SOURCE,
    /static void Paste\([\s\S]{0,400}Thread\.Sleep\(300\)/,
    'no fixed pause before the clipboard comes back',
  );
  // The clipboard and SendKeys need a single-threaded apartment, as PowerShell's console had.
  assert.match(SOURCE, /\[STAThread\]\s*static int Main/);
});

test('a drag reaches a window on any monitor: its points are scaled to the whole virtual desktop', () => {
  const part = SOURCE.slice(SOURCE.indexOf('public static void DragGesture'), SOURCE.indexOf('OpenProcess'));
  // SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN.
  assert.match(part, /GetSystemMetrics\(76\), vy = GetSystemMetrics\(77\), vw = GetSystemMetrics\(78\)/);
  // MOUSEEVENTF_MOVE | MOUSEEVENTF_VIRTUALDESK | MOUSEEVENTF_ABSOLUTE: without VIRTUALDESK Windows
  // maps the points onto the primary monitor.
  assert.match(part, /uint f = 0xC001;/);
});

test('the helper: JSON depth covers the tree depth, and input is refused without a window', () => {
  const tree = Number(/if \(depth < (\d+)\)/.exec(SOURCE)![1]);
  const json = Number(/RecursionLimit = (\d+)/.exec(SOURCE)![1]);
  assert.ok(2 * tree + 2 <= json, `tree depth ${tree} needs JSON depth ${2 * tree + 2}, has ${json}`);
  assert.match(SOURCE, /static void Front\(\) \{\s*Need\(\);/);
  assert.match(
    SOURCE,
    /IsIconic\(RootH\)\) \{ Input\.ShowWindow\(RootH, 9\)[\s\S]{0,400}PidOf\(Input\.GetForegroundWindow\(\)\) == RootPid/,
    'a minimized window is restored before the same-process check',
  );
  assert.match(SOURCE, /static void Hit\(int x, int y\) \{\s*Need\(\);/);
  assert.match(
    SOURCE,
    /public static void DragGesture\(/,
    'a drag injects the press, the move and the release together',
  );
  for (const cmd of ['click', 'move', 'wheel', 'keys', 'text', 'tap', 'paste']) {
    const at = SOURCE.indexOf(`case "${cmd}":`);
    assert.ok(at > 0, `the helper answers ${cmd}`);
    assert.match(
      SOURCE.slice(at, at + 200),
      /Front\(\)/,
      `${cmd} goes through Front (which refuses without a window)`,
    );
  }
});

test('WinForms controls reported as UIA Panes are typed from their window class', () => {
  const cls = (k: string) => `WindowsForms10.${k}.app.0.34f5582_r7_ad1`;
  const pane = (name: string, k: string, id: string, rect: [number, number, number, number], extra = {}) => ({
    type: 'Pane',
    name,
    className: cls(k),
    runtimeId: id,
    rect,
    ...extra,
  });
  const tree: UiaNode = {
    type: 'Window',
    name: 'PlayBlocks Test App',
    className: cls('Window.8'),
    runtimeId: '1',
    rect: [0, 0, 656, 519],
    children: [
      {
        ...pane('', 'SysTabControl32', '2', [8, 31, 640, 480]),
        children: [
          {
            ...pane('Form', 'Window.8', '3', [12, 53, 632, 454]),
            children: [
              pane('Full name', 'STATIC', '4', [28, 69, 54, 17]),
              pane('', 'EDIT', '5', [132, 65, 220, 20]),
              pane('I agree', 'BUTTON', '6', [28, 101, 58, 18], { toggle: 'Off' }),
              pane('All orders', 'BUTTON', '11', [128, 101, 80, 18], { toggle: 'Indeterminate' }),
              pane('Small', 'BUTTON', '7', [28, 133, 50, 18], { localType: 'radio button' }),
              pane('Large', 'BUTTON', '12', [88, 133, 50, 18], { localType: 'radio button', selected: true }),
              pane('', 'COMBOBOX', '8', [132, 165, 160, 21]),
              pane('', 'msctls_trackbar32', '9', [28, 201, 200, 45]),
              pane('Save', 'BUTTON', '10', [28, 253, 90, 23]),
            ],
          },
        ],
      },
    ],
  } as UiaNode;
  const { html } = uiaToMarkup(tree);
  assert.match(html, /<button\b[^>]*aria-label="Save"/);
  assert.match(html, /<input\b[^>]*type="checkbox"[^>]*aria-label="I agree"/);
  assert.match(html, /<input\b[^>]*type="radio"[^>]*aria-label="Small"/);
  assert.match(html, /<pb-text\b[^>]*aria-label="Full name"/);
  assert.match(html, /<pb-pane\b[^>]*role="combobox"/);
  assert.match(html, /<input\b[^>]*type="range"/);
  // And the steps' descriptions find them.
  const snap = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 656, height: 519 },
    html,
    meta: {},
  } as never);
  assert.equal(queryOne(snap, 'the "Save" Button').name, 'Save');
  assert.equal(queryOne(snap, 'the "I agree" Checkbox').name, 'I agree');
  assert.equal(queryOne(snap, 'the unchecked Checkbox').name, 'I agree');
  // One ticked partly is neither checked nor unchecked.
  assert.equal(queryOne(snap, 'the Checkbox that is not unchecked').name, 'All orders');
  assert.ok(outline(snap).includes('checkbox "All orders" [partly checked]'), outline(snap));
  // Windows says of a radio button that it is selected: chosen, it is checked too.
  for (const state of ['selected', 'checked', 'not unchecked', 'not unselected'])
    assert.equal(queryOne(snap, `the Radio that is ${state}`).name, 'Large', state);
  assert.ok(outline(snap).includes('Save'));
  // One label names one control: "Full name" names the field beside it, not the slider below
  // the check box and the radio.
  assert.equal(snap.nodes.find((n) => n.role === 'slider')?.name ?? '', '');
  assert.equal(snap.nodes.find((n) => n.role === 'textbox')?.name, 'Full name');
});

test('real dumps (composite corpus): classic combo box value, label colons, nowhere rects, reduced trees', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const load = (f: string) => {
    const raw = JSON.parse(readFileSync(join(import.meta.dirname, '../snapshot/corpus', f), 'utf8'));
    const c = uiaToMarkup(raw.states[0]);
    return new Snapshot({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html } as never);
  };
  const charmap = load('desktop-charmap.uia.json');
  const font = queryOne(charmap, 'the "Font" Combobox');
  assert.equal(charmap.node(font.ref).value, 'Arial', "a classic combo box's UIA name is its value");
  assert.equal(queryOne(charmap, 'the "Characters to copy" Textbox').name, 'Characters to copy');
  assert.equal(charmap.reduced, undefined);
  const gedit = load('desktop-gedit.uia.json');
  assert.equal(queryOne(gedit, 'the "Save" Button').level, 'visible', 'the copy laid out nowhere is hidden');
  const notepad = load('desktop-notepad.uia.json');
  assert.match(notepad.reduced ?? '', /looks reduced/);
  assert.throws(() => queryOne(notepad, 'the "File" Menu Item'), /looks reduced/);
});

test('helper cuts reach the snapshot as cut marks', () => {
  const c = uiaToMarkup({
    type: 'Window',
    name: 'Big',
    runtimeId: '1',
    rect: [0, 0, 400, 300],
    children: [
      { type: 'List', name: 'Rows', runtimeId: '2', rect: [0, 0, 400, 300], cut: 'children' },
      { type: 'Edit', name: 'Log', runtimeId: '3', rect: [0, 0, 100, 20], value: 'word '.repeat(120) },
    ],
  });
  const snap = new Snapshot({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html } as never);
  assert.equal(snap.nodes.find((n) => n.name === 'Rows')?.cut, 'children');
  assert.equal(snap.nodes.find((n) => n.name === 'Log')?.cut, 'value');
  assert.match(outline(snap, { mode: 'full' }), /"Rows" cut:children/);
});

test('a wait for a text reads all of a long value, and the words as they are written', async () => {
  const d = new WindowsDriver(
    new RecordedUiaBackend([
      {
        type: 'Window',
        name: 'Log',
        className: 'LogView',
        runtimeId: '1',
        rect: [0, 0, 400, 300],
        children: [
          {
            type: 'Document',
            name: 'Lines',
            runtimeId: '2',
            rect: [0, 0, 400, 200],
            value: `${'word '.repeat(200)}saved &\r\nclosed`,
          },
          { type: 'Text', name: 'Status', runtimeId: '3', rect: [0, 200, 400, 20], winText: 'All is well' },
          {
            type: 'MenuItem',
            name: 'File',
            runtimeId: '4',
            rect: [0, 220, 40, 20],
            expand: 'Collapsed',
            children: [{ type: 'MenuItem', name: 'Print', runtimeId: '5', rect: [0, 240, 40, 20] }],
          },
        ],
      },
    ]),
    { app: 'log.exe' },
  );
  await d.wait({ text: 'saved & closed' }, 0);
  await assert.rejects(d.wait({ text: 'saved & closed', gone: true }, 0), /did not disappear/);
  for (const text of ['File', 'Lines', 'All is well']) await d.wait({ text }, 0);
  // What stands in a shut menu is on no screen.
  await assert.rejects(d.wait({ text: 'Print' }, 0), /did not appear/);
  // What the window's own code calls its parts is no text of it.
  await assert.rejects(d.wait({ text: 'LogView' }, 0), /did not appear/);
});

test('MSAA roles type bare Windows Forms panes', () => {
  const cls = 'WindowsForms10.BUTTON.app.0.34f5582_r7_ad1';
  const c = uiaToMarkup({
    type: 'Window',
    name: 'Test App',
    runtimeId: '1',
    rect: [0, 0, 400, 300],
    children: [
      { type: 'Pane', name: 'I agree', className: cls, runtimeId: '2', rect: [10, 10, 60, 18], msaaRole: 44 },
      { type: 'Pane', name: 'Small', className: cls, runtimeId: '3', rect: [10, 40, 60, 18], msaaRole: 45 },
      { type: 'Pane', name: 'Save', className: cls, runtimeId: '4', rect: [10, 70, 60, 18], msaaRole: 43 },
      { type: 'Pane', name: 'Plain', className: cls, runtimeId: '5', rect: [10, 100, 60, 18] },
    ],
  });
  const snap = new Snapshot({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html } as never);
  assert.equal(snap.node(queryOne(snap, 'the "I agree" Checkbox').ref).from?.role, 'msaa');
  assert.ok(queryOne(snap, 'the "Small" Radio'));
  assert.ok(queryOne(snap, 'the "Save" Button'));
  assert.equal(
    snap.node(queryOne(snap, 'the "Plain" Button').ref).from?.role,
    'uia-class',
    'no MSAA: the class',
  );
});

test('a document with children keeps its own text as its value (children after it, not inside)', () => {
  const c = uiaToMarkup({
    type: 'Window',
    name: 'Untitled - Notepad',
    runtimeId: '1',
    rect: [0, 0, 400, 300],
    children: [
      {
        type: 'Document',
        name: 'Text editor',
        runtimeId: '2',
        rect: [0, 30, 400, 250],
        value: 'typed',
        children: [
          { type: 'ScrollBar', name: 'Horizontal Scroll Bar', runtimeId: '3', rect: [0, 260, 400, 20] },
        ],
      },
    ],
  });
  const snap = new Snapshot({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html } as never);
  assert.equal(snap.node(queryOne(snap, 'the "Text editor" Textbox').ref).value, 'typed');
  assert.ok(snap.nodes.some((n) => n.name === 'Horizontal Scroll Bar'));
});

test('the helper: one front method, a safe main window, a Store app already in front', () => {
  // Own zero-distance mouse move, then SetForegroundWindow, then a check.
  assert.match(SOURCE, /i\.u\.mi\.dwFlags = 0x0001;\s*SendInput\(1, new INPUT\[\] \{ i \}/);
  // The earlier tiers stay only as the fallback when that check fails.
  assert.match(
    SOURCE,
    /foreach \(int tier in new int\[\] \{ 1, 2, 2, 3 \}\) \{ if \(Input\.FrontTier\(RootH, tier\)\)/,
  );
  assert.match(SOURCE, /if \(Input\.Front\(RootH\)\) return;/);
  assert.match(SOURCE, /window class \{2\}\) has it/);
  assert.match(SOURCE, /the keyboard focus is in another program/);
  assert.match(SOURCE, /public static IntPtr MainWindow\(Process p\)/);
  assert.doesNotMatch(SOURCE, /FromHandle\(p\.MainWindowHandle\)/);
  assert.match(SOURCE, /Same\(w\.Current\.ClassName, "ApplicationFrameWindow"\)/);
});

test('a Windows Forms grid: Custom rows and cells read as rows and cells named by their value', () => {
  const cell = (col: string, row: number, value: string, x: number): UiaNode => ({
    type: 'Custom',
    name: `${col} Row ${row}`,
    value,
    runtimeId: `c${col}${row}`,
    rect: [x, 40 + row * 20, 100, 20],
  });
  const root: UiaNode = {
    type: 'Window',
    name: 'Test App',
    runtimeId: '1',
    rect: [0, 0, 400, 300],
    children: [
      {
        type: 'Table',
        name: 'Orders',
        runtimeId: '2',
        rect: [0, 20, 400, 100],
        children: [0, 1].map((r) => ({
          type: 'Custom',
          name: `Row ${r}`,
          runtimeId: `r${r}`,
          rect: [0, 40 + r * 20, 400, 20] as [number, number, number, number],
          children: [cell('Id', r, String(r + 1), 0), cell('Item', r, r ? 'Coffee' : 'Tea', 100)],
        })),
      },
    ],
  };
  const snap = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 400, height: 300 },
    html: uiaToMarkup(root).html,
  });
  const tea = snap.node(queryOne(snap, 'the "Tea" Cell').ref);
  assert.equal(tea.text, 'Tea');
  assert.equal(snap.ancestors(tea).find((a) => a.role === 'row')?.name, 'Row 0');
  assert.equal(query(snap, 'the "Coffee" Cell in the Row containing "2"').length, 1);
});

test('mouse paths on the desktop: horizontally first moves along the row, then down', async () => {
  const { b, d } = await driver('notepad.uia.json');
  const snap = new Snapshot(await d.snapshot());
  const file = queryOne(snap, 'the "File" Menu Item').ref;
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  await d.act(file, { pointer: 'move' });
  const at = b.calls.at(-1)!.args as number[];
  await d.act(editor, { pointer: 'move', path: 'horizontally' });
  const moves = b.calls.slice(-2).map((c) => c.args as number[]);
  assert.equal(b.calls.at(-2)!.fn, 'move');
  // The corner: the editor's x on the File item's row, then the editor itself.
  assert.equal(moves[0][1], at[1]);
  assert.equal(moves[0][0], moves[1][0]);
  await d.act(file, { pointer: 'move', path: 'vertically' });
  const v = b.calls.slice(-2).map((c) => c.args as number[]);
  assert.equal(v[0][0], moves[1][0]);
  assert.equal(v[0][1], v[1][1]);
});

test('mouse paths on the desktop follow the page rule: straight by default, a drag takes the named corner', async () => {
  const { b, d } = await driver('notepad.uia.json');
  const snap = new Snapshot(await d.snapshot());
  const file = queryOne(snap, 'the "File" Menu Item').ref;
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  // No path named: straight, one move, never row or column first.
  await d.act(file, { pointer: 'press' });
  const n = b.calls.length;
  await d.act(editor, { pointer: 'move' });
  assert.deepEqual(
    b.calls.slice(n).map((c) => c.fn),
    ['move'],
  );
  // A path with no motion of its own (a project's own adverb) goes straight too.
  const m = b.calls.length;
  await d.act(file, { pointer: 'move', path: 'diagonally' });
  assert.deepEqual(
    b.calls.slice(m).map((c) => c.fn),
    ['move'],
  );
  // The driver remembers where it put the mouse after a click too.
  await d.act(file, { pointer: 'press' });
  const at = b.calls.at(-1)!.args as number[];
  await d.act(editor, { pointer: 'move', path: 'vertically' });
  const v = b.calls.slice(-2).map((c) => c.args as number[]);
  assert.equal(v[0][0], at[0], 'down from where the click left the mouse');
  // A drag: straight by default, with the corner when a path is named.
  await d.drag!(file, { ref: editor });
  assert.equal(b.calls.at(-1)!.args.length, 4);
  await d.drag!(file, { ref: editor, path: 'horizontally' });
  const g = b.calls.at(-1)!.args as [number, number, number, number, { x: number; y: number }];
  assert.deepEqual(g[4], { x: g[2], y: g[1] });
});

// The overlay over a desktop app. The window itself is drawn by the helper on Windows (attended); here
// the driver's boxes, the helper's request and the script's window flags.
test('the overlay lines items up with elements, measured from the window; no ref goes to the corner', async () => {
  const { b, d } = await driver('notepad.uia.json');
  const snap = new Snapshot(await d.snapshot());
  const close = queryOne(snap, 'the "Close" Button');
  await d.overlay([
    { kind: 'highlight', ref: close.ref },
    { kind: 'label', ref: close.ref, text: 'Close it\there' },
    { kind: 'question', text: 'Save first?', choices: ['Yes', 'No'] },
    { kind: 'badge', ref: close.ref, n: 2 },
    { kind: 'checklist', items: [{ text: 'Open', done: true }, { text: 'Save' }] },
  ]);
  const shapes = b.overlays.at(-1)!;
  assert.deepEqual(shapes[0], { kind: 'highlight', box: [770, 0, 30, 30] });
  assert.deepEqual(shapes[1], { kind: 'label', box: [770, 0, 30, 30], text: 'Close it\there' });
  assert.deepEqual(shapes[2], { kind: 'question', text: 'Save first? (Yes / No)' });
  assert.deepEqual(shapes[3], { kind: 'badge', box: [770, 0, 30, 30], text: '2' });
  assert.deepEqual(shapes[4], { kind: 'checklist', text: '[x] Open / [ ] Save' });
  // Drawing is no input: the recorded window did not move on to its next state.
  assert.ok(!b.calls.some((c) => c.fn === 'click'));
  await d.overlay([]);
  assert.deepEqual(b.overlays.at(-1), []);
});

test('the helper gets the shapes as tab-separated lines; an empty list closes the overlay', async () => {
  assert.equal(
    overlaySpec([
      { kind: 'label', box: [10.4, 20, 30, 40], text: 'a\tb\nc' },
      { kind: 'question', text: 'Ok?' },
    ]),
    'label\t10\t20\t30\t40\ta b c\nquestion\t-1\t-1\t0\t0\tOk?',
  );
  const { b, helpers } = fakeBackend();
  await b.attach({ window: 'Untitled' });
  await b.overlay([{ kind: 'highlight', box: [1, 2, 3, 4] }]);
  await b.overlay([]);
  const sent = helpers[0].requests.filter((q) => q.cmd === 'overlay').map((q) => q.args.spec);
  assert.deepEqual(sent, ['highlight\t1\t2\t3\t4\t', '']);
});

test('the overlay window lets clicks through, stays on top, never takes the focus and follows the app', () => {
  const part = SOURCE.slice(SOURCE.indexOf('class OverlayForm'), SOURCE.indexOf('static class Overlay {'));
  // WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW
  assert.match(part, /cp\.ExStyle \|= 0x80000 \| 0x20 \| 0x8 \| 0x8000000 \| 0x80/);
  assert.match(part, /ShowWithoutActivation \{ get \{ return true; \} \}/);
  assert.match(part, /m\.Msg == 0x21\) \{ m\.Result = \(IntPtr\)3/, 'WM_MOUSEACTIVATE: MA_NOACTIVATE');
  assert.match(part, /m\.Msg == 0x84\) \{ m\.Result = \(IntPtr\)\(-1\)/, 'WM_NCHITTEST: HTTRANSPARENT');
  assert.match(part, /TransparencyKey = KeyColour/);
  assert.match(part, /timer\.Interval = 100/);
  assert.match(part, /IsIconic\(Target\)/, 'hidden while the app is minimized');
  // Windows' own compiler is C# 5: no interpolated strings anywhere in the helper.
  assert.ok(!/\$"/.test(SOURCE), 'no interpolated strings (C# 6)');
  assert.match(SOURCE, /case "overlay":/);
  assert.match(SOURCE, /case "close": \{/);
  assert.match(
    SOURCE,
    /Same\(pn, ExpectProc\)/,
    'close refuses a window that is not the program this session launched',
  );
  assert.match(
    SOURCE,
    /!string\.IsNullOrEmpty\(wname\) && Same\(pn, "ApplicationFrameHost"\)\) fresh = w;/,
    'a Store app frame can be the new window; another program cannot',
  );
});

test('the Mac and Linux helpers draw no overlay: the driver says so', async () => {
  const { HelperBackend } = await import('./helper.ts');
  const hb = Object.create(HelperBackend.prototype) as import('./backend.ts').UiaBackend;
  const d = new WindowsDriver(hb, { window: 'x' });
  await assert.rejects(d.overlay([{ kind: 'highlight' }]), (e: PbError) => e.code === 'E_UNSUPPORTED');
});

test('an option of an app is chosen by its name as it reads, whatever letters it holds', async () => {
  const option = (name: string, y: number, id: string) =>
    ({ type: 'ListItem', name, runtimeId: id, rect: [10, y, 100, 20] }) as UiaNode;
  const app = {
    type: 'Window',
    name: 'Orders',
    runtimeId: '1',
    rect: [0, 0, 400, 300],
    children: [
      {
        type: 'ComboBox',
        name: 'Team',
        runtimeId: '2',
        rect: [10, 10, 100, 20],
        children: [option('Sales', 40, '3'), option('R&D "Lab" <new>', 60, '4')],
      },
    ],
  } as UiaNode;
  const b = new RecordedUiaBackend([app]);
  const d = await new WindowsDriver(b, { app: 'orders.exe' }).attach();
  const team = queryOne(new Snapshot(await d.snapshot()), 'the "Team" Combobox');
  await d.act(team.ref, { choose: ['R&D "Lab" <new>'] });
  const clicks = b.calls.filter((c) => c.fn === 'click').map((c) => c.args.slice(0, 2));
  assert.deepEqual(clicks, [
    [60, 20],
    [60, 70],
  ]);
  await assert.rejects(d.act(team.ref, { choose: ['R&amp;D'] }), { code: 'E_NOT_FOUND' });
});
