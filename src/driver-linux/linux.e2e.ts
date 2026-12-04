// The Linux desktop backend on real apps (Phase 64): gedit through AT-SPI, as a desktop app in a
// saved test (apps are contexts like browsers) and through the Workbench's session tools. Runs where
// there is an X display with the accessibility bus and gedit (the CI's Linux job starts them:
// xvfb-run and dbus-run-session); elsewhere it is skipped and says why.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { atspiPython } from './index.ts';

const why = (() => {
  if (process.platform !== 'linux') return 'not Linux';
  if (!process.env.DISPLAY) return 'no X display (DISPLAY)';
  if (!process.env.DBUS_SESSION_BUS_ADDRESS) return 'no session bus (dbus-run-session)';
  if (spawnSync(atspiPython(), ['-c', 'import gi'], { timeout: 10_000 }).status !== 0)
    return 'no AT-SPI for Python';
  if (spawnSync('which', ['gedit']).status !== 0) return 'no gedit';
  return '';
})();

test('Linux: gedit as an app in a saved test', { skip: why || false }, async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'd.spec.ts': `import { pb, test } from 'playblocks';
test('desktop', async () => {
  await pb('open the "Text Editor" App');
  await pb('ensure "{{$APP.program}}" is "gedit", then ensure "{{$APP.title}}" contains "gedit"');
  await pb('type "hello from PlayBlocks"');
  await pb('ensure the 1st Textbox has value "hello from PlayBlocks"');
  // Characters off the keyboard map, several in a row (round 8, R8-1).
  await pb('press "Control+A", then press "Delete"');
  await pb('type "Grüße — naïve café 👍"');
  await pb('ensure the 1st Textbox has value "Grüße — naïve café 👍"');
  await pb('click the 1st "Menu" Button, then ensure the "Save As…" Button is visible');
  await pb('press "Escape", then ensure the "Save As…" Button is not visible');
  await pb('close the App, then ensure "{{$count($APPS)}}" is "0"');
});
`,
  });
  const s = await runTests(dir, {}).catch((e) => {
    for (const l of readdirSync(join(dir, 'playblocks-results')).filter((x) => !x.startsWith('.')))
      for (const d of readdirSync(join(dir, 'playblocks-results', l)))
        try {
          console.log(
            readFileSync(join(dir, 'playblocks-results', l, d, 'record.json'), 'utf8').slice(0, 3000),
          );
        } catch {}
    throw e;
  });
  assert.equal(s.passed, 1);
});

test('Linux: a desktop session through the CLI (snap, find, step)', { skip: why || false }, async (t) => {
  const cwd = tempDir(t, 'pb-linux-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const ok = async (...argv: string[]) => {
    const e = await cli(...argv);
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return e.items ?? [];
  };
  try {
    await ok('session', 'start', '--app', 'gedit');
    const lines = (await ok('snap')) as unknown[];
    assert.ok(
      lines.some((l) => typeof l === 'string' && /button "Save"/.test(l)),
      JSON.stringify(lines).slice(0, 800),
    );
    await ok('step', 'type "abc", then ensure the 1st Textbox has value "abc"');
    const shot = await cli('screenshot');
    assert.ok(shot.ok || shot.err?.code === 'E_UNKNOWN_OP', JSON.stringify(shot.err));
  } finally {
    await cli('session', 'stop', '--all');
    // The host the CLI started for the session goes too (round 8, R8-8).
    await cli('host', 'stop');
  }
});
