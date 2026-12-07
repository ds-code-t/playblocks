// Profiles as folders on disk (batch 5, item 10, G116): profiles/<Name>/ holds anything; its element
// types are the `categories:` of the *.selectors.yaml (or .json) files inside it, and its settings
// block is profiles/<Name>/profile.yaml:
//
//   includes: [Pega, pack:pega, { pack: salesforce, version: 0.4.0 }]   # by reference
//   ordered: true                  # the includes list's order sets priority (else a clash fails)
//   winners: { Field: Pega }       # or a winner for one type
//
// The profile in force is the inherited setting `profile` (master block or any block below). Its
// types sit above the project's own top-level ones (app, profile, project, built-ins). An unsettled
// clash between includes fails the step with a message naming both definitions; the Workbench shows
// it red on the profile's settings block. A copy (`profile.include --copy`) writes the included
// folder's types into the profile, each stamped with where it came from (principle 20).
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import type * as YAMLTypes from 'yaml';
import {
  type Category,
  catalogVersion,
  clashMessage,
  type IncludeRef,
  includeName,
  PACKS,
  type ProfileFolder,
  type ResolvedProfile,
  readInclude,
  resolveProfile,
  setProfileTypes,
} from '../describe/index.ts';
import { recordEvent } from '../records/index.ts';
import { currentSettings } from './settings.ts';
import { lazyModule, PbError } from '../registry/index.ts';

const YAML = lazyModule<typeof YAMLTypes>('yaml');

export const PROFILES_DIR = 'profiles';
export const PROFILE_FILE = 'profile.yaml';

const posix = (p: string) => p.replaceAll('\\', '/');

/** The profile folders under profiles/. */
export function profileNames(cwd = process.cwd()): string[] {
  const root = join(cwd, PROFILES_DIR);
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter((n) => !n.startsWith('.') && statSync(join(root, n)).isDirectory())
    .sort();
}

function dirOf(cwd: string, name: string): string | undefined {
  const n = profileNames(cwd).find((x) => x.toLowerCase() === name.trim().toLowerCase());
  return n ? join(cwd, PROFILES_DIR, n) : undefined;
}

function filesIn(dir: string, depth = 0): string[] {
  if (depth > 6) return [];
  const out: string[] = [];
  for (const n of readdirSync(dir).sort()) {
    if (n.startsWith('.') || n === 'node_modules') continue;
    const f = join(dir, n);
    if (statSync(f).isDirectory()) out.push(...filesIn(f, depth + 1));
    else out.push(f);
  }
  return out;
}

const parse = (f: string): unknown => {
  const t = readFileSync(f, 'utf8');
  try {
    return f.endsWith('.json') ? JSON.parse(t) : YAML.parse(t);
  } catch (e) {
    throw new PbError('E_INPUT', `cannot read ${f}: ${(e as Error).message}`);
  }
};

/** The settings block of a profile folder as written (includes, ordered, winners, and the rest). */
export function profileSettings(cwd: string, name: string): Record<string, unknown> {
  const dir = dirOf(cwd, name);
  if (!dir) return {};
  const f = join(dir, PROFILE_FILE);
  if (!existsSync(f)) return {};
  const v = parse(f);
  if (v === null || v === undefined) return {};
  if (typeof v !== 'object' || Array.isArray(v))
    throw new PbError('E_INPUT', `${posix(relative(cwd, f))} is a map of settings`, {
      possibleCause: 'includes: [Pega]\nordered: true',
    });
  return v as Record<string, unknown>;
}

