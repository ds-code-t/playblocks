// DevTools operations for a live session. Each one is a defineOp. The heavy read
// (bodies, traces, the accessibility tree, matched rules) stays here and the reply stays small.
import { mkdirSync, writeFileSync } from 'node:fs';
import { relative, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { CDPSession } from '@playwright/test';
import { BrowserDriver } from '../driver-browser/index.ts';
import { defineOp, type OpContext, type OpDef, PbError } from '../registry/index.ts';
import { searchText } from '../search-core/index.ts';
import { nodeFp, resolve as resolveField, type Snapshot } from '../snapshot/index.ts';
import { keptTrace, readAxTree, writtenAxTree } from '../steps/index.ts';
import type { Session, SessionManager } from './sessions.ts';
import { sessionCdp } from './cdpsession.ts';
import { insightLines } from './trace.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const WRITE = { ...READ, effect: 'write' } as const;
const sessionParam = { session: { type: 'string', desc: 'session id (default: current)' } } as const;

function sessionsOf(ctx: OpContext): SessionManager {
  const m = ctx.services.sessions as SessionManager | undefined;
  if (!m) throw new PbError('E_STATE', 'this surface has no session host');
  return m;
}

function browser(s: Session): { page: NonNullable<Session['page']>; driver: BrowserDriver } {
  if (!s.page || !(s.driver instanceof BrowserDriver))
    throw new PbError('E_UNSUPPORTED', 'this operation works on a browser session');
  return { page: s.page, driver: s.driver };
}

/** What a call replaced. A key that was unset is `default`. A reset replaces the whole set. */
export function nextEmulation(
  prev: Record<string, string>,
  patch: Record<string, string>,
  reset: boolean,
): { replaced: Record<string, string>; now: Record<string, string> } {
  if (reset) return { replaced: { ...prev }, now: {} };
  const replaced: Record<string, string> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === '') continue;
    replaced[k] = prev[k] ?? 'default';
  }
  const now = { ...prev };
  for (const [k, v] of Object.entries(patch)) if (v !== undefined && v !== '') now[k] = v;
  return { replaced, now };
}

const SLOW_4G = { latency: 150, down: (1.6 * 1024 * 1024) / 8, up: (750 * 1024) / 8 };
const FAST_4G = { latency: 20, down: (9 * 1024 * 1024) / 8, up: (1.5 * 1024 * 1024) / 8 };

export function parseViewport(v: string): {
  width: number;
  height: number;
  dpr: number;
  mobile: boolean;
  touch: boolean;
} {
  const m = /^(\d+)x(\d+)(?:x([\d.]+))?(?:,(.*))?$/.exec(v.trim());
  if (!m)
    throw new PbError('E_INPUT', `"${v}" is not a viewport`, {
      possibleCause: 'the viewport may be 390x844 or 390x844x3,mobile,touch',
    });
  const flags = (m[4] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    width: Number(m[1]),
    height: Number(m[2]),
    dpr: m[3] ? Number(m[3]) : 1,
    mobile: flags.includes('mobile'),
    touch: flags.includes('touch'),
  };
}

async function send(cdp: CDPSession, method: string, params?: Record<string, unknown>): Promise<unknown> {
  try {
    return await cdp.send(method as 'Runtime.evaluate', (params ?? {}) as never);
  } catch (e) {
    throw new PbError('E_STATE', `${method} failed: ${(e as Error).message.split('\n')[0]}`, {
      possibleCause: 'the browser may not support this DevTools method (cdp.describe lists what it takes)',
    });
  }
}

