// The full accessibility tree for a failure record (A28): read by DevTools from outside the page,
// roles and names only, capped. Chromium only; another browser writes none.
import type { Page } from '@playwright/test';

const CAP = 20_000;

interface AxNode {
  nodeId: string;
  ignored?: boolean;
  role?: { value?: unknown };
  name?: { value?: unknown };
  parentId?: string;
  backendDOMNodeId?: number;
}

export interface AxTreeFile {
  v: 1;
  nodes: { id: string; role: string; name?: string; parent?: string; dom?: number }[];
  ignored: number;
  cut?: number;
}

export async function fullAxTree(page: Page): Promise<AxTreeFile | undefined> {
  const client = await page
    .context()
    .newCDPSession(page)
    .catch(() => undefined);
  if (!client) return undefined;
  try {
    const r = (await client.send('Accessibility.getFullAXTree')) as { nodes: AxNode[] };
    let ignored = 0;
    const nodes: AxTreeFile['nodes'] = [];
    for (const n of r.nodes) {
      if (n.ignored) {
        ignored++;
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
    const kept = r.nodes.length - ignored;
    return { v: 1, nodes, ignored, ...(kept > CAP ? { cut: kept - CAP } : {}) };
  } finally {
    await client.detach().catch(() => undefined);
  }
}
