// Built-in profiles, called packs in this file's names: for one platform, the markup that is a type of
// element there, name prefixes, name attributes and a Main Area. One is switched on by markers the
// page shows (any two of them in one frame), and pinned on or off by the setting builtInProfiles. It
// adds to a type and takes nothing away: a Row on an AG Grid page is what is a Row anywhere, and a
// `.ag-row` too, whoever defined Row. So the words a step is read by never hang on the page it runs on.
// The markers are from public documentation and pickleball (Pega) and are still to be confirmed on
// real pages (attended).
import { CATALOG } from './catalog.ts';
import { type Category, categoryQuery, holdsValue } from './categories.ts';
import { FLUENT_SEVERITY_SHAPES } from './fluentshapes.ts';

/** One marker: a CSS selector to count, or a class, id or tag prefix to count. */
interface PackMarker {
  name: string;
  /**
   * A marker other sites use too (Dynamics' `data-id` is on every MUI grid row, `ms-` is all of
   * Fluent v8, `data-automation-id` is a common test-id habit): it never switches a profile on by
   * itself; a second, platform-only clue must be seen as well.
   */
  weak?: boolean;
  css?: string;
  classPrefix?: string;
  idPrefix?: string;
  tagPrefix?: string;
}

interface PlatformPack {
  label: string;
  markers: PackMarker[];
  /** How many different markers must be seen (default 2). */
  need?: number;
  /** Prefixes dropped from names in attributes (added to the names.prefixes setting). */
  prefixes?: string[];
  /** Attributes that hold names on this platform. */
  nameAttributes?: string[];
  /**
   * The markup that is an element of a type here: a CSS selector by the type's name. One with a role of
   * its own is what that role says (an empty filler with the class of a cell and no role to speak of).
   */
  marks?: Record<string, string>;
  /**
   * The markup that stands round an element of a type: with one in it the two are that one thing, and
   * by itself it is the element.
   */
  boxes?: Record<string, string>;
  /**
   * The same as definitions, for a profile that includes this one and for a project's copy of it: each
   * the shipped type with all its parts, finding the platform's markup too (made from `marks` and `boxes`).
   */
  types?: Record<string, Partial<Category>>;
  /**
   * Status icon shapes the platform ships: path data (whitespace removed) to the
   * severity it shows, so a message's icon tells its severity without a capture per app.
   */
  severityShapes?: Record<string, 'error' | 'warning' | 'info' | 'success'>;
  /**
   * The Main Area this platform ships: a query whose first shown match is every
   * step's default context while the profile is on (a frame means its inside).
   */
  mainArea?: string;
  /**
   * A locale profile: what differs from PlayBlocks' default in a country or a region, as settings
   * (date order, decimal mark, which currency a sign means). It has no markers: a profile includes
   * it (`includes: ['builtin:au']`), and its settings come in under the profile's own.
   */
  locale?: {
    dateOrder?: 'month-first' | 'day-first';
    decimalMark?: '.' | ',';
    currencySigns?: Record<string, string>;
  };
}

