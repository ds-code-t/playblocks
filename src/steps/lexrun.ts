// The page adapter for the lexicon's evaluator (AGENTS.md principle 21: the core takes generic
// inputs, a thin adapter knows the source). Elements are Playwright locators, each held with its
// handle so two finds of the same element compare equal. Finding a type goes through the runner's
// own locate (words-first, profiles, packs); states go through the runner's own checks, so a state
// means the same in the locked grammar as in the older one.
import type { ElementHandle, Locator, Page } from '@playwright/test';
import { customCategory, type Description, getCategory, nearPixels, slotOf } from '../describe/index.ts';
import { type Adapter, storedMode, type Value } from '../lexicon/index.ts';
import { lazyValue, resolve } from '../template/index.ts';

export interface PageNode {
  loc: Locator;
  h: ElementHandle;
}

export interface PageDeps {
  page: Page;
  /** The scope the query is found in (a context phrase, a loop member); the page when none. */
  root?: Locator;
  /** The runner's locate: a description to a locator of every match. */
  locate(d: Description, within?: Locator): Promise<Locator>;
  /** The runner's state check on one element (the same meaning as "ensure it is <state>"). */
  state(loc: Locator, state: string): Promise<boolean>;
  /** What `it` and `them` stand for. */
  it?(): Locator | undefined;
}

/**
 * A value as the run sees it: a template held as the data side's lazy value and resolved only when
 * the evaluator reaches it. A slot left unfilled, or a reference that finds
 * nothing, gives no value; text with several references is filled as before.
 */
export function lexValue(v: Value): unknown {
  // A string holding a reference ("{{orders}}"): the string form, resolved when reached.
  if (v.quote === 'double' && v.text.includes('{{')) {
    try {
      const f = lazyValue(`"${v.text}"`).get();
      return f.missing ? undefined : f.value;
    } catch {
      return resolve(v.text);
    }
  }
  if (v.quote !== 'template' && v.quote !== 'slot') return v.text;
  const written =
    v.quote === 'template' ? `{{${v.text}}}` : v.text.includes('{{') ? `'${v.text}'` : `'{{${v.text}}}'`;
  let lazy: ReturnType<typeof lazyValue>;
  try {
    lazy = lazyValue(written);
  } catch {
    return resolve(v.text.includes('{{') ? v.text : `{{${v.text}}}`);
  }
  const f = lazy.get();
  return f.missing || f.placeholder !== undefined ? undefined : f.value;
}

/** Is the label (x) tied to the element (y): `for`, aria-labelledby, or wrapping it? (in the page) */
function labelTied(x: unknown, y: unknown): boolean {
  const l = x as HTMLElement;
  const el = y as HTMLElement & { labels?: NodeListOf<HTMLLabelElement> };
  if (!l || !el || l === el) return false;
  if (el.labels && [...el.labels].includes(l as HTMLLabelElement)) return true;
  const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  if (l.id && ids.includes(l.id)) return true;
  if (l.tagName === 'LABEL' && (l as HTMLLabelElement).htmlFor && (l as HTMLLabelElement).htmlFor === el.id)
    return true;
  return l.tagName === 'LABEL' && l.contains(el);
}

/** Is the header (x) the column header above the cell (y), in the same table and column? (in the page) */
function headerAbove(x: unknown, y: unknown): boolean {
  const h = x as HTMLElement;
  const c = y as HTMLElement;
  if (!h || !c) return false;
  const cell = c.closest(
    'td, th, [role="cell"], [role="gridcell"], [role="columnheader"]',
  ) as HTMLElement | null;
  const table = cell?.closest('table, [role="table"], [role="grid"], [role="treegrid"]');
  if (!cell || !table || !table.contains(h) || h === cell) return false;
  const colOf = (e: HTMLElement): number => {
    const aria = e.getAttribute('aria-colindex');
    if (aria) return Number(aria) - 1;
    const row = e.parentElement;
    if (!row) return -1;
    let k = 0;
    for (const s of [...row.children]) {
      if (s === e) return k;
      k += (s as HTMLTableCellElement).colSpan || 1;
    }
    return -1;
  };
  const hc = colOf(h);
  return hc >= 0 && hc === colOf(cell) && h.getBoundingClientRect().top <= cell.getBoundingClientRect().top;
}

async function nodesOf(loc: Locator): Promise<PageNode[]> {
  const hs = await loc.elementHandles();
  return hs.map((h, i) => ({ loc: loc.nth(i), h }));
}

