// Tags on things (Dan, 2026-12-17 night review): an element type or a value type carries tags from
// the tag library in force (the grammar's, a profile adding its own), and a verb says which tag the
// thing it acts on must carry (`drag` needs `draggable`). So which verbs fit a type comes from its
// tags, for a project's own types too; a verb needing no tag fits every type. A tag may do a verb
// its own way, after the type's own way.
import type { TagDef } from '../backbone/index.ts';
import { categoryNames, typeTags, type Variants, variantList } from '../describe/index.ts';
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
import { parseSentence, VERBS } from './grammar.ts';

/** The tag library in force: every tag by name. */
export function tagLibrary(cwd?: string): Record<string, TagDef> {
  // The merged definitions (an engine is shared by grammars that read alike, whatever their tags).
  return stepDefinitions(cwd).tags ?? {};
}

/**
 * The tag a step's verb needs on the thing it acts on, from its grammar word (`drag` needs
 * `draggable`). A runner verb written by several words needs a tag only where all of them need it.
 */
export function verbNeeds(verb: string, cwd?: string): string | undefined {
  const words = VERBS.find((v) => v.verb === verb)?.words ?? [verb];
  const defs = stepDefinitions(cwd).words;
  const needs = words.map((w) => defs.find((d) => d.kind === 'verb' && d.key === w)?.needs);
  return needs[0] && needs.every((n) => n === needs[0]) ? needs[0] : undefined;
}

/** The word a step writes for a runner verb (`overwrite` is written `set`). */
export function verbWord(verb: string): string {
  return VERBS.find((v) => v.verb === verb)?.words[0] ?? verb;
}

/** The tag a verb needs that a type (and its variant) does not carry, or undefined when the verb fits. */
export function missingTag(verb: string, type: string, variant?: string): string | undefined {
  const need = verbNeeds(verb);
  return need && !typeTags(type, variant).includes(need) ? need : undefined;
}

/** The tags named that the library in force does not have. */
export function unknownTags(tags: readonly string[] | undefined, cwd?: string): string[] {
  const library = tagLibrary(cwd);
  return (tags ?? []).filter((t) => !library[t]);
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
 * What fits, by tags, both ways (Dan, 2026-12-18): for a thing, the verbs whose tag its type does
 * not carry; for an action phrase, the element types that do not carry its verb's tag. Each with
 * the reason; the Workbench greys them.
 */
export function tagFits(i: { thing?: string; phrase?: string }): {
  verbs: Record<string, string>;
  types: Record<string, string>;
} {
  const verbs: Record<string, string> = {};
  const types: Record<string, string> = {};
  if (i.thing) {
    const t = parseSentence(`hover over ${i.thing}`).actions[0]?.target as
      | { category?: string; variant?: string }
      | undefined;
    if (t?.category) {
      const has = typeTags(t.category, t.variant);
      for (const w of stepDefinitions().words)
        if (w.kind === 'verb' && w.needs && !has.includes(w.needs))
          verbs[w.key] = `the ${t.category} does not carry the tag ${w.needs}, which ${w.key} needs`;
    }
  }
  if (i.phrase) {
    const a = parseSentence(i.phrase).actions[0];
    const need = a ? verbNeeds(a.verb) : undefined;
    if (need)
      for (const name of categoryNames())
        if (!name.includes('*') && !typeTags(name).includes(need))
          types[name.toLowerCase()] =
            `${verbWord(a!.verb)} needs the tag ${need}, which the ${name} type does not carry`;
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
