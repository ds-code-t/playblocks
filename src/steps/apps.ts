// Desktop apps as contexts, exactly like browsers.
//
// `open the "Calculator" App` launches it (owned by the user in context) and puts it in focus;
// `switch to the "Calculator" App` focuses one the test opened, or finds an open window by its
// title; `in the "Calculator" App, ...` acts in it for the rest of the sentence; `in the Root Context,
// ...` acts on the taskbar; `close the App` closes it. {{$APPS}} and {{$APP}} mirror $BROWSERS and
// $BROWSER. There is no separate desktop actor and no desktop-only code object: a phrase means
// the same thing in a browser and in an app (src/steps/ondriver.ts runs it on the app's driver).
//
// Desktop steps take turns, one at a time per machine: every input holds a lock that
// all workers share, and waits while the person is using the machine (shared control).
import { profileDefinitions } from './profiles.ts';
import { networkEnv } from '../config/index.ts';
import { currentSettings } from '../settings/index.ts';
import { withThresholds } from './capture.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve as resolvePath } from 'node:path';
import type { TestInfo } from '@playwright/test';
import { currentTestInfo as currentInfo } from '../data/index.ts';
import { type Driver, type Hands, withHands } from '../driver/index.ts';
import { onTextRows, recordEvent } from '../records/index.ts';
import { later, PbError, toldShort } from '../registry/index.ts';
import { applyOverrides, Snapshot } from '../snapshot/index.ts';
import type { AppRef } from './grammar.ts';
import type { DriverHost } from './finder.ts';
import { appOfFocus, focusHere, goTo, withApp } from './focus.ts';
import { graftPlan } from './graft.ts';
import { windowHolds } from './given.ts';
import { ofWindow } from './pictured.ts';
import { appOf } from './held.ts';
import { keptWindow } from './maskshot.ts';
import { acquire, holdForTest, machineName, useMachineNow } from './lock.ts';
import { BUILT_IN_PROGRAMS } from './programs.ts';
import {
  appMachine,
  browserMachine,
  desktopGate,
  localMachineName,
  machinePlatform,
  remoteDesktopDriver,
} from './remote.ts';

export interface App {
  /** a1, a2, ... in the order the test opened or found them. */
  key: string;
  /** The name the test used ("Calculator"). */
  name: string;
  /** The window's title, as last seen. */
  title?: string;
  /** The program launched (calc.exe), when the test launched it. */
  program?: string;
  /** The taskbar and Start menu ("in the Root Context"). */
  desktop?: boolean;
  /** Launched by the test (closed when it ends), or an open window it found (left open). */
  launched: boolean;
  openedBy: string;
  openedIn?: string;
  pid?: number;
  driver: Driver;
  host: DriverHost;
  /** It is closed, or let go of: it is no app of the test any more. */
  closed?: true;
}

interface AppState {
  /** The apps the test has. Which of them is in focus goes with the steps (`focus.ts`). */
  apps: App[];
  n: number;
}

const states = new WeakMap<object, AppState>();
const NO_TEST = {};

function stateOf(info: TestInfo | undefined): AppState {
  const k = info ?? NO_TEST;
  let s = states.get(k);
  if (!s) {
    s = { apps: [], n: 0 };
    states.set(k, s);
  }
  return s;
}

interface DesktopTarget {
  app?: string;
  window?: string;
  pid?: number;
  desktop?: boolean;
}

type DriverFactory = (t: DesktopTarget) => Promise<Driver & { pid?: number }>;
let factory: DriverFactory | undefined;

/** Replace how app drivers are made (tests): the default is the Windows driver. */
export function setDesktopDriverFactory(f: DriverFactory | undefined): void {
  factory = f;
}

