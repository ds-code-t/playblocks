// What a control that nothing names is called by the words near it. Which words name which field is
// `besides.ts`'s to say, asked here as a step asks it: so an outline calls a control by words a step
// finds it by, and never by those of the control beside it. Of several words that name one, a person
// says the title of its column, else those right in front of it (behind it for one that is ticked),
// else those over it.
import { getCategory } from '../element-types/index.ts';
import { isOf } from '../lexicon/index.ts';
import { besides, calledBy, ligature, TICKED } from './besides.ts';
import { NAME_LENGTH } from './clickable.ts';
import type { Box, SNode, SnapshotFile } from './model.ts';
import { INTERACTIVE, type Known, norm } from './roles.ts';
import { snapshotWordsEnv } from './wordsenv.ts';

/** How far from a control the words that call it may be (CSS pixels). */
const REACH = 250;
/** How many parts of the page from it, where there are no boxes. */
const STEPS = 6;
/** How many boxes up from the words the control they name may stand, as a step looks for it. */
const UP = 6;

interface Tree {
  doc: Document;
  file: SnapshotFile;
  nodes: SNode[];
  byEl: Map<Element, SNode>;
}

/** Words that call a control, and the element they stand in. */
interface Words {
  at: SNode;
  words: string;
}

/** Where words stand from a control. */
type Side = 'front' | 'behind' | 'over' | 'under';
const SIDES: Record<'ticked' | 'other', Side[]> = {
  ticked: ['behind', 'front', 'under', 'over'],
  // Words under a box to type in are a hint or an error, and no name.
  other: ['front', 'over', 'behind'],
};

/** Nodes by where they stand down the page, so what is near a control is looked up and not searched for. */
class Bands {
  static readonly TALL = 100;
  readonly #by = new Map<number, SNode[]>();

  constructor(nodes: SNode[]) {
    for (const n of nodes) {
      if (!n.box) continue;
      for (let k = Bands.#of(n.box.y); k <= Bands.#of(n.box.y + n.box.h); k++) {
        const list = this.#by.get(k);
        if (list) list.push(n);
        else this.#by.set(k, [n]);
      }
    }
  }

