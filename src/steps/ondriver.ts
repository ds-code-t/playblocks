// Step sentences run on any driver (browser or desktop) through the snapshot engine: each phrase
// finds its element in a fresh snapshot and acts by ref. Saved tests use it for desktop apps
// (apps are contexts like browsers) and the Workbench's `step` tool uses it for its
// sessions, so a phrase means the same thing in both places (AGENTS.md principle 17).
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { type Driver, resolveKeys } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import type { Description } from '../element-types/index.ts';
import { applyOverrides, query, Snapshot, thingQuery } from '../snapshot/index.ts';
import { recordEvent } from '../records/index.ts';
import { data } from '../data/index.ts';
import { references } from '../template/index.ts';
import { currentSettings } from '../settings/index.ts';
import { describeOperand } from './bind.ts';
import { withThresholds } from './capture.ts';
import { driverSurface } from './driveradapter.ts';
import { type DoKit, doerOf } from './doers.ts';
import { type DriverHost, type DriverState, finder, saidOf, tabNamed, within } from './finder.ts';
import { isCheck, parseSentence, said, type StepAction, underTheHood, word } from './grammar.ts';
import { holds, type Kept, type LoopSide, runPlan } from './loop.ts';
import type { IfItFails } from './modes.ts';
import { warnIfDistrusted } from './profiles.ts';
import './input.ts';
import './page.ts';
import './fields.ts';
import './flow.ts';
import './values.ts';
import './checks.ts';
import './outcomeverbs.ts';

export type { DriverHost, DriverState } from './finder.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface DriverRunOptions {
  mode?: 'human' | 'full';
  /** ms for waits and checks. */
  timeout?: number;
  /** ms a dialog phrase waits for a desktop dialog (the dialogWait setting; 3000). */
  dialogWait?: number;
  /** Resolve a value as written ({{templates}}); the Workbench passes values through as they are. */
  text?: (v: string) => string;
  /** Where a "save ... as" phrase keeps its value. */
  save?: (name: string, value: string, a: StepAction) => void;
  /** Where a "log ..." phrase's message goes (the step's reply lists them). */
  log?: (message: string) => void;
  state?: DriverState;
}

/** A host over a bare driver (tests, scripts): snapshots kept in memory, input given straight away. */
export function driverHost(driver: Driver, cwd = process.cwd(), page?: Page): DriverHost {
  const h: DriverHost = {
    driver,
    kind: driver.kind,
    cwd,
    page,
    async snap() {
      h.last = new Snapshot(withThresholds(applyOverrides(await driver.snapshot())));
      return h.last;
    },
    input: (fn) => fn(),
  };
  return h;
}

/** Run one sentence (or parsed phrases) on a driver, by the one loop. Returns the words done and the values saved. */
export async function runOnDriver(
  h: DriverHost,
  sentence: string | StepAction[],
  opts: DriverRunOptions = {},
): Promise<{ done: string[]; saved: Record<string, string> }> {
  const plan = typeof sentence === 'string' ? parseSentence(sentence) : { actions: sentence };
  const run = await onDriver(h, opts);
  const all = () => runPlan(plan.actions, run.side, opts.state ?? {});
  // The mode word in front of the line (`try click …`) says what its failure does.
  if ('ifItFails' in plan && plan.ifItFails) await run.side.guard(plan.ifItFails, all);
  else await all();
  return { done: run.done, saved: run.saved };
}

/** One phrase on a driver, in a line the page's loop runs (a desktop app in a test). */
export async function phraseOnDriver(
  h: DriverHost,
  a: StepAction,
  opts: DriverRunOptions = {},
): Promise<unknown> {
  return (await onDriver(h, opts)).side.phrase(a, opts.state ?? {});
}