/** Read one profile folder: its own types and its settings block. */
export function readProfileFolder(cwd: string, name: string): ProfileFolder | undefined {
  const dir = dirOf(cwd, name);
  if (!dir) return undefined;
  const real = dir.split(/[\\/]/).pop()!;
  const types: ProfileFolder['types'] = {};
  for (const f of filesIn(dir)) {
    if (!/\.selectors\.(ya?ml|json)$/i.test(f)) continue;
    const v = (parse(f) ?? {}) as { categories?: Record<string, unknown> };
    for (const [t, q] of Object.entries(v.categories ?? {})) {
      const def = (typeof q === 'string' ? { query: q } : q) as Partial<Category>;
      const rel = posix(relative(cwd, f));
      if (types[t])
        throw new PbError('E_INPUT', `profile "${real}" defines "${t}" twice: ${types[t].file} and ${rel}`);
      types[t] = { def, file: rel };
    }
  }
  const s = profileSettings(cwd, real);
  const raw = s.includes === undefined ? [] : s.includes;
  if (!Array.isArray(raw))
    throw new PbError('E_INPUT', `profiles/${real}/${PROFILE_FILE}: includes is a list`, {
      possibleCause: 'includes: [Pega, pack:pega, { pack: salesforce, version: 1.2.0 }]',
    });
  const includes: IncludeRef[] = raw.map((x) => {
    const r = readInclude(x);
    if (!r)
      throw new PbError(
        'E_INPUT',
        `profiles/${real}/${PROFILE_FILE}: cannot read the include ${JSON.stringify(x)}`,
        {
          possibleCause:
            'an include is a profile folder name, pack:<name>, { profile: <name> } or { pack: <name>, version: <x.y.z> }',
        },
      );
    return r;
  });
  const winners = s.winners as Record<string, string> | undefined;
  if (winners !== undefined && (typeof winners !== 'object' || Array.isArray(winners)))
    throw new PbError('E_INPUT', `profiles/${real}/${PROFILE_FILE}: winners is { <type>: <include> }`);
  return { name: real, types, includes, ordered: s.ordered === true, ...(winners ? { winners } : {}) };
}

/** A profile with its includes resolved, and its open clashes. */
export function showProfile(cwd: string, name: string): ResolvedProfile {
  try {
    return resolveProfile(
      name,
      (n) => readProfileFolder(cwd, n),
      (p) => PACKS[p]?.types ?? (PACKS[p] ? {} : undefined),
      catalogVersion(),
    );
  } catch (e) {
    if (e instanceof PbError) throw e;
    const code = (e as { code?: string }).code === 'E_NOT_FOUND' ? 'E_NOT_FOUND' : 'E_INPUT';
    throw new PbError(code, (e as Error).message, {
      ...(code === 'E_NOT_FOUND' ? { candidates: profileNames(cwd) } : {}),
    });
  }
}

let inForce: { sig: string; name: string } | undefined;

function signature(cwd: string, name: string): string {
  const parts: string[] = [name];
  for (const n of profileNames(cwd))
    for (const f of filesIn(join(cwd, PROFILES_DIR, n)))
      if (/\.selectors\.(ya?ml|json)$|[\\/]profile\.yaml$/i.test(f))
        parts.push(`${f}:${statSync(f).mtimeMs}`);
  return parts.join('|');
}

/**
 * Put the profile named by the `profile` setting in force (or none). An unsettled clash fails here,
 * naming both definitions; a pinned pack made against another version is a note in the run log.
 */
export function ensureProfile(name: string | undefined, cwd = process.cwd()): string | undefined {
  const want = (name ?? '').trim();
  if (!want) {
    if (inForce) {
      setProfileTypes([]);
      setTrustInForce({ trust: [], distrust: [] });
      inForce = undefined;
    }
    return undefined;
  }
  const sig = signature(cwd, want);
  if (inForce?.sig === sig) return inForce.name;
  const r = showProfile(cwd, want);
  if (r.clashes.length) {
    const m = clashMessage(r.clashes[0]);
    const more = r.clashes.length > 1 ? ` (and ${r.clashes.length - 1} more)` : '';
    throw new PbError('E_INPUT', `${m.msg}${more}`, { possibleCause: m.cause });
  }
  setProfileTypes(r.types.map((t) => ({ name: t.name, def: t.def, from: `profile:${t.from.join(' > ')}` })));
  setTrustInForce(profileTrust(cwd, r.name));
  inForce = { sig, name: r.name };
  recordEvent({
    type: 'log',
    level: 'info',
    msg: `profile "${r.name}" in force: ${r.types.length} element types (${[...new Set(r.types.map((t) => t.from.at(-1)))].join(', ') || 'none'})`,
  });
  for (const n of r.notes) recordEvent({ type: 'log', level: 'warn', msg: n });
  return r.name;
}

/** Write the profile's settings block back, keeping everything else on it. */
function writeSettings(cwd: string, name: string, s: Record<string, unknown>): string {
  const dir = dirOf(cwd, name) ?? join(cwd, PROFILES_DIR, name);
  mkdirSync(dir, { recursive: true });
  const f = join(dir, PROFILE_FILE);
  writeFileSync(f, YAML.stringify(s));
  return posix(relative(cwd, f));
}

