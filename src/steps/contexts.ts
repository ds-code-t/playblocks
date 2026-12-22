// Contexts in front of a line (`in the "Lines" Group and above the Table, …`, `not in the "Ads"
// Section, …`): where the phrases after them look, one way on a page and in an app. An area is a
// scope of the finder (several joined by and: any of them; by or: the first that is there); a place
// (under, above, near) is a relation each description gets; an area or a place with not is a
// relation no match may have. Nothing is written into the app.
import type { Description } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import { parseQuery } from '../select/index.ts';
import type { Query } from '../snapshot/index.ts';
import { namedElement } from '../data/index.ts';
import type { DriverState } from './finder.ts';
import { listOf, type StepAction, type Target } from './grammar.ts';
import { type HeldNode, heldThing } from './held.ts';
import { atKept, namedIn, type NamedTarget } from './named.ts';

/** What contexts need of where the line runs. `H` is what is kept of an anchor there. */
interface ContextPlace<H> {
  /**
   * An anchor, waited for: a context fails here when it is not there; what covers it does not
   * matter. The query that names it, and what is kept of it.
   */
  at(t: Target): Promise<{ q: Query; held: H }>;
  /** The place in the list of the first of these that is there, waited for. */
  first(ts: Target[]): Promise<number>;
  /** An element kept under a name, held. */
  named(ref: NamedTarget): Promise<HeldNode>;
  /** What an anchor only the evaluator reads finds (`in the Row with a Cell that is 5, …`), waited for and held. */
  read(a: StepAction): Promise<HeldNode[]>;
}

/** What a context is to: its things, each a description, or the element a name or the evaluator gives. */
async function anchorsOf<H>(item: StepAction, p: ContextPlace<H>): Promise<Target[]> {
  const q = item.lex?.query;
  const kept = q?.kind === 'value' && q.quote === 'template' && !q.slot ? namedIn(q.text) : undefined;
  if (kept) return [heldThing(await p.named(kept), namedElement(kept.$named)?.type)];
  if (q) return (await p.read(item)).map((n) => heldThing(n));
  const out: Target[] = [];
  for (const t of listOf(item.target)?.items ?? [item.target!]) out.push(await atKept(t, (r) => p.named(r)));
  return out;
}

/**
 * The state the phrases after a line's contexts run in, and what was kept of the area they look in,
 * if there is one.
 */
export async function contextsOf<H>(
  list: NonNullable<StepAction['contexts']>,
  before: DriverState,
  p: ContextPlace<H>,
): Promise<{ state: DriverState; area?: H }> {
  const areas: { q: Query; held: H }[] = [];
  const placed: Description['context'] = [];
  const apart: Description['context'] = [];
  let by = list.by;
  let anchors: { item: StepAction; x: Target }[] = [];
  for (const item of list.items) {
    const l = listOf(item.target);
    if (l && list.items.length === 1) by = l.joined === 'or' || l.quantifier === 'any' ? 'or' : 'and';
    for (const x of await anchorsOf(item, p)) anchors.push({ item, x });
  }
  // Areas joined by or: the first that is there, and nothing is asked of the others.
  if (by === 'or' && anchors.length > 1 && anchors.every(({ item }) => !item.not && !item.relation))
    anchors = [anchors[await p.first(anchors.map(({ x }) => x))]];
  for (const { item, x } of anchors) {
    const found = await p.at(x);
    const d: Description | undefined = 'it' in x ? undefined : (x as Description);
    if (item.relation) {
      if (!d) throw new PbError('E_INPUT', `"${item.relation} it" needs a description of what it is`);
      const c = { rel: item.relation === 'under' ? ('below' as const) : item.relation, target: d };
      (item.not ? apart : placed).push(c);
    } else if (item.not) {
      if (!d) throw new PbError('E_INPUT', '"not in it" needs a description of what it is');
      apart.push({ rel: 'in', target: d });
    } else areas.push(found);
  }
  const state: DriverState = {
    ...before,
    prev: undefined,
    with: [...(before.with ?? []), ...placed],
    apart: [...(before.apart ?? []), ...apart],
    from: { scope: before.scope, with: before.with, apart: before.apart },
  };
  if (!areas.length) return { state };
  const one = by === 'or' || areas.length === 1;
  state.scope = one
    ? areas[0].q
    : { op: 'or', args: areas.map((x) => (typeof x.q === 'string' ? parseQuery(x.q) : x.q)) };
  return { state, area: areas[0].held };
}
