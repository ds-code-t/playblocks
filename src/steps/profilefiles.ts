// Which folders are profiles, and the definitions each holds: the one place that reads the folder of
// profiles. A folder is a profile when it holds a settings block (profile.ts), and `default`, the
// project's own, always is; any other folder is only for tidiness, so what is in it belongs to the
// profile around it. Every other file there that exports a definition (`define(kind, name, parts)`)
// is one of that profile's, whatever its folder or its name: what a file defines is what it says.
//
// The definitions of a chain of profiles stand over one another, and over what PlayBlocks ships: one
// stands alone and takes the place of the one above, starts from it (`above`), holds only while
// something does (`while`), or switches it off ('off'). `layersOf` works that out, layer by layer, and
// is what every reader of a kind's definitions asks. The element types a profile takes from others
// (its settings block's `includes`) stand right under its own.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DEFINITIONS } from '../backbone/index.ts';
import { type DefinitionText, readBlockFile, readDefinitionFile } from '../data/index.ts';
import {
  catalogVersion,
  type IncludeRef,
  PACKS,
  type ProfileFolder,
  readInclude,
  type ResolvedProfile,
  resolveProfile,
  titled,
} from '../element-types/index.ts';
import { toPosix } from '../paths/index.ts';
import {
  checkDefinition,
  editDistance,
  isCode,
  type KindDef,
  kinds,
  nameKey,
  partsOfKind,
  PbError,
  withArticle,
} from '../registry/index.ts';
import { spelledProfile } from '../settings/index.ts';
import { hasReference, resolve, unreadReferences } from '../template/index.ts';
import { wordKind } from './wordkinds.ts';

export const PROFILES_DIR = 'profiles';
/** The settings block a folder is a profile by. */
export const PROFILE_FILE = 'profile.ts';
/** The project's own profile, in force everywhere. */
export const ROOT_PROFILE = 'default';
/** Where a definition or an entry of the root profile is said to come from. */
const DEPTH = 8;

interface ProfileFiles {
  /** Its name, a nested one with the ones around it (`Pega/Claims`). */
  name: string;
  dir: string;
  files: { path: string; stamp: string }[];
}
interface Layout {
  profiles: Map<string, ProfileFiles>;
  /** What every file of every profile was. */
  stamp: string;
  /** Files of a folder under profiles/ that is no profile and lies in none. */
  stray: string[];
}

/** What is there, looked at once for each stretch of code that waits for nothing: a line asks for it many times. */
const looked = new Map<string, Layout>();

/** Look at the folder of profiles again: something in it was written just now. */
export function profilesChanged(): void {
  looked.clear();
}

function layout(cwd: string): Layout {
  const had = looked.get(cwd);
  if (had) return had;
  const now: Layout = { profiles: new Map(), stamp: '', stray: [] };
  const walk = (dir: string, at: string[], owner: ProfileFiles | undefined): void => {
    let names: string[];
    try {
      names = readdirSync(dir).sort();
    } catch {
      return;
    }
    let mine = owner;
    const root = at.length === 1 && at[0] === ROOT_PROFILE;
    // A definition may be called "Profile", and its file with it: that makes no profile of its folder.
    if (root || (at.length && names.includes(PROFILE_FILE) && !isDefinition(join(dir, PROFILE_FILE)))) {
      mine = { name: at.join('/'), dir, files: [] };
      now.profiles.set(mine.name, mine);
    }
    for (const n of names) {
      if (n.startsWith('.') || n === 'node_modules') continue;
      const path = join(dir, n);
      let st: ReturnType<typeof statSync>;
      try {
        st = statSync(path);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        if (at.length < DEPTH) walk(path, [...at, n], mine);
      } else if (mine) mine.files.push({ path, stamp: `${path}:${st.mtimeMs}:${st.size}` });
      else if (at.length) now.stray.push(path);
    }
  };
  walk(join(cwd, PROFILES_DIR), [], undefined);
  now.stamp = [...now.profiles.values()].flatMap((p) => p.files.map((f) => f.stamp)).join('|');
  looked.set(cwd, now);
  queueMicrotask(() => looked.delete(cwd));
  return now;
}

