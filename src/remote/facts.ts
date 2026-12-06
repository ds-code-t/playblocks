// What a computer is, in one shape for the initiator (where the run starts) and a machine (where a
// test executes) (Dan, 2026-12-06, design part 7: "the same shape (name, OS and version, IP,
// screens, scaling, session)"). Worked out once per process, best effort: a fact that cannot be
// read is left out rather than guessed.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { hostname, networkInterfaces, platform, release, userInfo } from 'node:os';

export interface Screen {
  width: number;
  height: number;
  x: number;
  y: number;
  /** Display scaling as a factor (1.25 for 125%), when it can be read. */
  scale?: number;
  primary?: boolean;
}

export interface HostFacts {
  name: string;
  os: { name: 'windows' | 'mac' | 'linux' | string; version: string; label: string };
  ip: string;
  screens: Screen[];
  /** The primary screen's scaling factor (1 when unknown). */
  scaling: number;
  session: { user: string; kind: 'console' | 'rdp' | 'ssh' | 'service' | 'unknown'; id?: string };
}

const run = (cmd: string, args: string[], ms = 5000): Promise<string> =>
  new Promise((done) => {
    execFile(cmd, args, { timeout: ms, windowsHide: true }, (err, out) => done(err ? '' : String(out)));
  });

/** The first non-internal IPv4 address (127.0.0.1 when there is none). */
export function mainIp(): string {
  return (
    Object.values(networkInterfaces())
      .flat()
      .find((n) => n && n.family === 'IPv4' && !n.internal)?.address ?? '127.0.0.1'
  );
}

function osOf(): HostFacts['os'] {
  const p = platform();
  if (p === 'win32') {
    const build = Number(release().split('.')[2] ?? 0);
    const major = build >= 22000 ? '11' : '10';
    return { name: 'windows', version: release(), label: `Windows ${major}` };
  }
  if (p === 'darwin') return { name: 'mac', version: release(), label: 'macOS' };
  let label = 'Linux';
  try {
    label = /PRETTY_NAME="?([^"\n]+)/.exec(readFileSync('/etc/os-release', 'utf8'))?.[1] ?? label;
  } catch {}
  return { name: p, version: release(), label };
}

function sessionOf(env = process.env): HostFacts['session'] {
  let user = '';
  try {
    user = userInfo().username;
  } catch {}
  const sn = env.SESSIONNAME;
  if (sn)
    return { user, kind: /^console$/i.test(sn) ? 'console' : /^rdp/i.test(sn) ? 'rdp' : 'unknown', id: sn };
  if (env.SSH_CONNECTION) return { user, kind: 'ssh' };
  if (platform() === 'linux' && !env.DISPLAY && !env.WAYLAND_DISPLAY) return { user, kind: 'service' };
  return { user, kind: platform() === 'win32' ? 'service' : 'console' };
}

async function screensOf(): Promise<Screen[]> {
  const p = platform();
  if (p === 'win32') {
    const ps =
      "Add-Type -AssemblyName System.Windows.Forms; $d=(Get-ItemProperty 'HKCU:\\Control Panel\\Desktop\\WindowMetrics' -ErrorAction SilentlyContinue).AppliedDPI; if(-not $d){$d=96}; [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { '{0} {1} {2} {3} {4} {5}' -f $_.Bounds.Width,$_.Bounds.Height,$_.Bounds.X,$_.Bounds.Y,[int]$_.Primary,$d }";
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]);
    return out
      .split(/\r?\n/)
      .filter((l) => /^\d/.test(l))
      .map((l) => {
        const [w, h, x, y, pr, dpi] = l.trim().split(/\s+/).map(Number);
        return { width: w, height: h, x, y, primary: pr === 1, scale: dpi / 96 };
      });
  }
  if (p === 'linux' && process.env.DISPLAY) {
    const out = await run('xrandr', ['--current']);
    const list: Screen[] = [];
    for (const m of out.matchAll(/ connected (primary )?(\d+)x(\d+)\+(\d+)\+(\d+)/g))
      list.push({ width: +m[2], height: +m[3], x: +m[4], y: +m[5], primary: !!m[1] });
    return list;
  }
  if (p === 'darwin') {
    const out = await run('system_profiler', ['SPDisplaysDataType', '-json']);
    try {
      const gpus = JSON.parse(out).SPDisplaysDataType ?? [];
      const list: Screen[] = [];
      for (const g of gpus)
        for (const d of g.spdisplays_ndrvs ?? []) {
          const m = /(\d+)\s*x\s*(\d+)/.exec(d._spdisplays_resolution ?? d._spdisplays_pixels ?? '');
          if (m)
            list.push({
              width: +m[1],
              height: +m[2],
              x: 0,
              y: 0,
              primary: d.spdisplays_main === 'spdisplays_yes',
              ...(/retina/i.test(d.spdisplays_pixelresolution ?? '') ? { scale: 2 } : {}),
            });
        }
      return list;
    } catch {
      return [];
    }
  }
  return [];
}

let cached: Promise<HostFacts> | undefined;

/** This computer's facts (worked out once per process; screens read in the background). */
export function hostFacts(opts: { name?: string; fresh?: boolean } = {}): Promise<HostFacts> {
  if (!cached || opts.fresh)
    cached = (async () => {
      const screens = await screensOf().catch(() => []);
      const primary = screens.find((s) => s.primary) ?? screens[0];
      return {
        name: process.env.PLAYBLOCKS_MACHINE_NAME ?? hostname(),
        os: osOf(),
        ip: mainIp(),
        screens,
        scaling: primary?.scale ?? 1,
        session: sessionOf(),
      };
    })();
  return opts.name ? cached.then((f) => ({ ...f, name: opts.name! })) : cached;
}

/** The same facts without reading the screens (synchronous, for places that cannot wait). */
export function quickFacts(name?: string): HostFacts {
  return {
    name: name ?? process.env.PLAYBLOCKS_MACHINE_NAME ?? hostname(),
    os: osOf(),
    ip: mainIp(),
    screens: [],
    scaling: 1,
    session: sessionOf(),
  };
}
