// The live element of a ref, handed to Playwright from outside the page, and the other way round, the
// element a locator finds told by its backend id (`backendOfFound`). DevTools resolves the
// element's backend id in the isolated world Playwright runs a selector engine in, and puts it there
// under a key; the engine `pb-held` gives it back to Playwright by that key, chained on like any
// selector. The page's own world is never entered, so nothing of it is left on its window, and an
// element inside a closed shadow root or a sandboxed frame is reached the same way.
import { randomBytes } from 'node:crypto';
import type { CDPSession, Frame, Page } from '@playwright/test';
import type { OutsideNode } from './dateparts.ts';
import { engineIn, withEngines, worldEngine } from './engines.ts';
import { outside } from './session.ts';

/** The engine's store on its world's global object: a name of this process's own. */
const STORE = `pb-${randomBytes(8).toString('hex')}`;
/** Elements a world holds at once: each is asked for right after it is put there. */
const KEEP = 200;

/** The body that puts the element the engine is chained on into the store, under the key after it. */
const TELL = 'tell:';

/**
 * The engine. Playwright evaluates its source in every world it runs in, the page's own included, so
 * it does nothing until it is asked: `ready` makes the store, and only the isolated world is asked.
 */
const HELD = worldEngine(
  'pb-held',
  `(() => {
  const all = (root, body) => {
    if (body === 'ready') { globalThis[${JSON.stringify(STORE)}] ??= new Map(); return []; }
    if (body.startsWith(${JSON.stringify(TELL)})) {
      (globalThis[${JSON.stringify(STORE)}] ??= new Map()).set(body.slice(${TELL.length}), root);
      return [root];
    }
    const el = globalThis[${JSON.stringify(STORE)}]?.get(body);
    return el?.isConnected ? [el] : [];
  };
  return { queryAll: all, query: (root, body) => all(root, body)[0] || null };
})()`,
);

/** The script worlds of a page's process (or a frame's own), as DevTools tells them. */
interface Worlds {
  cdp: CDPSession;
  /** The isolated worlds open now: each one's frame. */
  frames: Map<number, string>;
  /** Those that hold the engine's store. */
  stores: Set<number>;
  /** The frame the process's document tree starts at. */
  top: string;
}

/** By the session that tells them: a frame that moves to another process gets another. */
const worlds = new WeakMap<CDPSession, Promise<Worlds>>();

const topOf = async (cdp: CDPSession): Promise<string> =>
  ((await cdp.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }).frameTree.frame.id;

/** The worlds of a page, or of a frame in a process of its own; undefined for a frame in its page's. */
async function worldsOf(target: Page | Frame): Promise<Worlds | undefined> {
  const cdp = await outside(target, 'worlds');
  if (!cdp) return undefined;
  let got = worlds.get(cdp);
  if (!got) {
    got = (async () => {
      const w: Worlds = { cdp, frames: new Map(), stores: new Set(), top: '' };
      const gone = (id: number) => {
        w.frames.delete(id);
        w.stores.delete(id);
      };
      cdp.on('Runtime.executionContextCreated', ({ context }) => {
        const aux = (context.auxData ?? {}) as { frameId?: string; isDefault?: boolean };
        if (!aux.isDefault) w.frames.set(context.id, aux.frameId ?? '');
      });
      cdp.on('Runtime.executionContextDestroyed', (e) => gone(e.executionContextId));
      cdp.on('Runtime.executionContextsCleared', () => {
        w.frames.clear();
        w.stores.clear();
      });
      await cdp.send('Runtime.enable');
      w.top = await topOf(cdp);
      return w;
    })();
    worlds.set(cdp, got);
    // A page that closed or went away meanwhile is asked again the next time.
    got.catch(() => worlds.delete(cdp));
  }
  return got;
}

/**
 * Call a function on an element that DevTools holds in a world: undefined where the page went away over it. The
 * function is serialized: nothing outside it is used.
 */
