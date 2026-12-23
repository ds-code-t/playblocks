import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve as resolvePath } from 'node:path';
import { currentTestInfo, data, savePlain, step, treeValue } from '../data/index.ts';
import {
  currentStepPath,
  flagStep,
  recordEvent,
  type UnresolvedMode,
  unfilledDetail,
  unresolvedMode,
} from '../records/index.ts';
import { PbError, toldShort } from '../registry/index.ts';
import {
  forUse,
  maskText,
  maskValue,
  type ResolveOptions,
  resolve,
  resolveDeep,
  scan,
  settling,
  takeHoles,
} from '../template/index.ts';
import { getAdapter } from './adapters.ts';
import type { AdapterOptions, CallDefinition, CallRequest, CallResponse } from './types.ts';

const defined = new Map<string, CallDefinition>();

/** Register a call definition in code. */
export function defineCall(def: CallDefinition): CallDefinition {
  if (!def.name) throw new PbError('E_INPUT', 'a call definition needs a name');
  defined.set(def.name, def);
  return def;
}

function callsDir(cwd = process.cwd()): string {
  return resolvePath(cwd, process.env.PLAYBLOCKS_CALLS_DIR ?? 'calls');
}

function fileDefs(cwd: string): CallDefinition[] {
  const dir = callsDir(cwd);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.call.json'))
    .map((f) => {
      const def = JSON.parse(readFileSync(join(dir, f), 'utf8')) as CallDefinition;
      return { ...def, name: def.name ?? f.replace(/\.call\.json$/, '') };
    });
}

export function listDefinitions(cwd = process.cwd()): CallDefinition[] {
  const byName = new Map(fileDefs(cwd).map((d) => [d.name, d]));
  for (const [n, d] of defined) byName.set(n, d);
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** A call kept as data in the data tree's calls/ folder (data/calls/createOrder.yaml), by any letter case. */
function treeDef(name: string, cwd: string): CallDefinition | undefined {
  let all: unknown;
  try {
    all = treeValue('calls', cwd);
  } catch {
    return undefined;
  }
  if (!all || typeof all !== 'object') return undefined;
  const k = Object.keys(all).find((x) => x.toLowerCase() === name.toLowerCase());
  const def = k ? (all as Record<string, unknown>)[k] : undefined;
  return def && typeof def === 'object' ? ({ name: k, ...(def as object) } as CallDefinition) : undefined;
}

export function getDefinition(name: string, cwd = process.cwd()): CallDefinition {
  const d = defined.get(name) ?? fileDefs(cwd).find((x) => x.name === name) ?? treeDef(name, cwd);
  if (!d) {
    throw new PbError('E_NOT_FOUND', `no call named "${name}"`, {
      possibleCause: `the call may not be defined yet (in ${join(callsDir(cwd), `${name}.call.json`)} or with defineCall()), or it has another name`,
      candidates: listDefinitions(cwd).map((x) => x.name),
    });
  }
  return d;
}

const DB_SCHEMES: Record<string, string> = {
  postgres: 'postgres',
  postgresql: 'postgres',
  mysql: 'mysql',
  mssql: 'mssql',
  sqlserver: 'mssql',
  oracle: 'oracle',
  mongodb: 'mongodb',
  'mongodb+srv': 'mongodb',
};

export function protocolOf(r: CallRequest): string {
  if (r.protocol) return r.protocol;
  // A database URL names its database.
  const scheme = /^([a-z+]+):\/\//i.exec(r.endpoint ?? '')?.[1]?.toLowerCase();
  const db = scheme && DB_SCHEMES[scheme];
  if (db) return db;
  return r.sql !== undefined ? 'sqlite' : r.action !== undefined ? 'soap' : 'http';
}

function sqlValue(given: unknown): unknown {
  const v = forUse(given);
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v !== null && typeof v === 'object' && !(v instanceof Uint8Array)) return JSON.stringify(v);
  return v;
}

/** Turn every {{...}} in SQL into a bound ? parameter. Text is never pasted into SQL. */
export function bindSql(sql: string, opts: ResolveOptions): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  let out = '';
  for (const p of scan(sql)) {
    if (p.kind === 'text') out += p.text;
    else {
      params.push(sqlValue(resolve(`{{${p.raw}}}`, opts)));
      out += '?';
    }
  }
  return { sql: out, params };
}

/** Resolve templates in a request. */
const xmlEscape = (t: string) =>
  t
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export function resolveRequest(
  def: CallRequest,
  opts: ResolveOptions,
  unresolved: UnresolvedMode = 'warn',
): CallRequest {
  const { sql, params, ...rest } = def as CallDefinition;
  const req = resolveDeep(
    Object.fromEntries(
      Object.entries(rest).filter(
        ([k]) => !['run', 'expect', 'defaults', 'description', 'saveAs', 'name'].includes(k),
      ),
    ),
    opts,
  ) as CallRequest;
  const unfilled = takeHoles();
  // In XML everything is text, so each inserted value is escaped.
  const raw = (rest as { body?: unknown }).body;
  if (typeof raw === 'string' && /^\s*</.test(raw)) {
    req.body = resolve(raw, { ...opts, escape: xmlEscape }) as CallRequest['body'];
    unfilled.push(...takeHoles());
  }
  // A request leaves PlayBlocks: templates still unfilled in it are flagged, or an
  // error where the block says so.
  const mode = unresolvedMode(unresolved);
  if (unfilled.length && mode === 'error')
    throw new PbError(
      'E_TEMPLATE',
      `the request still has unfilled templates: ${[...new Set(unfilled)].join(', ')}`,
      {
        possibleCause:
          'nothing may have saved these values before the call, and they have no default ({{$default(x, "...")}}); a block that sends them as written sets unresolved: off',
      },
    );
  if (unfilled.length && mode === 'warn')
    flagStep('unfilled', unfilledDetail('sent', unfilled, currentStepPath() || undefined));
  if (sql !== undefined) {
    const bound = bindSql(sql, opts);
    if (bound.params.length && params?.length) {
      throw new PbError('E_INPUT', 'use either {{...}} references or params in SQL, not both');
    }
    req.sql = bound.sql;
    req.params = bound.params.length ? bound.params : (params ?? []).map((p) => sqlValue(resolve(p, opts)));
  }
  // A request leaves PlayBlocks: tagged literals come off ([~raw: …~] gives its text, [~mask: …~]
  // its secret).
  return forUse(req);
}

