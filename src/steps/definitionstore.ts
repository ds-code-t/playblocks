// The one writer of a project's definitions: whatever its kind, a definition is a file of its own in
// its profile's folder (`define(kind, name, parts)`). It is written where it is, or in a folder named
// after its kind when it is new, and what is not changed keeps its text. Every change, of one or of
// several at once, is tried with the profile's whole chain before it stands: one that would make a line
// read two ways, that its kind refuses, that a run would stop at, or whose steps or example do not read,
// is put back.
import { existsSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { importsOf, writeDefinitionFile } from '../data/index.ts';
import { checkCategories, shippedType, titled } from '../element-types/index.ts';
import { toPosix } from '../paths/index.ts';
import { holdsCode, isCode, type KindDef, PbError } from '../registry/index.ts';
import { stepEngine } from './core.ts';
import { needNoQuietProblem } from './definitioncheck.ts';
import {
  chainTo,
  definitionProblem,
  definitionsOf,
  type HeldDefinition,
  heldOf,
  innermost,
  layersOf,
  needProfile,
  type OwnDefinition,
  profileDir,
  profilesChanged,
  ROOT_PROFILE,
} from './profilefiles.ts';
import { underProfile } from './profiles.ts';

/** Where a definition is: the project's folder, the profile and its kind and name there. */
interface DefinitionPlace {
  cwd: string;
  profile: string;
  kind: KindDef;
  key: string;
}

/** Whether a kind's definitions are part of the grammar, which is proved with each change. */
const inGrammar = (k: KindDef): boolean => !!k.layer || ['template', 'word kind', 'tag'].includes(k.id);
const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '') || 'definition';
const saidOf = (k: KindDef): string => k.said ?? k.id;

/** The profile's own definition of a name, as its file gives it. */
export function ownDefinition({ cwd, profile, kind, key }: DefinitionPlace): OwnDefinition | undefined {
  return definitionsOf(cwd, profile).find(
    (d) => d.kind === kind.id && d.key.toLowerCase() === key.toLowerCase(),
  );
}

/** Whether a type can only be judged with the types it stands beside in force. */
const isType = (k: KindDef): boolean => k.id === 'type' || k.id === 'valuetype';

/** Make a change to some files and try the profile's whole chain with it; a change that fails is taken back. */
function tryWith(cwd: string, profile: string, kinds: KindDef[], files: string[], change: () => void): void {
  const was = files.map((file) => ({
    file,
    text: existsSync(file) ? readFileSync(file, 'utf8') : undefined,
    hadFolder: existsSync(dirname(file)),
  }));
  const mine = new Set(files);
  try {
    change();
    profilesChanged();
    const chain = chainTo(cwd, profile);
    // One that no word rests on is left out where it is wrong; it is not written either.
    for (const { refused } of layersOf(cwd, chain))
      for (const { own, error } of refused) if (mine.has(own.path)) throw error;
    if (kinds.some(inGrammar)) stepEngine(cwd, chain);
    const asked = () => {
      for (const file of files) if (existsSync(file)) needNoQuietProblem(cwd, chain, file);
    };
    if (!kinds.some(isType)) asked();
    // A type is loaded as a run loads it, under its profile, and every type still leads somewhere. Another
    // one that is refused stands as it did: it says so itself, and does not stop this one.
    else
      underProfile(cwd, profile === ROOT_PROFILE ? '' : profile, (refused) => {
        for (const { own, error } of refused) if (mine.has(own.path)) throw error;
        const [first, ...more] = checkCategories();
        if (first)
          throw new PbError('E_INPUT', first, {
            possibleCause:
              'this may be because a reference names a type or variant that is not there, or leads back to itself',
            candidates: more.slice(0, 5),
          });
        asked();
      });
  } catch (e) {
    for (const { file, text, hadFolder } of was) {
      if (text === undefined) rmSync(file, { force: true });
      else writeFileSync(file, text);
      // A folder made for the file goes with it.
      if (!hadFolder && existsSync(dirname(file))) rmSync(dirname(file), { recursive: true });
    }
    profilesChanged();
    // What was in force before is again.
    if (kinds.some(isType))
      try {
        underProfile(cwd, profile === ROOT_PROFILE ? '' : profile, () => {});
      } catch {}
    throw new PbError('E_INPUT', `not changed: ${(e as Error).message}`, {
      possibleCause: (e as PbError).possibleCause,
      candidates: (e as PbError).candidates,
    });
  }
}