const callOn = (
  cdp: CDPSession,
  objectId: string,
  what: { toString(): string },
  of: unknown[] = [],
  how: { returnByValue?: boolean; objectGroup?: string } = { returnByValue: true },
) =>
  cdp
    .send('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration: what.toString(),
      arguments: of.map((value) => ({ value })),
      awaitPromise: true,
      ...how,
    })
    .then(
      ({ result }) => result,
      () => undefined,
    );

/** What is asked of the element with the focus is kept under this name, let go at once. */
const FOCUSED = 'pb-focused';
/** What is held of it for longer: DevTools has it under the name of what it was made of, where none is given. */
const HOLDS = 'pb-holds';

/**
 * The element with the focus in a document, in the shadow root it is called on, or where the element it is called on
 * stands, down through the roots open to scripts. It is serialized.
 */
function focusOf(this: unknown): Element | undefined {
  if (!document.hasFocus()) return undefined;
  const root = this instanceof Element ? this.getRootNode() : this;
  let at = root instanceof ShadowRoot ? root.activeElement : undefined;
  if (!(this instanceof ShadowRoot)) at ??= document.activeElement ?? document.body;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at ?? undefined;
}

/** The element with the focus in a world's document, as DevTools holds it; undefined where the focus is in none, or in a frame. */
async function focusedIn(cdp: CDPSession, executionContextId: number): Promise<string | undefined> {
  const focus = async (where: { objectId: string } | { executionContextId: number }) =>
    (
      await cdp.send('Runtime.callFunctionOn', {
        ...where,
        functionDeclaration: focusOf.toString(),
        objectGroup: FOCUSED,
      })
    ).result.objectId;
  let at = await focus({ executionContextId });
  for (let inner = at; inner; ) {
    at = inner;
    const { node } = await cdp.send('DOM.describeNode', { objectId: at });
    if (/^i?frame$/i.test(node.nodeName)) return undefined;
    // A root closed to scripts: only DevTools goes on into it.
    const closed = node.shadowRoots?.find((r) => r.shadowRootType === 'closed');
    if (!closed) break;
    const { object } = await cdp.send('DOM.resolveNode', {
      backendNodeId: closed.backendNodeId,
      executionContextId,
      objectGroup: FOCUSED,
    });
    inner = await focus({ objectId: object.objectId! });
  }
  return at;
}

/** The element that has the focus, to be asked something in an isolated world of its document. */
export interface Focused {
  cdp: CDPSession;
  /** DevTools' name of the frame it stands in. */
  frame: string;
  /** Ask it, and let it go; `{}` where the page went away over it. The question is serialized: nothing outside it is used. */
  ask<A extends unknown[], T>(
    ask: (this: Element, ...of: A) => T | Promise<T>,
    ...of: A
  ): Promise<{ said?: T }>;
  /** What a question makes of it there, held to be asked something else; undefined where the page went away over it. */
  hold<T extends object>(make: (this: Element) => T): Promise<AskedElement<T> | undefined>;
}

/**
 * The element that has the focus, wherever it stands: in a frame, in a shadow root closed to scripts. Undefined
 * where nothing of the page has it, and in a browser without DevTools.
 */
export async function focused(page: Page): Promise<Focused | undefined> {
  const others = page.frames().filter((f) => f !== page.mainFrame());
  const all = await Promise.all([page, ...others].map((of) => worldsOf(of).catch(() => undefined)));
  for (const w of all) {
    const seen = new Set<string>();
    for (const [world, frame] of w?.frames ?? []) {
      if (seen.has(frame)) continue;
      const { cdp } = w!;
      const free = () =>
        void cdp.send('Runtime.releaseObjectGroup', { objectGroup: FOCUSED }).catch(() => {});
      const objectId = await focusedIn(cdp, world).then(
        (id) => {
          seen.add(frame);
          return id;
        },
        // A document gone meanwhile.
        () => undefined,
      );
      if (!objectId) {
        free();
        continue;
      }
      return {
        cdp,
        frame,
        ask: (ask, ...of) =>
          callOn(cdp, objectId, ask, of)
            .then((result) => (result ? { said: result.value } : {}))
            .finally(free),
        hold: (make) =>
          callOn(cdp, objectId, make, [], { objectGroup: HOLDS })
            .then((it) =>
              it?.objectId === undefined ? undefined : asked<ReturnType<typeof make>>(cdp, it.objectId),
            )
            .finally(free),
      };
    }
  }
  return undefined;
}

