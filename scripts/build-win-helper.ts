// Build the Windows helper (src/win-helper/PlayBlocksWin.cs) into dist/win-helper/playblocks-win.exe,
// as part of `npm run build`. On Windows it uses Windows' own C# compiler (the .NET Framework's
// csc.exe, C# 5); elsewhere the .NET SDK's compiler with the .NET Framework 4.8 reference
// assemblies, when both are found (PLAYBLOCKS_NET48_REFS names the folder of reference
// assemblies). Anywhere else the helper is left out and the build says so: only Windows runs it.
// This runs on the machine that builds PlayBlocks, never on a consumer's machine.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(import.meta.dirname, '..');
const SOURCE = join(REPO, 'src', 'win-helper', 'PlayBlocksWin.cs');
const OUT = join(REPO, 'dist', 'win-helper', 'playblocks-win.exe');

/** The .NET Framework assemblies the helper uses, and where each lives under the Framework folder. */
export const REFERENCES = [
  'System.dll',
  'System.Core.dll',
  'System.Drawing.dll',
  'System.Windows.Forms.dll',
  'System.Web.Extensions.dll',
  'Accessibility.dll',
  'WPF/UIAutomationClient.dll',
  'WPF/UIAutomationTypes.dll',
  'WPF/WindowsBase.dll',
];

/** The compiler and its arguments for this machine, or why there is none. */
export function compilerFor(
  env: NodeJS.ProcessEnv = process.env,
  platform = process.platform,
): { cmd: string; args: string[] } | { skip: string } {
  const common = ['-nologo', '-target:exe', '-platform:anycpu', '-optimize+', `-out:${OUT}`];
  if (platform === 'win32') {
    const fw = join(env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319');
    const csc = join(fw, 'csc.exe');
    if (!existsSync(csc)) return { skip: `no C# compiler at ${csc}` };
    return { cmd: csc, args: [...common, ...REFERENCES.map((r) => `-r:${join(fw, r)}`), SOURCE] };
  }
  const refs = env.PLAYBLOCKS_NET48_REFS ?? findRefPack();
  if (!refs)
    return { skip: 'not Windows, and no .NET Framework 4.8 reference assemblies (PLAYBLOCKS_NET48_REFS)' };
  const dotnet = env.DOTNET_ROOT ? join(env.DOTNET_ROOT, 'dotnet') : 'dotnet';
  const sdk = spawnSync(dotnet, ['--list-sdks'], { encoding: 'utf8' });
  const line = sdk.stdout?.trim().split('\n').at(-1);
  const m = line ? /^(\S+) \[(.+)\]$/.exec(line) : null;
  if (!m) return { skip: 'no .NET SDK (dotnet) to compile with' };
  const csc = join(m[2], m[1], 'Roslyn', 'bincore', 'csc.dll');
  const names = REFERENCES.map((r) => r.replace(/^WPF\//, ''));
  return {
    cmd: dotnet,
    args: [
      csc,
      ...common,
      '-langversion:5',
      '-nostdlib',
      '-noconfig',
      `-r:${join(refs, 'mscorlib.dll')}`,
      ...names.map((r) => `-r:${join(refs, r)}`),
      SOURCE,
    ],
  };
}

/** The reference assemblies from the NuGet cache, when the .NET SDK has fetched them before. */
function findRefPack(): string | undefined {
  const base = join(homedir(), '.nuget', 'packages', 'microsoft.netframework.referenceassemblies.net48');
  if (!existsSync(base)) return undefined;
  const v = readdirSync(base).sort().at(-1);
  const dir = v && join(base, v, 'build', '.NETFramework', 'v4.8');
  return dir && existsSync(join(dir, 'mscorlib.dll')) ? dir : undefined;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const c = compilerFor();
  if ('skip' in c) {
    process.stdout.write(`Windows helper not built here: ${c.skip}. Build on Windows to include it.\n`);
  } else {
    mkdirSync(join(REPO, 'dist', 'win-helper'), { recursive: true });
    const r = spawnSync(c.cmd, c.args, { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) {
      process.stderr.write(`${r.stdout ?? ''}${r.stderr ?? ''}${r.error?.message ?? ''}\n`);
      process.stderr.write('the Windows helper did not compile\n');
      process.exit(1);
    }
    process.stdout.write(`Windows helper: ${OUT}\n`);
  }
}
