// Profiles as folders on disk: profiles/<Name>/ holds anything; its element
// types are the `categories:` of the *.selectors.yaml (or .json) files inside it, and its settings
// block is an ordinary block (AGENTS.md principle 18), profiles/<Name>/profile.ts:
//
//   export default profile({
//     includes: ['Pega', 'builtin:pega', { builtIn: 'salesforce', version: '0.4.0' }], // by reference
//     ordered: true,             // the includes list's order sets priority (else a clash fails)
//     winners: { Field: 'Pega' }, // or a winner for one type
//   });
//
// The profile in force is the inherited setting `profile` (master block or any block below). The
// order: PlayBlocks' default profile, the project's default profile
// (profiles/default/), a loaded profile (built-in ones too), nested profiles, the project's edits. An unsettled
// clash between includes fails the step with a message naming both definitions; the Workbench shows
// it red on the profile's settings block. A copy (`profile.include --copy`) writes the included
// folder's types into the profile, each stamped with where it came from (principle 20).
import { BUILTIN_CAUSES } from './causes.ts';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
  categoryNames,
  projectCategory,
  registerCategory,
  resolveProfile,
  setProfileRemoved,
  typeSources,
  setProfileIconNames,
  setProfileTypes,
  unregisterCategory,
  activeBranch,
  onActiveBranch,
} from '../element-types/index.ts';
import {
  type KeysBySystem,
  type SecretFieldDef,
  setProfileShortcuts,
  shortcutList,
} from '../driver/index.ts';
import { BUILT_IN_PROGRAMS } from './apps.ts';
import { setProfileServices } from '../calls/index.ts';
import { loadBlocksIn } from './blocks.ts';
import { checkType, type RefusedType } from './tags.ts';
import { recordEvent, tagTest } from '../records/index.ts';
import { readBlockFile, writeBlockFile } from '../data/index.ts';
import { resolve } from '../template/index.ts';
import { checkSettings, currentSettings, splitProfile } from '../settings/index.ts';
import { lazyModule, PbError } from '../registry/index.ts';
import { toPosix } from '../paths/index.ts';

const YAML = lazyModule<typeof YAMLTypes>('yaml');

export const PROFILES_DIR = 'profiles';
const PROFILE_FILE = 'profile.ts';
/** A profile folder's settings block file, or undefined. */
function blockFileIn(dir: string): string | undefined {
  return existsSync(join(dir, PROFILE_FILE)) ? join(dir, PROFILE_FILE) : undefined;
}

const PROFILE_INTRO =
  "// A profile's settings block: what it includes and how clashes are settled, its\n// verbs, shortcuts, program names, icon names, possible causes and trust lists. Plain values only.\n";

/** The profile folders under profiles/. */
export function profileNames(cwd = process.cwd()): string[] {
  const root = join(cwd, PROFILES_DIR);
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter((n) => !n.startsWith('.') && statSync(join(root, n)).isDirectory())
    .sort();
}

function dirOf(cwd: string, name: string): string | undefined {
  // A nested profile is written with its parents: "Pega/Claims".
  let dir = join(cwd, PROFILES_DIR);
  for (const part of name.trim().split(/[\\/]/).filter(Boolean)) {
    if (!existsSync(dir)) return undefined;
    const n = readdirSync(dir).find(
      (x) => x.toLowerCase() === part.toLowerCase() && statSync(join(dir, x)).isDirectory(),
    );
    if (!n) return undefined;
    dir = join(dir, n);
  }
  return dir === join(cwd, PROFILES_DIR) ? undefined : dir;
}

