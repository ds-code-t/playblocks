// The proxy map's "system" entry (Dan, voice, 2026-12-06 13:06, locked; G75): the operating
// system's own proxy settings, read from where the system keeps them. On Windows: the Internet
// Options panel (the user's settings: a proxy server, its bypass list, or an automatic proxy
// script, PAC) and then WinHTTP (the machine's own, `netsh winhttp`). macOS: later (tech debt).
// Linux keeps a machine-wide proxy in the standard variables (/etc/environment), so "system" reads
// those there and says so. The "environment" entry is always this process's standard variables.
// Neither entry takes precedence over the other: each is chosen by name.
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';

export interface SystemProxy {
  /** Where the settings came from, in words for the log. */
  source: string;
  /** A fixed proxy, as "host:port" or a URL; per scheme when the panel lists several. */
  server?: string;
  byScheme?: Record<string, string>;
  /** Hosts that go direct ("<local>" for plain host names, "*.corp.example"). */
  bypass?: string[];
  /** The automatic proxy script's address, and its text once loaded. */
  pac?: string;
  pacText?: string;
  /** Why it could not be read, when it could not. */
  unknown?: string;
}

/** The Internet Options settings, from `reg query "HKCU\...\Internet Settings"`. */
export function parseInternetSettings(out: string): {
  enabled: boolean;
  server?: string;
  override?: string;
  pac?: string;
} {
  const val = (name: string) => new RegExp(`^\\s*${name}\\s+REG_\\w+\\s+(.*)$`, 'mi').exec(out)?.[1]?.trim();
  const en = val('ProxyEnable');
  return {
    enabled: !!en && /^(0x)?0*1$/i.test(en),
    ...(val('ProxyServer') ? { server: val('ProxyServer') } : {}),
    ...(val('ProxyOverride') ? { override: val('ProxyOverride') } : {}),
    ...(val('AutoConfigURL') ? { pac: val('AutoConfigURL') } : {}),
  };
}

/** WinHTTP's proxy, from `netsh winhttp show proxy`. */
export function parseWinHttp(out: string): { server?: string; bypass?: string } {
  if (/Direct access/i.test(out)) return {};
  const server = /Proxy Server\(s\)\s*:\s*(.+)$/im.exec(out)?.[1]?.trim();
  const bypass = /Bypass List\s*:\s*(.+)$/im.exec(out)?.[1]?.trim();
  return { ...(server ? { server } : {}), ...(bypass && !/\(none\)/i.test(bypass) ? { bypass } : {}) };
}

/** "http=a:80;https=b:443" or "a:8080": the proxy for one scheme. */
export function serverList(list: string): { all?: string; byScheme: Record<string, string> } {
  if (!list.includes('=')) return { all: list.trim(), byScheme: {} };
  const byScheme: Record<string, string> = {};
  for (const part of list.split(/[;\s]+/).filter(Boolean)) {
    const [k, v] = part.split('=');
    if (k && v) byScheme[k.toLowerCase()] = v;
  }
  return { byScheme };
}

let cached: SystemProxy | undefined;

/** Read the system's proxy settings once per process (Windows: two quick reads; elsewhere none). */
export function readSystemProxy(
  opts: {
    platform?: NodeJS.Platform;
    run?: (cmd: string, args: string[]) => string;
    env?: NodeJS.ProcessEnv;
    fresh?: boolean;
  } = {},
): SystemProxy {
  const own = !opts.run && (!opts.env || opts.env === process.env);
  if (cached && own && !opts.fresh) return cached;
  const platform = opts.platform ?? process.platform;
  const env = opts.env ?? process.env;
  const run =
    opts.run ??
    ((cmd: string, args: string[]) =>
      execFileSync(cmd, args, {
        encoding: 'utf8',
        timeout: 3000,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      }));
  let out: SystemProxy;
  if (platform === 'win32') {
    out = { source: 'Windows: direct (no proxy set in Internet Options or WinHTTP)' };
    try {
      const io = parseInternetSettings(
        run('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings']),
      );
      const bypass = io.override
        ?.split(/;/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (io.pac)
        out = {
          source: `Windows Internet Options: automatic proxy script ${io.pac}`,
          pac: io.pac,
          ...(bypass ? { bypass } : {}),
        };
      else if (io.enabled && io.server) {
        const l = serverList(io.server);
        out = {
          source: `Windows Internet Options: ${io.server}`,
          ...(l.all ? { server: l.all } : {}),
          ...(Object.keys(l.byScheme).length ? { byScheme: l.byScheme } : {}),
          ...(bypass ? { bypass } : {}),
        };
      } else {
        const wh = parseWinHttp(run('netsh', ['winhttp', 'show', 'proxy']));
        if (wh.server) {
          const l = serverList(wh.server);
          out = {
            source: `Windows WinHTTP: ${wh.server}`,
            ...(l.all ? { server: l.all } : {}),
            ...(Object.keys(l.byScheme).length ? { byScheme: l.byScheme } : {}),
            ...(wh.bypass
              ? {
                  bypass: wh.bypass
                    .split(/[;,]/)
                    .map((x) => x.trim())
                    .filter(Boolean),
                }
              : {}),
          };
        }
      }
    } catch (e) {
      out = {
        source: 'Windows: the proxy settings could not be read',
        unknown: (e as Error).message.split('\n')[0],
      };
    }
  } else {
    const url = env.HTTPS_PROXY ?? env.https_proxy ?? env.HTTP_PROXY ?? env.http_proxy;
    const no = env.NO_PROXY ?? env.no_proxy;
    const where =
      platform === 'darwin'
        ? 'macOS (network settings not read yet: the standard variables)'
        : 'Linux (the standard variables, as /etc/environment sets them)';
    out = url
      ? {
          source: `${where}: ${url}`,
          server: url,
          ...(no
            ? {
                bypass: no
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean),
              }
            : {}),
        }
      : { source: `${where}: no proxy set` };
  }
  if (own) cached = out;
  return out;
}

