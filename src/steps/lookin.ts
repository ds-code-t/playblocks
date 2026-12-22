// Where a thing is looked for: in the place a context gives, by itself (a type that looks anywhere, the
// whole page, an element held), or, where nothing says, in the page's Main Area. The finder asks it
// for a step, the naming engine for the name it writes.
import { type Description, getCategory, typeTags } from '../element-types/index.ts';
import { type Node, parseQuery } from '../select/index.ts';
import { type Query, query, type Snapshot, type SNode, thingQuery } from '../snapshot/index.ts';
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

/** Whether a thing is looked for in an element held (`the "OK" Button in {{order}}`). */
export const inHeld = (t: Description): boolean => t.context.some((c) => c.rel === 'in' && !!c.target.held);

/**
 * Whether a thing says itself where it is looked for: a type that looks anywhere, the Main Area, the whole
 * page, an element held; or what it is placed by says so (`above the "Save" Button in the Default Context`).
 */
export const saysWhere = (t: Description): boolean =>
  !!t.held ||
  inHeld(t) ||
  looksAnywhere(t) ||
  /^main area$/i.test(t.category ?? '') ||
  typeTags(t.category).includes('context') ||
  t.context.some((c) => c.rel !== 'contains' && (c.rel === 'in' || !c.target.held) && saysWhere(c.target));

/** A type that looks anywhere (Loading, dialogs, pop-ups): no context narrows it. */
export const looksAnywhere = (t: Description): boolean =>
  !!t.category && getCategory(t.category)?.where === 'anywhere';
