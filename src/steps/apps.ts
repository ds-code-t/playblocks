// Desktop apps as contexts, exactly like browsers (Phase 61; desktop-coverage-trials decision 4).
//
// `open the "Calculator" App` launches it (owned by the user in context) and puts it in focus;
// `switch to the "Calculator" App` focuses one the test opened, or finds an open window by its
// title; `in the "Calculator" App, ...` acts in it for the rest of the sentence; `in the Root Context,
// ...` acts on the taskbar; `close the App` closes it. {{$APPS}} and {{$APP}} mirror $BROWSERS and
// $BROWSER. There is no separate desktop actor and no desktop-only code object: a phrase means
// the same thing in a browser and in an app (src/steps/ondriver.ts runs it on the app's driver).
//
// Desktop steps take turns, one at a time per machine (decision 5): every input holds a lock that
// all workers share, and waits while the person is using the machine (shared control).
import { profileSections } from './profiles.ts';
import { networkEnv } from '../config/index.ts';
import { currentSettings } from './settings.ts';
import { withThresholds } from './capture.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { closeSync, mkdirSync, openSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve as resolvePath } from 'node:path';
import { test as base, type TestInfo } from '@playwright/test';
import type { Driver } from '../driver/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { applyOverrides, type SNode, Snapshot } from '../snapshot/index.ts';
import { maskText } from '../template/index.ts';
import type { AppRef } from './grammar.ts';
import type { DriverHost, DriverState } from './ondriver.ts';
import { graftPlan } from './graft.ts';
import { acquire, holdForTest, machineName, useMachineNow } from './lock.ts';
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
}

interface AppState {
  apps: App[];
  focus?: App;
  focused: App[];
  n: number;
}

const states = new WeakMap<object, AppState>();
const NO_TEST = {};

function stateOf(info: TestInfo | undefined): AppState {
  const k = info ?? NO_TEST;
  let s = states.get(k);
  if (!s) {
    s = { apps: [], focused: [], n: 0 };
    states.set(k, s);
  }
  return s;
}

/** Programs for the apps every machine has, by the name a person uses, per platform. */
export const BUILT_IN_PROGRAMS: Record<string, Record<string, string>> = {
  win32: {
    notepad: 'notepad.exe',
    calculator: 'calc.exe',
    paint: 'mspaint.exe',
    wordpad: 'write.exe',
    'command prompt': 'cmd.exe',
    powershell: 'powershell.exe',
    'character map': 'charmap.exe',
  },
  darwin: {
    notepad: 'TextEdit',
    textedit: 'TextEdit',
    calculator: 'Calculator',
    terminal: 'Terminal',
    finder: 'Finder',
  },
  linux: {
    notepad: 'gedit',
    'text editor': 'gedit',
    calculator: 'gnome-calculator',
    terminal: 'gnome-terminal',
  },
};

