// Where a thing is looked for: in the place a context gives, by itself (a type that looks anywhere, the
// whole page, an element held), or, where nothing says, in the page's Main Area. The finder asks it
// for a step, the naming engine for the name it writes.
import { type Description, getCategory, typeTags } from '../element-types/index.ts';
import { placesThing, type Thing } from '../lexicon/index.ts';
import { type Node, parseQuery } from '../select/index.ts';
import { opensOf, type Query, query, type Snapshot, type SNode, thingQuery } from '../snapshot/index.ts';
import { profilesOn } from './packs.ts';

/** A query as a tree: one given as text is read as text. */
export const asNode = (q: Query): Node => (typeof q === 'string' ? parseQuery(q) : q);
/** A query inside another (`>>`). */
export const within = (scope: Query, inner: Query): Query => ({
  op: 'within',
  scope: asNode(scope),
  inner: asNode(inner),
});

/** The Main Area of a frame, where the project, a profile or a built-in profile its page switches on defines one and it shows. */
export function mainAreaOf(snap: Snapshot): SNode | undefined {
  if (!getCategory('Main Area') && !profilesOn(snap).mainArea) return undefined;
  const area = thingQuery({ category: 'Main Area', exact: true, states: [], context: [] });
  const hit = query(snap, area, { mode: 'human' })[0];
  return hit && snap.node(hit.ref);
}

/**
 * A query asked in the Main Area: in it, and in the lists and the menus that something in it has open,
 * which a page often draws at the end of its body.
 */
export function inMainArea(snap: Snapshot, main: SNode, q: Query): Query {
  const opened = snap.nodes
    .filter((n) => n.states.includes('expanded') && main.el.contains(n.el))
    .flatMap(opensOf)
    .filter((list) => !main.el.contains(list) && !list.contains(main.el))
    .map((list) => {
      // A list said to a screen reader alone has no size: the one drawn stands round it.
      let e = list;
      while (snap.byEl.get(e)?.level === 'hidden' && e.parentElement && !e.parentElement.contains(main.el))
        e = e.parentElement;
      return snap.byEl.get(e);
    });
  const places = [...new Set([main, ...opened])].flatMap((n) => (n ? [parseQuery(`ref=${n.ref}`)] : []));
  return within(places.length > 1 ? { op: 'or', args: places } : places[0]!, q);
}

/** Whether a thing is looked for in an element held (`the "OK" Button in {{order}}`). */
export const inHeld = (t: Description): boolean => t.context.some((c) => c.rel === 'in' && !!c.target.held);

/** Whether a thing is said to be in the page, whole (`the "Save" Button in the Page`): no place the line looks in narrows that. */
export const inWholePage = (t: Description): boolean =>
  t.context.some((c) => c.rel === 'in' && typeTags(c.target.category).includes('context'));

/** A type that looks anywhere (Loading, dialogs, pop-ups): no context narrows it. */
export const looksAnywhere = (t: Pick<Description, 'category'>): boolean =>
  !!t.category && getCategory(t.category)?.where === 'anywhere';

/** Whether it is looked for all over the place by itself: a type that looks anywhere, the Main Area, the whole page, or its line says so. */
const byItself = (t: Pick<Description, 'category' | 'everywhere'>): boolean =>
  !!t.everywhere ||
  looksAnywhere(t) ||
  /^main area$/i.test(t.category ?? '') ||
  typeTags(t.category).includes('context');

/**
 * Whether a thing says itself where it is looked for: a type that looks anywhere, the Main Area, the whole
 * page, an element held; or what it is placed by says so (`above the "Save" Button in the Default Context`).
 */
export const saysWhere = (t: Description): boolean =>
  !!t.held ||
  inHeld(t) ||
  byItself(t) ||
  t.context.some((c) => c.rel !== 'contains' && (c.rel === 'in' || !c.target.held) && saysWhere(c.target));

/** The same of a thing as the evaluator has it, which asks the finder for its type and its name alone. */
export const thingSaysWhere = (t: Thing): boolean =>
  byItself({ category: t.type, everywhere: t.everywhere }) ||
  t.filters.some(
    (f) =>
      f.kind === 'couple' &&
      !f.not &&
      placesThing(f.word, true) &&
      (f.object.kind === 'list' ? f.object.items : [f.object, ...(f.and ? [f.and] : [])]).some((o) =>
        // What is no thing by now was found before: what a name keeps, `it`.
        o.kind === 'thing' ? thingSaysWhere(o) : f.word === 'in',
      ),
  );
