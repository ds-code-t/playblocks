// macOS accessibility (AX) elements into the UI Automation shape every desktop driver reads.
import type { UiaNode } from '../driver-windows/index.ts';

/** One element as the Mac helper dumps it (System Events' UI element properties). */
export interface AxNode {
  id: string;
  /** AXButton, AXTextField, ... */
  role: string;
  subrole?: string;
  title?: string;
  description?: string;
  /** AXValue as text (a check box's 0 or 1, a field's text). */
  value?: string;
  identifier?: string;
  rect?: [number, number, number, number];
  enabled?: boolean;
  focused?: boolean;
  selected?: boolean;
  expanded?: boolean;
  children?: AxNode[];
}

const ROLES: Record<string, string> = {
  AXWindow: 'Window',
  AXSheet: 'Dialog',
  AXDrawer: 'Pane',
  AXButton: 'Button',
  AXMenuButton: 'Button',
  AXDisclosureTriangle: 'Button',
  AXTextField: 'Edit',
  AXSearchField: 'Edit',
  AXComboBox: 'ComboBox',
  AXPopUpButton: 'ComboBox',
  AXTextArea: 'Document',
  AXStaticText: 'Text',
  AXHeading: 'Text',
  AXCheckBox: 'CheckBox',
  AXRadioButton: 'RadioButton',
  AXList: 'List',
  AXTable: 'DataGrid',
  AXOutline: 'Tree',
  AXRow: 'DataItem',
  AXCell: 'DataItem',
  AXColumn: 'Pane',
  AXMenuBar: 'MenuBar',
  AXMenuBarItem: 'MenuItem',
  AXMenu: 'Menu',
  AXMenuItem: 'MenuItem',
  AXTabGroup: 'Tab',
  AXLink: 'Hyperlink',
  AXImage: 'Image',
  AXSlider: 'Slider',
  AXIncrementor: 'Spinner',
  AXProgressIndicator: 'ProgressBar',
  AXBusyIndicator: 'ProgressBar',
  AXToolbar: 'ToolBar',
  AXScrollBar: 'ScrollBar',
  AXSplitter: 'Separator',
  AXHelpTag: 'ToolTip',
  AXGroup: 'Group',
  AXScrollArea: 'Pane',
  AXSplitGroup: 'Pane',
  AXLayoutArea: 'Pane',
  AXApplication: 'Pane',
  AXDockItem: 'Button',
};

/** Convert a dumped AX tree. Radio buttons in a tab group are its tabs; a dialog subrole is a dialog. */
export function axToUia(n: AxNode, parent?: AxNode): UiaNode {
  let type = ROLES[n.role] ?? 'Pane';
  if (n.role === 'AXRadioButton' && parent?.role === 'AXTabGroup') type = 'TabItem';
  if (n.role === 'AXWindow' && /Dialog|SystemDialog|FloatingWindow/.test(n.subrole ?? '')) type = 'Dialog';
  if (n.role === 'AXTextField' && n.subrole === 'AXSecureTextField') type = 'Edit';
  if (n.role === 'AXRow' && parent?.role === 'AXOutline') type = 'TreeItem';
  // A button with neither title nor description (macOS 26 Calculator's digits, seen on a real Mac
  // 2026-12-05) is named from its identifier, in words: "Seven", "AllClear" -> "All Clear".
  const fromId =
    type === 'Button' && n.identifier && !/^_|\d{3,}|[-_]/.test(n.identifier)
      ? n.identifier.replace(/([a-z])([A-Z])/g, '$1 $2')
      : undefined;
  const name = n.title || n.description || (type === 'Text' ? n.value : undefined) || fromId;
  const toggle = type === 'CheckBox' || type === 'RadioButton' || type === 'TabItem';
  const out: UiaNode = {
    type,
    runtimeId: n.id,
    ...(name ? { name } : {}),
    ...(n.identifier ? { automationId: n.identifier } : {}),
    ...(n.rect ? { rect: n.rect } : {}),
    enabled: n.enabled !== false,
    ...(n.focused ? { focused: true } : {}),
    ...(toggle && type !== 'TabItem' ? { toggle: n.value === '1' ? ('On' as const) : ('Off' as const) } : {}),
    ...(type === 'TabItem' && n.value === '1' ? { selected: true } : {}),
    ...(n.selected ? { selected: true } : {}),
    ...(n.expanded !== undefined
      ? { expand: n.expanded ? ('Expanded' as const) : ('Collapsed' as const) }
      : {}),
    ...(n.value !== undefined && !toggle && type !== 'Text' ? { value: n.value } : {}),
    ...(n.subrole === 'AXSecureTextField' ? { password: true } : {}),
  };
  if (n.children?.length) out.children = n.children.map((c) => axToUia(c, n));
  return out;
}
