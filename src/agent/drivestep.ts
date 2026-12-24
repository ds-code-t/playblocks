// Reusable step sentences run on any driver (browser or desktop) through the snapshot
// engine: each phrase finds its element in a fresh snapshot and acts by ref. This is how
// pb() sentences run on desktop targets, where there are no Playwright locators.
import type { DragTo, Driver, Gesture, MayWait } from '../driver/index.ts';
import { defineOp, type OpContext, PbError, raceSignal } from '../registry/index.ts';
import { EndSignal } from '../data/index.ts';
import {
  type Answer,
  answerDialog,
  type DriverHost,
  parseSentence,
  type PhraseRan,
  runOnDriver as runOnHost,
  stillLooks,
} from '../steps/index.ts';
import type { BrowserDriver } from '../driver-browser/index.ts';
import { captureStepCounters } from './counters.ts';
import { sessionsOf } from './ops.ts';
import {
  type Doings,
  failedWithGlance,
  noteActed,
  noteDoings,
  notePage,
  replyGlance,
} from './sessionglance.ts';
import {
  blockedBy,
  dialogLine,
  keepTimeline,
  PROFILE_PARAM,
  type Session,
  type SessionManager,
  withCallProfile,
} from './sessions.ts';
import type { SettingsPatch } from '../settings/index.ts';

interface Ran {
  done: string[];
  /** The phrases of the line that ran, by their numbers. */
  ran: PhraseRan[];
  saved: Record<string, string>;
  /** What the line let pass: a soft failure, a step tried that did not work, a reference with no value. */
  noted: string[];
  /** Page dialogs the step answered with an answer it had ready. */
  dialogs?: string[];
}

/**
 * Run one sentence, noting for the glance the element it last acted on and the pages it read.
 */
async function runNoted(
  m: SessionManager,
  s: Session,
  sentence: string,
  opts: {
    mode?: 'human' | 'full';
    timeout?: number;
    settings?: SettingsPatch;
    aside?: <T>(fn: () => Promise<T>) => Promise<T>;
  },
  doings?: Doings,
): Promise<Ran> {
  const base = sessionHost(m, s);
  // A page dialog stops the step: the click that opened it does not return until the dialog
  // is answered, so the step replies with the blocking state, and anything the unfinished run
  // tries afterwards fails instead of running on quietly once the dialog is answered.
  const stop = { on: false };
  const raw = base.driver;
  const stopped = () => {
    // No `try` and no `or` of the line goes on from here.
    if (stop.on) throw new EndSignal('the line', 'fail', undefined, 'the step stopped at a page dialog');
  };
  const driver = new Proxy(raw, {
    get(target, prop, receiver) {
      if (prop === 'act')
        return (ref: string, gesture: Gesture, waits?: MayWait) => {
          stopped();
          if (doings) noteActed(doings, ref, base.last);
          return target.act(ref, gesture, waits);
        };
      if (prop === 'drag' && typeof target.drag === 'function')
        return (ref: string, to: DragTo, waits?: MayWait) => {
          stopped();
          if (doings) noteActed(doings, ref, base.last);
          return target.drag!(ref, to, waits);
        };
      const v = Reflect.get(target, prop, receiver);
      return typeof v === 'function'
        ? (...args: unknown[]) => {
            stopped();
            return (v as (...a: unknown[]) => unknown).apply(target, args);
          }
        : v;
    },
  }) as Driver;
  const read = () => base.snap();
  const look = base.page
    ? stillLooks({
        page: base.page,
        read,
        shadow: () => (raw as BrowserDriver).lastShadow,
        latest: () => base.last,
        aside: opts.aside,
      })
    : read;
  const host: DriverHost = {
    driver,
    session: base.session,
    kind: base.kind,
    cwd: base.cwd,
    page: base.page,
    get last() {
      return base.last;
    },
    async snap() {
      stopped();
      // A page that waits for its dialog answers nothing, its stamp neither.
      blockedBy(s);
      const page = await look();
      if (doings) notePage(doings, page);
      return page;
    },
    input(fn, button) {
      if (doings) doings.input = true;
      return base.input(fn, button);
    },
    settingChanged: base.settingChanged,
    lastDialog: base.lastDialog,
    answers: base.answers,
    stopped,
    // The dialog open before the sentence ran, answered by the host: the runner's dialog phrase
    // sees it here and does not wait for another one.
    get answeredEarly() {
      return base.answeredEarly;
    },
    set answeredEarly(v) {
      base.answeredEarly = v;
    },
  };
  const noted: string[] = [];
  const ran: PhraseRan[] = [];
  const { mode, timeout, settings } = opts;
  const run = runOnHost(host, sentence, {
    mode,
    timeout,
    ...(settings ? { settings } : {}),
    // The session's lines share one test's block: what one saves and sets, the next reads.
    scope: s.block,
    noted: (m) => noted.push(m),
    ran: (p) => ran.push(p),
  });
  let timer: ReturnType<typeof setInterval> | undefined;
  const answered: string[] = [];
  let answering = false;
  const dialog = new Promise<'dialog'>((resolve) => {
    if (!s.watch) return;
    timer = setInterval(() => {
      if (!s.watch?.openDialog || answering) return;
      // An answer a dialog phrase has ready (`click …, then dismiss the Dialog`) is given at once, and the step goes on.
      const next = s.answers.next(s.page);
      // That of another step at once on the session gives it itself, and tells of it.
      if (next?.by && next.by !== host) return;
      if (next) {
        answering = true;
        void answerOpen(s)
          .then((a) => a && answered.push(a))
          .catch(() => undefined)
          .finally(() => {
            answering = false;
          });
        return;
      }
      resolve('dialog');
    }, 25);
  });
  let result: Awaited<typeof run> | 'dialog';
  try {
    result = await Promise.race([run, dialog]);
  } finally {
    if (timer) clearInterval(timer);
  }
  if (result === 'dialog') {
    stop.on = true;
    // The unfinished run ends once the dialog is answered; nobody waits for it.
    run.catch(() => undefined);
    if (doings) doings.input = true;
    return { done: [], ran, saved: {}, noted };
  }
  return { ...result, ran, noted, ...(answered.length ? { dialogs: answered } : {}) };
}

