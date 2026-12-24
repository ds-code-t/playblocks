// The default element-type catalog. Shipped whole; a project overrides, removes or resets any type.
// Each type is data: what it is (roles, a CSS selector or a query), its other names and its declared
// plural, its name routes in order (how quoted words reach it, words first: see `ROUTES` in
// categories.ts), and its settings (states, hidden-name rule, mouse path, where it looks). Severity
// (Error, Warning, Info, Success) follows one rule, strongest clue first, with colour as backing
// evidence only (`severity=` operand).
import type { MemberDef } from '../lexicon/index.ts';
import type { Category, Route } from './categories.ts';

/** How a control is named by words near it: its own text, a linked label, a shared box, a flat run. */
const CONTROL: Route[] = ['on it', 'linked', 'shared box', 'flat run'];
/** Named by its own words only. */
const OWN: Route[] = ['on it'];
/** A container that the page names: by a tab, a heading at its top, aria links. */
const NAMED: Route[] = ['linked name'];
/** Containers: named so, or by the heading just before them. */
const LINKED_NAME: Route[] = [...NAMED, 'heading before'];
/**
 * The page a tab shows, a page of frames with all of them: that of a frame, of its own root and body, stands in it.
 * A drawing that the tab shows by itself has no body: all of it is the page.
 */
const TAB_PAGE =
  'html > :is(body, frameset):not(html html *), html:not(html *):not(:has(> :is(head, body, frameset))):has(> *)';
/** Buttons a person names by their look: glyph, icon name, attributes, then the picture. */
const LOOK: Route[] = ['glyph', 'icon name', 'attributes', 'picture'];

/** A button named by its look is a button: it may be a toggle, and may open what it names. */
const BUTTON_TAGS = ['pressable', 'expandable'];

const lookButton = (look: string, aliases: string[], extra: Partial<Category> = {}): Category => ({
  roles: ['button', 'link', 'menuitem', 'tab'],
  look,
  aliases,
  hiddenNames: true,
  routes: ['on it', ...LOOK],
  ...extra,
  tags: [...BUTTON_TAGS, ...(extra.tags ?? [])],
});

const MESSAGE =
  'role=alert OR role=status OR css=[class*="alert" i],[class*="banner" i],[class*="notification" i],[class*="message-bar" i],[class*="messagebar" i],[class*="callout" i],[class*="notice" i]';
const ICONISH =
  'role=img OR css=svg,i[class],span[class*="icon" i],span[class*="material" i],[class*="icon" i]:empty,img[src$=".svg" i]';

/** What a control that is chosen from offers. */
const OPTIONS: MemberDef = {
  read: 'builtin:options',
  kind: 'text',
  several: true,
  about: 'The options it offers, one list in their order.',
  example: `ensure the "Colour" Dropdown's options contain "Blue"`,
};

