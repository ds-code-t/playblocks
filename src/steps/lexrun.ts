// The page adapter for the lexicon's evaluator (AGENTS.md principle 21: the core takes generic
// inputs, a thin adapter knows the source). Elements are nodes of the frame, the page's one capture
// of the moment, found by the one engine as a step finds them; every relation, text and reading is
// read from the frame, so nothing runs in the page. A state is what a person sees of the element
// (`seen.ts`), the same reader a check uses.
import { customCategory, type Description, getCategory, nearPixels, slotOf } from '../element-types/index.ts';
import {
  type Adapter,
  DataNode,
  DEFAULT_MODIFIER,
  Evaluator,
  foundNothing,
  isNotComparable,
  type Value,
  withData,
} from '../lexicon/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { parseQuery } from '../select/index.ts';
import { currentSettings } from '../settings/index.ts';
import { byIdFrom, type Query, query, type Snapshot, type SNode, thingQuery } from '../snapshot/index.ts';
import { hasReference, isReference, lazyValue, resolve, truthy } from '../template/index.ts';
import { profilesInForce } from './core.ts';
import type { DriverHost, Finder } from './finder.ts';
import { said, type StepAction } from './grammar.ts';
import { seenOf } from './seen.ts';

/** An element of the page, as the frame it was found in has it. */
export interface PageNode {
  snap: Snapshot;
  node: SNode;
}

interface PageDeps {
  /** Every element a description names now, inside `within` when given (else where the step looks). */
  find(d: Description, within?: PageNode): Promise<PageNode[]>;
  /** What `it` and `them` stand for. */
  it?(): Promise<PageNode | undefined>;
}

/**
 * A value as the run sees it: a template held as the data side's lazy value and resolved only when
 * the evaluator reaches it. A slot left unfilled, or a reference that finds
 * nothing, gives no value; text with several references is filled.
 */
function lexValue(v: Value): unknown {
  // A string that is one reference ("{{orders}}") is its value, resolved when reached; one among other
  // words ("Order {{id}}"), or several, is the text with each filled where it stands.
  if (v.quote === 'double' && hasReference(v.text)) {
    if (!isReference(v.text)) return resolve(v.text);
    const f = lazyValue(`"${v.text.trim()}"`).get();
    return f.missing ? undefined : f.value;
  }
  if (v.quote !== 'template' && v.quote !== 'slot') return v.text;
  const written =
    v.quote === 'template' ? `{{${v.text}}}` : hasReference(v.text) ? `'${v.text}'` : `'{{${v.text}}}'`;
  let lazy: ReturnType<typeof lazyValue>;
  try {
    lazy = lazyValue(written);
  } catch {
    return resolve(hasReference(v.text) ? v.text : `{{${v.text}}}`);
  }
  const f = lazy.get();
  return f.missing || f.placeholder !== undefined ? undefined : f.value;
}

/** The other node in the same frame as `n` (the same element keeps its ref while it lives). */
function inFrameOf(n: PageNode, o: PageNode): SNode | undefined {
  return n.snap === o.snap ? o.node : n.snap.byRef.get(o.node.ref);
}

/** Is the label (x) tied to the element (y): `for`, aria-labelledby, or wrapping it? */
function labelTied(l: Element, el: Element): boolean {
  if (l === el) return false;
  const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  if (l.id && ids.includes(l.id)) return true;
  if (l.tagName === 'LABEL' && el.id && l.getAttribute('for') === el.id) return true;
  return l.tagName === 'LABEL' && l.contains(el);
}

/** Is the header (h) the column header above the cell (c), in the same table and column? */
function headerAbove(h: SNode, c: SNode): boolean {
  const cell = c.el.closest('td, th, [role="cell"], [role="gridcell"], [role="columnheader"]');
  const table = cell?.closest('table, [role="table"], [role="grid"], [role="treegrid"]');
  if (!cell || !table?.contains(h.el) || h.el === cell) return false;
  const colOf = (e: Element): number => {
    const aria = e.getAttribute('aria-colindex');
    if (aria) return Number(aria) - 1;
    const row = e.parentElement;
    if (!row) return -1;
    let k = 0;
    for (const x of [...row.children]) {
      if (x === e) return k;
      k += Number(x.getAttribute('colspan') ?? 1) || 1;
    }
    return -1;
  };
  const hc = colOf(h.el);
  return hc >= 0 && hc === colOf(cell) && (h.box?.y ?? 0) <= (c.box?.y ?? 0);
}

