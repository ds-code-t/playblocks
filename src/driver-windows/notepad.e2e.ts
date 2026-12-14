// The Windows driver on a real Notepad, through the CLI and the session host. Runs only on
// Windows (the Windows CI job, or a person's PC); it opens and closes a Notepad window.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { acquire, machineName } from '../steps/index.ts';

// Notepad is one window. The consumer demo holds the machine desktop lock for a whole test
// (src/steps/lock.ts). This file drives Notepad through the CLI, which does not take that lock,
// so a test here holds it until the test ends and the two wait instead of typing into one tab.
async function holdDesktop<T>(fn: () => Promise<T>): Promise<T> {
  const held = await acquire({ key: `desktop:${machineName()}` });
  try {
    return await fn();
  } finally {
    held.release();
  }
}

/** The open Notepad window's title, or "" when Notepad is not showing a window. */
async function notepadTitle(): Promise<string> {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      // No Notepad process makes PowerShell exit 1 (G-4): a clean machine is "no window", not an error.
      'Get-Process -Name Notepad -ErrorAction SilentlyContinue | ForEach-Object { $_.MainWindowTitle }; exit 0',
    ],
    { encoding: 'utf8' },
  );
  return (
    out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find(Boolean) ?? ''
  );
}

/**
 * Launch this test's own Notepad window. A Notepad window already open belongs to someone (it may
 * hold unsaved tabs), and Windows 11 Notepad would put the new tab into it, so the test is
 * skipped with that reason instead of touching, focusing or closing it (G207).
 */
async function startNotepad(
  cli: (...argv: string[]) => Promise<Envelope>,
  t: { skip(message?: string): void },
): Promise<{ launched: boolean } | undefined> {
  if (await notepadTitle()) {
    t.skip(
      'a Notepad window is already open: this test needs its own window and never touches another (G207)',
    );
    return undefined;
  }
  const start = await cli('session', 'start', '--app', 'notepad.exe');
  assert.ok(start.ok, JSON.stringify(start.err));
  return { launched: true };
}

async function snapHtml(cli: (...argv: string[]) => Promise<Envelope>, cwd: string): Promise<string> {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const snap = await cli('snap');
  assert.ok(snap.ok, JSON.stringify(snap.err));
  const first = snap.items?.[0] as { file: string } | undefined;
  assert.ok(first, 'snap returned no item');
  const file = first.file;
  return (JSON.parse(readFileSync(join(cwd, file), 'utf8')) as { html: string }).html;
}

/**
 * Stop the session. A window this test launched is closed only when it has no unsaved tab.
 * Closing a launched session always calls WindowPattern.Close (C3); that dialog discards every
 * unsaved tab, so a dirty window is left open and the host is stopped without that close (C65).
 */
async function endNotepad(
  cli: (...argv: string[]) => Promise<Envelope>,
  cwd: string,
  launched: boolean,
): Promise<void> {
  if (launched && strict) {
    let html = '';
    try {
      html = await snapHtml(cli, cwd);
    } catch {
      html = '';
    }
    if (/Modified/.test(html)) {
      const { readFileSync } = await import('node:fs');
      const { join } = await import('node:path');
      const { execFileSync } = await import('node:child_process');
      try {
        const info = JSON.parse(readFileSync(join(cwd, '.playblocks', 'host.json'), 'utf8')) as {
          pid?: number;
        };
        if (info.pid) execFileSync('taskkill', ['/PID', String(info.pid), '/F'], { stdio: 'ignore' });
      } catch {
        // The host is already gone. Notepad stays open.
      }
      return;
    }
  }
  await cli('session', 'stop', '--all');
  await cli('host', 'stop');
}

const windows = process.platform === 'win32';
// On a real desktop (a person's PC) every check is strict. The CI runner has no interactive
// desktop: its Notepad shows no value and lock keys do not toggle, so it sets PLAYBLOCKS_NO_DESKTOP=1
// and those checks are reported as diagnostics there, never skipped silently on a PC.
const strict = process.env.PLAYBLOCKS_NO_DESKTOP !== '1';

