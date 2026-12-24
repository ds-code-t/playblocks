// Agent operations over live sessions. Each is defined once and tagged; surfaces filter.
import { giveText, hasPicture, locateOn, revealOn, toldPage, wentTo } from '../steps/index.ts';
import { sessionHost } from './drivestep.ts';
import {
  type Doings,
  failedWithGlance,
  noteActed,
  noteDoings,
  notePage,
  replyGlance,
} from './sessionglance.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { aimed, type Gesture, humanGesture } from '../driver/index.ts';
import { ACT_NAMES, type ActFields, type ActName, gestureOf, TICKS } from './gestures.ts';
import { diagnose } from '../watch/index.ts';
import { crop, decodePng, drawMarks, encodePng, MARK_TINTS } from '../select/index.ts';
import { regionDiff } from '../records/index.ts';
import { sendCdp, sessionCdp, subscribeCdp, unsubscribeCdp } from './cdpsession.ts';
import { auditPage, captureScreen, chooseOn } from '../steps/index.ts';
import { describeProtocol, listProtocol } from './protocol.ts';
import { stateClear, stateDiff, stateDigest } from './state.ts';
import { matchesView, viewDrop, viewList, viewSentence, viewSet } from './views.ts';
import { attentionRules } from './attention.ts';
import { descriptionOf } from '../record-tools/index.ts';
import type { Hub } from './hub.ts';
import {
  defineOp,
  gateLevels,
  type OpContext,
  type OpDef,
  type OpTags,
  PbError,
  raceSignal,
  tellAs,
} from '../registry/index.ts';
import {
  agentFacts,
  firstText,
  sessionStore,
  snapshotChanges,
  focusOf,
  identityOf,
  INTERACTIVE,
  loadSnapshot,
  nodeFp,
  outlineLines,
  parseBox,
  query,
  replay,
  SLICE_PARAMS,
  type Slice,
  type SliceInput,
  sliceOf,
  Snapshot,
  type SNode,
  tickedPartly,
  shortened,
  VALUE_LENGTH,
  pressOn,
  unreached,
} from '../snapshot/index.ts';
import {
  dialogLine,
  giveSettings,
  keepTimeline,
  moveOn,
  PROFILE_PARAM,
  type Session,
  type SessionManager,
  withCallProfile,
} from './sessions.ts';
import { runReachOf, type SettingsPatch, unreadBySession } from '../settings/index.ts';
import { told, toldAnswer, toldValue } from './told.ts';

// Every call of an agent or the Workbench runs at the level in force for agents (level.agents).
gateLevels((ctx) => (ctx.surface === 'library' ? undefined : runReachOf('agents', ctx.cwd)));

// What an operation on a live session says holds no known secret, and by then no file of the session does.
tellAs((said, ctx) => {
  (ctx.services.sessions as SessionManager | undefined)?.maskAgain();
  return told(said);
});