/** The controls whose value a person sets. */
const CONTROL =
  'input:not([type=hidden]), textarea, select, [role=checkbox], [role=switch], [role=radio], [role=combobox], [role=textbox], [contenteditable=""], [contenteditable=true]';

function pageAdapter(deps: PageDeps): Adapter<PageNode> {
  const shown = (n: PageNode) => seenOf(n.snap, n.node).text;
  const typed = (n: PageNode) => {
    const seen = seenOf(n.snap, n.node);
    return seen.held ?? (n.node.el.matches('input, textarea') ? (seen.value ?? '') : undefined);
  };
  return {
    async find(typed, { name, within, how, query: named }) {
      // A comparison word on the identifier (with the identifier containing "Case") is the finder's
      // own name match in that mode, so the type's definition of what it is found by decides, as it
      // does for the text in front of a type. A pattern (`the /^Case/ Field`, `where the identifier
      // is /Case/`) is the finder's regex match, anchored as the comparison word says.
      const re = name?.quote === 'regex' ? name.text : undefined;
      const match: Description['match'] = re
        ? 'regex'
        : how === 'starts with' || how === 'ends with'
          ? how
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
      const words = name && anchored === undefined ? lexValue(name) : undefined;
      // Every name holds an empty one: a reference that finds nothing names no element.
      if (name && anchored === undefined && words === undefined)
        throw foundNothing(name, `the name of the ${typed ?? 'element'}`);
      const d: Description = {
        ...(typed ? { category: typed } : {}),
        // A name no type has goes through Custom *.
        ...(typed && !getCategory(typed) && customCategory(typed) ? { custom: true } : {}),
        ...(anchored !== undefined ? { text: anchored } : name ? { text: String(words ?? '') } : {}),
        ...(loose ? { byName: true } : {}),
        ...(match ? { match } : {}),
        // Its comparing adverb (`that loosely equals "save"`) is the finder's own name match in that way.
        ...(name?.modifier ? { adverb: name.modifier } : {}),
        exact: !loose,
        states: [],
        context: [],
        every: true,
        // Found by a named selector (under the hood).
        ...(named ? { selector: named.replace(/^@/, '') } : {}),
      };
      // A type called by its column header (a Cell) is named from outside
      // the place it is looked for in (`the "Amount" Cell in the "Bread" Row`: the header is not in
      // the Row), so it is found on the whole page and kept when it is inside.
      if (name && within && typed && getCategory(typed)?.routes?.includes('on it without a header')) {
        const all = await deps.find(d);
        return all.filter((n) => {
          const w = inFrameOf(n, within);
          return !!w && w.el !== n.node.el && w.el.contains(n.node.el);
        });
      }
      return deps.find(d, within);
    },
    state: async (n, s) => seenOf(n.snap, n.node).state(s),
    async relate(n, word, other, types) {
      const o = inFrameOf(n, other);
      if (!o) return false;
      const [x, y] = [n.node.el, o.el];
      switch (word) {
        case 'of': {
          // Belonging is defined by the whole: its type's `of` slot for the part's type;
          // nothing defined is `in`.
          const how =
            types?.other && types.self
              ? slotOf(types.other, 'of', types.self.toLowerCase())?.value
              : undefined;
          if (how === 'builtin:label') return labelTied(x, y);
          if (how === 'builtin:header') return headerAbove(n.node, o);
          return y !== x && y.contains(x);
        }
        case 'in': {
          // Inside it; the whole (the thing on the right) may also hold what it opens (its type's
          // relations part: `in: opens`), a list drawn elsewhere on the page by aria-controls or aria-owns.
          if (x === y) return false;
          if (y.contains(x)) return true;
          if (!types?.other || slotOf(types.other, 'relations', 'in')?.value !== 'opens') return false;
          const ids = `${y.getAttribute('aria-controls') ?? ''} ${y.getAttribute('aria-owns') ?? ''}`
            .split(/\s+/)
            .filter(Boolean);
          return ids.some((id) => {
            const t = byIdFrom(y, id);
            return !!t && (t === x || t.contains(x));
          });
        }
        case 'before':
        case 'after':
          // By their order in the frame; what holds the other is neither before nor after it.
          if (x === y || x.contains(y) || y.contains(x)) return false;
          return word === 'before' ? n.node.order < o.order : n.node.order > o.order;
        default: {
          const [a, b] = [n.node.box, o.box];
          if (!a || !b) return false;
          const cx = (r: typeof a) => r.x + r.w / 2;
          const cy = (r: typeof a) => r.y + r.h / 2;
          switch (word) {
            case 'above':
              return a.y + a.h <= b.y + 1;
            case 'below':
              return a.y >= b.y + b.h - 1;
            case 'left of':
              return a.x + a.w <= b.x + 1;
            case 'right of':
              return a.x >= b.x + b.w - 1;
            case 'overlaps':
              return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
            case 'near':
              // How close counts is the placed thing's own (its type's relations part), 200 pixels unset.
              return Math.hypot(cx(a) - cx(b), cy(a) - cy(b)) <= nearPixels(types?.self) && x !== y;
            default:
              // A line that holds a place word with no meaning is refused as it is read (meaning.ts).
              throw new PbError('E_INPUT', `nothing says when one thing is \`${word}\` another`);
          }
        }
      }
    },
    // What the element holds, which every comparison word reads: a field holds what is typed in
    // it, a dropdown the options chosen (their words, not their codes), and anything else its text.
    text: async (n) => typed(n) ?? shown(n),
    async read(n, vtype, type) {
      const el = n.node.el;
      // `where the attribute "href" …`: the attribute itself.
      if (vtype?.startsWith('attribute:')) return el.getAttribute(vtype.slice('attribute:'.length)) ?? '';
      // What `content` means is the type's own definition: its content slot.
      const own = vtype === 'content' && type ? getCategory(type)?.content : undefined;
      if (own) {
        if (own === 'value') return typed(n) ?? shown(n);
        if (own === 'text') return shown(n);
        if (own === 'checked') return n.node.states.includes('checked') ? 'on' : 'off';
        if (own === 'alt') return el.getAttribute('alt') ?? el.getAttribute('aria-label') ?? '';
        return el.getAttribute(own) ?? '';
      }
      if (vtype === 'label') {
        // The label's own words, without the control it is wrapped round (the label text of
        // `<label>Size <select>…</select></label>` would carry every option).
        const aria = el.getAttribute('aria-label');
        if (aria !== null) return aria;
        const label = [...el.ownerDocument.querySelectorAll('label')].find((l) => labelTied(l, el));
        if (!label) return shown(n);
        const c = label.cloneNode(true) as Element;
        for (const k of c.querySelectorAll('input, select, textarea, button')) k.remove();
        return (c.textContent ?? '').replace(/\s+/g, ' ').trim() || shown(n);
      }
      // The words of the markers attached to it, each on its own line; none is no text.
      if (vtype === 'error' || vtype === 'warning' || vtype === 'info')
        return (await seenOf(n.snap, n.node).markers(vtype)).words.join('\n');
      // The name the page's markup gives it.
      if (vtype === 'identifier') return el.getAttribute('id') || el.getAttribute('name') || '';
      if (vtype === 'name') return el.getAttribute('aria-label') ?? el.getAttribute('name') ?? shown(n);
      if (vtype === 'content') return shown(n) || typed(n) || '';
      // value, and the default value (a field's typed value, else its text). A Button has a value
      // property too, usually empty: what it holds is then its text.
      return typed(n) || shown(n);
    },
    async hasValue(n) {
      // A control has a value when something is set in it: typed, chosen, ticked (an empty Textbox
      // has none). A container has one when it holds any text or any control at all (empty Cells
      // and Rows do not count).
      const el = n.node.el;
      if (el.matches(CONTROL)) {
        if (
          /^(checkbox|radio|switch)$/.test(n.node.role) ||
          el.matches('input[type=checkbox], input[type=radio]')
        )
          return n.node.states.includes('checked') || n.node.states.includes('mixed');
        return (typed(n) ?? shown(n)) !== '';
      }
      if (shown(n).trim() !== '') return true;
      return !!el.querySelector(CONTROL);
    },
    same: (a, b) => inFrameOf(a, b) === a.node,
    async isType(n, type) {
      const all = query(
        n.snap,
        thingQuery({ category: type, exact: true, states: [], context: [], every: true }),
        {
          mode: 'full',
        },
      );
      return all.some((m) => m.ref === n.node.ref);
    },
    value: lexValue,
    holdsReference: hasReference,
    truth: truthy,
    async it() {
      const n = await deps.it?.();
      return n ? [n] : undefined;
    },
  };
}