/** A desktop driver attached to an app's window, on this platform's accessibility API. */
export async function makeDriver(t: DesktopTarget): Promise<Driver & { pid?: number }> {
  const d = await makeDriverOn(t);
  // Which way the window was found, and how long it took: the next slow open says why.
  const opened = (d as { opened?: { found?: string; ms?: number } }).opened;
  if (opened) recordEvent({ type: 'appOpened', app: t.app ?? t.window, ...opened });
  // The driver's own notes (a replaced window read again) go to the run log.
  (d as { onNote?: (msg: string) => void }).onNote ??= (msg) =>
    recordEvent({ type: 'log', level: 'info', msg });
  return d;
}

async function makeDriverOn(t0: DesktopTarget): Promise<Driver & { pid?: number }> {
  if (factory) return factory(t0);
  // Remote mode: runOn names a machine; its backend, this computer's desktop driver.
  const rc = await appMachine();
  if (rc) {
    let env: Record<string, string> = {};
    try {
      env = networkEnv(currentSettings().network);
    } catch {}
    return remoteDesktopDriver(rc, t0, env, currentInfo());
  }
  const { WindowsDriver, defaultBackend } = await later(() => import('../driver-windows/index.ts'));
  if (process.env.PLAYBLOCKS_UIA_FIXTURE) return new WindowsDriver(defaultBackend(), t0).attach();
  // The embedded web graft: a launched Electron, WebView2 or Chromium app opens a DevTools
  // port for its own pages, noted in the record. Not on a Mac yet (its helper launches with open).
  const plan =
    t0.app && process.platform !== 'darwin' ? await graftPlan(t0.app).catch(() => undefined) : undefined;
  // Programs PlayBlocks starts get the chosen proxy and certificates through the standard variables
  // (HTTPS_PROXY, NO_PROXY, NODE_EXTRA_CA_CERTS; Java and others included).
  let net: Record<string, string> = {};
  try {
    net = networkEnv(currentSettings().network);
  } catch (e) {
    recordEvent({ type: 'log', level: 'warn', msg: `network: ${(e as Error).message}` });
  }
  const t = plan
    ? { ...t0, args: plan.args, env: { ...net, ...plan.env } }
    : Object.keys(net).length
      ? { ...t0, env: { ...net, ...(t0 as { env?: Record<string, string> }).env } }
      : t0;
  if (plan) recordEvent({ type: 'graft', app: t0.app, port: plan.port, args: plan.args.length > 0 });
  const graft = <D extends { graft?: { port: number } }>(d: D): D => {
    if (plan) d.graft = { port: plan.port };
    return d;
  };
  // One desktop driver; the backend is the platform's accessibility API.
  if (process.platform === 'win32') return graft(await new WindowsDriver(defaultBackend(), t).attach());
  if (process.platform === 'darwin') {
    const { jxaBackend } = await later(() => import('../driver-mac/index.ts'));
    return new WindowsDriver(jxaBackend(), t).attach();
  }
  if (process.platform === 'linux') {
    const { atspiBackend } = await later(() => import('../driver-linux/index.ts'));
    return graft(await new WindowsDriver(atspiBackend(), t).attach());
  }
  throw new PbError('E_UNSUPPORTED', `desktop apps do not run on ${process.platform}`);
}

// ---------- taking turns ----------

const LOCK_DIR = () => process.env.PLAYBLOCKS_DESKTOP_DIR ?? join(tmpdir(), 'playblocks-desktop');
const PERSON_FILE = () => join(LOCK_DIR(), 'person');

/**
 * The person used the machine just now (the Workbench calls this for real input from the person,
 * in shared control). Desktop steps wait until the person has been idle for a moment.
 */
export function notePersonInput(at = Date.now()): void {
  mkdirSync(LOCK_DIR(), { recursive: true });
  writeFileSync(PERSON_FILE(), String(at));
}

function personBusyFor(): number {
  const idle = Number(process.env.PLAYBLOCKS_PERSON_IDLE_MS ?? 2000);
  try {
    const since = Date.now() - statSync(PERSON_FILE()).mtimeMs;
    return since < idle ? idle - since : 0;
  } catch {
    return 0;
  }
}

