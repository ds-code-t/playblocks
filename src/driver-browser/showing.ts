// Where a page's window shows a given text, read from outside: the boxes a picture's covers are
// made of. One DevTools read for each process of the page (a frame of another site has its own),
// and a frame's own place asked only when something shows inside it. No script runs in the tab.
import type { CDPSession, Frame, Page } from '@playwright/test';
import { captureBoxes, type DsReply, type FrameElement, type Sought, textShowing } from './domsnap.ts';
import { ownerOf } from './refs.ts';
import { outside, screenScale } from './session.ts';
import { EVERYWHERE, type PictureBox } from './shot.ts';

/**
 * Where a document stands in the window: the place of its corner, and how far one CSS pixel of its own
 * goes in the window, across and down (a frame that a style makes smaller or turns).
 */
interface Place {
  x: number;
  y: number;
  across: [x: number, y: number];
  down: [x: number, y: number];
}
const WINDOW: Place = { x: 0, y: 0, across: [1, 0], down: [0, 1] };

/** A document's box in the window: the upright box round it where the document is turned. */
function placed({ x, y, across, down }: Place, b: PictureBox): PictureBox {
  const corner = (dx: number, dy: number) => [
    x + dx * across[0] + dy * down[0],
    y + dx * across[1] + dy * down[1],
  ];
  const corners = [0, 1].flatMap((i) => [0, 1].map((k) => corner(b.x + i * b.width, b.y + k * b.height)));
  const [xs, ys] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  return { x: x0, y: y0, width: Math.max(...xs) - x0, height: Math.max(...ys) - y0 };
}

/** A document read, or a part of one: how far it is zoomed as a whole, and where it stands (a box: somewhere in it). */
interface Stands {
  zoom: number;
  at: Place | PictureBox;
}

/**
 * Where a frame element's document stands, inside its border, in the window the session's document
 * stands in (`at`); the box round the whole frame where a style tilts it out of the page's plane, so
 * that no one step across is the next one's. DevTools gives an element's corners as its document would
 * have them were it not zoomed as a whole (`outer`), and its size as if nothing zoomed it (`zoom`);
 * what the frame's own document holds is drawn zoomed already.
 */
async function innerOf(
  cdp: CDPSession,
  backendNodeId: number,
  at: Place,
  outer: number,
  zoom: number,
): Promise<Place | PictureBox> {
  const { model } = (await cdp.send('DOM.getBoxModel', { backendNodeId })) as {
    model: { content: number[]; border: number[]; width: number; height: number };
  };
  const [ax, ay, bx, by, cx, cy, dx, dy] = model.border.map((n) => n * outer);
  const inWindow = (x: number, y: number) => placed(at, { x, y, width: 0, height: 0 });
  if (Math.abs(ax + cx - bx - dx) > 1 || Math.abs(ay + cy - by - dy) > 1) {
    const all = [inWindow(ax, ay), inWindow(bx, by), inWindow(cx, cy), inWindow(dx, dy)];
    const [x, y] = [Math.min(...all.map((p) => p.x)), Math.min(...all.map((p) => p.y))];
    return {
      x,
      y,
      width: Math.max(...all.map((p) => p.x)) - x,
      height: Math.max(...all.map((p) => p.y)) - y,
    };
  }
  const turned = (x: number, y: number): [number, number] => [
    x * at.across[0] + y * at.down[0],
    x * at.across[1] + y * at.down[1],
  ];
  const [w, h] = [(model.width || 1) * zoom, (model.height || 1) * zoom];
  const corner = inWindow(model.content[0] * outer, model.content[1] * outer);
  return {
    x: corner.x,
    y: corner.y,
    across: turned((bx - ax) / w, (by - ay) / w),
    down: turned((dx - ax) / h, (dy - ay) / h),
  };
}