const netGet = defineOp({
  name: 'net.get',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 3, next: '`net_search "<words>"`' },
  summary:
    'One finished request: redacted headers, timing, and a pointer plus the size of its body. The body stays on the computer',
  tags: READ,
  host: 'session',
  params: {
    id: { type: 'string', required: true, pos: 0, desc: 'the request id from a watch row' },
    ...sessionParam,
  },
  async run(i: { id: string; session?: string }, ctx) {
    const w = sessionsOf(ctx).get(i.session).watch;
    if (!w)
      throw new PbError('E_UNSUPPORTED', 'this session has no network log', {
        possibleCause: 'the session may be a desktop session, which has no browser event stream',
      });
    const body = await w.body(i.id);
    if (!body)
      throw new PbError('E_NOT_FOUND', `no finished request ${i.id}`, {
        possibleCause: 'the id may be from an earlier session (watch --kinds net lists current ids)',
      });
    return {
      id: body.id,
      url: body.url,
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.mime ? { mime: body.mime } : {}),
      headers: body.headers,
      ...(body.protocol ? { protocol: body.protocol } : {}),
      ...(body.via ? { via: body.via } : {}),
      ...(body.initiator ? { initiator: body.initiator } : {}),
      ...(body.redirects?.length ? { redirects: body.redirects } : {}),
      ...(body.timing ? { timing: body.timing } : {}),
      bytes: body.size,
      ...(body.hash ? { body: `body:${body.hash}` } : { note: 'the body was not stored' }),
    };
  },
});

const netSearch = defineOp({
  name: 'net.search',
  group: 'devtools',
  summary:
    'Which stored responses contain this text: at most eight lines, each a pointer and a few words, not the body',
  tags: READ,
  host: 'session',
  params: {
    q: { type: 'string', required: true, pos: 0 },
    ...sessionParam,
  },
  async run(i: { q: string; session?: string }, ctx) {
    const w = sessionsOf(ctx).get(i.session).watch;
    if (!w)
      throw new PbError('E_UNSUPPORTED', 'this session has no network log', {
        possibleCause: 'the session may be a desktop session, which has no browser event stream',
      });
    const bodies = (await w.allBodies()).filter((b) => b.text && b.hash);
    const items = bodies.map((b) => ({ ptr: `body:${b.hash}`, text: b.text ?? '', kind: 'net' }));
    const found = searchText(items, i.q);
    const byPtr = new Map(bodies.map((b) => [`body:${b.hash}`, b]));
    if (!found.hits.length) return [`no stored body contains ${i.q}`];
    return found.hits.slice(0, 8).map((h) => {
      const b = byPtr.get(h.ptr);
      return `${b?.id ?? '?'} ${b?.url ?? ''} ${h.ptr}: ${h.ctx}`;
    });
  },
});

const TRACE_CATEGORIES = [
  'devtools.timeline',
  'v8.execute',
  'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.frame',
  'disabled-by-default-devtools.timeline.stack',
  'toplevel',
  'blink.console',
  'blink.user_timing',
  'latencyInfo',
  'loading',
];

async function readTrace(cdp: CDPSession): Promise<string> {
  const done = new Promise<{ stream?: string }>((res) =>
    cdp.once('Tracing.tracingComplete' as 'Runtime.consoleAPICalled', res as never),
  );
  await send(cdp, 'Tracing.end');
  const { stream } = await done;
  if (!stream) return '';
  let text = '';
  try {
    for (;;) {
      const part = (await send(cdp, 'IO.read', { handle: stream, size: 1 << 20 })) as {
        data: string;
        base64Encoded?: boolean;
        eof: boolean;
      };
      text += part.base64Encoded ? Buffer.from(part.data, 'base64').toString('utf8') : part.data;
      if (part.eof) break;
    }
  } finally {
    await cdp.send('IO.close' as 'Runtime.evaluate', { handle: stream } as never).catch(() => undefined);
  }
  return text;
}