/** Settle a clash on the profile's settings block: a winner for one type, or the includes' order. */
export function settleProfile(
  cwd: string,
  name: string,
  how: { type?: string; winner?: string; ordered?: boolean },
): { file: string; settings: Record<string, unknown> } {
  if (!dirOf(cwd, name))
    throw new PbError('E_NOT_FOUND', `no profile folder "${name}"`, { candidates: profileNames(cwd) });
  const s = profileSettings(cwd, name);
  if (how.ordered !== undefined) s.ordered = how.ordered;
  if (how.type) {
    const w = { ...((s.winners as Record<string, string>) ?? {}) };
    if (how.winner) w[how.type] = how.winner;
    else delete w[how.type];
    if (Object.keys(w).length) s.winners = w;
    else delete s.winners;
  }
  return { file: writeSettings(cwd, name, s), settings: s };
}

/**
 * Include a folder or a shipped pack in a profile: by reference (a line on the settings block), or
 * as a copy (its types written into profiles/<name>/<from>.selectors.yaml, each stamped `copied`).
 */
export function includeInProfile(
  cwd: string,
  name: string,
  from: string,
  opts: { copy?: boolean; version?: string } = {},
): { file: string; copied?: number } {
  const ref = readInclude(from);
  if (!ref) throw new PbError('E_INPUT', `cannot read the include "${from}"`);
  if (opts.version) ref.version = opts.version;
  if (ref.pack && !PACKS[ref.pack.toLowerCase()])
    throw new PbError('E_NOT_FOUND', `no shipped pack "${ref.pack}"`, { candidates: Object.keys(PACKS) });
  if (ref.profile && !dirOf(cwd, ref.profile))
    throw new PbError('E_NOT_FOUND', `no profile folder "${ref.profile}"`, { candidates: profileNames(cwd) });
  const dir = dirOf(cwd, name) ?? join(cwd, PROFILES_DIR, name);
  mkdirSync(dir, { recursive: true });
  if (opts.copy) {
    const types = ref.pack
      ? Object.entries(PACKS[ref.pack.toLowerCase()].types ?? {}).map(([t, def]) => ({ name: t, def }))
      : showProfile(cwd, ref.profile!).types.map((t) => ({ name: t.name, def: t.def }));
    const at = new Date().toISOString();
    const categories = Object.fromEntries(
      types.map((t) => {
        const { pack: _p, ...def } = t.def as Category;
        return [t.name, { ...def, copied: { from: includeName(ref), version: catalogVersion(), at } }];
      }),
    );
    const f = join(dir, `${includeName(ref).replace(/[^\w.-]+/g, '-')}.selectors.yaml`);
    writeFileSync(
      f,
      `# A copy of ${includeName(ref)}'s element types (principle 20): yours to change; the original stays as it is.\n${YAML.stringify({ categories })}`,
    );
    return { file: posix(relative(cwd, f)), copied: types.length };
  }
  const s = profileSettings(cwd, name);
  const list = Array.isArray(s.includes) ? [...s.includes] : [];
  const n = includeName(ref);
  if (
    !list.some((x) => {
      const r = readInclude(x);
      return r && includeName(r).toLowerCase() === n.toLowerCase();
    })
  )
    list.push(
      ref.version ? (ref.pack ? { pack: ref.pack, version: ref.version } : { profile: ref.profile }) : n,
    );
  s.includes = list;
  return { file: writeSettings(cwd, name, s) };
}

// ---- Trust in attributes (batch 6, CS 46, G119): an ordinary setting on the profile's block ----

/** Which attributes the app's profile trusts or distrusts ("ids change on every build"). */
export interface ProfileTrust {
  trust: string[];
  distrust: string[];
}

/** The `attributes:` setting of a profile's block, as written. */
export function profileTrust(cwd: string, name: string): ProfileTrust {
  const a = (profileSettings(cwd, name).attributes ?? {}) as { trust?: unknown; distrust?: unknown };
  const list = (v: unknown, k: string): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string'))
      throw new PbError(
        'E_INPUT',
        `profiles/${name}/${PROFILE_FILE}: attributes.${k} is a list of attribute names`,
        {
          possibleCause: 'attributes:\n  trust: [data-testid]\n  distrust: [id]',
        },
      );
    return v as string[];
  };
  return { trust: list(a.trust, 'trust'), distrust: list(a.distrust, 'distrust') };
}

