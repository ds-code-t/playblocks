// What is drawn over what on a page, worked out from DevTools' DOMSnapshot reply.
//
// DevTools numbers the page's layers in the order they are painted and gives every element the
// number of the layer it is in. Within a layer CSS draws in steps: the backgrounds of the blocks,
// then the floats, then the lines (text, and what stands in a line: a button, a picture), each step
// in the order of the page. So a button floated beside a heading that comes after it lies over the
// heading's box, and the page's order alone says the opposite. A float, an item of a flex box or a
// grid and what stands in a line as one box is drawn whole in its turn, by the same steps inside it.
//
// Two of DevTools' numbers say something else than the order. A layer placed behind (a negative
// `z-index`) is numbered after the layer it is behind, and is drawn after that layer's own
// background alone. And an element that only cuts off what overflows it (every field is one) has a
// number of its own, and is drawn with the elements round it.

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the order needs of a node of the reply. */
export interface PaintedNode {
  /** Its place in its document: before everything it holds. */
  i: number;
  type: number;
  name: string;
  parent?: PaintedNode;
  kids: PaintedNode[];
  /** before, after or marker, for what a style draws. */
  pseudoKind?: string;
  style?: Partial<Record<string, string>>;
  /** Its layer's number; a node that is not laid out has none. */
  paint?: number;
  /** A text's drawn pieces. */
  runs?: Rect[];
}

/** A layer: its number, and the place in the order of what it holds beyond its own background. */
interface Layer {
  num: number;
  content: number;
}

/** A box drawn whole in its turn, in the box it stands in. */
interface Whole {
  up?: Whole;
  step: number;
  order: number;
  depth: number;
}

/** When a node is drawn in the box it stands in: the step, then the order in it. */
interface Slot {
  whole: Whole;
  step: number;
  order: number;
}

const OWN = 0;
const BLOCK = 1;
const FLOAT = 2;
const LINE = 3;

const FLEX = /(^|-)(flex|grid|box)$/;
const LINE_BOX = /^inline-/;

/** Whether a style value says something else than what it is without one ('' where it was not read). */
const says = (v: string | undefined, none: string): boolean => !!v && v !== none;

/**
 * Whether an element holds what is placed `fixed` in it, as the window does (a moved, filtered or
 * contained element), and so what is placed `absolute` too.
 */
export const holdsFixed = (st: PaintedNode['style']): boolean =>
  says(st?.transform, 'none') ||
  says(st?.filter, 'none') ||
  (says(st?.['will-change'], 'auto') && /transform|filter|perspective|contain/.test(st!['will-change']!)) ||
  (says(st?.contain, 'none') && /\b(paint|layout|strict|content)\b/.test(st!.contain!));

/** The boxes of a table that take no pointer and are drawn by their cells: rows, their groups, columns. */
export const TABLE_PART = /^table-(row|column|header|footer)/;

/** The painting order of one document's nodes. */
export class PaintOrder {
  /** By a node's place: its layer, whether the layer is its own, and the last node it holds. */
  readonly #layer: (Layer | undefined)[] = [];
  readonly #own: boolean[] = [];
  readonly #end: number[] = [];
  readonly #size: number;
  readonly #slots = new Map<PaintedNode, { slot: Slot; inside: Whole }>();

