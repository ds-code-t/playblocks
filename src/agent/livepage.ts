// Network rules, logpoints, a heap summary, and a pure eval. The heavy read stays here. A reply is a
// short list. Playwright owns interception, so a step's own page.route still runs.
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { relative, join, resolve } from 'node:path';
import { defineOp, type OpContext, type OpDef, PbError, toldShort } from '../registry/index.ts';
import { maskJson } from '../template/index.ts';
import { sessionCdp } from './cdpsession.ts';
import type { Session, SessionManager } from './sessions.ts';
import { told } from './told.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const WRITE = { ...READ, effect: 'write' } as const;
const sessionParam = { session: { type: 'string', desc: 'session id (default: current)' } } as const;

/** Bytes of a heap snapshot this process will parse. A larger file is kept and not loaded. */
export const HEAP_CAP = 48 * 1024 * 1024;
const TOP = 8;
const NOTE = 'the snapshot is larger than 48 MB, so it was not summarised';

interface ClassRow {
  name: string;
  self: number;
  count: number;
}

interface GrowthRow {
  name: string;
  before: number;
  after: number;
  growth: number;
  count: number;
}

interface HeapReport {
  bytes: number;
  classes: ClassRow[];
  detached: number;
  retainers: { name: string; retained: number }[];
  note?: string;
}

interface LogRow {
  at: number;
  type: string;
  text: string;
}

interface HeapJson {
  snapshot?: { meta?: { node_fields?: string[]; edge_fields?: string[] } };
  nodes?: number[];
  edges?: number[];
  strings?: string[];
}

interface CdpClient {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  on(event: string, handler: (params: unknown) => void): void;
  off(event: string, handler: (params: unknown) => void): void;
}

interface AsyncTrace {
  description?: string;
  callFrames?: { functionName?: string; url?: string; lineNumber?: number }[];
  parent?: AsyncTrace;
}

interface Paused {
  reason?: string;
  callFrames?: { scopeChain?: { type?: string; object?: { objectId?: string } }[] }[];
  asyncStackTrace?: AsyncTrace;
}

/**
 * The async frames behind a paused exception (dense sessions set the async stack depth): each
 * hop's description and its first frame, nearest first, at most `max` hops.
 */
export function asyncFrames(trace: AsyncTrace | undefined, max = 5): string {
  const out: string[] = [];
  for (let t = trace; t && out.length < max; t = t.parent) {
    const f = t.callFrames?.[0];
    const where = f
      ? `${f.functionName || '(anonymous)'} ${String(f.url ?? '')
          .split('/')
          .pop()}:${(f.lineNumber ?? 0) + 1}`
      : '';
    out.push([t.description, where].filter(Boolean).join(' '));
  }
  return out.join(' < ');
}

interface PropValue {
  value?: unknown;
  description?: string;
  type?: string;
}

interface Routable {
  fulfill(o: { status?: number; body?: string; contentType?: string }): Promise<void>;
  abort(errorCode?: string): Promise<void>;
  fallback(): Promise<void>;
}

interface RoutedPage {
  route(url: string, handler: (route: Routable) => Promise<void>): Promise<unknown>;
  unroute(url: string, handler: (route: Routable) => Promise<void>): Promise<unknown>;
}

interface Rule {
  id: string;
  url: string;
  kind: 'mock' | 'block' | 'throttle';
  status?: number;
  body?: string;
  ms?: number;
  handler: (route: Routable) => Promise<void>;
}

interface Point {
  id: string;
  url: string;
  line: number;
  expr: string;
  breakpointId: string;
}

const byPage = new WeakMap<object, { n: number; rules: Rule[] }>();
const pointsOf = new WeakMap<object, { n: number; points: Point[] }>();

function sessionsOf(ctx: OpContext): SessionManager {
  const m = ctx.services.sessions as SessionManager | undefined;
  if (!m) throw new PbError('E_STATE', 'this surface has no session host');
  return m;
}

function pageOf(s: Session): RoutedPage {
  if (!s.page)
    throw new PbError('E_UNSUPPORTED', 'this operation works on a browser session', {
      possibleCause: 'the session may be a desktop session',
    });
  return s.page as unknown as RoutedPage;
}

function cdpError(method: string, e: unknown): PbError {
  const msg = e instanceof Error ? e.message.split('\n')[0] : String(e);
  return new PbError('E_STATE', `${method} failed: ${msg}`, {
    possibleCause: 'the browser may not support this DevTools method',
  });
}

async function cdpOf(s: Session): Promise<CdpClient> {
  return (await sessionCdp(s)) as unknown as CdpClient;
}

