// The moments of a run, worked out from its log (`log.jsonl`) whenever something asks: its steps, its
// pictures, the pages it kept, what changed and what was typed or clicked, and where the pointer went,
// all on the log's one clock. Nothing of it is stored: the log is the record, and this is a view.
//
// `momentAt` says what was in force at a time: always the latest item at or before it, never a later
// one. The record tools, the clips and the flip book read it, the last in the browser too, so this file
// uses nothing of Node and imports types alone (`src/views/lib.ts` serves it).
import type { Entry } from './entries.ts';
import type { Hit } from './signals.ts';

/**
 * The pictures on a run's timeline, by their names: one after a page interaction, one of something
 * that appeared, and the one at a failure. Any other (a captioned one, a part of the screen) is an
 * extra.
 */
const TIMELINE_PICTURE = /^(after|appeared|failed): /;

/** Every picture the log names (`img:<id>`): these, and one a line asked for. */
export const LOGGED_PICTURE = /^(after|appeared|failed|screenshot): /;

/** A file of the runner's own picture of a page as a test ended (`use: { screenshot }`). */
export const RUNNERS_PICTURE = /(?:^|[\\/])test-(?:failed|finished)-\d+\.png$/;

/**
 * The page and the picture kept where a test failed: taken once its body has ended, so they are of the
 * step that stopped it, where no other ran after that one.
 */
export const AT_FAILURE = /(^|: )(the page|a page the step was not on,) at the failure$/;

/** Those a step's change is scored by: each against the one before it in its tab or app. */
export const STEP_PICTURE = /^(after|appeared): /;

/** A run's picture on its timeline. */
interface RunPicture {
  /** The log entry it is. */
  e: number;
  img: string;
  /** Its file, from the launch's folder. */
  file: string;
  t: number;
  /** How long it was the latest one (ms). */
  dur: number;
  st?: number;
  name: string;
  /** The tab it is of, or the app. */
  tab?: string;
  /** Share of the screen changed since the picture before it in its tab or app, 0 to 1. */
  chg: number;
  /** The changed areas, in the picture's pixels. */
  boxes?: [number, number, number, number][];
  w?: number;
  h?: number;
  /** Masked values were painted over in it. */
  masked?: true;
}

/** A page (or an app's window) the run kept, as it was before a phrase, or at a failure. */
interface RunPage {
  e: number;
  frame: string;
  t: number;
  st?: number;
  /** The phrase it was kept before, or what it is. */
  name: string;
  sentence?: string;
  target?: string;
  /** The element the phrase acted on, by its ref in this frame. */
  acted?: string;
  /** The tab it is of, or the app. */
  tab?: string;
  url?: string;
  /** The Frozen Page check that saw it, when that check failed. */
  check?: string;
}

/** Something that happened between pictures: a change on the page, something that appeared, an input. */
interface RunMark {
  e: number;
  t: number;
  k: 'delta' | 'appeared' | 'input';
  /** What kind of input it was: `down`, `click`, `key`, `wheel` ... */
  sub?: string;
  msg: string;
  /** Where on the window it was given, and in which tab or app. */
  x?: number;
  y?: number;
  tab?: string;
}

interface RunStep {
  e: number;
  st: number;
  t: number;
  ms: number;
  title: string;
  ok: boolean;
  /** The step it is nested in. */
  in?: number;
}

interface Moments {
  /** How long the attempt took (ms). */
  ms: number;
  /** The number of the step a failed run failed at. */
  failed?: number;
  steps: RunStep[];
  pictures: RunPicture[];
  pages: RunPage[];
  marks: RunMark[];
  /** Where the pointer was: [ms, x, y], and the tab or the app it was in, in order. */
  pointer: PointerAt[];
}

type PointerAt = [ms: number, x: number, y: number, tab?: string];

/** The entries of a log's text, one a line. */
export function entriesOf(text: string): Entry[] {
  return text
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Entry);
}

type Detail = Record<string, any>;
const detail = (e: Entry): Detail => (e.d ?? {}) as Detail;

