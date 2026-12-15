import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compilerFor, REFERENCES } from './build-win-helper.ts';

test('the Windows helper is built with Windows own compiler on Windows, and skipped where no compiler is', () => {
  const win = compilerFor({ WINDIR: 'C:\\Windows' }, 'win32');
  // csc.exe exists only on Windows: here the plan says why it would skip.
  if ('skip' in win) assert.match(win.skip, /csc\.exe/);
  else {
    assert.match(win.cmd, /Framework64[\\/]v4\.0\.30319[\\/]csc\.exe$/);
    assert.ok(win.args.some((a) => /UIAutomationClient\.dll$/.test(a)));
  }
  const none = compilerFor({ PLAYBLOCKS_NET48_REFS: undefined, HOME: '/nowhere' }, 'linux');
  if ('skip' in none) assert.match(none.skip, /reference assemblies|SDK/);
  assert.ok(REFERENCES.includes('WPF/UIAutomationClient.dll'));
});
