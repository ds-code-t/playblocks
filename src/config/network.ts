// Proxies and certificates.
//
// Named maps, referenced by name: a proxy map and a certificate map, plus a no-proxy list, client
// certificates and a browser download host. Each map's default entry is "system": the machine's own
// proxy settings and trusted certificates. "system" can be switched off or deleted, and a strict
// option uses only named entries. PlayBlocks passes the chosen entries to any program it starts
// through the standard variables (HTTPS_PROXY, NO_PROXY, NODE_EXTRA_CA_CERTS,
// PLAYWRIGHT_DOWNLOAD_HOST). Every run's log says which source was used.
//
// This module is pure: it reads the settings it is given and the environment, never the network.
// The doctor (`networkDoctor`) is the one part that reaches out, and only when asked.
import { X509Certificate } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { later, PbError } from '../registry/index.ts';
import { readSystemProxy, type SystemProxy, systemProxyFor } from './sysproxy.ts';

/** One proxy: a URL (http://host:port) and the hosts that skip it. */
interface ProxyEntry {
  url?: string;
  noProxy?: string[];
  username?: string;
  /** The environment variable holding the password (secrets stay out of files). */
  passwordVar?: string;
}

/** One certificate: a PEM file, or something inside one (subject, fingerprint) to find it by. */
interface CertEntry {
  file?: string;
  subject?: string;
  fingerprint?: string;
}

export interface NetworkSettings {
  /** "system": the operating system's own settings; "environment": the standard variables. */
  proxies: Record<string, ProxyEntry | 'system' | 'environment'>;
  certificates: Record<string, CertEntry | 'system'>;
  /** The entries used when nothing names one ("system" by default). */
  proxy: string;
  certificate: string;
  /** Strict: only named entries; "system" is never used, even as a default. */
  strict: boolean;
  /** A host for browser downloads (PLAYWRIGHT_DOWNLOAD_HOST). */
  downloadHost?: string;
}

export const NETWORK_DEFAULTS: NetworkSettings = {
  proxies: { system: 'system', environment: 'environment' },
  certificates: { system: 'system' },
  proxy: 'system',
  certificate: 'system',
  strict: false,
};

/** A proxy URL fit for a log: any user name and password inside it are left out. */
function safeUrl(url: string): string {
  try {
    const u = new URL(url);
    if (!u.username && !u.password) return url;
    u.username = '';
    u.password = '';
    return u.toString();
  } catch {
    return url.replace(/\/\/[^@/]*@/, '//');
  }
}

/** The proxy in this process's standard variables (the "environment" entry). */
function environmentProxy(env: NodeJS.ProcessEnv = process.env): ProxyEntry | undefined {
  const url = env.HTTPS_PROXY ?? env.https_proxy ?? env.HTTP_PROXY ?? env.http_proxy;
  if (!url) return undefined;
  const no = env.NO_PROXY ?? env.no_proxy;
  return {
    url,
    ...(no
      ? {
          noProxy: no
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        }
      : {}),
  };
}

/** The proxy entry chosen by name (or the map's default), with where it came from. */
export function chooseProxy(
  st: NetworkSettings,
  name?: string,
  env: NodeJS.ProcessEnv = process.env,
  sys?: SystemProxy,
): { name: string; entry?: ProxyEntry; source: string } {
  const n = name ?? st.proxy;
  const e = st.proxies[n];
  if (e === undefined)
    throw new PbError('E_CONFIG', `no proxy named "${n}"`, { candidates: Object.keys(st.proxies) });
  if (e === 'system' || e === 'environment') {
    if (st.strict)
      throw new PbError(
        'E_CONFIG',
        `the proxy "${n}" is the machine's own, and network.strict allows only named entries`,
        {
          possibleCause:
            'the proxy may come from the machine, not from a named entry with a url (network.strict off allows it)',
        },
      );
    if (e === 'environment') {
      const v = environmentProxy(env);
      return {
        name: n,
        entry: v,
        source: v
          ? `environment (${safeUrl(v.url!)} from HTTPS_PROXY or HTTP_PROXY)`
          : 'environment (no proxy variable set)',
      };
    }
    const sp = sys ?? readSystemProxy({ env });
    return {
      name: n,
      ...(sp.server
        ? {
            entry: {
              url: /^\w+:\/\//.test(sp.server) ? sp.server : `http://${sp.server}`,
              ...(sp.bypass ? { noProxy: sp.bypass } : {}),
            },
          }
        : {}),
      source: `system (${sp.source})`,
    };
  }
  return { name: n, entry: e, source: `"${n}" (${e.url ? safeUrl(e.url) : 'no url'})` };
}