export function pageAdapter(deps: PageDeps): Adapter<PageNode> {
  const box = async (n: PageNode) => n.h.boundingBox();
  return {
    async find(typed, { name, within, how, query }) {
      // A named variant: `multiselect_Dropdown` is the Dropdown type, that variant.
      const vm = /^([a-z][a-z0-9-]*)_(.+)$/.exec(typed ?? '');
      const type = vm ? vm[2] : typed;
      // A comparison word on the identifier (with the identifier containing "Case"; held 2026-12-11
      // 23:27) is the finder's own name match in that mode, so the type's definition of what it is
      // found by decides, as it does for the text in front of a type.
      // A pattern (`the /^Case/ Field`, `where the identifier is /Case/`) is the
      // finder's regex match, anchored as the comparison word says.
      const re = name?.quote === 'regex' ? name.text : undefined;
      const match: Description['match'] = re
        ? 'regex'
        : how === 'starts with'
          ? 'starts'
          : how === 'ends with'
            ? 'ends'
            : undefined;
      const loose = !!name && ((!!how && how !== 'equals') || !!re);
      // (The finder's regex match is whole: ^(?:…)$.)
      const anchored =
        re === undefined
          ? undefined
          : how === undefined || how === 'equals' || how === 'is'
            ? re
            : how === 'starts with'
              ? `(?:${re})[\\s\\S]*`
              : how === 'ends with'
                ? `[\\s\\S]*(?:${re})`
                : `[\\s\\S]*(?:${re})[\\s\\S]*`;
      const d: Description = {
        ...(type ? { category: type } : {}),
        ...(vm ? { variant: vm[1] } : {}),
        // A name no type has goes through Custom *.
        ...(type && !getCategory(type) && customCategory(type) ? { custom: true } : {}),
        ...(anchored !== undefined ? { text: anchored } : name ? { text: String(lexValue(name) ?? '') } : {}),
        ...(loose ? { byName: true } : {}),
        ...(match ? { match } : {}),
        // Its comparing adverb (`that loosely equals "save"`) is the finder's own name match in that way.
        ...(name?.modifier && storedMode(name.modifier) && storedMode(name.modifier) !== 'normal'
          ? { mode: storedMode(name.modifier) }
          : {}),
        exact: !loose,
        states: [],
        context: [],
        every: true,
        // Found by a named selector (under the hood).
        ...(query ? { selector: query.replace(/^@/, '') } : {}),
      };
      // A type called by its column header (a Cell) is named from outside
      // the place it is looked for in (`the "Amount" Cell in the "Bread" Row`: the header is not in
      // the Row), so it is found on the whole page and kept when it is inside.
      if (name && within && type && getCategory(type)?.routes?.includes('on it without a header')) {
        const all = await nodesOf(await deps.locate(d, deps.root));
        const inside: typeof all = [];
        for (const n of all)
          if (await within.h.evaluate((w, x) => (w as Node).contains(x as Node), n.h)) inside.push(n);
        return inside;
      }
      const loc = await deps.locate(d, within?.loc ?? deps.root);
      return nodesOf(loc);
    },
    // read-only is the older reader's readonly state.
    state: (n, s) => deps.state(n.loc, s === 'read-only' ? 'readonly' : s),
    async relate(n, word, o, types) {
      switch (word) {
        case 'of': {
          // Belonging is defined by the whole: its type's `of` slot for the part's type;
          // nothing defined is `in`.
          const how =
            types?.other && types.self
              ? slotOf(types.other, 'of', types.self.toLowerCase())?.value
              : undefined;
          if (how === 'builtin:label') return n.h.evaluate(labelTied, o.h);
          if (how === 'builtin:header') return n.h.evaluate(headerAbove, o.h);
          return n.h.evaluate((x, y) => !!y && y !== x && (y as Node).contains(x as Node), o.h);
        }
        case 'in': {
          // Inside it; the whole (the thing on the right) may also hold what it opens (its type's
          // relations part: `in: opens`), a list drawn elsewhere on the page by aria-controls or aria-owns.
          const opens = types?.other ? slotOf(types.other, 'relations', 'in')?.value === 'opens' : false;
          return n.h.evaluate(
            (x, [y, opens]) => {
              const a = x as Element;
              const b = y as Element;
              if (!b || a === b) return false;
              if (b.contains(a)) return true;
              if (!opens) return false;
              const ids = `${b.getAttribute('aria-controls') ?? ''} ${b.getAttribute('aria-owns') ?? ''}`
                .split(/\s+/)
                .filter(Boolean);
              return ids.some((id) => {
                const t = a.ownerDocument.getElementById(id);
                return !!t && (t === a || t.contains(a));
              });
            },
            [o.h, opens] as const,
          );
        }
        case 'before':
        case 'after': {
          const pos = await n.h.evaluate((x, y) => (x as Node).compareDocumentPosition(y as Node), o.h);
          // FOLLOWING (4): o comes after n, so n is before o; containment does not count.
          if (pos & 8 || pos & 16) return false;
          return word === 'before' ? !!(pos & 4) : !!(pos & 2);
        }
        default: {
          const [a, b] = [await box(n), await box(o)];
          if (!a || !b) return false;
          const cx = (r: typeof a) => r.x + r.width / 2;
          const cy = (r: typeof a) => r.y + r.height / 2;
          switch (word) {
            case 'above':
              return a.y + a.height <= b.y + 1;
            case 'below':
              return a.y >= b.y + b.height - 1;
            case 'left of':
              return a.x + a.width <= b.x + 1;
            case 'right of':
              return a.x >= b.x + b.width - 1;
            case 'overlaps':
              return (
                a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
              );
            case 'near':
              return (
                // How close counts is the placed thing's own (its type's relations part), 200 pixels unset.
                Math.hypot(cx(a) - cx(b), cy(a) - cy(b)) <= nearPixels(types?.self) &&
                !(await n.h.evaluate((x, y) => x === y, o.h))
              );
            default:
              return false;
          }
        }
      }
    },
    async text(n) {
      // What the element holds, which every comparison word reads: a field
      // holds what is typed in it, a dropdown the options chosen (their words, not their codes), and
      // anything else its text. The older check reads the same (heldBy in run.ts).
      return n.h.evaluate((x) => {
        const el = x as HTMLInputElement;
        if (el.tagName === 'SELECT')
          return [...(el as unknown as HTMLSelectElement).selectedOptions]
            .map((o) => o.text.trim())
            .join(', ');
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return el.value ?? '';
        return (el as HTMLElement).innerText ?? el.textContent ?? '';
      });
    },
    async read(n, vtype, type) {
      // `where the attribute "href" …`: the attribute itself.
      if (vtype?.startsWith('attribute:'))
        return n.h.evaluate((x, a) => (x as Element).getAttribute(a) ?? '', vtype.slice('attribute:'.length));
      // What `content` means is the type's own definition: its content slot.
      const own = vtype === 'content' && type ? getCategory(type)?.content : undefined;
      if (own)
        return n.h.evaluate((x, how) => {
          const el = x as HTMLInputElement;
          if (how === 'value')
            return 'value' in el && typeof el.value === 'string' ? el.value : (el.textContent ?? '');
          if (how === 'text') return (el as HTMLElement).innerText ?? el.textContent ?? '';
          if (how === 'checked')
            return el.checked || el.getAttribute('aria-checked') === 'true' ? 'on' : 'off';
          if (how === 'alt') return el.getAttribute('alt') ?? el.getAttribute('aria-label') ?? '';
          return el.getAttribute(how) ?? '';
        }, own);
      return n.h.evaluate((x, vt) => {
        const el = x as HTMLInputElement;
        const shown = (el as HTMLElement).innerText ?? el.textContent ?? '';
        const typed =
          el.tagName === 'SELECT'
            ? [...(el as unknown as HTMLSelectElement).selectedOptions].map((o) => o.text.trim()).join(', ')
            : 'value' in el && typeof el.value === 'string'
              ? el.value
              : undefined;
        if (vt === 'label') {
          // The label's own words, without the control it is wrapped round (G136: the label text of
          // `<label>Size <select>…</select></label>` would carry every option).
          const own = (l: HTMLElement | undefined) => {
            if (!l) return '';
            const c = l.cloneNode(true) as HTMLElement;
            for (const k of c.querySelectorAll('input, select, textarea, button')) k.remove();
            return (c.textContent ?? '').replace(/\s+/g, ' ').trim();
          };
          return el.getAttribute('aria-label') ?? (own(el.labels?.[0]) || shown);
        }
        if (vt === 'name') return el.getAttribute('aria-label') ?? el.getAttribute('name') ?? shown;
        if (vt === 'content') return shown || typed || '';
        // value, and the default value (a field's typed value, else its text). A Button has a value
        // property too, usually empty: what it holds is then its text (held 2026-12-11 17:35: on a
        // plain element the value is the text).
        return typed || shown;
      }, vtype);
    },
    async hasValue(n) {
      // A control has a value when something is set in it: typed, chosen, ticked (an empty Textbox
      // has none; Dan, 23:33). A container has one when it holds any text or any control at all
      //  (empty Cells and Rows do not count).
      return n.h.evaluate((node) => {
        const x = node as Element;
        const CONTROL =
          'input:not([type=hidden]), textarea, select, [role=checkbox], [role=switch], [role=radio], [role=combobox], [role=textbox], [contenteditable=""], [contenteditable=true]';
        const isControl = (el: Element) => el.matches(CONTROL);
        const set = (el: Element): boolean => {
          const f = el as HTMLInputElement;
          if (el.tagName === 'SELECT')
            return [...(el as HTMLSelectElement).selectedOptions].some(
              (o) => o.text.trim() !== '' || o.value !== '',
            );
          if (el.tagName === 'INPUT' && (f.type === 'checkbox' || f.type === 'radio')) return f.checked;
          if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return (f.value ?? '') !== '';
          const aria = el.getAttribute('aria-checked');
          if (aria !== null) return aria === 'true' || aria === 'mixed';
          return ((el as HTMLElement).innerText ?? el.textContent ?? '') !== '';
        };
        if (isControl(x)) return set(x);
        if (((x as HTMLElement).innerText ?? x.textContent ?? '').trim() !== '') return true;
        return !!x.querySelector(CONTROL);
      });
    },
    async same(a, b) {
      return a.h.evaluate((x, y) => x === y, b.h);
    },
    async isType(n, type) {
      const all = await deps.locate({ category: type, exact: true, states: [], context: [], every: true });
      for (const h of await all.elementHandles()) if (await h.evaluate((x, y) => x === y, n.h)) return true;
      return false;
    },
    value: lexValue,
    async it() {
      const l = deps.it?.();
      const h = l ? await l.elementHandle().catch(() => null) : null;
      return l && h ? [{ loc: l, h }] : undefined;
    },
  };
}

export type { Page };
