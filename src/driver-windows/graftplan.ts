// Moved from src/steps (2026-12-06, remote machines): the launch side of the graft runs where the app
// runs, so the machine server uses it too; steps re-exports it.
// The embedded web graft, launch side (composite rebuild C11, locked 2026-12-05): an app PlayBlocks
// launches that is built on Chromium (Electron, a Chromium browser) gets a DevTools port on
// 127.0.0.1 through its arguments; on Windows every launched app gets WebView2's variable too,
// which only WebView2 reads. The port is random, set for that child only, and noted in the record.
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const BROWSERS =
  /^(chrome|google-chrome(-stable|-beta)?|chromium(-browser)?|msedge|microsoft-edge(-stable)?)(\.exe)?$/i;

/** Whether a program is built on Chromium: Electron, or a Chromium browser. */
export function chromiumApp(app: string): boolean {
  const name = basename(app);
  if (BROWSERS.test(name) || /^electron(\.exe)?$/i.test(name)) return true;
  const dir = dirname(app);
  if (dir === '.' || !existsSync(app)) return false;
  return (
    existsSync(join(dir, 'resources', 'app.asar')) ||
    existsSync(join(dir, 'resources', 'electron.asar')) ||
    (existsSync(join(dir, 'icudtl.dat')) && existsSync(join(dir, 'resources.pak')))
  );
}

/** A free port on 127.0.0.1. */
export function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const s = createServer();
    s.once('error', fail);
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => done(port));
    });
  });
}

/** What to launch an app with so its web content can be grafted: undefined when there is none to ask for. */
export async function graftPlan(
  app: string,
  platform: NodeJS.Platform = process.platform,
): Promise<{ port: number; args: string[]; env: Record<string, string> } | undefined> {
  const chromium = chromiumApp(app);
  if (!chromium && platform !== 'win32') return undefined;
  const port = await freePort();
  const flag = `--remote-debugging-port=${port}`;
  const args = chromium ? [flag, '--remote-debugging-address=127.0.0.1'] : [];
  // A browser launched as an app gets a profile of its own: Chrome opens no DevTools port on the
  // person's own profile, and the test must not change it.
  if (BROWSERS.test(basename(app)))
    args.push(
      `--user-data-dir=${join(tmpdir(), `playblocks-graft-${port}`)}`,
      '--no-first-run',
      '--no-default-browser-check',
    );
  const env: Record<string, string> =
    platform === 'win32' ? { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: flag } : {};
  return { port, args, env };
}
