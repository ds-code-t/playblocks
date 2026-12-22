// Which folders are profiles, and the definitions each holds: the one place that reads the folder of
// profiles. A folder is a profile when it holds a settings block (profile.ts), and `default`, the
// project's own, always is; any other folder is only for tidiness, so what is in it belongs to the
// profile around it. Every other file there that exports a definition (`define(kind, name, parts)`)
// is one of that profile's, whatever its folder or its name: what a file defines is what it says.
//
// The definitions of a chain of profiles stand over one another, and over what PlayBlocks ships: one
// stands alone and takes the place of the one above, starts from it (`above`), holds only while
// something does (`while`), or switches it off ('off'). `layersOf` works that out, layer by layer, and
// is what every reader of a kind's definitions asks.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { type DefinitionText, readDefinitionFile } from '../data/index.ts';
import { toPosix } from '../paths/index.ts';
import {
  checkDefinition,
  editDistance,
  type KindDef,
  kinds,
  partsOfKind,
  PbError,
} from '../registry/index.ts';
import { resolve } from '../template/index.ts';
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
  const now: Layout = { profiles: new Map(), stray: [] };
  const walk = (dir: string, at: string[], owner: ProfileFiles | undefined): void => {
    let names: string[];
    try {
      names = readdirSync(dir).sort();
    } catch {
      return;
    }
    let mine = owner;
    if (at.length && (names.includes(PROFILE_FILE) || (at.length === 1 && at[0] === ROOT_PROFILE))) {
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
  const want = name.trim().split(/[\\/]/).filter(Boolean).join('/').toLowerCase();
  for (const p of layout(cwd).profiles.values()) if (p.name.toLowerCase() === want) return p;
  return undefined;
}

/** A profile's folder; undefined when there is no such profile. */
export const profileDir = (cwd: string, name: string): string | undefined => profileOf(cwd, name)?.dir;
/** A profile's name as its folders spell it; undefined when there is no such profile. */
export const profileName = (cwd: string, name: string): string | undefined => profileOf(cwd, name)?.name;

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
export const profilesStamp = (cwd: string): string =>
  [...layout(cwd).profiles.values()].flatMap((p) => p.files.map((f) => f.stamp)).join('|');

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

const idOf = (kind: string, key: string): string => `${kind}\u0000${key.toLowerCase()}`;
const read = new Map<string, { stamp: string; defs: OwnDefinition[] }>();

/** The definitions of one profile's own. Two files of it that define the same thing are refused. */
export function definitionsOf(cwd: string, name: string): OwnDefinition[] {
  const p = profileOf(cwd, name);
  if (!p) return [];
  const stamp = p.files.map((f) => f.stamp).join('|');
  const had = read.get(p.dir);
  if (had?.stamp === stamp) return had.defs;
  const defs: OwnDefinition[] = [];
  const seen = new Map<string, OwnDefinition>();
  for (const { path } of p.files) {
    if (!path.endsWith('.ts') || /\.(d|test|spec|e2e)\.ts$/.test(path)) continue;
    const file = toPosix(relative(cwd, path));
    const said = readDefinitionFile(path, file);
    if (!said) continue;
    const { name: key, ...rest } = said;
    const def: OwnDefinition = { ...rest, key, file, path };
    const id = idOf(def.kind, key);
    const twice = seen.get(id);
    if (twice)
      throw new PbError(
        'E_CONFIG',
        `the profile ${p.name} defines the ${said.kind} "${key}" twice: ${twice.file} and ${file}`,
      );
    seen.set(id, def);
    defs.push(def);
  }
  read.set(p.dir, { stamp, defs });
  return defs;
}

/** Files under profiles/ that define something (types and value types too) and lie in no profile: nothing puts them in force. */
export function strayDefinitions(cwd: string): string[] {
  return layout(cwd)
    .stray.filter((path) => {
      if (/\.selectors\.(ya?ml|json)$/.test(path)) return true;
      if (!path.endsWith('.ts')) return false;
      try {
        return !!readDefinitionFile(path);
      } catch {
        return false;
      }
    })
    .map((path) => toPosix(relative(cwd, path)));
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
}
export interface DefinitionLayer {
  profile: string;
  held: HeldDefinition[];
}

/** Whether a definition's condition holds now (a template: false, 0, nothing or "false" do not). */
export function holdsNow(when: unknown): boolean {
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

/** Parts given over the ones above: each takes the place of the one above, or adds to it (`adds`). */
export function partsOver(
  kind: KindDef,
  above: Record<string, unknown>,
  given: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...above };
  const adds = new Set(
    partsOfKind(kind)
      .filter((p) => p.adds)
      .map((p) => p.key),
  );
  for (const [k, v] of Object.entries(withoutStanding(given))) {
    const was = out[k];
    if (!adds.has(k) || was === undefined) out[k] = v;
    else if (Array.isArray(was) && Array.isArray(v)) out[k] = [...new Set([...was, ...v])];
    else out[k] = { ...(was as object), ...(v as object) };
  }
  return out;
}

const folded = new Map<string, { stamp: string; conditions: string; layers: DefinitionLayer[] }>();

/**
 * The definitions each profile of a chain gives, outermost first, each worked out over the ones above
 * it. A definition that cannot be one (an unknown kind, a part it does not have) is refused by its file.
 * `tried` is one definition more, on top of them all.
 */
export function layersOf(cwd: string, chain: readonly string[], tried?: OwnDefinition): DefinitionLayer[] {
  const own = chain.map((profile) => ({ profile, defs: definitionsOf(cwd, profile) }));
  // One definition to try, before it is any profile's: a layer of its own on top.
  if (tried) own.push({ profile: tried.file, defs: [tried] });
  if (own.every((o) => !o.defs.length)) return own.map((o) => ({ profile: o.profile, held: [] }));
  const at = `${cwd}\u0000${chain.join('\u0000')}`;
  const stamp = chain.map((n) => read.get(profileDir(cwd, n) ?? '')?.stamp ?? '').join('\u0000');
  // A definition that holds only while something does is asked for again each time.
  const conditions = own
    .flatMap((o) => o.defs)
    .map((d) => (d.parts.while === undefined ? '' : holdsNow(d.parts.while) ? 'y' : 'n'))
    .join('');
  const had = folded.get(at);
  if (!tried && had && had.stamp === stamp && had.conditions === conditions) return had.layers;

  const known = new Map(kinds().map((k) => [k.id, k]));
  for (const { defs } of own)
    for (const d of defs)
      if (d.kind === 'word kind' && !d.off && !known.has(d.key))
        known.set(d.key, wordKind({ ...(d.parts as object), id: d.key } as never));
  const now = new Map<string, Record<string, unknown> | undefined>();
  const after = new Map<string, Map<string, Record<string, unknown> | undefined>>();
  const layers: DefinitionLayer[] = [];
  for (const { profile, defs } of own) {
    const before = new Map(now);
    const held: HeldDefinition[] = [];
    for (const d of defs) {
      const kind = known.get(d.kind);
      const said = kind?.said ?? d.kind;
      const refuse = (why: string, possibleCause?: string, candidates?: string[]): never => {
        throw new PbError('E_CONFIG', `${d.file}: ${why}`, {
          ...(possibleCause ? { possibleCause } : {}),
          ...(candidates?.length ? { candidates } : {}),
        });
      };
      if (!kind) {
        const names = [...known.values()].filter((k) => !k.program).map((k) => k.said ?? k.id);
        return refuse(
          `there is no kind of definition "${d.kind}"`,
          undefined,
          names.filter((n) => editDistance(n, d.kind) < 4),
        );
      }
      const problem = definitionProblem(kind, d.key, d.off ? 'off' : d.parts);
      if (problem) refuse(problem);
      if (d.parts.while !== undefined && !holdsNow(d.parts.while)) continue;
      const id = idOf(d.kind, d.key);
      let parts: Record<string, unknown> | undefined;
      if (!d.off) {
        const { above } = d.parts;
        if (above === undefined) parts = withoutStanding(d.parts);
        else {
          const layer = above === true ? undefined : String(above).trim().toLowerCase();
          const from =
            layer === undefined ? before : [...after].find(([n]) => n.toLowerCase() === layer)?.[1];
          if (layer !== undefined && layer !== 'playblocks' && !from)
            refuse(
              `it starts from "${String(above)}", which is no layer above the profile ${profile}`,
              undefined,
              ['PlayBlocks', ...after.keys()],
            );
          const base = from?.has(id) ? from.get(id) : kind.shipped?.(d.key);
          if (!base)
            refuse(
              `it starts from the ${said} "${d.key}" above it, and there is none`,
              'this may be because its name is spelled another way above, or it is switched off there; without `above` it stands alone',
            );
          parts = partsOver(kind, base!, d.parts);
          const lacks = checkDefinition(kind, parts);
          if (lacks.length) refuse(lacks.join('; '));
        }
      }
      now.set(id, parts);
      held.push({ kind: d.kind, key: d.key, ...(parts ? { parts } : {}), profile, own: d });
    }
    after.set(profile, new Map(now));
    layers.push({ profile, held });
  }
  if (!tried) folded.set(at, { stamp, conditions, layers });
  return layers;
}

/** What is wrong with a definition by what its kind says of it; undefined when nothing is. */
export function definitionProblem(
  kind: KindDef,
  key: string,
  parts: Record<string, unknown> | 'off',
): string | undefined {
  const said = kind.said ?? kind.id;
  if (kind.program) return `a ${said} is part of the program: a project makes none`;
  if (kind.keeps && !(parts === 'off' && !kind.keeps.off))
    return `a ${said} is no file of its own: it is written ${kind.keeps.section ? `in ${kind.keeps.section}` : 'elsewhere'}`;
  const wrong = parts === 'off' ? [] : checkDefinition(kind, parts);
  if (wrong.length) return `not a ${said}: ${wrong.join('; ')}`;
  return kind.check?.(key, parts);
}

/** What a chain of profiles gives of one kind, the innermost definition of each name; off ones too. */
export function heldOf(cwd: string, chain: readonly string[], kind: string): HeldDefinition[] {
  const out = new Map<string, HeldDefinition>();
  for (const l of layersOf(cwd, chain))
    for (const h of l.held)
      if (h.kind === kind) {
        out.delete(h.key.toLowerCase());
        out.set(h.key.toLowerCase(), h);
      }
  return [...out.values()];
}
