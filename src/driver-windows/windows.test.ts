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
import { PowerShellUiaBackend, SCRIPT, uiaHelperArgs, uiaScriptPath, uiaSpawnOptions } from './powershell.ts';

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
  assert.equal(queryOne(snap, 'the "File" Menu item').level, 'visible');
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
  const docs = queryOne(s, 'the "Documents" Tree item');
  assert.deepEqual(queryOne(s, 'the "Reports" Tree item').reveal, [{ action: 'expand', target: docs.ref }]);
  assert.ok(s.node(queryOne(s, 'the "Apply" Button').ref).states.includes('disabled'));
  assert.equal(query(s, 'the enabled "Apply" Button').length, 0);
  assert.ok(s.node(queryOne(s, 'the unchecked "Dark mode" Checkbox').ref));
  assert.ok(!c.html.includes('secret'));
  assert.match(outline(s), /option "Device 15" ~scroll n\d+ dy=300/);
});

test('native path identity survives renamed elements', () => {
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
  const s2 = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 800, height: 600 },
    html: uiaToMarkup(changed).html,
  });
  const file = queryOne(s1, 'the "File" Menu item');
  const r = replay(s2, identityOf(s1, file.ref));
  assert.equal(s2.node(r.ref).name, 'Datei');
  assert.ok(['visual', 'structure', 'native'].includes(r.strategy));
});

test('actions use real input at element centers; fill uses the Value pattern', async () => {
  const { b, d } = await driver('notepad.uia.json');
  const snap = new Snapshot(await d.snapshot());
  const editor = queryOne(snap, 'the "Text Editor" Textbox').ref;
  await d.act(editor, { name: 'type', text: 'hello' });
  // The editor already has the keyboard focus: no click, which would move the caret.
  assert.deepEqual(b.calls.at(-1), { fn: 'type', args: ['hello'] });
  assert.equal(b.calls.at(-2)?.fn, 'attach');
  await assert.rejects(d.act(editor, { name: 'type' }), /needs the text/);
  const after = new Snapshot(await d.snapshot());
  assert.equal(after.node(queryOne(after, 'the "Text Editor" Textbox').ref).value, 'hello');
  await d.act(queryOne(after, 'the "File" Menu item').ref, { name: 'click' });
  const menu = new Snapshot(await d.snapshot());
  assert.equal(queryOne(menu, 'the "Exit" Menu item').level, 'visible');
  await d.act(queryOne(menu, 'the "Text Editor" Textbox').ref, { name: 'fill', text: 'x' });
  assert.deepEqual(b.calls.at(-1), { fn: 'setValue', args: ['42.1.3', 'x'] });
  await d.act('page', { name: 'press', key: 'Control+S' });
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
  await assert.rejects(d.act('n999', { name: 'click' }), (e: { code: string }) => e.code === 'E_STALE_REF');
});

test('check, select, and scroll on the settings window', async () => {
  const b = new RecordedUiaBackend(states('settings.uia.json'));
  const d = await new WindowsDriver(b, { window: 'Settings' }).attach();
  const s = new Snapshot(await d.snapshot());
  await d.act(queryOne(s, 'the "Dark mode" Checkbox').ref, { name: 'check' });
  assert.equal(b.calls.at(-1)?.fn, 'click');
  const n = b.calls.length;
  await d.act(queryOne(s, 'the "Dark mode" Checkbox').ref, { name: 'uncheck' });
  assert.equal(b.calls.length, n, 'already unchecked: no click');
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
  const menu = await run('act', { action: 'click', target: 'the "File" Menu item' });
  assert.ok(menu.ok, JSON.stringify(menu.err));
  assert.equal((await run('find', { q: 'the "Exit" Menu item' })).items?.length, 1);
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

test('the PowerShell helper runs the script over stdio pipes without a console window', () => {
  assert.deepEqual(uiaSpawnOptions(), { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  assert.deepEqual(uiaHelperArgs('uia.ps1').slice(-2), ['-File', 'uia.ps1']);
  assert.ok(uiaHelperArgs('uia.ps1').includes('-NonInteractive'));
});

test('the helper script has no two variables that differ only in case (PowerShell treats them as one)', () => {
  const seen = new Map<string, string>();
  for (const [, name] of SCRIPT.replace(/#.*$/gm, '').matchAll(/\$([A-Za-z_]\w*)/g)) {
    const other = seen.get(name.toLowerCase());
    assert.ok(!other || other === name, `$${other} and $${name} are the same PowerShell variable`);
    seen.set(name.toLowerCase(), name);
  }
});

test('the helper script lives in one fixed per-user folder, named by its content', () => {
  const p = uiaScriptPath({ LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local' });
  assert.match(p.replaceAll('\\', '/'), /AppData\/Local\/playblocks\/uia\/uia-[0-9a-f]{12}\.ps1$/);
  assert.equal(p, uiaScriptPath({ LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local' }));
});

/** A field that loses keys and Shift the way a busy Notepad did, for the checked typing. */
class FlakyField extends RecordedUiaBackend {
  text = 'start ';
  faults: ((t: string) => string)[] = [];
  typed: string[] = [];
  value() {
    return Promise.resolve(this.text);
  }
  override type(t: string) {
    this.typed.push(t);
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
  await d.act(editor, { name: 'type', text: want });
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
    d2.act(editor, { name: 'type', text: 'abcdefghijklmnopqrstuvwxyz' }),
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
  await d.act(editor, { name: 'type', text: want });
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
    d.act(editor, { name: 'type', text: 'x'.repeat(1000), signal: ctrl.signal }),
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
});

test('requests to the helper are plain ASCII: other characters go as \\u escapes', async () => {
  const { asciiJson } = await import('./powershell.ts');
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
  const b = new PowerShellUiaBackend({
    platform: 'win32',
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
  const b = new PowerShellUiaBackend({
    platform: 'win32',
    spawn: () => {
      const h = new FakeHelper();
      setImmediate(() =>
        h.emit('error', Object.assign(new Error('spawn powershell.exe ENOENT'), { code: 'ENOENT' })),
      );
      h.stuck.add('attach');
      return h as unknown as ChildProcessWithoutNullStreams;
    },
  });
  await assert.rejects(b.attach({ app: 'notepad.exe' }), (e: PbError) => e.code === 'E_UNSUPPORTED');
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

test('the helper script: JSON depth covers the tree depth, and input is refused without a window', () => {
  const tree = Number(/\$depth -lt (\d+)/.exec(SCRIPT)![1]);
  const json = Number(/ConvertTo-Json -Depth (\d+)/.exec(SCRIPT)![1]);
  assert.ok(2 * tree + 2 <= json, `tree depth ${tree} needs JSON depth ${2 * tree + 2}, has ${json}`);
  assert.match(SCRIPT, /function Front \{\s*Need/);
  assert.match(SCRIPT, /function Hit\(\$x, \$y\) \{\s*Need/);
  for (const cmd of ['click', 'move', 'wheel', 'keys', 'text', 'tap', 'paste']) {
    const body = new RegExp(`'${cmd}' \\{([^\\n]*)`).exec(SCRIPT)?.[1] ?? '';
    const next = SCRIPT.slice(SCRIPT.indexOf(`'${cmd}' {`), SCRIPT.indexOf(`'${cmd}' {`) + 200);
    assert.ok(
      /Front/.test(body) || /Front/.test(next),
      `${cmd} goes through Front (which refuses without a window)`,
    );
  }
});
