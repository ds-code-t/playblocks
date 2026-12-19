// Certificate tools for agents: read the machine's proxy and certificate settings, and fetch the
// chain a site serves, both read-only. Trusting a fetched certificate is the person's: only the
// Workbench (the gui surface) may call `net.trust`, and each trust is recorded with who and when.
import { X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { join } from 'node:path';
import * as tls from 'node:tls';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

/** Where trusted certificates are kept, in the project's working folder. */
const CERT_DIR = join('.playblocks', 'certs');

/** One certificate of a chain, as people read it. */
interface CertInfo {
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  /** SHA-256 of the certificate, in hex pairs. */
  fingerprint: string;
  altNames?: string[];
  selfSigned: boolean;
  /** The certificate itself (PEM), only when asked. */
  pem?: string;
}

const env = (k: string): string | undefined => process.env[k] ?? process.env[k.toLowerCase()];

/** The proxy a request to this address goes through, from the environment (NO_PROXY respected). */
export function proxyFor(host: string, secure = true): string | undefined {
  const no = (env('NO_PROXY') ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  const h = host.toLowerCase();
  if (no.some((n) => n === '*' || h === n.replace(/^\./, '') || h.endsWith(n.startsWith('.') ? n : `.${n}`)))
    return undefined;
  return (secure ? env('HTTPS_PROXY') : undefined) ?? env('HTTP_PROXY') ?? env('ALL_PROXY');
}

/** A proxy address with any user and password taken out, for showing. */
const shown = (u: string | undefined) => (u ? u.replace(/\/\/[^@/]*@/, '//***@') : undefined);

/** Every certificate in a PEM bundle. */
function pemCerts(text: string): string[] {
  return text.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [];
}

/** The machine's proxy and certificate settings as Node sees them, and the project's trusted ones. */
function certSettings(cwd: string): Record<string, unknown> {
  const extra = process.env.NODE_EXTRA_CA_CERTS;
  let extraCount: number | string | undefined;
  if (extra)
    try {
      extraCount = pemCerts(readFileSync(extra, 'utf8')).length;
    } catch (e) {
      extraCount = `not readable: ${(e as Error).message}`;
    }
  const getCA = (tls as unknown as { getCACertificates?: (t: string) => string[] }).getCACertificates;
  const count = (t: string) => {
    try {
      return getCA?.(t).length;
    } catch {
      return undefined;
    }
  };
  const trusted = readTrusted(cwd);
  return {
    proxy: {
      https: shown(env('HTTPS_PROXY')),
      http: shown(env('HTTP_PROXY')),
      all: shown(env('ALL_PROXY')),
      noProxy: env('NO_PROXY'),
    },
    certificates: {
      bundled: tls.rootCertificates.length,
      ...(count('system') !== undefined ? { system: count('system') } : {}),
      ...(extra ? { extraFile: extra, extra: extraCount } : {}),
      ...(process.env.SSL_CERT_FILE ? { sslCertFile: process.env.SSL_CERT_FILE } : {}),
      ...(process.env.NODE_USE_SYSTEM_CA ? { useSystemCa: process.env.NODE_USE_SYSTEM_CA } : {}),
      checksOff: process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0',
    },
    trusted: trusted.map(({ pem: _pem, ...t }) => t),
    ...(trusted.length
      ? { bundle: join(CERT_DIR, 'bundle.pem'), use: `NODE_EXTRA_CA_CERTS=${join(CERT_DIR, 'bundle.pem')}` }
      : {}),
  };
}

function info(c: X509Certificate, pem: boolean): CertInfo {
  return {
    subject: c.subject.replace(/\n/g, ', '),
    issuer: c.issuer.replace(/\n/g, ', '),
    validFrom: new Date(c.validFrom).toISOString(),
    validTo: new Date(c.validTo).toISOString(),
    fingerprint: c.fingerprint256,
    ...(c.subjectAltName ? { altNames: c.subjectAltName.split(', ') } : {}),
    selfSigned: c.subject === c.issuer,
    ...(pem ? { pem: c.toString() } : {}),
  };
}

/** A tunnel through an HTTP proxy to host:port (CONNECT). */
function tunnel(
  proxy: string,
  host: string,
  port: number,
  timeout: number,
): Promise<import('node:net').Socket> {
  const p = new URL(proxy);
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      host: p.hostname,
      port: Number(p.port || 80),
      method: 'CONNECT',
      path: `${host}:${port}`,
      timeout,
      headers: p.username
        ? {
            'Proxy-Authorization': `Basic ${Buffer.from(`${decodeURIComponent(p.username)}:${decodeURIComponent(p.password)}`).toString('base64')}`,
          }
        : {},
    });
    req.on('connect', (res, socket) =>
      res.statusCode === 200 ? resolve(socket) : reject(new Error(`the proxy answered ${res.statusCode}`)),
    );
    req.on('timeout', () => req.destroy(new Error('the proxy did not answer in time')));
    req.on('error', reject);
    req.end();
  });
}

