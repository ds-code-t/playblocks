// Reusable step sentences run on any driver (browser or desktop) through the snapshot
// engine: each phrase finds its element in a fresh snapshot and acts by ref. This is how
// pb() sentences run on desktop targets, where there are no Playwright locators.
import type { Driver, Gesture } from '../driver/index.ts';
import { defineOp, type OpContext, PbError, raceSignal } from '../registry/index.ts';
import { outline, type SNode, type Snapshot, snapshotChanges } from '../snapshot/index.ts';
import { type DriverHost, parseSentence, runOnDriver as runOnHost } from '../steps/index.ts';
import { captureStepCounters } from './counters.ts';
import { sessionsOf } from './ops.ts';
import {
  blockedBy,
  dialogLine,
  PROFILE_PARAM,
  type Session,
  type SessionManager,
  withCallProfile,
} from './sessions.ts';
import type { SettingsPatch } from '../settings/index.ts';

interface StepReceipt {
  ref?: string;
  box?: string;
  changed: boolean;
  /** A page dialog the step answered with the armed answer. */
  dialog?: string;
}

function boxText(n: SNode | undefined): string | undefined {
  const b = n?.box;
  if (!b) return undefined;
  return [b.x, b.y, b.w, b.h].map((x) => Math.round(x)).join(',');
}

/**
 * Run one sentence and, when a receipt is asked for, note the last element the step acted on
 * and whether the outline changed after that action. The extra snapshot runs only when the
 * step acted on an element.
 */
