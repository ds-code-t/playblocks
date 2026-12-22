// The one writer of a project's definitions: whatever its kind, a definition is a file of its own in
// its profile's folder (`define(kind, name, parts)`). It is written where it is, or in a folder named
// after its kind when it is new, and what is not changed keeps its text. Every change is tried with
// the profile's whole chain before it stands: one that would make a line read two ways, that its kind
// refuses, or whose steps or example do not read, is put back.
import { existsSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { importsOf, writeDefinitionFile } from '../data/index.ts';
import { catalogVersion } from '../element-types/index.ts';
import { toPosix } from '../paths/index.ts';
import { holdsCode, type KindDef, PbError } from '../registry/index.ts';
import { stepEngine } from './core.ts';
import { needNoQuietProblem } from './definitioncheck.ts';
import {
  chainTo,
  definitionProblem,
  definitionsOf,
  heldOf,
  layersOf,
  needProfile,
  type OwnDefinition,
  profileDir,
  profilesChanged,
} from './profilefiles.ts';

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

/** Make a change to one file and try the profile's whole chain with it; a change that fails is taken back. */
function tryWith(p: DefinitionPlace, file: string, change: () => void): string {
  const was = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  const hadFolder = existsSync(dirname(file));
  try {
    change();
    profilesChanged();
    const chain = chainTo(p.cwd, p.profile);
    // One only the tools read stops no step where it is wrong; it is not written either.
    for (const { refused } of layersOf(p.cwd, chain))
      for (const { own, error } of refused) if (own.path === file) throw error;
    if (inGrammar(p.kind)) stepEngine(p.cwd, chain);
    if (existsSync(file)) needNoQuietProblem(p.cwd, chain, file);
  } catch (e) {
    if (was === undefined) rmSync(file, { force: true });
    else writeFileSync(file, was);
    // A folder made for the file goes with it.
    if (!hadFolder && existsSync(dirname(file))) rmSync(dirname(file), { recursive: true });
    profilesChanged();
    throw new PbError('E_INPUT', `not changed: ${(e as Error).message}`, {
      possibleCause: (e as PbError).possibleCause,
      candidates: (e as PbError).candidates,
    });
  }
  return toPosix(relative(p.cwd, file));
}

/**
 * Write a definition in a profile, or that it is off there. `keep`: only the parts given change, over
 * the profile's own definition when it has one, else over the one above it. `imports`: what the code
 * among its parts needs, for a new file.
 */
export function writeDefinition(
  p: DefinitionPlace,
  parts: Record<string, unknown> | 'off',
  o: { keep?: boolean; codeFrom?: string } = {},
): string {
  const own = ownDefinition(p);
  const next =
    parts === 'off' || !o.keep ? parts : { ...(own && !own.off ? own.parts : { above: true }), ...parts };
  const wrong = definitionProblem(p.kind, p.key, next);
  if (wrong) throw new PbError('E_INPUT', wrong);
  const dir = needProfile(p.cwd, p.profile);
  let file = own?.path;
  for (let n = 1; !file; n++) {
    const at = join(dir, `${slug(saidOf(p.kind))}s`, `${slug(p.key)}${n > 1 ? `-${n}` : ''}.ts`);
    // Two names may come to one file name; each has its own.
    if (!existsSync(at)) file = at;
  }
  const imports = o.codeFrom && holdsCode(next) && !own ? { imports: importsOf(o.codeFrom, file) } : {};
  return tryWith(p, file, () =>
    writeDefinitionFile(
      file!,
      { kind: saidOf(p.kind), name: own?.key ?? p.key, parts: next, ...imports },
      toPosix(relative(p.cwd, file!)),
    ),
  );
}

/** Take back what a profile gives under a name, so the one from above is in force again. */
export function removeDefinition(p: DefinitionPlace): string {
  const own = ownDefinition(p);
  if (!own) throw new PbError('E_NOT_FOUND', `nothing given for ${p.key} in ${p.profile} to take back`);
  const folder = dirname(own.path);
  const file = tryWith(p, own.path, () => rmSync(own.path));
  // A folder with nothing left in it is no use to anyone; the profile's own stays.
  if (folder !== profileDir(p.cwd, p.profile) && !readdirSync(folder).length) rmdirSync(folder);
  return file;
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
  if (held) return held.parts && { parts: held.parts, from: held.profile, file: held.own.path };
  const parts = kind.shipped?.(key);
  return parts && { parts, from: 'PlayBlocks' };
}

/** What a copy says of where it was copied from. */
export const copiedFrom = (from: string): Record<string, unknown> => ({
  from,
  version: catalogVersion(),
  at: new Date().toISOString(),
});
