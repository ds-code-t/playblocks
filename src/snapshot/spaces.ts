// Spaces (K2; docs/design.md, "The composite from a clean sheet"): every box of a snapshot is in a
// space, and the spaces form one tree with a transform from each space to its parent: the screen,
// a window or viewport, nested frames, web pages grafted into a desktop window. The same shape
// holds on every surface, so a box can be mapped from any space to any other. Worked out from the
// frame of reference (C2) and the nested frames a capture records; nothing new is stored.
// Stored boxes are always written in the root space; a nested space's transform maps its own units
// (a frame's own CSS pixels, a grafted page's own viewport) to its parent's, so a box can be handed
// to the driver that owns that space: mapBox(spaces, box, 'root', 'w0').
import { applyBox, compose, IDENTITY, invert, type Transform } from './frame.ts';
import type { Box, SnapshotFile } from './model.ts';

export type SpaceKind = 'screen' | 'window' | 'viewport' | 'frame' | 'web';

export interface Space {
  id: string;
  kind: SpaceKind;
  parent?: string;
  /** From this space's units to its parent's. */
  toParent: Transform;
  /** Ref prefix of the nodes that belong to it (`f1`, `w0`); the root space has none. */
  prefix?: string;
  /** The node that hosts it in its parent (the iframe, the window's web pane). */
  host?: string;
}

/** The spaces of a snapshot: the root (window or viewport), the screen above it when known, nested ones. */
export function spacesOf(file: SnapshotFile): Space[] {
  const root: Space = {
    id: 'root',
    kind: file.kind === 'desktop' ? 'window' : 'viewport',
    toParent: IDENTITY,
  };
  const out: Space[] = [root];
  const f = file.frame;
  if (f?.origin) {
    // Box units to screen pixels: the scale, then the window's place on the screen.
    out.unshift({ id: 'screen', kind: 'screen', toParent: IDENTITY });
    root.parent = 'screen';
    root.toParent = { s: f.scale ?? 1, dx: f.origin.x, dy: f.origin.y };
  }
  for (const n of file.frames ?? []) {
    out.push({
      id: n.prefix,
      // A page grafted into a desktop window (C11) or a frame in a page.
      kind: file.kind === 'desktop' ? 'web' : 'frame',
      parent: 'root',
      prefix: n.prefix,
      host: n.ref,
      toParent: { s: n.scale, dx: n.offset.x, dy: n.offset.y },
    });
  }
  return out;
}

/** The space a node belongs to: the nested space whose prefix starts its ref, else the root. */
export function spaceOfRef(spaces: Space[], ref: string): Space {
  let best: Space | undefined;
  for (const s of spaces)
    if (s.prefix && ref.startsWith(s.prefix) && /^n\d/.test(ref.slice(s.prefix.length)))
      if (!best || s.prefix!.length > best.prefix!.length) best = s;
  return best ?? spaces.find((s) => s.id === 'root')!;
}

/** The transform from a space to the top of the tree. */
export function toTop(spaces: Space[], id: string): Transform {
  let t = IDENTITY;
  const seen = new Set<string>();
  for (
    let s = spaces.find((x) => x.id === id);
    s && !seen.has(s.id);
    s = spaces.find((x) => x.id === s!.parent)
  ) {
    seen.add(s.id);
    t = compose(s.toParent, t);
  }
  return t;
}

/** A box in one space, written in another. */
export function mapBox(spaces: Space[], box: Box, from: string, to: string): Box {
  const b = applyBox(compose(invert(toTop(spaces, to)), toTop(spaces, from)), box);
  // Rounded to a hundredth of a unit: the inverse leaves float dust.
  const r = (n: number) => Math.round(n * 100) / 100;
  return { x: r(b.x), y: r(b.y), w: r(b.w), h: r(b.h) };
}
