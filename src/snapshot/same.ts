// Identity: is this the same element as before? One check, used wherever an element must be the
// same one over time (`it` after a step, a loop over rows that change, a retry, the flip book's
// frames, a snapshot delta), in Node over a snapshot and in the page over live elements (its source
// is put into the page as it is, so it imports nothing). Dan, 2026-12-17:
//
//   1. the same live element, still there (DevTools' backend node id, or the element itself in the
//      page); where its item has a key, the key must agree, since a virtual list reuses an element
//      for another row;
//   2. its id: its own (a test id, an id, an AutomationId, a desktop path), its item's key (a
//      row's data-id), or the key of the nearest container holding it;
//   3. otherwise its own description as it was: what it is, its name, its text and, for one of
//      several lookalikes, the item it is in. One match is it; several are refused; none, it is gone.
//
// Nothing is guessed: no similarity score finds an element (a score only names the closest one in
// a failure message).

/** The attributes that key a row, list item or card (its item's key). */
export const KEY_ATTRS = [
  'data-key',
  'data-row-key',
  'data-rowid',
  'row-id',
  'aria-rowindex',
  'data-rowindex',
  'data-id',
];
/** The attributes that name one element by default (a profile may trust others); a name is not unique. */
export const ID_ATTRS = ['data-testid', 'data-test', 'data-qa', 'id', 'automationid', 'name'];

/** What says which element it is, read from a snapshot node or a live element. */
export interface SameFacts {
  /** The live element: DevTools' backend node id (a snapshot) or an index into the candidates (the page). */
  live?: string;
  /** Its own ids, by attribute (each meant to be unique): data-testid, id, automationid, a desktop path. */
  ids: Record<string, string>;
  /** Its item's key (`data-id=7` on its row), when it is in a row, list item or card. */
  key?: string;
  /** It is the item itself (the row), whose own text may change while its key holds. */
  item?: boolean;
  /** The key of the nearest container holding it (`data-key=c1`). */
  anchor?: string;
  tag: string;
  role: string;
  name: string;
  text: string;
  /** For one of several lookalikes: the text of the item it is in, less its own. */
  context?: string;
  /** For one of several lookalikes: the titled section it is in. */
  section?: string;
  /** Not drawn: a hidden copy is never the element that was on screen. */
  hidden?: boolean;
}

/** Which candidate is the element, and by which link of the chain; or several; or none. */
export type SameAnswer =
  | { at: number; by: 'live' | 'id' | 'key' | 'anchor' | 'query' }
  | { several: number[] }
  | { none: true };

export function sameOf(want: SameFacts, cands: SameFacts[]): SameAnswer {
  const only = (pred: (c: SameFacts) => boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < cands.length; i++) if (pred(cands[i])) out.push(i);
    return out;
  };
  const shown = (c: SameFacts) => !(c.hidden && !want.hidden);
  // 1. The same live element, its item's key agreeing.
  if (want.live !== undefined) {
    const at = cands.findIndex((c) => c.live === want.live);
    if (at >= 0 && shown(cands[at]) && !(want.key && cands[at].key && cands[at].key !== want.key))
      return { at, by: 'live' };
  }
  // 2. Its own id, its item's key, the nearest container's key.
  for (const [a, v] of Object.entries(want.ids)) {
    const hits = only((c) => c.ids[a] === v && shown(c));
    if (hits.length === 1) return { at: hits[0], by: 'id' };
  }
  const same = (c: SameFacts) => c.tag === want.tag && c.role === want.role && shown(c);
  if (want.key) {
    const hits = only((c) => same(c) && c.key === want.key && (!!want.item || c.name === want.name));
    if (hits.length === 1) return { at: hits[0], by: 'key' };
  }
  if (want.anchor) {
    // A container's plain id that changed only in its numbers (`sec_3` to `sec_7`, a platform's
    // counter on each render) is the same container; explicit keys (data-key and the rest) must match.
    const digitless = (k: string) => (k.startsWith('id=') ? k.replace(/\d+/g, '#') : k);
    const at = digitless(want.anchor);
    const hits = only(
      (c) =>
        same(c) && !!c.anchor && digitless(c.anchor) === at && c.name === want.name && c.text === want.text,
    );
    if (hits.length === 1) return { at: hits[0], by: 'anchor' };
  }
  // 3. Its own description as it was.
  const hits = only(
    (c) =>
      same(c) &&
      c.name === want.name &&
      c.text === want.text &&
      (want.context === undefined || c.context === want.context) &&
      (want.section === undefined || c.section === want.section),
  );
  if (hits.length === 1) return { at: hits[0], by: 'query' };
  if (hits.length > 1) return { several: hits };
  return { none: true };
}
