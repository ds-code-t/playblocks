// The installed Chrome DevTools protocol, read once and kept. An agent asks what a method
// takes instead of guessing. The JSON is the computer's copy of the protocol (devtools-protocol).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { PbError } from '../registry/index.ts';

const require = createRequire(import.meta.url);

export interface ProtocolField {
  name: string;
  type: string;
  optional?: boolean;
  description?: string;
}

export interface ProtocolMethod {
  id: string;
  domain: string;
  name: string;
  description: string;
  experimental: boolean;
  parameters: ProtocolField[];
  returns: ProtocolField[];
}

export interface ProtocolDomain {
  domain: string;
  description: string;
  experimental: boolean;
  methods: string[];
  events: string[];
}

interface Index {
  methods: Map<string, ProtocolMethod>;
  domains: Map<string, ProtocolDomain>;
}

let cached: Index | undefined;

function clip(s: unknown, n = 240): string | undefined {
  if (typeof s !== 'string' || !s) return undefined;
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

function field(p: {
  name?: string;
  type?: string;
  $ref?: string;
  optional?: boolean;
  description?: string;
}): ProtocolField | undefined {
  if (!p.name) return undefined;
  const description = clip(p.description, 160);
  return {
    name: p.name,
    type: p.$ref ?? p.type ?? 'any',
    ...(p.optional ? { optional: true } : {}),
    ...(description ? { description } : {}),
  };
}

function loadFile(path: string, index: Index): void {
  const json = JSON.parse(readFileSync(path, 'utf8')) as {
    domains?: {
      domain: string;
      description?: string;
      experimental?: boolean;
      commands?: {
        name: string;
        description?: string;
        experimental?: boolean;
        parameters?: ProtocolField[];
        returns?: ProtocolField[];
      }[];
      events?: { name: string }[];
    }[];
  };
  for (const d of json.domains ?? []) {
    const methods = (d.commands ?? []).map((c) => `${d.domain}.${c.name}`);
    const events = (d.events ?? []).map((e) => `${d.domain}.${e.name}`);
    index.domains.set(d.domain, {
      domain: d.domain,
      description: clip(d.description, 320) ?? '',
      experimental: d.experimental === true,
      methods,
      events,
    });
    for (const c of d.commands ?? []) {
      const id = `${d.domain}.${c.name}`;
      index.methods.set(id, {
        id,
        domain: d.domain,
        name: c.name,
        description: clip(c.description, 320) ?? '',
        experimental: c.experimental === true || d.experimental === true,
        parameters: (c.parameters ?? []).map(field).filter((x): x is ProtocolField => !!x),
        returns: (c.returns ?? []).map(field).filter((x): x is ProtocolField => !!x),
      });
    }
  }
}

/** The protocol index. Loaded the first time something asks. */
export function protocolIndex(): Index {
  if (cached) return cached;
  const pkg = dirname(require.resolve('devtools-protocol/package.json'));
  const index: Index = { methods: new Map(), domains: new Map() };
  loadFile(join(pkg, 'json', 'browser_protocol.json'), index);
  loadFile(join(pkg, 'json', 'js_protocol.json'), index);
  cached = index;
  return index;
}

/** Names close to `q`, for a misspelling. */
export function protocolCandidates(q: string, limit = 8): string[] {
  const { methods, domains } = protocolIndex();
  const all = [...methods.keys(), ...domains.keys()];
  const want = q.toLowerCase();
  const score = (m: string) => {
    const s = m.toLowerCase();
    if (s === want) return 0;
    if (s.endsWith(`.${want}`) || s.includes(want)) return 1;
    let i = 0;
    while (i < s.length && i < want.length && s[i] === want[i]) i++;
    return 100 - i;
  };
  return all.sort((a, b) => score(a) - score(b) || a.localeCompare(b)).slice(0, limit);
}

/** A domain, or one method with its parameters and result. */
export function describeProtocol(name: string): ProtocolDomain | ProtocolMethod {
  const index = protocolIndex();
  const method = index.methods.get(name);
  if (method) return method;
  const domain = index.domains.get(name);
  if (domain) return domain;
  throw new PbError('E_INPUT', `no DevTools method "${name}"`, {
    possibleCause: 'the name may be misspelt (cdp.describe lists a method and its parameters)',
    candidates: protocolCandidates(name),
  });
}

/** Domain names, or one domain's methods and events. */
export function listProtocol(
  domain?: string,
): { domains: string[] } | { methods: string[]; events: string[] } {
  const index = protocolIndex();
  if (!domain) return { domains: [...index.domains.keys()] };
  const d = index.domains.get(domain);
  if (!d)
    throw new PbError('E_INPUT', `no DevTools domain "${domain}"`, {
      possibleCause: 'the name may be misspelt (cdp.methods with no domain lists them)',
      candidates: protocolCandidates(domain),
    });
  return { methods: d.methods, events: d.events };
}

/**
 * A Chrome error for a method the protocol knows, as a clear reply. "Not found" on an
 * experimental method means this Chrome does not have it.
 */
export function cdpFailure(method: string, e: unknown): PbError {
  const msg = ((e as Error)?.message ?? String(e)).split('\n')[0];
  const known = protocolIndex().methods.get(method);
  if (/not found|wasn't found|wasn't enabled|not implemented|unknown method/i.test(msg))
    return new PbError('E_UNSUPPORTED', `${method} is not in this Chrome`, {
      possibleCause: known?.experimental
        ? 'this method may be experimental, or newer than this Chrome'
        : 'this Chrome may not implement this method',
    });
  return new PbError('E_STATE', msg);
}
