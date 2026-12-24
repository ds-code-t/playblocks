// Running reusable steps on a Playwright page. pb() is an ordinary function call that
// wraps the plan in test.step, so reports show the sentence.
import { asOne, withHands } from '../driver/index.ts';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { AsyncLocalStorage } from 'node:async_hooks';
import './ofkind.ts';
import {
  guarded,
  hardFail,
  type IfItFails,
  isSoft,
  skipping,
  softFail,
  answered,
  throwing,
} from './outcome.ts';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inspect } from 'node:util';
import {
  useTable,
  currentTestInfo as info,
  parentMap,
  onFlowStart,
  refuseLeftOver,
  data,
  gather,
  type Failure,
  endedAs,
  hearSofts,
  mapNamed,
  matching,
  beginRun,
  runAs,
  tellRun,
  type Saved,
  type ValueMap,
  type WrittenMap,
  getTestScope,
  putBack,
  registerFileShape,
  type Scope,
  step,
  EndSignal,
  flowAround,
  runInScope,
  useStepRunner,
} from '../data/index.ts';
import {
  type Description,
  getCategory,
  thingLabel,
  type Variant,
  variantFind,
  variantName,
  categoryWord,
  treeList,
  treeValue,
} from '../element-types/index.ts';
import { networkRootCause } from '../config/index.ts';
import { flagsNow, onTextRows, recordEvent, type When } from '../records/index.ts';
import {
  isSnapshotFile,
  Snapshot,
  type SnapshotFile,
  HOOD_NAME,
  snapshotData,
  pageWords,
  query,
  sourceLevel,
  isOfType,
  thingQuery,
  type LookMode,
  type Query,
  type RevealAction,
  type SNode,
  NAME_NOISE,
  useNameLists,
} from '../snapshot/index.ts';
import { type Account, counted, openSession, own } from '../own/index.ts';
import {
  highest,
  keptShort,
  later,
  type Level,
  mayRun,
  nearBy,
  PbError,
  reaches,
} from '../registry/index.ts';
import { APP_NEEDS, browserNeeds } from './levels.ts';
import {
  addSecret,
  resolve,
  resolveDeep,
  runQuery,
  settling,
  scan as scanTemplate,
  defineBuiltIn,
  refreshReserved,
  staleReserved,
  maskStamp,
  maskText,
  maskValue,
  reference,
  isReference,
} from '../template/index.ts';
import { addToError } from './adderror.ts';
import { causeLine, possibleCauses } from './causes.ts';
import { newFile } from './newfile.ts';
import { registerEngine } from './pagequery.ts';
import {
  type GoneNow,
  heldAt,
  hold,
  holdInside,
  holdLater,
  holdSame,
  holdSeen,
  hides,
  hostOf,
  mayBeNow,
  type Named,
  isHeld,
  letGo,
  type NodeNow,
  nodeLeft,
  nodeNow,
  pageFinder,
  type PageLook,
  pageOfHeld,
  ready,
  retake,
} from './pagefind.ts';
import { lastBlockStart, noteBlockStart } from './blockstart.ts';
import { phraseAt } from './branch.ts';
import { ensureProfile, profileDefinitions, profileHere, warnIfDistrusted } from './profiles.ts';
import {
  currentSettings,
  holdForFlow,
  holdSettings,
  runSettings,
  SETTINGS_DEFAULTS,
  type Settings,
  type HooksPatch,
  reachOf,
  type SettingsPatch,
  setRows,
  takeRows,
  timelineOf,
  readWithProfile,
  startProfile,
  triggersInForce,
} from '../settings/index.ts';
import { type Held, refuseOutsideTest, runProfileBodies } from '../settings/index.ts';
import { standsIn } from './blocked.ts';
import { holdFailedPage, holdRead, noteFailedPage } from './failedpage.ts';
import { keepSoftCopy, noteFailedTarget } from './failurecopy.ts';
import { type Answer, noDialog, readyAll, unspoken } from './answers.ts';
import { addressFits, LineArrivals } from './arrivals.ts';
import { waitForState } from './background.ts';
import {
  clearStored,
  type InTab,
  openOptions,
  setBrowserProp,
  setStored,
  storedFacts,
} from './browserprops.ts';
import {
  appOfFocus,
  beginAt,
  browserOf,
  closing,
  type Focus,
  focusHere,
  givenClosed,
  goTo,
  ledNowhere,
  ownStrand,
  tabIn,
} from './focus.ts';
import { inScreen, screenElement } from './screen.ts';
import { newMoment, pageFrame } from './capture.ts';
import { pageSurface } from './pageadapter.ts';
import { outsideOf } from './outside.ts';
import { copyOf } from './seen.ts';
import { type DoKit, doerOf, type TestSide, wayLines } from './doers.ts';
import './checks.ts';
import './outcomeverbs.ts';
import { pathOf } from './input.ts';
import './page.ts';
import './fields.ts';
import './customrun.ts';
import { runKeyed } from './flow.ts';
import { inItsTime, lengthSaid, refuseUnsaved, waitForValue } from './valuewait.ts';
import type { Surface } from './surface.ts';
import { checkPage, keepFrame, keepStepFrame } from './frames.ts';
import {
  attachFile,
  besidePage,
  densityIn,
  holdPicture,
  inFile,
  noteChanges,
  ofWindow,
  type Painted,
  pictureId,
  somewhereIn,
} from './pictured.ts';
import { maybePause, noteStep, scopeVerdict, takeRequest } from './breakpoints.ts';
import { type HookInfo, type HookKit, runHooks, runTriggerItem } from './hooks.ts';
import { nthOf, numberPhrases } from './nth.ts';
import './convert.ts';
import {
  filledWhole,
  noteGiven,
  readStep,
  saveIt,
  type SavePlaces,
  slotKit,
  text,
  written,
  writtenText,
} from './slots.ts';
import { signalsOff } from './settingline.ts';
import { watchDensity, watchPage } from './watching.ts';
import { noteFailingElement, recordPage } from './recording.ts';
import { syncAudit } from './auditblock.ts';
import { phraseCost, profileIfAsked } from './phrasecost.ts';
import { startPhraseCounters } from './phrasecounters.ts';
import { healthBefore, healthLine } from './health.ts';
import { namedSelectors, parseQuery } from '../select/index.ts';
import { appFlow, appsNamedIn, appValues, prepareApp } from './appfolders.ts';
import { noteAppVersion } from './appversion.ts';
import { canvasTextHere, canvasTextOn } from './canvastext.ts';
import { loadFlows } from './flows.ts';
import {
  type App,
  allApps,
  appFacts,
  closeApp,
  findApp,
  focusedApp,
  knownApp,
  openApp,
  switchApp,
} from './apps.ts';
import { type BrowserDriver, shot, windowOf } from '../driver-browser/index.ts';
import { asMeantNow, coverOn, type DriverHost, type DriverState, noIt, picked } from './finder.ts';
import { frameOn, HeldNode, heldQuery, heldThing, inputsTo, placesStay } from './held.ts';
import { doneInApp, lookOnDriver, phraseOnDriver, type TestKit } from './ondriver.ts';
import {
  doesNotHold,
  holds,
  keepWent,
  type LoopSide,
  doneInNone,
  needOf,
  noneForEvery,
  placeWords,
  passable,
  runPlan,
  startPass,
  firstOf,
  storedItems,
  switchedOn,
} from './loop.ts';
import type { Loop } from './passes.ts';
import { keptWindow, pictureCover } from './maskshot.ts';
import { pictureAtReach } from './reach.ts';
import { maskLine, maskUnread } from './readas.ts';
import { wasForSecret } from './secretname.ts';
import { tagWay } from './tags.ts';
import { carriesTag, codeReady, profilesInForce, verbRead } from './core.ts';
import {
  atSomeMoment,
  eachStood,
  changesSince,
  clock,
  heldSince,
  placesAsked,
  recordChanges,
} from './tense.ts';
import { feedOf, IsolatedWorld } from '../watch/index.ts';
import {
  fireTriggersAt,
  inTrigger,
  limitsItsSteps,
  notePhraseStart,
  stopIfTold,
  stopOverTime,
  triggersHere,
  unwatchStep,
  watchLoads,
  watchStep as watchTriggers,
} from './triggers.ts';
import { TriggerStop } from './triggerstop.ts';
import type { TriggerItem, Triggers } from '../settings/index.ts';
import {
  actsOnElement,
  type AppRef,
  endsDialog,
  givesInput,
  failureSlot,
  isCheck,
  leads,
  listOf,
  looksBack,
  movesOnPage,
  type Plan,
  parseSentence,
  readClaim,
  typesText,
  waitsForArrival,
  waitsForValue,
  word,
  worksPage,
  type StepAction,
  said,
  type Target,
  targetLabel,
  underTheHood,
  type WheneverRow,
} from './grammar.ts';
import { givenDefinition, givesName, workOutGiven } from './givenline.ts';
import { onEachHeld } from './inownwords.ts';
import { WHENEVER_ON } from './whenon.ts';
import { allActions, asksWhichOne, isAway, comparedValues, readAt, readQuery, readsPage } from './bind.ts';
import {
  allOfIt,
  coreOverrides,
  dateOf,
  isNotComparable,
  plainOf,
  referencesToThings,
  type Operand as LexOperand,
  type Value,
  BLANKS,
  useBlanks,
  useLocale,
  useProfilesInForce,
  isValue,
} from '../lexicon/index.ts';
import { local as localPath } from '../paths/index.ts';
import { betweenPhrases } from './between.ts';
import { contextsOf } from './contexts.ts';
import {
  askingOn,
  lexFound,
  lexMembers,
  membersNow,
  lexPhrase,
  type LexPlace,
  type LoopNodes,
  type PageNode,
  readsValue,
  stepEvaluator,
  truthHere,
  withGiven,
} from './lexrun.ts';
import {
  firstShown,
  oneMeant,
  type ItPlace,
  type ListPlace,
  overList,
  together,
  waitForThings,
  waitShown,
} from './lists.ts';
import {
  asksValues,
  currentIt,
  elementsGiven,
  type Gave,
  gaveBy,
  gaveOr,
  givenAtStart,
  giveTo,
  giveUnder,
  onlyPlaces,
  onThing,
  referenceTo,
  setIt,
  withValues,
} from './itvalue.ts';
import { actedOnWords, keepNamed, nameFound, namesPlace, toldByIt, toName, wordsAfter } from './nameas.ts';
import {
  atKept,
  eachKept,
  everyKept,
  type FindsKept,
  type FindingNamed,
  findNamedLocator,
  heldOnPage,
  keepPlace,
  keptBy,
  keptIn,
  lookedFrom,
  type Member,
  memberNow,
  namedBy,
  namesKept,
  namedInApp,
  namedGone,
  namedLeft,
  namedSeen,
  namedNow,
  namedTarget,
  pageOfNamed,
  keptLocator,
  keptNode,
  nameKept,
  type NamedTarget,
  typeOfNamed,
} from './named.ts';
import { nameElement } from './naming.ts';
import { operates, refuseOutOfView, staysStill, withoutScroll } from './still.ts';
import { isMany, needsOne, refuseFewer, refusePluralOfOne, tooFew } from './tally.ts';
import { eachOfThem, itRemoved, itUntold, type Stands, themInLoop } from './them.ts';
import { inTurn, turnsOn } from './turns.ts';

import {
  type StepMode,
  moveOn,
  ownDialog,
  registerTestSession,
  currentTab,
  pagePlace,
  placeNow,
  showTab,
  tabKey,
  type Session,
  allBrowsers,
  focusedBrowser,
  openBrowser,
  switchBrowser,
  closeBrowser,
  findBrowser,
  fromHere,
  type BrowserPick,
  reuseFile,
  withLock,
} from './session.ts';
import { actAs, groupOf, needActing, userActing } from './users.ts';
import { isUsual } from './ways.ts';
import { withWorkedOut } from './workedout.ts';
export type { StepMode };

export interface PbOptions {
  /**
   * The step's own definitions (written in a spec as `given` lines): for this step and its nested steps, worked out
   * only when used ({{A}}); a value is itself, a function decides each time (data's cache helpers).
   */
  defines?: Record<string, unknown>;
  page?: Page;
  mode?: StepMode;
  /** Per-action timeout in ms. */
  timeout?: number;
  /** Report failures at the pb() call (default true). */
  box?: boolean;
  /** A readable address for this step. */
  name?: string;
  /** A permanent ID, added by playblocks step.bookmark ({{#s7f3k2.id}}). */
  id?: string;
  /** Free labels for filtering. */
  tags?: string[];
  /** The kind of step (plain by default; service for service calls). */
  kind?: string;
  /**
   * Every test starts clean (AGENTS.md principle 15). `run` opts this named step in to running once
   * per run: later tests (in any worker) restore what it left, the browser's cookies and storage and
   * the values it saved, instead of running it again. Saved results are deleted when a run starts.
   */
  reuse?: 'run';
  /** With reuse: a check sentence that must pass after restoring, or the step runs again. */
  check?: string;
  /** Resolve templates before reading the sentence, so they may supply verbs or phrases; a kept element stays itself. */
  dynamic?: boolean;
  /**
   * If it fails: stop the test (default), soft (keep going but mark it failed), or ignore (a
   * try: pb gives back true or false). A sentence can start with `verify` or `try` instead.
   */
  ifItFails?: IfItFails;
  /**
   * Values for this step only (the step layer): a table, long text, anything a block attaches.
   * pb('save "{{users}}" as "users"', { with: { users: table([...]) } })
   */
  with?: Record<string, unknown>;
  /** This step's own profile, for it and everything nested under it: a map ({ phrasePause: 200 }) or a named profile ('Pega'). */
  profile?: string | SettingsPatch;
  /** The step's own table: each column reads the first row, {{row}}, {{rows}}. */
  table?: Record<string, unknown>[];
  /** Disabled: kept in the code and skipped, with anything nested under it. */
  skip?: boolean;
}

const pages = new WeakMap<TestInfo, Page>();

/**
 * The steps from here on are in this page: the test's own (PlayBlocks' test says so by itself), or any other
 * the test's code opened, in front of the flow or the steps that are to act there.
 */
export function usePage(page: Page, testInfo: TestInfo | undefined = info()): void {
  const own = testInfo ? pages.get(testInfo) : defaultPage;
  if (own && !own.isClosed?.()) {
    goTo(testInfo, pagePlace(testInfo, page));
    return;
  }
  if (testInfo) pages.set(testInfo, page);
  else defaultPage = page;
  registerTestSession(testInfo, page);
}

let defaultPage: Page | undefined;

// What a step does with the steps in it goes on where they are, and moves nobody beside it. They share the mouse and
// the keyboard as one, beside other lines at once.
useStepRunner((fn) => ownStrand(info(), () => asOne(fn)));
onFlowStart(async (scope, opts) => {
  await holdForFlow(scope);
  if (opts.profile) await startProfile(scope, opts.profile as string | SettingsPatch);
});

function currentPage(): Page | undefined {
  const ti = info();
  return (ti && pages.get(ti)) ?? defaultPage;
}

// ---------- locating ----------

/**
 * A step that timed out on its element: add what the composite knows (hidden and why, covered by
 * what, transparent, the reveal it needs), so the failure says why and not only that time ran out.
 */
/**
 * Which filter emptied a set ("3 Links start with "A", none of them is displayed"): the
 * description applied one filter at a time on the composite, counting after each.
 */
function emptiedBy(snap: Snapshot, t: Description, mode: StepMode = 'human'): string | undefined {
  if (!t.category && t.text === undefined) return undefined;
  const count = (d: Description) => {
    try {
      return query(
        snap,
        thingQuery({ ...d, ordinal: undefined, every: true, plural: false, quantity: undefined }),
        { mode },
      ).length;
    } catch {
      return -1;
    }
  };
  const base: Description = {
    exact: true,
    states: [],
    context: [],
    ...(t.category ? { category: t.category } : {}),
  };
  const steps: { what: string; d: Description }[] = [];
  let d = base;
  if (t.category) steps.push({ what: t.category, d });
  if (t.text !== undefined) {
    d = {
      ...d,
      text: t.text,
      exact: t.exact,
      ...(t.match ? { match: t.match } : {}),
      ...(t.adverb ? { adverb: t.adverb } : {}),
      ...(t.profiles ? { profiles: t.profiles } : {}),
    };
    const how =
      t.match === 'starts with'
        ? 'starting with'
        : t.match === 'ends with'
          ? 'ending with'
          : t.exact
            ? 'named'
            : 'containing';
    steps.push({ what: `${how} "${t.text}"`, d });
  }
  for (const st of t.states) {
    d = { ...d, states: [...d.states, st] };
    steps.push({ what: st, d });
  }
  for (const c of t.context) {
    d = { ...d, context: [...d.context, c] };
    steps.push({ what: `${c.rel} ${thingLabel(c.target)}`, d });
  }
  const parts: string[] = [];
  for (const s of steps) {
    const n = count(s.d);
    if (n < 0) return undefined;
    parts.push(`${s.what}: ${n}`);
    if (n === 0) {
      parts.push(`"${s.what}" emptied the set`);
      break;
    }
  }
  return parts.length > 1 ? parts.join('; ') : undefined;
}

async function explainTimeout(e: Error, a: StepAction, ctx: RunCtx): Promise<void> {
  if (!/Timeout \d+ms exceeded|timed out/i.test(e.message) || /The composite:/.test(e.message)) return;
  const page = ctx.page ?? currentPage();
  if (
    runsInApp(a, ctx) ||
    !a.target ||
    'it' in a.target ||
    listOf(a.target) ||
    !page ||
    typeof page.evaluate !== 'function'
  )
    return;
  try {
    const t = asMeantNow(a.target as Description, text);
    const { snap } = await pageFrame(page);
    const hit = query(snap, thingQuery(t), { mode: 'full' })[0];
    if (!hit) {
      // An empty set: name the filter that emptied it.
      const line = emptiedBy(snap, t, ctx.mode);
      if (line) addToError(e, `The filters: ${line}`);
      return;
    }
    const n = snap.node(hit.ref);
    const { coverSaid, revealWords, takerSaid } = await later(() => import('./finder.ts'));
    const cover = (n.reveal ?? []).find((r) => r.action === 'dismiss');
    const why = cover
      ? `covered by ${coverSaid(snap, cover.target, n)}: a person would wait for it to go${cover.target === n.ref ? '' : ', or close it first'}`
      : n.level === 'hidden'
        ? `hidden (${n.why ?? 'not drawn'})`
        : n.level === 'reachable'
          ? `not shown yet: a person would first ${(n.reveal ?? []).map((r) => revealWords(snap, r)).join(', then ')}`
          : (takerSaid(snap, n) ?? 'visible');
    addToError(e, `The composite: ${n.ref} (${n.role} "${n.name}") is ${why}`);
  } catch {
    // No capture here (a closed page, another surface): the timeout stands as it is.
  }
}

/** What steps opened by themselves in the phrase running now. */
let openedNow: string[] = [];

// ---------- passkeys ----------

const authenticators = new WeakMap<Page, { cdp: import('@playwright/test').CDPSession; id: string }>();

/** The page's virtual passkey device: added on first use (Chromium's WebAuthn domain). */
async function passkeyDevice(
  page: Page,
): Promise<{ cdp: import('@playwright/test').CDPSession; id: string }> {
  const had = authenticators.get(page);
  if (had) return had;
  const name = page.context().browser()?.browserType().name();
  if (name && name !== 'chromium')
    throw new PbError('E_UNSUPPORTED', `passkey devices need Chromium; this browser is ${name}`, {
      possibleCause:
        'this may be because passkeys use the DevTools virtual authenticator, which only Chromium has (a test can skip it elsewhere: if {{about: browser}} is "chromium", ...)',
    });
  const cdp = await openSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const d = { cdp, id: authenticatorId };
  authenticators.set(page, d);
  return d;
}

async function runPasskey(a: StepAction, ctx: RunCtx): Promise<unknown> {
  if (!ctx.page) throw new PbError('E_STATE', 'passkeys need a browser');
  const d = await passkeyDevice(ctx.page);
  if (a.passkey === 'add') return true;
  if (a.passkey === 'save') {
    const { credentials } = await d.cdp.send('WebAuthn.getCredentials', { authenticatorId: d.id });
    // The passkeys are one value: a list kept whole.
    saveIt(placesOf(ctx), { ...a, saveHow: { ...(a.saveHow ?? {}), oneEntry: true } }, credentials);
    return credentials;
  }
  const v = resolve(a.value ?? '');
  const list = Array.isArray(v) ? v : v ? [v] : [];
  if (!list.length)
    throw new PbError('E_INPUT', 'no passkeys to use', {
      possibleCause: 'this may be because no passkeys were saved as "keys" before this step',
    });
  for (const c of list) {
    // A passkey as getCredentials gave it, all fields (the backup flags and user names included).
    const credential = JSON.parse(JSON.stringify(c));
    await d.cdp.send('WebAuthn.addCredential', { authenticatorId: d.id, credential }).catch((e: Error) => {
      throw new PbError('E_STATE', `the browser would not take a passkey: ${e.message}`, {
        possibleCause:
          'this may be because the passkey is already in this browser, and a browser takes each passkey once (a new browser takes it)',
      });
    });
  }
  return list.length;
}

// ---------- repeat for every / any ----------

/**
 * The place a loop's member, or what a line ending with a colon or running a flow has led to, gives the
 * steps in it: where on a page the phrases look (an element, or what it is near), or an app and where in it.
 */
type Place = OnPage | InApp;

interface OfFlow {
  /** The flow whose steps it was made for, none for a test's own: one that begins in it looks there, and has no `it` there. */
  flow?: Scope;
  /** The loop a pass of which is in it. */
  loop?: { during<R>(fn: () => R): R };
}

interface OnPage extends OfFlow {
  page: Page;
  /** The element the phrases look in; none where they are placed by what they are near alone. */
  loc?: Locator;
  state: DriverState;
}

interface InApp extends OfFlow {
  app: App;
  state: DriverState;
  /** A loop's member itself, for its name. */
  node?: PageNode;
  /** A step inside moved to another app or browser: the steps after it are there. */
  left?: boolean;
}
const insideOf = new AsyncLocalStorage<Place | undefined>();

function useInside(ctx: RunCtx): void {
  const r = insideOf.getStore();
  if (!r) return;
  // "it" in steps nested under a colon with a subject is that subject. A flow has none of its caller's.
  const mine = r.flow === flowAround();
  const state = mine ? { ...r.state } : { ...r.state, prev: undefined };
  if ('app' in r) {
    if (r.left) return;
    ctx.app = r.app;
    ctx.appAt = { app: r.app, state };
  } else if (r.page === ctx.page) {
    ctx.root = r.loc;
    ctx.at = { ...ctx.at, ...state };
    if (mine) ctx.prev ??= r.loc;
  }
}

/**
 * Keep a loop's member under its name (`as "order"`): an element as a named element, with the words
 * of the loop's set and its place in it, to be looked for again where the loop looks; a value as it is.
 */
async function nameMember(
  name: string,
  item: unknown,
  what: string | undefined,
  at: Place | undefined,
  member: Member | undefined,
  ctx: RunCtx,
): Promise<void> {
  noteGiven(name);
  if (!at) data.scope.set(name, item);
  else if ('app' in at) {
    const kept = at.node && keptNode(at.app.host, at.node, what, keepPlace(placeIn(at.app, ctx), member));
    if (kept) nameKept(name, kept);
  } else if (at.loc) nameKept(name, await keptLocator(at.loc, what, keepPlace(ctx.at, member)));
}

/** The short "no action" label: the step ran on nothing, so nothing was done. */
function noActionLabel(a: StepAction, why: 'no' | 'not' | 'empty'): void {
  recordEvent({ type: 'noAction', text: said(a), why });
  info()?.annotations.push({ type: 'no action', description: said(a) });
}

/** Run fn with the phrases in it looking in a place (the current item of a repeat with context). */
export function inPlace<T>(place: Place, fn: () => T | Promise<T>): Promise<T> {
  place.flow = flowAround();
  const run = () => insideOf.run(place, async () => fn());
  return place.loop ? place.loop.during(run) : run();
}

interface EachOptions {
  /**
   * every: at least one item, else the step fails; any (the default): none is fine; count: the set
   * itself starts with a count or `the only`, which says how many there must be (quantity.ts).
   */
  need?: 'every' | 'any' | 'count';
  /** So many of them alone, the first ones. */
  first?: number;
  /** The current item becomes the context: its properties read directly, element queries search inside it. */
  context?: boolean;
  /** The set as it was written, for messages. */
  shown?: string;
  /** The whole loop as the line says it. */
  written?: string;
  /** The loop whose passes they are; none: a context over several. */
  loop?: Loop;
}

/**
 * The items a repeat goes through: a list as it is; a {{reference}}; a key or path of saved data
 * ('buyers', 'order.lines'); or anything a get reads ("the "Order" Rows", "the "id" property from
 * "{{data}}"", "the query "..." from ...", "\"x\" matching \"...\" from ..."). Elements come back as
 * frozen copies, each with the live element it was copied from. The list is taken once, at the start.
 */
export async function itemsOf(
  what: string | unknown[] | LexOperand | Description,
  ctxIn?: RunCtx,
): Promise<Items> {
  if (Array.isArray(what)) return { items: what };
  profileHere();
  return withWorkedOut(what, () => itemsNow(what, ctxIn && listedIn(ctxIn)));
}

async function itemsNow(what: string | LexOperand | Description, ctxIn?: RunCtx): Promise<Items> {
  if (typeof what !== 'string') {
    if (!('kind' in what)) {
      const ctx = ctxIn ?? (await newCtx({}, info()));
      const all: Description = { ...what, every: true, plural: false, ordinal: undefined };
      return describedItems(all, ctx);
    }
    const set = await lexItems(what, ctxIn);
    if (set) return set;
    throw new PbError('E_INPUT', 'cannot repeat for what it names: it is not a set of elements');
  }
  const src = what.trim();
  const stored = storedItems(src);
  if (stored) return { items: stored };
  // Elements and data: the description read by the grammar, found by the evaluator, each element held as its own.
  let q: LexOperand | undefined;
  try {
    const { stepEngine } = await later(() => import('./core.ts'));
    q = readQuery(src, stepEngine());
  } catch {}
  const read = q && (await lexItems(q, ctxIn));
  if (read) return read;
  const { actions } = parseSentence(`get ${src}`);
  const of = actions[0].target;
  if (actions.length !== 1 || !of)
    throw new PbError('E_INPUT', `cannot read what to repeat for: ${what}`, {
      possibleCause:
        'this may be because it is none of what repeat reads: a list ({{orders}}), a saved key (buyers), elements (the "Order" Rows), or what a get reads',
    });
  const all: Target = 'it' in of ? of : { ...of, every: true, ordinal: undefined };
  return describedItems(all, ctxIn ?? (await newCtx({}, info())));
}

/**
 * The turns a repeat has with elements: whose it is, one after the other, and its place, undefined where it is not
 * there (`inTurn`). `tried`: a pass of a line's own phrases, false where its element went before they did anything.
 */
interface ItemTurns {
  order(first: number): AsyncIterable<number>;
  at(k: number): Promise<Place | undefined>;
  tried: ReturnType<typeof turnsOn>['tried'];
}

/** What a repeat goes through; elements have turns, in which `any` takes those that are there. */
interface Items {
  items: unknown[];
  /** Values of what may still come (a list that loads). */
  live?: boolean;
  /** Of `them`, which were waited for: how many have left. */
  gone?: number;
  turns?: (any: boolean) => ItemTurns;
  /** Each by a reference of its own, where they are kept elements. */
  named?: LexOperand[];
}

/** The members of a set of elements or of data, or undefined when the description is not one. */
async function lexItems(what: LexOperand, ctxIn?: RunCtx): Promise<Items | undefined> {
  if (what.kind !== 'thing' && what.kind !== 'it' && !isValue(what)) return undefined;
  const ctx = ctxIn ?? (await newCtx({}, info()));
  ctx.gave ??= gaveAtStart(ctx);
  const q = await withGiven(what, gaveHere(ctx));
  const found = await lexMembers(q, lexEvaluator(ctx), Date.now() + waitOf(ctx), () => theirsHere(ctx));
  // Data elements go through as their values: `for every Data Row in {{orders}}:`.
  return found && loopItems(found, ctx, () => membersNow(q, lexEvaluator(ctx)));
}

/** What a loop goes through, as its items: values as they are, and elements each held as itself. */
async function loopItems(
  found: NonNullable<Awaited<ReturnType<typeof lexMembers>>>,
  ctx: RunCtx,
  now?: () => Promise<PageNode[]>,
): Promise<Items> {
  if ('values' in found) return { items: found.values, ...('live' in found ? { live: found.live } : {}) };
  const { nodes, named, gone } = found;
  return { ...(await elementItems(nodes, ctx, now)), ...(named ? { named } : {}), gone };
}

/** How many of what a loop or a context goes through it has to run for at least. */
const leastOf = (what: unknown, ctx: RunCtx | undefined): number =>
  ctx && typeof what === 'object' && what && 'kind' in what
    ? lexEvaluator(ctx).leastDone(what as LexOperand)
    : 0;

/** What a loop over `them` goes through, on the page or in the app in focus. */
async function theirsHere(ctx: RunCtx): Promise<LoopNodes> {
  const app = appInFocus(ctx);
  if (app) return lookInApp(app, ctx).theirs();
  const looks = looksAtThem(ctx);
  return themInLoop(await itNow(ctx), {
    ...looks,
    async stands(x) {
      const at = await looks.now(x);
      return typeof at === 'string' ? at : { at, key: at.node };
    },
  });
}