/** A definition to write: its parts, or that it is off. */
interface ToWrite {
  kind: KindDef;
  key: string;
  parts: Record<string, unknown> | 'off';
  /** The loose parts kept beside it, never in force; left out, those there stay. */
  parked?: Record<string, unknown>[];
  /** The file whose imports the code among its parts needs, for a new file. */
  codeFrom?: string;
}

/** Whether a value holds a function that runs, which no file can be written from. */
const runs = (v: unknown): boolean =>
  typeof v === 'function' || (!!v && typeof v === 'object' && !isCode(v) && Object.values(v).some(runs));

/** Write several definitions of a profile, tried together: all of them stand, or none. The files, in their order. */
export function writeDefinitions(cwd: string, profile: string, all: ToWrite[]): string[] {
  const dir = needProfile(cwd, profile);
  const taken = new Set<string>();
  const written = all.map(({ kind, key, parts, parked, codeFrom }) => {
    const own = ownDefinition({ cwd, profile, kind, key });
    const kept = parts === 'off' ? parts : (kind.kept?.(parts) ?? parts);
    const wrong = definitionProblem(kind, key, kept);
    if (wrong) throw new PbError('E_INPUT', wrong);
    if (runs(kept))
      throw new PbError(
        'E_INPUT',
        `the ${saidOf(kind)} "${key}" holds code of PlayBlocks' own, which is not copied: start from it (above: 'PlayBlocks')`,
      );
    let file = own?.path;
    for (let n = 1; !file; n++) {
      const at = join(dir, `${slug(saidOf(kind))}s`, `${slug(key)}${n > 1 ? `-${n}` : ''}.ts`);
      // Two names may come to one file name; each has its own.
      if (!existsSync(at) && !taken.has(at)) file = at;
    }
    taken.add(file);
    const imports = codeFrom && holdsCode(kept) && !own ? { imports: importsOf(codeFrom, file) } : {};
    return {
      file,
      said: {
        kind: saidOf(kind),
        name: own?.key ?? (kind.id === 'type' && shippedType(key) ? titled(key) : key),
        parts: kept,
        ...(parked ? { parked } : {}),
        ...imports,
      },
    };
  });
  const shown = (file: string) => toPosix(relative(cwd, file));
  const files = written.map((w) => w.file);
  tryWith(
    cwd,
    profile,
    all.map((d) => d.kind),
    files,
    () => {
      for (const { file, said } of written) writeDefinitionFile(file, said, shown(file));
    },
  );
  return files.map(shown);
}

/**
 * Write a definition in a profile, or that it is off there. `keep`: only the parts given change, over
 * the profile's own definition when it has one, else over the one above it.
 */
export function writeDefinition(
  p: DefinitionPlace,
  parts: Record<string, unknown> | 'off',
  { keep, ...o }: { keep?: boolean } & Pick<ToWrite, 'parked' | 'codeFrom'> = {},
): string {
  const own = ownDefinition(p);
  const next =
    parts === 'off' || !keep ? parts : { ...(own && !own.off ? own.parts : { above: true }), ...parts };
  return writeDefinitions(p.cwd, p.profile, [{ kind: p.kind, key: p.key, parts: next, ...o }])[0];
}