function bucket(page: object): { n: number; rules: Rule[] } {
  let b = byPage.get(page);
  if (!b) {
    b = { n: 0, rules: [] };
    byPage.set(page, b);
  }
  return b;
}

/** One token per rule. A comma in the pattern is escaped so the list stays one field. */
export function formatRules(rules: { kind: string; url: string }[]): string {
  return rules.map((r) => `${r.kind}:${r.url.split(',').join('%2C')}`).join(',');
}

/** Active route rules, for a step's reply. Empty when this page has none. */
export function ruleNote(page: object | undefined): string {
  if (!page) return '';
  return formatRules(byPage.get(page)?.rules ?? []);
}

function publicRule(r: Rule): { id: string; url: string; kind: string; status?: number; ms?: number } {
  return {
    id: r.id,
    url: r.url,
    kind: r.kind,
    ...(r.status !== undefined ? { status: r.status } : {}),
    ...(r.ms !== undefined ? { ms: r.ms } : {}),
  };
}

/** Install one Playwright route. A throttle waits, then falls through to any route a step added. */
export async function installRoute(
  page: RoutedPage,
  spec: { kind: Rule['kind']; url: string; status?: number; body?: string; ms?: number },
): Promise<{ id: string; url: string; kind: string; status?: number; ms?: number }> {
  const b = bucket(page);
  const id = `r${++b.n}`;
  const handler = async (route: Routable) => {
    if (spec.kind === 'mock') {
      await route.fulfill({ status: spec.status ?? 200, body: spec.body ?? '', contentType: 'text/plain' });
      return;
    }
    if (spec.kind === 'block') {
      await route.abort('failed');
      return;
    }
    await new Promise((r) => setTimeout(r, spec.ms ?? 300));
    await route.fallback();
  };
  try {
    await page.route(spec.url, handler);
  } catch (e) {
    if (e instanceof PbError) throw e;
    throw new PbError('E_STATE', `the route was not installed: ${(e as Error).message.split('\n')[0]}`, {
      possibleCause: 'the pattern may not be one Playwright routes accept',
    });
  }
  b.rules.push({ ...spec, id, handler });
  return publicRule(b.rules[b.rules.length - 1]);
}

/** Remove one rule, or every rule this session installed. A step's own route is left in place. */
export async function clearRoutes(page: RoutedPage, id?: string): Promise<number> {
  const b = bucket(page);
  const drop = id ? b.rules.filter((r) => r.id === id) : [...b.rules];
  if (id && !drop.length)
    throw new PbError('E_NOT_FOUND', `no route rule ${id}`, {
      possibleCause: 'the id may be one that net.rules listed',
    });
  for (const r of drop) await page.unroute(r.url, r.handler);
  const gone = new Set(drop);
  b.rules = b.rules.filter((r) => !gone.has(r));
  return drop.length;
}

function rulesOf(
  page: RoutedPage,
): { id: string; url: string; kind: string; status?: number; ms?: number }[] {
  return (byPage.get(page)?.rules ?? []).map(publicRule);
}

/** The breakpoint condition logs the expression and returns false, so the page does not pause. */
export function logpointCondition(expr: string): string {
  const e = expr.trim();
  if (!e)
    throw new PbError('E_INPUT', 'a logpoint needs an expression', {
      possibleCause: 'the expression may be a name such as secret',
    });
  return `(console.info(${e}), false)`;
}

function preview(v: PropValue): string {
  if (typeof v.value === 'string') return JSON.stringify(told(v.value)).slice(0, 60);
  if (typeof v.value === 'number' || typeof v.value === 'boolean') return String(v.value);
  return told(String(v.description ?? v.type ?? '')).slice(0, 60);
}

/**
 * Remember locals for the pageerror row. If that row was already written, add them there.
 * A row older than two seconds is left alone.
 */
export function attachLocals(s: { logs: LogRow[]; exceptionLocals?: string }, locals: string): void {
  const text = locals.slice(0, 500);
  if (!text) return;
  s.exceptionLocals = text;
  for (let i = s.logs.length - 1; i >= 0; i--) {
    const row = s.logs[i];
    if (row.type !== 'pageerror') continue;
    if (row.text.includes(' locals ')) return;
    if (Date.now() - row.at > 2000) return;
    row.text = toldShort(`${row.text} locals ${text}`, 1000);
    return;
  }
}