/**
 * Elements as a repeat's items: what each shows, as a plain copy, and the element itself held by its
 * identity (nothing is written into the app). A pass finds the same element, or, redrawn, the one
 * its ids and its row's text keys point to; one that stays away is skipped, or stops the line (`inTurn`).
 * `now` asks for them anew.
 */
async function elementItems(nodes: PageNode[], ctx: RunCtx, now?: () => Promise<PageNode[]>): Promise<Items> {
  const items = nodes.map((n) => copyOf(n.snap, n.node));
  const app = appInFocus(ctx);
  const { page } = ctx;
  const host = app ? app.host : await hostOf(page);
  return {
    items,
    turns(any) {
      const loop = turnsOn(host, nodes, waitOf(ctx), now);
      return {
        order: (first) => loop.order(first),
        tried: (k, fn) => loop.tried(k, fn),
        async at(k) {
          for (let until = 0; ; ) {
            const x = await inTurn(loop, k, { what: 'repeat: item', any });
            if (!x) return undefined;
            const itself = heldQuery(x.held);
            if (app) return { app, node: x, loop, state: { scope: itself, prev: itself } };
            until ||= Date.now() + waitOf(ctx);
            try {
              const loc = await hold(page, x.snap, host.driver as BrowserDriver, x.node);
              return { page, loc, loop, state: { scope: itself } };
            } catch (e) {
              // The page drew it away since that look: its turn is still to come.
              if ((e as PbError).code !== 'E_STALE_REF' || Date.now() >= until) throw e;
            }
          }
        },
      };
    },
  };
}

/** What a described thing names now, as a repeat's items. */
const describedItems = async (t: Target, ctx: RunCtx): Promise<Items> =>
  elementItems((await nodesNow(t, ctx)).nodes, ctx, async () => (await nodesNow(t, ctx)).nodes);

/** The elements a thing names now where the phrases are, on the page or in the app in focus. */
async function nodesNow(t: Target, ctx: RunCtx): Promise<{ snap: Snapshot; nodes: PageNode[] }> {
  const app = appInFocus(ctx);
  const got = app ? await lookInApp(app, ctx).every(t) : await foundSet(t, ctx);
  return { snap: got.snap, nodes: got.nodes.map((node) => ({ snap: got.snap, node })) };
}

/** The elements a thing names now, in one frame, each held for input. */
async function foundSet(
  t: Target,
  ctx: RunCtx,
): Promise<{ snap: Snapshot; nodes: SNode[]; locs: Locator[] }> {
  if ('it' in t) {
    const now = ctx.prev ? await nodeIn(ctx)(ctx.prev) : undefined;
    return now
      ? { snap: now.snap, nodes: [now.node], locs: [ctx.prev!] }
      : { snap: (await pageFrame(ctx.page)).snap, nodes: [], locs: [] };
  }
  const { find, host, t: own } = await finderFor(ctx, t);
  const nodes = await find.now(finding(own), own);
  return { snap: host.last!, nodes, locs: await holdAll(ctx, host, nodes) };
}

/**
 * Run body once per item, in order (`startPass` saves what a pass gives its steps). With context, an
 * element's queries search inside it. Gives back how many there were.
 */
async function forEachItem(
  what: string | unknown[] | LexOperand | Description,
  o: EachOptions,
  body: (
    item: unknown,
    at: Place | undefined,
    k: number,
    named: LexOperand | undefined,
  ) => unknown | Promise<unknown>,
  ctx?: RunCtx,
): Promise<number> {
  let got = await itemsOf(what, ctx);
  // "every" needs one: the first is waited for, as a step waits for its thing.
  const end = Date.now() + (ctx?.timeout ?? currentSettings().waitTime ?? 5000);
  const needed = o.need === 'every' && needsOne();
  const few = () => o.need === 'every' && tooFew(what, got.items.length, needed);
  while ((got.turns || got.live) && got.gone === undefined && few() && Date.now() < end) {
    await sleep(200);
    got = await itemsOf(what, ctx);
  }
  if (few()) refusePluralOfOne(what, got.items.length);
  const { named } = got;
  const shown =
    o.shown ?? (typeof what === 'string' ? what : Array.isArray(what) ? 'the list' : 'what it names');
  const items = firstOf(got.turns ? got.items : got.items.filter(switchedOn), o.first, shown);
  if (o.need === 'every' && !items.length) noneForEvery(shown, o.written, got.gone);
  const from = ctx && got.turns && focusHere(ctx.ti);
  const turns = o.context ? got.turns?.(o.need === 'any') : undefined;
  let passes = 0;
  /** A whenever line on loops ends this one before its next pass. */
  const ended = async () => !!o.loop && !(await o.loop.goesOn(passes));
  for await (const k of turns?.order(items.length) ?? items.keys()) {
    const item = items[k];
    // A pass looks in its own element, wherever a step of the pass before went and stayed.
    if (from && passes) await returnTo(ctx, from);
    startPass(item, k + 1, !!o.context && !turns, o.loop);
    if (!turns) {
      if (await ended()) return items.length;
      await body(item, undefined, k, undefined);
    } else {
      const pass = async (here: Place) =>
        inPlace({ ...here, loop: undefined }, () => body(item, here, k, named?.[k]));
      let here = await turns.at(k);
      if (here && (await ended())) return items.length;
      while (here && !(await turns.tried(k, () => pass(here!)))) here = await turns.at(k);
      if (!here) continue;
    }
    passes++;
  }
  if (o.need === 'every' && items.length && !passes) noneForEvery(shown, o.written, items.length);
  // So many of a list are as many as were there; of elements each has its turn.
  if (turns && (o.need === 'count' || o.first !== undefined))
    refuseFewer(o.written ?? shown, passes, o.first ?? leastOf(what, ctx));
  return items.length;
}

// ---------- running ----------

/** Where a line is: what its phrases look in, and where its steps are. */
interface LineAt {
  ctx: RunCtx;
  focus: Focus;
  inside?: Place;
}

interface RunCtx {
  page: Page;
  mode: StepMode;
  timeout?: number;
  /** The phrase looks once (`immediately`): it waits for nothing. */
  once?: boolean;
  caller: Scope;
  /** The line's own scope: what a save `to the step` goes into. */
  line?: Scope;
  /** The line has a profile of its own. */
  own?: boolean;
  /** The group a user it names acts in to its end, where that is not the caller's: a line that is asked leaves nobody acting. */
  asked?: Scope;
  /** What the line has said of who acts, one for all its places. */
  says: { user?: boolean };
  prev?: Locator;
  /** The element a leading context phrase scoped the following phrases to. */
  root?: Locator;
  /** Where the frame finder looks: what a context scoped, placed and left out, and the query `it` was found by. */
  at: DriverState;
  /** The sentence being run (for the pages kept before its steps). */
  sentence?: string;
  session?: Session;
  /** Where the steps were as the phrases last looked. */
  focus?: Focus;
  ti?: TestInfo;
  /** The pages the phrases of the line were on, in turn: its end looks at each of them. */
  been: Set<Page>;
  /** While a condition is decided: where it last asked something, wherever a place it names has led that. */
  decides?: { last?: Where };
  /** A drag's destination found by the lexicon, when both sides are locked-grammar queries. */
  /** "in the \"Calculator\" App," / "in the Root Context,": the app for the rest of this sentence. */
  app?: App;
  /** The line itself says that its phrases are in another browser, tab or app. */
  led?: boolean;
  /** Where the line started, wherever its contexts and loops have led it: its Default Context. */
  started?: { focus: Focus; inside?: Place };
  /** Where the line is, while a phrase is where its own thing says: a place its other things name is told from there. */
  from?: LineAt;
  /** Where the phrases run in an app are: what a context there scoped ("in the X Table," inside it), what "it" is. */
  appAt?: { app: App; state: DriverState };
  /** The element the phrase in progress found and is acting on (for the failure recording). */
  acted?: Locator;
  /** The apps the phrase in progress read something in for what it does elsewhere (a value, what a check is held against). */
  readIn?: Set<App>;
  /** What the phrase's name goes to, found before its action, which may take it away. */
  toName?: { by: object; found: Awaited<ReturnType<typeof toName<Locator>>> };
  /** The note of the page kept before this phrase: it says which element the phrase acted on. */
  kept?: { acted?: string };
  /** Keeps the app's window this phrase is done in, once it has found what it acts on there. */
  keeps?: (found: PageNode, app: App) => void;
  /** The app the phrase in progress ends with (`… in the "Orders" App`), found once for it and for its hooks, and what the phrase was on there. */
  itsApp?: { ref: AppRef; app: Promise<App>; state?: DriverState };
  /** The steps nested under the line's colon, given what the phrase before them gave. */
  nested?: (value: unknown, gave?: Gave) => unknown;
  /** What the phrase before gave the next one as a value; undefined at the start of a line, or of a pass of its own. */
  gave?: Gave;
  /** What comes to the pages the line works, where a phrase of it waits for some of that. */
  arrivals?: LineArrivals;
  /** What the phrase in progress looked for that a person sees nothing of (`humanMode: 'fallback'`). */
  unseen?: Unseen;
  /** It goes on in full mode for that (`inModeInForce`): of all else it names a person decides. */
  falls?: true;
}

/** What a phrase that may go on in full mode looked for as a person, and found there for full mode alone. */
interface Unseen {
  what: Set<string>;
  /** It has given an input: what was done is never done again. */
  acted?: true;
}

/** How a phrase looks for things here. */
const looksIn = (ctx: RunCtx): LookMode => (ctx.falls && ctx.mode === 'full' ? 'fallback' : ctx.mode);

/**
 * What `it` is for the next phrase as a value: what the phrase before gave, else what the line is nested
 * under gave it, or the element whose steps these are.
 */
function gaveHere(ctx: RunCtx): Gave | undefined {
  return ctx.gave && Object.keys(ctx.gave).length ? ctx.gave : itsThing(ctx);
}

/**
 * What a line starts with: what the line it is nested under gave it, else the element whose steps these are,
 * else what the line before gave.
 */
function gaveAtStart(ctx: RunCtx): Gave {
  const { gave, under } = givenAtStart(ctx.caller);
  return (under || !itsThing(ctx) ? gave : undefined) ?? {};
}

/** The element or elements `it` is here, as something given: each kept as it is when it is asked for. */
function itsThing(ctx: RunCtx, words?: Gave['words'], app = appInFocus(ctx)): Gave | undefined {
  if (app) {
    const state = { ...placeIn(app, ctx) };
    if (!state.prev) return undefined;
    return { words, thing: () => lookInApp(app, { ...ctx, appAt: { app, state } }).it(words) };
  }
  const { prev, at } = ctx;
  if (!prev) return undefined;
  const place = keepPlace(at);
  return {
    words,
    async thing() {
      const all = pinned(await itNow({ ...ctx, prev }));
      const by = words?.(all.length > 1);
      const kept = await Promise.all(all.map((l, k) => keptLocator(l, by?.(k), place)));
      return kept.length > 1 ? kept : kept[0];
    },
  };
}

/** The elements a phrase gave that is on none of its own are the thing `it` is, as they are its value (in an app: `ondriver.ts`). */
async function itIsGiven(a: StepAction, value: unknown, ctx: RunCtx): Promise<void> {
  const given = runsInApp(a, ctx) ? [] : elementsGiven(a, value);
  if (!given.length) return;
  const all = await heldOnPage(given);
  setPrev(ctx, all.at(-1));
  if (all.length > 1) itOn(ctx).itIs(all);
}

/** What a phrase gave the one after it, on this page or in the app it ran in. */
const gaveOn = (a: StepAction, value: unknown, ctx: RunCtx): Gave =>
  gaveBy(a, value, isCheck(a), () =>
    a.inApp ? undefined : itsThing(ctx, wordsAfter(a) ?? gaveHere(ctx)?.words, appFor(a, ctx)),
  );

/** What an action gives a test's code: a short reference to the element it was on, on the page or in an app; none where it was on none. */
async function actedOnNote(a: StepAction, ctx: RunCtx, thing: Gave['thing']): Promise<object | undefined> {
  if (!actsOnElement(a) || !a.target) return undefined;
  if (!runsInApp(a, ctx))
    return ctx.prev && referenceTo({ element: actedOnWords(a), locator: String(ctx.prev) }, thing);
  const own = a.inApp && ctx.itsApp?.ref === a.inApp ? ctx.itsApp : undefined;
  const app = a.inApp ? await own?.app : appFor(a, ctx);
  const state = a.inApp ? own?.state : app && placeIn(app, ctx);
  const its = app && state && itsThing({ ...ctx, appAt: { app, state } }, wordsAfter(a), app);
  return its && referenceTo({ element: actedOnWords(a), app: app!.name }, thing ?? its.thing);
}

/** A phrase standing for a thing alone, to find it by. */
const finding = (t: Target): StepAction => ({ word: 'find', target: t }) as StepAction;

/**
 * The element a failed phrase meant to act on when it never got to act (covered until its time ran
 * out): the first the frame has for its thing, shown or not, found once with no wait.
 */
async function meantElement(a: StepAction, ctx: RunCtx): Promise<Locator | undefined> {
  const t = a.target;
  if (runsInApp(a, ctx) || !ctx.page || !t || 'it' in t || listOf(t) || !actsOnElement(a)) return undefined;
  const { find, host, t: own } = await finderFor(ctx, t, 'full');
  const [n] = await find.now(finding(own), own, 'full');
  return n && hold(ctx.page, host.last!, host.driver as BrowserDriver, n);
}

/**
 * The frame finder on this page for one thing, in the place the context gives: what a context
 * scoped, what it placed and left out, and `it`.
 */
async function finderFor<T extends Target>(
  ctx: RunCtx,
  t0: T,
  mode: LookMode = looksIn(ctx),
  reveal?: RevealAllow,
) {
  if (!ctx.page) throw noBrowser(ctx);
  // A named element it is placed by (`click the "OK" Button in {{d}}`): that same element, found the way
  // a named target is.
  const t = await atKept(t0, findsKept(ctx));
  const state: DriverState = {
    get scope(): Query | undefined {
      return ctx.at.scope;
    },
    get prev() {
      return ctx.at.prev;
    },
    set prev(q) {
      ctx.at.prev = q;
    },
    with: ctx.at.with,
    apart: ctx.at.apart,
    from: ctx.at.from,
  };
  return {
    ...pageFinder(ctx.page, {
      mode,
      timeout: waitOf(ctx),
      state: () => state,
      ...(reveal ? { reveal } : {}),
      opened: (said) => {
        openedNow.push(said);
      },
      fill: text,
      ...notesUnseen(ctx),
    }),
    t,
  };
}

/** What a finder tells a phrase that may go on in full mode: what is there, and a person sees nothing of. */
const notesUnseen = ({ unseen }: RunCtx) =>
  unseen && {
    unseen: (what: string, is: boolean) => void (is ? unseen.what.add(what) : unseen.what.delete(what)),
  };

/** A held element in the frame now; in full mode one that hid since too. */
const nodeIn = (ctx: RunCtx) => (ctx.mode === 'full' ? nodeLeft : nodeNow);

/** The element a name stands for, on the page in focus: itself, or what its description finds where it was looked for. */
async function namedOnPage(ref: NamedTarget, ctx: RunCtx, how: FindingNamed = {}): Promise<Locator> {
  const outOfSight = async () => {
    const at = await namedLeft(ref, ctx.page);
    return at?.node.level === 'hidden' ? at : undefined;
  };
  const hidden = ctx.mode === 'full' ? await outOfSight() : undefined;
  if (hidden) return (await holdSame(ctx.page, hidden, Date.now() + waitOf(ctx))).loc;
  try {
    return await shownByName(ref, ctx, how);
  } catch (e) {
    const at = (e as PbError).code === 'E_NOT_FOUND' ? await outOfSight() : undefined;
    if (!at) throw e;
    ctx.unseen?.what.add(`{{${ref.$named}}}`);
    throw new PbError(
      'E_NOT_FOUND',
      `{{${ref.$named}}} is hidden (${at.node.why ?? 'never drawn'}): a person cannot see it`,
      { possibleCause: 'this may be because the page hid it since it was named, or it is still coming in' },
    );
  }
}
const shownByName = (ref: NamedTarget, ctx: RunCtx, { wait, alone }: FindingNamed): Promise<Locator> =>
  findNamedLocator(
    ref,
    ctx.page,
    async (what, at) => {
      const there: RunCtx = { ...ctx, prev: undefined, at, ...(wait === undefined ? {} : { timeout: wait }) };
      if (!('of' in what)) return findOne(what, there);
      const n = await memberNow(what, pageEvaluator(there), waitOf(there));
      return n && holdFound(there, n);
    },
    { wait: wait ?? waitOf(ctx), ...(alone ? { alone } : {}) },
  );

/** The same, held by its identity in the frame now. */
async function holdNamed(ref: NamedTarget, ctx: RunCtx, wait?: number): Promise<HeldNode> {
  const now = (await namedSeen(ref, ctx.page)) ?? (await nodeIn(ctx)(await namedOnPage(ref, ctx, { wait })));
  if (!now)
    throw new PbError('E_NOT_FOUND', `{{${ref.$named}}}: the named element was not found`, {
      possibleCause: 'this may be because the element it names is no longer on the page',
    });
  return heldAt(now);
}

/** How the elements that names keep are found on this page. */
const findsKept = (ctx: RunCtx): FindsKept => ({
  timeout: waitOf(ctx),
  named: (ref, wait) => holdNamed(ref, ctx, wait),
});

/**
 * The time a phrase has: the step's own where it gives one, else the setting `waitTime` as it stands when
 * the phrase asks, since a line may have changed it; none: Playwright's own.
 */
const timeOf = (ctx: RunCtx): number | undefined => ctx.timeout ?? currentSettings().waitTime;

/** How long a phrase waits here. */
const waitOf = (ctx: RunCtx): number => timeOf(ctx) ?? 5000;

type RevealAllow = () => Partial<Record<RevealAction['action'], boolean>>;

/** An element of the host's frame, held for input. */
const holdOn = (ctx: RunCtx, host: DriverHost, node: SNode, named?: (n: SNode) => ReturnType<Named>) =>
  holdSame(
    ctx.page,
    { snap: host.last!, node, driver: host.driver as BrowserDriver },
    Date.now() + waitOf(ctx),
    named && (() => named(node)),
  );

/** Each node of a frame, held for input. */
const holdAll = (ctx: RunCtx, host: DriverHost, nodes: SNode[]): Promise<Locator[]> =>
  Promise.all(nodes.map(async (n) => (await holdOn(ctx, host, n)).loc));

/**
 * The elements a thing names now, each held for input (none is an answer); `it` is the element the step before
 * acted on. Where one goes as it is taken hold of, what is there then is the answer, and no wait for that one.
 */
async function findNow(t: Target, ctx: RunCtx, mode: LookMode = looksIn(ctx)): Promise<Locator[]> {
  if ('it' in t) {
    // What of it hid since is noted, where the phrase may go on in full mode.
    if (ctx.unseen) await itThereNow(ctx);
    return pinned(await itNow(ctx));
  }
  const { find, host, t: own } = await finderFor(ctx, t, mode);
  const end = Date.now() + waitOf(ctx);
  for (let looks = 1; ; looks++) {
    const [first, ...rest] = await find.now(finding(own), own, mode);
    if (!first) return [];
    // The first is `it` after; of the others most are only read.
    const snap = host.last!;
    const driver = host.driver as BrowserDriver;
    try {
      return await Promise.all([
        hold(ctx.page, snap, driver, first),
        ...rest.map((n) => holdLater(ctx.page, snap, driver, n)),
      ]);
    } catch (e) {
      if ((e as PbError).code !== 'E_STALE_REF' || (looks > 3 && Date.now() >= end)) throw e;
    }
    await sleep(40);
  }
}

/**
 * The one element a thing names, waited for and brought into view as a person would; `it` is the
 * element the step before acted on.
 */
async function findOne(t: Target, ctx: RunCtx): Promise<Locator> {
  if ('it' in t) {
    if (!ctx.prev) throw noIt();
    return ctx.prev;
  }
  const { find, host, t: own } = await finderFor(ctx, t);
  const n = await notFoundSaid(finding(t), ctx, () => find.target(find.desc(finding(own), own)));
  return (await holdOn(ctx, host, n)).loc;
}

/** The element a context names as the place to look in, held for the steps after it. */
async function findPlace(t: Target, ctx: RunCtx): Promise<{ place: HeldNode; held: Locator }> {
  if ('it' in t) {
    const held = await findOne(t, ctx);
    const now = await nodeIn(ctx)(held);
    if (!now) throw new PbError('E_STALE_REF', '"it" was removed');
    return { place: heldAt(now), held };
  }
  const { find, host, t: own } = await finderFor(ctx, t);
  const { place, node } = await notFoundSaid(finding(t), ctx, () => find.place(own));
  return { place, held: (await holdOn(ctx, host, node)).loc };
}

/** The refusal of a thing that is there and that a person cannot see (see-through, not displayed, out of the window's size), as the line calls it. */
function notSeen(a: StepAction, called: string, n: SNode): PbError {
  if (n.why === 'transparent') {
    let o = 1;
    for (let e: Element | null = n.el; e; e = e.parentElement) {
      const v = e.getAttribute('data-pb-opacity');
      if (v !== null) o *= Number(v);
    }
    return new PbError(
      'E_STATE',
      `${called} is transparent (opacity ${Math.round(o * 1000) / 1000}): a person cannot see it to ${a.word} it`,
      {
        possibleCause:
          'this may be because it is still fading in, or it is hidden on purpose (full mode acts on hidden elements)',
      },
    );
  }
  return new PbError(
    'E_STATE',
    `${said(a)}: ${n.ref} (${n.role}${n.name ? ` "${n.name}"` : ''}) is ${n.level === 'reachable' ? 'not shown yet' : 'hidden'}${n.why ? ` (${n.why})` : ''}: a person cannot see it to ${a.word} it`,
    {
      possibleCause:
        'this may be because it shows only at another window size, after something else is done, or not at all (full mode acts on hidden elements)',
    },
  );
}

/**
 * A thing not found says so in a person's words: nothing is called that, or nothing a person can
 * see is (its name only under the hood).
 */
async function notFoundSaid<T>(a: StepAction, ctx: RunCtx, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const t = a.target;
    if ((e as PbError).code !== 'E_NOT_FOUND' || !t || 'it' in t || listOf(t)) throw e;
    const d = t as Description;
    if (isMany(d) || d.ordinal !== undefined || d.context.length || !d.category) throw e;
    // Found when what a person cannot see counts too: say why a person cannot.
    const full =
      ctx.mode === 'human' ? await foundSet(d, { ...ctx, mode: 'full' }).catch(() => undefined) : undefined;
    const n = full?.nodes[0];
    // There, but not for a person: say which it is.
    if (n && n.level !== 'visible') throw notSeen(a, targetLabel(d), n);
    // It is there for a person: what was not found is something else (an option of its list).
    if (n && (await foundSet(d, ctx).catch(() => undefined))?.nodes.length) throw e;
    const hiddenName = !!n;
    throw new PbError(
      'E_NOT_FOUND',
      `${said(a)}: no ${d.category}${d.text !== undefined ? ` is called "${d.text}"` : ' was found'}${
        hiddenName ? ' that a person can see (the name is only under the hood)' : ''
      }`,
      {
        possibleCause: hiddenName
          ? HOOD_NAME
          : ((e as PbError).possibleCause ??
            'this may be because nothing on the page matches the description yet'),
      },
    );
  }
}

/** How a list of things, and a wait for one of several, are looked for on this page. */
function listsOn(ctx: RunCtx): ListPlace {
  return {
    ...itOn(ctx),
    timeout: waitOf(ctx),
    one: (a) => inModeInForce(a, ctx),
    async holds(a) {
      // One look; `it` after it is the thing it holds for.
      const look: RunCtx = { ...ctx, timeout: 0 };
      try {
        await runAction(a, look);
      } catch (e) {
        if (doesNotHold(a, e)) return false;
        throw e;
      }
      if (look.prev) ctx.prev = look.prev;
      return true;
    },
    async first(ts, every) {
      const i = await firstShown(ts, !!every, itOn(ctx), async (thing, keep) => {
        // What is to go is gone once no person sees it, whatever the mode.
        const mode = keep ? looksIn(ctx) : 'human';
        if ('it' in thing) {
          // As any thing shows: what is over it does not take it away.
          const { there, gone } = await itThereNow(ctx);
          return (
            !gone && !!there.length && there.every(({ node }) => mode !== 'human' || node.level !== 'hidden')
          );
        }
        const { find, host, t: own } = await finderFor(ctx, thing, mode);
        const snap = await host.snap();
        const q = find.words(own);
        const nodes = picked(q, await find.matchAll(snap, q, mode));
        if (keep) oneMeant(thing, nodes.length);
        if (keep && nodes.length) {
          if (isMany(thing))
            await setFound(
              ctx,
              nodes.map((node) => ({ snap, node })),
            );
          else {
            const driver = host.driver as BrowserDriver;
            setPrev(ctx, await holdSeen(ctx.page, { snap, node: nodes[0], driver }));
          }
        }
        return !!nodes.length;
      });
      // One of them is there for a person: that they see nothing of another decides nothing.
      if (i !== undefined) ctx.unseen?.what.clear();
      return i;
    },
    failSoftly: (a, err) => kitOf(ctx).failSoftly(a, err),
  };
}

/** An element the lexicon found, held for input in the frame now. */
async function holdFound(ctx: RunCtx, { snap, node }: PageNode): Promise<Locator> {
  const { driver } = await pageFrame(ctx.page);
  return (await holdSame(ctx.page, { snap, node, driver }, Date.now() + waitOf(ctx))).loc;
}

/** One of those `it` stands for: held for input, or, where it was gone when it was to be, by its identity alone. */
type OfIt = Locator | HeldNode;

/** Those of them that are held for input. */
const pinned = (all: readonly OfIt[]): Locator[] => all.filter((x): x is Locator => !(x instanceof HeldNode));

/**
 * The groups phrases were on (`ensure every Checkbox is checked, then click them`), by the one of them that
 * `it` holds: a phrase on `it` or `them` visits each. The rest of a group a check found is held only when one
 * asks.
 */
const groups = new WeakMap<Locator, () => Promise<OfIt[]>>();

/** What a check found, as `it` and `them` for the phrase after: one element, a group, or none. */
function setThem(ctx: RunCtx, first: Locator | undefined, rest?: () => Promise<OfIt[]>): void {
  ctx.prev = first;
  if (!first) return;
  // By itself it is itself alone, whatever group it was one of.
  if (rest) groups.set(first, async () => [first, ...(await rest())]);
  else groups.delete(first);
}

/** `it` on this page, for a phrase that is on several: after it, it is all of them, and the last where one is meant. */
const itOn = (ctx: RunCtx): ItPlace<Locator> => ({
  it: () => ctx.prev,
  among: letGo,
  itIs(all) {
    const parts = all.map((l) => groups.get(l) ?? (() => Promise.resolve([l])));
    ctx.prev = all.at(-1)!;
    groups.set(ctx.prev, async () => (await Promise.all(parts.map((of) => of()))).flat());
  },
  asNow() {
    const { prev } = ctx;
    return () => {
      ctx.prev = prev;
    };
  },
});

/** What `it` holds: the group a phrase was on, or the one element. */
async function itNow(ctx: RunCtx): Promise<OfIt[]> {
  if (!ctx.prev) throw noIt();
  return (await groups.get(ctx.prev)?.()) ?? [ctx.prev];
}

/** What `it` holds of what is there now, in the frame now, an element named twice once, and how many are not. */
async function itThereNow(ctx: RunCtx, find = nodeIn(ctx)): Promise<{ there: NodeNow[]; gone: number }> {
  const there = new Map<string, NodeNow>();
  let gone = 0;
  for (const x of await itNow(ctx)) {
    const now = x instanceof HeldNode ? undefined : await find(x);
    if (now) there.set(now.node.ref, now);
    else if (x instanceof HeldNode || isHeld(x)) gone++;
    if (!now && ctx.unseen && !(x instanceof HeldNode) && (await nodeLeft(x))) ctx.unseen.what.add('it');
  }
  return { there: [...there.values()], gone };
}

/** Of how many that are there one of those `it` holds could be any, where nothing tells which: 0 where each is told, or gone. */
async function itMayBe(ctx: RunCtx): Promise<number> {
  for (const x of await itNow(ctx)) {
    const n =
      x instanceof HeldNode
        ? await pageFrame(ctx.page).then(({ snap, driver }) => x.mayBe(frameOn({ driver, last: snap }, snap)))
        : (await nodeIn(ctx)(x))
          ? 0
          : await mayBeNow(x);
    if (n) return n;
  }
  return 0;
}
/** The same for what asks whether it is there. */
async function itAsked(ctx: RunCtx): ReturnType<typeof itThereNow> {
  const now = await itThereNow(ctx);
  const may = now.gone ? await itMayBe(ctx) : 0;
  if (may) throw itUntold(may);
  return now;
}

/** What a check found, each held by its identity until a phrase asks for them, and those gone by then when they are back. */
async function setFound(ctx: RunCtx, found: PageNode[]): Promise<void> {
  const [first, ...more] = found;
  if (!first) return setThem(ctx, undefined);
  const { page } = ctx;
  const { driver } = await pageFrame(page);
  const held = more.map((n) => heldAt({ ...n, driver }));
  const locs: Locator[] = [];
  setThem(
    ctx,
    await holdSeen(page, { ...first, driver }),
    more.length
      ? async () => {
          const { snap, driver: now } = await pageFrame(page);
          return Promise.all(
            held.map(async (x, k) => {
              const node = locs[k] ? undefined : x.in(snap)[0];
              if (node)
                locs[k] = (await holdSame(page, { snap, node, driver: now }, Date.now() + waitOf(ctx))).loc;
              return locs[k] ?? x;
            }),
          );
        }
      : undefined,
  );
}

