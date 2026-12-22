// Profiles as folders on disk: profiles/<Name>/ is a profile when it holds a settings block, an
// ordinary block (AGENTS.md principle 18), profiles/<Name>/profile.ts:
//
//   export default profile({
//     includes: ['Pega', 'builtin:pega', { builtIn: 'salesforce', version: '0.4.0' }], // by reference
//     ordered: true,             // the includes list's order sets priority (else a clash fails)
//     winners: { Field: 'Pega' }, // or a winner for one type
//   });
//
// What a profile defines is in the other files of its folder, one definition to a file
// (`profilefiles.ts`); its element types are the `categories:` of the *.selectors.yaml (or .json)
// files there. The profile in force is the inherited setting `profile` (master block or any block
// below). The order: PlayBlocks' default profile, the project's default profile (profiles/default/), a
// loaded profile (built-in ones too), nested profiles, the project's edits. An unsettled clash between
// includes fails the step with a message naming both definitions; the Workbench shows it red on the
// profile's settings block. A copy (`profile.include --copy`) writes the included folder's types into
// the profile, each stamped with where it came from (principle 20).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  builtinCategory,
  projectCategory,
  registerCategory,
  resolveProfile,
  setProfileRemoved,
  setProfileIconNames,
  setProfileTypes,
  unregisterCategory,
  activeBranch,
  onActiveBranch,
} from '../element-types/index.ts';
import {
  type KeysBySystem,
  type SecretFieldDef,
  setProfileSecretFields,
  setProfileShortcuts,
} from '../driver/index.ts';
import { setProfileServices } from '../calls/index.ts';
import { loadBlocksIn } from './blocks.ts';
import { withNamedProfile } from './core.ts';
import { checkType, type RefusedType } from './tags.ts';
import {
  chainTo,
  type HeldDefinition,
  heldOf,
  holdsNow,
  layersOf,
  needProfile,
  partsOver,
  PROFILE_FILE,
  profileDir,
  profileFiles,
  profileFolders,
  profileName,
  PROFILES_DIR,
  profilesChanged,
  profilesStamp,
  ROOT_PROFILE,
} from './profilefiles.ts';
import { recordEvent, tagTest } from '../records/index.ts';
import { readBlockFile, writeBlockFile } from '../data/index.ts';
import { checkSettings, currentSettings, splitProfile } from '../settings/index.ts';
import { kinds, lazyModule, PbError } from '../registry/index.ts';
import { toPosix } from '../paths/index.ts';

const YAML = lazyModule<typeof YAMLTypes>('yaml');

const PROFILE_INTRO =
  "// A profile's settings block: its settings, what it includes and how clashes are settled, and which\n// attributes to trust. What it defines is in the other files of its folder, one definition to a file.\n";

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
  const dir = profileDir(cwd, name);
  if (!dir) return {};
  const f = join(dir, PROFILE_FILE);
  const v = readBlockFile(f, 'profile', toPosix(relative(cwd, f)))?.header;
  if (v === null || v === undefined) return {};
  if (typeof v !== 'object' || Array.isArray(v))
    throw new PbError('E_INPUT', `${toPosix(relative(cwd, f))} is a map of settings`, {
      possibleCause: "the header may not be a map: profile({ includes: ['Pega'], ordered: true })",
    });
  // A copy: the file's read is shared, and a caller may change what it is given before writing.
  return { ...(v as Record<string, unknown>) };
}

