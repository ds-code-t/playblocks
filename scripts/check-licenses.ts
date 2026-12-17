// Dependency license check. Only permissive licenses may ship with PlayBlocks. CC BY 4.0 asks
// only for credit, given in NOTICE (GeoNames' place names, Dan, 2026-12-17).
// Reads package-lock.json (lockfile v3 records each package's license) and checks
// every package that is not dev-only.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLOWED = new Set([
  'MIT',
  'MIT-0',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  '0BSD',
  'BlueOak-1.0.0',
  'CC-BY-4.0',
]);

/**
 * Named exceptions, each approved by Dan: the package, the licence it may have, and why.
 * axe-core is Lighthouse's accessibility checker (Dan, 2026-12-03: bundle Lighthouse with the
 * Workbench); it is used unchanged, and MPL-2.0 only asks that changes to its own files are shared.
 */
export const EXCEPTIONS: Record<string, string> = {
  'axe-core': 'MPL-2.0',
};

/**
 * Packages whose LICENSE file is an allowed licence, but whose package.json still uses the
 * pre-SPDX `licenses` array, so package-lock.json records nothing. Checked against the file
 * in node_modules (parse-cache-control is BSD-3-Clause; lighthouse 12.8.2 pulls it in).
 */
export const LOCKFILE_OMITS: Record<string, string> = {
  'parse-cache-control': 'BSD-3-Clause',
};

/** True when an SPDX expression is satisfied by the allowed set. */
export function licenseAllowed(expr: string | undefined): boolean {
  if (!expr) return false;
  const e = expr.replace(/[()]/g, ' ').trim();
  if (/\sOR\s/i.test(e)) return e.split(/\s+OR\s+/i).some((p) => licenseAllowed(p));
  return e
    .split(/\s+AND\s+/i)
    .map((p) => p.trim())
    .every((p) => ALLOWED.has(p));
}

interface LockEntry {
  license?: string;
  dev?: boolean;
  devOptional?: boolean;
  version?: string;
}

export function checkLicenses(root: string): string[] {
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as {
    packages: Record<string, LockEntry>;
  };
  const problems: string[] = [];
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (path === '' || entry.dev || entry.devOptional) continue;
    const name = path.replace(/^.*node_modules\//, '');
    const license = entry.license ?? LOCKFILE_OMITS[name];
    if (EXCEPTIONS[name] && EXCEPTIONS[name] === license) continue;
    if (!licenseAllowed(license)) {
      problems.push(`${name}@${entry.version}: ${license ?? 'no license'}`);
    }
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = checkLicenses(resolve(process.argv[2] ?? '.'));
  if (problems.length) {
    console.error(`license check failed (${problems.length}):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('license check ok');
}
