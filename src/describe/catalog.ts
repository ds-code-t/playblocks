// The default element-type catalog (batch 5, G108; Dan, voice, 2026-12-07 02:00, locked; research
// `docs/research/element-type-catalog.md`). Shipped whole; a project overrides, removes or resets any
// type. Each type is data: what it is (roles, a CSS selector or a query), its other names and its
// declared plural, its name routes in order (how quoted words reach it, words first: see
// `ROUTES` in categories.ts), and its settings (states, hidden-name rule, mouse path, where it
// looks). Severity (Error, Warning, Info, Success) follows one rule, strongest clue first, with
// colour as backing evidence only (`severity=` operand).
import type { Category, Route } from './categories.ts';

/** How a control is named by words near it: its own text, a linked label, a shared box, a flat run. */
const CONTROL: Route[] = ['on it', 'linked', 'shared box', 'flat run'];
/** Named by its own words only. */
const OWN: Route[] = ['on it'];
/** Containers: named from elsewhere (a tab, a heading just before or at the top, aria links). */
const LINKED_NAME: Route[] = ['linked name'];
/** Buttons a person names by their look: glyph, icon name, attributes, then the picture. */
const LOOK: Route[] = ['glyph', 'icon name', 'attributes', 'picture'];

const lookButton = (look: string, aliases: string[], extra: Partial<Category> = {}): Category => ({
  roles: ['button', 'link', 'menuitem', 'tab'],
  look,
  aliases,
  hiddenNames: true,
  routes: ['on it', ...LOOK],
  ...extra,
});

const MESSAGE =
  'role=alert OR role=status OR css=[class*="alert" i],[class*="banner" i],[class*="notification" i],[class*="message-bar" i],[class*="messagebar" i],[class*="callout" i],[class*="notice" i]';
const ICONISH =
  'role=img OR css=svg,i[class],span[class*="icon" i],span[class*="material" i],[class*="icon" i]:empty,img[src$=".svg" i]';