/** When each evaluator warning was last logged. */
const warnedAt = new Map<string, number>();

/**
 * The lexicon's evaluator over what a finder finds, on a page and a desktop alike: `on` gives the
 * finder for a description (the page it is on), `it` what the phrase before found.
 */
export function stepEvaluator(
  on: (d: Description) => Promise<{ find: Finder; host: DriverHost }>,
  it: () => Promise<PageNode | undefined>,
): Evaluator<PageNode | DataNode> {
  const adapter = pageAdapter({
    async find(d, within) {
      const { find, host } = await on(d);
      if (within) {
        const q: Query = { op: 'within', scope: parseQuery(`ref=${within.node.ref}`), inner: thingQuery(d) };
        return (await find.matchAll(within.snap, q)).map((node) => ({ snap: within.snap, node }));
      }
      const snap = await host.snap();
      return (await find.matchAll(snap, find.words(d))).map((node) => ({ snap, node }));
    },
    it,
  });
  const set = currentSettings();
  // Data elements answer beside the page's: a query can mix them.
  return new Evaluator(withData(adapter), {
    emptyEvery: set.emptyEvery ?? 'fail',
    modifier: set.comparison ?? DEFAULT_MODIFIER,
    profiles: profilesInForce(),
    warn: (msg) => {
      // A step retried while it waits asks the same again: each warning is logged once a while.
      const now = Date.now();
      if ((warnedAt.get(msg) ?? 0) > now - 10_000) return;
      warnedAt.set(msg, now);
      if (warnedAt.size > 500) warnedAt.clear();
      recordEvent({ type: 'log', level: 'warn', msg });
    },
  });
}

