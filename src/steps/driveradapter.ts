// The surface given by a driver acting by ref, from outside: desktops, remote machines and the
// Workbench's `step`. Input goes to the driver as gestures, in the host's turn (the desktop lock).
import { type Driver, type Gesture, gestureKind } from '../driver/index.ts';
import { recordEvent } from '../records/index.ts';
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

/** The driver's surface; `each` is the runner's finding by the snapshot engine. */
export function driverSurface(
  h: DriverSide,
  each: (a: StepAction, thing: Target, visit: (n: SNode) => Promise<unknown>) => Promise<void>,
): Surface<SNode> {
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
    each,
    async input(at, g) {
      noteInput(h.kind, g, at?.box);
      await h.input(() => h.driver.act(at?.ref ?? 'page', g));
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