const perfTrace = defineOp({
  name: 'perf.trace',
  group: 'devtools',
  summary: 'Record a Chrome performance trace on this session (start or stop). The file is gzipped JSON',
  tags: WRITE,
  host: 'session',
  params: {
    action: { type: 'string', required: true, pos: 0, enum: ['start', 'stop'] },
    ...sessionParam,
  },
  async run(i: { action: string; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    const { page } = browser(s);
    const cdp = await sessionCdp(s);
    if (i.action === 'start') {
      if (s.tracing)
        throw new PbError('E_STATE', 'a trace is already recording', {
          possibleCause: 'perf.trace stop may not have been called yet',
        });
      ctx.progress?.({ progress: 1, message: 'trace' });
      await send(cdp, 'Tracing.start', {
        traceConfig: {
          recordMode: 'recordContinuously',
          traceBufferSizeInKb: 32_000,
          includedCategories: TRACE_CATEGORIES,
          excludedCategories: ['*'],
        },
        transferMode: 'ReturnAsStream',
      });
      s.tracing = true;
      return { tracing: true };
    }
    if (!s.tracing)
      throw new PbError('E_STATE', 'no trace is recording', {
        possibleCause: 'perf.trace start may not have been called on this session',
      });
    ctx.progress?.({ progress: 1, message: 'trace' });
    const text = await readTrace(cdp);
    s.tracing = false;
    const dir = join(ctx.cwd, '.playblocks', 'traces');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${s.id}-${Date.now()}.json.gz`);
    writeFileSync(file, gzipSync(keptTrace(page, text)));
    s.lastTrace = file;
    return { file: relative(ctx.cwd, file), bytes: text.length };
  },
});

const perfInsights = defineOp({
  name: 'perf.insights',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 10, next: 'open the trace file only when the five lines are not enough' },
  summary:
    'The top insights of a performance trace: at most five lines, under 2 KB. The trace stays in its file',
  tags: READ,
  host: 'session',
  params: {
    file: { type: 'string', desc: 'a trace from perf.trace (default: the one just recorded)', files: true },
    ...sessionParam,
  },
  async run(i: { file?: string; session?: string }, ctx) {
    const file = i.file ? join(ctx.cwd, i.file) : sessionsOf(ctx).get(i.session).lastTrace;
    if (!file)
      throw new PbError('E_INPUT', 'perf.insights needs a trace file', {
        possibleCause: 'perf.trace stop may not have been called yet (--file names a saved trace)',
      });
    ctx.progress?.({ progress: 1, message: 'insights' });
    const lines = await insightLines(file);
    const text = lines.join('\n');
    return { lines, bytes: text.length, file: relative(ctx.cwd, file) };
  },
});

const emulate = defineOp({
  name: 'emulate',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 11, next: '`emulate --reset`' },
  summary:
    'Set how the page is seen: colour scheme, motion, contrast, viewport, network, CPU rate, locale, the position, a device sensor and the rest. The reply lists what this call replaced. --reset restores the defaults',
  tags: WRITE,
  host: 'session',
  params: {
    ...sessionParam,
    reset: { type: 'boolean', desc: 'clear every emulation this session set' },
    colorScheme: { type: 'string', desc: 'light, dark, or no-preference' },
    reducedMotion: { type: 'string', desc: 'reduce or no-preference' },
    contrast: { type: 'string', desc: 'more, less, or no-preference' },
    forcedColors: { type: 'string', desc: 'active or none' },
    vision: {
      type: 'string',
      desc: 'none, blurredVision, deuteranopia, protanopia, tritanopia, achromatopsia',
    },
    viewport: { type: 'string', desc: '390x844 or 390x844x3,mobile,touch' },
    network: { type: 'string', desc: 'slow-4g, fast-4g, online, or offline' },
    cpu: { type: 'number', desc: 'CPU slowdown factor (1 is normal)' },
    offline: { type: 'boolean' },
    locale: { type: 'string' },
    timezone: { type: 'string' },
    geolocation: { type: 'string', desc: 'latitude,longitude' },
    sensor: {
      type: 'string',
      desc: 'a device sensor reading: accelerometer|gyroscope|magnetometer|gravity|linear-acceleration:x,y,z, or ambient-light:lux',
    },
    userAgent: { type: 'string' },
  },
  async run(i: Record<string, unknown> & { session?: string; reset?: boolean }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    const { page } = browser(s);
    const cdp = await sessionCdp(s);
    const patch: Record<string, string> = {};
    const take = (k: string) => {
      const v = i[k];
      if (v === undefined || v === '') return;
      patch[k] = String(v);
    };
    for (const k of [
      'colorScheme',
      'reducedMotion',
      'contrast',
      'forcedColors',
      'vision',
      'viewport',
      'network',
      'cpu',
      'offline',
      'locale',
      'timezone',
      'geolocation',
      'sensor',
      'userAgent',
    ])
      take(k);
    const sensor = patch.sensor ? sensorOf(patch.sensor) : undefined;
    const { replaced, now } = nextEmulation(s.emulation ?? {}, patch, !!i.reset);
    if (i.reset) {
      await page.emulateMedia({ colorScheme: null, reducedMotion: null, contrast: null, forcedColors: null });
      await send(cdp, 'Emulation.clearDeviceMetricsOverride').catch(() => undefined);
      await send(cdp, 'Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => undefined);
      await send(cdp, 'Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      }).catch(() => undefined);
      await send(cdp, 'Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => undefined);
      await page
        .context()
        .setOffline(false)
        .catch(() => undefined);
      await send(cdp, 'Emulation.clearGeolocationOverride').catch(() => undefined);
      await send(cdp, 'Emulation.setEmulatedVisionDeficiency', { type: 'none' }).catch(() => undefined);
      const had = s.emulation?.sensor ? sensorOf(s.emulation.sensor) : undefined;
      if (had)
        await send(cdp, 'Emulation.setSensorOverrideEnabled', { enabled: false, type: had.type }).catch(
          () => undefined,
        );
      s.emulation = {};
      s.last = undefined;
      return { replaced, now: {} };
    }
    if (sensor) {
      await send(cdp, 'Emulation.setSensorOverrideEnabled', { enabled: true, type: sensor.type });
      await send(cdp, 'Emulation.setSensorOverrideReadings', { type: sensor.type, reading: sensor.reading });
    }
    if (patch.colorScheme || patch.reducedMotion || patch.contrast || patch.forcedColors) {
      const media: Record<string, string> = {};
      if (now.colorScheme) media.colorScheme = now.colorScheme;
      if (now.reducedMotion) media.reducedMotion = now.reducedMotion;
      if (now.contrast) media.contrast = now.contrast;
      if (now.forcedColors) media.forcedColors = now.forcedColors;
      await page.emulateMedia(media as { colorScheme: 'dark' });
    }
    if (patch.viewport) {
      const box = parseViewport(patch.viewport);
      await page.setViewportSize({ width: box.width, height: box.height });
      await send(cdp, 'Emulation.setDeviceMetricsOverride', {
        width: box.width,
        height: box.height,
        deviceScaleFactor: box.dpr,
        mobile: box.mobile,
      });
      await send(cdp, 'Emulation.setTouchEmulationEnabled', { enabled: box.touch });
    }
    if (patch.network) {
      const name = patch.network;
      await send(cdp, 'Network.enable');
      if (name === 'offline')
        await send(cdp, 'Network.emulateNetworkConditions', {
          offline: true,
          latency: 0,
          downloadThroughput: -1,
          uploadThroughput: -1,
        });
      else if (name === 'online')
        await send(cdp, 'Network.emulateNetworkConditions', {
          offline: false,
          latency: 0,
          downloadThroughput: -1,
          uploadThroughput: -1,
        });
      else {
        const p = name === 'fast-4g' ? FAST_4G : SLOW_4G;
        if (name !== 'slow-4g' && name !== 'fast-4g')
          throw new PbError('E_INPUT', `"${name}" is not a network preset`, {
            possibleCause: 'the preset may be slow-4g, fast-4g, online, or offline',
          });
        await send(cdp, 'Network.emulateNetworkConditions', {
          offline: false,
          latency: p.latency,
          downloadThroughput: p.down,
          uploadThroughput: p.up,
        });
      }
    }
    if (patch.cpu) await send(cdp, 'Emulation.setCPUThrottlingRate', { rate: Number(patch.cpu) });
    if (patch.offline) await page.context().setOffline(patch.offline === 'true');
    if (patch.vision) await send(cdp, 'Emulation.setEmulatedVisionDeficiency', { type: patch.vision });
    if (patch.locale) await send(cdp, 'Emulation.setLocaleOverride', { locale: patch.locale });
    if (patch.timezone) await send(cdp, 'Emulation.setTimezoneOverride', { timezoneId: patch.timezone });
    if (patch.userAgent) await send(cdp, 'Emulation.setUserAgentOverride', { userAgent: patch.userAgent });
    if (patch.geolocation) {
      const [lat, lon] = patch.geolocation.split(',').map(Number);
      if (Number.isNaN(lat) || Number.isNaN(lon))
        throw new PbError('E_INPUT', `"${patch.geolocation}" is not latitude,longitude`, {
          possibleCause: 'the position may be two numbers, such as 40.7,-74',
        });
      await page.context().setGeolocation({ latitude: lat, longitude: lon });
      await page
        .context()
        .grantPermissions(['geolocation'])
        .catch(() => undefined);
    }
    s.emulation = now;
    s.last = undefined;
    return { replaced, now };
  },
});

interface CssProp {
  name?: string;
  value?: string;
  disabled?: boolean;
}

function resolveVar(value: string, computed: Map<string, string>): string {
  return value.replace(/var\(\s*(--[\w-]+)(?:\s*,\s*([^)]+))?\)/g, (all, name: string, fallback?: string) => {
    return computed.get(name) ?? fallback?.trim() ?? all;
  });
}

/** Winning declarations, losing ones marked overridden, variables resolved. Capped under 2 KB. */
export function styleLines(
  inline: CssProp[],
  rules: { selector: string; props: CssProp[] }[],
  computed: Map<string, string>,
): string[] {
  const lines: string[] = [];
  const seen = new Set<string>();
  const take = (props: CssProp[], where: string) => {
    for (const p of props) {
      if (!p.name || p.disabled || lines.length > 40) continue;
      const value = p.value ?? '';
      const shown = value.includes('var(') ? `${resolveVar(value, computed)} (from ${value})` : value;
      if (seen.has(p.name)) lines.push(`${p.name}: ${shown} overridden (${where})`);
      else {
        seen.add(p.name);
        lines.push(`${p.name}: ${shown} wins (${where})`);
      }
    }
  };
  take(inline, 'inline');
  for (const rule of rules) take(rule.props, rule.selector || 'rule');
  let text = lines.join('\n');
  if (text.length > 1800) text = `${text.slice(0, 1790)}…`;
  return text.split('\n').filter(Boolean);
}

async function nodeIdOf(
  s: Session,
  ref: string,
): Promise<{ cdp: CDPSession; nodeId: number; objectId?: string }> {
  const { driver } = browser(s);
  const el = await driver.handle(ref);
  const cdp = await sessionCdp(s);
  const path = await el.evaluate((node) => {
    const parts: string[] = [];
    let cur: Element | null = node;
    while (cur && cur.tagName !== 'HTML') {
      let i = 1;
      let sib = cur.previousElementSibling;
      while (sib) {
        if (sib.tagName === cur.tagName) i++;
        sib = sib.previousElementSibling;
      }
      parts.unshift(`${cur.tagName.toLowerCase()}:nth-of-type(${i})`);
      cur = cur.parentElement;
    }
    return `html > ${parts.join(' > ')}`;
  });
  await send(cdp, 'DOM.enable');
  const doc = (await send(cdp, 'DOM.getDocument', { depth: 0 })) as { root: { nodeId: number } };
  const found = (await send(cdp, 'DOM.querySelector', { nodeId: doc.root.nodeId, selector: path })) as {
    nodeId: number;
  };
  if (!found.nodeId)
    throw new PbError('E_NOT_FOUND', `${ref} is not in the document DevTools sees`, {
      possibleCause:
        'the element may be inside a frame or a closed shadow root (a new snap gives a current ref)',
    });
  return { cdp, nodeId: found.nodeId };
}

const styles = defineOp({
  name: 'styles',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 12, next: '`ax_query` when the question is the accessibility tree' },
  summary:
    'The matched CSS rules of one element: the winning declaration, the ones it overrides, and a custom property resolved. Under 2 KB',
  tags: READ,
  host: 'session',
  params: { ref: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { ref: string; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    const { cdp, nodeId } = await nodeIdOf(s, i.ref);
    await send(cdp, 'CSS.enable');
    const matched = (await send(cdp, 'CSS.getMatchedStylesForNode', { nodeId })) as {
      inlineStyle?: { cssProperties?: CssProp[] };
      matchedCSSRules?: {
        rule?: {
          selectorList?: { selectors?: { text: string }[] };
          style?: { cssProperties?: CssProp[] };
        };
      }[];
    };
    const computed = (await send(cdp, 'CSS.getComputedStyleForNode', { nodeId })) as {
      computedStyle?: { name: string; value: string }[];
    };
    const map = new Map((computed.computedStyle ?? []).map((p) => [p.name, p.value]));
    const rules = (matched.matchedCSSRules ?? []).map((r) => ({
      selector: r.rule?.selectorList?.selectors?.map((sel) => sel.text).join('') ?? '',
      props: r.rule?.style?.cssProperties ?? [],
    }));
    const lines = styleLines(matched.inlineStyle?.cssProperties ?? [], rules, map);
    return { ref: i.ref, lines, bytes: lines.join('\n').length };
  },
});

const listeners = defineOp({
  name: 'listeners',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 13, next: '`ax_query` when the question is the accessibility tree' },
  summary: 'The event listeners on one element: the event, the script and the line. The page is not paused',
  tags: READ,
  host: 'session',
  params: { ref: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { ref: string; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    const { cdp, nodeId } = await nodeIdOf(s, i.ref);
    const urls = new Map<string, string>();
    const onScript = (e: { scriptId: string; url: string }) => urls.set(e.scriptId, e.url);
    cdp.on('Debugger.scriptParsed' as 'Runtime.consoleAPICalled', onScript as never);
    // Enabling the debugger reports scripts that already exist. It does not pause the page.
    await send(cdp, 'Debugger.enable');
    const resolved = (await send(cdp, 'DOM.resolveNode', { nodeId })) as { object?: { objectId?: string } };
    const objectId = resolved.object?.objectId;
    if (!objectId)
      throw new PbError('E_NOT_FOUND', `${i.ref} has no DevTools object`, {
        possibleCause: 'the element may have been replaced since the snapshot',
      });
    const got = (await send(cdp, 'DOMDebugger.getEventListeners', { objectId })) as {
      listeners?: { type: string; scriptId?: string; lineNumber?: number }[];
    };
    const lines = (got.listeners ?? []).slice(0, 20).map((l) => {
      const url = l.scriptId ? urls.get(l.scriptId) : undefined;
      const line = l.lineNumber !== undefined ? l.lineNumber + 1 : undefined;
      return `${l.type}${line ? ` line ${line}` : ''}${url ? ` ${url}` : ''}`;
    });
    return { ref: i.ref, lines, bytes: lines.join('\n').length };
  },
});

interface AxNode {
  role?: { value?: string };
  name?: { value?: string };
  ignored?: boolean;
}

const axQuery = defineOp({
  name: 'ax.query',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 18, next: '`find` when you need to act' },
  summary:
    "Ask Chromium's accessibility tree. A role or a name filters it. --full saves the whole tree and returns the path and the count. A ref is compared with the snapshot through the merge rules",
  tags: READ,
  host: 'session',
  params: {
    ...sessionParam,
    ref: { type: 'string', desc: 'compare this snapshot ref with the accessibility tree' },
    role: { type: 'string' },
    name: { type: 'string', desc: 'accessible name' },
    full: { type: 'boolean', desc: 'save the full tree (dense) and return its path' },
  },
  async run(i: { session?: string; ref?: string; role?: string; name?: string; full?: boolean }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    const { page } = browser(s);
    const cdp = await sessionCdp(s);
    await send(cdp, 'Accessibility.enable').catch(() => undefined);
    if (i.full) {
      const read = await readAxTree(page);
      const tree = read && writtenAxTree(read);
      const dir = join(ctx.cwd, '.playblocks', 'ax');
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${s.id}.json`);
      writeFileSync(file, tree?.text ?? '');
      return { source: 'ax-cdp', file: relative(ctx.cwd, file), nodes: tree?.nodes ?? 0 };
    }
    await send(cdp, 'DOM.enable');
    const doc = (await send(cdp, 'DOM.getDocument', { depth: 0 })) as { root: { nodeId: number } };
    const tree = (await send(cdp, 'Accessibility.queryAXTree', {
      nodeId: doc.root.nodeId,
      ...(i.role ? { role: i.role } : {}),
      ...(i.name ? { accessibleName: i.name } : {}),
    })) as { nodes?: AxNode[] };
    const nodes = (tree.nodes ?? [])
      .filter((n) => !n.ignored)
      .slice(0, 30)
      .map((n) => ({ role: n.role?.value, name: n.name?.value }));
    if (!i.ref) return { source: 'ax-cdp', nodes };
    const sn: Snapshot = await m.look(s);
    const node = sn.node(i.ref);
    const ax = nodes[0];
    const role = resolveField('role', [
      { source: 'dom', value: node.role },
      { source: 'ax-cdp', value: ax?.role },
    ]);
    const name = resolveField('name', [
      { source: 'dom', value: node.name },
      { source: 'ax-cdp', value: ax?.name },
    ]);
    return {
      source: 'ax-cdp',
      ref: i.ref,
      fp: nodeFp(sn, node),
      role: role.value,
      name: name.value,
      ...(role.alternatives ? { roleFrom: role.alternatives } : {}),
      ...(name.alternatives ? { nameFrom: name.alternatives } : {}),
      nodes,
    };
  },
});

