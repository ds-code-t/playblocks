// Reusable step sentences run on any driver (browser or desktop) through the snapshot
// engine: each phrase finds its element in a fresh snapshot and acts by ref. This is how
// pb() sentences run on desktop targets, where there are no Playwright locators.
import type { Action, Driver } from '../driver/index.ts';
import { defineOp, PbError, raceSignal } from '../registry/index.ts';
import { outline, type SNode } from '../snapshot/index.ts';
import { type DriverHost, runOnDriver as runOnHost } from '../steps/index.ts';
import { captureStepCounters } from './counters.ts';
import { sessionsOf } from './ops.ts';
import { blockedBy, dialogLine, type Session, type SessionManager } from './sessions.ts';

export interface StepReceipt {
  ref?: string;
  box?: string;
  changed: boolean;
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
  opts: { mode?: 'human' | 'full'; timeout?: number; receipt: boolean },
): Promise<{ done: string[]; saved: Record<string, string>; receipt?: StepReceipt; stoppedAt?: string }> {
  const base = sessionHost(m, s);
  const mode = opts.mode ?? 'human';
  let acted: { ref: string; box?: string } | undefined;
  let before = '';
  // A page dialog stops the step (G-1): the click that opened it does not return until the dialog
  // is answered, so the step replies with the blocking state, and anything the unfinished run
  // tries afterwards fails instead of running on quietly once the dialog is answered.
  const stop = { on: false };
  const raw = base.driver;
  const note = (ref: string) => {
    if (!opts.receipt) return;
    const n = base.last?.byRef.get(ref);
    const box = boxText(n);
    acted = { ref, ...(box ? { box } : {}) };
    before = base.last ? outline(base.last, { mode }) : before;
  };
  const stopped = () => {
    if (stop.on)
      throw new PbError('E_STATE', 'the step stopped at a page dialog', {
        possibleCause: 'a page dialog opened during the step; it was reported as blocking',
      });
  };
  const driver = new Proxy(raw, {
    get(target, prop, receiver) {
      if (prop === 'act')
        return (ref: string, action: Action) => {
          stopped();
          note(ref);
          return target.act(ref, action);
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
  };
  const run = runOnHost(host, sentence, opts);
  let timer: ReturnType<typeof setInterval> | undefined;
  const dialog = new Promise<'dialog'>((resolve) => {
    if (!s.watch) return;
    timer = setInterval(() => {
      if (s.watch?.openDialog) resolve('dialog');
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
  if (!opts.receipt) return result;
  let changed = false;
  // A dialog the step opened at its very end blocks the page: that is the change, and the page is not read.
  if (acted) changed = dialogLine(s) ? true : outline(await host.snap(), { mode }) !== before;
  return { ...result, receipt: { ref: acted?.ref, box: acted?.box, changed } };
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
  };
}

/** Run one sentence on a session through its driver (the Library's runner). Returns saved values. */
export function runOnDriver(
  m: SessionManager,
  s: Session,
  sentence: string,
  opts: { mode?: 'human' | 'full'; timeout?: number } = {},
): Promise<{ done: string[]; saved: Record<string, string> }> {
  return runOnHost(sessionHost(m, s), sentence, opts);
}

export const stepOp = defineOp({
  name: 'step',
  summary:
    'Run a reusable step sentence on the session (browser or desktop) through its driver, e.g. click the "Save" Button, then ensure the "Saved" Text is visible',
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
      type: 'boolean',
      default: true,
      desc: 'add the change in nodes, listeners and heap across the step (browser sessions)',
    },
  },
  async run(
    i: { sentence: string; timeout: number; session?: string; receipt?: boolean; counters?: boolean },
    ctx,
  ) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    m.gate?.(s, 'agent');
    blockedBy(s);
    ctx.progress?.({ progress: 1, message: 'step' });
    const cap =
      i.counters !== false && s.page ? await captureStepCounters(s).catch(() => undefined) : undefined;
    try {
      const result = await raceSignal(
        runWithReceipt(m, s, i.sentence, {
          mode: ctx.mode ?? 'human',
          timeout: i.timeout,
          receipt: i.receipt !== false,
        }),
        ctx.signal,
      );
      // A dialog the step opened is the step's result state: the page waits, and is not read.
      const blocked = dialogLine(s);
      const counters = blocked ? undefined : await cap?.finish().catch(() => undefined);
      const body = {
        done: result.done,
        saved: result.saved,
        ...(counters ? { counters } : {}),
        ...(blocked ? { blocked } : {}),
      };
      if (!result.receipt) return body;
      const r = result.receipt;
      // Loaded here so this file and the route table do not import each other at startup.
      const routes = s.page && !blocked ? (await import('./phase70.ts')).ruleNote(s.page) : '';
      const line = `receipt ref=${r.ref ?? '-'} box=${r.box ?? '-'} changed=${r.changed}`;
      return [body, routes ? `${line} routes=${routes}` : line];
    } catch (e) {
      await cap?.finish().catch(() => {});
      throw e;
    }
  },
});

/** Answer the page's open dialog, as a person clicks OK or Cancel (and types into a prompt). */
export const dialogOp = defineOp({
  name: 'dialog',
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
    return { answered: i.answer, was: line };
  },
});
