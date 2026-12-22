// A kept page as the views draw it: the Drawable copy, where each element a person can tell apart
// stands and what is known of it, and what changed since another page of the same run. The boxes are
// the frame's own (what was on screen at that moment), so they stay right where the copy's own layout
// differs from the screen. A desktop app's window has no copy; its picture stands in for it.
import { existsSync } from 'node:fs';
import {
  assetIn,
  ATTR,
  type Change,
  changesBetween,
  drawFrame,
  frameFile,
  INTERACTIVE,
  readFrame,
  Snapshot,
  type SnapshotFile,
  type SNode,
} from '../snapshot/index.ts';
import { PbError } from '../registry/index.ts';

type BoxOf = [x: number, y: number, w: number, h: number];

/** An element of a kept page, as a mark over it and as its details. */
interface ElementSeen {
  ref: string;
  role: string;
  name: string;
  level: string;
  states: string[];
  box: BoxOf;
  value?: string;
  /** Why it is not visible, when it is not. */
  why?: string;
  /** A person can act on it. */
  act?: true;
  /** Past the screen's edge: the window's picture has it, and nobody saw it. */
  off?: true;
  /** A tab that is not the one shown: what it holds was not captured. */
  shut?: true;
}

export interface PageSeen {
  frame: string;
  kind: SnapshotFile['kind'];
  title: string;
  url: string;
  /** The window the boxes are in, and how far the page was scrolled. */
  w: number;
  h: number;
  scroll: { x: number; y: number };
  /** The boxes in it that scroll: how far each was from its start, and how far it goes. */
  boxes: { ref: string; x: number; y: number; across: number; down: number }[];
  /** The Drawable copy; none for a desktop app's window. */
  html?: string;
  elements: ElementSeen[];
  /** What changed since the page asked for: a box of this page, or of the earlier one for what is gone. */
  changes?: { kind: Change['kind']; ref: string; name: string; box?: BoxOf }[];
}

const boxOf = (n: SNode): BoxOf | undefined =>
  n.box && n.box.w >= 1 && n.box.h >= 1 ? [n.box.x, n.box.y, n.box.w, n.box.h] : undefined;

/** The elements a person can tell apart: a page is drawn whole, and an app's picture is its window alone. */
function elementsOf(snap: Snapshot): ElementSeen[] {
  const { width, height } = snap.file.viewport;
  const whole = snap.file.kind === 'browser';
  const { origin, screen } = snap.file.frame ?? {};
  const out: ElementSeen[] = [];
  for (const n of snap.nodes) {
    const box = boxOf(n);
    if (!box || n.level === 'hidden' || !n.role || /^(generic|none|presentation)$/.test(n.role)) continue;
    const [x, y, w, h] = box;
    if (!whole && (x >= width || y >= height || x + w <= 0 || y + h <= 0)) continue;
    const off =
      !!origin &&
      !!screen &&
      (x + origin.x < screen.x ||
        y + origin.y < screen.y ||
        x + origin.x + w > screen.x + screen.w ||
        y + origin.y + h > screen.y + screen.h);
    out.push({
      ref: n.ref,
      role: n.role,
      name: n.name,
      level: n.level,
      states: n.states,
      box,
      ...(n.value ? { value: n.value } : {}),
      ...(n.why ? { why: n.why } : {}),
      ...(INTERACTIVE.has(n.role) ? { act: true as const } : {}),
      ...(off ? { off: true as const } : {}),
      ...(n.role === 'tab' && n.el.getAttribute('aria-selected') === 'false' ? { shut: true as const } : {}),
    });
  }
  return out;
}

/** The boxes in a page that a person scrolls, or that were scrolled. */
const boxesOf = (snap: Snapshot): PageSeen['boxes'] =>
  snap.nodes.flatMap(({ ref, el }) => {
    const [x, y, w, h, cw, ch] = (el.getAttribute(ATTR.scroll) ?? '').split(',').map(Number);
    const [across, down] = [Math.max(0, w - cw) || 0, Math.max(0, h - ch) || 0];
    const scrolls = x || y || /auto|scroll/.test(el.getAttribute(ATTR.overflow) ?? '');
    return scrolls && (across || down) ? [{ ref, x, y, across, down }] : [];
  });

/** A page kept in a store of frames, as the views need it; `against` an earlier page of the same store. */
export function pageSeen(store: string, frame: string, against?: string): PageSeen {
  const file = (id: string) => {
    const f = frameFile(store, id);
    if (!existsSync(f)) throw new PbError('E_NOT_FOUND', `no page ${id} in the run records`);
    return readFrame(f);
  };
  return seen(file(frame), store, frame, against === undefined ? undefined : file(against));
}

/** A frame, with the store its drawing's assets are in, as the views need it. */
export function seen(f: SnapshotFile, store: string, id: string, before?: SnapshotFile): PageSeen {
  const snap = new Snapshot(f);
  const scroll = f.frame?.scroll as { x: number; y: number } | undefined;
  return {
    frame: id,
    kind: f.kind,
    title: f.meta?.title ?? '',
    url: f.meta?.url ?? '',
    w: f.viewport.width,
    h: f.viewport.height,
    scroll: { x: scroll?.x ?? 0, y: scroll?.y ?? 0 },
    boxes: boxesOf(snap),
    ...(f.kind === 'browser' ? { html: drawFrame(f, (n) => assetIn(store, n)) } : {}),
    elements: elementsOf(snap),
    ...(before
      ? {
          changes: changesBetween(new Snapshot(before), snap).map((c) => {
            const n = c.kind === 'gone' ? c.was : c.n;
            const box = boxOf(n);
            return { kind: c.kind, ref: n.ref, name: n.name, ...(box ? { box } : {}) };
          }),
        }
      : {}),
  };
}