/** A Workbench session as a driver host: its snapshots are saved, its input goes through the gate. */
export function sessionHost(m: SessionManager, s: Session): DriverHost {
  return {
    driver: s.driver,
    session: s,
    kind: s.kind,
    cwd: m.cwd,
    page: s.page,
    get last() {
      return s.last;
    },
    snap: () => m.snap(s),
    input: (fn, button) => m.input(s, fn, undefined, button),
    settingChanged: () => keepTimeline(s),
    lastDialog: s.watch?.lastDialog,
    answers: s.answers,
    get answeredEarly() {
      return s.answeredEarly;
    },
    set answeredEarly(v) {
      s.answeredEarly = v;
    },
  };
}

/** The answer a sentence's first phrase gives, when that phrase answers a dialog. */
function firstDialogPhrase(sentence: string): Answer | undefined {
  try {
    const a = parseSentence(sentence).actions[0];
    if (!a?.dialog) return undefined;
    return { action: a.dialog, ...(a.value !== undefined ? { text: a.value } : {}) };
  } catch {
    return undefined;
  }
}

/** Answer the open page dialog with the answer that is ready, if one is. Returns what was done. */
async function answerOpen(s: Session): Promise<string | undefined> {
  const open = s.watch?.openDialog;
  const own = open && s.answers.give(s.page);
  if (!own) return undefined;
  s.watch!.openDialog = undefined;
  await answerDialog(open.answer, own);
  return `${own.action === 'accept' ? 'accepted' : 'dismissed'} ${open.type} ${JSON.stringify(open.message)}`;
}

export const stepOp = defineOp({
  name: 'step',
  group: 'sentences',
  guide: {
    layer: 'isolate',
    rank: 2,
    next: '`find` or `act` on a ref of its glance; `snap` for the whole outline',
  },
  listed: {
    on: 'core',
    rank: 5,
    says: 'runs a whole sentence on the live session',
  },
  summary:
    'Run a reusable step sentence on the session (browser or desktop) through its driver, e.g. click the "Save" Button, then ensure the "Saved" Text is visible. The session stays open; the reply ends with the page at a glance: what shouts, what changed and the controls',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  host: 'session',
  params: {
    sentence: { type: 'string', required: true, pos: 0 },
    timeout: {
      type: 'number',
      desc: 'ms for waits and checks (default: the setting waitTime, else 5000, where `wait for` a thing in a test has 30000)',
    },
    session: { type: 'string', desc: 'session id (default: current)' },
    counters: {
      type: 'string',
      desc: 'the change in nodes, listeners and heap across the step (browser sessions): short (default, one token, such as nodes+3), full or true (the object), or false',
    },
    profile: PROFILE_PARAM,
  },
  async run(
    i: {
      sentence: string;
      timeout?: number;
      session?: string;
      counters?: string | boolean;
      profile?: SettingsPatch;
    },
    ctx,
  ) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    m.gate?.(s, 'agent');
    return withCallProfile(s, i.profile, () => stepOn(m, s, i, ctx));
  },
});

