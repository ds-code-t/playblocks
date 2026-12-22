// The grammar a project's steps are read with: the shipped definitions of the backbone, the element
// types the project has (the catalog, its profiles and its own types, from src/element-types), and the
// words, templates, word kinds and tags the profiles of the chain in force define, each profile on top
// of the one before (one profile and inheritance system for every word). A profile may add words, or
// switch off and give again a word that is not fixed; the whole chain goes through the proof, so a
// profile can never make a line read two ways. What a word means is a part of its definition, and
// loads into the lexicon for the profile that gives it. A set that does not pass is not used, and the
// error says which file. Built once for each set, and again when the set changes.
import { isAbsolute, join } from 'node:path';
import {
  type Compiled,
  DEFINITIONS,
  type Definitions,
  type Engine,
  engineFor,
  kindsOf,
  memberWords,
  type ProjectDefinitions,
  onProjectGrammar,
  typeWord,
  type WordDef,
  withProject,
  wordsTagged,
} from '../backbone/index.ts';
import {
  activeBranch,
  getCategory,
  TYPE_PARTS,
  typeMembers,
  typeNames,
  typeTags,
} from '../element-types/index.ts';
import {
  DURATION_UNITS,
  defineMeaning,
  resetDefinitionsFrom,
  valueMembers,
  valueTypeDef,
  valueTypeNames,
  valueTypeTags,
  writtenAs,
} from '../lexicon/index.ts';
import { kinds, PbError } from '../registry/index.ts';
import { carriedType } from '../template/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { importCode, isCodeUnread, withCode } from './definitioncode.ts';
// The kinds are made before a profile's definitions are read: a definition names its kind.
import './kinds.ts';
import { meansNothing } from './meaning.ts';
import { passOverIt } from './outcome.ts';
import {
  chainTo,
  type DefinitionLayer,
  type HeldDefinition,
  layersOf,
  needProfile,
  ROOT_PROFILE,
} from './profilefiles.ts';
import { MEANING_OF } from './wordkinds.ts';
import { currentSettings } from '../settings/index.ts';

let given: ProjectDefinitions | undefined;
const built = new Map<string, Engine>();