async function readLocals(client: CdpClient, params: Paused): Promise<string> {
  const scopes = params.callFrames?.[0]?.scopeChain ?? [];
  const objectId = scopes.find((sc) => sc.type === 'local')?.object?.objectId;
  if (!objectId) return '';
  const res = (await client.send('Runtime.getProperties', {
    objectId,
    ownProperties: true,
  })) as { result?: { name?: string; value?: PropValue }[] };
  return (res.result ?? [])
    .filter((p) => p.value && p.name && p.name !== 'this')
    .slice(0, 12)
    .map((p) => `${p.name}=${preview(p.value!)}`)
    .join(' ');
}

/** Any debugger pause is resumed. Dense mode reads locals first, and a hung read still resumes. */
async function onPaused(s: Session, client: CdpClient, params: Paused): Promise<void> {
  let resumed = false;
  const resume = () => {
    if (resumed) return;
    resumed = true;
    void client.send('Debugger.resume').catch(() => {});
  };
  const timer = setTimeout(resume, 300);
  try {
    if (s.dense && params.reason === 'exception') {
      const locals = await readLocals(client, params);
      const hops = asyncFrames(params.asyncStackTrace);
      const text = [locals, hops ? `async: ${hops}` : ''].filter(Boolean).join(' ');
      if (text) attachLocals(s, text);
    }
  } catch {
    // The page still resumes.
  } finally {
    clearTimeout(timer);
    resume();
  }
}

async function ensureDebugger(s: Session, exceptions: boolean): Promise<CdpClient> {
  const client = await cdpOf(s);
  if (!s.debuggerArmed) {
    try {
      await client.send('Debugger.enable');
    } catch (e) {
      throw cdpError('Debugger.enable', e);
    }
    client.on('Debugger.paused', (params) => {
      void onPaused(s, client, params as Paused);
    });
    s.debuggerArmed = true;
  }
  if (exceptions && !s.exceptionsArmed) {
    try {
      await client.send('Debugger.setPauseOnExceptions', { state: 'uncaught' });
    } catch (e) {
      throw cdpError('Debugger.setPauseOnExceptions', e);
    }
    s.exceptionsArmed = true;
  }
  return client;
}

/** Dense sessions pause on an uncaught exception only long enough to read locals. */
export async function armDenseExceptions(s: Session): Promise<void> {
  if (!s.dense || !s.page) return;
  const client = await ensureDebugger(s, true);
  // Dense diagnostics (devtools review, tier B): async frames behind an exception, media player
  // errors and Reporting API reports become watch rows. A domain this Chrome lacks is one note.
  const note = (what: string) =>
    s.watch?.push({ kind: 'log', sub: 'dense', level: 'info', text: `${what} is not in this Chrome` });
  await client.send('Debugger.setAsyncCallStackDepth', { maxDepth: 32 }).catch(() => note('async stacks'));
  try {
    await client.send('Media.enable');
    client.on('Media.playerErrorsRaised', (p) => {
      const ev = p as { playerId?: string; errors?: { errorType?: string; code?: number; data?: unknown }[] };
      for (const e of ev.errors ?? [])
        s.watch?.push({
          kind: 'log',
          sub: 'media',
          level: 'error',
          code: e.errorType,
          text: `media player ${ev.playerId ?? ''} ${e.errorType ?? 'error'} ${e.code ?? ''}`.trim(),
        });
    });
  } catch {
    note('the Media domain');
  }
  try {
    await client.send('Network.enableReportingApi', { enable: true });
    client.on('Network.reportingApiReportAdded', (p) => {
      const r = (p as { report?: { type?: string; initiatorUrl?: string; destination?: string } }).report;
      s.watch?.push({
        kind: 'log',
        sub: 'report',
        level: 'warn',
        code: r?.type,
        text: `report ${r?.type ?? ''} to ${r?.destination ?? ''}`.trim(),
        ...(r?.initiatorUrl ? { where: r.initiatorUrl } : {}),
      });
    });
  } catch {
    note('the Reporting API');
  }
}

/** Form problems Chrome finds (labels, autocomplete, duplicate ids), as short lines. */
async function formIssues(s: Session): Promise<string[]> {
  if (!s.page) throw new PbError('E_UNSUPPORTED', 'audit.forms works on browser sessions');
  const client = await cdpOf(s);
  let res: { formIssues?: { code?: string; details?: Record<string, unknown> }[] };
  try {
    await client.send('Audits.enable').catch(() => {});
    res = (await client.send('Audits.checkFormsIssues')) as typeof res;
  } catch (e) {
    throw cdpError('Audits.checkFormsIssues', e);
  }
  return (res.formIssues ?? []).slice(0, 50).map((f) => {
    const inner = Object.values(f.details ?? {})[0] as Record<string, unknown> | undefined;
    const kind =
      inner && typeof inner === 'object'
        ? Object.values(inner).find((v) => typeof v === 'string')
        : undefined;
    return `${String(f.code ?? 'issue').replace(/Issue$/, '')}${kind ? ` ${String(kind)}` : ''}`;
  });
}

