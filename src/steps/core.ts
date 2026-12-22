// The grammar a project's steps are read with: the shipped definitions of the backbone, the element
// types the project has (the catalog, its profiles and its own types, from src/element-types), and the
// project's own kinds, templates and words in `grammar.json` at the project's root, then the same
// file in each profile of the chain in force (one profile and inheritance system for every word):
// profiles/default/grammar.json, then profiles/Pega/grammar.json, then
// profiles/Pega/Claims/grammar.json, each on top of the one before. A profile may add words, or take
// out and give again a word that is not fixed, exactly as the project file may; the whole chain goes
// through the proof, so a profile can never make a line read two ways. What words mean (`meanings`)
// loads into the lexicon, scoped to the profile that gives it. A set that does not pass is not used,
// and the error says which file. Built once for each set, and again when the set changes.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Compiled,
  DEFINITIONS,
  type Definitions,
  type Engine,
  engineFor,
  type ProjectDefinitions,
  readProject,
  typeWord,
  type WordDef,
  withProject,
  wordsTagged,
} from '../backbone/index.ts';
import { dataFile } from '../data/index.ts';
import { activeBranch, getCategory, TYPE_PARTS, typeNames, typeTags } from '../element-types/index.ts';
import {
  DURATION_UNITS,
  defineMeaning,
  isWholeValue,
  resetDefinitionsFrom,
  valueTypeDef,
  valueTypeNames,
  valueTypeTags,
} from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { carriedType } from '../template/index.ts';
import { meansNothing } from './meaning.ts';
import { passOverIt } from './outcome.ts';
import { packsNow } from './packs.ts';
import { currentSettings } from '../settings/index.ts';

/** The project's own definitions, read from `grammar.json` at the project's root. */
export const GRAMMAR_FILE = 'grammar.json';

let given: ProjectDefinitions | undefined;
const fromFiles = new Map<string, { mtime: number; defs: ProjectDefinitions }>();
const built = new Map<string, Engine>();

/** Use these project definitions (a test, or a tool) in place of the project's file. */
export function useGrammar(defs: ProjectDefinitions | undefined): void {
  given = defs;
}

/** A definitions file, read again only when it changed. */
function readDefs(file: string): ProjectDefinitions | undefined {
  if (!existsSync(file)) return undefined;
  const mtime = statSync(file).mtimeMs;
  const had = fromFiles.get(file);
  if (had?.mtime === mtime) return had.defs;
  let defs: ProjectDefinitions;
  try {
    defs = readProject(file);
  } catch (e) {
    throw new PbError('E_CONFIG', (e as Error).message);
  }
  fromFiles.set(file, { mtime, defs });
  return defs;
}

function projectFile(cwd: string): ProjectDefinitions | undefined {
  return readDefs(join(cwd, GRAMMAR_FILE));
}

/** The profiles in force, outermost first: the project's default profile, then the setting's chain. */
export function profileChain(): string[] {
  let p: string[] = [];
  try {
    p = String(currentSettings().profile ?? '')
      .split(/[\\/]/)
      .filter(Boolean);
  } catch {}
  return [...new Set(['default', ...p.map((_, i) => p.slice(0, i + 1).join('/'))])];
}

/**
 * The profiles in force for definitions: the built-in profile tree's branch, the platform profiles
 * switched on, then the project's profile and its parents (`Pega/Claims`), then the own profile of
 * each block around this point that gives words a meaning.
 */
export function profilesInForce(): string[] {
  let p: string[] = [];
  let blocks = readingWith;
  try {
    // Asked at each comparison, so the settings are joined once for both.
    const now = currentSettings();
    p = String(now.profile ?? '')
      .split(/[\\/]/)
      .filter(Boolean);
    blocks ??= now.grammar as ProjectDefinitions[] | undefined;
  } catch {}
  return [
    ...activeBranch(),
    ...packsNow(),
    ...p.map((_, i) => p.slice(0, i + 1).join('/')),
    ...(blocks ?? []).flatMap((b) => (b.meanings ? [blockProfile(b)] : [])),
  ];
}