/** Inside a turn already (a nested call in the same chain of calls shares it). */
const inTurn = new AsyncLocalStorage<boolean>();

/** The machine a driver acts on: another one (remote mode), or this one in whole-run mode; none for this computer. */
const machineOf = (driver: Driver | undefined): string | undefined =>
  (driver as { machine?: string } | undefined)?.machine ?? localMachineName();

/** The desktop a driver acts on: all its apps share one mouse and one keyboard. */
export const desktopOf = (driver: Driver | undefined): string =>
  `desktop:${machineOf(driver) ?? machineName()}`;

/**
 * Give desktop input in turn: one at a time per machine (a lock file every worker shares), and
 * not while the person is using the machine. Nested calls in the same worker share the turn, and the lines of a
 * test that run at once take theirs one after the other (`withHands`).
 */
export async function desktopTurn<T>(fn: (hands: Hands) => Promise<T>, button?: 'down' | 'up'): Promise<T> {
  // The machine the step acts on is the focused app's.
  const driver = focusedApp(currentInfo())?.driver;
  return withHands(
    desktopOf(driver),
    (hands) => (inTurn.getStore() ? fn(hands) : lockedTurn(driver, () => fn(hands))),
    button,
  );
}

async function lockedTurn<T>(driver: Driver | undefined, fn: () => Promise<T>): Promise<T> {
  const maxWait = Number(process.env.PLAYBLOCKS_DESKTOP_WAIT_MS ?? 600_000);
  // Tests take the machine's desktop for the whole test (a lock on the machine, exclusive), so two
  // tests never mix their input; outside a test (the Workbench) one action holds it.
  const ti = currentInfo();
  const [key, remote] = [desktopOf(driver), machineOf(driver)];
  // On a machine, the test's desktop lease is refreshed, or the step fails at once with none reserved.
  if (remote) await desktopGate(ti, remote);
  const held = ti ? undefined : await acquire({ key, slots: 1, maxWait });
  try {
    if (ti) await holdForTest(ti, { key, slots: 1, maxWait });
    // Never while the person is using the machine.
    const start = Date.now();
    for (let busy = personBusyFor(); busy; busy = personBusyFor()) {
      if (Date.now() - start > maxWait)
        throw new PbError(
          'E_TIMEOUT',
          'the person kept using the machine; the desktop step waited its turn too long',
          {
            possibleCause:
              'this may be because the person kept using the machine, and a desktop step waits for its turn',
          },
        );
      await new Promise((r) => setTimeout(r, Math.min(busy, 250)));
    }
    return await inTurn.run(true, fn);
  } finally {
    held?.release();
  }
}

// ---------- apps ----------

function hostFor(app: Omit<App, 'host'>, cwd: string): DriverHost {
  /** The window's tree now, for whoever asks. */
  const read = async (): Promise<Snapshot> => {
    const snap = new Snapshot(withThresholds(applyOverrides(await app.driver.snapshot())));
    windowHolds(appOf(h), snap);
    return snap;
  };
  const h: DriverHost = {
    driver: app.driver,
    kind: 'desktop',
    cwd,
    async snap() {
      const prev = h.last;
      h.last = await read();
      if (prev) await noteDesktopChanges(prev, h.last, read, app).catch(() => undefined);
      const title = h.last.file.meta?.title;
      if (typeof title === 'string' && title) (app as App).title = title;
      return h.last;
    },
    input: (fn, button) => desktopTurn(fn, button),
  };
  return h;
}

/** Desktop roles that mark something appearing on top (a dialog, a menu ...). */
const NOTABLE_DESKTOP = new Set(['dialog', 'alertdialog', 'alert', 'menu', 'tooltip', 'window']);

/**
 * The desktop side of the timeline: what changed in the app's tree
 * between two captures, kept as a delta, and a picture of the window when something notable
 * appeared. Seen at the next capture, not the instant it happened: live UI Automation events
 * are tuned on a real desktop.
 */
