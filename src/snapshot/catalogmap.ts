// The profile builder's catalog map: the default type catalog mapped onto one app from snapshots of
// its screens. Per type: found and matched by the built-in definition, overridden by the app's
// profile or project (with evidence: how many elements each finds, and how far they agree), or not
// present; and proposed new types (a repeated, classed element no catalog type covers), each built
// on the nearest built-in. Rerun by the upgrade check: the map keeps the snapshots and the
// PlayBlocks version it was made with, and a rerun lists what changed per type.
import {
  builtinCategory,
  catalogVersion,
  categoryNames,
  categoryQuery,
  categorySource,
  getCategory,
  typeTags,
} from '../element-types/index.ts';
import type { SNode } from './model.ts';
import { query } from './query.ts';
import type { Snapshot } from './snapshot.ts';

type MapStatus = 'default' | 'overridden' | 'not present' | 'unsure';

interface TypeMapping {
  type: string;
  status: MapStatus;
  /** Where the definition in force comes from (built-in, project, profile, built-in profile). */
  source: string;
  /** Screens (snapshots) where the type was found. */
  screens: number;
  /** Elements the definition in force finds, over all screens. */
  elements: number;
  /** Elements the built-in definition finds (same as elements when not overridden). */
  builtIn?: number;
  /** For an override: elements both find, only the built-in finds, only the override finds. */
  agree?: { both: number; onlyBuiltIn: number; onlyOverride: number };
}

interface ProposedType {
  /** A generic name from the class words ("Status pill"). */
  name: string;
  /** The nearest built-in it is built on. */
  builtOn: string;
  query: string;
  screens: number;
  elements: number;
}

export interface CatalogMap {
  version: string;
  screens: number;
  types: TypeMapping[];
  proposed: ProposedType[];
}

/** Nodes of a type on a snapshot: the definition in force, or a plain query (the built-in's). */
function nodesOf(snap: Snapshot, q: string): Set<SNode> {
  try {
    return new Set(query(snap, q).map((h) => snap.node(h.ref)));
  } catch {
    return new Set();
  }
}

/** Plural form of a type name for a "all of them" query: what the grammar declares. */
function allOf(type: string): string {
  return `every ${type.replace(/\b\w/g, (x) => x.toUpperCase())}`;
}

const BROAD = new Set(['thing', 'element', 'text', 'any']);
const NOT_TYPES = new Set(['generic', 'none', 'presentation', 'group', 'paragraph', '']);
/** Class words that say nothing about what an element is. */
const NOISE =
  /^(js|is|has|ng|css|col|row|d|m|p|mt|mb|ml|mr|pt|pb|px|py|flex|grid|w|h|text|font|bg|active|selected|open|hidden|show)$/i;

/** The words of a class name: status-pill, statusPill, status_pill: "status pill". */
function classWords(c: string): string[] {
  return c
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z]+/)
    .map((w) => w.toLowerCase())
    .filter((w) => w.length > 1 && !NOISE.test(w));
}

/** The nearest built-in for a proposed type, by what it holds. */
function nearest(n: SNode): string {
  const el = n.el;
  if (el.querySelector('button, a, input, select, textarea, [role=button], [role=link]')) return 'Card';
  const text = (el.textContent ?? '').trim();
  if (text && text.split(/\s+/).length <= 3 && !el.children.length) return 'Badge';
  if (el.querySelector('h1, h2, h3, h4, h5, h6, [role=heading]')) return 'Section';
  return 'Text';
}

/** Map the catalog onto an app's screens. `names` limits it to some types (default: every one). */
export function mapCatalog(snaps: Snapshot[], opts: { names?: string[] } = {}): CatalogMap {
  const types: TypeMapping[] = [];
  const covered = new Set<SNode>();
  for (const type of opts.names ?? categoryNames()) {
    const cat = getCategory(type);
    // A type told by where it sits (a Parent) or where a line starts is no kind of element of its own.
    if (!cat || typeTags(type).some((t) => t === 'relative' || t === 'context')) continue;
    const source = categorySource(type) ?? 'built-in';
    const built = builtinCategory(type);
    const bq = built ? categoryQuery(built) : undefined;
    let elements = 0;
    let builtIn = 0;
    let screens = 0;
    const agree = { both: 0, onlyBuiltIn: 0, onlyOverride: 0 };
    let unsure = false;
    for (const snap of snaps) {
      const now = nodesOf(snap, allOf(type));
      // The catch-all types (Element, Text) cover nothing for the proposals.
      if (!BROAD.has(type)) for (const n of now) covered.add(n);
      elements += now.size;
      if (now.size) screens++;
      if (source !== 'built-in') {
        if (!bq) {
          unsure = true;
          continue;
        }
        const def = nodesOf(snap, bq);
        builtIn += def.size;
        for (const n of now)
          if (def.has(n)) agree.both++;
          else agree.onlyOverride++;
        for (const n of def) if (!now.has(n)) agree.onlyBuiltIn++;
      }
    }
    const overridden = source !== 'built-in';
    const status: MapStatus =
      !elements && !(overridden && builtIn)
        ? 'not present'
        : overridden
          ? unsure
            ? 'unsure'
            : 'overridden'
          : 'default';
    types.push({
      type,
      status,
      source,
      screens,
      elements,
      ...(overridden ? { builtIn, agree } : {}),
    });
  }
  // Proposed new types: a class carried by 3 or more elements on a screen that no type covers.
  const seen = new Map<string, { screens: Set<Snapshot>; elements: number; sample: SNode; cls: string }>();
  for (const snap of snaps) {
    const byClass = new Map<string, SNode[]>();
    for (const n of snap.nodes) {
      if (covered.has(n) || !NOT_TYPES.has(n.role) || !n.el.textContent?.trim()) continue;
      for (const c of Array.from(n.el.classList)) {
        if (!classWords(c).length) continue;
        const l = byClass.get(c) ?? [];
        l.push(n);
        byClass.set(c, l);
      }
    }
    for (const [c, list] of byClass) {
      if (list.length < 3) continue;
      // Nested repeats (a class on a wrapper and its children) count once, at the outermost.
      const outer = list.filter((n) => !list.some((m) => m !== n && m.el.contains(n.el)));
      if (outer.length < 3) continue;
      const k = classWords(c).join(' ');
      const s = seen.get(k) ?? { screens: new Set(), elements: 0, sample: outer[0], cls: c };
      s.screens.add(snap);
      s.elements += outer.length;
      seen.set(k, s);
    }
  }
  const proposed = [...seen.entries()]
    .map(([k, s]) => ({
      name: k.charAt(0).toUpperCase() + k.slice(1),
      builtOn: nearest(s.sample),
      query: `css=.${s.cls}`,
      screens: s.screens.size,
      elements: s.elements,
    }))
    .sort((a, b) => b.elements - a.elements)
    .slice(0, 20);
  return { version: catalogVersion(), screens: snaps.length, types, proposed };
}

/** What changed between two maps of the same app (the upgrade check's rerun). */
export function mapChanges(before: CatalogMap, after: CatalogMap): string[] {
  const out: string[] = [];
  const old = new Map(before.types.map((t) => [t.type, t]));
  for (const t of after.types) {
    const o = old.get(t.type);
    if (!o) out.push(`${t.type}: new in the catalog (${t.status}, ${t.elements} elements)`);
    else if (o.status !== t.status || o.elements !== t.elements)
      out.push(`${t.type}: ${o.status}, ${o.elements} elements -> ${t.status}, ${t.elements} elements`);
    old.delete(t.type);
  }
  for (const o of old.values()) out.push(`${o.type}: no longer in the catalog`);
  return out;
}