export const CATALOG: Record<string, Category> = {
  // ---- 1. Actions ----
  button: { roles: ['button'], routes: OWN },
  'icon button': {
    roles: ['button'],
    wordless: true,
    hiddenNames: true,
    routes: ['on it', 'attributes', 'icon name'],
  },
  'submit button': {
    roles: [],
    css: 'button[type="submit"], input[type="submit"], form button:not([type])',
    routes: OWN,
  },
  link: { roles: ['link'], routes: OWN },
  'menu item': {
    roles: ['menuitem', 'menuitemcheckbox', 'menuitemradio'],
    aliases: ['menuitem'],
    mousePath: 'horizontal',
    routes: OWN,
  },
  tab: { roles: ['tab'], routes: OWN },
  // A close relative (2026-12-04; CS 36 at 01:30): found as a Checkbox is (the built-in reference),
  // or as a switch or a pressed button.
  toggle: {
    defaultValue: 'checked',
    roles: [],
    variants: [{ usual: 'checkbox' }, { query: 'role=switch OR css=[aria-pressed]' }],
    routes: CONTROL,
  },
  switch: { roles: ['switch'], routes: CONTROL, defaultValue: 'checked' },
  expander: {
    roles: [],
    css: '[aria-expanded]:not([role="combobox"]):not(select):not(input), summary',
    aliases: ['expand icon', 'disclosure', 'collapse icon', 'expand button', 'collapse button'],
    look: 'chevron',
    hiddenNames: true,
    routes: ['on it', ...LOOK],
  },
  // ---- 2. Inputs and fields ----
  // A number field (spinbutton) is a text box to a person, too.
  textbox: {
    defaultValue: 'value',
    content: 'value',
    roles: ['textbox', 'searchbox', 'spinbutton'],
    aliases: ['text box'],
    plural: 'textboxes',
    routes: CONTROL,
  },
  textarea: {
    roles: [],
    css: 'textarea, [role="textbox"][aria-multiline="true"]',
    aliases: ['text area'],
    routes: CONTROL,
  },
  spinbutton: { roles: ['spinbutton'], aliases: ['number field'], routes: CONTROL },
  searchbox: { roles: ['searchbox'], aliases: ['search box'], plural: 'searchboxes', routes: CONTROL },
  // The Active Element (held 2026-12-12 02:43): whatever has the keyboard focus now, read from the
  // browser, not by words. `enter "x"` with no target and no context enters into it.
  'active element': {
    roles: [],
    css: ':focus',
    wordless: true,
    plural: 'active elements',
  },
  'password box': {
    roles: [],
    css: 'input[type="password"]',
    aliases: ['password field'],
    plural: 'password boxes',
    routes: CONTROL,
  },
  'date box': {
    roles: [],
    css: 'input[type="date"], input[type="datetime-local"], input[type="month"], input[type="week"], input[placeholder*="date" i], input[name*="date" i], input[id*="date" i], input[aria-label*="date" i]',
    aliases: ['date picker', 'date textbox', 'date field'],
    plural: 'date boxes',
    routes: CONTROL,
  },
  'file upload': {
    roles: [],
    css: 'input[type="file"], [class*="dropzone" i], [class*="drop-zone" i]',
    aliases: ['file input'],
    routes: CONTROL,
  },
  input: {
    roles: ['textbox', 'searchbox', 'spinbutton', 'checkbox', 'radio', 'combobox', 'slider'],
    routes: CONTROL,
  },
  // Built-in variants named by what a person sees (batch 11, G147): searchable (type to filter the
  // list), multiselect, editable (type your own value); plain Dropdown is every kind. How each
  // library builds the shape is a sub-definition inside the variant, matched by itself and never
  // named in steps. First match decides: multiselect, then editable, then searchable.
  dropdown: {
    defaultValue: 'value',
    content: 'value',
    roles: ['combobox', 'listbox'],
    aliases: ['select'],
    routes: CONTROL,
    variants: [
      {
        name: 'multiselect',
        variants: [
          { name: 'native select', find: 'css=select[multiple]' },
          {
            name: 'aria listbox',
            find: 'css=[role="listbox"][aria-multiselectable="true"], [role="combobox"][aria-multiselectable="true"]',
          },
          {
            name: 'tag box',
            find: 'css=.ant-select-multiple [role="combobox"], [class*="multiselect" i] [role="combobox"], [class*="multi-select" i] [role="combobox"]',
          },
        ],
      },
      {
        name: 'editable',
        variants: [
          { name: 'datalist', find: 'css=input[list]' },
          {
            name: 'free text combobox',
            find: 'css=input[role="combobox"][aria-autocomplete="none"], input[role="combobox"][aria-autocomplete="inline"]',
          },
        ],
      },
      {
        name: 'searchable',
        variants: [
          { name: 'aria combobox', find: 'css=input[role="combobox"]' },
          {
            name: 'combobox with a search box',
            find: 'css=[role="combobox"]:has(input:not([type="hidden"])), .ant-select-show-search [role="combobox"]',
          },
        ],
      },
    ],
  },
  combobox: { roles: ['combobox'], routes: CONTROL },
  listbox: { roles: ['listbox'], routes: CONTROL },
  // An Option counts as displayed when a person could pick it: shown, or in a dropdown that is
  // shown and can be opened, and enabled (batch 10, G137).
  option: { roles: ['option'], routes: OWN, states: { displayed: 'builtin:pickable' } },
  // Whatever is chosen inside its context (G137): the picked option, the chosen radio, the selected
  // rows or items, the open tab; a multi-select gives several.
  selection: {
    roles: [],
    query:
      'css=option:checked, [role="option"][aria-selected="true"], [role="tab"][aria-selected="true"], [role="row"][aria-selected="true"], [role="treeitem"][aria-selected="true"], [role="gridcell"][aria-selected="true"], input[type="radio"]:checked, [role="radio"][aria-checked="true"], [role="menuitemradio"][aria-checked="true"]',
    plural: 'selections',
    routes: OWN,
    states: { displayed: 'builtin:pickable' },
  },
  // A dropdown's chosen value, without naming the dropdown (G137): the picked option of a native
  // or ARIA list, or the field of a combobox that shows its value itself.
  'dropdown selection': {
    roles: [],
    query:
      'css=select option:checked, [role="listbox"] [role="option"][aria-selected="true"], input[role="combobox"], input[list]',
    plural: 'dropdown selections',
    routes: OWN,
    states: { displayed: 'builtin:pickable' },
  },
  checkbox: { roles: ['checkbox'], routes: CONTROL, defaultValue: 'checked' },
  radio: { roles: ['radio'], aliases: ['radio button'], routes: CONTROL, defaultValue: 'checked' },
  slider: { roles: ['slider'], routes: CONTROL },
  // Field (batch 5): a value named by its label, three shapes: a control by its label, a read-only
  // value beside its label (right on its line, else just below), or a table cell under its column
  // header. Column headers are never a read-only Field's label.
  field: {
    roles: ['textbox', 'searchbox', 'combobox', 'spinbutton'],
    routes: ['linked', 'shared box', 'value beside', 'column band'],
  },
  // ---- 3. Tables, grids and lists ----
  table: { roles: ['table', 'grid', 'treegrid'], aliases: ['data grid'], routes: LINKED_NAME },
  grid: { roles: ['grid', 'table', 'treegrid'], routes: LINKED_NAME },
  // A row is named by its label cell when a clue marks a label column (header cells, the row-header
  // role, an aria-label, numbering running down it, a style kept down the column and unlike the
  // rest), otherwise by its whole text ("containing" for part). Item 13, batch 5.
  row: { roles: ['row'], routes: ['row label'], of: { cell: 'in' } },
  'header row': {
    roles: [],
    css: 'thead tr, tr:has(> th:not([scope="row"])), [role="row"]:has(> [role="columnheader"])',
    routes: OWN,
  },
  'column header': { roles: ['columnheader'], aliases: ['table header'], routes: OWN },
  'row header': { roles: ['rowheader'], routes: OWN },
  // Cell is a value cell only (batch 5): header cells are their own types. Named by its own text,
  // or by its column header's words (the column band), in a row given as context.
  // A Cell's identifier is its column header (held, Dan, 2026-12-11 23:29): `the "Price" Cell` is
  // the cell under Price, and the cell showing $5 is `the Cell containing "$5"`. With no header
  // above it, it answers to its own words (a call for this build; Dan's open question).
  cell: {
    roles: ['cell', 'gridcell'],
    routes: ['on it without a header', 'column band', 'row band'],
    of: { 'column header': 'builtin:header' },
  },
  // The value cells under one column header, named by the header's words.
  column: {
    roles: ['cell', 'gridcell'],
    routes: ['column band'],
    columnOnly: true,
    of: { 'column header': 'builtin:header' },
  },
  'header filter': {
    roles: [],
    css: 'th input, th select, [role="columnheader"] input, [role="columnheader"] [role="combobox"], thead input, thead select, .ag-floating-filter input, [class*="column-filter" i], [class*="header-filter" i]',
    aliases: ['column filter'],
    routes: ['column band'],
  },
  'sort control': {
    roles: [],
    css: '[aria-sort], th button[aria-label*="sort" i], [role="columnheader"] button[aria-label*="sort" i], [role="columnheader"] [class*="sort" i], th [class*="sort" i]',
    aliases: ['sort button'],
    routes: ['column band'],
  },
  pagination: {
    roles: [],
    css: '[class*="pagination" i], [class*="pager" i], nav[aria-label*="pagination" i], nav[aria-label*="pages" i], mat-paginator, .ag-paging-panel',
    aliases: ['pager'],
    plural: 'paginations',
    routes: OWN,
  },
  list: { roles: ['list'], routes: LINKED_NAME },
  item: { roles: ['listitem', 'option', 'menuitem', 'treeitem'], routes: OWN },
  'list item': { roles: ['listitem'], routes: OWN },
  tree: { roles: ['tree'], routes: LINKED_NAME },
  'tree item': { roles: ['treeitem'], routes: OWN },
  // ---- 4. Containers ----
  section: {
    roles: [
      'region',
      'main',
      'navigation',
      'banner',
      'contentinfo',
      'complementary',
      'form',
      'search',
      'group',
    ],
    routes: LINKED_NAME,
  },
  region: {
    roles: ['region', 'main', 'navigation', 'banner', 'contentinfo', 'complementary', 'form', 'search'],
    routes: LINKED_NAME,
  },
  'expandable section': {
    roles: [],
    css: 'details, .accordion-item, .accordion-collapse, mat-expansion-panel, .MuiAccordion-root, .ant-collapse-item, [role="region"][aria-labelledby]',
    aliases: ['accordion', 'collapsible'],
    routes: LINKED_NAME,
  },
  'expandable header': {
    roles: [],
    css: 'summary, .accordion-header, .accordion-button, mat-expansion-panel-header, .MuiAccordionSummary-root, .ant-collapse-header, [aria-expanded][aria-controls]:not([role="combobox"])',
    aliases: ['accordion header'],
    routes: OWN,
  },
  card: {
    roles: [],
    css: '.card, mat-card, .mat-mdc-card, .mdc-card, .MuiCard-root, .ant-card, .slds-card, [class~="tile"], [class*="-card " i], [class$="-card" i]',
    aliases: ['tile'],
    routes: LINKED_NAME,
  },
  tabpanel: { roles: ['tabpanel'], aliases: ['tab panel'], routes: LINKED_NAME },
  dialog: {
    roles: ['dialog', 'alertdialog'],
    where: 'anywhere',
    aliases: ['modal', 'popup window'],
    routes: LINKED_NAME,
  },
  popup: {
    roles: ['dialog', 'alertdialog', 'menu', 'listbox', 'tooltip'],
    where: 'anywhere',
    routes: LINKED_NAME,
  },
  menu: { roles: ['menu', 'menubar'], routes: LINKED_NAME },
  toolbar: { roles: ['toolbar'], routes: LINKED_NAME },
  form: { roles: ['form'], routes: LINKED_NAME },
  navigation: { roles: ['navigation'], routes: LINKED_NAME },
  window: { roles: ['window', 'dialog'] },
  pane: { roles: ['group', 'region'], routes: LINKED_NAME },
  group: { roles: ['group'], routes: LINKED_NAME },
  // A frame (batch 5, G110): by its title, name or id (cleaned), by the tab or heading that names it,
  // or by position.
  frame: { roles: [], css: 'iframe, frame', aliases: ['iframe'], routes: ['linked name', 'attributes'] },
  // ---- 5. Messages and status ----
  // Error, Warning and Info: ordinary element types (CS 25); the old fixed looks are their default.
  error: {
    roles: [],
    css: '[role="alert"], .error, .errors, .invalid-feedback, .field-error, .error-message, [class*="error" i], [class*="invalid" i]',
    aliases: ['error message', 'validation message'],
    routes: OWN,
    severity: 'error',
  },
  warning: {
    roles: [],
    css: '[class*="warning" i], [class*="warn" i]',
    aliases: ['warning message'],
    routes: OWN,
    severity: 'warning',
  },
  info: {
    roles: [],
    css: '[class*="info" i], .help, .hint, .help-text, [class*="hint" i], [role="status"]',
    aliases: ['info message'],
    plural: 'infos',
    routes: OWN,
    severity: 'info',
  },
  'error banner': {
    roles: [],
    query: `(${MESSAGE}) AND severity=error`,
    aliases: ['error alert', 'error notification'],
    routes: OWN,
    severity: 'error',
  },
  'warning banner': {
    roles: [],
    query: `(${MESSAGE}) AND severity=warning`,
    aliases: ['warning alert'],
    routes: OWN,
    severity: 'warning',
  },
  'info banner': {
    roles: [],
    query: `(${MESSAGE}) AND severity=info`,
    aliases: ['info alert', 'message bar'],
    routes: OWN,
    severity: 'info',
  },
  'success banner': {
    roles: [],
    query: `(${MESSAGE}) AND severity=success`,
    aliases: ['success alert'],
    routes: OWN,
    severity: 'success',
  },
  alert: { roles: ['alert', 'alertdialog'], where: 'anywhere', routes: OWN },
  toast: {
    roles: [],
    css: '[class*="toast" i], [class*="snackbar" i], [class*="snack-bar" i], mat-snack-bar-container, .MuiSnackbar-root, .ant-message-notice, .ant-notification-notice, [data-sonner-toast]',
    aliases: ['snackbar'],
    where: 'anywhere',
    routes: OWN,
  },
  tooltip: { roles: ['tooltip'], where: 'anywhere', routes: ['on it', 'linked name'] },
  badge: {
    roles: [],
    css: '[class*="badge" i], [class*="chip" i], [class~="pill"], [class*="-pill" i], [class~="tag"], [class*="-tag" i], [class~="label-pill"], mat-chip, .MuiChip-root, .ant-tag, .slds-badge',
    aliases: ['status badge', 'chip', 'pill', 'tag'],
    routes: OWN,
  },
  // Loading's defaults (Dan, 2026-12-03, locked): anything marked busy, progress bars, elements
  // flagged as loading, and class names such as spinner and loading. Looked for anywhere.
  loading: {
    roles: [],
    query:
      'css=[aria-busy="true"] OR role=progressbar OR css=[data-loading="true"] OR css=.spinner OR css=.loading',
    where: 'anywhere',
    aliases: ['spinner'],
    // Loading defines its own "wait for": until it is gone (batch 28, G177).
    waitFor: 'gone',
  },
  progressbar: { roles: ['progressbar'], aliases: ['progress bar'], routes: LINKED_NAME },
  // ---- 6. Pictures and icons ----
  image: { roles: ['img'], aliases: ['picture'], routes: ['on it', 'icon name', 'attributes'] },
  icon: { roles: [], query: ICONISH, hiddenNames: true, routes: ['on it', 'icon name', 'attributes'] },
  'error icon': {
    roles: [],
    query: `(${ICONISH}) AND severity=error`,
    hiddenNames: true,
    routes: OWN,
    severity: 'error',
    look: 'error',
  },
  'warning icon': {
    roles: [],
    query: `(${ICONISH}) AND severity=warning`,
    hiddenNames: true,
    routes: OWN,
    severity: 'warning',
    look: 'warning',
  },
  'info icon': {
    roles: [],
    query: `(${ICONISH}) AND severity=info`,
    hiddenNames: true,
    routes: OWN,
    severity: 'info',
    look: 'info',
  },
  'success icon': {
    roles: [],
    query: `(${ICONISH}) AND severity=success`,
    hiddenNames: true,
    routes: OWN,
    severity: 'success',
    look: 'success',
  },
  'help icon': { roles: [], query: ICONISH, hiddenNames: true, look: 'help', routes: LOOK },
  avatar: {
    roles: [],
    css: '[class*="avatar" i], img[alt][class*="profile" i]',
    hiddenNames: true,
    routes: ['on it', 'attributes'],
  },
  // ---- 7. Text ----
  heading: { roles: ['heading'], routes: OWN },
  label: { roles: [], css: 'label', routes: OWN, defaultValue: 'text' },
  text: { roles: [], textOnly: true },
  // `of` for belonging (G167): a Label of any element is the label tied to it.
  element: { roles: [], of: { label: 'builtin:label' } },
  // ---- Buttons a person names by their look (hidden names allowed, logged) ----
  'hamburger button': lookButton('menu', ['menu button', 'nav toggle', 'hamburger']),
  'more button': lookButton('more', [
    'kebab',
    'kebab button',
    'three dots button',
    'overflow button',
    'ellipsis button',
    'meatball button',
  ]),
  // Data elements (lexicon row 16), in the global profile: found inside a value (`the Data Row
  // containing "Ada" in {{users}}`), never on the page; the container defines its split.
  'data table': { roles: [], css: 'pb-data-element', data: true, routes: [] },
  'data row': { roles: [], css: 'pb-data-element', data: true, routes: [] },
  'data cell': { roles: [], css: 'pb-data-element', data: true, routes: [] },
  // The fallback for unknown type names (lexicon row 9, held 09:55 to 10:00): a type like any other,
  // listed as "Custom *"; `$tag` is the typed name as a custom tag (Order Card: order-card).
  'custom *': { roles: [], css: '$tag', routes: ['on it', 'linked', 'linked name'] },
  // Lexicon row 11 (held 10:00 to 10:04): Close Button's clues are the drawn glyph, the word, an icon
  // library's class and a whole `x` class token on a real button; the close action looks for it.
  'close button': lookButton('close', ['close icon', 'x button'], { lookTokens: ['x'] }),
  // Dismiss is its own type, said explicitly (no longer an alias of Close Button).
  'dismiss button': lookButton('dismiss', ['dismiss icon']),
  'back button': lookButton('back', []),
  'add button': lookButton('add', ['plus button']),
  'remove button': lookButton('remove', ['minus button']),
  'edit button': lookButton('edit', ['pencil button', 'pencil']),
  'delete button': lookButton('delete', ['trash button', 'bin button', 'trash']),
  'search button': lookButton('search', ['magnifier']),
  'filter button': lookButton('filter', ['funnel']),
  'sort button': lookButton('sort', []),
  'settings button': lookButton('settings', ['gear', 'cog', 'gear button']),
  'refresh button': lookButton('refresh', ['reload button']),
  'download button': lookButton('download', []),
  'upload button': lookButton('upload', []),
  'share button': lookButton('share', []),
  'print button': lookButton('print', []),
  'copy button': lookButton('copy', []),
  'info button': lookButton('info', ['i icon']),
  'help button': lookButton('help', ['question mark']),
  'notifications button': lookButton('bell', ['bell']),
  'user menu': lookButton('user', ['profile button']),
  'home button': lookButton('home', []),
  'calendar button': lookButton('calendar', ['date picker button']),
  'show password button': lookButton('eye', ['eye button']),
  'favourite button': lookButton('star', ['favorite button', 'star button']),
  'like button': lookButton('heart', ['heart button']),
  'drag handle': lookButton('drag', ['grip'], {
    roles: [],
    css: '[draggable="true"], [class*="drag" i], [class*="grip" i], [class*="handle" i], [aria-roledescription*="drag" i]',
  }),
  'play button': lookButton('play', []),
  'pause button': lookButton('pause', []),
  'stop button': lookButton('stop', []),
  'maximize button': lookButton('maximize', ['maximise button']),
  'minimize button': lookButton('minimize', ['minimise button']),
};

