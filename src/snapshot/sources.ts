// Sources of the composite. Every input that
// says something about what is on screen is a named source: what it covers, how costly it is, and
// which other sources it is derived from. Agreement between a source and one derived from it is
// not independent evidence (Chromium's accessibility tree is computed from the DOM; OCR reads the
// pixels), so cross-checks ask `independent(a, b)` first.

import { LEVELS, type Level, reaches } from '../registry/index.ts';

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
  /** The level it needs (how far it reaches into the app). */
  level: Level;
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
  /** The level in force there (default: anything). */
  level?: Level;
}

/**
 * The sources that can tell `facts` here, cheapest first, within the level in force. Facts no allowed
 * source can tell come back as `missing`: an honest "can't tell yet", never a guess.
 */
export function pickSources(facts: Fact[], place: Place): { use: SourceInfo[]; missing: Fact[] } {
  const inForce = place.level ?? 'anything';
  const rank = { cheap: 0, medium: 1, heavy: 2 };
  const ok = sources()
    .filter((s) => s.facts?.length && !s.authored && s.surfaces.includes(place.surface))
    .filter((s) => !s.only || !place.engine || s.only.includes(place.engine))
    .filter((s) => reaches(inForce, s.level))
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

/** The one way a source is made: its level is required, and a source without one is refused. */
export function registerSource(info: SourceInfo): void {
  if (!LEVELS.includes(info.level)) throw new Error(`source ${info.name} has no level`);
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
    level: 'page',
    surfaces: ['browser'],
    cost: 'cheap',
    what: 'the page walked in the page (structure, boxes, hit tests, colours)',
  },
  {
    name: 'devtools-closed',
    facts: ['closed-shadow', 'structure'],
    level: 'outside',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'medium',
    what: 'closed shadow roots handed over by DevTools',
  },
  {
    name: 'canvas-text',
    facts: ['text', 'box'],
    level: 'page',
    surfaces: ['browser'],
    cost: 'cheap',
    what: 'text noted as the page draws it on a canvas',
  },
  {
    name: 'ax-browser',
    facts: ['role', 'name', 'states', 'value'],
    level: 'outside',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'medium',
    derivedFrom: ['dom'],
    what: "Chromium's computed accessibility tree, per candidate",
  },
  {
    name: 'ax-cdp',
    facts: ['role', 'name', 'states', 'value'],
    level: 'outside',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'heavy',
    derivedFrom: ['dom'],
    what: "Chromium's full accessibility tree (Accessibility.getFullAXTree), fetched only when asked",
  },
  {
    name: 'domsnapshot',
    facts: ['structure', 'text', 'value', 'box', 'style', 'paint-order', 'listeners'],
    level: 'outside',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'cheap',
    derivedFrom: ['dom'],
    what: "DevTools' DOMSnapshot: structure, boxes and paint order in one call",
  },
  {
    name: 'chrome-counters',
    facts: ['changed'],
    level: 'outside',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'cheap',
    what: "the change feed from outside: Chrome's layout and style counters, the scroll, the window size and the address, about 1 ms a read",
  },
  {
    name: 'feed-observer',
    facts: ['changed', 'past', 'input'],
    level: 'isolated',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'cheap',
    what: "the change feed's one observer, an isolated script: what was on show between two moments, the person's trusted input, and every change of the document counted",
  },
  {
    name: 'feed-observer-in-page',
    facts: ['past', 'input'],
    level: 'page',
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
    level: 'outside',
    only: ['win32'],
  },
  {
    name: 'uia-class',
    facts: ['role'],
    level: 'outside',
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
    level: 'outside',
    only: ['win32'],
  },
  {
    name: 'msaa',
    facts: ['role'],
    level: 'outside',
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
    level: 'outside',
    only: ['darwin'],
  },
  {
    name: 'cdp',
    facts: ['structure', 'role', 'name', 'text', 'value', 'states', 'box', 'style', 'hit', 'colors'],
    level: 'page',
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
    level: 'outside',
    only: ['linux'],
  },
  {
    name: 'pixels',
    facts: ['pixels'],
    level: 'outside',
    surfaces: ['browser', 'desktop'],
    cost: 'medium',
    what: 'a picture of the page or window',
  },
  {
    name: 'ocr',
    facts: ['text', 'box'],
    level: 'outside',
    surfaces: ['browser', 'desktop'],
    cost: 'heavy',
    derivedFrom: ['pixels'],
    what: 'text read from the picture',
  },
  {
    name: 'override',
    facts: ['role', 'name', 'value', 'box'],
    level: 'outside',
    authored: true,
    surfaces: ['browser', 'desktop'],
    cost: 'cheap',
    what: "a test author's fix for a bad tree (data files next to the selectors)",
  },
  // Parts of the capture that tell no fact of their own here, each with the level it needs.
  {
    name: 'page-picture',
    level: 'page',
    surfaces: ['browser'],
    cost: 'heavy',
    what: 'a picture of the whole page beyond the window, taken by Playwright: the page sees a resize event',
  },
  {
    name: 'live-picture',
    level: 'outside',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'cheap',
    what: "DevTools' screencast: a picture sent when the screen changes",
  },
  {
    name: 'complete-copy',
    level: 'outside',
    only: ['chromium'],
    surfaces: ['browser'],
    cost: 'heavy',
    what: 'the complete offline copy of the page, every frame and shadow root, built from outside',
  },
  {
    name: 'frozen-page',
    level: 'page',
    surfaces: ['browser'],
    cost: 'heavy',
    what: 'the page frozen for picture mode, taken in the page',
  },
  {
    name: 'locators',
    level: 'isolated',
    surfaces: ['browser'],
    cost: 'cheap',
    what: "Playwright's locators and PlayBlocks' selector engine, in Playwright's own isolated world",
  },
  {
    name: 'step-reads',
    level: 'page',
    surfaces: ['browser'],
    cost: 'cheap',
    what: "a step's own reads of the page (labels, names, sections, keys), in the page's own world",
  },
] satisfies SourceInfo[])
  registerSource(s);

/** The level a source needs (how far it reaches into the app). */
export function sourceLevel(name: string): Level {
  const s = REGISTRY.get(name);
  if (!s) throw new Error(`no source ${name}`);
  return s.level;
}

/** The source that built a snapshot's tree, by its kind, when the snapshot does not say. */
export function baseSource(kind: 'browser' | 'desktop', reports?: SourceReport[]): string {
  return reports?.[0]?.name ?? (kind === 'browser' ? 'dom' : 'uia');
}
