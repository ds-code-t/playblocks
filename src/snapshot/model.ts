// Snapshot data shapes. The canonical tree is the only stored tree; everything
// else here is a projection computed from it.

/** A saved snapshot: canonical markup plus capture metadata. */
export interface SnapshotFile {
  v: 1;
  kind: 'browser' | 'desktop';
  viewport: { width: number; height: number };
  /** Canonical markup with data-pb-* capture attributes. */
  html: string;
  meta?: { url?: string; title?: string; app?: string; capturedAt?: string };
  /** Screenshot file next to the snapshot, if any. */
  screenshot?: string;
  /** Where the snapshot was taken from (composite rebuild C2); absent in older snapshots. */
  frame?: FrameOfReference;
  /** Nested frames: each iframe's content box inside the top viewport (offset, then scale). */
  frames?: NestedFrame[];
}

/**
 * The frame of reference of a capture (Dan, 2026-12-05, locked). Boxes are in CSS pixels relative
 * to the viewport (page) or in window pixels (desktop); this says how that space sits in the
 * world, so pictures, frames and screens map onto it without guessing.
 */
export interface FrameOfReference {
  /** The page's scroll at capture (CSS pixels); 0,0 on the desktop. */
  scroll: { x: number; y: number };
  /** Device pixels per box unit: the device pixel ratio (page) or monitor scale (desktop), when known. */
  scale?: number;
  /** Where the viewport or window sits on the screen, when known. */
  origin?: { x: number; y: number };
  /** When the tree was captured (ms since the epoch). */
  treeAt: number;
  /** When the picture kept with the snapshot was taken, if one was. */
  imageAt?: number;
  /** That picture's pixels per box unit (1 for CSS-scale page pictures). */
  imageScale?: number;
}

export interface NestedFrame {
  /** Ref prefix of the frame's nodes (f1, f2, ...). */
  prefix: string;
  /** Ref of the <iframe> element in its parent. */
  ref: string;
  offset: { x: number; y: number };
  scale: number;
}

export type Level = 'visible' | 'reachable' | 'hidden';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RevealAction {
  action: 'scroll' | 'expand' | 'open' | 'resize' | 'dismiss';
  /** Node ref, or "page" / "window". */
  target: string;
  dx?: number;
  dy?: number;
  width?: number;
  height?: number;
}

export interface SNode {
  ref: string;
  el: Element;
  tag: string;
  role: string;
  name: string;
  text: string;
  value?: string;
  states: string[];
  level: Level;
  reveal?: RevealAction[];
  box?: Box;
  section?: string;
  label?: { ref: string; score: number; text: string };
  fg?: [number, number, number];
  bg?: [number, number, number];
  contrast?: number;
  parent?: string;
  depth: number;
  order: number;
}

/** Capture attributes written by drivers. */
export const ATTR = {
  id: 'data-pb-id',
  box: 'data-pb-box',
  display: 'data-pb-display',
  hidden: 'data-pb-hidden',
  hit: 'data-pb-hit',
  cover: 'data-pb-cover',
  overflow: 'data-pb-ov',
  scroll: 'data-pb-scroll',
  pageScroll: 'data-pb-page-scroll',
  fg: 'data-pb-fg',
  bg: 'data-pb-bg',
  path: 'data-pb-path',
  hash: 'data-pb-hash',
  value: 'data-pb-value',
  checked: 'data-pb-checked',
} as const;
