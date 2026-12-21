// The upgrade check (principle 20). Opt-in, a tool for agents and the Workbench, never part of a
// plain test run: after an upgrade it lists what changed in the built-in element types and built-in
// profiles since the project last checked, finds the tests that use them, reruns only those, reruns
// each profile's catalog map on its own snapshots (`profile map --again`), and reports. Nothing
// fails hard: what changed is a warning to read, and the project's own copies never change.
//
// What the project last checked against is kept in a settings block of its own,
// `pb_settings/upgrade.ts` (`upgradeCheck({ version, checkedAt, definitions })`): one short
// fingerprint per built-in definition, so the next check can tell what changed.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readBlockFile, writeBlockFile } from '../data/index.ts';
import { CATALOG, CATALOG_CHANGES, catalogVersion, PACKS } from '../element-types/index.ts';
import { relativePosix } from '../paths/index.ts';
import { stepCalls } from '../spec-steps/index.ts';

const UPGRADE_FILE = join('pb_settings', 'upgrade.ts');
const FN = 'upgradeCheck';
const INTRO =
  "// The upgrade check's baseline: what the project last checked the built-in definitions\n// against, one fingerprint each. Written by `playblocks upgrade check`; plain values only.\n";

/** A definition's key: `type:<name>` for the catalog, `builtin:<profile>:<type>` for a built-in profile's. */
type DefinitionPrints = Record<string, string>;

const print = (v: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(v ?? null))
    .digest('hex')
    .slice(0, 12);

/** The fingerprints of every built-in definition shipped now. */
export function currentPrints(): DefinitionPrints {
  const out: DefinitionPrints = {};
  for (const [name, def] of Object.entries(CATALOG)) out[`type:${name}`] = print(def);
  for (const [pack, p] of Object.entries(PACKS)) {
    const { types, ...rest } = p as unknown as { types?: Record<string, unknown> };
    out[`builtin:${pack}`] = print(rest);
    for (const [t, def] of Object.entries(types ?? {})) out[`builtin:${pack}:${t}`] = print(def);
  }
  return out;
}

interface UpgradeBaseline {
  version: string;
  checkedAt: string;
  definitions: DefinitionPrints;
}

export function readBaseline(cwd: string): UpgradeBaseline | undefined {
  const b = readBlockFile(join(cwd, UPGRADE_FILE), FN)?.header as UpgradeBaseline | undefined;
  return b && typeof b === 'object' && b.definitions ? b : undefined;
}

export function writeBaseline(cwd: string, b: UpgradeBaseline): string {
  const file = join(cwd, UPGRADE_FILE);
  writeBlockFile(file, FN, b as unknown as Record<string, unknown>, INTRO);
  return file;
}

interface DefinitionChange {
  key: string;
  change: 'changed' | 'added' | 'removed';
  /** The type's name as steps write it. */
  type: string;
  /** The built-in profile it belongs to, if any. */
  builtIn?: string;
  /** What the change log of the shipped catalog says about it, when it says anything. */
  notes: string[];
}

/** What changed between two sets of fingerprints, each with what the log of changes says of it. */
export function definitionChanges(
  before: DefinitionPrints,
  now: DefinitionPrints,
  log = CATALOG_CHANGES,
): DefinitionChange[] {
  const out: DefinitionChange[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(now)]);
  for (const k of [...keys].sort()) {
    const a = before[k];
    const b = now[k];
    if (a === b) continue;
    const parts = k.split(':');
    const builtIn = parts[0] === 'builtin' ? parts[1] : undefined;
    const type = parts[0] === 'type' ? parts[1] : (parts[2] ?? '');
    out.push({
      key: k,
      change: a === undefined ? 'added' : b === undefined ? 'removed' : 'changed',
      type,
      ...(builtIn ? { builtIn } : {}),
      notes: log.filter((c) => type && c.type === type.toLowerCase()).map((c) => `${c.version}: ${c.change}`),
    });
  }
  return out;
}

const SPEC = /\.(spec|test)\.(ts|js|mts|mjs)$/;
const SKIP = new Set(['node_modules', '.git', 'playblocks-results', 'test-results', '.playblocks', 'dist']);

/** The project's test files. */
export function testFiles(cwd: string): string[] {
  const out: string[] = [];
  const walk = (d: string, depth: number) => {
    if (depth > 8 || !existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (SKIP.has(e.name) || e.name.startsWith('.')) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (SPEC.test(e.name)) out.push(p);
    }
  };
  walk(cwd, 0);
  return out;
}

const reEscape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether text names a type: `Button`, `Buttons`, any case of each word. */
function namesType(text: string, type: string): boolean {
  const words = type.trim().split(/\s+/).map(reEscape).join('\\s+');
  return new RegExp(`(^|[^\\w])${words}(e?s)?(?![\\w])`, 'i').test(text);
}

