// Where a page's window shows a given text, read from outside: the boxes a picture's covers are
// made of. One DevTools read for each process of the page (a frame of another site has its own),
// and a frame's own place asked only when something shows inside it. No script runs in the tab.
import type { CDPSession, Page } from '@playwright/test';
import { captureBoxes, textShowing } from './domsnap.ts';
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

/**
 * The boxes, in the window's CSS pixels, of every text and typed value the page draws that `holds`
 * says yes to: in the page, its shadow roots (closed ones too) and its frames. Empty in a browser
 * without DevTools.
 */
export async function boxesShowing(page: Page, holds: (text: string) => boolean): Promise<PictureBox[]> {
  const cdp = await outside(page);
  if (!cdp) return [];
  const px = await screenScale(cdp);
  const boxes: PictureBox[] = [];
  /** Frames of another process, each with the session that sees its element and that session's place. */
  const hosts: { cdp: CDPSession; backend: number; at: Point }[] = [];
  const read = async (session: CDPSession, at: Point) => {
    const found = textShowing(await captureBoxes(session), holds);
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
        boxes.push({
          x: o.x + hit.box.x / px,
          y: o.y + hit.box.y / px,
          width: hit.box.w / px,
          height: hit.box.h / px,
        });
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
