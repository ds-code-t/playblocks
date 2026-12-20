// Tags in a project: the tag library in force, a type's tags and states checked against the grammar
// in force as the type loads,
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
  readThing,
  type SaidOf,
  saidOf,
  type TagDef,
  type WordDef,
} from '../backbone/index.ts';
import { typeTags, type Variants, variantList } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import { stepDefinitions, stepEngine, typePartsHere } from './core.ts';
import { VERBS } from './grammar.ts';

/** The tag library in force: every tag by name. */
function tagLibrary(): Record<string, TagDef> {
  return stepDefinitions().tags ?? {};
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
 * A type's words are words in force, and its variants' at every depth: each tag it carries is a tag
 * of the library, each state its `states` part says how it shows is a state of the grammar (a
 * project's own state too), and a part whose choices are the grammar's words carrying a tag (the
 * mouse path: a word tagged `path`) holds one of them. One that is not fails the type's loading,
 * naming it. There is no list of states or paths to check against: the grammar's registry is the
 * one. `chain` is the profile chain the type is loaded under.
 */
export function checkTypeWords(
  name: string,
  def: { tags?: unknown; states?: unknown; variants?: unknown },
  where: string,
  cwd?: string,
  chain?: string[],
): void {
  const defs = stepDefinitions(cwd, chain);
  const library = defs.tags ?? {};
  const states = new Set(defs.words.filter((w) => w.kind === 'state').map((w) => w.key));
  const wordParts = typePartsHere(cwd, chain).filter((p) => p.words);
  const visit = (d: { tags?: unknown; states?: unknown; variants?: unknown }, path: string) => {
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
    const own = d.states && typeof d.states === 'object' ? Object.keys(d.states) : [];
    for (const st of own)
      if (!states.has(st))
        throw new PbError(
          'E_INPUT',
          `${where}: the type "${name}"${path} says how "${st}" shows, which is no state of the grammar`,
          {
            candidates: [...states],
            possibleCause:
              'this may be because the state is spelt another way, or because no profile in force defines it (a project adds a state in its grammar.json, under words, with kind state)',
          },
        );
    for (const p of wordParts) {
      const v = (d as Record<string, unknown>)[p.key];
      const choices = (p.values ?? []) as string[];
      if (v !== undefined && !choices.includes(v as string))
        throw new PbError(
          'E_INPUT',
          `${where}: the type "${name}"${path} says ${p.label} ${JSON.stringify(v)}, which is no word of the grammar tagged ${p.words} (${choices.join(', ')})`,
          {
            candidates: choices,
            possibleCause: `this may be because the word is spelt another way, or because no profile in force defines it (a project adds one in its grammar.json, under words, with the tag ${p.words})`,
          },
        );
    }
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

/**
 * Whether a word's need, whatever it holds on its right, is met by what it would be said of. A verb
 * is said of the thing it acts on: its need is the one for a thing.
 */
function unfit(engine: Engine, word: WordDef, said: SaidOf): string | undefined {
  const holds =
    typeof word.needs === 'string'
      ? [undefined]
      : word.kind === 'verb'
        ? (['thing'] as const)
        : (['thing', 'value'] as const);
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
    const r = readThing(engine, i.thing, { fits: false });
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