/** Tests that use what changed: a changed type named in them, or a changed built-in profile included. */
function testsUsing(cwd: string, changes: DefinitionChange[]): { file: string; uses: string[] }[] {
  const profilesWith = new Set<string>();
  const pdir = join(cwd, 'profiles');
  if (existsSync(pdir))
    for (const e of readdirSync(pdir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      for (const f of ['profile.ts']) {
        const p = join(pdir, e.name, f);
        if (existsSync(p))
          for (const c of changes)
            if (
              c.builtIn &&
              new RegExp(`(builtin|pack|builtIn)['"]?\\s*:?\\s*['"]?${reEscape(c.builtIn)}\\b`, 'i').test(
                readFileSync(p, 'utf8'),
              )
            )
              profilesWith.add(e.name.toLowerCase());
      }
    }
  const out: { file: string; uses: string[] }[] = [];
  for (const f of testFiles(cwd)) {
    const text = readFileSync(f, 'utf8');
    // A type is used where a step sentence of the file names it.
    const said = stepCalls(text)
      .map((c) => c.sentence ?? c.pieces?.join(' ') ?? '')
      .join('\n');
    const uses = new Set<string>();
    for (const c of changes) {
      if (c.type && namesType(said, c.type))
        uses.add(c.builtIn ? `${c.type} (built-in profile ${c.builtIn})` : c.type);
      else if (c.builtIn && !c.type && namesType(text, c.builtIn)) uses.add(`built-in profile ${c.builtIn}`);
    }
    for (const p of profilesWith)
      if (new RegExp(`profile['"]?\\s*:\\s*['"]${reEscape(p)}`, 'i').test(text)) uses.add(`profile ${p}`);
    if (uses.size) out.push({ file: relativePosix(cwd, f), uses: [...uses] });
  }
  return out;
}

interface UpgradeReport {
  /** The version the project last checked against, and the one installed now. */
  from?: string;
  to: string;
  first: boolean;
  changes: DefinitionChange[];
  tests: { file: string; uses: string[] }[];
  /** Each profile's catalog map rerun on its own snapshots (profile map --again). */
  maps: { profile: string; changes?: string[]; error?: string }[];
  run?: { passed: number; failed: number; skipped: number; failures: string[] };
  /** Whether the baseline was moved to what is installed now. */
  baseline: string | undefined;
  warnings: string[];
}

/**
 * Run the upgrade check: compare, find the tests, rerun the catalog maps and (unless `run: false`)
 * only the tests that use what changed, and move the baseline on unless `keep` is set. The first
 * check records the baseline and has nothing to compare.
 */
export async function upgradeCheck(
  cwd: string,
  o: {
    run?: boolean;
    keep?: boolean;
    runTests?: (
      files: string[],
    ) => Promise<{ passed: number; failed: number; skipped: number; failures: string[] }>;
    rerunMap?: (profile: string) => Promise<string[] | undefined>;
  } = {},
): Promise<UpgradeReport> {
  const now = currentPrints();
  const to = catalogVersion();
  const before = readBaseline(cwd);
  const warnings: string[] = [];
  if (!before) {
    const file = writeBaseline(cwd, { version: to, checkedAt: new Date().toISOString(), definitions: now });
    return {
      to,
      first: true,
      changes: [],
      tests: [],
      maps: [],
      baseline: relativePosix(cwd, file),
      warnings: ['first check: the baseline is recorded; the next check after an upgrade lists what changed'],
    };
  }
  const changes = definitionChanges(before.definitions, now);
  const tests = changes.length ? testsUsing(cwd, changes) : [];
  const maps: UpgradeReport['maps'] = [];
  if (changes.length && o.rerunMap) {
    const pdir = join(cwd, 'profiles');
    const names = existsSync(pdir)
      ? readdirSync(pdir, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => e.name)
      : [];
    for (const n of names)
      if (['catalog-map.ts', 'catalog-map.yaml'].some((f) => existsSync(join(pdir, n, f))))
        try {
          maps.push({ profile: n, changes: (await o.rerunMap(n)) ?? [] });
        } catch (e) {
          maps.push({ profile: n, error: (e as Error).message.split('\n')[0] });
        }
  }
  let run: UpgradeReport['run'];
  if (tests.length && o.run !== false && o.runTests) run = await o.runTests(tests.map((t) => t.file));
  if (changes.length)
    warnings.push(
      `${changes.length} built-in definition${changes.length > 1 ? 's' : ''} changed since ${before.version}; ${tests.length} test file${tests.length === 1 ? '' : 's'} use${tests.length === 1 ? 's' : ''} them`,
    );
  if (run?.failed) warnings.push(`${run.failed} of the rerun tests failed: the change may be the cause`);
  let baseline: string | undefined;
  // The baseline moves on once the changes are reported, unless asked to keep it (or tests failed).
  if (!o.keep && !run?.failed)
    baseline = relativePosix(
      cwd,
      writeBaseline(cwd, { version: to, checkedAt: new Date().toISOString(), definitions: now }),
    );
  return { from: before.version, to, first: false, changes, tests, maps, run, baseline, warnings };
}
