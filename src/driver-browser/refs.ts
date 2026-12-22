// Refs of a DOMSnapshot capture and the live page. A DOMSnapshot capture makes each element's ref
// from its live element: the prefix of the frames it is in, then DevTools' backend node id
// (`n812`, `f812n35`), so the same element has the same ref in every capture while it lives. A
// frame's prefix is `f` and its <iframe> element's own number, after the prefix of the process that
// holds the <iframe>; an out-of-process frame's prefix also names its process, whose ids repeat the
// top page's. The walker numbers its refs in the page and keeps them there. A capture's refs hold
// in the main frame's document it read (`documentOf`): once the page shows another document, they
// name nothing.
//
// - refOf: the ref of an element a step holds, read without writing anything into the page.
// - publishRefs: the Workbench's in-page tools (overlay placements, pointing, recording) look refs
//   up in the page; this hands them over, in one call per frame. Only while such a tool is open in
//   the page (src/agent/sessions.ts, `handRefs`): a snap alone writes nothing.
import type { CDPSession, ElementHandle, Frame, Page } from '@playwright/test';
import { CLOSED_KEY, exposeClosedRoots } from './closed.ts';
import { outside } from './session.ts';

type Step = number | 's' | 'f';

interface CdpNode {
  backendNodeId: number;
  nodeType: number;
  children?: CdpNode[];
  shadowRoots?: (CdpNode & { shadowRootType?: string })[];
  contentDocument?: CdpNode;
}

/** The path of an element in its own document (runs in the page; reads only). */
function pathInPage(el: Node): (number | 's')[] {
  const out: (number | 's')[] = [];
  let n: Node | null = el;
  while (n && n.parentNode) {
    const p: Node = n.parentNode;
    out.unshift(Array.prototype.indexOf.call((p as ParentNode).children, n));
    if (p.nodeType === 11 && (p as ShadowRoot).host) {
      out.unshift('s');
      n = (p as ShadowRoot).host;
    } else n = p;
  }
  return out;
}

/** The full path from the top document, frames included. */
async function pathOf(handle: ElementHandle): Promise<Step[]> {
  const own = (await handle.evaluate(pathInPage as (e: Node) => (number | 's')[])) as Step[];
  const frame = await handle.ownerFrame();
  if (!frame || !frame.parentFrame()) return own;
  const fe = await frame.frameElement();
  return [...(await pathOf(fe)), 'f', ...own];
}

/** The page's own shadow root of a host (never the browser's user-agent one). */
const ownRoot = (n: CdpNode) => n.shadowRoots?.find((r) => r.shadowRootType !== 'user-agent');
/** Element children only (the page's own index space). */
const els = (n: CdpNode | undefined) => (n?.children ?? []).filter((c) => c.nodeType === 1);

function pathsOf(root: CdpNode): Map<number, Step[]> {
  const out = new Map<number, Step[]>();
  const visit = (n: CdpNode, p: Step[]) => {
    out.set(n.backendNodeId, p);
    els(n).forEach((c, i) => {
      visit(c, [...p, i]);
    });
    els(ownRoot(n)).forEach((c, i) => {
      visit(c, [...p, 's', i]);
    });
    if (n.contentDocument) visit(n.contentDocument, [...p, 'f']);
  };
  visit(root, []);
  return out;
}

/** The whole tree from the kept session; the DOM agent is switched off again after it, as after a capture. */
async function tree(cdp: CDPSession): Promise<CdpNode> {
  try {
    const { root } = (await cdp.send('DOM.getDocument', { depth: -1, pierce: true })) as { root: CdpNode };
    return root;
  } finally {
    await cdp.send('DOM.disable').catch(() => {});
  }
}

/**
 * The document the page's main frame shows, read from outside (DevTools' loader id, new for each
 * document the frame loads and the same through a change of address within it). A navigation to
 * another document may start the renderer's backend ids again, so a ref is good only in the
 * document its capture read.
 */
export async function documentOf(cdp: CDPSession): Promise<string | undefined> {
  const { frameTree } = (await cdp.send('Page.getFrameTree').catch(() => ({ frameTree: undefined }))) as {
    frameTree?: { frame: { loaderId?: string } };
  };
  return frameTree?.frame.loaderId;
}