/** `it` for the phrase after: the element held. */
function setPrev(ctx: RunCtx, loc: Locator | undefined): void {
  ctx.prev = loc;
  ctx.at = { ...ctx.at, prev: undefined };
}

/** Answers and blocks per page and pattern, so "stop answering" can remove them. */
const routes = new WeakMap<Page, Map<string, (u: URL) => boolean>>();

/** The network in steps: answer, block, stop, offline, online. */
async function runNetwork(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const page = ctx.page;
  if (a.net === 'offline' || a.net === 'online') return page.context().setOffline(a.net === 'offline');
  const key = String(a.value);
  const mine = routes.get(page) ?? new Map();
  routes.set(page, mine);
  const old = mine.get(key);
  if (old) await page.unroute(old);
  if (a.net === 'stop') {
    mine.delete(key);
    return;
  }
  const match = addressFits(String(resolve(key)));
  const fn = (u: URL) => match(u.toString());
  mine.set(key, fn);
  if (a.net === 'block') return page.route(fn, (r) => r.abort());
  const body = a.input !== undefined ? written(a, a.input) : '';
  const isText = typeof body === 'string';
  await page.route(fn, (r) =>
    r.fulfill({
      status: a.status ?? 200,
      // An answer is readable from any page (a mock never trips over CORS).
      headers: { 'access-control-allow-origin': '*' },
      contentType: isText ? 'text/plain' : 'application/json',
      body: isText ? (body as string) : JSON.stringify(body),
    }),
  );
}

const clocks = new WeakSet<Page>();
/** The page's clock, through Playwright's clock. */
async function runClock(a: StepAction, ctx: RunCtx): Promise<void> {
  const page = ctx.page;
  const when = () => {
    const v = written(a);
    if (typeof v === 'number') return new Date(v);
    const d = dateOf(plainOf(v, 'date'));
    // A time written with no zone is what the page's own clock shows, so it is this machine's.
    return /(?:Z|[+-]\d{2}:?\d{2})$/.test(String(v).trim()) && String(v).includes(':')
      ? d
      : new Date(d.getTime() + d.getTimezoneOffset() * 60_000);
  };
  const install = async (time?: Date) => {
    if (clocks.has(page)) return;
    await page.clock.install(time ? { time } : {});
    clocks.add(page);
  };
  switch (a.clock) {
    case 'set':
    case 'pause': {
      // Set and pause both stop the clock at that time; moving it forward then starts from there.
      // The clock starts a second early: pausing at the time itself can race the running clock
      // ("Cannot fast-forward to the past" on a slow machine). A clock already past
      // the time is set back first.
      const t = when();
      const before = new Date(t.getTime() - 1000);
      await install(before);
      try {
        return await page.clock.pauseAt(t);
      } catch (e) {
        if (!/past/i.test((e as Error).message)) throw e;
        await page.clock.setSystemTime(before);
        return page.clock.pauseAt(t);
      }
    }
    case 'forward':
      await install();
      return page.clock.fastForward(lengthSaid(a)!);
    default:
      await install();
      return page.clock.resume();
  }
}

let masterHealth: Settings['health'] | undefined;
/** The checks a block below the master block attaches, run before the step (health.ts). */
async function healthForStep(ti: object, ctx: RunCtx): Promise<void> {
  const st = currentSettings();
  // Quick way out: nothing beyond the master block's checks (the usual case).
  const keys = Object.keys(st.health);
  const masterNow = (masterHealth ??= (() => {
    try {
      return runSettings(process.cwd(), 'launch').health;
    } catch {
      return SETTINGS_DEFAULTS.health;
    }
  })());
  if (keys.every((k) => JSON.stringify(masterNow[k]) === JSON.stringify(st.health[k]))) return;
  const master: Settings['health'] = masterNow;
  const results = await healthBefore(ti, st.health, master, {
    root: process.cwd(),
    network: st.network,
    step: (sentence) => runSentence(ctx.page, sentence, { timeout: ctx.timeout }).then(() => undefined),
  });
  for (const r of results)
    recordEvent({ type: 'log', level: r.level === 'pass' ? 'info' : 'warn', msg: `health ${healthLine(r)}` });
}

/**
 * Who does a phrase, and where: a user it names acts for the rest of the group, in the browser the steps are
 * in (users and browsers are separate entities, AGENTS.md principle 16).
 */
async function placeForActor(a: StepAction, ctx: RunCtx): Promise<void> {
  // The name is read as whoever acts before it.
  const { actor } = a;
  if (actor) {
    const name = await withWorkedOut(actor, async () => text(actor));
    actAs(name, ctx.asked ?? (ctx.own && ctx.line ? groupOf(name, ctx.line, ctx.caller) : ctx.caller));
  } else needActing();
  if (a.actor || a.setting === 'user') ctx.says.user = true;
  focusCtx(ctx);
}

/** The page steps act on here: the tab they are in of the browser in focus, else the test's page. */
export function pageInFocus(): Page | undefined {
  const { tab, unsure } = placeNow(info());
  if (unsure) throw unsure;
  return tab ?? currentPage();
}

/** The phrases go on where the steps are: a step may have gone to another browser or tab since the last one. */
function focusCtx(ctx: RunCtx): void {
  const at = focusHere(ctx.ti);
  const { browser, tab, unsure } = placeNow(ctx.ti);
  if (at === ctx.focus && browser === ctx.session) return;
  ctx.focus = at;
  if ((!browser && !unsure) || (browser === ctx.session && tab === ctx.page)) return;
  ctx.session = browser;
  moveTo(ctx, tab!);
}

/** Another page: what the phrases before looked in, and `it`, are of the one left. */
function moveTo(ctx: RunCtx, page: Page, session = ctx.session): void {
  Object.assign(ctx, { page, session, prev: undefined, root: undefined, at: {} });
}

function browserPick(a: StepAction, ctx: RunCtx): BrowserPick {
  if (a.index !== undefined) return { index: a.index };
  if (a.tab) return { which: a.tab };
  if (a.value !== undefined) return { name: writtenText(a, a.value) };
  // `the Browser`, with nothing that says which: the one in focus, an app over it or not.
  return { key: focusedBrowser(ctx.ti)?.key ?? 'main' };
}

/** Put a browser in front, and the phrases in it, with no app over it. */
async function goToBrowser(ctx: RunCtx, pick: BrowserPick): Promise<void> {
  const s = await switchBrowser(ctx.ti, pick);
  Object.assign(ctx, { app: undefined, appAt: undefined });
  moveTo(ctx, tabIn(focusHere(ctx.ti), s)!, s);
}

/** Apply a saved browser state (cookies, local storage) to a browser that is already open. */
async function restoreState(
  s: Session,
  state: {
    cookies?: Parameters<Session['context']['addCookies']>[0];
    origins?: { origin: string; localStorage: { name: string; value: string }[] }[];
  },
): Promise<void> {
  if (state.cookies?.length) await s.context.addCookies(state.cookies);
  if (!state.origins?.length) return;
  // Local storage is written by a script of PlayBlocks' own in its isolated world (the storage is
  // the origin's, shared with the page), in every document of every tab, before the page's own scripts.
  mayRun('restoring local storage', 'isolated', reachOf('steps'));
  const source = state.origins
    .map(
      (o) =>
        `if (location.origin === ${JSON.stringify(o.origin)}) for (const i of ${JSON.stringify(o.localStorage)}) localStorage.setItem(i.name, i.value);`,
    )
    .join('\n');
  const into = (p: Page) => new IsolatedWorld(p, { name: 'playblocks-state' }).start(source).catch(() => {});
  for (const p of s.pages) await into(p);
  s.context.on('page', (p) => void into(p));
}

/**
 * A named place: one of the data tree's apps/ or pages/ folder; a place nobody defined is an error. A place
 * is a URL, or an object with url (an app also its login steps); a page may give app and path instead.
 */
const placeOf = (
  kind: 'app' | 'page',
  name: string,
): Promise<{ url: string; def: Record<string, unknown> }> => settling(() => placeNamed(kind, name));

function placeNamed(kind: 'app' | 'page', name: string): { url: string; def: Record<string, unknown> } {
  const folder = kind === 'app' ? 'apps' : 'pages';
  const pick = (all: unknown): unknown => {
    if (!all || typeof all !== 'object') return undefined;
    const k = Object.keys(all).find((x) => x.toLowerCase() === name.toLowerCase());
    return k ? (all as Record<string, unknown>)[k] : undefined;
  };
  let def = pick(resolve(`{{data:${folder}}}`));
  // An app folder (apps/<Name>/): its typed values and what its values flow worked out.
  if (def === undefined && kind === 'app') {
    const v = appValues(name);
    if (Object.keys(v).length) def = v;
  }
  if (def === undefined)
    throw new PbError('E_NOT_FOUND', `the "${name}" ${kind === 'app' ? 'App' : 'Page'} does not exist`, {
      possibleCause: `this may be because there is no data/${folder}/${name.toLowerCase()}.yaml with a url`,
    });
  def = resolveDeep(def);
  const d = (typeof def === 'string' ? { url: def } : def) as Record<string, unknown>;
  let url = typeof d.url === 'string' ? d.url : '';
  if (!url && kind === 'page' && typeof d.app === 'string') {
    const base = placeNamed('app', d.app).url.replace(/\/$/, '');
    url = `${base}/${String(d.path ?? '').replace(/^\//, '')}`;
  }
  if (!url) throw new PbError('E_INPUT', `the "${name}" ${kind === 'app' ? 'App' : 'Page'} has no url`);
  return { url, def: d };
}

/**
 * A desktop app's own definition, if the project has one: data/apps/<name>.yaml with a program (and the
 * window's title, when it differs from the name). An app with only a url is a web app: it is navigated to,
 * not opened.
 */
const desktopDef = (name: string): Promise<{ program?: string; window?: string }> =>
  settling(() => desktopNamed(name));

function desktopNamed(name: string): { program?: string; window?: string } {
  const pick = (all: unknown): unknown => {
    if (!all || typeof all !== 'object') return undefined;
    // "Test App" is data/apps/test-app.yaml (or test_app, TestApp).
    const key = (x: string) => x.toLowerCase().replace(/[\s_-]+/g, '');
    const k = Object.keys(all).find((x) => key(x) === key(name));
    return k ? (all as Record<string, unknown>)[k] : undefined;
  };
  const def = pick(resolve('{{data:apps}}'));
  if (!def || typeof def !== 'object') return {};
  const d = resolveDeep(def) as Record<string, unknown>;
  if (typeof d.program !== 'string' && typeof d.url === 'string')
    throw new PbError('E_INPUT', `the "${name}" App is a web app (it has a url and no program)`, {
      possibleCause: `this may be because data/apps/${name.toLowerCase()}.yaml gives a url and no program, so it opens by navigating to the "${name}" App`,
    });
  return {
    ...(typeof d.program === 'string' ? { program: d.program } : {}),
    ...(typeof d.window === 'string' ? { window: d.window } : {}),
  };
}

function appOpts(): { by: string; step?: string; cwd: string } {
  return { by: userActing(), step: data.scope.name, cwd: process.cwd() };
}

/**
 * A Text not found on a page with a canvas while canvas text is off: the text may be drawn on the
 * canvas, which nothing reads then. A tentative cause, never a verdict.
 */
async function canvasCause(e: Error, a: StepAction, ctx: RunCtx): Promise<void> {
  const t = a.target;
  if (runsInApp(a, ctx)) return;
  if (!t || 'it' in t || t.category !== 'Text' || !ctx.page || ctx.page.isClosed() || canvasTextOn()) return;
  if (!/not found|nothing matches|is called|to be visible|not visible|Timeout|exceeded/i.test(e.message))
    return;
  const { snap } = await pageFrame(ctx.page);
  if (!snap.nodes.some((n) => n.tag === 'canvas')) return;
  addToError(
    e,
    'Possible cause: the text may be drawn on a canvas, and canvas text is off here (canvasText: true on the block finds it; it needs the level page)',
  );
}

/** What carries a name a person would type in a step: controls, headings, labels and anything with a role. */
const NAMED_ROLES =
  /^(button|link|heading|tab|option|menuitem\w*|checkbox|radio|switch|textbox|searchbox|combobox|listbox|cell|columnheader|rowheader|treeitem|row|dialog|region|img)$/;
const NAMED_TAGS = /^(button|a|label|h[1-4]|input|select|textarea|summary|legend|th|option)$/;

/** The text of a phrase that failed is a secret of the test where it was for a field that holds one (`wasForSecret`). */
async function maskLost(a: StepAction, ctx: RunCtx): Promise<void> {
  const app = appFor(a, ctx);
  const page = !app && ctx.page && !ctx.page.isClosed() ? ctx.page : undefined;
  const snap = app ? app.host.last : page && (await pageFrame(page)).snap;
  if (wasForSecret(a.target, snap)) addSecret(resolve(a.value!), { owner: getTestScope() });
}

/** Close names, on the page or in the app the phrase ran in, for a description that matched nothing, added to the error. */
async function suggestNames(e: Error, a: StepAction, ctx: RunCtx): Promise<void> {
  const t = a.target;
  const app = appFor(a, ctx);
  if (!t || 'it' in t || !t.text || a.inApp) return;
  if (!app && (!ctx.page || ctx.page.isClosed())) return;
  if (!/element\(s\) not found|not found|nothing matches|to be visible|Timeout|is called/i.test(e.message))
    return;
  if (/did you mean/.test(e.message)) return;
  const want = t.text.toLowerCase();
  // The names a person reads there now, from the frame.
  const snap = app ? app.host.last : (await pageFrame(ctx.page)).snap;
  if (!snap) return;
  // What is there under that very name, in other letters or as another type: the likely mistake.
  const called: Description = { text: t.text, adverb: 'loosely', exact: true, states: [], context: [] };
  const found = query(snap, thingQuery({ ...called, every: true }), { mode: ctx.mode, level: 'visible' })
    .slice(0, 3)
    .flatMap((m) => nameElement(snap, snap.node(m.ref), { mode: ctx.mode }).thing ?? []);
  const same = [...new Set(found)];
  if (same.length) {
    const has = `The ${app ? `"${app.name}" App` : 'page'} has ${same.length > 1 ? 'them' : 'it'} under that name.`;
    e.message = `${e.message}\nDid you mean ${same.join(' or ')}? ${has}`;
    return;
  }
  const out = new Set<string>();
  const add = (v0: string | null | undefined) => {
    const v = (v0 ?? '').replace(/\s+/g, ' ').trim();
    if (v && v.length <= 80) out.add(v);
  };
  for (const n of snap.nodes) {
    if (!NAMED_ROLES.test(n.role) && !NAMED_TAGS.test(n.tag)) continue;
    add(n.name);
    add(n.el.getAttribute('placeholder'));
    add(n.el.getAttribute('title'));
    if (!['input', 'select', 'textarea'].includes(n.tag)) add(n.text);
  }
  const names = [...out];
  const close = names
    .flatMap((n) => {
      const has = n.toLowerCase();
      if (has === want) return [];
      const part = has.includes(want) || want.includes(has);
      const d = nearBy(want, n) ?? (part ? Math.abs(n.length - want.length) : undefined);
      return d === undefined ? [] : [{ n, d }];
    })
    .sort((x, y) => x.d - y.d)
    .slice(0, 3)
    .map(({ n }) => `"${n}"`);
  if (close.length)
    e.message = `${e.message}\nDid you mean ${close.join(' or ')}? Nothing ${app ? `in the "${app.name}" App` : 'on the page'} is named "${t.text}".`;
}

/** The desktop app a phrase with no context of its own acts in: the sentence's app, else the focused one. */
function appInFocus(ctx: RunCtx): App | undefined {
  return ctx.app ?? focusedApp(ctx.ti);
}

/** The app or the page a kept element is in. */
type Home = { app: App } | { page: Page };

/**
 * Where a phrase that names a kept element ({{order}}) runs: the app or the page the element is in,
 * whatever is in focus; undefined where it names none, or its page is closed.
 */
function homeOf(a: StepAction, ctx: RunCtx): Home | undefined {
  const home = homeOfAll(keptIn(a, comparedValues(a)), a, ctx);
  // `it`: where the phrase before found it.
  const page = !home && a.target && 'it' in a.target && ctx.prev ? pageOfHeld(ctx.prev) : undefined;
  if (home) return home;
  if (page && !page.isClosed() && page !== ctx.page && !ctx.app) return { page };
  return mouseHome(a, ctx);
}

const NO_TEST = {};
/** Where each test holds the mouse down, the latest last. */
const mouseDown = new WeakMap<object, Home[]>();
const sameHome = (a: Home, b: Home): boolean =>
  'app' in a ? 'app' in b && a.app === b.app : 'page' in b && a.page === b.page;
const mouseHeld = (ctx: RunCtx): Home[] =>
  (mouseDown.get(ctx.ti ?? NO_TEST) ?? []).filter((h) => ('app' in h ? !h.app.closed : !h.page.isClosed()));

/**
 * Where the mouse is held down, for a phrase that lets go of it or moves it and says no place of its own:
 * it is one mouse, and is held where it was pressed.
 */
function mouseHome(a: StepAction, ctx: RunCtx): Home | undefined {
  if ((a.mouse !== 'up' && a.mouse !== 'move') || ctx.led) return undefined;
  const held = mouseHeld(ctx);
  const app = appInFocus(ctx);
  return held.some((h) => sameHome(h, app ? { app } : { page: ctx.page })) ? undefined : held.at(-1);
}

/** What a phrase did to the mouse's button in the place it was done: pressed it, let go, or clicked with it. */
function noteMouse(a: StepAction, at: Home, ctx: RunCtx): void {
  if (a.mouse === 'move' || !carriesTag('verb', a.word, 'mouse')) return;
  const held = mouseHeld(ctx).filter((h) => !sameHome(h, at));
  mouseDown.set(ctx.ti ?? NO_TEST, a.mouse === 'down' ? [...held, at] : held);
}

/** The one place these are kept in; undefined with none. */
function homeOfAll(refs: NamedTarget[], a: StepAction, ctx: RunCtx): Home | undefined {
  let home: Home | undefined;
  let first = '';
  for (const ref of refs) {
    const held = namedInApp(ref);
    const app = held && allApps(ctx.ti).apps.find((x) => held.isIn(x.host));
    if (held && !app)
      throw new PbError('E_NOT_FOUND', `${said(a)}: the app {{${ref.$named}}} was named in is closed`);
    const page = held ? undefined : pageOfNamed(ref);
    const at = app ? { app } : page && { page };
    if (!at) continue;
    if (home && ('app' in home ? home.app !== app : home.page !== page))
      throw new PbError(
        'E_INPUT',
        `${said(a)}: {{${first}}} and {{${ref.$named}}} are kept in two browsers or apps`,
        { possibleCause: 'this may be because a line is done in one: a line for each goes where its own is' },
      );
    first ||= ref.$named;
    home ??= at;
  }
  return home;
}

/** Where an element was kept, for a value that is read there while the phrase stays where it is. */
class KeptAt {
  readonly home: Home;
  constructor(home: Home) {
    this.home = home;
  }
}

/**
 * A phrase that holds its thing against a value read off an element kept in another browser, tab or app
 * (`ensure the 1st Cell text equals the 1st Cell text in {{order}}`), or uses one (`enter the {{order}} text
 * into the "Name" Textbox`): that value is read where the element is, and the phrase's own thing where the
 * phrase is.
 */
function comparedWhereKept(a: StepAction, ctx: RunCtx): StepAction {
  const { check } = a.lex ?? {};
  const values = comparedValues(a);
  if (!check && !values.length) return a;
  const used = new Set(a.reads?.map((x) => x.query));
  const own = homeOf(a, ctx);
  const led = own && !atHome(own, ctx);
  // One page holds both, and nothing says that the thing a check is on is in the other's.
  if (
    led &&
    check &&
    check.subject.kind !== 'value' &&
    asksWhichOne(check.claim) &&
    !keptBy([check.subject]).length
  )
    throw new PbError('E_INPUT', `${said(a)}: nothing says that both are in one place`, {
      possibleCause:
        'this may be because one of them was kept in another browser, tab or app: a context in front looks for both there (in {{order}}, ensure …)',
    });
  const app = appInFocus(ctx);
  const at: Home = own ?? (app ? { app } : { page: ctx.page });
  const moved = new Map<object, object>();
  for (const v of values) {
    const home = homeOfAll(keptBy([v]), a, ctx);
    if (!home && led && (check || used.has(v)) && readsPage(v))
      throw new PbError(
        'E_INPUT',
        `${said(a)}: one side was kept in another browser or app, and the other is of the page the line is on`,
        {
          possibleCause:
            'this may be because both are there (a context in front looks for both: in {{order}}, ensure …), or one is a value to save first',
        },
      );
    const same =
      home && ('app' in home ? 'app' in at && at.app === home.app : 'page' in at && at.page === home.page);
    if (home && !same) moved.set(v, readAt(v, [new KeptAt(home)]));
  }
  if (!moved.size) return a;
  const swap = (x: unknown): unknown => {
    if (!x || typeof x !== 'object') return x;
    const there = moved.get(x);
    if (there) return there;
    if (Array.isArray(x)) return x.map(swap);
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, swap(v)]));
  };
  const { lex, contexts, reads } = a;
  return { ...a, ...(swap({ lex, contexts, reads }) as Pick<StepAction, 'lex' | 'contexts' | 'reads'>) };
}

/** Whether the phrases of a line are where a kept element is: in its app, or on its page with no app over it. */
const atHome = (home: Home, ctx: RunCtx): boolean =>
  'app' in home ? appInFocus(ctx) === home.app : ctx.page === home.page && !appInFocus(ctx);

/** Lead the phrases of a line to where a kept element is, as naming its browser, its tab or its app would. */
async function goHome(home: Home, there: RunCtx): Promise<void> {
  if ('app' in home) {
    Object.assign(there, { app: home.app, appAt: undefined });
    return;
  }
  const { key } = browserOf(pagePlace(there.ti, home.page))!;
  if (there.session?.key !== key || appInFocus(there)) await goToBrowser(there, { key });
  if (there.page !== home.page) await goToTab(there, home.page);
}

/** A phrase on the page: the one the elements it names are kept on, with an app in focus over it or not, else the one in focus. What is in focus stays so. */
async function onItsPage(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const home = homeOf(a, ctx);
  if (!home || !('page' in home) || atHome(home, ctx)) return onPage(a, ctx);
  const { page, session, focus, root, at } = ctx;
  const there = pagePlace(ctx.ti, home.page);
  Object.assign(ctx, { page: home.page, session: browserOf(there), focus: there, root: undefined, at: {} });
  try {
    return await ownStrand(ctx.ti, () => onPage(a, ctx), { at: there });
  } finally {
    Object.assign(ctx, { page, session, focus, root, at });
  }
}

/**
 * The open app a phrase runs in: the app in focus, when it does the phrase. A named element
 * ({{order}}) is acted on where it is: in the app or on the page it was named in.
 */
function appFor(a: StepAction, ctx: RunCtx): App | undefined {
  const home = homeOf(a, ctx);
  if (home) return 'app' in home ? home.app : undefined;
  return a.there?.some((x) => x.kind === 'browser') || !doneInApp(a) ? undefined : appInFocus(ctx);
}

/** Whether a phrase runs in a desktop app: the one it names with `in`, or an open one. */
const runsInApp = (a: StepAction, ctx: RunCtx): boolean => !!a.inApp || !!appFor(a, ctx);

/** The app a phrase was done in, by its name. */
function appOfPhrase(a: StepAction, ctx: RunCtx): string | undefined {
  try {
    return a.inApp?.name ?? appFor(a, ctx)?.name;
  } catch {
    return undefined;
  }
}

/** Where something is done or looked at: in an app, else on a page; neither where it cannot be told. */
interface Where {
  app?: App;
  page?: Page;
}

/** Where the steps are now: in the app in focus, else on the page. */
function whereNow(ctx: RunCtx): Where {
  const app = appInFocus(ctx);
  return app ? { app } : { page: ctx.page };
}

/** For a line of the runner's own beside a line of the test: it runs where that one's steps are. */
const besideLine = (ctx: RunCtx): PbOptions => (appInFocus(ctx) ? {} : { page: ctx.page });

/** Where a phrase is done; for one that leads to another place, where the steps are now. */
function whereDone(a: StepAction, ctx: RunCtx): Where {
  if (a.inApp) return { app: knownApp(ctx.ti, a.inApp) };
  if (a.app || PLACES.has(a.kind)) return whereNow(ctx);
  try {
    const app = appFor(a, ctx);
    if (app) return { app };
    const home = homeOf(a, ctx);
    return { page: home && 'page' in home ? home.page : ctx.page };
  } catch {
    return {}; // what it names was kept in an app that is closed: the phrase says so itself
  }
}

/** A tab or an app, as the log names it. */
const placeKey = ({ app, page }: Where, ti: TestInfo | undefined): string | undefined =>
  app?.key ?? (page && tabKey(ti, page));

/** Where the phrases of this sentence look in an app: what a context there scoped, what `it` is. */
function placeIn(app: App, ctx: RunCtx): DriverState {
  if (ctx.appAt?.app !== app) ctx.appAt = { app, state: {} };
  return ctx.appAt.state;
}

/** What the runner hands a phrase in an app: the test's own values, waits and marks. */
const inAppOptions = (app: App, ctx: RunCtx, state: DriverState) => ({
  elsewhere: (at: readonly object[]) => evaluatorIn(at as StepAction[], ctx),
  handed(from: StepAction) {
    const home = from.there || from.inApp ? undefined : homeOf(from, ctx);
    return from.there || from.inApp || (home && !atHome(home, ctx)) ? runAction(from, ctx) : undefined;
  },
  mode: ctx.mode,
  looks: looksIn(ctx),
  ...notesUnseen(ctx),
  timeout: timeOf(ctx),
  kit: testKit(ctx, app.key),
  state,
});

/** What finds and names things in an app where the phrases of this sentence look. */
const lookInApp = (app: App, ctx: RunCtx) =>
  lookOnDriver(app.host, inAppOptions(app, ctx, placeIn(app, ctx)));

/** A step moves to another app or browser: a context that named an app ends, for the steps nested in it too. */
function leaveApp(ctx: RunCtx): void {
  ctx.app = undefined;
  const r = insideOf.getStore();
  if (r && 'app' in r) r.left = true;
}

/** An app's window as it was read, to be kept in the run record. */
const readWindow = (snap: Snapshot) => ({
  file: () => snap.file,
  words: () => pageWords(snap),
  masked: maskStamp(),
  elements: snap.nodes.length,
});

/** The apps kept already for a failure, by a step nested in the one that failed too. */
const keptApps = new WeakMap<object, Set<App>>();

/** What an app looked like as a phrase failed that looked at it: its window as a frame of the run record, as a page's is, and its picture. */
async function keepFailedApp(app: App, e: unknown, ti: TestInfo | undefined): Promise<void> {
  const kept = keptApps.get(e as object) ?? new Set();
  const wanted = timelineOf(currentSettings()).failureDiagnosis !== 'off';
  if (!ti || !wanted || kept.has(app)) return;
  keptApps.set(e as object, kept.add(app));
  // An app with embedded web content: its pages are grafted into the failure's capture, so the
  // capture waits briefly for them.
  await (app.driver as { settleGraft?: (ms: number) => Promise<boolean> })
    .settleGraft?.(5000)
    .catch(() => false);
  const what = `${app.name}: the window at the failure`;
  const snap = await app.host.snap().catch(() => undefined);
  const pic = snap && (await keptWindow(app.host, snap).catch(() => undefined));
  if (!snap) return;
  const tab = app.key;
  keepFrame(ti, readWindow(snap), { name: what, tab });
  if (pic) await attachPicture(`failed: ${what}`, pic.png, ofWindow(pic), { ti, tab }).catch(() => {});
}

/** Run one phrase in a desktop app, through its driver (src/steps/ondriver.ts). */
async function runInApp(a: StepAction, app: App, ctx: RunCtx, state: DriverState): Promise<unknown> {
  const before = app.host.last;
  const given = inputsTo(app.host);
  try {
    return await phraseOnDriver(app.host, a, {
      ...inAppOptions(app, ctx, state),
      acts: (found) => ctx.keeps?.(found, app),
    });
  } catch (e) {
    if (ctx.unseen && inputsTo(app.host) !== given) ctx.unseen.acted = true;
    if (a.target || a.lex || app.host.last !== before) await keepFailedApp(app, e, ctx.ti);
    throw e;
  }
}

const networkCauses = new WeakMap<object, string>();

/** Name a certificate or proxy error as the root cause; later failures in the test point back to it. */
function flagNetworkCause(e: Error, ctx: RunCtx): void {
  const key = (ctx.ti ?? ctx.page) as object | undefined;
  const rc = networkRootCause(e, currentSettings().network);
  if (rc) {
    if (key) networkCauses.set(key, rc);
    recordEvent({ type: 'log', level: 'error', msg: rc });
    if (!e.message.includes('likely root cause')) addToError(e, rc, true);
    return;
  }
  const earlier = key ? networkCauses.get(key) : undefined;
  if (earlier && /timeout|timed out|not found/i.test(e.message) && !e.message.includes('likely root cause'))
    addToError(e, `(earlier in this test: ${earlier})`);
}

/** A gesture (phrases joined by ->), kept on its first: its text, the phrases it is, and those it did, each as often. */
const gestures = new WeakMap<StepAction, { text: string; group: StepAction[]; did: StepAction[] }>();

