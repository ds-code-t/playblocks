// Word tags: labels a word carries from the tag library in force (`metadata`). A tag never changes
// how a line reads; the runner and the editor read them (`it` and `them` pass over a `metadata` word).
import type { Definitions } from './language.ts';

/** The keys of the words carrying a tag. */
export function wordsTagged(defs: Definitions, tag: string): string[] {
  return defs.words.filter((w) => w.tags?.includes(tag)).map((w) => w.key);
}

/** The tag library in force, each tag with the words carrying it; hidden tags only when asked. */
export function tagLibrary(
  defs: Definitions,
  opts: { hidden?: boolean } = {},
): { name: string; about: string; hidden?: true; locked?: true; menus?: false; words: string[] }[] {
  return Object.entries(defs.tags ?? {})
    .filter(([, t]) => opts.hidden || !t.hidden)
    .map(([name, t]) => ({
      name,
      about: t.about,
      ...(t.hidden ? { hidden: true as const } : {}),
      ...(t.locked ? { locked: true as const } : {}),
      ...(t.menus === false ? { menus: false as const } : {}),
      words: wordsTagged(defs, name),
    }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** The keys of the words the step menus leave out: those carrying a tag whose `menus` is false. */
export function wordsOffMenus(defs: Definitions): Set<string> {
  const off = Object.entries(defs.tags ?? {})
    .filter(([, t]) => t.menus === false)
    .map(([name]) => name);
  return new Set(defs.words.filter((w) => w.tags?.some((t) => off.includes(t))).map((w) => w.key));
}