export const PACKS: Record<string, PlatformPack> = {
  pega: {
    label: 'Pega (UI-Kit, Cosmos)',
    mainArea: 'css=iframe[id^="PegaGadget"][id$="Ifr"]',
    markers: [
      { name: 'data-node-id', css: '[data-node-id]' },
      { name: 'node_name', css: '[node_name]' },
      { name: 'string_type=field', css: '[string_type="field"]' },
      { name: 'pz prefix', classPrefix: 'pz' },
      { name: 'py prefix', idPrefix: 'py' },
      { name: 'pi icon font', css: 'i.pi, span.pi' },
      { name: 'dataLabelForRead', css: '.dataLabelForRead, .dataValueRead' },
    ],
    prefixes: ['px', 'py', 'pz'],
    marks: {
      field: '.field-item.dataValueRead > span:last-child',
      section: '.layout[aria-label], [data-node-id] > .layout-body[aria-label]',
    },
    boxes: { field: '.dataValueRead', section: '.layout[aria-label]:has(> .layout-body[aria-label])' },
  },
  constellation: {
    label: 'Pega Constellation',
    markers: [
      { name: 'pega- tags', tagPrefix: 'pega-' },
      { name: 'psdk', css: '[class*="psdk" i]' },
    ],
  },
  salesforce: {
    label: 'Salesforce Lightning',
    markers: [
      { name: 'slds- classes', classPrefix: 'slds-' },
      { name: 'lightning- tags', tagPrefix: 'lightning-' },
      { name: 'force- tags', tagPrefix: 'force-' },
    ],
    prefixes: ['slds'],
    marks: { field: '.slds-form-element__static' },
    boxes: { field: 'lightning-output-field' },
  },
  'angular-material': {
    label: 'Angular Material',
    markers: [
      { name: 'mat- tags', tagPrefix: 'mat-' },
      { name: 'mat- classes', classPrefix: 'mat-' },
      { name: 'mdc- classes', classPrefix: 'mdc-' },
    ],
    prefixes: ['mat', 'mdc'],
    marks: {
      cell: 'mat-cell, .mat-mdc-cell',
      row: 'mat-row, .mat-mdc-row',
      'column header': 'mat-header-cell, .mat-mdc-header-cell',
      dropdown: 'mat-select',
    },
  },
  mui: {
    label: 'MUI (React Material)',
    markers: [
      { name: 'Mui classes', classPrefix: 'Mui' },
      { name: 'MuiDataGrid', css: '.MuiDataGrid-root' },
    ],
    need: 1,
    boxes: { table: '.MuiDataGrid-root' },
    marks: {
      row: '.MuiDataGrid-row',
      cell: '.MuiDataGrid-cell',
      'column header': '.MuiDataGrid-columnHeader',
      // A person sees a switch; to the browser it is a checkbox, and only later versions say its role.
      switch: '.MuiSwitch-input',
    },
  },
  ant: {
    label: 'Ant Design',
    markers: [
      { name: 'ant- classes', classPrefix: 'ant-' },
      { name: 'ant-table', css: '.ant-table, .ant-select, .ant-btn' },
    ],
    prefixes: ['ant'],
    boxes: { dropdown: '.ant-select' },
    // The options drawn; those with a role are a list of no size beside them, for a screen reader.
    marks: { option: '.ant-select-item-option' },
  },
  sap: {
    label: 'SAP UI5 / Fiori',
    markers: [
      { name: 'data-sap-ui', css: '[data-sap-ui]' },
      { name: 'sapM classes', classPrefix: 'sapM' },
      { name: 'sapUi classes', classPrefix: 'sapUi' },
    ],
    prefixes: ['sap', 'sapm', 'sapui'],
    // `sapMList` is the root of every list, and of a table's.
    boxes: { table: '.sapMList:has(> table), .sapUiTable' },
  },
  servicenow: {
    label: 'ServiceNow (Next Experience)',
    mainArea: 'css=iframe#gsft_main, iframe[name="gsft_main"]',
    markers: [
      { name: 'now- tags', tagPrefix: 'now-' },
      { name: 'sn- tags', tagPrefix: 'sn-' },
      { name: 'macroponent- tags', tagPrefix: 'macroponent-' },
    ],
    need: 1,
  },
  'oracle-jet': {
    label: 'Oracle JET',
    markers: [
      { name: 'oj- tags', tagPrefix: 'oj-' },
      { name: 'oj- classes', classPrefix: 'oj-' },
    ],
    prefixes: ['oj'],
    boxes: {
      table: 'oj-table',
      dropdown: 'oj-select-single, oj-combobox-one',
    },
  },
  dynamics: {
    label: 'Microsoft Dynamics 365 / Power Apps',
    mainArea: 'css=iframe[name="fullscreen-app-host"]',
    markers: [
      { name: 'data-id', css: '[data-id]', weak: true },
      { name: 'data-lp-id', css: '[data-lp-id]' },
      { name: 'ms- classes', classPrefix: 'ms-', weak: true },
    ],
    nameAttributes: ['data-id'],
  },
  workday: {
    label: 'Workday',
    markers: [
      { name: 'data-automation-id', css: '[data-automation-id]', weak: true },
      { name: 'data-uxi-widget-type', css: '[data-uxi-widget-type]' },
    ],
    need: 1,
    nameAttributes: ['data-automation-id'],
  },
  'ag-grid': {
    label: 'AG Grid',
    markers: [
      { name: 'ag- classes', classPrefix: 'ag-' },
      { name: 'ag-root', css: '.ag-root, .ag-root-wrapper' },
    ],
    prefixes: ['ag'],
    marks: {
      row: '.ag-row',
      cell: '.ag-cell',
      'column header': '.ag-header-cell',
    },
  },
  kendo: {
    label: 'Kendo UI',
    markers: [
      { name: 'k- classes', classPrefix: 'k-', weak: true },
      { name: 'k-grid', css: '.k-grid, .k-widget' },
    ],
    prefixes: ['k'],
    boxes: { table: '.k-grid' },
    marks: { 'column header': '.k-header' },
  },
  devextreme: {
    label: 'DevExpress',
    markers: [
      { name: 'dx- classes', classPrefix: 'dx-', weak: true },
      { name: 'dx-datagrid', css: '.dx-datagrid, .dx-widget' },
    ],
    prefixes: ['dx'],
    marks: {
      row: '.dx-data-row',
      'column header': '.dx-header-row > td',
    },
  },
  wordpress: {
    label: 'WordPress (wp-admin and the block editor)',
    mainArea: 'css=iframe[name="editor-canvas"]',
    markers: [
      { name: 'wp-admin', css: '.wp-admin, #wpadminbar, #adminmenu' },
      { name: 'wp- classes', classPrefix: 'wp-', weak: true },
      { name: 'components- classes', classPrefix: 'components-' },
      { name: 'data-wp-component', css: '[data-wp-component], [data-wp-c16t], iframe[name="editor-canvas"]' },
      { name: 'dashicons', classPrefix: 'dashicons-' },
    ],
    prefixes: ['wp', 'components'],
  },
  fluent: {
    label: 'Fluent UI v9',
    markers: [
      { name: 'fui- classes', classPrefix: 'fui-' },
      { name: 'data-fui-icon', css: '[data-fui-icon]' },
      { name: 'data-tabster', css: '[data-tabster]', weak: true },
    ],
    prefixes: ['fui'],
    severityShapes: FLUENT_SEVERITY_SHAPES,
  },
  extjs: {
    label: 'Ext JS (classic)',
    markers: [
      { name: 'x-viewport', css: '.x-viewport, .x-body' },
      { name: 'x-panel or x-grid', css: '.x-panel, .x-grid, .x-form-item' },
      { name: 'data-componentid', css: '[data-componentid], [data-ref]' },
    ],
    prefixes: ['x'],
  },
  polaris: {
    label: 'Shopify Polaris',
    markers: [
      { name: 'Polaris- classes', classPrefix: 'Polaris-' },
      { name: 's- tags', tagPrefix: 's-', weak: true },
    ],
    need: 1,
    prefixes: ['polaris'],
  },
  drupal: {
    label: 'Drupal',
    markers: [
      { name: 'data-drupal-selector', css: '[data-drupal-selector]' },
      {
        name: 'data-drupal-messages',
        css: '[data-drupal-messages], .messages--error, .messages--warning, .messages--status',
      },
    ],
  },
  bootstrap: {
    label: 'Bootstrap',
    markers: [
      { name: 'btn', css: '.btn' },
      { name: 'navbar', css: '.navbar' },
      { name: 'form-control', css: '.form-control, .form-select' },
      { name: 'alert-*', css: '.alert-danger, .alert-warning, .alert-info, .alert-success' },
    ],
  },
  // ---- Locale profiles: settings only, included by a profile, never switched on by a page ----
  us: {
    label: 'United States',
    markers: [],
    locale: { dateOrder: 'month-first', decimalMark: '.', currencySigns: { $: 'USD' } },
  },
  ca: {
    // Canada writes dates both ways round: an ambiguous one stays unread.
    label: 'Canada',
    markers: [],
    locale: { decimalMark: '.', currencySigns: { $: 'CAD' } },
  },
  uk: {
    label: 'United Kingdom',
    markers: [],
    locale: { dateOrder: 'day-first', decimalMark: '.', currencySigns: { '£': 'GBP' } },
  },
  au: {
    label: 'Australia',
    markers: [],
    locale: { dateOrder: 'day-first', decimalMark: '.', currencySigns: { $: 'AUD' } },
  },
  eu: {
    label: 'Euro zone',
    markers: [],
    locale: { dateOrder: 'day-first', decimalMark: ',', currencySigns: { '€': 'EUR' } },
  },
};

