// Contexts in front of a line (`in the "Lines" Group and above the Table, …`, `not in the "Ads"
// Section, …`): where the phrases after them look, one way on a page and in an app. An area is a
// scope of the finder (several joined by and: any of them; by or: the first that is there); a place
// (under, above, near) is a relation each description gets; an area or a place with not is a
// relation no match may have. Each is the element found, held by its identity (`held.ts`), so a phrase
// that changes what it was told by leaves the ones after it where they were. Nothing is written into
// the app.
import type { Description } from '../element-types/index.ts';
import type { DriverState } from './finder.ts';
import { listOf, type StepAction, type Target } from './grammar.ts';
import { type HeldNode, heldQuery, heldThing } from './held.ts';
import { atKept, type FindsKept, namedIn, thoseThere, togetherToLookIn, typeOfNamed } from './named.ts';

/** What contexts need of where the line runs. `H` is what is kept of an anchor there. */
interface ContextPlace<H> extends FindsKept {
  /**
   * An anchor, waited for: a context fails here when it is not there; what covers it does not
   * matter. The element it is, and what is kept of it.
   */
  at(t: Target): Promise<{ place: HeldNode; held: H }>;
  /** The place in the list of the first of these that is there, waited for. */
  first(ts: Target[]): Promise<number>;
  /** What an anchor only the evaluator reads finds (`in the Row with a Cell that is 5, …`), waited for and held. */
  read(a: StepAction): Promise<HeldNode[]>;
}

/** One thing a context is to, and the element it is where that is held already. */
interface Anchor {
  item: StepAction;
  x: Target;
  place?: HeldNode;
}

/** What a context is to: its things, each a description, or the element a name or the evaluator gives. */
async function anchorsOf<H>(item: StepAction, p: ContextPlace<H>): Promise<Anchor[]> {
  const held = (place: HeldNode, type?: string): Anchor => ({ item, x: heldThing(place, type), place });
  const q = item.lex?.query;
  const ref = q?.kind === 'value' && q.quote === 'template' && !q.slot ? q.text : undefined;
  // What a name keeps together is a place as all of it is.
  const each = item.relation ? undefined : togetherToLookIn(ref);
  if (each) {
    const there = await thoseThere(each, p);
    return there.map((one) => held(one.held, one.type));
  }
  const kept = namedIn(ref);
  if (kept) return [held(await p.named(kept), typeOfNamed(kept))];
  if (q) return (await p.read(item)).map((n) => held(n));
  const out: Anchor[] = [];
  for (const t of listOf(item.target)?.items ?? [item.target!]) out.push({ item, x: await atKept(t, p) });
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
  const areas: { place: HeldNode; held?: H }[] = [];
  const placed: Description['context'] = [];
  const apart: Description['context'] = [];
  let by = list.by;
  let anchors: Anchor[] = [];
  for (const item of list.items) {
    const l = listOf(item.target);
    if (l && list.items.length === 1) by = l.joined === 'or' || l.quantifier === 'any' ? 'or' : 'and';
    anchors.push(...(await anchorsOf(item, p)));
  }
  // Areas joined by or: the first that is there, and nothing is asked of the others.
  if (by === 'or' && anchors.length > 1 && anchors.every(({ item }) => !item.not && !item.relation))
    anchors = [anchors[await p.first(anchors.map(({ x }) => x))]];
  for (const { item, x, place } of anchors) {
    // Of those that are held the page is asked for one alone, the first the line looks in.
    const found = place && (areas.length || item.relation || item.not) ? { place } : await p.at(x);
    const target = heldThing(found.place, 'it' in x ? undefined : (x as Description).category);
    if (item.relation) {
      const rel = item.relation === 'under' ? 'below' : item.relation;
      (item.not ? apart : placed).push({ rel, target });
    } else if (item.not) apart.push({ rel: 'in', target });
    else areas.push(found);
  }
  const state: DriverState = {
    ...before,
    prev: undefined,
    with: [...(before.with ?? []), ...placed],
    apart: [...(before.apart ?? []), ...apart],
    from: { ...before, prev: undefined },
  };
  if (!areas.length) return { state };
  const scopes = areas.map(({ place }) => heldQuery(place));
  state.scope = by === 'or' || areas.length === 1 ? scopes[0] : { op: 'or', args: scopes };
  return { state, area: areas[0].held };
}