/** How long an element is waited for that gives no answer (a dialog stands over its page), in ms. */
const NO_ANSWER = 1000;

/** An element held in an isolated world of its document, to be asked from outside as often as it takes. */
export interface AskedElement<E extends object = Element> {
  /**
   * Ask it something, now or in a while: undefined where its document is gone, or gives no answer. The question
   * is serialized: nothing outside it is used.
   */
  ask<A extends unknown[], T>(what: (this: E, ...of: A) => T | Promise<T>, ...of: A): Promise<T | undefined>;
  /** The element that has the focus where this one stands. */
  focus(): Promise<AskedElement | undefined>;
  free(): void;
}

function asked<E extends object = Element>(cdp: CDPSession, objectId: string): AskedElement<E> {
  /** What is asked, or nothing once it is late. */
  const inTime = async <T>(answer: Promise<T>): Promise<T | undefined> => {
    let late: NodeJS.Timeout | undefined;
    const no = new Promise<undefined>((ok) => (late = setTimeout(() => ok(undefined), NO_ANSWER)));
    return Promise.race([answer, no]).finally(() => clearTimeout(late));
  };
  return {
    ask: async (what, ...of) => (await inTime(callOn(cdp, objectId, what, of)))?.value,
    async focus() {
      const at = await inTime(callOn(cdp, objectId, focusOf, [], {}));
      return at?.objectId === undefined ? undefined : asked(cdp, at.objectId);
    },
    free: () => void cdp.send('Runtime.releaseObject', { objectId }).catch(() => {}),
  };
}

/** An element as DevTools knows it, held to be asked; undefined where it is gone. */
export async function heldToAsk({ frame, backendNodeId }: OutsideNode): Promise<AskedElement | undefined> {
  const page = frame.page();
  const w = (frame === page.mainFrame() ? undefined : await worldsOf(frame)) ?? (await worldsOf(page));
  if (!w) return undefined;
  // One world of each document: only that of its own takes the element.
  const each = new Map([...w.frames].map(([world, f]) => [f, world]));
  const tried = [...each.values()].map(async (executionContextId) => {
    const { object } = await w.cdp.send('DOM.resolveNode', { backendNodeId, executionContextId });
    return asked(w.cdp, object.objectId!);
  });
  return Promise.any(tried).catch(() => undefined);
}

/** The world of a frame that holds the engine's store, among those open now. */
async function storeOf(w: Worlds, frameId: string): Promise<number | undefined> {
  const ids = [...w.frames].filter(([, f]) => f === frameId).map(([id]) => id);
  const known = ids.find((id) => w.stores.has(id));
  if (known !== undefined) return known;
  const has = await Promise.all(
    ids.map((contextId) =>
      w.cdp
        .send('Runtime.evaluate', {
          contextId,
          expression: `${JSON.stringify(STORE)} in globalThis`,
          returnByValue: true,
        })
        .then((r) => r.result.value === true)
        .catch(() => false),
    ),
  );
  const at = ids.find((_, i) => has[i]);
  if (at !== undefined) w.stores.add(at);
  return at;
}

/** What the engine gives in a frame. */
const count = (f: Frame, body: string): Promise<number> =>
  withEngines(f, [HELD], () => f.locator(`${engineIn(HELD, f)}=${body}`).count());

let seq = 0;

/**
 * Hand Playwright the element of a backend id: the frame it is in and the selector that gives it
 * there. `own` is the frame whose process numbers the id (the page's main frame, or a frame of
 * another site), `iframe` the backend id of the <iframe> its document sits in, if it is not `own`'s.
 * Undefined when the element is gone. `there` says when it is in the world, and whether it was: who
 * asks the selector meanwhile may find nothing yet.
 */