/**
 * The chain a site serves, leaf first, and whether this machine trusts it (and why not). Nothing is
 * trusted or changed. Goes through the proxy the environment names, unless told not to.
 */
export async function fetchChain(
  address: string,
  opts: { timeout?: number; pem?: boolean; proxy?: boolean; ca?: string[] } = {},
): Promise<{ host: string; port: number; via?: string; trusted: boolean; why?: string; chain: CertInfo[] }> {
  const m = /^(?:https:\/\/)?(\[[^\]]+\]|[^:/]+)(?::(\d+))?/.exec(address.trim());
  if (!m) throw new PbError('E_INPUT', `"${address}" is not a host or an https address`);
  const host = m[1].replace(/^\[|\]$/g, '');
  const port = Number(m[2] ?? 443);
  const timeout = opts.timeout ?? 10_000;
  const via = opts.proxy === false ? undefined : proxyFor(host);
  const socket = via ? await tunnel(via, host, port, timeout) : undefined;
  const ca = [...tls.rootCertificates, ...(opts.ca ?? [])];
  const s = await new Promise<tls.TLSSocket>((resolve, reject) => {
    const t = tls.connect({
      host,
      port,
      ...(socket ? { socket } : {}),
      servername: /^[\d.:]+$/.test(host) ? undefined : host,
      rejectUnauthorized: false,
      ...(opts.ca ? { ca } : {}),
      timeout,
    });
    t.once('secureConnect', () => resolve(t));
    t.once('timeout', () => t.destroy(new Error(`${host}:${port} did not answer in time`)));
    t.once('error', reject);
  }).catch((e: Error) => {
    throw new PbError('E_IO', `could not open TLS to ${host}:${port}: ${e.message}`, {
      possibleCause: via
        ? `this may be because the proxy ${shown(via)} refused it (net.chain --proxy false goes direct)`
        : 'this may be because the host is unreachable from here, or a proxy is needed (HTTPS_PROXY)',
    });
  });
  const chain: CertInfo[] = [];
  const seen = new Set<string>();
  let cur: tls.DetailedPeerCertificate | undefined = s.getPeerCertificate(true);
  while (cur?.raw && !seen.has(cur.fingerprint256)) {
    seen.add(cur.fingerprint256);
    chain.push(info(new X509Certificate(cur.raw), !!opts.pem));
    cur = cur.issuerCertificate;
  }
  const trusted = s.authorized;
  const why = s.authorizationError ? String(s.authorizationError) : undefined;
  s.destroy();
  return { host, port, ...(via ? { via: shown(via) } : {}), trusted, ...(why ? { why } : {}), chain };
}

interface Trusted {
  fingerprint: string;
  subject: string;
  host: string;
  at: string;
  by: string;
  pem: string;
}

function readTrusted(cwd: string): Trusted[] {
  const f = join(cwd, CERT_DIR, 'trusted.json');
  if (!existsSync(f)) return [];
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as Trusted[];
  } catch {
    return [];
  }
}

