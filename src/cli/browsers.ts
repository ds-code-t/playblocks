// Find browsers already installed on the machine, preferring them over downloads.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export interface FoundBrowser {
  channel: 'chrome' | 'msedge' | 'chromium';
  path: string;
}

const CANDIDATES: Record<string, Record<'chrome' | 'msedge', string[]>> = {
  linux: {
    chrome: ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'],
    msedge: ['/opt/microsoft/msedge/msedge', '/usr/bin/microsoft-edge'],
  },
  darwin: {
    chrome: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    msedge: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  },
  win32: {
    chrome: [
      `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    ],
    msedge: [
      `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
    ],
  },
};

function playwrightCacheDir(): string {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) return process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA ?? homedir(), 'ms-playwright');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Caches', 'ms-playwright');
  return join(homedir(), '.cache', 'ms-playwright');
}

/** Installed browsers in preference order: Chrome, Edge, then a Playwright-downloaded Chromium. */
export function detectBrowsers(platform: string = process.platform): FoundBrowser[] {
  const found: FoundBrowser[] = [];
  const c = CANDIDATES[platform];
  for (const channel of ['chrome', 'msedge'] as const) {
    const path = c?.[channel].find((p) => p && existsSync(p));
    if (path) found.push({ channel, path });
  }
  try {
    const dir = playwrightCacheDir();
    const chromium = readdirSync(dir).find(
      (d) => d.startsWith('chromium-') || d.startsWith('chromium_headless_shell-'),
    );
    if (chromium) found.push({ channel: 'chromium', path: join(dir, chromium) });
  } catch {}
  return found;
}