/** The numbers of a phrase in its line: those of all it did, for a gesture. */
const numbersOf = (a: StepAction): number[] => (gestures.get(a)?.did ?? [a]).flatMap((x) => nthOf(x));

function phraseText(a: StepAction): string {
  const g = gestures.get(a)?.text;
  if (g) return g;
  try {
    return said(a);
  } catch {
    return a.word;
  }
}

/** A phrase's value kept on its light record: small values only, elements as a short reference. */
function lightValue(v: unknown): unknown {
  if (v === undefined) return undefined;
  let t: string | undefined;
  try {
    t = JSON.stringify(v);
  } catch {
    // JSON has no way of writing it: it holds itself.
    return keptShort(inspect(v, { depth: 1, breakLength: Number.POSITIVE_INFINITY }), 200);
  }
  return t === undefined || t.length <= 200 ? v : { size: t.length };
}

/**
 * Every phrase gives back a value that fits it: a check true or false,
 * a save what it saved, an element action the element (a short reference, never a copy), a get
 * what it collected. The full value is kept until the next phrase ({{it}}, a bare "save as"); the
 * phrase's light record (status, time, a small value) goes to the run log.
 */
async function runPhrase(a: StepAction, ctx: RunCtx, run: () => Promise<unknown>): Promise<unknown> {
  refuseLeftOver('the rest of the step');
  await stopIfLate(ctx);
  profileHere();
  // Several joined by an arrow are one.
  const group = gestures.get(a)?.group;
  countArrivals(group ?? [a], ctx);
  placesStay(ctx.at);
  // Nothing waits between the phrases of a gesture: what they read is worked out before the first.
  const go = () => runPhraseHeld(a, ctx, run);
  return group ? withWorkedOut(group, go) : go();
}

/**
 * The level in force for a phrase here (level.steps) and the level it needs: its driver's
 * from outside in a desktop app, else its way in a browser page (src/steps/levels.ts).
 */
function phraseLevel(a: StepAction, ctx: RunCtx): { reach: ReturnType<typeof reachOf>; needs: Level } {
  if (runsInApp(a, ctx)) return { reach: reachOf('steps'), needs: APP_NEEDS };
  // Canvas text on, a phrase in a browser page keeps its notes of drawn text in the page.
  const needs = browserNeeds(a);
  return {
    reach: reachOf('steps'),
    needs: canvasTextOn() ? highest(needs, sourceLevel('canvas-text')) : needs,
  };
}

/** What a line goes to, opens and closes: a place, not a thing of the page. */
const PLACES = new Set<StepAction['kind']>(['browser', 'tab', 'window', 'app']);

/** The page a phrase is on as it begins; none in an app, and none for one that leads to another place. */
function pageOfPhrase(a: StepAction, ctx: RunCtx): Page | undefined {
  if (a.inApp || a.app || PLACES.has(a.kind)) return undefined;
  try {
    const home = homeOf(a, ctx) ?? (appFor(a, ctx) ? undefined : { page: ctx.page });
    return home && 'page' in home ? home.page : undefined;
  } catch {
    // What it names is gone: the phrase says so.
    return undefined;
  }
}

/** The page the phrases are on is watched from now on, its loads counted (for triggers), its changes kept (for checks about the past). */
async function listenOn({ ti, page }: RunCtx): Promise<void> {
  await watchPage(ti, page);
  watchLoads(page);
  await recordChanges(page);
}

/**
 * Keep the page a check failed softly on, none where it was on none; of one in an app its window is kept
 * (`runInApp`), and no page behind it.
 */
async function keepSoftPage(a: StepAction, ctx: RunCtx, error: unknown): Promise<void> {
  const { page } = whereDone(a, ctx);
  if (ctx.ti && page) holdRead(ctx.ti, error, await keepSoftCopy(ctx.ti, page));
}

/** A phrase, with what PlayBlocks' own work in it comes to on an account of its own. */
const runPhraseHeld = (a: StepAction, ctx: RunCtx, run: () => Promise<unknown>): Promise<unknown> =>
  counted((account) => runPhraseCounted(a, ctx, run, account));

async function runPhraseCounted(
  a: StepAction,
  ctx: RunCtx,
  run: () => Promise<unknown>,
  account: Account,
): Promise<unknown> {
  const t0 = Date.now();
  await profileIfAsked();
  const costNow = phraseCost(account, () => ctx.page ?? currentPage());
  // The change in Chrome's counters across the phrase, at the deep and trace log depths.
  const counting = await startPhraseCounters(ctx.page ?? currentPage()).catch(() => undefined);
  const countersNow = async () => {
    const c = await counting?.finish().catch(() => undefined);
    return c ? { counters: c } : {};
  };
  const page = pageOfPhrase(a, ctx);
  phraseAt(data.scope, ctx.ti, {
    app: !page && !!(appOfPhrase(a, ctx) ?? appInFocus(ctx)),
    page: page ?? ctx.page,
  });
  noteCoreOverrides();
  openedNow = [];
  watchLoads(ctx.page);
  if (page) ctx.been.add(page);
  ctx.readIn = new Set();
  newMoment(page);
  standsIn(ctx.ti, data.scope, page ?? ctx.page);
  if (!inTrigger.getStore()) {
    const { triggers, definedAt } = triggersInForce();
    // Before its first phrase a step has no page of its own yet: the test's page is the one.
    await notePhraseStart(ctx.ti, ctx.page ?? currentPage(), triggersHere(triggers, definedAt));
  }
  // Live reserved objects the step reads are worked out again (within their cache) before each phrase.
  if (ctx.sentence && /\$[A-Z]/.test(ctx.sentence))
    await refreshReserved(ctx.sentence, currentSettings().liveCache);
  let r: unknown;
  let status = 'passed';
  if (a.inApp) {
    const app = findApp(ctx.ti, a.inApp, appOpts());
    ctx.itsApp = { ref: a.inApp, app };
    await app.catch(() => {}); // One that is not open, the phrase tells of.
  }
  // Hooks before the phrase: by default, the page or the app's window an element action acts on is kept
  // first, as a frame of the run record, for picture mode.
  const pos = phrasePos.get(a);
  const hookInfo = (extra: Partial<HookInfo>): HookInfo => ({
    moment: 'beforePhrase',
    kind: 'phrase',
    word: a.word,
    phrase: phraseText(a),
    sentence: ctx.sentence,
    ...(pos
      ? {
          index: pos.index,
          count: pos.count,
          first: pos.index === 1,
          last: pos.index === pos.count,
          only: pos.count === 1,
        }
      : {}),
    ...extra,
  });
  /** Where it was done, once it was: a hook's line or a trigger's may take the test elsewhere. */
  let done: Where | undefined;
  const kit = phraseKit(a, ctx, () => done ?? whereDone(a, ctx));
  // The level the phrase runs at (the setting in force for steps) and the level it needs.
  const level = phraseLevel(a, ctx);
  let off = signalsOff();
  await runHooks('beforePhrase', hookInfo({}), kit);
  ctx.acted = undefined;
  const softs: Failure[] = [];
  let keys: Promise<void> | undefined;
  try {
    mayRun(`"${phraseText(a)}"`, level.needs, level.reach);
    r = await hearSofts(softs, run);
    // What a line switches off is off for the work it brings too.
    if (a.setting !== undefined) off = signalsOff();
    // After a step on an element, its keys are taken again where it is now, while the phrase ends.
    if (ctx.acted && isHeld(ctx.acted)) {
      const to = (a as { to?: Target }).to;
      const drop =
        a.word === 'drag' && to && !('it' in to) ? await findOne(to, ctx).catch(() => undefined) : undefined;
      keys = retake(ctx.acted, drop);
    }
    // A check that failed softly: the test carries on, so the page is kept as it is now.
    const soft = softs.at(-1);
    if (isCheck(a) && ctx.ti && soft) {
      noteFailedPage(ctx.ti, soft, ctx.page, appOfPhrase(a, ctx));
      for (const app of ctx.readIn) await keepFailedApp(app, soft, ctx.ti);
      await keepSoftPage(a, ctx, soft);
    }
    // What the browsers look like may have changed: $BROWSERS and $BROWSER are read afresh next time.
    staleReserved(['BROWSERS', 'BROWSER', 'APPS', 'APP']);
    // A page the phrase opened is listened to from now on.
    await listenOn(ctx);
    await canvasTextHere(ctx.page);
  } catch (e) {
    if (a.word === word('in') && (a.kind === 'browser' || inTab(a))) ledNowhere(e);
    noteFailedPage(ctx.ti, e, ctx.page, appOfPhrase(a, ctx));
    // What it read in an app may be what failed: the window is kept beside the page it is on.
    for (const app of ctx.readIn) await keepFailedApp(app, e, ctx.ti);
    // Its text went into no field, which would have told whether it is a secret, and every report quotes it.
    if (typesText(a) && a.value !== undefined) await maskLost(a, ctx).catch(() => undefined);
    // A failed check inside softly() (or a "softly" sentence) is recorded; the steps go on.
    if (isCheck(a) && isSoft()) {
      softFail(e as Error);
      // The test carries on: the page is kept as it is now, and any digging happens on that frame.
      await keepSoftPage(a, ctx, e);
      r = false;
      status = 'soft-failed';
    } else {
      done = whereDone(a, ctx);
      recordEvent({
        type: 'phrase',
        phrase: phraseText(a),
        nth: numbersOf(a),
        tab: placeKey(done, ctx.ti),
        status: 'failed',
        // The line goes on: `or`, `try` or an `if able to` answers for it.
        ...(answered() ? { answered: true } : {}),
        level: level.reach.level,
        needs: level.needs,
        ms: Date.now() - t0,
        ...(await countersNow()),
        own: costNow(),
        ...off,
      });
      // A certificate or proxy error is named as the likely root cause, here and on the timeouts
      // that follow it in the same test.
      flagNetworkCause(e as Error, ctx);
      // A PlayBlocks error's possible cause is its second line, in the message itself, so the run
      // record, record.json, error-context.md and the runner's report carry it.
      // Hover-only content: said before the registry's lines, so it sits under them.
      if (e instanceof Error) await canvasCause(e, a, ctx).catch(() => undefined);
      const cause = (e as { possibleCause?: unknown }).possibleCause;
      const own = typeof cause === 'string' && cause ? cause : undefined;
      // The possible-cause registry: the project's lines first (marked as the project's),
      // the error's own cause, then PlayBlocks' entries, including a step flagged earlier in this
      // test and the conditions it ran under. Each line goes in right under the
      // first, so they are added last to first.
      const lines =
        e instanceof Error
          ? possibleCauses(
              {
                message: e.message,
                code: e instanceof PbError ? e.code : undefined,
                ...(own ? { own } : {}),
              },
              flagsNow(),
              profileDefinitions('cause'),
            )
          : [];
      if (e instanceof Error) {
        for (const l of lines.filter((x) => !x.project).reverse()) addToError(e, causeLine(l));
        if (own && !e.message.includes(own)) addToError(e, `Possible cause: ${own}`);
        for (const l of lines.filter((x) => x.project).reverse()) addToError(e, causeLine(l));
      }
      // It opened something by itself first and still failed: the failure says it tried.
      if (e instanceof Error && openedNow.length)
        addToError(
          e,
          `PlayBlocks opened it by itself first (${openedNow.join('; ')}), and the step still failed`,
        );
      if (actsOnElement(a) || isCheck(a)) await explainTimeout(e as Error, a, ctx);
      if (a.target && !('it' in a.target) && !listOf(a.target))
        noteFailedTarget(ctx.ti, targetLabel(a.target));
      giveTo(ctx.caller, (ctx.gave = { value: undefined, by: a }));
      // The element the phrase was acting on: what listens to it, when the recording is on.
      // Reading its listeners marks the element: diagnosis that may reach anything after a hard failure.
      if (reaches(reachOf('hardFailure').level, 'anything')) {
        const acted = ctx.acted ?? (await meantElement(a, ctx).catch(() => undefined));
        if (acted) await noteFailingElement(ctx.ti, ctx.page, acted);
      }
      // The page as it failed, before anything after the step changes it.
      await holdFailedPage(ctx.ti, e);
      // Nothing matched the description: name what is there with a close name (a misspelt
      // "Archived" would otherwise fail only as "toBeDisabled() failed").
      await suggestNames(e as Error, a, ctx).catch(() => {});
      // Hooks after a failed phrase still run (a hook may want the failure); the phrase's own error wins.
      await runHooks(
        'afterPhrase',
        hookInfo({
          moment: 'afterPhrase',
          status: 'failed',
          passed: false,
          failed: true,
          error: { message: (e as Error).message, kind: errorKind(e) },
          ms: Date.now() - t0,
        }),
        kit,
      ).catch((h) =>
        recordEvent({ type: 'hook', moment: 'afterPhrase', status: 'failed', message: (h as Error).message }),
      );
      throw e;
    }
  }
  if (isCheck(a) && status === 'passed') r = true;
  const counters = countersNow();
  const itsPlace = (done = whereDone(a, ctx));
  // Hooks after the phrase: by default, a picture of the page or the app's window after each interaction.
  await runHooks(
    'afterPhrase',
    hookInfo({
      moment: 'afterPhrase',
      status,
      passed: status === 'passed',
      failed: status !== 'passed',
      ms: Date.now() - t0,
      result: lightValue(r),
    }),
    kit,
  );
  // Triggers whose condition holds now fire here, a safe point after the phrase.
  await fireTriggers('phrase', a, ctx, () => itsPlace);
  await keys;
  // What a gesture gives is what the last of its phrases does.
  const by = gestures.get(a)?.did.at(-1) ?? a;
  await itIsGiven(by, r, ctx);
  const gave = gaveOn(by, r, ctx);
  if (r === undefined) gave.value = r = await actedOnNote(by, ctx, gave.thing);
  if (!onlyPlaces(a)) giveTo(ctx.caller, (ctx.gave = gaveOr(gave, gaveHere(ctx))));
  const value = lightValue(r);
  recordEvent({
    type: 'phrase',
    phrase: phraseText(a),
    nth: numbersOf(a),
    tab: placeKey(itsPlace, ctx.ti),
    status,
    level: level.reach.level,
    needs: level.needs,
    ms: Date.now() - t0,
    ...(value === undefined ? {} : { value: maskValue(value) }),
    ...(await counters),
    own: costNow(),
    ...off,
  });
  return r;
}

/** Run every action of a plan in order; the answers of dialog phrases are ready before the actions they follow. */

/** Where the phrases after a line's contexts look on this page (`contexts.ts`). */
async function applyContexts(list: NonNullable<StepAction['contexts']>, ctx: RunCtx): Promise<void> {
  const lists = listsOn(ctx);
  const { state, area } = await contextsOf(list, ctx.at, {
    at: (t) => findPlace(t, ctx),
    first: (ts) => waitShown(ts, lists, lists.timeout),
    ...findsKept(ctx),
    async read(item) {
      const found = await lexFound(item, pageEvaluator(ctx), waitOf(ctx));
      const { driver } = await pageFrame(ctx.page);
      return found.map((n) => heldAt({ ...n, driver }));
    },
  });
  ctx.prev = undefined;
  ctx.at = state;
  if (area) ctx.root = area;
}

/** Does a condition hold now, on a page (the one rule, `holds` in `loop.ts`). */
function conditionHolds(a: StepAction, ctx: RunCtx): Promise<boolean> {
  return holds(a, PAGE_SIDE, ctx);
}

/** Whether a branch of the last `if` was taken, by the scope its lines are in: what an `else` on a line after asks. */
const ifTaken = new WeakMap<object, boolean>();
const linesScope = (): object => data.scope.parent ?? data.scope;

/** Each phrase's place in its sentence (from 1), for hooks: conditions (if, else) are not phrases. */
const phrasePos = new WeakMap<StepAction, { index: number; count: number }>();

async function runActions(actions: StepAction[], ctx: RunCtx, nested = false): Promise<unknown> {
  ctx.gave ??= gaveAtStart(ctx);
  if (actions[0] && !phrasePos.has(actions[0])) {
    const real = actions.filter((x) => x.word !== 'if' && x.word !== 'else');
    for (const [i, x] of real.entries()) phrasePos.set(x, { index: i + 1, count: real.length });
  }
  if (ctx.arrivals || !awaitsArrival(actions)) return runPlan(actions, PAGE_SIDE, ctx, nested);
  ctx.arrivals = new LineArrivals();
  try {
    return await runPlan(actions, PAGE_SIDE, ctx, nested);
  } finally {
    // A line that stops before its wait leaves nothing listening.
    ctx.arrivals.stop();
    ctx.arrivals = undefined;
  }
}

/** Whether a phrase of these, one that is a condition among them, waits for a download or an answer. */
const awaitsArrival = (actions: StepAction[]): boolean =>
  actions.some(
    (a) =>
      waitsForArrival(a) ||
      awaitsArrival([
        ...(a.group ?? []),
        ...[a.orElse, a.works, a.untilAction, ...(a.chain?.items.map((x) => x.works) ?? [])].flatMap(
          (x) => x ?? [],
        ),
      ]),
  );

/** Phrases that are one begin: what comes to the page they work from here on is what the line's waits are for. */
function countArrivals(phrases: StepAction[], ctx: RunCtx): void {
  if (!ctx.arrivals || !ctx.page || !phrases.some((x) => worksPage(x) && !x.again)) return;
  // One that leads to another place works no page, and may open one there.
  ctx.arrivals.listen(ctx.page);
  const page = pageOfPhrase(phrases[0]!, ctx);
  // Where the line is, when the phrase says a place of its own (`click … in the 2nd Tab, then wait for …`).
  if (page)
    ctx.arrivals.begins(page, phrases.map(phraseText).join(' -> '), (ctx.from?.ctx ?? ctx).page ?? page);
}

/** What a place gives the phrases of a line that look in it: where they look, and `it`, its element. */
function inside(ctx: RunCtx, r: Place): Partial<RunCtx> {
  if ('app' in r) return { app: r.app, appAt: { app: r.app, state: { ...r.state } } };
  const { scope } = r.state;
  return { root: r.loc, prev: r.loc, at: { ...ctx.at, ...r.state, ...(scope ? { prev: scope } : {}) } };
}

/** How long a phrase that looks once waits: no time at all, where 0 would be no limit to Playwright. */
const ONCE_MS = 1;

/** Run a phrase; one that says `immediately` waits for nothing, and the one after it has its time again. */
async function waiting<T>(
  a: StepAction,
  ctx: RunCtx,
  run: () => Promise<T>,
  usual = ctx.timeout,
): Promise<T> {
  const { timeout, once } = ctx;
  Object.assign(ctx, a.once ? { timeout: ONCE_MS, once: true } : { timeout: timeout ?? usual });
  try {
    return await run();
  } finally {
    Object.assign(ctx, { timeout, once });
  }
}

/** A condition's look: the time the setting gives it, or once where it says `immediately`. */
const quickLook = (a: StepAction, ctx: RunCtx): RunCtx => ({
  ...ctx,
  timeout: a.once ? ONCE_MS : currentSettings().conditionLook,
  once: a.once,
});

/** What breaks a condition says why in its message, as a phrase's failure does. */
function withItsWhy(e: Error): Error {
  const why = (e as PbError).possibleCause;
  if (why && !e.message.includes(why)) addToError(e, `Possible cause: ${why}`);
  return e;
}

/** The page's side of the one loop (`loop.ts`): how a phrase, a condition and a set are done here. */
const PAGE_SIDE: LoopSide<RunCtx> = {
  async phrase(a, ctx) {
    if (a.there) return namedThere(a, ctx, PAGE_SIDE);
    // return: the value given back (what the evaluator reads, or a value as written).
    if (a.word === 'return') {
      const r = await runAction(a, ctx);
      giveTo(ctx.caller, (ctx.gave = { value: r }));
      return r;
    }
    return waiting(a, ctx, () => runPhrase(a, ctx, () => inItsTime(a, (x) => inHumanMode(x, ctx))));
  },
  async given(a, ctx, look) {
    // Looked for where the line starts, whatever place the phrase that names it is in.
    const start = (): RunCtx => {
      const from: RunCtx = {
        ...(look ? quickLook(a, ctx) : ctx),
        root: undefined,
        prev: undefined,
        appAt: undefined,
        at: {},
        caller: data.scope,
      };
      useInside(from);
      return from;
    };
    const place = {
      find: (x: StepAction, once: boolean) =>
        runActions([x], { ...start(), ...(once ? { timeout: ONCE_MS } : {}) }),
      start: () => {
        const from = start();
        return appInFocus(from) ? placeIn(appInFocus(from)!, from) : from.at;
      },
      led: !!ctx.root || placed(ctx.at),
    };
    const done = await workOutGiven(a, place, look);
    return { a: done.a, c: done.fromStart ? { ...start(), timeout: ctx.timeout } : ctx };
  },
  reading(a, ctx) {
    // A condition reads like any phrase, at the level in force for steps.
    const level = phraseLevel(a, ctx);
    mayRun(`"${said(a)}"`, level.needs, level.reach);
    ctx.decides = {};
  },
  async check(cond, ctx) {
    // A quick look, not a wait: the "condition look" setting (250 ms by default). `it` and `them`
    // after `then` are what the condition found, so what the check found stays on this context.
    const look = quickLook(cond, ctx);
    placesStay(ctx.at);
    try {
      await inModeInForce({ ...cond, word: word('ensure'), ifItFails: undefined, asked: true }, look);
    } catch (e) {
      if (doesNotHold(cond, e)) return false;
      throw withItsWhy(e as Error);
    }
    ctx.prev = look.prev;
    ctx.appAt = look.appAt;
    if (onThing(cond)) ctx.gave = gaveOn({ ...cond, word: word('ensure') }, true, look);
    return true;
  },
  truth: (a, ctx) =>
    withWorkedOut(a, () =>
      truthHere(
        a,
        askingOn(a, gaveHere(ctx), () => lexOn(a, listedIn(ctx))),
      ),
    ).catch((e) => {
      throw withItsWhy(e);
    }),
  attempt: (a, ctx, quick) =>
    a.there
      ? inItsPlace(a, ctx, (own, there) => PAGE_SIDE.attempt(own, there, quick))
      : waiting(a, ctx, () =>
          runPhrase(a, ctx, () => inItsTime(a, (x) => inModeInForce(x, quick ? quickLook(x, ctx) : ctx))),
        ),
  throwing,
  soft: (err) => softFail(err),
  decided(a, holds, ms, ctx) {
    // Where the last thing it asked was looked at; one that asks nothing of a page is where the steps are.
    const at = ctx.decides?.last ?? whereNow(ctx);
    ctx.decides = undefined;
    recordEvent({ type: 'condition', text: said(a), holds });
    // The condition is a phrase of its own: the live sweep and the log view light it like any.
    const level = phraseLevel(a, ctx);
    recordEvent({
      type: 'phrase',
      phrase: said(a),
      nth: nthOf(a),
      tab: placeKey(at, ctx.ti),
      status: 'passed',
      level: level.reach.level,
      needs: level.needs,
      ms,
      value: holds,
      // Which of the two it is, for the log view: the words of a branch go on to what it covers.
      branch: a.word,
      ...signalsOff(),
    });
  },
  // An `else` on a line of its own runs only after an `if` none of whose branches was taken.
  taken: () => ifTaken.get(linesScope()) !== false,
  branched: (taken) => void ifTaken.set(linesScope(), taken),
  enter: (ctx) => ({
    ...ctx,
    ...(ctx.appAt ? { appAt: { ...ctx.appAt, state: { ...ctx.appAt.state } } } : {}),
  }),
  leave(ctx, inner) {
    // What the group changed beyond its own context stays: a tab switched to, an app left.
    if (inner.page !== ctx.page) moveTo(ctx, inner.page, inner.session);
    ctx.focus = inner.focus;
    if (!inner.app) ctx.app = undefined;
    ctx.gave = inner.gave;
  },
  elsewhere(a, ctx) {
    // The Default Context is where the line started, whatever it was led to and whichever pass it is in.
    if (a.asStarted)
      return (rest) =>
        away(ctx, (there) => toStart(there, () => PAGE_SIDE.phrase(a, there)), rest, ctx.started?.inside);
    if (a.kind !== 'browser' && (!inTab(a) || runsInApp(a, ctx))) return undefined;
    return (rest) =>
      away(
        ctx,
        async (there) => {
          await PAGE_SIDE.phrase(a, there);
          if (a.nameAs) await nameHere(a, there);
        },
        rest,
      );
  },
  whereKept(a, ctx) {
    const home = homeOf(a, ctx);
    if (!home || atHome(home, ctx)) return undefined;
    return (line) => away(ctx, (there) => goHome(home, there), line);
  },
  gave: (ok, ctx) => giveTo(ctx.caller, (ctx.gave = { value: ok, check: true })),
  went: keepWent,
  guard: guarded,
  async eachContext(a, named, ctx, rest) {
    const many =
      'kind' in named
        ? comparedWhereKept({ word: word('in'), lex: { query: named } }, ctx).lex!.query!
        : named;
    const thing = 'kind' in many && many.kind === 'thing' && !allOfIt(many) ? many : undefined;
    const written = said(a);
    let passes = 0;
    const found = await forEachItem(
      many,
      { need: needOf(many), context: true, shown: placeWords(written), written },
      async (item, at, k) => {
        passes++;
        if (a.nameAs) await nameMember(a.nameAs.name, item, undefined, at, thing && { of: thing, k }, ctx);
        // A context is where to look, not `it`.
        const c: RunCtx = { ...ctx, ...(at ? inside(ctx, at) : {}), prev: undefined };
        c.at = { ...c.at, prev: undefined };
        if (at && c.appAt) c.appAt.state.prev = undefined;
        return rest(c);
      },
      ctx,
    );
    if (passes) return;
    doneInNone(many, written, found);
    noActionLabel(a, 'empty');
  },
  async repeatEach(a, ctx, loop, rest) {
    const e = a.each!;
    if (e.need === 'no') {
      // for no Row: runs nothing: the no-action label.
      noActionLabel(a, 'no');
      return;
    }
    const { query } = comparedWhereKept(a, ctx).lex ?? {};
    const set =
      query && (query.kind === 'thing' || query.kind === 'it' || isValue(query)) ? query : undefined;
    await forEachItem(
      set ?? e.what,
      { need: e.need, first: e.first, context: e.context || !!e.as, shown: e.what, written: e.written, loop },
      async (item, at, k, named) => {
        // What `them` are is over with the line: each is found again by its own words.
        const own = !set || set.kind === 'value' || allOfIt(set) ? undefined : set;
        const member = named ? { of: named, k: 0 } : own && { of: own, k };
        if (e.as) await nameMember(e.as, item, set && allOfIt(set) ? undefined : e.what, at, member, ctx);
        // An element is the place its pass looks in, and `it`; a value leaves the place as it is.
        return rest({
          ...PAGE_SIDE.inPass(ctx),
          ...(at ? inside(ctx, at) : {}),
          gave: at ? {} : { value: item },
        });
      },
      ctx,
    );
  },
  stopped: rowStep,
  inPass: (ctx) => ({ ...PAGE_SIDE.enter(ctx), prev: undefined }),
  async under(ctx, last, value) {
    const { nested } = ctx;
    if (!nested) return;
    // A loop's pass, or a mode word with nothing after it, gives no value of its own.
    if (last && value !== undefined) data.scope.set('$RETURN', value);
    // A context at the line's end is what the steps under it are about.
    const gave = last?.word === 'in' ? {} : ctx.gave;
    const place = colonPlace(ctx);
    await (place ? inPlace(place, () => nested(value, gave)) : nested(value, gave));
  },
  async ahead(a, next, ctx) {
    // What a phrase opens or asks for comes in the browser it acts in.
    const its = a.there && !next[0]!.there && !runsInApp(a, ctx) && (await lookingIn(a.there, ctx));
    const there = its || ctx;
    // "click X and accept the Dialog" on a page: the answer is ready before the click, and the page's
    // handler gives it the moment the dialog opens. In a desktop app the dialog is a window in the app's
    // tree, and the dialog phrase answers it there.
    if (a.dialog || runsInApp(a, ctx)) return undefined;
    const { session } = there;
    const answers: Answer[] = [];
    for (const p of next) {
      await placeForActor(p.actor ? p : a, ctx);
      if (!session) return undefined;
      const written = () => (p.value === undefined ? undefined : writtenText(p));
      const asking = askingOn(p, ctx.gave, () => lexOn(p, there));
      const text = await withWorkedOut(p, async () =>
        asksValues(p) ? withValues(p, asking, async () => written()) : written(),
      );
      answers.push({ action: p.dialog!, text });
    }
    const readied = readyAll(session!.answers, answers, givesInput(a));
    return {
      ...readied,
      given: (k) => waiting(next[k]!, ctx, () => readied.given(k, waitOf(ctx))),
    };
  },
  unanswered(a, fn, { session }) {
    // The browser dismisses it by itself, but where an answer is ready for another line's.
    return session?.answers.ready ? unspoken(session.answers, fn, givesInput(a)) : fn();
  },
  async gesture(group, ctx, run) {
    const a = group[0];
    // One unit in the run log, with the snapshot before and after it.
    const text = group.map((x) => phraseText(x)).join(' -> ');
    const did: StepAction[] = [];
    gestures.set(a, { text, group, did });
    const r = await runPhrase(a, ctx, () => run(inGesture(did), ctx));
    recordEvent({ type: 'gesture', phrases: group.length, text });
    return r;
  },
  async after(a, next, ctx) {
    if (a.nameAs && !a.there) await nameHere(a, ctx);
    await betweenPhrases(a, next, ctx.page);
  },
  stop: stopIfTold,
};