/** Evaluate without running a write. The expression is sent as itself, not wrapped in a function. */
export async function pureEval(s: Session, js: string): Promise<unknown> {
  if (!s.page) throw new PbError('E_UNSUPPORTED', 'eval works on browser sessions');
  const client = await cdpOf(s);
  let res: {
    result?: { value?: unknown };
    exceptionDetails?: { text?: string; exception?: { description?: string } };
  };
  try {
    res = (await client.send('Runtime.evaluate', {
      expression: js,
      throwOnSideEffect: true,
      returnByValue: true,
    })) as typeof res;
  } catch (e) {
    throw cdpError('Runtime.evaluate', e);
  }
  if (res.exceptionDetails) {
    const msg = res.exceptionDetails.exception?.description ?? res.exceptionDetails.text ?? 'refused';
    throw new PbError('E_STATE', `eval --pure refused: ${msg.split('\n')[0]}`, {
      possibleCause: 'the expression may change the page (eval without --pure runs it)',
    });
  }
  return res.result?.value;
}

function summariseParsed(parsed: unknown, bytes: number): HeapReport {
  const heap = parsed as HeapJson;
  const fields = heap.snapshot?.meta?.node_fields;
  const nodes = heap.nodes;
  const strings = heap.strings;
  if (!fields || !nodes || !strings)
    throw new PbError('E_INPUT', 'the snapshot has no nodes', {
      possibleCause: 'the file may not be a Chrome heap snapshot',
    });
  const stride = fields.length;
  const nameAt = fields.indexOf('name');
  const selfAt = fields.indexOf('self_size');
  const edgeAt = fields.indexOf('edge_count');
  const detAt = fields.indexOf('detachedness');
  if (nameAt < 0 || selfAt < 0)
    throw new PbError('E_INPUT', 'the snapshot has no self_size', {
      possibleCause: 'the file may not be a Chrome heap snapshot',
    });
  if (stride === 0 || nodes.length % stride !== 0)
    throw new PbError('E_INPUT', 'the snapshot nodes are the wrong length', {
      possibleCause: 'the file may have been cut off',
    });
  const nCount = nodes.length / stride;
  const byName = new Map<string, { self: number; count: number }>();
  let detached = 0;
  const selfOf: number[] = new Array(nCount);
  const nameOf: string[] = new Array(nCount);
  const edgeOf: number[] = new Array(nCount);
  for (let i = 0; i < nCount; i++) {
    const base = i * stride;
    const name = strings[nodes[base + nameAt]] ?? '';
    const self = nodes[base + selfAt] || 0;
    selfOf[i] = self;
    nameOf[i] = name;
    edgeOf[i] = edgeAt >= 0 ? nodes[base + edgeAt] || 0 : 0;
    if (detAt >= 0 && nodes[base + detAt] > 0) detached++;
    if (!name) continue;
    const row = byName.get(name) ?? { self: 0, count: 0 };
    row.self += self;
    row.count += 1;
    byName.set(name, row);
  }
  const classes = [...byName.entries()]
    .map(([name, r]) => ({ name, self: r.self, count: r.count }))
    .sort((a, b) => b.self - a.self || a.name.localeCompare(b.name))
    .slice(0, TOP);
  return { bytes, classes, detached, retainers: topRetainers(heap, stride, nCount, selfOf, nameOf, edgeOf) };
}

function topRetainers(
  heap: HeapJson,
  stride: number,
  nCount: number,
  selfOf: number[],
  nameOf: string[],
  edgeOf: number[],
): { name: string; retained: number }[] {
  const edgeFields = heap.snapshot?.meta?.edge_fields;
  const edges = heap.edges;
  if (!edgeFields?.length || !edges) return [];
  const toAt = edgeFields.indexOf('to_node');
  if (toAt < 0) return [];
  const edgeStride = edgeFields.length;
  const retained = new Map<string, number>();
  let cursor = 0;
  for (let i = 0; i < nCount; i++) {
    const count = edgeOf[i];
    for (let e = 0; e < count; e++) {
      const at = (cursor + e) * edgeStride + toAt;
      if (at >= edges.length) return ranked(retained);
      const to = edges[at];
      if (to % stride !== 0) continue;
      const ordinal = to / stride;
      if (ordinal < 0 || ordinal >= nCount) continue;
      const source = nameOf[i];
      if (!source) continue;
      retained.set(source, (retained.get(source) ?? 0) + selfOf[ordinal]);
    }
    cursor += count;
  }
  return ranked(retained);
}

