// Tags on things: an element type or a value type carries tags from the tag library in force (the
// grammar's, a profile adding its own), and a verb says which tag the thing it acts on must carry
// (`drag` needs `draggable`). So which verbs fit a type comes from its tags, for a project's own
// types too; a verb needing no tag fits every type. Whether a word fits a thing has one answer
// (`lacks`), asked of the word the grammar read and the thing it acts on: the hint and the menus'
// greying both ask it. The runner's verb is never asked, since one runner verb does the work of
// several words that need different tags. A tag may do a verb its own way, after the type's own way.
import type { TagDef, WordDef } from '../backbone/index.ts';
import { categoryNames, getCategory, typeTags, type Variants, variantList } from '../describe/index.ts';
import {
  isWholeValue,
  ORDER_OPS,
  storedMode,
  valueTypeDef,
  valueTypeNames,
  valueTypeTags,
} from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { stepDefinitions } from './core.ts';
import { listOf, parseSentence, type StepAction, VERBS } from './grammar.ts';

/** The tag library in force: every tag by name. */
export function tagLibrary(cwd?: string): Record<string, TagDef> {
  // The merged definitions (an engine is shared by grammars that read alike, whatever their tags).
  return stepDefinitions(cwd).tags ?? {};
}

/** A thing a word is said of: its element type, and the variant written with it. */
interface TypedThing {
  type: string;
  variant?: string;
}

/**
 * Does this word fit this thing: the tag the word needs that the thing's type (with its variant)
 * does not carry, or undefined when the word fits. The word is the grammar's own definition of it,
 * which only the grammar in force gives (`readWord` gives the one an action was read from), so the
 * runner's name for a verb cannot be asked. A type no definition gives has no tags to go by:
 * nothing is said of it.
 */
export function lacks(word: WordDef, thing: TypedThing): string | undefined {
  if (!word.needs || !getCategory(thing.type)) return undefined;
  return typeTags(thing.type, thing.variant).includes(word.needs) ? undefined : word.needs;
}

/** The grammar's definition of the verb an action was read from (the plan keeps the word's key). */
function readWord(a: StepAction, words: WordDef[]): WordDef | undefined {
  return words.find((w) => w.kind === 'verb' && w.key === a.word);
}

/**
 * The things an action acts on, each by its type as the line names it: the runner's description
 * (every item of a list), or the evaluator's query where the line is run by it. `the Item of the
 * "Sizes" Dropdown` is an Item. `it`, a stored thing, a Group and the Parent of a thing have a type
 * only the page tells, so none is given for them.
 */
function actedOn(a: StepAction): TypedThing[] {
  const query = a.lex?.query;
  if (query)
    return (query.kind === 'list' ? query.items : [query]).flatMap((o) =>
      o.kind === 'thing' && o.type ? [{ type: o.type }] : [],
    );
  return (listOf(a.target)?.items ?? [a.target]).flatMap((d) =>
    !d || 'it' in d || !d.category || d.parentLevel || d.group !== undefined
      ? []
      : [d.item ? { type: 'Item' } : { type: d.category, ...(d.variant ? { variant: d.variant } : {}) }],
  );
}

/** Every action a verb of the line made, wherever the plan holds it (a group, a condition, a loop, an `or`). */
function verbActions(plan: unknown): StepAction[] {
  if (Array.isArray(plan)) return plan.flatMap(verbActions);
  if (!plan || typeof plan !== 'object') return [];
  const inner = Object.values(plan).flatMap(verbActions);
  const a = plan as Partial<StepAction>;
  return typeof a.verb === 'string' && typeof a.word === 'string' ? [a as StepAction, ...inner] : inner;
}

/** A verb of a line on a thing it does not fit: the word as the grammar read it, the thing's type, the tag missing. */
interface Misfit {
  word: string;
  type: string;
  tag: string;
}

/**
 * Every verb of a plan on a thing whose type does not carry the tag the verb needs. What a misfit
 * does is its one caller's to say: the editor's hint lists it (`refusedPairings`).
 */
export function misfits(actions: StepAction[]): Misfit[] {
  const out: Misfit[] = [];
  const made = verbActions(actions);
  const words = made.length ? stepDefinitions().words : [];
  for (const a of made) {
    const word = readWord(a, words);
    if (!word) continue;
    for (const thing of actedOn(a)) {
      const tag = lacks(word, thing);
      if (tag) out.push({ word: word.key, type: thing.type, tag });
    }
  }
  return out;
}