/** The `<iframe>` a frame of another process sits in: its backend id, and the session of the process that numbers it. */
interface FrameOwner {
  cdp: CDPSession;
  backend: number;
}

const owners = new WeakMap<Frame, Promise<FrameOwner>>();

/**
 * Where a frame of another process sits, told by DevTools, so nothing of Playwright's comes into the
 * page's own world. Asked once, since a frame keeps its element for life; it fails for a frame that
 * has gone away.
 */
export function ownerOf(frame: Frame): Promise<FrameOwner> {
  let owner = owners.get(frame);
  if (!owner) {
    owner = (async () => {
      // The element is numbered by the process around it: the nearest frame with one of its own, or the page's.
      const around = async (f: Frame | null): Promise<CDPSession | undefined> =>
        f?.parentFrame() ? ((await outside(f)) ?? around(f.parentFrame())) : outside(frame.page());
      const [own, cdp] = await Promise.all([outside(frame), around(frame.parentFrame())]);
      const { frameTree } = (await own!.send('Page.getFrameTree')) as {
        frameTree: { frame: { id: string } };
      };
      const { backendNodeId } = await cdp!.send('DOM.getFrameOwner', { frameId: frameTree.frame.id });
      return { cdp: cdp!, backend: backendNodeId };
    })();
    owner.catch(() => owners.delete(frame));
    owners.set(frame, owner);
  }
  return owner;
}

/** A DOMSnapshot capture's ref of an element: the prefix of the frames it is in, then its backend id. */
export const refFor = (prefix: string, backend: number): string => `${prefix}n${backend}`;

/**
 * A frame's prefix: `f` and its <iframe> element's backend id, after the prefix of the process that
 * holds the <iframe> ('' for the top page's).
 */
export const framePrefix = (process: string, owner: number): string => `${process}f${owner}`;

/**
 * The backend id of the <iframe> whose document a ref's element is in, in the process that numbers
 * them; undefined for an element of the process's own document.
 */
export function iframeOf(ref: string, outOfProcess: Map<string, Frame>): number | undefined {
  const owners = [...ref.matchAll(/f(\d+)/g)];
  if (owners.length && outOfProcess.has(owners[0][0])) owners.shift();
  const last = owners.at(-1);
  return last ? Number(last[1]) : undefined;
}

/** The backend node id a DOMSnapshot capture's ref is made from. */
export function backendOf(ref: string): number | undefined {
  const m = /^(?:f\d+)*n(\d+)$/.exec(ref);
  return m ? Number(m[1]) : undefined;
}

/**
 * The frame whose process a ref's backend id belongs to. Backend node ids are numbered per renderer
 * process: a frame from another site runs in its own process and repeats the top page's ids, so its
 * refs start with its own prefix (`f812n35`), which `outOfProcess` maps to it. Any other ref
 * belongs to the top page's process, its same-process frames included.
 */
export function processOf(ref: string, outOfProcess: Map<string, Frame>, main: Frame): Frame {
  const first = /^f\d+/.exec(ref)?.[0];
  return (first !== undefined ? outOfProcess.get(first) : undefined) ?? main;
}

/**
 * The ref a DOMSnapshot capture gave the element a handle points at, if that ref was in it: the
 * element's backend id read through DevTools by its path, in the session of each process the path
 * goes through.
 */
export async function refOf(
  page: Page,
  handle: ElementHandle,
  refs: Set<string>,
  outOfProcess: Map<string, Frame> = new Map(),
): Promise<string | undefined> {
  const path = await pathOf(handle);
  const top = await outside(page);
  if (!top) return undefined;
  let n: CdpNode | undefined = await tree(top);
  let process = '';
  let prefix = '';
  // The document's first element child is <html>: paths start at the document.
  for (let i = 0; i < path.length && n; i++) {
    const s = path[i];
    if (s === 's') n = els(ownRoot(n))[path[++i] as number];
    else if (s === 'f') {
      prefix = framePrefix(process, n.backendNodeId);
      if (n.contentDocument) n = n.contentDocument;
      else {
        // Another process: its own kept session, its own ids.
        const frame = outOfProcess.get(prefix);
        const cdp = frame ? await outside(frame) : undefined;
        if (!cdp) return undefined;
        n = await tree(cdp);
        process = prefix;
      }
    } else n = els(n)[s];
  }
  if (!n) return undefined;
  const ref = refFor(prefix, n.backendNodeId);
  return refs.has(ref) ? ref : undefined;
}

