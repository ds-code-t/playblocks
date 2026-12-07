// Platform packs (batch 5, G112; Dan, voice, 2026-12-07 01:00 to 02:00, locked; research
// `docs/research/icon-libraries-and-platforms.md`). A pack is an ordinary set of type definitions,
// name prefixes, name attributes and icon names for one platform, built on the catalog by
// reference. It is switched on by markers the page shows (any two of its markers, counted once per
// page), logged, and pinnable on or off on the master block (setting platformPacks). A pack is a
// shipped profile (item 10): a project's own definitions win over it, and it wins over the
// built-ins. The markers are from public documentation and pickleball (Pega) and are still to be
// confirmed on real pages (attended).
import type { Category } from './categories.ts';

/** One marker: a CSS selector to count, or a class, id or tag prefix to count. */
export interface PackMarker {
  name: string;
  css?: string;
  classPrefix?: string;
  idPrefix?: string;
  tagPrefix?: string;
}

export interface PlatformPack {
  label: string;
  markers: PackMarker[];
  /** How many different markers must be seen (default 2). */
  need?: number;
  /** Prefixes dropped from names in attributes (added to the names.prefixes setting). */
  prefixes?: string[];
  /** Attributes that hold names on this platform. */
  nameAttributes?: string[];
  /** Type definitions, each built on the catalog by reference. */
  types?: Record<string, Partial<Category>>;
}

/** A pack type: the built-in reference plus the platform's own variant. */
const plus = (usual: string, css: string, extra: Partial<Category> = {}): Partial<Category> => ({
  variants: [{ usual }, { query: `css=${css}` }],
  ...extra,
});

