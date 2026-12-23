// The one writer of a project's definitions: whatever its kind, a definition is a file of its own in
// its profile's folder (`define(kind, name, parts)`). It is written where it is, or in a folder named
// after its kind when it is new, and what is not changed keeps its text. Every change, of one or of
// several at once, is tried with the profile's whole chain before it stands: one that would make a line
// read two ways, that its kind refuses, that a run would stop at, or whose steps or example do not read,
// is put back.
import { existsSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { type CodeFrom, writeDefinitionFile } from '../data/index.ts';
import { checkCategories, shippedType, titled } from '../element-types/index.ts';
import { toPosix } from '../paths/index.ts';
import { isCode, type KindDef, kinds, nameKey, PbError } from '../registry/index.ts';
import { isReference, references } from '../template/index.ts';
import { stepEngine } from './core.ts';
import { CUSTOM_STEP } from './customstep.ts';
import { needNoQuietProblem } from './definitioncheck.ts';
import { codeOf } from './definitioncode.ts';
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
  PROFILE_FILE,
  profileDir,
  profileFolders,
  profilesChanged,
  readProfileFolder,
  readWithout,
  type RefusedDefinition,
  ROOT_PROFILE,
} from './profilefiles.ts';
import { underProfile } from './profiles.ts';
import { wrongUnder } from './withoutwrong.ts';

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
    (d) => d.kind === kind.id && nameKey(kind.id, d.key) === nameKey(kind.id, key),
  );
}

/** Whether a type can only be judged with the types it stands beside in force. */
const isType = (k: KindDef): boolean => k.id === 'type' || k.id === 'valuetype';

/** The name a profile is put in force by: the project's own is there under any. */
const named = (profile: string): string => (profile === ROOT_PROFILE ? '' : profile);
const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/**
 * The other profiles a definition of one reaches: those inside it, those that include it, and those
 * inside or including one of these.
 */
function reachedFrom(cwd: string, profile: string): string[] {
  const includes = (name: string): string[] => {
    try {
      return (readProfileFolder(cwd, name)?.includes ?? []).flatMap((i) => i.profile ?? []);
    } catch {
      // A settings block that cannot be read says so itself.
      return [];
    }
  };
  const seen = new Set([profile.toLowerCase()]);
  const others = profileFolders(cwd).filter((n) => !sameName(n, profile));
  const rests = (n: string) =>
    [...chainTo(cwd, n), ...includes(n)].some((x) => seen.has(x.toLowerCase())) && !seen.has(n.toLowerCase());
  for (let next = others.find(rests); next; next = others.find(rests)) seen.add(next.toLowerCase());
  return others.filter((n) => seen.has(n.toLowerCase()));
}

/** What stops a run under a profile, but for the files left out, each by the file it is of; its grammar as a whole by none. */
function stopsUnder(cwd: string, profile: string, left: ReadonlySet<string>): Map<string, PbError> {
  const out = new Map<string, PbError>();
  try {
    stepEngine(cwd, chainTo(cwd, profile));
    underProfile(cwd, named(profile), (refused) => {
      for (const { own, error } of refused)
        if (!out.has(own.path) && !left.has(own.file)) out.set(own.path, error);
    });
  } catch (e) {
    if (!(e instanceof PbError)) throw e;
    out.set('', e);
  }
  return out;
}

/**
 * Make a change to some files and try it: the profile's whole chain with it, and every other profile it
 * reaches. A change that fails is taken back, and so is one that makes another definition wrong. Another
 * that a run stops at already is left out while it is tried: it says so itself, and each can be mended by
 * itself.
 */
function tryWith(cwd: string, profile: string, kinds: KindDef[], files: string[], change: () => void): void {
  const mine = new Set(files.map((f) => toPosix(relative(cwd, f))));
  const wrong = wrongUnder(cwd, [profile, ...reachedFrom(cwd, profile)]);
  const others = new Map([...(wrong ?? [])].filter(([file]) => !mine.has(file)));
  const left = new Set(others.keys());
  /** What stops a run with the files as they are, or as if those to change gave nothing where a run stops at one. */
  const stops = (name: string) => stopsUnder(cwd, name, left);
  const before = (name: string) => readWithout(wrong, () => stops(name));
  readWithout(left.size ? others : undefined, () =>
    tryAmong(cwd, profile, kinds, files, change, stops, before),
  );
}