async function noteDesktopChanges(
  prev: Snapshot,
  now: Snapshot,
  read: () => Promise<Snapshot>,
  { key: tab, driver }: Pick<App, 'key' | 'driver'>,
): Promise<void> {
  const { windowChanges } = await later(() => import('./appchanges.ts'));
  const { changes, rows } = windowChanges(prev, now);
  if (!changes.length) return;
  recordEvent({ type: 'delta', tab, changes });
  onTextRows(rows);
  const shown = changes.find((c) => c.kind === 'appear' && NOTABLE_DESKTOP.has(c.role));
  if (shown) {
    const { attachPicture } = await later(() => import('./run.ts'));
    // Read beside its picture alone: what appears by then is noted at the next capture, as any change is.
    const pic = await keptWindow({ snap: read, driver }, now);
    const name = () => toldShort(`appeared: ${shown.role} ${shown.name}`, 160);
    await attachPicture(name, pic.png, ofWindow(pic), { tab });
  }
}

/** The app in focus, if an app (not a browser) is in focus. */
export const focusedApp = (info: TestInfo | undefined): App | undefined => appOfFocus(focusHere(info));

export function allApps(info: TestInfo | undefined): { apps: App[]; focus?: App } {
  return { apps: stateOf(info).apps, focus: focusedApp(info) };
}

async function adopt(
  info: TestInfo | undefined,
  t: DesktopTarget,
  o: { name: string; by: string; step?: string; cwd: string; launched: boolean },
): Promise<App> {
  const st = stateOf(info);
  const driver = await makeDriver(t);
  const base = {
    key: `a${++st.n}`,
    name: o.name,
    program: t.app,
    desktop: t.desktop,
    // Launched only when the window is the session's own: a start that ended in a window already
    // open (Windows 11 Notepad adds a tab) attaches to it, and it stays open at the end.
    launched: o.launched && !(driver as { preexisting?: boolean }).preexisting,
    openedBy: o.by,
    openedIn: o.step,
    pid: driver.pid,
    driver,
  };
  const app = base as App;
  app.host = hostFor(app, o.cwd);
  // Reading it once gives its title (for $APPS) and proves the window is there. A window the test
  // launched is read until its tree stops growing: a fresh Notepad shows its tab strip
  // before its menu bar, as a person waits for a window to draw.
  let size = (await app.host.snap()).nodes.length;
  if (o.launched) {
    const end = Date.now() + 3000;
    let same = 0;
    while (same < 2 && Date.now() < end) {
      await new Promise((r) => setTimeout(r, 150));
      const now = (await app.host.snap()).nodes.length;
      same = now === size ? same + 1 : 0;
      size = now;
    }
  }
  st.apps.push(app);
  return app;
}

/**
 * Launch an app and put it in focus. The program is the app's own `program` (data/apps/<name>.yaml),
 * else the built-in name (Notepad, Calculator, ...), else the name itself (a path or an .exe).
 */
export async function openApp(
  info: TestInfo | undefined,
  o: { name: string; program?: string; window?: string; by: string; step?: string; cwd: string },
): Promise<App> {
  // On a machine (remote mode) the built-in names are the machine's platform's, and a path is the
  // machine's own.
  const rc = await appMachine();
  const platform = rc ? machinePlatform(rc) : process.platform;
  // A desktop program's name is looked up in the profiles in force first.
  const own = profileDefinitions('program').find((h) => h.key.toLowerCase() === o.name.toLowerCase());
  // A name the profiles switch off is not looked up: the name is the program.
  const named = own
    ? (own.parts?.[platform] as string | undefined)
    : BUILT_IN_PROGRAMS[platform]?.[o.name.toLowerCase()];
  let program = o.program ?? named ?? o.name;
  // A path in the project (apps/TestApp.exe) is read from the project folder.
  if (!rc && /[\\/]/.test(program) && !isAbsolute(program)) program = resolvePath(o.cwd, program);
  const app = await adopt(
    info,
    { app: program, ...(o.window ? { window: o.window } : {}) },
    { ...o, launched: true },
  );
  switchApp(info, app);
  return app;
}