function ranked(retained: Map<string, number>): { name: string; retained: number }[] {
  return [...retained.entries()]
    .map(([name, n]) => ({ name, retained: n }))
    .filter((r) => r.retained > 0)
    .sort((a, b) => b.retained - a.retained || a.name.localeCompare(b.name))
    .slice(0, TOP);
}

/** Top classes, detached nodes and retainers. A string over the cap is not parsed. */
export function summariseHeap(input: string, cap = HEAP_CAP): HeapReport {
  if (input.length > cap) return { bytes: input.length, classes: [], detached: 0, retainers: [], note: NOTE };
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new PbError('E_INPUT', 'the snapshot is not JSON', {
      possibleCause: 'the file may not be a Chrome heap snapshot',
    });
  }
  return summariseParsed(parsed, input.length);
}

/** Classes that grew or shrank, largest growth first. At most eight. */
export function heapGrowth(before: ClassRow[], after: ClassRow[]): GrowthRow[] {
  const earlier = new Map(before.map((r) => [r.name, r]));
  const later = new Map(after.map((r) => [r.name, r]));
  const rows: GrowthRow[] = [];
  for (const name of new Set([...earlier.keys(), ...later.keys()])) {
    const was = earlier.get(name);
    const now = later.get(name);
    const growth = (now?.self ?? 0) - (was?.self ?? 0);
    const count = (now?.count ?? 0) - (was?.count ?? 0);
    if (growth === 0 && count === 0) continue;
    rows.push({ name, before: was?.self ?? 0, after: now?.self ?? 0, growth, count });
  }
  rows.sort((a, b) => b.growth - a.growth || a.name.localeCompare(b.name));
  return rows.slice(0, TOP);
}

function asRows(v: unknown): ClassRow[] {
  if (!Array.isArray(v))
    throw new PbError('E_INPUT', 'a class list is a JSON array', {
      possibleCause: 'the value may be the classes array mem.snapshot returned',
    });
  return v.map((row) => {
    const r = row as { name?: unknown; self?: unknown; count?: unknown };
    if (typeof r.name !== 'string' || typeof r.self !== 'number')
      throw new PbError('E_INPUT', 'a class row needs a name and a self size', {
        possibleCause: 'the row may be { name, self, count } from mem.snapshot',
      });
    return { name: r.name, self: r.self, count: typeof r.count === 'number' ? r.count : 0 };
  });
}

function classesFromText(text: string): ClassRow[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PbError('E_INPUT', 'the snapshot is not JSON', {
      possibleCause: 'the file may not be a Chrome heap snapshot or a class list',
    });
  }
  if (Array.isArray(parsed)) return asRows(parsed);
  const classes = (parsed as { classes?: unknown }).classes;
  if (Array.isArray(classes)) return asRows(classes);
  return summariseParsed(parsed, text.length).classes;
}

function loadClasses(cwd: string, v: string): ClassRow[] {
  const trimmed = v.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return classesFromText(trimmed);
  const file = resolve(cwd, v);
  if (!existsSync(file))
    throw new PbError('E_NOT_FOUND', `no snapshot ${v}`, {
      possibleCause: 'the path may be the file mem.snapshot wrote',
    });
  const size = statSync(file).size;
  if (size > HEAP_CAP)
    throw new PbError('E_INPUT', 'the snapshot is larger than 48 MB', {
      possibleCause: 'mem.snapshot may already have returned the class list to compare',
    });
  return classesFromText(readFileSync(file, 'utf8'));
}

/**
 * A heap snapshot as it arrives, piece by piece, its texts with every known secret masked: they are its
 * last part, one to a line, after the numbers of its nodes. Called with nothing, it gives what is left.
 */
export function heapWords(): (chunk?: string) => string {
  const TEXTS = '"strings":[';
  let left = '';
  let texts = false;
  return (chunk) => {
    left += chunk ?? '';
    let out = '';
    if (!texts) {
      const at = left.indexOf(TEXTS);
      // The mark itself may come in two pieces.
      const to = at >= 0 ? at + TEXTS.length : chunk === undefined ? left.length : left.length - TEXTS.length;
      if (to <= 0) return '';
      out = left.slice(0, to);
      left = left.slice(to);
      texts = at >= 0;
      if (!texts) return out;
    }
    const to = chunk === undefined ? left.length : left.lastIndexOf('\n') + 1;
    out += maskJson(left.slice(0, to));
    left = left.slice(to);
    return out;
  };
}

