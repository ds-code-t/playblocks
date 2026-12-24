// UI Automation tree shape and conversion into the canonical markup.
import { valueMarks } from '../driver/index.ts';
import type { HeldRead } from '../snapshot/index.ts';

/** One UI Automation element as dumped by a backend. Rectangles are screen pixels [x, y, w, h]. */
export interface UiaNode {
  type: string;
  name?: string;
  automationId?: string;
  className?: string;
  /** UI Automation's own word for the kind, in the system's language ("check box"). */
  localType?: string;
  rect?: [number, number, number, number];
  enabled?: boolean;
  offscreen?: boolean;
  focused?: boolean;
  toggle?: 'On' | 'Off' | 'Indeterminate';
  expand?: 'Collapsed' | 'Expanded' | 'PartiallyExpanded' | 'LeafNode';
  /** A window's visual state (WindowPattern), for minimized and maximized. */
  winState?: 'Normal' | 'Minimized' | 'Maximized';
  value?: string;
  password?: boolean;
  selected?: boolean;
  /** Scroll pattern: percentages (-1 when not scrollable) and view sizes in percent. */
  scroll?: { h: number; v: number; hView: number; vView: number };
  runtimeId: string;
  children?: UiaNode[];
  /** On the root: how the helper fetched the tree ("cache" in one request, or "walk"). */
  bulk?: string;
  /** On the root: whether UI Automation's client-side providers loaded, or why not. */
  providers?: string;
  /** What the helper left out here: "children" (over its budget). */
  cut?: string;
  /** The MSAA role of a bare Pane's window (oleacc accRole), when the helper could read it. */
  msaaRole?: number;
  /** A label's own window text (WM_GETTEXT), when it differs from its accessible name. */
  winText?: string;
}

interface TagSpec {
  tag: string;
  attrs?: Record<string, string>;
  /** Put the name in as text content too (so text queries work). */
  text?: boolean;
  void?: boolean;
}

const MAP: Record<string, TagSpec> = {
  Window: { tag: 'pb-window' },
  // Not a UI Automation type: the Mac and Linux backends' dialogs and sheets.
  Dialog: { tag: 'pb-window', attrs: { role: 'dialog' } },
  Pane: { tag: 'pb-pane' },
  Group: { tag: 'pb-pane', attrs: { role: 'group' } },
  Custom: { tag: 'pb-pane' },
  Button: { tag: 'button', text: true },
  SplitButton: { tag: 'button', text: true },
  Edit: { tag: 'input', attrs: { type: 'text' }, void: true },
  Document: { tag: 'textarea' },
  Text: { tag: 'pb-text', text: true },
  CheckBox: { tag: 'input', attrs: { type: 'checkbox' }, void: true },
  RadioButton: { tag: 'input', attrs: { type: 'radio' }, void: true },
  ComboBox: { tag: 'pb-pane', attrs: { role: 'combobox' } },
  List: { tag: 'pb-pane', attrs: { role: 'listbox' } },
  ListItem: { tag: 'pb-pane', attrs: { role: 'option' }, text: true },
  Menu: { tag: 'pb-menu' },
  MenuBar: { tag: 'pb-menubar' },
  MenuItem: { tag: 'pb-menuitem', text: true },
  Tree: { tag: 'pb-tree' },
  TreeItem: { tag: 'pb-treeitem', text: true },
  Tab: { tag: 'pb-tablist' },
  TabItem: { tag: 'pb-tab', text: true },
  Hyperlink: { tag: 'a', attrs: { href: '#' }, text: true },
  Image: { tag: 'img', void: true },
  StatusBar: { tag: 'pb-statusbar' },
  ToolBar: { tag: 'pb-toolbar' },
  TitleBar: { tag: 'pb-titlebar' },
  ScrollBar: { tag: 'pb-scrollbar' },
  Slider: { tag: 'input', attrs: { type: 'range' }, void: true },
  Spinner: { tag: 'input', attrs: { type: 'number' }, void: true },
  ProgressBar: { tag: 'progress' },
  Table: { tag: 'table' },
  DataGrid: { tag: 'pb-pane', attrs: { role: 'grid' } },
  DataItem: { tag: 'pb-pane', attrs: { role: 'row' }, text: true },
  Header: { tag: 'pb-pane', attrs: { role: 'row' } },
  HeaderItem: { tag: 'pb-pane', attrs: { role: 'columnheader' }, text: true },
  // Not UI Automation types: what a Custom element's own type word says (a Windows Forms
  // DataGridView's rows and cells come through MSAA as Custom, "row" and "cell").
  Row: { tag: 'pb-pane', attrs: { role: 'row' } },
  Cell: { tag: 'pb-pane', attrs: { role: 'cell' }, text: true },
  RowHeader: { tag: 'pb-pane', attrs: { role: 'rowheader' }, text: true },
  Separator: { tag: 'hr', void: true },
  ToolTip: { tag: 'pb-text', attrs: { role: 'tooltip' }, text: true },
  Thumb: { tag: 'pb-pane' },
  Calendar: { tag: 'pb-pane', attrs: { role: 'grid' } },
  AppBar: { tag: 'pb-toolbar' },
};

