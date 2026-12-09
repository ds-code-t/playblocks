// One predicate for filters and checks (batch 10, G140; Dan, voice, 2026-12-07 10:04 to 10:12,
// locked): a check is a filter on the step's element, using the matched variant's definition, then
// an assertion on what is left. Every state and comparison word is one layered slot lookup
// (`slotOf` in src/describe/categories.ts): the matched variant, then the type, then the default
// element, each by source. An empty slot uses the built-in meaning, the in-page `state` operand.
import type { Locator } from '@playwright/test';
import {
  type Category,
  type Description,
  customCategory,
  getCategory,
  type Holds,
  narrowCategory,
  slotOf,
  variantsOf,
} from '../describe/index.ts';
import { type PageTree, pageTreeOf } from './pagequery.ts';

/** The type a description names, narrowed to its variant when one is joined to it (G138). */
export function categoryOf(d: Description, holds?: Holds): Category | undefined {
  if (!d.category) return undefined;
  return d.variant
    ? narrowCategory(d.category, d.variant, holds)
    : (getCategory(d.category, holds) ?? (d.custom ? customCategory(d.category) : undefined));
}

/** States whose built-in meaning is visibility: they keep their own code unless a type's slot says. */
export const SHOWN_STATES = new Set(['visible', 'displayed', 'invisible', 'hidden', 'present']);

const QUERY_LIKE =
  /^(css|xpath1?|text|role|words|severity|color|colour|bg)[=:]|^\(|^\/|^@|\s(AND|OR|NOT)\s|>>/;

/**
 * A slot's value as a page tree: `builtin:<state>` names a built-in meaning (Option's displayed is
 * `builtin:pickable`), a query is a query, anything else a CSS selector (as type states were).
 */
export function slotTree(value: string): PageTree | undefined {
  const v = value.trim();
  const b = /^builtin:(\S+)$/.exec(v);
  if (b) return { op: 'operand', o: { k: 'state', s: b[1] } };
  if (QUERY_LIKE.test(v)) return pageTreeOf(v);
  return { op: 'operand', o: { k: 'css', v } };
}

const builtinTree = (st: string): PageTree => ({ op: 'operand', o: { k: 'state', s: st } });

/** What the run log says about where a state's meaning came from (only when not built in). */
export interface SlotNote {
  state: string;
  from: string;
}

/**
 * The elements in state `st` for a description's type, as one page tree: the variant a step named
 * (G138), else per element the variant it matched first (each variant's slot, or the type's when
 * it has none), else the type's slot, else the built-in meaning. Undefined: a visibility state with
 * no slot anywhere (the caller keeps its own visibility code), or a slot the engine cannot run.
 */
export function stateTree(
  st: string,
  type: string | undefined,
  variant?: string,
  holds?: Holds,
  notes?: SlotNote[],
): PageTree | undefined {
  const own = (v?: string) => {
    const s = slotOf(type, 'states', st, v);
    if (s) notes?.push({ state: st, from: s.from });
    return s ? slotTree(s.value) : SHOWN_STATES.has(st) ? undefined : builtinTree(st);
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

/**
 * The variant an element matched first ("depending on", G138), by its find rule; undefined when the
 * type has no variants or the element matches none.
 */
export async function matchedVariant(el: Locator, type: string, holds?: Holds): Promise<string | undefined> {
  for (const v of variantsOf(type, holds)) {
    const t = pageTreeOf(v.find);
    if (!t) continue;
    const n = await keep(el.first(), t)
      .count()
      .catch(() => 0);
    if (n > 0) return v.name;
  }
  return undefined;
}
