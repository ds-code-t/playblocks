// Which column of a table a thing stands in, and under which title. A table that tells its cells says it
// itself: by a cell's place in its row, the cells before it that take several columns or rows counted, or
// by the number a grid gives its columns. So a column that stays where it is while the others scroll away
// under it keeps what is its own, and so do the rows that went behind a head that stays. Titles in a table
// of their own, which stays while the one with the rows scrolls (Ant Design, Kendo), are that one's: the one
// drawn right under them, whatever else stands around. Only a list with no cells to ask is told by where its
// words are drawn.

import { ATTR } from './model.ts';

export const TABLE = 'table, [role=table], [role=grid], [role=treegrid]';
export const ROW = 'tr, [role=row]';
export const CELL = 'td, th, [role=cell], [role=gridcell], [role=columnheader], [role=rowheader]';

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

const TITLES = 'th, [role=columnheader]';
const VALUES = 'td:not([role=columnheader]), [role=cell], [role=gridcell]';
/** Where an element is drawn: its left and top, its width and height; none where the page says no places. */
const drawnAt = (e: Element): number[] | undefined => e.getAttribute(ATTR.box)?.split(',').map(Number);
/** Drawn at no height: a title kept for its width alone, whose words nobody sees. */
const flat = (e: Element): boolean => Number(drawnAt(e)?.[3]) < 2;
/**
 * The titles of a table's columns: none of a table in one of its cells, no row's own, and none that is there
 * only to say how wide its column is.
 */
const titlesIn = (table: Element): Element[] =>
  [...table.querySelectorAll(TITLES)].filter(
    (t) =>
      (!table.matches(TABLE) || t.closest(TABLE) === table) &&
      !t.matches('[scope=row], [scope=rowgroup]') &&
      !t.closest('[aria-hidden=true]') &&
      !flat(t),
  );
/** How far up from a table of titles alone the table of its rows is looked for. */
const APART = 5;
/** What is not drawn: a grid keeps rows for itself that nobody sees. */
const UNDRAWN = `[${ATTR.display}="none"]`;
const FIELDS = 'input, select, textarea';
/** What a person presses. */
const PRESSED = 'a, button, [role=button]';
/** What an element says itself, without what a field in it offers to choose from and the signs beside that (`~`, `x`). */
function says(e: Element): string {
  if (!e.querySelector(FIELDS)) return (e.textContent ?? '').trim();
  const words = (n: Node): string =>
    n.nodeType === 3
      ? (n.textContent ?? '')
      : n.nodeType === 1 && !(n as Element).matches(FIELDS) && !isSign(n as Element)
        ? [...n.childNodes].map(words).join(' ')
        : '';
  return words(e).trim();
}
const isSign = (e: Element): boolean => e.matches(PRESSED) && (e.textContent ?? '').trim().length < 2;
/**
 * Whether what holds a cell's row is the head of its table: it holds titles, and beside them nothing but what
 * filters their columns, and the rows stand elsewhere. A table whose rows all are fields to fill in has no such.
 */