async function runWithReceipt(
  m: SessionManager,
  s: Session,
  sentence: string,
  opts: { mode?: 'human' | 'full'; timeout?: number; receipt: boolean; diff?: number },
): Promise<{
  done: string[];
  saved: Record<string, string>;
  receipt?: StepReceipt;
  stoppedAt?: string;
  diff?: string[];
  dialogs?: string[];
}> {
  const base = sessionHost(m, s);
  const mode = opts.mode ?? 'human';
  let acted: { ref: string; box?: string } | undefined;
  let before = '';
  let beforeSnap: Snapshot | undefined;
  // A page dialog stops the step (G-1): the click that opened it does not return until the dialog
  // is answered, so the step replies with the blocking state, and anything the unfinished run
  // tries afterwards fails instead of running on quietly once the dialog is answered.
  const stop = { on: false };
  const raw = base.driver;
  const note = (ref: string) => {
    if (!opts.receipt && !opts.diff) return;
    const n = base.last?.byRef.get(ref);
    const box = boxText(n);
    acted = { ref, ...(box ? { box } : {}) };
    before = base.last ? outline(base.last, { mode }) : before;
    beforeSnap = base.last ?? beforeSnap;
  };
  const stopped = () => {
    if (stop.on)
      throw new PbError('E_STATE', 'the step stopped at a page dialog', {
        possibleCause: 'a page dialog may have opened during the step (it was reported as blocking)',
      });
  };
  const driver = new Proxy(raw, {
    get(target, prop, receiver) {
      if (prop === 'act')
        return (ref: string, gesture: Gesture) => {
          stopped();
          note(ref);
          return target.act(ref, gesture);
        };
      if (prop === 'drag' && typeof target.drag === 'function')
        return (ref: string, to: { ref?: string; dx?: number; dy?: number }) => {
          stopped();
          note(ref);
          return target.drag!(ref, to);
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
  const host: DriverHost = {
    driver,
    kind: base.kind,
    cwd: base.cwd,
    page: base.page,
    get last() {
      return base.last;
    },
    snap: () => {
      stopped();
      return base.snap();
    },
    input: (fn) => base.input(fn),
    get armed() {
      return base.armed;
    },
    set armed(v) {
      base.armed = v;
    },
    // The dialog open before the sentence ran, answered by the host: the runner's dialog phrase
    // sees it here and does not wait for another one.
    get answeredEarly() {
      return base.answeredEarly;
    },
    set answeredEarly(v) {
      base.answeredEarly = v;
    },
  };
  const run = runOnHost(host, sentence, opts);
  let timer: ReturnType<typeof setInterval> | undefined;
  const answered: string[] = [];
  let answering = false;
  const dialog = new Promise<'dialog'>((resolve) => {
    if (!s.watch) return;
    timer = setInterval(() => {
      if (!s.watch?.openDialog || answering) return;
      // An answer armed by a dialog phrase (`click …, then dismiss the Dialog`) is given at once, and the step goes on.
      if (s.armed) {
        answering = true;
        void answerArmed(s)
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
  let result: { done: string[]; saved: Record<string, string> } | 'dialog';
  try {
    result = await Promise.race([run, dialog]);
  } finally {
    if (timer) clearInterval(timer);
  }
  if (result === 'dialog') {
    stop.on = true;
    // The unfinished run ends with E_STATE once the dialog is answered; nobody waits for it.
    run.catch(() => undefined);
    const stoppedAt = dialogLine(s) ?? 'a page dialog';
    return {
      done: [],
      saved: {},
      stoppedAt,
      ...(opts.receipt ? { receipt: { ref: acted?.ref, box: acted?.box, changed: true } } : {}),
    };
  }
  const ran: { done: string[]; saved: Record<string, string>; dialogs?: string[] } = {
    ...result,
    ...(answered.length ? { dialogs: answered } : {}),
  };
  if (!opts.receipt && !opts.diff) return ran;
  let changed = false;
  let diff: string[] | undefined;
  // A dialog the step opened at its very end blocks the page: that is the change, and the page is not read.
  if (acted && dialogLine(s)) changed = true;
  else if (acted) {
    const afterSnap = await host.snap();
    const after = outline(afterSnap, { mode });
    changed = after !== before;
    // --diff: the outline lines the step's last action changed, as snap.diff gives them (one call).
    const lines = (sn: Snapshot) =>
      outline(sn, { mode })
        .split('\n')
        .filter((l) => l.length > 0);
    if (opts.diff)
      diff =
        changed && beforeSnap
          ? snapshotChanges(beforeSnap, afterSnap, lines, opts.diff).lines
          : ['no changes'];
  } else if (opts.diff) diff = ['no element was acted on'];
  if (!opts.receipt) return { ...ran, ...(diff ? { diff } : {}) };
  return {
    ...ran,
    ...(diff ? { diff } : {}),
    receipt: {
      ref: acted?.ref,
      box: acted?.box,
      changed,
      ...(answered.length ? { dialog: answered.join('; ') } : {}),
    },
  };
}

/** A Workbench session as a driver host: its snapshots are saved, its input goes through the gate. */
export function sessionHost(m: SessionManager, s: Session): DriverHost {
  return {
    driver: s.driver,
    kind: s.kind,
    cwd: m.cwd,
    page: s.page,
    get last() {
      return s.last;
    },
    snap: () => m.snap(s),
    input: (fn) => m.input(s, fn),
    get armed() {
      return s.armed;
    },
    set armed(v) {
      s.armed = v;
    },
    get answeredEarly() {
      return s.answeredEarly;
    },
    set answeredEarly(v) {
      s.answeredEarly = v;
    },
  };
}

/** The answer a sentence's first phrase gives, when that phrase answers a dialog. */
function firstDialogPhrase(sentence: string): { action: 'accept' | 'dismiss'; text?: string } | undefined {
  try {
    const a = parseSentence(sentence).actions[0];
    if (!a?.dialog) return undefined;
    return { action: a.dialog, ...(a.value !== undefined ? { text: a.value } : {}) };
  } catch {
    return undefined;
  }
}

/** Answer the open page dialog with the armed answer, if one is armed. Returns what was done. */
async function answerArmed(s: Session): Promise<string | undefined> {
  const open = s.watch?.openDialog;
  const arm = s.armed;
  if (!open || !arm) return undefined;
  s.armed = undefined;
  s.watch!.openDialog = undefined;
  if (arm.action === 'accept') await open.answer.accept(arm.text);
  else await open.answer.dismiss();
  return `${arm.action === 'accept' ? 'accepted' : 'dismissed'} ${open.type} ${JSON.stringify(open.message)}`;
}

export const stepOp = defineOp({
  name: 'step',
  group: 'sentences',
  guide: {
    layer: 'isolate',
    rank: 2,
    next: '`snap_diff --since <id>` when `--diff` is not enough (each `snap` reply gives its `id`)',
  },
  listed: {
    on: 'core',
    rank: 5,
    says: 'runs a whole sentence on the live session (--diff adds what changed)',
  },
  summary:
    'Run a reusable step sentence on the session (browser or desktop) through its driver, e.g. click the "Save" Button, then ensure the "Saved" Text is visible. The session stays open; the receipt names the ref acted on and whether the outline changed, and --diff adds the changed lines',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  host: 'session',
  params: {
    sentence: { type: 'string', required: true, pos: 0 },
    timeout: { type: 'number', default: 5000, desc: 'ms for waits and checks' },
    session: { type: 'string', desc: 'session id (default: current)' },
    receipt: {
      type: 'boolean',
      default: true,
      desc: 'add one line: the ref acted on, its box, whether the outline changed, and any network rules',
    },
    counters: {
      type: 'string',
      desc: 'the change in nodes, listeners and heap across the step (browser sessions): short (default, one token on the receipt, such as counters=nodes+3), full or true (the object), or false',
    },
    diff: {
      type: 'boolean',
      desc: 'also return the outline lines the step changed (what snap.diff would give), in the same call',
    },
    max: { type: 'number', default: 20, desc: 'with --diff: at most this many lines' },
    profile: PROFILE_PARAM,
  },
  async run(
    i: {
      sentence: string;
      timeout: number;
      session?: string;
      receipt?: boolean;
      counters?: string | boolean;
      diff?: boolean;
      max?: number;
      profile?: SettingsPatch;
    },
    ctx,
  ) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    m.gate?.(s, 'agent');
    return withCallProfile(s, ctx.cwd, i.profile, () => stepOn(m, s, i, ctx));
  },
});

/** One step call on a session, under its own profile where it gives one. */
async function stepOn(
  m: SessionManager,
  s: Session,
  i: {
    sentence: string;
    timeout: number;
    receipt?: boolean;
    counters?: string | boolean;
    diff?: boolean;
    max?: number;
  },
  ctx: OpContext,
) {
  // A sentence that starts by answering the dialog open now (`accept the Dialog`, `answer "Ava" to the
  // Dialog`) answers it before anything else; then the page is free for the rest: a dialog step answers
  // the dialog that is open.
  if (s.watch?.openDialog && !s.armed) {
    const first = firstDialogPhrase(i.sentence);
    if (first) {
      s.armed = first;
      s.answeredEarly = true;
    }
  }
  // A dialog already open, with an answer armed by an earlier step, is answered first.
  const early = await answerArmed(s).catch(() => undefined);
  if (!early) s.answeredEarly = false;
  blockedBy(s);
  // A lean session leaves counters off unless the call asks for them.
  const c = String(i.counters ?? (s.lean ? 'false' : 'short'));
  // `true` asks for the counters, so it is the full object; the default is the short token.
  const countMode = c === 'false' ? 'off' : c === 'full' || c === 'true' ? 'full' : 'short';
  ctx.progress?.({ progress: 1, message: 'step' });
  const cap = countMode !== 'off' && s.page ? await captureStepCounters(s).catch(() => undefined) : undefined;
  try {
    const result = await raceSignal(
      runWithReceipt(m, s, i.sentence, {
        mode: ctx.mode ?? 'human',
        timeout: i.timeout,
        receipt: i.receipt !== false,
        ...(i.diff ? { diff: i.max ?? 20 } : {}),
      }),
      ctx.signal,
    );
    // A dialog the step opened is the step's result state: the page waits, and is not read.
    const blocked = dialogLine(s);
    const counters = blocked ? undefined : await cap?.finish().catch(() => undefined);
    const short = counters ? shortCounters(counters as Record<string, unknown>) : undefined;
    const dialogs = [...(early ? [early] : []), ...(result.dialogs ?? [])];
    const body = {
      done: result.done,
      saved: result.saved,
      // Short counters ride on the receipt line; with no receipt, or --counters full, they are here.
      ...(counters && (countMode === 'full' || !result.receipt)
        ? { counters: countMode === 'full' ? counters : short }
        : {}),
      ...(blocked ? { blocked } : {}),
      ...(dialogs.length ? { dialogs } : {}),
    };
    const diffLines = result.diff ?? [];
    if (!result.receipt) return diffLines.length ? [body, ...diffLines] : body;
    const r = result.receipt;
    // Loaded here so this file and the route table do not import each other at startup.
    const routes = s.page && !blocked ? (await import('./livepage.ts')).ruleNote(s.page) : '';
    const parts = [
      `receipt ref=${r.ref ?? '-'} box=${r.box ?? '-'} changed=${r.changed}`,
      ...(routes ? [`routes=${routes}`] : []),
      ...(countMode === 'short' && short ? [`counters=${short}`] : []),
    ];
    return [body, parts.join(' '), ...diffLines];
  } catch (e) {
    await cap?.finish().catch(() => {});
    throw e;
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
    session: { type: 'string', desc: 'session id (default: current)' },
  },
  async run(i: { answer: string; text?: string; session?: string }, ctx) {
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
    s.watch!.openDialog = undefined;
    if (i.answer === 'accept') await open.answer.accept(i.text);
    else await open.answer.dismiss();
    // What the page missed while the dialog held it (a chat message, a question) reaches it now.
    await (ctx.services.collab as { push?(s?: unknown): Promise<void> } | undefined)
      ?.push?.(s)
      .catch(() => {});
    return { answered: i.answer, was: line };
  },
});