function captureHeap(
  client: CdpClient,
  file: string,
): Promise<{ bytes: number; over: boolean; text?: string }> {
  return new Promise((resolveHeap, reject) => {
    const out = createWriteStream(file);
    const kept: string[] = [];
    let bytes = 0;
    let over = false;
    let settled = false;
    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      client.off('HeapProfiler.addHeapSnapshotChunk', onChunk);
      if (err) {
        out.destroy();
        reject(err);
        return;
      }
      const rest = words();
      if (!over) kept.push(rest);
      out.end(rest, () => resolveHeap({ bytes, over, text: over ? undefined : kept.join('') }));
    };
    const words = heapWords();
    const onChunk = (params: unknown) => {
      const chunk = words(String((params as { chunk?: unknown }).chunk ?? ''));
      if (!chunk) return;
      bytes += Buffer.byteLength(chunk);
      if (!over) {
        if (bytes > HEAP_CAP) {
          over = true;
          kept.length = 0;
        } else kept.push(chunk);
      }
      out.write(chunk);
    };
    client.on('HeapProfiler.addHeapSnapshotChunk', onChunk);
    client
      .send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
      .then(() => finish())
      .catch((e) => finish(e));
  });
}

function statusOf(n: number | undefined): number {
  const status = n ?? 200;
  if (!Number.isInteger(status) || status < 100 || status > 599)
    throw new PbError('E_INPUT', `"${status}" is not an HTTP status`, {
      possibleCause: 'the status may be an HTTP status such as 500',
    });
  return status;
}

function delayOf(n: number | undefined): number {
  const ms = n ?? 300;
  if (!Number.isInteger(ms) || ms < 0 || ms > 120_000)
    throw new PbError('E_INPUT', `"${ms}" is not a delay`, {
      possibleCause: 'the delay may be a number of milliseconds',
    });
  return ms;
}

const netMock = defineOp({
  name: 'net.mock',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 4, next: '`net_rules`, then `net_clear` when you are done' },
  summary: 'Answer a matching request with a status and a body. The rule stays on this session',
  tags: WRITE,
  host: 'session',
  params: {
    url: { type: 'string', required: true, pos: 0, desc: 'Playwright route pattern, such as **/api' },
    status: { type: 'number', default: 200, desc: 'HTTP status' },
    body: { type: 'string', default: '', desc: 'response body' },
    ...sessionParam,
  },
  async run(i: { url: string; status?: number; body?: string; session?: string }, ctx) {
    const status = statusOf(i.status);
    return installRoute(pageOf(sessionsOf(ctx).get(i.session)), {
      kind: 'mock',
      url: i.url,
      status,
      body: i.body ?? '',
    });
  },
});

const netBlock = defineOp({
  name: 'net.block',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 5, next: '`net_rules`, then `net_clear` when you are done' },
  summary: 'Fail a matching request. The rule stays on this session until net.clear',
  tags: WRITE,
  host: 'session',
  params: {
    url: { type: 'string', required: true, pos: 0, desc: 'Playwright route pattern' },
    ...sessionParam,
  },
  async run(i: { url: string; session?: string }, ctx) {
    return installRoute(pageOf(sessionsOf(ctx).get(i.session)), { kind: 'block', url: i.url });
  },
});

const netThrottle = defineOp({
  name: 'net.throttle',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 6, next: '`net_rules`, then `net_clear` when you are done' },
  summary: 'Delay a matching request, then let the next route or the network answer it',
  tags: WRITE,
  host: 'session',
  params: {
    url: { type: 'string', required: true, pos: 0, desc: 'Playwright route pattern' },
    ms: { type: 'number', default: 300, desc: 'milliseconds to wait before the request continues' },
    ...sessionParam,
  },
  async run(i: { url: string; ms?: number; session?: string }, ctx) {
    const ms = delayOf(i.ms);
    return installRoute(pageOf(sessionsOf(ctx).get(i.session)), { kind: 'throttle', url: i.url, ms });
  },
});

const netRules = defineOp({
  name: 'net.rules',
  group: 'devtools',
  summary: 'The route rules on this session. The reply of a step also names them',
  tags: READ,
  host: 'session',
  params: { ...sessionParam },
  run(i: { session?: string }, ctx) {
    return rulesOf(pageOf(sessionsOf(ctx).get(i.session)));
  },
});