test('Notepad: typed text arrives exactly, mixed text included, and act waits for it', {
  skip: !windows,
}, async (t) => {
  await holdDesktop(async () => {
    const cwd = tempDir(t, 'pb-notepad-');
    const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
    const ok = async (...argv: string[]) => {
      const e = await cli(...argv);
      assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
      return e;
    };
    let launched = false;
    let ownTab = false;
    try {
      const own = await startNotepad(cli, t);
      if (!own) return;
      launched = own.launched;
      // Windows 11 Notepad is one window for every tab. Type into a tab this test opened,
      // never the tab that already had the focus (Dan, 2026-12-05; C65).
      if (strict) {
        const before = (await snapHtml(cli, cwd)).match(/<pb-tab\b/g)?.length ?? 0;
        await ok('step', 'press "Control+N"', '--timeout', '8000');
        const after = (await snapHtml(cli, cwd)).match(/<pb-tab\b/g)?.length ?? 0;
        assert.ok(after > before, 'Control+N did not open a tab of our own');
        ownTab = true;
      }
      // The editor: Notepad 11's "Text editor" textbox, classic Notepad's Edit control (a Document,
      // or a bare Pane on the CI runner, whose session gives UI Automation a reduced tree).
      const editor = async (): Promise<{ ref: string; value?: string }> => {
        const lines = (await ok('snap')).items as unknown[];
        const file = (lines[0] as { file: string }).file;
        const { readFileSync } = await import('node:fs');
        const { join } = await import('node:path');
        const html = (JSON.parse(readFileSync(join(cwd, file), 'utf8')) as { html: string }).html;
        const m =
          /<(?:input|textarea)\b[^>]*?data-pb-id="(n\d+)"/.exec(html) ??
          /data-pb-id="(n\d+)"[^>]*class="(?:Edit|RichEditD2DPT)"/.exec(html);
        if (!m) assert.fail(`no editor in the snapshot: ${html.slice(0, 2000)}`);
        const node = (await ok('snapshot', 'node', file, m[1])).items?.[0] as { value?: string };
        return { ref: m[1], value: node?.value };
      };
      let e = await editor();
      await ok('act', 'clear', e.ref);
      // R1: "abc def ghi" came out as "abc iiiiiii" when Notepad was busy after the space.
      const text = 'abc def ghi, Hello World! 123 café 中文 ok';
      await ok('act', 'type', e.ref, '--text', text);
      // Round 5: emoji-dense text (counting UTF-16 units deleted a good character per emoji).
      const emoji = 'ab cd 😀 ef 👍🏽 gh 🎉 ij é 中 '.repeat(8);
      await ok('act', 'clear', e.ref);
      await ok('act', 'type', e.ref, '--text', emoji);
      const afterEmoji = await editor();
      if (strict) assert.notEqual(afterEmoji.value, undefined, 'the editor exposes its value on a desktop');
      // The runner's reduced session can show the editor's value as empty while nothing is typed in
      // it (with UI Automation's client-side providers loaded, R14-5): there, no value means none.
      const seen = (v: string | undefined) => (strict ? v !== undefined : !!v);
      if (seen(afterEmoji.value)) assert.equal((afterEmoji.value ?? '').replace(/\r/g, ''), emoji);
      // Round 6: emoji every few characters, with flags, skin tones, a family and a heart with VS16.
      const dense = 'wx yz 12 中文 go ❤️ gh ij café ok 34 👨‍👩‍👧 qr st uv 🇺🇸 中 '.repeat(4);
      await ok('act', 'clear', e.ref);
      await ok('act', 'type', e.ref, '--text', dense);
      const afterDense = await editor();
      if (seen(afterDense.value)) assert.equal((afterDense.value ?? '').replace(/\r/g, ''), dense);
      // Paste: long text at once, read back by the driver.
      await ok('act', 'clear', e.ref);
      await ok('act', 'paste', e.ref, '--text', emoji);
      await ok('act', 'clear', e.ref);
      await ok('act', 'type', e.ref, '--text', text);
      e = await editor();
      if (!seen(e.value)) {
        // No Value pattern here (the CI runner's reduced tree): the typing path ran; the read-back
        // is checked on a real desktop, where this is a failure.
        assert.ok(!strict, 'the editor exposes no value');
        t.diagnostic('the editor exposes no value here (PLAYBLOCKS_NO_DESKTOP=1); read-back skipped');
        return;
      }
      assert.equal((e.value ?? '').replace(/\r/g, ''), text);
      // A longer text is all there when act returns: act reads the whole field back after every
      // chunk and fails if any of it is missing, so its success is the check. A snapshot keeps the
      // first 500 characters of a value (as for pages), so that is what can be compared here (R15-2:
      // the 900-character text looked cut at 500 because the snapshot's copy is).
      await ok('act', 'clear', e.ref);
      const long = 'the quick brown fox jumps over the lazy dog. '.repeat(20);
      await ok('act', 'type', e.ref, '--text', long);
      e = await editor();
      assert.equal((e.value ?? '').replace(/\r/g, ''), long.slice(0, 500));
      await ok('act', 'clear', e.ref);
    } finally {
      // Control+W closes the tab this test opened. Don't save answers that tab only.
      if (ownTab) {
        await cli('step', 'press "Control+W"', '--timeout', '4000');
        await cli('step', 'click the "Don\'t save" Button', '--timeout', '2000');
      }
      await endNotepad(cli, cwd, launched);
    }
  });
});

