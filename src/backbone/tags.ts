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
): { name: string; about: string; hidden?: true; locked?: true; words: string[] }[] {
  return Object.entries(defs.tags ?? {})
    .filter(([, t]) => opts.hidden || !t.hidden)
    .map(([name, t]) => ({
      name,
      about: t.about,
      ...(t.hidden ? { hidden: true as const } : {}),
      ...(t.locked ? { locked: true as const } : {}),
      words: wordsTagged(defs, name),
    }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}