/** Use these project definitions (a test, or a tool) in place of the project's profiles. */
export function useGrammar(defs: ProjectDefinitions | undefined): void {
  given = defs;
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
 * The profiles in force for definitions: the built-in profile tree's branch, then the project's profile
 * and its parents (`Pega/Claims`), then the own profile of each block around this point that gives words
 * a meaning.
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

const sameKey = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** What the words of one profile mean, as each says itself; undefined when none does. */
function meaningsOf({ held }: DefinitionLayer): ProjectDefinitions['meanings'] {
  const says = held.filter((h) => MEANING_OF[h.kind] && h.own.parts.meaning !== undefined);
  return says.length
    ? Object.fromEntries(
        says.map((h) => [
          `${MEANING_OF[h.kind]}:${h.key}`,
          withCode(h, 'meaning') as Record<string, unknown> | Record<string, unknown>[],
        ]),
      )
    : undefined;
}

/**
 * What one profile's definitions say as a layer of the grammar, over the grammar of the profiles above
 * it. A definition under a name that is taken there takes its place; one that only says what a word
 * means leaves the word as it is.
 */
function grammarOf({ held }: DefinitionLayer, above: Definitions): ProjectDefinitions {
  const words: WordDef[] = [];
  const templates: Definitions['templates'] = [];
  const wordKinds: Definitions['kinds'] = [];
  const remove: string[] = [];
  const within: Record<string, string | string[]> = {};
  const tags: NonNullable<ProjectDefinitions['tags']> = {};
  const tagged: Record<string, string[]> = {};
  const isWord = new Set([
    ...above.kinds.map((k) => k.id),
    ...held.filter((h) => h.kind === 'word kind').map((h) => h.key),
  ]);
  const refuse = (h: HeldDefinition, why: string): never => {
    throw new PbError('E_CONFIG', `${h.own.file}: ${why}`);
  };
  for (const h of held) {
    const { key, parts } = h;
    if (h.kind === 'template' || h.kind === 'word kind') {
      const there = (h.kind === 'template' ? above.templates : above.kinds).some((x) => x.id === key);
      if (there) remove.push(key);
      else if (!parts) refuse(h, `there is no ${h.kind} "${key}" above it to switch off`);
      if (!parts) continue;
      const { within: narrower, ...def } = parts;
      if (h.kind === 'word kind') wordKinds.push({ id: key, ...def } as never);
      else templates.push({ id: key, ...def } as never);
      if (narrower !== undefined) within[String(def.makes)] = narrower as string;
    } else if (h.kind === 'tag' && parts) {
      const { words: carry, ...tag } = parts;
      tags[key] = tag;
      for (const w of (carry ?? []) as string[]) (tagged[w] ??= []).push(key);
    } else if (isWord.has(h.kind)) {
      const was = above.words.find((w) => w.kind === h.kind && sameKey(w.key, key));
      if (!parts) {
        if (was) remove.push(was.key);
        // An element type or a value type may be no word of the grammar: its own file gives it.
        else if (!['type', 'valuetype'].includes(h.kind))
          refuse(h, `there is no ${kindSaid(h.kind)} "${key}" above it to switch off`);
        continue;
      }
      const { meaning: _what, ...def } = parts;
      const { above: over, while: _w, copied: _c, meaning: _m, ...own } = h.own.parts;
      if (over !== undefined && !Object.keys(own).length) continue;
      if (above.words.some((w) => w.key === key)) remove.push(key);
      words.push({ key, kind: h.kind, ...def });
    }
  }
  return {
    ...(words.length ? { words } : {}),
    ...(templates.length ? { templates } : {}),
    ...(wordKinds.length ? { kinds: wordKinds } : {}),
    ...(remove.length ? { remove } : {}),
    ...(Object.keys(within).length ? { within } : {}),
    ...(Object.keys(tags).length ? { tags } : {}),
    ...(Object.keys(tagged).length ? { tagged } : {}),
  };
}

const kindSaid = (id: string): string => kinds().find((k) => k.id === id)?.said ?? id;

/** The definitions of a grammar layer that something is wrong with, by the names a problem gives. */
const filesOf = (l: DefinitionLayer, subjects: readonly string[]): string[] => [
  ...new Set(l.held.filter((h) => subjects.some((s) => sameKey(s, h.key))).map((h) => h.own.file)),
];

/** What a command reads a project's grammar with: the chain of the profile named or in force, and one definition to try on top. */
async function asked(cwd: string, whose: { profile?: string; try?: string }) {
  if (whose.profile) needProfile(cwd, whose.profile);
  const { loadSelectorFiles } = await import('./session.ts');
  await loadSelectorFiles(cwd);
  const path = whose.try && (isAbsolute(whose.try) ? whose.try : join(cwd, whose.try));
  return {
    chain: whose.profile ? chainTo(cwd, whose.profile) : profileChain(),
    tried: path ? triedDefinition(path, whose.try!) : undefined,
  };
}

// The backbone's commands read a project's own definitions through this (the one in force, `--profile`, `--try`).
onProjectGrammar({
  async layers(cwd, whose) {
    const { chain, tried } = await asked(cwd, whose);
    const out: ProjectDefinitions[] = [];
    let defs = DEFINITIONS;
    const add = (layer: ProjectDefinitions) => {
      out.push(layer);
      defs = withProject(defs, layer).defs;
    };
    const types = projectTypeWords(new Set(), chain);
    const called = DEFINITIONS.words.flatMap((w) => {
      const more = w.kind === 'type' && !w.fixed ? otherNames(new Set()).get(w.key) : undefined;
      return more ? [{ ...w, aliases: [...(w.aliases ?? []), ...more] }] : [];
    });
    if (types.length || called.length)
      add({
        remove: called.map((w) => w.key),
        words: [...called, ...types.map(({ carries: _c, ...w }) => w)],
      });
    for (const l of layersOf(cwd, chain, tried)) add(grammarOf(l, defs));
    return out;
  },
  async engine(cwd, whose) {
    const { chain, tried } = await asked(cwd, whose);
    if (!tried) return stepEngine(cwd, chain, []);
    const top = layersOf(cwd, chain, tried).at(-1)!;
    const layer = { ...grammarOf(top, stepEngine(cwd, chain, []).defs), meanings: meaningsOf(top) };
    return stepEngine(cwd, chain, [layer]);
  },
});

function triedDefinition(path: string, file: string) {
  let said: ReturnType<typeof readDefinitionFile>;
  try {
    said = readDefinitionFile(path, file);
  } catch (e) {
    if (e instanceof PbError) throw e;
    throw new PbError('E_NOT_FOUND', `no file ${file}`);
  }
  if (!said) throw new PbError('E_INPUT', `${file} holds no definition`);
  const { name, ...rest } = said;
  return { ...rest, key: name, file, path };
}

/** What each source of meanings gave last: a definition's file, a block's own profile. */
const meaningsFrom = new Map<string, { cwd?: string; says: string }>();
/**
 * Load what the words of the layers and of each block's own profile mean (for that profile): the
 * lexicon picks the innermost one in force where a word is used. A profile read again replaces what it
 * gave before, and one that says nothing any more gives nothing.
 */
function loadMeanings(
  cwd: string,
  layers: { name: string; defs: ProjectDefinitions }[],
  blocks: ProjectDefinitions[],
): void {
  const load = (from: string, defs: ProjectDefinitions, profile: string, at?: string): void => {
    const says = `${profile}${JSON.stringify(defs.meanings, (_k, v) => (typeof v === 'function' ? `${v.name}${v}` : v))}`;
    if (meaningsFrom.get(from)?.says === says) return;
    resetDefinitionsFrom(from);
    meaningsFrom.delete(from);
    try {
      for (const [key, data] of Object.entries(defs.meanings ?? {}))
        for (const one of Array.isArray(data) ? data : [data])
          defineMeaning(key, one, { ...(profile ? { profile } : {}), from });
    } catch (e) {
      // A layer never half-loads: what it gave is taken out again.
      resetDefinitionsFrom(from);
      throw e;
    }
    meaningsFrom.set(from, { ...(at ? { cwd: at } : {}), says });
  };
  // The project's default profile is in force everywhere, so its meanings are the project's own.
  const fromOf = (name: string) => (name === ROOT_PROFILE ? 'the project' : `the profile ${name}`);
  const silent = new Set(layers.filter((l) => !l.defs.meanings).map((l) => fromOf(l.name)));
  for (const [from, had] of meaningsFrom)
    if (had.cwd && (had.cwd !== cwd || silent.has(from))) {
      resetDefinitionsFrom(from);
      meaningsFrom.delete(from);
    }
  for (const { name, defs } of layers)
    if (defs.meanings) load(fromOf(name), defs, name === ROOT_PROFILE ? '' : name, cwd);
  for (const b of blocks) if (b.meanings) load(blockProfile(b), b, blockProfile(b));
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
 * thing) keeps the tags its word says. The word's first tag, its group, stays. The other names a
 * project's or a profile's own type of that name goes by (its Row called Line too) are names of the word.
 */
function shippedInForce(chain: string[], own: Set<string>): { defs: Definitions; stamp: string } {
  const stamp: string[] = [];
  const called = otherNames(own);
  const words = DEFINITIONS.words.map((w) => {
    const known =
      w.kind === 'type' ? !!getCategory(w.key) : w.kind === 'valuetype' && !!valueTypeDef(w.key, chain);
    if (!known) return w;
    const carried = w.kind === 'type' ? typeTags(w.key) : valueTypeTags(w.key, chain);
    const tags = [...new Set([...(w.kind === 'type' ? (w.tags ?? []).slice(0, 1) : []), ...carried])];
    const has = kindsOf(w.kind === 'type' ? typeMembers(w.key) : (valueTypeDef(w.key, chain)?.members ?? {}));
    const more = w.kind === 'type' ? called.get(w.key) : undefined;
    const said = more?.map((a) => a.text).join(',') ?? '';
    stamp.push(`${w.key}:${tags.join(',')}:${said}:${JSON.stringify(has)}`);
    return {
      ...w,
      tags,
      ...(more ? { aliases: [...(w.aliases ?? []), ...more] } : {}),
      ...(has ? { has } : {}),
    };
  });
  const members = membersInForce(chain);
  stamp.push(JSON.stringify(members));
  return { defs: { ...DEFINITIONS, words, members }, stamp: stamp.join(';') };
}

/** Every member of the element types and the value types in force, as words. */
const membersInForce = (chain: string[]): WordDef[] =>
  memberWords([
    ...typeNames('in force'),
    ...valueTypeNames().flatMap((name) => {
      const members = valueTypeDef(name, chain)?.members;
      return members ? [{ name: `the value type ${name}`, members, value: true as const }] : [];
    }),
  ]);

let typesOf: string | undefined;
/** The project whose own types this process has read (its selector files): what they say is known here. */
export function typesReadOf(root: string): void {
  typesOf = root;
}

/** Every name a word of PlayBlocks' own has: a type's by its key and its forms, and any word's other names. */
const SHIPPED_NAMES = new Set(
  DEFINITIONS.words
    .flatMap((w) => [
      ...(w.kind === 'type' ? [w.key, ...Object.values(w.forms ?? {})] : []),
      ...(w.aliases ?? []).map((a) => a.text),
    ])
    .map((x) => x.toLowerCase()),
);

/** The other names in force of each type PlayBlocks ships, beside those it ships with, by the type's word. */
function otherNames(own: Set<string>): Map<string, NonNullable<WordDef['aliases']>> {
  const out = new Map<string, NonNullable<WordDef['aliases']>>();
  for (const t of typeNames('in force')) {
    const also = (t.also ?? []).filter(
      (a) => !SHIPPED_NAMES.has(a.toLowerCase()) && !own.has(a.toLowerCase()),
    );
    if (also.length && SHIPPED_NAMES.has(t.name.toLowerCase()))
      out.set(t.name, typeWord({ name: t.name, also }).aliases!);
  }
  return out;
}

/**
 * The project's element types (its profiles' and its own) and value types as words of the grammar, made
 * as the shipped ones are: each with its plural and its other names. `own`: names the project's words
 * have themselves.
 */
function projectTypeWords(own: Set<string>, chain: string[] = []): (WordDef & { carries?: string[] })[] {
  const out: (WordDef & { carries?: string[] })[] = typeNames('in force')
    .filter((t) => !SHIPPED_NAMES.has(t.name.toLowerCase()) && !own.has(t.name.toLowerCase()))
    .map((t) => ({ ...typeWord({ ...t, tags: undefined }), carries: t.tags ?? [] }));
  // The project's own value types (valuetypes.selectors.yaml) and those of the profiles in
  // force (profiles/<name>/valuetypes.selectors.yaml) are words too.
  // Only those defined in a file (shipped value types are words already, some as forms of others).
  const spelled = new Set(
    DEFINITIONS.words.flatMap((w) => [
      w.key,
      ...Object.values(w.forms ?? {}),
      ...(w.aliases ?? []).map((a) => a.text),
    ]),
  );
  for (const k of valueTypeNames())
    if (!spelled.has(k) && !own.has(k) && !out.some((t) => t.key === k) && valueTypeDef(k, chain)?.from)
      out.push({
        key: k,
        kind: 'valuetype',
        carries: valueTypeTags(k, chain),
        has: kindsOf(valueMembers(k, chain)),
      });
  return out;
}

export function stepEngine(
  cwd: string = process.cwd(),
  chain: string[] = profileChain(),
  blocks: ProjectDefinitions[] = blockGrammar(),
): Engine {
  // The profiles of the chain in force, outermost first.
  const held = given ? [] : layersOf(cwd, chain);
  const own = new Set(
    [
      ...(given?.words ?? []).map((w) => w.key),
      ...held.flatMap((l) => l.held.filter((h) => h.parts && MEANS_A_WORD(h.kind)).map((h) => h.key)),
    ].map((k) => k.toLowerCase()),
  );
  const shippedNow = shippedInForce(chain, own);
  const types = projectTypeWords(own, chain);
  // What each of them carries: its definition's tags in force (a value type's, the lexicon's).
  const carried = new Map<string, string[]>(types.map((t) => [t.key, t.carries ?? []]));
  // What the fallback for a name no definition has carries.
  const openTags = typeTags('custom *');
  const says = held.map((l) => l.held.map((h) => [h.kind, h.key, h.parts, h.own.parts.above]));
  const key = JSON.stringify([[...carried], shippedNow.stamp, openTags, given, says, blocks, cwd]);
  const base = {
    ...shippedNow.defs,
    words: [...shippedNow.defs.words, ...types.map(({ carries: _c, ...w }) => w)],
  };
  loadMeanings(
    cwd,
    given
      ? [{ name: ROOT_PROFILE, defs: given }]
      : held.map((l) => ({ name: l.profile, defs: { meanings: meaningsOf(l) } })),
    blocks,
  );
  let e = built.get(key);
  if (!e) {
    let merged = withProject(base, given ?? {});
    const refuse = (what: string, layer?: DefinitionLayer): never => {
      const [first, ...more] = merged.problems;
      const files = layer ? filesOf(layer, first.subjects) : [];
      throw new PbError(
        'E_CONFIG',
        `${files[0] ? `${files[0]}: ` : ''}${what}'s grammar does not load: ${first.message}`,
        {
          possibleCause: 'this may be because it changes a word it may not, or one already given above it',
          candidates: more.slice(0, 5).map((p) => p.message),
        },
      );
    };
    if (merged.problems.length) refuse('the project');
    for (const l of held) {
      merged = withProject(merged.defs, grammarOf(l, merged.defs));
      if (merged.problems.length)
        refuse(l.profile === ROOT_PROFILE ? 'the project' : `the profile ${l.profile}`, l);
    }
    // A block's unnamed profile that changes words is a layer like any profile's, proved the same way.
    for (const [k, b] of blocks.entries()) {
      merged = withProject(merged.defs, b);
      if (merged.problems.length) refuse(`the own profile of block ${k + 1} from the outside`);
    }
    const proved = engineFor(merged.defs);
    if (proved.problems.length) {
      const [first, ...more] = proved.problems;
      const files = held.flatMap((l) => filesOf(l, first.subjects));
      throw new PbError(
        'E_CONFIG',
        `${files.length ? `${files.join(' and ')}: ` : ''}the project's grammar does not pass the proof: ${first.message}`,
        {
          possibleCause: `this may be because a word or template of the profiles ${chain.join(', ')}${blocks.length ? " or of a block's own profile" : ''} or a type of the project clashes with another (npx playblocks grammar.prove --profile ${chain.at(-1)} says all)`,
          candidates: more.slice(0, 5).map((p) => p.message),
        },
      );
    }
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
      ...proved,
      defs,
      openNames: true,
      openTags,
      openMembers: kindsOf(typeMembers('element')),
      valueTypesOf: writtenAs,
      meansNothing: (word) => meansNothing(word, { defs, cwd, types: typesOf === cwd }),
    };
    built.set(key, e);
  }
  return e;
}

/** A kind whose definitions give the grammar a word of their own (an element type's are in its own file). */
const MEANS_A_WORD = (kind: string): boolean =>
  !['type', 'valuetype', 'template', 'word kind', 'tag'].includes(kind);

/**
 * Import the code of the words a line says, before it is read: a word whose meaning is code, in any of
 * its forms, or the adverb the `comparison` setting names.
 */
export async function meaningsReady(line: string): Promise<void> {
  const cwd = process.cwd();
  const unread = layersOf(cwd, profileChain())
    .flatMap((l) => l.held)
    .filter((h) => h.parts && isCodeUnread(h, 'meaning'));
  if (!unread.length) return;
  const said = line.toLowerCase();
  const { forms } = stepEngine(cwd).compiled;
  const usual = String(currentSettings().comparison ?? '');
  await importCode(
    unread.filter(
      (h) => h.key === usual || forms.some((f) => f.key === h.key && said.includes(f.text.toLowerCase())),
    ),
  );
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