const blockProfiles = new Map<string, string>();
/** The name a block's own profile, which has none, goes by where meanings are kept: one for all that say the same. */
function blockProfile(b: ProjectDefinitions): string {
  const says = JSON.stringify(b.meanings);
  let name = blockProfiles.get(says);
  if (!name) blockProfiles.set(says, (name = `the own profile of a block ${blockProfiles.size + 1}`));
  return name;
}

/** The grammar file of one profile. */
export function profileGrammarFile(cwd: string, profile: string): string {
  return join(cwd, 'profiles', ...profile.split('/'), GRAMMAR_FILE);
}

/** Every profile folder of the project that has a grammar file, by its name (nested: Pega/Claims). */
function profileGrammarFiles(cwd: string): { name: string; file: string }[] {
  const out: { name: string; file: string }[] = [];
  const walk = (dir: string, at: string[]) => {
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const n of names) {
      const full = join(dir, n);
      try {
        if (!statSync(full).isDirectory() || n.startsWith('.')) continue;
      } catch {
        continue;
      }
      const name = [...at, n].join('/');
      if (existsSync(join(full, GRAMMAR_FILE))) out.push({ name, file: join(full, GRAMMAR_FILE) });
      if (at.length < 6) walk(full, [...at, n]);
    }
  };
  walk(join(cwd, 'profiles'), []);
  return out;
}

const meaningsFrom = new Map<string, string>();
/**
 * Load what words mean from the project's grammar file (for every profile), each profile's and each
 * block's own (for that profile): the lexicon picks the innermost one in force where a word is used.
 * A file read again replaces what it gave before.
 */
function loadMeanings(cwd: string, blocks: ProjectDefinitions[]): void {
  const load = (from: string, defs: ProjectDefinitions | undefined, profile: string): void => {
    const stamp = JSON.stringify(defs?.meanings ?? {});
    if (meaningsFrom.get(from) === stamp) return;
    resetDefinitionsFrom(from);
    meaningsFrom.delete(from);
    try {
      for (const [key, data] of Object.entries(defs?.meanings ?? {}))
        defineMeaning(key, data, { ...(profile ? { profile } : {}), from });
    } catch (e) {
      // A file never half-loads: what it gave is taken out again.
      resetDefinitionsFrom(from);
      throw e;
    }
    meaningsFrom.set(from, stamp);
  };
  const files = [
    { name: '', file: join(cwd, GRAMMAR_FILE) },
    // The project's default profile is in force everywhere, so its meanings are the project's own.
    ...profileGrammarFiles(cwd).map((f) => (f.name === 'default' ? { ...f, name: '' } : f)),
  ];
  for (const { name, file } of files) {
    const from = file
      .slice(cwd.length + 1)
      .split('\\')
      .join('/');
    load(from, given && !name ? given : readDefs(file), name);
  }
  for (const b of blocks) if (b.meanings) load(blockProfile(b), b, blockProfile(b));
}

/** The names of the project's pattern library (data/patterns), each a value type of a Match. */
function patternNames(cwd: string): string[] {
  for (const f of ['patterns.yaml', 'patterns.yml', 'patterns.json']) {
    let v: unknown;
    try {
      v = dataFile(f, cwd);
    } catch {
      continue;
    }
    if (v && typeof v === 'object' && !Array.isArray(v))
      return Object.keys(v).filter((k) => /^[a-z][\w-]*$/.test(k));
  }
  return [];
}

/**
 * How each comparison and relation word is written, from the grammar's own forms: a claim verb by
 * its forms (`containing`, `contains`, `contain`), a relation and an order word with `is` (`near`,
 * `is near`, `are near`).
 */
/** The forms of a comparison or relation word (as a filter, and as a claim about one or several), or of a type. */
interface WordForms {
  filter: string;
  one: string;
  many: string;
}

