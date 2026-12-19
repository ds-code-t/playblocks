// The tag library: what each tag says, and who has to do with it. A word carries tags (its group
// first), an element type and a value type carry tags that say what can be asked of them, and a
// word may need one of what it is said of (`fits.ts` gives the answer for a line). Nothing here is
// written by hand: every list is read off the words.
import { tagsOf } from './fits.ts';
import type { Definitions } from './language.ts';

/** The keys of the words carrying a tag. */
export function wordsTagged(defs: Definitions, tag: string): string[] {
  return defs.words.filter((w) => w.tags?.includes(tag)).map((w) => w.key);
}

/** A verb that needs a tag, with the state it ends in and that state's opposite. */
interface Pairing {
  verb: string;
  ends?: string;
  opposite?: string;
}

interface TagEntry {
  name: string;
  about: string;
  hidden?: true;
  locked?: true;
  menus?: false;
  /** Carried by values (value types), not by things. */
  of?: 'value';
  /** The words carrying it that are neither element types nor value types. */
  words: string[];
  /** The element types and the value types carrying it, a variant's parent's tags included. */
  types: string[];
  /** The words needing it of what they are said of, each as `kind key`. */
  needs: string[];
  /** The verbs needing it, each with the state it ends in and that state's opposite. */
  verbs: Pairing[];
  /** The states needing it, each with its opposite. */
  states: { state: string; opposite?: string }[];
}

const TYPE_KINDS = new Set(['type', 'valuetype']);

/** The tag library in force; hidden tags only when asked. */
export function tagLibrary(defs: Definitions, opts: { hidden?: boolean } = {}): TagEntry[] {
  const state = (key: string | undefined) =>
    key ? defs.words.find((w) => w.kind === 'state' && w.key === key.replace(/^not /, '')) : undefined;
  return Object.entries(defs.tags ?? {})
    .filter(([, t]) => opts.hidden || !t.hidden)
    .map(([name, t]) => {
      const needing = defs.words.filter((w) =>
        (typeof w.needs === 'string' ? [w.needs] : Object.values(w.needs ?? {})).includes(name),
      );
      return {
        name,
        about: t.about,
        ...(t.hidden ? { hidden: true as const } : {}),
        ...(t.locked ? { locked: true as const } : {}),
        ...(t.menus === false ? { menus: false as const } : {}),
        ...(t.of ? { of: t.of } : {}),
        words: defs.words.filter((w) => !TYPE_KINDS.has(w.kind) && w.tags?.includes(name)).map((w) => w.key),
        types: defs.words
          .filter((w) => TYPE_KINDS.has(w.kind) && tagsOf(defs, w).includes(name))
          .map((w) => w.key),
        needs: needing.map((w) => `${w.kind} ${w.key}`),
        verbs: needing
          .filter((w) => w.kind === 'verb')
          .map((w) => ({
            verb: w.key,
            ...(w.ends ? { ends: w.ends } : {}),
            ...(state(w.ends)?.opposite ? { opposite: state(w.ends)?.opposite } : {}),
          })),
        states: needing
          .filter((w) => w.kind === 'state')
          .map((w) => ({ state: w.key, ...(w.opposite ? { opposite: w.opposite } : {}) })),
      };
    })
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** The keys of the words the step menus leave out: those carrying a tag whose `menus` is false. */
export function wordsOffMenus(defs: Definitions): Set<string> {
  const off = Object.entries(defs.tags ?? {})
    .filter(([, t]) => t.menus === false)
    .map(([name]) => name);
  return new Set(defs.words.filter((w) => w.tags?.some((t) => off.includes(t))).map((w) => w.key));
}
