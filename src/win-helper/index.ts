// The Windows helper program: `PlayBlocksWin.cs`, built into `playblocks-win.exe` beside this file
// in the package. Every Windows call PlayBlocks makes goes through it: the desktop driver keeps one
// running per session (driver-windows), and machine facts and the proxy settings ask it once.
// Node starts it directly; nothing else (no script host, no compiler) runs on the user's machine.
import { type SpawnOptionsWithoutStdio, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PbError } from '../registry/index.ts';

/** The program's file name. */
export const HELPER_FILE = 'playblocks-win.exe';

/**
 * Where the program is: beside this module in the built package (dist/win-helper); when PlayBlocks
 * runs from its sources, the repository's own build of it.
 */
export function helperExe(here = dirname(fileURLToPath(import.meta.url))): string {
  const beside = join(here, HELPER_FILE);
  if (existsSync(beside)) return beside;
  const built = resolve(here, '..', '..', 'dist', 'win-helper', HELPER_FILE);
  return existsSync(built) ? built : beside;
}

/** The error for a helper that is not in this package. */
export function missingHelper(file = helperExe()): PbError {
  return new PbError('E_UNSUPPORTED', `the Windows helper is missing (${file})`, {
    possibleCause:
      'this PlayBlocks package may have been built without it: `npm run build` on Windows (or with the .NET Framework 4.8 reference assemblies) makes it',
  });
}

/** The error for a helper Windows would not start, by the spawn error's code. */
export function startFailure(code: string | undefined, message: string, file = helperExe()): PbError {
  if (code === 'ENOENT') return missingHelper(file);
  if (code === 'EACCES' || code === 'EPERM' || code === 'UNKNOWN')
    return new PbError(
      'E_UNSUPPORTED',
      `Windows did not let the PlayBlocks helper start (${code}): desktop apps, desktop pictures and OCR on this machine need it; browser tests do not`,
      {
        possibleCause: `the helper is not signed, and a security policy (AppLocker, App Control, Smart App Control or antivirus) may block ${file}; an administrator can allow it by its hash or path`,
      },
    );
  return new PbError('E_IO', `the Windows helper: ${message}`);
}

/** JSON with every non-ASCII character as a \\u escape, so the helper reads it whatever its code page. */
export function asciiJson(v: unknown): string {
  return JSON.stringify(v).replace(
    /[\u007f-￿]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/** The helper talks JSON lines over stdio and never shows a console window. */
export function helperSpawnOptions(): SpawnOptionsWithoutStdio {
  return { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true };
}

/** A one-shot run, replaceable in tests: the program, one request line, its reply line. */
export type OnceRunner = (
  file: string,
  line: string,
  timeoutMs: number,
) => { out: string; code?: string; error?: string };

const realRun: OnceRunner = (file, line, timeoutMs) => {
  const r = spawnSync(file, [], {
    input: `${line}\n`,
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
  });
  const err = r.error as NodeJS.ErrnoException | undefined;
  return { out: r.stdout ?? '', ...(err ? { code: err.code, error: err.message } : {}) };
};

/**
 * One command that needs no window (machine facts, the proxy settings, the login start): the
 * helper starts, answers and ends. Throws a PbError when it cannot start or the command fails.
 */
export function helperOnce<T = unknown>(
  cmd: string,
  args: Record<string, unknown> = {},
  opts: { timeoutMs?: number; run?: OnceRunner; file?: string; platform?: string } = {},
): T {
  if ((opts.platform ?? process.platform) !== 'win32')
    throw new PbError('E_UNSUPPORTED', 'the Windows helper needs Windows');
  const file = opts.file ?? helperExe();
  if (!opts.run && !existsSync(file)) throw missingHelper(file);
  const r = (opts.run ?? realRun)(file, asciiJson({ id: 1, cmd, args }), opts.timeoutMs ?? 15_000);
  if (r.code) throw startFailure(r.code, r.error ?? r.code, file);
  const line = r.out.split(/\r?\n/).find((l) => l.trim().startsWith('{'));
  if (!line) throw new PbError('E_IO', `the Windows helper gave no answer to "${cmd}"`);
  const m = JSON.parse(line) as { ok: boolean; result?: T; error?: string };
  if (!m.ok) throw new PbError('E_STATE', `the Windows helper: ${m.error}`);
  return m.result as T;
}