function tryAmong(
  cwd: string,
  profile: string,
  kinds: KindDef[],
  files: string[],
  change: () => void,
  stops: (name: string) => Map<string, PbError>,
  before: (name: string) => Map<string, PbError>,
): void {
  const was = files.map((file) => ({
    file,
    text: existsSync(file) ? readFileSync(file, 'utf8') : undefined,
    hadFolder: existsSync(dirname(file)),
  }));
  const putBack = () => {
    for (const { file, text, hadFolder } of was) {
      if (text === undefined) rmSync(file, { force: true });
      else writeFileSync(file, text);
      // A folder made for the file goes with it.
      if (!hadFolder && existsSync(dirname(file))) rmSync(dirname(file), { recursive: true });
    }
    profilesChanged();
  };
  const make = () => {
    change();
    profilesChanged();
  };
  const mine = new Set(files);
  try {
    make();
    const chain = chainTo(cwd, profile);
    // One that no word rests on is left out where it is wrong; it is not written either.
    for (const { refused } of layersOf(cwd, chain))
      for (const { own, error } of refused) if (mine.has(own.path)) throw error;
    if (kinds.some(inGrammar)) stepEngine(cwd, chain);
    // A type is loaded as a run loads it, under its profile, and every type still leads somewhere.
    if (kinds.some(isType))
      underProfile(cwd, named(profile), (refused) => {
        for (const { own, error } of refused) if (mine.has(own.path)) throw error;
        const [first, ...more] = checkCategories();
        if (first)
          throw new PbError('E_INPUT', first, {
            possibleCause:
              'this may be because a reference names a type or variant that is not there, or leads back to itself',
            candidates: more.slice(0, 5),
          });
      });
    for (const file of files) if (existsSync(file)) needNoQuietProblem(cwd, chain, file);
    if (kinds.every((k) => k.tools)) return;
    const reached = [profile, ...reachedFrom(cwd, profile)];
    const now = reached.map((name) => ({ name, wrong: stops(name) }));
    if (now.every(({ wrong }) => !wrong.size)) return;
    // What was wrong before stands as it did: it says so itself, and stops no other change.
    putBack();
    const had = new Map(reached.map((name) => [name, before(name)]));
    make();
    for (const { name, wrong } of now)
      for (const [path, error] of wrong)
        if (!had.get(name)!.has(path))
          throw name === profile
            ? error
            : new PbError('E_CONFIG', `under the profile ${name}, ${error.message}`, {
                possibleCause: error.possibleCause,
                candidates: error.candidates,
              });
  } catch (e) {
    putBack();
    // What was in force before is again.
    if (kinds.some(isType))
      try {
        underProfile(cwd, named(profile), () => {});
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
  /** The code among its parts that other files write, which brings what it needs from there. */
  code?: CodeFrom[];
}

/** Whether a value holds a function that runs, which no file can be written from. */
const runs = (v: unknown): boolean =>
  typeof v === 'function' || (!!v && typeof v === 'object' && !isCode(v) && Object.values(v).some(runs));

/** The name a file gives its definition: as it is spelt there already, but for the words of a custom step, which hold its slots. */
const nameWritten = (kind: KindDef, key: string, parts: ToWrite['parts'], was?: string): string =>
  was !== undefined && (kind.id !== CUSTOM_STEP || parts === 'off')
    ? was
    : kind.id === 'type' && shippedType(key)
      ? titled(key)
      : key;

/** Write several definitions of a profile, tried together: all of them stand, or none. The files, in their order. */
export function writeDefinitions(cwd: string, profile: string, all: ToWrite[]): string[] {
  const dir = needProfile(cwd, profile);
  const taken = new Set<string>();
  const written = all.map(({ kind, key, parts, parked, code }) => {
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
      const name = `${slug(key)}${n > 1 ? `-${n}` : ''}.ts`;
      const at = join(dir, `${slug(saidOf(kind))}s`, name);
      // Two names may come to one file name; each has its own, and a settings block's is no definition's.
      if (name !== PROFILE_FILE && !existsSync(at) && !taken.has(at)) file = at;
    }
    taken.add(file);
    return {
      file,
      said: {
        kind: saidOf(kind),
        name: nameWritten(kind, key, parts, own?.key),
        parts: kept,
        ...(parked ? { parked } : {}),
        ...(code ? { code } : {}),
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
  { keep, ...o }: { keep?: boolean } & Pick<ToWrite, 'parked' | 'code'> = {},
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

/** A definition and the ones it starts from, each a profile's own: its own first. */
const startsFrom = (h: HeldDefinition | undefined): HeldDefinition[] => (h ? [h, ...startsFrom(h.base)] : []);

/** What a definition holds only while, and the ones it starts from: all of it, as one template. */
function heldWhile(h: HeldDefinition): { while?: string } {
  const all = startsFrom(h).flatMap(({ own }) =>
    own.parts.while === undefined ? [] : [String(own.parts.while)],
  );
  if (all.length < 2) return all.length ? { while: all[0] } : {};
  const each = all.map((w) => (isReference(w) ? references(w)[0].raw.trim() : ''));
  // An expression or a plain path can stand beside another; a name with a sign in it would read as a sum.
  if (each.every((w) => /^[($]/.test(w) || /^[\w.]+$/.test(w)))
    return { while: `{{(${each.map((w) => `(${w})`).join(' and ')})}}` };
  throw new PbError(
    'E_INPUT',
    `the ${kinds().find((k) => k.id === h.kind)?.said ?? h.kind} "${h.key}" (${h.own.file}) holds only while ${all.join(' and while ')}, which one \`while\` cannot say`,
    {
      possibleCause:
        'this may be because one of them is no expression: written in parentheses, {{(…)}}, they are joined',
    },
  );
}

/**
 * A definition's parts as a file can hold them, with what it holds only while. PlayBlocks' own code is in
 * none, so one that starts from what holds some says that it starts there, with what the project gives
 * over it.
 */
export function heldParts(h: HeldDefinition): Record<string, unknown> {
  if (!runs(h.parts)) return { ...h.parts, ...heldWhile(h) };
  const given = Object.assign(
    {},
    ...startsFrom(h)
      .map((d) => d.own.parts)
      .reverse(),
  ) as Record<string, unknown>;
  return { ...given, ...heldWhile(h), above: 'PlayBlocks' };
}

/** A definition as it is in force in a profile (PlayBlocks' own under no profile), where it is from, and the files its code is in. */
export function definitionInForce(
  cwd: string,
  profile: string | undefined,
  kind: KindDef,
  key: string,
): { key: string; parts: Record<string, unknown>; from: string; code?: CodeFrom[] } | undefined {
  const held =
    profile === undefined
      ? undefined
      : heldOf(cwd, chainTo(cwd, profile), kind.id).find(
          (h) => nameKey(kind.id, h.key) === nameKey(kind.id, key),
        );
  if (held)
    return (
      held.parts && {
        key: held.key,
        parts: heldParts(held),
        from: held.through?.at(-1) ?? held.profile,
        code: codeOf(held),
      }
    );
  const parts = kind.shipped?.(key);
  return parts && { key, parts: runs(parts) ? { above: 'PlayBlocks' } : parts, from: 'PlayBlocks' };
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

/** The definitions that are not in force under a profile because something is wrong with them, each once with why. */
export function refusedUnder(cwd: string, profile: string): RefusedDefinition[] {
  const all = layersOf(cwd, chainTo(cwd, profile)).flatMap((l) => l.refused);
  try {
    underProfile(cwd, named(profile), (now) => all.push(...now));
  } catch (e) {
    // A profile that cannot be put in force says so itself.
    if (!(e instanceof PbError)) throw e;
  }
  return all.filter((r, i) => all.findIndex((x) => x.own.path === r.own.path) === i);
}

/** A definition as it is written: the profile's own, else the one it has from above, in force or refused; PlayBlocks' own under no profile. */
export function writtenDefinition(
  cwd: string,
  profile: string | undefined,
  kind: KindDef,
  key: string,
): WrittenDefinition | undefined {
  const same = (k: string) => nameKey(kind.id, k) === nameKey(kind.id, key);
  if (profile !== undefined) {
    const chain = chainTo(cwd, profile);
    const layers = layersOf(cwd, chain);
    const refused = refusedUnder(cwd, profile);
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