/**
 * The step a failed run failed at, as its log says on the test's own entry (`failed`): that of the test's
 * first error. A step the test let fail (`try`) is none, and an error thrown outside every step has none.
 */
export function failedStep(entries: readonly Entry[]): Entry | undefined {
  const { failed } = entries[0] ? detail(entries[0]) : ({} as Detail);
  return failed && entries.find((e) => e.k === 'step' && e.st === failed);
}
const refOf = (e: Entry, kind: string): string | undefined =>
  e.ref?.[0]?.startsWith(`${kind}:`) ? e.ref[0].slice(kind.length + 1) : undefined;
const inStep = (e: Entry) => (e.st === undefined ? {} : { st: e.st });
const inTab = (tab: string | undefined) => (tab ? { tab } : {});

/**
 * The tab or the app something was given in at a time: that of the phrase of its step that ran then, which is
 * logged as it ends. Lines may run side by side, and a phrase's `whenever` line ends before it: another
 * step's phrase is asked only where the step itself says nothing.
 */
function tabsOf(entries: Entry[]): (t: number, st: number | undefined) => string | undefined {
  const ends = entries
    .flatMap((e) => (e.k === 'phrase' && detail(e).tab ? [{ t: e.t, st: e.st, tab: detail(e).tab }] : []))
    .sort((a, b) => a.t - b.t);
  return (t, st) => {
    const own = st !== undefined && ends.find((p) => p.st === st && p.t >= t);
    return (own || ends.find((p) => p.t >= t))?.tab;
  };
}

/** The run's moments, from its log's entries. */
export function momentsOf(entries: Entry[]): Moments {
  // How long the test runner counted may be less than the log's own clock: the last thing is in it too.
  const ms = entries.reduce((end, e) => Math.max(end, e.t + (e.ms ?? 0)), 0);
  const steps: RunStep[] = [];
  const pictures: RunPicture[] = [];
  const pages: RunPage[] = [];
  const marks: RunMark[] = [];
  const pointer: PointerAt[] = [];
  const tabAt = tabsOf(entries);
  const stepOf = new Map<number, number>();
  for (const e of entries) {
    const d = detail(e);
    if (e.k === 'step' && e.st !== undefined) {
      const outer = e.p === undefined ? undefined : stepOf.get(e.p);
      stepOf.set(e.id, e.st);
      steps.push({
        e: e.id,
        st: e.st,
        t: e.t,
        ms: e.ms ?? 0,
        title: e.msg,
        ok: e.ok !== false,
        ...(outer === undefined ? {} : { in: outer }),
      });
    } else if (e.k === 'shot' && TIMELINE_PICTURE.test(e.msg)) {
      const img = refOf(e, 'img');
      // One that looks as the one just before it adds nothing: that one stays in force.
      const last = pictures.at(-1);
      if (!img || (d.same && last?.img === img && sameTab(last, d))) continue;
      pictures.push({
        e: e.id,
        img,
        file: `shots/${img}.png`,
        t: e.t,
        dur: 0,
        ...inStep(e),
        name: e.msg,
        ...inTab(d.tab),
        chg: typeof d.chg === 'number' ? d.chg : 0,
        ...(d.boxes?.length ? { boxes: d.boxes } : {}),
        ...(d.w ? { w: d.w, h: d.h } : {}),
        ...(d.masked ? { masked: true as const } : {}),
      });
    } else if (e.k === 'frame') {
      const frame = refOf(e, 'frame');
      if (!frame) continue;
      pages.push({
        e: e.id,
        frame,
        t: e.t,
        ...inStep(e),
        name: e.msg,
        ...(d.sentence ? { sentence: d.sentence } : {}),
        ...(d.target ? { target: d.target } : {}),
        ...(d.acted ? { acted: d.acted } : {}),
        ...inTab(d.tab),
        ...(d.url ? { url: d.url } : {}),
        ...(d.check ? { check: d.check } : {}),
      });
    } else if (e.k === 'delta' || e.k === 'input' || (e.k === 'dom' && e.msg.startsWith('appeared:'))) {
      if (e.k === 'input')
        for (const [t, x, y] of (d.pts ??
          (typeof d.x === 'number' ? [[e.t, d.x, d.y]] : [])) as PointerAt[]) {
          const tab = tabAt(t, e.st);
          pointer.push(tab ? [t, x, y, tab] : [t, x, y]);
        }
      // The pointer's way is the pointer's, not a mark each.
      if (d.sub === 'path') continue;
      marks.push({
        e: e.id,
        t: e.t,
        k: e.k === 'dom' ? 'appeared' : (e.k as 'delta' | 'input'),
        ...(typeof d.sub === 'string' ? { sub: d.sub } : {}),
        msg: e.msg,
        ...(typeof d.x === 'number' ? { x: d.x, y: d.y, ...inTab(tabAt(e.t, e.st)) } : {}),
      });
    }
  }
  const byTime = (a: { t: number }, b: { t: number }) => a.t - b.t;
  pictures.sort(byTime);
  pages.sort(byTime);
  pointer.sort((a, b) => a[0] - b[0]);
  pictures.forEach((p, i) => {
    p.dur = Math.max(0, (pictures[i + 1]?.t ?? ms) - p.t);
  });
  const failed = failedStep(entries)?.st;
  return { ms, ...(failed ? { failed } : {}), steps, pictures, pages, marks, pointer };
}

