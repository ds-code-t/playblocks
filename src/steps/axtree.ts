// The full accessibility tree for a failure record: read by DevTools from outside the page,
// roles and names only, capped, a text once and not line by line. Chromium only; another browser writes none.
import type { Page } from '@playwright/test';
import { backendOf, outside } from '../driver-browser/index.ts';
import { cutWords, maskDrawn, maskPieces, withoutValue } from '../template/index.ts';
import { type HeldSecret, heldSecrets, told } from './heldsecrets.ts';

const CAP = 20_000;

/** What a page tells a screen reader, as Playwright writes it: of its body, or of the set of a page of frames. */
export const ariaOf = (page: Page): Promise<string> =>
  page.locator('html > :is(body, frameset)').ariaSnapshot({ timeout: 3000 });

interface AxNode {
  nodeId: string;
  ignored?: boolean;
  role?: { value?: unknown };
  name?: { value?: unknown };
  parentId?: string;
  childIds?: string[];
  backendDOMNodeId?: number;
}

export interface AxTreeFile {
  v: 1;
  nodes: { id: string; role: string; name?: string; parent?: string; dom?: number }[];
  ignored: number;
  cut?: number;
}

/** The tree's nodes as they stand on the page, each before what it holds: DevTools lists them level by level. */
function inOrder(nodes: AxNode[]): AxNode[] {
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const out = new Set<AxNode>();
  const left = nodes.filter((n) => !n.parentId || !byId.has(n.parentId)).reverse();
  for (let n = left.pop(); n; n = left.pop()) {
    if (out.has(n)) continue;
    out.add(n);
    for (const id of [...(n.childIds ?? [])].reverse()) {
      const child = byId.get(id);
      if (child) left.push(child);
    }
  }
  return [...out, ...nodes.filter((n) => !out.has(n))];
}

/** The tree as a file holds it, and what each node is in, those the file leaves out too. */
interface AxTree {
  ax: AxTreeFile;
  parents: Map<string, string | undefined>;
}

async function fullAxTree(page: Page): Promise<AxTree | undefined> {
  const client = await outside(page);
  if (!client) return undefined;
  try {
    const r = (await client.send('Accessibility.getFullAXTree')) as { nodes: AxNode[] };
    let ignored = 0;
    let lines = 0;
    const nodes: AxTreeFile['nodes'] = [];
    for (const n of inOrder(r.nodes)) {
      if (n.ignored) {
        ignored++;
        continue;
      }
      // Each drawn line of a text is an entry of its own under the text's: the text says it whole, and
      // a masked value over two lines would stand here in two parts, each in clear.
      if (n.role?.value === 'InlineTextBox') {
        lines++;
        continue;
      }
      if (nodes.length >= CAP) continue;
      const name = typeof n.name?.value === 'string' && n.name.value ? n.name.value : undefined;
      nodes.push({
        id: n.nodeId,
        role: String(n.role?.value ?? ''),
        ...(name ? { name } : {}),
        ...(n.parentId ? { parent: n.parentId } : {}),
        ...(n.backendDOMNodeId ? { dom: n.backendDOMNodeId } : {}),
      });
    }
    const kept = r.nodes.length - ignored - lines;
    return {
      ax: { v: 1, nodes, ignored, ...(kept > CAP ? { cut: kept - CAP } : {}) },
      parents: new Map(r.nodes.map((n) => [n.nodeId, n.parentId])),
    };
  } finally {
    // The page's kept session is left as a capture leaves it.
    await client.send('Accessibility.disable').catch(() => undefined);
  }
}

/**
 * Take a masked value that the page cuts in pieces (`Sek<b>ret</b>`) out of the tree, where each piece is
 * a text of its own, and the name of what holds it alone. The words it was cut into are given back.
 */
function maskAxPieces(ax: AxTreeFile): string[] {
  const texts = ax.nodes.filter((n) => n.role === 'StaticText' && n.name);
  const said = texts.map((n) => n.name as string);
  const words = cutWords(said, true);
  if (!words.length) return [];
  const byId = new Map(ax.nodes.map((n) => [n.id, n]));
  maskPieces(said, true).forEach((masked, i) => {
    texts[i].name = masked;
    for (let p = byId.get(texts[i].parent ?? ''); p?.name === said[i]; p = byId.get(p.parent ?? ''))
      p.name = masked;
  });
  return words;
}

/**
 * Take what the page's secret fields hold out of the tree: the browser lists it as a text under the
 * field, whoever wrote it there, and it may stand in the name of what is round the field.
 */
function withoutHeld({ ax, parents }: AxTree, secrets: HeldSecret[]): void {
  const doms = new Set(secrets.map((s) => backendOf(s.ref)));
  const fields = new Set(ax.nodes.filter((n) => n.dom !== undefined && doms.has(n.dom)).map((n) => n.id));
  const inField = (id: string | undefined): boolean =>
    id !== undefined && (fields.has(id) || inField(parents.get(id)));
  const values = told(secrets);
  for (const n of ax.nodes) {
    if (!n.name) continue;
    if (inField(n.parent)) n.name = '[redacted]';
    else for (const v of values) n.name = withoutValue(n.name, v, true);
  }
}

/**
 * The page's full accessibility tree without what its secret fields hold, in memory. Undefined where
 * the browser has no DevTools; an error where the secret fields could not be read.
 */
export async function readAxTree(page: Page): Promise<AxTreeFile | undefined> {
  const tree = await fullAxTree(page);
  if (!tree) return undefined;
  // Asked after the tree, so a value that came meanwhile is known too.
  const secrets = await heldSecrets(page);
  if (!secrets) throw new Error("the page's secret fields could not be read, so its tree is not written");
  withoutHeld(tree, secrets);
  return tree.ax;
}

/**
 * A tree as it is written to a file: its text with each secret known by now masked, and the words the
 * page cut a masked value into.
 */
export function writtenAxTree(ax: AxTreeFile): {
  text: string;
  nodes: number;
  cut?: number;
  words: string[];
} {
  const words = maskAxPieces(ax);
  for (const n of ax.nodes) if (n.name) n.name = maskDrawn(n.name);
  return {
    text: JSON.stringify(ax),
    nodes: ax.nodes.length,
    ...(ax.cut ? { cut: ax.cut } : {}),
    words,
  };
}
