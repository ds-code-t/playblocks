import { PbError } from '../registry/index.ts';
import type { Adapter, AdapterOptions, CallRequest } from './types.ts';
import { parseXml } from './xml.ts';

const adapters = new Map<string, Adapter>();

export function registerAdapter(a: Adapter): void {
  adapters.set(a.protocol, a);
}

export function getAdapter(protocol: string): Adapter {
  const a = adapters.get(protocol);
  if (!a) {
    throw new PbError('E_UNSUPPORTED', `no adapter for protocol "${protocol}"`, {
      possibleCause: 'no adapter may be registered for it yet (registerAdapter() adds one)',
      candidates: [...adapters.keys()],
    });
  }
  return a;
}

export function listAdapters(): string[] {
  return [...adapters.keys()];
}

function cookieHeader(c?: Record<string, string>): Record<string, string> {
  if (!c || !Object.keys(c).length) return {};
  return {
    cookie: Object.entries(c)
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('; '),
  };
}

/** The proxy and extra certificates service calls use (set by the steps module from the settings). */
export interface CallNetwork {
  proxy?: { server: string; bypass?: string; username?: string; password?: string };
  /** A PEM file whose certificates calls trust on top of the machine's own. */
  caFile?: string;
  /** The proxy for one address, when it depends on the address (an automatic proxy script). */
  proxyFor?: (url: string) => CallNetwork['proxy'];
}
let callNetwork: (() => CallNetwork | undefined) | undefined;
const trusted = new Set<string>();

/** Where service calls get their proxy and certificates (the network settings' chosen entries). */
export function setCallNetwork(fn: (() => CallNetwork | undefined) | undefined): void {
  callNetwork = fn;
}

async function networkForCall(): Promise<CallNetwork | undefined> {
  let net: CallNetwork | undefined;
  try {
    net = callNetwork?.();
  } catch {
    return undefined;
  }
  if (net?.caFile && !trusted.has(net.caFile)) {
    trusted.add(net.caFile);
    try {
      const tls = await import('node:tls');
      const { readFileSync } = await import('node:fs');
      const pems =
        readFileSync(net.caFile, 'utf8').match(
          /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g,
        ) ?? [];
      const t = tls as unknown as {
        getCACertificates?: (k: string) => string[];
        setDefaultCACertificates?: (c: string[]) => void;
      };
      if (pems.length && t.setDefaultCACertificates && t.getCACertificates)
        t.setDefaultCACertificates([...t.getCACertificates('default'), ...pems]);
    } catch {}
  }
  return net;
}

async function httpSend(
  req: CallRequest,
  opts: AdapterOptions,
  parse: (text: string, type: string) => unknown,
) {
  const { request } = await import('@playwright/test');
  const net = opts.request ? undefined : await networkForCall();
  const proxy = net?.proxyFor && req.endpoint ? net.proxyFor(req.endpoint) : net?.proxy;
  const ctx = opts.request ?? (await request.newContext(proxy ? { proxy } : undefined));
  try {
    const headers = { ...(req.headers ?? {}), ...cookieHeader(req.cookies) };
    const res = await ctx.fetch(req.endpoint!, {
      method: req.method ?? 'GET',
      headers,
      params: req.query as Record<string, string>,
      data: req.body as string | Buffer | Record<string, unknown> | undefined,
      timeout: req.timeout,
      failOnStatusCode: false,
    });
    const text = await res.text();
    const type = res.headers()['content-type'] ?? '';
    let body: unknown = text;
    try {
      body = parse(text, type);
    } catch {}
    return { status: res.status(), headers: res.headers(), body };
  } catch (e) {
    return { status: 0, error: (e as Error).message.split('\n')[0] };
  } finally {
    if (!opts.request) await ctx.dispose();
  }
}

const parseAuto = (text: string, type: string): unknown => {
  if (/json/.test(type) || /^\s*[[{]/.test(text)) return JSON.parse(text);
  if (/xml/.test(type) || /^\s*</.test(text)) return parseXml(text);
  return text;
};

export const httpAdapter: Adapter = {
  protocol: 'http',
  effect: (r) => (/^(GET|HEAD|OPTIONS)$/i.test(r.method ?? 'GET') ? 'read' : 'write'),
  send: (req, opts) => httpSend(req, opts, parseAuto),
};

const SOAP_NS = 'http://schemas.xmlsoap.org/soap/envelope/';

export function soapEnvelope(body: string): string {
  if (/<(\w+:)?Envelope[\s>]/.test(body)) return body;
  return `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="${SOAP_NS}"><soap:Body>${body}</soap:Body></soap:Envelope>`;
}

export const soapAdapter: Adapter = {
  protocol: 'soap',
  effect: (r) =>
    /^(get|find|list|search|query|read)/i.test(r.action?.split('/').pop() ?? '') ? 'read' : 'write',
  async send(req, opts) {
    const res = await httpSend(
      {
        ...req,
        method: req.method ?? 'POST',
        headers: {
          'content-type': 'text/xml; charset=utf-8',
          ...(req.action ? { soapaction: req.action } : {}),
          ...req.headers,
        },
        body: soapEnvelope(String(req.body ?? '')),
      },
      opts,
      (text) => parseXml(text),
    );
    const env = (res.body as { Envelope?: { Body?: Record<string, unknown> } } | undefined)?.Envelope;
    if (!env?.Body) return res;
    const fault = env.Body.Fault as { faultstring?: string } | undefined;
    return { ...res, body: env.Body, error: fault ? String(fault.faultstring ?? 'SOAP fault') : res.error };
  },
};

type Db = {
  close(): void;
  prepare(sql: string): {
    all(...p: unknown[]): unknown[];
    run(...p: unknown[]): { changes: number | bigint };
  };
};
const dbs = new Map<string, Db>();

/**
 * Close the SQLite files that `sqlite` calls opened in this process (they stay open for reuse).
 * Useful in a teardown, for example before deleting a database file on Windows.
 */
export function closeDatabases(): void {
  for (const db of dbs.values()) db.close();
  dbs.clear();
}

const READ_SQL = /^\s*(select|with|pragma|explain|values)\b/i;

export const sqliteAdapter: Adapter = {
  protocol: 'sqlite',
  effect: (r) => (READ_SQL.test(r.sql ?? '') ? 'read' : 'write'),
  async send(req) {
    try {
      const file = req.endpoint ?? ':memory:';
      let db = dbs.get(file);
      if (!db) {
        const { DatabaseSync } = await import('node:sqlite');
        db = new DatabaseSync(file) as unknown as Db;
        dbs.set(file, db);
      }
      const stmt = db.prepare(req.sql ?? '');
      const params = req.params ?? [];
      if (READ_SQL.test(req.sql ?? '')) {
        const rows = stmt.all(...params).map((r) => ({ ...(r as object) }));
        return { rows, rowCount: rows.length };
      }
      return { rows: [], rowCount: Number(stmt.run(...params).changes) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  },
};

registerAdapter(httpAdapter);
registerAdapter(soapAdapter);
registerAdapter(sqliteAdapter);
