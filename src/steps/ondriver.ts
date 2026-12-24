// Step sentences run on any driver (browser or desktop) through the snapshot engine: each phrase
// finds its element in a fresh snapshot and acts by ref. Saved tests use it for desktop apps
// (apps are contexts like browsers) and the Workbench's `step` tool uses it for its
// sessions, so a phrase means the same thing in both places (AGENTS.md principle 17).
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { type Driver, inOneGo, resolveKeys, withHands } from '../driver/index.ts';
import type { BrowserDriver } from '../driver-browser/index.ts';
import { later, mayRun, PbError, valueReplied } from '../registry/index.ts';
import type { Description } from '../element-types/index.ts';
import { allOfIt, type Operand, rangeOf, textOf } from '../lexicon/index.ts';
import { currentSettings, reachOf, runReachOf, setSettings, type SettingsPatch } from '../settings/index.ts';
import { applyOverrides, type LookMode, type Query, query, type SNode, Snapshot } from '../snapshot/index.ts';
import { recordEvent, unfilledDetail } from '../records/index.ts';
import { currentScope, EndSignal, maskError, runInScope, type Scope } from '../data/index.ts';
import { maskText, maskValue } from '../template/index.ts';
import { type Answer, Answers, noDialog, readyAll, unspoken } from './answers.ts';
import { betweenPhrases } from './between.ts';
import { stillLooks, withThresholds } from './capture.ts';
import { canvasTextOn, recordCanvasText } from './canvastext.ts';
import { chooseIn } from './choose.ts';
import { contextsOf } from './contexts.ts';
import { driverSurface } from './driveradapter.ts';
import { type DoKit, doerOf, testSide } from './doers.ts';
import {
  type DriverHost,
  type DriverState,
  type Finder,
  type FinderOptions,
  finder,
  itIn,
  noIt,
  picked,
  tabNamed,
} from './finder.ts';
import { appOf, frameOn, HeldNode, heldQuery, placesOf, placesStay } from './held.ts';
import {
  asksValues,
  currentIt,
  elementsGiven,
  type Gave,
  gaveBy,
  gaveOr,
  onlyPlaces,
  onThing,
  withValues,
} from './itvalue.ts';
import {
  askingOn,
  lexFound,
  lexMembers,
  membersNow,
  lexPhrase,
  type LexPlace,
  type PageNode,
  stepEvaluator,
  truthHere,
  withGiven,
} from './lexrun.ts';
import {
  endsDialog,
  givesInput,
  isCheck,
  listOf,
  type Plan,
  said,
  type StepAction,
  type Target,
  targetLabel,
  underTheHood,
  waitsForValue,
  word,
} from './grammar.ts';
import { givesName, workOutGiven } from './givenline.ts';
import { onEachHeld } from './inownwords.ts';
import { pathOf } from './input.ts';
import { browserNeeds } from './levels.ts';
import { needsOne, refuseFewer, refusePluralOfOne, tooFew } from './tally.ts';
import { inTurn, turnsOn } from './turns.ts';
import { firstShown, type ListPlace, oneMeant, overList, waitForThings, waitShown } from './lists.ts';
import {
  doesNotHold,
  holds,
  type Kept,
  keepWent,
  type LoopSide,
  doneInNone,
  needOf,
  noneForEvery,
  runPlan,
  startPass,
  firstOf,
  storedItems,
  switchedOn,
} from './loop.ts';
import type { Loop } from './passes.ts';
import { fromHere } from './session.ts';
import { actAs, needActing } from './users.ts';
import type { IfItFails } from './modes.ts';
import { windowHolds } from './given.ts';
import { ofWindow, somewhereIn } from './pictured.ts';
import { keptPart, keptWindow } from './maskshot.ts';
import { nthOf, numberPhrases } from './nth.ts';
import { keepNamed, type NamePlace, namesPlace, type ToName, toName, wordsAfter } from './nameas.ts';
import {
  atKept,
  findNamedNode,
  type FindingNamed,
  type FindsKept,
  heldInApp,
  keepPlace,
  lookedFrom,
  type Member,
  memberNow,
  namedBy,
  namedTarget,
  type NamedTarget,
  keptNode,
  lineOnSession,
  nameKept,
  namedNow,
  namesHere,
  savingOver,
} from './named.ts';
import { itUntold } from './them.ts';
import { needDefinitions, warnIfDistrusted } from './profiles.ts';
import { maskLine, maskUnread } from './readas.ts';
import { outsideOf } from './outside.ts';
import { copyOf } from './seen.ts';
import { refuseOutOfView, staysStill, withoutScroll } from './still.ts';
import { readStep, slotKit } from './slots.ts';
import { inItsTime, lengthSaid, refuseUnsaved, waitForValue } from './valuewait.ts';
import './input.ts';
import './page.ts';
import './fields.ts';
import './customrun.ts';
import './flow.ts';
import './values.ts';
import './checks.ts';
import './outcomeverbs.ts';

export type { DriverHost } from './finder.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A phrase standing for a thing alone, to find it by. */
const finding = (t: Target): StepAction => ({ word: 'find', target: t }) as StepAction;

type LookElsewhere = NonNullable<Parameters<typeof stepEvaluator>[4]>;

interface DriverRunOptions {
  mode?: 'human' | 'full';
  /** How its phrases look for a thing, where that is not as the mode says: one that falls back. */
  looks?: LookMode;
  /** ms for waits and checks; none: the setting waitTime, 5000 where nothing sets it. */
  timeout?: number;
  /** The scope that runs the line: its saves go there and its references are read from there (the one in force when not given). */
  scope?: Scope;
  /** Settings for this line alone, under what is in force where it runs. */
  settings?: SettingsPatch;
  /** Hears what the line let pass: a soft failure, a step tried that did not work, a reference with no value. */
  noted?: (message: string) => void;
  /** Hears each phrase of the line that ran, in turn. */
  ran?: (phrase: PhraseRan) => void;
  /** Hears each element a phrase is about to act on, in the look it was found in. */
  acts?: (found: PageNode) => void;
  state?: DriverState;
  /** What a test gives its phrases in an app, as on its page. */
  kit?: TestKit;
  /** The kept things a line names, by their references, as the page of a moment before holds them. */
  stood?: ReadonlyMap<string, HeldNode>;
  /** The evaluator of another browser or app of the test, which a session has none of; undefined where the line is there. */
  elsewhere?: (at: readonly object[]) => ReturnType<LookElsewhere> | undefined;
  /** Told of what a person sees nothing of and full mode finds (`FinderOptions.unseen`). */
  unseen?: FinderOptions['unseen'];
  /** What a run is passed that is in another browser or app of the test; undefined where it is here. */
  handed?: (from: StepAction) => Promise<unknown> | undefined;
}

