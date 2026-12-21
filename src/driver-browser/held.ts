// The live element of a ref, handed to Playwright from outside the page. DevTools resolves the
// element's backend id in the isolated world Playwright runs a selector engine in, and puts it there
// under a key; the engine `pb-held` gives it back to Playwright by that key, chained on like any
// selector. The page's own world is never entered, so nothing of it is left on its window, and an
// element inside a closed shadow root or a sandboxed frame is reached the same way.
import { randomBytes } from 'node:crypto';
import { type CDPSession, type Frame, type Page, selectors } from '@playwright/test';
import { outside } from './session.ts';

/** The engine's store on its world's global object: a name of this process's own. */
const STORE = `pb-${randomBytes(8).toString('hex')}`;
/** Elements a world holds at once: each is asked for right after it is put there. */
const KEEP = 200;

/**
 * The engine. Playwright evaluates its source in every world it runs in, the page's own included, so
 * it does nothing until it is asked: `ready` makes the store, and only the isolated world is asked.
 */
const ENGINE = `(() => {
  const all = (body) => {
    if (body === 'ready') { globalThis[${JSON.stringify(STORE)}] ??= new Map(); return []; }
    const el = globalThis[${JSON.stringify(STORE)}]?.get(body);
    return el?.isConnected ? [el] : [];
  };
  return { queryAll: (root, body) => all(body), query: (root, body) => all(body)[0] || null };
})()`;

// Once for the process, before any browser context is made.
const registered = selectors.register('pb-held', ENGINE, { contentScript: true }).catch((e: Error) => {
  if (!/already registered/i.test(e.message)) throw e;
});
registered.catch(() => {});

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

const worlds = new WeakMap<Page | Frame, Promise<Worlds | undefined>>();

const topOf = async (cdp: CDPSession): Promise<string> =>
  ((await cdp.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }).frameTree.frame.id;

/** The worlds of a page, or of a frame in a process of its own; undefined for a frame in its page's. */
function worldsOf(target: Page | Frame): Promise<Worlds | undefined> {
  let got = worlds.get(target);
  if (!got) {
    got = (async () => {
      const cdp = await outside(target, 'worlds');
      if (!cdp) return undefined;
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
    worlds.set(target, got);
    // A page that closed or went away meanwhile is asked again the next time.
    got.catch(() => worlds.delete(target));
  }
  return got;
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

let seq = 0;

/**
 * Hand Playwright the element of a backend id: the frame it is in and the selector that gives it
 * there. `own` is the frame whose process numbers the id (the page's main frame, or a frame of
 * another site), `iframe` the backend id of the <iframe> its document sits in, if it is not `own`'s.
 * Undefined when the element is gone.
 */
export async function handOver(
  page: Page,
  own: Frame,
  backend: number,
  iframe?: number,
): Promise<{ frame: Frame; selector: string } | undefined> {
  await registered;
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
    await Promise.all(
      frames.map((f) =>
        f
          .locator('pb-held=ready')
          .count()
          .catch(() => 0),
      ),
    );
    if (iframe === undefined) w.top = await topOf(cdp);
    id = await frameId();
    at = id === undefined ? undefined : await storeOf(w, id);
  }
  if (at === undefined) return undefined;
  const key = `e${++seq}`;
  const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: backend, executionContextId: at });
  if (!object.objectId) return undefined;
  const put = await cdp.send('Runtime.callFunctionOn', {
    objectId: object.objectId,
    returnByValue: true,
    functionDeclaration: `function (store, key, keep) {
      const held = globalThis[store];
      held.set(key, this);
      if (held.size > keep) held.delete(held.keys().next().value);
      return this.isConnected;
    }`,
    arguments: [{ value: STORE }, { value: key }, { value: KEEP }],
  });
  void cdp.send('Runtime.releaseObject', { objectId: object.objectId }).catch(() => {});
  if (put.result.value !== true) return undefined;
  const selector = `pb-held=${key}`;
  if (frames.length === 1) return { frame: frames[0], selector };
  const counts = await Promise.all(
    frames.map((f) =>
      f
        .locator(selector)
        .count()
        .catch(() => 0),
    ),
  );
  const i = counts.findIndex((n) => n > 0);
  return i < 0 ? undefined : { frame: frames[i], selector };
}
