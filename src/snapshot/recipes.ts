// Recipes for the kinds of composite (K5; docs/design.md, "The composite from a clean sheet"):
// every kind of composite has the same structure; a recipe only says how much to gather. A recipe
// is an ordinary setting (`composite`, principle 18): set on the master block or any block below,
// inherited, overridden. Drivers read the parts that apply to them and ignore the rest.

export interface Recipe {
  name: string;
  /** Hit tests per capture: past this, elements in view are marked as not hit-tested (a cut). */
  hits: number;
  /** Ask Chromium's accessibility tree to name controls the markup leaves unnamed. */
  axNames: boolean;
  /** Hand closed shadow roots to the capture through DevTools. */
  closedRoots: boolean;
  /** Keep a picture with the snapshot, so "is it drawn" can be answered. */
  picture: boolean;
}

export const RECIPES: Record<string, Recipe> = {
  // As little as a step can work with: big pages, long loops.
  light: { name: 'light', hits: 300, axNames: false, closedRoots: false, picture: false },
  // The default for each step.
  step: { name: 'step', hits: 2000, axNames: true, closedRoots: true, picture: false },
  // Huge pages: fewer hit tests, the rest of the step capture.
  'big-page': { name: 'big-page', hits: 500, axNames: true, closedRoots: true, picture: false },
  // Agents and the Workbench look at the page: the picture too.
  agent: { name: 'agent', hits: 4000, axNames: true, closedRoots: true, picture: true },
  // When a test fails: everything a person needs to see why (the complete copy comes on top).
  failure: { name: 'failure', hits: 4000, axNames: true, closedRoots: true, picture: true },
};

export type RecipeSetting = string | ({ recipe?: string } & Partial<Omit<Recipe, 'name'>>);

/** The recipe a setting names, with any parts it changes. An unknown name is an error. */
export function recipeOf(v: RecipeSetting | undefined, fallback = 'step'): Recipe {
  const name = typeof v === 'string' ? v : (v?.recipe ?? fallback);
  const base = RECIPES[name];
  if (!base) throw new RangeError(`no composite recipe "${name}": ${Object.keys(RECIPES).join(', ')}`);
  if (typeof v !== 'object' || !v) return base;
  const { recipe: _r, ...parts } = v;
  return { ...base, ...parts, name: Object.keys(parts).length ? `${base.name}+` : base.name };
}