/** A platform's markup for a type, as it counts: an element with a role of its own is what that says. */
export const markup = (css: string): string => `:is(${css}):not([role])`;

/** The shipped type with a platform's markup joined to what it finds: what is one, and what stands round one. */
function withMarkup(type: string, one?: string, round?: string): Partial<Category> {
  const css = [one, round].filter((x) => x !== undefined).join(', ');
  const { roles: _roles, css: _css, ...parts } = CATALOG[type];
  return {
    ...parts,
    query: `(${categoryQuery(CATALOG[type])}) OR (css=${markup(css)})`,
    ...(round ? { round: markup(round) } : {}),
    // What its roles say of it, which a query does not.
    ...(holdsValue(CATALOG[type]) ? { value: parts.value ?? 'field' } : {}),
  };
}
for (const p of Object.values(PACKS)) {
  const types = new Set([...Object.keys(p.marks ?? {}), ...Object.keys(p.boxes ?? {})]);
  if (types.size)
    p.types = Object.fromEntries([...types].map((t) => [t, withMarkup(t, p.marks?.[t], p.boxes?.[t])]));
}

/** How often each marker of each built-in profile stands somewhere, by the profile and the marker. */
export type MarkerCounts = Record<string, Record<string, number>>;

/** What one frame's markup is made of: how often each tag, each class and each id stands in it. */
interface MadeOf {
  /** The element that holds the frame; undefined for the page itself. */
  frame?: Element;
  tags: Map<string, number>;
  classes: Map<string, number>;
  ids: Map<string, number>;
}

