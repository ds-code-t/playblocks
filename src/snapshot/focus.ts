// The focus mode (batch 10, G131; Dan, voice, 2026-12-07 09:31 to 09:32, locked; was G105's unbuilt
// part): a full composite of one element or region, a mini composite linked to the one it came
// from. It records its bounding box within the parent composite, and its nodes keep the parent's
// ids (refs), order and boxes, so anything found in it maps straight back. Uses: picture, colour,
// canvas and OCR matching inside one region; an agent zooming in on one area without paying for
// the whole page; a failure capturing just the area around the broken element; heavy checks on part
// of a giant page. Extendable: it is an ordinary snapshot file with a `focus` link.
//
// A core with generic inputs (principle 21): a snapshot and an element or a box in, a snapshot file
// out. Nothing here captures; the parent composite is the input.
import { PbError } from '../registry/index.ts';
import { ATTR, type Box, type SnapshotFile } from './model.ts';
import { parseBox, type Snapshot } from './snapshot.ts';

/** The link from a focused composite to its parent. */
export interface FocusLink {
  /** The element it focuses on (a ref of the parent), when it was made for one. */
  ref?: string;
  /** Its bounding box within the parent composite (the parent's frame of reference). */
  box: Box;
  /** Where the parent is (a file), when known. */
  parent?: string;
  /** How many of the parent's nodes it keeps, of how many. */
  nodes: number;
  of: number;
}

const boxOf = (el: Element): Box | undefined => parseBox(el.getAttribute(ATTR.box));

const meets = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * A mini composite of one element (its whole subtree, plus whatever else is drawn over its box, such
 * as an overlay, a badge or a covering dialog) or of a region (every element drawn in it). `margin`
 * widens the region on every side (the area around a failing element). Ancestors are kept as the
 * path to each kept node, so order, nesting and sections stay as in the parent.
 */
export function focusOf(
  parent: Snapshot,
  target: { ref?: string; box?: Box; margin?: number; parentFile?: string },
): SnapshotFile & { focus: FocusLink } {
  let region = target.box;
  let root: Element | undefined;
  if (target.ref) {
    const n = parent.node(target.ref);
    root = n.el;
    region = region ?? n.box ?? boxOf(n.el);
  }
  if (!region && !root)
    throw new PbError('E_INPUT', 'focus needs an element (a ref) or a region (x,y,w,h)', {
      possibleCause: 'this may be because neither a ref nor a box was given',
    });
  const m = target.margin ?? 0;
  const area = region
    ? { x: region.x - m, y: region.y - m, w: region.w + 2 * m, h: region.h + 2 * m }
    : undefined;
  // Mark what to keep: the element's subtree, everything drawn in the area, and their ancestors.
  const keep = new Set<Element>();
  const up = (el: Element | null) => {
    for (let e = el; e && !keep.has(e); e = e.parentElement) keep.add(e);
  };
  if (root) {
    up(root);
    for (const e of root.querySelectorAll('*')) keep.add(e);
  }
  if (area)
    for (const n of parent.nodes) {
      const b = n.box ?? boxOf(n.el);
      if (b && b.w > 0 && b.h > 0 && meets(b, area)) up(n.el);
    }
  // A copy of the parent's markup with only what is kept; every kept node keeps its data-pb-id.
  const doc = parent.doc;
  const copy = doc.documentElement.cloneNode(true) as Element;
  const origAll = [doc.documentElement, ...doc.documentElement.querySelectorAll('*')];
  const copyAll = [copy, ...copy.querySelectorAll('*')];
  const drop: Element[] = [];
  origAll.forEach((o, i) => {
    const tag = o.tagName.toLowerCase();
    if (tag === 'html' || tag === 'head' || tag === 'body' || keep.has(o)) return;
    // Inside a kept element's subtree nothing is dropped (the element is whole).
    if (root && root.contains(o)) return;
    drop.push(copyAll[i]);
  });
  for (const e of drop) e.remove();
  const kept = parent.nodes.filter((n) => keep.has(n.el) || (root ? root.contains(n.el) : false)).length;
  const box = area ?? boxOf(root!) ?? { x: 0, y: 0, w: 0, h: 0 };
  return {
    ...parent.file,
    html: copy.outerHTML,
    focus: {
      ...(target.ref ? { ref: target.ref } : {}),
      box,
      ...(target.parentFile ? { parent: target.parentFile } : {}),
      nodes: kept,
      of: parent.nodes.length,
    },
  };
}