/** An app the test has, as a line names it: by its name, else by how its window's title begins; or the desktop. */
export function knownApp(info: TestInfo | undefined, { name = '', desktop }: AppRef): App | undefined {
  const { apps } = stateOf(info);
  if (desktop) return apps.find((a) => a.desktop);
  const low = name.toLowerCase();
  return (
    apps.findLast((a) => a.name.toLowerCase() === low) ??
    apps.findLast((a) => (a.title ?? '').toLowerCase().startsWith(low))
  );
}

/**
 * An app by name: one the test has (`knownApp`), else an open window whose title starts with the name
 * (found, not launched: it stays open when the test ends), or the desktop itself.
 */
export async function findApp(
  info: TestInfo | undefined,
  ref: AppRef,
  o: { by: string; step?: string; cwd: string; window?: string },
): Promise<App> {
  const mine = knownApp(info, ref);
  if (mine) return mine;
  if (ref.desktop) return adopt(info, { desktop: true }, { name: 'desktop', ...o, launched: false });
  const name = ref.name ?? '';
  try {
    return await adopt(info, { window: o.window ?? name }, { name, ...o, launched: false });
  } catch (e) {
    throw new PbError('E_NOT_FOUND', `the "${name}" App is not open`, {
      possibleCause: `this may be because no step opened the "${name}" App, and no window has that title`,
      cause: e,
    });
  }
}

/** The steps here go to an app. */
export function switchApp(info: TestInfo | undefined, app: App): void {
  goTo(info, withApp(focusHere(info), app));
}

/**
 * Close an app (the one in focus when none is named): a window the test launched is closed, one it
 * found is let go of and stays open. Focus goes back to the app focused before it, else a browser.
 */
export async function closeApp(info: TestInfo | undefined, app?: App): Promise<App | undefined> {
  const st = stateOf(info);
  const a = app ?? focusedApp(info);
  if (!a)
    throw new PbError('E_STATE', 'there is no app to close', {
      possibleCause:
        'this may be because no app is in focus, and the step names none (close the "Notepad" App names one)',
    });
  await desktopTurn(() => a.driver.close()).catch(() => {});
  st.apps = st.apps.filter((x) => x !== a);
  a.closed = true;
  return focusedApp(info);
}

/** Close every app the test launched, and let go of the ones it found (PlayBlocks' test does this). */
export async function closeTestApps(info: TestInfo | undefined): Promise<void> {
  const st = stateOf(info);
  for (const a of [...st.apps].reverse()) await desktopTurn(() => a.driver.close()).catch(() => {});
  for (const a of st.apps) a.closed = true;
  st.apps = [];
}

/** One app as {{$APPS}} shows it. */
export function appFacts(a: App, focus?: App): Record<string, unknown> {
  return {
    name: a.name,
    title: a.title ?? '',
    program: a.program ?? '',
    session: a.key,
    owner: a.openedBy,
    current: a === focus,
    launched: a.launched,
    desktop: !!a.desktop,
    pid: a.pid ?? null,
    machine: (a.driver as { machine?: string }).machine ?? localMachineName() ?? 'initiator',
  };
}

// $MACHINE: the focused app's machine, else the machine the test's browsers run on.
useMachineNow(() => {
  const app = focusedApp(currentInfo());
  const name = (app?.driver as { machine?: string } | undefined)?.machine;
  const bm = browserMachine();
  const c = name && bm?.entry.name === name ? bm : name ? undefined : bm;
  if (c?.facts) return { ...c.facts, name: c.entry.name };
  if (name) return { name };
  const local = localMachineName();
  return local ? { name: local } : undefined;
});