export function wordFormsOf(c: Compiled): Map<string, WordForms> {
  const out = new Map<string, WordForms>();
  const by = new Map<string, Record<string, string>>();
  for (const f of c.forms)
    if (!f.alias && ['claimverb', 'relation', 'order', 'type'].includes(f.kind)) {
      const k = `${f.kind}\u0000${f.key}`;
      by.set(k, { ...(by.get(k) ?? {}), [f.role]: f.text });
    }
  for (const [k, r] of by) {
    const [kind, key] = k.split('\u0000');
    if (kind === 'claimverb') out.set(key, { filter: r.ing ?? key, one: r.one ?? key, many: r.many ?? key });
    else if (kind === 'type') out.set(key, { filter: key, one: r.one ?? key, many: r.many ?? key });
    else if (r.word) out.set(key, { filter: r.word, one: `is ${r.word}`, many: `are ${r.word}` });
  }
  return out;
}

/** Words a check reads with in place of the settings in force (the spec check walks a file's blocks). */
let readingWith: ProjectDefinitions[] | undefined;

/** Run fn reading steps with these block grammar layers (outermost first), as the blocks around a step give them. */
export function withBlockGrammar<T>(layers: ProjectDefinitions[], fn: () => T): T {
  const was = readingWith;
  readingWith = layers;
  try {
    return fn();
  } finally {
    readingWith = was;
  }
}

/** The words the blocks around this point change: each block's unnamed profile's grammar, outermost first. */
function blockGrammar(): ProjectDefinitions[] {
  if (readingWith) return readingWith;
  try {
    return (currentSettings().grammar ?? []) as ProjectDefinitions[];
  } catch {
    return [];
  }
}

/** The engine every step of this project is read with. */
// `it` and `them` pass over a value whose value type the grammar in force tags `metadata` (a key).
const metadataOf = new WeakMap<Engine, Set<string>>();
passOverIt((v) => {
  const t = carriedType(v);
  if (!t) return false;
  const e = stepEngine();
  let tagged = metadataOf.get(e);
  if (!tagged) metadataOf.set(e, (tagged = new Set(wordsTagged(e.defs, 'metadata'))));
  return tagged.has(t);
});

/**
 * The shipped definitions with what each type carries in force: an element type's tags are its
 * definition's in the catalog (a project's or a profile's own over the shipped one), a value type's
 * those of its definition in the lexicon. A type no definition gives (a step, a clip, the text of a
 * thing) keeps the tags its word says. The word's first tag, its group, stays.
 */
function shippedInForce(chain: string[]): { defs: Definitions; stamp: string } {
  const stamp: string[] = [];
  const words = DEFINITIONS.words.map((w) => {
    const known =
      w.kind === 'type' ? !!getCategory(w.key) : w.kind === 'valuetype' && !!valueTypeDef(w.key, chain);
    if (!known) return w;
    const carried = w.kind === 'type' ? typeTags(w.key) : valueTypeTags(w.key, chain);
    const tags = [...new Set([...(w.kind === 'type' ? (w.tags ?? []).slice(0, 1) : []), ...carried])];
    stamp.push(`${w.key}:${tags.join(',')}`);
    return { ...w, tags };
  });
  return { defs: { ...DEFINITIONS, words }, stamp: stamp.join(';') };
}

let typesOf: string | undefined;
/** The project whose own types this process has read (its selector files): what they say is known here. */
export function typesReadOf(root: string): void {
  typesOf = root;
}

/** The value types a written value is wholly a value of: the lexicon's own readings. */
function valueTypesOf(written: string): string[] {
  return valueTypeNames().filter((n) => !valueTypeDef(n)?.of && isWholeValue(written, n));
}

