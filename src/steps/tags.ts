// Tags on things (Dan, 2026-12-17 night review): an element type or a value type carries tags from
// the tag library in force (the grammar's, a profile adding its own), and a verb says which tag the
// thing it acts on must carry (`drag` needs `draggable`). So which verbs fit a type comes from its
// tags, for a project's own types too; a verb needing no tag fits every type. A tag may do a verb
// its own way, after the type's own way.
import type { TagDef } from '../backbone/index.ts';
import { typeTags, type Variants, variantList } from '../describe/index.ts';
import { PbError } from '../registry/index.ts';
import { stepDefinitions } from './core.ts';
import { VERBS } from './grammar.ts';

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
