// Sources of the composite (composite rebuild C3; docs/design.md, "The rebuild"). Every input that
// says something about what is on screen is a named source: what it covers, how costly it is, and
// which other sources it is derived from. Agreement between a source and one derived from it is
// not independent evidence (Chromium's accessibility tree is computed from the DOM; OCR reads the
// pixels), so cross-checks ask `independent(a, b)` first.

export type CostClass = 'cheap' | 'medium' | 'heavy';
export type Surface = 'browser' | 'desktop';

export interface SourceInfo {
  name: string;
  surfaces: Surface[];
  cost: CostClass;
  /** Sources this one is computed from. */
  derivedFrom?: string[];
  /** One line for agents and the docs. */
  what: string;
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

export function sourceInfo(name: string): SourceInfo | undefined {
  return REGISTRY.get(name);
}

export function sources(): SourceInfo[] {
  return [...REGISTRY.values()];
}

/** Every source `name` is computed from, directly or not. */
export function ancestry(name: string, seen = new Set<string>()): Set<string> {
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
    surfaces: ['browser'],
    cost: 'cheap',
    what: 'the page walked in the page (structure, boxes, hit tests, colours)',
  },
  {
    name: 'devtools-closed',
    surfaces: ['browser'],
    cost: 'medium',
    what: 'closed shadow roots handed over by DevTools',
  },
  {
    name: 'canvas-text',
    surfaces: ['browser'],
    cost: 'cheap',
    what: 'text noted as the page draws it on a canvas',
  },
  {
    name: 'ax-browser',
    surfaces: ['browser'],
    cost: 'medium',
    derivedFrom: ['dom'],
    what: "Chromium's computed accessibility tree, per candidate",
  },
  {
    name: 'domsnapshot',
    surfaces: ['browser'],
    cost: 'cheap',
    derivedFrom: ['dom'],
    what: "DevTools' DOMSnapshot: structure, boxes and paint order in one call",
  },
  { name: 'uia', surfaces: ['desktop'], cost: 'medium', what: 'Windows UI Automation' },
  {
    name: 'uia-class',
    surfaces: ['desktop'],
    cost: 'cheap',
    derivedFrom: ['win32'],
    what: 'the window class and local type word, a second opinion on roles',
  },
  { name: 'win32', surfaces: ['desktop'], cost: 'cheap', what: 'Win32 window data (class names, styles)' },
  {
    name: 'msaa',
    surfaces: ['desktop'],
    cost: 'cheap',
    what: "MSAA (oleacc) roles of a control's window, a second opinion on roles",
  },
  { name: 'ax-mac', surfaces: ['desktop'], cost: 'medium', what: 'macOS Accessibility (AX)' },
  {
    name: 'cdp',
    surfaces: ['desktop'],
    cost: 'medium',
    derivedFrom: ['dom'],
    what: "an Electron or WebView2 app's own page, captured through its DevTools port and grafted in (C11)",
  },
  { name: 'atspi', surfaces: ['desktop'], cost: 'medium', what: 'Linux AT-SPI' },
  {
    name: 'pixels',
    surfaces: ['browser', 'desktop'],
    cost: 'medium',
    what: 'a picture of the page or window',
  },
  {
    name: 'ocr',
    surfaces: ['browser', 'desktop'],
    cost: 'heavy',
    derivedFrom: ['pixels'],
    what: 'text read from the picture',
  },
  {
    name: 'override',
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