/**
 * A check in the grammar's words, asked again until it holds or the time is up: the elements it found
 * holding, or its failure.
 */
export async function lexCheck(
  a: StepAction,
  ev: Evaluator<PageNode | DataNode>,
  end: number,
): Promise<{ found: PageNode[]; failed?: PbError }> {
  const { subject, claim } = a.lex!.check!;
  // What a page shows may not be a value of the type yet (a total still loading): it is looked at
  // again until the time is up. Written and saved values stay what they are, so they are not.
  const live = /"kind":"(?:thing|it)"/.test(JSON.stringify([subject, claim]));
  const look = () =>
    ev.check(subject, claim).catch((e) => {
      if (live && isNotComparable(e) && Date.now() < end) return undefined;
      throw e;
    });
  let r = await look();
  while (!r?.pass && Date.now() < end) {
    await new Promise((ok) => setTimeout(ok, 200));
    r = await look();
  }
  // The last look read it, or its failure was thrown.
  r = r!;
  recordEvent({ type: 'condition', text: said(a), holds: r.pass });
  if (r.pass)
    return {
      found: r.held.flatMap((x) =>
        'node' in x && !(x.node instanceof DataNode) ? [x.node as PageNode] : [],
      ),
    };
  const none = r.empty === 'fail';
  return {
    found: [],
    failed: new PbError(
      'E_ASSERT',
      none
        ? `${said(a)}: nothing was found, and every needs at least one`
        : `${said(a)}: it holds for ${r.passed} of ${r.members}`,
      none
        ? {
            possibleCause:
              'this may be because the set is empty; the emptyEvery setting can lower this, or "any" allows none',
          }
        : undefined,
    ),
  };
}