/**
 * A classic Win32 or Windows Forms control that UI Automation reports only as a Pane (no
 * client-side provider loaded, or an old framework), typed from its window class:
 * WindowsForms10.BUTTON.app.0... is a Button, EDIT an Edit, and so on.
 */
const CLASS_TYPES: [RegExp, string][] = [
  [/(^|\.)BUTTON(\.|$)/i, 'Button'],
  [/(^|\.)(EDIT|RichEdit\w*)(\.|$)/i, 'Edit'],
  [/(^|\.)COMBOBOX(\.|$)/i, 'ComboBox'],
  [/(^|\.)LISTBOX(\.|$)/i, 'List'],
  [/(^|\.)STATIC(\.|$)/i, 'Text'],
  [/(^|\.)SysTabControl32(\.|$)/i, 'Tab'],
  [/(^|\.)msctls_trackbar32(\.|$)/i, 'Slider'],
  [/(^|\.)msctls_progress32(\.|$)/i, 'ProgressBar'],
  [/(^|\.)SysListView32(\.|$)/i, 'List'],
  [/(^|\.)SysTreeView32(\.|$)/i, 'Tree'],
];

/**
 * MSAA roles (oleacc's accRole on the control's window), a second opinion for bare Panes (Windows Forms
 * BUTTON panes have no Toggle pattern and owner-draw style bits, but MSAA says check box 44, radio
 * button 45, push button 43).
 */
const MSAA_TYPES: Record<number, string> = {
  12: 'MenuItem',
  20: 'Group',
  24: 'Table',
  30: 'Hyperlink',
  33: 'List',
  34: 'ListItem',
  35: 'Tree',
  36: 'TreeItem',
  37: 'TabItem',
  40: 'Image',
  41: 'Text',
  42: 'Edit',
  43: 'Button',
  44: 'CheckBox',
  45: 'RadioButton',
  46: 'ComboBox',
  48: 'ProgressBar',
  51: 'Slider',
  52: 'Spinner',
  60: 'Tab',
};

/** The type to read a node as: its own, or for a bare Pane, what MSAA or its window class says. */
function effectiveType(
  n: Pick<UiaNode, 'type' | 'className' | 'localType' | 'toggle' | 'msaaRole' | 'name'>,
): string {
  // A Custom element names its kind in its own type word: a grid's "row" and "cell". Some DataGridViews
  // leave the localized type blank and put the kind in the name: "Row N" is a row, "Item Row N" a cell.
  if (n.type === 'Custom') {
    const local = LOCAL_TYPES[(n.localType ?? '').toLowerCase()];
    if (local) return local;
    if (n.name && /^Row \d+$/.test(n.name)) return 'Row';
    if (n.name && /^.+ Row \d+$/.test(n.name)) return 'Cell';
    return n.type;
  }
  if (n.type !== 'Pane') return n.type;
  // UI Automation's own word, when it has a better one than "pane" (English systems).
  const local = LOCAL_TYPES[(n.localType ?? '').toLowerCase()];
  if (local) return local;
  const msaa = n.msaaRole ? MSAA_TYPES[n.msaaRole] : undefined;
  if (msaa) return msaa;
  if (!n.className) return n.type;
  for (const [re, t] of CLASS_TYPES)
    if (re.test(n.className))
      // A Win32 BUTTON that toggles is a check box (radio buttons say so in their local type).
      return t === 'Button' && n.toggle ? 'CheckBox' : t;
  return n.type;
}