export async function handOver(
  page: Page,
  own: Frame,
  backend: number,
  iframe?: number,
): Promise<{ frame: Frame; selector: string; there: Promise<boolean> } | undefined> {
  const w = (own === page.mainFrame() ? undefined : await worldsOf(own)) ?? (await worldsOf(page));
  if (!w) return undefined;
  const { cdp } = w;
  const inside = (f: Frame | null): boolean => !!f && (f === own || inside(f.parentFrame()));
  // An element of the process's own document is in `own`; which frame an <iframe> holds, only the
  // element handed over tells.
  const frames = iframe === undefined ? [own] : page.frames().filter((f) => f !== own && inside(f));
  const frameId = async () =>
    iframe === undefined
      ? w.top
      : (
          (await cdp.send('DOM.describeNode', { backendNodeId: iframe })) as {
            node: { frameId?: string };
          }
        ).node.frameId;
  let id = await frameId();
  let at = id === undefined ? undefined : await storeOf(w, id);
  if (at === undefined) {
    // The first element of this document: the engine is asked once, so its world is there.
    const asked = await Promise.allSettled(frames.map((f) => count(f, 'ready')));
    const why = asked.find((x) => x.status === 'rejected');
    if (why && asked.every((x) => x.status === 'rejected')) throw why.reason;
    if (iframe === undefined) w.top = await topOf(cdp);
    id = await frameId();
    at = id === undefined ? undefined : await storeOf(w, id);
  }
  if (at === undefined) return undefined;
  const key = `e${++seq}`;
  const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: backend, executionContextId: at });
  if (!object.objectId) return undefined;
  const { objectId } = object;
  const there = cdp
    .send('Runtime.callFunctionOn', {
      objectId,
      returnByValue: true,
      // A document that stands as a page's root (`asPages`) is held by the drawing in it.
      functionDeclaration: `function (store, key, keep) {
      const held = globalThis[store];
      held.set(key, this.nodeType === 9 ? this.documentElement : this);
      if (held.size > keep) held.delete(held.keys().next().value);
      return this.isConnected;
    }`,
      arguments: [{ value: STORE }, { value: key }, { value: KEEP }],
    })
    .then((put) => put.result.value === true);
  there.catch(() => {});
  const release = () => void cdp.send('Runtime.releaseObject', { objectId }).catch(() => {});
  there.then(release, release);
  let frame: Frame | undefined = frames[0];
  if (frames.length > 1) {
    if (!(await there)) return undefined;
    const counts = await Promise.all(frames.map((f) => count(f, key).catch(() => 0)));
    frame = frames[counts.findIndex((n) => n > 0)];
  }
  return frame && { frame, selector: `${engineIn(HELD, frame)}=${key}`, there };
}

/**
 * The backend id of the one element a selector finds in a frame, in the process that numbers it;
 * undefined when it finds none. Nothing runs in the page's own world.
 */
export async function backendOfFound(frame: Frame, selector: string): Promise<number | undefined> {
  const key = `t${++seq}`;
  const found = await withEngines(frame, [HELD], () =>
    frame.locator(`${selector} >> ${engineIn(HELD, frame)}=${TELL}${key}`).count(),
  );
  if (found !== 1) return undefined;
  const page = frame.page();
  let process: Frame | null = frame;
  let w: Worlds | undefined;
  for (; process && process !== page.mainFrame() && !w; process = process.parentFrame())
    w = await worldsOf(process);
  w ??= await worldsOf(page);
  if (!w) return undefined;
  const { cdp } = w;
  // The world the engine ran in is the one that holds the key now.
  const told = await Promise.all(
    [...w.frames.keys()].map((contextId) =>
      cdp
        .send('Runtime.evaluate', {
          contextId,
          expression: `(() => { const s = globalThis[${JSON.stringify(STORE)}]; const el = s?.get(${JSON.stringify(key)}); s?.delete(${JSON.stringify(key)}); return el; })()`,
        })
        .then((r) => r.result.objectId)
        .catch(() => undefined),
    ),
  );
  const objectId = told.find((id) => id !== undefined);
  if (!objectId) return undefined;
  const { node } = await cdp.send('DOM.describeNode', { objectId });
  void cdp.send('Runtime.releaseObject', { objectId }).catch(() => {});
  return node.backendNodeId;
}
