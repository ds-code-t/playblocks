// Opening the Workbench and the chat as app windows: the installed Chrome or Edge with
// --app (no tabs or address bar), else Playwright's Chromium in app mode, else a normal tab.
import { type ChildProcess, spawn } from 'node:child_process';
import { join } from 'node:path';
import { detectBrowsers, type FoundBrowser } from '../config/index.ts';

/** The command that opens `url` as an app window in an installed Chrome or Edge. */
export function appWindowCommand(
  url: string,
  profileDir: string,
  browsers: FoundBrowser[] = detectBrowsers(),
): { cmd: string; args: string[] } | undefined {
  const b = browsers.find((x) => x.channel === 'chrome' || x.channel === 'msedge');
  if (!b) return undefined;
  return {
    cmd: b.path,
    // A profile of its own, so the window opens even when the person's browser is running,
    // and keeps its own window size and notification permission.
    args: [`--app=${url}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check'],
  };
}

/**
 * The command that opens `url` in a tab of the person's browser. On Windows: the installed Chrome or
 * Edge started directly, else Explorer, which hands the address to the default browser (no
 * command prompt is started).
 */
export function tabCommand(
  url: string,
  platform = process.platform,
  browsers: () => FoundBrowser[] = detectBrowsers,
): { cmd: string; args: string[] } {
  if (platform === 'win32') {
    const b = browsers().find((x) => x.channel === 'chrome' || x.channel === 'msedge');
    return b ? { cmd: b.path, args: [url] } : { cmd: 'explorer.exe', args: [url] };
  }
  return { cmd: platform === 'darwin' ? 'open' : 'xdg-open', args: [url] };
}

const appWindows = new Set<ChildProcess>();

/** Close the app windows this process opened (the hub stopping takes its windows with it). */
export function closeAppWindows(): void {
  for (const c of appWindows) {
    try {
      c.kill();
    } catch {}
  }
  appWindows.clear();
}

function run(c: { cmd: string; args: string[] }, own = false): void {
  try {
    // windowsHide hides only a helper console window on Windows; the browser opens as usual.
    const child = spawn(c.cmd, c.args, { stdio: 'ignore', detached: true, windowsHide: true });
    child.on('error', () => {}).unref();
    if (own) {
      if (!appWindows.size) process.once('exit', closeAppWindows);
      appWindows.add(child);
      child.on('exit', () => appWindows.delete(child));
    }
  } catch {}
}

/** Open `url` as an app window when possible. Returns how it was opened. */
export async function openWindow(
  url: string,
  cwd: string,
  how: 'app' | 'tab',
): Promise<'app' | 'playwright' | 'tab'> {
  if (how === 'app') {
    const c = appWindowCommand(url, join(cwd, '.playblocks', 'app-profile'));
    if (c) {
      run(c, true);
      return 'app';
    }
    try {
      const { chromium } = await import('@playwright/test');
      const ctx = await chromium.launchPersistentContext(join(cwd, '.playblocks', 'app-profile-pw'), {
        headless: false,
        viewport: null,
        args: [`--app=${url}`],
      });
      ctx.on('close', () => {});
      return 'playwright';
    } catch {
      // No browser to open an app window with: fall back to a tab.
    }
  }
  run(tabCommand(url));
  return 'tab';
}