/** A text's box with its shadows, which a style may cast far from it (`text-shadow` as the browser gives it). */
function withShadows(b: PictureBox, style: string, zoom: number): PictureBox {
  let [x0, y0, x1, y1] = [b.x, b.y, b.x + b.width, b.y + b.height];
  for (const m of style.matchAll(/(-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px/g)) {
    const [dx, dy, blur] = [m[1], m[2], m[3]].map((n) => Number(n) * zoom);
    x0 = Math.min(x0, b.x + dx - blur);
    y0 = Math.min(y0, b.y + dy - blur);
    x1 = Math.max(x1, b.x + b.width + dx + blur);
    y1 = Math.max(y1, b.y + b.height + dy + blur);
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** A node that shows what is sought, or a frame round one: where it stands says where that shows. */
export interface ShownNode {
  /** DevTools' number for it, in the page's process or in that of the `frame` it stands in. */
  backend: number;
  frame?: Frame;
  /**
   * How far what it shows stands out of it on each side (a shadow), where its own pixels are the window's;
   * none in a frame, or where something is zoomed.
   */
  out?: { left: number; top: number; right: number; bottom: number };
  /** It is not drawn now, and a style may show it at any moment with nothing written. */
  away?: true;
}

/**
 * The boxes, in the window's CSS pixels, of every text and typed value the page draws that shows what
 * is sought: in the page, its shadow roots (closed ones too) and its frames; the nodes that show it, the
 * frames round them too, then those that would and are not drawn now; and a node in each closed shadow root there. Empty in a browser without DevTools.
 */
export async function boxesShowing(
  page: Page,
  sought: Sought,
): Promise<{ boxes: PictureBox[]; nodes: ShownNode[]; closed: { backend: number; frame?: Frame }[] }> {
  const cdp = await outside(page);
  const boxes: PictureBox[] = [];
  const nodes: ShownNode[] = [];
  const closed: { backend: number; frame?: Frame }[] = [];
  const away: ShownNode[] = [];
  if (!cdp) return { boxes, nodes, closed };
  /** Each session's frame, the element that holds it, and those that hold its further documents. */
  const seen = new Map<
    CDPSession,
    { frame?: Frame; host?: { cdp: CDPSession; element: FrameElement }; frames: Map<number, FrameElement> }
  >();
  const framed = new Set<FrameElement>();
  /** Note a frame element that holds a document which shows it, and those round that, out to the page itself. */
  const roundOf = (session: CDPSession, element: FrameElement | undefined): void => {
    const { frame, host, frames } = seen.get(session)!;
    for (let el = element; el; el = frames.get(el.doc)) {
      if (framed.has(el)) return;
      framed.add(el);
      const inWindow = session === cdp && !el.doc && el.zoom === 1;
      nodes.push({
        backend: el.backend,
        ...(frame ? { frame } : {}),
        ...(inWindow ? { out: { left: 0, top: 0, right: 0, bottom: 0 } } : {}),
      });
    }
    if (host) roundOf(host.cdp, host.element);
  };
  /** Where each session's own document stands. */
  const roots = new Map<CDPSession, Stands>();
  /** Frames of another process, each with the session that sees its element and where that stands. */
  const hosts: { cdp: CDPSession; element: FrameElement; in: Stands }[] = [];
  const read = async (session: CDPSession, root: Stands, frame?: Frame, host?: (typeof hosts)[number]) => {
    roots.set(session, root);
    const found = textShowing(await captureBoxes(session), sought);
    seen.set(session, { frame, host, frames: found.frames });
    for (const backend of found.closed) closed.push({ backend, ...(frame ? { frame } : {}) });
    for (const { backend, doc, zoom } of found.away) {
      const inWindow = session === cdp && !doc && zoom === 1;
      const out = { left: 0, top: 0, right: 0, bottom: 0 };
      away.push({ backend, ...(frame ? { frame } : {}), ...(inWindow ? { out } : {}), away: true });
    }
    if (!found.hits.length && !found.hosts.length) return;
    // Each session's own, where a frame counts what zooms it: under an emulated screen a frame of another
    // site has another than the page.
    const px = (await screenScale(session)) / root.zoom;
    const known = new Map<number, Promise<Stands | undefined>>([[0, Promise.resolve(root)]]);
    /** Where a document of the reply stands; undefined for a frame that went away meanwhile, which shows nothing to cover. */
    const stands = (doc: number): Promise<Stands | undefined> => {
      let got = known.get(doc);
      if (!got) known.set(doc, (got = inFrame(found.frames.get(doc))));
      return got;
    };
    const inFrame = async (element: FrameElement | undefined): Promise<Stands | undefined> => {
      const outer = element && (await stands(element.doc));
      return outer && inside(session, element, outer, root).catch(() => undefined);
    };
    for (const hit of found.hits) {
      const on = await stands(hit.doc);
      if (!on) continue;
      const box = { x: hit.box.x / px, y: hit.box.y / px, width: hit.box.w / px, height: hit.box.h / px };
      const zoom = on.zoom * hit.zoom;
      const all = withShadows(box, hit.shadow, zoom);
      boxes.push('width' in on.at ? on.at : placed(on.at, all));
      const [left, top] = [box.x - all.x, box.y - all.y];
      const out = {
        left,
        top,
        right: all.width - box.width - left,
        bottom: all.height - box.height - top,
      };
      const inWindow = session === cdp && !hit.doc && zoom === 1;
      nodes.push({ backend: hit.backend, ...(frame ? { frame } : {}), ...(inWindow ? { out } : {}) });
      roundOf(session, found.frames.get(hit.doc));
    }
    for (const element of found.hosts) {
      const outer = await stands(element.doc);
      if (outer) hosts.push({ cdp: session, element, in: outer });
    }
  };
  /** Where a frame's document stands. The session gives every element's corners in its own window, whichever document holds it. */
  const inside = async (
    session: CDPSession,
    element: FrameElement,
    outer: Stands,
    root: Stands,
  ): Promise<Stands> => {
    const zoom = outer.zoom * element.zoom;
    if ('width' in outer.at || 'width' in root.at) return { zoom, at: outer.at };
    return { zoom, at: await innerOf(session, element.backend, root.at, outer.zoom, zoom) };
  };
  await read(cdp, { zoom: 1, at: WINDOW });
  for (const frame of hosts.length ? page.frames() : []) {
    if (frame === page.mainFrame() || frame.isDetached()) continue;
    const fcdp = await outside(frame);
    if (!fcdp) continue; // Same process: already in a reply.
    try {
      const owner = await ownerOf(frame);
      const host = hosts.find((h) => h.cdp === owner.cdp && h.element.backend === owner.backend);
      if (host)
        await read(fcdp, await inside(host.cdp, host.element, host.in, roots.get(host.cdp)!), frame, host);
    } catch {
      // A frame that navigated or closed meanwhile shows nothing to cover.
    }
  }
  return { boxes, nodes: [...nodes, ...away], closed };
}

/** One reply of a page's read, kept to be asked later. */
export interface ReadReply {
  reply: DsReply;
  /** The screen's pixels for one CSS pixel of its boxes. */
  px: number;
  /** Of a frame in another process: the box of its element in the window. */
  within?: PictureBox;
}

/**
 * Where a page showed what is sought as it was read, in the window it had then: what `boxesShowing` asks a
 * page that stands there still. Of a frame it says the box of the whole frame, and of a text whose
 * shadow a style casts away from it everywhere, since neither can be asked any more.
 */
export function boxesRead(replies: ReadReply[], sought: Sought): PictureBox[] {
  const boxes: PictureBox[] = [];
  for (const { reply, px, within } of replies) {
    const { hits, frames } = textShowing(reply, sought);
    if (!hits.length) continue;
    if (reply.strings.some((s) => s.includes('text-shadow'))) return [EVERYWHERE];
    if (within) {
      boxes.push(within);
      continue;
    }
    for (const hit of hits) {
      let { x, y, w, h } = hit.box;
      // Out through the frames that hold its document, to the one that stands in the page itself.
      let element = frames.get(hit.doc);
      for (let up = element; up; up = frames.get(up.doc)) element = up;
      if (element) {
        const { nodes, layout, scrollOffsetX = 0, scrollOffsetY = 0 } = reply.documents[element.doc];
        const at = layout.nodeIndex.indexOf(nodes.backendNodeId.indexOf(element.backend));
        if (at < 0) return [EVERYWHERE];
        [x, y, w, h] = layout.bounds[at];
        x -= scrollOffsetX;
        y -= scrollOffsetY;
      }
      boxes.push({ x: x / px, y: y / px, width: w / px, height: h / px });
    }
  }
  return boxes;
}