export const PACKS: Record<string, PlatformPack> = {
  pega: {
    label: 'Pega (UI-Kit, Cosmos)',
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
    types: {
      field: plus('field', '.dataValueRead, .field-item.dataValueRead > span:last-child'),
      section: plus('section', '.layout[aria-label], [data-node-id] > .layout-body[aria-label]'),
    },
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
    types: {
      field: plus('field', 'lightning-output-field, .slds-form-element__static'),
      'error banner': plus('error banner', '.slds-notify_alert.slds-theme_error, .slds-alert_error'),
    },
  },
  'angular-material': {
    label: 'Angular Material',
    markers: [
      { name: 'mat- tags', tagPrefix: 'mat-' },
      { name: 'mat- classes', classPrefix: 'mat-' },
      { name: 'mdc- classes', classPrefix: 'mdc-' },
    ],
    prefixes: ['mat', 'mdc'],
    types: {
      cell: plus('cell', 'mat-cell, .mat-mdc-cell'),
      row: plus('row', 'mat-row, .mat-mdc-row'),
      'column header': plus('column header', 'mat-header-cell, .mat-mdc-header-cell'),
      dropdown: plus('dropdown', 'mat-select'),
    },
  },
  mui: {
    label: 'MUI (React Material)',
    markers: [
      { name: 'Mui classes', classPrefix: 'Mui' },
      { name: 'MuiDataGrid', css: '.MuiDataGrid-root' },
    ],
    need: 1,
    types: {
      table: plus('table', '.MuiDataGrid-root'),
      row: plus('row', '.MuiDataGrid-row'),
      cell: plus('cell', '.MuiDataGrid-cell'),
      'column header': plus('column header', '.MuiDataGrid-columnHeader'),
    },
  },
  ant: {
    label: 'Ant Design',
    markers: [
      { name: 'ant- classes', classPrefix: 'ant-' },
      { name: 'ant-table', css: '.ant-table, .ant-select, .ant-btn' },
    ],
    prefixes: ['ant'],
    types: { dropdown: plus('dropdown', '.ant-select') },
  },
  sap: {
    label: 'SAP UI5 / Fiori',
    markers: [
      { name: 'data-sap-ui', css: '[data-sap-ui]' },
      { name: 'sapM classes', classPrefix: 'sapM' },
      { name: 'sapUi classes', classPrefix: 'sapUi' },
    ],
    prefixes: ['sap', 'sapm', 'sapui'],
    types: { table: plus('table', '.sapMList, .sapUiTable') },
  },
  servicenow: {
    label: 'ServiceNow (Next Experience)',
    markers: [
      { name: 'now- tags', tagPrefix: 'now-' },
      { name: 'sn- tags', tagPrefix: 'sn-' },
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
    types: {
      table: plus('table', 'oj-table'),
      dropdown: plus('dropdown', 'oj-select-single, oj-combobox-one'),
    },
  },
  dynamics: {
    label: 'Microsoft Dynamics 365 / Power Apps',
    markers: [
      { name: 'data-id', css: '[data-id]' },
      { name: 'data-lp-id', css: '[data-lp-id]' },
      { name: 'ms- classes', classPrefix: 'ms-' },
    ],
    nameAttributes: ['data-id'],
  },
  workday: {
    label: 'Workday',
    markers: [
      { name: 'data-automation-id', css: '[data-automation-id]' },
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
    types: {
      row: plus('row', '.ag-row'),
      cell: plus('cell', '.ag-cell'),
      'column header': plus('column header', '.ag-header-cell'),
      'header filter': plus('header filter', '.ag-floating-filter input, .ag-header-cell-menu-button'),
      pagination: plus('pagination', '.ag-paging-panel'),
    },
  },
  kendo: {
    label: 'Kendo UI',
    markers: [
      { name: 'k- classes', classPrefix: 'k-' },
      { name: 'k-grid', css: '.k-grid, .k-widget' },
    ],
    prefixes: ['k'],
    types: { table: plus('table', '.k-grid'), 'column header': plus('column header', '.k-header') },
  },
  devextreme: {
    label: 'DevExpress',
    markers: [
      { name: 'dx- classes', classPrefix: 'dx-' },
      { name: 'dx-datagrid', css: '.dx-datagrid, .dx-widget' },
    ],
    prefixes: ['dx'],
    types: {
      row: plus('row', '.dx-data-row'),
      'column header': plus('column header', '.dx-header-row > td'),
    },
  },
  bootstrap: {
    label: 'Bootstrap',
    markers: [
      { name: 'btn', css: '.btn' },
      { name: 'navbar', css: '.navbar' },
      { name: 'form-control', css: '.form-control, .form-select' },
      { name: 'alert-*', css: '.alert-danger, .alert-warning, .alert-info, .alert-success' },
    ],
    types: {
      'error banner': plus('error banner', '.alert-danger'),
      'warning banner': plus('warning banner', '.alert-warning'),
      'info banner': plus('info banner', '.alert-info'),
      'success banner': plus('success banner', '.alert-success'),
    },
  },
};

/**
 * The in-page marker count (sent to the page as text): for each pack, each marker's count. Class,
 * id and tag prefixes are counted over the elements once.
 */
export function countMarkers(
  doc: Document,
  packs: Record<string, { markers: PackMarker[] }>,
): Record<string, Record<string, number>> {
  const all = [...doc.querySelectorAll('*')].slice(0, 50000);
  const out: Record<string, Record<string, number>> = {};
  for (const [name, p] of Object.entries(packs)) {
    const seen: Record<string, number> = {};
    for (const m of p.markers) {
      let n = 0;
      if (m.css) {
        try {
          n = doc.querySelectorAll(m.css).length;
        } catch {
          n = 0;
        }
      } else if (m.tagPrefix) {
        const t = m.tagPrefix.toUpperCase();
        n = all.filter((e) => e.tagName.startsWith(t)).length;
      } else if (m.classPrefix) {
        const c = m.classPrefix;
        n = all.filter((e) => {
          const cl = e.getAttribute('class');
          return !!cl && cl.split(/\s+/).some((x) => x.startsWith(c) && x.length > c.length);
        }).length;
      } else if (m.idPrefix) {
        const c = m.idPrefix;
        n = all.filter((e) => {
          const id = e.getAttribute('id');
          return !!id && id.startsWith(c) && /[A-Z]/.test(id.charAt(c.length));
        }).length;
      }
      if (n) seen[m.name] = n;
    }
    out[name] = seen;
  }
  return out;
}

/** The packs a marker count switches on, with the pins from the setting (on, off, auto). */
export function packsOn(
  counts: Record<string, Record<string, number>>,
  pins: Record<string, 'auto' | 'on' | 'off'> = {},
): string[] {
  return Object.keys(PACKS).filter((k) => {
    const pin = pins[k] ?? 'auto';
    if (pin !== 'auto') return pin === 'on';
    return Object.keys(counts[k] ?? {}).length >= (PACKS[k].need ?? 2);
  });
}
