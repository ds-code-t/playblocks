// The full accessibility tree for a failure record: read by DevTools from outside the page,
// roles and names only, capped, a text once and not line by line. Chromium only; another browser writes none.
import type { Page } from '@playwright/test';
import { outside } from '../driver-browser/index.ts';

const CAP = 20_000;

interface AxNode {
  nodeId: string;
  ignored?: boolean;
  role?: { value?: unknown };
  name?: { value?: unknown };
  parentId?: string;
  backendDOMNodeId?: number;
}

interface AxTreeFile {
  v: 1;
  nodes: { id: string; role: string; name?: string; parent?: string; dom?: number }[];
  ignored: number;
  cut?: number;
}

export async function fullAxTree(page: Page): Promise<AxTreeFile | undefined> {
  const client = await outside(page);
  if (!client) return undefined;
  try {
    const r = (await client.send('Accessibility.getFullAXTree')) as { nodes: AxNode[] };
    let ignored = 0;
    let lines = 0;
    const nodes: AxTreeFile['nodes'] = [];
    for (const n of r.nodes) {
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
    return { v: 1, nodes, ignored, ...(kept > CAP ? { cut: kept - CAP } : {}) };
  } finally {
    // The page's kept session is left as a capture leaves it.
    await client.send('Accessibility.disable').catch(() => undefined);
  }
}
