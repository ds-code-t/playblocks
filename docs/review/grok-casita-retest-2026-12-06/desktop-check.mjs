// Part 5. Notepad: the raw composite dump, then a real Snapshot through WindowsDriver.
// VS Code: launched through the desktop driver with the embedded-web graft, on a throwaway profile.
// Closes only windows this script started, by the driver or by a PID it recorded.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { WindowsDriver, defaultBackend } from '../../../src/driver-windows/index.ts';
import { evidence, mapBox, Snapshot, spacesOf } from '../../../src/snapshot/index.ts';
import { freePort } from '../../../src/steps/graft.ts';

const repo = 'C:\\pb\\gcc\\retest\\repo';
const scratch = 'C:\\pb\\gcc\\scratch\\desktop';
const raw = join(import.meta.dirname, 'raw');
mkdirSync(scratch, { recursive: true });
mkdirSync(raw, { recursive: true });
const report = { started: new Date().toISOString(), closed: [] };

function pids(image) {
  let text = '';
  try {
    text = execFileSync('tasklist', ['/FI', `IMAGENAME eq ${image}`, '/FO', 'CSV', '/NH'], {
      encoding: 'utf8',
    });
  } catch (e) {
    text = String(e.stdout ?? '');
  }
  return [...text.matchAll(new RegExp(`"${image.replace('.', '\\.')}","(\\d+)"`, 'gi'))].map((m) =>
    Number(m[1]),
  );
}

async function closePid(pid, image) {
  const before = new Set(pids(image));
  if (!before.has(pid)) return;
  const backend = defaultBackend();
  try {
    const { root } = await backend.attach({ pid });
    await backend.close(root, { launched: true });
    report.closed.push({ image, pid, how: 'backend.close' });
  } catch (e) {
    try {
      process.kill(pid);
      report.closed.push({ image, pid, how: 'process.kill', note: e.message.split('\n')[0] });
    } catch (e2) {
      report.closed.push({ image, pid, how: 'left running', note: e2.message.split('\n')[0] });
    }
  }
}

function brief(snap) {
  return snap.nodes.slice(0, 80).map((n) => ({
    ref: n.ref,
    role: n.role,
    name: (n.name || n.text || '').slice(0, 80),
    level: n.level,
    why: n.why,
  }));
}

function pick(snap, pred) {
  return snap.nodes.find(pred);
}

