import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { chromiumApp, graftPlan } from './graft.ts';

test('which launched apps get a DevTools port for the web graft (C11)', async (t) => {
  const dir = tempDir(t, 'pb-graft-');
  const electron = join(dir, 'Shop', 'Shop.exe');
  mkdirSync(join(dir, 'Shop', 'resources'), { recursive: true });
  writeFileSync(electron, '');
  writeFileSync(join(dir, 'Shop', 'resources', 'app.asar'), '');
  assert.equal(chromiumApp(electron), true);
  assert.equal(chromiumApp('google-chrome'), true);
  assert.equal(chromiumApp('msedge.exe'), true);
  assert.equal(chromiumApp('notepad.exe'), false);
  assert.equal(chromiumApp('gedit'), false);
  // Electron: the port as arguments, on 127.0.0.1; on Windows WebView2's variable too.
  const e = await graftPlan(electron, 'win32');
  assert.ok(e && e.port > 0);
  assert.deepEqual(e.args, [`--remote-debugging-port=${e.port}`, '--remote-debugging-address=127.0.0.1']);
  assert.deepEqual(e.env, { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${e.port}` });
  // A plain Windows app: only WebView2's variable (only WebView2 reads it), no arguments.
  const n = await graftPlan('notepad.exe', 'win32');
  assert.deepEqual(n?.args, []);
  assert.ok(n?.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS);
  // A plain Linux app: nothing.
  assert.equal(await graftPlan('gedit', 'linux'), undefined);
  // A browser as an app: a profile of its own.
  const c = await graftPlan('google-chrome', 'linux');
  assert.ok(c?.args.some((a) => a.startsWith('--user-data-dir=')));
});
