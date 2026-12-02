import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appWindowCommand, tabCommand } from './window.ts';

test('app windows use the installed Chrome or Edge with --app and their own profile', () => {
  const c = appWindowCommand('http://127.0.0.1:1/?t=x', '/p/app', [
    { channel: 'chromium', path: '/cache/chromium-1' },
    { channel: 'msedge', path: '/edge' },
  ]);
  assert.equal(c?.cmd, '/edge');
  assert.deepEqual(c?.args.slice(0, 2), ['--app=http://127.0.0.1:1/?t=x', '--user-data-dir=/p/app']);
  assert.equal(appWindowCommand('u', '/p', [{ channel: 'chromium', path: '/c' }]), undefined);
  assert.deepEqual(tabCommand('u', 'win32'), { cmd: 'cmd', args: ['/c', 'start', '', 'u'] });
  assert.deepEqual(tabCommand('u', 'linux'), { cmd: 'xdg-open', args: ['u'] });
});