const LOCAL_TYPES: Record<string, string> = {
  button: 'Button',
  'check box': 'CheckBox',
  'radio button': 'RadioButton',
  edit: 'Edit',
  'combo box': 'ComboBox',
  text: 'Text',
  tab: 'Tab',
  'tab item': 'TabItem',
  slider: 'Slider',
  list: 'List',
  'list item': 'ListItem',
  table: 'Table',
  'data grid': 'DataGrid',
  row: 'Row',
  cell: 'Cell',
  'column header': 'HeaderItem',
  'row header': 'RowHeader',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escA = (s: string) => esc(s).replace(/"/g, '&quot;');

function pathStep(n: UiaNode, siblings: UiaNode[]): string {
  if (n.automationId) return `${n.type}[@AutomationId='${n.automationId}']`;
  if (n.name) return `${n.type}[@Name='${n.name}']`;
  const same = siblings.filter((s) => s.type === n.type);
  return same.length > 1 ? `${n.type}[${same.indexOf(n) + 1}]` : n.type;
}

/**
 * The refs of a desktop window's snapshots, kept across them. With live ids (UI Automation's runtime
 * id, `42.330210.4.12`) an element keeps its number while it lives, so the same element has the same
 * ref in every snapshot; an element gone from a snapshot loses its number, and a number is never
 * given again, so an old ref never names another element. Without live ids every element of a
 * snapshot gets a new number.
 */
export class RuntimeRefs {
  readonly live: boolean;
  #next = 0;
  #byId = new Map<string, number>();

  constructor(opts: { live?: boolean } = {}) {
    this.live = opts.live ?? true;
  }

  /** Number one snapshot: `ref` for each element in walk order, then `done` to keep the numbers. */
  begin(): { ref(runtimeId: string): string; done(): void } {
    const now = new Map<string, number>();
    return {
      ref: (id) => {
        // An id met twice in one tree is two elements to the snapshot: the second gets a number of its own.
        let k = this.live && id && !now.has(id) ? this.#byId.get(id) : undefined;
        if (k === undefined) k = this.#next++;
        if (this.live && id && !now.has(id)) now.set(id, k);
        return `n${k}`;
      },
      done: () => {
        this.#byId = now;
      },
    };
  }
}

export interface ConvertResult {
  html: string;
  /** What the markup cuts, in full, for the step that read the window. */
  held: HeldRead;
  /** Ref -> runtime id, for acting on elements later. */
  refs: Map<string, string>;
  /** Ref -> screen rectangle. */
  rects: Map<string, [number, number, number, number]>;
  viewport: { width: number; height: number };
  origin: [number, number];
}

/**
 * Convert a UI Automation window tree into canonical markup with capture attributes. `ids` keeps the
 * refs of the window's snapshots (a driver keeps one); without it the refs are numbered in walk order.
 */
export function uiaToMarkup(root: UiaNode, ids: RuntimeRefs = new RuntimeRefs()): ConvertResult {
  const [ox, oy, ww, wh] = root.rect ?? [0, 0, 1280, 720];
  const refs = new Map<string, string>();
  const rects = new Map<string, [number, number, number, number]>();
  const held: HeldRead = { values: new Map(), drawn: new Map() };
  const number = ids.begin();
  const out: string[] = [];
  const walk = (n: UiaNode, path: string, siblings: UiaNode[]) => {
    // A message box or other classic dialog box (#32770) inside the app's window is a dialog, so
    // "accept/dismiss the Dialog" finds it.
    // The app's own top window is never one: answering it would close the app.
    const eff = n !== root && n.type === 'Window' && n.className === '#32770' ? 'Dialog' : effectiveType(n);
    const spec = MAP[eff] ?? { tag: 'pb-pane' };
    const ref = number.ref(n.runtimeId);
    refs.set(ref, n.runtimeId);
    const myPath = `${path}/${pathStep(n, siblings)}`;
    const a: string[] = [`data-pb-id="${ref}"`];
    for (const [k, v] of Object.entries(spec.attrs ?? {})) a.push(`${k}="${escA(v)}"`);
    // A window inside the app's tree is a window of its own the app owns (a message box): Windows
    // places it on the screen, often outside the app's window.
    if (n !== root && n.type === 'Window') a.push('data-pb-own-window="1"');
    // Classifiers (found by the corpus's real dumps):
    // - a classic Win32 combo box (a Pane typed by its class) has its selected text as its UIA name:
    //   that is its value, and the label beside it names it;
    // - a name ends with the colon of the label it was taken from ("Font :"): a person leaves it out.
    let name = n.name;
    let value = n.value;
    if (eff === 'ComboBox' && n.type !== 'ComboBox' && value === undefined && name) {
      value = name;
      name = '';
    }
    // A grid cell's own name is made up ("Name Row N", "Item Row N"): what it shows is its value.
    if (eff === 'Cell' && value && (!name || /\bRow \d+$/.test(name))) {
      name = value;
      value = undefined;
    }
    if (name) name = name.replace(/\s*[:\uff1a]\s*$/, '');
    if (name) a.push(`aria-label="${escA(name)}"`);
    if (n.automationId) a.push(`automationid="${escA(n.automationId)}"`);
    if (n.className) a.push(`class="${escA(n.className)}"`);
    a.push(`data-pb-path="${escA(myPath)}"`);
    // Provenance: the role came from the window class or local type word, not UIA's own type.
    if (eff !== n.type)
      a.push(`data-pb-from="role=${n.msaaRole && MSAA_TYPES[n.msaaRole] === eff ? 'msaa' : 'uia-class'}"`);
    // A rect at the far edge of the coordinate space (-2147483648 in AT-SPI and UIA) means "not
    // laid out": no box, and not on screen (gedit's hidden fullscreen toolbar).
    const nowhere = !!n.rect && (n.rect[0] < -100_000 || n.rect[1] < -100_000);
    if (nowhere) a.push('data-pb-display="none"');
    else if (n.rect && n.rect[2] > 0 && n.rect[3] > 0 && !n.offscreen) {
      rects.set(ref, n.rect);
      a.push(`data-pb-box="${n.rect[0] - ox},${n.rect[1] - oy},${n.rect[2]},${n.rect[3]}"`);
    } else if (n.offscreen && n.rect && n.rect[2] > 0) {
      // Offscreen but laid out (scrolled away): keep the box so reveal can scroll to it.
      rects.set(ref, n.rect);
      a.push(`data-pb-box="${n.rect[0] - ox},${n.rect[1] - oy},${n.rect[2]},${n.rect[3]}"`);
    } else if (!n.offscreen && !n.rect?.some(Boolean)) a.push('data-pb-unplaced="1"');
    if (n.enabled === false) a.push('disabled');
    if (n.focused) a.push('data-pb-focused="1"');
    if (n.toggle) {
      const tick = n.toggle === 'Indeterminate' ? 'mixed' : n.toggle === 'On';
      a.push(`data-pb-checked="${tick}"`);
      if (spec.tag !== 'input') a.push(`aria-checked="${tick}"`);
    }
    if (n.expand === 'Collapsed') a.push('aria-expanded="false"');
    if (n.expand === 'Expanded' || n.expand === 'PartiallyExpanded') a.push('aria-expanded="true"');
    if (n.selected) a.push('aria-selected="true"');
    if (n.winState === 'Minimized') a.push('data-minimized');
    if (n.winState === 'Maximized') a.push('data-maximized');
    if (value !== undefined) {
      const marks = valueMarks(n.password ? '******' : value);
      if (marks.length > 1) held.values.set(ref, value);
      for (const [mark, v] of marks) a.push(`${mark}="${escA(v)}"`);
    }
    if (n.password) a.push('data-pb-secret="1"');
    if (n.cut && !a.some((x) => x.startsWith('data-pb-cut='))) a.push(`data-pb-cut="${escA(n.cut)}"`);
    if (n.scroll && (n.scroll.v >= 0 || n.scroll.h >= 0) && n.rect) {
      const [, , w, h] = n.rect;
      const sh = n.scroll.vView > 0 && n.scroll.vView < 100 ? Math.round((h * 100) / n.scroll.vView) : h;
      const sw = n.scroll.hView > 0 && n.scroll.hView < 100 ? Math.round((w * 100) / n.scroll.hView) : w;
      const st = n.scroll.v > 0 ? Math.round(((sh - h) * n.scroll.v) / 100) : 0;
      const sl = n.scroll.h > 0 ? Math.round(((sw - w) * n.scroll.h) / 100) : 0;
      a.push(`data-pb-ov="auto" data-pb-scroll="${sl},${st},${sw},${sh},${w},${h}"`);
    }
    // Children of a collapsed item are not on screen; they are reachable by expanding it.
    const kids = n.children ?? [];
    const collapsed = n.expand === 'Collapsed';
    if (collapsed && kids.length) a.push(`aria-controls="pb-c-${ref}"`);
    out.push(`<${spec.tag} ${a.join(' ')}>`);
    if (spec.void) return;
    // A textarea holds raw text in HTML: markup inside it would become its text (a document's
    // scroll bars, once UI Automation's providers load, showed up as Notepad's typed value). Its
    // children go right after it instead.
    if (spec.tag === 'textarea') {
      out.push('</textarea>');
      for (const c of kids) walk(c, myPath, kids);
      return;
    }
    // A label shows its caption; its accessible name ("Status") still names it.
    const caption = n.winText || (eff === 'Cell' ? name : n.name);
    if (spec.text && caption) out.push(esc(caption));
    if (collapsed && kids.length)
      out.push(`<pb-pane id="pb-c-${ref}" data-pb-id="w${ref}" data-pb-display="none">`);
    for (const c of kids) walk(c, myPath, kids);
    if (collapsed && kids.length) out.push('</pb-pane>');
    out.push(`</${spec.tag}>`);
  };
  walk(root, '', [root]);
  number.done();
  return { html: out.join(''), held, refs, rects, viewport: { width: ww, height: wh }, origin: [ox, oy] };
}
