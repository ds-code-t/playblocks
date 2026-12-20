// The surface given by a driver acting by ref, from outside: desktops, remote machines and the
// Workbench's `step`. Input goes to the driver as gestures, in the host's turn (the desktop lock).
import { type Driver, type Gesture, gestureKind } from '../driver/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import type { Snapshot, SNode } from '../snapshot/index.ts';
import type { StepAction, Target } from './grammar.ts';
import type { PageControls, Surface } from './surface.ts';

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
  /** The context's element (`in the "Notes" Textbox, …`), if any. */
  root(): Promise<SNode | undefined>;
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
    async input(at, g) {
      noteInput(h.kind, g, at?.box);
      await h.input(() => h.driver.act(at?.ref ?? 'page', g));
    },
    async drag(from, to, path) {
      const drag = h.driver.drag?.bind(h.driver);
      if (!drag) throw new PbError('E_UNSUPPORTED', `this ${h.kind} driver cannot drag`);
      await h.input(() =>
        drag(from.ref, 'by' in to ? { dx: to.by.x, dy: to.by.y, path } : { ref: to.ref, path }),
      );
    },
    look: async (n) => ({
      role: n.role,
      states: n.states,
      ...(n.value !== undefined ? { value: n.value } : {}),
    }),
    // Finding an element revealed it already: scrolled into view, what covered it put away.
    show: async () => {},
    async here() {
      const n = await finding.root();
      return n && TAKES_TEXT.has(n.role) ? n : undefined;
    },
    ...(controls ? { page: controls } : {}),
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
