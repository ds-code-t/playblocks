// The grammar a project's steps are read with: the shipped definitions of the backbone, the element
// types the project has (the catalog, its profiles and its own types, from src/element-types), and the
// words, templates, word kinds and tags the profiles of the chain in force define, each profile on top
// of the one before (one profile and inheritance system for every word). A profile may add words, or
// switch off and give again a word that is not fixed; the whole chain goes through the proof, so a
// profile can never make a line read two ways. What a word means is a part of its definition, and
// loads into the lexicon for the profile that gives it. A set that does not pass is not used, and the
// error says which file. Built once for each set, and again when the set changes.
import { isAbsolute, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  type Compiled,
  type CustomStep,
  customKey,
  customStepsWritten,
  DEFINITIONS,
  type Definitions,
  type Engine,
  engineFor,
  KEPT_GRAMMARS,
  kindsOf,
  memberWords,
  type Problem,
  type ProjectDefinitions,
  onProjectGrammar,
  type TakenOut,
  typeWord,
  type WordDef,
  withProject,
  wordSlots,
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
  meansAnew,
  resetDefinitionsFrom,
  valueMembers,
  valueTypeDef,
  valueTypeNames,
  valueTypeTags,
  withProfiles,
  writtenAs,
} from '../lexicon/index.ts';
import { kinds, LastUsed, later, PbError, withArticle } from '../registry/index.ts';
import { carriedType } from '../template/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { CUSTOM_STEP, customLine, type CustomStepSays, customStepsIn, mayBe } from './customstep.ts';
import { codeUnread, importCode, withCode } from './definitioncode.ts';
// The kinds are made before a profile's definitions are read: a definition names its kind.
import './kinds.ts';
import { meansNothing } from './meaning.ts';
import { passOverIt } from './itvalue.ts';
import {
  chainTo,
  type DefinitionLayer,
  type HeldDefinition,
  innermost,
  layersOf,
  needProfile,
  type RefusedDefinition,
  ROOT_PROFILE,
} from './profilefiles.ts';
import { loadValueTypes } from './valuetypedef.ts';
import { MEANING_OF } from './wordkinds.ts';
import { currentSettings, onBlockBegins, SETTINGS_DEFAULTS } from '../settings/index.ts';

let given: ProjectDefinitions | undefined;
const built = new LastUsed<Engine>(KEPT_GRAMMARS);

/** The files of the definitions a grammar does not load for, each with what it is wrong by, by the error that says so. */
const stoppers = new WeakMap<object, ReadonlyMap<string, PbError>>();
const stoppedBy = (files: readonly string[], e: PbError): PbError => {
  stoppers.set(e, new Map(files.map((f) => [f, e])));
  return e;
};
export const stoppersOf = (e: unknown): ReadonlyMap<string, PbError> =>
  stoppers.get(e as object) ?? new Map();

/** Use these project definitions (a test, or a tool) in place of the project's profiles. */
export function useGrammar(defs: ProjectDefinitions | undefined): void {
  given = defs;
}

/** The definitions used in place of the project's profiles, if any are. */
export const givenGrammar = (): ProjectDefinitions | undefined => given;

/** The named profile a check reads a file's steps with, in place of the one the settings in force name. */
let readingNamed: string | undefined;

/** Run fn reading steps with a named profile's definitions, as a step it is switched on for reads them. */
export function withNamedProfile<T>(name: string, fn: () => T): T {
  const was = readingNamed;
  readingNamed = name;
  try {
    return fn();
  } finally {
    readingNamed = was;
  }
}

/** The levels of the named profile in force, outermost first. */
const namedNow = (): string[] =>
  String(readingNamed ?? currentSettings().profile ?? '')
    .split(/[\\/]/)
    .filter(Boolean);

/** The profiles in force, outermost first: the project's default profile, then the setting's chain. */
export function profileChain(): string[] {
  let p: string[] = [];
  try {
    p = namedNow();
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
    p = namedNow();
    blocks ??= currentSettings().grammar as ProjectDefinitions[] | undefined;
  } catch {}
  return [
    ...activeBranch(),
    ...p.map((_, i) => p.slice(0, i + 1).join('/')),
    ...(blocks ?? []).flatMap((b) => (b.meanings ? [blockProfile(b)] : [])),
  ];
}