/** Read one profile folder: its own types and its settings block. */
export function readProfileFolder(cwd: string, name: string): ProfileFolder | undefined {
  const real = profileName(cwd, name);
  if (!real) return undefined;
  const types: ProfileFolder['types'] = {};
  for (const f of profileFiles(cwd, real)) {
    if (!/\.selectors\.(ya?ml|json)$/i.test(f)) continue;
    const v = (parse(f) ?? {}) as { categories?: Record<string, unknown> };
    for (const [t, q] of Object.entries(v.categories ?? {})) {
      const def = (typeof q === 'string' ? { query: q } : q) as Partial<Category>;
      const rel = toPosix(relative(cwd, f));
      if (types[t])
        throw new PbError('E_INPUT', `profile "${real}" defines "${t}" twice: ${types[t].file} and ${rel}`);
      types[t] = { def, file: rel };
    }
  }
  const s = profileSettings(cwd, real);
  const raw = s.includes === undefined ? [] : s.includes;
  if (!Array.isArray(raw))
    throw new PbError('E_INPUT', `profiles/${real}/${PROFILE_FILE}: includes is a list`, {
      possibleCause:
        'includes may be written as a single value (a list: [Pega, builtin:pega, { builtIn: salesforce, version: 1.2.0 }])',
    });
  const includes: IncludeRef[] = raw.map((x) => {
    const r = readInclude(x);
    if (!r)
      throw new PbError(
        'E_INPUT',
        `profiles/${real}/${PROFILE_FILE}: cannot read the include ${JSON.stringify(x)}`,
        {
          possibleCause:
            'the include may be written in another form (a profile folder name, builtin:<name>, { profile: <name> } or { builtIn: <name>, version: <x.y.z> })',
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
    const lost = (e as { code?: string }).code === 'E_NOT_FOUND';
    if (lost) needProfile(cwd, name);
    throw new PbError(lost ? 'E_NOT_FOUND' : 'E_INPUT', (e as Error).message, {
      ...(lost ? { candidates: profileFolders(cwd) } : {}),
    });
  }
}

let inForce: { sig: string; name: string; refused: RefusedType[] } | undefined;
/** The profile in force's pinned built-in profiles made against another version. */
let versionNotes: string[] = [];
const PIN_NOTE = /pins the built-in profile "([^"]+)" to (\S+);/;

/**
 * A pinned built-in profile of another version is a warning, never a failure, and every test that
 * runs under it is tagged with the mismatch (its record's tags, the dashboard, what agents read); a
 * later failure lists it as a possible cause. Once per test, however many steps put the profile in
 * force.
 */
function tagMismatches(): void {
  for (const n of versionNotes) {
    const m = PIN_NOTE.exec(n);
    if (!m) continue;
    tagTest(
      'profile-version',
      n.replace(/ \(the upgrade check lists what changed\)$/, ''),
      `@profile-version:${m[1]}@${m[2]}`,
    );
  }
}

/** The mismatches of the profile in force, as their notes. */
export function profileVersionNotes(): string[] {
  return [...versionNotes];
}
/** Types the project's default profile registered (so a change can take them back). */
let fromDefault: string[] = [];

/** The definitions of the profiles in force, by kind, the innermost of each name. */
let inForceNow: { cwd: string; chain: string[] } | undefined;

/**
 * What the profiles in force define of a kind, each name once, by the innermost profile that gives it,
 * with its parts worked out; one with no parts is switched off.
 */
export function profileDefinitions(kind: string): HeldDefinition[] {
  return inForceNow ? heldOf(inForceNow.cwd, inForceNow.chain, kind) : [];
}

/** The chain of profiles to load: the root profile, then each level of the one named. */
export function profileChain(name: string | undefined, cwd = process.cwd()): string[] {
  const chain = chainTo(cwd, name).filter((n) => n !== ROOT_PROFILE || profileDir(cwd, n));
  // A project profile sits under a node of the built-in profile tree: `under:
  // 'desktop'` on its settings block puts it in force only where the step runs on that branch.
  return chain.filter((n) => {
    let under: unknown;
    try {
      under = profileSettings(cwd, n).under;
    } catch {
      return true;
    }
    return typeof under !== 'string' || onActiveBranch(under);
  });
}

/**
 * Put the profile named by the `profile` setting in force (or none), after the project's default
 * profile (`profiles/default/`, always loaded first; its types are the project's own top-level
 * ones). A nested profile ("Pega/Claims") loads each level in turn, each narrowing the one above.
 * An unsettled clash fails here, naming both definitions; a pinned built-in profile made against
 * another version is a note in the run log.
 */
export function ensureProfile(name: string | undefined, cwd = process.cwd()): string | undefined {
  const shown = putInForce(name, cwd);
  const [first] = inForce?.refused ?? [];
  if (first) throw first.error;
  return shown;
}

/** The same with every type that loads: those refused are kept with the profile (`inForce.refused`). */
function putInForce(name: string | undefined, cwd: string): string | undefined {
  const want = (name ?? '').trim();
  const chain = profileChain(want, cwd);
  if (!chain.length) {
    if (inForce) {
      setProfileTypes([]);
      setProfileRemoved([]);
      setTrustInForce({ trust: [], distrust: [] });
      for (const t of fromDefault) unregisterCategory(t);
      fromDefault = [];
      inForceNow = undefined;
      handOver();
      inForce = undefined;
      versionNotes = [];
    }
    return undefined;
  }
  // Whether a type that holds only while something does holds is part of it: it may change between steps.
  const conds = chain.map((n) => conditionsOf(cwd, n)).join(';');
  const sig = `${chain.join('>')}|${profilesStamp(cwd)}|${conds}|${activeBranch().join('>')}`;
  inForceNow = { cwd, chain };
  // The other definitions are worked out over one another each time one changed, or its condition did.
  handOver();
  if (inForce?.sig === sig) {
    tagMismatches();
    return inForce.name;
  }
  const folded = foldProfiles(cwd, chain);
  // A profile's types hold a type's parts, and carry tags and say how states show, of the grammar in
  // force under its chain.
  const refused: RefusedType[] = [];
  const holds = (t: { name: string; def: unknown; from?: string }): boolean => {
    try {
      const def = t.def as { tags?: unknown; states?: unknown; variants?: unknown };
      checkType(t.name, def, t.from ?? 'a profile', cwd, chain);
      return true;
    } catch (e) {
      if (!(e instanceof PbError)) throw e;
      refused.push({ kind: 'type', name: t.name, file: t.from ?? 'a profile', error: e });
      return false;
    }
  };
  const defaultTypes = folded.defaultTypes.filter(holds);
  const types = [...folded.types.values()].filter(holds);
  for (const t of fromDefault) unregisterCategory(t);
  fromDefault = [];
  for (const t of defaultTypes) {
    registerCategory(t.name, t.def as never);
    fromDefault.push(t.name);
  }
  for (const note of folded.notes) recordEvent({ type: 'log', level: 'warn', msg: note });
  versionNotes = folded.notes.filter((n) => PIN_NOTE.test(n));
  tagMismatches();
  setProfileTypes(types);
  setProfileRemoved(folded.removed);
  const last = chain.filter((n) => n !== ROOT_PROFILE).at(-1);
  setTrustInForce(last ? profileTrust(cwd, last) : { trust: [], distrust: [] });
  const shown = last ? (showProfile(cwd, last).name ?? last) : ROOT_PROFILE;
  inForce = { sig, name: shown, refused };
  const ways = profileDefinitions('verb way').filter((h) => h.parts);
  recordEvent({
    type: 'log',
    level: 'info',
    msg: `profile "${chain.join(' > ')}" in force: ${folded.types.size + fromDefault.length} element types${ways.length ? `, verbs ${ways.map((h) => h.key).join(', ')}` : ''}${folded.applied.length ? `; ${folded.applied.join('; ')}` : ''}`,
  });
  return want ? shown : undefined;
}

let handedFor: unknown;
/** Hand the definitions in force to the modules that use them: the shortcuts, the icon names, the secret fields, the services' checks. */
function handOver(): void {
  const { cwd, chain } = inForceNow ?? { cwd: '', chain: [] };
  const layers = inForceNow && layersOf(cwd, chain);
  if (layers && layers === handedFor) return;
  handedFor = layers;
  const parts = <T>(kind: string) =>
    profileDefinitions(kind).map((h): [string, T | undefined] => [h.key, h.parts as T | undefined]);
  setProfileShortcuts(parts<KeysBySystem>('shortcut'));
  setProfileIconNames(parts<{ names: string[] }>('icon').map(([m, p]) => [m, p?.names]));
  setProfileSecretFields(parts<SecretFieldDef>('secret field'));
  // A service's health check is its address and calls; a service defined only by its fields has none.
  setProfileServices(
    Object.fromEntries(
      parts<{ address?: string; calls?: string[] }>('service').filter(([, p]) => p?.address || p?.calls),
    ) as never,
  );
}

/**
 * What `look` gives with a profile in force as a run under it has it, told which of its types are
 * refused; the one in force before is put back. A profile that does not load fails here, with its own
 * reason.
 */
export function underProfile<T>(
  cwd: string,
  name: string | undefined,
  look: (refused: RefusedType[]) => T,
): T {
  const before = inForce?.name;
  try {
    putInForce(name, cwd);
    return look(inForce?.refused ?? []);
  } finally {
    putInForce(before === ROOT_PROFILE ? '' : before, cwd);
  }
}

/** Read steps as a step does that a named profile is switched on for: its element types and its words in force. */
export const readUnder = <T>(cwd: string, name: string | undefined, read: () => T): T =>
  name === undefined ? read() : underProfile(cwd, name, () => withNamedProfile(name, read));

/** An element type's definition, beside its own parts how it stands to the one above. */
interface Standing {
  above?: true | string;
  while?: string;
}

function conditionsOf(cwd: string, name: string): string {
  let types: ProfileFolder['types'];
  try {
    types = readProfileFolder(cwd, name)?.types ?? {};
  } catch {
    return '';
  }
  return Object.entries(types)
    .filter(([, t]) => (t.def as Standing).while)
    .map(([k, t]) => `${k}=${holdsNow((t.def as Standing).while)}`)
    .join(',');
}

type TypeEntry = { name: string; def: Partial<Category>; from: string };

/** The element types the chain of profiles puts in force, layer by layer (also what the effective view shows). */
interface FoldedProfile {
  /** The project's default profile's types (registered as the project's own). */
  defaultTypes: TypeEntry[];
  /** The loaded and nested profiles' types, folded. */
  types: Map<string, TypeEntry>;
  /** Types a profile switches off. */
  removed: string[];
  /** Each layer's own types. */
  layers: { name: string; types: Map<string, TypeEntry> }[];
  /** What a type that starts from another, or does not hold now, did, for the run log. */
  applied: string[];
  notes: string[];
}

/** Fold the chain's element types: each layer's own over the ones before, as each stands to them. */
export function foldProfiles(cwd: string, chain: string[]): FoldedProfile {
  const out: FoldedProfile = {
    defaultTypes: [],
    types: new Map(),
    removed: [],
    layers: [],
    applied: [],
    notes: [],
  };
  const kind = kinds().find((k) => k.id === 'type')!;
  const removed = new Set<string>();
  const offAt = new Map(
    layersOf(cwd, chain).map((l) => [
      l.profile,
      l.held.filter((h) => h.kind === 'type' && !h.parts).map((h) => h.key.toLowerCase()),
    ]),
  );
  for (const n of chain) {
    const r = showProfile(cwd, n);
    if (r.clashes.length) {
      const m = clashMessage(r.clashes[0]);
      const more = r.clashes.length > 1 ? ` (and ${r.clashes.length - 1} more)` : '';
      throw new PbError('E_INPUT', `${m.msg}${more}`, { possibleCause: m.cause });
    }
    const ownTypes = new Map<string, TypeEntry>();
    for (const t of r.types) {
      const { above, while: when, ...def } = t.def as Partial<Category> & Standing;
      const k = t.name.toLowerCase();
      if (when !== undefined && !holdsNow(when)) {
        out.applied.push(`the type ${t.name} of ${n}: its condition is false, so it is the one above`);
        continue;
      }
      const from = n === ROOT_PROFILE ? 'default' : `profile:${t.from.join(' > ')}`;
      if (above === undefined) {
        ownTypes.set(k, { name: t.name, def, from });
        continue;
      }
      const base = typeAbove(out, above, k);
      if (!base)
        throw new PbError(
          'E_CONFIG',
          `${t.file}: the type "${t.name}" starts from ${above === true ? 'the one above it' : `"${above}"`}, which has none`,
        );
      ownTypes.set(k, {
        name: t.name,
        def: partsOver(kind, base.def as Record<string, unknown>, def) as Partial<Category>,
        from: `${from} (from ${base.from})`,
      });
      out.applied.push(`the type ${t.name} of ${n} starts from ${base.from}`);
    }
    out.layers.push({ name: n, types: ownTypes });
    out.notes.push(...(n === ROOT_PROFILE ? [] : r.notes));
    // An element type the profile switches off is not there while the profile is in force: no layer
    // below gives it; its own folder may.
    for (const k of offAt.get(n) ?? []) {
      out.types.delete(k);
      out.defaultTypes = out.defaultTypes.filter((t) => t.name.toLowerCase() !== k);
      removed.add(k);
    }
    if (n === ROOT_PROFILE) out.defaultTypes = [...ownTypes.values()];
    else for (const [k, t] of ownTypes) out.types.set(k, t);
    for (const k of ownTypes.keys()) removed.delete(k);
  }
  out.removed = [...removed];
  return out;
}

/** The type a definition starts from: the one in force above it, or the one of a layer by its name. */
function typeAbove(f: FoldedProfile, above: true | string, k: string): TypeEntry | undefined {
  const shipped = (): TypeEntry | undefined => {
    const b = builtinCategory(k);
    return b && { name: k, def: { ...b }, from: 'PlayBlocks' };
  };
  const layer = above === true ? undefined : above.trim().toLowerCase();
  if (layer === 'playblocks') return shipped();
  const upTo =
    layer === undefined ? f.layers.length : f.layers.findIndex((x) => x.name.toLowerCase() === layer) + 1;
  for (const l of f.layers.slice(0, upTo).reverse()) if (l.types.has(k)) return l.types.get(k);
  const p = projectCategory(k);
  if (p && (layer === undefined || upTo)) return { name: k, def: p, from: ROOT_PROFILE };
  return layer === undefined || upTo ? shipped() : undefined;
}

/**
 * Load the code of the profiles in the chain (each folder's own `blocks/`: template functions
 * defined with defineFunction). Once per folder per process.
 */
export async function loadProfileBlocks(name: string | undefined, cwd = process.cwd()): Promise<void> {
  for (const n of profileChain(name, cwd)) {
    const dir = profileDir(cwd, n);
    if (dir) await loadBlocksIn(join(dir, 'blocks'));
  }
}

/** Write the profile's settings block back, keeping everything else on it. */
function writeSettings(cwd: string, name: string, s: Record<string, unknown>): string {
  const dir = profileDir(cwd, name) ?? join(cwd, PROFILES_DIR, name);
  mkdirSync(dir, { recursive: true });
  const f = join(dir, PROFILE_FILE);
  writeBlockFile(f, 'profile', s, PROFILE_INTRO, toPosix(relative(cwd, f)));
  profilesChanged();
  return toPosix(relative(cwd, f));
}

/**
 * Write the settings on a profile's settings block: the whole map of settings, as for the master
 * block; how the profile is made (includes, ordered, winners) is kept.
 */
export function writeProfileSettings(
  cwd: string,
  name: string,
  settings: Record<string, unknown>,
): { file: string; settings: Record<string, unknown> } {
  needProfile(cwd, name);
  const was = profileSettings(cwd, name);
  checkSettings(splitProfile(settings).settings, `profiles/${name}/${PROFILE_FILE}`);
  const kept = Object.fromEntries(
    Object.entries(was).filter(([k]) => ['includes', 'ordered', 'winners'].includes(k)),
  );
  const s = { ...kept, ...settings };
  return { file: writeSettings(cwd, name, s), settings: s };
}

/** Make a profile where there is none: its folder, with a settings block that sets nothing yet; the folder. */
export function makeProfile(cwd: string, name: string): string {
  if (!profileDir(cwd, name)) writeSettings(cwd, name, {});
  return profileDir(cwd, name)!;
}

/** Settle a clash on the profile's settings block: a winner for one type, or the includes' order. */
export function settleProfile(
  cwd: string,
  name: string,
  how: { type?: string; winner?: string; ordered?: boolean },
): { file: string; settings: Record<string, unknown> } {
  needProfile(cwd, name);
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
    throw new PbError('E_NOT_FOUND', `no built-in profile "${ref.pack}"`, { candidates: Object.keys(PACKS) });
  if (ref.profile) needProfile(cwd, ref.profile);
  const dir = makeProfile(cwd, name);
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
    return { file: toPosix(relative(cwd, f)), copied: types.length };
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

// ---- The locale: a locale profile the profile includes, or none ----

/** The locale profiles PlayBlocks ships (us, ca, uk, au, eu). */
const LOCALES = Object.keys(PACKS).filter((k) => PACKS[k].locale);

/**
 * A profile's locale: the locale profile it includes, or none. Given a locale, it is set: written
 * first among the includes (none takes it out). Nothing is guessed from the machine.
 */
export function profileLocale(
  cwd: string,
  name: string,
  locale?: string,
): { profile: string; locale: string; choices: { name: string; label: string }[]; file?: string } {
  const choices = [
    { name: 'none', label: 'None' },
    ...LOCALES.map((k) => ({ name: k, label: PACKS[k].label ?? k })),
  ];
  const s = profileSettings(cwd, name);
  const list = Array.isArray(s.includes) ? [...s.includes] : [];
  const isLocale = (x: unknown) => {
    const p = readInclude(x)?.pack?.toLowerCase();
    return !!p && LOCALES.includes(p);
  };
  const now = readInclude(list.find(isLocale))?.pack?.toLowerCase() ?? 'none';
  if (locale === undefined) return { profile: name, locale: now, choices };
  const want = locale.trim().toLowerCase();
  if (want !== 'none' && !LOCALES.includes(want))
    throw new PbError('E_INPUT', `no locale "${locale}"`, { candidates: ['none', ...LOCALES] });
  const rest = list.filter((x) => !isLocale(x));
  s.includes = want === 'none' ? rest : [`builtin:${want}`, ...rest];
  if (!(s.includes as unknown[]).length) delete s.includes;
  return { profile: name, locale: want, choices, file: writeSettings(cwd, name, s) };
}

// ---- Trust in attributes: an ordinary setting on the profile's block ----

/** Which attributes the app's profile trusts or distrusts ("ids change on every build"). */
interface ProfileTrust {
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
          possibleCause:
            'the attribute lists may be written in another form (attributes:\n  trust: [data-testid]\n  distrust: [id])',
        },
      );
    return v as string[];
  };
  return { trust: list(a.trust, 'trust'), distrust: list(a.distrust, 'distrust') };
}

