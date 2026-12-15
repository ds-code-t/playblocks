// The shared path utility: every file or folder path PlayBlocks writes down, reads from a step or a
// data file, or sends to another machine goes through here, so the rules live in one place.
//
// - A path that stays on this computer is built with Node's own path tools; `toPosix` and
//   `relativePosix` give the "/" form PlayBlocks stores (records, project files), the same on
//   every OS.
// - A path a person writes (a step, a data file, a template value) is checked and resolved for the
//   computer it is meant for, which may be another machine: `forTarget` (and `local` for this
//   one). The universal form is a relative path with "/" (uploads/report.pdf), resolved against
//   the project; an absolute path belongs to one OS and is never translated to another.
// - Arguments for a program travel as a list. Windows takes one command line, so `windowsCommandLine`
//   builds it by Microsoft's rule; no shell ever reads them.
// Every refusal says what was wrong, which machine and OS the path was meant for, and what to do.
import { homedir } from 'node:os';
import { posix, relative, win32 } from 'node:path';
import { PbError } from '../registry/index.ts';
import { osOf, pathKind, pathProblem, type TargetOs, toPosix } from './kinds.ts';

export {
  osOf,
  type PathKind,
  pathKind,
  pathProblem,
  type TargetOs,
  toPosix,
  windowsArg,
  windowsCommandLine,
} from './kinds.ts';

/** This computer's OS. */
export const LOCAL_OS: TargetOs = osOf(process.platform);

const OS_NAME: Record<TargetOs, string> = { windows: 'Windows', mac: 'macOS', linux: 'Linux' };

/** `to` relative to `from`, with "/" separators (the form PlayBlocks stores). */
export function relativePosix(from: string, to: string): string {
  return toPosix(relative(from, to));
}

/**
 * A path a person wrote, checked and made ready for the machine it is meant for: a relative path
 * (with "/" or "\") is resolved against `base` (that machine's project or working folder) in that
 * OS's form; an absolute path must belong to that OS. `machine` names the machine in messages.
 */
export function forTarget(
  written: string,
  o: { os: TargetOs; base?: string; home?: string; machine?: string },
): string {
  const where = `${o.machine ?? 'this computer'} (${OS_NAME[o.os]})`;
  const fail = (why: string, fix: string) =>
    new PbError('E_INPUT', `The path "${written}" cannot be used on ${where}: ${why}.`, {
      possibleCause: fix,
    });
  const kind = pathKind(written);
  const win = o.os === 'windows';
  if ((kind === 'windows' || kind === 'unc') && !win)
    throw fail(
      'it is a Windows path',
      `the step may be meant for a Windows machine; on ${OS_NAME[o.os]} a path such as "/home/user/file" may be what is needed, or, for every OS, a relative path such as "uploads/file.pdf"`,
    );
  if (kind === 'posix' && win)
    throw fail(
      `it is a ${OS_NAME.linux} or ${OS_NAME.mac} path`,
      'the step may be meant for another machine; on Windows a path such as "C:\\Users\\name\\file" may be what is needed, or, for every OS, a relative path such as "uploads/file.pdf"',
    );
  const problem = pathProblem(written, o.os);
  if (problem) throw fail(problem, 'the name may need changing, or another path may be meant');
  const lib = win ? win32 : posix;
  if (kind === 'home') {
    if (!o.home) throw fail('"~" (the home folder) is not known there', 'the full path may be needed');
    return lib.join(o.home, written.slice(1));
  }
  if (kind === 'relative') {
    if (!o.base) throw fail('a relative path needs a folder to start from', 'the full path may be needed');
    return lib.resolve(o.base, written.replaceAll(win ? '/' : '\\', lib.sep));
  }
  return win ? lib.normalize(written.replaceAll('/', '\\')) : lib.normalize(written);
}

/** A path a person wrote, for this computer: relative to `base` (default: the working folder). */
export function local(written: string, base: string = process.cwd()): string {
  return forTarget(written, { os: LOCAL_OS, base, home: homedir() });
}

/**
 * A program path a person wrote (an app to open), for the machine it runs on: a bare name
 * (notepad.exe, "Calculator") or a link (ms-settings:) passes as it is; a path is checked as
 * `forTarget` checks it, and only an absolute one is accepted (a relative program path would
 * depend on that machine's working folder).
 */
export function programFor(app: string, o: { os: TargetOs; machine?: string }): string {
  if (/^[A-Za-z][A-Za-z0-9+.-]+:(?![\\/])/.test(app)) return app; // a link: ms-settings:, mailto:
  if (!/[\\/]/.test(app) && pathKind(app) === 'relative') return app; // a bare program name
  const kind = pathKind(app);
  if (kind === 'relative' || kind === 'home') {
    const where = `${o.machine ?? 'this computer'} (${OS_NAME[o.os]})`;
    throw new PbError(
      'E_INPUT',
      `The program "${app}" cannot be opened on ${where}: a program path must be absolute.`,
      {
        possibleCause: `the program's full path on that machine may be needed, or just its name (${o.os === 'windows' ? 'notepad.exe' : o.os === 'mac' ? 'TextEdit' : 'gedit'})`,
      },
    );
  }
  return forTarget(app, o);
}
