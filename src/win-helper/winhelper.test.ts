import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { PbError } from '../registry/index.ts';
import { tempDir } from '../../scripts/testkit.ts';
import { asciiJson, HELPER_FILE, helperExe, helperOnce, missingHelper, startFailure } from './index.ts';

const SOURCE = readFileSync(join(import.meta.dirname, 'PlayBlocksWin.cs'), 'utf8');
const code = SOURCE.replace(/\/\/.*$/gm, '');

test('the helper is found beside the module in the package, else in the repository build', (t) => {
  const root = tempDir(t, 'pb-winhelper-');
  const here = join(root, 'src', 'win-helper');
  mkdirSync(here, { recursive: true });
  assert.equal(helperExe(here), join(here, HELPER_FILE), 'nothing built: the packaged place');
  mkdirSync(join(root, 'dist', 'win-helper'), { recursive: true });
  writeFileSync(join(root, 'dist', 'win-helper', HELPER_FILE), '');
  assert.equal(helperExe(here), join(root, 'dist', 'win-helper', HELPER_FILE));
  writeFileSync(join(here, HELPER_FILE), '');
  assert.equal(helperExe(here), join(here, HELPER_FILE));
});

test('a missing or blocked helper says which and what to do', () => {
  assert.match(missingHelper('x.exe').message, /missing \(x\.exe\)/);
  const blocked = startFailure('EACCES', 'spawn EACCES', 'x.exe');
  assert.equal(blocked.code, 'E_UNSUPPORTED');
  assert.match(blocked.possibleCause ?? '', /not signed.*AppLocker.*hash or path/);
  assert.match(blocked.message, /browser tests do not/);
  assert.equal(startFailure('ENOENT', '', 'x.exe').message, missingHelper('x.exe').message);
  assert.equal(startFailure('EPIPE', 'broken', 'x.exe').code, 'E_IO');
});

test('requests to the helper are plain ASCII: other characters go as \\u escapes', () => {
  const j = asciiJson({ text: 'café 中文 😀' });
  assert.ok(/^[\x20-\x7e]*$/.test(j), j);
  assert.deepEqual(JSON.parse(j), { text: 'café 中文 😀' });
});

test('a one-shot command: one request line in, one reply line out', () => {
  const sent: string[] = [];
  const run = (_file: string, line: string) => {
    sent.push(line);
    return { out: `${JSON.stringify({ id: 1, ok: true, result: [{ width: 1920 }] })}\r\n` };
  };
  const r = helperOnce<{ width: number }[]>('screens', {}, { run, platform: 'win32' });
  assert.deepEqual(r, [{ width: 1920 }]);
  assert.deepEqual(JSON.parse(sent[0]), { id: 1, cmd: 'screens', args: {} });
  assert.throws(
    () =>
      helperOnce(
        'proxy',
        {},
        { run: () => ({ out: '{"id":1,"ok":false,"error":"denied"}' }), platform: 'win32' },
      ),
    (e: PbError) => e.code === 'E_STATE' && /denied/.test(e.message),
  );
  assert.throws(
    () => helperOnce('proxy', {}, { run: () => ({ out: '', code: 'EPERM', error: 'x' }), platform: 'win32' }),
    (e: PbError) => /did not let/.test(e.message),
  );
  assert.throws(
    () => helperOnce('screens', {}, { platform: 'linux' }),
    (e: PbError) => e.code === 'E_UNSUPPORTED',
  );
});

test('the helper source is C# 5, so Windows own compiler builds it', () => {
  assert.doesNotMatch(code, /\$"/, 'no interpolated strings (C# 6)');
  assert.doesNotMatch(code, /\?\.[A-Za-z]/, 'no null-conditional access (C# 6)');
  assert.doesNotMatch(code, /\bnameof\(/, 'no nameof (C# 6)');
  assert.doesNotMatch(code, /\bout var\b/, 'no out variables (C# 7)');
});

test('the helper answers every command the desktop backend sends, plus the machine commands', () => {
  for (const cmd of [
    'attach',
    'tree',
    'click',
    'move',
    'drag',
    'wheel',
    'keys',
    'text',
    'value',
    'paste',
    'pasteDone',
    'front',
    'tap',
    'hasFocus',
    'setValue',
    'focus',
    'resize',
    'ocr',
    'ocrfile',
    'screenshot',
    'mainwindow',
    'windowinfo',
    'windowshot',
    'overlay',
    'close',
    'screens',
    'proxy',
    'autostart',
  ])
    assert.match(code, new RegExp(`case "${cmd}":`), cmd);
  // Nothing written to disk, no script host, no compiler at run time.
  assert.doesNotMatch(code, /powershell|cmd\.exe|csc\.exe|CSharpCodeProvider|File\.Write/i);
  // A login start asks for no administrator rights: the user's own token, least privilege.
  assert.match(code, /<RunLevel>LeastPrivilege<\/RunLevel>/);
  assert.match(code, /"RegisterTask", name, xml, 6, null, null, 3, null/);
});
