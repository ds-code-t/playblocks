import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { publishProblem } from './check-publish.ts';

test('publishing is refused without a current Windows helper', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'pb-publish-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  mkdirSync(join(repo, 'dist', 'win-helper'), { recursive: true });
  mkdirSync(join(repo, 'src', 'win-helper'), { recursive: true });
  const src = join(repo, 'src', 'win-helper', 'PlayBlocksWin.cs');
  const exe = join(repo, 'dist', 'win-helper', 'playblocks-win.exe');
  writeFileSync(src, 'class X {}');
  assert.match(publishProblem(repo) ?? '', /missing/);
  writeFileSync(exe, 'not a program');
  assert.match(publishProblem(repo) ?? '', /not a Windows program/);
  writeFileSync(exe, 'MZ...');
  utimesSync(exe, new Date(1000), new Date(1000));
  assert.match(publishProblem(repo) ?? '', /older than/);
  utimesSync(exe, new Date(), new Date(Date.now() + 1000));
  assert.equal(publishProblem(repo), undefined);
});
