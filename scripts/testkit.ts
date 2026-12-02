// Helpers for tests: temporary folders that are removed when the test ends, and temporary consumer
// projects that use the built package.
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '..');

/** Anything with node:test's `after`, such as the test context `t`. */
export interface Cleanup {
  after(fn: () => unknown): void;
}

/** Remove every symlink or junction under `dir` (the links only), without following any of them. */
function unlinkAll(dir: string): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const n of names) {
    const p = join(dir, n);
    let st: ReturnType<typeof lstatSync>;
    try {
      st = lstatSync(p);
    } catch {
      continue;
    }
    if (st.isSymbolicLink()) {
      try {
        unlinkSync(p);
      } catch {
        rmdirSync(p); // a Windows directory symlink; rmdir removes the link, never its target
      }
    } else if (st.isDirectory()) unlinkAll(p);
  }
}

/**
 * Remove a temporary folder. Links inside it (for example the `node_modules` junctions of a fresh
 * project) are removed first, so nothing is ever deleted through them into the repository. Retries
 * briefly for files that a just-stopped process still holds on Windows.
 */
export function removeTemp(dir: string): void {
  if (!existsSync(dir)) return;
  unlinkAll(dir);
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch (e) {
    // Leftover temp folders are not a test result; say so instead of failing an otherwise green test.
    process.stderr.write(`testkit: could not remove ${dir}: ${(e as Error).message}\n`);
  }
}

/** A new folder `<tmp>/<prefix>XXXXXX`, removed (links first) when the test ends. */
export function tempDir(t: Cleanup, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => removeTemp(dir));
  return dir;
}

/** A temp folder with the given files, linked dependencies, and a copy of the built `playblocks`. Removed when the test ends. */
export function freshProject(t: Cleanup, files: Record<string, string>): string {
  const dir = tempDir(t, 'pb-e2e-');
  const nm = join(dir, 'node_modules');
  mkdirSync(nm);
  // Link each package (scope folders such as `@playwright` as a whole). Node uses the link type only on
  // Windows, where a junction needs no Developer Mode or admin rights; elsewhere it is a normal symlink.
  for (const name of readdirSync(join(REPO, 'node_modules'))) {
    if (name.startsWith('.')) continue;
    symlinkSync(join(REPO, 'node_modules', name), join(nm, name), 'junction');
  }
  // Copy (not link) the built package so it sits inside node_modules like a real install.
  const pkg = join(nm, 'playblocks');
  mkdirSync(pkg);
  cpSync(join(REPO, 'package.json'), join(pkg, 'package.json'));
  cpSync(join(REPO, 'dist'), join(pkg, 'dist'), { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}