/** One step call on a session, under its own profile where it gives one. */
async function stepOn(
  m: SessionManager,
  s: Session,
  i: {
    sentence: string;
    timeout?: number;
    counters?: string | boolean;
    profile?: SettingsPatch;
  },
  ctx: OpContext,
) {
  // A sentence that starts by answering the dialog open now (`accept the Dialog`, `answer "Ava" to the
  // Dialog`) answers it before anything else; then the page is free for the rest: a dialog step answers
  // the dialog that is open.
  if (s.watch?.openDialog && !s.answers.next(s.page)) {
    const first = firstDialogPhrase(i.sentence);
    if (first) {
      s.answers.add([first]);
      s.answeredEarly = true;
    }
  }
  const early = await answerOpen(s).catch(() => undefined);
  if (!early) s.answeredEarly = false;
  blockedBy(s);
  const c = String(i.counters ?? 'short');
  // `true` asks for the counters, so it is the full object; the default is the short token.
  const countMode = c === 'false' ? 'off' : c === 'full' || c === 'true' ? 'full' : 'short';
  ctx.progress?.({ progress: 1, message: 'step' });
  const cap = countMode !== 'off' && s.page ? await captureStepCounters(s).catch(() => undefined) : undefined;
  const doings = noteDoings(s, ctx, { call: i.profile, sentence: i.sentence });
  try {
    const result = await raceSignal(
      runNoted(
        m,
        s,
        i.sentence,
        { mode: ctx.mode ?? 'human', timeout: i.timeout, settings: i.profile, aside: cap?.aside },
        doings,
      ),
      ctx.signal,
    );
    // A dialog the step opened is the step's result state: the page waits, and is not read.
    const blocked = dialogLine(s);
    const counters = blocked ? undefined : await cap?.finish().catch(() => undefined);
    const dialogs = [...(early ? [early] : []), ...(result.dialogs ?? [])];
    const lines = await replyGlance(m, s, ctx, doings);
    s.said = [...(s.said ?? []), i.sentence];
    // Loaded here so this file and the route table do not import each other at startup.
    const routes = s.page && !blocked ? (await import('./livepage.ts')).ruleNote(s.page) : '';
    const body = {
      done: result.done,
      // The window paints them over the line's blocks.
      ...(ctx.surface?.startsWith('gui') ? { ran: result.ran } : {}),
      saved: result.saved,
      ...(result.noted.length ? { noted: result.noted } : {}),
      ...(counters
        ? { counters: countMode === 'full' ? counters : shortCounters(counters as Record<string, unknown>) }
        : {}),
      ...(routes ? { routes } : {}),
      ...(blocked ? { blocked } : {}),
      ...(dialogs.length ? { dialogs } : {}),
    };
    return lines.length ? [body, ...lines] : body;
  } catch (e) {
    await cap?.finish().catch(() => {});
    throw await failedWithGlance(m, s, ctx, doings, e);
  }
}

/** The counter change as one token: `nodes+12,listeners+1,heap+40k flag=nodes+listeners`. */
function shortCounters(c: Record<string, unknown>): string {
  const keys: [string, string][] = [
    ['nodes', 'nodes'],
    ['listeners', 'listeners'],
    ['documents', 'docs'],
    ['heapBytes', 'heap'],
    ['layouts', 'layouts'],
  ];
  const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
  const parts = keys
    .filter(([k]) => typeof c[k] === 'number' && c[k] !== 0)
    .map(([k, w]) => {
      const n = c[k] as number;
      return k === 'heapBytes' ? `${w}${sign(Math.round(n / 1024))}k` : `${w}${sign(n)}`;
    });
  const out = parts.length ? parts.join(',') : 'none';
  return c.flag ? `${out} flag=${String(c.flag)}` : out;
}

/** Answer the page's open dialog, as a person clicks OK or Cancel (and types into a prompt). */
export const dialogOp = defineOp({
  name: 'dialog',
  group: 'page',
  listed: { on: 'core', rank: 7, says: 'answers a page dialog' },
  summary:
    "Answer the page's open dialog (alert, confirm, prompt): accept or dismiss, with text for a prompt. snap names an open one as [blocking]",
  tags: { input: ['human'], view: ['human'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  host: 'session',
  params: {
    answer: { type: 'string', required: true, pos: 0, desc: 'accept or dismiss' },
    text: { type: 'string', desc: 'what to type into a prompt before accepting' },
    profile: PROFILE_PARAM,
    session: { type: 'string', desc: 'session id (default: current)' },
  },
  async run(i: { answer: string; text?: string; session?: string; profile?: SettingsPatch }, ctx) {
    if (i.answer !== 'accept' && i.answer !== 'dismiss')
      throw new PbError('E_INPUT', `answer must be accept or dismiss, not "${i.answer}"`);
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    m.gate?.(s, 'agent');
    const line = dialogLine(s);
    const open = s.watch?.openDialog;
    if (!open || !line)
      throw new PbError('E_NOT_FOUND', 'no dialog is open', {
        possibleCause:
          'it may have been answered already, or the page has not opened it yet (watch --kinds dialog)',
      });
    const doings = noteDoings(s, ctx, { call: i.profile });
    s.watch!.openDialog = undefined;
    await answerDialog(open.answer, { action: i.answer, text: i.text });
    // What the page missed while the dialog held it (a chat message, a question) reaches it now.
    await (ctx.services.collab as { push?(s?: unknown): Promise<void> } | undefined)
      ?.push?.(s)
      .catch(() => {});
    const body = { answered: i.answer, was: line };
    if (!doings) return body;
    doings.input = true;
    return [body, ...(await replyGlance(m, s, ctx, doings))];
  },
});