const SECRET_HEADERS = /^(authorization|cookie|set-cookie|x-api-key|proxy-authorization)$/i;
const BODY_LIMIT = 8 * 1024;

function maskHeaders(h?: Record<string, string>): Record<string, string> | undefined {
  if (!h) return h;
  return Object.fromEntries(Object.entries(h).map(([k, v]) => [k, SECRET_HEADERS.test(k) ? '******' : v]));
}

function trimBody(body: unknown): { body: unknown; full?: string } {
  if (body === undefined) return { body };
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  if (text.length <= BODY_LIMIT) return { body };
  return { body: `${toldShort(text, BODY_LIMIT)}(trimmed, ${text.length} chars)`, full: text };
}

async function capture(name: string, req: CallRequest, res: CallResponse, effect: string): Promise<void> {
  // What was sent and what came back are values: a number in them may be a secret.
  const reqBody = trimBody(maskValue(req.body));
  const resBody = trimBody(maskValue(res.body));
  recordEvent({
    type: 'call',
    name,
    protocol: protocolOf(req),
    effect,
    request: {
      ...req,
      headers: maskHeaders(req.headers),
      cookies: req.cookies ? '******' : undefined,
      query: maskValue(req.query),
      params: maskValue(req.params),
      body: reqBody.body,
    },
    response: {
      ...res,
      headers: maskHeaders(res.headers),
      body: resBody.body,
      rows: maskValue(res.rows?.slice(0, 50)),
    },
    ms: res.ms,
  });
  for (const [part, b] of [
    ['request', reqBody],
    ['response', resBody],
  ] as const) {
    if (!b.full) continue;
    await currentTestInfo()
      ?.attach(`call ${name} ${part}`, { body: maskText(b.full), contentType: 'text/plain' })
      .catch(() => undefined);
  }
}

interface CallOptions extends AdapterOptions {
  cwd?: string;
  /** Unfilled templates in the request: an error (default) or sent as written. */
  unresolved?: UnresolvedMode;
  /** Refuse calls that write. */
  readOnly?: boolean;
}

/**
 * Run a service call: a definition name, a definition, or a plain request.
 * The response is saved under the call's name, as a plain save is.
 */
export async function call(
  target: string | CallDefinition | CallRequest,
  params: Record<string, unknown> = {},
  opts: CallOptions = {},
): Promise<CallResponse> {
  const def: CallDefinition =
    typeof target === 'string'
      ? getDefinition(target, opts.cwd)
      : {
          name: (target as CallDefinition).name ?? `${protocolOf(target)} ${target.endpoint ?? ''}`.trim(),
          ...target,
        };
  const callerScope = data.scope; // the response is a plain save where the call was made
  return step(`call ${def.name}`, async () => {
    const values = { ...(def.defaults ?? {}), ...params };
    const ropts: ResolveOptions = { values, cwd: opts.cwd };
    const t0 = performance.now();
    let req: CallRequest;
    let res: CallResponse;
    let effect: 'read' | 'write' = 'write';
    if (def.run) {
      if (opts.readOnly) throw new PbError('E_TIER', `"${def.name}" is code-defined; its effect is unknown`);
      req = { protocol: 'code' };
      res = { ...(await def.run(values, opts)), ms: 0 };
    } else {
      req = await settling(() => resolveRequest(def, ropts, opts.unresolved));
      const adapter = getAdapter(protocolOf(req));
      effect = adapter.effect(req);
      if (opts.readOnly && effect === 'write') {
        throw new PbError('E_TIER', `"${def.name}" writes; refused in read-only mode`);
      }
      res = { ...(await adapter.send(req, opts)), ms: 0 };
    }
    res.ms = Math.round(performance.now() - t0);
    await capture(def.name, req, res, effect);
    const key = (def.saveAs ?? def.name).replace(/[.[\]\s]+/g, '_');
    try {
      savePlain(callerScope, key, res, { oneEntry: true });
    } catch {}
    const want = def.expect?.status;
    if (want !== undefined) {
      const ok = Array.isArray(want) ? want.includes(res.status ?? -1) : res.status === want;
      if (!ok) {
        const { status, error } = res;
        throw new PbError('E_ASSERT', `call ${def.name}: expected status ${want}, got ${status || error}`, {
          cause: { status, error },
        });
      }
    }
    return res;
  });
}

/** The effect of a definition without running it. */
export function definitionEffect(def: CallDefinition): 'read' | 'write' | 'unknown' {
  if (def.run) return 'unknown';
  try {
    return getAdapter(protocolOf(def)).effect(def);
  } catch {
    return 'unknown';
  }
}
