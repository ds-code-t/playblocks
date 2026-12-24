// Layered logs. One timeline per test attempt: every source writes entries into the same stream,
// with short keys, a parent (the block, step or phrase it happened in), the step's index, a
// template id for its message and folded repeats. Pure functions: the reporter writes the files.
import type { RequestLink } from './links.ts';
import { createHash } from 'node:crypto';
import type { Cost, TestCost } from '../own/index.ts';
import { toldShort } from '../registry/index.ts';
import { AT_FAILURE, entityText } from './moments.ts';
import { FRAMEWORK, saidBy } from './saidby.ts';

/** One log entry (one line of log.jsonl). Defaults are left out. */
export interface Entry {
  /** Counted from 1 per attempt, never reused. */
  id: number;
  /** ms since the attempt started. */
  t: number;
  /** test, step, phrase, save, call, log, error, shot, frame, signal, trigger, hook, note, net, console, pageerror, ... */
  k: string;
  /** The entry it happened in. */
  p?: number;
  /** The step's index in the test (1-based). */
  st?: number;
  /** Where it came from when not PlayBlocks' own: console, pageerror, net, ws, dom, perf, lh, trace, server. */
  src?: string;
  /** info is left out. */
  lvl?: string;
  /** Only when false. */
  ok?: false;
  /** On entries that end. */
  ms?: number;
  /** One line, clipped at 160 characters. */
  msg: string;
  /** The entry's own detail (values over 2,000 characters go to a blob). */
  d?: unknown;
  /** Pointers to other things (img:, blob:, fz:, w...). */
  ref?: string[];
  /** The template id, when the message matched one. */
  tpl?: string;
  /** A folded run of the same template under the same parent: how many, and the last id. */
  n?: number;
  last?: number;
  /** A failure signature on error entries. */
  sig?: string;
  /** The stable step key (file:line:hash) on a step's own entry. */
  key?: string;
}

const clip = (s: string, n = 160) => toldShort(s.replace(/[​﻿]/g, '').replace(/\s+/g, ' ').trim(), n);

/**
 * A message's template: what stays when the parts that vary are masked (quoted values, numbers,
 * ids, addresses, times). Drain-style, with PlayBlocks' own masks; no learning needed.
 */
export const templateOf = (msg: string): string => shapeOf(clip(msg, 400));