/** A PEM file's certificates, each with its subject and fingerprint. */
function certsIn(file: string): { subject: string; fingerprint: string; validTo: Date; pem: string }[] {
  const text = readFileSync(file, 'utf8');
  const pems = text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
  return pems.map((pem) => {
    const c = new X509Certificate(pem);
    return { subject: c.subject, fingerprint: c.fingerprint256, validTo: new Date(c.validTo), pem };
  });
}

/** Where a project keeps its PEM files to be found by subject or fingerprint. */
const CERTS_DIR = 'certs';

/** The certificate file chosen by name (or the map's default), found by file, subject or fingerprint. */
export function chooseCertificate(
  st: NetworkSettings,
  name?: string,
  cwd = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): { name: string; file?: string; source: string } {
  const n = name ?? st.certificate;
  const e = st.certificates[n];
  if (e === undefined)
    throw new PbError('E_CONFIG', `no certificate named "${n}"`, {
      candidates: Object.keys(st.certificates),
    });
  if (e === 'system') {
    if (st.strict)
      throw new PbError(
        'E_CONFIG',
        `the certificate "${n}" is the machine's own, and network.strict allows only named entries`,
      );
    const f = env.NODE_EXTRA_CA_CERTS;
    return {
      name: n,
      file: f,
      source: f ? `system (NODE_EXTRA_CA_CERTS=${f})` : "system (the machine's trusted certificates)",
    };
  }
  if (e.file) return { name: n, file: resolve(cwd, e.file), source: `"${n}" (${e.file})` };
  const dir = join(cwd, CERTS_DIR);
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(pem|crt|cer)$/i.test(f)) : [];
  for (const f of files) {
    const full = join(dir, f);
    try {
      const hit = certsIn(full).find(
        (c) =>
          (e.subject && c.subject.toLowerCase().includes(e.subject.toLowerCase())) ||
          (e.fingerprint &&
            c.fingerprint.replace(/:/g, '').toLowerCase() === e.fingerprint.replace(/:/g, '').toLowerCase()),
      );
      if (hit)
        return {
          name: n,
          file: full,
          source: `"${n}" (${CERTS_DIR}/${f}, found by ${e.subject ? 'subject' : 'fingerprint'})`,
        };
    } catch {}
  }
  throw new PbError('E_CONFIG', `no PEM file in ${CERTS_DIR}/ matches the certificate "${n}"`, {
    possibleCause: `the PEM file may not be in ${CERTS_DIR}/ yet, or the entry may not name its file`,
  });
}

/** The variables a program PlayBlocks starts gets, for the chosen entries (Java and others included). */
export function networkEnv(
  st: NetworkSettings,
  names: { proxy?: string; certificate?: string } = {},
  cwd = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const out: Record<string, string> = {};
  const p = chooseProxy(st, names.proxy, env).entry;
  if (p?.url) {
    let url = p.url;
    if (p.username) {
      const pw = p.passwordVar ? (env[p.passwordVar] ?? '') : '';
      const u = new URL(url);
      u.username = p.username;
      u.password = pw;
      url = u.toString();
    }
    out.HTTPS_PROXY = url;
    out.HTTP_PROXY = url;
  }
  if (p?.noProxy?.length) out.NO_PROXY = p.noProxy.join(',');
  const c = chooseCertificate(st, names.certificate, cwd, env).file;
  if (c) out.NODE_EXTRA_CA_CERTS = c;
  if (st.downloadHost) out.PLAYWRIGHT_DOWNLOAD_HOST = st.downloadHost;
  return out;
}

