// Profiles as folders (batch 5, item 10, G116; Dan, voice, 2026-12-07 01:45 to 01:58, locked). A
// profile is not a special construct: it is a folder that may hold anything (element types, verbs
// by variant, flows, service calls, URLs, logins by secret name, browser settings). It includes other
// folders by reference (a shipped platform pack can be pinned to a version, principle 20) or as a
// copy (the files copied in, each type stamped with where it came from). Its own definitions win
// over anything it includes. Two included folders defining the same type is a hard failure naming
// both definitions until settled on the profile's settings block: `ordered: true` (the includes
// list's order sets priority) or `winners: { <Type>: <include> }` for one type.
//
// This is the core: it takes generic inputs (a reader that gives a folder's types and settings by
// name, and the shipped packs) and knows nothing about files (principle 21).
import type { Category } from './categories.ts';

/** One include on a profile's settings block. */
export interface IncludeRef {
  /** Another profile folder of the project, by name. */
  profile?: string;
  /** A shipped platform pack (a shipped profile), by name. */
  pack?: string;
  /** The PlayBlocks version a pack reference is pinned to (principle 20). */
  version?: string;
}

/** What a reader gives for one profile folder. */
export interface ProfileFolder {
  name: string;
  /** Its own type definitions by name, each with the file that holds it. */
  types: Record<string, { def: Partial<Category>; file: string }>;
  includes: IncludeRef[];
  /** The includes list's order sets priority (the first wins). */
  ordered?: boolean;
  /** A winner per type, by include name ("Pega", "pack:pega"). */
  winners?: Record<string, string>;
}

/** A type in force through a profile, with where it came from. */
export interface ProfileType {
  name: string;
  def: Partial<Category>;
  /** The chain of folders it came through: ["Claims", "Pega"], or ["Claims", "pack:pega"]. */
  from: string[];
  file: string;
}

/** Two includes defining one type, unsettled. */
export interface ProfileClash {
  /** The profile whose settings block must settle it. */
  profile: string;
  type: string;
  candidates: { include: string; file: string }[];
}

export interface ResolvedProfile {
  name: string;
  types: ProfileType[];
  clashes: ProfileClash[];
  /** Notes for the upgrade check: a pinned pack reference made against another version. */
  notes: string[];
}

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** The name an include is known by on the settings block. */
export function includeName(r: IncludeRef): string {
  return r.pack ? `pack:${key(r.pack)}` : (r.profile ?? '');
}

/** Read an include as written: "Pega", "pack:pega", { profile }, { pack, version }. */
export function readInclude(v: unknown): IncludeRef | undefined {
  if (typeof v === 'string') {
    const t = v.trim();
    if (!t) return undefined;
    // "builtin:pega" (batch 11, G146: built-in profiles, not packs); "pack:pega" is still read.
    const b = /^(?:pack|built-?in):\s*(.+)$/i.exec(t);
    return b ? { pack: b[1].trim() } : { profile: t };
  }
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    const ref: IncludeRef = {};
    if (typeof o.profile === 'string') ref.profile = o.profile;
    if (typeof o.pack === 'string') ref.pack = o.pack;
    if (typeof o.builtIn === 'string') ref.pack = o.builtIn;
    if (typeof o.version === 'string') ref.version = o.version;
    if (!!ref.profile === !!ref.pack) return undefined;
    return ref;
  }
  return undefined;
}

/**
 * The types a profile puts in force, its own first, then its includes (each resolved the same
 * way), and the clashes its settings block has not settled. `read` gives a project folder by
 * name; `packs` gives a shipped pack's types by name; `version` is the installed PlayBlocks.
 */