/** Every profile of the project by its name, a nested one with the ones around it (`Pega/Claims`). */
export function profileFolders(cwd: string): string[] {
  return [...layout(cwd).profiles.keys()];
}

/** A profile by its name, in any letter case. */
function profileOf(cwd: string, name: string): ProfileFiles | undefined {
  const { profiles } = layout(cwd);
  return profiles.get(name) ?? profiles.get(spelledProfile(cwd, name));
}

/** A profile's folder; undefined when there is no such profile. */
export const profileDir = (cwd: string, name: string): string | undefined => profileOf(cwd, name)?.dir;
/** A profile's name as its folders spell it; undefined when there is no such profile. */
const profileName = (cwd: string, name: string): string | undefined => profileOf(cwd, name)?.name;

/**
 * The folder of a profile that has to be there, by its name; without one, the one refusal. The
 * project's own is always a profile: its folder is made when it is first written to.
 */
export function needProfile(cwd: string, name: string): string {
  const p = profileOf(cwd, name);
  if (p) return p.dir;
  if (name.trim().toLowerCase() === ROOT_PROFILE) return join(cwd, PROFILES_DIR, ROOT_PROFILE);
  const folder = join(cwd, PROFILES_DIR, ...name.split(/[\\/]/));
  throw new PbError('E_NOT_FOUND', `no profile "${name}"`, {
    candidates: profileFolders(cwd),
    possibleCause: existsSync(folder)
      ? `this may be because ${PROFILES_DIR}/${name} is only a folder: one is a profile when it holds a ${PROFILE_FILE} (profile.new makes it)`
      : 'this may be because the name is spelt another way, or because the profile is not made yet (profile.new makes one)',
  });
}

/** The files of a profile's own: those of its folder, and not those of a profile nested in it. */
export const profileFiles = (cwd: string, name: string): string[] =>
  (profileOf(cwd, name)?.files ?? []).map((f) => f.path);

/** What every file of every profile was when it was last looked at. */
export const profilesStamp = (cwd: string): string => layout(cwd).stamp;
/** The same as one short word, for a page that only asks whether the definitions are those it read. */
export const definitionsMark = (cwd: string): string =>
  createHash('sha256').update(profilesStamp(cwd)).digest('base64url').slice(0, 12);

