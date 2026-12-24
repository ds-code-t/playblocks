// The files of a project whose steps are read: those that open as blocks, and with them the code in the
// folders of its profiles. The list of specs, the check and the lines that use a definition all ask here.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { relativePosix } from '../paths/index.ts';
import { flowFiles, profileFiles, profileFolders, ROOT_PROFILE } from '../steps/index.ts';

/** The files that open as blocks: every test file, and every file that defines a flow, wherever it is. */
export function specFiles(dir: string, out: string[] = [], root = dir): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.') || n === 'playblocks-results' || n === 'dist') continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) specFiles(p, out, root);
    // `/` on every OS, like record paths; spec open|save accept it on Windows too.
    else if (/\.(spec|test)\.[cm]?[jt]s$/.test(n)) out.push(relativePosix(root, p));
  }
  if (dir === root) for (const f of flowFiles(root)) out.push(relativePosix(root, f));
  // Natural order: tests/2-x before tests/10-x.
  return out.sort(naturalCompare);
}

/** A file that holds steps, and the profile they are under where it is of one's folder. */
interface StepsFile {
  file: string;
  profile?: string;
}

/**
 * Every file whose steps are read: those that open as blocks, and the code in the profiles' folders (a custom
 * step's `run`, what it imports from beside it).
 */
export function stepsFiles(cwd: string): StepsFile[] {
  const specs = specFiles(cwd);
  const own = profileFolders(cwd).flatMap((name) =>
    profileFiles(cwd, name)
      .filter((path) => /(?<!\.(?:d|test|spec|e2e))\.[cm]?[jt]s$/.test(path))
      .map((path) => ({
        file: relativePosix(cwd, path),
        ...(name === ROOT_PROFILE ? {} : { profile: name }),
      })),
  );
  return [...specs.map((file) => ({ file })), ...own.filter(({ file }) => !specs.includes(file))];
}

/** Compare names with their numbers as numbers: "2-a" before "10-a". */
function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);
}
