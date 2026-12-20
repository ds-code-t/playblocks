// Refs of a DOMSnapshot capture and the live page. The walker keeps its refs in the
// page; a DOMSnapshot capture keeps them outside (ref to DevTools' backend node id). These map
// between the two by a node's path: child indices from its document, a "s" hop into a shadow root
// and an "f" hop into a frame's document.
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

function walk(root: CdpNode, path: Step[]): CdpNode | undefined {
  let n: CdpNode | undefined = root;
  // The document's first element child is <html>: paths start at the document.
  for (let i = 0; i < path.length && n; i++) {
    const s = path[i];
    if (s === 's') {
      const k = path[++i] as number;
      // One shadow root per host; its children are the next index.
      n = els(ownRoot(n))[k];
    } else if (s === 'f') n = n.contentDocument;
    else n = els(n)[s];
  }
  return n;
}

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
 * Backend node ids are numbered per renderer process: a frame from another origin runs in its own
 * process and repeats the top page's ids. Each ref belongs to the process of the frame its prefix
 * names (`f3n12`); a ref with no such prefix to the top page's.
 */
function ownFrame(ref: string, outOfProcess: Map<string, Frame>, main: Frame): Frame {
  const f = outOfProcess.get(/^(f\d+)n\d+$/.exec(ref)?.[1] ?? '');
  return f && f !== main ? f : main;
}

/** The ref a DOMSnapshot capture gave the element a handle points at, if it was captured. */
export async function refOf(
  page: Page,
  handle: ElementHandle,
  backend: Map<string, number>,
  outOfProcess: Map<string, Frame> = new Map(),
): Promise<string | undefined> {
  const path = await pathOf(handle);
  const cdp = await outside(page);
  if (!cdp) return undefined;
  const n = walk(await tree(cdp), path);
  if (!n) return undefined;
  // Only refs of the top page's process share its ids.
  for (const [ref, id] of backend)
    if (id === n.backendNodeId && ownFrame(ref, outOfProcess, page.mainFrame()) === page.mainFrame())
      return ref;
  return undefined;
}

/**
 * Hand a DOMSnapshot capture's refs to the page, so in-page tools find elements by ref as they do
 * after a walker capture. One call per frame; closed shadow roots through the map DevTools hands
 * over. It writes a ref map into the page's window, so it is called only while an in-page tool of
 * the Workbench is open there.
 */
export async function publishRefs(
  page: Page,
  backend: Map<string, number>,
  outOfProcess: Map<string, Frame> = new Map(),
): Promise<number> {
  await exposeClosedRoots(page).catch(() => 0);
  // Each process's refs are read in its own session: ids repeat across processes.
  const main = page.mainFrame();
  const byRoot = new Map<Frame, Map<string, number>>([[main, new Map()]]);
  for (const [ref, id] of backend) {
    const root = ownFrame(ref, outOfProcess, main);
    let m = byRoot.get(root);
    if (!m) byRoot.set(root, (m = new Map()));
    m.set(ref, id);
  }
  let n = 0;
  for (const [root, refs] of byRoot) n += await publishIn(page, root, refs).catch(() => 0);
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