/** The layers a profile stands in: the project's own, then each profile around it, down to it. */
export function chainTo(cwd: string, name: string | undefined): string[] {
  const parts = (name ?? '')
    .split(/[\\/]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const out = [ROOT_PROFILE];
  for (let i = 1; i <= parts.length; i++) {
    const n = parts.slice(0, i).join('/');
    // A folder on the way that is no profile is only a folder; the last one is asked for by name.
    if (n.toLowerCase() !== ROOT_PROFILE && (i === parts.length || profileOf(cwd, n))) out.push(n);
  }
  return out;
}

// ---------- the definitions of one profile ----------

/** A definition as a profile's file gives it. */
export interface OwnDefinition extends Omit<DefinitionText, 'name'> {
  key: string;
  /** Its file, relative to the project. */
  file: string;
  path: string;
}

const idOf = (kind: string, key: string): string => `${kind}\u0000${nameKey(kind, key)}`;
interface ProfileDefinitions {
  stamp: string;
  defs: OwnDefinition[];
  /** Its files that cannot be read as a definition, each with why. */
  unread: RefusedDefinition[];
}
const read = new Map<string, ProfileDefinitions>();

/** The definitions of one profile's own, a file each. */
export const definitionsOf = (cwd: string, name: string): OwnDefinition[] => filesRead(cwd, name).defs;

function filesRead(cwd: string, name: string): ProfileDefinitions {
  const p = profileOf(cwd, name);
  if (!p) return { stamp: '', defs: [], unread: [] };
  const stamp = p.files.map((f) => f.stamp).join('|');
  const had = read.get(p.dir);
  if (had?.stamp === stamp) return had;
  const now: ProfileDefinitions = { stamp, defs: [], unread: [] };
  for (const { path } of p.files) {
    if (!path.endsWith('.ts') || /\.(d|test|spec|e2e)\.ts$/.test(path)) continue;
    const file = toPosix(relative(cwd, path));
    try {
      const said = readDefinitionFile(path, file);
      if (!said) continue;
      const { name: key, ...rest } = said;
      now.defs.push({ ...rest, key, file, path });
    } catch (error) {
      if (!(error instanceof PbError)) throw error;
      now.unread.push({
        own: { kind: '', key: file, parts: {}, parked: [], outside: [], file, path },
        error,
      });
    }
  }
  read.set(p.dir, now);
  return now;
}

/** Whether a file exports a definition; one that cannot be read says nothing here. */
function isDefinition(path: string): boolean {
  if (!path.endsWith('.ts')) return false;
  try {
    return !!readDefinitionFile(path);
  } catch {
    return false;
  }
}

/** Files under profiles/ that define something and lie in no profile: nothing puts them in force. */
export const strayDefinitions = (cwd: string): string[] =>
  layout(cwd)
    .stray.filter(isDefinition)
    .map((path) => toPosix(relative(cwd, path)));

// ---------- a profile's settings block, and the element types it includes ----------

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

/** Read one profile folder: its own element types and what its settings block says of the ones it includes. */
export function readProfileFolder(cwd: string, name: string): ProfileFolder | undefined {
  const real = profileName(cwd, name);
  if (!real) return undefined;
  const types: ProfileFolder['types'] = {};
  for (const d of definitionsOf(cwd, real))
    if (d.kind === 'type' && !d.off) types[d.key] = { def: d.parts, file: d.file };
  const s = profileSettings(cwd, real);
  const raw = s.includes === undefined ? [] : s.includes;
  if (!Array.isArray(raw))
    throw new PbError('E_INPUT', `${PROFILES_DIR}/${real}/${PROFILE_FILE}: includes is a list`, {
      possibleCause:
        'includes may be written as a single value (a list: [Pega, builtin:pega, { builtIn: salesforce, version: 1.2.0 }])',
    });
  const includes: IncludeRef[] = raw.map((x) => {
    const r = readInclude(x);
    if (!r)
      throw new PbError(
        'E_INPUT',
        `${PROFILES_DIR}/${real}/${PROFILE_FILE}: cannot read the include ${JSON.stringify(x)}`,
        {
          possibleCause:
            'the include may be written in another form (a profile folder name, builtin:<name>, { profile: <name> } or { builtIn: <name>, version: <x.y.z> })',
        },
      );
    return r;
  });
  const winners = s.winners as Record<string, string> | undefined;
  if (winners !== undefined && (typeof winners !== 'object' || Array.isArray(winners)))
    throw new PbError('E_INPUT', `${PROFILES_DIR}/${real}/${PROFILE_FILE}: winners is { <type>: <include> }`);
  return { name: real, types, includes, ordered: s.ordered === true, ...(winners ? { winners } : {}) };
}

/** A profile with its includes resolved, and its open clashes. `over`: what a folder's own types are taken as. */
export function showProfile(
  cwd: string,
  name: string,
  over: (f: ProfileFolder) => ProfileFolder = (f) => f,
): ResolvedProfile {
  try {
    return resolveProfile(
      name,
      (n) => {
        const f = readProfileFolder(cwd, n);
        return f && over(f);
      },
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

/** An element type a profile takes from another or from a built-in one, as a definition that stands right under its own. */
type IncludedDefinition = OwnDefinition & { through: string[] };

/**
 * The element types a profile includes, whatever its own are called. Those two includes give and
 * nothing settles are left out: putting the profile in force says so.
 */
function includedIn(cwd: string, name: string): IncludedDefinition[] {
  try {
    if (!profileSettings(cwd, name).includes) return [];
    const real = profileName(cwd, name);
    return showProfile(cwd, name, (f) => (f.name === real ? { ...f, types: {} } : f)).types.map((t) => {
      const through = t.from.slice(1);
      const written = definitionsOf(cwd, through.at(-1)!).find((d) => d.file === t.file);
      return {
        kind: 'type',
        // As its own file spells it.
        key: written?.key ?? titled(t.name),
        parts: t.def as Record<string, unknown>,
        parked: [],
        outside: [],
        file: t.file,
        path: written?.path ?? '',
        through,
      };
    });
  } catch {
    return [];
  }
}

// ---------- the definitions of a chain of profiles ----------

/** A definition where it stands: its parts worked out over the one above, or that it is off. */
export interface HeldDefinition {
  kind: string;
  key: string;
  /** Undefined: it is switched off here. */
  parts?: Record<string, unknown>;
  /** The profile that gives it, and how it is written there. */
  profile: string;
  own: OwnDefinition;
  /** An element type the profile includes: the profiles it comes through, down to the one that writes it. */
  through?: string[];
  /** The one a profile further out gives under its name, whose place it takes. */
  above?: HeldDefinition;
  /** The one it starts from, where a profile gives that one. */
  base?: HeldDefinition;
  /** It switches off what nothing above it gives, whatever holds now. */
  ofNothing?: true;
}
export interface DefinitionLayer {
  profile: string;
  held: HeldDefinition[];
  /** The element types it includes, right under its own. */
  included: HeldDefinition[];
  /** Definitions that hold only while something does which does not now. */
  waiting: OwnDefinition[];
  /** Definitions that are wrong and that no word rests on (`tools` and `apart` on the kind): they are left out alone, and the rest are in force. */
  refused: RefusedDefinition[];
}
/** A definition that is not in force, and why. */
export interface RefusedDefinition {
  own: OwnDefinition;
  error: PbError;
}

/** Whether a definition's condition holds now (a template: false, 0, nothing or "false" do not). */
function holdsNow(when: unknown): boolean {
  let v: unknown;
  try {
    v = resolve(String(when));
  } catch {
    return false;
  }
  return !(v === false || v === 0 || v === '' || v == null || String(v).toLowerCase() === 'false');
}

/** A definition's parts without what only says how it stands to the one above. */
function withoutStanding(parts: Record<string, unknown>): Record<string, unknown> {
  const { above: _a, while: _w, copied: _c, ...rest } = parts;
  return rest;
}

const isMap = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v) && !isCode(v);

/** Parts given over the ones above: each takes the place of the one above, or adds to it (`adds`). */
function partsOver(
  kind: KindDef,
  above: Record<string, unknown>,
  given: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...above };
  const parts = partsOfKind(kind);
  const adds = new Set(parts.filter((p) => p.adds).map((p) => p.key));
  const placeOf = new Map(parts.flatMap((p) => (p.place ? [[p.key, p.place]] : [])));
  const placed = new Set(Object.keys(given).flatMap((k) => placeOf.get(k) ?? []));
  const restsOn = new Map(parts.map((p) => [p.key, p.place ?? p.rests ?? '']));
  for (const k of Object.keys(out)) if (placed.has(restsOn.get(k) ?? '')) delete out[k];
  for (const [k, v] of Object.entries(withoutStanding(given))) {
    const was = out[k];
    if (adds.has(k) && Array.isArray(was) && Array.isArray(v)) out[k] = [...new Set([...was, ...v])];
    else out[k] = adds.has(k) && isMap(was) && isMap(v) ? { ...was, ...v } : v;
  }
  return out;
}

/** The definitions a tool reads a project without, since a run stops at them: by file, each with why. */
const without = new AsyncLocalStorage<ReadonlyMap<string, PbError> | undefined>();

/**
 * Read the project without the definitions given, whatever `look` waits for: each is told as one that is
 * refused, and so is any other that is wrong, where a run would stop at the first. `undefined`: as a run
 * reads it.
 */
export const readWithout = <T>(wrong: ReadonlyMap<string, PbError> | undefined, look: () => T): T =>
  without.run(wrong, look);

const folded = new Map<string, { stamp: string; conditions: string; layers: DefinitionLayer[] }>();

/**
 * The definitions each profile of a chain gives, outermost first, each worked out over the ones above
 * it. A definition that cannot be one (an unknown kind, a part it does not have, two files of a profile
 * that define the same thing) is refused by its file: here and now, or, where only the tools read its
 * kind or no word of the grammar rests on it, beside the layer (every one there while a tool reads what a
 * run would stop at: `readWithout`). `tried` is one definition more, on top of them all.
 */
export function layersOf(cwd: string, chain: readonly string[], tried?: OwnDefinition): DefinitionLayer[] {
  const own: {
    profile: string;
    defs: OwnDefinition[];
    unread: RefusedDefinition[];
    from: IncludedDefinition[];
  }[] = chain.map((profile) => {
    const { defs, unread } = filesRead(cwd, profile);
    return { profile, defs, unread, from: includedIn(cwd, profile) };
  });
  // One definition to try, before it is any profile's: a layer of its own on top.
  if (tried) own.push({ profile: tried.file, defs: [tried], unread: [], from: [] });
  const wrong = without.getStore();
  const at = [cwd, ...chain, ...(wrong ? ['', ...wrong.keys()] : [])].join('\u0000');
  // Every profile's files: one a profile includes may have changed.
  const stamp = profilesStamp(cwd);
  // A definition that holds only while something does is asked for again each time.
  const conditions = own
    .flatMap((o) => [...o.from, ...o.defs])
    .map((d) => (d.parts.while === undefined ? '' : holdsNow(d.parts.while) ? 'y' : 'n'))
    .join('');
  const had = folded.get(at);
  if (!tried && had && had.stamp === stamp && had.conditions === conditions) return had.layers;

  const known = new Map(kinds().map((k) => [k.id, k]));
  for (const { defs } of own)
    for (const d of defs)
      if (d.kind === 'word kind' && !d.off && !known.has(d.key))
        known.set(d.key, wordKind({ ...(d.parts as object), id: d.key } as never));
  /** The definition of each name in force so far, and after each profile. */
  const now = new Map<string, HeldDefinition>();
  const after = new Map<string, Map<string, HeldDefinition>>();
  /** Every name a profile so far gives, whether or not it holds now. */
  const given = new Set<string>();
  const layers: DefinitionLayer[] = [];
  for (const { profile, defs, unread, from } of own) {
    const layer: DefinitionLayer = { profile, held: [], included: [], waiting: [], refused: [...unread] };
    const files = new Map<string, OwnDefinition>();
    // What it includes stands right under its own: one of those may be switched off here.
    const includes = new Set(from.map((d) => idOf(d.kind, d.key)));
    for (const d of [...from, ...defs]) {
      const { through } = d as Partial<IncludedDefinition>;
      const kind = known.get(d.kind);
      const id = idOf(d.kind, d.key);
      const refuse = (why: string, possibleCause?: string, candidates?: string[]): never => {
        throw new PbError('E_CONFIG', `${d.file}: ${why}`, {
          ...(possibleCause ? { possibleCause } : {}),
          ...(candidates?.length ? { candidates } : {}),
        });
      };
      try {
        const why = wrong?.get(d.file);
        if (why) throw why;
        const twice = through ? undefined : files.get(id);
        if (twice)
          throw new PbError(
            'E_CONFIG',
            `the profile ${profile} defines the ${kind?.said ?? d.kind} "${d.key}" twice: ${twice.file} and ${d.file}${kind?.told ? ` (both are "${kind.told(d.key)}")` : ''}`,
          );
        if (!through) files.set(id, d);
        if (!kind) {
          const names = [...known.values()].filter((k) => !k.program).map((k) => k.said ?? k.id);
          return refuse(
            `there is no kind of definition "${d.kind}"`,
            undefined,
            names.filter((n) => editDistance(n, d.kind) < 4),
          );
        }
        // One of a built-in profile is right as it is.
        const problem =
          through && !d.path ? undefined : definitionProblem(kind, d.key, d.off ? 'off' : d.parts);
        if (problem) refuse(problem);
        if (d.parts.while !== undefined && !holdsNow(d.parts.while)) {
          layer.waiting.push(d);
          continue;
        }
        const over = now.get(id);
        const h: HeldDefinition = {
          kind: d.kind,
          key: d.key,
          profile,
          own: d,
          ...(through ? { through } : {}),
          ...(over ? { above: over } : {}),
          ...(d.off && !given.has(id) && !includes.has(id) && !kind.shipped?.(d.key)
            ? { ofNothing: true as const }
            : {}),
          ...(d.off ? {} : partsHeld(kind, d, { profile, over, after }, refuse)),
        };
        if (h.ofNothing && kind.apart && !d.parked.length)
          refuse(`there is no ${kind.said ?? kind.id} "${d.key}" above it to switch off`);
        now.set(id, h);
        (through ? layer.included : layer.held).push(h);
      } catch (e) {
        // One of no kind there is gives nothing a word could rest on.
        if ((kind && !kind.tools && !kind.apart && !wrong) || !(e instanceof PbError)) throw e;
        layer.refused.push({ own: d, error: e });
      }
    }
    // One may be right by itself and not beside another, whatever the order they are read in.
    const clashes = layer.held.flatMap((h) => {
      const kind = known.get(h.kind);
      const why = h.parts && kind?.among?.(h.key, h.parts, () => othersThan(h, kind, now, cwd));
      return why ? [{ h, error: new PbError('E_CONFIG', `${h.own.file}: ${why}`) }] : [];
    });
    for (const { h, error } of clashes) {
      const kind = known.get(h.kind);
      if (!(kind?.tools || kind?.apart || wrong)) throw error;
      layer.held.splice(layer.held.indexOf(h), 1);
      layer.refused.push({ own: h.own, error });
      if (h.above) now.set(idOf(h.kind, h.key), h.above);
      else now.delete(idOf(h.kind, h.key));
    }
    for (const d of [...from, ...defs]) given.add(idOf(d.kind, d.key));
    after.set(profile, new Map(now));
    layers.push(layer);
  }
  if (!tried) folded.set(at, { stamp, conditions, layers });
  return layers;
}

/** Every other definition of a kind in force beside one: PlayBlocks' own, with what the project says over them. */
function othersThan(
  h: HeldDefinition,
  kind: KindDef,
  now: ReadonlyMap<string, HeldDefinition>,
  cwd: string,
): [string, Record<string, unknown>][] {
  const all = new Map<string, [string, Record<string, unknown> | undefined]>();
  for (const { key } of kind.entries?.(cwd) ?? []) all.set(idOf(kind.id, key), [key, kind.shipped?.(key)]);
  for (const [id, x] of now) if (x.kind === kind.id) all.set(id, [x.key, x.parts]);
  all.delete(idOf(h.kind, h.key));
  return [...all.values()].flatMap(([key, parts]) => (parts ? [[key, parts]] : []));
}

/**
 * The parts of a definition that is not off, worked out over the one it starts from: the one above it
 * (`above: true`, or a definition that gives only what stands beside the rest), or a layer's by name.
 */
function partsHeld(
  kind: KindDef,
  d: OwnDefinition,
  {
    profile,
    over,
    after,
  }: {
    profile: string;
    over: HeldDefinition | undefined;
    after: Map<string, Map<string, HeldDefinition>>;
  },
  refuse: (why: string, possibleCause?: string, candidates?: string[]) => never,
): Pick<HeldDefinition, 'parts' | 'base'> {
  const { above } = d.parts;
  const own = withoutStanding(d.parts);
  if (above === undefined) {
    const beside = new Set(kind.parts.filter((p) => p.beside).map((p) => p.key));
    const gives = Object.keys(own);
    const under = over ? over.parts : kind.shipped?.(d.key);
    return gives.length && gives.every((k) => beside.has(k)) && under
      ? { parts: partsOver(kind, under, own), ...(over ? { base: over } : {}) }
      : { parts: own };
  }
  const layer = above === true ? undefined : String(above).trim().toLowerCase();
  const there = layer === undefined ? undefined : [...after].find(([n]) => n.toLowerCase() === layer)?.[1];
  if (layer !== undefined && layer !== 'playblocks' && !there)
    refuse(`it starts from "${String(above)}", which is no layer above the profile ${profile}`, undefined, [
      'PlayBlocks',
      ...after.keys(),
    ]);
  const base = layer === undefined ? over : there?.get(idOf(d.kind, d.key));
  const from = base ? base.parts : kind.shipped?.(d.key);
  // A few words of PlayBlocks' are read by its code alone (`Page`, `mask`): they are no whole definition.
  if (base ? undefined : from ? kind.check?.(d.key, from) : isOurWord(d))
    return refuse(
      `PlayBlocks reads the ${kind.said ?? kind.id} "${d.key}" by code of its own: there is no definition to start from`,
      'this may be one to define under another name',
    );
  if (!from)
    return refuse(
      `it starts from the ${kind.said ?? kind.id} "${d.key}" above it, and there is none`,
      'this may be because its name is spelled another way above, or it is switched off there; without `above` it stands alone',
    );
  const parts = partsOver(kind, from, d.parts);
  // What it gives and what it starts from may each be right and make no whole.
  const wrong = [...checkDefinition(kind, parts), kind.check?.(d.key, parts) ?? []].flat();
  if (wrong.length) refuse(wrong.join('; '));
  return { parts, ...(base ? { base } : {}) };
}

/** Whether a definition is called as a word of its kind that PlayBlocks ships. */
const isOurWord = (d: OwnDefinition): boolean =>
  DEFINITIONS.words.some((w) => w.kind === d.kind && w.key.toLowerCase() === d.key.toLowerCase());

/** What is wrong with a definition by what its kind says of it; undefined when nothing is. */
export function definitionProblem(
  kind: KindDef,
  key: string,
  parts: Record<string, unknown> | 'off',
): string | undefined {
  const said = kind.said ?? kind.id;
  if (kind.program) return `${withArticle(said)} is part of the program: a project makes none`;
  if (kind.keeps && !(parts === 'off' && !kind.keeps.off))
    return `${withArticle(said)} is no file of its own: it is written in ${kind.keeps.section ? `the \`${kind.keeps.section}\` of a profile's block` : "a profile's block"}${kind.keeps.off ? '' : '; only one that is switched off is a file'}`;
  const wrong = parts === 'off' ? [] : checkDefinition(kind, parts);
  if (wrong.length) return `not ${withArticle(said)}: ${wrong.join('; ')}`;
  // One that cannot be read never holds, one that is a plain text always does, and nothing would say so.
  const when = parts === 'off' ? undefined : parts.while;
  const [unread] = when === undefined ? [] : unreadReferences(String(when));
  if (unread) return `its \`while\` cannot be read: ${unread.why}`;
  if (when !== undefined && !hasReference(String(when)))
    return `its \`while\` is ${JSON.stringify(when)}, which is no condition: one asks something ({{$INITIATOR.os.name = "windows"}})`;
  return kind.check?.(key, parts);
}

/** The innermost definition of each name in the layers of a chain, outermost first; one with no parts is switched off. */
export function innermost(layers: readonly DefinitionLayer[]): HeldDefinition[] {
  const out = new Map<string, HeldDefinition>();
  for (const l of layers)
    for (const h of [...l.included, ...l.held]) {
      const id = idOf(h.kind, h.key);
      out.delete(id);
      out.set(id, h);
    }
  return [...out.values()];
}

/** What a run stops at in the layers of a chain: every definition that is wrong, but for those only the tools read. */
export const stopsARun = (layers: readonly DefinitionLayer[]): RefusedDefinition[] => {
  const tools = new Set(kinds().flatMap((k) => (k.tools ? [k.id] : [])));
  return layers.flatMap((l) => l.refused.filter((r) => !tools.has(r.own.kind)));
};

/**
 * What the profile in force and the ones around it give of a kind only the tools read, and what is
 * wrong with the ones that are not in force. Where the project's definitions do not load at all, none
 * is, and that is the problem.
 */
export function toolDefinitions(
  cwd: string,
  profile: string | undefined,
  kind: string,
): { held: HeldDefinition[]; problems: string[] } {
  try {
    const layers = layersOf(cwd, chainTo(cwd, profile));
    return {
      held: innermost(layers).filter((h) => h.kind === kind),
      problems: layers.flatMap((l) =>
        l.refused.filter((r) => r.own.kind === kind).map((r) => r.error.message),
      ),
    };
  } catch (e) {
    return { held: [], problems: [(e as Error).message] };
  }
}

/** What a chain of profiles gives of one kind, the innermost definition of each name; off ones too. */
export const heldOf = (cwd: string, chain: readonly string[], kind: string): HeldDefinition[] =>
  innermost(layersOf(cwd, chain)).filter((h) => h.kind === kind);

/** What a copy says of where it was copied from. */
export const copiedFrom = (from: string): Record<string, unknown> => ({
  from,
  version: catalogVersion(),
  at: new Date().toISOString(),
});