/** Playwright's proxy option for a browser or a request context (undefined: the machine's own). */
export function playwrightProxy(
  st: NetworkSettings,
  name?: string,
  env: NodeJS.ProcessEnv = process.env,
): { server: string; bypass?: string; username?: string; password?: string } | undefined {
  const c = chooseProxy(st, name, env);
  // The machine's own entries: browsers read them themselves (Chrome reads Windows' settings).
  const kind = st.proxies[c.name];
  if (kind === 'system' || kind === 'environment' || !c.entry?.url) return undefined;
  const e = c.entry;
  return {
    server: e.url!,
    ...(e.noProxy?.length ? { bypass: e.noProxy.join(',') } : {}),
    ...(e.username
      ? { username: e.username, password: e.passwordVar ? (env[e.passwordVar] ?? '') : '' }
      : {}),
  };
}

/**
 * The proxy a service call to this address goes through. Node's own requests read no system
 * settings, so the "system" entry is worked out here (the Windows panel, its automatic proxy
 * script per address, WinHTTP); "environment" is left to the variables.
 */
export function callProxy(
  st: NetworkSettings,
  url: string,
  name?: string,
  env: NodeJS.ProcessEnv = process.env,
): { server: string; bypass?: string; username?: string; password?: string } | undefined {
  const n = name ?? st.proxy;
  if (st.proxies[n] === 'system' && !st.strict) {
    const r = systemProxyFor(url, readSystemProxy({ env }));
    return r.server ? { server: r.server } : undefined;
  }
  return playwrightProxy(st, name, env);
}

