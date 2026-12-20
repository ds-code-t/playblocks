// The surface given by a driver acting by ref, from outside: desktops, remote machines and the
// Workbench's `step`. Input goes to the driver as gestures, in the host's turn (the desktop lock).
import { type Driver, type Gesture, gestureKind } from '../driver/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { getCategory } from '../element-types/index.ts';
import { MARKER_TYPE, markersIn, type Snapshot, type SNode, stateOk, stateWay } from '../snapshot/index.ts';
import type { StepAction, Target } from './grammar.ts';
import type { PageControls, Seen, Surface } from './surface.ts';

/** What the adapter needs of the host a sentence runs on. */
interface DriverSide {
  driver: Driver;
  kind: 'browser' | 'desktop';
  page?: {
    goto(u: string): Promise<unknown>;
    goBack(): Promise<unknown>;
    goForward(): Promise<unknown>;
    reload(): Promise<unknown>;
  };
  snap(): Promise<Snapshot>;
  input<T>(fn: () => Promise<T>): Promise<T>;
}

/** What the adapter is given by the runner: its finding by the snapshot engine, and the context in force. */
interface Finding {
  each(a: StepAction, thing: Target, visit: (n: SNode) => Promise<unknown>): Promise<void>;
  /** The element as it is when it may take a gesture (a disabled one is waited for until it is enabled). */
  ready(n: SNode, g: Gesture): Promise<SNode>;
  /** How many elements a thing names in a fresh snapshot. */
  count(a: StepAction, thing: Target): Promise<number>;
  /** The context's element (`in the "Notes" Textbox, …`), if any. */
  root(): Promise<SNode | undefined>;
  /** The elements a thing names in a fresh snapshot, in the mode given. */
  now(a: StepAction, thing: Target, mode?: 'human' | 'full'): Promise<SNode[]>;
  /** The same element in a fresh snapshot, and that snapshot; undefined when it is gone. */
  again(n: SNode): Promise<{ snap: Snapshot; node: SNode } | undefined>;
  /** The first element inside one that a query names. */
  inside(n: SNode, q: string): Promise<SNode | undefined>;
  /** Whether an element is one of these types (the first that it is), in a fresh snapshot. */
  isA(n: SNode, types: readonly string[]): Promise<string | undefined>;
}

/** The roles of an element a person types in. */
const TAKES_TEXT = new Set(['textbox', 'searchbox', 'combobox', 'spinbutton']);

/** The driver's surface. */
export function driverSurface(h: DriverSide, finding: Finding): Surface<SNode> {
  const page = h.page;
  const controls: PageControls | undefined = page && {
    goto: (u) => page.goto(u),
    back: () => page.goBack(),
    forward: () => page.goForward(),
    reload: () => page.reload(),
  };
  return {
    level: 'outside',
    tags: h.kind === 'desktop' ? ['desktop', systemTag()] : ['browser'],
    frame: () => h.snap(),
    each: finding.each,
    count: finding.count,
    now: finding.now,
    async seen(n) {
      const got = await finding.again(n);
      return got && seenOf(got.snap, got.node);
    },
    inside: finding.inside,
    isA: finding.isA,
    async where() {
      const meta = (await h.snap()).file.meta;
      return { url: String(meta?.url ?? ''), title: String(meta?.title ?? '') };
    },
    async input(at, g) {
      // A disabled element takes no input: it is waited for, as Playwright waits on a page, rather
      // than a press reported that did nothing (the form behind an open message box is disabled).
      const n = at && (await finding.ready(at, g));
      noteInput(h.kind, g, n?.box);
      await h.input(() => h.driver.act(n?.ref ?? 'page', g));
    },
    async drag(from, to, path) {
      const drag = h.driver.drag?.bind(h.driver);
      if (!drag) throw new PbError('E_UNSUPPORTED', `this ${h.kind} driver cannot drag`);
      await h.input(() =>
        drag(from.ref, 'by' in to ? { dx: to.by.x, dy: to.by.y, path } : { ref: to.ref, path }),
      );
    },
    look: async (n) => {
      const field = TAKES_TEXT.has(n.role);
      return {
        role: n.role,
        states: field ? [...n.states, 'editable'] : n.states,
        ...(n.value !== undefined ? { value: n.value } : {}),
        // What a person reads: a field's value, a label's caption (a WinForms label named "Status"
        // shows "Ready"), else the element's name, else its text.
        text: (field ? (n.value ?? '') : n.role === 'text' ? n.text || n.name : n.name || n.text).trim(),
      };
    },
    // Finding an element revealed it already: scrolled into view, what covered it put away.
    show: async () => {},
    async here() {
      const n = await finding.root();
      return n && TAKES_TEXT.has(n.role) ? n : undefined;
    },
    ...(controls ? { page: controls } : {}),
  };
}

/** What a person sees of an element, as the snapshot has it. */
function seenOf(snap: Snapshot, n: SNode): Seen {
  const field = TAKES_TEXT.has(n.role);
  // The step's read holds every value in full, a secret field's too; the kept frame masks and cuts.
  const value = snap.heldValue(n);
  return {
    tag: n.tag,
    // A text field's text is what is typed in it.
    text: (n.text || (field ? (value ?? '') : '')).trim(),
    ...(field ? { held: value ?? '' } : {}),
    ...(value !== undefined ? { value } : {}),
    ...(n.states.includes('expanded')
      ? { expanded: true }
      : n.states.includes('collapsed')
        ? { expanded: false }
        : {}),
    top: !snap.ancestors(n).some((x) => x.role === 'window'),
    why: async () => n.why,
    // A type's own way of a state, by the variant the element matches first, as on a page.
    state: async (word, type) => stateOk(n, word, stateWay(snap, type)(word, n)),
    attribute: async (name) => n.el.getAttribute(name),
    options: async () =>
      snap.nodes
        .filter((o) => o.role === 'option' && snap.ancestors(o).includes(n))
        .map((o) => o.name || o.text),
    markers: async (kind) => markersIn(snap, n, kind, getCategory(MARKER_TYPE[kind])?.css),
  };
}

/** The tag of the system a desktop runs on. */
function systemTag(): string {
  return process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
}

/** Input on a desktop goes into the run's timeline (a page's own feed records a browser's). */
function noteInput(kind: string, g: Gesture, box?: { x: number; y: number; w: number; h: number }): void {
  if (kind !== 'desktop') return;
  recordEvent({
    type: 'input',
    sub: gestureKind(g),
    t: Date.now(),
    ...(box ? { x: Math.round(box.x + box.w / 2), y: Math.round(box.y + box.h / 2) } : {}),
    ...('keys' in g ? { key: g.keys } : {}),
    ...('text' in g ? { chars: g.text.length } : {}),
  });
}
