// Publish guard (npm's prepublishOnly): PlayBlocks is never published without the Windows helper.
// The helper is built by `npm run build` with Windows' own C# compiler, so the release build runs
// on Windows (or where the .NET SDK and the .NET Framework 4.8 reference files are set up). This
// refuses when dist/win-helper/playblocks-win.exe is missing, is not a Windows program, or is older
// than its source.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const REPO = resolve(import.meta.dirname, '..');

/** Why the package cannot be published, or undefined when the helper is in place. */
export function publishProblem(repo = REPO): string | undefined {
  const exe = join(repo, 'dist', 'win-helper', 'playblocks-win.exe');
  const src = join(repo, 'src', 'win-helper', 'PlayBlocksWin.cs');
  if (!existsSync(exe))
    return 'dist/win-helper/playblocks-win.exe is missing: run `npm run build` on Windows (or with the .NET SDK set up) first';
  if (readFileSync(exe).subarray(0, 2).toString('latin1') !== 'MZ')
    return 'dist/win-helper/playblocks-win.exe is not a Windows program: build it again';
  if (existsSync(src) && statSync(exe).mtimeMs < statSync(src).mtimeMs)
    return 'dist/win-helper/playblocks-win.exe is older than src/win-helper/PlayBlocksWin.cs: run `npm run build` again';
  return undefined;
}

if (import.meta.main) {
  const problem = publishProblem();
  if (problem) {
    console.error(`Not published: ${problem}.`);
    process.exit(1);
  }
  console.log('publish check ok: the Windows helper is in place');
}
