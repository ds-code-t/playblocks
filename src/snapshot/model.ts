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