/** Forget what was read (tests; a long-running Workbench after the person changed the settings). */
export function forgetSystemProxy(): void {
  cached = undefined;
}

/** Load the automatic proxy script, so the system entry can answer per address. Never throws. */
export async function loadSystemPac(sp: SystemProxy = readSystemProxy()): Promise<SystemProxy> {
  if (!sp.pac || sp.pacText) return sp;
  try {
    const res = await fetch(sp.pac, { signal: AbortSignal.timeout(3000) });
    if (res.ok) sp.pacText = await res.text();
    else sp.unknown = `the automatic proxy script answered ${res.status}`;
  } catch (e) {
    sp.unknown = `the automatic proxy script could not be fetched: ${(e as Error).message}`;
  }
  return sp;
}

const glob = (pat: string) =>
  new RegExp(
    `^${pat
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.')}$`,
    'i',
  );

/**
 * Run an automatic proxy script's FindProxyForURL for one address, with the standard helpers.
 * DNS helpers answer from the host name only (no lookups during a run): isResolvable is true,
 * dnsResolve gives back the name, isInNet matches only literal addresses.
 */
export function runPac(script: string, url: string, myIp = '127.0.0.1'): string {
  const host = new URL(url).hostname;
  const ipNum = (ip: string) => ip.split('.').reduce((a, x) => a * 256 + Number(x), 0);
  const helpers = {
    isPlainHostName: (h: string) => !h.includes('.'),
    dnsDomainIs: (h: string, d: string) => h.toLowerCase().endsWith(d.toLowerCase()),
    localHostOrDomainIs: (h: string, d: string) => h === d || (!h.includes('.') && d.startsWith(`${h}.`)),
    isResolvable: () => true,
    isInNet: (h: string, pat: string, mask: string) =>
      /^\d+\.\d+\.\d+\.\d+$/.test(h) && (ipNum(h) & ipNum(mask)) === (ipNum(pat) & ipNum(mask)),
    dnsResolve: (h: string) => h,
    myIpAddress: () => myIp,
    dnsDomainLevels: (h: string) => h.split('.').length - 1,
    shExpMatch: (s: string, p: string) => glob(p).test(s),
    weekdayRange: () => true,
    dateRange: () => true,
    timeRange: () => true,
  };
  const result = runInNewContext(
    `${script}\n;FindProxyForURL(${JSON.stringify(url)}, ${JSON.stringify(host)})`,
    helpers,
    {
      timeout: 200,
    },
  );
  return String(result ?? 'DIRECT');
}

/** What the system entry says for one address: a proxy server, or direct, and why. */
export function systemProxyFor(
  url: string,
  sp: SystemProxy = readSystemProxy(),
): { server?: string; why: string } {
  let host = '';
  let scheme = 'https';
  try {
    const u = new URL(url);
    host = u.hostname;
    scheme = u.protocol.replace(':', '');
  } catch {}
  for (const b of sp.bypass ?? []) {
    if (
      (b === '<local>' && host && !host.includes('.')) ||
      (b !== '<local>' && glob(b.replace(/^\./, '*.')).test(host))
    )
      return { why: `${host} is in the bypass list (${b})` };
  }
  if (sp.pac) {
    if (!sp.pacText)
      return { why: `the automatic proxy script is not loaded (${sp.unknown ?? 'not fetched yet'})` };
    try {
      const first = runPac(sp.pacText, url).split(';')[0].trim();
      const m = /^(PROXY|HTTPS)\s+(\S+)/i.exec(first);
      return m
        ? { server: `http://${m[2]}`, why: `the automatic proxy script says ${first}` }
        : { why: `the automatic proxy script says ${first}` };
    } catch (e) {
      return { why: `the automatic proxy script failed: ${(e as Error).message}` };
    }
  }
  const s = sp.byScheme?.[scheme] ?? sp.byScheme?.http ?? sp.server;
  if (!s) return { why: sp.source };
  return { server: /^\w+:\/\//.test(s) ? s : `http://${s}`, why: sp.source };
}