let trustNow: ProfileTrust = { trust: [], distrust: [] };

/** The attributes an identity may rest on: the usual ones and the profile's trusted, less its distrusted. */
export function trustedKeys(base: string[]): string[] {
  const out = [...new Set([...trustNow.trust, ...base])];
  return out.filter((k) => !trustNow.distrust.includes(k));
}

/** Set by ensureProfile (kept here so the trust lists follow the profile in force). */
function setTrustInForce(t: ProfileTrust): void {
  trustNow = t;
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
  const name = profileDir(cwd, app)?.split(/[\\/]/).pop() ?? app;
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
 * An identity fallback: found again by text, labels or position, not by a trusted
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
 * naming it): a warning in the run log.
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

/** The profile builder's catalog map, a block: profiles/<App>/catalog-map.ts. */
const CATALOG_MAP_FILE = 'catalog-map.ts';
/** A profile's catalog map file, or undefined. */
export function catalogMapFile(cwd: string, name: string): string | undefined {
  const dir = profileDir(cwd, name) ?? join(cwd, PROFILES_DIR, name);
  return existsSync(join(dir, CATALOG_MAP_FILE)) ? join(dir, CATALOG_MAP_FILE) : undefined;
}

/** A profile's catalog map as written, or undefined. */
export function readCatalogMap(cwd: string, name: string): Record<string, unknown> | undefined {
  const f = catalogMapFile(cwd, name);
  if (!f) return undefined;
  return readBlockFile(f, 'catalogMap', toPosix(relative(cwd, f)))?.header;
}

/** Write a profile's catalog map block; returns the file. */
export function writeCatalogMap(cwd: string, name: string, map: Record<string, unknown>): string {
  const f = join(makeProfile(cwd, name), CATALOG_MAP_FILE);
  if (existsSync(f)) rmSync(f);
  writeBlockFile(
    f,
    'catalogMap',
    map,
    `// The catalog mapped onto ${name} (profile.map; rerun with --again after an upgrade). A block.\n`,
    toPosix(relative(cwd, f)),
  );
  return f;
}
