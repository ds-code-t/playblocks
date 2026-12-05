// Closed shadow roots, through DevTools (Dan, voice, 2026-12-04 16:55; docs/research/obscured-contexts.md).
// Our in-page capture cannot see inside a closed shadow root, nor stitch a frame that sits in one.
// DevTools can: it lists every shadow root (closed ones too, nested and declarative, and those in
// same-process frames), and resolves each into a JavaScript object. We hand each closed root to
// the capture through a WeakMap kept on its own window under a registered symbol, keyed by host;
// the capture then walks a closed root as it walks an open one, and acting on what is inside goes
// through the same element handles.
//
// Chromium only. Elsewhere nothing is exposed and the snapshot sees what it saw before.
import type { CDPSession, Frame, Page } from '@playwright/test';

export const CLOSED_KEY = 'playblocks.closed';

interface CdpNode {
  nodeId: number;
  backendNodeId: number;
  nodeName?: string;
  children?: CdpNode[];
  shadowRoots?: (CdpNode & { shadowRootType?: string })[];
  contentDocument?: CdpNode;
}

/** Every closed shadow root DevTools can see in a session's document. */
function closedRoots(n: CdpNode | undefined, out: CdpNode[] = []): CdpNode[] {
  if (!n) return out;
  for (const r of n.shadowRoots ?? []) {
    if (r.shadowRootType === 'closed') out.push(r);
    closedRoots(r, out);
  }
  for (const c of n.children ?? []) closedRoots(c, out);
  closedRoots(n.contentDocument, out);
  return out;
}

async function exposeIn(cdp: CDPSession): Promise<number> {
  const { root } = (await cdp.send('DOM.getDocument', { depth: -1, pierce: true })) as { root: CdpNode };
  const roots = closedRoots(root);
  let n = 0;
  for (const r of roots) {
    try {
      const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: r.backendNodeId });
      if (!object.objectId) continue;
      await cdp.send('Runtime.callFunctionOn', {
        objectId: object.objectId,
        functionDeclaration: `function () {
          const k = Symbol.for(${JSON.stringify(CLOSED_KEY)});
          const w = this.ownerDocument.defaultView;
          if (!w) return;
          if (!w[k]) Object.defineProperty(w, k, { value: new WeakMap() });
          w[k].set(this.host, this);
        }`,
      });
      await cdp.send('Runtime.releaseObject', { objectId: object.objectId }).catch(() => {});
      n++;
    } catch {
      // A root that went away while we looked is skipped.
    }
  }
  return n;
}

const sessions = new WeakMap<Page, CDPSession | null>();

/**
 * Hand every closed shadow root in the page (and its out-of-process frames) to the capture.
 * Returns how many were handed over; 0 outside Chromium.
 */
export async function exposeClosedRoots(page: Page): Promise<number> {
  // Never a reason for a step to stall (R12-6): DevTools that does not answer in time (a page busy
  // navigating, a dialog open) counts as nothing found this time.
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<number>((r) => {
    timer = setTimeout(() => r(0), 1500);
    timer.unref?.();
  });
  try {
    return await Promise.race([exposeAll(page), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function exposeAll(page: Page): Promise<number> {
  let cdp = sessions.get(page);
  if (cdp === null) return 0;
  if (!cdp) {
    try {
      cdp = await page.context().newCDPSession(page);
      sessions.set(page, cdp);
      page.once('close', () => sessions.delete(page));
    } catch {
      sessions.set(page, null);
      return 0;
    }
  }
  let n = 0;
  try {
    n += await exposeIn(cdp);
  } catch {
    sessions.delete(page);
    return 0;
  }
  // Out-of-process frames (cross-origin, sandboxed without scripts) answer through their own session.
  for (const f of page.frames()) {
    if (f === page.mainFrame() || f.isDetached()) continue;
    n += await oopif(page, f);
  }
  return n;
}

async function oopif(page: Page, f: Frame): Promise<number> {
  let s: CDPSession | undefined;
  try {
    s = await page.context().newCDPSession(f);
  } catch {
    return 0; // a same-process frame: the page's own session already covered it
  }
  try {
    return await exposeIn(s);
  } catch {
    return 0;
  } finally {
    await s.detach().catch(() => {});
  }
}
