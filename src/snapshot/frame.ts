// The frame of reference (composite rebuild, step C2; docs/design.md, "The rebuild"). A snapshot's
// boxes are in its own units (CSS pixels relative to the viewport for a page, window pixels for a
// desktop window). Everything that maps them somewhere else (a picture, a nested frame, the
// screen) goes through one small transform: scale, then shift. Nested spaces compose; the
// inverse maps a picture point back to the snapshot.
import type { Box } from './model.ts';

/** p' = s * p + (dx, dy). */
export interface Transform {
  s: number;
  dx: number;
  dy: number;
}

export const IDENTITY: Transform = Object.freeze({ s: 1, dx: 0, dy: 0 });

/** `outer` after `inner`: a point goes through inner first. */
export function compose(outer: Transform, inner: Transform): Transform {
  return { s: outer.s * inner.s, dx: outer.s * inner.dx + outer.dx, dy: outer.s * inner.dy + outer.dy };
}

export function invert(t: Transform): Transform {
  if (!t.s) throw new RangeError('a transform with scale 0 has no inverse');
  return { s: 1 / t.s, dx: -t.dx / t.s, dy: -t.dy / t.s };
}

export function applyPoint(t: Transform, x: number, y: number): { x: number; y: number } {
  return { x: t.s * x + t.dx, y: t.s * y + t.dy };
}

export function applyBox(t: Transform, b: Box): Box {
  return { x: t.s * b.x + t.dx, y: t.s * b.y + t.dy, w: t.s * b.w, h: t.s * b.h };
}

/**
 * Where a snapshot box lands in a picture. Boxes are relative to the viewport as it was when the
 * tree was captured (`treeScroll`). A full-page picture is in page coordinates, so a box moves by
 * the tree's scroll; a viewport picture shows the page at its own scroll, so a box moves by the
 * difference. `imageScale` is the picture's pixels per box unit (1 for CSS-scale pictures).
 */
export function pictureTransform(
  treeScroll: { x: number; y: number },
  picture: { fullPage: boolean; scroll?: { x: number; y: number }; imageScale?: number },
): Transform {
  const s = picture.imageScale ?? 1;
  const at = picture.fullPage ? { x: 0, y: 0 } : (picture.scroll ?? treeScroll);
  return { s, dx: (treeScroll.x - at.x) * s, dy: (treeScroll.y - at.y) * s };
}
