// A snapshot as plain data, so the same JSONata pills that read data files read a page or a
// desktop app (Dan, 2026-12-02): the names of every checked checkbox, a count of table rows.
// JSONata reads values here; the element query language still picks what a step acts on. Both
// read the same snapshot, so they never disagree.
import type { SNode } from './model.ts';
import type { Snapshot } from './snapshot.ts';

export interface ElementData {
  ref: string;
  role: string;
  name: string;
  text: string;
  value?: string;
  /** The element's tag and its own attributes (PlayBlocks' capture marks left out). */
  tag: string;
  attributes: Record<string, string>;
  /** Each state is also a true field (`elements[checked].name`). */
  states: string[];
  level: string;
  section?: string;
  depth: number;
  children: ElementData[];
  [state: string]: unknown;
}

export interface SnapshotData {
  kind: 'browser' | 'desktop';
  url?: string;
  title?: string;
  app?: string;
  /** Every element, in page order: easiest to filter. */
  elements: ElementData[];
  /** The same elements nested, top level first. */
  tree: ElementData[];
}

/** An element's own attributes, without the marks PlayBlocks' capture writes (data-pb-*). */
function attributesOf(n: SNode): Record<string, string> {
  const out: Record<string, string> = {};
  const el = n.el as Element | undefined;
  if (!el?.getAttributeNames) return out;
  for (const k of el.getAttributeNames()) {
    if (k.startsWith('data-pb-')) continue;
    out[k] = String(el.getAttribute(k) ?? '').slice(0, 500);
  }
  return out;
}

/** The snapshot's elements as plain JSON-ready data (no DOM objects). */
export function snapshotData(snap: Snapshot): SnapshotData {
  const made = new Map<string, ElementData>();
  const elements: ElementData[] = [];
  const tree: ElementData[] = [];
  const one = (n: SNode): ElementData => {
    const e: ElementData = {
      ref: n.ref,
      role: n.role,
      name: n.name,
      text: n.text,
      tag: n.tag,
      attributes: attributesOf(n),
      states: [...n.states],
      level: n.level,
      depth: n.depth,
      children: [],
    };
    if (n.value !== undefined) e.value = n.value;
    if (n.section) e.section = n.section;
    for (const s of n.states) if (!(s in e)) e[s] = true;
    return e;
  };
  for (const n of [...snap.nodes].sort((a, b) => a.order - b.order)) {
    const e = one(n);
    made.set(n.ref, e);
    elements.push(e);
    const parent = n.parent ? made.get(n.parent) : undefined;
    (parent ? parent.children : tree).push(e);
  }
  const m = snap.file.meta ?? {};
  return { kind: snap.file.kind, url: m.url, title: m.title, app: m.app, elements, tree };
}

/** True for a value shaped like a saved snapshot file. */
export function isSnapshotFile(v: unknown): boolean {
  const o = v as { v?: unknown; html?: unknown; kind?: unknown } | null;
  return (
    !!o &&
    typeof o === 'object' &&
    o.v === 1 &&
    typeof o.html === 'string' &&
    (o.kind === 'browser' || o.kind === 'desktop')
  );
}