function isHead(part: Element): boolean {
  if (part.tagName === 'THEAD') return true;
  const own = [...part.querySelectorAll(VALUES)];
  if (!part.querySelector(TITLES) || own.some(says)) return false;
  const all = part.closest(TABLE)?.querySelectorAll(VALUES) ?? [];
  return part.tagName !== 'TBODY' || all.length > own.length;
}
/** As wide as a scrollbar is at most: how far a head and an empty table under it may differ. */
const SCROLLBAR = 20;
/** Whether two tables are drawn as wide as each other, from the same place at the left. */
function alongside(a: Element, b: Element): boolean {
  const [[ax, , aw], [bx, , bw]] = [a, b].map((e) => drawnAt(e) ?? []);
  return Math.abs(ax - bx) <= SCROLLBAR && Math.abs(aw - bw) <= SCROLLBAR;
}
/** A part of a table: what holds some of its rows, or the table itself. */
const PART = `thead, tbody, tfoot, [role=rowgroup], ${TABLE}`;
/** How far under a head its rows may begin: a border or two. */
const SEAM = 4;
/** From where to where some cells are drawn; none where the page says no places. */
interface Extent {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
function extentOf(cells: Element[]): Extent | undefined {
  let all: Extent | undefined;
  for (const c of cells) {
    const [x, y, w, h] = drawnAt(c) ?? [];
    if (x === undefined) continue;
    all ??= { left: x, top: y, right: x + w, bottom: y + h };
    all.left = Math.min(all.left, x);
    all.top = Math.min(all.top, y);
    all.right = Math.max(all.right, x + w);
    all.bottom = Math.max(all.bottom, y + h);
  }
  return all;
}
/** Whether rows begin right under a head, or behind it as they scroll: not further down, over it, nor beside it. */
const follows = (rows: Extent | undefined, head: Extent | undefined): boolean =>
  !rows ||
  !head ||
  (rows.top <= head.bottom + SEAM &&
    rows.bottom >= head.bottom - SEAM &&
    rows.left < head.right &&
    head.left < rows.right);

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

/** How many columns some cells stand in. One over several may say more of them than there are (a row's details). */
const across = (cells: Iterable<[Element, Place]>): number => {
  let all = 0;
  for (const [, p] of cells) if (p.to - p.from === 1) all = Math.max(all, p.to);
  return all;
};

/**
 * The table with the rows of one that holds titles alone: the one drawn right under it, whatever else stands
 * around, with as many columns and no titles of its own, or with no rows yet, where it is as wide; undefined for
 * every other table. With its titles a head may hold fields to filter by, and one more title that says nothing,
 * over the scrollbar of the rows; and the rows may have the same titles once more, out of sight behind the head.
 * Only such rows may stand before their head in the page, which is then drawn over them (Handsontable): a line of
 * totals marked up as titles has none.
 */
function rowsOf(
  titles: Element,
  placesOf: (table: Element) => Map<Element, Place>,
  tablesIn: (e: Element) => Element[],
  extentOfTable: (table: Element) => Extent | undefined,
): Element | undefined {
  // Fields to filter by stand among the titles: all in a `thead`, elsewhere one row of them that says
  // nothing, in the part the titles are in. Any other fields are typed into the table's own rows.
  const part = titles.querySelector(TITLES)?.closest(PART);
  const filters = (c: Element): boolean =>
    !!c.closest('thead') || (c.closest(PART) === part && !!c.querySelector(FIELDS) && !says(c));
  // A table with rows of its own is told by its first cell, before it is read.
  const cell = titles.querySelector(VALUES);
  if (cell?.closest(TABLE) === titles && !cell.closest(UNDRAWN) && !filters(cell)) return undefined;
  const cellsOf = (table: Element) => [...placesOf(table)].filter(([c]) => !c.closest(UNDRAWN));
  const all = cellsOf(titles);
  const own = all.filter(([c]) => c.matches(TITLES) || !filters(c));
  if (!own.length || !own.every(([c]) => c.matches(TITLES))) return undefined;
  const typed = new Set(all.filter(([c]) => !c.matches(TITLES) && !c.closest('thead')).map(([, p]) => p.row));
  if (typed.size > 1) return undefined;
  const wide = across(own);
  const spare = own.every(([c, p]) => p.to < wide || !says(c));
  const head = extentOf(all.map(([c]) => c));
  const words = (table: Element) => titlesIn(table).map(says).filter(Boolean).join('\n');
  const said = words(titles);
  const isUnder = (rows: Element, before: boolean): boolean => {
    // Where a table is drawn tells most of them apart, before their cells are read.
    if (rows === titles || !follows(extentOfTable(rows), head)) return false;
    // A head stays while its rows scroll, so the two are never side by side in one box where it holds fields.
    if (typed.size && titles.parentElement === rows.parentElement) return false;
    const cells = cellsOf(rows);
    const under = across(cells);
    // The table for rows there are none of yet is as wide as the titles.
    const none = !under && alongside(titles, rows);
    if (!none && under !== wide && !(spare && under === wide - 1)) return false;
    if ((before || titlesIn(rows).length) && words(rows) !== said) return false;
    return follows(extentOf(none ? [rows] : cells.map(([c]) => c)), head);
  };
  for (let a = parentOf(titles), up = 0; a && up < APART; a = parentOf(a), up++) {
    // Of two that stand side by side (a column that stays, and the rest), the one that begins where the head does;
    // and another head in the same place (a copy that stays as the page scrolls) only where no rows are there.
    const off = (rows: Element) =>
      Math.abs((extentOfTable(rows)?.left ?? 0) - (head?.left ?? 0)) +
      (rows.querySelector(VALUES) ? 0 : Number.MAX_SAFE_INTEGER);
    const there = tablesIn(a);
    const at = there.indexOf(titles);
    let found: Element | undefined;
    for (const [i, rows] of there.entries())
      if (isUnder(rows, i < at) && (!found || off(rows) < off(found))) found = rows;
    if (found) return found;
  }
  return undefined;
}

/** Two that a page moves together: one in a box that no person scrolls, and one that scrolls. */
interface Pair {
  still: Element;
  goes: Element;
}
/** Two things drawn in the same rows: tables one beside the other, from the same top to the same bottom. */
const inLine = (a: Extent | undefined, b: Extent | undefined): boolean =>
  !!a && !!b && Math.abs(a.top - b.top) <= SEAM && Math.abs(a.bottom - b.bottom) <= SEAM;
/** What a style hides, whose words nobody reads. */
const HIDDEN = `[${ATTR.hidden}="1"]`;
const isRead = (c: Element): boolean => !c.closest(HIDDEN) && !c.querySelector(HIDDEN) && !!says(c);

/** What a page moves together with a part of a table in a box that no person scrolls, asked of many boxes. */
export function movedTogether() {
  const { tableUnder, tablesIn, extentOfTable, placesOf } = columns(() => undefined);
  const inGrid = (grid: Element, box: Element): Pair | undefined => {
    if (!box.querySelector(TITLES)) return undefined;
    const titles = new Map<number, Element>();
    for (const [c, p] of placesOf(grid))
      if (c !== box && box.contains(c)) {
        if (c.matches(TITLES) && p.to === p.from + 1) titles.set(p.from, c);
      } else if (c.matches(VALUES) && titles.has(p.from)) return { still: titles.get(p.from)!, goes: c };
    return undefined;
  };
  return {
    /**
     * A head, and what stands under it wherever a person scrolls that: the table with the rows, where the titles
     * stand in one of their own; in a grid whose box holds its head alone, a cell of the same column.
     */
    across(table: Element, box: Element): Pair | undefined {
      if (!box.contains(table)) return inGrid(table, box);
      const rows = tableUnder(table);
      return rows === table ? undefined : { still: table, goes: rows };
    },
    /**
     * The tables beside one of columns that stay, with the same rows; and where one of them holds those columns
     * too, under it, each cell with the one there that it draws `again`.
     */
    beside(table: Element): { rows: Element[]; again?: [Element, Element][] } {
      for (let a = parentOf(table), up = 0; a && up < APART; a = parentOf(a), up++) {
        const rows = tablesIn(a).filter((t) => t !== table && inLine(extentOfTable(t), extentOfTable(table)));
        for (const t of rows) {
          const again = drawnOver(table, t);
          if (again) return { rows, again };
        }
        if (rows.length) return { rows };
      }
      return { rows: [] };
    },
  };
  /** The cells of a table that lies over another, each with the one it says again there: its first columns, or its last. */
  function drawnOver(table: Element, under: Element): [Element, Element][] | undefined {
    const [top, below] = [shownOf(table), shownOf(under)];
    if (!top || !below || top.left < below.left - SEAM || top.right > below.right + SEAM) return undefined;
    const at = new Map([...placesOf(under)].map(([c, p]) => [`${p.row} ${p.from}`, c]));
    const [few, all] = [table, under].map((t) => across(placesOf(t)));
    const own = [...placesOf(table)];
    if (few > all || !own.some(([c]) => isRead(c))) return undefined;
    // A head may hold one more title, over the scrollbar of the rows.
    for (const by of [0, all - few, all - few - 1]) {
      const pairs = own.map(([c, p]) => [c, at.get(`${p.row} ${p.from + by}`)] as const);
      const same = pairs.every(([c, o]) => !isRead(c) || (!!o && isRead(o) && says(o) === says(c)));
      if (same) return pairs.flatMap(([c, o]) => (o ? [[c, o] as [Element, Element]] : []));
    }
    return undefined;
  }
  /** What shows of a table sideways, in the box that cuts it off. */
  function shownOf(table: Element): Extent | undefined {
    const [own, box] = [table, table.closest(`[${ATTR.overflow}]`) ?? table].map(extentOfTable);
    return (
      own && box && { ...own, left: Math.max(own.left, box.left), right: Math.min(own.right, box.right) }
    );
  }
}

/**
 * The tables in an element, in the order of the page, but those in a cell of another there, and what only
 * says that the table in it is a grid.
 */
const beside = (a: Element, placesOf: (table: Element) => Map<Element, Place>): Element[] =>
  [...a.querySelectorAll(TABLE)].filter((t) => {
    const cell = t.parentElement?.closest(CELL);
    return (!cell || !a.contains(cell)) && (!t.querySelector(TABLE) || placesOf(t).size > 0);
  });

interface Drawn {
  left: number;
  top: number;
  right: number;
  width: number;
}

/** What stands under a column's title, asked of many elements of a page: each table is read once. */
export function columns(box: (e: Element) => Drawn | undefined) {
  const tables = new Map<Element, Map<Element, Place>>();
  const placesOf = (table: Element): Map<Element, Place> => {
    let places = tables.get(table);
    if (!places) tables.set(table, (places = placesIn(table)));
    return places;
  };
  const around = new Map<Element, Element[]>();
  const tablesIn = (a: Element): Element[] => {
    let there = around.get(a);
    if (!there) around.set(a, (there = beside(a, placesOf)));
    return there;
  };
  const extents = new Map<Element, Extent | undefined>();
  const extentOfTable = (table: Element): Extent | undefined => {
    if (!extents.has(table)) extents.set(table, extentOf([table]));
    return extents.get(table);
  };
  const apart = new Map<Element, Element | undefined>();
  /** The table whose columns a title is one of: its own, or the one with the rows where the titles stand apart. */
  const tableUnder = (title: Element): Element => {
    const table = title.matches(TABLE) ? title : tableOf(title);
    if (!apart.has(table))
      apart.set(table, table.matches(TABLE) ? rowsOf(table, placesOf, tablesIn, extentOfTable) : undefined);
    return apart.get(table) ?? table;
  };
  /** The tables that hold something under a title: its own, with what filters its column, and that of the rows. */
  const tablesUnder = (title: Element): Element[] => [
    ...new Set([title.matches(TABLE) ? title : tableOf(title), tableUnder(title)]),
  ];
  const placeIn = (table: Element, e: Element): Place | undefined => {
    const places = placesOf(table);
    for (let x: Element | null = e; x && x !== table; x = x.parentElement)
      if (places.has(x)) return places.get(x);
    return undefined;
  };
  /** Which table tells whether an element is under a title: the title's own where it stands there too. */
  const tableAt = (title: Element, e: Element): Element => {
    const own = title.closest(TABLE);
    return own?.contains(e) ? own : tableUnder(title);
  };
  const covers = (t: Place, c: Place): boolean => {
    // A cell over two columns stands under both, one over more under the title in its middle.
    const middle = (c.from + c.to - 1) / 2;
    return middle >= t.from - 0.5 && middle <= t.to - 0.5;
  };
  const parts = new Map<Element, boolean>();
  /** Whether a cell stands in the head of its table, where it is no cell of a column: it filters one. */
  const inHead = (cell: Element): boolean => {
    const part = cell.closest(ROW)?.parentElement;
    if (!part) return false;
    if (!parts.has(part)) parts.set(part, isHead(part));
    return parts.get(part)!;
  };
  const spans = new Map<Element, { from: number; to: number } | undefined>();
  /** From the first to the last column of a table with a title that says something, where there are several. */
  const titledSpan = (table: Element): { from: number; to: number } | undefined => {
    if (!spans.has(table)) {
      const at = titlesIn(table).flatMap((t) => (says(t) && placesOf(table).get(t)) || []);
      const [from, to] = [Math.min(...at.map((p) => p.from)), Math.max(...at.map((p) => p.to))];
      spans.set(table, at.some((p) => p.to < to) ? { from, to } : undefined);
    }
    return spans.get(table);
  };
  /** Whether it is under the title by the table's own word; unset where the table does not say. */
  const told = (title: Element, e: Element): boolean | undefined => {
    const table = title.closest(TABLE);
    const t = table && placeIn(table, title);
    const at = table && tableAt(title, e);
    const c = at && placeIn(at, e);
    if (!t || !c || t.by !== c.by) return undefined;
    // A cell of a table in one of its cells is that table's, and one that stands with titles alone is no
    // cell of their columns: what it holds to filter them by is.
    if (e.matches(CELL) && (!placesOf(at).has(e) || (at === table && tableUnder(title) !== table)))
      return false;
    if (at === table && e.matches(VALUES) && inHead(e)) return false;
    // One over every column that has a title is of none (`No data`, the details of a row), but of a title that is so too.
    const all = titledSpan(table);
    const over = (p: Place) => !!all && p.from <= all.from && p.to >= all.to;
    if (over(c) && !over(t)) return false;
    return (at !== table || c.row > t.row) && covers(t, c);
  };
  const drawnUnder = (title: Drawn, e: Drawn): boolean => {
    const middle = e.left + e.width / 2;
    return middle >= title.left - 2 && middle <= title.right + 2 && e.top >= title.top - 2;
  };
  /** Whether something is drawn over two more columns, from edge to edge: it is in none (`No rows` over a list). */
  const drawnAcross = (title: Element, e: Drawn): boolean =>
    titlesOver(tableOf(title)).filter((x) => {
      const o = x === title || !says(x) ? undefined : box(x);
      return !!o && o.left >= e.left - 2 && o.right <= e.left + e.width + 2;
    }).length > 1;
  /** Whether an element that is drawn stands in the column of a title, under it. */
  const under = (title: Element, e: Element): boolean => {
    const [t, b] = [box(title), box(e)];
    if (!t || !b || title.contains(e) || e.contains(title)) return false;
    return told(title, e) ?? (drawnUnder(t, b) && !drawnAcross(title, b));
  };
  /**
   * Whether it is a cell's own title: the one right over it, and not the one of a group of columns over that,
   * nor one of another table where its own has titles.
   */
  const titled = (title: Element, e: Element): boolean => {
    const its = e.closest(TABLE);
    const own = its ? titlesOver(its) : [];
    if ((own.length && !own.includes(title)) || !under(title, e)) return false;
    const table = title.closest(TABLE);
    const t = table && placeIn(table, title);
    const at = table && tableAt(title, e);
    const c = at && placeIn(at, e);
    if (!t || !c) return true;
    const named = says(title);
    return !titlesIn(table).some((x) => {
      const other = says(x) ? placeIn(table, x) : undefined;
      if (!other || !covers(other, c)) return false;
      // What stands under a title to filter its column is none, though it is marked up as one.
      return other.row > t.row ? at !== table || other.row < c.row : !named && other.row < t.row;
    });
  };
  const heads = new Map<Element, Element[]>();
  /** The titles of each table whose titles stand in one of their own, read once for all the tables around one. */
  const apartIn = new Map<Element, Map<Element, Element[]>>();
  const titlesApart = (table: Element): Element[] => {
    let top = table;
    while (top.parentElement) top = top.parentElement;
    let over = apartIn.get(top);
    if (!over) {
      over = new Map();
      for (const t of top.querySelectorAll(TABLE))
        if (t.querySelector(TITLES) && tableUnder(t) !== t) over.set(tableUnder(t), titlesIn(t));
      apartIn.set(top, over);
    }
    return over.get(table) ?? [];
  };
  /** The titles over a table's columns: its own, and those of one of titles alone that stands over it. */
  const titlesOver = (table: Element): Element[] => {
    let titles = heads.get(table);
    if (titles) return titles;
    titles = titlesIn(table);
    if (table.matches(TABLE)) titles = [...titles, ...titlesApart(table)];
    heads.set(table, titles);
    return titles;
  };
  /** Whether a cell stands under a column's title. */
  const headed = (cell: Element, isTitle: (e: Element) => boolean): boolean =>
    titlesOver(tableOf(cell)).some((h) => isTitle(h) && under(h, cell));
  return { under, titled, tableUnder, tablesUnder, tablesIn, extentOfTable, placesOf, headed };
}