/** A phrase where its own thing says it is, done by a side there; a name it gives is given there. */
const namedThere = (a: StepAction, ctx: RunCtx, side: LoopSide<RunCtx>): Promise<unknown> =>
  inItsPlace(a, ctx, async (own, there) => {
    const r = await side.phrase(own, there);
    if (own.nameAs) await nameHere(own, there);
    return r;
  });

/**
 * How the phrases of a gesture run: as any on the page, as often and with what else each says, and with nothing
 * between two of them. What a phrase by itself has round it (its hooks, its row in the log) the whole gesture
 * has once. `did` takes each as it is done.
 */
function inGesture(did: StepAction[]): LoopSide<RunCtx> {
  const side: LoopSide<RunCtx> = {
    ...PAGE_SIDE,
    phrase(a, ctx) {
      if (a.there) return namedThere(a, ctx, side);
      did.push(a);
      return waiting(a, ctx, () => inItsTime(a, () => inHumanMode(a, ctx)));
    },
    async after(a, _next, ctx) {
      if (a.nameAs && !a.there) await nameHere(a, ctx);
    },
    gesture: undefined,
    stop: undefined,
  };
  return side;
}

/**
 * Given lines: `given "x" is <thing>` runs nothing. It waits here, per scope, for the next ordinary
 * step in the same scope, which takes it into its own definitions (its `defines`), worked out lazily
 * when something uses it; several given lines stack onto that one step.
 */
const pendingFused = new WeakMap<Scope, Record<string, unknown>>();
/** A given line: it runs nothing, it adds a definition for the next step. */
function addFused(a: StepAction, sentence: string): undefined {
  const d = a.define!;
  recordEvent({ type: 'definition', sentence, name: d.name });
  const def = { [d.name]: givenDefinition(a) };
  pendingFused.set(data.scope, { ...(pendingFused.get(data.scope) ?? {}), ...def });
  return undefined;
}

/**
 * Whenever lines: each is one trigger. A line with steps nested beneath it is a whenever block: its
 * trigger and those of the whenever lines just above it (fused into the block) are watched only
 * while those steps run. A line with nothing nested stands on its own scope (as in a profile's body,
 * where it reaches wherever the profile is in force) until the next whenever line in the same scope
 * takes it into its block. Given lines above name things for a block, its steps and its triggers alike;
 * of a line on its own, for the step it runs, and they wait on for the step after it.
 */
const pendingWhenever = new WeakMap<Scope, WheneverRow[]>();

/** The hooks or trigger a whenever row puts in force; `names`, what given lines above it named for its step. */
function rowsOf(
  row: WheneverRow,
  names?: Record<string, unknown>,
): { hooks?: HooksPatch; triggers?: Triggers } {
  const moment = (WHENEVER_ON.find((x) => x.on === row.on) as { hook?: string } | undefined)?.hook as
    | keyof HooksPatch
    | undefined;
  const opts = {
    ...(row.once ? { once: true } : {}),
    ...(row.gap !== undefined ? { gap: row.gap } : {}),
    ...(row.delay !== undefined ? { delay: row.delay } : {}),
    ...(names ? { names } : {}),
  };
  if (moment) return { hooks: { [moment]: { [row.name]: { step: row.step, ...opts } } } as HooksPatch };
  const on = row.on as TriggerItem['on'];
  // A watchdog stops what it watches, then its step runs: failing the test, or a cleanup.
  if (on === 'step time' || on === 'test time' || on === 'loop')
    return {
      triggers: {
        [row.name]: {
          on,
          ...(row.ms !== undefined ? { over: row.ms } : {}),
          ...(row.passes !== undefined ? { passes: row.passes } : {}),
          onLimit: 'end step',
          cleanup: row.step,
          ...opts,
        },
      },
    };
  return {
    triggers: {
      [row.name]: {
        on,
        step: row.step,
        ...(row.on === 'every' && row.ms !== undefined ? { seconds: row.ms / 1000 } : {}),
        ...(row.signal ? { signal: row.signal } : {}),
        ...opts,
      },
    },
  };
}

async function addWhenever(
  row: WheneverRow,
  sentence: string,
  opts: PbOptions,
  then?: (result: unknown) => unknown | Promise<unknown>,
): Promise<unknown> {
  recordEvent({ type: 'whenever', sentence, on: row.on });
  const here = data.scope;
  const above = pendingWhenever.get(here) ?? [];
  if (!then) {
    refuseOutsideTest(
      `a whenever line with no steps under it (${sentence})`,
      "every test has it from the root profile's body, or from beforeEach; the lines of one hook, nested under it",
    );
    setRows(here, rowsOf(row, pendingFused.get(here)));
    pendingWhenever.set(here, [...above, row]);
    return undefined;
  }
  pendingWhenever.delete(here);
  takeRows(
    here,
    above.map((a) => a.name),
  );
  const n = above.length + 1;
  const { name, id, tags, kind, box, table } = opts;
  // The given lines above it are the block's, as they are any other step's.
  const defines = { ...takeFused(), ...opts.defines };
  const inside = async () => {
    const block = data.scope;
    if (opts.profile) await startProfile(block, opts.profile);
    if (table) useTable(table, block);
    for (const [k, v] of Object.entries(opts.with ?? {})) block.set(k, v);
    const all = [...above, row].map((x) => rowsOf(x));
    for (const a of all) setRows(block, a);
    limitsItsSteps(block);
    standsIn(info(), block);
    try {
      return await then(undefined);
    } catch (e) {
      // A limit of this block on the test's time stopped its steps: the row's step runs, and the test goes on.
      if (!(e instanceof TriggerStop && e.scope === block && e.item.cleanup)) throw e;
      const { cleanup } = e.item;
      await inTrigger.run(true, () => pb(cleanup));
      return undefined;
    }
  };
  return step(`whenever: ${n} trigger${n === 1 ? '' : 's'}`, inside, { name, id, tags, kind, box, defines });
}

/** The given lines waiting for the next ordinary step in the current scope, taken once. */
function takeFused(): Record<string, unknown> | undefined {
  const p = pendingFused.get(data.scope);
  if (p) pendingFused.delete(data.scope);
  return p;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The lexicon's evaluator over this phrase's context, on the page or in the app in focus. */
const lexEvaluator = (ctx: RunCtx) => {
  const app = appInFocus(ctx);
  return app ? lookInApp(app, ctx).ev : pageEvaluator(ctx);
};

/**
 * The evaluator where contexts lead, told from where the line is, whichever side of a check has led the
 * phrase away: what a check holds its thing against is read there. With none, it is where the line is.
 */
async function evaluatorIn(at: StepAction[], ctx: RunCtx): Promise<ReturnType<typeof stepEvaluator>> {
  const from = ctx.from ?? lineOf(ctx);
  const there: RunCtx = { ...(await fromLine(from, () => lookedAt(at, from.ctx))), from };
  if (!there.app) return pageEvaluator(there);
  ctx.readIn?.add(there.app);
  return lookInApp(there.app, there).ev;
}

async function lookedAt(at: StepAction[], ctx: RunCtx): Promise<RunCtx> {
  if (!at.length) return { ...ctx, app: appInFocus(ctx) };
  const kept = at[0] as unknown;
  return kept instanceof KeptAt
    ? { ...ctx, prev: undefined, root: undefined, app: undefined, appAt: undefined, at: {}, ...kept.home }
    : lookingIn(at, ctx);
}

const lineOf = (ctx: RunCtx): LineAt => ({
  ctx,
  focus: focusHere(ctx.ti),
  inside: insideOf.getStore(),
});

/** Look from where the line is, whatever its phrase was led to; its steps stay where they are. */
const fromLine = <T>({ ctx, focus, inside }: LineAt, look: () => Promise<T>): Promise<T> =>
  ownStrand(ctx.ti, () => insideOf.run(inside, look), { at: focus, background: true });

const pageEvaluator = (ctx: RunCtx) =>
  stepEvaluator(
    (d) => finderFor(ctx, d),
    () => itAsked(ctx),
    {
      timeout: () => waitOf(ctx),
      async named(v, alone) {
        const ref = namedBy(v);
        const found = async () => nodeIn(ctx)(await namedOnPage(ref!, ctx, { wait: ONCE_MS, alone }));
        return ref && namedNow(ref, async () => (await namedSeen(ref, ctx.page)) ?? (await found()));
      },
    },
    outsideOf({
      where: () => openSurface(ctx).where(),
      browser: () => browserAt(ctx),
    }),
    (at) => evaluatorIn(at as StepAction[], ctx),
    () => ownDialog(ctx.ti, ctx.session),
  );

// A profile's own value types apply where it is in force.
useProfilesInForce(() => {
  try {
    return profilesInForce();
  } catch {
    return [];
  }
});
// The locale in force (a locale profile's settings, or the project's own) reads dates, numbers and money.
useLocale(() => {
  try {
    const s = currentSettings();
    return { dateOrder: s.dateOrder, decimalMark: s.decimalMark, currencySigns: s.currencySigns };
  } catch {
    return {};
  }
});
// The writings that mean no value is there (the blanks setting).
useBlanks(() => {
  try {
    return currentSettings().blanks;
  } catch {
    return BLANKS;
  }
});

/** Whether a check word is soft (verify) or hard (ensure): its definition, which a profile can override. */
/** Keep what a phrase found under the name it gives (`nameas.ts`), where the phrase ran. */
async function nameHere(a: StepAction, ctx: RunCtx): Promise<void> {
  if (runsInApp(a, ctx)) {
    const app = a.inApp ? await findApp(ctx.ti, a.inApp, appOpts()) : appFor(a, ctx)!;
    return lookInApp(app, ctx).name(a, placeIn(app, ctx));
  }
  const early = ctx.toName?.by === a.nameAs ? ctx.toName?.found : undefined;
  ctx.toName = undefined;
  const p = namingOn(ctx, a);
  return early ? keepNamed(a, p, early) : nameFound<Locator>(a, p);
}

/** How a phrase's name is given on this page. `acted` is the element it is about to act on, before it does. */
const namingOn = (ctx: RunCtx, a: StepAction, acted?: { loc: Locator } & PageNode) => ({
  ev: pageEvaluator(ctx),
  gave: () => ctx.gave,
  async own(x: StepAction) {
    if (acted) return { held: acted.loc, now: async () => acted };
    // A context phrase made its thing the place the next phrases look in; anything else left it in prev.
    const loc = x.word === 'in' ? ctx.root : (ctx.prev ?? (await findOne(x.target!, ctx)));
    return loc && { held: loc, now: () => nodeIn(ctx)(loc) };
  },
  every: (t: Description) => foundSet({ ...t, every: true }, { ...ctx, prev: undefined }),
  hold: (n: PageNode) => holdFound(ctx, n),
  async store(name: string, loc: Locator, what: string) {
    nameKept(name, await keptLocator(loc, what, keepPlace(lookedFrom(a, ctx.at))));
  },
});

/** A phrase that names the place of what it acts on (`click the "Delete" Button in the 1st Row as "r"`) finds it before it acts. */
async function nameBefore(a: StepAction, ctx: RunCtx, acted?: { loc: Locator } & PageNode): Promise<void> {
  // Of a set, the last one's; what the evaluator reads is the same for each.
  if (!namesPlace(a) || (!acted && ctx.toName?.by === a.nameAs)) return;
  const found = await toName<Locator>(a, namingOn({ ...ctx }, a, acted)).catch(() => undefined);
  // Not found now, it is looked for after the phrase, which says so where it is not there either.
  if (found) ctx.toName = { by: a.nameAs!, found };
}

const notedOverrides = new Set<string>();
/** An override of a core word (every, any, no, ensure, verify) is noted in the run log once. */
function noteCoreOverrides(): void {
  for (const m of coreOverrides({ profiles: profilesInForce() }))
    if (!notedOverrides.has(m)) {
      notedOverrides.add(m);
      recordEvent({ type: 'log', level: 'warn', msg: m });
    }
}

/** How the evaluator's lines run on this page (`lexPhrase`). */
function lexOn(a: StepAction, ctx: RunCtx): LexPlace {
  return {
    ev: pageEvaluator(ctx),
    kit: kitOf(ctx),
    async on(b, n) {
      await nameBefore(a, ctx);
      ctx.prev = await holdFound(ctx, n);
      return onPage(b, ctx);
    },
    turns: async (found, named) => turnsOn(await hostOf(ctx.page), found, waitOf(ctx), named),
    async drag(b, from, to) {
      if (from) ctx.prev = await holdFound(ctx, from);
      const at = await holdFound(ctx, to);
      const surface = surfaceOf(ctx);
      await surface.each(b, { it: true }, (hit) => surface.drag(hit, at, pathOf(b)));
    },
    them: (found) => setFound(ctx, found),
    ...itOn(ctx),
    kept: async (n, words, member, type) =>
      keptLocator(await holdFound(ctx, n), words, keepPlace(ctx.at, member), type),
    idle: (why) => noActionLabel(a, why),
    byItself: (run) => inModeInForce(a, ctx, run),
  };
}

/** A phrase, in the mode in force for it, with what it names under the hood noted. */
async function inHumanMode(a: StepAction, ctx: RunCtx): Promise<unknown> {
  // Named under the hood: allowed in human mode, and noted in the run log.
  const hood = ctx.mode === 'human' ? underTheHood(a) : undefined;
  if (hood)
    recordEvent({ type: 'log', level: 'info', msg: `under the hood: "${phraseText(a)}" names ${hood}` });
  // Leaning on an attribute the profile marks untrustworthy is a warning, in any mode.
  const named = hood ?? underTheHood(a);
  if (named) warnIfDistrusted(named);
  const run = () => inModeInForce(a, ctx);
  return endsDialog(a) ? moveOn(ctx.ti, pageOfPhrase(a, ctx), run) : run();
}

/**
 * Human mode as a setting. It covers everything that touches the screen: finding, checking, reading and
 * acting on elements. `strict` (the default): a step that cannot see its element fails. `fallback`: full mode
 * takes a phrase that looks for what a person sees nothing of, with a warning in the log; whatever else a
 * person could not do stays undone. `full`: full mode throughout. A project's playblocksMode or a step's own
 * mode still decides when given.
 */
async function inModeInForce(a: StepAction, ctx: RunCtx, run = () => runAction(a, ctx)): Promise<unknown> {
  const how = currentSettings().humanMode;
  if (ctx.mode === 'full' || how === 'strict') return run();
  if (how === 'full') return looksFor(a) || waitsForThings(a) ? inFullMode(ctx, run) : run();
  if (!looksFor(a)) return run();
  const unseen: Unseen = { what: new Set() };
  const around = ctx.unseen;
  ctx.unseen = unseen;
  try {
    return await run();
  } catch (e) {
    if (!unseen.what.size || unseen.acted) throw e;
    ctx.falls = true;
    const r = await inFullMode(ctx, run);
    const why = (e as Error).message.split('\n')[0];
    recordEvent({ type: 'humanFallback', phrase: phraseText(a), reason: why });
    recordEvent({
      type: 'log',
      level: 'warn',
      msg: `full mode: a person could not do "${phraseText(a)}" (${why})`,
    });
    return r;
  } finally {
    ctx.falls = undefined;
    ctx.unseen = around;
    if (unseen.acted && around) around.acted = true;
  }
}

async function inFullMode(ctx: RunCtx, run: () => Promise<unknown>): Promise<unknown> {
  ctx.mode = 'full';
  try {
    return await run();
  } finally {
    ctx.mode = 'human';
  }
}

/** The refusal of a past check of what is kept under a name and is no element of the page. */
const stoodNowhere = (a: StepAction, words: string): PbError =>
  new PbError('E_INPUT', `${said(a)}: a past check looks back at an element, and ${words} is a value`);

/** What holds a kept thing for a check of the past, and those of them that are gone, by what holds them. */
interface Then {
  hold(ref: NamedTarget, wait?: number): Promise<HeldNode>;
  gone: Map<HeldNode, GoneNow>;
}

/**
 * Kept things for a check of the past: one that is hidden or gone by now stood there all the same. One that is
 * gone is what stands in for it now, as for any phrase, and with nothing that does itself, as it was last found.
 */
function holdingThen(ctx: RunCtx): Then {
  const gone: Then['gone'] = new Map();
  return {
    gone,
    async hold(ref, wait) {
      const at = await namedLeft(ref, ctx.page);
      if (at) return heldAt(at);
      const was = await namedGone(ref, ctx.page);
      if (!was) return holdNamed(ref, ctx, wait);
      try {
        return await holdNamed(ref, ctx, 1);
      } catch (e) {
        if (!passable(e)) throw e;
        gone.set(was.held, was);
        return was.held;
      }
    },
  };
}

/** The elements kept under a name that the evaluator is asked of, each held, by its reference. */
async function keptThings(a: StepAction, { hold }: Then): Promise<Map<string, HeldNode>> {
  const held = new Map<string, HeldNode>();
  const names = (v: Value) => namesKept(v) || !!everyKept(v)?.some(namedBy);
  for (const v of a.lex?.check ? referencesToThings({ ...a.lex, names }) : []) {
    const ref = namedBy(v);
    const each = eachKept(v) ?? everyKept(v);
    if (ref) held.set(v.text, await hold(ref));
    else if (!v.slot?.things && !(each?.length && each.every(namedBy)))
      throw stoodNowhere(a, `{{${v.text}}}`);
    // Several kept together are looked in, each held by the name it goes by there.
    for (const one of each ?? []) {
      const el = namedBy(one);
      if (el) held.set(one.text, await hold(el));
    }
  }
  return held;
}

/** Where things are only listed or asked for a value, nothing falls back: the same place, in full mode under `full`. */
const listedIn = (ctx: RunCtx): RunCtx =>
  ctx.mode === 'human' && currentSettings().humanMode === 'full' ? { ...ctx, mode: 'full' } : ctx;

/** Whether a phrase looks for things of the page or the app: to act on them, check or read them, or to go on in them. */
const looksFor = (a: StepAction): boolean =>
  actsOnElement(a) || isCheck(a) || readsValue(a) || (!!a.target && a.word === word('in'));

/** Whether a phrase waits for things to be there. A wait never falls back: when one comes is what a person sees. */
const waitsForThings = (a: StepAction): boolean => a.word === word('wait for') && (!!a.target || !!a.lex);

/** What a past check is about: `it` and an element kept under a name are that element, held. */
async function pastThing(a: StepAction, ctx: RunCtx, { hold }: Then): Promise<Target | undefined> {
  const t = a.target;
  if (!t || listOf(t)) return t;
  const kept = namedTarget(t);
  if (kept) return heldThing(await hold(kept), typeOfNamed(kept));
  const { category, text: words } = t as Description;
  if (!category && words && isReference(words)) throw stoodNowhere(a, words);
  if (!('it' in t)) return atKept(t, { ...findsKept(ctx), named: hold });
  const { there, gone } = await itThereNow(ctx, nodeLeft);
  const now = there.length === 1 && !gone ? there[0] : undefined;
  if (!now)
    throw new PbError('E_INPUT', `${said(a)}: a past check looks back at one element that is there`, {
      possibleCause:
        'this may be because "it" is gone, or stands for several (a check that names it finds it)',
    });
  return heldThing(heldAt(now));
}

/**
 * What another place says in a check of the past. One page is looked back at, whole or the part of it the
 * phrase looks in: the Default Context and the place of the line are told where both are that page, whole.
 */
function thenElsewhere(a: StepAction, ctx: RunCtx): (at: readonly object[]) => undefined {
  const line = (ctx.from ?? lineOf(ctx)).ctx;
  const inPart = (c: RunCtx) => !!c.root || placed(c.at);
  const whole =
    !inPart(ctx) &&
    !inPart(line) &&
    !ctx.started?.inside &&
    line.page === ctx.page &&
    startOf(ctx).page === ctx.page;
  return (at) => {
    if (whole && !isAway(at as StepAction[])) return undefined;
    throw new PbError('E_UNSUPPORTED', `${said(a)}: a check of the past looks back at one place`, {
      possibleCause:
        'this may be because what it compares with is in another browser, tab or part of the page than its own thing: save that value first (save the 1st Cell text in the "Alice" Browser as "was")',
    });
  };
}

/**
 * A past check: was visible, was "x" (at some moment since the last block, now included), negatable,
 * over the default window (since the last block) or its own.
 */
async function runTensedCheck(a: StepAction, ctx: RunCtx): Promise<void> {
  const page = ctx.page;
  if (!page) throw new PbError('E_STATE', 'there is no browser to look back in');
  const apart = eachStood(a);
  if (apart) {
    let off: unknown;
    let no: unknown;
    for (const one of apart.items)
      try {
        await runTensedCheck(one, ctx);
        if (apart.by === 'or') return;
      } catch (e) {
        // One that no moment tells stops the check only where the others leave it open.
        if (isNotComparable(e)) off ??= e;
        else if (apart.by === 'and' || !passable(e)) throw e;
        else no = e;
      }
    if (off ?? no) throw off ?? no;
    return;
  }
  const then = holdingThen(ctx);
  const t = await pastThing(a, ctx, then);
  const it = a.lex?.check && toldByIt(a.lex.check) ? await itThereNow(ctx, nodeLeft) : undefined;
  if (it && (it.gone || !it.there.length))
    throw new PbError('E_STATE', `${said(a)}: a past check looks back at what is there, and \`it\` is gone`);
  const kept = await keptThings(a, then);
  const since = a.within !== undefined ? Date.now() - a.within : lastBlockStart(ctx.ti);
  const { some, none } = atSomeMoment({ ...a, target: t });
  const asked: StepAction = {
    ...some,
    tense: undefined,
    within: undefined,
    ifItFails: undefined,
    word: word('ensure'),
  };
  await preResolve(asked, ctx);
  const places = placesAsked(ctx.at);
  const compared: { once: boolean; not?: PbError } = { once: false };
  // What holds now held a moment ago too.
  const now = await lineHolds({ actions: [asked] }, ctx, 200).catch((e) => {
    if (!isNotComparable(e)) throw e;
    compared.not = e as PbError;
    return false;
  });
  const held =
    now ||
    (await heldSince(asked, since, {
      page,
      place: ctx.at,
      it: it?.there.map(heldAt) ?? [],
      kept,
      places,
      run: { kit: testKit(ctx), mode: ctx.mode, scope: ctx.caller, elsewhere: thenElsewhere(a, ctx) },
      text,
      none,
      compared,
      async known(held) {
        const was = then.gone.get(held);
        if (was) return was;
        const { host } = await finderFor(ctx, t ?? heldThing(held));
        const now = await held.now(host);
        const id = now && (host.driver as BrowserDriver).numberOnPage(now.node.ref);
        const name = id === undefined ? undefined : await feedOf(page).nameOf(id);
        return name && { name };
      },
      async unseen() {
        const { find, t: own } = await finderFor(ctx, t!, 'full');
        const all = await find.now(finding(own), own, 'full');
        // None of its type there now, though its words are, says nothing: it may have been one then.
        return !!all.length && all.every((n) => n.level === 'hidden' && n.why !== 'covered');
      },
    }));
  if (held !== none) return;
  throw new PbError('E_ASSERT', `${said(a)}: no${none ? ', it did' : ''} (looked back to ${clock(since)})`);
}

/** A limit on the test's time in force here that is over stops what runs, its step done where the steps are. */
export async function stopIfLate(ctx?: RunCtx): Promise<void> {
  if (inTrigger.getStore()) return;
  const { triggers, definedAt } = triggersInForce();
  const limits = triggersHere(triggers, definedAt).filter((x) => x.item.on === 'test time');
  if (!limits.length) return;
  await stopOverTime(limits, info(), (row) => rowStep(row, ctx));
}

/** Do the step of a whenever line whose limit is over, where the steps are: those of a line (`ctx`), or of the code. */
export async function rowStep({ cleanup, names }: TriggerItem, ctx?: RunCtx): Promise<void> {
  if (!cleanup) return;
  const how = { ...(ctx ? besideLine(ctx) : {}), ...(names ? { defines: names } : {}) };
  await inTrigger.run(true, () => pb(cleanup, how));
}

/** Fire the triggers in force `here` whose condition holds (not from inside a trigger's own action). */
async function fireTriggers(
  point: 'phrase' | 'step',
  a: StepAction,
  ctx: RunCtx,
  here = () => whereNow(ctx),
): Promise<void> {
  if (inTrigger.getStore()) return;
  const { triggers, definedAt } = triggersInForce();
  const list = triggersHere(triggers, definedAt);
  if (!list.length) return;
  watchLoads(ctx.page);
  await fireTriggersAt(point, list, {
    ti: ctx.ti,
    page: ctx.page,
    ...(point === 'step' ? { others: [...ctx.been].filter((p) => p !== ctx.page) } : {}),
    inApp: !!here().app,
    fire: (name, item, page) =>
      inTrigger.run(true, () =>
        runTriggerItem(name, item, phraseKit(a, ctx, page ? () => ({ page }) : here)),
      ),
  });
}

/**
 * What hooks around one phrase work with, where it is done: on its page, or in its app. That is asked for as
 * each is used, since the phrase may lead there (navigate, log in, open an app).
 */
function phraseKit(a: StepAction, ctx: RunCtx, where: () => Where): HookKit {
  const kinds = new Set<'page' | 'element' | 'check' | 'wait'>();
  if (movesOnPage(a)) kinds.add('page');
  if (actsOnElement(a)) kinds.add('element');
  if (isCheck(a)) kinds.add('check');
  if (a.word === 'wait for' && !a.download && !a.net) kinds.add('wait');
  ctx.kept = ctx.keeps = undefined;
  const { ti } = ctx;
  return {
    get page() {
      return where().page;
    },
    ti,
    kinds,
    screenshot: (caption) => {
      const { app, page } = where();
      return app ? attachWindow(app, caption) : attachScreenshot(page, caption);
    },
    keepPage: async () => {
      const { app, page } = where();
      const [name, sentence] = [phraseText(a), ctx.sentence ?? phraseText(a)];
      const target = a.target && !('it' in a.target) ? targetLabel(a.target) : undefined;
      if (!ti) return;
      if (app) {
        const keep = (snap: Snapshot, { key: tab }: App, acted?: string): void =>
          keepFrame(ti, readWindow(snap), {
            name,
            sentence,
            tab,
            ...(target ? { target } : {}),
            ...(acted ? { acted } : {}),
          });
        // The look a phrase finds its thing by is the window before it, so nothing is read for that.
        let kept = false;
        if (a.target || a.lex)
          // Of the app it is done in then: a line at a phrase's start may have led the test to another.
          ctx.keeps = ({ snap, node }, its) => {
            if (!kept) keep(snap, its, node.ref);
            kept = true;
          };
        else keep(await app.host.snap(), app);
      } else if (page && typeof page.evaluate === 'function' && !page.isClosed?.())
        ctx.kept = await keepStepFrame(page, ti, sentence, name, target);
    },
    sentence: (t, ifItFails, title, names) => hookSentence(t, ifItFails, title, where(), names),
    pause: async () => {
      await maybePause(ctx.sentence ?? phraseText(a), ti, where().page, true);
    },
  };
}

/** A hook's sentence: an ordinary step of its own, shown as "<moment>: <name>" in the report; `names`, what given lines named for it. */
async function hookSentence(
  t: string,
  ifItFails: IfItFails,
  title: string,
  { app, page }: Where,
  names?: Record<string, unknown>,
): Promise<unknown> {
  const run = () =>
    step(title, () => pb(t, { ifItFails, ...(page ? { page } : {}) }), names ? { defines: names } : {});
  const place = insideOf.getStore();
  // In the app, wherever a colon there has scoped it, as on a page.
  const there = !app || (place && 'app' in place && place.app === app && !place.left);
  return ownStrand(info(), () => (there ? run() : inPlace({ app, state: {} }, run)), { aside: true });
}

let shotN = 0;
/**
 * A screenshot attached to the test (jpeg, the visible page). name starts with "after: " for the
 * automatic ones and "screenshot: " for a captioned one, which the illustrated report lists.
 */
/**
 * A picture of part of the screen: the element's box, grown by `around` pixels, cut from the
 * window's picture, taken from outside. An element beyond the window is first scrolled into view, as
 * a person would scroll to look at it (the setting `reveal`'s `scroll`), and the page stays where
 * the picture left it, as after any step on the element. An extra attachment: never one of the step
 * pictures, never compared step to step, taken whether or not step pictures are on. Masked values
 * are painted over, as in every PlayBlocks picture.
 */
async function attachPartScreenshot(
  page: Page | undefined,
  name: string,
  loc: Locator,
  around: number,
): Promise<void> {
  const ti = info();
  if (!ti || !page) throw new PbError('E_STATE', 'a picture of part of the screen needs a page');
  const what = name.replace(/^screenshot: /, '');
  const read = async () => {
    const box = await loc.first().boundingBox({ timeout: 3000 });
    if (!box) throw new PbError('E_STATE', `${what} has no box on the page to picture`);
    const win = await windowOf(page);
    // The part in the window's pixels, its room around it kept inside the window.
    const x = Math.max(0, box.x - around);
    const y = Math.max(0, box.y - around);
    const clip = {
      x,
      y,
      width: Math.max(1, Math.min(box.width + 2 * around, win.width - x)),
      height: Math.max(1, Math.min(box.height + 2 * around, win.height - y)),
    };
    // Shown with its room, or as much room as the page has at its edges.
    const fits = (at: number, size: number, scroll: number, view: number, page: number) =>
      at >= 0 &&
      at + size <= view &&
      (at - around >= 0 || scroll <= 0) &&
      (at + size + around <= view || scroll + view >= page);
    const shown =
      fits(box.x, box.width, win.scroll.x, win.width, win.pageWidth) &&
      fits(box.y, box.height, win.scroll.y, win.height, win.pageHeight);
    return { clip, shown, win, box };
  };
  let at = await read();
  if (!at.shown) {
    if (currentSettings().reveal?.scroll === false)
      throw new PbError('E_STATE', `${what} is beyond the window: a person would first scroll to it`, {
        possibleCause:
          'this may be because the setting reveal keeps steps from scrolling on their own (reveal: { scroll: true } would let steps do it on their own)',
      });
    // The wheel turned by what brings it to the middle of the window, then the page let settle.
    const b = at.box;
    const [dx, dy] = [b.x + b.width / 2 - at.win.width / 2, b.y + b.height / 2 - at.win.height / 2];
    await withHands(page, () => page.mouse.wheel(dx, dy));
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const now = await read();
      const still = now.box.x === at.box.x && now.box.y === at.box.y;
      at = now;
      if (still && i) break;
    }
  }
  const masks = pictureCover(page, currentSettings().maskScreenshots);
  const file = ti.outputPath(`pb-shots/${String(++shotN).padStart(4, '0')}-part.png`);
  const beside = await besidePage(ti, page);
  await shot(page, { path: file, timeout: 3000, clip: at.clip, cover: masks.cover });
  await beside.taken(false);
  const { x, y, width } = at.clip;
  holdPicture(ti, {
    masked: beside.masked,
    shown: {
      boxes: (text) => beside.shown.boxes(text).map((b) => ({ ...b, x: b.x - x, y: b.y - y })),
      width: () => width,
    },
    ...inFile(file),
  });
  // The part is kept in the page's pixels, where it stays after a scroll.
  const clip = { ...at.clip, x: at.clip.x + at.win.scroll.x, y: at.clip.y + at.win.scroll.y };
  const img = pictureId(readFileSync(file));
  recordEvent({ type: 'shot', name, tab: tabKey(ti, page), img, part: { ...clip } });
  attachFile(ti, name, file, 'image/png');
}