/** The driver's side of the one loop: its phrases, its conditions and what it keeps as it goes. */
async function onDriver(
  h: DriverHost,
  opts: DriverRunOptions,
): Promise<{ side: LoopSide<DriverState>; done: string[]; saved: Record<string, string> }> {
  const mode = opts.mode ?? 'human';
  const timeout = opts.timeout ?? 5000;
  const T = (v: string | undefined) => (v === undefined ? '' : opts.text ? opts.text(v) : v);
  /** The place the phrase in progress runs in: what a context scoped, what `it` is. */
  let st: DriverState = opts.state ?? {};
  const done: string[] = [];
  const saved: Record<string, string> = {};
  const find = finder(h, { mode, timeout, state: () => st, fill: T });
  const { words, desc, matchAll, target, each } = find;
  const surface = driverSurface(h, find);
  /** What the phrase before gave (`it`). */
  let it: unknown;
  const kit: DoKit = {
    surface,
    mode,
    timeout,
    failSoftly(a, err) {
      if (a.ifItFails !== 'soft') return false;
      recordEvent({ type: 'soft-failure', message: err.message });
      opts.log?.(`soft failure: ${err.message}`);
      return true;
    },
    holds: (a) => holds(a, side, st),
    unfilled: (v) => references(T(v)).map((r) => `{{${r.raw}}}`),
    text: T,
    value: T,
    path: (p) => resolve(h.cwd, p),
    it: () => it,
    keep(a, v) {
      const kept = typeof v === 'string' ? v : JSON.stringify(v);
      saved[a.saveAs!] = kept;
      opts.save?.(a.saveAs!, kept, a);
    },
    forget(name) {
      delete saved[name];
    },
    say(level, msg) {
      recordEvent({ type: 'log', level: level as 'info', msg });
      opts.log?.(msg);
    },
  };
  const key = (k: string) => {
    return surface.input(undefined, { keys: k });
  };
  /** A phrase of the driver's own: a doer, or one the driver does its own way. */
  const phrase = async (a: StepAction): Promise<unknown> => {
    // Named under the hood: allowed in human mode, and noted in the run log.
    const hood = mode === 'human' ? underTheHood(a) : undefined;
    if (hood) {
      recordEvent({ type: 'log', level: 'info', msg: `under the hood: names ${hood}` });
      warnIfDistrusted(hood);
    }
    // The network, the clock, passkeys, the Browser's storage, downloads and kept pictures are the
    // browser runner's.
    if (a.net || a.clock || a.passkey || a.browserOp || a.download || a.kept)
      throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in a browser`);
    // A count check in the grammar's words, on the snapshot.
    if (a.lex?.check && isCheck(a) && (await lexCount(a))) {
      done.push(a.word);
      return undefined;
    }
    // Accepting, dismissing and answering a Dialog are its answers, done one way.
    const doer = a.dialog ? undefined : doerOf(a);
    if (doer) {
      it = await doer(a, kit);
      done.push(a.level !== undefined ? `log: ${T(a.value)}` : a.word);
      return it;
    }
    await own(a);
    done.push(a.word);
    return undefined;
  };
  /** A failure slot on a live session: a soft failure is a line in the run log, a try gives false. */
  const guard = async (how: IfItFails, fn: () => Promise<unknown>): Promise<Kept> => {
    try {
      return { ok: true, value: await fn() };
    } catch (e) {
      if (how === 'stop') throw e;
      const { message } = e as Error;
      recordEvent({ type: how === 'soft' ? 'soft-failure' : 'attempt-failed', message });
      opts.log?.(`${how === 'soft' ? 'soft failure' : 'did not work'}: ${message}`);
      return { ok: false };
    }
  };
  const side: LoopSide<DriverState> = {
    phrase: (a, c) => {
      st = c;
      return phrase(a);
    },
    async check(cond, c) {
      st = c;
      try {
        await doerOf({ ...cond, word: word('ensure') })!(
          { ...cond, word: word('ensure') },
          { ...kit, timeout: 0 },
        );
        return true;
      } catch (e) {
        const code = (e as PbError).code;
        if (code === 'E_ASSERT' || code === 'E_TIMEOUT' || code === 'E_NOT_FOUND') return false;
        throw e;
      }
    },
    attempt: (a, c) => side.phrase(a, c),
    truth: (a) => {
      const v = T(a.value);
      if (a.truth === 'value' || a.truth === 'resolved') return v !== '';
      if (a.truth === 'novalue') return v === '';
      const t = !/^(|false|no|0)$/i.test(v.trim());
      return a.truth === 'false' ? !t : t;
    },
    soft: (err) => recordEvent({ type: 'soft-failure', message: err.message }),
    decided(a, held) {
      const said = a.word === 'else' && (a.cond || a.works || a.truth || a.chain) ? 'else if' : a.word;
      recordEvent({ type: 'condition', text: said, holds: held });
      done.push(`${said}:${held ? 'held' : 'not held'}`);
    },
    passedOver(a, _c, yes) {
      if (yes) done.push(`skipped ${a.word}`);
    },
    enter: (c) => ({ ...c }),
    leave() {},
    keep(name, v) {
      saved[name] = typeof v === 'string' ? v : JSON.stringify(v);
      opts.save?.(name, saved[name], { word: 'save', saveAs: name } as StepAction);
    },
    guard,
    async eachContext(many, c, rest) {
      st = c;
      const each1 = { word: 'in', target: many } as StepAction;
      await each(each1, { ...many, every: true, plural: false }, (n) =>
        rest({ ...c, scope: `ref=${n.ref}`, prev: undefined }),
      );
    },
    async repeatEach(a, c, body) {
      st = c;
      const e = a.each!;
      if (e.need === 'no') {
        recordEvent({ type: 'log', level: 'info', msg: `${e.what}: no ${e.what} runs nothing` });
        return;
      }
      const d = a.lex?.query?.kind === 'thing' ? describeOperand(a.lex.query) : undefined;
      if (d === undefined)
        throw new PbError('E_UNSUPPORTED', `repeating for each ${e.what} runs in a test`, {
          possibleCause:
            'this may be because the members are values, which a live session does not hold, or are found by the lexicon',
        });
      const q = thingQuery(d);
      const scoped = st.scope ? within(st.scope, q) : q;
      const nodes = await matchAll(await h.snap(), scoped);
      if (!nodes.length && e.need === 'every')
        throw new PbError('E_NOT_FOUND', `for every ${e.what}: there is nothing to repeat for`, {
          possibleCause: `this may be because "every" needs at least one; "for any ${e.what}" is the form that allows none`,
        });
      for (const [k, n] of nodes.entries()) {
        side.pass(k + 1);
        await body?.(
          e.context || e.as
            ? { ...c, scope: `ref=${n.ref}`, prev: `ref=${n.ref}` }
            : { ...c, prev: `ref=${n.ref}` },
        );
      }
    },
    pass: (k) => data.set('$loop', k),
    inBody: (c) => c,
    async ahead(a, next) {
      // "click X, then accept the Dialog": the answer is set before the click, so the dialog the
      // click opens is answered the moment it opens (as a test run does).
      if (next.dialog && !a.dialog && h.kind !== 'desktop') {
        h.armed = { action: next.dialog, text: next.value !== undefined ? T(next.value) : undefined };
        (next as { preArmed?: boolean }).preArmed = true;
      }
      return false;
    },
    async after(a) {
      if (h.armed && !a.dialog) await answerDialog();
    },
    times(t) {
      const n = Number(T(t));
      if (!Number.isInteger(n) || n < 0) throw new PbError('E_INPUT', `"${t}" is not a number of times`);
      return n;
    },
  };
  return { side, done, saved };

  /** A phrase the driver does its own way (contexts, switching, outcome verbs, a Dialog, waits, checks). */
  async function own(a: StepAction): Promise<void> {
    const doing = a.dialog ? 'answer' : a.word;
    switch (doing) {
      case 'in':
        if (a.contexts) throw new PbError('E_UNSUPPORTED', 'a list of contexts runs only in a browser');
        st.scope = words(a.target!);
        st.prev = undefined;
        break;
      case 'switch to':
        // Tabs inside an app (Notepad's tabs on Windows 11): click the tab, as a person does.
        if (a.kind === 'tab' && a.value !== undefined) {
          const n = await target(tabNamed(T(a.value)));
          await surface.input(n, { pointer: 'press' });
          break;
        }
        if (a.kind === 'tab' && a.tab) {
          await key(a.tab === 'previous' ? 'Control+Shift+Tab' : 'Control+Tab');
          break;
        }
        throw new PbError(
          'E_UNSUPPORTED',
          `"${a.word}" to a ${a.kind ?? 'window'} is not a step inside an app`,
        );
      case 'close':
      case 'dismiss':
        // An app's own window by its name: its Close button, as a person closes it.
        if (a.kind === 'window' && a.value !== undefined && h.kind === 'desktop') {
          await phrase({
            ...a,
            kind: 'element',
            value: undefined,
            target: {
              exact: true,
              states: [],
              context: [],
              text: T(a.value),
              category: 'Window',
              // "close the 1st \"Calculator\" Window" parses the ordinal as index.
              // Dropping it matches every window of that name.
              ...(a.index !== undefined ? { ordinal: a.index } : {}),
            } as Description,
          });
          break;
        }
        if (a.kind === 'tab') {
          if (a.value !== undefined) {
            const n = await target(tabNamed(T(a.value)));
            await surface.input(n, { pointer: 'press' });
          }
          await key(resolveKeys('Close tab') ?? 'Control+W');
          break;
        }
        throw new PbError('E_UNSUPPORTED', `closing a ${a.kind ?? 'window'} is not a step inside an app`);
      case 'answer':
        // A browser's own dialogs: a saved test's page handler answers them (pb()). On a live session
        // the answer is armed on the host, and the agent's step answers the next page dialog the
        // moment it opens. An open dialog is answered with `dialog`.
        if (h.kind !== 'desktop') {
          // The dialog open now (answered by the host before the sentence ran), the one the phrase
          // before opened (armed before it), or one that opens within the step's wait.
          if (h.answeredEarly) {
            h.answeredEarly = false;
            break;
          }
          if (!(a as { preArmed?: boolean }).preArmed)
            h.armed = { action: a.dialog!, text: a.value !== undefined ? T(a.value) : undefined };
          const end = Date.now() + timeout;
          while (h.armed && Date.now() < end) await sleep(100);
          if (h.armed) {
            h.armed = undefined;
            throw new PbError('E_NOT_FOUND', `no dialog opened to ${a.dialog}`, {
              possibleCause:
                'this may be because the step that opens it goes after the answer; it goes before the answer, in the same sentence: click the "Delete" Button, then accept the Dialog',
            });
          }
          break;
        }
        h.armed = { action: a.dialog!, text: a.value !== undefined ? T(a.value) : undefined };
        // A dialog already open is answered now; otherwise the step waits for one and fails when
        // none shows.
        if (await dialogOpen()) await answerDialog();
        else if (a.now) {
          await answerDialog();
          if (h.armed) {
            h.armed = undefined;
            throw new PbError('E_NOT_FOUND', `no dialog is open to ${a.dialog}`, {
              possibleCause:
                'this may be because nothing opened one: the step that opens it goes before the answer, in the same sentence',
            });
          }
        }
        break;
      case 'wait for': {
        if (a.ms !== undefined) {
          await sleep(a.ms);
          break;
        }
        const d = a.loading ? 'css=[aria-busy="true"], [role="progressbar"], .loading, .spinner' : desc(a);
        const gone = a.loading || a.gone;
        const end = Date.now() + (a.timeout ?? timeout);
        for (;;) {
          const hits = query(await h.snap(), d, { mode });
          if (gone ? hits.length === 0 : hits.length > 0) break;
          if (Date.now() > end)
            throw new PbError('E_TIMEOUT', `"${saidOf(d)}" did not ${gone ? 'disappear' : 'appear'}`);
          await sleep(200);
        }
        break;
      }
      case 'open':
        throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in tests (pb())`);
      default:
        throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in a browser`);
    }
  }

  /**
   * A count check in the locked grammar on a driver (the Rows count is checked here): true when it
   * was one and held, false when it is not a count check.
   */
  async function lexCount(a: StepAction): Promise<boolean> {
    const c = a.lex!.check!;
    if (c.subject.kind !== 'thing' || c.subject.vtype !== 'count' || c.claim.kind !== 'couple') return false;
    const { compareValues } = await import('../lexicon/index.ts');
    const d = describeOperand({ ...c.subject, vtype: undefined, countAfter: undefined });
    if (!d) throw new PbError('E_UNSUPPORTED', `"${said(a)}" runs in a test`);
    const described = thingQuery(d);
    const want = c.claim.object.kind === 'value' ? Number(c.claim.object.text) : Number.NaN;
    const end = Date.now() + (opts.timeout ?? currentSettings().waitTime ?? 5000);
    for (;;) {
      const n = query(await h.snap(), described, { mode }).length;
      const holds = compareValues(c.claim.is ? 'is' : c.claim.word, n, want) !== !!c.claim.not;
      if (holds) return true;
      if (Date.now() > end) throw new PbError('E_ASSERT', `${said(a)}: there are ${n}`);
      await sleep(200);
    }
  }

  /**
   * A desktop dialog is a window inside the app's tree: once the phrase after "accept the next
   * Dialog" is done, wait briefly for one, type the answer if asked, and press Enter (accept) or
   * Escape (dismiss). No dialog in that time leaves the answer armed for the next phrase.
   */
  async function dialogOpen(): Promise<boolean> {
    return h.kind === 'desktop' && query(await h.snap(), 'Dialog', { mode }).length > 0;
  }

  async function answerDialog(): Promise<void> {
    if (h.kind !== 'desktop') return;
    const arm = h.armed!;
    const end = Date.now() + (opts.dialogWait ?? 3000);
    for (;;) {
      const hit = query(await h.snap(), 'Dialog', { mode }).at(-1);
      if (hit) {
        h.armed = undefined;
        const typed = arm.text;
        if (typed !== undefined) await surface.input(undefined, { text: typed, how: 'type' });
        await key(arm.action === 'accept' ? 'Enter' : 'Escape');
        return;
      }
      if (Date.now() > end) return;
      await sleep(200);
    }
  }
}