/** How a test's phrases read, keep and say values, and what only a test reaches: the same on its page and in an app. */
export type TestKit = Omit<DoKit, 'surface' | 'mode' | 'timeout' | 'copies' | 'lines' | 'handed'>;

/** A host over a bare driver (tests, scripts): snapshots kept in memory, input given straight away. */
export function driverHost(driver: Driver, cwd = process.cwd(), page?: Page): DriverHost {
  const read = async () => {
    const read = await driver.snapshot();
    h.last = new Snapshot(withThresholds(applyOverrides(read)));
    windowHolds(appOf(h), h.last);
    return h.last;
  };
  const h: DriverHost = {
    driver,
    kind: driver.kind,
    cwd,
    page,
    snap: page
      ? stillLooks({
          page,
          read,
          shadow: () => (driver as BrowserDriver).lastShadow,
          latest: () => h.last,
        })
      : read,
    input: (fn, button) => withHands(page ?? driver, fn, button),
  };
  return h;
}

/** The part of an app's picture an element is in, with room around it, kept inside the picture. */
async function partOf(png: Buffer, b: NonNullable<SNode['box']>, around: number): Promise<Buffer> {
  const { crop, decodePng, encodePng } = await later(() => import('../select/index.ts'));
  const img = decodePng(png);
  const x = Math.min(Math.max(0, Math.round(b.x - around)), img.width - 1);
  const y = Math.min(Math.max(0, Math.round(b.y - around)), img.height - 1);
  const w = Math.max(1, Math.min(Math.round(b.w + 2 * around), img.width - x));
  const h = Math.max(1, Math.min(Math.round(b.h + 2 * around), img.height - y));
  return encodePng(crop(img, x, y, w, h));
}

/** What only a browser has: the network, the clock, passkeys, its storage, downloads and kept pictures. */
const browserOnly = (a: StepAction): boolean =>
  !!(a.net || a.clock || a.passkey || a.browserOp || a.download || a.kept);

/** The words that have no doer and a driver does itself, each with what of the word it does. */
const OWN = new Map<string, (a: StepAction) => boolean>([
  [word('in'), (a) => !a.app && a.kind !== 'browser'],
  [word('switch to'), (a) => a.kind === 'tab'],
  [word('close'), (a) => a.kind === 'tab' || a.kind === 'window'],
  [word('dismiss'), (a) => a.kind === 'tab' || a.kind === 'window'],
  [word('wait for'), (a) => !a.stepState],
  [word('take a screenshot'), () => true],
]);

/** The refusal of a line that goes to another browser, tab or app than the session's. */
const oneBrowser = (what: string): PbError =>
  new PbError('E_UNSUPPORTED', `${what} runs in a test (pb()): a session is one browser or app`);

/** Whether a context stays in the app or the page it stands in: another Browser or App is the test's to go to. */
const doneHere = (a: StepAction): boolean => a.word !== word('in') || !!OWN.get(a.word)!(a);

/**
 * Whether a phrase is done in the app in focus, when one is: its word has a doer, or the driver does
 * it itself. What only a browser has, and moving to another browser or app, is the test's own.
 */
export const doneInApp = (a: StepAction): boolean =>
  !browserOnly(a) && (!!a.dialog || !!doerOf(a) || !!OWN.get(a.word)?.(a));

/** A line read, what it says itself is a secret known as one before it runs, as in a test. */
function masked(sentence: string): Plan {
  let plan: Plan;
  try {
    plan = readStep(sentence);
  } catch (e) {
    maskUnread(sentence);
    throw e;
  }
  maskLine(sentence, plan);
  return plan;
}

/** The surface over what a finder finds, where the line stands; one gone since it was found is kept as it was then. */
const surfaceOn = (
  h: DriverHost,
  find: Finder,
  place: () => DriverState,
  timeout: number,
  noted?: (said: string) => void,
  full?: boolean,
) =>
  driverSurface(
    h,
    {
      ...find,
      kept: async (n, words, type) =>
        keptNode(h, find.there(n) ?? { snap: h.last!, node: n }, words, keepPlace(place()), type),
    },
    timeout,
    noted,
    full,
  );

/** Choose options of the list an element is, or opens, as the step `select` does. */
export async function chooseOn(h: DriverHost, n: SNode, values: string[]): Promise<void> {
  const timeout = currentSettings().waitTime ?? 5000;
  const find = finder(h, { mode: 'human', timeout, state: () => ({}) });
  await inOneGo(() => chooseIn(n, values, { surface: surfaceOn(h, find, () => ({}), timeout), timeout }));
}

/** A phrase of a line that ran, by its number in the line; an if or an else, and whether it held. */
export interface PhraseRan {
  nth: number[];
  branch?: 'if' | 'else';
  held?: boolean;
}

/** Run one sentence (or parsed phrases) on a driver, by the one loop. Returns the words done and the values saved. */
export async function runOnDriver(
  h: DriverHost,
  sentence: string | StepAction[],
  opts: DriverRunOptions = {},
): Promise<{ done: string[]; saved: Record<string, string> }> {
  const scope = opts.scope ?? currentScope();
  /** The line's own settings are in force from its reading on: a profile it names says which words there are. */
  const under = (at: Scope): Scope => {
    if (opts.settings) setSettings(at, opts.settings, 'the call');
    return at;
  };
  return runInScope(scope, async () => {
    try {
      const plan = runInScope(opts.settings ? under(scope.child('step', 'the call')) : scope, () => {
        // A line may read what the project defines before anything is looked for on the page.
        needDefinitions(h.cwd);
        return typeof sentence === 'string' ? masked(sentence) : { actions: sentence };
      });
      if ('reading' in plan) numberPhrases(plan);
      // What it saves to the step ends with it, as in a test. What it names stays for the lines after it.
      const line = under(lineOnSession(scope, typeof sentence === 'string' ? maskText(sentence) : 'a line'));
      return await runInScope(line, async () => {
        const run = onDriver(h, { ...opts, scope });
        const all = () => runPlan(plan.actions, run.side, opts.state ?? {});
        // The mode word in front of the line (`try click …`) says what its failure does.
        if ('ifItFails' in plan && plan.ifItFails) await run.side.guard(plan.ifItFails, all);
        else await all();
        return { done: run.done, saved: run.saved };
      });
    } catch (e) {
      maskError(e);
      throw e;
    }
  });
}

