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
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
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
      fix: 'includes: [Pega]\nordered: true',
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
      fix: 'includes: [Pega, pack:pega, { pack: salesforce, version: 1.2.0 }]',
    });
  const includes: IncludeRef[] = raw.map((x) => {
    const r = readInclude(x);
    if (!r)
      throw new PbError(
        'E_INPUT',
        `profiles/${real}/${PROFILE_FILE}: cannot read the include ${JSON.stringify(x)}`,
        {
          fix: 'an include is a profile folder name, pack:<name>, { profile: <name> } or { pack: <name>, version: <x.y.z> }',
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
    throw new PbError('E_INPUT', `${m.msg}${more}`, { fix: m.fix });
  }
  setProfileTypes(r.types.map((t) => ({ name: t.name, def: t.def, from: `profile:${t.from.join(' > ')}` })));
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