const netClear = defineOp({
  name: 'net.clear',
  group: 'devtools',
  summary: 'Remove one route rule, or every rule this session installed. A step route stays',
  tags: WRITE,
  host: 'session',
  params: {
    id: { type: 'string', desc: 'one rule id from net.rules (default: all of this session)' },
    ...sessionParam,
  },
  async run(i: { id?: string; session?: string }, ctx) {
    const cleared = await clearRoutes(pageOf(sessionsOf(ctx).get(i.session)), i.id);
    return { cleared };
  },
});

const logpointSet = defineOp({
  name: 'logpoint.set',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 14, next: '`logpoint_list`, then `logpoint_drop`' },
  summary: 'Log an expression when a script line runs. The page does not pause',
  tags: WRITE,
  host: 'session',
  params: {
    url: { type: 'string', required: true, pos: 0, desc: 'the script URL' },
    line: { type: 'number', required: true, pos: 1, desc: 'line number, counting from 1' },
    expr: { type: 'string', required: true, pos: 2, desc: 'what to log, such as a variable name' },
    ...sessionParam,
  },
  async run(i: { url: string; line: number; expr: string; session?: string }, ctx) {
    if (!Number.isInteger(i.line) || i.line < 1)
      throw new PbError('E_INPUT', 'the line counts from 1', {
        possibleCause: 'the line may be the line number in the script, counting from 1',
      });
    const condition = logpointCondition(i.expr);
    const s = sessionsOf(ctx).get(i.session);
    const page = pageOf(s);
    const client = await ensureDebugger(s, false);
    let res: { breakpointId?: string };
    try {
      res = (await client.send('Debugger.setBreakpointByUrl', {
        url: i.url,
        lineNumber: i.line - 1,
        condition,
      })) as { breakpointId?: string };
    } catch (e) {
      throw cdpError('Debugger.setBreakpointByUrl', e);
    }
    if (!res.breakpointId)
      throw new PbError('E_STATE', 'the browser did not set the logpoint', {
        possibleCause: 'the script url may not match a loaded script',
      });
    let box = pointsOf.get(page);
    if (!box) {
      box = { n: 0, points: [] };
      pointsOf.set(page, box);
    }
    const point: Point = {
      id: `lp${++box.n}`,
      url: i.url,
      line: i.line,
      expr: i.expr.trim(),
      breakpointId: res.breakpointId,
    };
    box.points.push(point);
    return { id: point.id, url: point.url, line: point.line, expr: point.expr };
  },
});

const logpointList = defineOp({
  name: 'logpoint.list',
  group: 'devtools',
  summary: 'The logpoints set on this session',
  tags: READ,
  host: 'session',
  params: { ...sessionParam },
  run(i: { session?: string }, ctx) {
    const page = pageOf(sessionsOf(ctx).get(i.session));
    return (pointsOf.get(page)?.points ?? []).map((p) => ({
      id: p.id,
      url: p.url,
      line: p.line,
      expr: p.expr,
    }));
  },
});

