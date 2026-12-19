// The recorder and the shield in a child frame live in an isolated world of their own
// (`IsolatedWorld`, src/watch/index.ts). A frame sandboxed without allow-scripts runs none of the
// page's scripts, so a recorder installed in the page's own world hears nothing there; an isolated
// world still runs. The page's own scripts cannot see or change it either.
import type { Page } from '@playwright/test';
import { IsolatedWorld, type WorldAt } from '../watch/index.ts';
import { installOverlay } from './overlay.ts';

const WORLD = 'playblocks-recorder';
const BINDING = '__pbIso';

/** Where a message from a frame's world came from: its session, context and frame. */
export type FrameAt = WorldAt;

/** The script each child frame's world runs: the overlay's frame part, talking through the binding. */
const SOURCE = `(() => {
  if (window === window.top || window.__pbIsolated) return;
  window.__pbIsolated = true;
  window.__pbToHost = (m) => { try { ${BINDING}(JSON.stringify(m)); } catch {} };
  (${installOverlay.toString()})();
})();`;

export class FrameWorlds {
  readonly #world: IsolatedWorld;

  constructor(page: Page, onMsg: (msg: Record<string, unknown>, at: FrameAt) => void) {
    this.#world = new IsolatedWorld(page, {
      name: WORLD,
      binding: BINDING,
      onCall: (payload, at) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(payload);
        } catch {
          return;
        }
        onMsg(msg, at);
      },
    });
  }

  /** The page's own session, and one for each frame from another site, now and as they come. */
  async start(): Promise<void> {
    await this.#world.start(SOURCE);
  }

  /** Run a function with one argument in one world, or in every frame's world (the top frame's runs nothing). */
  async call(fn: string, arg: unknown, only?: FrameAt): Promise<unknown[]> {
    const expression = `(${fn})(${JSON.stringify(arg ?? null)})`;
    return Promise.all(
      (only ? [only] : this.#world.worlds()).map((at) => this.#world.evaluate(at, expression)),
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
    const main = this.#world.pageContextOf(at);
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
