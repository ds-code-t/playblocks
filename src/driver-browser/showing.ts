// Where a page's window shows a given text, read from outside: the boxes a picture's covers are
// made of. One DevTools read for each process of the page (a frame of another site has its own),
// and a frame's own place asked only when something shows inside it. No script runs in the tab.
import type { CDPSession, Page } from '@playwright/test';
import { captureBoxes, type Sought, textShowing } from './domsnap.ts';
import { ownerOf } from './refs.ts';
import { outside, screenScale } from './session.ts';
import type { PictureBox } from './shot.ts';

interface Point {
  x: number;
  y: number;
}

/** Where a frame element's document starts, inside its border, in CSS pixels of its session's window. */
async function innerOf(cdp: CDPSession, backendNodeId: number): Promise<Point> {
  const { model } = (await cdp.send('DOM.getBoxModel', { backendNodeId })) as {
    model: { content: number[] };
  };
  return { x: model.content[0], y: model.content[1] };
}

/** A text's box with its shadows, which a style may cast far from it (`text-shadow` as the browser gives it). */
function withShadows(b: PictureBox, style: string): PictureBox {
  let [x0, y0, x1, y1] = [b.x, b.y, b.x + b.width, b.y + b.height];
  for (const m of style.matchAll(/(-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px/g)) {
    const [dx, dy, blur] = [Number(m[1]), Number(m[2]), Number(m[3])];
    x0 = Math.min(x0, b.x + dx - blur);
    y0 = Math.min(y0, b.y + dy - blur);
    x1 = Math.max(x1, b.x + b.width + dx + blur);
    y1 = Math.max(y1, b.y + b.height + dy + blur);
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/**
 * The boxes, in the window's CSS pixels, of every text and typed value the page draws that shows what
 * is sought: in the page, its shadow roots (closed ones too) and its frames. Empty in a browser
 * without DevTools.
 */
export async function boxesShowing(page: Page, sought: Sought): Promise<PictureBox[]> {
  const cdp = await outside(page);
  if (!cdp) return [];
  const px = await screenScale(cdp);
  const boxes: PictureBox[] = [];
  /** Frames of another process, each with the session that sees its element and that session's place. */
  const hosts: { cdp: CDPSession; backend: number; at: Point }[] = [];
  const read = async (session: CDPSession, at: Point) => {
    const found = textShowing(await captureBoxes(session), sought);
    const origins = new Map<number, Point | undefined>([[0, at]]);
    for (const hit of found.hits) {
      if (!origins.has(hit.doc)) {
        const frame = found.frames.get(hit.doc);
        const inner = frame === undefined ? undefined : await innerOf(session, frame).catch(() => undefined);
        origins.set(hit.doc, inner && { x: at.x + inner.x, y: at.y + inner.y });
      }
      const o = origins.get(hit.doc);
      // A frame that went away meanwhile shows nothing to cover.
      if (o)
        boxes.push(
          withShadows(
            {
              x: o.x + hit.box.x / px,
              y: o.y + hit.box.y / px,
              width: hit.box.w / px,
              height: hit.box.h / px,
            },
            hit.shadow,
          ),
        );
    }
    for (const backend of found.hosts) hosts.push({ cdp: session, backend, at });
  };
  await read(cdp, { x: 0, y: 0 });
  for (const frame of hosts.length ? page.frames() : []) {
    if (frame === page.mainFrame() || frame.isDetached()) continue;
    const fcdp = await outside(frame);
    if (!fcdp) continue; // Same process: already in a reply.
    try {
      const owner = await ownerOf(frame);
      const host = hosts.find((h) => h.cdp === owner.cdp && h.backend === owner.backend);
      if (!host) continue;
      const inner = await innerOf(host.cdp, host.backend);
      await read(fcdp, { x: host.at.x + inner.x, y: host.at.y + inner.y });
    } catch {
      // A frame that navigated or closed meanwhile shows nothing to cover.
    }
  }
  return boxes;
}
