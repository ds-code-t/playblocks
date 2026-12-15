// The machine installer (design part 7): `npx playblocks machine.install`, run once on the machine
// as the test user. It installs PlayBlocks for that user and starts the machine server at each
// logon in the user's own session, so it has the user's rights and can reach the desktop: Windows
// through the Windows helper (a Task Scheduler task at least privilege), Linux through a systemd
// user service, Mac through a launch agent. No script is written, no shell is started and no
// administrator rights are asked for. It downloads no browser: the server uses the installed
// Chrome or Edge.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { PbError } from '../registry/index.ts';
import { helperOnce } from '../win-helper/index.ts';
import { DEFAULT_MACHINE_PORT } from './server.ts';

export interface InstallOptions {
  /** The machine's name (default: its host name at install time). */
  name?: string;
  /** The PlayBlocks version both sides use (the server refuses another). */
  version: string;
  port?: number;
  /** Addresses or subnets allowed to connect. */
  allow: string[];
  /** The GitHub organisation (and team) whose members may connect. */
  org: string;
  team?: string;
  slots?: number;
  tags?: string[];
  /** A Selenium Grid on the machine whose sessions count as the desktop taken. */
  grid?: string;
  /** host:port of a relay, where no port may be opened. */
  relay?: string;
  /** Let initiators run whole test runs here (whole-run mode; off unless this machine says so). */
  wholeRun?: boolean;
  /** Start the server at each logon (default true). */
  autostart?: boolean;
}

/** What the installer does on this machine, step by step. */
export interface InstallPlan {
  /** Where PlayBlocks is installed for the machine server. */
  dir: string;
  /** The command the server runs with: node, the PlayBlocks command, machine.serve and its flags. */
  serve: string[];
  /** How the server starts at logon, or why it does not. */
  autostart: { how: string; file?: string } | { skipped: string };
}

/** What the installer reaches outside itself; tests give their own. */
export interface InstallDeps {
  platform: string;
  home: string;
  node: string;
  /** npm's own command file, run with node (no shell). */
  npmCli?: string;
  run: (cmd: string, args: string[], cwd: string) => { status: number | null; out: string };
  write: (file: string, text: string) => void;
  exists: (file: string) => boolean;
  /** A Windows helper command (the login start). */
  helper: (cmd: string, args: Record<string, unknown>) => unknown;
}