/** One phrase on a driver, in a line the page's loop runs (a desktop app in a test). */
export function phraseOnDriver(h: DriverHost, a: StepAction, opts: DriverRunOptions = {}): Promise<unknown> {
  return onDriver(h, opts).side.phrase(a, opts.state ?? {});
}

/** What the evaluator reads in an app, and how what a phrase found there is named, for the page's loop. */
export function lookOnDriver(
  h: DriverHost,
  opts: DriverRunOptions = {},
): Pick<OnDriver, 'ev' | 'every' | 'it' | 'name' | 'theirs'> {
  return onDriver(h, opts);
}

interface OnDriver {
  side: LoopSide<DriverState>;
  /** The evaluator over what the finder finds, in the place the options' state gives. */
  ev: ReturnType<typeof stepEvaluator>;
  /** Every element a thing names now, in one frame. */
  every(t: Target): Promise<{ snap: Snapshot; nodes: SNode[] }>;
  /** What `it` is in the place the options' state gives, one or several, each kept as it is now. */
  it(words: Gave['words']): Promise<unknown>;
  /** What a loop over `them` goes through in that place. */
  theirs: Finder['theirs'];
  /** Keep what a phrase found under the name it gives (`… as "b"`). */
  name(a: StepAction, c: DriverState): Promise<void>;
  done: string[];
  saved: Record<string, string>;
}

/** What a line did so far: the words done and the values saved. */
interface LineSoFar {
  done: string[];
  saved: Record<string, string>;
}

/** What the names of phrases go to, found before their action, which may take it away: of a set, the last one's. */
const foundBefore = new WeakMap<object, ToName<PageNode>>();

/** Whether a phrase says which tab: by its words, or by its place. */
const saysTab = (a: StepAction): boolean => a.value !== undefined || !!a.tab || a.index !== undefined;

