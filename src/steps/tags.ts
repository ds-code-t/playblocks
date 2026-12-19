// Tags in a project: the tag library in force, a type's tags checked against it as the type loads,
// a verb done a tag's own way, and what fits a selected block. Whether a word fits where it stands
// has one answer, the grammar's (`misfits` and `lacks` in src/backbone/fits.ts, asked of a reading):
// the reader refuses a line with a word that does not fit, and what the menus grey is the same
// answer asked for each word or each type in turn. Nothing here goes through the runner's plan.
import {
  type Engine,
  lacks,
  misfits,
  type Reading,
  read,
  readAs,
  type SaidOf,
  saidOf,
  type TagDef,
  type WordDef,
} from '../backbone/index.ts';
import { typeTags, type Variants, variantList } from '../describe/index.ts';
import { PbError } from '../registry/index.ts';
import { stepDefinitions, stepEngine } from './core.ts';
import { VERBS } from './grammar.ts';

/** The tag library in force: every tag by name. */
function tagLibrary(cwd?: string, chain?: string[]): Record<string, TagDef> {
  return stepDefinitions(cwd, chain).tags ?? {};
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
  const library = tagLibrary(cwd, chain);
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

/** The first thing of a reading that is named by its type, with the node that names it. */
function firstThing(r: unknown): { type: string } | undefined {
  if (Array.isArray(r)) {
    for (const x of r) {
      const hit = firstThing(x);
      if (hit) return hit;
    }
    return undefined;
  }
  if (!r || typeof r !== 'object') return undefined;
  const n = r as { is?: string; type?: unknown };
  if (n.is?.split('/')[0] === 'noun.thing' && typeof n.type === 'string') return n as { type: string };
  for (const [k, v] of Object.entries(n)) {
    if (k === 'is' || k === 'at') continue;
    const hit = firstThing(v);
    if (hit) return hit;
  }
  return undefined;
}

/** Whether a word's need, whatever it holds on its right, is met by what it would be said of. */
function unfit(engine: Engine, word: WordDef, said: SaidOf): string | undefined {
  const holds = typeof word.needs === 'string' ? [undefined] : (['thing', 'value'] as const);
  let tag: string | undefined;
  for (const h of holds) {
    tag = lacks(engine, word, said, { holds: h });
    if (!tag) return undefined;
  }
  return tag;
}

/**
 * What fits a selected block, both ways, each with the grammar's reason. For a thing: every word
 * that needs a tag the thing does not carry (a verb, a state, a place word, a part read from it),
 * by `kind:key`. For a phrase: the element types that could not stand where its first thing
 * stands, since a word of the phrase needs a tag the type does not carry. The Workbench greys them.
 */
export function tagFits(i: { thing?: string; phrase?: string }): {
  words: Record<string, string>;
  types: Record<string, string>;
} {
  const words: Record<string, string> = {};
  const types: Record<string, string> = {};
  const engine = stepEngine();
  if (i.thing) {
    // The thing is read as a thing: the piece it is, by the grammar's own rules for one.
    const r = readAs(engine, i.thing, 'Thing', { fits: false });
    const things = r.ok ? saidOf(r.reading).filter((s) => s.is === 'thing') : [];
    for (const said of things)
      for (const w of engine.defs.words) {
        if (!w.needs || w.kind === 'adverb') continue;
        const tag = unfit(engine, w, said);
        if (tag && said.is === 'thing')
          words[`${w.kind}:${w.key}`] =
            `the ${said.type} type does not carry the tag ${tag}, which ${w.key} needs`;
      }
  }
  if (i.phrase) {
    const r = read(engine, i.phrase, { hints: false, fits: false });
    const reading = r.ok ? (JSON.parse(JSON.stringify(r.reading)) as Reading) : undefined;
    const thing = reading ? firstThing(reading) : undefined;
    for (const w of thing ? engine.defs.words : []) {
      if (w.kind !== 'type') continue;
      thing!.type = w.key;
      const miss = misfits(engine, reading as Reading).find((m) => m.of === `the ${w.key} type`);
      if (miss) types[w.key.toLowerCase()] = miss.message;
    }
  }
  return { words, types };
}