const more = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

/** The classes, ids and attributes each choice of a selector names: without them all it matches nothing. */
const namesIn = (css: string): string[][] =>
  css.split(',').map((one) => [...one.matchAll(/[.#[]([\w-]+)/g)].map((m) => m[1]));

/**
 * The markers of every built-in profile in a page's frame, counted in each of its frames apart, the page
 * itself first. The markup holds what stands in a shadow root and in a frame of another site like the rest.
 */
export function countMarkers(doc: Document): { frame?: Element; counts: MarkerCounts }[] {
  const frames: MadeOf[] = [];
  const holding = new Map<Element | undefined, MadeOf>();
  const made = (frame?: Element): MadeOf => {
    const m: MadeOf = { frame, tags: new Map(), classes: new Map(), ids: new Map() };
    frames.push(m);
    holding.set(frame, m);
    return m;
  };
  /** Every class, id and attribute there is. */
  const names = new Set<string>();
  const walk = (el: Element, at: MadeOf): void => {
    const tag = el.localName.toLowerCase();
    more(at.tags, tag);
    for (const a of el.attributes) names.add(a.name);
    const id = el.getAttribute('id');
    if (id) more(at.ids, id);
    for (const c of el.getAttribute('class')?.split(/\s+/) ?? []) if (c) more(at.classes, c);
    const inside = (tag === 'iframe' || tag === 'frame') && el.firstElementChild ? made(el) : at;
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) walk(c, inside);
  };
  walk(doc.documentElement, made());
  for (const m of frames) for (const k of [...m.classes.keys(), ...m.ids.keys()]) names.add(k);
  const starting = (m: Map<string, number>, is: (k: string) => boolean): number => {
    let n = 0;
    for (const [k, times] of m) if (is(k)) n += times;
    return n;
  };
  const out = frames.map((m) => ({ ...(m.frame ? { frame: m.frame } : {}), counts: {} as MarkerCounts }));
  const seen = (m: MadeOf, pack: string, marker: string, n: number) => {
    if (!n) return;
    const { counts } = out[frames.indexOf(m)];
    counts[pack] ??= {};
    counts[pack][marker] = (counts[pack][marker] ?? 0) + n;
  };
  for (const [pack, p] of Object.entries(PACKS))
    for (const { name, css, tagPrefix, classPrefix, idPrefix } of p.markers) {
      if (css) {
        if (!namesIn(css).some((all) => all.every((x) => names.has(x)))) continue;
        for (const el of doc.querySelectorAll(css))
          seen(holding.get(el.parentElement?.closest('iframe, frame') ?? undefined)!, pack, name, 1);
        continue;
      }
      for (const m of frames)
        seen(
          m,
          pack,
          name,
          tagPrefix
            ? starting(m.tags, (t) => t.startsWith(tagPrefix))
            : classPrefix
              ? starting(m.classes, (c) => c.startsWith(classPrefix) && c.length > classPrefix.length)
              : starting(m.ids, (i) => i.startsWith(idPrefix!) && /[A-Z]/.test(i.charAt(idPrefix!.length))),
        );
    }
  return out;
}

/** The packs a marker count switches on, with the pins from the setting (on, off, auto). */
export function packsOn(counts: MarkerCounts, pins: Record<string, 'auto' | 'on' | 'off'> = {}): string[] {
  return Object.keys(PACKS).filter((k) => {
    const pin = pins[k] ?? 'auto';
    // A locale profile is included by a profile, never switched on by a page.
    if (PACKS[k].locale) return false;
    if (pin !== 'auto') return pin === 'on';
    const seen = Object.keys(counts[k] ?? {});
    // A weak marker needs a second clue that is the platform's own.
    const strong = seen.filter((n) => !PACKS[k].markers.find((m) => m.name === n)?.weak);
    if (!strong.length) return false;
    return seen.length >= Math.max(PACKS[k].need ?? 2, seen.length > strong.length ? 2 : 1);
  });
}

/** Every built-in profile's status icon shapes, for the severity rule. */
export const SEVERITY_SHAPES: Record<string, 'error' | 'warning' | 'info' | 'success'> = Object.assign(
  {},
  ...Object.values(PACKS).map((p) => p.severityShapes ?? {}),
);
