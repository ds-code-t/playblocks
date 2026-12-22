// A checkbox, a switch, a radio button or a slider the page draws itself: the browser's own box or
// thumb is hidden by a style (see-through, clipped away, of no size) and something else is drawn for
// it, beside it, around it or as its label. What a person sees and presses is that drawing, so the
// control is as visible as its drawing is. One for which nothing is drawn stays hidden.
import { ATTR, type SNode } from './model.ts';
import type { Known } from './roles.ts';

/** The kinds of input a page draws itself. */
const DRAWN_ANEW = /^(checkbox|radio|range)$/;
/** What is drawn for one, a box, a switch or a thumb, is at least and at most this big (CSS pixels). */
const LEAST = 4;
const MOST = { w: 100, h: 64 };
/** It is looked for around the input this many elements up. */
const UP = 3;

interface Face {
  /** What is drawn for the control. */
  drawn: SNode;
  /** The control takes the pointer itself, see-through over its drawing; else a press goes to the drawing. */
  own: boolean;
}

interface Tree {
  byEl: Map<Element, SNode>;
  ancestors(n: SNode): SNode[];
}

const kindOf = (e: Element): string =>
  e.localName === 'input' ? (e.getAttribute('type') ?? '').toLowerCase() : '';
const shown = (n: SNode | undefined): n is SNode & { box: NonNullable<SNode['box']> } =>
  !!n?.box && n.level !== 'hidden';
const sized = (n: SNode): boolean => !!n.box && n.box.w >= LEAST && n.box.h >= LEAST;
const small = (n: SNode): boolean => sized(n) && n.box!.w <= MOST.w && n.box!.h <= MOST.h;

/** What is drawn for a hidden input, where something is; undefined for any other element. */
export function faceOf(tree: Tree, n: SNode, known: Known): Face | undefined {
  const kind = kindOf(n.el);
  if (n.level !== 'hidden' || !DRAWN_ANEW.test(kind) || n.el.closest('[aria-hidden="true"]'))
    return undefined;
  if (kind === 'range') {
    // The thumb it stands in: its keys move it, and a press or a drag goes to the thumb.
    const thumb = tree.ancestors(n).slice(0, UP).find(shown);
    return thumb && small(thumb) ? { drawn: thumb, own: false } : undefined;
  }
  const part = partBeside(tree, n);
  const own = n.why === 'transparent' && sized(n) && n.el.getAttribute(ATTR.hit) !== '0';
  if (part && own) return { drawn: part, own };
  const label = [n.el.closest('label'), ...known.labelsOf(n.el)]
    .map((e) => (e ? tree.byEl.get(e) : undefined))
    .find(shown);
  if (label) {
    if (part && label.el.contains(part.el)) return { drawn: part, own: false };
    // A label alone tells of a box that is taken out of sight, not of one that is taken away.
    return n.why === 'display none' || n.why === 'visibility hidden'
      ? undefined
      : { drawn: label, own: false };
  }
  // With no label, a drawing that takes the click itself.
  const clicked =
    part && [part, ...tree.ancestors(part).slice(0, UP)].some((a) => a.el.hasAttribute(ATTR.click));
  return clicked ? { drawn: part, own: false } : undefined;
}

/** The small thing with no words drawn beside an input, or beside what holds the input alone. */
function partBeside(tree: Tree, n: SNode): SNode | undefined {
  let at: Element = n.el;
  for (let up = 0; up < UP && at.parentElement; up++) {
    for (const next of ['nextElementSibling', 'previousElementSibling'] as const)
      for (let e = at[next]; e && !kindOf(e) && !e.querySelector('input'); e = e[next]) {
        const s = tree.byEl.get(e);
        if (shown(s) && small(s) && !(e.textContent ?? '').trim()) return s;
      }
    at = at.parentElement;
    if (at.localName === 'label' || (at.textContent ?? '').trim()) return undefined;
  }
  return undefined;
}
