// XPath 3 over a kept page, by the optional package fontoxpath, which is given the page as it was written
// (`written.ts`): each element once, where the page wrote it, a frame's page under the tags it was written with.
import { createRequire } from 'node:module';
import type { IDomFacade } from 'fontoxpath';
import { PbError } from '../registry/index.ts';
import { Begun, tagOf, type Written, writtenOf } from './written.ts';

let fontoxpath: typeof import('fontoxpath') | undefined;

/** What a path may stand behind and still start at the root: nothing, an opening sign, an operator. */
const LED = String.raw`^|[([{,;|=<>!+-]|(?:^|[^\w$@:/.-])(?:and|or|union|intersect|except|div|idiv|mod|to|return|in|satisfies|then|else|eq|ne|is)\s`;
const FROM_ROOT = new RegExp(String.raw`(?<=(?:${LED})\s*)/\s*(?:html(?![\w.:-])|\*)`, 'g');

/**
 * An XPath whose paths from the root (`/html/body`) start at the page of the tab and at that of each frame in it:
 * nothing but the root of a page is an `html`.
 */
function fromEachRoot(expr: string): string {
  // Texts keep their length, so that a place in what is left is one in the whole.
  const bare = expr.replace(/"[^"]*"|'[^']*'/g, (text) => `"${'_'.repeat(text.length - 2)}"`);
  let out = '';
  let from = 0;
  for (const { index, 0: root } of bare.matchAll(FROM_ROOT)) {
    out += `${expr.slice(from, index)}//html`;
    from = index + root.length;
  }
  return out + expr.slice(from);
}

/** The parts of a frame's page as fontoxpath is given them, and back: it reads a tag off the element itself. */
class Named {
  readonly #as = new Map<Node, Node>();
  readonly #real = new Map<Node, Node>();
  /** An element under the tag it was written with. */
  as<T extends Node | null>(n: T): T {
    if (n?.nodeType !== 1) return n;
    const el = n as unknown as Element;
    const tag = tagOf(el);
    if (tag === el.localName.toLowerCase()) return n;
    let named = this.#as.get(n);
    if (!named) {
      const value = { value: tag };
      this.#as.set(
        n,
        (named = Object.create(n, { localName: value, nodeName: value, tagName: value }) as Node),
      );
      this.#real.set(named, n);
    }
    return named as T;
  }
  real<T extends Node>(n: T): T {
    return (this.#real.get(n) as T | undefined) ?? n;
  }
}

/**
 * The page as fontoxpath asks it; undefined where it stands as it was written, all of it, which the package reads
 * itself. `texts`: those the path says.
 */
function pageFor(page: Written, named: Named, texts: readonly string[]): IDomFacade | undefined {
  if (page.asItStands && !page.cuts && page.roots.length < 2) return undefined;
  /** An attribute's value; a picture written as text is told by its kind, but where the path says how one goes on. */
  const toldOf = (el: Element, name: string): string | null => {
    const has = page.asked(el, name);
    if (!(has instanceof Begun)) return has;
    return texts.some((t) => t.startsWith('data:') && has.tells('^=', t) === undefined)
      ? has.untold()
      : has.whole();
  };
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
  const kids = (n: Node) => inside(named.real(n)).nodes;
  const facade = {
    getAllAttributes: (n: Element) => [...named.real(n).attributes],
    getAttribute: (n: Element, name: string) => toldOf(named.real(n), name),
    getChildNodes: (n: Node) => kids(n).map((k) => named.as(k)),
    getData: (n: Attr | CharacterData) =>
      ('data' in n ? n.data : n.ownerElement ? toldOf(n.ownerElement, n.name) : n.value) ?? '',
    getFirstChild: (n: Node) => named.as(kids(n)[0] ?? null),
    getLastChild: (n: Node) => named.as(kids(n).at(-1) ?? null),
    getNextSibling: (n: Node) => named.as(beside(named.real(n), 1)),
    getPreviousSibling: (n: Node) => named.as(beside(named.real(n), -1)),
    getParentNode: (n: Node) => named.as(up(named.real(n))),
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
  const page = writtenOf(doc);
  const asked = page.roots.length > 1 ? fromEachRoot(expr) : expr;
  const q = `declare default element namespace "http://www.w3.org/1999/xhtml"; ${asked}`;
  const named = new Named();
  const texts = Array.from(expr.matchAll(/"([^"]*)"|'([^']*)'/g), (m) => m[1] ?? m[2] ?? '');
  try {
    const found = fx.evaluateXPathToNodes(q, doc, pageFor(page, named, texts) ?? null, null, {
      language: fx.evaluateXPath.XQUERY_3_1_LANGUAGE,
    }) as unknown as Element[];
    return found.map((n) => named.real(n));
  } catch (e) {
    if (e instanceof PbError) throw e;
    throw new PbError('E_INPUT', `bad XPath 3: ${(e as Error).message.split('\n')[0]}`);
  }
}
