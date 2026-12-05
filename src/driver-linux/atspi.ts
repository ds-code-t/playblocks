// AT-SPI (Linux accessibility) elements into the UI Automation shape every desktop driver reads.
import type { UiaNode } from '../driver-windows/index.ts';

/** One element as the AT-SPI helper dumps it. */
export interface AtspiNode {
  id: string;
  role: string;
  name?: string;
  description?: string;
  /** [x, y, w, h] in screen pixels. */
  rect?: [number, number, number, number];
  states?: string[];
  value?: string;
  children?: AtspiNode[];
  /** What the helper cut here: "children" (over its node budget), "value" (over its length). */
  cut?: string;
}

const ROLES: Record<string, string> = {
  frame: 'Window',
  window: 'Window',
  dialog: 'Dialog',
  alert: 'Dialog',
  'file chooser': 'Dialog',
  'color chooser': 'Dialog',
  'push button': 'Button',
  button: 'Button',
  'toggle button': 'Button',
  'check box': 'CheckBox',
  'check menu item': 'CheckBox',
  'radio button': 'RadioButton',
  'radio menu item': 'RadioButton',
  entry: 'Edit',
  'password text': 'Edit',
  text: 'Edit',
  'spin button': 'Spinner',
  label: 'Text',
  static: 'Text',
  caption: 'Text',
  heading: 'Text',
  paragraph: 'Text',
  'combo box': 'ComboBox',
  list: 'List',
  'list box': 'List',
  'list item': 'ListItem',
  'menu bar': 'MenuBar',
  menu: 'Menu',
  'menu item': 'MenuItem',
  'tear off menu item': 'MenuItem',
  'popup menu': 'Menu',
  'page tab list': 'Tab',
  'page tab': 'TabItem',
  tree: 'Tree',
  'tree table': 'Tree',
  'tree item': 'TreeItem',
  table: 'Table',
  'table row': 'DataItem',
  'table cell': 'DataItem',
  'table column header': 'HeaderItem',
  'column header': 'HeaderItem',
  'table row header': 'HeaderItem',
  link: 'Hyperlink',
  image: 'Image',
  icon: 'Image',
  slider: 'Slider',
  'progress bar': 'ProgressBar',
  'tool bar': 'ToolBar',
  'status bar': 'StatusBar',
  'scroll bar': 'ScrollBar',
  separator: 'Separator',
  'tool tip': 'ToolTip',
  'document text': 'Document',
};

/** Convert a dumped AT-SPI tree. A text field that holds several lines is a document. */
export function atspiToUia(n: AtspiNode, parent?: AtspiNode): UiaNode {
  const st = new Set(n.states ?? []);
  let type = ROLES[n.role] ?? 'Pane';
  if (type === 'Edit' && st.has('multi-line')) type = 'Document';
  // A menu inside the menu bar is what a person clicks to open it: a menu item.
  if (n.role === 'menu' && (parent?.role === 'menu bar' || parent?.role === 'menu')) type = 'MenuItem';
  const shown = st.has('showing') || st.has('visible');
  const out: UiaNode = {
    type,
    runtimeId: n.id,
    ...(n.name ? { name: n.name } : n.description && type !== 'Text' ? { name: n.description } : {}),
    // An element that is not showing (a closed popover's items) is hidden, not somewhere to scroll to.
    ...(n.rect && shown ? { rect: n.rect } : {}),
    enabled: st.has('enabled') || st.has('sensitive'),
    ...(st.has('focused') ? { focused: true } : {}),
    ...(!shown ? { offscreen: true } : {}),
    ...(st.has('checkable') || type === 'CheckBox' || type === 'RadioButton' || n.role === 'toggle button'
      ? { toggle: st.has('checked') || st.has('pressed') ? ('On' as const) : ('Off' as const) }
      : {}),
    ...(st.has('expandable')
      ? { expand: st.has('expanded') ? ('Expanded' as const) : ('Collapsed' as const) }
      : {}),
    ...(st.has('selected') ? { selected: true } : {}),
    ...(n.value !== undefined ? { value: n.value } : {}),
    ...(n.role === 'password text' ? { password: true } : {}),
    ...(n.cut ? { cut: n.cut } : {}),
  };
  // A label's text is its name when it has none.
  if (!out.name && type === 'Text' && n.value) out.name = n.value;
  if (n.children?.length) out.children = n.children.map((c) => atspiToUia(c, n));
  return out;
}