/** A text with what varies in it left out. */
export function shapeOf(text: string): string {
  return text
    .replace(/https?:\/\/[^\s"'<>]+/g, '<url>')
    .replace(/\b\d{4}-\d\d-\d\dT[\d:.]+Z?\b/g, '<time>')
    .replace(/"[^"]*"|'[^']*'/g, '"*"')
    .replace(/\b[0-9a-f]{8,}\b/gi, '<id>')
    .replace(/\b\d+(?:\.\d+)?\b/g, '<n>');
}

/**
 * Templates within a launch: the regex mask above, then a message joins a template of the same
 * length whose words match at least half of its own, one word of its own among them (the differing
 * words become <*>, and a template of those alone would take every message of its length); otherwise
 * it starts a new one. Measured, a linear scan at similarity 0.5 does as well as a Drain-shaped tree,
 * and 0.6 makes false new templates. Ids: `T1`, `T2`, ... in the order first seen.
 */
export class Templates {
  readonly list: { id: string; tokens: string[] }[] = [];
  readonly counts = new Map<string, number>();
  readonly similarity: number;
  constructor(similarity = 0.5) {
    this.similarity = similarity;
  }
  idOf(msg: string): string {
    const tokens = templateOf(msg).split(' ');
    let hit: { id: string; tokens: string[] } | undefined;
    let best = -1;
    for (const t of this.list) {
      if (t.tokens.length !== tokens.length) continue;
      let same = 0;
      let own = 0;
      for (let i = 0; i < tokens.length; i++) {
        if (t.tokens[i] === tokens[i]) own++;
        else if (t.tokens[i] !== '<*>') continue;
        same++;
      }
      const sim = same / tokens.length;
      if (own && sim >= this.similarity && sim > best) {
        best = sim;
        hit = t;
      }
    }
    if (hit) {
      for (let i = 0; i < tokens.length; i++) if (hit.tokens[i] !== tokens[i]) hit.tokens[i] = '<*>';
    } else {
      hit = { id: `T${this.list.length + 1}`, tokens };
      this.list.push(hit);
    }
    this.counts.set(hit.id, (this.counts.get(hit.id) ?? 0) + 1);
    return hit.id;
  }
  /** Pattern to id, as the templates stand now. */
  get ids(): Map<string, string> {
    return new Map(this.list.map((t) => [t.tokens.join(' '), t.id]));
  }
  patternOf(id: string): string | undefined {
    return this.list.find((t) => t.id === id)?.tokens.join(' ');
  }
}

/** Whose a frame of a tool's is. */
const toolOf = (frame: string): string =>
  /playwright/.test(frame)
    ? 'playwright'
    : /node:|\(node:/.test(frame)
      ? 'node'
      : /playblocks/.test(frame)
        ? 'playblocks'
        : 'deps';

/**
 * Fold a stack: the first frame in the project's own code, then how many tool frames follow, then
 * the throw site when it differs (a step fails where the test calls it, so PlayBlocks' own frames in front
 * of that are only counted). Sentry's in-app rule, applied to tests.
 */
function foldStack(stack: string): { head: string; folded: string; inApp?: string } {
  const lines = stack.split('\n');
  const head = clip(lines[0] ?? '', 200);
  const frames = lines.filter((l) => /^\s+at /.test(l)).map((l) => l.trim());
  const inApp = frames.find((f) => !FRAMEWORK.test(f));
  const tools = frames.filter((f) => FRAMEWORK.test(f)).map(toolOf);
  const parts = [head, ...(inApp ? [`  ${inApp}`] : [])];
  if (tools.length) parts.push(`  … ${tools.length} frames (${[...new Set(tools)].join(', ')})`);
  if (frames[0] && frames[0] !== inApp && tools[0] !== 'playblocks')
    parts.push(`  thrown at ${frames[0].replace(/^at /, '')}`);
  return { head, folded: parts.join('\n'), ...(inApp ? { inApp } : {}) };
}

/**
 * A failure's signature: the error's template, plus the first frame in the
 * project's code (file and function, no line numbers), plus the step's phrase template.
 */
function signatureOf(message: string, stack = '', phrase = ''): string {
  const first = (message.split('\n')[0] ?? '').replace(/^(\w*Error):\s*/, '$1: ');
  const site =
    foldStack(stack)
      .inApp?.replace(/:\d+:\d+\)?$/, '')
      .replace(/^at /, '') ?? '';
  const basis = [templateOf(first), site, templateOf(phrase)].join('|');
  return createHash('sha1').update(basis).digest('hex').slice(0, 8);
}

/** Kinds whose entries each say something of their own, however alike their messages are. */
const OWN = new Set(['step', 'phrase', 'pw', 'input', 'delta', 'save', 'entity', 'setting']);

/** Group consecutive entries with the same template under the same parent into one (n, last). */
function fold(entries: Entry[]): Entry[] {
  const out: Entry[] = [];
  for (const e of entries) {
    const prev = out.at(-1);
    if (
      prev?.tpl &&
      prev.tpl === e.tpl &&
      prev.p === e.p &&
      prev.k === e.k &&
      !OWN.has(e.k) &&
      // A request linked to its element or its cause is its own.
      !(e.d as { el?: string; cause?: string } | undefined)?.el &&
      !(e.d as { cause?: string } | undefined)?.cause
    ) {
      prev.n = (prev.n ?? 1) + 1;
      prev.last = e.id;
      continue;
    }
    out.push({ ...e });
  }
  return out;
}

/** A phrase's own cost as its event holds it: with its number in the test. */
type PhraseCost = Cost & { n: number };

export interface LoggedStep {
  title: string;
  start: number;
  ms: number;
  ok: boolean;
  err?: string;
  /** Its error's stack, which says where in the test's code it was made. */
  stack?: string;
  id?: string;
  /** The number of the step around it. */
  in?: number;
}

interface BuildInput {
  title: string;
  status: string;
  startedAt: number;
  ms: number;
  /** In the order they began: a step's number is its place here, from 1. */
  steps: LoggedStep[];
  /** What each step did names it by its number (`st`), and so does a watch row; what no step did has none. */
  events: Record<string, unknown>[];
  errors: { msg: string; scope?: string; step?: string; stack?: string }[];
  /** The browser's watch stream rows, when kept (failed tests). */
  watch?: Record<string, unknown>[];
  /** A request's element by its address, in the frame of that moment (`requestLinker`). */
  linkOf?: (url: string, at: number) => RequestLink | undefined;
}

/**
 * Build one attempt's entries from what the worker recorded: the test, its steps (blocks and
 * flows are steps too), and inside them phrases, saves, calls, logs, shots, errors and the
 * browser's own events (with src), in time order.
 */
export function buildEntries(b: BuildInput, tpl: Templates): { entries: Entry[]; deep: Entry[] } {
  let id = 0;
  const t0 = b.startedAt;
  const entries: Entry[] = [];
  const deep: Entry[] = [];
  // PlayBlocks' own cost: the test's, outside its phrases, and what a phrase caused after its own
  // entry was written.
  const cost = b.events.find((e) => e.type === 'own') as TestCost | undefined;
  const late = cost?.late ?? [];
  const ownOf = (own: PhraseCost): Cost => {
    const { n, ...said } = late.find((l) => l.n === own.n) ?? own;
    return said;
  };
  const test: Entry = {
    id: ++id,
    t: 0,
    k: 'test',
    msg: clip(b.title),
    ms: b.ms,
    ...(b.status !== 'passed' ? { ok: false as const } : {}),
    ...(cost
      ? {
          d: {
            own: cost.test,
            all: cost.all,
            ...(cost.heap ? { heap: cost.heap } : {}),
            ...(cost.before ? { before: cost.before } : {}),
          },
        }
      : {}),
  };
  entries.push(test);
  // Steps: the number counts top-level and nested alike.
  const steps: Entry[] = [];
  const stepAt = (st: unknown): Entry | undefined => (typeof st === 'number' ? steps[st - 1] : undefined);
  for (const s of b.steps)
    steps.push({
      id: ++id,
      t: Math.max(0, s.start - t0),
      k: 'step',
      p: (stepAt(s.in) ?? test).id,
      st: steps.length + 1,
      msg: clip(s.title),
      ms: s.ms,
      ...(s.ok ? {} : { ok: false as const, d: { err: s.err } }),
      ...(s.id ? { key: s.id } : {}),
    });
  entries.push(...steps);
  // The step that had stopped the test by a time: the last to start, when it failed, else the one the
  // test's time ended in, the innermost that still ran. What is kept once the body has ended is of it;
  // where a hook's step ran after it, it is of no step.
  const failed = steps.filter((e) => e.ok === false);
  const stoppedBy = (t: number): Entry | undefined => {
    const last = steps.findLast((e) => e.t <= t);
    if (last?.ok === false) return last;
    // One the time ended in ran until the test did, however long after that its hooks ran.
    return failed.findLast((e) => e.t <= t && e.t + (e.ms ?? 0) >= Math.min(t, b.ms));
  };
  // What is kept of a failure as it happens is of the innermost step that failed, within the one it says.
  const failedIn = (step: Entry | undefined, t: number): Entry | undefined => {
    const inner = stoppedBy(t);
    const byId = new Map(steps.map((s) => [s.id, s]));
    for (let e = inner; e; e = byId.get(e.p ?? 0)) if (e === step) return inner;
    return step ?? inner;
  };
  const rows: Entry[] = [];
  for (const ev of b.events) {
    const at = typeof ev.at === 'number' ? ev.at : t0;
    const said = stepAt(ev.st);
    const failure = ev.type === 'nowhere' || AT_FAILURE.test(String(ev.name ?? ''));
    const parent = (failure ? failedIn(said, at - t0) : said) ?? test;
    const base = { t: Math.max(0, at - t0), p: parent.id, ...(parent.st ? { st: parent.st } : {}) };
    const type = String(ev.type);
    if (type === 'deep') {
      deep.push({
        id: 0,
        ...base,
        k: String(ev.kind ?? 'deep'),
        msg: clip(String(ev.msg ?? '')),
        ...(ev.d !== undefined ? { d: ev.d } : {}),
      });
      continue;
    }
    if (
      type === 'plan' ||
      type === 'secrets' ||
      type === 'watched' ||
      type === 'network' ||
      type === 'signals-settings' ||
      type === 'style' ||
      type === 'own'
    )
      continue;
    let e: Omit<Entry, 'id'> | undefined;
    switch (type) {
      case 'phrase':
        e = {
          ...base,
          k: 'phrase',
          msg: clip(String(ev.phrase ?? '')),
          ...(typeof ev.ms === 'number' ? { ms: ev.ms } : {}),
          ...(ev.status === 'failed' ? { ok: false as const } : {}),
          // The level the phrase ran at and the level it needed (level.steps), and what
          // PlayBlocks' own work in it came to.
          // The tab it ran in, or the app.
          // The signals that were switched off for it.
          ...(ev.level || ev.counters || ev.own || ev.tab || ev.off
            ? {
                d: {
                  ...(ev.tab ? { tab: String(ev.tab) } : {}),
                  ...(ev.level ? { level: ev.level, needs: ev.needs } : {}),
                  ...(ev.counters ? { counters: ev.counters } : {}),
                  ...(ev.own ? { own: ownOf(ev.own as PhraseCost) } : {}),
                  ...(ev.off ? { off: ev.off } : {}),
                },
              }
            : {}),
        };
        break;
      case 'save':
        e = {
          ...base,
          k: 'save',
          msg: clip(`save ${String(ev.key)} to ${String(ev.to ?? 'step')}`),
          // What it was read or found as, and how it came.
          d: { value: ev.value, ...(ev.as ? { type: ev.as, original: ev.original } : {}) },
        };
        break;
      case 'log':
        e = {
          ...base,
          k: 'log',
          msg: clip(String(ev.msg ?? '')),
          ...(ev.level && ev.level !== 'info' ? { lvl: String(ev.level) } : {}),
        };
        break;
      case 'setting':
        // A block's own settings as it starts, or one a line changed: what each was and is.
        e = {
          ...base,
          k: 'setting',
          msg: clip(String(ev.msg ?? '')),
          d: { keys: ev.keys, ...(ev.line ? { line: true } : {}) },
        };
        break;
      case 'error':
        e = {
          ...base,
          k: 'error',
          lvl: 'error',
          msg: clip(String(ev.msg ?? '')),
          sig: signatureOf(String(ev.msg ?? '')),
        };
        break;
      case 'call':
        e = {
          ...base,
          k: 'call',
          msg: clip(`${String(ev.name ?? ev.protocol ?? 'call')} ${ev.status ?? ''}`),
          ...(typeof ev.ms === 'number' ? { ms: ev.ms } : {}),
          d: { status: ev.status, effect: ev.effect },
        };
        break;
      case 'shot':
        e = {
          ...base,
          k: 'shot',
          msg: clip(String(ev.name ?? 'screenshot')),
          ref: [`img:${String(ev.img)}`],
          ...(ev.same || ev.file || ev.masked || ev.bytes || ev.tab || ev.density
            ? {
                d: {
                  ...(ev.tab ? { tab: String(ev.tab) } : {}),
                  ...(ev.bytes ? { bytes: ev.bytes } : {}),
                  ...(ev.same ? { same: true } : {}),
                  ...(ev.masked ? { masked: true } : {}),
                  // More than one of its pixels to one of the page's.
                  ...(ev.density ? { density: ev.density } : {}),
                  // Score only: the picture is scored, then dropped, never kept.
                  ...(ev.file ? { file: String(ev.file), keep: false } : {}),
                },
              }
            : {}),
        };
        break;
      case 'frame':
        // The page before a step, kept as a frame of the run record (frames/<id>.json.gz).
        e = {
          ...base,
          k: 'frame',
          msg: clip(String(ev.name ?? 'page')),
          ref: [`frame:${String(ev.frame)}`],
          d: {
            ...(ev.sentence ? { sentence: String(ev.sentence) } : {}),
            ...(ev.target ? { target: String(ev.target) } : {}),
            ...(ev.acted ? { acted: String(ev.acted) } : {}),
            ...(ev.check ? { check: String(ev.check) } : {}),
            ...(ev.url ? { url: String(ev.url) } : {}),
            ...(ev.tab ? { tab: String(ev.tab) } : {}),
            ...(ev.aside ? { aside: String(ev.aside) } : {}),
            ...(ev.bytes ? { bytes: ev.bytes } : {}),
          },
        };
        break;
      case 'nowhere':
        // Its step was on no page as it failed, and why.
        e = { ...base, k: 'nowhere', msg: clip(String(ev.why)) };
        break;
      case 'entity':
        e = {
          ...base,
          k: 'entity',
          msg: clip(entityText({ kind: String(ev.kind), id: String(ev.id), use: ev.use as string })),
          d: { kind: ev.kind, id: ev.id, use: ev.use ?? 'mention' },
        };
        break;
      case 'input':
        // A desktop input PlayBlocks sent; a page's come from the watch stream.
        e = {
          ...base,
          ...(typeof ev.t === 'number' ? { t: Math.max(0, ev.t - t0) } : {}),
          k: 'input',
          msg: clip(
            `${String(ev.sub)}${ev.key ? ` ${ev.key}` : ''}${typeof ev.x === 'number' ? ` at ${ev.x},${ev.y}` : ''}${ev.chars ? ` (${ev.chars} characters)` : ''}`,
          ),
          d: {
            sub: ev.sub,
            desktop: true,
            ...(typeof ev.x === 'number' ? { x: ev.x, y: ev.y } : {}),
            ...(ev.key ? { key: ev.key } : {}),
          },
        };
        break;
      case 'pw':
        // Every Playwright call, plain code included, with its source line; its
        // waiting log when the project kept a trace.
        e = {
          ...base,
          k: 'pw',
          msg: clip(`${String(ev.title)}${ev.loc ? ` (${ev.loc})` : ''}`),
          ...(typeof ev.ms === 'number' ? { ms: ev.ms } : {}),
          ...(ev.err ? { ok: false as const, lvl: 'error' } : {}),
          ...(ev.err || ev.waited
            ? { d: { ...(ev.err ? { err: ev.err } : {}), ...(ev.waited ? { waited: ev.waited } : {}) } }
            : {}),
        };
        break;
      case 'delta': {
        // What changed on the page between two captures: elements that appeared,
        // changed or went away, from the page's change log.
        const ch = (Array.isArray(ev.changes) ? ev.changes : []) as { kind: string; t: number }[];
        const n = (k: string) => ch.filter((c) => c.kind === k).length;
        e = {
          ...base,
          ...(ch[0]?.t ? { t: Math.max(0, ch[0].t - t0) } : {}),
          k: 'delta',
          msg: clip(`${n('appear')} appeared, ${n('change')} changed, ${n('hide')} went away`),
          d: {
            ...(ev.tab ? { tab: String(ev.tab) } : {}),
            changes: ch.slice(0, 60).map((c) => ({ ...c, t: Math.max(0, c.t - t0) })),
            ...(ch.length > 60 ? { more: ch.length - 60 } : {}),
          },
        };
        break;
      }
      case 'state': {
        // The state digest at the test's start and end (principle 15): names only, no values.
        const items =
          (ev.phase === 'start'
            ? (ev.items as string[])
            : [
                ...((ev.added as string[]) ?? []).map((x) => `+${x}`),
                ...((ev.removed as string[]) ?? []).map((x) => `-${x}`),
                ...((ev.changed as string[]) ?? []).map((x) => `~${x}`),
              ]) ?? [];
        e = {
          ...base,
          k: 'state',
          msg: clip(
            ev.phase === 'start'
              ? ev.clean
                ? 'state at start: clean'
                : `state at start: not clean (${items.length}): ${items.slice(0, 5).join(', ')}`
              : items.length
                ? `state at end (${items.length}): ${items.slice(0, 5).join(', ')}`
                : 'state at end: unchanged',
          ),
          ...(ev.phase === 'start' && !ev.clean ? { lvl: 'warn' } : {}),
          d: { phase: ev.phase, items },
        };
        break;
      }
      case 'hook':
      case 'trigger':
        e = { ...base, k: type, msg: clip(String(ev.name ?? ev.msg ?? type)) };
        break;
      default:
        e = { ...base, k: 'note', msg: clip(String(ev.msg ?? ev.phrase ?? ev.title ?? type)), d: { type } };
    }
    rows.push({ id: 0, ...e });
  }
  for (const w of b.watch ?? []) {
    // One clock: a row's own time in the page, else when the watch got it.
    const at =
      typeof w.t === 'number'
        ? (w.t as number)
        : typeof w.at === 'number'
          ? w.at
          : typeof w.at === 'string' && !Number.isNaN(Date.parse(w.at))
            ? Date.parse(w.at)
            : t0;
    const kind = String(w.kind ?? w.type ?? 'event');
    // The steps are entries of their own.
    if (kind === 'step') continue;
    // The input track: the pointer's path, presses, the wheel, clicks and keys, with their times.
    if (kind === 'input') {
      const parent = stepAt(w.st) ?? test;
      const pts = Array.isArray(w.pts) ? (w.pts as [number, number, number][]) : undefined;
      const sub = String(w.sub ?? 'input');
      rows.push({
        id: 0,
        t: Math.max(0, (pts?.[0]?.[0] ?? at) - t0),
        k: 'input',
        p: parent.id,
        ...(parent.st ? { st: parent.st } : {}),
        msg: clip(
          sub === 'path'
            ? `pointer moved (${pts?.length ?? 0} points)`
            : `${sub}${w.key ? ` ${w.key}` : ''}${w.target ? ` ${w.target}` : ''}${typeof w.x === 'number' ? ` at ${w.x},${w.y}` : ''}${w.chars ? ` (${w.chars} characters)` : ''}`,
        ),
        d: {
          sub,
          ...(pts ? { pts: pts.map(([pt, x, y]) => [Math.max(0, pt - t0), x, y]) } : {}),
          ...(typeof w.x === 'number' ? { x: w.x, y: w.y } : {}),
          ...(w.button !== undefined ? { button: w.button } : {}),
          ...(w.dx !== undefined ? { dx: w.dx, dy: w.dy } : {}),
          ...(w.key ? { key: w.key } : {}),
        },
      });
      continue;
    }
    const src = /console/.test(kind)
      ? 'console'
      : /pageerror|error/.test(kind)
        ? 'pageerror'
        : /request|response|net/.test(kind)
          ? 'net'
          : /ws|socket/.test(kind)
            ? 'ws'
            : 'dom';
    const parent = stepAt(w.st) ?? test;
    // A request's links: the element that named its address, at every density; who started it
    // (its async stack: the step's input, or the background), at the density dense.
    const link = src === 'net' && w.sub === 'request' && w.url ? b.linkOf?.(String(w.url), at) : undefined;
    const why = src === 'net' && Array.isArray(w.stack) ? { cause: w.cause, stack: w.stack } : undefined;
    const msg = [
      w.sub === 'appeared' ? 'appeared:' : undefined,
      w.role,
      w.target,
      w.method,
      w.status,
      w.url,
      w.text,
      w.msg,
      w.message,
    ]
      .filter((x) => x !== undefined && x !== '')
      .join(' ');
    rows.push({
      id: 0,
      t: Math.max(0, at - t0),
      k: src,
      src,
      p: parent.id,
      ...(parent.st ? { st: parent.st } : {}),
      msg: clip(msg || kind),
      ...(typeof w.status === 'number' && w.status >= 400 ? { lvl: w.status >= 500 ? 'error' : 'warn' } : {}),
      ...(src === 'pageerror' || w.level === 'error' ? { lvl: 'error' } : {}),
      ...(typeof w.seq === 'number' ? { ref: [`w${w.seq}`] } : {}),
      ...(link || why ? { d: { ...(link ?? {}), ...(why ?? {}) } } : {}),
      ...(kind === 'nav' && w.url ? { d: { url: w.url } } : {}),
    });
  }
  rows.sort((a, b) => a.t - b.t);
  for (const r of rows) entries.push({ ...r, id: ++id });
  // The test's own failures, last, each of the step that says it, with their signature and folded stack.
  // A step that failed by one inside it says the same: the failure is the inner one's.
  const said = (e: Entry) => (e.d as { err?: string }).err;
  const own = failed.filter((e) => !failed.some((x) => x.p === e.id && said(x) === said(e)));
  // What was left to run (in the background, for the test's end) is told in front of the step's own words.
  const ends = (msg: string, e: Entry) => {
    const words = said(e)?.replace(/^\w*Error: /, '');
    return !!words && msg.endsWith(`: ${words}`);
  };
  const stackOf = new Map(steps.map((e, i) => [e, b.steps[i].stack]));
  const sayer = saidBy(
    b.errors,
    own,
    (err, left) => {
      const exact = left.filter((e) => said(e) === err.msg);
      return exact.length ? exact : left.filter((e) => ends(err.msg, e));
    },
    (e) => stackOf.get(e),
  );
  for (const err of b.errors) {
    const at = sayer.get(err) ?? stoppedBy(b.ms) ?? test;
    if (err === b.errors[0] && at.st) test.d = { ...(test.d as object), failed: at.st };
    const { folded } = foldStack(err.stack ?? err.msg);
    const phrase = [...entries].reverse().find((e) => e.k === 'phrase' && e.ok === false)?.msg ?? '';
    entries.push({
      id: ++id,
      t: b.ms,
      k: 'error',
      lvl: 'error',
      p: at.id,
      ...(at.st ? { st: at.st } : {}),
      msg: clip(err.msg),
      sig: signatureOf(err.msg, err.stack, phrase),
      ...(folded !== clip(err.msg, 200) ? { d: { stack: folded } } : {}),
    });
  }
  for (const e of entries) if (e.k !== 'test' && e.k !== 'step') e.tpl = tpl.idOf(e.msg);
  let deepId = 0;
  for (const d of deep) d.id = ++deepId;
  return { entries: fold(entries), deep };
}

/** One entry as a short line (replies, the text form of summaries). */
export function entryLine(e: Entry, run?: string): string {
  const ptr = `${run ? `${run}/` : ''}e${e.id}${e.n ? `..e${e.last} ×${e.n}` : ''}`;
  const where = e.st ? ` st${e.st}` : '';
  const flags = `${e.ok === false ? ' FAIL' : ''}${e.lvl && e.lvl !== 'info' ? ` ${e.lvl}` : ''}`;
  return `${ptr}${where} ${e.k}${e.src && e.src !== e.k ? `/${e.src}` : ''}${flags}: ${e.msg}${e.tpl ? ` (${e.tpl})` : ''}`;
}

/** What a running test recorded, and its pages' watch rows, as the entries its log will have, in the same words. */
export function liveEntries(events: Record<string, unknown>[], watch: object[]): Entry[] {
  const run = { title: '', status: 'passed', startedAt: 0, ms: 0, steps: [], errors: [] };
  const rows = watch as Record<string, unknown>[];
  // The first is the test's own.
  return buildEntries({ ...run, events, watch: rows }, new Templates()).entries.slice(1);
}
