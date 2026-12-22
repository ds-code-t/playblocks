// The glance of a live session (`glance.ts` words it): with the reply of a call that gave input, with a
// check where something came up while it waited, with a step that failed, and when asked for. After
// input the page is read once more; a check and a failure are told from the pages they read themselves.
import { baselineOfSentences, type StepBaseline } from '../record-tools/index.ts';
import type { OpContext } from '../registry/index.ts';
import { joinSettings, runSettings, type SettingsPatch } from '../settings/index.ts';
import { loadSnapshot, sameDocument, type Snapshot } from '../snapshot/index.ts';
import { type AttentionFlag, collectFlags, type FlagRule, rulesHere } from './attention.ts';
import { flagLine, type GlanceFacts, glance, headOf, look } from './glance.ts';
import { toldPage } from '../steps/index.ts';
import { feedOf } from '../watch/index.ts';
import { type BaselineSide, samePage } from './pagebaseline.ts';
import { dialogLine, type Session, type SessionManager } from './sessions.ts';
import { resultsDir } from '../records/index.ts';

/** What a call did and saw on the page, noted while it ran. */
export interface Doings {
  /** Lines at most. */
  lines: number;
  sentence?: string;
  acted?: { ref: string; box?: string };
  /** It gave input. */
  input: boolean;
  /** The page as it was last read before it. */
  last?: Snapshot;
  /** The pages it read, the oldest first. */
  pages: Snapshot[];
  /** The last row of the event stream before it. */
  from: number;
}

/** The pages a call read are kept up to this many, and this many elements in all: the first and the latest ones. */
const PAGES = 24;
const ELEMENTS = 60_000;
/** After input that changed nothing yet, or only what says to wait, the page has this long to answer (ms). */
const ANSWERS = 500;

/**
 * A call's doings, to be filled in while it runs. None where the glance is off (the setting, the
 * session's profile, the call's own), and on the Workbench's own page, where a person sees the page.
 */
export function noteDoings(
  s: Session,
  ctx: OpContext,
  o: { call?: SettingsPatch; sentence?: string } = {},
): Doings | undefined {
  if (ctx.surface?.startsWith('gui')) return undefined;
  const setting = joinSettings(joinSettings(runSettings(ctx.cwd), s.profile), o.call).glance;
  if (setting === 'off') return undefined;
  return {
    lines: setting.lines,
    ...(o.sentence ? { sentence: o.sentence } : {}),
    input: false,
    ...(s.last ? { last: s.last } : {}),
    pages: [],
    from: s.watch?.rows.at(-1)?.seq ?? 0,
  };
}

/** A page the call read. */
export function notePage(d: Doings, page: Snapshot): void {
  if (d.pages.at(-1) === page) return;
  d.pages.push(page);
  const elements = () => d.pages.reduce((sum, p) => sum + p.nodes.length, 0);
  while (d.pages.length > 2 && (d.pages.length > PAGES || elements() > ELEMENTS)) d.pages.splice(1, 1);
}

/** An element the call acts on, with its place in the last page read; keys pressed on the page name none. */
export function noteActed(d: Doings, ref: string, page: Snapshot | undefined): void {
  d.input = true;
  if (ref === 'page') return;
  // Pressed on what the page draws for a control, it is the control that was acted on.
  const n = page?.nodes.find((x) => x.press === ref) ?? page?.byRef.get(ref);
  const b = n?.box;
  d.acted = { ref: n?.ref ?? ref, ...(b ? { box: [b.x, b.y, b.w, b.h].map(Math.round).join(',') } : {}) };
}

/** The rows since the last look that a rule points out. A new page is in the first line. */
function takeFlags(s: Session, rules: FlagRule[], from: number): AttentionFlag[] {
  if (!s.watch) return [];
  s.shownFlags ??= new Set();
  const flags = collectFlags(s.watch.rows, rules, s.shownFlags, s.attentionAt ?? 0, Infinity);
  s.attentionAt = s.watch.rows.at(-1)?.seq ?? s.attentionAt;
  return flags
    .filter((f) => f.row.kind !== 'nav')
    .map((f) => (f.row.seq > from ? f : { ...f, earlier: true as const }));
}

/** The pages a baseline's runs kept, read once. */
const kept = new Map<string, Snapshot>();
function keptPage(file: string | undefined, cwd: string): Snapshot | undefined {
  if (!file) return undefined;
  let page = kept.get(file);
  if (!page) {
    page = loadSnapshot(file, cwd);
    if (kept.size >= 12) kept.delete(kept.keys().next().value!);
    kept.set(file, page);
  }
  return page;
}
export function sideOf(base: StepBaseline | undefined, cwd: string): BaselineSide | undefined {
  return (
    base && {
      said: base.said,
      pages: base.pages.map((p) => ({
        page: keptPage(p.page, cwd),
        before: keptPage(p.before, cwd),
        texts: p.texts,
      })),
      ...(base.shoutsAlone ? { shoutsAlone: true } : {}),
    }
  );
}