/** Where the two machine entries differ (information for the health check, never an error). */
export function machineEntriesDiffer(
  env: NodeJS.ProcessEnv = process.env,
  sys?: SystemProxy,
): string | undefined {
  const sp = sys ?? readSystemProxy({ env });
  const ev = environmentProxy(env)?.url;
  const sv = sp.pac ? `script ${sp.pac}` : sp.server;
  const norm = (u?: string) => u?.replace(/^\w+:\/\//, '').replace(/\/$/, '');
  if (norm(ev) === norm(sv)) return undefined;
  return `the "system" entry (${sp.source}) and the "environment" entry (${ev ? safeUrl(ev) : 'no proxy variable'}) differ; each is used only where it is named`;
}

/** What the network says that means a certificate or proxy problem, and what it means in plain words. */
const ROOT_CAUSES: { re: RegExp; kind: 'certificate' | 'proxy'; says: string }[] = [
  {
    re: /unable to (?:get local issuer|verify the first) certificate|UNABLE_TO_(?:GET_ISSUER_CERT|VERIFY_LEAF)/i,
    kind: 'certificate',
    says: "the server's certificate was signed by an issuer this machine does not trust",
  },
  {
    re: /self[- ]signed certificate in certificate chain|SELF_SIGNED_CERT_IN_CHAIN/i,
    kind: 'certificate',
    says: 'a self-signed certificate sits in the chain (often a company proxy that inspects traffic)',
  },
  {
    re: /self[- ]signed certificate|DEPTH_ZERO_SELF_SIGNED_CERT/i,
    kind: 'certificate',
    says: 'the server uses a self-signed certificate',
  },
  {
    re: /certificate has expired|CERT_HAS_EXPIRED|ERR_CERT_DATE_INVALID/i,
    kind: 'certificate',
    says: "the server's certificate has expired",
  },
  {
    re: /Hostname\/IP does not match|ERR_TLS_CERT_ALTNAME_INVALID|ERR_CERT_COMMON_NAME_INVALID/i,
    kind: 'certificate',
    says: 'the certificate is for another host name',
  },
  {
    re: /ERR_CERT_AUTHORITY_INVALID/i,
    kind: 'certificate',
    says: 'the browser does not trust the certificate authority',
  },
  { re: /ERR_CERT_/i, kind: 'certificate', says: 'the browser does not accept the certificate' },
  {
    re: /ERR_PROXY_CONNECTION_FAILED|ERR_TUNNEL_CONNECTION_FAILED|proxy.*(?:timed out|refused|ECONNREFUSED)/i,
    kind: 'proxy',
    says: 'the proxy could not be reached',
  },
  {
    re: /^407$|Proxy Authentication Required|ERR_(?:UNEXPECTED_)?PROXY_AUTH/i,
    kind: 'proxy',
    says: 'the proxy asked for a login',
  },
];

/** What a browser says of a login asked for on the way, by the proxy or by the site itself. */
const LOGIN = /ERR_INVALID_AUTH_CREDENTIALS/;

/**
 * What the network said where it is behind a failure: the code of a page that did not load
 * (`page.goto: net::ERR_…`), the code of a request's error (`CERT_HAS_EXPIRED`), the status or the error a
 * service call came back with. Nothing for any other failure, whatever words it quotes: a check of a page
 * that says `Order 407` failed over the order.
 */
function saidByNetwork(e: unknown): string[] {
  const said: string[] = [];
  for (let x = e, deep = 0; x && typeof x === 'object' && deep < 5; x = (x as Error).cause, deep++) {
    const { message, code, status, error } = x as {
      message?: unknown;
      code?: unknown;
      status?: unknown;
      error?: unknown;
    };
    const load = /^\w+\.\w+: net::(ERR_\w+)/.exec(String(message ?? ''))?.[1];
    for (const v of [load, code, status, error])
      if (typeof v === 'string' || typeof v === 'number') said.push(String(v));
  }
  return said;
}

/**
 * A certificate or proxy error, named as the likely root cause (it comes before the timeouts that
 * follow it): the host, what is wrong, the entry used and where that setting came from.
 */
export function networkRootCause(
  e: Error,
  st?: NetworkSettings,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const said = saidByNetwork(e);
  const proxied = () => {
    try {
      return !!st && !!chooseProxy(st, undefined, env).entry;
    } catch {
      return false;
    }
  };
  const hit =
    ROOT_CAUSES.find((r) => said.some((x) => r.re.test(x))) ??
    (said.some((x) => LOGIN.test(x)) && proxied()
      ? { kind: 'proxy', says: 'the proxy, or the site itself, asked for a login' }
      : undefined);
  if (!hit) return undefined;
  const host = /https?:\/\/([^/\s'"]+)/.exec(e.message)?.[1];
  let used = '';
  try {
    if (st)
      used =
        hit.kind === 'proxy'
          ? `; proxy used: ${chooseProxy(st, undefined, env).source}`
          : `; certificates: ${chooseCertificate(st, undefined, process.cwd(), env).source}`;
  } catch {}
  return `likely root cause (${hit.kind}): ${hit.says}${host ? ` for ${host}` : ''}${used}`;
}

export interface DoctorLine {
  level: 'ok' | 'warn' | 'error';
  text: string;
  fix?: string;
}

/**
 * The network doctor: cheap checks at run start (certificates expiring soon, unreadable files, an
 * unreachable proxy) and the machine-wide variables that quietly override the project's own. With
 * targets, each is tried through the chosen proxy. Says plainly what to fix.
 */
export async function networkDoctor(
  st: NetworkSettings,
  opts: { cwd?: string; env?: NodeJS.ProcessEnv; targets?: string[]; reach?: boolean } = {},
): Promise<DoctorLine[]> {
  const env = opts.env ?? process.env;
  const cwd = opts.cwd ?? process.cwd();
  const out: DoctorLine[] = [];
  // Machine-wide variables that override the project's choices without saying so.
  for (const v of [
    'HTTPS_PROXY',
    'HTTP_PROXY',
    'NO_PROXY',
    'NODE_EXTRA_CA_CERTS',
    'NODE_TLS_REJECT_UNAUTHORIZED',
  ]) {
    const val = env[v] ?? env[v.toLowerCase()];
    if (val === undefined) continue;
    if (v === 'NODE_TLS_REJECT_UNAUTHORIZED' && val === '0')
      out.push({
        level: 'error',
        text: 'NODE_TLS_REJECT_UNAUTHORIZED=0 turns off certificate checks for every program',
        fix: 'remove it and name the certificate the server needs instead',
      });
    else if (st.proxy !== 'environment' && /PROXY/.test(v))
      out.push({
        level: 'warn',
        text: `${v}=${val} is set on this machine; programs PlayBlocks starts get the "${st.proxy}" entry instead`,
        fix: 'nothing, unless another tool should use the project entry too',
      });
    else
      out.push({
        level: 'ok',
        text: `${v}=${/PROXY$/.test(v) ? safeUrl(val) : val} (${/PROXY$/.test(v) ? 'used by the "environment" entry' : 'the machine\'s own, used by "system"'})`,
      });
  }
  // The two machine entries, and whether they differ (information only).
  out.push({ level: 'ok', text: `system entry: ${readSystemProxy({ env }).source}` });
  const differ = machineEntriesDiffer(env);
  if (differ) out.push({ level: 'ok', text: differ });
  // The chosen entries.
  try {
    out.push({ level: 'ok', text: `proxy: ${chooseProxy(st, undefined, env).source}` });
  } catch (e) {
    out.push({ level: 'error', text: (e as Error).message, fix: (e as PbError).possibleCause });
  }
  for (const n of Object.keys(st.certificates)) {
    try {
      const c = chooseCertificate(st, n, cwd, env);
      if (!c.file) {
        out.push({ level: 'ok', text: `certificate ${c.source}` });
        continue;
      }
      if (!existsSync(c.file)) {
        out.push({
          level: 'error',
          text: `certificate "${n}": ${c.file} is missing`,
          fix: 'fix the path or put the PEM file there',
        });
        continue;
      }
      const certs = certsIn(c.file);
      let soonest = Number.POSITIVE_INFINITY;
      for (const cert of certs) {
        const days = Math.round((cert.validTo.getTime() - Date.now()) / 86_400_000);
        soonest = Math.min(soonest, days);
        const who = cert.subject.split('\n').find((x) => x.startsWith('CN=')) ?? cert.subject.split('\n')[0];
        if (days < 0)
          out.push({
            level: 'error',
            text: `certificate "${n}" (${who}) expired ${-days} day(s) ago`,
            fix: 'renew it',
          });
        else if (days < 30)
          out.push({
            level: 'warn',
            text: `certificate "${n}" (${who}) expires in ${days} day(s)`,
            fix: 'renew it soon',
          });
        else if (certs.length === 1)
          out.push({ level: 'ok', text: `certificate "${n}" (${who}) valid for ${days} more days` });
      }
      if (certs.length > 1 && soonest >= 30)
        out.push({
          level: 'ok',
          text: `certificate "${n}": ${certs.length} certificates in ${c.file}, the nearest expiry in ${soonest} days`,
        });
    } catch (e) {
      out.push({ level: 'error', text: (e as Error).message, fix: (e as PbError).possibleCause });
    }
  }
  // The proxy itself, and each target through it: only when asked (this reaches the network).
  if (opts.reach) {
    const p = (() => {
      try {
        return chooseProxy(st, undefined, env).entry;
      } catch {
        return undefined;
      }
    })();
    if (p?.url) out.push(await reachable(p.url, 'the proxy'));
    for (const t of opts.targets ?? []) out.push(await reachable(t, t));
  }
  return out;
}

async function reachable(url: string, what: string): Promise<DoctorLine> {
  const { connect } = await later(() => import('node:net'));
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { level: 'error', text: `${what}: "${url}" is not a URL` };
  }
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  return new Promise((done) => {
    const s = connect({ host: u.hostname, port, timeout: 3000 });
    s.on('connect', () => {
      s.destroy();
      done({ level: 'ok', text: `${what} answers at ${u.hostname}:${port}` });
    });
    const fail = (why: string) => {
      s.destroy();
      done({
        level: 'error',
        text: `${what} does not answer at ${u.hostname}:${port} (${why})`,
        fix: 'check the address, the VPN, or the proxy entry',
      });
    };
    s.on('timeout', () => fail('timed out'));
    s.on('error', (e) => fail(e.message));
  });
}
