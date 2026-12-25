// Part 2.2. Throwaway VS Code profile. The factory adds the DevTools port and the profile dirs.
// This VS Code layout keeps icudtl.dat in a version folder, so graftPlan does not see it as
// Electron; the port is passed here, as the previous round's map script did.
import { mkdirSync } from 'node:fs';
import { pb, test } from 'playblocks';
import { loadDriver, loadGraft, loadSteps } from './load-dist.mjs';

const userData = 'C:/pb/gcc/scratch/vscode-user';
const extensions = 'C:/pb/gcc/scratch/vscode-ext';
mkdirSync(userData, { recursive: true });
mkdirSync(extensions, { recursive: true });

test('click the Nope button in Code', async () => {
  const { setDesktopDriverFactory } = await loadSteps();
  const { WindowsDriver, defaultBackend } = await loadDriver();
  const { freePort, chromiumApp } = await loadGraft();
  const port = await freePort();
  console.log(`vscode devtools port ${port}`);
  console.log(
    `chromiumApp ${chromiumApp('C:/Users/Admin/AppData/Local/Programs/Microsoft VS Code/Code.exe')}`,
  );
  setDesktopDriverFactory(async (target) => {
    const extra = /code\.exe$/i.test(target.app ?? '')
      ? [
          `--remote-debugging-port=${port}`,
          '--remote-debugging-address=127.0.0.1',
          '--remote-allow-origins=*',
          `--user-data-dir=${userData}`,
          `--extensions-dir=${extensions}`,
          '--disable-workspace-trust',
          '--new-window',
        ]
      : [];
    const driver = await new WindowsDriver(defaultBackend(), { ...target, args: extra }).attach();
    if (extra.length) driver.graft = { port };
    return driver;
  });
  await pb('open the "Code" App');
  try {
    await pb('click the "Nope" Button in the "Code" App', { timeout: 1500 });
  } finally {
    await pb('close the App').catch(() => {});
  }
});