const logpointDrop = defineOp({
  name: 'logpoint.drop',
  group: 'devtools',
  summary: 'Remove one logpoint',
  tags: WRITE,
  host: 'session',
  params: {
    id: { type: 'string', required: true, pos: 0, desc: 'the id from logpoint.set or logpoint.list' },
    ...sessionParam,
  },
  async run(i: { id: string; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    const page = pageOf(s);
    const box = pointsOf.get(page);
    const point = box?.points.find((p) => p.id === i.id);
    if (!point)
      throw new PbError('E_NOT_FOUND', `no logpoint ${i.id}`, {
        possibleCause: 'the id may be one that logpoint.list returned',
      });
    const client = await ensureDebugger(s, false);
    try {
      await client.send('Debugger.removeBreakpoint', { breakpointId: point.breakpointId });
    } catch (e) {
      throw cdpError('Debugger.removeBreakpoint', e);
    }
    box!.points = box!.points.filter((p) => p !== point);
    return { id: point.id, dropped: true };
  },
});

const memSnapshot = defineOp({
  name: 'mem.snapshot',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 16, next: '`mem_diff` against an earlier class list' },
  summary:
    'Write a heap snapshot and return the eight largest classes, detached nodes and retainers. A snapshot over 48 MB stays on disk and is not summarised',
  tags: READ,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    pageOf(s);
    const client = await cdpOf(s);
    const dir = join(ctx.cwd, '.playblocks', 'heaps');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${s.id}-${Date.now()}.heapsnapshot`);
    ctx.progress?.({ progress: 1, message: 'heap' });
    try {
      await client.send('HeapProfiler.enable');
    } catch (e) {
      throw cdpError('HeapProfiler.enable', e);
    }
    let captured: { bytes: number; over: boolean; text?: string };
    try {
      captured = await captureHeap(client, file);
    } catch (e) {
      rmSync(file, { force: true });
      throw e instanceof PbError ? e : cdpError('HeapProfiler.takeHeapSnapshot', e);
    }
    const rel = relative(ctx.cwd, file);
    if (captured.over || captured.text === undefined)
      return { file: rel, bytes: captured.bytes, classes: [], detached: 0, retainers: [], note: NOTE };
    const report = summariseHeap(captured.text);
    return { file: rel, ...report };
  },
});

const memDiff = defineOp({
  name: 'mem.diff',
  group: 'devtools',
  summary: 'How a later class list grew against an earlier one. Two lists, or two snapshot files',
  tags: READ,
  params: {
    a: { type: 'string', required: true, pos: 0, desc: 'earlier class list JSON, or a .heapsnapshot path' },
    b: { type: 'string', required: true, pos: 1, desc: 'later class list JSON, or a .heapsnapshot path' },
  },
  run(i: { a: string; b: string }, ctx) {
    return heapGrowth(loadClasses(ctx.cwd, i.a), loadClasses(ctx.cwd, i.b));
  },
});

const memCounters = defineOp({
  name: 'mem.counters',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 15, next: '`mem_snapshot`' },
  summary: 'Heap, nodes, documents and listeners. --gc collects garbage first',
  tags: READ,
  host: 'session',
  params: {
    gc: { type: 'boolean', desc: 'collect garbage before reading' },
    ...sessionParam,
  },
  async run(i: { gc?: boolean; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    pageOf(s);
    const client = await cdpOf(s);
    try {
      await client.send('Performance.enable');
      if (i.gc) {
        await client.send('HeapProfiler.enable');
        await client.send('HeapProfiler.collectGarbage');
      }
      const raw = (await client.send('Performance.getMetrics')) as {
        metrics?: { name: string; value: number }[];
      };
      const want = ['JSHeapUsedSize', 'Nodes', 'Documents', 'JSEventListeners'];
      const out: Record<string, number | boolean> = {};
      for (const name of want) {
        const row = raw.metrics?.find((m) => m.name === name);
        if (row) out[name] = row.value;
      }
      if (i.gc) out.gc = true;
      return out;
    } catch (e) {
      throw e instanceof PbError ? e : cdpError('Performance.getMetrics', e);
    }
  },
});

const netResend = defineOp({
  name: 'net.resend',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 22, next: '`net_get` on the new row when you need its headers' },
  summary:
    "Send a request the page made again, with the session's cookies: status, time and size, not the body. A request with a body needs --body",
  tags: WRITE,
  host: 'session',
  params: {
    id: { type: 'string', required: true, pos: 0, desc: 'the request id from a watch row' },
    body: { type: 'string', desc: 'the body to send, for a request that had one (POST, PUT, ...)' },
    ...sessionParam,
  },
  async run(i: { id: string; body?: string; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    if (!s.context) throw new PbError('E_UNSUPPORTED', 'net.resend works on browser sessions');
    const row = s.watch?.rows.find(
      (r) => r.kind === 'net' && String(r.id) === i.id && typeof r.url === 'string',
    );
    if (!row)
      throw new PbError('E_NOT_FOUND', `no request ${i.id} on this session`, {
        possibleCause: 'the id may be from an earlier session (watch --kinds net lists current ids)',
      });
    const method = String(row.method ?? 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && i.body === undefined)
      throw new PbError('E_INPUT', `${method} ${row.url} had a body, which is not kept`, {
        possibleCause:
          'the body may be missing: give it with --body (net.get shows the request, not its body)',
      });
    const t0 = Date.now();
    const res = await s.context.request.fetch(String(row.url), {
      method,
      ...(i.body !== undefined ? { data: i.body } : {}),
    });
    const bytes = (await res.body().catch(() => Buffer.alloc(0))).length;
    return { method, url: row.url, status: res.status(), ms: Date.now() - t0, bytes };
  },
});

const auditForms = defineOp({
  name: 'audit.forms',
  group: 'audit',
  guide: { layer: 'devtools', rank: 25 },
  summary:
    "Chrome's form check on the live page (a field without a label, a bad autocomplete, duplicate ids): one short line each",
  tags: READ,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    const lines = await formIssues(sessionsOf(ctx).get(i.session));
    return lines.length ? lines : ['no form issues'];
  },
});

export const livePageOps: OpDef[] = [
  netResend,
  auditForms,
  netMock,
  netBlock,
  netThrottle,
  netRules,
  netClear,
  logpointSet,
  logpointList,
  logpointDrop,
  memSnapshot,
  memDiff,
  memCounters,
];