/**
 * Hand a DOMSnapshot capture's refs to the page, so in-page tools find elements by ref as they do
 * after a walker capture. One call per frame; closed shadow roots through the map DevTools hands
 * over. It writes a ref map into the page's window, so it is called only while an in-page tool of
 * the Workbench is open there.
 */
export async function publishRefs(
  page: Page,
  refs: Iterable<string>,
  outOfProcess: Map<string, Frame> = new Map(),
): Promise<number> {
  await exposeClosedRoots(page).catch(() => 0);
  // Each process's refs are read in its own session: ids repeat across processes.
  const main = page.mainFrame();
  const byRoot = new Map<Frame, Map<string, number>>([[main, new Map()]]);
  for (const ref of refs) {
    const id = backendOf(ref);
    if (id === undefined) continue;
    const root = processOf(ref, outOfProcess, main);
    let m = byRoot.get(root);
    if (!m) byRoot.set(root, (m = new Map()));
    m.set(ref, id);
  }
  let n = 0;
  for (const [root, list] of byRoot) n += await publishIn(page, root, list).catch(() => 0);
  return n;
}

/** Publish the refs of one process, read from the document of its root frame. */
async function publishIn(page: Page, root: Frame, backend: Map<string, number>): Promise<number> {
  const isMain = root === page.mainFrame();
  // Paths below are from root's document; frameAt takes paths from the top.
  const base: Step[] = isMain ? [] : [...(await pathOf(await root.frameElement())), 'f'];
  const cdp = (isMain ? undefined : await outside(root)) ?? (await outside(page));
  if (!cdp) return 0;
  const paths = pathsOf(await tree(cdp));
  // Group by document: a path's frame hops say which frame holds it.
  const byFrame = new Map<string, { hops: Step[][]; list: [string, (number | 's')[]][] }>();
  for (const [ref, id] of backend) {
    const p = paths.get(id);
    if (!p) continue;
    const cuts: number[] = [];
    p.forEach((s, i) => {
      if (s === 'f') cuts.push(i);
    });
    const last = cuts.at(-1) ?? -1;
    const key = JSON.stringify(p.slice(0, last + 1));
    let g = byFrame.get(key);
    if (!g) byFrame.set(key, (g = { hops: [], list: [] }));
    g.list.push([ref, p.slice(last + 1) as (number | 's')[]]);
  }
  let n = 0;
  for (const [key, g] of byFrame) {
    const prefix = JSON.parse(key) as Step[];
    const frame = prefix.length ? await frameAt(page, [...base, ...prefix]) : root;
    if (!frame) continue;
    n += (await frame
      .evaluate(
        ([list, refsKey, closedKey]) => {
          const w = window as any;
          const k = Symbol.for(refsKey);
          const store = { byRef: new Map<string, Element>(), byEl: new WeakMap<Element, string>() };
          w[k] = store;
          const closed = w[Symbol.for(closedKey)] as WeakMap<Element, ShadowRoot> | undefined;
          let count = 0;
          for (const [ref, path] of list) {
            let node: Node | null = document;
            for (let i = 0; i < path.length && node; i++) {
              const s = path[i];
              if (s === 's') {
                const host = node as Element;
                const root: ShadowRoot | null | undefined = host.shadowRoot ?? closed?.get(host);
                node = root ? (root.children[path[++i] as number] ?? null) : null;
              } else node = (node as ParentNode).children[s as number] ?? null;
            }
            if (node && node.nodeType === 1) {
              store.byRef.set(ref, node as Element);
              store.byEl.set(node as Element, ref);
              count++;
            }
          }
          return count;
        },
        [g.list, 'playblocks.refs', CLOSED_KEY] as const,
      )
      .catch(() => 0)) as number;
  }
  return n;
}

/** The frame whose document a path prefix (ending in an "f" hop) leads to. */
async function frameAt(page: Page, prefix: Step[]): Promise<Frame | undefined> {
  if (!prefix.length) return page.mainFrame();
  for (const f of page.frames()) {
    if (!f.parentFrame()) continue;
    try {
      const p = await pathOf(await f.frameElement());
      if (JSON.stringify([...p, 'f']) === JSON.stringify(prefix)) return f;
    } catch {
      // Detached.
    }
  }
  return undefined;
}
