// Which column of a table a thing stands in, and under which title. A table that tells its cells says it
// itself: by a cell's place in its row, the cells before it that take several columns or rows counted, or
// by the number a grid gives its columns. So a column that stays where it is while the others scroll away
// under it keeps what is its own, and so do the rows that went behind a head that stays. Only a list with
// no cells to ask is told by where its words are drawn.

export const TABLE = 'table, [role=table], [role=grid], [role=treegrid]';
export const ROW = 'tr, [role=row]';
const CELL = 'td, th, [role=cell], [role=gridcell], [role=columnheader], [role=rowheader]';

/** The element round one, out of a shadow root too. */
export const parentOf = (el: Element): Element | null =>
  el.parentElement ?? ((el.parentNode as ShadowRoot | null)?.host as Element | undefined) ?? null;

/** The table a title stands in; with no table markup (div grids, custom tags) the box a few levels up. */
export function tableOf(h: Element): Element {
  const t = h.closest(TABLE);
  if (t) return t;
  let a = h;
  for (let up = 0; up < 3; up++) {
    const p = parentOf(a);
    if (!p || p.tagName === 'BODY' || p.tagName === 'HTML') break;
    a = p;
  }
  return a;
}

/** Where a cell stands: its row, and its columns, `from` one to before another. */
interface Place {
  row: number;
  from: number;
  to: number;
  /** How its columns are known: the table's own count, the grid's numbers, or cells counted in a row of so many. */
  by: 'table' | 'number' | `${number} cells`;
}

const numberIn = (e: Element, attribute: string): number | undefined => {
  const n = Number.parseInt(e.getAttribute(attribute) ?? '', 10);
  return Number.isNaN(n) ? undefined : n;
};
const spanOf = (e: Element, attribute: string): number =>
  Math.max(1, numberIn(e, attribute) ?? numberIn(e, `aria-${attribute}`) ?? 1);

/** The cells of a table, not of a table in one of them, each with its place. */
function placesIn(table: Element): Map<Element, Place> {
  const places = new Map<Element, Place>();
  let row = -1;
  /** The nearest elements in one that a selector takes, in the order of the page. */
  const nearest = (e: Element, selector: string, found: Element[] = []): Element[] => {
    for (const c of e.children)
      if (c.matches(selector)) found.push(c);
      else if (!c.matches(TABLE)) nearest(c, selector, found);
    return found;
  };
  // A cell that takes several rows stands in the way of the rows under it, as far as its part of the table goes.
  let part: Element | null = null;
  let taken: number[] = [];
  for (const r of nearest(table, ROW)) {
    row++;
    if (r.parentElement !== part) [part, taken] = [r.parentElement, []];
    const cells = nearest(r, CELL);
    const native = r.tagName === 'TR';
    let numbered = false;
    let k = 0;
    const own = cells.map((cell): [Element, Place] => {
      const number = numberIn(cell, 'aria-colindex');
      if (number !== undefined) [numbered, k] = [true, number - 1];
      else while ((taken[k] ?? 0) > 0) k++;
      const from = k;
      k += spanOf(cell, 'colspan');
      return [cell, { row, from, to: k, by: numbered ? 'number' : 'table' }];
    });
    taken = Array.from({ length: Math.max(taken.length, k) }, (_, i) => Math.max(0, (taken[i] ?? 0) - 1));
    for (const [cell, place] of own) {
      const down = cell.getAttribute('rowspan') === '0' ? Number.POSITIVE_INFINITY : spanOf(cell, 'rowspan');
      for (let i = place.from; i < place.to; i++) taken[i] = Math.max(taken[i], down - 1);
      if (!native && place.by === 'table') place.by = `${k} cells`;
      places.set(cell, place);
    }
  }
  return places;
}

interface Drawn {
  left: number;
  top: number;
  right: number;
  width: number;
}

/** What stands under a column's title, asked of many elements of a page: each table is read once. */
export function columns(box: (e: Element) => Drawn | undefined) {
  const tables = new Map<Element, Map<Element, Place>>();
  const placeIn = (table: Element, e: Element): Place | undefined => {
    let places = tables.get(table);
    if (!places) tables.set(table, (places = placesIn(table)));
    for (let x: Element | null = e; x && x !== table; x = x.parentElement)
      if (places.has(x)) return places.get(x);
    return undefined;
  };
  /** Whether it is under the title by the table's own word; unset where the table does not say. */
  const told = (title: Element, e: Element): boolean | undefined => {
    const table = title.closest(TABLE);
    const t = table && placeIn(table, title);
    const c = table && placeIn(table, e);
    if (!t || !c || t.by !== c.by) return undefined;
    // A cell over two columns stands under both, one over more under the title in its middle.
    const middle = (c.from + c.to - 1) / 2;
    return c.row > t.row && middle >= t.from - 0.5 && middle <= t.to - 0.5;
  };
  const drawnUnder = (title: Drawn, e: Drawn): boolean => {
    const middle = e.left + e.width / 2;
    return middle >= title.left - 2 && middle <= title.right + 2 && e.top >= title.top - 2;
  };
  /** Whether an element that is drawn stands in the column of a title, under it. */
  return (title: Element, e: Element): boolean => {
    const [t, b] = [box(title), box(e)];
    return !!t && !!b && !title.contains(e) && !e.contains(title) && (told(title, e) ?? drawnUnder(t, b));
  };
}