let trustNow: ProfileTrust = { trust: [], distrust: [] };

/** The trust lists of the profile in force (empty when none). */
export function trustInForce(): ProfileTrust {
  return trustNow;
}

/** The attributes an identity may rest on: the usual ones and the profile's trusted, less its distrusted. */
export function trustedKeys(base: string[]): string[] {
  const out = [...new Set([...trustNow.trust, ...base])];
  return out.filter((k) => !trustNow.distrust.includes(k));
}

/** Set by ensureProfile (kept here so the trust lists follow the profile in force). */
export function setTrustInForce(t: ProfileTrust): void {
  trustNow = t;
}

/**
 * Migrate apps/<App>/profile/structure.yaml (what profile.learn wrote before CS 46) into the
 * profile's block: profiles/<App>/profile.yaml `attributes: { trust, distrust }` from its verdicts,
 * the evidence under `learned:`; the old file is removed. Returns what it moved.
 */
export function migrateStructureFiles(cwd: string): string[] {
  const apps = join(cwd, 'apps');
  if (!existsSync(apps)) return [];
  const moved: string[] = [];
  for (const app of readdirSync(apps)) {
    const old = join(apps, app, 'profile', 'structure.yaml');
    if (!existsSync(old)) continue;
    const findings = YAML.parse(readFileSync(old, 'utf8')) as LearnedLike | null;
    if (findings) writeLearned(cwd, app, findings);
    rmSync(old);
    try {
      rmdirSync(join(apps, app, 'profile'));
    } catch {
      // the folder holds other files: kept
    }
    moved.push(`${posix(relative(cwd, old))} -> ${PROFILES_DIR}/${app}/${PROFILE_FILE}`);
  }
  return moved;
}

/** What profile.learn finds (the snapshot module's StructureFindings, as plain data). */
export interface LearnedLike {
  environments: string[];
  attributes: { key: string; verdict: string; why: string }[];
  groups: unknown[];
  sections: unknown[];
}

/**
 * Write what was learned into the profile's block: the evidence under `learned:`, and each attribute
 * not yet placed by the person into `attributes.trust` (verdict strong) or `attributes.distrust`.
 * An attribute already in either list stays where the person put it.
 */
export function writeLearned(
  cwd: string,
  app: string,
  f: LearnedLike,
): { file: string; settings: Record<string, unknown> } {
  const name = dirOf(cwd, app)?.split(/[\\/]/).pop() ?? app;
  const s = profileSettings(cwd, name);
  const t = profileTrust(cwd, name);
  const placed = new Set([...t.trust, ...t.distrust]);
  for (const a of f.attributes) {
    if (placed.has(a.key)) continue;
    (a.verdict === 'strong' ? t.trust : t.distrust).push(a.key);
  }
  s.attributes = { trust: t.trust, distrust: t.distrust };
  s.learned = f;
  return { file: writeSettings(cwd, name, s), settings: s };
}

/**
 * An identity fallback (CS 46, G119): found again by text, labels or position, not by a trusted
 * attribute. An info line in the run log; with the evaluation setting `profileEvaluation` on
 * (vetting a new profile), a warning starting "identity review:" that the dashboard lists.
 */
export function identityFallback(what: string, how = 'text, labels and position'): void {
  let review = false;
  try {
    review = currentSettings().profileEvaluation;
  } catch {
    // outside a run
  }
  recordEvent({
    type: 'log',
    level: review ? 'warn' : 'info',
    msg: `${review ? 'identity review: ' : ''}identity fallback: ${what} found again by ${how}, no trusted attribute`,
  });
}

/**
 * A step leaning on an attribute the profile marks untrustworthy (an attribute check, a page query
 * naming it): a warning in the run log (CS 46, G119).
 */
export function warnIfDistrusted(what: string): void {
  for (const k of trustNow.distrust) {
    const re = new RegExp(`(^|[^\\w-])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w-]|$)`);
    if (re.test(what))
      recordEvent({
        type: 'log',
        level: 'warn',
        msg: `leans on "${k}", which the profile marks untrustworthy: ${what}`,
      });
  }
}
