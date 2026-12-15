import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { PbError } from '../registry/index.ts';
import {
  forTarget,
  LOCAL_OS,
  local,
  osOf,
  pathKind,
  pathProblem,
  programFor,
  relativePosix,
  toPosix,
  windowsCommandLine,
} from './index.ts';

/** Windows' own reading of a command line (CommandLineToArgvW's rules), to check the quoting. */
function argv(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < line.length) {
    while (line[i] === ' ' || line[i] === '\t') i++;
    if (i >= line.length) break;
    let arg = '';
    let quoted = false;
    for (; i < line.length; i++) {
      const c = line[i];
      if (c === '\\') {
        let n = 0;
        while (line[i] === '\\') {
          n++;
          i++;
        }
        if (line[i] === '"') {
          arg += '\\'.repeat(n >> 1);
          if (n % 2) arg += '"';
          else quoted = !quoted;
        } else {
          arg += '\\'.repeat(n);
          i--;
        }
      } else if (c === '"') quoted = !quoted;
      else if ((c === ' ' || c === '\t') && !quoted) break;
      else arg += c;
    }
    out.push(arg);
  }
  return out;
}

/** Deliberately awkward paths: spaces, &, %, quotes, a trailing backslash, accents, an emoji. */
const NASTY = [
  'C:\\R&D\\Dan\'s "test" files\\report (final).pdf',
  'C:\\Program Files\\100% done\\a^b!c.txt',
  'C:\\ends with a slash\\',
  'Ünïcödé café 😀.txt',
  '--user-data-dir=C:\\Users\\Dan Smith\\Temp\\pb',
  '',
];

test('Windows command lines: every argument arrives whole, whatever it holds', () => {
  assert.deepEqual(argv(windowsCommandLine(NASTY)), NASTY);
  assert.equal(windowsCommandLine(['plain', 'two words']), 'plain "two words"');
});

test('a path written in a step or data file is made ready for the machine it is meant for', () => {
  // The universal form: relative, with "/", resolved for the target OS.
  assert.equal(
    forTarget('uploads/report (final).pdf', { os: 'windows', base: 'C:\\work\\proj' }),
    'C:\\work\\proj\\uploads\\report (final).pdf',
  );
  assert.equal(
    forTarget('uploads/r&d.pdf', { os: 'linux', base: '/work/proj' }),
    '/work/proj/uploads/r&d.pdf',
  );
  assert.equal(forTarget('C:/Temp/x.pdf', { os: 'windows' }), 'C:\\Temp\\x.pdf');
  assert.equal(forTarget('~/x.pdf', { os: 'mac', home: '/Users/dan' }), '/Users/dan/x.pdf');
  // An absolute path belongs to one OS: never translated, and the message says which and what to do.
  assert.throws(
    () => forTarget('/home/dan/report.pdf', { os: 'windows', machine: 'vdi-07' }),
    (e: PbError) =>
      e.code === 'E_INPUT' &&
      /"\/home\/dan\/report\.pdf" cannot be used on vdi-07 \(Windows\): it is a Linux or macOS path/.test(
        e.message,
      ) &&
      /C:\\Users/.test(e.possibleCause ?? ''),
  );
  assert.throws(() => forTarget('C:\\Temp\\x', { os: 'linux' }), /it is a Windows path/);
  assert.throws(() => forTarget('a/b', { os: 'linux' }), /needs a folder to start from/);
});

test('names Windows does not allow are refused before anything runs, with the reason', () => {
  assert.match(pathProblem('reports/q1|q2.pdf', 'windows') ?? '', /"q1\|q2\.pdf" holds "\|"/);
  assert.match(pathProblem('C:\\x\\CON.txt', 'windows') ?? '', /reserves for a device/);
  assert.match(pathProblem('folder./x', 'windows') ?? '', /ends with a dot/);
  assert.equal(pathProblem('reports/q1|q2.pdf', 'linux'), undefined, 'Linux allows it');
  assert.equal(pathProblem('C:\\R&D\\100% done', 'windows'), undefined);
});

test('a program to open: a name or a link as it is, a path checked for the machine', () => {
  assert.equal(programFor('notepad.exe', { os: 'windows' }), 'notepad.exe');
  assert.equal(programFor('ms-settings:', { os: 'windows' }), 'ms-settings:');
  assert.equal(programFor('C:\\Apps\\R&D Tool\\tool.exe', { os: 'windows' }), 'C:\\Apps\\R&D Tool\\tool.exe');
  assert.throws(
    () => programFor('/usr/bin/gedit', { os: 'windows', machine: 'vdi-07' }),
    /vdi-07 \(Windows\)/,
  );
  assert.throws(() => programFor('tools/app.exe', { os: 'windows' }), /must be absolute/);
});

test('the stored form: "/" on every OS', () => {
  assert.equal(toPosix('a\\b\\c.txt'), 'a/b/c.txt');
  assert.equal(relativePosix('/p', '/p/a/b.txt'), 'a/b.txt');
  assert.equal(pathKind('\\\\server\\share\\x'), 'unc');
  assert.equal(osOf('win32'), 'windows');
  assert.equal(osOf('darwin'), 'mac');
});

test('a folder with an awkward name works end to end on this OS: resolved, passed as an argument, read', (t) => {
  // Windows does not allow " in a name; the other characters are allowed everywhere.
  const name = `R&D ${LOCAL_OS === 'windows' ? '' : '"q" '}it's 100% %PATH% $HOME café`;
  const base = mkdtempSync(join(tmpdir(), 'pb-paths-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(join(base, name));
  writeFileSync(join(base, name, 'r&d (1).txt'), 'whole');
  const file = local(`${name}/r&d (1).txt`, base);
  const r = spawnSync(
    process.execPath,
    [
      '-e',
      'process.stdout.write(require("fs").readFileSync(process.argv[1], "utf8") + "|" + process.argv[1])',
      file,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `whole|${file}`, 'the path arrives whole, nothing expanded');
});
