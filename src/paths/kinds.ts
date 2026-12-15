// The part of the shared path utility that needs nothing from Node: what kind of path a person
// wrote, why an OS cannot use it, the "/" form, and Windows command lines. The Workbench page runs
// this same file (served beside the lexicon), so the browser and Node read paths the same way.

/** The operating systems PlayBlocks drives. */
export type TargetOs = 'windows' | 'mac' | 'linux';

/** The OS of a Node platform name (process.platform), or of a machine's reported OS name. */
export function osOf(platform: string): TargetOs {
  const p = platform.toLowerCase();
  if (p === 'win32' || p === 'windows') return 'windows';
  if (p === 'darwin' || p === 'mac' || p === 'macos') return 'mac';
  return 'linux';
}

/** A path with "/" separators. */
export function toPosix(p: string): string {
  return p.replaceAll('\\', '/');
}

/** What kind of path a person wrote. */
export type PathKind = 'windows' | 'unc' | 'posix' | 'home' | 'relative';

/** The kind of a written path: a Windows drive path, a network share, a POSIX absolute path, ~/, or relative. */
export function pathKind(p: string): PathKind {
  if (/^[A-Za-z]:([\\/]|$)/.test(p)) return 'windows';
  if (/^\\\\[^\\]/.test(p) || /^\/\/[^/]/.test(p)) return 'unc';
  if (p.startsWith('/')) return 'posix';
  if (p === '~' || p.startsWith('~/')) return 'home';
  return 'relative';
}

const WINDOWS_BAD = /[<>:"|?*\u0000-\u001f]/;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Why a path cannot be used on an OS, or undefined when it can. */
export function pathProblem(p: string, os: TargetOs): string | undefined {
  if (!p.trim()) return 'the path is empty';
  if (p.includes('\u0000')) return 'the path holds a null character';
  if (os !== 'windows') return undefined;
  const parts = p
    .replace(/^[A-Za-z]:/, '')
    .split(/[\\/]+/)
    .filter(Boolean);
  for (const part of parts) {
    const bad = WINDOWS_BAD.exec(part);
    if (bad)
      return `"${part}" holds ${JSON.stringify(bad[0])}, which Windows does not allow in a file or folder name`;
    if (WINDOWS_RESERVED.test(part)) return `"${part}" is a name Windows reserves for a device`;
    if (/[. ]$/.test(part) && part !== '.' && part !== '..')
      return `"${part}" ends with a dot or a space, which Windows drops from a file or folder name`;
  }
  return undefined;
}

/** One argument for a Windows command line: quoted when it holds a space, a tab or a quote (Microsoft's rule). */
export function windowsArg(s: string): string {
  if (s && !/[\s"]/.test(s)) return s;
  return `"${s.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
}

/** A Windows command line from a list of arguments, each arriving whole in the program. */
export function windowsCommandLine(args: string[]): string {
  return args.map(windowsArg).join(' ');
}