/** A verb done a tag's way: the first of the type's tags (in its order) whose tag has a way for it. */
export function tagWay(
  verb: string,
  type: string,
  variant?: string,
): { tag: string; way: string } | undefined {
  const library = tagLibrary();
  const words = VERBS.find((v) => v.verb === verb)?.words ?? [verb];
  for (const tag of typeTags(type, variant)) {
    const ways = library[tag]?.verbs ?? {};
    for (const w of [verb, ...words]) if (ways[w]?.trim()) return { tag, way: ways[w].trim() };
  }
  return undefined;
}

/**
 * A type's tags, and its variants' at every depth, are tags of the library in force: one that is
 * not fails the type's loading, naming it. `chain` is the profile chain the type is loaded under.
 */
export function checkTypeTags(
  name: string,
  def: { tags?: unknown; variants?: unknown },
  where: string,
  cwd?: string,
  chain?: string[],
): void {
  const library = stepDefinitions(cwd, chain).tags ?? {};
  const visit = (d: { tags?: unknown; variants?: unknown }, path: string) => {
    for (const t of Array.isArray(d.tags) ? (d.tags as unknown[]) : [])
      if (typeof t === 'string' && !library[t])
        throw new PbError(
          'E_INPUT',
          `${where}: the type "${name}"${path} carries the tag "${t}", which is not in the tag library`,
          {
            candidates: Object.entries(library)
              .filter(([, x]) => !x.hidden && !x.locked)
              .map(([k]) => k),
            possibleCause:
              'this may be because the tag is spelt another way, or because no profile in force adds it (a profile adds tags in its grammar.json, under tags)',
          },
        );
    for (const v of variantList(d.variants as Variants | undefined))
      visit(v, `${path}, variant ${v.name ?? v.usual ?? '?'}`);
  };
  visit(def, '');
}

/**
 * What fits, by tags, both ways: for a thing, the verbs whose tag its type does not carry; for an
 * action phrase, the element types that do not carry its verb's tag. Each with the reason; the
 * Workbench greys them.
 */
export function tagFits(i: { thing?: string; phrase?: string }): {
  verbs: Record<string, string>;
  types: Record<string, string>;
} {
  const verbs: Record<string, string> = {};
  const types: Record<string, string> = {};
  const words = stepDefinitions().words;
  if (i.thing) {
    // The thing is read as what a verb acts on, so it is the thing a line with that verb would name.
    const things = parseSentence(`hover over ${i.thing}`).actions.flatMap(actedOn);
    for (const thing of things)
      for (const w of words) {
        const tag = w.kind === 'verb' ? lacks(w, thing) : undefined;
        if (tag) verbs[w.key] = `the ${thing.type} does not carry the tag ${tag}, which ${w.key} needs`;
      }
  }
  if (i.phrase) {
    const first = verbActions(parseSentence(i.phrase).actions)[0];
    const word = first ? readWord(first, words) : undefined;
    for (const name of word ? categoryNames() : []) {
      const tag = name.includes('*') ? undefined : lacks(word!, { type: name });
      if (tag)
        types[name.toLowerCase()] =
          `${word!.key} needs the tag ${tag}, which the ${name} type does not carry`;
    }
  }
  return { verbs, types };
}

/**
 * A value compared by a word needing a tag its value does not carry (Dan, 2026-12-18): plain
 * `greater than` on text, which has no order. Known where the value is written out (a literal); a
 * bare reference is checked when it runs. Names the adverbs that supply the tag.
 */
export function valueTagMissing(
  op: string | undefined,
  subject: unknown,
  compare: string | undefined,
): string | undefined {
  const word = op ? ORDER_OPS[op] : undefined;
  if (!word || typeof subject !== 'string' || subject.includes('{{')) return undefined;
  const words = stepDefinitions().words;
  const need = words.find((w) => w.kind === 'order' && w.key === word)?.needs;
  if (!need) return undefined;
  const suppliers = words.filter((w) => w.kind === 'adverb' && w.supplies === need).map((w) => w.key);
  // The adverb written supplies it.
  if (compare && suppliers.some((a) => storedMode(a) === compare)) return undefined;
  const carries =
    need === 'sized'
      ? true
      : Number.isFinite(Number(subject.trim())) && subject.trim() !== ''
        ? true
        : valueTypeNames().some(
            (n) => !valueTypeDef(n)?.of && valueTypeTags(n).includes(need) && isWholeValue(subject, n),
          );
  if (carries) return undefined;
  return `"${subject}" is text, which does not carry the tag ${need} that ${word} needs${
    suppliers.length ? `; ${suppliers.join(' or ')} gives it one (is ${suppliers[0]} ${word} …)` : ''
  }`;
}