/** What the session's last step is compared with: only a baseline that is on the same page there. */
function baselineFor(s: Session, d: Doings, now: Snapshot, cwd: string): BaselineSide | undefined {
  if (!d.sentence) return undefined;
  const side = sideOf(baselineOfSentences(resultsDir(cwd), [...(s.said ?? []), d.sentence]), cwd);
  return side?.pages.every((p) => !p.page || samePage(p.page, now)) ? side : undefined;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** What a read of the page gives; nothing once a dialog of the page is open, since the page answers no read then. */
function unlessDialog<T>(s: Session, read: () => Promise<T>): Promise<T | undefined> {
  if (dialogLine(s)) return Promise.resolve(undefined);
  let timer: ReturnType<typeof setInterval> | undefined;
  const opened = new Promise<undefined>((resolve) => {
    timer = setInterval(() => dialogLine(s) && resolve(undefined), 25);
  });
  return Promise.race([Promise.resolve().then(read), opened]).finally(() => clearInterval(timer));
}
/** Whether the page is as it was, by its change feed. */
const stampOf = async (s: Session): Promise<string | undefined> => {
  const page = s.page;
  return page && (await unlessDialog(s, () => feedOf(page).stamp()).catch(() => undefined))?.any;
};

/** Wait for the page to change from how it was at `was`; false once the time is up. An app without a feed is looked at again. */
async function changes(s: Session, was: string | undefined, until: number): Promise<boolean> {
  for (;;) {
    const stamp = await stampOf(s);
    if (stamp !== was || dialogLine(s)) return true;
    if (Date.now() >= until) return false;
    await pause(was === undefined ? 200 : 50);
    if (was === undefined) return true;
  }
}

/**
 * The glance a reply carries. What the call did stands, whatever keeps the page from being read
 * after it (it closed, it is on its way to another one): the glance says that instead.
 */
export async function replyGlance(
  m: SessionManager,
  s: Session,
  ctx: OpContext,
  d: Doings | undefined,
): Promise<string[]> {
  if (!d) return [];
  try {
    return await sessionGlance(m, s, ctx, d);
  } catch (e) {
    return [`page: not read after the step (${(e as Error).message.split('\n')[0]})`];
  }
}

/**
 * The glance of a call that is over; no lines where it has nothing to tell (a check that saw nothing
 * come up). `asked`: the operation `glance`, which reads the page and tells it whole.
 */
export async function sessionGlance(
  m: SessionManager,
  s: Session,
  ctx: OpContext,
  d: Doings,
  how: 'done' | 'failed' | 'asked' = 'done',
): Promise<string[]> {
  const { rules } = rulesHere(ctx.cwd);
  const step = d.sentence && (s.said?.length ?? 0) + 1;
  const place = { ...(step ? { step } : {}), ...(d.acted ? { acted: d.acted } : {}) };
  // Told against the page last shown, or, where the call began on another one, against that one as
  // the call met it: its answer is told and waited for as on a page that is known.
  const met = d.pages[0] ?? d.last;
  const from = s.shown;
  const known = from && (!met || sameDocument(from, met));
  const before = known ? from : met;
  const moved =
    d.input || !!s.watch?.rows.some((r) => r.seq > d.from && r.kind === 'nav' && r.sub === 'committed');
  // Asked when it is told: a page read before a value was known to be a secret may hold it.
  const facts = (now: Snapshot): GlanceFacts => ({
    now: toldPage(now),
    between: d.pages.map(toldPage),
    rules,
    lines: d.lines,
    ...(before ? { before: toldPage(before) } : {}),
    ...(known ? {} : { untold: true, ...(from ? { from: toldPage(from) } : {}) }),
    ...place,
  });

  let now = d.pages.at(-1) ?? s.last;
  let seen: ReturnType<typeof look> | undefined;
  if (how === 'asked' || (how === 'done' && moved)) {
    const until = Date.now() + ANSWERS;
    for (;;) {
      const stamp = await stampOf(s);
      const page = await unlessDialog(s, () => m.snap(s));
      if (!page) break;
      now = page;
      seen = look(facts(now));
      if (how === 'asked' || ((seen.changed || seen.shouts.some((x) => x.how !== 'there')) && !seen.waits))
        break;
      notePage(d, now);
      if (Date.now() >= until || !(await changes(s, stamp, until))) break;
    }
  }
  const dialog = dialogLine(s);
  if (!now) return dialog && how === 'asked' ? [`page: ${s.page?.url()}: ${dialog}`] : [];
  s.glanced = true;
  const flags = takeFlags(s, rules, d.from);
  const rows = s.watch?.rows ?? [];
  // A dialog of the page holds it: it is not read until it is answered, and the reply names it.
  if (dialog)
    return [
      `${headOf({ now: toldPage(now), ...place })}: ${how === 'asked' ? dialog : 'a dialog waits for its answer'}`,
      ...flags.filter((f) => f.row.kind !== 'dialog').map((f) => flagLine(f, rows).line),
    ];
  seen ??= look(facts(now));
  if (
    how === 'done' &&
    !moved &&
    !flags.length &&
    !seen.shouts.some((x) => x.how !== 'gone' && x.how !== 'there')
  ) {
    s.glanced = false;
    return [];
  }
  const baseline = baselineFor(s, d, toldPage(now), ctx.cwd);
  s.shown = now;
  return glance(
    {
      ...facts(now),
      flags,
      rows,
      controls: how === 'asked' ? 'always' : ctx.more ? 'never' : undefined,
      ...(baseline ? { baseline } : {}),
    },
    seen,
  );
}

/** An error that carries what the page showed when the call failed. */
export async function failedWithGlance(
  m: SessionManager,
  s: Session,
  ctx: OpContext,
  d: Doings | undefined,
  e: unknown,
): Promise<unknown> {
  if (!d?.pages.length || !e || typeof e !== 'object' || dialogLine(s)) return e;
  const lines = await sessionGlance(m, s, ctx, d, 'failed').catch(() => []);
  return lines.length ? Object.assign(e, { glance: lines }) : e;
}
