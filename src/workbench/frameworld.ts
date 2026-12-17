// The recorder and the shield in a child frame live in an isolated world of their own (Chromium's
// worlds, as the capture's focus read in src/driver-browser/domsnap.ts uses). A frame sandboxed
// without allow-scripts runs none of the page's scripts, so a recorder installed in the page's own
// world hears nothing there; an isolated world still runs. The page's own scripts cannot see or
// change it either.
//
// Messages go up through a binding named for the world (Runtime.addBinding), and come down by
// evaluating in the world's context. A frame from another site has its own target; it gets a
// DevTools session of its own (Playwright's newCDPSession on the frame).
import type { CDPSession, Frame, Page } from '@playwright/test';
import { installOverlay } from './overlay.ts';

export const WORLD = 'playblocks-recorder';
const BINDING = '__pbIso';

/** Where a message from a frame's world came from: its session, context and frame. */
export interface FrameAt {
  cdp: CDPSession;
  contextId: number;
  frameId: string;
}

interface Ctx {
  frameId: string;
  name: string;
  isDefault: boolean;
}

/** The script each child frame's world runs: the overlay's frame part, talking through the binding. */
const SOURCE = `(() => {
  if (window === window.top) return;
  window.__pbIsolated = true;
  window.__pbToHost = (m) => { try { ${BINDING}(JSON.stringify(m)); } catch {} };
  (${installOverlay.toString()})();
})();`;

export class FrameWorlds {
  readonly #page: Page;
  readonly #onMsg: (msg: Record<string, unknown>, at: FrameAt) => void;
  readonly #sessions: { cdp: CDPSession; contexts: Map<number, Ctx> }[] = [];
  readonly #tried = new WeakSet<Frame>();

  constructor(page: Page, onMsg: (msg: Record<string, unknown>, at: FrameAt) => void) {
    this.#page = page;
    this.#onMsg = onMsg;
  }

  /** The page's own session, and one for each frame from another site, now and as they come. */
  async start(): Promise<void> {
    await this.#setup(await this.#page.context().newCDPSession(this.#page));
    const each = (f: Frame) => void this.#tryOwn(f).catch(() => {});
    this.#page.on('frameattached', each);
    this.#page.on('framenavigated', each);
    for (const f of this.#page.frames())
      if (f !== this.#page.mainFrame()) await this.#tryOwn(f).catch(() => {});
  }

  /** A frame with a target of its own (another site) takes a session of its own; others fail here. */
  async #tryOwn(f: Frame): Promise<void> {
    if (f === this.#page.mainFrame() || this.#tried.has(f) || f.isDetached()) return;
    let cdp: CDPSession;
    try {
      cdp = await this.#page.context().newCDPSession(f);
    } catch {
      // In the page's own process: the page's session covers it. It may move to a process of its
      // own when it navigates, so it is tried again then.
      return;
    }
    this.#tried.add(f);
    await this.#setup(cdp);
  }

  async #setup(cdp: CDPSession): Promise<void> {
    const contexts = new Map<number, Ctx>();
    this.#sessions.push({ cdp, contexts });
    cdp.on('Runtime.executionContextCreated', (e) => {
      const aux = (e.context.auxData ?? {}) as { frameId?: string; isDefault?: boolean };
      contexts.set(e.context.id, {
        frameId: aux.frameId ?? '',
        name: e.context.name,
        isDefault: !!aux.isDefault,
      });
    });
    cdp.on('Runtime.executionContextDestroyed', (e) => {
      contexts.delete(e.executionContextId);
    });
    cdp.on('Runtime.executionContextsCleared', () => contexts.clear());
    // Called in the order the page sent them, before an evaluate that caused them answers: a
    // recording's flush finds what it sent already queued.
    cdp.on('Runtime.bindingCalled', (e) => {
      if (e.name !== BINDING) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(e.payload);
      } catch {
        return;
      }
      const c = contexts.get(e.executionContextId);
      this.#onMsg(msg, { cdp, contextId: e.executionContextId, frameId: c?.frameId ?? '' });
    });
    await cdp.send('Runtime.addBinding', { name: BINDING, executionContextName: WORLD });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: SOURCE,
      worldName: WORLD,
      runImmediately: true,
    });
    // Frames already loaded: their world now (the script itself does nothing twice).
    const tree = (await cdp.send('Page.getFrameTree')) as { frameTree: FrameTree };
    for (const id of frameIds(tree.frameTree)) {
      try {
        const w = (await cdp.send('Page.createIsolatedWorld', { frameId: id, worldName: WORLD })) as {
          executionContextId: number;
        };
        await cdp.send('Runtime.evaluate', { contextId: w.executionContextId, expression: SOURCE });
      } catch {
        // A frame gone meanwhile.
      }
    }
  }

  /** Every child frame's world (the top frame's runs nothing). */
  #worlds(): FrameAt[] {
    const out: FrameAt[] = [];
    for (const { cdp, contexts } of this.#sessions)
      for (const [contextId, c] of contexts)
        if (c.name === WORLD) out.push({ cdp, contextId, frameId: c.frameId });
    return out;
  }

  /** Run a function with one argument in one world, or in every child frame's world. */
  async call(fn: string, arg: unknown, only?: FrameAt): Promise<unknown[]> {
    const expression = `(${fn})(${JSON.stringify(arg ?? null)})`;
    return Promise.all(
      (only ? [only] : this.#worlds()).map((at) =>
        at.cdp
          .send('Runtime.evaluate', { contextId: at.contextId, expression, returnByValue: true })
          .then((r) => (r as { result: { value?: unknown } }).result.value)
          .catch(() => undefined),
      ),
    );
  }

  /** The capture's ref for the element a frame's recorder kept (window.__pbRecEls[i]) in its world. */
  async refOf(at: FrameAt, index: number): Promise<string | undefined> {
    const r = (await at.cdp.send('Runtime.evaluate', {
      contextId: at.contextId,
      expression: `window.__pbRecEls?.[${Number(index)}]`,
    })) as { result: { objectId?: string } };
    if (!r.result.objectId) return undefined;
    const d = (await at.cdp.send('DOM.describeNode', { objectId: r.result.objectId })) as {
      node: { backendNodeId: number };
    };
    // The capture keeps its map in the frame's own world: the same element, resolved there.
    const s = this.#sessions.find((x) => x.cdp === at.cdp);
    const main = [...(s?.contexts ?? [])].find(([, c]) => c.isDefault && c.frameId === at.frameId)?.[0];
    if (main === undefined) return undefined;
    const o = (await at.cdp.send('DOM.resolveNode', {
      backendNodeId: d.node.backendNodeId,
      executionContextId: main,
    })) as { object: { objectId?: string } };
    if (!o.object.objectId) return undefined;
    const v = (await at.cdp.send('Runtime.callFunctionOn', {
      objectId: o.object.objectId,
      functionDeclaration: "function () { return window[Symbol.for('playblocks.refs')]?.byEl.get(this); }",
      returnByValue: true,
    })) as { result: { value?: string } };
    return v.result.value;
  }
}

interface FrameTree {
  frame: { id: string; parentId?: string };
  childFrames?: FrameTree[];
}
function frameIds(t: FrameTree): string[] {
  return [t.frame.id, ...(t.childFrames ?? []).flatMap(frameIds)];
}
