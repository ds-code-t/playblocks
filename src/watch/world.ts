// A script of PlayBlocks' own in a tab runs in an isolated world: one of Chrome's script worlds,
// made through DevTools. It sees the same elements as the page, but the page's scripts cannot see
// it, its names or its listeners, and it runs where the page's own scripts do not (a frame
// sandboxed without allow-scripts).
//
// Messages go up through a binding only that world has (Runtime.addBinding with the world's name)
// and come down by evaluating in the world's context. A frame from another site has a target of
// its own; it gets a DevTools session of its own, another one each time it comes to such a site.
import type { CDPSession, Frame, Page } from '@playwright/test';
import { keptSessions } from '../own/index.ts';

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
  readonly #session = keptSessions();
  /** The page's own session. */
  #top?: Session;
  /** The session of each frame in a process of its own. */
  readonly #own = new Map<Frame, Session>();
  /** The frames on their way to a session. */
  readonly #coming = new Set<Promise<void>>();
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
    const page = this.#page;
    const cdp = await this.#session(page);
    if (!cdp) throw new Error('this browser has no DevTools');
    await this.#setup(cdp, (s) => (this.#top = s));
    page.on('frameattached', (f) => this.#follow(f));
    page.on('framenavigated', (f) => this.#follow(f));
    page.on('framedetached', (f) => this.#own.delete(f));
    for (const f of page.frames()) this.#follow(f);
    await this.settled();
  }

  /** Another source from now on: in every new document, and once in each world open now. */
  async replace(source: string): Promise<void> {
    this.#source = source;
    await this.settled();
    await Promise.all(this.#sessions().map((s) => this.#install(s).catch(() => {})));
  }

  /** Every frame that came or went on until now has its world. */
  async settled(): Promise<void> {
    await Promise.all(this.#coming);
  }

  #sessions(): Session[] {
    return this.#top ? [this.#top, ...this.#own.values()] : [];
  }

  #follow(f: Frame): void {
    if (f === this.#page.mainFrame()) return;
    const coming: Promise<void> = this.#takeOwn(f)
      .catch(() => {})
      .finally(() => this.#coming.delete(coming));
    this.#coming.add(coming);
  }

  /**
   * A frame with a target of its own (another site) has a session of its own, which ends when the
   * frame leaves that process; the page's session covers a frame in the page's.
   */
  async #takeOwn(f: Frame): Promise<void> {
    // Once whoever counts the frame's documents has heard of this one too.
    await null;
    const cdp = await this.#session(f);
    if (this.#own.get(f)?.cdp === cdp) return;
    this.#own.delete(f);
    if (cdp && !f.isDetached()) await this.#setup(cdp, (s) => this.#own.set(f, s));
  }

  async #setup(cdp: CDPSession, keep: (s: Session) => unknown): Promise<void> {
    const s: Session = { cdp, contexts: new Map(), top: '' };
    keep(s);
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
    for (const { id } of framesOf(tree.frameTree)) {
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

  /** Every frame's world that is open now, the page's top frame first. */
  worlds(): WorldAt[] {
    const top = this.top();
    const out: WorldAt[] = top ? [top] : [];
    for (const { cdp, contexts } of this.#sessions())
      for (const [contextId, c] of contexts)
        if (c.name === this.#o.name && (cdp !== top?.cdp || c.frameId !== top.frameId))
          out.push({ cdp, contextId, frameId: c.frameId });
    return out;
  }

  /** The world of the page's top frame, once its document has one. */
  top(): WorldAt | undefined {
    const s = this.#top;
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
    const s = this.#sessions().find((x) => x.cdp === at.cdp);
    return [...(s?.contexts ?? [])].find(([, c]) => c.isDefault && c.frameId === at.frameId)?.[0];
  }

  /**
   * What a function answers of the element that holds a frame's document (its iframe), called on that
   * element in the world of the document it stands in, whichever process runs that. It fails for the
   * page's own document, and where the element cannot be told.
   */
  async askHolder(at: WorldAt, fn: string): Promise<unknown> {
    const { frameTree } = (await at.cdp.send('Page.getFrameTree')) as { frameTree: FrameTree };
    // A frame of another process says whose it is too.
    const parent = framesOf(frameTree).find((f) => f.id === at.frameId)?.parentId;
    const [around] = this.worlds()
      .filter((w) => parent && w.frameId === parent)
      .sort((a, b) => b.contextId - a.contextId);
    if (!around) throw new Error('no document around it');
    const { backendNodeId } = (await around.cdp.send('DOM.getFrameOwner', { frameId: at.frameId })) as {
      backendNodeId: number;
    };
    const { object } = await around.cdp.send('DOM.resolveNode', {
      backendNodeId,
      executionContextId: around.contextId,
    });
    const r = (await around.cdp.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      functionDeclaration: fn,
      returnByValue: true,
    })) as { result: { value?: unknown } };
    return r.result.value;
  }

  /**
   * What a function answers of an element, by DevTools' number for it in its process (the page's own, or that
   * of a `frame` which has one), called on it in the world of each document until one answers (that of the
   * document it stands in); undefined where it is gone.
   */
  async askElement(backendNodeId: number, fn: string, frame?: Frame): Promise<unknown> {
    const { cdp } = (frame ? this.#own.get(frame) : this.#top) ?? {};
    for (const w of this.worlds().filter((x) => x.cdp === cdp)) {
      try {
        const { object } = await w.cdp.send('DOM.resolveNode', {
          backendNodeId,
          executionContextId: w.contextId,
        });
        const r = await w.cdp.send('Runtime.callFunctionOn', {
          objectId: object.objectId,
          functionDeclaration: fn,
          returnByValue: true,
        });
        const { value } = (r as { result: { value?: unknown } }).result;
        if (value !== undefined) return value;
      } catch {
        // It stands in another document, or it is gone.
      }
    }
    return undefined;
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
function framesOf(t: FrameTree): FrameTree['frame'][] {
  return [t.frame, ...(t.childFrames ?? []).flatMap(framesOf)];
}