/**
 * Types renamed or reshaped by the catalog (for the upgrade check, principle 20): what changed for a
 * project's references since the definitions it may have been made against.
 */
export const CATALOG_CHANGES: { version: string; type: string; change: string }[] = [
  {
    version: '0.0.0',
    type: 'close button',
    change:
      'a whole x class token on a real button counts; Dismiss Button is no longer its alias (lexicon row 11)',
  },
  { version: '0.0.0', type: 'dismiss button', change: 'new: its own type (lexicon row 11)' },
  {
    version: '0.0.0',
    type: 'dropdown',
    change:
      'variants searchable, multiselect and editable, each with sub-definitions per way of building it (batch 11)',
  },
  { version: '0.0.0', type: 'option', change: 'displayed when a person could pick it (batch 10)' },
  { version: '0.0.0', type: 'selection', change: 'new: whatever is chosen inside its context (batch 10)' },
  { version: '0.0.0', type: 'dropdown selection', change: "new: a dropdown's chosen value (batch 10)" },
  {
    version: '0.0.0',
    type: 'cell',
    change: 'value cells only: header cells are Column header and Row header (batch 5)',
  },
  {
    version: '0.0.0',
    type: 'field',
    change: 'also a read-only value beside its label, or a table cell under its column header (batch 5)',
  },
  {
    version: '0.0.0',
    type: 'toggle',
    change: 'built on the Checkbox reference instead of extends/also (CS 36)',
  },
];