export function resolveProfile(
  name: string,
  read: (name: string) => ProfileFolder | undefined,
  packs: (name: string) => Record<string, Partial<Category>> | undefined,
  version: string,
  seen: string[] = [],
): ResolvedProfile {
  const folder = read(name);
  if (!folder) throw Object.assign(new Error(`no profile folder "${name}"`), { code: 'E_NOT_FOUND' });
  if (seen.map(key).includes(key(folder.name)))
    throw Object.assign(
      new Error(`profiles include each other in a loop: ${[...seen, folder.name].join(' > ')}`),
      {
        code: 'E_INPUT',
      },
    );
  const chain = [...seen, folder.name];
  const notes: string[] = [];
  const clashes: ProfileClash[] = [];
  // Each include resolved on its own: its types by name.
  const included: { include: string; types: Map<string, ProfileType> }[] = [];
  for (const ref of folder.includes) {
    const inc = includeName(ref);
    const types = new Map<string, ProfileType>();
    if (ref.pack) {
      const t = packs(key(ref.pack));
      if (!t)
        throw Object.assign(
          new Error(
            `profile "${folder.name}" includes the built-in profile "${ref.pack}", which is not shipped`,
          ),
          {
            code: 'E_NOT_FOUND',
          },
        );
      if (ref.version && ref.version !== version)
        notes.push(
          `profile "${folder.name}" pins the built-in profile "${ref.pack}" to ${ref.version}; PlayBlocks ${version} is installed (the upgrade check lists what changed)`,
        );
      for (const [n, def] of Object.entries(t))
        types.set(key(n), {
          name: key(n),
          def: { ...def, pack: inc },
          from: [folder.name, inc],
          file: 'shipped',
        });
    } else {
      const sub = resolveProfile(ref.profile!, read, packs, version, chain);
      notes.push(...sub.notes);
      clashes.push(...sub.clashes);
      for (const t of sub.types) types.set(key(t.name), { ...t, from: [folder.name, ...t.from] });
    }
    included.push({ include: inc, types });
  }
  const out = new Map<string, ProfileType>();
  // Its own definitions win over anything it includes.
  for (const [n, t] of Object.entries(folder.types))
    out.set(key(n), { name: key(n), def: t.def, from: [folder.name], file: t.file });
  const winners = Object.fromEntries(Object.entries(folder.winners ?? {}).map(([t, w]) => [key(t), w]));
  const all = new Set(included.flatMap((i) => [...i.types.keys()]));
  for (const t of all) {
    if (out.has(t)) continue;
    const have = included.filter((i) => i.types.has(t));
    if (have.length === 1) {
      out.set(t, have[0].types.get(t)!);
      continue;
    }
    const w = winners[t];
    const pick = w
      ? have.find(
          (i) =>
            key(i.include) === key(w) ||
            key(i.include) === key(`pack:${w}`) ||
            key(i.include) === key(w.replace(/^built-?in:/i, 'pack:')),
        )
      : folder.ordered
        ? have[0]
        : undefined;
    if (pick) out.set(t, pick.types.get(t)!);
    else
      clashes.push({
        profile: folder.name,
        type: t,
        candidates: have.map((i) => ({ include: i.include, file: i.types.get(t)!.file })),
      });
  }
  // A clash deeper down stays open unless this profile defines the type itself or names a winner.
  const own = new Set(Object.keys(folder.types).map(key));
  const open = clashes.filter((c) => c.profile === folder.name || !(own.has(c.type) || winners[c.type]));
  return {
    name: folder.name,
    types: [...out.values()].sort((a, b) => a.name.localeCompare(b.name)),
    clashes: open.filter((c, i) => open.findIndex((x) => x.profile === c.profile && x.type === c.type) === i),
    notes: [...new Set(notes)],
  };
}

/** The message of an unsettled clash, naming both definitions and how to settle it. */
export function clashMessage(c: ProfileClash): { msg: string; cause: string } {
  const both = c.candidates.map((x) => `"${x.include}" (${x.file})`).join(' and ');
  return {
    msg: `profile "${c.profile}": the element type "${c.type}" is defined by ${both}; an unsettled clash between includes fails until the profile's settings block settles it`,
    cause: `the settings block of profile "${c.profile}" (profiles/${c.profile}/profile.ts) may name no winner for "${c.type}" (winners: { ${c.type}: ${c.candidates[0].include} }), does not set ordered: true, and the profile does not define "${c.type}" itself`,
  };
}