  static #of(y: number): number {
    return Math.floor(y / Bands.TALL);
  }

  /** The nodes that may reach into this stretch, each once. */
  at(top: number, bottom: number): SNode[] {
    const out: SNode[] = [];
    const first = Bands.#of(top);
    for (let k = first; k <= Bands.#of(bottom); k++)
      for (const n of this.#by.get(k) ?? []) if (k === Math.max(first, Bands.#of(n.box!.y))) out.push(n);
    return out;
  }
}

/** Which side of a control words stand, and how far from it; undefined where they are out of its reach. */
function sideOf(c: Box, w: Box): { side: Side; far: number } | undefined {
  const middle = (b: Box) => b.y + b.h / 2;
  const aside = Math.max(0, c.x - (w.x + w.w), w.x - (c.x + c.w));
  const onLine = Math.abs(middle(c) - middle(w)) < Math.max(c.h, w.h) / 2 + 2;
  const over = middle(w) < middle(c);
  const apart = Math.max(0, over ? c.y - (w.y + w.h) : w.y - (c.y + c.h));
  const far = onLine ? aside : aside + apart;
  if (far > REACH) return undefined;
  if (onLine) return { side: w.x + w.w / 2 < c.x + c.w / 2 ? 'front' : 'behind', far };
  return { side: over ? 'over' : 'under', far };
}

/**
 * The words that call each of these controls, which nothing on the page ties to one: `texts` are the
 * elements with words of their own that a person reads and that are not another control's.
 */
export function nearWords(snap: Tree, controls: SNode[], texts: SNode[], ids: Known): Map<SNode, Words> {
  const out = new Map<SNode, Words>();
  const env = snapshotWordsEnv(snap);
  const at = new Map(texts.map((t) => [t.el, t]));
  const bands = new Bands(texts);
  const order = new Map(snap.nodes.map((n, k) => [n, k]));

  /** The words a text gives, where they can call something: a mark alone names nothing. */
  const wordsOf = (t: Text): string | undefined => {
    const words = calledBy(norm(t.data));
    return words && words.length <= NAME_LENGTH && /[\p{L}\p{N}]/u.test(words) ? words : undefined;
  };
  /** Whether a person reads the text where it stands. */
  const read = (t: Text) => (!env.inked || env.inked(t)) && !ligature(t.parentElement!);
  /** The texts in the titles of a table's columns. */
  const inTitles = snap.nodes.flatMap((n) =>
    n.role === 'columnheader' ? [n.el, ...n.el.querySelectorAll('*')].flatMap((el) => at.get(el) ?? []) : [],
  );
  const textsOf = (n: SNode) => [...n.el.childNodes].filter((t) => t.nodeType === 3) as Text[];

  /** The rule of `besides.ts` for the type a role is called by, over this page. */
  const ruleFor = (role: string) => {
    const roles = getCategory(role)?.roles;
    const of = new Set(roles?.length ? roles : [role]);
    const isType = (el: Element) => of.has(snap.byEl.get(el)?.role ?? '');
    const holds = new Map<Element, Element[]>();
    for (const { el, role: r } of snap.nodes)
      if (of.has(r))
        for (let a = el.parentElement; a; a = a.parentElement) {
          const list = holds.get(a);
          if (list) list.push(el);
          else holds.set(a, [el]);
        }
    const none: Element[] = [];
    const rule = besides(env, {
      allOfType: (scope) => holds.get(scope) ?? none,
      isType,
      same: () => false,
      ids,
    });
    const named = new Map<Text, Element[]>();
    /** The words of each field that stands under a column's title. */
    const titled = new Map<Element, Words>();
    const titles = new Set<SNode>();
    for (const t of inTitles) {
      const title = rule.columnTitle(t.el);
      if (!title) continue;
      titles.add(t);
      const words = textsOf(t).filter(read).map(wordsOf).find(Boolean);
      if (words) for (const c of rule.fieldsUnder(title)) if (!titled.has(c)) titled.set(c, { at: t, words });
    }
    return {
      titled,
      /** The controls a text names, asked once. */
      names: (t: Text, n: SNode): Element[] => {
        const had = named.get(t);
        if (had || titles.has(n)) return had ?? none;
        const [fields] = rule.beside({ el: n.el, text: t }, UP, true);
        named.set(t, fields);
        return fields;
      },
    };
  };
  const rules = new Map<string, ReturnType<typeof ruleFor>>();
  const rule = (role: string) => {
    let it = rules.get(role);
    if (!it) rules.set(role, (it = ruleFor(role)));
    return it;
  };

  /** What stands near a control on one side of it, the nearest first: an element with words, or one text of it. */
  const beside = (c: SNode, side: Side): { n: SNode; t?: Text }[] => {
    const found: { n: SNode; t?: Text; far: number }[] = [];
    const line = side === 'front' || side === 'behind';
    if (c.box) {
      const [top, bottom] = [c.box.y, c.box.y + c.box.h];
      for (const n of line ? bands.at(top, bottom) : bands.at(top - REACH, bottom + REACH)) {
        const s = sideOf(c.box, n.box!);
        if (s?.side === side && !n.el.contains(c.el)) found.push({ n, far: s.far });
      }
    }
    if (line) {
      // With no box to go by, what comes before it and what comes after it on the page.
      const k = order.get(c)!;
      const some =
        side === 'front'
          ? snap.nodes.slice(Math.max(0, k - STEPS), k)
          : snap.nodes.slice(k + 1, k + 1 + STEPS);
      for (const n of some)
        if (at.has(n.el) && !(n.box && c.box) && !n.el.contains(c.el))
          found.push({ n, far: Math.abs(order.get(n)! - k) });
      // Bare words in a box round it: they have no box of their own.
      let e: Element | null = c.el;
      for (let up = 0; e?.parentElement && up < UP; up++, e = e.parentElement) {
        const n = at.get(e.parentElement);
        let x: Node | null = e;
        for (let i = 0; n && i < STEPS; i++) {
          x = side === 'front' ? x.previousSibling : x.nextSibling;
          if (!x) break;
          if (x.nodeType === 3 && (x as Text).data.trim()) found.push({ t: x as Text, n, far: up + i });
        }
      }
    }
    return found.sort((a, b) => a.far - b.far);
  };

  const used = new Set<Text>();
  /** Calls a control by the nearest words on a side that name it, a number only where nothing else does. */
  const call = (c: SNode, side: Side): void => {
    let number: (() => void) | undefined;
    for (const { n, t: one } of beside(c, side))
      for (const t of one ? [one] : textsOf(n)) {
        const words = used.has(t) ? undefined : wordsOf(t);
        const letters = !!words && /\p{L}/u.test(words);
        if (!words || (number && !letters)) continue;
        const fields = rule(c.role).names(t, n);
        if (!fields.includes(c.el) || !read(t)) continue;
        // `Yes` or `On` says how something stands: a radio button alone is called by it.
        if (c.role !== 'radio' && isOf(words, 'boolean')) continue;
        const take = () => {
          if (fields.length === 1) used.add(t);
          out.set(c, { at: n, words });
        };
        if (letters) {
          take();
          return;
        }
        number = take;
      }
    number?.();
  };
  // What a person sees first: the words stay with it, and what is out of sight takes what is left.
  for (const some of [
    controls.filter((c) => c.level !== 'hidden'),
    controls.filter((c) => c.level === 'hidden'),
  ]) {
    for (const c of some) {
      const title = rule(c.role).titled.get(c.el);
      if (title) out.set(c, title);
    }
    for (let i = 0; i < SIDES.ticked.length; i++)
      for (const c of some) {
        const side = SIDES[TICKED.test(c.role) ? 'ticked' : 'other'][i];
        if (side && !out.has(c)) call(c, side);
      }
  }
  return out;
}

/** Whether words in an element of this role are its own, and call nothing beside it. */
export const keepsItsWords = (role: string): boolean => INTERACTIVE.has(role) && role !== 'treeitem';
