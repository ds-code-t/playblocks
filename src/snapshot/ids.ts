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

/**
 * The ids and labels of a document that is not changed meanwhile, each found in one walk of it the
 * first time it is asked for, so a page of thousands of fields is not searched once for each.
 */
export class IdBook {
  readonly #doc: Document;
  #ids?: Map<string, Element>;
  #for?: Map<string, Element[]>;

  constructor(doc: Document) {
    this.#doc = doc;
  }

  /** The element an id names, seen from an element: as `byIdFrom` finds it. */
  byId(from: Element, id: string): Element | undefined {
    if (!this.#ids) {
      this.#ids = new Map();
      for (const el of this.#doc.querySelectorAll('[id]')) {
        const key = `${scopeOf(el)} ${el.getAttribute('id')}`;
        if (!this.#ids.has(key)) this.#ids.set(key, el);
      }
    }
    return this.#ids.get(`${scopeOf(from)} ${id}`);
  }

  /** Every label that names an element by its id, in its shadow root. */
  labelsOf(el: Element): Element[] {
    const id = el.getAttribute('id');
    if (!id) return [];
    if (!this.#for) {
      this.#for = new Map();
      for (const l of this.#doc.querySelectorAll('label[for]'))
        for (const named of (l.getAttribute('for') ?? '').split(/\s+/)) {
          const key = `${scopeOf(l)} ${named}`;
          const list = this.#for.get(key);
          if (list) list.push(l);
          else this.#for.set(key, [l]);
        }
    }
    return this.#for.get(`${scopeOf(el)} ${id}`) ?? [];
  }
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
