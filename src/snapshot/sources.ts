// Sources of the composite. Every input that
// says something about what is on screen is a named source: what it covers, how costly it is, and
// which other sources it is derived from. Agreement between a source and one derived from it is
// not independent evidence (Chromium's accessibility tree is computed from the DOM; OCR reads the
// pixels), so cross-checks ask `independent(a, b)` first.

type CostClass = 'cheap' | 'medium' | 'heavy';
type Surface = 'browser' | 'desktop';

/**
 * What a source can tell (the source contract): structure and meaning, geometry, the facts
 * visibility is worked out from, and pixels. A new input, even one nobody has thought of yet,
 * plugs in by declaring these; queries, views and levels never ask for a source by name.
 */
export type Fact =
  | 'structure'
  | 'role'
  | 'name'
  | 'text'
  | 'value'
  | 'states'
  | 'box'
  | 'style'
  | 'hit'
  | 'paint-order'
  | 'colors'
  | 'pixels'
  | 'listeners'
  | 'closed-shadow'
  /** Whether the page is as it was at an earlier moment. */
  | 'changed'
  /** What was on show between two moments: what appeared, changed or went away. */
  | 'past'
  /** The person's own input, as it happens. */
  | 'input';

/** How far a source reaches into the app (principle 19): from outside, an isolated script, the page's own world. */
type Tier = 'out' | 'iso' | 'page' | 'any';
const TIERS: Tier[] = ['out', 'iso', 'page', 'any'];

interface SourceInfo {
  name: string;
  surfaces: Surface[];
  cost: CostClass;
  /** Sources this one is computed from. */
  derivedFrom?: string[];
  /** One line for agents and the docs. */
  what: string;
  /** What it can tell. */
  facts?: Fact[];
  /** The least intrusive tier it runs at. */
  tier?: Tier;
  /** Where it exists: browser engines (chromium, firefox, webkit) or platforms (win32, darwin, linux). */
  only?: string[];
  /** Written by people, not read from the app (overrides): never picked to learn something. */
  authored?: boolean;
}

/** Where a capture runs, for choosing sources. */
export interface Place {
  surface: Surface;
  /** The browser engine or the OS platform. */
  engine?: string;
  /** The highest tier allowed (default: any). */
  tier?: Tier;
}

/**
 * The sources that can tell `facts` here, cheapest first, within the tier. Facts no allowed
 * source can tell come back as `missing`: an honest "can't tell yet", never a guess.
 */
export function pickSources(facts: Fact[], place: Place): { use: SourceInfo[]; missing: Fact[] } {
  const max = TIERS.indexOf(place.tier ?? 'any');
  const rank = { cheap: 0, medium: 1, heavy: 2 };
  const ok = sources()
    .filter((s) => s.facts?.length && !s.authored && s.surfaces.includes(place.surface))
    .filter((s) => !s.only || !place.engine || s.only.includes(place.engine))
    .filter((s) => TIERS.indexOf(s.tier ?? 'any') <= max)
    .sort((a, b) => rank[a.cost] - rank[b.cost]);
  const use: SourceInfo[] = [];
  const missing: Fact[] = [];
  for (const f of facts) {
    const s = ok.find((x) => x.facts!.includes(f));
    if (!s) missing.push(f);
    else if (!use.includes(s)) use.push(s);
  }
  return { use, missing };
}

/** What one source did in one capture: time, nodes, and whether (and why) it stopped short. */
export interface SourceReport {
  name: string;
  ms: number;
  nodes: number;
  /** Why the source is incomplete: a node budget, a deadline, values cut at a length. */
  cut?: 'maxNodes' | 'timeout' | 'value';
  /** The budget or length that cut it. */
  limit?: number;
  note?: string;
}

const REGISTRY = new Map<string, SourceInfo>();

export function registerSource(info: SourceInfo): void {
  REGISTRY.set(info.name, info);
}

export function sources(): SourceInfo[] {
  return [...REGISTRY.values()];
}

/** Every source `name` is computed from, directly or not. */
function ancestry(name: string, seen = new Set<string>()): Set<string> {
  for (const d of REGISTRY.get(name)?.derivedFrom ?? [])
    if (!seen.has(d)) {
      seen.add(d);
      ancestry(d, seen);
    }
  return seen;
}

/** Two sources are independent when neither is derived from the other and they share no root. */
export function independent(a: string, b: string): boolean {
  if (a === b) return false;
  const ra = ancestry(a).add(a);
  const rb = ancestry(b).add(b);
  for (const x of ra) if (rb.has(x)) return false;
  return true;
}