export interface DesktopTarget {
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
  const { WindowsDriver, defaultBackend } = await import('../driver-windows/index.ts');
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
  // One desktop driver; the backend is the platform's accessibility API (Phase 64).
  if (process.platform === 'win32') return graft(await new WindowsDriver(defaultBackend(), t).attach());
  if (process.platform === 'darwin') {
    const { jxaBackend } = await import('../driver-mac/index.ts');
    return new WindowsDriver(jxaBackend(), t).attach();
  }
  if (process.platform === 'linux') {
    const { atspiBackend } = await import('../driver-linux/index.ts');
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

/**
 * Give desktop input in turn: one at a time per machine (a lock file every worker shares), and
 * not while the person is using the machine. Nested calls in the same worker share the turn.
 */
export async function desktopTurn<T>(fn: () => Promise<T>): Promise<T> {
  if (inTurn.getStore()) return fn();
  const maxWait = Number(process.env.PLAYBLOCKS_DESKTOP_WAIT_MS ?? 600_000);
  // Tests take the machine's desktop for the whole test (2026-12-04, locked: a lock on the machine,
  // exclusive), so two tests never mix their input; outside a test (the Workbench) one action holds it.
  const ti = currentInfo();
  // The machine the step acts on: the focused app's (remote mode), this one in whole-run mode.
  const remote = (focusedApp(ti)?.driver as { machine?: string } | undefined)?.machine ?? localMachineName();
  const key = `desktop:${remote ?? machineName()}`;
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

function currentInfo(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

// ---------- apps ----------

function hostFor(app: Omit<App, 'host'>, cwd: string): DriverHost {
  const h: DriverHost = {
    driver: app.driver,
    kind: 'desktop',
    cwd,
    async snap() {
      const prev = h.last;
      h.last = new Snapshot(withThresholds(applyOverrides(await app.driver.snapshot())));
      if (prev) await noteDesktopChanges(prev, h.last, app.driver).catch(() => undefined);
      const title = h.last.file.meta?.title;
      if (typeof title === 'string' && title) (app as App).title = title;
      return h.last;
    },
    input: (fn) => desktopTurn(fn),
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
async function noteDesktopChanges(prev: Snapshot, now: Snapshot, driver: App['driver']): Promise<void> {
  const key = (n: SNode) => `${n.role}\u0001${n.name}`;
  const count = (s: Snapshot) => {
    const m = new Map<string, SNode[]>();
    for (const n of s.nodes) if (n.level !== 'hidden') m.set(key(n), [...(m.get(key(n)) ?? []), n]);
    return m;
  };
  const a = count(prev);
  const b = count(now);
  const t = Date.now();
  const changes: { t: number; kind: 'appear' | 'hide'; text: string; name: string; role: string }[] = [];
  for (const [k, ns] of b)
    for (const n of ns.slice((a.get(k) ?? []).length))
      changes.push({ t, kind: 'appear', text: n.text.slice(0, 200), name: maskText(n.name), role: n.role });
  for (const [k, ns] of a)
    for (const n of ns.slice((b.get(k) ?? []).length))
      changes.push({ t, kind: 'hide', text: n.text.slice(0, 200), name: maskText(n.name), role: n.role });
  if (!changes.length) return;
  recordEvent({ type: 'delta', changes: changes.slice(0, 200) });
  const shown = changes.find((c) => c.kind === 'appear' && NOTABLE_DESKTOP.has(c.role));
  if (shown) {
    const { attachPicture } = await import('./run.ts');
    await attachPicture(`appeared: ${shown.role} ${shown.name}`.slice(0, 160), await driver.screenshot());
  }
}

function focus(st: AppState, app: App | undefined): void {
  st.focus = app;
  if (app) st.focused = [...st.focused.filter((x) => x !== app), app];
}

/** The app in focus, if an app (not a browser) is in focus. */
export function focusedApp(info: TestInfo | undefined): App | undefined {
  return stateOf(info).focus;
}

/** Put a browser back in focus (switching to or opening a browser does this). */
export function unfocusApps(info: TestInfo | undefined): void {
  stateOf(info).focus = undefined;
}

export function allApps(info: TestInfo | undefined): { apps: App[]; focus?: App } {
  const st = stateOf(info);
  return { apps: st.apps, focus: st.focus };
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
  const fromProfile = Object.entries(profileSections().programs).find(
    ([k]) => k.toLowerCase() === o.name.toLowerCase(),
  )?.[1];
  // A name switched off in the profiles ("off") is not looked up: the name is the program.
  const off = fromProfile === 'off';
  const named = fromProfile === 'off' ? undefined : fromProfile?.[platform];
  let program =
    o.program ?? (off ? undefined : (named ?? BUILT_IN_PROGRAMS[platform]?.[o.name.toLowerCase()])) ?? o.name;
  // A path in the project (apps/TestApp.exe) is read from the project folder.
  if (!rc && /[\\/]/.test(program) && !isAbsolute(program)) program = resolvePath(o.cwd, program);
  const app = await adopt(
    info,
    { app: program, ...(o.window ? { window: o.window } : {}) },
    { ...o, launched: true },
  );
  focus(stateOf(info), app);
  return app;
}

/**
 * An app by name: one the test opened (by its name or its window's title), else an open window
 * whose title starts with the name (found, not launched: it stays open when the test ends), or
 * the desktop itself.
 */
export async function findApp(
  info: TestInfo | undefined,
  ref: AppRef,
  o: { by: string; step?: string; cwd: string; window?: string },
): Promise<App> {
  const st = stateOf(info);
  if (ref.desktop) {
    const had = st.apps.find((a) => a.desktop);
    if (had) return had;
    return adopt(info, { desktop: true }, { name: 'desktop', ...o, launched: false });
  }
  const name = ref.name ?? '';
  const low = name.toLowerCase();
  const mine =
    [...st.apps].reverse().find((a) => a.name.toLowerCase() === low) ??
    [...st.apps].reverse().find((a) => (a.title ?? '').toLowerCase().startsWith(low));
  if (mine) return mine;
  try {
    return await adopt(info, { window: o.window ?? name }, { name, ...o, launched: false });
  } catch (e) {
    throw new PbError('E_NOT_FOUND', `the "${name}" App is not open`, {
      possibleCause: `this may be because no step opened the "${name}" App, and no window has that title`,
      cause: e,
    });
  }
}

export function switchApp(info: TestInfo | undefined, app: App): void {
  focus(stateOf(info), app);
}

/**
 * Close an app (the one in focus when none is named): a window the test launched is closed, one it
 * found is let go of and stays open. Focus goes back to the app focused before it, else a browser.
 */
export async function closeApp(info: TestInfo | undefined, app?: App): Promise<App | undefined> {
  const st = stateOf(info);
  const a = app ?? st.focus;
  if (!a)
    throw new PbError('E_STATE', 'there is no app to close', {
      possibleCause:
        'this may be because no app is in focus, and the step names none (close the "Notepad" App names one)',
    });
  await desktopTurn(() => a.driver.close()).catch(() => {});
  st.apps = st.apps.filter((x) => x !== a);
  st.focused = st.focused.filter((x) => x !== a);
  if (st.focus === a) st.focus = st.focused.at(-1);
  return st.focus;
}

/** Close every app the test launched, and let go of the ones it found (PlayBlocks' test does this). */
export async function closeTestApps(info: TestInfo | undefined): Promise<void> {
  const st = stateOf(info);
  for (const a of [...st.apps].reverse()) await desktopTurn(() => a.driver.close()).catch(() => {});
  st.apps = [];
  st.focused = [];
  st.focus = undefined;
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
  let ti: TestInfo | undefined;
  try {
    ti = base.info();
  } catch {}
  const app = focusedApp(ti);
  const name = (app?.driver as { machine?: string } | undefined)?.machine;
  const bm = browserMachine();
  const c = name && bm?.entry.name === name ? bm : name ? undefined : bm;
  if (c?.facts) return { ...c.facts, name: c.entry.name };
  if (name) return { name };
  const local = localMachineName();
  return local ? { name: local } : undefined;
});

/** The per-sentence carry-over for phrases run in an app ("in the X Table, ..." inside the app). */
export function newAppState(): DriverState {
  return {};
}