test('lock keys are real key presses: Caps Lock toggles and is put back', { skip: !windows }, async (t) => {
  await holdDesktop(async () => {
    const { execFileSync } = await import('node:child_process');
    const caps = () =>
      execFileSync('powershell.exe', ['-NoProfile', '-Command', '[Console]::CapsLock'], {
        encoding: 'utf8',
      }).trim();
    const cwd = tempDir(t, 'pb-locks-');
    const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
    let launched = false;
    try {
      const own = await startNotepad(cli, t);
      if (!own) return;
      launched = own.launched;
      const before = caps();
      const pressed = await cli('act', 'press', 'page', '--key', 'CapsLock');
      assert.ok(pressed.ok, JSON.stringify(pressed.err));
      const toggled = caps();
      // Each press must change the state: "back where it was" after two presses would also pass if
      // neither press did anything.
      if (strict) assert.notEqual(toggled, before, 'the first press toggled Caps Lock');
      else if (toggled === before) t.diagnostic('Caps Lock did not toggle (PLAYBLOCKS_NO_DESKTOP=1)');
      assert.ok((await cli('act', 'press', 'page', '--key', 'capslock')).ok);
      const again = caps();
      if (strict) assert.notEqual(again, toggled, 'the second press toggled it back');
      assert.equal(again, before, 'pressed twice, Caps Lock is back where it was');
    } finally {
      await endNotepad(cli, cwd, launched);
    }
  });
});

test('outcome verbs on a real window: maximize, minimize and close Notepad by its title bar', {
  skip: !windows,
}, async (t) => {
  await holdDesktop(async () => {
    const cwd = tempDir(t, 'pb-outcome-');
    const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
    let launched = false;
    try {
      const own = await startNotepad(cli, t);
      if (!own) return;
      launched = own.launched;
      if (strict) {
        // Notepad is one window for the whole machine. A modified tab is someone's text.
        // Closing the window, or answering Don't save, would discard every such tab (C64).
        // The close check runs only when the window is a clean Untitled.
        const html = await snapHtml(cli, cwd);
        const titles = [...html.matchAll(/<pb-window[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
        assert.ok(
          titles.length === 1 && titles[0] === 'Untitled - Notepad' && !/Modified/.test(html),
          'Notepad has unsaved tabs; the close check will not discard them',
        );
      }
      for (const step of [
        'maximize the "Untitled - Notepad" Window',
        'minimize the "Untitled - Notepad" Window',
        'close the "Untitled - Notepad" Window',
      ]) {
        const e = await cli('step', step, '--timeout', '8000');
        // The CI runner has no interactive desktop (its tree has no title bar): a diagnostic there.
        if (strict) assert.ok(e.ok, `${step}: ${JSON.stringify(e.err)}`);
        else if (!e.ok) t.diagnostic(`${step}: ${JSON.stringify(e.err)} (PLAYBLOCKS_NO_DESKTOP=1)`);
      }
    } finally {
      await endNotepad(cli, cwd, launched);
    }
  });
});