export function stepEngine(
  cwd: string = process.cwd(),
  chain: string[] = profileChain(),
  blocks: ProjectDefinitions[] = blockGrammar(),
): Engine {
  const project = given ?? projectFile(cwd) ?? {};
  const shippedNow = shippedInForce(chain);
  const shipped = new Set(
    DEFINITIONS.words
      .filter((w) => w.kind === 'type')
      .flatMap((w) => [w.key, ...Object.values(w.forms ?? {})].map((x) => x.toLowerCase())),
  );
  for (const w of DEFINITIONS.words) for (const a of w.aliases ?? []) shipped.add(a.text.toLowerCase());
  const own = new Set((project.words ?? []).map((w) => w.key.toLowerCase()));
  // The project's element types (its profiles and its own) are words of the grammar made as the
  // shipped ones are: each with its plural and its other names.
  const projectTypes = typeNames('in force').filter(
    (t) => !shipped.has(t.name.toLowerCase()) && !own.has(t.name.toLowerCase()),
  );
  const types: WordDef[] = projectTypes.map((t) => typeWord({ ...t, tags: undefined }));
  // What each of them carries: its definition's tags in force (a value type's, the lexicon's).
  const carried = new Map<string, string[]>(projectTypes.map((t) => [t.name, t.tags ?? []]));
  // The pattern library's names are value types: `every caseId Match in "{{email}}"`.
  const words = new Set(DEFINITIONS.words.map((w) => w.key));
  for (const k of patternNames(cwd))
    if (!words.has(k) && !own.has(k)) {
      types.push({ key: k, kind: 'valuetype' });
      // What a pattern finds is text, whatever it stands for: its kind is known when it is read.
      carried.set(k, ['view']);
    }
  // So are the project's own value types (valuetypes.selectors.yaml) and those of the profiles in
  // force (profiles/<name>/valuetypes.selectors.yaml): a value type is a word.
  // Only those defined in a file (shipped value types are words already, some as forms of others).
  const spelled = new Set(
    DEFINITIONS.words.flatMap((w) => [
      w.key,
      ...Object.values(w.forms ?? {}),
      ...(w.aliases ?? []).map((a) => a.text),
    ]),
  );
  for (const k of valueTypeNames())
    if (!spelled.has(k) && !own.has(k) && !types.some((t) => t.key === k) && valueTypeDef(k, chain)?.from) {
      types.push({ key: k, kind: 'valuetype' });
      carried.set(k, valueTypeTags(k, chain));
    }
  loadMeanings(cwd, blocks);
  // Each profile of the chain in force, on top of the project's file (outermost first).
  const layers = given
    ? []
    : chain
        .map((name) => ({ name, defs: readDefs(profileGrammarFile(cwd, name)) }))
        .filter((l): l is { name: string; defs: ProjectDefinitions } => !!l.defs);
  // What the fallback for a name no definition has carries.
  const openTags = typeTags('custom *');
  const key = JSON.stringify([[...carried], shippedNow.stamp, openTags, project, layers, blocks, cwd]);
  let e = built.get(key);
  if (!e) {
    let merged = withProject(shippedNow.defs, { ...project, words: [...(project.words ?? []), ...types] });
    if (merged.problems.length)
      throw new PbError('E_CONFIG', `the project's grammar does not load: ${merged.problems[0].message}`, {
        possibleCause: `this may be because ${GRAMMAR_FILE} changes a word it may not (npx playblocks grammar.prove --definitions ${GRAMMAR_FILE} says all)`,
        candidates: merged.problems.slice(1, 6).map((p) => p.message),
      });
    for (const l of layers) {
      merged = withProject(merged.defs, l.defs);
      if (merged.problems.length)
        throw new PbError(
          'E_CONFIG',
          `the profile ${l.name}'s grammar does not load: ${merged.problems[0].message}`,
          {
            possibleCause: `this may be because profiles/${l.name}/${GRAMMAR_FILE} changes a word it may not, or one a profile above it already gives`,
            candidates: merged.problems.slice(1, 6).map((p) => p.message),
          },
        );
    }
    // A block's unnamed profile that changes words is a layer like any profile's, proved the same way.
    for (const [k, b] of blocks.entries()) {
      merged = withProject(merged.defs, b);
      if (merged.problems.length)
        throw new PbError(
          'E_CONFIG',
          `a block's own profile's grammar does not load: ${merged.problems[0].message}`,
          {
            possibleCause: `this may be because the grammar of the profile on a block (layer ${k + 1} from the outside) changes a word it may not, or one already given above it`,
            candidates: merged.problems.slice(1, 6).map((p) => p.message),
          },
        );
    }
    const base = engineFor(merged.defs);
    if (base.problems.length)
      throw new PbError(
        'E_CONFIG',
        `the project's grammar does not pass the proof: ${base.problems[0].message}`,
        {
          possibleCause: `this may be because a word or template in ${GRAMMAR_FILE}${layers.length ? ` or in the grammar of the profiles ${layers.map((l) => l.name).join(', ')}` : ''}${blocks.length ? " or in a block's own profile" : ''} or a type of the project clashes with another (npx playblocks grammar.prove --definitions ${GRAMMAR_FILE} says all)`,
          candidates: base.problems.slice(1, 6).map((p) => p.message),
        },
      );
    // A name no definition has is a type of its own (the fallback `Custom *`). The tables are shared
    // by grammars that read alike; the definitions, with the tags in force, are this grammar's own.
    const defs = {
      ...merged.defs,
      words: merged.defs.words.map((w) => {
        const more = carried.get(w.key);
        return more?.length ? { ...w, tags: [...new Set([...(w.tags ?? []), ...more])] } : w;
      }),
    };
    e = {
      ...base,
      defs,
      openNames: true,
      openTags,
      valueTypesOf,
      meansNothing: (word) => meansNothing(word, { defs, cwd, types: typesOf === cwd }),
    };
    built.set(key, e);
  }
  return e;
}

