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
  withArticle,
} from '../registry/index.ts';
import { resolve, unreadReferences } from '../template/index.ts';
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

/** The definitions of one profile's own, a file each. */
export function definitionsOf(cwd: string, name: string): OwnDefinition[] {
  const p = profileOf(cwd, name);
  if (!p) return [];
  const stamp = p.files.map((f) => f.stamp).join('|');
  const had = read.get(p.dir);
  if (had?.stamp === stamp) return had.defs;
  const defs: OwnDefinition[] = [];
  for (const { path } of p.files) {
    if (!path.endsWith('.ts') || /\.(d|test|spec|e2e)\.ts$/.test(path)) continue;
    const file = toPosix(relative(cwd, path));
    const said = readDefinitionFile(path, file);
    if (!said) continue;
    const { name: key, ...rest } = said;
    defs.push({ ...rest, key, file, path });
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
  /** Definitions only the tools read (`tools` on the kind) that are wrong: they are not in force, and no step waits on them. */
  refused: RefusedDefinition[];
}
interface RefusedDefinition {
  own: OwnDefinition;
  error: PbError;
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
 * it. A definition that cannot be one (an unknown kind, a part it does not have, two files of a profile
 * that define the same thing) is refused by its file: here and now, or, where only the tools read its
 * kind, beside the layer. `tried` is one definition more, on top of them all.
 */
export function layersOf(cwd: string, chain: readonly string[], tried?: OwnDefinition): DefinitionLayer[] {
  const own = chain.map((profile) => ({ profile, defs: definitionsOf(cwd, profile) }));
  // One definition to try, before it is any profile's: a layer of its own on top.
  if (tried) own.push({ profile: tried.file, defs: [tried] });
  if (own.every((o) => !o.defs.length))
    return own.map((o) => ({ profile: o.profile, held: [], refused: [] }));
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
  /** The definition of each name in force so far, and after each profile. */
  const now = new Map<string, HeldDefinition>();
  const after = new Map<string, Map<string, HeldDefinition>>();
  /** Every name a profile so far gives, whether or not it holds now. */
  const given = new Set<string>();
  const layers: DefinitionLayer[] = [];
  for (const { profile, defs } of own) {
    const layer: DefinitionLayer = { profile, held: [], refused: [] };
    const files = new Map<string, OwnDefinition>();
    for (const d of defs) {
      const kind = known.get(d.kind);
      const id = idOf(d.kind, d.key);
      const refuse = (why: string, possibleCause?: string, candidates?: string[]): never => {
        throw new PbError('E_CONFIG', `${d.file}: ${why}`, {
          ...(possibleCause ? { possibleCause } : {}),
          ...(candidates?.length ? { candidates } : {}),
        });
      };
      try {
        const twice = files.get(id);
        if (twice)
          throw new PbError(
            'E_CONFIG',
            `the profile ${profile} defines the ${kind?.said ?? d.kind} "${d.key}" twice: ${twice.file} and ${d.file}`,
          );
        files.set(id, d);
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
        const over = now.get(id);
        const h: HeldDefinition = {
          kind: d.kind,
          key: d.key,
          profile,
          own: d,
          ...(over ? { above: over } : {}),
          ...(d.off && !given.has(id) && !kind.shipped?.(d.key) ? { ofNothing: true as const } : {}),
          ...(d.off ? {} : partsHeld(kind, d, { profile, over, after }, refuse)),
        };
        now.set(id, h);
        layer.held.push(h);
      } catch (e) {
        if (!kind?.tools || !(e instanceof PbError)) throw e;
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
      if (!known.get(h.kind)?.tools) throw error;
      layer.held.splice(layer.held.indexOf(h), 1);
      layer.refused.push({ own: h.own, error });
      if (h.above) now.set(idOf(h.kind, h.key), h.above);
      else now.delete(idOf(h.kind, h.key));
    }
    for (const d of defs) given.add(idOf(d.kind, d.key));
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

/** What is wrong with a definition by what its kind says of it; undefined when nothing is. */
export function definitionProblem(
  kind: KindDef,
  key: string,
  parts: Record<string, unknown> | 'off',
): string | undefined {
  const said = kind.said ?? kind.id;
  if (kind.program) return `${withArticle(said)} is part of the program: a project makes none`;
  if (kind.keeps && !(parts === 'off' && !kind.keeps.off))
    return `${withArticle(said)} is no file of its own: it is written in ${kind.keeps.section ? `the \`${kind.keeps.section}\` of a profile's block` : (kind.keeps.file ?? "a profile's block")}${kind.keeps.off ? '' : '; only one that is switched off is a file'}`;
  const wrong = parts === 'off' ? [] : checkDefinition(kind, parts);
  if (wrong.length) return `not ${withArticle(said)}: ${wrong.join('; ')}`;
  // One that cannot be read never holds, and nothing would say so.
  const [unread] = parts === 'off' || parts.while === undefined ? [] : unreadReferences(String(parts.while));
  if (unread) return `its \`while\` cannot be read: ${unread.why}`;
  return kind.check?.(key, parts);
}

/** The innermost definition of each name in the layers of a chain, outermost first; one with no parts is switched off. */
export function innermost(layers: readonly DefinitionLayer[]): HeldDefinition[] {
  const out = new Map<string, HeldDefinition>();
  for (const l of layers)
    for (const h of l.held) {
      const id = idOf(h.kind, h.key);
      out.delete(id);
      out.set(id, h);
    }
  return [...out.values()];
}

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