/** Read something with a chain of profiles in force: the one in force as it is, another by its names. */
export function readingUnder<T>(chain: readonly string[], f: () => T): T {
  if (chain.join('\u0000') === profileChain().join('\u0000')) return f();
  return withProfiles([...activeBranch(), ...chain.filter((n) => n !== ROOT_PROFILE)], f);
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

/** What the words of a layer mean, and the ones it says anew: nothing a layer further out says counts there. */
interface LayerMeanings {
  meanings: NonNullable<ProjectDefinitions['meanings']>;
  anew: string[];
  /** The file that says each, for a meaning that cannot be made. */
  files: Record<string, string>;
}

/**
 * What the words of one profile mean, as each definition in force there says: its own meaning, or the
 * one of the definition it starts from. One that takes the place of a definition further out takes the
 * place of its meaning too.
 */
function meaningsOf({ held }: DefinitionLayer): LayerMeanings {
  const out: LayerMeanings = { meanings: {}, anew: [], files: {} };
  for (const h of held) {
    const kind = MEANING_OF[h.kind];
    // Worked out over the one above and nothing said of it: what is above is still what it means.
    if (!kind || !h.parts || h.parts.meaning === h.above?.parts?.meaning) continue;
    const key = `${kind}:${h.key}`;
    if (h.above) out.anew.push(key);
    if (h.parts.meaning === undefined) continue;
    out.meanings[key] = withCode(h, 'meaning') as Record<string, unknown> | Record<string, unknown>[];
    out.files[key] = h.own.file;
  }
  return out;
}

/**
 * What a chain of profiles says of the grammar, over PlayBlocks' own (`base`, with the project's types
 * as words): the innermost definition of each name (`held`). One that is PlayBlocks' own again, or that only
 * says what a word means, leaves the word as it is, with all that rests on it. A name is one word: a
 * definition takes the place of one of its own kind, and never of another kind's.
 */
function grammarOf(held: readonly HeldDefinition[], base: Definitions): ProjectDefinitions {
  const words: WordDef[] = [];
  const templates: Definitions['templates'] = [];
  const wordKinds: Definitions['kinds'] = [];
  const remove: TakenOut[] = [];
  const within: Record<string, string | string[]> = {};
  const tags: NonNullable<ProjectDefinitions['tags']> = {};
  const tagged: Record<string, string[]> = {};
  const isWord = new Set([
    ...base.kinds.map((k) => k.id),
    ...held.filter((h) => h.kind === 'word kind').map((h) => h.key),
  ]);
  const given = new Map<WordDef, HeldDefinition>();
  const nothingThere = (h: HeldDefinition): void => {
    if (h.ofNothing && !h.own.parked.length)
      throw stoppedBy(
        [h.own.file],
        new PbError(
          'E_CONFIG',
          `${h.own.file}: there is no ${kindSaid(h.kind)} "${h.key}" above it to switch off`,
        ),
      );
  };
  for (const h of held) {
    const { key, parts } = h;
    if (h.kind === 'template' || h.kind === 'word kind') {
      const was = (h.kind === 'template' ? base.templates : base.kinds).find((x) => x.id === key);
      if (!parts) nothingThere(h);
      const { within: narrower, ...def } = parts ?? {};
      if (parts && was && isDeepStrictEqual({ id: key, ...def }, was)) continue;
      if (was) remove.push({ is: h.kind, name: key });
      if (!parts) continue;
      if (h.kind === 'word kind') wordKinds.push({ id: key, ...def } as never);
      else templates.push({ id: key, ...def } as never);
      if (narrower !== undefined) within[String(def.makes)] = narrower as string;
    } else if (h.kind === 'tag' && parts) {
      const { words: _w, ...tag } = parts;
      // A tag's verbs and the words that carry it are added to those of the ones above, never taken away.
      const verbs: Record<string, string>[] = [];
      for (let at: HeldDefinition | undefined = h; at; at = at.above) {
        verbs.unshift((at.parts?.verbs ?? {}) as Record<string, string>);
        for (const w of (at.parts?.words ?? []) as string[])
          if (!tagged[w]?.includes(key)) (tagged[w] ??= []).push(key);
      }
      const all = Object.assign({}, ...verbs) as Record<string, string>;
      tags[key] = { ...tag, ...(Object.keys(all).length ? { verbs: all } : {}) };
    } else if (isWord.has(h.kind)) {
      const was = base.words.find((w) => w.kind === h.kind && sameKey(w.key, key));
      if (!parts) {
        nothingThere(h);
        if (was) remove.push({ is: 'word', name: was.key });
        continue;
      }
      // An element type and a value type are words as the catalog and the lexicon have them (`base`).
      if (h.kind === 'type' || h.kind === 'valuetype') continue;
      const { meaning: _m, ...def } = parts;
      const word: WordDef = { key: was?.key ?? key, kind: h.kind, ...def };
      if (was && isDeepStrictEqual(word, was)) continue;
      if (was) remove.push({ is: 'word', name: was.key });
      words.push(word);
      given.set(word, h);
    }
  }
  const off = new Set(remove.filter((r) => r.is === 'word').map((r) => r.name));
  const there = base.words.filter((w) => !off.has(w.key));
  for (const [word, h] of given) {
    const other = there.find((w) => w.key === word.key && w.kind !== word.kind);
    there.push(word);
    if (!other) continue;
    const by = given.get(other);
    throw stoppedBy(
      [h.own.file],
      new PbError(
        'E_CONFIG',
        `${h.own.file}: "${word.key}" is already ${withArticle(kindSaid(other.kind))}${by ? ` (${by.own.file})` : ''}, so it cannot be ${withArticle(kindSaid(word.kind))} too`,
        {
          possibleCause: `this may be because a name is one word: another name is free, and so is this one once the other is off (define('${kindSaid(other.kind)}', '${word.key}', 'off') in a file of its own)`,
        },
      ),
    );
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

/** The definitions in force that a grammar is made of, in the order they make it: what may stand where, then the words. */
function ofGrammar(layers: readonly DefinitionLayer[], base: Definitions): HeldDefinition[] {
  const held = innermost(layers);
  const structure = (['word kind', 'template', 'tag'] as const).map((k) => held.filter((h) => h.kind === k));
  const words = new Set([...base.kinds.map((k) => k.id), ...structure[0].map((h) => h.key)]);
  return [...structure.flat(), ...held.filter((h) => words.has(h.kind))];
}

/** Whether a problem is of how lines are read: it names what it was seen at, and not always what brings it. */
const ofReading = (p: Problem): boolean => ['join', 'names', 'conflict'].includes(p.kind);
const isAbout = (p: Problem, h: HeldDefinition): boolean => p.subjects.some((s) => sameKey(s, h.key));

/** What is wrong with a grammar: in laying the project's definitions over PlayBlocks' own, or in the proof of them all. */
interface Wrong {
  problems: Problem[];
  proof: boolean;
}

/**
 * The definitions a grammar does not load for, where its problems do not say: each it stops with beside
 * those before it that it loads with, and what is wrong then. Found by halves, since each try is a proof:
 * among the ones that say a word a problem is seen at, where it loads with all the others.
 */
function inTheWay(
  all: readonly HeldDefinition[],
  suspects: ReadonlySet<HeldDefinition>,
  wrongWith: (some: readonly HeldDefinition[]) => Wrong | undefined,
): [HeldDefinition, Wrong][] {
  const right: HeldDefinition[] = [];
  const out: [HeldDefinition, Wrong][] = [];
  /** `known`: something among them stops it. */
  const take = (some: readonly HeldDefinition[], known: boolean): void => {
    const wrong = known && some.length > 1 ? undefined : wrongWith([...right, ...some]);
    if (!known && !wrong) right.push(...some);
    else if (some.length === 1) out.push(...(wrong ? [[some[0], wrong] as [HeldDefinition, Wrong]] : []));
    else {
      const had = out.length;
      const half = some.length >> 1;
      take(some.slice(0, half), false);
      take(some.slice(half), out.length === had);
    }
  };
  const others = all.filter((h) => !suspects.has(h));
  if (suspects.size && !wrongWith(others)) {
    right.push(...others);
    take([...suspects], true);
  }
  // What stops with none of them is of none.
  else if (all.length && !wrongWith([])) take(all, true);
  return out;
}

/** The words of a set of definitions as they are without some types of the project's: PlayBlocks' own again, or none. */
const withoutTypes = (defs: Definitions, out: ReadonlySet<HeldDefinition>): Definitions => {
  const types = [...out].filter((h) => h.kind === 'type' || h.kind === 'valuetype');
  if (!types.length) return defs;
  const isOut = (w: WordDef): boolean => types.some((h) => h.kind === w.kind && sameKey(h.key, w.key));
  return {
    ...defs,
    words: defs.words.flatMap((w) =>
      isOut(w) ? DEFINITIONS.words.filter((x) => x.kind === w.kind && x.key === w.key) : [w],
    ),
  };
};
/** What was found to stop a grammar, by the grammar: a tool asks again and again until it is mended. */
const found = new LastUsed<ReadonlyMap<string, Wrong>>(KEPT_GRAMMARS);

/**
 * What a command reads a project's grammar with: the chain of the profile named or in force, its element
 * types in force while `make` puts it together, and one definition to try on top.
 */
async function asked<T>(
  cwd: string,
  whose: { profile?: string; try?: string },
  make: (chain: string[], held: DefinitionLayer[], under: <R>(f: () => R) => R) => T,
): Promise<T> {
  if (whose.profile) needProfile(cwd, whose.profile);
  const { needDefinitions, underProfile } = await later(() => import('./profiles.ts'));
  needDefinitions(cwd);
  const path = whose.try && (isAbsolute(whose.try) ? whose.try : join(cwd, whose.try));
  const tried = path ? triedDefinition(path, whose.try!) : undefined;
  const chain = whose.profile ? chainTo(cwd, whose.profile) : profileChain();
  const last = chain.at(-1);
  const under = <R>(f: () => R): R =>
    last === undefined || last === ROOT_PROFILE ? f() : underProfile(cwd, last, f);
  return under(() => make(chain, layersOf(cwd, chain, tried), under));
}

// The backbone's commands read a project's own definitions through this (the one in force, `--profile`, `--try`).
onProjectGrammar({
  layers: (cwd, whose) =>
    asked(cwd, whose, (chain, held) => {
      // A type of PlayBlocks' that the project calls by more names is given again with them.
      const called = DEFINITIONS.words.flatMap((w) => {
        const more = w.kind === 'type' && !w.fixed ? otherNames(new Set()).get(w.key) : undefined;
        return more ? [{ ...w, aliases: [...(w.aliases ?? []), ...more] }] : [];
      });
      const words = [...called, ...projectTypeWords(new Set(), chain).map(({ carries: _c, ...w }) => w)];
      const types: ProjectDefinitions = words.length ? { remove: called.map((w) => w.key), words } : {};
      const { defs } = withProject(DEFINITIONS, types);
      return [types, grammarOf(innermost(held), defs)];
    }),
  engine: (cwd, whose) =>
    asked(cwd, whose, (chain, held, under) => {
      const e = engineOver(cwd, chain, held, []);
      // What a word means is asked as a line is read, when the profile's types are in force no more.
      return { ...e, meansNothing: (word) => under(() => e.meansNothing?.(word)) };
    }),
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
  layers: { name: string; says: LayerMeanings }[],
  blocks: ProjectDefinitions[],
): void {
  const load = (
    from: string,
    { meanings, anew, files }: LayerMeanings,
    profile: string,
    at?: string,
  ): void => {
    let file: string | undefined;
    const says = `${profile}${anew}${JSON.stringify(meanings, (_k, v) => (typeof v === 'function' ? `${v.name}${v}` : v))}`;
    if (meaningsFrom.get(from)?.says === says) return;
    resetDefinitionsFrom(from);
    meaningsFrom.delete(from);
    try {
      for (const key of anew) meansAnew(key, { profile, from });
      for (const [key, data] of Object.entries(meanings)) {
        file = files[key];
        for (const one of Array.isArray(data) ? data : [data])
          defineMeaning(key, one, { ...(profile ? { profile } : {}), from });
      }
    } catch (e) {
      // A layer never half-loads: what it gave is taken out again.
      resetDefinitionsFrom(from);
      if (!file) throw e;
      throw stoppedBy(
        [file],
        new PbError('E_CONFIG', `${file}: ${(e as Error).message.replace(`${from}: `, '')}`),
      );
    }
    meaningsFrom.set(from, { ...(at ? { cwd: at } : {}), says });
  };
  // The project's default profile is in force everywhere, so its meanings are the project's own.
  const fromOf = (name: string) => (name === ROOT_PROFILE ? 'the project' : `the profile ${name}`);
  const speaks = ({ meanings, anew }: LayerMeanings) => anew.length || Object.keys(meanings).length;
  const silent = new Set(layers.filter((l) => !speaks(l.says)).map((l) => fromOf(l.name)));
  for (const [from, had] of meaningsFrom)
    if (had.cwd && (had.cwd !== cwd || silent.has(from))) {
      resetDefinitionsFrom(from);
      meaningsFrom.delete(from);
    }
  for (const { name, says } of layers)
    if (speaks(says)) load(fromOf(name), says, name === ROOT_PROFILE ? '' : name, cwd);
  for (const b of blocks)
    if (b.meanings) load(blockProfile(b), { meanings: b.meanings, anew: [], files: {} }, blockProfile(b));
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
/** The project whose own types this process has read: what they say is known here. */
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
  // Of the value types, only those a definition gives: PlayBlocks' own are words already, some as forms
  // of others.
  const spelled = new Set(
    DEFINITIONS.words.flatMap((w) => [
      w.key,
      ...Object.values(w.forms ?? {}),
      ...(w.aliases ?? []).map((a) => a.text),
    ]),
  );
  for (const k of valueTypeNames()) {
    const def = valueTypeDef(k, chain);
    if (!spelled.has(k) && !own.has(k) && !out.some((t) => t.key === k) && def?.from)
      out.push({
        key: k,
        kind: 'valuetype',
        ...(def.plural ? { forms: { many: def.plural } } : {}),
        carries: valueTypeTags(k, chain),
        has: kindsOf(valueMembers(k, chain)),
      });
  }
  return out;
}

/** The kinds a reference's own definition says it gives (`ofkind.ts`, which reads this module). */
let givenKinds: (ref: string) => string[] | undefined = () => undefined;
export function onGivenKinds(of: typeof givenKinds): void {
  givenKinds = of;
}

export function stepEngine(
  cwd: string = process.cwd(),
  chain: string[] = profileChain(),
  blocks: ProjectDefinitions[] = blockGrammar(),
): Engine {
  return engineOver(cwd, chain, given ? [] : layersOf(cwd, chain), blocks);
}

/** The engine of the definitions a chain of profiles gives (`held`, a layer each, outermost first) and the blocks around. */
function engineOver(
  cwd: string,
  chain: string[],
  held: DefinitionLayer[],
  blocks: ProjectDefinitions[],
): Engine {
  loadValueTypes(cwd, held);
  // Names a test's own definitions give; one of the project's that has a type's name is refused as such.
  const own = new Set((given?.words ?? []).map((w) => w.key.toLowerCase()));
  const shippedNow = shippedInForce(chain, own);
  const types = projectTypeWords(own, chain);
  // What each of them carries: its definition's tags in force (a value type's, the lexicon's).
  const carried = new Map<string, string[]>(types.map((t) => [t.key, t.carries ?? []]));
  // What the fallback for a name no definition has carries.
  const openTags = typeTags('custom *');
  const says = held.map((l) => l.held.map((h) => [h.kind, h.key, h.parts, h.own.parts.above]));
  const key = JSON.stringify([chain, [...carried], shippedNow.stamp, openTags, given, says, blocks, cwd]);
  const base = {
    ...shippedNow.defs,
    words: [...shippedNow.defs.words, ...types.map(({ carries: _c, ...w }) => w)],
  };
  loadMeanings(
    cwd,
    given
      ? [{ name: ROOT_PROFILE, says: { meanings: given.meanings ?? {}, anew: [], files: {} } }]
      : held.map((l) => ({ name: l.profile, says: meaningsOf(l) })),
    blocks,
  );
  return built.get(key, () => {
    const ours = withProject(base, given ?? {});
    const all = ofGrammar(held, ours.defs);
    /** The grammar with some of the project's definitions, and what is wrong with it before the proof: `block`, in the own profile of that block. */
    const laid = (
      some: readonly HeldDefinition[],
    ): { defs: Definitions; problems: Problem[]; block?: number } => {
      const under = withoutTypes(ours.defs, new Set(all.filter((h) => !some.includes(h))));
      let merged = some.length ? withProject(under, grammarOf(some, under)) : { defs: under, problems: [] };
      // A block's unnamed profile that changes words is a layer over the profiles, proved the same way.
      for (const [k, b] of merged.problems.length ? [] : blocks.entries()) {
        merged = withProject(merged.defs, b);
        if (merged.problems.length) return { ...merged, block: k + 1 };
      }
      return merged;
    };
    /** The error for what is wrong, of the definitions behind it (`by`). */
    const complain = ({ problems, proof }: Wrong, by: HeldDefinition[], whose?: string): PbError => {
      const [first, ...more] = problems;
      const files = [...new Set(by.map((h) => h.own.file))];
      const who =
        whose ??
        (proof || !by.length || by[0].profile === ROOT_PROFILE
          ? 'the project'
          : `the profile ${by[0].profile}`);
      return stoppedBy(
        files,
        new PbError(
          'E_CONFIG',
          `${files.length ? `${files.join(' and ')}: ` : ''}${who}'s grammar ${proof ? 'does not pass the proof' : 'does not load'}: ${first.message}`,
          {
            possibleCause: proof
              ? `this may be because a word or template of the profiles ${chain.join(', ')}${blocks.length ? " or of a block's own profile" : ''} or a type of the project clashes with another (npx playblocks grammar.prove --profile ${chain.at(-1)} says all)`
              : 'this may be because it changes a word it may not, or one already given above it',
            candidates: more.slice(0, 5).map((p) => p.message),
          },
        ),
      );
    };
    const isOurs = (p: Problem): boolean => !ofReading(p) && all.some((h) => isAbout(p, h));
    const wrongWith = (some: readonly HeldDefinition[]): Wrong | undefined => {
      try {
        const { defs, problems } = laid(some);
        const left = (problems.length ? problems : engineFor(defs).problems).filter((p) => !isOurs(p));
        return left.length ? { problems: left, proof: !problems.length } : undefined;
      } catch (e) {
        // One that is wrong only without another left out here is not what stops them all.
        if (!(e instanceof PbError)) throw e;
        return undefined;
      }
    };
    /** The error for what is wrong with them all: each definition behind it by its file, with its own. */
    const stopped = (wrong: Wrong, forms: Compiled['forms'] = []): PbError => {
      const [first] = wrong.problems;
      if (isOurs(first))
        return complain(
          wrong,
          all.filter((h) => isAbout(first, h)),
        );
      const idOf = (h: HeldDefinition): string => `${h.kind}:${h.key}`;
      const each = found.get(key, () => {
        const seenAt = new Set(wrong.problems.map((p) => p.at));
        const saysOne = new Set(
          forms.flatMap((f) => (f.text.split(' ').some((w) => seenAt.has(w)) ? [`${f.kind}:${f.key}`] : [])),
        );
        const suspects = new Set(all.filter((h) => saysOne.has(idOf(h))));
        return new Map(inTheWay(all, suspects, wrongWith).map(([h, w]) => [idOf(h), w]));
      });
      const errors = all.filter((h) => each.has(idOf(h))).map((h) => complain(each.get(idOf(h))!, [h]));
      if (!errors.length) return complain(wrong, []);
      stoppers.set(errors[0], new Map(errors.flatMap((e) => [...stoppersOf(e)])));
      return errors[0];
    };
    if (ours.problems.length) throw complain({ problems: ours.problems, proof: false }, []);
    const merged = laid(all);
    if (merged.block)
      throw complain(
        { problems: merged.problems, proof: false },
        [],
        `the own profile of block ${merged.block} from the outside`,
      );
    if (merged.problems.length) throw stopped({ problems: merged.problems, proof: false });
    const proved = engineFor(merged.defs);
    if (proved.problems.length)
      throw stopped({ problems: proved.problems, proof: true }, proved.compiled.forms);
    // A name no definition has is a type of its own (the fallback `Custom *`). The tables are shared
    // by grammars that read alike; the definitions, with the tags in force, are this grammar's own.
    const defs = {
      ...merged.defs,
      words: merged.defs.words.map((w) => {
        const more = carried.get(w.key);
        return more?.length ? { ...w, tags: [...new Set([...(w.tags ?? []), ...more])] } : w;
      }),
    };
    return {
      ...proved,
      defs,
      openNames: true,
      openTags,
      openMembers: kindsOf(typeMembers('element')),
      valueTypesOf: writtenAs,
      meansNothing: (word) => readingUnder(chain, () => meansNothing(word, { defs, types: typesOf === cwd })),
      givesOf: (ref) => givenKinds(ref),
      customSteps: customStepsIn(innermost(held)),
      mayBe: (said, takes) => readingUnder(chain, () => mayBe(said, takes)),
    };
  });
}

/** The custom steps of the profiles in force, by their key. */
export const customStepsNow = (cwd: string = process.cwd()): ReturnType<typeof customStepsIn> =>
  customStepsIn(innermost(layersOf(cwd, profileChain())));

/** The custom steps in force, each with its words, what it does and a line that writes it: what a list of forms and a menu offer. */
export const customForms = (
  cwd: string = process.cwd(),
): (CustomStep & { name: string; line: string; about: string })[] =>
  [...customStepsNow(cwd).values()].map(({ held, ...step }) => {
    const { about = '', example = customLine(held.key) } = held.parts as CustomStepSays;
    return { ...step, name: held.key, line: example, about };
  });

/** The value types of a chain that are refused, each with why. */
export const valueTypesRefused = (cwd: string, chain: string[]): RefusedDefinition[] =>
  loadValueTypes(cwd, layersOf(cwd, chain));

/** The kinds whose code a value may reach that no line names: a value type's, a template function's. */
const REACHED = new Set(['valuetype', 'template function']);

const unreadIn = (layers: DefinitionLayer[]): HeldDefinition[] =>
  innermost(layers).filter((h) => h.parts && codeUnread(h).length);

/**
 * Import the code any value may reach as a block begins, so what the test's own code reads there first
 * (`resolve('{{$fee()}}')`) has it as every line has. A file that cannot be run is told by what reads it: a
 * block that reads none of it goes on.
 */
onBlockBegins(async (named) => {
  // A name there is no profile of is said by the block that switches it on, also where no line stands in it.
  if (named !== undefined) {
    const { ensureProfile } = await later(() => import('./profiles.ts'));
    ensureProfile(currentSettings().profile);
  }
  const { comparison, composite } = currentSettings();
  if (comparison || composite !== SETTINGS_DEFAULTS.composite) {
    const { needNamed } = await later(() => import('./settingline.ts'));
    needNamed();
  }
  const reached = unreadIn(layersOf(process.cwd(), profileChain())).filter((h) => REACHED.has(h.kind));
  for (const h of reached) await importCode([h]).catch(() => undefined);
});

/** The layers whose value types were asked for their examples with the code of each here. */
const examined = new WeakSet<DefinitionLayer[]>();

/**
 * Import the code a line needs before it is read: that of a word it says, or a slot of it may be filled
 * with (in any of its forms, or as the adverb the `comparison` setting names), and that of the value
 * types and the template functions, which a value it reads may use without its saying so.
 */
export async function codeReady(line: string): Promise<void> {
  const cwd = process.cwd();
  const layers = layersOf(cwd, profileChain());
  const unread = unreadIn(layers);
  if (!unread.length && examined.has(layers)) return;
  const said = line.toLowerCase();
  const engine = stepEngine(cwd);
  const { forms } = engine.compiled;
  // A slot that takes a word of a kind may be filled with any of them.
  const kinds = new Set(wordSlots(engine, line).flatMap((s) => s.takes.words));
  const usual = String(currentSettings().comparison ?? '');
  const steps = new Set(customStepsWritten(line));
  const needs = unread.filter(
    (h) =>
      REACHED.has(h.kind) ||
      (h.kind === CUSTOM_STEP && steps.has(customKey(h.key))) ||
      h.key === usual ||
      forms.some((f) => f.key === h.key && (kinds.has(f.kind) || said.includes(f.text.toLowerCase()))),
  );
  await importCode(needs);
  // A value type's examples are asked of its code once that is here.
  const [wrong] = examined.has(layers) ? [] : valueTypesRefused(cwd, profileChain());
  if (wrong) throw wrong.error;
  examined.add(layers);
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