/**
 * The grammar's own definition of the verb an action was read from (the plan keeps the word's key):
 * the tag it needs, the state it ends in, what its step gives back.
 */
export function verbRead(word: string | undefined, cwd: string = process.cwd()): WordDef | undefined {
  return word ? stepEngine(cwd).defs.words.find((w) => w.kind === 'verb' && w.key === word) : undefined;
}

/**
 * The save options that say where a saved value goes (`to the test`), as the grammar in force
 * writes them, in the order it defines them: the places a `save` may name.
 */
export function savePlaces(cwd: string = process.cwd()): string[] {
  return stepEngine(cwd)
    .defs.words.filter((w) => w.kind === 'saveoption' && w.tags?.includes('where'))
    .map((w) => w.key);
}

/**
 * The grammar's units of time, each as it is written after a number other than one and with its
 * length in milliseconds (the duration's units), shortest first.
 */
export function timeUnits(cwd: string = process.cwd()): { unit: string; many: string; ms: number }[] {
  const engine = stepEngine(cwd);
  const many = new Map(
    engine.compiled.forms
      .filter((f) => f.kind === 'unit' && f.role === 'many' && !f.alias)
      .map((f) => [f.key, f.text]),
  );
  return engine.defs.words
    .filter((w) => w.kind === 'unit' && DURATION_UNITS[w.key] !== undefined)
    .map((w) => ({ unit: w.key, many: many.get(w.key) ?? w.key, ms: DURATION_UNITS[w.key] }))
    .sort((a, b) => a.ms - b.ms);
}

/** The grammar in force for a chain of profiles: the shipped definitions, the project's and each profile's words, merged and proved. */
export function stepDefinitions(cwd: string = process.cwd(), chain: string[] = profileChain()): Definitions {
  return stepEngine(cwd, chain).defs;
}

/**
 * An element type's parts with their choices in force: a part whose choices are the grammar's words
 * carrying a tag (`words`) has those words as its `values`, in the order the grammar defines them,
 * a project's own word with the tag included. The editor, the kind's parts and the loader read these.
 */
export function typePartsHere(cwd?: string, chain?: string[]): typeof TYPE_PARTS {
  const defs = stepDefinitions(cwd, chain);
  return TYPE_PARTS.map((p) => (p.words ? { ...p, values: wordsTagged(defs, p.words) } : p));
}

/** Does a word of the grammar in force carry a tag (a word's group is its first tag)? */
export function carriesTag(kind: string, key: string, tag: string): boolean {
  return stepDefinitions().words.some((w) => w.kind === kind && w.key === key && !!w.tags?.includes(tag));
}