/** Whether two things are of one tab or app; one that does not say is taken to be. */
const sameTab = (a?: { tab?: string }, b?: { tab?: string }): boolean =>
  !a?.tab || !b?.tab || a.tab === b.tab;

const lastBy = <T extends { t: number }>(list: T[], t: number): T | undefined => {
  let hit: T | undefined;
  for (const x of list) {
    if (x.t > t) break;
    hit = x;
  }
  return hit;
};

/** What was in force at a time. */
interface Moment {
  t: number;
  step?: RunStep;
  picture?: RunPicture;
  page?: RunPage;
  /** The page kept before that one in its tab. */
  before?: RunPage;
  /**
   * What happened from the picture in force until the next one, or the run's end; but for what was given
   * in another tab or app than the picture is of, which stands nowhere on it.
   */
  marks: RunMark[];
  /** Where the pointer last was by then in the picture's tab. */
  pointer?: PointerAt;
  /** When the page was first scrolled after the picture: what was given later stands elsewhere on it. */
  scrolled?: number;
}

/**
 * What was in force at a time: the latest of each at or before it. A failure's picture is of the page
 * kept with it, so that page stands with it though another was kept while the picture was taken (of a
 * message that came up just then). The page a Frozen Page check held against the saved one stands for
 * the rest of its step: the page of its failure is that page again.
 */
export function momentAt(m: Moments, t: number): Moment {
  const picture = lastBy(m.pictures, t);
  const latest = lastBy(m.pages, t);
  const own =
    picture && latest && latest.t <= picture.t
      ? m.pages.findLast((p) => p.t <= picture.t && picture.name === `failed: ${p.name}`)
      : undefined;
  const last = own ?? latest;
  const held = last?.st && m.pages.findLast((p) => p.check && p.st === last.st && p.t <= last.t);
  const page = held || last;
  const before = page && m.pages.slice(0, m.pages.indexOf(page)).findLast((p) => p.tab === page.tab);
  // Steps nest: the innermost one still running then, else the last one that had started.
  const started = m.steps.filter((s) => s.t <= t);
  const step = [...started].reverse().find((s) => s.t + s.ms >= t) ?? started.at(-1);
  const from = picture?.t ?? 0;
  const to = m.pictures.find((p) => p.t > from)?.t ?? Number.POSITIVE_INFINITY;
  const pointer = m.pointer.findLast((p) => p[0] < to && sameTab(picture, { tab: p[3] }));
  const marks = m.marks.filter((x) => x.t >= from && x.t < to && sameTab(picture, x));
  const scrolled = picture && marks.find((x) => x.sub === 'wheel')?.t;
  return {
    t,
    ...(step ? { step } : {}),
    ...(picture ? { picture } : {}),
    ...(page ? { page } : {}),
    ...(before ? { before } : {}),
    marks,
    ...(pointer ? { pointer } : {}),
    ...(scrolled === undefined ? {} : { scrolled }),
  };
}