export const CATALOG: Record<string, Category> = {
  // ---- 1. Actions ----
  button: {
    tags: ['pressable', 'expandable'],
    about: 'A control a person presses to do something, named by the words on it.',
    example: 'click the "Save" Button',
    roles: ['button'],
    routes: OWN,
  },
  'icon button': {
    tags: ['pressable', 'expandable'],
    about: 'A button with no words on it, named by its label for screen readers or its icon.',
    example: 'click the "Settings" Icon Button',
    roles: ['button'],
    wordless: true,
    hiddenNames: true,
    routes: ['on it', 'attributes', 'icon name'],
  },
  'submit button': {
    about: 'The button that sends a form.',
    example: 'click the Submit Button',
    roles: [],
    css: 'button[type="submit"], input[type="submit"], form button:not([type])',
    routes: OWN,
  },
  link: {
    about: 'Text or a picture that goes to another page or place when clicked.',
    example: 'click the "Forgot password" Link',
    roles: ['link'],
    routes: OWN,
  },
  'menu item': {
    tags: ['checkable', 'expandable'],
    about: 'One choice in a menu.',
    example: 'click the "Rename" Menu Item',
    roles: ['menuitem', 'menuitemcheckbox', 'menuitemradio'],
    aliases: ['menuitem'],
    mousePath: 'horizontally',
    routes: OWN,
  },
  tab: {
    tags: ['draggable', 'selectable'],
    about: 'One of a row of tabs; choosing it shows its panel.',
    example: 'click the "Billing" Tab',
    roles: ['tab'],
    routes: OWN,
  },
  // A close relative: found as a Checkbox is (the built-in reference),
  // or as a switch or a pressed button.
  toggle: {
    innermost: true,
    tags: ['settable', 'checkable', 'pressable'],
    about: 'A control that is on or off: a checkbox, a switch or a pressed button.',
    example: 'ensure the "Dark mode" Toggle is checked',
    value: 'checked',
    roles: [],
    variants: [
      { usual: 'checkbox' },
      { query: 'role=switch' },
      {
        name: 'pressed button',
        query: 'css=[aria-pressed]',
        // It is ticked by being pressed; one pressed partly is neither, and not empty.
        states: {
          checked: 'builtin:pressed',
          unchecked: 'builtin:unpressed',
          empty: 'builtin:unpressed',
          blank: 'builtin:unpressed',
          filled: 'css=:not([aria-pressed="false"])',
        },
      },
    ],
    routes: CONTROL,
  },
  switch: {
    tags: ['settable', 'checkable'],
    about: 'An on-off switch, checked when on.',
    example: 'click the "Notifications" Switch',
    roles: ['switch'],
    routes: CONTROL,
    value: 'checked',
  },
  expander: {
    innermost: true,
    tags: ['expandable'],
    about: 'A control that opens or closes a part of the page, often an arrow.',
    example: 'click the "Details" Expander',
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
    tags: ['typeable', 'settable'],
    about: 'A box a person types one line of text into, named by its label.',
    example: 'enter "Ada" into the "Name" Textbox',
    value: 'field',
    roles: ['textbox', 'searchbox', 'spinbutton'],
    aliases: ['text box'],
    routes: CONTROL,
  },
  textarea: {
    tags: ['typeable', 'settable'],
    about: 'A box for several lines of text.',
    example: 'enter "Ring twice" into the "Notes" Textarea',
    value: 'field',
    roles: [],
    css: 'textarea, [role="textbox"][aria-multiline="true"]',
    aliases: ['text area'],
    routes: CONTROL,
  },
  spinbutton: {
    tags: ['typeable', 'settable'],
    about: 'A number box with arrows to go up and down.',
    example: 'enter "3" into the "Quantity" Spinbutton',
    roles: ['spinbutton'],
    aliases: ['number field'],
    routes: CONTROL,
  },
  searchbox: {
    tags: ['typeable', 'settable'],
    about: 'A box for search words.',
    example: 'enter "shoes" into the Searchbox',
    roles: ['searchbox'],
    aliases: ['search box'],
    routes: CONTROL,
  },
  // The Active Element: whatever has the keyboard focus now, read from the
  // browser, not by words. `enter "x"` with no target and no context enters into it.
  'active element': {
    tags: ['typeable', 'settable', 'momentary'],
    about: 'The one thing that has the keyboard focus now.',
    example: 'ensure the Active Element is the "Email" Textbox',
    roles: [],
    // A component is in focus too where a part of it is.
    css: ':focus:not(:has(:focus))',
  },
  'password box': {
    tags: ['typeable', 'settable'],
    about: 'A box whose typed characters are hidden.',
    example: 'enter "{{secret:password}}" into the Password Box',
    roles: [],
    css: 'input[type="password"]',
    aliases: ['password field'],
    routes: CONTROL,
  },
  'date box': {
    tags: ['typeable', 'settable'],
    about: 'A box that takes a date, usually with a calendar.',
    example: 'enter "2026-12-24" into the "Delivery" Date Box',
    roles: [],
    // The last is one a page draws in parts: a group of a month and a year (`drawndate.ts` of the snapshot).
    css: 'input[type="date"], input[type="datetime-local"], input[type="month"], input[type="week"], input[placeholder*="date" i], input[name*="date" i], input[id*="date" i], input[aria-label*="date" i], [role="group"]:not(:has([role="group"])):has([role="spinbutton"][aria-valuemin="1"][aria-valuemax="12"]):has([role="spinbutton"][aria-valuemax="9999"], [role="spinbutton"][aria-valuemax="99"])',
    aliases: ['date picker', 'date textbox', 'date field'],
    routes: CONTROL,
  },
  'file upload': {
    innermost: true,
    tags: ['attachable', 'settable'],
    about: 'A place that takes a file: a file input or a drop zone.',
    example: 'attach "report.pdf" to the File Upload',
    roles: [],
    css: 'input[type="file"], [class*="dropzone" i], [class*="drop-zone" i]',
    aliases: ['file input'],
    routes: CONTROL,
  },
  input: {
    tags: ['typeable', 'settable', 'attachable'],
    about: 'Any control a person fills in or sets: a box, a checkbox, a radio, a slider, a dropdown.',
    example: 'ensure every Input in the Form is enabled',
    roles: ['textbox', 'searchbox', 'spinbutton', 'checkbox', 'radio', 'combobox', 'slider'],
    routes: CONTROL,
  },
  // Built-in variants by what a person sees: searchable (type to filter the list), multiselect,
  // editable (type your own value); a step names the Dropdown, every kind. How each library builds
  // the shape is a sub-definition inside the variant, matched by itself. First match decides:
  // multiselect, then editable, then searchable. A project that names one kind in its steps gives
  // it a type of its own, found by that variant (`ref: 'dropdown/searchable'`).
  dropdown: {
    tags: ['choosable', 'settable', 'expandable'],
    about: 'A control that opens a list to choose from, a native select or one an app draws.',
    example: 'select "Blue" from the "Colour" Dropdown',
    members: { options: OPTIONS },
    value: 'field',
    roles: ['combobox', 'listbox'],
    aliases: ['select'],
    routes: CONTROL,
    variants: [
      {
        name: 'multiselect',
        variants: [
          { name: 'native select', query: 'css=select[multiple]' },
          {
            name: 'aria listbox',
            query:
              'css=[role="listbox"][aria-multiselectable="true"], [role="combobox"][aria-multiselectable="true"]',
          },
          {
            name: 'tag box',
            query:
              'css=.ant-select-multiple [role="combobox"], [class*="multiselect" i] [role="combobox"], [class*="multi-select" i] [role="combobox"]',
          },
        ],
      },
      {
        name: 'editable',
        variants: [
          { name: 'datalist', query: 'css=input[list]' },
          {
            name: 'free text combobox',
            query:
              'css=input[role="combobox"][aria-autocomplete="none"], input[role="combobox"][aria-autocomplete="inline"]',
          },
        ],
      },
      {
        name: 'searchable',
        variants: [
          { name: 'aria combobox', query: 'css=input[role="combobox"]' },
          {
            name: 'combobox with a search box',
            query:
              'css=[role="combobox"]:has(input:not([type="hidden"])), .ant-select-show-search [role="combobox"]',
          },
        ],
      },
    ],
  },
  combobox: {
    tags: ['typeable', 'choosable', 'settable', 'expandable'],
    about:
      'A box that is typed into and offers a list to choose from: `enter` types in it, `set` and `select` choose the option too.',
    example: 'enter "Par" into the "City" Combobox',
    members: { options: OPTIONS },
    roles: ['combobox'],
    routes: CONTROL,
  },
  listbox: {
    tags: ['choosable', 'settable'],
    about: 'A list of options shown open, one or several chosen.',
    example: 'select "Large" from the "Size" Listbox',
    members: { options: OPTIONS },
    roles: ['listbox'],
    routes: CONTROL,
  },
  // An Option counts as displayed when a person could pick it: shown, or in a dropdown that is
  // shown and can be opened, and enabled.
  option: {
    tags: ['checkable', 'selectable', 'draggable'],
    about: 'One choice in a dropdown or a list.',
    example: 'click the "Express" Option',
    roles: ['option'],
    routes: OWN,
    states: { displayed: 'builtin:pickable' },
  },
  // Whatever is chosen inside its context: the picked option, the chosen radio, the selected
  // rows or items, the open tab; a multi-select gives several.
  selection: {
    innermost: true,
    tags: ['momentary'],
    about: 'The options chosen now, in any list.',
    example: 'ensure the Selection contains "Large"',
    roles: [],
    query:
      'css=option:checked, [role="option"][aria-selected="true"], [role="tab"][aria-selected="true"], [role="row"][aria-selected="true"], [role="treeitem"][aria-selected="true"], [role="gridcell"][aria-selected="true"], input[type="radio"]:checked, [role="radio"][aria-checked="true"], [role="menuitemradio"][aria-checked="true"]',
    routes: OWN,
    states: { displayed: 'builtin:pickable' },
  },
  // A dropdown's chosen value, called by the dropdown: the picked option of a native or ARIA list, or
  // the field of a combobox that shows its value itself.
  'dropdown selection': {
    innermost: true,
    tags: ['momentary'],
    about: 'The option chosen now in a dropdown.',
    example: 'ensure the "Colour" Dropdown Selection is "Blue"',
    roles: [],
    query:
      'css=select option:checked, [role="listbox"] [role="option"][aria-selected="true"], input[role="combobox"], input[list], input[aria-haspopup="listbox"]',
    namedBy: 'dropdown',
    states: { displayed: 'builtin:pickable' },
  },
  checkbox: {
    tags: ['settable', 'checkable'],
    about: 'A box that is ticked or not.',
    example: 'click the "I agree" Checkbox',
    roles: ['checkbox'],
    routes: CONTROL,
    value: 'checked',
  },
  radio: {
    tags: ['settable', 'checkable', 'selectable'],
    about: 'One of a group of choices of which only one is chosen.',
    example: 'click the "Express" Radio',
    roles: ['radio'],
    aliases: ['radio button'],
    routes: CONTROL,
    value: 'checked',
  },
  slider: {
    tags: ['settable', 'draggable'],
    about: 'A handle dragged along a track to set a number.',
    example: 'set the "Volume" Slider to "80"',
    roles: ['slider'],
    routes: CONTROL,
  },
  // Field: a value named by its label, three shapes: a control by its label, a read-only
  // value beside its label (right on its line, else just below), or a table cell under its column
  // header. Column headers are never a read-only Field's label.
  field: {
    tags: ['typeable', 'choosable', 'settable', 'attachable'],
    about: 'A labelled value: a box to fill in, or a value shown read-only beside its label.',
    example: 'ensure the "Email" Field is "ada@example.com"',
    roles: ['textbox', 'searchbox', 'combobox', 'spinbutton'],
    routes: ['linked', 'shared box', 'value beside', 'column band'],
  },
  // ---- 3. Tables, grids and lists ----
  table: {
    about: 'Rows and columns of cells.',
    example: 'ensure the "Orders" Table contains "Shipped"',
    roles: ['table', 'grid', 'treegrid'],
    aliases: ['data grid'],
    routes: LINKED_NAME,
  },
  grid: {
    about: 'A table a person moves around in and edits, cell by cell.',
    example: 'click the Cell in the 2nd Row of the Grid',
    roles: ['grid', 'table', 'treegrid'],
    routes: LINKED_NAME,
  },
  // A row is named by its label cell when a clue marks a label column (header cells, the row-header
  // role, an aria-label, numbering running down it, a style kept down the column and unlike the
  // rest), otherwise by its whole text ("containing" for part).
  row: {
    tags: ['draggable', 'checkable', 'selectable', 'expandable'],
    about: 'One row of a table, named by the text in it.',
    example: 'click the Checkbox in the Row containing "Ada"',
    roles: ['row'],
    routes: ['row label'],
    of: { cell: 'in' },
  },
  'header row': {
    about: 'The row of column titles at the top of a table.',
    example: 'ensure the Header Row contains "Total"',
    roles: [],
    // A row of the table's head, or one that directly holds a column's title.
    query: 'css=thead tr OR the Parent of the Column Header',
    routes: OWN,
  },
  'column header': {
    tags: ['draggable'],
    about: 'The title of one column.',
    example: 'click the "Price" Column Header',
    roles: ['columnheader'],
    aliases: ['table header'],
    routes: OWN,
  },
  'row header': {
    about: 'The title of one row, in its first cell.',
    example: 'ensure the "Q1" Row Header exists',
    roles: ['rowheader'],
    routes: OWN,
  },
  // Cell is a value cell only: header cells are their own types. Named by its own text,
  // or by its column header's words (the column band), in a row given as context.
  // A Cell's identifier is its column header: `the "Price" Cell` is
  // the cell under Price, and the cell showing $5 is `the Cell containing "$5"`. With no header
  // above it, it answers to its own words.
  cell: {
    tags: ['selectable', 'checkable'],
    about: 'One cell of a table, named by its column and its text.',
    example: 'ensure the "Total" Cell in the last Row is "$40"',
    roles: ['cell', 'gridcell'],
    routes: ['on it without a header', 'column band', 'row band'],
    of: { 'column header': 'builtin:header' },
  },
  // The value cells under one column header, named by the header's words.
  column: {
    about: 'The cells of one column, named by its header.',
    example: 'ensure every Cell of the "Status" Column is "Done"',
    roles: ['cell', 'gridcell'],
    routes: ['column band'],
    columnOnly: true,
    of: { 'column header': 'builtin:header' },
  },
  'header filter': {
    innermost: true,
    tags: ['typeable', 'settable'],
    about: 'A filter box or choice inside a column header.',
    example: 'enter "Ada" into the "Name" Header Filter',
    roles: [],
    css: 'th input, th select, [role="columnheader"] input, [role="columnheader"] [role="combobox"], thead input, thead select, .ag-floating-filter input, [class*="column-filter" i], [class*="header-filter" i]',
    aliases: ['column filter'],
    routes: ['in the header', 'column band'],
  },
  'sort control': {
    innermost: true,
    about: 'What sorts a table by a column.',
    example: 'click the "Price" Sort Control',
    roles: [],
    css: '[aria-sort], th button[aria-label*="sort" i], [role="columnheader"] button[aria-label*="sort" i], [role="columnheader"] [class*="sort" i], th [class*="sort" i]',
    routes: ['in the header', 'column band'],
  },
  pagination: {
    innermost: true,
    about: 'The page numbers and next and previous controls of a long list.',
    example: 'click the "Next" Link in the Pagination',
    roles: [],
    css: '[class*="pagination" i], [class*="pager" i], nav[aria-label*="pagination" i], nav[aria-label*="pages" i], mat-paginator, .ag-paging-panel',
    aliases: ['pager'],
    routes: OWN,
  },
  list: {
    about: 'A list of items.',
    example: 'ensure the "Tasks" List contains "Buy milk"',
    roles: ['list'],
    routes: LINKED_NAME,
  },
  item: {
    tags: ['draggable', 'checkable', 'selectable'],
    about: 'One item of a list, a menu, a tree or a listbox.',
    example: 'click the "Milk" Item',
    roles: ['listitem', 'option', 'menuitem', 'treeitem'],
    routes: OWN,
  },
  'list item': {
    tags: ['draggable', 'checkable', 'selectable'],
    about: 'One item of a list.',
    example: 'ensure the 3rd List Item contains "Eggs"',
    roles: ['listitem'],
    routes: OWN,
  },
  tree: {
    about: 'Nested items that open and close, like folders.',
    example: 'expand the "Documents" Tree Item in the Tree',
    roles: ['tree'],
    routes: LINKED_NAME,
  },
  'tree item': {
    tags: ['expandable', 'draggable', 'checkable', 'selectable'],
    about: 'One item of a tree.',
    example: 'expand the "Documents" Tree Item',
    roles: ['treeitem'],
    routes: OWN,
  },
  // ---- 4. Containers ----
  section: {
    about: 'A named part of the page: a region, a form, a group, the navigation.',
    example: 'in the "Shipping" Section, click the "Edit" Button',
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
    about: 'A landmark of the page: the main part, the banner, the navigation, the footer.',
    example: 'ensure the "Main" Region contains "Welcome"',
    roles: ['region', 'main', 'navigation', 'banner', 'contentinfo', 'complementary', 'form', 'search'],
    // A landmark has a name of its own: the heading in front of it is the page's, or a Section's.
    routes: NAMED,
  },
  'expandable section': {
    innermost: true,
    tags: ['expandable'],
    about: 'A part of the page that opens and closes under its header, as in an accordion.',
    example: 'expand the "FAQ" Expandable Section',
    roles: [],
    css: 'details, .accordion-item, .accordion-collapse, mat-expansion-panel, .MuiAccordion-root, .ant-collapse-item, [role="region"][aria-labelledby]',
    aliases: ['accordion', 'collapsible'],
    routes: LINKED_NAME,
  },
  'expandable header': {
    innermost: true,
    tags: ['expandable'],
    about: 'The header that opens and closes an expandable section.',
    example: 'click the "Returns" Expandable Header',
    roles: [],
    css: 'summary, .accordion-header, .accordion-button, mat-expansion-panel-header, .MuiAccordionSummary-root, .ant-collapse-header, [aria-expanded][aria-controls]:not([role="combobox"])',
    aliases: ['accordion header'],
    routes: OWN,
  },
  card: {
    tags: ['draggable'],
    about: "A box that groups one item's details, as in a list of products.",
    example: 'in the Card containing "Red Shoes", click the "Add" Button',
    roles: [],
    css: '.card, mat-card, .mat-mdc-card, .mdc-card, .MuiCard-root, .ant-card, .slds-card, [class~="tile"], [class*="-card " i], [class$="-card" i]',
    aliases: ['tile'],
    routes: LINKED_NAME,
  },
  tabpanel: {
    about: 'The panel a tab shows.',
    example: 'ensure the "Billing" Tabpanel contains "Invoices"',
    roles: ['tabpanel'],
    aliases: ['tab panel'],
    routes: LINKED_NAME,
  },
  dialog: {
    tags: ['dismissible'],
    about:
      "A window over the page that asks or tells something; found wherever it opens. Where the page shows none, what a Dialog says is what the browser's own (an alert, a question) said last, until a phrase does something else.",
    example: 'in the "Confirm" Dialog, click the "OK" Button',
    roles: ['dialog', 'alertdialog'],
    where: 'anywhere',
    aliases: ['modal', 'popup window'],
    routes: LINKED_NAME,
  },
  popup: {
    tags: ['dismissible'],
    about: 'Anything that pops up over the page: a dialog, a menu, a list or a tooltip.',
    example: 'ensure the Popup contains "Saved"',
    roles: ['dialog', 'alertdialog', 'menu', 'listbox', 'tooltip'],
    where: 'anywhere',
    routes: LINKED_NAME,
  },
  menu: {
    about: 'A list of commands that opens from a button or sits in a bar.',
    example: 'in the "File" Menu, click the "Open" Menu Item',
    roles: ['menu', 'menubar'],
    routes: LINKED_NAME,
  },
  toolbar: {
    about: 'A row of controls for the part of the page it sits in.',
    example: 'in the Toolbar, click the "Bold" Button',
    roles: ['toolbar'],
    routes: LINKED_NAME,
  },
  form: {
    about: 'A set of fields sent together.',
    example: 'in the "Sign up" Form, click the Submit Button',
    roles: ['form'],
    routes: LINKED_NAME,
  },
  navigation: {
    about: 'The links that move around the site or the app.',
    example: 'in the Navigation, click the "Orders" Link',
    roles: ['navigation'],
    routes: LINKED_NAME,
  },
  window: {
    tags: ['windowed'],
    about: "A window: a desktop app's window, or a dialog drawn as one.",
    example: 'maximize the "Notepad" Window',
    roles: ['window', 'dialog'],
  },
  pane: {
    tags: ['windowed'],
    about: 'A part of a window or a page with its own content, often beside another.',
    example: 'in the "Preview" Pane, click the "Print" Button',
    roles: ['group', 'region'],
    routes: LINKED_NAME,
  },
  group: {
    tags: ['expandable'],
    about: 'Controls grouped under one name, such as a set of radios.',
    example: 'click the "Express" Radio in the "Delivery" Group',
    roles: ['group'],
    routes: LINKED_NAME,
  },
  // A frame: by its title, name or id (cleaned), by the tab or heading that names it,
  // or by position.
  frame: {
    about: 'A page inside the page (an iframe, a frame of a page of frames, an object that shows a page).',
    example: 'in the "Payment" Frame, enter "4242" into the "Card" Textbox',
    roles: [],
    css: 'iframe, frame, :is(object, embed):has(> html)',
    aliases: ['iframe'],
    routes: [...LINKED_NAME, 'attributes'],
    // A person sees no name on a frame: it is named by what its tab or its attributes say, in every mode.
    hiddenNames: true,
  },
  // ---- 5. Messages and status ----
  // Error, Warning and Info: ordinary element types; PlayBlocks' looks are their default.
  error: {
    innermost: true,
    about: 'An error message, such as one under a field that is wrong.',
    example: 'ensure the Error near the "Email" Textbox contains "required"',
    roles: [],
    css: '[role="alert"], .error, .errors, .invalid-feedback, .field-error, .error-message, [class*="error" i], [class*="invalid" i]',
    aliases: ['error message', 'validation message'],
    routes: OWN,
    severity: 'error',
  },
  warning: {
    innermost: true,
    about: 'A warning message.',
    example: 'ensure the Warning contains "expires soon"',
    roles: [],
    css: '[class*="warning" i], [class*="warn" i]',
    aliases: ['warning message'],
    routes: OWN,
    severity: 'warning',
  },
  info: {
    innermost: true,
    about: 'A hint or an information message.',
    example: 'ensure the Info below the "Password" Textbox contains "8 characters"',
    roles: [],
    css: '[class*="info" i], .help, .hint, .help-text, [class*="hint" i], [role="status"]',
    aliases: ['info message'],
    routes: OWN,
    severity: 'info',
  },
  'error banner': {
    innermost: true,
    tags: ['dismissible'],
    about: 'A message across the page that says something failed.',
    example: 'ensure the Error Banner contains "Payment declined"',
    roles: [],
    query: `(${MESSAGE}) AND severity=error`,
    aliases: ['error alert', 'error notification'],
    routes: OWN,
    severity: 'error',
  },
  'warning banner': {
    innermost: true,
    tags: ['dismissible'],
    about: 'A message across the page that warns.',
    example: 'ensure the Warning Banner exists',
    roles: [],
    query: `(${MESSAGE}) AND severity=warning`,
    aliases: ['warning alert'],
    routes: OWN,
    severity: 'warning',
  },
  'info banner': {
    innermost: true,
    tags: ['dismissible'],
    about: 'A message across the page that informs.',
    example: 'ensure the Info Banner contains "maintenance"',
    roles: [],
    query: `(${MESSAGE}) AND severity=info`,
    aliases: ['info alert', 'message bar'],
    routes: OWN,
    severity: 'info',
  },
  'success banner': {
    innermost: true,
    tags: ['dismissible'],
    about: 'A message across the page that says something worked.',
    example: 'ensure the Success Banner contains "Saved"',
    roles: [],
    query: `(${MESSAGE}) AND severity=success`,
    aliases: ['success alert'],
    routes: OWN,
    severity: 'success',
  },
  alert: {
    tags: ['dismissible'],
    about: "A message the page announces at once, often urgent. An alert of the browser's own is a Dialog.",
    example: 'ensure the Alert contains "Session ends in 1 minute"',
    roles: ['alert', 'alertdialog'],
    where: 'anywhere',
    routes: OWN,
  },
  toast: {
    innermost: true,
    tags: ['dismissible'],
    about: 'A short message that appears for a moment, usually in a corner.',
    example: 'ensure the Toast contains "Copied"',
    roles: [],
    css: '[class*="toast" i], [class*="snackbar" i], [class*="snack-bar" i], mat-snack-bar-container, .MuiSnackbar-root, .ant-message-notice, .ant-notification-notice, [data-sonner-toast]',
    aliases: ['snackbar'],
    where: 'anywhere',
    routes: OWN,
  },
  tooltip: {
    about: 'The small note that shows while the mouse is over something.',
    example: 'hover over the "Info" Icon, then ensure the Tooltip contains "VAT included"',
    roles: ['tooltip'],
    where: 'anywhere',
    routes: ['on it', ...LINKED_NAME],
  },
  badge: {
    innermost: true,
    about: 'A small label or count on something, such as a chip or a number on an icon.',
    example: 'ensure the Badge in the "Cart" Button is "3"',
    roles: [],
    css: '[class*="badge" i], [class*="chip" i], [class~="pill"], [class*="-pill" i], [class~="tag"], [class*="-tag" i], [class~="label-pill"], mat-chip, .MuiChip-root, .ant-tag, .slds-badge',
    aliases: ['status badge', 'chip', 'pill', 'tag'],
    routes: OWN,
  },
  // Loading's defaults: anything marked busy, progress bars, elements
  // flagged as loading, and class names such as spinner and loading. Looked for anywhere.
  loading: {
    innermost: true,
    about: 'What the page shows while it is busy: a spinner, a busy mark, a progress bar.',
    example: 'wait for the Loading',
    roles: [],
    query:
      'css=[aria-busy="true"] OR role=progressbar OR css=[data-loading="true"] OR css=.spinner OR css=.loading',
    where: 'anywhere',
    aliases: ['spinner'],
    // Loading defines its own "wait for": until it is gone.
    waitFor: 'gone',
  },
  progressbar: {
    about: 'A bar that shows how far something has got.',
    example: 'ensure the Progressbar is "100"',
    roles: ['progressbar'],
    aliases: ['progress bar'],
    routes: LINKED_NAME,
  },
  // ---- 6. Pictures and icons ----
  image: {
    tags: ['draggable'],
    about: 'A picture, named by its alternative text.',
    example: 'ensure the "Logo" Image is displayed',
    roles: ['img'],
    aliases: ['picture'],
    routes: ['on it', 'icon name', 'attributes'],
  },
  icon: {
    innermost: true,
    about: 'A small picture that stands for something.',
    example: 'click the "Help" Icon',
    roles: [],
    query: ICONISH,
    hiddenNames: true,
    routes: ['on it', 'icon name', 'attributes'],
  },
  'error icon': {
    innermost: true,
    about: 'An icon that shows an error, such as a red cross.',
    example: 'ensure no Error Icon is displayed',
    roles: [],
    query: `(${ICONISH}) AND severity=error`,
    hiddenNames: true,
    routes: OWN,
    severity: 'error',
    look: 'error',
  },
  'warning icon': {
    innermost: true,
    about: 'An icon that shows a warning, such as a triangle.',
    example: 'ensure the Warning Icon near the "Stock" Text exists',
    roles: [],
    query: `(${ICONISH}) AND severity=warning`,
    hiddenNames: true,
    routes: OWN,
    severity: 'warning',
    look: 'warning',
  },
  'info icon': {
    innermost: true,
    about: 'An icon that shows information, such as an i in a circle.',
    example: 'hover over the Info Icon',
    roles: [],
    query: `(${ICONISH}) AND severity=info`,
    hiddenNames: true,
    routes: OWN,
    severity: 'info',
    look: 'info',
  },
  'success icon': {
    innermost: true,
    about: 'An icon that shows success, such as a green tick.',
    example: 'ensure the Success Icon is displayed',
    roles: [],
    query: `(${ICONISH}) AND severity=success`,
    hiddenNames: true,
    routes: OWN,
    severity: 'success',
    look: 'success',
  },
  'help icon': {
    innermost: true,
    about: 'An icon that offers help, such as a question mark.',
    example: 'click the Help Icon near the "Tax" Field',
    roles: [],
    query: ICONISH,
    hiddenNames: true,
    look: 'help',
    routes: LOOK,
  },
  avatar: {
    innermost: true,
    about: "A person's picture or initials.",
    example: 'click the Avatar',
    roles: [],
    css: '[class*="avatar" i], img[alt][class*="profile" i]',
    hiddenNames: true,
    routes: ['on it', 'attributes'],
  },
  // ---- 7. Text ----
  heading: {
    about: 'A title over a part of the page.',
    example: 'ensure the "Your orders" Heading is displayed',
    roles: ['heading'],
    routes: OWN,
  },
  label: {
    about: 'The words that name a control.',
    example: 'ensure the Label of the "Email" Textbox is "Email address"',
    roles: [],
    css: 'label',
    routes: OWN,
    value: 'text',
  },
  text: {
    about: 'Any words on the screen.',
    example: 'ensure the "Order placed" Text is displayed',
    roles: [],
    textOnly: true,
  },
  // `of` for belonging: a Label of any element is the label tied to it, and a Parent, a Child, an
  // Ancestor and a Descendant sit where their names say.
  element: {
    tags: ['placed'],
    about:
      'Anything on a screen: the type every element type is a kind of unless it says another base. It carries only the tag `placed`.',
    example: 'ensure the Element containing "Total" is displayed',
    roles: [],
    base: 'thing',
    of: {
      label: 'builtin:label',
      parent: 'builtin:parent',
      child: 'builtin:child',
      ancestor: 'builtin:ancestor',
      descendant: 'builtin:descendant',
    },
    members: {
      label: {
        read: 'builtin:label',
        kind: 'text',
        about:
          'The words that name it: the label tied to it, else its name for screen readers, else its placeholder.',
        example: `ensure the "Email" Textbox's label is "Email address"`,
      },
      name: {
        read: 'builtin:name',
        kind: 'text',
        about: 'What the words in front of its type are matched with.',
        example: `click the Button whose name starts with "Sa"`,
      },
      description: {
        read: 'builtin:description',
        kind: 'text',
        about: 'The words that found it.',
        example: `log the "Save" Button's description`,
      },
      error: {
        read: 'builtin:error',
        kind: 'text',
        about: 'The error it shows.',
        example: `ensure the "Email" Textbox's error contains "required"`,
        cause:
          "no marker is linked to it by aria-errormessage or aria-describedby or drawn next to it, or this app's markers look different (the element type Error says how they look)",
      },
      warning: {
        read: 'builtin:warning',
        kind: 'text',
        about: 'The warning it shows.',
        example: `ensure the "Password" Textbox's warning contains "weak"`,
        cause:
          "no marker is linked to it by aria-errormessage or aria-describedby or drawn next to it, or this app's markers look different (the element type Warning says how they look)",
      },
      info: {
        read: 'builtin:info',
        kind: 'text',
        about: 'The hint it shows.',
        example: `ensure the "Password" Textbox's info contains "8 characters"`,
        cause:
          "no marker is linked to it by aria-errormessage or aria-describedby or drawn next to it, or this app's markers look different (the element type Info says how they look)",
      },
      attribute: {
        read: 'builtin:attribute',
        named: true,
        about: 'A value from its markup, by name; outside human mode.',
        example: `log the "Logo" Image's "src" attribute`,
        cause:
          'an attribute is what the page started with, not what a person sees now (the value, and checked, read that)',
      },
    },
  },
  // Any element, told by where it sits: what it is `of` says which (the `of` of Element).
  parent: {
    tags: ['relative'],
    about: 'The element that directly holds the one on its left.',
    example: 'click the Parent of the "Ada" Text',
    roles: [],
    css: '*',
  },
  child: {
    tags: ['relative'],
    about: 'An element directly inside the one on its left.',
    example: 'click the 1st Child of the "Menu" List',
    roles: [],
    plural: 'children',
    css: '*',
  },
  ancestor: {
    tags: ['relative'],
    about: 'Any element that holds the one on its left, however far up.',
    example: 'ensure an Ancestor of the "Ada" Text is a Row',
    roles: [],
    css: '*',
  },
  descendant: {
    tags: ['relative'],
    about: 'Any element inside the one on its left, however deep.',
    example: 'ensure no Descendant of the "Menu" List is focused',
    roles: [],
    css: '*',
  },
  // Where a line starts: the page (or the app's window), or what a colon above the line scoped. In
  // front of a line it takes the look back there; as a place it holds everything on the page.
  'default context': {
    tags: ['context'],
    about: 'The context a line starts in.',
    example: 'in the Default Context, click the "Save" Button',
    roles: [],
    css: TAB_PAGE,
  },
  // The page, whole: its words are all that a person sees on it.
  page: {
    tags: ['context'],
    about: 'The page a tab shows, with all that is on it, or a named page of the project.',
    example: 'ensure no "Error" Match in the Page',
    roles: [],
    css: TAB_PAGE,
    where: 'anywhere',
    routes: [],
    members: {
      title: {
        read: 'builtin:title',
        kind: 'text',
        alone: 'Page',
        about: 'The title of the page, as its tab shows it.',
        example: 'ensure the title is "Checkout"',
      },
      url: {
        read: 'builtin:url',
        kind: 'text',
        alone: 'Page',
        about: 'The address of the page.',
        example: 'ensure the url contains "/cart"',
      },
    },
  },
  // The root: what does not live on a screen says `base: 'thing'` and so is not `placed`.
  thing: {
    about: 'Anything a step can name, on a screen or not: the root of the element types. It carries no tag.',
    example: 'for every Thing in {{orders}}:',
    roles: [],
    members: {
      count: {
        read: 'builtin:count',
        kind: 'integer',
        about: 'How many there are of what the line names.',
        example: `ensure the Rows' count is 3`,
      },
    },
  },
  // ---- Buttons a person names by their look (hidden names allowed, logged) ----
  'hamburger button': lookButton('menu', ['menu button', 'nav toggle', 'hamburger'], {
    about: 'The button with three lines that opens the menu.',
    example: 'click the Hamburger Button',
  }),
  'more button': lookButton(
    'more',
    ['kebab', 'kebab button', 'three dots button', 'overflow button', 'ellipsis button', 'meatball button'],
    {
      about: 'The button with three dots that shows more actions.',
      example: 'click the More Button in the Row containing "Ada"',
    },
  ),
  // Data elements, in the global profile: found inside a value (`the Data Row
  // containing "Ada" in {{users}}`), never on the page; the container defines its split.
  'data table': {
    about: 'A table of data handed to the step, read like a table on the page.',
    example: 'for every Data Row in the Data Table:',
    roles: [],
    css: 'pb-data-element',
    base: 'thing',
    routes: [],
  },
  'data row': {
    about: 'One row of data handed to the step.',
    example: 'for every Data Row in {{orders}}:',
    roles: [],
    css: 'pb-data-element',
    base: 'thing',
    routes: [],
  },
  'data cell': {
    about: 'One value of a data row.',
    example: 'ensure the "status" Data Cell of the 1st Data Row is "open"',
    roles: [],
    css: 'pb-data-element',
    base: 'thing',
    routes: [],
  },
  // The fallback for unknown type names: a type like any other,
  // listed as "Custom *"; `$tag` is the typed name as a custom tag (Order Card: order-card).
  'custom *': {
    about: 'An element with a tag name of its own (a web component), named by that tag.',
    example: 'click the Custom Date-Picker',
    roles: [],
    css: '$tag',
    routes: ['on it', 'linked', ...LINKED_NAME],
  },
  // Close Button's clues are the drawn glyph, the word, an icon library's class and a whole `x`
  // class token on a real button; the close action looks for it.
  'close button': lookButton('close', ['close icon', 'x button'], {
    about: 'The button, often an X, that closes something.',
    example: 'click the Close Button in the Dialog',
    lookTokens: ['x'],
  }),
  // Dismiss is its own type, not another name of Close Button.
  'dismiss button': lookButton('dismiss', ['dismiss icon'], {
    about: 'The button that dismisses a message.',
    example: 'click the Dismiss Button in the Toast',
  }),
  'back button': lookButton('back', [], {
    about: 'The button that goes back, often an arrow to the left.',
    example: 'click the Back Button',
  }),
  'add button': lookButton('add', ['plus button'], {
    about: 'The button, often a plus, that adds something.',
    example: 'click the Add Button in the "Tags" Section',
  }),
  'remove button': lookButton('remove', ['minus button'], {
    about: 'The button, often a minus, that removes something.',
    example: 'click the Remove Button in the Row containing "Ada"',
  }),
  'edit button': lookButton('edit', ['pencil button', 'pencil'], {
    about: 'The button, often a pencil, that edits something.',
    example: 'click the Edit Button in the "Address" Card',
  }),
  'delete button': lookButton('delete', ['trash button', 'bin button', 'trash'], {
    about: 'The button, often a bin, that deletes something.',
    example: 'click the Delete Button in the Row containing "Old"',
  }),
  'search button': lookButton('search', ['magnifier'], {
    about: 'The button, often a magnifier, that searches.',
    example: 'click the Search Button',
  }),
  'filter button': lookButton('filter', ['funnel'], {
    about: 'The button, often a funnel, that filters.',
    example: 'click the Filter Button',
  }),
  'sort button': lookButton('sort', [], {
    about: 'The button that sorts.',
    example: 'click the Sort Button',
  }),
  'settings button': lookButton('settings', ['gear', 'cog', 'gear button'], {
    about: 'The button, often a gear, that opens settings.',
    example: 'click the Settings Button',
  }),
  'refresh button': lookButton('refresh', ['reload button'], {
    about: 'The button that reloads what is shown.',
    example: 'click the Refresh Button',
  }),
  'download button': lookButton('download', [], {
    about: 'The button that downloads a file.',
    example: 'click the Download Button in the Row containing "Invoice"',
  }),
  'upload button': lookButton('upload', [], {
    tags: ['attachable'],
    about: 'The button that uploads a file.',
    example: 'click the Upload Button',
  }),
  'share button': lookButton('share', [], {
    about: 'The button that shares something.',
    example: 'click the Share Button',
  }),
  'print button': lookButton('print', [], {
    about: 'The button that prints.',
    example: 'click the Print Button',
  }),
  'copy button': lookButton('copy', [], {
    about: 'The button that copies something.',
    example: 'click the Copy Button near the "Code" Text',
  }),
  'info button': lookButton('info', ['i icon'], {
    about: 'The button, often an i, that shows more information.',
    example: 'click the Info Button',
  }),
  'help button': lookButton('help', ['question mark'], {
    about: 'The button, often a question mark, that offers help.',
    example: 'click the Help Button',
  }),
  'notifications button': lookButton('bell', ['bell'], {
    about: 'The button, often a bell, that shows notifications.',
    example: 'click the Notifications Button',
  }),
  'user menu': lookButton('user', ['profile button'], {
    about: "The button with the person's picture or name that opens their menu.",
    example: 'click the User Menu',
  }),
  'home button': lookButton('home', [], {
    about: 'The button, often a house, that goes home.',
    example: 'click the Home Button',
  }),
  'calendar button': lookButton('calendar', ['date picker button'], {
    about: 'The button that opens a calendar to pick a date.',
    example: 'click the Calendar Button near the "Delivery" Date Box',
  }),
  'show password button': lookButton('eye', ['eye button'], {
    about: 'The button, often an eye, that shows a hidden password.',
    example: 'click the Show Password Button',
  }),
  'favourite button': lookButton('star', ['favorite button', 'star button'], {
    about: 'The button, often a star, that marks a favourite.',
    example: 'click the Favourite Button in the Card containing "Red Shoes"',
  }),
  'like button': lookButton('heart', ['heart button'], {
    about: 'The button, often a heart, that likes something.',
    example: 'click the Like Button',
  }),
  'drag handle': lookButton('drag', ['grip'], {
    innermost: true,
    tags: ['draggable'],
    about: 'The grip that drags an item to a new place.',
    example: 'drag the Drag Handle in the Row containing "Ada" to the 1st Row',
    roles: [],
    css: '[draggable="true"], [class*="drag" i], [class*="grip" i], [class*="handle" i], [aria-roledescription*="drag" i]',
  }),
  'play button': lookButton('play', [], {
    about: 'The button that plays.',
    example: 'click the Play Button',
  }),
  'pause button': lookButton('pause', [], {
    about: 'The button that pauses.',
    example: 'click the Pause Button',
  }),
  'stop button': lookButton('stop', [], {
    about: 'The button that stops.',
    example: 'click the Stop Button',
  }),
  'maximize button': lookButton('maximize', ['maximise button'], {
    about: 'The button that makes a window as big as the screen.',
    example: 'click the Maximize Button',
  }),
  'minimize button': lookButton('minimize', ['minimise button'], {
    about: 'The button that hides a window to the taskbar.',
    example: 'click the Minimize Button',
  }),
};

/**
 * What changed in a shipped type since the version a project's reference may have been made against
 * (principle 20): the upgrade check says it beside the type. Nothing is published yet, so there is
 * nothing a reference could have been made before.
 */
export const CATALOG_CHANGES: { version: string; type: string; change: string }[] = [];
