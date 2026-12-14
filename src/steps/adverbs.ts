// The adverbs the binder reads, and what each binds to: the one table the runner, the writer and
// the Workbench's menus read (A43), so a menu offers exactly what the grammar means.

/** A comparing adverb and the comparison it means. */
export const MODIFIER: Record<string, string> = {
  loosely: 'ignoring case',
  precisely: 'as written',
  literally: 'as written',
  numerically: 'normal',
};

/** What each comparing adverb binds to: the value the runner stores (A43, the Workbench menus). */
export function comparingAdverbs(): [string, 'normal' | 'ignore-case' | 'exact'][] {
  const stored = { 'ignoring case': 'ignore-case', 'as written': 'exact', normal: 'normal' } as const;
  return Object.entries(MODIFIER).map(([w, m]) => [w, stored[m as keyof typeof stored]]);
}

/** What each path adverb binds to (the mouse path on hover and move). */
export const PATH_ADVERBS: [string, 'straight' | 'horizontal' | 'vertical'][] = [
  ['straight', 'straight'],
  ['horizontally', 'horizontal'],
  ['vertically', 'vertical'],
];