/** The picture a step left on screen: the last one before the next step starts, or the run ends. */
export function pictureOfStep(m: Moments, st: number): RunPicture | undefined {
  const step = m.steps.find((s) => s.st === st);
  if (!step) return undefined;
  const next = m.steps.find((s) => s.st > st && s.t >= step.t + step.ms);
  return lastBy(m.pictures, next ? next.t - 1 : Number.POSITIVE_INFINITY);
}

/** A business entity as it is told everywhere: `account=ACC-1`, and what the test did with it (`read`). */
export function entityText(e: { kind: string; id: string; use?: string }): string {
  return `${e.kind}=${e.id}${e.use && e.use !== 'mention' ? ` ${e.use}` : ''}`;
}

/** What each kind of log entry is listed as: the one place a kind gets its group. */
const GROUP_OF: Record<string, string> = {
  step: 'steps',
  phrase: 'phrases',
  log: 'logs',
  error: 'logs',
  console: 'logs',
  pageerror: 'logs',
  note: 'logs',
  call: 'calls',
  net: 'calls',
  shot: 'pictures',
  frame: 'pages',
  signal: 'signals',
  save: 'saves',
  entity: 'entities',
  delta: 'changes',
  dom: 'changes',
  input: 'input',
  hook: 'triggers',
  trigger: 'triggers',
};

/** Every group of entries, in the order a list offers them. */
export const ENTRY_GROUPS: readonly string[] = [...new Set(Object.values(GROUP_OF))];

/** A signal's row: when it was seen, and what it was seen in. */
interface SignalRow {
  t: number;
  ptr: string;
  text: string;
}

/**
 * A run's signals as rows (the text of its `signals.jsonl`), each at the time of what it was seen in
 * and pointing at it: its log entry, else its picture, else the run (`signals.first`).
 */
export function signalRows(text: string, entries: Entry[], run: string): SignalRow[] {
  return text
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => {
      const h = JSON.parse(l) as Hit;
      const st = Array.isArray(h.st) ? h.st[0] : h.st;
      const seenIn =
        entries.find((e) => h.at === `e${e.id}`) ??
        entries.find((e) => h.img && e.k === 'shot' && e.ref?.includes(h.img)) ??
        entries.find((e) => e.k === 'step' && e.st === st);
      return {
        t: h.t ?? seenIn?.t ?? 0,
        ptr: h.at ? `${run}/${h.at}` : (h.img ?? run),
        text: `${h.sig}${h.m ? `: ${h.m}` : ''}`,
      };
    });
}

/** One row of the log around a moment. */
interface EntryRow {
  t: number;
  kind: string;
  ptr: string;
  text: string;
  /** The entry's step, and whether it failed. */
  st?: number;
  ok?: false;
}

/** The log's rows inside `[from, to]`, in time order, of the groups asked for. */
export function entryRows(
  entries: Entry[],
  signals: SignalRow[],
  opts: { from: number; to: number; kinds: readonly string[]; run: string },
): EntryRow[] {
  const want = new Set(opts.kinds);
  const { from, to } = opts;
  const rows: EntryRow[] = [];
  for (const e of entries) {
    const kind = GROUP_OF[e.k];
    if (!kind || !want.has(kind) || e.t < from || e.t > to) continue;
    const img = e.k === 'shot' ? refOf(e, 'img') : undefined;
    rows.push({
      t: e.t,
      kind,
      ptr: img ? `img:${img}` : `${opts.run}/e${e.id}`,
      // A row that stands for several alike says how many.
      text: e.n ? `${e.msg} (×${e.n})` : e.msg,
      ...inStep(e),
      ...(e.ok === false || e.lvl === 'error' ? { ok: false as const } : {}),
    });
  }
  if (want.has('signals'))
    for (const s of signals) if (s.t >= from && s.t <= to) rows.push({ kind: 'signals', ...s });
  return rows.sort((a, b) => a.t - b.t || a.ptr.localeCompare(b.ptr));
}
