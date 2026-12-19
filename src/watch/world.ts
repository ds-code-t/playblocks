// A script of PlayBlocks' own in a tab runs in an isolated world: one of Chrome's script worlds,
// made through DevTools. It sees the same elements as the page, but the page's scripts cannot see
// it, its names or its listeners, and it runs where the page's own scripts do not (a frame
// sandboxed without allow-scripts).
//
// Messages go up through a binding only that world has (Runtime.addBinding with the world's name)
// and come down by evaluating in the world's context. A frame from another site has a target of
// its own; it gets a DevTools session of its own (Playwright's newCDPSession on the frame).
import type { CDPSession, Frame, Page } from '@playwright/test';

/** One frame's world: its session, its context and its frame. */
export interface WorldAt {
  cdp: CDPSession;
  contextId: number;
  frameId: string;
}

interface Ctx {
  frameId: string;
  name: string;
  isDefault: boolean;
}

interface WorldOptions {
  /** The world's name: a job of its own has a world of its own. */
  name: string;
  /** A function only this world has; what it is called with comes to `onCall`. */
  binding?: string;
  onCall?: (payload: string, at: WorldAt) => void;
}

interface Session {
  cdp: CDPSession;
  contexts: Map<number, Ctx>;
  /** The session's own top frame (the page's, or the frame from another site). */
  top: string;
  /** The script kept for new documents, by DevTools' id. */
  script?: string;
}

export class IsolatedWorld {
  readonly #page: Page;
  readonly #o: WorldOptions;
  readonly #sessions: Session[] = [];
  readonly #tried = new WeakSet<Frame>();
  #source = '';

  constructor(page: Page, o: WorldOptions) {
    this.#page = page;
    this.#o = o;
  }

  /**
   * Run `source` in this world of every document: those open now, and each new one before its own
   * scripts. The source runs again in a world that has it, so it does nothing twice. Fails where the
   * browser has no DevTools.
   */
  async start(source: string): Promise<void> {
    this.#source = source;
    await this.#setup(await this.#page.context().newCDPSession(this.#page));
    const each = (f: Frame) => void this.#tryOwn(f).catch(() => {});
    this.#page.on('frameattached', each);
    this.#page.on('framenavigated', each);
    for (const f of this.#page.frames())
      if (f !== this.#page.mainFrame()) await this.#tryOwn(f).catch(() => {});
  }

  /** Another source from now on: in every new document, and once in each world open now. */
  async replace(source: string): Promise<void> {
    this.#source = source;
    await Promise.all(this.#sessions.map((s) => this.#install(s).catch(() => {})));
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
    const s: Session = { cdp, contexts: new Map(), top: '' };
    this.#sessions.push(s);
    cdp.on('Runtime.executionContextCreated', (e) => {
      const aux = (e.context.auxData ?? {}) as { frameId?: string; isDefault?: boolean };
      s.contexts.set(e.context.id, {
        frameId: aux.frameId ?? '',
        name: e.context.name,
        isDefault: !!aux.isDefault,
      });
    });
    cdp.on('Runtime.executionContextDestroyed', (e) => {
      s.contexts.delete(e.executionContextId);
    });
    cdp.on('Runtime.executionContextsCleared', () => s.contexts.clear());
    const { binding, onCall } = this.#o;
    if (binding) {
      // Called in the order the world sent them, before an evaluate that caused them answers.
      cdp.on('Runtime.bindingCalled', (e) => {
        if (e.name !== binding) return;
        const c = s.contexts.get(e.executionContextId);
        onCall?.(e.payload, { cdp, contextId: e.executionContextId, frameId: c?.frameId ?? '' });
      });
      await cdp.send('Runtime.addBinding', { name: binding, executionContextName: this.#o.name });
    }
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await this.#install(s);
  }

  async #install(s: Session): Promise<void> {
    const { cdp } = s;
    if (s.script) await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: s.script });
    const added = (await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: this.#source,
      worldName: this.#o.name,
      runImmediately: true,
    })) as { identifier: string };
    s.script = added.identifier;
    // Frames already loaded: their world now.
    const tree = (await cdp.send('Page.getFrameTree')) as { frameTree: FrameTree };
    s.top = tree.frameTree.frame.id;
    for (const id of frameIds(tree.frameTree)) {
      try {
        const w = (await cdp.send('Page.createIsolatedWorld', { frameId: id, worldName: this.#o.name })) as {
          executionContextId: number;
        };
        await cdp.send('Runtime.evaluate', { contextId: w.executionContextId, expression: this.#source });
      } catch {
        // A frame gone meanwhile.
      }
    }
  }

  /** Every frame's world that is open now. */
  worlds(): WorldAt[] {
    const out: WorldAt[] = [];
    for (const { cdp, contexts } of this.#sessions)
      for (const [contextId, c] of contexts)
        if (c.name === this.#o.name) out.push({ cdp, contextId, frameId: c.frameId });
    return out;
  }

  /** The world of the page's top frame, once its document has one. */
  top(): WorldAt | undefined {
    const s = this.#sessions[0];
    if (!s) return undefined;
    let found: WorldAt | undefined;
    // The newest context wins: a new document's world is made before the one it follows is gone.
    for (const [contextId, c] of s.contexts)
      if (c.name === this.#o.name && c.frameId === s.top && (!found || contextId > found.contextId))
        found = { cdp: s.cdp, contextId, frameId: c.frameId };
    return found;
  }

  /** The context of the page's own scripts in the same frame as a world. */
  pageContextOf(at: WorldAt): number | undefined {
    const s = this.#sessions.find((x) => x.cdp === at.cdp);
    return [...(s?.contexts ?? [])].find(([, c]) => c.isDefault && c.frameId === at.frameId)?.[0];
  }

  /** The value of an expression in one world (undefined when the world is gone or it throws). */
  async evaluate(at: WorldAt, expression: string): Promise<unknown> {
    return at.cdp
      .send('Runtime.evaluate', { contextId: at.contextId, expression, returnByValue: true })
      .then((r) => (r as { result: { value?: unknown } }).result.value)
      .catch(() => undefined);
  }
}

interface FrameTree {
  frame: { id: string; parentId?: string };
  childFrames?: FrameTree[];
}
function frameIds(t: FrameTree): string[] {
  return [t.frame.id, ...(t.childFrames ?? []).flatMap(frameIds)];
}