/**
 * A picture already taken (a desktop window's, the one a failure's composite holds): stored and logged like
 * a step's. `was` says which masks it was painted over for, and where it shows a text; one called by what
 * the page or the window says is attached at the test's end (`called`). `tab` is the tab or the app it is of.
 */
export async function attachPicture(
  name: string | (() => string),
  png: Buffer,
  { masked, shown }: Painted,
  { ti = info(), when, tab }: { ti?: TestInfo; when?: When; tab?: string } = {},
): Promise<void> {
  if (!ti) return;
  const file = ti.outputPath(`pb-shots/${String(++shotN).padStart(4, '0')}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, png);
  recordEvent(
    {
      type: 'shot',
      name: called(name),
      ...(tab ? { tab } : {}),
      img: pictureId(png),
      ...densityIn(png, shown),
    },
    when,
  );
  keepPicture(ti, file, name, { masked, shown });
}

/** What a picture is called now. */
const called = (name: string | (() => string)): string => maskText(typeof name === 'string' ? name : name());

/**
 * A picture in a file of the test is attached, and held to what the test knows at its end. One that is
 * called by the page's own words is attached only then: they may say what is a secret.
 */
function keepPicture(ti: TestInfo, file: string, name: string | (() => string), was: Painted): void {
  const attach = () => attachFile(ti, called(name), file, 'image/png');
  const late = typeof name === 'function';
  if (!late) attach();
  holdPicture(ti, { ...was, ...inFile(file), ...(late ? { attach } : {}) });
}

const lastDrain = new WeakMap<Page, number>();

/** Record the page's changes since the last time they were read, as one delta. */
export async function recordDeltas(page: Page | undefined): Promise<void> {
  if (!page || page.isClosed?.()) return;
  const since = lastDrain.get(page) ?? 0;
  const now = Date.now();
  const placed = await changesSince(page, since).catch(() => []);
  const changes = placed.map(({ beside, written, ...change }) => change);
  lastDrain.set(page, now);
  noteChanges(page, since, now, changes);
  if (!changes.length) return;
  recordEvent({ type: 'delta', tab: tabKey(info(), page), changes });
  onTextRows(
    placed.flatMap(({ t, text, written = text, beside: [before, after] = [[], []] }) =>
      // White space on both sides cuts no word, and of fewer than three letters no mask takes one out.
      /\S{3}/.test(written) && (/\S$/.test(before.at(-1) ?? '') || /^\S/.test(after[0] ?? ''))
        ? {
            t,
            texts: [...before, written, ...after],
            ...(written === text ? {} : { drawn: { at: before.length, as: text } }),
          }
        : [],
    ),
  );
}

export function attachScreenshot(page: Page | undefined, name: string | (() => string)): Promise<boolean> {
  return own('picture', () => takeScreenshot(page, name));
}

/** A picture of an app's window as a phrase left it, stored as a page's is. */
const attachWindow = (app: App, name: string): Promise<boolean> =>
  own('picture', () =>
    storePicture(name, async (file) => {
      const pic = await keptWindow(app.host);
      writeFileSync(file, pic.png);
      return { tab: app.key, was: ofWindow(pic), masked: pic.covered };
    }),
  );

async function takeScreenshot(page: Page | undefined, as: string | (() => string)): Promise<boolean> {
  const ti = info();
  if (!ti || !page || typeof page.screenshot !== 'function' || page.isClosed?.()) return false;
  const tab = tabKey(ti, page);
  return storePicture(as, async (file, name) => {
    // What changed on the page since the last capture, from its change log: the
    // deltas between pictures, so the page can be rebuilt at any moment.
    const beside = await besidePage(ti, page);
    const deltas = /^(after|appeared): /.test(name) ? recordDeltas(page) : undefined;
    // Masked values are painted over on the stored picture; a picture taken outside a step
    // (something appeared) masks too.
    let mask = true;
    try {
      mask = currentSettings().maskScreenshots;
    } catch {}
    let reach: 'page' | 'window' | 'screen' = 'page';
    try {
      reach = timelineOf(currentSettings()).pictureReach;
    } catch {}
    const masks = pictureCover(page, mask);
    // A wider picture: the window or every screen, from outside. Where the page sits in it is not
    // known, so nothing can be painted over there: while a masked value shows, the picture is the
    // page's own.
    const shows = async () => {
      const { boxes, passed } = await masks.cover();
      return passed || boxes.length > 0;
    };
    const wide =
      reach !== 'page' && !(await shows())
        ? await pictureAtReach(page, reach).catch(() => undefined)
        : undefined;
    const wider = !!wide && !(await shows());
    if (wider) writeFileSync(file, wide);
    else await shot(page, { path: file, timeout: 3000, cover: masks.cover });
    const masked = masks.shown() > 0;
    await deltas;
    await beside.taken(!!deltas);
    // Where the page sits in a wider picture is not known.
    const was = { masked: beside.masked, shown: wider ? somewhereIn(beside.shown) : beside.shown };
    return { tab, was, masked };
  });
}

/** A picture in a file: the tab or the app it is of, what was painted over in it, and whether that was anything. */
interface TakenPicture {
  tab?: string;
  was: Painted;
  masked: boolean;
}

/** Store and log a picture that `take` writes to a file, as the settings have a step's kept. False where none could be taken. */
async function storePicture(
  as: string | (() => string),
  take: (file: string, name: string) => Promise<TakenPicture>,
): Promise<boolean> {
  const ti = info();
  if (!ti) return false;
  const name = called(as);
  try {
    // PNG: a reshoot is byte-identical, PlayBlocks decodes PNG
    // already, and on flat UI JPEG quality 60 was not smaller.
    const file = ti.outputPath(`pb-shots/${String(++shotN).padStart(4, '0')}.png`);
    mkdirSync(dirname(file), { recursive: true });
    const { tab, was, masked } = await take(file, name);
    const png = readFileSync(file);
    const hash = pictureId(png);
    // A step's picture with the same bytes as the last step's is not attached again: the log's shot
    // entry points at that one. A captioned one asked for is always attached, and the bell's never
    // stands in for the step's own.
    const after = name.startsWith('after: ');
    let keep = true;
    let score = true;
    try {
      const st = currentSettings();
      keep = timelineOf(st).keepPictures;
      score = st.visual.score !== false;
    } catch {}
    const step = /^(after|appeared): /.test(name);
    if (step && !keep && !score) {
      rmSync(file, { force: true });
      return true;
    }
    const last = lastShot.get(ti);
    if (after) lastShot.set(ti, { hash, kept: keep });
    // One that was only scored is on no disk, so where pictures are kept again this one is.
    if (after && last?.hash === hash && (last.kept || !keep)) {
      recordEvent({ type: 'shot', name, tab, img: hash, same: true });
      rmSync(file, { force: true });
      return true;
    }
    // Score only: a step picture is scored by the reporter on this
    // machine, then dropped; it is never attached, so no report keeps it.
    if (step && !keep) {
      recordEvent({
        type: 'shot',
        name,
        tab,
        img: hash,
        bytes: png.length,
        ...densityIn(png, was.shown),
        file,
      });
      holdPicture(ti, { ...was, ...inFile(file) });
      return true;
    }
    recordEvent({
      type: 'shot',
      name,
      tab,
      img: hash,
      bytes: png.length,
      ...densityIn(png, was.shown),
      ...(masked ? { masked: true } : {}),
    });
    keepPicture(ti, file, as, was);
    return true;
  } catch {
    return false;
  }
}
/** The last step's picture of each test, and whether it was kept. */
const lastShot = new WeakMap<object, { hash: string; kept: boolean }>();

/**
 * {{key:name}} and {{step:sentence}} run something, which takes time, so they are resolved before
 * the phrase runs (templates elsewhere resolve on their own, synchronously). key: runs a named
 * step, a flow, or a service call, and gives what it returned ($RETURN); a plain data
 * key just reads it. step: runs one sentence inline and gives its return value. The phrase is given back
 * with what was read; the plan keeps the references, which each pass of a loop reads anew.
 */
let preN = 0;
async function preResolve(a: StepAction, ctx: RunCtx): Promise<StepAction> {
  const fields = ['value', 'input', 'subject'] as const;
  const read: Partial<Record<(typeof fields)[number], string>> = {};
  for (const f of fields) {
    const v = a[f];
    const heads = typeof v === 'string' ? scanTemplate(v) : [];
    if (
      !heads.some(
        (p) => p.kind === 'ref' && reference.STEP_SOURCES.has(reference.readHead(p.raw).source ?? ''),
      )
    )
      continue;
    let out = '';
    for (const p of heads) {
      if (p.kind === 'text') {
        out += p.text;
        continue;
      }
      const h = reference.readHead(p.raw);
      if (!reference.STEP_SOURCES.has(h.source ?? '')) {
        out += `{{${p.raw}}}`;
        continue;
      }
      let value: unknown;
      if (h.source === 'page') value = await pageData(h.rest, ctx);
      else value = h.source === 'step' ? await runInline(h.rest, ctx) : await runKeyed(h.rest, testOf(ctx));
      const name = `__pb${++preN}`;
      data.scope.set(name, value);
      out += `{{${name}}}`;
    }
    read[f] = out;
  }
  return Object.keys(read).length ? { ...a, ...read } : a;
}

/**
 * {{page: query}} reads the current page as data: a snapshot's elements, queried with the same
 * JSONata as any data (`{{page: elements[checked].name}}`, `{{page: $count(elements[role="row"])}}`).
 * With no query it gives the whole snapshot data.
 */
async function pageData(q: string, ctx: RunCtx): Promise<unknown> {
  if (!ctx.page) throw new PbError('E_INPUT', '{{page: ...}} needs a page');
  const { snap } = await pageFrame(ctx.page);
  const d = snapshotData(snap) as unknown as Record<string, unknown>;
  return q ? (runQuery(q, d) ?? null) : d;
}

// A saved snapshot in the data tree reads as its elements, like a live page.
registerFileShape(isSnapshotFile, (v) => snapshotData(new Snapshot(v as SnapshotFile)));

/** Read a line a definition or a value holds as a step of a test is read: its references filled, its secrets known. */
async function readLine(line: string): Promise<Plan> {
  // A line beside this one may have put a profile of its own in force at any wait.
  profileHere();
  await codeReady(line);
  const plan = await settling(() => {
    profileHere();
    return readStep(line);
  });
  if (plan.sentence !== line) await codeReady(plan.sentence);
  maskLine(line, plan);
  return plan;
}

/**
 * Run such a line as a step of a test runs: from its openers to its end, a `try` or `verify` in front of
 * it counting as it does there.
 */
async function runLine(plan: Plan, ctx: RunCtx): Promise<unknown> {
  const run = () => runActions(plan.actions, ctx);
  if (!plan.ifItFails) return run();
  const r = await guarded(plan.ifItFails, run);
  return plan.ifItFails === 'ignore' ? r.ok : r.value;
}

/** Run a line as a step of its own inside the one running (a line of a login, `{{step: …}}`). */
async function runInline(line: string, ctx: RunCtx): Promise<unknown> {
  const plan = await readLine(line);
  const { sentence } = ctx;
  ctx.sentence = line;
  try {
    return await step(maskText(line), () => runLine(plan, ctx), { box: true });
  } finally {
    ctx.sentence = sentence;
  }
}

/** Run lines one after another, `it` put back before each; what the last one gave. */
async function linesOn(lines: string[], it: (() => unknown) | undefined, ctx: RunCtx): Promise<unknown> {
  let last: unknown;
  for (const line of lines) {
    const plan = await readLine(line);
    await it?.();
    // On every line of a verb's own way `it` is the element it acts on.
    if (it) ctx.gave = {};
    last = await runLine(plan, ctx);
  }
  return last;
}

/** Actions already handed to a variant's own way (so "usual" and nested steps do not loop). */
const ownWay = new WeakSet<StepAction>();

/** Whether what runs here is a verb's own way: a line beside it looks its verbs up as ever. */
const inAWay = new AsyncLocalStorage<boolean>();

/**
 * "Depending on": when the target's type has variants with their own way for this
 * verb, find which variant the element matched (the first, in order) and run that way: a step
 * sentence with "it" standing for the element (`run "<key>"` for a flow or step by key), or "usual"
 * for the default. The run log says which branch ran.
 */
async function dependingOn(a: StepAction, ctx: RunCtx): Promise<{ done: boolean; value?: unknown }> {
  const t = a.target;
  if (!t || 'it' in t || listOf(t) || ownWay.has(a) || !ctx.page || isMany(t)) return { done: false };
  // A verb is looked up by name like everything else: the matched variant's, then the type's, then
  // the profile's verb way (a click done the profile's way for every element). A verb's own
  // sentence does not look its verbs up again.
  if (inAWay.getStore()) return { done: false };
  const cat = t.category ? getCategory(t.category) : undefined;
  // A verb way switched off in the profiles is none: the verb is done the usual way again.
  const general = profileDefinitions('verb way').find((h) => h.key === a.word)?.parts?.way as
    | string
    | undefined;
  const typeWay = cat?.verbs?.[a.word];
  const variants = (cat?.variants ?? []).map((v, i) => ({ v, i }));
  // A tag the type (or one of its variants) carries may do the verb its own way.
  const tagged = (variant?: string) => (t.category ? tagWay(a.word, t.category, variant) : undefined);
  if (
    !variants.some(({ v }) => v.verbs?.[a.word]) &&
    !typeWay &&
    !general &&
    !tagged() &&
    !variants.some(({ v, i }) => tagged(variantName(v, i)))
  )
    return { done: false };
  const loc = await findOne(t, ctx);
  let hit: { v: Variant; i: number } | undefined;
  if (variants.some(({ v }) => v.verbs?.[a.word])) {
    // Which variant the element matched, in the frame now: its `when` and `unless` hold on the
    // page, and its own query matches the element.
    const at = await nodeIn(ctx)(loc);
    const matches = (q: string) => (at ? query(at.snap, q, { mode: ctx.mode }) : []);
    for (const x of variants) {
      if (x.v.when && !matches(x.v.when).length) continue;
      if (x.v.unless && matches(x.v.unless).length) continue;
      const q = variantFind(x.v);
      if (q && at && matches(q).some((m) => m.ref === at.node.ref)) {
        hit = x;
        break;
      }
    }
  }
  const name = hit ? variantName(hit.v, hit.i) : '(none)';
  const usual = (w?: string) => !w || isUsual(w);
  // A variant's "usual" hands back to the click in force: the type's, else the profile's, else the
  // built-in one.
  const own = hit?.v.verbs?.[a.word]?.trim();
  // The variant's way, the type's, a tag's (the type's tags in order, a variant's added ones after),
  // then the profile's.
  const byTag = tagged(hit ? variantName(hit.v, hit.i) : undefined);
  const way = !usual(own)
    ? own
    : !usual(typeWay)
      ? typeWay!.trim()
      : !usual(byTag?.way)
        ? byTag!.way
        : !usual(general)
          ? general!.trim()
          : undefined;
  const from = !usual(own)
    ? `variant ${name}`
    : !usual(typeWay)
      ? `the ${t.category} type`
      : !usual(byTag?.way)
        ? `the tag ${byTag!.tag}`
        : 'the profile';
  if (!way) {
    if (hit)
      recordEvent({
        type: 'log',
        level: 'info',
        msg: `depending on: ${t.category} matched ${name}; ${a.word} does the usual`,
      });
    return { done: false };
  }
  recordEvent({
    type: 'log',
    level: 'info',
    msg: `depending on: ${t.category ?? 'the element'}${hit ? ` matched ${name}` : ''}; ${a.word} runs "${way}" (from ${from})`,
  });
  ctx.prev = loc;
  ownWay.add(a);
  // A way is one line or several, each a step sentence (`run "<key>"` runs a flow or step by key),
  // run in order as one step.
  // The value the step typed or chose is {{value}} in each sentence.
  const sentences = wayLines(way, a.value !== undefined ? String(resolve(a.value)) : '');
  const title =
    sentences.length === 1 ? sentences[0] : `${sentences[0]} (and ${sentences.length - 1} more lines)`;
  const value = await inAWay.run(true, () =>
    step(
      title,
      // `it` is the element on every line of the way.
      () => linesOn(sentences, () => void (ctx.prev = loc), ctx),
      { box: true },
    ),
  );
  // A way gives back what the verb promises, whatever its last line gave: a verb acting on the
  // element gives the element (`it` after it is the element), as the built-in one does.
  if (verbRead(a.word)?.gives?.shape === 'the element') {
    ctx.prev = loc;
    return { done: true, value: undefined };
  }
  return { done: true, value };
}

/** Why an element takes nothing from a phrase that works it, while something is over it. */
const coveredFor = (a: StepAction, ctx: RunCtx, at: NodeNow): PbError | undefined =>
  ctx.mode === 'human' && operates(a.word) ? coverOn(at, waitOf(ctx)) : undefined;

/**
 * Wait for the element `it` holds, for what is over it to go, and, for a phrase that acts on it, until a person
 * sees it, which full mode does not need. One that never comes back was removed; one still on the page, out of
 * sight, is a thing a person sees nothing of, as one a line names is.
 */
async function itThere(loc: Locator, a: StepAction, ctx: RunCtx): Promise<SNode> {
  const any = ctx.mode === 'full' || !operates(a.word);
  for (const end = Date.now() + waitOf(ctx); ; await sleep(100)) {
    const now = await nodeIn(ctx)(loc);
    const seen = now && (any || now.node.level !== 'hidden');
    const covered = seen && coveredFor(a, ctx, now);
    if (seen && !covered) return now.node;
    if (Date.now() < end) continue;
    if (covered) throw covered;
    const hid = now ?? (await nodeLeft(loc));
    if (!hid) throw itRemoved(a);
    ctx.unseen?.what.add('it');
    throw notSeen(a, 'it', hid.node);
  }
}

/** How a phrase or a loop on several that `it` stands for looks at them: each as it is in one look. */
function looksAtThem(ctx: RunCtx) {
  let seen: PageLook;
  return {
    timeout: waitOf(ctx),
    async look() {
      seen = await pageFrame(ctx.page);
    },
    async now(x: OfIt): Promise<NodeNow | 'hidden' | 'gone'> {
      const { snap, driver } = seen;
      const held = x instanceof HeldNode ? x.in(frameOn({ driver, last: snap }, snap))[0] : undefined;
      const at = x instanceof HeldNode ? held && { snap, node: held, driver } : await nodeIn(ctx)(x, seen);
      if (at && (ctx.mode === 'full' || at.node.level !== 'hidden')) return at;
      const hid = at || (x instanceof HeldNode ? x.hides(snap) : await hides(x, seen));
      if (hid && !(x instanceof HeldNode)) ctx.unseen?.what.add('them');
      return hid ? 'hidden' : 'gone';
    },
    mayBe: async (x: OfIt) => (x instanceof HeldNode ? x.mayBe(seen.snap) : mayBeNow(x)),
  };
}

/** `the "Checkout" Clip is alike`: the screen now against a picture kept before. */
async function checkKept(a: StepAction): Promise<unknown> {
  if (a.kept === 'Frozen Page')
    return checkPage(
      writtenText(a, a.value ?? ''),
      a.closeness !== undefined ? { closeness: a.closeness } : {},
    );
  const { checkClip } = await later(() => import('./clips.ts'));
  return checkClip(
    writtenText(a, a.value ?? ''),
    a.closeness !== undefined ? { closeness: a.closeness } : {},
  );
}

/** The browser the phrases are in, and its tab. */
function browserAt(ctx: RunCtx): InTab | undefined {
  const s = ctx.session ?? focusedBrowser(ctx.ti);
  if (!s && placeNow(ctx.ti).unsure) throw noBrowser(ctx);
  return s && { s, tab: s.pages.includes(ctx.page) ? ctx.page : currentTab(ctx.ti, s) };
}

/** The browser's properties and storage: set, saved, cleared. */
async function browserStep(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const at = browserAt(ctx);
  if (!at)
    throw new PbError('E_STATE', 'no browser is open', {
      possibleCause: 'this may be because no step has navigated to a page yet',
    });
  const site = a.site !== undefined ? writtenText(a, a.site) : undefined;
  if (a.browserOp === 'clear')
    return clearStored(at, a.store!, a.prop === undefined ? undefined : writtenText(a, a.prop));
  if (a.store) {
    const v = written(a);
    await setStored(at, a.store, writtenText(a, a.prop!), v, site);
    return v;
  }
  const v = writtenText(a);
  await setBrowserProp(at, writtenText(a, a.prop!), v);
  return v;
}

/**
 * A dialog answered on its own (no phrase before it in the sentence to open it, or one that opened none): the
 * answer for a dialog that opens within the step's wait. A dialog the step before opened was already answered
 * the moment it opened (a test answers dialogs at once): say so.
 */
async function dialogStep(a: StepAction, ctx: RunCtx): Promise<void> {
  const s = ctx.session;
  if (!s) throw new PbError('E_STATE', "dialogs need PlayBlocks' test (or usePage)");
  const seen = s.dialogs ?? 0;
  if (!a.unopened) {
    const answer: Answer = { action: a.dialog!, text: a.value !== undefined ? writtenText(a) : undefined };
    s.answers.add([answer]);
    if (await s.answers.givenIn(answer, waitOf(ctx))) return;
  }
  throw noDialog(
    a.dialog!,
    seen && s.lastDialogBy === 'default'
      ? `a dialog opened earlier ("${s.lastDialog}") and was dismissed at once; write the step that opens it and the answer in one sentence: click the "Delete" Button, then ${a.dialog} the Dialog, or answer every dialog with a trigger on "page blocked"`
      : undefined,
  );
}

/** A step that needs a browser where none is open, or where nothing says which it is in. */
function noBrowser(ctx: RunCtx): PbError {
  return (
    placeNow(ctx.ti).unsure ??
    new PbError('E_STATE', 'there is no browser to act in', {
      possibleCause:
        "this may be because no browser was opened before this step: no 'open a new Browser', no navigate step, and no page fixture ({ page }) in the test",
    })
  );
}

/**
 * Do something in another browser, tab or app, in a context of its own; the steps stay where they were,
 * unless one of these goes on from there (`switch to`). `go` leads there; `inside` is what a colon above
 * scopes there.
 */
async function away<T>(
  ctx: RunCtx,
  go: (there: RunCtx) => Promise<unknown>,
  fn: (there: RunCtx) => Promise<T>,
  inside?: Place,
): Promise<T> {
  const there = { ...PAGE_SIDE.enter(ctx), led: true };
  try {
    return await ownStrand(ctx.ti, async () => {
      // Led to a place that is not there, it is on none, wherever the steps around it are.
      await go(there).catch((e) => {
        throw ledNowhere(e);
      });
      // What the page does at the first press there is heard, also of a tab the test's own code opened.
      await listenOn(there);
      beginAt(ctx.ti, focusHere(ctx.ti));
      return insideOf.run(inside, () => fn(there));
    });
  } catch (e) {
    noteFailedPage(ctx.ti, e, there.page);
    throw e;
  } finally {
    if (there.page) ctx.been.add(there.page);
    await backAt(ctx, there.page);
  }
}

/** The phrases are where the steps are again, that tab in front, after they were on another page. */
async function backAt(ctx: RunCtx, left: Page | undefined): Promise<void> {
  focusCtx(ctx);
  if (ctx.page && ctx.page !== left && !ctx.page.isClosed?.()) await ctx.page.bringToFront().catch(() => {});
}

/** The steps go back to a place they were in. */
async function returnTo(ctx: RunCtx, place: Focus): Promise<void> {
  if (focusHere(ctx.ti) === place) return;
  const left = ctx.page;
  goTo(ctx.ti, place);
  // A tab the phrases were led to since is left, though they last looked from this very place.
  ctx.focus = undefined;
  await backAt(ctx, left);
}

/** `in the "Orders" Tab`: a tab of the browser; in an app in focus, one of its elements. */
const inTab = (a: StepAction): boolean => a.word === 'in' && (a.kind === 'tab' || a.kind === 'window');

/** Back to where the line started, and what a colon above it scoped there. */
async function toStart(there: RunCtx, look: () => Promise<unknown>): Promise<void> {
  const { focus, inside } = there.started!;
  await returnTo(there, focus);
  await insideOf.run(inside, look);
}

/** Where the line started: the app in focus then, the browser under it and its tab. */
function startOf(ctx: RunCtx): { app?: App; session?: Session; page?: Page } {
  const { focus } = ctx.started!;
  const session = browserOf(focus);
  return { app: appOfFocus(focus), session, page: session && tabIn(focus, session) };
}

/** Two things, one of them in the Default Context, are held against each other where the line is on its page still. */
function onStartsPage(a: StepAction, { ctx, focus }: LineAt): void {
  const { app, page } = startOf(ctx);
  const now = ctx.app ?? appOfFocus(focus);
  if (app || now ? app === now : page === ctx.page) return;
  throw new PbError('E_INPUT', `${said(a)}: nothing says that both are in one place`, {
    possibleCause:
      'this may be because the line has gone to another browser, tab or app than it started in, which the Default Context is: `text equals the … text in the Default Context` compares what they show',
  });
}

/** Where contexts lead, to look there while the steps stay where they are. */
async function lookingIn(leads: StepAction[], ctx: RunCtx): Promise<RunCtx> {
  const focused = appInFocus(ctx);
  const at: RunCtx = { ...ctx, prev: undefined, root: undefined, app: undefined, appAt: undefined, at: {} };
  for (const a of leads) {
    if (a.asStarted) {
      const start = startOf(ctx);
      Object.assign(at, { ...start, page: start.page ?? at.page });
      insideOf.run(ctx.started!.inside, () => useInside(at));
    } else if (a.app) at.app = await findApp(ctx.ti, a.app, appOpts());
    else if (a.kind === 'browser') {
      const s = await findBrowser(ctx.ti, browserPick(a, ctx));
      Object.assign(at, { session: s, page: currentTab(ctx.ti, s) });
    } else if (focused && a === leads[0]) {
      at.app = focused;
      await runAction(a, at);
    } else at.page = await tabOf(a, at);
  }
  return at;
}

/** Run a phrase where its own thing is (`click the "Save" Button in the "Alice" Browser`). */
async function inItsPlace<T>(
  a: StepAction,
  ctx: RunCtx,
  run: (own: StepAction, there: RunCtx) => Promise<T>,
): Promise<T> {
  const own: StepAction = { ...a, there: undefined };
  const pos = phrasePos.get(a);
  if (pos) phrasePos.set(own, pos);
  const from = ctx.from ?? lineOf(ctx);
  let over: RunCtx | undefined;
  try {
    return await away(
      ctx,
      async (there) => {
        for (const x of a.there!) {
          const go = () => runAction(x, there);
          await (x.asStarted ? toStart(there, go) : go());
        }
      },
      (there) => {
        over = there;
        there.from = from;
        return run(own, there);
      },
      a.there!.some((x) => x.asStarted) ? ctx.started?.inside : undefined,
    );
  } finally {
    // What it found is over there, and is no `it` of the phrases here; unless that is where they are.
    const app = appInFocus(ctx);
    const here = over && over.page === ctx.page && appInFocus(over) === app ? over : undefined;
    ctx.prev = here?.prev;
    ctx.at.prev = here?.at.prev;
    // Its value is one here too.
    ctx.gave = over?.gave ?? ctx.gave;
    if (app) placeIn(app, ctx).prev = here?.appAt?.state.prev;
  }
}

/** Run one phrase as the user it names, with what it reads worked out. */
async function runAction(a: StepAction, ctx: RunCtx): Promise<unknown> {
  // no and not with actions do nothing: the short no-action label.
  if (a.noAction) {
    noActionLabel(a, a.noAction);
    return undefined;
  }
  await placeForActor(a, ctx);
  return withWorkedOut(a, () => runWhereItIs(a, ctx));
}

/** Run one phrase where it belongs: in the browser or app it names, the app in focus, or the page. */
async function runWhereItIs(a: StepAction, ctx: RunCtx): Promise<unknown> {
  if (a.there) return inItsPlace(a, ctx, runAction);
  if (a.onePage) onStartsPage(a, ctx.from ?? lineOf(ctx));
  // Desktop apps are contexts like browsers.
  if (a.inApp) {
    const its = ctx.itsApp?.ref === a.inApp ? ctx.itsApp : undefined;
    const app = await (its?.app ?? findApp(ctx.ti, a.inApp, appOpts()));
    const rest = await preResolve({ ...a, inApp: undefined }, ctx);
    if (ctx.decides) ctx.decides.last = { app };
    // One that names what it found is asked for it where it looked.
    const state = a.nameAs ? placeIn(app, ctx) : {};
    if (its) its.state = state;
    return runInApp(rest, app, ctx, state);
  }
  if (a.word === 'in' && a.asStarted) {
    // What the line started in: the page or the app in focus, or what a colon above it scoped.
    Object.assign(ctx, { root: undefined, prev: undefined, app: undefined, appAt: undefined, at: {} });
    useInside(ctx);
    return;
  }
  if (a.word === 'in' && a.app) {
    ctx.app = await findApp(ctx.ti, a.app, appOpts());
    ctx.appAt = undefined;
    return;
  }
  // A given line with its step on the same line: the name is the step's from here on.
  if (a.define) return givesName(a);
  // `under the hood, …`: one phrase steps out of human mode and may use
  // the unrestricted query (an aria-label, a test id); it runs, and the log notes it.
  if (a.word === 'opener.hood') {
    if (ctx.mode === 'human')
      recordEvent({
        type: 'log',
        level: 'info',
        msg: 'under the hood: the rest of this sentence may use what a person cannot see (an exception to human mode)',
      });
    ctx.mode = 'full';
    return;
  }
  a = comparedWhereKept(a, ctx);
  const app = appFor(a, ctx);
  const here = async () => {
    const at = homeOf(a, ctx) ?? (app ? { app } : { page: ctx.page });
    if (ctx.decides) ctx.decides.last = at;
    const r = await (app
      ? runInApp(await preResolve(a, ctx), app, ctx, placeIn(app, ctx))
      : onItsPage(a, ctx));
    noteMouse(a, at, ctx);
    return r;
  };
  // What is left for the test's end runs where the test is by then.
  return RUN_WORDS.has(a.word) && !a.atEnd ? runInPlace(ctx, here) : here();
}

/** Which browser or tab it is, in its own words: its name, its place, whose it is. */
const saysWhich = (a: StepAction): boolean => a.value !== undefined || !!a.tab || a.index !== undefined;

/** Closing a browser, or a tab of the one in focus, that it names: wherever the steps are. */
const closesNamed = (a: StepAction, ctx: RunCtx): boolean =>
  saysWhich(a) && (a.kind === 'browser' || ((a.kind === 'tab' || a.kind === 'window') && !!ctx.session));

/** Run one phrase on the page, or by the test itself (opening, switching, values). */
async function onPage(a: StepAction, ctx: RunCtx): Promise<unknown> {
  // `it` where a value stands, and what its value slots name, are read before anything is done.
  if (asksValues(a))
    return withValues(
      a,
      askingOn(a, gaveHere(ctx), () => lexOn(a, ctx)),
      () => onPage(a, ctx),
    );
  const each = onEachHeld(a);
  if (each) return onPage(each, ctx);
  if (looksBack(a)) return runTensedCheck(a, ctx);
  // A named element as the target: {{order}} or {{order.live}} by identity,
  // {{order.query}} by its description again.
  const named = a.word === 'in' ? undefined : namedTarget(a.target);
  if (named) {
    if (!ctx.page) throw noBrowser(ctx);
    ctx.prev = await namedOnPage(named, ctx);
    return onPage({ ...a, target: { it: true } }, ctx);
  }
  if (a.lex && a.word !== 'in') return lexPhrase(a, lexOn(a, ctx));
  a = await preResolve(a, ctx);
  if (listOf(a.target) && a.word !== 'in' && a.word !== 'wait for') return overList(a, listsOn(ctx));
  // A step that says where to go opens a browser when none is open:
  // it knows the destination. Any other step with no browser fails with a clear error.
  if (!ctx.page && (a.word === 'navigate to' || a.word === 'log in')) {
    // One is open where nothing says which it is in, or the page it was given is closed.
    if (placeNow(ctx.ti).unsure) throw noBrowser(ctx);
    const app = focusedApp(ctx.ti);
    await openBrowser(ctx.ti, { step: data.scope.name });
    if (app) switchApp(ctx.ti, app);
    focusCtx(ctx);
    countArrivals([a], ctx);
  }
  // One definition block per type, its verbs branching by the variant that matched ("depending
  // on"): the variant's own way for this verb, or the usual.
  {
    const own = await dependingOn(a, ctx);
    if (own.done) return own.value;
  }
  // The words whose object says what they do: the network, the Clock, passkeys, a download, a kept
  // picture, the Browser's storage, a Dialog. Each needs a browser.
  if (a.download || a.net || a.clock || a.passkey || a.kept || a.dialog) {
    if (!ctx.page) throw noBrowser(ctx);
    if (waitsForArrival(a)) {
      const arrivals = ctx.arrivals ?? new LineArrivals();
      try {
        return await arrivals.wait(a, ctx.page, a.timeout ?? timeOf(ctx) ?? 30_000, ctx.ti);
      } finally {
        if (arrivals !== ctx.arrivals) arrivals.stop();
      }
    }
    if (a.net) return runNetwork(a, ctx);
    if (a.clock) return runClock(a, ctx);
    if (a.passkey) return runPasskey(a, ctx);
    if (a.kept) return checkKept(a);
    return dialogStep(a, ctx);
  }
  if (a.browserOp) return browserStep(a, ctx);
  // A word's doer: one that reaches for the page where there is none is refused by the kit.
  const doer = doerOf(a);
  if (doer) return doer(a, kitOf(ctx));
  if (
    !ctx.page &&
    // Opening, switching, going to a browser or to a tab of the one in focus, a plain wait, a wait on a
    // step's status, a value check and closing an app, or a browser or a tab it names, need no page.
    !['open', 'switch to'].includes(a.word) &&
    !(a.word === 'in' && (a.kind === 'browser' || (inTab(a) && ctx.session))) &&
    !(a.word === 'wait for' && (a.ms ?? a.msOf) !== undefined && !a.target) &&
    !waitsForValue(a) &&
    !(a.word === 'wait for' && a.stepState) &&
    !(isCheck(a) && a.expect === 'compare') &&
    !(a.word === 'close' && (a.kind === 'app' || closesNamed(a, ctx)))
  )
    throw noBrowser(ctx);
  const { mode } = ctx;
  const page = ctx.page;
  const timeout = timeOf(ctx);
  const _human = mode === 'human';
  switch (a.word) {
    case 'log in': {
      // Logging in is ordinary steps: the app's login sentences, which read who acts
      // ({{$USER.credentials.user}}) and the app's own values ({{app.url}}).
      const name = writtenText(a, a.value);
      // An app folder's own "log in" flow: its steps, with those of the app's values it takes.
      const own = a.place ? appFlow(name, 'log in') : undefined;
      if (own) {
        const v = appValues(name);
        if (typeof v.url === 'string' && page) await page.goto(String(resolve(v.url)));
        await own(matching(own.inputs, v).given);
        await noteAppVersion(name, v, page, ctx.ti);
        return;
      }
      const app = a.place ? await placeOf('app', name) : { url: name, def: {} as Record<string, unknown> };
      await page.goto(app.url);
      const login = (app.def.login ?? {}) as { steps?: string[]; check?: string };
      if (!login.steps?.length)
        throw new PbError('E_INPUT', `the "${name}" App has no login steps`, {
          possibleCause: `this may be because apps/${name} has no login: { steps: [...] }`,
        });
      data.scope.set('app', { ...app.def, url: app.url });
      // What the line looked in is of the page it left.
      moveTo(ctx, page);
      for (const line of login.steps) await runInline(line, ctx);
      if (login.check && !(await lineHolds(await readLine(login.check), ctx, 5000)))
        throw new PbError('E_STATE', `logged in to "${name}", but the check "${login.check}" is still false`);
      await noteAppVersion(name, { ...app.def, url: app.url }, page, ctx.ti);
      return;
    }
    case 'open':
      if (a.kind === 'browser') {
        const props = (a.props ?? []).map(
          ([k, v]) => [writtenText(a, k), writtenText(a, v)] as [string, string],
        );
        leaveApp(ctx);
        await openBrowser(ctx.ti, {
          name: a.value !== undefined ? writtenText(a, a.value) : undefined,
          step: data.scope.name,
          ...(props.length
            ? { options: openOptions(props) as Record<string, unknown>, props: Object.fromEntries(props) }
            : {}),
        });
        focusCtx(ctx);
        return;
      }
      if (a.kind === 'tab') {
        const { session } = ctx;
        if (!session) throw noBrowser(ctx);
        const tab = await session.context.newPage();
        leaveApp(ctx);
        // An app in focus is over it no more.
        if (appInFocus(ctx)) await goToBrowser(ctx, { key: session.key });
        return goToTab(ctx, tab);
      }
      {
        const name = writtenText(a, a.value);
        const d = await desktopDef(name);
        leaveApp(ctx);
        await openApp(ctx.ti, {
          name,
          program: d.program,
          window: d.window,
          ...appOpts(),
        });
        return;
      }
    case 'in': {
      if (a.kind === 'browser') return goToBrowser(ctx, browserPick(a, ctx));
      if (a.contexts) {
        await applyContexts(a.contexts, ctx);
        return;
      }
      if (inTab(a)) return goToTab(ctx, await tabOf(a, ctx));
      await applyContexts({ by: 'and', items: [a] }, ctx);
      return;
    }
    case 'switch to':
      if (a.kind === 'app') {
        const app = await findApp(ctx.ti, a.app ?? { name: writtenText(a, a.value) }, {
          ...appOpts(),
          window: a.value !== undefined ? (await desktopDef(writtenText(a, a.value))).window : undefined,
        });
        switchApp(ctx.ti, app);
        leaveApp(ctx);
        return;
      }
      if (a.kind === 'browser') {
        leaveApp(ctx);
        await goToBrowser(ctx, browserPick(a, ctx));
        return;
      }
      return goToTab(ctx, await tabOf(a, ctx));
    case 'close':
    case 'dismiss': {
      if (a.kind === 'browser') {
        const s = saysWhich(a) ? await findBrowser(ctx.ti, browserPick(a, ctx)) : undefined;
        await closing(ctx.ti, () => closeBrowser(ctx.ti, s));
        ctx.session = undefined;
        focusCtx(ctx);
        return;
      }
      const s = ctx.session;
      if (a.kind === 'app') {
        const app =
          a.value !== undefined
            ? await findApp(ctx.ti, { name: writtenText(a, a.value) }, appOpts())
            : undefined;
        await closeApp(ctx.ti, app ?? ctx.app);
        leaveApp(ctx);
        return;
      }
      const shut = saysWhich(a) ? await tabOf(a, ctx) : ctx.page;
      await closing(ctx.ti, () => shut.close());
      if (s) {
        const tab = tabIn(focusHere(ctx.ti), s);
        if (ctx.page !== tab) moveTo(ctx, tab!);
        await tab?.bringToFront().catch(() => {});
      }
      return;
    }
    case 'wait for':
      if (a.stepState)
        return waitForState(writtenText(a, a.value), a.stepState, a.timeout ?? timeout ?? 30_000);
      if (waitsForValue(a)) return waitForValue(a, timeout ?? 30_000);
      {
        const ms = lengthSaid(a);
        if (ms !== undefined) return new Promise((r) => setTimeout(r, ms));
      }
      await refuseUnsaved(a);
      return waitForThings(a, listsOn(ctx), timeout ?? 30_000);
    case 'take a screenshot': {
      // Always taken, whatever the hooks say: it was asked for.
      if (a.target) {
        const caption = a.value !== undefined ? writtenText(a, a.value) : targetLabel(a.target);
        await attachPartScreenshot(
          page,
          `screenshot: ${caption}`,
          await findOne(a.target, ctx),
          a.around ?? 0,
        );
        return caption;
      }
      const caption = a.value !== undefined ? writtenText(a, a.value) : 'screenshot';
      await attachScreenshot(page, `screenshot: ${caption}`);
      return caption;
    }
  }
  throw new PbError('E_INPUT', `"${a.word}" has no way to run here`);
}

/** The same for what needs a page: where none is open, or nothing says which one it is, that is said. */
function openSurface(ctx: RunCtx): Surface<Locator> {
  if (!ctx.page) throw noBrowser(ctx);
  return surfaceOf(ctx);
}

/** The page's surface for a phrase: its finding by locator, its input and its controls. */
function surfaceOf(ctx: RunCtx): Surface<Locator> {
  return pageSurface(ctx.page, {
    each: (a, thing, visit) => eachOnPage(a, thing, visit, ctx),
    async count(thing) {
      if ('it' in thing) return (await itThereNow(ctx)).there.length;
      const { find, t: own } = await finderFor(ctx, thing);
      return find.count(finding(own), own);
    },
    async elsewhere(thing) {
      const { find, t } = await finderFor(ctx, thing);
      return find.elsewhere(t);
    },
    async now(thing, m) {
      const locs = await findNow(thing, ctx, m);
      if (locs[0] && !('it' in thing)) ctx.prev = locs[0];
      return locs;
    },
    async them([first, ...rest]) {
      setThem(
        ctx,
        first && (await ready(first, ctx.mode === 'full')),
        rest.length ? () => Promise.all(rest.map((l) => ready(l, ctx.mode === 'full'))) : undefined,
      );
    },
    async gone() {
      const all = await itNow(ctx);
      return all.length - pinned(all).length;
    },
    mayBe: () => itMayBe(ctx),
    kept: (l, words, type) => keptLocator(l, words, keepPlace(ctx.at), type),
    inside: (l, q) =>
      holdInside(l, ({ snap, node }) => {
        const scope = parseQuery(`ref=${node.ref}`);
        const hit = query(snap, { op: 'within', scope, inner: parseQuery(q) }, { mode: 'full' })[0];
        return hit && snap.node(hit.ref);
      }),
    async isA(l, types) {
      const at = await nodeIn(ctx)(l);
      if (!at) return undefined;
      return types.find((type) => isOfType(at.snap, at.node, type));
    },
    dialog: () => ownDialog(ctx.ti, ctx.session),
    gives() {
      if (ctx.unseen) ctx.unseen.acted = true;
    },
    root: () => ctx.root,
    mode: ctx.mode,
    // What a phrase that looks once found takes the time its input needs.
    timeout: ctx.once ? currentSettings().waitTime : timeOf(ctx),
    once: ctx.once,
  });
}

/** What only a test reaches, for what a key names. */
function testOf(ctx: RunCtx): TestSide {
  return testKit(ctx).test!;
}

/** What a word's doer is given on a page. */
function kitOf(ctx: RunCtx): DoKit {
  return {
    ...testKit(ctx),
    get surface() {
      return openSurface(ctx);
    },
    mode: ctx.mode,
    timeout: waitOf(ctx),
    lines: (lines, it) => linesOn(lines, it, ctx),
    handed: (from) => runAction(from, ctx),
  };
}

/** Where a line's saves go by its words: its own scope, and the group around it. */
const placesOf = (ctx: RunCtx): SavePlaces => ({ line: ctx.line ?? ctx.caller, group: ctx.caller });

/** How a test's phrases read, keep and say values, on its page and in an app (`tab`), and what only a test reaches. */
function testKit(ctx: RunCtx, tab?: string): TestKit {
  return {
    failSoftly(a, err) {
      if (a.ifItFails !== 'soft') return false;
      softFail(err);
      return true;
    },
    holds: (a) => conditionHolds(a, ctx),
    ...slotKit(placesOf(ctx)),
    path: (p) => localPath(p),
    it: () => currentIt(),
    gave: () => gaveHere(ctx),
    say: (level, msg) => recordEvent({ type: 'log', level: level as 'info', msg }),
    test: {
      parent: () => parentMap(ctx.caller),
      named(name) {
        const sentence = namedSentences.get(name);
        if (sentence === undefined) return undefined;
        return () => pb(sentence, besideLine(ctx));
      },
      namedKeys: () => [...namedSentences.keys()],
      title: () => info()?.title,
      page: () => ctx.page,
      picture: (name, png, was) => attachPicture(name, png, was, { tab }),
      async place(kind, name) {
        const p = await placeOf(kind, name);
        return {
          url: p.url,
          arrived: async () => {
            if (kind === 'app') await noteAppVersion(name, { ...p.def, url: p.url }, ctx.page, ctx.ti);
          },
        };
      },
      newFile: (name, body) => newFile(name, resolve(body ?? ''), info()),
    },
  };
}

/**
 * Visit the element a phrase's thing names, or each one of a set: found in the frame, revealed as a
 * person would, and checked as a person would before input (shown, not inert), each held for input.
 */
async function eachOnPage(
  a: StepAction,
  thing: Target,
  visit: (l: Locator) => Promise<unknown>,
  ctx: RunCtx,
): Promise<void> {
  const acts = operates(a.word);
  const label = 'it' in thing ? 'it' : targetLabel(thing);
  /** As a person would before input: a node a person cannot work is refused at once. */
  const asAPerson = async (loc: Locator, n?: SNode, found?: Snapshot) => {
    if (n && acts && ctx.mode === 'human' && n.states.includes('inert'))
      throw new PbError(
        'E_STATE',
        `${label} is visible but not interactive (inert): a person cannot ${a.word} it`,
        {
          possibleCause:
            'this may be because the page has not made it active yet; an open dialog often makes the rest inert until it closes',
        },
      );
    // Full mode may act on what a person cannot see, never silently.
    // One that fell back says so once, for all it does.
    if (n && acts && ctx.mode === 'full' && !ctx.falls && n.level !== 'visible')
      recordEvent({
        type: 'log',
        level: 'warn',
        msg: `full mode: ${a.word} on ${label}, which a person cannot see`,
      });
    // Inside a screen block, the element is checked against (or recorded for) the screen's picture.
    if (n && found && inScreen()) await screenElement(label, { snap: found, node: n });
    ctx.prev = loc;
    ctx.acted = loc;
    if (n && ctx.kept) ctx.kept.acted ??= n.ref;
    if (n && found) await nameBefore(a, ctx, { loc, snap: found, node: n });
    await visit(loc);
    if (a.turn) a.turn.did = true;
  };
  const still = staysStill(a);
  const inView = async (loc: Locator): Promise<void> => {
    const now = isHeld(loc) ? await nodeNow(loc) : undefined;
    if (now) refuseOutOfView(a, [now.node], { last: now.snap });
  };
  // `it`: the element the step before acted on, held by its identity.
  if ('it' in thing) {
    const { prev } = ctx;
    const all = await itNow(ctx);
    if (all.length > 1) {
      if (still) for (const x of all) if (!(x instanceof HeldNode)) await inView(x);
      const on: Locator[] = [];
      const looks = looksAtThem(ctx);
      const stands = async (x: OfIt): Promise<Stands<{ loc: Locator; node?: SNode }>> => {
        if (!(x instanceof HeldNode) && !isHeld(x)) return { at: { loc: x }, key: String(x) };
        const at = await looks.now(x);
        if (typeof at === 'string') return at;
        const loc = x instanceof HeldNode ? (await holdSame(ctx.page, at, Date.now() + waitOf(ctx))).loc : x;
        return { at: { loc, node: at.node }, key: at.node.ref, covered: coveredFor(a, ctx, at) };
      };
      await eachOfThem(a, all, { ...looks, stands }, async ({ loc, node }) => {
        await asAPerson(loc, node);
        on.push(loc);
      });
      // After it, `it` is what it was on: the same again, but for those left out.
      ctx.prev = prev;
      const [first, ...rest] = on;
      if (on.length < all.length) setThem(ctx, first, rest.length ? () => Promise.resolve(rest) : undefined);
      return;
    }
    const now = isHeld(prev!) ? await itThere(prev!, a, ctx) : undefined;
    if (still) await inView(prev!);
    await asAPerson(prev!, now ?? (await nodeNow(prev!))?.node);
    ctx.prev = prev;
    return;
  }
  const d = thing as Description;
  if (!('it' in thing) && d.quantity === 'no')
    throw new PbError('E_INPUT', `"no ${d.category ?? 'elements'}" goes with a check, not with ${a.word}`, {
      possibleCause:
        'this may be because "no" is for checks (ensure no Buttons are visible); an action needs something to act on',
    });
  const { find, host, t: own } = await finderFor(ctx, thing, undefined, still ? withoutScroll : undefined);
  if (still) refuseOutOfView(a, await find.now(a, own), host);
  const them = together(itOn(ctx));
  let found = false;
  try {
    await notFoundSaid(a, ctx, () =>
      find.each(a, own, async (n) => {
        found = true;
        const at = await holdOn(ctx, host, n, find.named);
        await asAPerson(at.loc, at.node, at.snap);
        them.turn();
      }),
    );
    them.end();
  } catch (e) {
    // every / all with nothing to act on is an error, as with "repeat for every" (the same word
    // means the same thing).
    if ((e as PbError).code === 'E_NOT_FOUND' && !('it' in thing) && d.every && !found)
      throw new PbError('E_NOT_FOUND', `${label}: there is nothing to ${a.word}`, {
        possibleCause:
          (await find.elsewhere(own).catch(() => undefined)) ??
          `this may be because a plural needs at least one (any ${categoryWord(d.category ?? '')?.singular ?? 'element'} acts on one if there is one, and on none without failing)`,
      });
    throw e;
  }
}

/**
 * The tab a phrase names: by its title or address, by its place in the order the tabs opened, or by
 * both (`the 2nd "Orders" Tab`). Looked for until the phrase's time is up, since a page a click asks
 * for opens a moment later.
 */
async function tabOf(a: StepAction, ctx: RunCtx): Promise<Page> {
  const s = ctx.session;
  if (!s) throw new PbError('E_STATE', "switching tabs needs PlayBlocks' test (or usePage)");
  const title = a.value !== undefined ? writtenText(a, a.value) : undefined;
  // `the Tab`, with nothing that says which, is the one in front.
  if (title === undefined && a.index === undefined && !a.tab) return currentTab(ctx.ti, s);
  const none = (what: string) =>
    new PbError('E_NOT_FOUND', what, {
      possibleCause: `this may be because it has not opened, or has another title (${s.pages.length} open)${
        a.word === 'in' && title
          ? `; what stands on a tab the page draws is of it (of the "${title}" Tab)`
          : ''
      }`,
    });
  const pick = async (): Promise<Page> => {
    const current = tabIn(focusHere(ctx.ti), s);
    const want = title?.toLowerCase();
    const named: Page[] = [];
    for (const p of s.pages)
      if (
        want === undefined ||
        (await p.title().catch(() => '')).toLowerCase().includes(want) ||
        p.url().toLowerCase().includes(want)
      )
        named.push(p);
    if (title !== undefined && !named.length) throw none(`no tab titled "${title}" or at an address with it`);
    if (a.index !== undefined) {
      const t = named.at(a.index > 0 ? a.index - 1 : a.index);
      if (!t) throw none(`there is no tab ${a.index}`);
      return t;
    }
    if (a.tab === 'new') {
      const t = named.findLast((p) => p !== current);
      if (!t) throw none('no tab has opened');
      return t;
    }
    return a.tab ? fromHere(s.pages, current, a.tab, 'Tab', named) : named[0];
  };
  const end = Date.now() + waitOf(ctx);
  for (;;) {
    try {
      const t = await pick();
      if (a.tab === 'new' || a.tab === 'other') await t.waitForLoadState();
      return t;
    } catch (e) {
      if ((e as PbError).code !== 'E_NOT_FOUND' || Date.now() >= end) throw e;
    }
    await sleep(100);
  }
}

/** Go to a tab: the steps after are in it. */
async function goToTab(ctx: RunCtx, tab: Page): Promise<void> {
  await showTab(ctx.ti, ctx.session!, tab);
  moveTo(ctx, tab);
}

/**
 * The page's side of a line that is asked: a check in it that fails is the answer, whatever its mode
 * word, and nothing the test notes.
 */
const askingSide = (timeout: number): LoopSide<RunCtx> => ({
  ...PAGE_SIDE,
  phrase: (a, ctx) =>
    isCheck(a)
      ? waiting(a, ctx, () => runAction({ ...a, word: word('ensure'), asked: true }, ctx), timeout)
      : PAGE_SIDE.phrase(a, ctx),
  guard: async (how, fn) => (how === 'soft' ? { ok: true, value: await fn() } : PAGE_SIDE.guard(how, fn)),
  soft(err) {
    throw err;
  },
  branched: undefined,
});

/**
 * Whether a line holds, asked without failing: what `pb.test` answers, and the check of a login and of a
 * reused step. It runs from its openers to its end as any line does; each check waits up to the time
 * given, and the first that fails makes the answer no, but for one that is tried.
 */
async function lineHolds(
  { actions, ifItFails }: Pick<Plan, 'actions' | 'ifItFails'>,
  ctx: RunCtx,
  timeout: number,
): Promise<boolean> {
  // In a scope of its own, as a step is: it leaves nothing behind, nor the user it names acting.
  const asked = data.scope.child('step', 'a line asked');
  holdSettings()(asked);
  const there = { ...PAGE_SIDE.enter(ctx), asked, says: {} };
  try {
    await runInScope(asked, () => throwing(() => runPlan(actions, askingSide(timeout), there)));
    return true;
  } catch (e) {
    // A name that nothing was saved as, or that is over, is no answer: it holds whatever the page shows.
    if (!passable(e) || (e as PbError).code === 'E_TEMPLATE') throw e;
    // Nothing in a line under `try` makes it fail, whether the word stands in front of all of it or not.
    return ifItFails === 'ignore';
  } finally {
    PAGE_SIDE.leave(ctx, there);
  }
}

/** Does a line only check, with nothing in it that acts? */
function onlyChecks(actions: StepAction[]): boolean {
  const all = allActions(actions);
  const acts = (a: StepAction): boolean => !!a.works || !!a.chain?.items.some((x) => x.works);
  return all.some(isCheck) && all.every((a) => isCheck(a) || (leads(a) && !acts(a)));
}

void registerEngine();

// The frame finds names in attributes by the lists in force, the profile tree's and the setting
// `names`, and with those of the built-in profiles its page switches on, or a pin does.
useNameLists(() => {
  const pattern = treeValue('prefixPattern');
  const shipped = { prefixes: treeList('prefixes'), attrs: treeList('nameAttributes') };
  let n: Settings['names'] | undefined;
  let pins: Settings['builtInProfiles'] | undefined;
  try {
    ({ names: n, builtInProfiles: pins } = currentSettings());
  } catch {
    // Outside a run: the shipped lists alone.
  }
  return {
    clean: {
      prefixes: [...new Set([...shipped.prefixes, ...(n?.prefixes ?? [])])],
      noise: n?.noise ?? NAME_NOISE,
      ...(pattern ? { pattern } : {}),
    },
    attrs: shipped.attrs,
    pictures: n?.iconPictures ?? true,
    pins,
  };
});

async function newCtx(
  opts: { mode?: StepMode; timeout?: number },
  ti: TestInfo | undefined,
  first?: StepAction,
): Promise<RunCtx> {
  const projectMode = (ti?.project.use as { playblocksMode?: StepMode } | undefined)?.playblocksMode;
  const mode = opts.mode ?? projectMode ?? 'human';
  // Steps act in the browser in focus: the test's own page, or one a step opened. A sentence may
  // open its first browser itself.
  const page = currentPage() as Page;
  const ctx: RunCtx = {
    page,
    mode,
    timeout: opts.timeout,
    caller: data.scope,
    ti,
    at: {},
    been: new Set(),
    says: {},
  };
  focusCtx(ctx);
  useInside(ctx);
  ctx.started = { focus: focusHere(ti), inside: insideOf.getStore() };
  await watchPage(ti, ctx.page);
  void first; // a step with no browser either opens one (navigate, log in) or says so when it runs
  return ctx;
}

/** Run a sentence on a page without a test step (used by tools such as the Workbench). */
export async function runSentence(
  page: Page,
  sentence: string,
  opts: { mode?: StepMode; timeout?: number } = {},
): Promise<unknown> {
  ensureProfile(currentSettings().profile);
  // The failure-mode slot: verify in front of an action is soft, try is
  // ignore; a try gives back whether the step worked.
  const slot = failureSlot(sentence);
  const plan = await settling(() => readStep(slot?.rest ?? sentence)); // one that cannot be read is refused, never tried and ignored
  // A mode word that only shows once the line is filled counts as one that is written.
  const mode = slot ?? (plan.ifItFails ? failureSlot(plan.sentence) : undefined);
  if (mode) {
    const r = await guarded(mode.ifItFails, () => runSentence(page, mode.rest, opts));
    return mode.ifItFails === 'ignore' ? r.ok : r.value;
  }
  maskLine(sentence, plan);
  registerTestSession(undefined, page);
  const at = pagePlace(undefined, page);
  const ctx: RunCtx = {
    page,
    mode: opts.mode ?? 'human',
    timeout: opts.timeout,
    caller: data.scope,
    at: {},
    been: new Set(),
    says: {},
  };
  Object.assign(ctx, {
    session: browserOf(at),
    focus: at,
    started: { focus: at, inside: insideOf.getStore() },
  });
  return ownStrand(undefined, () => runActions(plan.actions, ctx), { at });
}

/** A line after a hard failure (`walk`) does not run: the log lists it, without the secrets it writes. */
function passOver(sentence: string, name?: string): undefined {
  try {
    maskLine(sentence, parseSentence(sentence));
  } catch {
    maskUnread(sentence);
  }
  recordEvent({ type: 'skipped', sentence });
  if (name) tellRun(name, { $status: 'skipped' });
}

/** No step begins in a page that is closed. */
function refuseClosed(page: Page | undefined): void {
  if (!page?.isClosed?.()) return;
  const e = givenClosed();
  noteFailedPage(info(), e, undefined);
  throw e;
}

/** Steps that go on by themselves from where the steps around them are, or in the page they are given. */
function stepsOn<T>(page: Page | undefined, fn: () => Promise<T>): Promise<T> {
  const ti = info();
  // They are of the test they are called in, from here on: nothing around them says so where nobody waits.
  const run = ti ? () => runInScope(data.scope, fn) : fn;
  if (!page) return ownStrand(ti, run);
  // An app that a colon above it scoped is not where a line given a page looks.
  const place = insideOf.getStore();
  const go = place && 'app' in place ? () => insideOf.run(undefined, run) : run;
  return ownStrand(ti, go, { at: pagePlace(ti, page) });
}

/**
 * Run a reusable step sentence, e.g. await pb('click the "Save" Button').
 * Runs as one test.step titled with the sentence; returns the last action's result.
 * Steps nested under it, pb(sentence, opts, async () => {... }), run after the sentence, inside its step
 * and scope; its result is "it" and {{$RETURN}}.
 */
export async function pb(
  sentence: string,
  optsOrThen: PbOptions | ((result: unknown) => unknown | Promise<unknown>) = {},
  maybeThen?: (result: unknown) => unknown | Promise<unknown>,
): Promise<unknown> {
  const opts = typeof optsOrThen === 'function' ? {} : optsOrThen;
  const then = typeof optsOrThen === 'function' ? optsOrThen : maybeThen;
  return stepsOn(opts.page, () => lineStep(sentence, opts, then));
}

/**
 * How a line is read, before it has a scope of its own: as its settings stood when it began, and with the words
 * of the profile in force there, whose types are names the grammar knows, or of the one it is given for itself.
 */
function readerOf(
  sentence: string,
  { profile }: PbOptions,
  hold: (scope: Scope) => void,
): <T>(read: () => T) => T {
  const place = data.scope.child('step', sentence);
  hold(place);
  const inForce = () => ensureProfile(currentSettings().profile);
  if (profile !== undefined)
    return (read) =>
      runInScope(place, () =>
        readWithProfile(profile, () => {
          inForce();
          return read();
        }),
      );
  runInScope(place, inForce);
  return (read) =>
    runInScope(place, () => {
      // A line beside this one may have put its own there meanwhile.
      profileHere();
      return read();
    });
}

/** Why a line with no steps under it, which runs nothing itself, takes no profile of its own; undefined for one that runs something. */
export function holdsNoSettings(actions: StepAction[], line: string): PbError | undefined {
  const [a, more] = actions;
  const [what, meant] = a?.define
    ? ['given', 'the step that uses the name, which looks for the thing: give them to that step']
    : a?.whenever
      ? ['whenever', 'the steps it watches: nest those under it']
      : [];
  if (!what || more) return undefined;
  return new PbError('E_INPUT', `a ${what} line with no steps under it holds no settings: ${line}`, {
    possibleCause: `this may be because they are meant for ${meant}, or set them on the block around it`,
  });
}

/** A line that is refused is a step that failed, in the report and the record as any other. */
function refusedLine(sentence: string, e: unknown): Promise<never> {
  maskUnread(sentence);
  return step(maskText(sentence), () => {
    throw e;
  });
}

async function lineStep(
  sentence: string,
  opts: PbOptions,
  then?: (result: unknown) => unknown | Promise<unknown>,
  /** What it held as it began, where it is the rest of a line. */
  held?: Held,
): Promise<unknown> {
  refuseLeftOver('the step');
  if (opts.skip) {
    takeFused(); // a disabled step's given lines go with it
    // Disabled: kept in the code, skipped, and reported as skipped.
    recordEvent({ type: 'skipped', sentence, disabled: true });
    if (opts.name) tellRun(opts.name, { $status: 'skipped' });
    return undefined;
  }
  // A named profile switched on around here runs its body first (its standalone whenever lines).
  const hold = held ?? holdSettings();
  await hold.bodies();
  const reading = readerOf(sentence, opts, hold);
  try {
    await reading(() => codeReady(sentence));
  } catch (e) {
    // The profile it is given is none, or does not load.
    return refusedLine(sentence, e);
  }
  // Apps as folders: an app the sentence names is loaded, its values worked out.
  for (const n of appsNamedIn(sentence)) await prepareApp(n, info());
  // A named selector may be a small flow anywhere in the project: load them when one is named.
  if (
    /(^|[\s"'(])@[\w.-]+/.test(sentence) &&
    !Object.keys(namedSelectors()).some((k) => sentence.includes(`@${k}`))
  )
    await loadFlows();
  // The failure-mode slot: verify or try in front of a step is its "if it
  // fails" written as one word (verify: soft, try: ignore).
  const slot = reading(() => failureSlot(sentence));
  if (slot) return lineStep(slot.rest, { ...opts, ifItFails: slot.ifItFails }, then, hold);
  // `softly …` and `try to …` are dropped: `verify` / `try` in front (failureSlot).
  const how = opts.ifItFails ?? 'stop';
  if (how !== 'stop') {
    // Soft: keep going but mark it failed. Ignore: a try, giving back true or false.
    if (skipping()) return passOver(sentence, opts.name);
    // The line itself is the same run, and tells of it first.
    const runs = (await mapsOfStep(opts, sentence).catch(() => [])).map((map) => beginRun(map));
    const r = await guarded(how, () =>
      runAs(runs, () => lineStep(sentence, { ...opts, ifItFails: 'stop' }, then, hold)),
    );
    for (const run of runs)
      run.tell(
        {
          $status: r.status,
          $passed: r.status === 'passed',
          ...(how === 'ignore' ? { $RETURN: r.ok } : {}),
          // What the step told of itself has the fuller error (with its kind); keep it.
          ...(r.error
            ? { $error: { ...r.error, ...((run.map.read('$error') as object) ?? {}), soft: how === 'soft' } }
            : {}),
        },
        true,
      );
    if (how === 'ignore') {
      setIt(r.ok);
      return r.ok;
    }
    return r.value;
  }
  // After a hard failure inside walk(), the following steps are skipped, and listed as skipped.
  if (skipping()) {
    takeFused();
    return passOver(sentence, opts.name);
  }
  // A dynamic step resolves its templates first and only then reads the sentence, so templates
  // may supply verbs or whole phrases. Every other step is read first, and its
  // templates only ever fill values.
  if (/\$[A-Z]/.test(sentence)) await refreshReserved(sentence, currentSettings().liveCache);
  let plan: Plan;
  try {
    // A word or a number of the line may be one that code works out ({{$USER.num}} times).
    const written = opts.dynamic ? await settling(() => reading(() => filledWhole(sentence))) : undefined;
    if (written !== undefined) await reading(() => codeReady(written));
    plan = await settling(() => reading(() => readStep(sentence, written)));
    // A line that a reference fills says its words only once it is read.
    if (plan.sentence !== (written ?? sentence)) await reading(() => codeReady(plan.sentence));
  } catch (e) {
    return refusedLine(sentence, e);
  }
  // Known before the line runs: Playwright's own reports, and the watch, show it without its secrets.
  reading(() => maskLine(sentence, plan));
  const told = maskText(sentence);
  const runs = allActions(plan.actions).filter((a) => carriesTag('verb', a.word, 'keyed'));
  if (opts.name && runs.length) {
    const { name } = opts;
    return step(told, () => {
      throw new PbError('E_INPUT', `a line that runs something takes its key in its words, not as { name }`, {
        possibleCause: `this may be because what it runs keeps what it saves under the key the line gives: … as "${name}"`,
      });
    });
  }
  const lost = opts.profile === undefined || then ? undefined : holdsNoSettings(plan.actions, sentence);
  if (lost) return refusedLine(sentence, lost);
  // A given line runs nothing, and the next ordinary step takes the waiting ones; with steps nested under
  // it, it is a step like any other, which gives them its name.
  if (!then && plan.actions.length === 1 && plan.actions[0].define)
    return addFused(plan.actions[0], sentence);
  // A whenever line runs nothing by itself either: it puts its trigger where it is watched.
  if (plan.actions.length === 1 && plan.actions[0].whenever)
    return addWhenever(plan.actions[0].whenever, sentence, opts, then);
  // Anything else between whenever lines ends their stack: those above stay on their own.
  pendingWhenever.delete(data.scope);
  {
    const fused = takeFused();
    if (fused) opts = { ...opts, defines: { ...fused, ...(opts.defines ?? {}) } };
  }
  // A failure-mode word that only shows once the templates are filled (a raw phrase: the dynamic
  // step above, or bare templates filled by readStep) counts here.
  if (plan.ifItFails) {
    const late = reading(() => failureSlot(plan.sentence));
    if (late) return lineStep(late.rest, { ...opts, dynamic: false, ifItFails: late.ifItFails }, then, hold);
  }
  const ti = info();
  const ctx = await newCtx(opts, ti, allActions(plan.actions)[0]);
  ctx.sentence = sentence;
  // A Workbench run may play only part of the test (from the playhead, or the selection): a step
  // outside it is skipped and logged; after the selection's last step the test ends.
  const verdict = scopeVerdict(sentence);
  if (verdict === 'skip') {
    recordEvent({ type: 'deep', kind: 'skipped', msg: `not in the selection: ${sentence}` });
    return undefined;
  }
  // After the selection's last step the rest of the test's steps do nothing, so a selection that
  // ran reports passed (ending the test by skipping it reported "skipped" for a good run).
  if (verdict === 'end') {
    recordEvent({ type: 'deep', kind: 'skipped', msg: `after the selection: ${sentence}` });
    return undefined;
  }
  // A step before the playhead runs first, quickly: not on the trail, never paused.
  const lead = verdict === 'lead';
  if (!lead) {
    noteStep(sentence, ti);
    // A Workbench run may stop here first (a breakpoint, stepping, or a pause or stop asked from outside).
    const asked = takeRequest();
    if (asked === 'stop')
      throw new PbError('E_STATE', `stopped from the Workbench before: ${sentence}`, {
        possibleCause: 'this may be because the person or the agent pressed Stop',
      });
    const defines = await maybePause(sentence, ti, whereNow(ctx).page, asked === 'pause', opts.defines);
    if (defines !== opts.defines) opts = { ...opts, defines };
  }
  if (opts.reuse === 'run') {
    const name = opts.name ?? runs[0]?.as;
    if (!name)
      throw new PbError('E_INPUT', 'reuse needs a named step', {
        possibleCause:
          'this may be because the step has no name, and only a named step can be reused (pb(sentence, { name: \'logIn\', reuse: \'run\' }), or run "Log in" as "logIn")',
      });
    return reuseStep(name, { sentence, plan, opts, ctx, hold, lead, then });
  }
  return runRead({ sentence, plan, opts, ctx, hold, lead, then });
}

/** A line that has been read, with all that it is given: what is left is to run it. */
interface ReadLine {
  sentence: string;
  plan: Plan;
  opts: PbOptions;
  ctx: RunCtx;
  hold: Held;
  /** It is before the playhead of a Workbench run, and runs quickly. */
  lead: boolean;
  /** The steps nested under it. */
  then?: (result: unknown) => unknown | Promise<unknown>;
}

async function runRead({ sentence, plan, opts, ctx, hold, lead, then }: ReadLine): Promise<unknown> {
  const { ti } = ctx;
  const told = maskText(sentence);
  // What is told of a named step is live: running now, and how many times it has run.
  const own = await mapsOfStep(opts, told).catch((e) =>
    // A name something else has: the line is a step that failed, in the report and the record as any other.
    step(told, () => {
      throw e;
    }),
  );
  const ran = own.map((map) => beginRun(map));
  /** Tell of the step in the maps it has, where what it saved is read by its name and its ID ({{createOrder.id}}). */
  const record = (facts: Record<string, unknown>): void => {
    for (const run of ran) run.tell(facts, true);
  };
  // The steps nested under it are a group of their own, each time they run: with a name, its map is theirs.
  const [mine] = opts.name ? own : [];
  const under =
    then &&
    ((r: unknown, gave: Gave = {}) =>
      runInScope(data.scope.child('step', told, mine), () => {
        giveUnder(data.scope, gave);
        return then(r);
      }));
  const parent = namedStack.getStore();
  const me = { name: opts.name ?? opts.id, children: [] as string[] };
  const softs: Failure[] = [];
  const hards: Failure[] = [];
  let result: unknown;
  let myScope: Scope | undefined;
  const inStep = <T>(fn: () => Promise<T>) =>
    namedStack.run(me.name ? me : parent, () => hearSofts(softs, fn, hards));
  try {
    result = await inStep(() =>
      step(
        told,
        () =>
          gather({ own }, async () => {
            refuseClosed(opts.page);
            // What a line beside it sets meanwhile, who acts there too, is not this one's.
            hold(data.scope);
            // "Since the last block" starts at the step before this one (past checks).
            noteBlockStart(ti);
            await recordChanges(ctx.page);
            await canvasTextHere(ctx.page);
            myScope = data.scope;
            ctx.line = myScope;
            ctx.own = !!opts.profile;
            if (opts.profile) await startProfile(data.scope, opts.profile);
            // Watchdog triggers on this step's time (running alongside).
            {
              const { triggers, definedAt } = triggersInForce();
              const dogs = triggersHere(triggers, definedAt).filter((x) => x.item.on === 'step time');
              if (dogs.length) watchTriggers(data.scope, dogs, ti);
            }
            await watchDensity(ti);
            // A block or step may raise the failure recording for itself, and the audit
            // follows the block the step is in.
            await recordPage(ti, ctx.page).catch(() => undefined);
            await syncAudit(ti, ctx.page);
            if (opts.table) useTable(opts.table, data.scope);
            for (const [k, v] of Object.entries(opts.with ?? {})) data.scope.set(k, v);
            recordEvent({
              type: 'plan',
              sentence,
              // What the plan does; the line it was read from is the sentence above.
              plan: JSON.parse(JSON.stringify(plan.actions, (k, v) => (k === 'reading' ? undefined : v))),
              user: userActing(),
              ...(opts.name ? { name: opts.name } : {}),
              ...(opts.tags?.length ? { tags: opts.tags } : {}),
              ...(opts.kind ? { kind: opts.kind } : {}),
            });
            // Hooks before and after the step.
            const stepInfo: HookInfo = {
              moment: 'beforeStep',
              kind: 'step',
              sentence,
              ...(opts.name ? { name: opts.name } : {}),
            };
            const first = allActions(plan.actions)[0] ?? { verb: 'group' };
            const stepKit = phraseKit(first, ctx, () => whereNow(ctx));
            stepKit.kinds.clear();
            await runHooks('beforeStep', stepInfo, stepKit);
            // Health checks a test, flow or step attaches: once per test, before its first step.
            if (ti) await healthForStep(ti, ctx);
            const t0 = Date.now();
            let r: unknown;
            numberPhrases(plan);
            // Steps nested under a colon run where the line ends (`runPlan`).
            const atEnd = !!under && !!plan.colon;
            if (atEnd) ctx.nested = under;
            try {
              r = await runActions(plan.actions, ctx, atEnd);
            } catch (e) {
              if (!(e instanceof EndSignal))
                await runHooks(
                  'afterStep',
                  {
                    ...stepInfo,
                    moment: 'afterStep',
                    status: 'failed',
                    passed: false,
                    failed: true,
                    error: { message: (e as Error).message, kind: errorKind(e) },
                    ms: Date.now() - t0,
                  },
                  stepKit,
                ).catch((h) =>
                  recordEvent({
                    type: 'hook',
                    moment: 'afterStep',
                    status: 'failed',
                    message: (h as Error).message,
                  }),
                );
              throw e;
            }
            await runHooks(
              'afterStep',
              {
                ...stepInfo,
                moment: 'afterStep',
                status: 'passed',
                passed: true,
                failed: false,
                ms: Date.now() - t0,
                result: lightValue(r),
              },
              stepKit,
            );
            await fireTriggers('step', first, ctx);
            // Steps nested under a line with no colon follow it.
            if (under && !atEnd) {
              if (r !== undefined) data.scope.set('$RETURN', r);
              await under(r, ctx.gave);
            }
            return r;
          }),
        {
          box: opts.box ?? true,
          kind: opts.kind,
          tags: opts.tags,
          endName: opts.name,
          ...(opts.defines ? { defines: opts.defines } : {}),
        },
      ),
    );
  } catch (e) {
    if (myScope) unwatchStep(myScope);
    // A watchdog trigger ended just this step: its cleanup runs and the test goes on.
    if (myScope && e instanceof TriggerStop && e.scope === myScope && e.item.onLimit === 'end step') {
      recordEvent({ type: 'trigger', name: e.trigger, ended: sentence });
      record({
        $status: 'failed',
        $passed: false,
        $error: { message: e.message, kind: 'timed-out', soft: false },
      });
      const { cleanup, names } = e.item;
      if (cleanup) await pb(cleanup, { ...besideLine(ctx), ...(names ? { defines: names } : {}) });
      return undefined;
    }
    // An end step aimed at a block around this one: this step did its job; the block handles it.
    if (e instanceof EndSignal) {
      record({ $status: 'passed', $passed: true });
      throw e;
    }
    // Every step keeps its record: status and error, reachable by key ({{name.$status}}), with a
    // kind code saying why.
    const kind = errorKind(e);
    if (e && typeof e === 'object' && !('kind' in e) && Object.isExtensible(e)) Object.assign(e, { kind });
    const err = {
      message: (e as Error).message,
      ...(e instanceof PbError ? { code: e.code } : {}),
      kind,
      soft: false,
    };
    record({
      $status: 'failed',
      $passed: false,
      $error: err,
      ...(parent?.name ? { $parent: parent.name } : {}),
    });
    if (me.name && parent) parent.children.push(me.name);
    // A limit's stop is what it watches to answer for, whatever goes on after a failure in it.
    if (!(e instanceof TriggerStop && e.scope) && hardFail(e as Error)) return undefined;
    throw e;
  }
  if (myScope) unwatchStep(myScope);
  // What it returned is its $RETURN: {{createOrder}} on its own gives it.
  // The pause between steps (a setting; none by default).
  const gap = lead ? 0 : currentSettings().stepPause;
  if (gap > 0) await new Promise((r) => setTimeout(r, gap));
  record({
    ...(result === undefined ? {} : { $RETURN: result }),
    // Passed: with no failure inside.
    ...endedAs(softs, hards),
    ...(parent?.name ? { $parent: parent.name } : {}),
    ...(me.children.length ? { $children: me.children } : {}),
  });
  if (me.name && parent) parent.children.push(me.name);
  // The run step can run it again by its name.
  if (opts.name) namedSentences.set(opts.name, sentence);
  return result;
}

/** Whether contexts say where the phrases look: in an element, or by what they are near or not in. */
const placed = (s: DriverState): boolean => !!(s.scope || s.with?.length || s.apart?.length);

/** The maps a step has in the root around here: by its name, and by its ID. */
const mapsOfStep = async ({ name, id }: PbOptions, title: string): Promise<ValueMap[]> =>
  [name, id && `#${id}`].flatMap((k) => (k ? [mapNamed(k, title)] : []));

/**
 * Where the steps nested under a line's colon look: where a phrase at the line's end would, in the app
 * it has led to or on the page. Nothing where they look there already (a loop's item).
 */
function colonPlace(ctx: RunCtx): Place | undefined {
  const app = appInFocus(ctx);
  if (app) return { app, state: { ...placeIn(app, ctx) } };
  if (!ctx.root && !placed(ctx.at)) return undefined;
  const { with: near, apart } = ctx.at;
  const now = insideOf.getStore();
  if (now && !('app' in now) && now.loc === ctx.root && now.state.with === near && now.state.apart === apart)
    return undefined;
  const { scope, from } = ctx.at;
  return { page: ctx.page, loc: ctx.root, state: { scope, with: near, apart, from } };
}

/** The words that run steps written elsewhere: a flow, a test, a named step, a custom step. */
const RUN_WORDS: ReadonlySet<string> = new Set([
  word('run'),
  word('run flow'),
  word('run test'),
  word('action.custom'),
]);

/**
 * Run what a phrase runs where the line has led to (`in the "Orders" App, run "Check"`, `in the 2nd Row,
 * run "Pick it"`): its steps look there, as steps under the line's colon would. A step run again has the
 * element it looks in as `it`; what the line acted on before is no `it` of theirs.
 */
async function runInPlace<T>(ctx: RunCtx, fn: () => Promise<T>): Promise<T> {
  const app = appInFocus(ctx);
  // An app that is in focus, with nothing the line says of where, is the one its steps find themselves in.
  if (app && !ctx.app && !placed(placeIn(app, ctx))) return fn();
  const place = colonPlace(ctx);
  if (!place) return fn();
  place.state.prev = place.state.scope;
  try {
    return await inPlace(place, fn);
  } finally {
    // Its steps went on to another app or browser: so has the line.
    if ('app' in place && place.left) ctx.app = undefined;
  }
}

/**
 * Why a step failed, as a fixed code: not-found, not-visible,
 * not-enabled, covered, timed-out, check-failed, or error.
 */
function errorKind(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  // The presence check: nothing is called that.
  if (e instanceof PbError && e.code === 'E_NOT_FOUND') return 'not-found';
  if (/intercepts pointer events|is covered|obscured/i.test(m)) return 'covered';
  if (/not enabled|is disabled|toBeEnabled|to be enabled/i.test(m)) return 'not-enabled';
  if (
    /not visible|toBeVisible|to be visible|element is hidden/i.test(m) &&
    !/element\(s\) not found/i.test(m)
  )
    return 'not-visible';
  if (/not found|resolved to 0 elements|element\(s\) not found|no element|E_NOT_FOUND/i.test(m))
    return 'not-found';
  // A wait that never found its element at all.
  if (/exceeded/i.test(m) && /waiting for/i.test(m) && !/resolved to|locator resolved/i.test(m))
    return 'not-found';
  if (/timeout|timed out|exceeded/i.test(m)) return 'timed-out';
  if (e instanceof PbError && e.code === 'E_ASSERT') return 'check-failed';
  if (/expect\(|toBe|toHave|toEqual/.test(m)) return 'check-failed';
  return 'error';
}

/** The named step running now, so a named step inside it knows its parent. */
const namedStack = new AsyncLocalStorage<{ name?: string; children: string[] } | undefined>();

/** What a step kept for the run left: the browser's state, its map, the names it saved in the root around it, and the user it named. */
interface KeptStep {
  user?: string;
  state?: Parameters<typeof restoreState>[1];
  left: WrittenMap;
  past: string[];
}

/**
 * A named step that opts in to running once per run (reuse is an option on any named step). The
 * first test in the run runs it and keeps what it left: the browser's cookies and storage, and the
 * values it saved. Later tests (in any worker) restore those instead of running it again, after the
 * optional check passes. Workers take turns through a lock; what is kept goes with the run, so nothing
 * carries to the next.
 */
async function reuseStep(name: string, line: ReadLine): Promise<unknown> {
  const { sentence, opts, ctx } = line;
  const file = reuseFile(name);
  return withLock(file, async () => {
    if (!existsSync(file)) return runAndKeep();
    const kept = JSON.parse(readFileSync(file, 'utf8')) as KeptStep;
    putBack(mapNamed(name, sentence), kept.left, kept.past, getTestScope());
    if (kept.user) actAs(kept.user, ctx.caller);
    const works = await step(`${maskText(sentence)} (kept from earlier in this run)`, async () => {
      const s = focusedBrowser(ctx.ti);
      if (s && kept.state) await restoreState(s, kept.state);
      const { check, profile } = opts;
      if (!check) return true;
      // Its check is read and asked as the line itself is, under the profile it is given.
      if (profile) await startProfile(data.scope, profile);
      return lineHolds(await readLine(check), ctx, 5000);
    });
    if (works) return undefined;
    // What was kept no longer works: run the step again and keep the new result.
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `what "${name}" left earlier in this run works no more (${opts.check}): it runs again`,
    });
    rmSync(file, { force: true });
    return runAndKeep();
  });
  /** It runs as any line does, and what it leaves is kept: all but one that failed. */
  async function runAndKeep(): Promise<unknown> {
    const saved: Saved[] = [];
    const own = mapNamed(name, sentence);
    const result = await gather({ saved, block: true }, () => runRead(line));
    // One that failed in a `walk`, or that a limit on its time ended, gives its answer and leaves nothing.
    if (own.read('$passed') === false && own.read('$status') !== 'soft-failed') return result;
    // Kept whoever acted before it: a test that finds the step done goes on as the user its line says, if anybody does.
    const acts = ctx.says.user ? userActing(ctx.line) : undefined;
    const user = acts === userActing(ctx.caller) ? acts : undefined;
    const s = focusedBrowser(ctx.ti);
    const state = s ? await s.context.storageState() : undefined;
    mkdirSync(join(file, '..'), { recursive: true });
    const past = saved.filter((e) => e.map === own.under!.map).map((e) => e.name);
    writeFileSync(file, JSON.stringify({ state, left: own.written(), past, user } satisfies KeptStep));
    return result;
  }
}

const namedSentences = new Map<string, string>();

/**
 * Check sentences without failing: true when they all pass, false otherwise, for example
 * if (await pb.test('the "Cookie" Button is visible')) await pb('click it').
 * Only checks, and what leads to them (`in the "Order" Form, ensure …`, a condition, a loop), are
 * allowed; the default wait is one second.
 */
pb.test = (sentence: string, opts: { page?: Page; timeout?: number } = {}): Promise<boolean> =>
  stepsOn(opts.page, () => {
    refuseClosed(opts.page);
    return lineAsked(sentence, opts.timeout);
  });

async function lineAsked(sentence: string, timeout = 1000): Promise<boolean> {
  refuseLeftOver('the check');
  await runProfileBodies(data.scope);
  ensureProfile(currentSettings().profile);
  await codeReady(sentence);
  const plan = readClaim(sentence);
  if (!onlyChecks(plan.actions))
    throw new PbError(
      'E_INPUT',
      'pb.test() takes check sentences only, for example: the "Error" Text is visible',
    );
  const ti = info();
  const ctx = await newCtx({}, ti, plan.actions[0]);
  const ok = await lineHolds(plan, ctx, timeout);
  recordEvent({ type: 'check', sentence, result: ok });
  return ok;
}

// ---------- $BROWSERS and $BROWSER: live, read with the normal syntax ----------

async function browserFacts(s: Session, focus: Session | undefined, type?: string, version?: string) {
  const tab = tabIn(focusHere(info()), s);
  const tabs = await Promise.all(
    s.pages
      .filter((p) => !p.isClosed())
      .map(async (p, index) => ({
        index: index + 1,
        title: await p.title().catch(() => ''),
        url: p.url(),
        current: p === tab,
      })),
  );
  const none = { cookies: {}, localStorage: {}, sessionStorage: {} };
  const stored = tab ? await storedFacts({ s, tab }).catch(() => none) : none;
  const size = tab?.viewportSize?.();
  return {
    ...stored,
    properties: { ...(size ? { 'Screen size': `${size.width}x${size.height}` } : {}), ...(s.props ?? {}) },
    fixed: s.fixed ?? [],
    name: s.name ?? (s.key === 'main' ? 'main' : s.key),
    session: s.key,
    owner: s.openedBy,
    type: type ?? '',
    version: version ?? '',
    current: s === focus,
    tab: tabs.find((x) => x.current) ?? tabs[0] ?? null,
    tabs,
  };
}

defineBuiltIn(
  'APPS',
  'live',
  async () => {
    const { apps, focus } = allApps(info());
    return apps.map((a) => appFacts(a, focus));
  },
  {
    of: () => focusHere(info()),
    example: "[name = 'Notepad'].title",
    about:
      'Every desktop app the test opened or found: name, title, program, owner, session, current, launched, desktop, pid. Live: read again after each phrase.',
  },
);
defineBuiltIn(
  'APP',
  'live',
  async () => {
    const { apps, focus } = allApps(info());
    const a = focus ?? apps.at(-1);
    return a ? appFacts(a, focus) : null;
  },
  {
    of: () => focusHere(info()),
    example: 'title',
    about: 'The app in focus (or the last one opened): the same fields as one of $APPS.',
  },
);
defineBuiltIn(
  'BROWSERS',
  'live',
  async () => {
    const { sessions, focus, type, version } = allBrowsers(info());
    return Promise.all(sessions.map((s) => browserFacts(s, focus, type, version)));
  },
  {
    of: () => focusHere(info()),
    example: "[owner = 'Alice'].tab.title",
    about:
      'Every open browser in the test: name, owner, type, version, session, current, tab and tabs (index, title, url, current). Live: read again after each phrase.',
  },
);
defineBuiltIn(
  'BROWSER',
  'live',
  async () => {
    const { sessions, focus, type, version } = allBrowsers(info());
    const s = focus ?? sessions[0];
    return s ? browserFacts(s, focus, type, version) : null;
  },
  {
    of: () => focusHere(info()),
    example: 'tab.title',
    about: 'The browser in focus here: the same fields as one of $BROWSERS.',
  },
);