// --- dump ---
const notepadBefore = new Set(pids('notepad.exe'));
const dump = await new Promise((done) => {
  const child = spawn(
    process.execPath,
    ['scripts/composite-dump.ts', '--desktop', 'notepad.exe', '--name', 'notepad', '--out', scratch],
    { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const out = [];
  const err = [];
  child.stdout.on('data', (d) => out.push(d));
  child.stderr.on('data', (d) => err.push(d));
  child.on('exit', (code) =>
    done({ code, pid: child.pid, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }),
  );
});
report.dump = { code: dump.code, pid: dump.pid, stdout: dump.stdout.slice(0, 2000), stderr: dump.stderr.slice(0, 2000) };
const dumpFile = join(scratch, 'desktop-notepad.uia.json');
if (existsSync(dumpFile)) {
  const text = readFileSync(dumpFile, 'utf8');
  report.dump.bytes = statSync(dumpFile).size;
  report.dump.topKeys = Object.keys(JSON.parse(text));
  try {
    new Snapshot(JSON.parse(text));
    report.dump.snapshot = 'loaded';
  } catch (e) {
    report.dump.snapshot = `${e.code ?? ''} ${e.message}`.trim();
  }
} else report.dump.snapshot = 'NOT RUN: dump file missing';
for (const pid of pids('notepad.exe')) {
  if (!notepadBefore.has(pid)) await closePid(pid, 'notepad.exe');
}

// --- real composite ---
const driver = new WindowsDriver(defaultBackend(), { app: 'notepad.exe' });
try {
  await driver.attach();
  report.notepad = { pid: driver.pid };
  await new Promise((r) => setTimeout(r, 1200));
  const file = await driver.snapshot();
  const snap = new Snapshot(file);
  const editor = pick(
    snap,
    (n) => /edit|document|textbox/i.test(n.role) || /text editor/i.test(n.name || ''),
  );
  const menu = pick(snap, (n) => /menuitem/i.test(n.role) || n.role === 'menu');
  report.notepad.sources = file.sources;
  report.notepad.counts = snap.levelCounts();
  report.notepad.nodes = brief(snap);
  report.notepad.editor = editor ? evidence(snap, editor.ref) : 'no text editor node';
  report.notepad.menu = menu ? evidence(snap, menu.ref) : 'no menu item node';
  const unknowns = new Set();
  for (const n of snap.nodes) for (const u of evidence(snap, n.ref).unknown) unknowns.add(u);
  report.notepad.cantTellYet = [...unknowns];
} catch (e) {
  report.notepad = { ...(report.notepad ?? {}), error: `${e.code ?? ''} ${e.message}`.trim() };
} finally {
  const pid = driver.pid;
  await driver.close().catch((e) => {
    report.closed.push({ image: 'notepad.exe', pid, how: 'driver.close failed', note: e.message.split('\n')[0] });
  });
  if (pid) report.closed.push({ image: 'notepad.exe', pid, how: 'driver.close' });
  if (pid && pids('notepad.exe').includes(pid)) await closePid(pid, 'notepad.exe');
}

// --- VS Code graft ---
const local = process.env.LOCALAPPDATA ?? '';
const codeCandidates = [
  join(local, 'Programs', 'Microsoft VS Code', 'Code.exe'),
  'C:\\Program Files\\Microsoft VS Code\\Code.exe',
];
const code = codeCandidates.find((p) => existsSync(p));
if (!code) {
  report.vscode = { status: 'NOT RUN', reason: `Code.exe not found. Looked in ${codeCandidates.join('; ')}` };
} else {
  const codeBefore = new Set(pids('Code.exe'));
  const port = await freePort();
  const userData = join(scratch, 'vscode-user');
  const extensions = join(scratch, 'vscode-ext');
  mkdirSync(userData, { recursive: true });
  mkdirSync(extensions, { recursive: true });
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
  try {
    await vs.attach();
    report.vscode = { exe: code, pid: vs.pid, port, userData, extensions };
    let file;
    const deadline = Date.now() + 25_000;
    for (;;) {
      const answered = await fetch(`http://127.0.0.1:${port}/json/version`, {
        signal: AbortSignal.timeout(500),
      })
        .then((r) => r.ok)
        .catch(() => false);
      file = await vs.snapshot();
      if ((file.frames ?? []).length || Date.now() > deadline) {
        report.vscode.portAnswered = answered;
        break;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    const snap = new Snapshot(file);
    const spaces = spacesOf(file);
    report.vscode.spaces = spaces;
    report.vscode.sources = (file.sources ?? []).map((s) => ({
      name: s.name,
      ms: s.ms,
      nodes: s.nodes,
      note: s.note,
    }));
    report.vscode.frameCount = (file.frames ?? []).length;
    const web = snap.nodes.find((n) => /^w\d+n\d+/.test(n.ref) && n.box);
    if (web) {
      const space = spaces.find((s) => web.ref.startsWith(s.prefix ?? '\0'));
      const id = space?.id ?? 'w0';
      report.vscode.mapped = {
        ref: web.ref,
        role: web.role,
        name: (web.name || web.text || '').slice(0, 80),
        storedBox: web.box,
        pageBox: mapBox(spaces, web.box, 'root', id),
        space: id,
      };
    } else report.vscode.mapped = 'no grafted node with a box';
    report.vscode.nodeSample = brief(snap).slice(0, 25);
  } catch (e) {
    report.vscode = { ...(report.vscode ?? {}), exe: code, error: `${e.code ?? ''} ${e.message}`.trim() };
  } finally {
    const pid = vs.pid;
    await vs.close().catch((e) => {
      report.closed.push({ image: 'Code.exe', pid, how: 'driver.close failed', note: e.message.split('\n')[0] });
    });
    if (pid) report.closed.push({ image: 'Code.exe', pid, how: 'driver.close' });
    await new Promise((r) => setTimeout(r, 1500));
    for (const pid2 of pids('Code.exe')) {
      if (!codeBefore.has(pid2)) await closePid(pid2, 'Code.exe');
    }
  }
}

report.finished = new Date().toISOString();
const dest = join(raw, 'desktop-check.json');
writeFileSync(dest, JSON.stringify(report, null, 1));
console.log(dest);
console.log('dump', report.dump?.snapshot, report.dump?.code);
console.log('notepad', report.notepad?.error ?? report.notepad?.editor?.level, report.notepad?.menu?.role);
console.log('vscode', report.vscode?.status ?? report.vscode?.error ?? report.vscode?.frameCount);