const HUMAN_READ: OpTags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
};
const HUMAN_WRITE: OpTags = { ...HUMAN_READ, effect: 'write' };
const CONTROL_READ: OpTags = {
  input: ['control'],
  view: ['full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
};
const CONTROL_WRITE: OpTags = { ...CONTROL_READ, effect: 'write' };

const sessionParam = { session: { type: 'string', desc: 'session id (default: current)' } } as const;

export { locate, revealNode };

export function sessionsOf(ctx: OpContext): SessionManager {
  const m = ctx.services.sessions as SessionManager | undefined;
  if (!m) throw new PbError('E_STATE', 'this surface has no session host');
  return m;
}

function brief(snap: Snapshot, n: SNode): string {
  let s = `${n.ref} ${n.role === 'generic' ? 'text' : n.role} ${JSON.stringify(shortened(n.name || n.text, VALUE_LENGTH))}`;
  s += firstText(snap, n);
  if (n.level === 'hidden') s += ' !hidden';
  return s;
}

const KEY_ALIASES: Record<string, string> = {
  ctrl: 'Control',
  control: 'Control',
  cmd: 'Meta',
  command: 'Meta',
  win: 'Meta',
  meta: 'Meta',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  esc: 'Escape',
  del: 'Delete',
  return: 'Enter',
  pgup: 'PageUp',
  pgdn: 'PageDown',
};

/** One spelling of keys for every driver: "ctrl+a", "Ctrl+A" and "Control+a" are all Control+a. */
function keyName(chord: string): string {
  return chord
    .split('+')
    .map((k) => KEY_ALIASES[k.trim().toLowerCase()] ?? k.trim())
    .join('+');
}

/** `fp:` plus 12 hex characters. Anything else is a ref or a query. */
function fpOf(target: string): string | undefined {
  return /^fp:([0-9a-f]{12})$/i.exec(target.trim())?.[1]?.toLowerCase();
}

function nodesByFp(snap: Snapshot, fp: string): SNode[] {
  return snap.nodes.filter((n) => nodeFp(snap, n) === fp);
}

/** Find one element: a fingerprint, a ref from the latest snapshot, or any query on a fresh snapshot. */
async function locate(
  m: SessionManager,
  s: Session,
  target: string,
  mode: 'human' | 'full',
): Promise<{ snap: Snapshot; node: SNode }> {
  const fp = fpOf(target);
  if (!fp) return locateOn(sessionHost(m, s), target, mode);
  const snap = await m.snap(s);
  const hits = nodesByFp(snap, fp);
  if (!hits.length)
    throw new PbError('E_NOT_FOUND', `no element fp:${fp}`, {
      possibleCause: 'the fingerprint may be from another page (snap prints the current ones)',
    });
  if (hits.length > 1)
    throw new PbError('E_INPUT', `${hits.length} elements share fp:${fp}`, {
      possibleCause:
        'the same role, name and place may match more than one element (a test id makes the fingerprint unique)',
    });
  return { snap, node: hits[0]! };
}

/** Perform reveal actions, re-snapshot, and find the same element again (the Library's revealOn). */
async function revealNode(
  m: SessionManager,
  s: Session,
  snap: Snapshot,
  node: SNode,
): Promise<{ snap: Snapshot; node: SNode; did: string }> {
  return revealOn(sessionHost(m, s), snap, node);
}

/** What a session was given that no line of it reads, for its reply; as it starts, the root profile's body too. */
const unreadOn = (s: Session, starts?: boolean): { unread?: Record<string, string> } => {
  const unread = unreadBySession(s.profile, process.cwd(), starts);
  return unread ? { unread } : {};
};

const sessionStart = defineOp({
  name: 'session.start',
  group: 'sessions',
  guide: {
    layer: 'isolate',
    rank: 1,
    next: '`step` one sentence on it, and the same sentence again after you change it',
  },
  listed: { on: 'core', rank: 1, says: 'a URL or app' },
  summary: 'Start a browser session (optionally open a URL), or a desktop session with --app or --window',
  example: 'npx playblocks session.start https://shop.example.com --headed',
  tags: HUMAN_WRITE,
  host: 'session',
  params: {
    url: { type: 'string', pos: 0 },
    headed: { type: 'boolean' },
    channel: { type: 'string' },
    width: { type: 'number' },
    height: { type: 'number' },
    app: { type: 'string', desc: 'desktop app to launch, e.g. notepad.exe' },
    window: { type: 'string', desc: 'title of a desktop window to attach to' },
    debugPort: {
      type: 'boolean',
      desc: 'open a loopback debugging port on this session so audit --live can read the page',
    },
    frameBytes: {
      type: 'number',
      desc: 'characters kept from each WebSocket or EventSource frame (default 200)',
    },
    profile: {
      type: 'json',
      desc: 'the session\'s own settings, under the run\'s, e.g. {"timeline":"dense"}: each request\'s async stack (who started it), response bodies up to 4 MB, and local values read at an uncaught error (session.profile changes it later)',
    },
  },
  async run(
    i: {
      url?: string;
      headed?: boolean;
      channel?: string;
      width?: number;
      height?: number;
      app?: string;
      window?: string;
      debugPort?: boolean;
      frameBytes?: number;
      profile?: SettingsPatch;
    },
    ctx,
  ) {
    if (i.app || i.window) {
      const s = await sessionsOf(ctx).startDesktop({ app: i.app, window: i.window });
      return { session: s.id, kind: 'desktop' };
    }
    const s = await sessionsOf(ctx).startBrowser(i);
    return {
      session: s.id,
      url: s.page?.url(),
      ...(s.dense ? { timeline: 'dense' } : {}),
      ...unreadOn(s, true),
      ...(s.debugPort ? { debugPort: s.debugPort } : {}),
    };
  },
});

const sessionProfile = defineOp({
  name: 'session.profile',
  group: 'sessions',
  guide: { layer: 'cheaper', rank: 1 },
  summary:
    'The session\'s own settings (its block, under the run\'s): show them and the timeline in force, or set them with --profile, e.g. {"timeline":"dense"} to keep each request\'s async stack; {} clears them. One call takes the same --profile for itself alone (step, act, batch)',
  example: 'npx playblocks session.profile --profile \'{"timeline":"dense"}\'',
  tags: HUMAN_WRITE,
  host: 'session',
  params: {
    profile: { type: 'json', desc: "the session's own settings, replacing what it had; {} clears them" },
    ...sessionParam,
  },
  async run(i: { profile?: SettingsPatch; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    if (i.profile !== undefined) giveSettings(s, i.profile);
    const timeline = await keepTimeline(s);
    return {
      session: s.id,
      profile: s.profile ?? {},
      timeline,
      ...unreadOn(s),
    };
  },
});

const sessionStop = defineOp({
  name: 'session.stop',
  group: 'sessions',
  listed: { on: 'core', rank: 9, says: 'ends' },
  summary: 'Stop a session (or all with --all)',
  tags: HUMAN_WRITE,
  host: 'session',
  params: { ...sessionParam, all: { type: 'boolean' } },
  async run(i: { session?: string; all?: boolean }, ctx) {
    const m = sessionsOf(ctx);
    if (i.all) {
      const n = m.sessions.size;
      await m.stopAll();
      return { stopped: n };
    }
    return { stopped: await m.stop(i.session) };
  },
});

const sessionList = defineOp({
  name: 'session.list',
  group: 'sessions',
  summary: 'List sessions',
  tags: HUMAN_READ,
  host: 'session',
  run: (_i, ctx) => sessionsOf(ctx).list(),
});

const open = defineOp({
  name: 'open',
  group: 'page',
  summary: 'Go to a URL in the session',
  tags: HUMAN_WRITE,
  host: 'session',
  params: { url: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { url: string; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.sessions.size ? m.get(i.session) : await m.startBrowser();
    if (!s.page) throw new PbError('E_UNSUPPORTED', 'open works on browser sessions');
    const { page } = s;
    const res = await moveOn(s, () => page.goto(i.url));
    return { session: s.id, url: page.url(), status: res?.status(), title: await page.title() };
  },
});

export const snap = defineOp({
  name: 'snap',
  group: 'page',
  listed: { on: 'core', rank: 2, says: 'for an outline with refs (n12) and fingerprints (fp:...)' },
  summary:
    'Snapshot the session: compact outline (human mode: visible and reachable only). The head gives targets (controls to act on) and, for a desktop window, window=normal|minimized|maximized',
  tags: { ...HUMAN_READ, level: 'outside' },
  host: 'session',
  params: {
    ...sessionParam,
    ...SLICE_PARAMS,
    focus: {
      type: 'string',
      desc: 'zoom in: a ref or a region x,y,w,h; the reply is the focused mini composite, saved beside the snapshot',
    },
    margin: { type: 'number', desc: 'with focus: widen the region by this many pixels' },
    view: { type: 'string', desc: 'a standing view (view.set): only the element that sentence names' },
    since: {
      type: 'string',
      desc: 'change-only against this snapshot (s1-1 or snap:s1-1). Omit it for the full outline',
    },
  },
  async run(
    i: SliceInput & {
      session?: string;
      focus?: string;
      margin?: number;
      view?: string;
      since?: string;
    },
    ctx,
  ) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    // A page dialog blocks the page: the snapshot is that state, and the page is not read (it would hang).
    const blocking = dialogLine(s);
    if (blocking) return [{ url: s.page?.url(), blocked: 'dialog', targets: 1 }, blocking];
    const read = await m.snap(s);
    const full = toldPage(read);
    let sn = full;
    let focusFile: string | undefined;
    if (i.focus) {
      // The focus mode: a mini composite of one element or region, linked to this snapshot.
      const box = /^[\d.\s-]+(,[\d.\s-]+){3}$/.test(i.focus) ? parseBox(i.focus) : undefined;
      const f = focusOf(full, {
        ...(box ? { box } : { ref: i.focus }),
        margin: i.margin,
        ...(s.lastFile ? { parentFile: relative(ctx.cwd, s.lastFile) } : {}),
      });
      // Beside the session's frames: a view of one of them, written when asked.
      focusFile = join(
        sessionStore(ctx.cwd, s.id),
        `${s.lastId}.focus-${i.focus.replace(/[^\w.-]+/g, '_')}.json`,
      );
      writeFileSync(focusFile, JSON.stringify(f));
      sn = new Snapshot(f);
    }
    const c = sn.levelCounts();
    const facts = agentFacts(sn);
    const head = {
      url: sn.file.meta?.url,
      title: sn.file.meta?.title,
      ...(facts.window ? { window: facts.window } : {}),
      targets: facts.targets,
      // The snapshot's id, as snap.diff --since takes it.
      id: focusFile ? basename(focusFile).replace(/\.json$/, '') : s.lastId,
      ...(focusFile || s.lastFile ? { file: relative(ctx.cwd, (focusFile ?? s.lastFile) as string) } : {}),
      ...(focusFile ? { focus: sn.file.focus } : {}),
      visible: c.visible,
      reachable: c.reachable,
      ...(ctx.mode === 'full' ? { hidden: c.hidden } : {}),
    };
    const slice: Slice = {
      ...sliceOf(i, ctx.mode),
      ...(i.view ? { view: descriptionOf(viewSentence(s, i.view)) } : {}),
    };
    // The page seen whole: what the next glance tells changes from.
    if (sn === full && !slice.under && !slice.roles?.length && !slice.view) s.shown = read;
    if (!i.since) return [head, ...outlineLines(sn, slice)];
    const diff = snapshotChanges(loadSnapshot(i.since, ctx.cwd), sn, slice, i.max);
    return [
      head,
      ...(diff.lines.length ? diff.lines : ['no changes']),
      ...(diff.truncated ? [`… ${diff.truncated} more changes (raise --max)`] : []),
    ];
  },
});

/** The background most text sits on, as r,g,b. Hidden nodes are left out. */
function commonColour(sn: Snapshot): string | undefined {
  const counts = new Map<string, number>();
  for (const n of sn.nodes) {
    if (n.level === 'hidden' || !n.bg) continue;
    const key = n.bg.join(',');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best: string | undefined;
  let n = 0;
  for (const [k, c] of counts)
    if (c > n) {
      best = k;
      n = c;
    }
  return best;
}

export const snapDiff = defineOp({
  name: 'snap.diff',
  group: 'page',
  guide: { layer: 'isolate', rank: 5, next: '`find` or `act` on a ref from those lines' },
  listed: { on: 'core', rank: 6, says: 'shows what changed' },
  summary:
    'Lines that appeared, changed or vanished between two snapshots (a live session, or stored pointers snap:<id>). --since compares one snapshot with the latest',
  tags: HUMAN_READ,
  host: 'session',
  params: {
    ...sessionParam,
    from: { type: 'string', desc: 'earlier snapshot (s1-1, snap:s1-1, or a file)' },
    to: { type: 'string', desc: 'later snapshot (default with --since: the latest)' },
    since: { type: 'string', desc: 'compare this snapshot with the latest' },
    node: { type: 'string', desc: 'only lines for this ref or fp:<value>' },
    max: { type: 'number', default: 50, desc: 'maximum change lines' },
  },
  async run(
    i: { session?: string; from?: string; to?: string; since?: string; node?: string; max?: number },
    ctx,
  ) {
    const fromId = i.from ?? i.since;
    if (!fromId) throw new PbError('E_INPUT', 'snap.diff needs --from and --to, or --since <id>');
    const toId = i.to ?? (i.since || !i.to ? 'latest' : undefined);
    const load = async (id: string): Promise<Snapshot> => {
      if (id === 'latest') {
        const m = sessionsOf(ctx);
        return m.look(m.get(i.session));
      }
      return loadSnapshot(id, ctx.cwd);
    };
    const later = toId ?? 'latest';
    const earlier = await load(fromId);
    const laterSn = await load(later);
    const diff = snapshotChanges(earlier, laterSn, { mode: ctx.mode }, i.max);
    let lines = diff.lines;
    if (i.node) lines = lines.filter((l) => l.includes(i.node!));
    if (!lines.length) lines = ['no changes'];
    const was = commonColour(earlier);
    const now = commonColour(laterSn);
    if (was && now && was !== now) lines.unshift(`~ colour ${now} (was: ${was})`);
    const head = `${diff.added.length} added, ${diff.changed.length} changed, ${diff.removed.length} removed, ${diff.moved.length} moved${diff.truncated ? ` (+${diff.truncated} more)` : ''}`;
    return [head, ...lines];
  },
});

const find = defineOp({
  name: 'find',
  group: 'page',
  listed: { on: 'core', rank: 3, says: 'a ref or a description like the "Save" Button' },
  summary:
    'Find elements by description, role=, text=, css=, or XPath (reachable ones include reveal actions)',
  tags: HUMAN_READ,
  host: 'session',
  params: { q: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { q: string; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const sn = await m.snap(m.get(i.session));
    const page = toldPage(sn);
    const fp = fpOf(i.q);
    if (fp) return nodesByFp(page, fp).map((n) => brief(page, n));
    return query(sn, i.q, { mode: ctx.mode }).map((x) => brief(page, page.node(x.ref)));
  },
});

const findExplain = defineOp({
  name: 'find.explain',
  group: 'page',
  summary:
    'Run a query on the session with an explanation: the grouping read, and how many elements each part keeps',
  tags: HUMAN_READ,
  host: 'session',
  params: { q: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { q: string; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    const sn = await m.snap(s);
    const { decodePng, select, explainText } = await import('../select/index.ts');
    const { snapshotBackend } = await import('../snapshot/index.ts');
    const screenshot = hasPicture(i.q) ? decodePng(await s.driver.screenshot({ measured: true })) : undefined;
    const r = select(snapshotBackend(sn, { mode: ctx.mode, screenshot, cwd: m.cwd }), i.q);
    const page = toldPage(sn);
    return {
      matches: r.nodes.map((n) => brief(page, page.node(n.ref))),
      parsed: r.parsed,
      stages: r.stages,
      warnings: r.warnings,
      text: explainText(r),
    };
  },
});

const reveal = defineOp({
  name: 'reveal',
  group: 'page',
  summary: 'Bring a reachable element into view the way a person would (scroll, expand, open, resize)',
  tags: HUMAN_WRITE,
  host: 'session',
  params: { target: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { target: string; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    m.gate?.(s, 'agent');
    const { snap: sn, node } = await locate(m, s, i.target, ctx.mode);
    const r = await revealNode(m, s, sn, node);
    return { ref: r.node.ref, level: r.node.level, did: r.did || 'already visible' };
  },
});

const evidenceAgent = defineOp({
  name: 'evidence',
  group: 'snapshots',
  summary:
    "One element's evidence on the live page: every source's claim, the facts behind its level, why it is hidden, and what could not be checked",
  tags: { ...HUMAN_READ, view: ['full'] },
  host: 'session',
  params: { target: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { target: string; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const { snap: sn, node } = await locate(m, m.get(i.session), i.target, 'full');
    const { evidence } = await import('../snapshot/index.ts');
    return evidence(toldPage(sn), node.ref);
  },
});

// Other sizes and devices for agents: free resizing
// to any width and height, device modes, and the page's own list of variants read from outside.
const DEVICE_MODES: Record<string, string | Record<string, unknown>> = {
  desktop: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
  tablet: 'iPad (gen 7)',
  phone: 'Pixel 7',
};

const resize = defineOp({
  name: 'resize',
  group: 'pictures',
  summary: 'Resize the session window to any width and height (browser sessions)',
  tags: HUMAN_WRITE,
  host: 'session',
  params: {
    width: { type: 'number', required: true, pos: 0 },
    height: { type: 'number', required: true, pos: 1 },
    ...sessionParam,
  },
  async run(i: { width: number; height: number; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    if (!s.page) throw new PbError('E_UNSUPPORTED', 'resize works on browser sessions');
    if (!(i.width >= 100 && i.height >= 100))
      throw new PbError('E_INPUT', 'width and height are at least 100 pixels');
    await s.page.setViewportSize({ width: Math.round(i.width), height: Math.round(i.height) });
    s.last = undefined;
    return { session: s.id, viewport: s.page.viewportSize() };
  },
});

const device = defineOp({
  name: 'device',
  group: 'pictures',
  summary:
    'Reopen the session page as a device: desktop, tablet, phone, or any Playwright device name (size, touch, mobile flag and browser identity)',
  tags: HUMAN_WRITE,
  host: 'session',
  params: { mode: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { mode: string; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    const { devices } = await import('@playwright/test');
    const pick = DEVICE_MODES[i.mode.toLowerCase()] ?? i.mode;
    const options =
      typeof pick === 'string'
        ? (() => {
            const d = devices[pick];
            if (!d)
              throw new PbError('E_INPUT', `no device named "${i.mode}"`, {
                candidates: [...Object.keys(DEVICE_MODES), ...Object.keys(devices).slice(0, 20)],
              });
            const { defaultBrowserType: _ignored, ...rest } = d;
            return rest as Record<string, unknown>;
          })()
        : pick;
    await m.reopenAs(s, options);
    return {
      session: s.id,
      device: typeof pick === 'string' ? pick : i.mode,
      viewport: s.page?.viewportSize(),
    };
  },
});

const variantsOp = defineOp({
  name: 'variants',
  group: 'pictures',
  summary:
    "The page's own variants, read from its style sheets through DevTools (widths, orientation, pointer, colour scheme, motion, contrast, forced colours, print); with --try, each is applied in turn and what a person sees changes is listed",
  tags: { ...HUMAN_READ, view: ['full'] },
  host: 'session',
  params: {
    try: { type: 'boolean', desc: 'apply each variant (emulation only) and compare' },
    ...sessionParam,
  },
  async run(i: { try?: boolean; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    if (!s.page) throw new PbError('E_UNSUPPORTED', 'variants work on browser sessions');
    const { pageVariants, tryVariants } = await import('../driver-browser/index.ts');
    const v = await pageVariants(s.page);
    if (!i.try) return v;
    const tried = await tryVariants(s.page, v.variants);
    s.last = undefined;
    return { ...v, tried };
  },
});

const act = defineOp({
  name: 'act',
  group: 'page',
  listed: { on: 'core', rank: 4, says: 'on it' },
  summary:
    'Act on an element: click, dblclick, rightclick, hover, focus, type, paste, clear, press, select, check, uncheck, scroll, upload (fill is control tier)',
  tags: HUMAN_WRITE,
  host: 'session',
  params: {
    action: { type: 'string', required: true, pos: 0, enum: ACT_NAMES },
    target: {
      type: 'string',
      required: true,
      pos: 1,
      desc: 'ref, description, or query; "page" for the page itself (press, type, scroll)',
    },
    text: { type: 'string' },
    key: { type: 'string' },
    values: { type: 'strings' },
    dx: { type: 'number' },
    dy: { type: 'number' },
    x: { type: 'number', desc: 'with target page: click, double-click or hover at this point (CSS pixels)' },
    y: { type: 'number', desc: "with target page: the point's height" },
    files: { type: 'strings' },
    profile: PROFILE_PARAM,
    ...sessionParam,
  },
  async run(
    i: {
      action: ActName;
      target: string;
      session?: string;
      x?: number;
      y?: number;
      profile?: SettingsPatch;
    } & Omit<ActFields, 'at' | 'signal'>,
    ctx,
  ) {
    const s0 = sessionsOf(ctx).get(i.session);
    return withCallProfile(s0, i.profile, () => actOn(i, ctx));
  },
});

/** One act call, under its own profile where it gives one. */
async function actOn(
  i: {
    action: ActName;
    target: string;
    session?: string;
    x?: number;
    y?: number;
    profile?: SettingsPatch;
  } & Omit<ActFields, 'at' | 'signal'>,
  ctx: OpContext,
) {
  const fields: ActFields = {
    ...i,
    key: i.key === undefined ? undefined : keyName(i.key),
    ...(i.x !== undefined && i.y !== undefined ? { at: [i.x, i.y] as [number, number] } : {}),
    signal: ctx.signal,
  };
  const probe = gestureOf(i.action, fields);
  if (ctx.mode === 'human' && probe && !humanGesture(probe)) {
    throw new PbError('E_TIER', `"${i.action}" is not a human action`, {
      possibleCause:
        i.action === 'fill' ? 'fill may have been meant as type, which is the human action' : undefined,
    });
  }
  const m = sessionsOf(ctx);
  const s = m.get(i.session);
  const doings = noteDoings(s, ctx, { call: i.profile });
  const told = async (body: object) =>
    doings ? [body, ...(await replyGlance(m, s, ctx, { ...doings, input: true }))] : body;
  if (i.target === 'page') {
    if (fields.at && !(probe && 'pointer' in probe))
      throw new PbError(
        'E_INPUT',
        `a point on the page takes click, dblclick, rightclick or hover, not ${i.action}`,
      );
    if (!probe || TICKS.has(i.action)) throw new PbError('E_INPUT', `${i.action} needs an element`);
    m.gate?.(s, 'agent');
    await give(m, s, 'page', probe, undefined, { signal: ctx.signal });
    return told({ target: 'page', action: i.action, ...(fields.at ? { at: fields.at } : {}) });
  }
  m.gate?.(s, 'agent');
  try {
    return await told(await actOnElement(m, s, i, ctx, fields, doings));
  } catch (e) {
    throw await failedWithGlance(m, s, ctx, doings, e);
  }
}

/** Find the element, bring it into view and give it the input. */
async function actOnElement(
  m: SessionManager,
  s: Session,
  i: { action: ActName; target: string },
  ctx: OpContext,
  fields: ActFields,
  doings?: Doings,
) {
  const before = s.last;
  const loc = await locate(m, s, i.target, ctx.mode);
  if (doings) notePage(doings, loc.snap);
  const r = await revealNode(m, s, loc.snap, loc.node);
  if (doings) {
    notePage(doings, r.snap);
    noteActed(doings, r.node.ref, r.snap);
  }
  const noted: string[] = [];
  await giveGesture(m, s, r, i.action, fields, {
    older: r.snap === before,
    signal: ctx.signal,
    noted: (said) => noted.push(said),
    full: ctx.mode === 'full',
  });
  return {
    ref: r.node.ref,
    action: i.action,
    ...(r.did ? { revealed: r.did } : {}),
    ...(noted.length ? { noted } : {}),
    url: s.page?.url(),
  };
}

/** What a call hears while it gives an input: that its caller went away, and what the page did with a text. */
interface Heard {
  signal?: AbortSignal;
  noted?: (said: string) => void;
}

/** Give a gesture to an element, or to what has the focus: a text as a step gives it, so a password's is a secret. */
async function give(
  m: SessionManager,
  s: Session,
  ref: string,
  gesture: Gesture,
  to: SNode | undefined,
  { signal, noted }: Heard = {},
): Promise<void> {
  const act = (g: Gesture) => m.input(s, () => moveOn(s, () => s.driver.act(ref, g)), signal);
  wentTo(s.page ?? s, to);
  if (!('text' in gesture)) return act(gesture);
  const where = s.page ? { page: s.page } : { app: { key: s, read: () => m.snap(s) } };
  await giveText(gesture.text, { ...where, to }, (untold) => act({ ...gesture, untold, noted }));
}

/** Whether a box is ticked, as its snapshot says; nothing for one ticked in part. What is no box is refused. */
function ticked(snap: Snapshot, n: SNode): boolean | undefined {
  if (n.states.includes('checked')) return true;
  if (n.states.includes('unchecked')) return false;
  if (tickedPartly(n.el)) return undefined;
  throw new PbError('E_INPUT', `${brief(snap, n)} is no box that is checked or not`, {
    possibleCause:
      'the box itself may be another element, beside this one or inside it (click presses this one)',
  });
}

/**
 * Give an element one of act's gestures, found again once when the page changed since its snapshot. A
 * box is asked how it is now: a snapshot from before the call (`older`) may be older than what ticked
 * it. One ticked in part goes either way when it is pressed, so it is pressed once more where it went
 * the other way. `full`: an element of a page that no pointer gets to is given it all the same.
 */
export async function giveGesture(
  m: SessionManager,
  s: Session,
  at: { snap: Snapshot; node: SNode },
  name: ActName,
  fields: ActFields,
  o: { older: boolean; full?: boolean } & Heard,
): Promise<void> {
  let to = at;
  const again = async () => {
    const id = identityOf(to.snap, to.node.ref, { live: s.driver.liveOf?.()?.(to.node.ref) });
    const snap = await m.snap(s);
    to = { snap, node: snap.node(replay(snap, id, { liveOf: s.driver.liveOf?.() }).ref) };
  };
  const press = async (is?: boolean) => {
    const gesture = gestureOf(name, fields, is);
    if (!gesture) return;
    const act = () => {
      const away = o.full && s.page ? unreached(to.node) : undefined;
      if (away !== undefined) return give(m, s, to.node.ref, { ...gesture, away }, to.node, o);
      const at = 'pointer' in gesture ? pressOn(to.snap, to.node) : to.node;
      return give(m, s, at.ref, aimed(gesture, at.spot), to.node, o);
    };
    try {
      await act();
    } catch (e) {
      if ((e as PbError).code !== 'E_STALE_REF') throw e;
      await again();
      await act();
    }
  };
  const chosen = gestureOf(name, fields);
  if (chosen && 'choose' in chosen) return chooseOn(sessionHost(m, s), to.node, chosen.choose);
  if (!TICKS.has(name)) return press();
  if (o.older) await again();
  const is = ticked(to.snap, to.node);
  await press(is);
  if (is !== undefined) return;
  await again();
  const now = ticked(to.snap, to.node);
  if (now !== undefined) await press(now);
}

const wait = defineOp({
  name: 'wait',
  group: 'page',
  summary: 'Wait for text to appear (or disappear with --gone), a load state, or a number of milliseconds',
  tags: HUMAN_READ,
  host: 'session',
  params: {
    text: { type: 'string', pos: 0 },
    gone: { type: 'boolean' },
    load: { type: 'string', enum: ['load', 'domcontentloaded', 'networkidle'] },
    ms: { type: 'number' },
    timeout: { type: 'number' },
    ...sessionParam,
  },
  async run(
    i: { text?: string; gone?: boolean; load?: 'load'; ms?: number; timeout?: number; session?: string },
    ctx,
  ) {
    const s = sessionsOf(ctx).get(i.session);
    const t0 = Date.now();
    ctx.progress?.({ progress: 1, message: 'wait' });
    if (i.ms !== undefined) {
      await new Promise<void>((res, rej) => {
        const t = setTimeout(() => {
          ctx.signal?.removeEventListener('abort', on);
          res();
        }, i.ms);
        const on = () => {
          clearTimeout(t);
          rej(new PbError('E_STATE', 'the call was cancelled (the client went away)'));
        };
        if (ctx.signal?.aborted) on();
        else ctx.signal?.addEventListener('abort', on);
      });
    } else if (i.load) await raceSignal(s.driver.wait({ load: i.load }, i.timeout), ctx.signal);
    else if (i.text) await raceSignal(s.driver.wait({ text: i.text, gone: i.gone }, i.timeout), ctx.signal);
    else throw new PbError('E_INPUT', 'wait needs text, --load, or --ms');
    return { waited: Date.now() - t0 };
  },
});

const screenshot = defineOp({
  name: 'screenshot',
  group: 'pictures',
  guide: { layer: 'see', rank: 3, next: '`find` or `act` on a control of the `--marks` list, by its name' },
  summary:
    'Save a screenshot of what is on screen (--full for the whole page; --of <element> for part of it, --around <px> to grow it; --marks numbers the controls)',
  // It writes a file.
  tags: HUMAN_WRITE,
  host: 'session',
  params: {
    path: { type: 'string', pos: 0 },
    full: { type: 'boolean' },
    of: { type: 'string', desc: 'ref, description or query: a picture of that element only' },
    around: { type: 'number', desc: 'pixels around the element (with --of)' },
    marks: {
      type: 'boolean',
      desc: "number the actionable elements and return the index; each box is coloured by where its node came from (red the tree's own, blue another source such as OCR, amber suspect: the sources disagree), and the index says from and suspect",
    },
    ...sessionParam,
  },
  async run(
    i: { path?: string; full?: boolean; of?: string; around?: number; marks?: boolean; session?: string },
    ctx,
  ) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    if (i.marks && i.of)
      throw new PbError('E_INPUT', '--marks cannot be combined with --of', {
        possibleCause: 'the picture may be of the whole screen with marks, or of one element without marks',
      });
    let buf = await m.picture(s, { fullPage: i.full && !i.of });
    // The screen as it was, before any marks or cut: what screenshot.diff compares with by default.
    const plain = !i.full && !i.of ? buf : undefined;
    let marks: { n: number; ref: string; from?: string; suspect?: string[]; box: number[] }[] | undefined;
    if (i.marks) {
      const sn = await m.snap(s);
      const origin = s.driver.kind === 'desktop' ? (sn.nodes[0]?.box ?? { x: 0, y: 0 }) : { x: 0, y: 0 };
      const img = decodePng(buf);
      const chosen = sn.nodes.filter((n) => {
        if (!INTERACTIVE.has(n.role) || n.level === 'hidden' || !n.box) return false;
        const x = n.box.x - origin.x;
        const y = n.box.y - origin.y;
        if (n.box.w < 2 || n.box.h < 2) return false;
        if (x >= img.width || y >= img.height || x + n.box.w <= 0 || y + n.box.h <= 0) return false;
        return true;
      });
      // Each box in the colour of where its node came from: the tree's own, another source (OCR,
      // pixels, an override), or suspect (the sources disagree).
      const tintOf = (n: (typeof chosen)[number]) =>
        n.suspect?.length ? MARK_TINTS.suspect : n.src ? MARK_TINTS.source : MARK_TINTS.tree;
      drawMarks(
        img,
        chosen.map((n) => ({
          x: n.box!.x - origin.x,
          y: n.box!.y - origin.y,
          w: n.box!.w,
          h: n.box!.h,
          tint: tintOf(n),
        })),
      );
      buf = encodePng(img);
      marks = chosen.map((n, idx) => ({
        n: idx + 1,
        ref: n.ref,
        ...(n.src ? { from: n.src } : {}),
        ...(n.suspect?.length ? { suspect: n.suspect } : {}),
        box: [
          Math.round(n.box!.x - origin.x),
          Math.round(n.box!.y - origin.y),
          Math.round(n.box!.w),
          Math.round(n.box!.h),
        ],
      }));
    }
    if (i.of) {
      // Cut from what is on screen, so nothing scrolls; an element off screen says so.
      const { snap, node } = await locate(m, s, i.of, ctx.mode);
      if (!node.box) throw new PbError('E_STATE', `${i.of} has no box to picture`);
      const origin = s.driver.kind === 'desktop' ? (snap.nodes[0]?.box ?? { x: 0, y: 0 }) : { x: 0, y: 0 };
      const a = Math.max(0, i.around ?? 0);
      const part = crop(
        decodePng(buf),
        node.box.x - origin.x - a,
        node.box.y - origin.y - a,
        node.box.w + 2 * a,
        node.box.h + 2 * a,
      );
      if (!part.width || !part.height)
        throw new PbError('E_STATE', `${i.of} is not on screen`, {
          possibleCause:
            'it may be scrolled out of view or inside a closed section (playblocks reveal <ref> shows it)',
        });
      buf = encodePng(part);
    }
    const screens = join(ctx.cwd, '.playblocks', 'screens');
    // A generated page may only write into the screens folder; agents may write anywhere.
    const file = i.path
      ? ctx.services.page
        ? join(screens, basename(i.path))
        : resolve(ctx.cwd, i.path) // an absolute path (C:\shots\a.png) stays as given
      : join(screens, `${s.id}-${Date.now()}.png`);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, buf);
    if (plain) {
      // The unmarked screen is kept beside a marked picture, so a diff never sees the marks.
      const base = plain === buf ? file : file.replace(/\.png$/i, '.plain.png');
      if (base !== file) writeFileSync(base, plain);
      s.lastScreen = base;
    }
    return { file: relative(ctx.cwd, file), bytes: buf.length, ...(marks ? { marks } : {}) };
  },
});

const screenshotDiff = defineOp({
  name: 'screenshot.diff',
  group: 'pictures',
  guide: { layer: 'see', rank: 1, next: '`shots_text` when the question is the words' },
  summary:
    "How the live screen differs from a stored picture: the percent changed, whether it is a shift or a new region, and the boxes. No picture is returned. With no picture named, the screen now against the session's last screenshot (the unmarked one, when --marks drew on it)",
  tags: { ...HUMAN_READ, level: 'outside' },
  host: 'session',
  params: {
    a: { type: 'string', pos: 0, desc: 'a png path, or now for the live screen' },
    b: { type: 'string', pos: 1, desc: 'a png path, or now for the live screen' },
    box: { type: 'string', desc: 'x,y,w,h: only this region' },
    ...sessionParam,
  },
  async run(i: { a?: string; b?: string; box?: string; session?: string }, ctx) {
    const live = (v?: string) => !v || v === 'now';
    const m = sessionsOf(ctx);
    // With no stored picture named, the session's last screenshot is the other side.
    if (live(i.a) && live(i.b)) {
      const last = m.get(i.session).lastScreen;
      if (!last)
        throw new PbError('E_INPUT', 'screenshot.diff needs one stored picture', {
          possibleCause:
            'this session may not have taken a screenshot yet: take one with screenshot, or name a png path and now',
        });
      i = { ...i, a: last, b: 'now' };
    }
    const s = live(i.a) || live(i.b) ? m.get(i.session) : undefined;
    const load = async (v?: string) => {
      if (live(v)) return decodePng(await m.picture(s!));
      const file = resolve(ctx.cwd, v!);
      if (!existsSync(file))
        throw new PbError('E_NOT_FOUND', `no picture ${v}`, {
          possibleCause: 'the path may be a png saved by screenshot',
        });
      return decodePng(readFileSync(file));
    };
    const box = i.box ? (i.box.split(',').map(Number) as [number, number, number, number]) : undefined;
    if (box && (box.length !== 4 || box.some((n) => Number.isNaN(n))))
      throw new PbError('E_INPUT', `"${i.box}" is not x,y,w,h`, {
        possibleCause: 'the box may be four numbers separated by commas',
      });
    const c = regionDiff(await load(i.a), await load(i.b), box);
    return {
      changed: Math.round(c.changed * 1000) / 10,
      kind: c.kind,
      ...(c.boxes.length ? { boxes: c.boxes } : {}),
    };
  },
});

const evalOp = defineOp({
  name: 'eval',
  group: 'page',
  guide: { layer: 'devtools', rank: 17, next: '`step` when you meant to change the page' },
  summary: 'Evaluate JavaScript in the page (control input). --pure only reads and refuses a write',
  tags: CONTROL_WRITE,
  host: 'session',
  params: {
    js: { type: 'string', required: true, pos: 0 },
    pure: { type: 'boolean', desc: 'read without changing the page; a write is refused' },
    ...sessionParam,
  },
  async run(i: { js: string; pure?: boolean; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    if (!s.page) throw new PbError('E_UNSUPPORTED', 'eval works on browser sessions');
    if (i.pure) {
      const { pureEval } = await import('./livepage.ts');
      return { value: toldValue(await pureEval(s, i.js)) };
    }
    // An expression, or a function to call: "document.title", "() => 5", "(() => 5)()" (an IIFE is
    // an expression whose value is not a function, so it is not called again).
    const value = await s.page.evaluate(
      `(async () => { const v = (${i.js}\n); return typeof v === 'function' ? await v() : await v; })()`,
    );
    return { value: toldValue(value) };
  },
});

const cdp = defineOp({
  name: 'cdp',
  group: 'devtools',
  summary: 'Send a Chrome DevTools Protocol command (control input)',
  tags: CONTROL_WRITE,
  host: 'session',
  params: {
    method: { type: 'string', required: true, pos: 0 },
    params: { type: 'json', default: {} },
    ...sessionParam,
  },
  async run(i: { method: string; params: Record<string, unknown>; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    if (!s.page || !s.context) throw new PbError('E_UNSUPPORTED', 'cdp works on browser sessions');
    // Chrome answers a non-object params with an error Playwright does not expect, which
    // ends the whole host.
    if (i.params === null || typeof i.params !== 'object' || Array.isArray(i.params))
      throw new PbError('E_INPUT', 'params must be a JSON object', {
        possibleCause: `the shell may have dropped the inner quotes (PowerShell 5.1 needs them escaped: --params '{"text":"hi"}')`,
      });
    // A command that ends the page (Page.crash, Page.close) gets no answer from Chrome: the call
    // returns when the page crashes or closes instead of waiting forever.
    const page = s.page;
    let off = () => {};
    const ended = new Promise<{ method: string; page: 'crashed' | 'closed' }>((res) => {
      const crashed = () => res({ method: i.method, page: 'crashed' });
      const closed = () => res({ method: i.method, page: 'closed' });
      page.once('crash', crashed);
      page.once('close', closed);
      off = () => {
        page.off('crash', crashed);
        page.off('close', closed);
      };
    });
    try {
      return toldAnswer(await Promise.race([sendCdp(s, i.method, i.params), ended]));
    } finally {
      off();
    }
  },
});

const cdpSubscribe = defineOp({
  name: 'cdp.subscribe',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 1, next: '`watch --since <seq>`' },
  summary: 'Listen for DevTools events on the session page. Rows arrive on watch as kind cdp',
  tags: CONTROL_WRITE,
  host: 'session',
  params: {
    events: { type: 'strings', required: true, pos: 0, desc: 'Domain.event names, comma-separated' },
    ...sessionParam,
  },
  async run(i: { events: string[]; session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    const hub = ctx.services.hub as Hub | undefined;
    return subscribeCdp(s, i.events, (row) => {
      const kept = s.watch?.push(row);
      if (hub && kept)
        hub.publish('watch', 'cdp', { kind: 'cdp', sub: kept.sub, seq: kept.seq, url: kept.url });
    });
  },
});

const cdpUnsubscribe = defineOp({
  name: 'cdp.unsubscribe',
  group: 'devtools',
  summary: 'Stop DevTools events. With no names, stop all of them',
  tags: CONTROL_WRITE,
  host: 'session',
  params: {
    events: { type: 'strings', desc: 'Domain.event names to stop (default: all)' },
    ...sessionParam,
  },
  run(i: { events?: string[]; session?: string }, ctx) {
    return unsubscribeCdp(sessionsOf(ctx).get(i.session), i.events);
  },
});

export const cdpDescribe = defineOp({
  name: 'cdp.describe',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 2, next: '`cdp` with those parameters' },
  summary: 'Parameters and result of a DevTools domain or method, from the installed protocol',
  tags: CONTROL_READ,
  params: { name: { type: 'string', required: true, pos: 0 } },
  run(i: { name: string }) {
    return describeProtocol(i.name);
  },
});

export const cdpMethods = defineOp({
  name: 'cdp.methods',
  group: 'devtools',
  summary: "DevTools domain names, or one domain's methods and events",
  tags: CONTROL_READ,
  params: { domain: { type: 'string', pos: 0, desc: 'a domain; omit it for the domain list' } },
  run(i: { domain?: string }) {
    return listProtocol(i.domain);
  },
});

const cdpSessions = defineOp({
  name: 'cdp.sessions',
  group: 'devtools',
  summary: 'How many DevTools sessions this page has opened (one shared session stays at 1)',
  tags: CONTROL_READ,
  host: 'session',
  params: { ...sessionParam },
  run(i: { session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    return { opens: s.cdpOpens ?? 0 };
  },
});

/**
 * The page's vital signs, short: load timings, Core Web Vitals so far (LCP, CLS, INP from the
 * person's or the agent's input), long tasks, and Chromium's own counters (Performance domain).
 * A quick read for an agent; a full trace or a Lighthouse audit is a job for DevTools itself.
 */
const vitals = defineOp({
  name: 'vitals',
  group: 'events',
  summary:
    "The page's vital signs, short: load timings, LCP, CLS, INP so far, long tasks, DOM size and JS heap (read with Performance observers and the DevTools Performance domain)",
  tags: CONTROL_READ,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    if (!s.page || !s.context) throw new PbError('E_UNSUPPORTED', 'vitals works on browser sessions');
    const web = await s.page.evaluate(
      () =>
        new Promise<Record<string, unknown>>((done) => {
          const out: Record<string, unknown> = {};
          const nav = performance.getEntriesByType('navigation')[0] as
            | PerformanceNavigationTiming
            | undefined;
          if (nav) {
            out.ttfbMs = Math.round(nav.responseStart);
            out.domContentLoadedMs = Math.round(nav.domContentLoadedEventEnd);
            out.loadMs = Math.round(nav.loadEventEnd);
          }
          const fcp = performance.getEntriesByName('first-contentful-paint')[0];
          if (fcp) out.fcpMs = Math.round(fcp.startTime);
          let cls = 0;
          let lcp = 0;
          let inp = 0;
          let longTasks = 0;
          const read = (type: string, fn: (e: PerformanceEntry) => void) => {
            try {
              new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({
                type,
                buffered: true,
              } as PerformanceObserverInit);
            } catch {}
          };
          read('largest-contentful-paint', (e) => (lcp = Math.max(lcp, e.startTime)));
          read('layout-shift', (e) => {
            const x = e as PerformanceEntry & { value: number; hadRecentInput: boolean };
            if (!x.hadRecentInput) cls += x.value;
          });
          read('event', (e) => (inp = Math.max(inp, e.duration)));
          read('longtask', () => longTasks++);
          setTimeout(() => {
            if (lcp) out.lcpMs = Math.round(lcp);
            out.cls = Math.round(cls * 1000) / 1000;
            if (inp) out.inpMs = Math.round(inp);
            out.longTasks = longTasks;
            out.domNodes = document.getElementsByTagName('*').length;
            done(out);
          }, 50);
        }),
    );
    const client = await sessionCdp(s);
    let chrome: Record<string, number> = {};
    try {
      await client.send('Performance.enable');
      const m = (await client.send('Performance.getMetrics')) as {
        metrics: { name: string; value: number }[];
      };
      const want = [
        'JSHeapUsedSize',
        'Nodes',
        'JSEventListeners',
        'LayoutCount',
        'RecalcStyleCount',
        'ScriptDuration',
        'TaskDuration',
      ];
      chrome = Object.fromEntries(
        m.metrics
          .filter((x) => want.includes(x.name))
          .map((x) => [
            x.name,
            /Duration/.test(x.name)
              ? Math.round(x.value * 1000)
              : x.name === 'JSHeapUsedSize'
                ? Math.round(x.value / 1024)
                : x.value,
          ]),
      );
    } catch {
      // Not Chromium.
    }
    return {
      url: s.page.url(),
      ...web,
      ...(Object.keys(chrome).length
        ? {
            jsHeapKb: chrome.JSHeapUsedSize,
            listeners: chrome.JSEventListeners,
            layouts: chrome.LayoutCount,
            styleRecalcs: chrome.RecalcStyleCount,
            scriptMs: chrome.ScriptDuration,
            taskMs: chrome.TaskDuration,
          }
        : {}),
    };
  },
});

const audit = defineOp({
  name: 'audit',
  group: 'audit',
  summary:
    "A Lighthouse audit of the session's page: scores, the main metrics, what to fix first (with the flagged node's selector), and the full report. file: and about:blank use snapshot mode. Takes 10 to 30 s; Workbench and agents only, never part of a saved test",
  tags: CONTROL_READ,
  host: 'session',
  params: {
    categories: {
      type: 'strings',
      desc: 'only these: performance, accessibility, best-practices, seo (default: all). agentic-browsing is opt-in',
    },
    url: { type: 'string', desc: "a page to audit instead of the session's" },
    mode: {
      type: 'string',
      enum: ['navigation', 'snapshot', 'timespan'],
      desc: 'navigation loads the page; snapshot reads it as it is (the default for file: and about:blank); timespan records a short stretch',
    },
    live: {
      type: 'boolean',
      desc: 'audit the session page through its debugging port (session start --debug-port)',
    },
    ms: { type: 'number', desc: 'timespan length in ms (default 1000)' },
    nodes: { type: 'number', desc: 'flagged nodes kept per failing audit (default 5)' },
    ...sessionParam,
  },
  async run(
    i: {
      categories?: string[];
      url?: string;
      mode?: string;
      live?: boolean;
      ms?: number;
      nodes?: number;
      session?: string;
    },
    ctx,
  ) {
    const s = sessionsOf(ctx).get(i.session);
    if (!s.page || !s.context) throw new PbError('E_UNSUPPORTED', 'audits work on browser sessions');
    const url = i.url ?? s.page.url();
    if (i.live && !s.debugPort)
      throw new PbError('E_STATE', 'this session has no debugging port, so the live page cannot be audited', {
        possibleCause:
          'the session may have been started without one (session start --debug-port opens a loopback port)',
      });
    const cookies = await s.context.cookies(url).catch(() => []);
    ctx.progress?.({ progress: 1, message: 'audit' });
    return raceSignal(
      auditPage(url, {
        categories: i.categories,
        cookies,
        cwd: ctx.cwd,
        mode: i.mode,
        ms: i.ms,
        nodes: i.nodes,
        livePort: i.live ? s.debugPort : undefined,
        signal: ctx.signal,
      }),
      ctx.signal,
    );
  },
});

const auditReport = defineOp({
  name: 'audit.report',
  group: 'audit',
  summary: 'The full Lighthouse report of an audit, as HTML (the report path that audit returned)',
  tags: CONTROL_READ,
  params: { file: { type: 'string', required: true, pos: 0 } },
  run(i: { file: string }, ctx) {
    const dir = resolve(ctx.cwd, '.playblocks', 'audits');
    const p = resolve(ctx.cwd, i.file);
    if (!p.startsWith(dir) || !existsSync(p)) throw new PbError('E_NOT_FOUND', 'no such audit report');
    return { html: readFileSync(p, 'utf8') };
  },
});

const network = defineOp({
  name: 'network',
  group: 'events',
  summary: 'Recent network requests of the session',
  tags: { ...CONTROL_READ, level: 'outside' },
  host: 'session',
  params: { ...sessionParam },
  run: (i: { session?: string }, ctx) => [...sessionsOf(ctx).get(i.session).network].reverse(),
});

const logs = defineOp({
  name: 'logs',
  group: 'records',
  summary: 'Console messages and page errors of the session',
  tags: { ...CONTROL_READ, level: 'outside' },
  host: 'session',
  params: { ...sessionParam },
  run: (i: { session?: string }, ctx) => [...sessionsOf(ctx).get(i.session).logs].reverse(),
});

/** The session's watch, or an error that says why there is none. */
function watchOf(ctx: Parameters<typeof sessionsOf>[0], id?: string) {
  const s = sessionsOf(ctx).get(id);
  if (!s.watch)
    throw new PbError('E_UNSUPPORTED', `session ${s.id} has no event stream`, {
      possibleCause: 'the session may be a desktop session, which has no browser event stream',
    });
  return s.watch;
}

const watch = defineOp({
  name: 'watch',
  group: 'events',
  summary:
    "The session's event stream: console, errors (with stacks), network (joined by id), WebSockets, dialogs, downloads, navigation, the person's own input and DOM changes. --since is the cursor; --wait returns as soon as a matching row arrives",
  tags: { ...CONTROL_READ, level: 'isolated' },
  host: 'session',
  params: {
    ...sessionParam,
    since: { type: 'number', desc: 'rows after this seq (the cursor from next)' },
    kinds: { type: 'strings', desc: 'console,error,net,ws,dialog,download,nav,popup,input,dom,log,cdp,step' },
    match: { type: 'string', desc: 'text anywhere in the row, or re:<regex>' },
    level: { type: 'string', desc: 'lowest level: debug, info, warn, error' },
    limit: { type: 'number', desc: 'the newest N matching rows' },
    fields: { type: 'strings', desc: 'keep only these keys of each row' },
    human: { type: 'boolean', desc: "only the person's own input" },
    agent: { type: 'boolean', desc: 'keep your own input rows (by: agent); left out by default' },
    wait: { type: 'number', desc: 'wait up to this many ms for a matching row' },
    view: { type: 'string', desc: 'a standing view: only rows that name its element' },
    iso: {
      type: 'boolean',
      desc: "keep each row's ISO time (default: dt, ms after the reply's first row, and t0 once)",
    },
  },
  async run(
    i: {
      iso?: boolean;
      session?: string;
      since?: number;
      kinds?: string[];
      match?: string;
      level?: string;
      limit?: number;
      fields?: string[];
      human?: boolean;
      agent?: boolean;
      wait?: number;
      view?: string;
    },
    ctx,
  ) {
    const w = watchOf(ctx, i.session);
    const q = {
      since: i.since,
      kinds: i.kinds,
      match: i.match,
      level: i.level,
      limit: i.limit,
      fields: i.fields,
      human: i.human,
      agent: i.agent,
    };
    if (i.wait) ctx.progress?.({ progress: 1, message: 'watch' });
    const r = i.wait ? await raceSignal(w.wait(q, i.wait), ctx.signal) : w.read(q);
    const rows = i.view
      ? r.rows.filter((row) => matchesView(viewSentence(sessionsOf(ctx).get(i.session), i.view!), row))
      : r.rows;
    if (i.iso || !rows.length) return { rows, next: r.next };
    // Compact times: one ISO time for the first row, then ms after it.
    const t0 = Date.parse(String(rows[0].at));
    if (Number.isNaN(t0)) return { rows, next: r.next };
    const compact = rows.map(({ at, ...rest }) => ({ dt: Date.parse(String(at)) - t0, ...rest }));
    return { t0: rows[0].at, rows: compact, next: r.next };
  },
});

const diagnoseOp = defineOp({
  name: 'diagnose',
  group: 'records',
  summary:
    'A short summary of what went wrong in the session, for an agent: page errors with their first frame, failed and 4xx/5xx requests, console errors and warnings, the last input',
  tags: CONTROL_READ,
  host: 'session',
  params: { ...sessionParam, since: { type: 'number', desc: 'only rows after this seq' } },
  run: (i: { session?: string; since?: number }, ctx) => {
    const w = watchOf(ctx, i.session);
    return { text: diagnose(w.rows.filter((r) => r.seq > (i.since ?? 0))) };
  },
});

const screenCapture = defineOp({
  name: 'capture.screen',
  group: 'pictures',
  summary: "Save the session's page as a screen block's picture (screens/<name>/screen.png)",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  host: 'session',
  params: { ...sessionParam, name: { type: 'string', required: true, pos: 0 } },
  async run(i: { session?: string; name: string }, ctx) {
    const s = sessionsOf(ctx).get(i.session);
    if (!s.page) throw new PbError('E_UNSUPPORTED', 'a screen picture needs a browser session');
    return { file: await captureScreen(s.page, i.name, ctx.cwd) };
  },
});

export const ops: OpDef[] = [
  resize,
  device,
  variantsOp,
  screenCapture,
  sessionStart,
  sessionStop,
  sessionProfile,
  sessionList,
  open,
  snap,
  snapDiff,
  find,
  findExplain,
  reveal,
  evidenceAgent,
  act,
  wait,
  screenshot,
  screenshotDiff,
  evalOp,
  cdp,
  cdpSubscribe,
  cdpUnsubscribe,
  cdpDescribe,
  cdpMethods,
  cdpSessions,
  vitals,
  audit,
  auditReport,
  network,
  logs,
  watch,
  diagnoseOp,
  viewSet,
  viewList,
  attentionRules,
  viewDrop,
  stateDigest,
  stateDiff,
  stateClear,
];