function filesIn(dir: string, depth = 0): string[] {
  if (depth > 6) return [];
  const out: string[] = [];
  for (const n of readdirSync(dir).sort()) {
    if (n.startsWith('.') || n === 'node_modules') continue;
    const f = join(dir, n);
    // A folder with its own settings block is a nested profile, not part of this one.
    if (statSync(f).isDirectory()) {
      if (!blockFileIn(f)) out.push(...filesIn(f, depth + 1));
    } else out.push(f);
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
  const f = blockFileIn(dir);
  if (!f) return {};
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
  const dir = dirOf(cwd, name);
  if (!dir) return undefined;
  const real = toPosix(relative(join(cwd, PROFILES_DIR), dir));
  const types: ProfileFolder['types'] = {};
  for (const f of filesIn(dir)) {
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
    const code = (e as { code?: string }).code === 'E_NOT_FOUND' ? 'E_NOT_FOUND' : 'E_INPUT';
    throw new PbError(code, (e as Error).message, {
      ...(code === 'E_NOT_FOUND' ? { candidates: profileNames(cwd) } : {}),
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

/** The project's default profile: the folder always loaded first. */
const DEFAULT_PROFILE = 'default';

/**
 * Everything looked up by name that a profile holds besides its types: the
 * sections of its settings block. Merged along the chain (the default profile, then the profile in
 * force and the ones nested in it); the later wins.
 */
interface ProfileSections {
  // In each map, the value "off" switches off the entry of that name (a later profile may give it again).
  /** Action words: a verb done the profile's way for every element (step sentences; `run "<key>"` runs a flow or step by key). */
  verbs: Record<string, string>;
  /** Keyboard shortcut names: { "Save all": { windows: Control+Shift+S, mac: Meta+Alt+S } }. */
  shortcuts: Record<string, KeysBySystem | 'off'>;
  /** Desktop program names: { "Claims client": { win32: C:/Apps/claims.exe } }. */
  programs: Record<string, Record<string, string> | 'off'>;
  /** Icon name maps: { close: [dismiss-x] }. */
  icons: Record<string, string[] | 'off'>;
  /**
   * Possible causes: { when, cause } entries, the project's own; `replaces` names a
   * built-in entry it overrides (cause `off` drops that one).
   */
  causes: { when: string; cause: string; from?: string; replaces?: string }[];
  /** Secret-field definitions (blocks), added to the secretFields setting's list. */
  secretFields: SecretFieldDef[];
  /**
   * Services by name: what each is (its fields, the settings block for its values) and its health
   * check (address and calls, as in data/services.yaml; the project's file wins by name).
   */
  services: Record<string, Record<string, unknown>>;
}

const emptySections = (): ProfileSections => ({
  verbs: {},
  shortcuts: {},
  programs: {},
  icons: {},
  causes: [],
  secretFields: [],
  services: {},
});
let sections: ProfileSections = emptySections();

/** The sections of the profiles in force. */
export function profileSections(): ProfileSections {
  return sections;
}

function readSections(cwd: string, name: string, into: ProfileSections): void {
  const s = profileSettings(cwd, name);
  const map = (k: string) => {
    const v = s[k];
    if (v === undefined) return {};
    if (v === null || typeof v !== 'object' || Array.isArray(v))
      throw new PbError('E_INPUT', `profiles/${name}/${PROFILE_FILE}: ${k} is a map`);
    return v as Record<string, never>;
  };
  Object.assign(into.verbs, map('verbs'));
  Object.assign(into.shortcuts, map('shortcuts'));
  Object.assign(into.programs, map('programs'));
  for (const [m, names] of Object.entries(map('icons') as Record<string, unknown>)) {
    const before = into.icons[m];
    into.icons[m] =
      names === 'off'
        ? 'off'
        : [
            ...(Array.isArray(before) ? before : []),
            ...(Array.isArray(names) ? names.map(String) : [String(names)]),
          ];
  }
  Object.assign(into.services, map('services'));
  const sf = s.secretFields;
  if (sf !== undefined) {
    if (!Array.isArray(sf))
      throw new PbError(
        'E_INPUT',
        `profiles/${name}/${PROFILE_FILE}: secretFields is a list of field definitions`,
      );
    into.secretFields.push(...(sf as SecretFieldDef[]));
  }
  const causes = s.causes;
  if (causes !== undefined) {
    if (!Array.isArray(causes))
      throw new PbError('E_INPUT', `profiles/${name}/${PROFILE_FILE}: causes is a list of { when, cause }`);
    for (const c of causes as { when?: unknown; cause?: unknown; replaces?: unknown }[]) {
      if (typeof c?.cause !== 'string') continue;
      const replaces = typeof c.replaces === 'string' ? c.replaces : undefined;
      // A replacing entry may leave `when` out: it keeps the built-in entry's trigger.
      const when = typeof c.when === 'string' ? c.when : BUILTIN_CAUSES.find((b) => b.id === replaces)?.when;
      if (when)
        into.causes.push({
          when,
          cause: c.cause,
          from: `profile ${name}`,
          ...(replaces ? { replaces } : {}),
        });
    }
  }
}

/** The chain of profile folders to load: the default profile, then each level of the one named. */
export function profileChain(name: string | undefined, cwd = process.cwd()): string[] {
  const chain: string[] = [];
  if (dirOf(cwd, DEFAULT_PROFILE)) chain.push(DEFAULT_PROFILE);
  const parts = (name ?? '').trim().split(/[\\/]/).filter(Boolean);
  for (let i = 1; i <= parts.length; i++) {
    const n = parts.slice(0, i).join('/');
    if (n.toLowerCase() !== DEFAULT_PROFILE) chain.push(n);
  }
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

function signature(cwd: string, name: string): string {
  const parts: string[] = [name];
  for (const n of profileNames(cwd))
    for (const f of filesIn(join(cwd, PROFILES_DIR, n)).concat(nestedFiles(join(cwd, PROFILES_DIR, n))))
      if (/\.selectors\.(ya?ml|json)$|[\\/]profile\.(ya?ml|ts)$|[\\/]grammar\.json$/i.test(f))
        parts.push(`${f}:${statSync(f).mtimeMs}:${statSync(f).size}`);
  // The project's own grammar takes types out too.
  const root = join(cwd, 'grammar.json');
  if (existsSync(root)) parts.push(`${root}:${statSync(root).mtimeMs}:${statSync(root).size}`);
  return parts.join('|');
}

/** Files of the nested profiles under a folder (their own signature counts too). */
function nestedFiles(dir: string, depth = 0): string[] {
  if (depth > 4 || !existsSync(dir)) return [];
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (!statSync(f).isDirectory() || n.startsWith('.')) continue;
    if (blockFileIn(f)) out.push(...filesIn(f));
    out.push(...nestedFiles(f, depth + 1));
  }
  return out;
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
      sections = emptySections();
      setProfileShortcuts({});
      setProfileIconNames({});
      setProfileServices({});
      inForce = undefined;
      versionNotes = [];
    }
    return undefined;
  }
  // A conditional entry's condition is part of the signature: it may change between steps.
  const conds = chain.map((n) => conditionsOf(cwd, n)).join(';');
  const sig = `${signature(cwd, chain.join('>'))}|${conds}|${activeBranch().join('>')}`;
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
  sections = folded.sections;
  setProfileShortcuts(sections.shortcuts);
  setProfileIconNames(sections.icons);
  // A service's health check is its address and calls; a service defined only by its fields has none.
  setProfileServices(
    Object.fromEntries(
      Object.entries(sections.services).filter(([, d]) => d.address !== undefined || d.calls !== undefined),
    ) as never,
  );
  const last = chain.filter((n) => n !== DEFAULT_PROFILE).at(-1);
  setTrustInForce(last ? profileTrust(cwd, last) : { trust: [], distrust: [] });
  const shown = last ? (showProfile(cwd, last).name ?? last) : DEFAULT_PROFILE;
  inForce = { sig, name: shown, refused };
  recordEvent({
    type: 'log',
    level: 'info',
    msg: `profile "${chain.join(' > ')}" in force: ${folded.types.size + fromDefault.length} element types${Object.keys(sections.verbs).length ? `, verbs ${Object.keys(sections.verbs).join(', ')}` : ''}${folded.applied.length ? `; ${folded.applied.join('; ')}` : ''}`,
  });
  return want ? shown : undefined;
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
    putInForce(before === DEFAULT_PROFILE ? '' : before, cwd);
  }
}

/**
 * One entry of a profile's block that changes what it inherits, keyed
 * "<section>:<name>" (`types:Field`, `verbs:click`, `shortcuts:Save all`):
 *   { from: 'PlayBlocks' }       re-pointed: inherit from that layer instead ('PlayBlocks', 'default',
 *                                or a profile in the chain), skipping the ones between
 *   { when: '{{...}}' }          wrapped in a conditional: this profile's own value holds only
 *                                while the condition is true; otherwise the inherited one does
 * A copy is the profile's own definition, written beside the others and stamped `copied`. A profile
 * switches an entry off in its grammar (a type) or with "off" in its section (a verb way, a shortcut …).
 */
interface ProfileEntry {
  from?: string;
  when?: string;
}

/** The sections an entry may name (lists such as causes are added to, not keyed). */
export const KEYED_SECTIONS = ['types', 'services', 'verbs', 'shortcuts', 'programs', 'icons'] as const;
type Keyed = (typeof KEYED_SECTIONS)[number];

function entriesOf(cwd: string, name: string): Record<string, ProfileEntry> {
  const e = profileSettings(cwd, name).entries;
  if (e === undefined) return {};
  if (e === null || typeof e !== 'object' || Array.isArray(e))
    throw new PbError('E_INPUT', `profiles/${name}/${PROFILE_FILE}: entries is a map of "<section>:<name>"`, {
      possibleCause:
        "the entries map may be written as a list: entries: { 'types:Field': { from: 'PlayBlocks' } }",
    });
  for (const k of Object.keys(e))
    if (!KEYED_SECTIONS.includes(k.split(':')[0] as Keyed) || !k.includes(':'))
      throw new PbError('E_INPUT', `profiles/${name}/${PROFILE_FILE}: entries has "${k}"`, {
        possibleCause: `the entry may be named in another form ("<section>:<name>", the section one of ${KEYED_SECTIONS.join(', ')})`,
      });
  return e as Record<string, ProfileEntry>;
}

/** Whether a conditional entry holds now (a template; false, 0, empty or "false" do not). */
function holds(when: string): boolean {
  let v: unknown;
  try {
    v = resolve(when);
  } catch {
    return false;
  }
  return !(v === false || v === 0 || v === '' || v == null || String(v).toLowerCase() === 'false');
}

function conditionsOf(cwd: string, name: string): string {
  let e: Record<string, ProfileEntry>;
  try {
    e = entriesOf(cwd, name);
  } catch {
    return '';
  }
  return Object.entries(e)
    .filter(([, x]) => x?.when)
    .map(([k, x]) => `${k}=${holds(x.when!)}`)
    .join(',');
}

type TypeEntry = { name: string; def: Partial<Category>; from: string };

/** What the chain of profiles puts in force, layer by layer (also what the effective view shows). */
interface FoldedProfile {
  /** The project's default profile's types (registered as the project's own). */
  defaultTypes: TypeEntry[];
  /** The loaded and nested profiles' types, folded. */
  types: Map<string, TypeEntry>;
  /** Types a profile deleted. */
  removed: string[];
  sections: ProfileSections;
  /** Each layer's own values, by section and key (for the effective view). */
  layers: {
    name: string;
    types: Map<string, TypeEntry>;
    sections: ProfileSections;
    entries: Record<string, ProfileEntry>;
  }[];
  /** What the entries did, for the run log. */
  applied: string[];
  notes: string[];
}

/**
 * Fold the chain (the project's default profile, then each loaded and nested profile): each layer's
 * own values over the ones before, then its entries (deleted, re-pointed, conditional).
 */
function foldProfiles(cwd: string, chain: string[]): FoldedProfile {
  const out: FoldedProfile = {
    defaultTypes: [],
    types: new Map(),
    removed: [],
    sections: emptySections(),
    layers: [],
    applied: [],
    notes: [],
  };
  const removed = new Set<string>();
  for (const n of chain) {
    const r = showProfile(cwd, n);
    if (r.clashes.length) {
      const m = clashMessage(r.clashes[0]);
      const more = r.clashes.length > 1 ? ` (and ${r.clashes.length - 1} more)` : '';
      throw new PbError('E_INPUT', `${m.msg}${more}`, { possibleCause: m.cause });
    }
    const own = emptySections();
    readSections(cwd, n, own);
    const ownTypes = new Map<string, TypeEntry>();
    for (const t of r.types)
      ownTypes.set(t.name.toLowerCase(), {
        name: t.name,
        def: t.def,
        from: n === DEFAULT_PROFILE ? 'default' : `profile:${t.from.join(' > ')}`,
      });
    const entries = entriesOf(cwd, n);
    out.layers.push({ name: n, types: ownTypes, sections: own, entries });
    out.notes.push(...(n === DEFAULT_PROFILE ? [] : r.notes));
    // Before this layer: what an entry falls back to.
    const beforeTypes = new Map(out.types);
    const beforeSections = cloneSections(out.sections);
    // An element type the profile's grammar takes out is not there while the profile is in force
    // (one way to switch a type off, as any word): no layer below gives it; its own folder may.
    for (const k of grammarRemoved(cwd, n)) {
      out.types.delete(k);
      out.defaultTypes = out.defaultTypes.filter((t) => t.name.toLowerCase() !== k);
      removed.add(k);
    }
    if (n === DEFAULT_PROFILE) out.defaultTypes = [...ownTypes.values()];
    else for (const [k, t] of ownTypes) out.types.set(k, t);
    for (const k of ownTypes.keys()) removed.delete(k);
    mergeSections(out.sections, own);
    for (const [ek, e] of Object.entries(entries)) {
      const [section, ...rest] = ek.split(':');
      const item = rest.join(':').trim();
      const k = item.toLowerCase();
      if (e.when && !holds(e.when)) {
        // The condition does not hold: this layer's own value gives way to the inherited one.
        if (section === 'types') {
          if (n === DEFAULT_PROFILE)
            out.defaultTypes = out.defaultTypes.filter((t) => t.name.toLowerCase() !== k);
          else if (beforeTypes.has(k)) out.types.set(k, beforeTypes.get(k)!);
          else out.types.delete(k);
        } else
          setSection(
            out.sections,
            section as Keyed,
            item,
            getSection(beforeSections, section as Keyed, item),
          );
        out.applied.push(`${ek} of ${n}: condition false, inherited`);
        continue;
      }
      if (e.from) {
        const layer = e.from.trim();
        if (section === 'types') {
          const def = typeFromLayer(out, layer, k);
          out.types.delete(k);
          removed.delete(k);
          if (def) out.types.set(k, { ...def, from: `${def.from} (re-pointed by ${n})` });
          else if (/^playblocks$/i.test(layer)) {
            const b = builtinCategory(item);
            if (b) out.types.set(k, { name: item, def: { ...b }, from: `PlayBlocks (re-pointed by ${n})` });
          }
        } else {
          const l = out.layers.find((x) => x.name.toLowerCase() === layer.toLowerCase());
          setSection(
            out.sections,
            section as Keyed,
            item,
            l ? getSection(l.sections, section as Keyed, item) : undefined,
          );
        }
        out.applied.push(`${ek} of ${n} inherits from ${layer}`);
      }
    }
  }
  out.removed = [...removed];
  return out;
}

function typeFromLayer(f: FoldedProfile, layer: string, k: string): TypeEntry | undefined {
  if (/^playblocks$/i.test(layer)) return undefined;
  if (/^default$/i.test(layer)) {
    const d = f.layers.find((x) => x.name === DEFAULT_PROFILE)?.types.get(k);
    if (d) return d;
    const p = projectCategory(k);
    return p ? { name: k, def: p, from: 'default' } : undefined;
  }
  return f.layers.find((x) => x.name.toLowerCase() === layer.toLowerCase())?.types.get(k);
}

/** The keys a profile's grammar takes out (its grammar.json `remove`; the project's root one too), lower case. */
function grammarRemoved(cwd: string, name: string): string[] {
  const files = [join(cwd, PROFILES_DIR, ...name.split('/'), 'grammar.json')];
  if (name === DEFAULT_PROFILE) files.push(join(cwd, 'grammar.json'));
  const out: string[] = [];
  for (const f of files) {
    if (!existsSync(f)) continue;
    try {
      const r = (JSON.parse(readFileSync(f, 'utf8')) as { remove?: unknown }).remove;
      if (Array.isArray(r)) out.push(...r.map((x) => String(x).toLowerCase()));
    } catch {}
  }
  return out;
}

function cloneSections(s: ProfileSections): ProfileSections {
  return JSON.parse(JSON.stringify(s));
}

function mergeSections(into: ProfileSections, s: ProfileSections): void {
  Object.assign(into.verbs, s.verbs);
  Object.assign(into.shortcuts, s.shortcuts);
  Object.assign(into.programs, s.programs);
  Object.assign(into.services, s.services);
  for (const [m, names] of Object.entries(s.icons)) {
    const before = into.icons[m];
    into.icons[m] = names === 'off' ? 'off' : [...(Array.isArray(before) ? before : []), ...names];
  }
  into.causes.push(...s.causes);
  into.secretFields.push(...s.secretFields);
}

function getSection(s: ProfileSections, section: Keyed, item: string): unknown {
  if (section === 'types') return undefined;
  const m = s[section] as Record<string, unknown>;
  const k = Object.keys(m).find((x) => x.toLowerCase() === item.toLowerCase());
  return k === undefined ? undefined : m[k];
}

function setSection(s: ProfileSections, section: Keyed, item: string, v: unknown): void {
  if (section === 'types') return;
  const m = s[section] as Record<string, unknown>;
  for (const k of Object.keys(m)) if (k.toLowerCase() === item.toLowerCase()) delete m[k];
  if (v !== undefined) m[item] = v;
}

/**
 * Load the code of the profiles in the chain (each folder's own `blocks/`: template functions
 * defined with defineFunction). Once per folder per process.
 */
export async function loadProfileBlocks(name: string | undefined, cwd = process.cwd()): Promise<void> {
  for (const n of profileChain(name, cwd)) {
    const dir = dirOf(cwd, n);
    if (dir) await loadBlocksIn(join(dir, 'blocks'));
  }
}

/** Write the profile's settings block back, keeping everything else on it. */
function writeSettings(cwd: string, name: string, s: Record<string, unknown>): string {
  const dir = dirOf(cwd, name) ?? join(cwd, PROFILES_DIR, name);
  mkdirSync(dir, { recursive: true });
  const f = join(dir, PROFILE_FILE);
  writeBlockFile(f, 'profile', s, PROFILE_INTRO, toPosix(relative(cwd, f)));
  return toPosix(relative(cwd, f));
}

/** The keys of a profile's settings block that say how the profile is made, not settings. */
const PROFILE_KEYS = ['includes', 'ordered', 'winners'];

/**
 * Write the settings on a profile's settings block: the whole map of settings, as for the master
 * block; how the profile is made (includes, ordered, winners) is kept.
 */
export function writeProfileSettings(
  cwd: string,
  name: string,
  settings: Record<string, unknown>,
): { file: string; settings: Record<string, unknown> } {
  if (!dirOf(cwd, name))
    throw new PbError('E_NOT_FOUND', `no profile folder "${name}"`, { candidates: profileNames(cwd) });
  const was = profileSettings(cwd, name);
  // Its settings are checked; the parts that say what it defines (verbs, shortcuts, causes …) are its own.
  checkSettings(splitProfile(settings).settings, `profiles/${name}/${PROFILE_FILE}`);
  const kept = Object.fromEntries(Object.entries(was).filter(([k]) => PROFILE_KEYS.includes(k)));
  const s = { ...kept, ...settings };
  return { file: writeSettings(cwd, name, s), settings: s };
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
    throw new PbError('E_NOT_FOUND', `no built-in profile "${ref.pack}"`, { candidates: Object.keys(PACKS) });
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
  const dir = dirOf(cwd, name) ?? join(cwd, PROFILES_DIR, name);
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
  const dir = dirOf(cwd, name) ?? join(cwd, PROFILES_DIR, name);
  const f = join(dir, CATALOG_MAP_FILE);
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

/** One row of a profile's effective view. */
interface EffectiveEntry {
  section: 'types' | 'verbs' | 'shortcuts' | 'programs' | 'icons' | 'services' | 'causes' | 'secretFields';
  key: string;
  /** The value in force, as its blocks: the actual definition, never a pointer. */
  value: unknown;
  /** The layer it comes from: PlayBlocks, a built-in profile, default, or a profile in the chain. */
  from: string;
  /** Defined by this profile itself (else inherited: shown greyed with its source). */
  own: boolean;
  /** This profile's entry for it (deleted, re-pointed, conditional), when there is one. */
  entry?: ProfileEntry;
  /** Every layer that defines it, most specific first (where it may be re-pointed to). */
  layers: { from: string; value: unknown }[];
  /** A project possible cause: the built-in entry it replaces. */
  replaces?: string;
  /** A built-in possible cause a project entry replaces. */
  replacedBy?: string;
}

/**
 * A profile's full effective state: every inheritable entry, inherited ones with
 * their source, each as its actual definition. The Workbench draws it as blocks, the inherited
 * ones greyed and locked until copied; agents read the same through `profile.effective`.
 */
export function effectiveProfile(
  cwd: string,
  name: string,
): { profile: string; chain: string[]; entries: EffectiveEntry[]; clashes: unknown[] } {
  const want = name.trim();
  const chain = profileChain(want, cwd);
  if (!dirOf(cwd, want) && want.toLowerCase() !== DEFAULT_PROFILE)
    throw new PbError('E_NOT_FOUND', `no profile folder "${name}"`, { candidates: profileNames(cwd) });
  const clashes = showProfile(cwd, want).clashes;
  const entries: EffectiveEntry[] = [];
  const me = chain.at(-1)!;
  underProfile(cwd, want, ([first]) => {
    if (first) throw first.error;
    const folded = foldProfiles(cwd, chain);
    const myEntries = folded.layers.at(-1)?.entries ?? {};
    const entryOf = (section: string, k: string) =>
      Object.entries(myEntries).find(([ek]) => ek.toLowerCase() === `${section}:${k}`.toLowerCase())?.[1];
    // Types: every one in force, plus the ones this profile deleted.
    const deleted = folded.removed;
    for (const t of [...categoryNames(), ...deleted]) {
      const src = typeSources(t);
      const top = src[0];
      const mine = folded.layers.at(-1)?.types.get(t.toLowerCase());
      const e = entryOf('types', t);
      if (!top && !e) continue;
      // A type of the profiles in force is named by the layer of the chain that defines it last
      // (Pega's own type shows as Pega's in Pega/Claims).
      const definer = [...folded.layers].reverse().find((l) => l.types.has(t.toLowerCase()))?.name;
      const nameOf = (f: string) => (f === 'the profile in force' && definer ? definer : layerName(f, me));
      const from = top ? nameOf(top.from) : me;
      entries.push({
        section: 'types',
        key: top?.def ? t : t,
        value: top ? plainDef(top.def) : null,
        from,
        own: !!mine && !e?.from && from === me,
        ...(e ? { entry: e } : {}),
        layers: src.map((x) => ({ from: nameOf(x.from), value: plainDef(x.def) })),
      });
    }
    // The keyed sections: built-in shortcuts and programs are PlayBlocks' layer.
    const builtInShortcuts = Object.fromEntries(
      shortcutList()
        .filter((s) => s.builtIn)
        .map((s) => [s.name, s.keys]),
    );
    const platformPrograms = Object.fromEntries(
      Object.entries(BUILT_IN_PROGRAMS[process.platform] ?? {}).map(([k, v]) => [
        k,
        { [process.platform]: v },
      ]),
    );
    for (const section of KEYED_SECTIONS.filter((x) => x !== 'types') as Exclude<Keyed, 'types'>[]) {
      const keys = new Set<string>();
      const base: Record<string, unknown> =
        section === 'shortcuts' ? builtInShortcuts : section === 'programs' ? platformPrograms : {};
      for (const k of Object.keys(base)) keys.add(k);
      for (const l of folded.layers) for (const k of Object.keys(l.sections[section])) keys.add(k);
      for (const k of Object.keys(myEntries))
        if (k.startsWith(`${section}:`)) keys.add(k.slice(section.length + 1));
      for (const k of keys) {
        const layers: { from: string; value: unknown }[] = [];
        for (const l of [...folded.layers].reverse()) {
          const v = getSection(l.sections, section, k);
          if (v !== undefined) layers.push({ from: l.name, value: v });
        }
        if (base[k] !== undefined) layers.push({ from: 'PlayBlocks', value: base[k] });
        const inForceV = getSection(folded.sections, section, k) ?? (layers.length ? undefined : base[k]);
        const e = entryOf(section, k);
        const fromLayer =
          e?.from ?? layers.find((x) => JSON.stringify(x.value) === JSON.stringify(inForceV))?.from;
        entries.push({
          section,
          key: k,
          value: inForceV ?? base[k] ?? null,
          from: fromLayer ?? 'PlayBlocks',
          own: fromLayer === me && !e?.from,
          ...(e ? { entry: e } : {}),
          layers,
        });
      }
    }
    for (const c of folded.sections.causes)
      entries.push({
        section: 'causes',
        key: c.when,
        value: c.cause,
        from: c.from?.replace(/^profile /, '') ?? me,
        own: c.from === `profile ${me}`,
        layers: [],
        ...(c.replaces ? { replaces: c.replaces } : {}),
      });
    // PlayBlocks' own possible causes: references, listed below the project's, each
    // overridable by its id; one a project entry replaces is shown so.
    const replaced = new Set(folded.sections.causes.map((c) => c.replaces).filter(Boolean));
    for (const b of BUILTIN_CAUSES)
      entries.push({
        section: 'causes',
        key: b.id ?? b.when,
        value: { when: b.when, cause: b.cause },
        from: 'PlayBlocks',
        own: false,
        layers: [],
        ...(b.id && replaced.has(b.id) ? { replacedBy: 'the project' } : {}),
      });
    for (const l of folded.layers)
      for (const f of l.sections.secretFields)
        entries.push({
          section: 'secretFields',
          key: JSON.stringify(f),
          value: f,
          from: l.name,
          own: l.name === me,
          layers: [],
        });
  });
  return { profile: me, chain, entries, clashes };
}

function layerName(from: string, me: string): string {
  if (from === "PlayBlocks' default profile") return 'PlayBlocks';
  if (from === "the project's default profile" || from === 'default') return DEFAULT_PROFILE;
  if (from.startsWith('built-in profile ')) return `builtin:${from.slice(17)}`;
  if (from === 'the profile in force') return me;
  const m = /^profile:(.+)$/.exec(from);
  if (m) {
    const parts = m[1].split(' > ');
    const tail = parts.at(-1)!;
    return tail;
  }
  return from;
}

/** A definition as plain values (what the blocks show). */
function plainDef(c: Category): Record<string, unknown> {
  return JSON.parse(JSON.stringify(c, (k, v) => (k === 'pack' ? undefined : v)));
}

/**
 * Change one entry of a profile's effective view, on its settings block:
 * copy (the inherited definition becomes the profile's own, stamped where it came from), delete
 * (not there at all), conditional (the profile's own value holds only while a condition is true),
 * re-point (inherit from another layer), or reset (drop the entry and any copy).
 */
export function changeEntry(
  cwd: string,
  name: string,
  o: {
    section: string;
    key: string;
    action: 'copy' | 'conditional' | 'repoint' | 'reset';
    when?: string;
    from?: string;
  },
): { file: string; entry?: ProfileEntry; copied?: string } {
  if (!KEYED_SECTIONS.includes(o.section as Keyed))
    throw new PbError('E_INPUT', `"${o.section}" is not a section an entry can name`, {
      candidates: [...KEYED_SECTIONS],
    });
  if (!dirOf(cwd, name))
    throw new PbError('E_NOT_FOUND', `no profile folder "${name}"`, { candidates: profileNames(cwd) });
  const s = profileSettings(cwd, name);
  const entries = { ...((s.entries as Record<string, ProfileEntry>) ?? {}) };
  const ek = `${o.section}:${o.key}`;
  let copied: string | undefined;
  switch (o.action) {
    case 'repoint':
      if (!o.from)
        throw new PbError('E_INPUT', 're-pointing needs the layer to inherit from', {
          possibleCause: 'the layer may be missing (from: PlayBlocks, default or a profile in the chain)',
        });
      entries[ek] = { from: o.from };
      break;
    case 'conditional':
      if (!o.when)
        throw new PbError('E_INPUT', 'a conditional needs its condition', {
          possibleCause: 'the condition may be missing (when: \'{{$INITIATOR.os = "windows"}}\')',
        });
      entries[ek] = { when: o.when };
      break;
    case 'reset':
      delete entries[ek];
      break;
    case 'copy': {
      delete entries[ek];
      const view = effectiveProfile(cwd, name);
      const row = view.entries.find(
        (e) => e.section === o.section && e.key.toLowerCase() === o.key.toLowerCase(),
      );
      if (!row) throw new PbError('E_NOT_FOUND', `"${o.key}" is not in the effective view of "${name}"`);
      if (row.own)
        throw new PbError('E_INPUT', `"${o.key}" is already ${name}'s own`, {
          possibleCause:
            'this may be because only an inherited entry is copied; its own one is edited where it is',
        });
      const version = catalogVersion();
      const stamp = { from: row.from, version, at: new Date().toISOString() };
      if (o.section === 'types') {
        const dir = dirOf(cwd, name)!;
        const f = join(dir, 'copies.selectors.yaml');
        const have = existsSync(f) ? ((parse(f) ?? {}) as { categories?: Record<string, unknown> }) : {};
        const categories = {
          ...(have.categories ?? {}),
          [row.key]: { ...(row.value as object), copied: stamp },
        };
        writeFileSync(
          f,
          `# Copies of inherited element types (principle 20): yours to change; the originals stay as they are.\n${YAML.stringify({ categories })}`,
        );
        copied = toPosix(relative(cwd, f));
      } else {
        const sec = { ...((s[o.section] as Record<string, unknown>) ?? {}) };
        sec[row.key] = row.value;
        s[o.section] = sec;
        const hist = { ...((s.copied as Record<string, unknown>) ?? {}) };
        hist[ek] = stamp;
        s.copied = hist;
      }
      break;
    }
  }
  if (Object.keys(entries).length) s.entries = entries;
  else delete s.entries;
  const file = writeSettings(cwd, name, s);
  return { file, ...(entries[ek] ? { entry: entries[ek] } : {}), ...(copied ? { copied } : {}) };
}
