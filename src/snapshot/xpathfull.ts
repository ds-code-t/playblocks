// XPath 3 over a kept page, by the optional package fontoxpath, which is given the page as it was written
// (`written.ts`): each element once, where the page wrote it.
import { createRequire } from 'node:module';
import type { IDomFacade } from 'fontoxpath';
import { PbError } from '../registry/index.ts';
import { type Written, writtenOf } from './written.ts';

let fontoxpath: typeof import('fontoxpath') | undefined;

/** The page as fontoxpath asks it; undefined where it stands as it was written, all of it, which the package reads itself. */
function pageFor(page: Written): IDomFacade | undefined {
  if (page.asItStands && !page.cuts) return undefined;
  const held = new Map<Node, { nodes: Node[]; at: Map<Node, number> }>();
  // A shadow root is a document of its own in its component, after what the page wrote there: no element, so it
  // takes no place, and what stands in it is found inside.
  const roots = new Map<Element, { root: Node; list: ReadonlySet<Node> }>();
  const hostOf = new Map<Node, Element>();
  const rootIn = (el: Element) => {
    let got = roots.get(el);
    const list = !got && page.rootOf(el);
    if (list) {
      const root = { nodeType: 9, childNodes: [], parentNode: null } as unknown as Node;
      roots.set(el, (got = { root, list: new Set(list) }));
      hostOf.set(root, el);
    }
    return got;
  };
  const up = (n: Node): Node | null => {
    const at = (n.nodeType === 1 ? page.writtenIn(n as Element) : undefined) ?? hostOf.get(n) ?? n.parentNode;
    const inner = at?.nodeType === 1 && rootIn(at as Element);
    return inner && inner.list.has(n) ? inner.root : at;
  };
  const inside = (n: Node): { nodes: Node[]; at: Map<Node, number> } => {
    let got = held.get(n);
    if (!got) {
      const host = hostOf.get(n);
      const nodes = host
        ? [...rootIn(host)!.list]
        : n.nodeType === 1
          ? nodesIn(n as Element)
          : [...n.childNodes];
      held.set(n, (got = { nodes, at: new Map(nodes.map((x, i) => [x, i])) }));
    }
    return got;
  };
  /** The elements written in one, each text in front of the one it stands before here. */
  const nodesIn = (el: Element): Node[] => {
    const own = page.lists(el).flatMap((l) => l.filter((e) => up(e) === el));
    const all: Node[] = [];
    let texts: Node[] = [];
    const before = new Map<Node, Node[]>();
    for (const n of el.childNodes) {
      if (n.nodeType !== 1) texts.push(n);
      else if (texts.length && up(n) === el) {
        before.set(n, texts);
        texts = [];
      }
    }
    for (const e of own) all.push(...(before.get(e) ?? []), e);
    const inner = rootIn(el);
    return [...all, ...texts, ...(inner ? [inner.root] : [])];
  };
  const beside = (n: Node, by: 1 | -1): Node | null => {
    const parent = up(n);
    if (!parent) return null;
    const { nodes, at } = inside(parent);
    return nodes[at.get(n)! + by] ?? null;
  };
  const facade = {
    getAllAttributes: (n: Element) => [...n.attributes],
    getAttribute: (n: Element, name: string) => page.attribute(n, name),
    getChildNodes: (n: Node) => inside(n).nodes,
    getData: (n: Attr | CharacterData) =>
      ('data' in n ? n.data : n.ownerElement ? page.attribute(n.ownerElement, n.name) : n.value) ?? '',
    getFirstChild: (n: Node) => inside(n).nodes[0] ?? null,
    getLastChild: (n: Node) => inside(n).nodes.at(-1) ?? null,
    getNextSibling: (n: Node) => beside(n, 1),
    getPreviousSibling: (n: Node) => beside(n, -1),
    getParentNode: up,
  };
  return facade as unknown as IDomFacade;
}

/** The elements an XPath 3 finds in a kept page. */
export function xpath3(doc: Document, expr: string): Element[] {
  if (!fontoxpath) {
    try {
      fontoxpath = createRequire(import.meta.url)('fontoxpath');
    } catch {
      throw new PbError('E_CONFIG', `XPath 3 needs the optional package fontoxpath: ${expr}`, {
        possibleCause: 'this may be because the optional package fontoxpath is not installed in this project',
      });
    }
  }
  const fx = fontoxpath!;
  // HTML elements live in the XHTML namespace; make it the default so //button works.
  const q = `declare default element namespace "http://www.w3.org/1999/xhtml"; ${expr}`;
  try {
    return fx.evaluateXPathToNodes(q, doc, pageFor(writtenOf(doc)) ?? null, null, {
      language: fx.evaluateXPath.XQUERY_3_1_LANGUAGE,
    }) as unknown as Element[];
  } catch (e) {
    if (e instanceof PbError) throw e;
    throw new PbError('E_INPUT', `bad XPath 3: ${(e as Error).message.split('\n')[0]}`);
  }
}