  constructor(list: PaintedNode[]) {
    this.#size = list.length;
    for (const n of list) this.#end.push(n.i);
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i].parent;
      if (p) this.#end[p.i] = Math.max(this.#end[p.i], this.#end[i]);
    }
    const behind: { at: number; of: Layer }[] = [];
    /** The nodes with a layer of their own, in the order of the page. */
    const owners: PaintedNode[] = [];
    for (const n of list) {
      if (n.paint === undefined) continue;
      const up = this.#up(n);
      const from = up && this.#layer[up.i];
      if (up && from && (n.paint === up.paint || cutsOnly(n, up))) {
        this.#layer[n.i] = from;
        continue;
      }
      this.#layer[n.i] = { num: n.paint, content: n.paint };
      this.#own[n.i] = true;
      owners.push(n);
      if (!up || !(Number(n.style?.['z-index']) < 0) || !(placed(n) || inFlex(up))) continue;
      // The layer it is behind: the nearest round it that is painted before it.
      let p: PaintedNode | undefined = up;
      while (p && !(this.#own[p.i] && p.paint! < n.paint)) p = this.#up(p);
      if (p) behind.push({ at: owners.length - 1, of: this.#layer[p.i]! });
    }
    // What it holds is behind with it.
    for (const { at, of } of behind)
      for (let k = at; k < owners.length && owners[k].i <= this.#end[owners[at].i]; k++)
        of.content = Math.max(of.content, owners[k].paint! + 0.5);
  }

  /**
   * Which of two is drawn over the other at a point both are at: above 0 the first, below 0 the second.
   * With no point, their boxes are asked about, not their words.
   */
  compare(a: PaintedNode, b: PaintedNode, x = Number.NaN, y = Number.NaN): number {
    const byLayer = this.#place(a, x, y) - this.#place(b, x, y);
    if (byLayer || a === b) return byLayer;
    // What an element holds is over it.
    if (this.holds(a, b)) return -1;
    if (this.holds(b, a)) return 1;
    let p = this.#at(a, x, y);
    let q = this.#at(b, x, y);
    // Up to the box both stand in.
    while (p.whole !== q.whole && (p.whole.up || q.whole.up)) {
      const [d, e] = [p.whole.depth, q.whole.depth];
      if (d >= e) p = out(p);
      if (e >= d) q = out(q);
    }
    return p.step - q.step || p.order - q.order;
  }

  /** Whether a node is the other, or holds it. */
  holds(n: PaintedNode, inside: PaintedNode): boolean {
    return n.i <= inside.i && inside.i <= this.#end[n.i];
  }

  /** Its layer: over what is placed behind it, but for its own ground, where none of its words stand. */
  #place(n: PaintedNode, x: number, y: number): number {
    const layer = this.#layer[n.i];
    if (!layer) return -1;
    const ground = this.#own[n.i] && layer.content !== layer.num && !textAt(n, x, y);
    return ground ? layer.num : layer.content;
  }

  /** The nearest laid-out node round a node (`display: contents` has no box). */
  #up(n: PaintedNode): PaintedNode | undefined {
    let p = n.parent;
    while (p && p.paint === undefined) p = p.parent;
    return p;
  }

  /** When a node is drawn, and the box what it holds is drawn in. */
  #slot(n: PaintedNode): { slot: Slot; inside: Whole } {
    let got = this.#slots.get(n);
    if (got) return got;
    const up = this.#up(n);
    const st = n.style ?? {};
    // What a style draws after an element comes after all the element holds.
    const at = n.pseudoKind === 'after' && n.parent ? this.#end[n.parent.i] + 0.5 : n.i;
    if (!up || this.#own[n.i]) {
      const whole: Whole = { step: OWN, order: at, depth: 0 };
      got = { slot: { whole, step: OWN, order: at }, inside: whole };
    } else {
      const { inside } = this.#slot(up);
      const flex = inFlex(up);
      const display = st.display ?? '';
      const floats = !flex && says(st.float, 'none');
      if (flex || floats || LINE_BOX.test(display) || n.name.toLowerCase() === 'svg') {
        const whole: Whole = {
          up: inside,
          step: floats ? FLOAT : LINE,
          order: flex ? (Number(st.order) || 0) * (this.#size + 1) + at : at,
          depth: inside.depth + 1,
        };
        got = { slot: { whole, step: OWN, order: at }, inside: whole };
      } else got = { slot: { whole: inside, step: display === 'inline' ? LINE : BLOCK, order: at }, inside };
    }
    this.#slots.set(n, got);
    return got;
  }

  /** When what a node shows at a point is drawn: its own text there comes with the lines. */
  #at(n: PaintedNode, x: number, y: number): Slot {
    const { slot, inside } = this.#slot(n);
    const text = textAt(n, x, y);
    return text ? { whole: inside, step: LINE, order: text.i } : slot;
  }
}

/** A box drawn whole, as a node of the box it stands in. */
const out = ({ whole }: Slot): Slot => ({ whole: whole.up!, step: whole.step, order: whole.order });

/** An element's own text drawn at a point. */
const textAt = (n: PaintedNode, x: number, y: number): PaintedNode | undefined =>
  n.kids.find((k) => k.runs?.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h));

const placed = (n: PaintedNode): boolean => says(n.style?.position, 'static');

const inFlex = (up: PaintedNode): boolean => FLEX.test(up.style?.display ?? '');

/** Whether an element with a layer of its own has it only to cut off what overflows it. */
function cutsOnly(n: PaintedNode, up: PaintedNode): boolean {
  const st = n.style;
  if (!st || (!says(st['overflow-x'], 'visible') && !says(st['overflow-y'], 'visible'))) return false;
  return !(
    placed(n) ||
    holdsFixed(st) ||
    Number(st.opacity) < 1 ||
    says(st['mix-blend-mode'], 'normal') ||
    says(st['clip-path'], 'none') ||
    says(st['will-change'], 'auto') ||
    (inFlex(up) && says(st['z-index'], 'auto'))
  );
}