/** Take back what a profile gives under a name, so the one from above is in force again. */
export function removeDefinition(p: DefinitionPlace): string {
  const own = ownDefinition(p);
  if (!own) throw new PbError('E_NOT_FOUND', `nothing given for ${p.key} in ${p.profile} to take back`);
  const folder = dirname(own.path);
  tryWith(p.cwd, p.profile, [p.kind], [own.path], () => rmSync(own.path));
  // A folder with nothing left in it is no use to anyone; the profile's own stays.
  if (folder !== profileDir(p.cwd, p.profile) && !readdirSync(folder).length) rmdirSync(folder);
  return own.file;
}

/**
 * A definition's parts as a file can hold them: PlayBlocks' own code is in none, so one that starts from
 * what holds some says that it starts there, with what the project gives over it.
 */
export function heldParts(h: HeldDefinition): Record<string, unknown> {
  if (!runs(h.parts)) return h.parts!;
  let given: Record<string, unknown> = {};
  for (let at: HeldDefinition | undefined = h; at; at = at.base) given = { ...at.own.parts, ...given };
  return { ...given, above: 'PlayBlocks' };
}

/** A definition as it is in force in a profile (PlayBlocks' own under no profile), and where it is from. */
export function definitionInForce(
  cwd: string,
  profile: string | undefined,
  kind: KindDef,
  key: string,
): { parts: Record<string, unknown>; from: string; file?: string } | undefined {
  const held =
    profile === undefined
      ? undefined
      : heldOf(cwd, chainTo(cwd, profile), kind.id).find((h) => h.key.toLowerCase() === key.toLowerCase());
  if (held) return held.parts && { parts: heldParts(held), from: held.profile, file: held.own.path };
  const parts = kind.shipped?.(key);
  return parts && { parts: runs(parts) ? { above: 'PlayBlocks' } : parts, from: 'PlayBlocks' };
}

/** A definition as it is written where a profile has it from, for an editor and a copy. */
interface WrittenDefinition {
  /** Its parts as its file says them where it is the profile's own, worked out over the ones above where it is not; none where it is off. */
  parts?: Record<string, unknown>;
  /** The layer that gives it. */
  from: string;
  file?: string;
  /** The profile gives it itself. */
  own: boolean;
  parked?: Record<string, unknown>[];
  /** What stands in its file beside it, which nothing reads. */
  outside?: { line: number; text: string }[];
  /** Why it is not in force. */
  refused?: string;
}

/** A definition as it is written: the profile's own, else the one it has from above, in force or refused; PlayBlocks' own under no profile. */
export function writtenDefinition(
  cwd: string,
  profile: string | undefined,
  kind: KindDef,
  key: string,
): WrittenDefinition | undefined {
  const same = (k: string) => k.toLowerCase() === key.toLowerCase();
  if (profile !== undefined) {
    const chain = chainTo(cwd, profile);
    const layers = layersOf(cwd, chain);
    let refused = layers.flatMap((l) => l.refused);
    try {
      underProfile(cwd, profile === ROOT_PROFILE ? '' : profile, (now) => (refused = [...refused, ...now]));
    } catch {}
    for (const layer of [...chain].reverse()) {
      const d = ownDefinition({ cwd, profile: layer, kind, key });
      const why = d && refused.find((r) => r.own.path === d.path)?.error.message;
      if (!d || (layer !== profile && !why)) continue;
      return {
        ...(d.off ? {} : { parts: d.parts }),
        from: layer,
        file: d.file,
        own: layer === profile,
        ...(d.parked.length ? { parked: d.parked } : {}),
        ...(d.outside.length ? { outside: d.outside } : {}),
        ...(why ? { refused: why } : {}),
      };
    }
    const h = innermost(layers).find((x) => x.kind === kind.id && same(x.key));
    if (h)
      return { ...(h.parts ? { parts: heldParts(h) } : {}), from: h.profile, file: h.own.file, own: false };
  }
  const ours = definitionInForce(cwd, undefined, kind, key);
  return ours && { ...ours, own: false };
}
