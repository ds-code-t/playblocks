// Second VS Code launch: list every grafted node and map one box into the page's units.
// Throwaway profile under C:\pb\gcc\scratch. Closes the window this script starts.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { WindowsDriver, defaultBackend } from '../../../src/driver-windows/index.ts';
import { mapBox, Snapshot, spacesOf } from '../../../src/snapshot/index.ts';
import { freePort } from '../../../src/steps/graft.ts';

function pids(image) {
  let text = '';
  try {
    text = execFileSync('tasklist', ['/FI', `IMAGENAME eq ${image}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' });
  } catch (e) {
    text = String(e.stdout ?? '');
  }
  return [...text.matchAll(/"(\d+)"/g)].map((m) => Number(m[1]));
}

const code = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Microsoft VS Code', 'Code.exe');
if (!existsSync(code)) {
  console.log('NOT RUN');
  process.exit(0);
}
const before = new Set(pids('Code.exe'));
const scratch = 'C:\\pb\\gcc\\scratch\\desktop';
const userData = join(scratch, 'vscode-user-2');
const extensions = join(scratch, 'vscode-ext-2');
mkdirSync(userData, { recursive: true });
mkdirSync(extensions, { recursive: true });
const port = await freePort();
const vs = new WindowsDriver(defaultBackend(), {
  app: code,
  args: [
    `--remote-debugging-port=${port}`,
    '--remote-debugging-address=127.0.0.1',
    '--remote-allow-origins=*',
    `--user-data-dir=${userData}`,
    `--extensions-dir=${extensions}`,
    '--disable-workspace-trust',
    '--new-window',
  ],
});
vs.graft = { port };
const report = { port, pid: 0 };
try {
  await vs.attach();
  report.pid = vs.pid;
  let file;
  const deadline = Date.now() + 25_000;
  for (;;) {
    file = await vs.snapshot();
    const ids = [...file.html.matchAll(/data-pb-id="([^"]+)"/g)].map((m) => m[1]);
    report.idCount = ids.length;
    report.wIds = ids.filter((id) => id.startsWith('w')).slice(0, 40);
    if (report.wIds.length || Date.now() > deadline) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  const snap = new Snapshot(file);
  const spaces = spacesOf(file);
  report.spaces = spaces.map((s) => ({ id: s.id, kind: s.kind, prefix: s.prefix, host: s.host, toParent: s.toParent }));
  report.nodeCount = snap.nodes.length;
  report.webCount = snap.nodes.filter((n) => /^w\d+/.test(n.ref)).length;
  report.webSample = snap.nodes
    .filter((n) => /^w\d+n\d+/.test(n.ref))
    .slice(0, 25)
    .map((n) => ({
      ref: n.ref,
      role: n.role,
      name: (n.name || n.text || '').slice(0, 60),
      level: n.level,
      box: n.box ?? null,
    }));
  const web = snap.nodes.find((n) => /^w\d+n\d+/.test(n.ref) && n.box);
  if (web) {
    const space = spaces.find((s) => web.ref.startsWith(s.prefix ?? '\0'));
    report.mapped = {
      ref: web.ref,
      role: web.role,
      name: (web.name || '').slice(0, 80),
      storedBox: web.box,
      pageBox: mapBox(spaces, web.box, 'root', space?.id ?? 'w0'),
      space: space?.id ?? 'w0',
    };
  } else report.mapped = 'no grafted node with a box';
} catch (e) {
  report.error = `${e.code ?? ''} ${e.message}`.trim();
} finally {
  const pid = vs.pid;
  await vs.close().catch((e) => {
    report.closeError = e.message.split('\n')[0];
  });
  await new Promise((r) => setTimeout(r, 1000));
  report.left = pids('Code.exe').filter((p) => !before.has(p));
  for (const p of report.left) {
    try {
      execFileSync('taskkill', ['/PID', String(p), '/T', '/F']);
      report.killed = [...(report.killed ?? []), p];
    } catch (e) {
      report.killFail = `${p} ${e.message.split('\n')[0]}`;
    }
  }
  report.closedPid = pid;
}
const dest = join(import.meta.dirname, 'raw', 'vscode-map.json');
writeFileSync(dest, JSON.stringify(report, null, 1));
console.log(dest);
console.log('nodes', report.nodes?.length, 'wIds', report.wIds?.length, 'mapped', JSON.stringify(report.mapped)?.slice(0, 300));
console.log('left', report.left);