export const devtoolsOps: OpDef[] = [
  netGet,
  netSearch,
  perfTrace,
  perfInsights,
  emulate,
  styles,
  listeners,
  axQuery,
];

const XYZ_SENSORS = ['accelerometer', 'gyroscope', 'magnetometer', 'gravity', 'linear-acceleration'];

/** `accelerometer:0,9.8,0` or `ambient-light:300` as a DevTools sensor override. */
export function sensorOf(text: string): { type: string; reading: Record<string, unknown> } {
  const m = /^([a-z-]+):(.+)$/.exec(text.trim());
  const nums = m ? m[2].split(',').map((x) => Number(x.trim())) : [];
  if (m && XYZ_SENSORS.includes(m[1]) && nums.length === 3 && nums.every(Number.isFinite))
    return { type: m[1], reading: { xyz: { x: nums[0], y: nums[1], z: nums[2] } } };
  if (m && m[1] === 'ambient-light' && nums.length === 1 && Number.isFinite(nums[0]))
    return { type: m[1], reading: { single: { value: nums[0] } } };
  throw new PbError('E_INPUT', `"${text}" is not a sensor reading`, {
    possibleCause: `the reading may be ${XYZ_SENSORS.join('|')}:x,y,z or ambient-light:lux`,
  });
}