for (const s of [
  {
    name: 'dom',
    facts: ['structure', 'role', 'name', 'text', 'value', 'states', 'box', 'style', 'hit', 'colors'],
    tier: 'page',
    surfaces: ['browser'],
    cost: 'cheap',
    what: 'the page walked in the page (structure, boxes, hit tests, colours)',
  },
  {
    name: 'devtools-closed',
    facts: ['closed-shadow', 'structure'],
    tier: 'out',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'medium',
    what: 'closed shadow roots handed over by DevTools',
  },
  {
    name: 'canvas-text',
    facts: ['text', 'box'],
    tier: 'page',
    surfaces: ['browser'],
    cost: 'cheap',
    what: 'text noted as the page draws it on a canvas',
  },
  {
    name: 'ax-browser',
    facts: ['role', 'name', 'states', 'value'],
    tier: 'out',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'medium',
    derivedFrom: ['dom'],
    what: "Chromium's computed accessibility tree, per candidate",
  },
  {
    name: 'ax-cdp',
    facts: ['role', 'name', 'states', 'value'],
    tier: 'out',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'heavy',
    derivedFrom: ['dom'],
    what: "Chromium's full accessibility tree (Accessibility.getFullAXTree), fetched only when asked",
  },
  {
    name: 'domsnapshot',
    facts: ['structure', 'text', 'value', 'box', 'style', 'paint-order', 'listeners'],
    tier: 'out',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'cheap',
    derivedFrom: ['dom'],
    what: "DevTools' DOMSnapshot: structure, boxes and paint order in one call",
  },
  {
    name: 'chrome-counters',
    facts: ['changed'],
    tier: 'out',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'cheap',
    what: "the change feed from outside: Chrome's layout and style counters, the scroll, the window size and the address, about 1 ms a read",
  },
  {
    name: 'feed-observer',
    facts: ['changed', 'past', 'input'],
    tier: 'iso',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'cheap',
    what: "the change feed's one observer, an isolated script: what was on show between two moments, the person's trusted input, and every change of the document counted",
  },
  {
    name: 'feed-observer-in-page',
    facts: ['past', 'input'],
    tier: 'page',
    only: ['firefox', 'webkit'],
    surfaces: ['browser'],
    cost: 'cheap',
    what: "the change feed's observer run in the page, where a browser has no DevTools to keep it apart",
  },
  {
    name: 'uia',
    surfaces: ['desktop'],
    cost: 'medium',
    what: 'Windows UI Automation',
    facts: ['structure', 'role', 'name', 'value', 'states', 'box'],
    tier: 'out',
    only: ['win32'],
  },
  {
    name: 'uia-class',
    facts: ['role'],
    tier: 'out',
    only: ['win32'],
    surfaces: ['desktop'],
    cost: 'cheap',
    derivedFrom: ['win32'],
    what: 'the window class and local type word, a second opinion on roles',
  },
  {
    name: 'win32',
    surfaces: ['desktop'],
    cost: 'cheap',
    what: 'Win32 window data (class names, styles)',
    tier: 'out',
    only: ['win32'],
  },
  {
    name: 'msaa',
    facts: ['role'],
    tier: 'out',
    only: ['win32'],
    surfaces: ['desktop'],
    cost: 'cheap',
    what: "MSAA (oleacc) roles of a control's window, a second opinion on roles",
  },
  {
    name: 'ax-mac',
    surfaces: ['desktop'],
    cost: 'medium',
    what: 'macOS Accessibility (AX)',
    facts: ['structure', 'role', 'name', 'value', 'states', 'box'],
    tier: 'out',
    only: ['darwin'],
  },
  {
    name: 'cdp',
    facts: ['structure', 'role', 'name', 'text', 'value', 'states', 'box', 'style', 'hit', 'colors'],
    tier: 'page',
    // Only inside an Electron or WebView2 app PlayBlocks launched with a DevTools port.
    only: ['embedded-web'],
    surfaces: ['desktop'],
    cost: 'medium',
    derivedFrom: ['dom'],
    what: "an Electron or WebView2 app's own page, captured through its DevTools port and grafted in (C11)",
  },
  {
    name: 'atspi',
    surfaces: ['desktop'],
    cost: 'medium',
    what: 'Linux AT-SPI',
    facts: ['structure', 'role', 'name', 'value', 'states', 'box'],
    tier: 'out',
    only: ['linux'],
  },
  {
    name: 'pixels',
    facts: ['pixels'],
    tier: 'out',
    surfaces: ['browser', 'desktop'],
    cost: 'medium',
    what: 'a picture of the page or window',
  },
  {
    name: 'ocr',
    facts: ['text', 'box'],
    tier: 'out',
    surfaces: ['browser', 'desktop'],
    cost: 'heavy',
    derivedFrom: ['pixels'],
    what: 'text read from the picture',
  },
  {
    name: 'override',
    facts: ['role', 'name', 'value', 'box'],
    tier: 'out',
    authored: true,
    surfaces: ['browser', 'desktop'],
    cost: 'cheap',
    what: "a test author's fix for a bad tree (data files next to the selectors)",
  },
] as SourceInfo[])
  registerSource(s);

/** The source that built a snapshot's tree, by its kind, when the snapshot does not say. */
export function baseSource(kind: 'browser' | 'desktop', reports?: SourceReport[]): string {
  return reports?.[0]?.name ?? (kind === 'browser' ? 'dom' : 'uia');
}
