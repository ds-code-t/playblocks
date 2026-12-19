// Where a page's window shows a given text, read from outside: the boxes a picture's covers are
// made of. One DevTools read for each process of the page (a frame of another site has its own),
// and a frame's own place asked only when something shows inside it. No script runs in the tab.
import type { CDPSession, Page } from '@playwright/test';
import { captureBoxes, textShowing } from './domsnap.ts';
import { outside, screenScale } from './session.ts';
import type { PictureBox } from './shot.ts';

interface Point {
  x: number;
  y: number;
}

/** A frame element's box and where its document starts inside it, in CSS pixels of its session's window. */
async function frameBox(cdp: CDPSession, backendNodeId: number): Promise<{ border: Point; inner: Point }> {
  const { model } = (await cdp.send('DOM.getBoxModel', { backendNodeId })) as {
    model: { content: number[]; border: number[] };
  };
  return {
    border: { x: model.border[0], y: model.border[1] },
    inner: { x: model.content[0], y: model.content[1] },
  };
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
        const inner =
          frame === undefined ? undefined : (await frameBox(session, frame).catch(() => undefined))?.inner;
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
  // A frame of another process is read on its own session and laid in where its frame element sits.
  const opened: CDPSession[] = [];
  try {
    for (const frame of hosts.length ? page.frames() : []) {
      if (frame === page.mainFrame() || frame.isDetached()) continue;
      const fcdp = await page
        .context()
        .newCDPSession(frame)
        .catch(() => undefined);
      if (!fcdp) continue; // Same process: already in a reply.
      opened.push(fcdp);
      try {
        const at = await (await frame.frameElement()).boundingBox();
        if (!at) continue;
        for (const host of hosts) {
          const box = await frameBox(host.cdp, host.backend).catch(() => undefined);
          if (
            !box ||
            Math.abs(host.at.x + box.border.x - at.x) >= 2 ||
            Math.abs(host.at.y + box.border.y - at.y) >= 2
          )
            continue;
          await read(fcdp, { x: host.at.x + box.inner.x, y: host.at.y + box.inner.y });
          break;
        }
      } catch {
        // A frame that navigated or closed meanwhile shows nothing to cover.
      }
    }
  } finally {
    for (const s of opened) await s.detach().catch(() => {});
  }
  return boxes;
}