/** Record a certificate as trusted by the person and rewrite the bundle Node can load. */
function trustCertificate(cwd: string, t: Omit<Trusted, 'at'>): { bundle: string; count: number } {
  const dir = join(cwd, CERT_DIR);
  mkdirSync(dir, { recursive: true });
  const list = readTrusted(cwd).filter((x) => x.fingerprint !== t.fingerprint);
  list.push({ ...t, at: new Date().toISOString() });
  writeFileSync(join(dir, 'trusted.json'), `${JSON.stringify(list, null, 2)}\n`);
  const bundle = join(dir, 'bundle.pem');
  writeFileSync(bundle, `${list.map((x) => x.pem.trim()).join('\n')}\n`);
  return { bundle: join(CERT_DIR, 'bundle.pem'), count: list.length };
}

const certSettingsOp = defineOp({
  name: 'net.certs',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 23, next: '`net_chain <host[:port]>` for one site' },
  summary:
    "The machine's proxy and certificate settings as Node sees them (proxy variables, bundled, system and extra CA certificates, whether checks are off) and the certificates the person trusted for this project; read-only",
  tags: READ,
  params: {},
  run: (_i: Record<string, never>, ctx) => certSettings(ctx.cwd),
});

const certChainOp = defineOp({
  name: 'net.chain',
  group: 'devtools',
  guide: {
    layer: 'devtools',
    rank: 24,
    next: '`ask` the person to trust it: trusting a certificate is their own act in the Workbench (Settings ▸ Certificates: check the site, then Trust; `net_trust`, recorded in `.playblocks/certs/`)',
  },
  summary:
    'Fetch the certificate chain a site serves (leaf first) and say whether this machine trusts it, and why not; read-only, through the proxy in the environment',
  example: 'npx playblocks net.chain intranet.example.com:8443',
  tags: READ,
  params: {
    address: { type: 'string', required: true, pos: 0, desc: 'host, host:port or an https address' },
    pem: { type: 'boolean', desc: 'include each certificate as PEM' },
    proxy: { type: 'boolean', default: true, desc: 'go through the proxy the environment names' },
    timeout: { type: 'number', default: 10_000 },
  },
  run: (i: { address: string; pem?: boolean; proxy?: boolean; timeout?: number }) =>
    fetchChain(i.address, {
      ...(i.pem ? { pem: true } : {}),
      ...(i.proxy === false ? { proxy: false } : {}),
      ...(i.timeout ? { timeout: i.timeout } : {}),
    }),
});

const certTrustOp = defineOp({
  name: 'net.trust',
  group: 'devtools',
  summary:
    "Trust a certificate a site serves, for this project: the person's own action in the Workbench, never an agent's; it is recorded (who, when, which) in .playblocks/certs and written to a bundle for NODE_EXTRA_CA_CERTS",
  // The person's own click in the Workbench: a human-mode action on the gui surface only.
  tags: { input: ['human'], view: ['human'], on: ['gui'], effect: 'write' },
  params: {
    address: { type: 'string', required: true, pos: 0, desc: 'the site it was fetched from' },
    fingerprint: {
      type: 'string',
      required: true,
      desc: 'the SHA-256 fingerprint of the certificate to trust, as net.chain gives it',
    },
  },
  async run(i: { address: string; fingerprint: string }, ctx) {
    if (ctx.actor !== 'person')
      throw new PbError('E_TIER', "trusting a certificate is the person's decision", {
        possibleCause:
          'this may be because an agent asked; ask the person (ask) to trust it in the Workbench',
      });
    const got = await fetchChain(i.address, { pem: true });
    const want = i.fingerprint.trim().toUpperCase();
    const c = got.chain.find((x) => x.fingerprint.toUpperCase() === want);
    if (!c)
      throw new PbError(
        'E_NOT_FOUND',
        `${got.host}:${got.port} does not serve a certificate with that fingerprint`,
        {
          possibleCause: 'this may be because the site serves another certificate now (net.chain shows it)',
        },
      );
    const kept = trustCertificate(ctx.cwd, {
      fingerprint: c.fingerprint,
      subject: c.subject,
      host: `${got.host}:${got.port}`,
      by: 'the person',
      pem: c.pem!,
    });
    return {
      trusted: c.subject,
      fingerprint: c.fingerprint,
      ...kept,
      use: `NODE_EXTRA_CA_CERTS=${kept.bundle}`,
    };
  },
});

export const certOps: OpDef[] = [certSettingsOp, certChainOp, certTrustOp];