/** npm's command file beside this Node (Windows: node_modules\npm; elsewhere lib/node_modules/npm). */
export function npmCliFor(node: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const candidates = [
    env.npm_execpath?.endsWith('npm-cli.js') ? env.npm_execpath : undefined,
    join(dirname(node), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(dirname(node), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  return candidates.find((c) => c && existsSync(c));
}

export const realInstallDeps = (): InstallDeps => ({
  platform: process.platform,
  home: homedir(),
  node: process.execPath,
  npmCli: npmCliFor(process.execPath),
  run: (cmd, args, cwd) => {
    const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', windowsHide: true, timeout: 600_000 });
    return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error?.message ?? ''}` };
  },
  write: (file, text) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  },
  exists: existsSync,
  helper: (cmd, args) => helperOnce(cmd, args, { timeoutMs: 30_000 }),
});

/** The machine server's flags. */
export function serveArgs(o: InstallOptions): string[] {
  if (!o.allow.length) throw new PbError('E_INPUT', 'the installer needs --allow (addresses or subnets)');
  const a = [
    'machine.serve',
    '--port',
    String(o.port ?? DEFAULT_MACHINE_PORT),
    '--allow',
    o.allow.join(','),
    '--org',
    o.org,
  ];
  if (o.team) a.push('--team', o.team);
  a.push('--name', o.name ?? hostname());
  if (o.slots) a.push('--slots', String(o.slots));
  if (o.tags?.length) a.push('--tags', o.tags.join(','));
  if (o.grid) a.push('--grid', o.grid);
  if (o.relay) a.push('--relay', o.relay, '--relay-only');
  if (o.wholeRun) a.push('--whole-run');
  return a;
}

/** One argument for a Windows command line: quoted when it holds a space, a tab or a quote. */
export function winQuote(s: string): string {
  if (s && !/[\s"]/.test(s)) return s;
  return `"${s.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Install PlayBlocks for the machine server and set up its start at logon (or only say how, with plan). */
export function installMachine(o: InstallOptions, deps: InstallDeps, plan = false): InstallPlan {
  const dir = join(deps.home, '.playblocks', 'machine-app');
  const bin = join(dir, 'node_modules', 'playblocks', 'dist', 'cli', 'bin.js');
  const serve = [deps.node, bin, ...serveArgs(o)];
  const out: InstallPlan = { dir, serve, autostart: { skipped: 'not asked for' } };
  if (o.autostart !== false) {
    if (deps.platform === 'win32')
      out.autostart = { how: 'a Task Scheduler task at logon (PlayBlocks machine server)' };
    else if (deps.platform === 'darwin')
      out.autostart = {
        how: 'a launch agent',
        file: join(deps.home, 'Library', 'LaunchAgents', 'dev.playblocks.machine.plist'),
      };
    else
      out.autostart = {
        how: 'a systemd user service',
        file: join(deps.home, '.config', 'systemd', 'user', 'playblocks-machine.service'),
      };
  }
  if (plan) return out;

  // PlayBlocks itself, the exact version the initiators use (the server refuses another).
  if (!deps.npmCli)
    throw new PbError('E_UNSUPPORTED', 'npm was not found beside this Node.js; install Node.js with npm');
  if (!deps.exists(join(dir, 'package.json'))) deps.write(join(dir, 'package.json'), '{ "private": true }\n');
  const npm = deps.run(
    deps.node,
    [deps.npmCli, 'install', '--no-audit', '--no-fund', `playblocks@${o.version}`],
    dir,
  );
  if (npm.status !== 0)
    throw new PbError(
      'E_IO',
      `npm could not install playblocks@${o.version}: ${npm.out.trim().split('\n').at(-1) ?? ''}`,
    );

  if (o.autostart === false) return out;
  if (deps.platform === 'win32') {
    deps.helper('autostart', {
      name: 'PlayBlocks machine server',
      program: deps.node,
      args: serve.slice(1).map(winQuote).join(' '),
      dir,
    });
  } else if (deps.platform === 'darwin') {
    const file = (out.autostart as { file: string }).file;
    deps.write(
      file,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>dev.playblocks.machine</string>
<key>WorkingDirectory</key><string>${xml(dir)}</string>
<key>ProgramArguments</key><array>${serve.map((a) => `<string>${xml(a)}</string>`).join('')}</array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
</dict></plist>
`,
    );
    deps.run('launchctl', ['unload', file], dir);
    const r = deps.run('launchctl', ['load', file], dir);
    if (r.status !== 0)
      throw new PbError('E_IO', `launchctl could not load the launch agent: ${r.out.trim()}`);
  } else {
    const file = (out.autostart as { file: string }).file;
    const q = (a: string) => `"${a.replace(/(["\\])/g, '\\$1')}"`;
    deps.write(
      file,
      `[Unit]
Description=PlayBlocks machine server
[Service]
WorkingDirectory=${dir}
Environment=DISPLAY=:0
ExecStart=${serve.map(q).join(' ')}
Restart=always
RestartSec=10
[Install]
WantedBy=default.target
`,
    );
    deps.run('systemctl', ['--user', 'daemon-reload'], dir);
    const r = deps.run('systemctl', ['--user', 'enable', '--now', 'playblocks-machine.service'], dir);
    if (r.status !== 0)
      throw new PbError('E_IO', `systemctl could not start the user service: ${r.out.trim()}`);
  }
  return out;
}
