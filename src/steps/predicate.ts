// One predicate for filters and checks: a check is a filter on the step's element, using the
// matched variant's definition, then an assertion on what is left. Every state and comparison word
// is one layered slot lookup (`slotOf` in src/describe/categories.ts): the matched variant, then
// the type, then the default element, each by source. An empty slot uses the built-in meaning, the
// in-page `state` operand.
import type { Locator } from '@playwright/test';
import {
  type Category,
  type Description,
  customCategory,
  getCategory,
  type Holds,
  narrowCategory,
  slotOf,
  stateRow,
  stateShows,
  variantsOf,
} from '../describe/index.ts';
import { stepDefinitions } from './core.ts';
import { type PageTree, pageTreeOf } from './pagequery.ts';
import { looksLikeQuery } from '../select/index.ts';

/** The type a description names, narrowed to its variant when one is joined to it. */
export function categoryOf(d: Description, holds?: Holds): Category | undefined {
  if (!d.category) return undefined;
  return d.variant
    ? narrowCategory(d.category, d.variant, holds)
    : (getCategory(d.category, holds) ?? (d.custom ? customCategory(d.category) : undefined));
}

/**
 * A slot's value as a page tree: `builtin:<state>` names a built-in meaning (Option's displayed is
 * `builtin:pickable`), a query is a query, anything else a CSS selector (as type states were).
 */
function slotTree(value: string): PageTree | undefined {
  const v = value.trim();
  const b = /^builtin:(\S+)$/.exec(v);
  if (b) return { op: 'operand', o: { k: 'state', s: b[1] } };
  if (looksLikeQuery(v)) return pageTreeOf(v);
  return { op: 'operand', o: { k: 'css', v } };
}

const builtinTree = (st: string): PageTree => ({ op: 'operand', o: { k: 'state', s: st } });

/** Is the state one of presence (whether a thing is there and shows): the grammar's own tag on the word. */
function ofPresence(st: string): boolean {
  return stepDefinitions().words.some(
    (w) => w.kind === 'state' && w.key === st && !!w.tags?.includes('presence'),
  );
}

/** What the run log says about where a state's meaning came from (only when not built in). */
interface SlotNote {
  state: string;
  from: string;
}

/**
 * The elements in state `st` for a description's type, as one page tree: the variant a step named,
 * else per element the variant it matched first (each variant's slot, or the type's when it has
 * none), else the type's slot, else a profile's or the project's meaning of the state, else the
 * state's row in the state table. `not <state>` is what the state's tree does not hold for.
 * Undefined: a state of presence that nothing nearer than its row tells (the runner then looks at
 * the page as a person would, by the visibility settings), a state nothing says how to tell, or a
 * slot the engine cannot run.
 */
export function stateTree(
  st: string,
  type: string | undefined,
  variant?: string,
  holds?: Holds,
  notes?: SlotNote[],
): PageTree | undefined {
  if (st.startsWith('not ')) {
    const arg = stateTree(st.slice(4), type, variant, holds, notes);
    return arg ? { op: 'not', arg } : undefined;
  }
  const own = (v?: string) => {
    const s = stateShows(st, type, v);
    if (s) notes?.push({ state: st, from: s.from });
    return s ? slotTree(s.value) : !ofPresence(st) && stateRow(st)?.filter ? builtinTree(st) : undefined;
  };
  if (variant) return own(variant);
  const base = own();
  const vs = type ? variantsOf(type, holds) : [];
  const special = vs.filter((v) => slotOf(type, 'states', st, v.name)?.from.includes(' variant '));
  if (!special.length) return base;
  // First match decides an element's variant: variant k holds for what matches its find rule and
  // none before it; what matches no variant uses the type's meaning.
  const finds = vs.map((v) => pageTreeOf(v.find));
  if (finds.some((f) => !f)) return base;
  const args: PageTree[] = [];
  vs.forEach((v, k) => {
    const pred = special.includes(v) ? own(v.name) : base;
    if (!pred) return;
    const before = finds.slice(0, k) as PageTree[];
    args.push({
      op: 'and',
      args: [
        finds[k]!,
        ...(before.length ? [{ op: 'not' as const, arg: { op: 'or' as const, args: before } }] : []),
        pred,
      ],
    });
  });
  if (base)
    args.push({ op: 'and', args: [{ op: 'not', arg: { op: 'or', args: finds as PageTree[] } }, base] });
  return { op: 'or', args };
}

/** A locator chained on `loc` keeping only the elements the tree holds for (a "self" filter). */
export function keep(loc: Locator, tree: PageTree): Locator {
  return loc.locator(`pb=${JSON.stringify({ ...tree, self: true })}`);
}
