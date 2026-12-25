// Part 2.1. Notepad on the left monitor, then a missing button. The move touches only this pid.
import { execFileSync } from 'node:child_process';
import { pb, test } from 'playblocks';
import { loadSteps } from './load-dist.mjs';

const moveScript =
  'C:/pb/gcc/retest2/repo/docs/review/grok-casita-retest-2-2026-12-06/harness/move-window.ps1';

test('click the Nope button in Notepad', async () => {
  const { focusedApp } = await loadSteps();
  await pb('open the "Notepad" App');
  const pid = focusedApp(test.info())?.pid;
  if (!pid) throw new Error('Notepad launched with no pid');
  const placed = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-File', moveScript, '-ProcessId', String(pid)],
    { encoding: 'utf8' },
  );
  console.log(placed);
  try {
    await pb('click the "Nope" Button in the "Notepad" App', { timeout: 1500 });
  } finally {
    await pb('close the App').catch(() => {});
  }
});
