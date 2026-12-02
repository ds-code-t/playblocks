// Helpers for end-to-end tests: temporary consumer projects that use the built package.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '..');

/** A temp folder with the given files, linked dependencies, and a copy of the built `playblocks`. */
export function freshProject(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'pb-e2e-'));
  const nm = join(dir, 'node_modules');
  mkdirSync(nm);
  for (const name of readdirSync(join(REPO, 'node_modules'))) {
    if (name.startsWith('.')) continue;
    symlinkSync(join(REPO, 'node_modules', name), join(nm, name), 'dir');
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
