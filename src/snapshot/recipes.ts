// Recipes for the kinds of composite (K5; docs/design.md, "The composite from a clean sheet"):
// every kind of composite has the same structure; a recipe only says how much to gather. A recipe
// is an ordinary setting (`composite`, principle 18): set on the master block or any block below,
// inherited, overridden. Drivers read the parts that apply to them and ignore the rest.
import { type Fact, type Place, pickSources, sources } from './sources.ts';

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
  /**
   * The time a capture may take (Dan, 2026-12-06 00:22, locked): rich within this budget. A page
   * whose capture goes over it gets the next lighter recipe on the following steps (big-page, then
   * light), and the record says so. 0: no budget.
   */
  budgetMs?: number;
  /**
   * What builds the browser tree (Dan, 2026-12-06 12:24, locked): `auto` (default) reads DevTools'
   * DOMSnapshot on ordinary pages and the viewport walker on huge ones; `domsnapshot` or `walker`
   * pins one. Browsers without DevTools always use the walker.
   */
  base?: 'auto' | 'domsnapshot' | 'walker';
  /** DOM nodes over which a page is huge (auto base). Default 30,000. */
  huge?: number;
}

/** The lighter recipe a slow page steps down to, in order. */
export const LIGHTER: Record<string, string | undefined> = {
  agent: 'step',
  failure: undefined,
  step: 'big-page',
  'big-page': 'light',
  light: undefined,
};

/**
 * The sources a recipe uses on a surface (Dan, 2026-12-06 00:22, locked: steps choose their sources
 * together with the recipes). The facts every composite needs come from the cheapest sources that
 * tell them, within the tier; a recipe's parts add their second opinions (accessibility names,
 * closed shadow roots, the picture) where they exist. Sources that touch the page beyond reading
 * it are never picked by default. What nobody here can tell is named.
 */
export function sourcesFor(
  recipe: Recipe,
  place: Place,
): { use: string[]; missing: Fact[]; parts: { axNames: boolean; closedRoots: boolean; picture: boolean } } {
  const base = pickSources(['structure', 'role', 'name', 'text', 'value', 'states', 'box', 'hit'], place);
  const use = new Set(base.use.map((s) => s.name));
  const can = (name: string) =>
    sources().some(
      (s) =>
        s.name === name &&
        s.surfaces.includes(place.surface) &&
        (!s.only || !place.engine || s.only.includes(place.engine)),
    );
  const parts = {
    axNames: recipe.axNames && can('ax-browser'),
    closedRoots: recipe.closedRoots && can('devtools-closed'),
    picture: recipe.picture && can('pixels'),
  };
  if (parts.axNames) use.add('ax-browser');
  if (parts.closedRoots) use.add('devtools-closed');
  if (parts.picture) use.add('pixels');
  return { use: [...use], missing: base.missing, parts };
}

export const RECIPES: Record<string, Recipe> = {
  // As little as a step can work with: big pages, long loops.
  light: { name: 'light', hits: 300, axNames: false, closedRoots: false, picture: false },
  // The default for each step.
  step: { name: 'step', hits: 2000, axNames: true, closedRoots: true, picture: false, budgetMs: 800 },
  // Huge pages: fewer hit tests, the rest of the step capture.
  'big-page': {
    name: 'big-page',
    hits: 500,
    axNames: true,
    closedRoots: true,
    picture: false,
    budgetMs: 1500,
  },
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