/** The driver's side of the one loop: its phrases, its conditions and what it keeps as it goes. */
function onDriver(
  h: DriverHost,
  opts: DriverRunOptions,
  line: LineSoFar = { done: [], saved: {} },
): OnDriver {
  const mode = opts.mode ?? 'human';
  const looks = opts.looks ?? mode;
  /** How long its phrases wait: as the line says, else as the setting stands when the line, or a phrase of it, begins. */
  const timeNow = () => opts.timeout ?? currentSettings().waitTime ?? 5000;
  const timeout = timeNow();
  /** The place the phrase in progress runs in: what a context scoped, what `it` is. */
  let st: DriverState = opts.state ?? {};
  /** Where the line is, while a phrase is where its own thing says. */
  let ofLine: DriverState | undefined;
  const { done, saved } = line;
  /** The place the line starts in: the Default Context. */
  const started: DriverState = { scope: st.scope, with: st.with, apart: st.apart };
  const tell = (message: string) => opts.noted?.(maskText(message));
  const softly = (err: Error) => {
    recordEvent({ type: 'soft-failure', message: err.message });
    tell(`soft failure: ${err.message}`);
  };
  // On a session no group is around a line, but what its lines share.
  const places = { line: currentScope(), group: opts.scope ?? currentScope() };
  const slots = slotKit(places, (how, unfilled) => tell(`unfilled: ${unfilledDetail(how, unfilled)}`));
  const T = opts.kit?.text ?? slots.text;
  /** The answers ready for a page's dialogs, on this session. */
  const answers = (h.answers ??= new Answers());
  const answerOf = (a: StepAction): Answer => ({
    by: h,
    action: a.dialog!,
    text: a.value !== undefined ? T(a.value) : undefined,
  });
  /** The phrase in progress. */
  let doing: StepAction | undefined;
  const find = finder(h, {
    mode: looks,
    timeout,
    state: () => st,
    fill: T,
    reveal: () => (doing && staysStill(doing) ? withoutScroll() : currentSettings().reveal),
    ...(opts.unseen ? { unseen: opts.unseen } : {}),
  });
  const { words, matchAll, target } = find;
  const each: Finder['each'] = async (a, thing, visit) => {
    if (staysStill(a)) refuseOutOfView(a, await find.now(a, thing), h);
    return find.each(a, thing, visit);
  };
  const surface = surfaceOn(
    h,
    {
      ...find,
      each: (a, thing, visit) =>
        each(a, thing, async (n) => {
          const found = { snap: h.last!, node: n };
          await nameBefore(a, found);
          opts.acts?.(found);
          await visit(n);
          if (a.turn) a.turn.did = true;
        }),
    },
    () => st,
    timeout,
    (msg) => {
      recordEvent({ type: 'log', level: 'info', msg });
      tell(msg);
    },
    mode === 'full',
  );
  /** What the phrase in progress said in the log, and what it says of itself in the reply. */
  let logged = '';
  let replied: string | undefined;
  const kit: DoKit = {
    mode,
    timeout,
    failSoftly(a, err) {
      if (a.ifItFails !== 'soft') return false;
      softly(err);
      return true;
    },
    holds: (a) => holds(a, side, st),
    ...slots,
    path: (p) => resolve(h.cwd, p),
    it: () => currentIt(),
    keep(a, v, read) {
      const save = () => slots.keep(a, v, read);
      if (a.saveHow?.mode || a.saveTo === 'step' || a.saveTo === 'ledger') save();
      else savingOver(a.saveAs!, save);
      noteSaved(a.saveAs!, v);
    },
    forget(name) {
      slots.forget(name);
      delete saved[name];
    },
    say(level, msg) {
      logged = msg;
      recordEvent({ type: 'log', level: level as 'info', msg });
    },
    reply(msg) {
      replied = msg;
    },
    ...opts.kit,
    // In a test's app the line keeps what its phrases give, but on the lines of a verb's own way.
    gave: () => (opts.kit && !st.gave ? opts.kit.gave() : gaveHere()),
    surface,
    handed: (from) => opts.handed?.(from) ?? does(from),
    async lines(lines, it) {
      // A condition, a place and a loop in a line have a place of their own, which ends with them.
      const here = st;
      let last: unknown;
      try {
        for (const l of lines) {
          st = here;
          await it?.();
          // On every line of a verb's own way `it` is the element it acts on.
          if (it) st.gave = {};
          last = await runPlan(readStep(l).actions, side, st);
        }
        return last;
      } finally {
        st = here;
        if (it) st.gave = undefined;
      }
    },
  };
  /** The reply says what was kept, how a long value begins and how long it is; a secret as it is masked everywhere. */
  const noteSaved = (name: string, v: unknown) => {
    saved[name] = valueReplied(maskValue(v));
  };
  /** The element or elements `it` is here, as something given: each kept as it is when it is asked for. */
  const itsThing = (words?: Gave['words']): Gave | undefined => {
    const state = { ...st };
    return state.prev ? { words, thing: () => onDriver(h, { ...opts, state }).it(words) } : undefined;
  };
  /** What the phrase before gave, else the element whose steps these are. */
  const gaveHere = (): Gave | undefined => (st.gave && Object.keys(st.gave).length ? st.gave : itsThing());
  const key = (k: string) => {
    return surface.input(undefined, { keys: k });
  };
  const itHere = itIn(h, () => st);
  /** An element found, as a query: what `it`, or a scope, is after the evaluator or a name found it. */
  const itself = ({ snap, node }: PageNode): Query => heldQuery(new HeldNode(h, snap, node));
  const elsewhere: LookElsewhere = async (at) => {
    const there = await opts.elsewhere?.(at);
    if (there) return there;
    // A session has one place, and in it the one where the line started and the one where it is.
    const leads = at as readonly StepAction[];
    if (!leads.every((x) => x.asStarted)) throw oneBrowser(`what "${leads.map(said).join(', ')}" names`);
    const state = { ...(leads.length ? started : (ofLine ?? st)) };
    return onDriver(h, { ...opts, elsewhere, state }).ev;
  };
  /** The lexicon's evaluator over what this session's finder finds. */
  const ev = stepEvaluator(
    async () => ({ find, host: h }),
    async () => {
      if (!st.prev && !h.past) throw noIt();
      const there = await find.held();
      // Asked of the past, one that was not there yet is none of them.
      if (h.past) return { there, gone: 0 };
      const nodes = there.map((n) => n.node);
      const may = find.mayBe(nodes);
      if (may) throw itUntold(may);
      return { there, gone: find.gone(nodes) };
    },
    {
      // In a page as it stood one that is not there never comes.
      timeout: () => (opts.stood ? 0 : timeout),
      async named(v, alone) {
        const ref = namedBy(v);
        if (!ref) return undefined;
        const { stood } = opts;
        if (!stood) return namedNow(ref, () => named(ref, { wait: 0, alone }));
        const snap = h.last!;
        return namedNow(
          ref,
          async () =>
            stood
              .get(v.text)
              ?.in(snap)
              .map((node) => ({ snap, node }))[0],
        );
      },
    },
    outsideOf({ where: () => surface.where() }),
    elsewhere,
    () => h.lastDialog?.now,
  );
  /** How the evaluator's lines run here. */
  const lexed = (a: StepAction): LexPlace => ({
    ev,
    kit,
    async on(b, n) {
      if (a.nameAs && !foundBefore.has(a.nameAs)) await nameBefore(a);
      st.prev = itself(n);
      return does(b);
    },
    turns: async (found, named) => turnsOn(h, found, timeout, named),
    drag(b, from, to) {
      if (from) st.prev = itself(from);
      // Where it is now: the page may have drawn it anew while what is dragged was waited for.
      const onto = new HeldNode(h, to.snap, to.node);
      return surface.each(b, { it: true }, (hit) =>
        surface.drag(hit, onto.in(h.last!)[0] ?? to.node, pathOf(b)),
      );
    },
    // Each held by the frame it was found in: the things of a list may be of a look each.
    them: (found) => itHere.itIs(found.map(itself)),
    ...itHere,
    kept: async (n, words, member, type) => keptNode(h, n, words, keepPlace(st, member), type),
    idle: (why) => recordEvent({ type: 'noAction', text: said(a), why }),
  });
  /** How a list of things, and a wait for one of several, are looked for here. */
  const lists: ListPlace = {
    ...itHere,
    timeout,
    one: (a) => does(a),
    holds: (a) => side.check(a, st),
    async first(ts, every) {
      const snap = await h.snap();
      return firstShown(ts, !!every, itHere, async (thing, keep) => {
        const q = words(thing);
        // What is to go is gone once no person sees it, whatever the mode.
        const nodes = picked(q, await matchAll(snap, q, keep ? looks : 'human'));
        if ('it' in thing) return !!nodes.length && !find.gone(nodes);
        if (keep) oneMeant(thing, nodes.length);
        if (keep && nodes.length) find.them(nodes);
        return !!nodes.length;
      });
    },
    failSoftly: (a, err) => kit.failSoftly(a, err),
  };
  /** The element a name stands for: itself, or what its description finds where it was looked for. */
  const named = (ref: NamedTarget, { wait = timeout, alone }: FindingNamed = {}): Promise<PageNode> => {
    const look = async (what: Target | Member, place: DriverState) => {
      if ('of' in what) {
        const here = st;
        st = place;
        try {
          return await memberNow(what, ev, wait);
        } finally {
          st = here;
        }
      }
      const there = finder(h, { mode: looks, timeout: wait, state: () => place, fill: T });
      const node = await there.target(there.desc(finding(what), what));
      return { snap: h.last!, node };
    };
    return findNamedNode(ref, h, look, { wait, ...(alone ? { alone } : {}) });
  };
  const holdNamed = async (ref: NamedTarget, wait?: number): Promise<HeldNode> => {
    const n = await named(ref, { wait });
    return new HeldNode(h, n.snap, n.node);
  };
  const keptHere: FindsKept = { timeout, named: holdNamed };
  /** A phrase, wherever its thing is named: a list, a named element, what the evaluator reads, or plain words. */
  async function does(a: StepAction): Promise<unknown> {
    // It runs nothing: nothing is looked for yet.
    if (a.define) return givesName(a);
    if (asksValues(a))
      return withValues(
        a,
        askingOn(a, kit.gave(), () => lexed(a)),
        () => does(a),
      );
    if (a.noAction) return recordEvent({ type: 'noAction', text: said(a), why: a.noAction });
    if (a.word === word('opener.hood')) {
      // In full access there is nothing to step out of; out of human mode is for the caller to go.
      if (mode === 'full') return undefined;
      throw new PbError('E_TIER', 'this step runs in human mode, and "under the hood" steps out of it', {
        possibleCause:
          'the line may be meant for a test, where it steps out by itself; here it runs in full access (--mode full)',
      });
    }
    if (browserOnly(a)) throw new PbError('E_UNSUPPORTED', `"${a.word}" steps run only in a browser`);
    // The Default Context, and an app's own Tab, at the end of a thing lead there as in front of a line.
    if (a.there?.every((x) => x.asStarted || (h.kind === 'desktop' && doneHere(x)))) {
      const here = st;
      ofLine = here;
      st = { ...here };
      try {
        for (const x of a.there) await own(x);
        return await does({ ...a, there: undefined });
      } finally {
        here.prev = st.prev;
        st = here;
        ofLine = undefined;
      }
    }
    if (a.there || a.inApp || !doneHere(a)) throw oneBrowser(`"${said(a)}"`);
    if (listOf(a.target) && a.word !== 'in' && a.word !== 'wait for') return overList(a, lists);
    const several = onEachHeld(a);
    if (several) return does(several);
    // A named element as the target ({{order}}): that same element.
    const ref = a.word === 'in' ? undefined : namedTarget(a.target);
    if (ref) {
      st.prev = itself(await named(ref));
      return does({ ...a, target: { it: true } });
    }
    // One it is placed by (`click the "OK" Button in {{d}}`): that same element.
    const placed = a.target && (await atKept(a.target, keptHere));
    if (placed !== a.target) return does({ ...a, target: placed });
    if (a.lex && a.word !== 'in') return lexPhrase(a, lexed(a));
    // Accepting, dismissing and answering a Dialog are its answers, done one way.
    const doer = a.dialog ? undefined : doerOf(a);
    return doer ? doer(a, kit) : own(a);
  }
  /** One phrase of a line: done, said to be, and what it gave kept as `it`. */
  const phrase = async (a: StepAction): Promise<unknown> => {
    const it = await phraseDone(a);
    // What comes after it (a name for what it was on, the next pass of a loop) is no more of a line that was stopped.
    h.stopped?.();
    return it;
  };
  const phraseDone = async (a: StepAction): Promise<unknown> => {
    doing = a;
    if (!opts.kit) {
      // On a live session a user a line names acts from there on, as in a test, or is refused; and so is one the
      // project's settings name.
      a.actor ? actAs(T(a.actor), places.group) : needActing();
      // A line means there what it means in a test, so it goes as far as a test's steps may; in full mode the
      // call goes as far as an agent may.
      if (h.page && mode === 'human') mayRun(`"${said(a)}"`, browserNeeds(a), reachOf('steps'));
      // The notes of text drawn on a canvas are the session's own, from its start or from here on, and a line
      // that looks for anything reads them where one in a test may.
      if (canvasTextOn() && (mode === 'full' || a.target || a.lex))
        await recordCanvasText(h.page, mode === 'full' ? runReachOf('agents', h.cwd) : reachOf('steps'));
    }
    // Named under the hood: allowed in human mode, and noted in the run log.
    const hood = mode === 'human' ? underTheHood(a) : undefined;
    if (hood) {
      recordEvent({ type: 'log', level: 'info', msg: `under the hood: names ${hood}` });
      warnIfDistrusted(hood);
    }
    const { prev } = st;
    const run = () => inItsTime(a, does);
    const { lastDialog } = h;
    const gave = await (lastDialog && endsDialog(a) ? lastDialog.moveOn(run) : run()).catch(async (e) => {
      // Where nothing it names is there, `it` is what it was, as in a test (`click the "Pay" Button or click it`).
      if (prev && st.prev !== prev && !(await find.held().catch(() => [])).length) st.prev = prev;
      // One that failed gave nothing, a check that it did not hold: what was given before it is no `it`.
      if (!opts.kit)
        st.gave = { ...(isCheck(a) ? { value: false, check: true } : { value: undefined }), by: a };
      throw e;
    });
    if (a.setting !== undefined) await h.settingChanged?.();
    // A check that holds gives true, as in a test.
    const it = gave === undefined && isCheck(a) ? true : gave;
    // The elements a phrase gave that is on none of its own are the thing `it` is, as they are its value.
    const given = elementsGiven(a, it);
    if (given.length) {
      const held = heldInApp(given, h).map(heldQuery);
      st.prev = held.at(-1);
      itHere.itIs(held);
    }
    if ((!opts.kit || st.gave) && !onlyPlaces(a)) {
      const before = gaveHere();
      st.gave = gaveOr(
        gaveBy(a, it, isCheck(a), () => itsThing(wordsAfter(a) ?? before?.words)),
        before,
      );
    }
    // What a line of the log says is told with it, and what the line gives back.
    if (a.level !== undefined) done.push(`log: ${valueReplied(maskText(logged))}`);
    else if (a.word === 'return' || (a.word === 'get' && replied === undefined))
      done.push(`${a.word}: ${it === undefined ? 'nothing' : valueReplied(maskText(textOf(maskValue(it))))}`);
    else done.push(a.define ? 'given' : replied === undefined ? a.word : `${a.word}: ${replied}`);
    replied = undefined;
    opts.ran?.({ nth: nthOf(a) });
    return it;
  };
  /** The same place for a quick look, not a wait: a condition's. */
  const quick = (a: StepAction, so?: LineSoFar) =>
    onDriver(h, { ...opts, timeout: a.once ? 0 : currentSettings().conditionLook }, so).side;
  /** A failure slot on a live session: a soft failure is told and the line goes on, a try gives false. */
  const guard = async (how: IfItFails, fn: () => Promise<unknown>): Promise<Kept> => {
    try {
      return { ok: true, value: await fn(), status: 'passed' };
    } catch (e) {
      if (how === 'stop' || e instanceof EndSignal) throw e;
      const { message } = e as Error;
      const error = { message, ...(e instanceof PbError ? { code: e.code } : {}) };
      if (how === 'soft') {
        softly(e as Error);
        return { ok: false, status: 'soft-failed', error: { ...error, soft: true } };
      }
      recordEvent({ type: 'attempt-failed', message });
      tell(`did not work: ${message}`);
      return { ok: false, status: 'failed', error };
    }
  };
  const side: LoopSide<DriverState> = {
    phrase: (a, c) => {
      // One that says `immediately` waits for nothing.
      if (a.once && timeout) return onDriver(h, { ...opts, timeout: 0 }, line).side.phrase(a, c);
      // A line may have changed how long since.
      if (timeNow() !== timeout) return onDriver(h, opts, line).side.phrase(a, c);
      st = c;
      placesStay(st);
      return phrase(a);
    },
    async check(cond, c) {
      const { gave } = c;
      try {
        await quick(cond).phrase({ ...cond, word: word('ensure'), ifItFails: undefined, asked: true }, c);
        // A condition on a value is about no thing: `it` is what it was.
        if (!onThing(cond)) c.gave = gave;
        return true;
      } catch (e) {
        if (!doesNotHold(cond, e)) throw e;
        // One that does not hold found nothing: `it` is what it was.
        c.gave = gave;
        return false;
      }
    },
    truth: (a, c) => {
      st = c;
      return truthHere(
        a,
        askingOn(a, kit.gave(), () => lexed(a)),
      );
    },
    attempt: (a, c, look) => (look ? quick(a, line) : side).phrase(a, c),
    async given(a, c, look) {
      const place = {
        find(x: StepAction, once: boolean) {
          // Looked for where the line starts, whatever place the phrase that names it is in.
          const from: DriverState = { ...started };
          const waits = look ? { timeout: a.once ? 0 : currentSettings().conditionLook } : {};
          const there = onDriver(h, { ...opts, ...waits, ...(once ? { timeout: 0 } : {}), state: from });
          return runPlan([x], there.side, from);
        },
        start: () => ({ ...started }),
        led: !!placesOf(c).length,
      };
      const done = await workOutGiven(a, place, look);
      return { a: done.a, c: done.fromStart ? { ...started } : c };
    },
    soft: softly,
    decided(a, held) {
      const said = a.word === 'else' && (a.cond || a.works || a.truth || a.chain) ? 'else if' : a.word;
      recordEvent({ type: 'condition', text: said, holds: held });
      done.push(`${said}:${held ? 'held' : 'not held'}`);
      opts.ran?.({ nth: nthOf(a), branch: a.word === 'if' ? 'if' : 'else', held });
    },
    passedOver(a) {
      done.push(`skipped ${a.word}`);
    },
    enter: (c) => ({ ...c }),
    leave(c, inner) {
      c.gave = inner.gave;
    },
    gave(ok, c) {
      c.gave = { value: ok, check: true };
    },
    went(name, g) {
      keepWent(name, g);
      noteSaved(name, g.ok);
    },
    guard,
    async eachContext(a, many, c, rest) {
      st = c;
      const written = said(a);
      const visit = async (n: PageNode, member?: Member) => {
        if (a.nameAs) nameKept(a.nameAs.name, keptNode(h, n, undefined, keepPlace(c, member)));
        await rest({ ...c, scope: itself(n), prev: undefined });
      };
      if ('kind' in many) {
        // A how-many word says itself how many there are to be; `any` takes what there is.
        const need = needOf(many);
        const got = await members(many, need === 'every');
        const { nodes = [], gone = 0 } = got && 'nodes' in got ? got : {};
        const inOne = (n: PageNode, k: number) => visit(n, allOfIt(many) ? undefined : { of: many, k });
        const done = nodes.length && (await eachMember(many, nodes, need === 'any', inOne, written));
        if (done) return;
        doneInNone(many, written, nodes.length || gone);
        recordEvent({ type: 'noAction', text: written, why: 'empty' });
        return;
      }
      const each1 = { word: 'in', target: many } as StepAction;
      const placed = await atKept(many, keptHere);
      await each(each1, { ...placed, every: true, plural: false }, (n) => visit({ snap: h.last!, node: n }));
    },
    async repeatEach(a, c, loop, body) {
      st = c;
      const e = a.each!;
      if (e.need === 'no') {
        recordEvent({ type: 'log', level: 'info', msg: `${e.what}: no ${e.what} runs nothing` });
        return;
      }
      const stored = a.lex?.query ? undefined : storedItems(e.what.trim());
      const got = stored
        ? { values: stored }
        : a.lex?.query && (await members(a.lex.query, e.need === 'every'));
      if (!got)
        throw new PbError('E_UNSUPPORTED', `repeating for each ${e.what} runs in a test (pb())`, {
          possibleCause:
            'this may be because it names neither elements nor the members of a list a step saved (for every Data Row in {{orders}})',
        });
      const nodes = 'nodes' in got ? got.nodes : [];
      const so = 'nodes' in got ? e.first : undefined;
      firstOf(nodes, so, e.what);
      const values = 'values' in got ? firstOf(got.values.filter(switchedOn), e.first, e.what) : [];
      if (e.need === 'every' && !nodes.length && !values.length)
        noneForEvery(e.what, e.written, 'nodes' in got ? got.gone : 0);
      for (const [i, item] of values.entries()) {
        startPass(item, i + 1, e.context || !!e.as, loop);
        if (!(await loop.goesOn(i))) return;
        if (e.as) namesHere().set(e.as, item);
        await body({ ...c, gave: { value: item } });
      }
      if (!nodes.length) return;
      const pass = async (n: PageNode, k: number) => {
        startPass(copyOf(n.snap, n.node), k + 1, false, loop);
        const named = 'named' in got ? got.named?.[k] : undefined;
        // What `them` are is over with the line: each is found again by its own words.
        const theirs = allOfIt(a.lex!.query!);
        const member = named ? { of: named, k: 0 } : theirs ? undefined : { of: a.lex!.query!, k };
        if (e.as) nameKept(e.as, keptNode(h, n, theirs ? undefined : e.what, keepPlace(c, member)));
        const ref = itself(n);
        await body({ ...c, ...(e.context || e.as ? { scope: ref } : {}), prev: ref, gave: undefined });
      };
      const passes = await eachMember(a.lex!.query!, nodes, e.need === 'any', pass, e.written, so, loop);
      if (e.need === 'every' && !passes) noneForEvery(e.what, e.written, so ?? nodes.length);
    },
    inPass: (c) => ({ ...c }),
    async ahead(a, next) {
      // "click X, then accept the Dialog": the answer is set before the click, so the dialog the
      // click opens is answered the moment it opens (as a test run does).
      if (a.dialog || h.kind === 'desktop') return undefined;
      const readied = readyAll(answers, next.map(answerOf), givesInput(a));
      const back = () => {
        const given = readied.back();
        // A phrase whose answer was taken back makes its own ready.
        for (const x of next.slice(given)) x.readied = undefined;
        return given;
      };
      const tellThem = () => {
        for (const [k, x] of next.entries()) x.readied = { answer: readied.at(k), back };
      };
      tellThem();
      return {
        // Whether it was given each phrase sees to itself: it is one of its own in what the session tells.
        told: true,
        given: (k) => readied.given(k, timeout),
        back,
        again() {
          readied.again();
          tellThem();
        },
      };
    },
    unanswered: (a, fn) => (h.kind === 'desktop' ? fn() : unspoken(answers, fn, givesInput(a), h)),
    stop: () => h.stopped?.(),
    async after(a, next, c) {
      if (a.nameAs) await name(a, c);
      // In a test the page's loop does it.
      if (!opts.kit) await betweenPhrases(a, next, h.page);
    },
  };
  const name = async (a: StepAction, c: DriverState): Promise<void> => {
    st = c;
    const p = namingIn(a);
    const early = foundBefore.get(a.nameAs!);
    foundBefore.delete(a.nameAs!);
    if (!early || 'value' in early) return keepNamed(a, p, early ?? (await toName(a, p)));
    // Found before the action, it is kept as it is now, after it; taken away by it, as it stood then.
    const now = await new HeldNode(h, early.held.snap, early.held.node).now(h);
    return keepNamed(a, p, { ...early, held: now ?? early.held });
  };
  /** A phrase that names the place of what it acts on finds it before it acts, in the frame that is in. */
  async function nameBefore(a: StepAction, acted?: PageNode): Promise<void> {
    if (!namesPlace(a)) return;
    // Not found now, it is looked for after the phrase, which says so.
    const found = await toName(a, namingIn(a, acted)).catch(() => undefined);
    if (found) foundBefore.set(a.nameAs!, found);
  }
  /** How a phrase's name is given here. `acted` is the element it is about to act on, before it does. */
  const namingIn = (a: StepAction, acted?: PageNode): NamePlace<PageNode> => {
    const now = async (q: Query) => {
      const snap = frameOn(h, await h.snap());
      const node = picked(q, await matchAll(snap, q, 'full'))[0];
      return node && { snap, node };
    };
    return {
      ev,
      gave: () => kit.gave(),
      async own(x) {
        if (acted) return { held: acted, now: async () => acted };
        // The element the phrase acted on, wherever it is now: another may stand where it was. Gone, it
        // is what it was when it was found.
        const was = x.word === 'in' ? undefined : find.acted(x);
        if (was) {
          const there = await new HeldNode(h, was.snap, was.node).now(h);
          return { held: there ?? was, now: async () => there ?? was };
        }
        // A context made its thing the place the next phrases look in; anything else left it as `it`.
        const held =
          x.word === 'in'
            ? await now(st.scope ?? words(x.target!))
            : ((await find.it()) ?? (await now(words(x.target!))));
        return held && { held, now: async () => held };
      },
      // What the action took away stood in the frame it was found in.
      every: async (t, { snap }) => ({ snap, nodes: await matchAll(snap, words({ ...t, every: true })) }),
      hold: async (n) => n,
      store: async (as, n, what) => void nameKept(as, keptNode(h, n, what, keepPlace(lookedFrom(a, st)))),
    };
  };
  const it = async (words: Gave['words']): Promise<unknown> => {
    const nodes = await find.held();
    if (!nodes.length)
      throw new PbError('E_STALE_REF', '"it" was removed', {
        possibleCause: 'this may be because the app redrew it, or the phrase before took it away',
      });
    const by = words?.(nodes.length > 1);
    const kept = nodes.map((n, k) => keptNode(h, n, by?.(k), keepPlace(st)));
    return kept.length > 1 ? kept : kept[0];
  };
  const every = async (t: Target) => {
    // Looking round changes nothing of what `it` is.
    const { prev } = st;
    const nodes = await find.now(finding(t), t);
    st.prev = prev;
    return { snap: h.last!, nodes };
  };
  return { side, ev, every, it, theirs: find.theirs, name, done, saved };

  /** What a loop goes through: elements, the first waited for where it needs one, or values; undefined when it is no set. */
  async function members(what: Operand, need: boolean): ReturnType<typeof lexMembers> {
    const end = Date.now() + timeout;
    const q = await withGiven(what, kit.gave());
    for (;;) {
      const got = await lexMembers(q, ev, end, find.theirs);
      const n = !got ? 0 : 'values' in got ? got.values.length : got.nodes.length;
      const few = !!got && need && tooFew(q, n, needsOne());
      if (!few || Date.now() >= end || ('values' in got ? !got.live : got.gone !== undefined)) {
        if (few) refusePluralOfOne(q, n);
        return got;
      }
      await sleep(200);
    }
  }

  /**
   * Each member of a set in turn, or the `first` so many, held from the start by its identity (`inTurn`); how many
   * were there. `written`: the loop or the context, which says of how many there it is to be; `loop`: whose passes
   * they are, where it is a loop.
   */
  async function eachMember(
    q: Operand,
    nodes: PageNode[],
    any: boolean,
    visit: (n: PageNode, k: number) => Promise<unknown>,
    written: string,
    first?: number,
    loop?: Loop,
  ): Promise<number> {
    // They are asked for where the loop stands, not in the pass that is over.
    const here = st;
    const turns = turnsOn(h, nodes, timeout, () => {
      st = here;
      return membersNow(q, ev);
    });
    let done = 0;
    for await (const i of turns.order(first)) {
      for (;;) {
        const at = await inTurn(turns, i, { what: 'repeat: item', any });
        if (!at) break;
        if (loop && !(await loop.goesOn(done))) return done;
        if (!(await turns.tried(i, () => visit({ snap: at.snap, node: at.node }, i)))) continue;
        done++;
        break;
      }
    }
    // `every` says itself where none was there.
    if (first !== undefined || (q.kind === 'thing' && (q.count || rangeOf(q))))
      refuseFewer(written, done, first ?? ev.leastDone(q));
    return done;
  }

  /**
   * Go to the tab of an app that a phrase names (Notepad's tabs on Windows 11): one told by its words
   * or by its place among the tabs is clicked, as a person does; the next and the previous are a key
   * away.
   */
  async function toTab(a: StepAction): Promise<void> {
    if (a.value !== undefined && !a.tab && a.index === undefined)
      return surface.input(await target(tabNamed(T(a.value))), { pointer: 'press' });
    if (a.tab === 'next' || a.tab === 'previous')
      return key(a.tab === 'next' ? 'Control+Tab' : 'Control+Shift+Tab');
    if (h.kind !== 'desktop')
      throw new PbError('E_UNSUPPORTED', `"${a.word}" a tab of the browser runs in a test`);
    const text = a.value !== undefined ? { text: T(a.value) } : {};
    const tabs = await surface.now(a, { exact: true, states: [], context: [], category: 'Tab', ...text });
    const here = tabs.find((x) => x.states.includes('selected'));
    const i = a.index ?? -1;
    const n = a.tab === 'other' ? fromHere(tabs, here, 'other', 'Tab') : tabs.at(i > 0 ? i - 1 : i);
    if (!n) throw new PbError('E_NOT_FOUND', `there is no such tab (${tabs.length} here)`);
    return surface.input(n, { pointer: 'press' });
  }

  /** A phrase the driver does its own way (contexts, switching, a Dialog, waits). */
  async function own(a: StepAction): Promise<unknown> {
    const doing = a.dialog ? 'answer' : a.word;
    switch (doing) {
      case 'in': {
        if (a.asStarted) {
          Object.assign(st, { ...started, prev: undefined });
          break;
        }
        // A Tab is the browser's; in an app it is one of its elements, as is a Window.
        if (a.kind && (h.kind !== 'desktop' || !a.target)) throw oneBrowser(`"${said(a)}"`);
        // The anchor is there (waited for as any step waits), or the context fails here.
        const { state } = await contextsOf(a.contexts ?? { by: 'and', items: [a] }, st, {
          at: async (t) => ({ place: (await find.place(t)).place, held: undefined }),
          ...keptHere,
          read: async (item) =>
            (await lexFound(item, ev, timeout)).map((n) => new HeldNode(h, n.snap, n.node)),
          first: (ts) => waitShown(ts, lists, timeout),
        });
        Object.assign(st, state);
        break;
      }
      case 'switch to':
        if (a.kind === 'tab' && saysTab(a)) {
          await toTab(a);
          break;
        }
        throw oneBrowser(`"${said(a)}"`);
      case 'close':
      case 'dismiss':
        // An app's own window by its name: its Close button, as a person closes it.
        if (a.kind === 'window' && a.value !== undefined && h.kind === 'desktop') {
          await does({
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
          await inOneGo(async () => {
            if (saysTab(a)) await toTab(a);
            await key(resolveKeys('Close tab') ?? 'Control+W');
          });
          break;
        }
        if (a.kind !== 'window' || h.kind !== 'desktop') throw oneBrowser(`"${said(a)}"`);
        throw new PbError('E_UNSUPPORTED', `"${said(a)}" does not say which window`, {
          possibleCause: 'this may be because an app closes a window by its name (close the "Orders" Window)',
        });
      case 'answer':
        // A browser's own dialogs: a saved test's page handler answers them (pb()). On a live session
        // the answer is made ready on the host, and the agent's step gives it to the next page dialog
        // the moment it opens. An open dialog is answered with `dialog`.
        if (h.kind !== 'desktop') {
          // The dialog open now (answered by the host before the sentence ran), one the phrase before
          // opened (its answer was ready before it), or one that opens within the step's wait.
          if (h.answeredEarly) {
            h.answeredEarly = false;
            break;
          }
          const ready = a.readied;
          a.readied = undefined;
          const answer = ready?.answer ?? answerOf(a);
          if (!ready) answers.add([answer]);
          if (await answers.givenIn(answer, timeout)) break;
          // Those after it wait for none that opens later.
          ready?.back();
          throw noDialog(a.dialog!);
        }
        // One already open is answered now; otherwise the step waits for one, and fails when none shows.
        if (!(await answerDialog(a.dialog!, a.value !== undefined ? T(a.value) : undefined)))
          throw new PbError('E_NOT_FOUND', `no dialog is open to ${a.dialog}`, {
            possibleCause:
              'this may be because nothing opened one: the step that opens it goes before the answer, in the same sentence',
          });
        break;
      case 'wait for': {
        if (waitsForValue(a)) return waitForValue(a, timeout);
        const ms = lengthSaid(a);
        if (ms !== undefined) {
          await sleep(ms);
          break;
        }
        await refuseUnsaved(a);
        return waitForThings(a, lists, timeout);
      }
      case 'take a screenshot': {
        const { picture } = testSide(kit, a.word, 'kept with the run');
        const caption = a.value !== undefined ? T(a.value) : a.target ? targetLabel(a.target) : 'screenshot';
        let ref: string | undefined;
        if (a.target)
          await surface.each(a, a.target, async (hit) => {
            ref = hit.ref;
          });
        const found = ref && h.last;
        const { pic, box } = found
          ? await keptPart(h, found, ref!)
          : { pic: await keptWindow(h), box: undefined };
        const was = ofWindow(pic);
        if (box)
          await picture(`screenshot: ${caption}`, await partOf(pic.png, box, a.around ?? 0), {
            ...was,
            shown: somewhereIn(was.shown),
          });
        else await picture(`screenshot: ${caption}`, pic.png, was);
        return caption;
      }
      default:
        // What an app has not, a browser does; what a browser's session has not, a test does.
        throw h.kind === 'desktop'
          ? new PbError('E_UNSUPPORTED', `"${said(a)}" runs only in a browser`)
          : new PbError('E_UNSUPPORTED', `"${said(a)}" runs in a test (pb()), not on a live session`);
    }
    return undefined;
  }

  /**
   * A desktop dialog is a window inside the app's tree: wait briefly for one, type the answer if asked, and
   * press Enter (accept) or Escape (dismiss); false where none came.
   */
  async function answerDialog(action: 'accept' | 'dismiss', typed: string | undefined): Promise<boolean> {
    // As long as the setting says, and no longer than the step's own time where it gives one.
    const wait = currentSettings().dialogWait;
    const end = Date.now() + Math.min(wait, opts.timeout ?? Number.POSITIVE_INFINITY);
    for (;;) {
      if (query(await h.snap(), 'Dialog', { mode }).length) {
        await inOneGo(async () => {
          if (typed !== undefined) await surface.input(undefined, { text: typed, how: 'type' });
          await key(action === 'accept' ? 'Enter' : 'Escape');
        });
        return true;
      }
      if (Date.now() > end) return false;
      await sleep(200);
    }
  }
}
