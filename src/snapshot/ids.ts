// Ids in the frame: a page's shadow roots each have ids of their own, and the frame writes every
// root's elements into one document, so an element inside a shadow root that has an id, or names
// one, carries the root's host (`data-pb-scope`). An id is looked up where the element naming it
// sits, as the browser looks it up.

/** The attribute naming the shadow root an element sits in (its host's ref). */
export const SCOPE_ATTR = 'data-pb-scope';

/** Attributes that hold an id or name one: an element carrying any of them is given its scope. */
export const ID_SCOPED =
  /^(id|for|list|form|headers|anchor|popovertarget|commandfor|aria-(labelledby|describedby|controls|owns|errormessage|activedescendant|details|flowto))$/i;

/** The shadow root an element of the frame sits in ('' for the document). */
const scopeOf = (el: Element): string => el.getAttribute(SCOPE_ATTR) ?? '';

/** The element an id names, seen from an element: in the same shadow root, as the browser resolves it. */
export function byIdFrom(from: Element, id: string): Element | null {
  const root = from.getRootNode?.() as (Document & { host?: Element }) | undefined;
  // A live page's shadow root resolves its own ids.
  if (root && root !== from.ownerDocument && typeof root.getElementById === 'function')
    return root.getElementById(id);
  const scope = scopeOf(from);
  const doc = from.ownerDocument;
  const first = doc.getElementById(id);
  if (!first || scopeOf(first) === scope) return first;
  for (const c of doc.querySelectorAll('[id]'))
    if (c.getAttribute('id') === id && scopeOf(c) === scope) return c;
  return null;
}

/** Every element whose attribute `attr` names an element's id, in that element's shadow root. */
export function naming(el: Element, attr: string): Element[] {
  const id = el.getAttribute('id');
  if (!id) return [];
  const scope = scopeOf(el);
  return [...el.ownerDocument.querySelectorAll(`[${attr}]`)].filter(
    (x) => scopeOf(x) === scope && (x.getAttribute(attr) ?? '').split(/\s+/).includes(id),
  );
}
