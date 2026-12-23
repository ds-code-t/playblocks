// A snapshot as plain data, so the same JSONata pills that read data files read a page or a
// desktop app: the names of every checked checkbox, a count of table rows.
// JSONata reads values here; the element query language still picks what a step acts on. Both
// read the same snapshot, so they never disagree.
import type { SNode } from './model.ts';
import { Known, wholeName } from './roles.ts';
import type { Snapshot } from './snapshot.ts';
import { type Written, writtenOf } from './written.ts';

interface ElementData {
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

interface SnapshotData {
  kind: 'browser' | 'desktop';
  url?: string;
  title?: string;
  app?: string;
  /** Every element, in page order: easiest to filter. */
  elements: ElementData[];
  /** The same elements nested, top level first. */
  tree: ElementData[];
}

/** What is not all there says so at its end: a page that was stored keeps the beginning of a long value alone. */
const goesOn = (begins: string): string => (begins.endsWith('…') ? begins : `${begins}…`);

/** An element's own attributes, without the marks PlayBlocks' capture writes (data-pb-*). */
function attributesOf(n: SNode, page: Written): Record<string, string> {
  const out: Record<string, string> = {};
  const el = n.el as Element | undefined;
  if (!el?.getAttributeNames) return out;
  for (const k of el.getAttributeNames()) {
    if (k.startsWith('data-pb-')) continue;
    const begins = page.beginning(el, k);
    out[k] = begins === undefined ? (page.attribute(el, k) ?? '') : goesOn(begins);
  }
  return out;
}

/** What an element holds, all of it; a secret field's says its mask alone. */
function heldIn(snap: Snapshot, n: SNode): string | undefined {
  if (n.secret || n.value === undefined) return n.value;
  return snap.untoldValue(n) ? goesOn(n.value) : snap.heldValue(n);
}

/**
 * The snapshot's elements as plain JSON-ready data (no DOM objects), each value, name and attribute in full:
 * a query over them cannot tell what is missing.
 */
export function snapshotData(snap: Snapshot): SnapshotData {
  const page = writtenOf(snap.doc);
  const known = new Known(snap.doc);
  const made = new Map<string, ElementData>();
  const elements: ElementData[] = [];
  const tree: ElementData[] = [];
  const one = (n: SNode): ElementData => {
    const e: ElementData = {
      ref: n.ref,
      role: n.role,
      name: wholeName(n, known),
      text: n.text,
      tag: n.tag,
      attributes: attributesOf(n, page),
      states: [...n.states],
      level: n.level,
      depth: n.depth,
      children: [],
    };
    const value = heldIn(snap, n);
    if (value !== undefined) e.value = value;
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
