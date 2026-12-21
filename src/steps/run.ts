// Running reusable steps on a Playwright page. pb() is an ordinary function call that
// wraps the plan in test.step, so reports show the sentence.
import { expect, type Locator, type Page, type TestInfo, test as base } from '@playwright/test';
import { AsyncLocalStorage } from 'node:async_hooks';
import { loadBlocks } from './blocks.ts';
import {
  currentIt,
  guarded,
  hardFail,
  type IfItFails,
  isSoft,
  outcome,
  setIt,
  skipping,
  softFail,
} from './outcome.ts';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  flowPage,
  flowParent,
  useTable,
  useRow,
  parentMap,
  onFlowStart,
  data,
  finishedStep,
  finishStep,
  onSave,
  registerFileShape,
  type Scope,
  saveToRun,
  saveValue,
  step,
  writeMatches,
  EndSignal,
  namedElement,
  holdDefinitions,
  scopeDefinition,
  runInScope,
} from '../data/index.ts';
import {
  type Description,
  getCategory,
  thingLabel,
  type Variant,
  variantFind,
  variantName,
  categoryWord,
  activeBranch,
  setActiveBranch,
  thingReader,
  treeList,
  treeValue,
} from '../element-types/index.ts';
import { networkRootCause } from '../config/index.ts';
import {
  currentStepPath,
  flagStep,
  flagsNow,
  recordEvent,
  unfilledDetail,
  unresolvedMode,
} from '../records/index.ts';
import {
  isSnapshotFile,
  outline,
  Snapshot,
  type SnapshotFile,
  snapshotData,
  viewerHtml,
  query,
  sourceLevel,
  thingQuery,
  type Query,
  type RevealAction,
  type SNode,
  NAME_NOISE,
  useNameLists,
} from '../snapshot/index.ts';
import { writeNode } from '../backbone/index.ts';
import { editDistance, highest, type Level, mayRun, PbError, reaches } from '../registry/index.ts';
import { APP_NEEDS, browserNeeds } from './levels.ts';
import {
  hasValue,
  registerSource,
  truthy,
  resolve,
  resolveDeep,
  rootNames,
  runQuery,
  scan as scanTemplate,
  defineBuiltIn,
  refreshReserved,
  staleReserved,
  maskText,
  takeHoles,
  forUse,
  convertDataType,
  fillWildcards,
  lazyValue,
  hasReference,
  isReference,
  onlyReference,
  mapReferences,
  reference,
  referenceRoots,
} from '../template/index.ts';
import { causeLine, possibleCauses } from './causes.ts';
import { registerEngine } from './pagequery.ts';
import { hold, isHeld, nodeNow, pageFinder, retake } from './pagefind.ts';
import { packAttrs, packPrefixes, packsNow } from './packs.ts';
import { ensureProfile, loadProfileBlocks, profileSections, warnIfDistrusted } from './profiles.ts';
import {
  currentSettings,
  runSettings,
  SETTINGS_DEFAULTS,
  type Settings,
  type HooksPatch,
  reachOf,
  type SettingsPatch,
  setRows,
  takeRows,
  timelineOf,
  useProfile,
  triggersInForce,
} from '../settings/index.ts';
import { runProfileBodies } from '../settings/index.ts';
import { answerWhileBlock } from './blocked.ts';
import { keepSoftCopy, noteFailedTarget } from './failurecopy.ts';
import { markRunning, waitForState } from './background.ts';
import {
  clearStored,
  getStored,
  openOptions,
  setBrowserProp,
  setStored,
  storedFacts,
} from './browserprops.ts';
import { inScreen, screenElement } from './screen.ts';
import { newMoment, pageFrame } from './capture.ts';
import { pageSurface } from './pageadapter.ts';
import { inWindow, seenOf } from './seen.ts';
import { type DoKit, doerOf, type TestSide } from './doers.ts';
import './checks.ts';
import './outcomeverbs.ts';
import { pathOf } from './input.ts';
import './page.ts';
import './fields.ts';
import { runKeyed } from './flow.ts';
import { getValues } from './values.ts';
import type { Surface } from './surface.ts';
import { checkPage, keepStepFrame } from './frames.ts';
import { maybePause, noteStep, scopeVerdict, takeRequest } from './breakpoints.ts';
import { type HookInfo, type HookKit, runHooks, runTriggerItem } from './hooks.ts';
import './convert.ts';
import { watchDensity, watchPage, watchStep } from './watching.ts';
import { noteFailingElement, recordPage } from './recording.ts';
import { syncAudit } from './auditblock.ts';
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
  newAppState,
  openApp,
  switchApp,
  unfocusApps,
} from './apps.ts';
import { type BrowserDriver, shot, windowOf } from '../driver-browser/index.ts';
import type { DriverHost, DriverState } from './finder.ts';
import { phraseOnDriver } from './ondriver.ts';
import { holds, type LoopSide, runPlan } from './loop.ts';
import { maskCover } from './maskshot.ts';
import { pictureAtReach } from './reach.ts';
import { tagWay } from './tags.ts';
import { carriesTag, stepEngine, verbRead } from './core.ts';
import { changesSince, entryMatches, lastBlockStart, noteBlockStart, recordChanges } from './tense.ts';
import { type ChangeEntry, IsolatedWorld } from '../watch/index.ts';
import {
  fireTriggersAt,
  notePhraseStart,
  stopIfTold,
  TriggerStop,
  triggersHere,
  unwatchStep,
  watchLoads,
  watchStep as watchTriggers,
} from './triggers.ts';
import type { TriggerItem, Triggers } from '../settings/index.ts';
import {
  actsOnElement,
  failureSlot,
  isCheck,
  isGesture,
  listOf,
  movesOnPage,
  parseSentence,
  readClaim,
  typesText,
  word,
  type StepAction,
  said,
  type Target,
  targetLabel,
  underTheHood,
  type WheneverRow,
} from './grammar.ts';
import { WHENEVER_ON } from './whenon.ts';
import { allActions, namedThing, readQuery, readsDataValues } from './bind.ts';
import {
  convert,
  coreOverrides,
  DataNode,
  DEFAULT_MODIFIER,
  type Operand as LexOperand,
  type Thing as LexThing,
  definitionOf,
  Evaluator,
  compareStated,
  BLANKS,
  useBlanks,
  useLocale,
  useProfilesInForce,
  withData,
} from '../lexicon/index.ts';
import { local as localPath } from '../paths/index.ts';
import { type PageNode, pageAdapter } from './lexrun.ts';
import { findNamedLocator, nameLocator } from './named.ts';
import { isMany } from './tally.ts';

import {
  type StepMode,
  registerTestSession,
  type Session,
  currentActor,
  setActor,
  keyOf,
  actorDef,
  loadActorFiles,
  loadUsersFromData,
  loadSelectorFiles,
  allBrowsers,
  focusedBrowser,
  openBrowser,
  switchBrowser,
  closeBrowser,
  type BrowserPick,
  userInfo,
  reuseFile,
  withLock,
} from './session.ts';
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
  /** Resolve templates before reading the sentence, so they may supply verbs or phrases. */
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

/** The running test's info, if any. */
export function currentTestInfo(): TestInfo | undefined {
  return info();
}

function info(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

/** Tell pb() which page the current test uses (PlayBlocks' test does this automatically). */
export function usePage(page: Page, testInfo: TestInfo | undefined = info()): void {
  if (testInfo) pages.set(testInfo, page);
  else defaultPage = page;
  registerTestSession(testInfo, page);
}

let defaultPage: Page | undefined;

// Inside a flow, the caller is reachable only on purpose: {{parent: key}}.
registerSource(
  'parent',
  {
    about: 'Inside a flow: a value of the test or flow that called it, read only on purpose.',
    example: '{{parent: orderId}}',
  },
  (key) => {
    const p = flowParent();
    if (!p)
      throw new PbError('E_STATE', `{{parent: ${key}}} is only for steps inside a flow`, {
        possibleCause:
          'this may be because the step runs outside any flow, so there is no parent to read (inside flow("Name", ...) there is one)',
      });
    return p.get(key);
  },
);
// A flow given a user on purpose acts as that user (otherwise the test's user).
onFlowStart((input, scope, opts) => {
  if (typeof input.user === 'string' && input.user) setActor(info(), keyOf(input.user), scope);
  if (opts.profile) useProfile(scope, opts.profile as string | SettingsPatch);
});

function currentPage(): Page | undefined {
  // A flow given a page on purpose uses it.
  const fp = flowPage() as Page | undefined;
  if (fp) return fp;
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
    };
    const how =
      t.match === 'starts with'
        ? 'starting with'
        : t.match === 'ends with'
          ? 'ending with'
          : t.match === 'regex'
            ? 'matching'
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
  const t = a.target;
  const page = ctx.page ?? currentPage();
  if (!t || 'it' in t || listOf(t) || !page || typeof page.evaluate !== 'function') return;
  try {
    const { pageCapture } = await import('./capture.ts');
    const snap = new Snapshot((await pageCapture(page)).file);
    const hit = query(snap, thingQuery(t as Description), { mode: 'full' })[0];
    if (!hit) {
      // An empty set: name the filter that emptied it.
      const line = emptiedBy(snap, t as Description, ctx.mode);
      if (line) addToError(e, `The filters: ${line}`);
      return;
    }
    const n = snap.node(hit.ref);
    const { revealWords } = await import('./finder.ts');
    const cover = (n.reveal ?? []).find((r) => r.action === 'dismiss');
    const covered = n.el.getAttribute('data-pb-hit') === '0' || !!cover;
    const coverNode = cover ? snap.byRef.get(cover.target) : undefined;
    const why = cover
      ? `covered by ${cover.target}${coverNode ? ` (${coverNode.tag}${coverNode.name ? ` "${coverNode.name}"` : ''})` : ''}: a person would wait for it to go, or close it first`
      : n.level === 'hidden'
        ? `hidden (${n.why ?? 'not drawn'})`
        : n.level === 'reachable'
          ? `not shown yet: a person would first ${(n.reveal ?? []).map((r) => revealWords(snap, r)).join(', then ')}`
          : covered
            ? `visible but covered${n.why ? ` (${n.why})` : ''}`
            : 'visible';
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
  const cdp = await page.context().newCDPSession(page);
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
    saveIt(ctx, { ...a, saveHow: { ...(a.saveHow ?? {}), oneEntry: true } }, credentials);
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

/** The element the current item of a "repeat for ...:" with a colon scopes element queries to. */
const eachRoot = new AsyncLocalStorage<{ page: Page; loc: Locator; scope?: Query } | undefined>();

function useEachRoot(ctx: RunCtx): void {
  const r = eachRoot.getStore();
  if (r && r.page === ctx.page) {
    ctx.root = r.loc;
    ctx.at = { ...ctx.at, scope: r.scope };
    // "it" in steps nested under a colon with a subject is that subject.
    ctx.prev ??= r.loc;
  }
}

/**
 * Where a loop's "as" name goes: the data side stores a named element (its
 * description, trusted key and snapshot, with .live and .query). The default saves the member as it
 * was found; the data builder replaces it with its own store.
 */
type NamedElementStore = (
  name: string,
  item: unknown,
  found: { what: string; loc?: Locator },
) => void | Promise<void>;
const namedStore: NamedElementStore = async (name, item, found) => {
  // An element: the data side's named element (description, trusted key, snapshot; .live, .query).
  if (found.loc) {
    // Its type, as the grammar reads the description.
    let type: string | undefined;
    try {
      type = thingReader()(found.what).category;
    } catch {
      type = undefined;
    }
    const one = type ? (categoryWord(type)?.singular ?? type) : 'Element';
    await nameLocator(name, found.loc, {
      type: one[0].toUpperCase() + one.slice(1),
      description: found.what,
    });
    return;
  }
  data.set(name, item);
};

/** A target that is only a named element's reference: {{order}}, {{order.live}}, {{order.query}}. */
function namedTarget(t?: Target): { $named: string; via: 'live' | 'query' } | undefined {
  if (!t || 'it' in t) return undefined;
  const d = t as Description;
  if (d.category || d.text === undefined || d.context.length) return undefined;
  const m = /^([A-Za-z_$][\w$-]*)(?:\.(live|query))?$/.exec(onlyReference(d.text) ?? '');
  if (!m || !namedElement(m[1])) return undefined;
  return { $named: m[1], via: (m[2] as 'live' | 'query' | undefined) ?? 'live' };
}

/** A description read back from its text (a named element's stored description), as a step reads it. */
function readTarget(desc: string): Target {
  return thingReader()(desc);
}

/** The short "no action" label: the step ran on nothing, so nothing was done. */
function noActionLabel(a: StepAction, why: 'no' | 'not' | 'empty'): void {
  recordEvent({ type: 'noAction', text: said(a), why });
  info()?.annotations.push({ type: 'no action', description: said(a) });
}

/** The empty-set setting for every: fail (default), warn or silent. */
function emptyEveryAllows(what: string): boolean {
  const how = currentSettings().emptyEvery ?? 'fail';
  if (how === 'fail') return false;
  if (how === 'warn') recordEvent({ type: 'log', level: 'warn', msg: `every ${what}: none was found` });
  return true;
}

/** Run fn with element queries scoped to loc (the current item of a repeat with context). */
export async function eachScoped<T>(page: Page, loc: Locator, fn: () => T | Promise<T>): Promise<T> {
  const now = await nodeNow(loc);
  return eachRoot.run({ page, loc, ...(now ? { scope: `ref=${now.node.ref}` } : {}) }, async () => fn());
}

interface EachOptions {
  /**
   * every: at least one item, else the step fails; any (the default): none is fine; count: the set
   * itself starts with a count or `the only`, which says how many there must be (quantity.ts).
   */
  need?: 'every' | 'any' | 'count';
  /** The current item becomes the context: its properties read directly, element queries search inside it. */
  context?: boolean;
  /** The set as it was written, for messages. */
  shown?: string;
}

const toList = (v: unknown): unknown[] => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [v]);

/**
 * The items a repeat goes through: a list as it is; a {{reference}}; a key or path of saved data
 * ('buyers', 'order.lines'); or anything a get reads ("the "Order" Rows", "the "id" property from
 * "{{data}}"", "the query "..." from ...", "\"x\" matching \"...\" from ..."). Elements come back as
 * frozen copies, each with the live element it was copied from. The list is taken once, at the start.
 */
export async function itemsOf(
  what: string | unknown[] | LexOperand,
  ctxIn?: RunCtx,
): Promise<{
  items: unknown[];
  locs?: Locator[];
  /** The live element of item k now, or undefined when it is gone. */
  locAt?: (k: number) => Promise<Locator | undefined>;
  page?: Page;
}> {
  if (Array.isArray(what)) return { items: what };
  if (typeof what !== 'string') {
    const set = await lexItems(what, ctxIn);
    if (set) return set;
    throw new PbError('E_INPUT', 'cannot repeat for what it names: it is not a set of elements');
  }
  const src = what.trim();
  if (isReference(src)) return { items: toList(resolve(src)) };
  // A key or a path of saved data: a name with no quotes or spaces.
  if (/^[A-Za-z_$][\w$.-]*(?:\[[^\]]*\])*(?:\.[\w$-]+)*$/.test(src)) {
    const v = resolve(`{{${src}}}`);
    if (v !== null && v !== undefined) return { items: toList(v) };
  }
  // Elements: the description read by the grammar, found by the evaluator, each held as its own
  // element. Values read out of data are the runner's get, as the grammar binds `get`.
  let q: LexOperand | undefined;
  try {
    const { stepEngine } = await import('./core.ts');
    q = readQuery(src, stepEngine());
  } catch {}
  const lexed = q && !readsDataValues(q) ? await lexItems(q, ctxIn) : undefined;
  if (lexed) return lexed;
  const plan = parseSentence(`get ${src}`);
  const a = plan.actions[0];
  if (plan.actions.length !== 1 || !a.get)
    throw new PbError('E_INPUT', `cannot read what to repeat for: ${what}`, {
      possibleCause:
        'this may be because it is none of what repeat reads: a list ({{orders}}), a saved key (buyers), elements (the "Order" Rows), or what a get reads',
    });
  const ctx = ctxIn ?? (await newCtx({}, info()));
  const g = a.get;
  if (g.from?.target && !g.items.length) {
    const t = g.from.target;
    if (!ctx.page) throw new PbError('E_STATE', 'repeating over elements needs a page');
    // Each element is held by its pin (nothing is written into the page): a pass finds it by the
    // identity check, the same element or, redrawn, by its ids and its row's text keys; gone, it
    // is skipped.
    const set = await foundSet('it' in t ? t : { ...t, every: true, ordinal: undefined }, ctx);
    return {
      items: frozenCopies(set.snap, set.nodes),
      page: ctx.page,
      locs: set.locs,
      locAt: heldAt(set.locs),
    };
  }
  return { items: await getValues({ ...a, saveAs: '\u0000each' }, kitOf(ctx), false) };
}

/** The members of a set of elements, or undefined when the description is not one. */
async function lexItems(
  q: LexOperand,
  ctxIn?: RunCtx,
): Promise<
  | { items: unknown[]; locs: Locator[]; page: Page; locAt: (k: number) => Promise<Locator | undefined> }
  | undefined
> {
  if (q.kind !== 'thing') return undefined;
  const ctx = ctxIn ?? (await newCtx({}, info()));
  if (!ctx.page) return undefined;
  const ev = lexEvaluator(ctx);
  // A count in the set says how many the loop takes, as in an action (quantity.ts): the evaluator's
  // own reading for an action, so a loop and an action can never differ. A wrapping word (every,
  // any, no) is the loop's own word and is handled by the loop.
  const found = q.count
    ? (await ev.targets({ ...q, quant: undefined })).items
    : await ev.set({ ...q, quant: undefined });
  // Data elements go through as their values: `for every Data Row in {{orders}}:`.
  if (found.some((x) => 'node' in x && x.node instanceof DataNode))
    return {
      items: found.map((x) => ('node' in x ? (x.node as DataNode).value : x.value)),
      locs: [],
      page: ctx.page,
      locAt: async () => undefined,
    };
  const nodes = found.flatMap((x) =>
    'node' in x && !(x.node instanceof DataNode) ? [x.node as PageNode] : [],
  );
  const items = nodes.map((n) => frozenCopies(n.snap, [n.node])[0] ?? {});
  const locs = await Promise.all(nodes.map((n) => holdFound(ctx, n)));
  return { items, locs, page: ctx.page, locAt: heldAt(locs) };
}

/** The elements a thing names now, in one frame, each held for input. */
async function foundSet(
  t: Target,
  ctx: RunCtx,
): Promise<{ snap: Snapshot; nodes: SNode[]; locs: Locator[] }> {
  if ('it' in t) {
    const now = ctx.prev ? await nodeNow(ctx.prev) : undefined;
    return now
      ? { snap: now.snap, nodes: [now.node], locs: [ctx.prev!] }
      : { snap: (await pageFrame(ctx.page)).snap, nodes: [], locs: [] };
  }
  const { find, host, t: own } = await finderFor(ctx, t);
  const nodes = await find.now(finding(own), own);
  return { snap: host.last!, nodes, locs: await holdAll(ctx, host, nodes) };
}

/** A loop's item k now: its held element, or undefined when the identity check finds none. */
function heldAt(locs: Locator[]): (k: number) => Promise<Locator | undefined> {
  return async (k) => {
    const l = locs[k];
    return l && (await nodeNow(l)) ? l : undefined;
  };
}

/** What elements show now, kept as plain copies: their tag, text, value, whether ticked, and attributes. */
function frozenCopies(snap: Snapshot, nodes: SNode[]): Record<string, unknown>[] {
  return nodes.map((n) => {
    const attributes: Record<string, string> = {};
    for (const at of [...n.el.attributes])
      if (!at.name.startsWith('data-pb-')) attributes[at.name] = at.value;
    const holds = n.el.matches('input, textarea, select, button, option, output, data');
    const ticks = /^(checkbox|radio)$/.test(n.el.getAttribute('type') ?? '') && n.tag === 'input';
    return {
      tag: n.tag,
      text: seenOf(snap, n).text,
      ...(holds ? { value: snap.heldValue(n) ?? n.el.getAttribute('value') ?? '' } : {}),
      ...(ticks ? { checked: n.states.includes('checked') } : {}),
      attributes,
    };
  });
}

/**
 * Run body once per item, in order. Each pass saves the item as
 * {{$current}} and its place as {{$loop}} (from 1). With context, a map's properties are also saved
 * by name, and an element's queries search inside it. Gives back how many passes ran.
 */
async function forEachItem(
  what: string | unknown[] | LexOperand,
  o: EachOptions,
  body: (item: unknown, loop: number) => unknown | Promise<unknown>,
  ctx?: RunCtx,
): Promise<number> {
  const got = await itemsOf(what, ctx);
  const { locs, page } = got;
  // Rows switched off are skipped.
  const items = locs
    ? got.items
    : got.items.filter((x) => !(x && typeof x === 'object' && (x as { $skip?: unknown }).$skip));
  const shown =
    o.shown ?? (typeof what === 'string' ? what : Array.isArray(what) ? 'the list' : 'what it names');
  if (o.need === 'every' && !items.length && !emptyEveryAllows(shown))
    throw new PbError('E_NOT_FOUND', `for every ${shown}: there is nothing to repeat for`, {
      possibleCause: `this may be because "every" needs at least one; "for any ${shown}" is the form that allows none`,
    });
  for (let k = 0; k < items.length; k++) {
    const item = items[k];
    data.set('$current', item);
    data.set('$loop', k + 1);
    if (o.context && !locs && item && typeof item === 'object' && !Array.isArray(item))
      useRow(item as Record<string, unknown>);
    const go = () => body(item, k + 1);
    if (o.context && locs && page) {
      const here = got.locAt ? await got.locAt(k) : locs[k];
      if (!here) {
        recordEvent({ type: 'log', level: 'warn', msg: `repeat: item ${k + 1} is gone; skipped` });
        continue;
      }
      await eachScoped(page, here, go);
    } else await go();
  }
  return items.length;
}

// ---------- running ----------

interface RunCtx {
  page: Page;
  /** The last phrase of the line was skipped by an inline if that did not hold. */
  skippedLast?: boolean;
  mode: StepMode;
  timeout?: number;
  caller: Scope;
  prev?: Locator;
  /** The element a leading context phrase scoped the following phrases to. */
  root?: Locator;
  /** Where the frame finder looks: what a context scoped, placed and left out, and the query `it` was found by. */
  at: DriverState;
  /** The sentence being run (for the pages kept before its steps). */
  sentence?: string;
  /** With a page passed on purpose: the browser in focus when the sentence started (not followed). */
  pinnedFocus?: Session | null;
  session?: Session;
  ti?: TestInfo;
  /** A drag's destination found by the lexicon, when both sides are locked-grammar queries. */
  /** "in the \"Calculator\" App," / "in the Root Context,": the app for the rest of this sentence. */
  app?: App;
  /** The element the phrase in progress found and is acting on (for the failure recording). */
  acted?: Locator;
  /** What carries over between phrases run in an app ("in the X Table," inside it, "it"). */
  appState?: DriverState;
  /** Steps nested under a loop that ends the sentence with a colon: run once per pass. */
  nested?: () => unknown | Promise<unknown>;
}

/** A value that is one bare reference as the data side's lazy value (undefined when it is not one form). */
function oneLazy(src: string): ReturnType<typeof lazyValue> | undefined {
  try {
    const l = lazyValue(src);
    return l.form === 'bare' ? l : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A slot's value when the step runs: templates resolve. A value
 * that is one template finding nothing is an error here, because the step needs a value (a blank
 * template next to other text leaves a blank, and never changes how the sentence was read).
 */
const text = (v?: string) => {
  const src = v ?? '';
  // An action uses the value: tagged literals come off. A value that is one
  // reference is the data side's lazy value, resolved here where the phrase uses it.
  const one = isReference(src);
  const lazy = one ? oneLazy(src.trim()) : undefined;
  const got = lazy?.get();
  const r = forUse(got ? (got.missing ? undefined : got.value) : resolve(src));
  if ((r === null || r === undefined) && one)
    throw new PbError('E_TEMPLATE', `the step needs a value, and ${src.trim()} found nothing`, {
      possibleCause:
        'this may be because nothing saved that value before this step, and it has no default ({{$default(x, "...")}})',
    });
  return r === null || r === undefined ? '' : typeof r === 'object' ? JSON.stringify(r) : String(r);
};

/**
 * A value that leaves PlayBlocks (typed, selected, navigated to): templates still unfilled in it
 * are a warning and a flag on the step by default, and a later failure names the step; the block's
 * `unresolved` setting makes them an error (`error`) or sends them as written with no flag (`off`).
 * Only templates from the step's own parse count, never braces that came inside a value.
 */
const textOut = (v?: string, how = 'used') => {
  const mode = unresolvedMode(currentSettings().unresolved);
  let out: string;
  const holes: string[] = [];
  try {
    out = text(v);
  } catch (e) {
    // A value that is one reference finding nothing: under warn and off it is used as written.
    if (mode === 'error' || !(e instanceof PbError) || e.code !== 'E_TEMPLATE') throw e;
    out = (v ?? '').trim();
    takeHoles();
    holes.push(out);
  }
  const unfilled = [...new Set([...holes, ...takeHoles()])];
  if (!unfilled.length) return out;
  if (mode === 'error')
    throw new PbError(
      'E_TEMPLATE',
      `${unfilled.join(', ')} ${unfilled.length > 1 ? 'are' : 'is'} not filled`,
      {
        possibleCause:
          'nothing may have saved these values before this step, and they have no default ({{$default(x, "...")}}); a block that means to send them as written sets unresolved: off',
      },
    );
  if (mode === 'warn') flagStep('unfilled', unfilledDetail(how, unfilled, currentStepPath() || undefined));
  return out;
};

function deepEntry(kind: string, msg: string, d?: unknown): void {
  try {
    if (timelineOf(currentSettings()).logDepth === 'normal') return;
  } catch {
    return;
  }
  recordEvent({ type: 'deep', kind, msg, ...(d !== undefined ? { d } : {}) });
}

/** A category that looks anywhere on the page: Loading, dialogs, pop-ups. */
function looksAnywhere(t: Description): boolean {
  return !!t.category && getCategory(t.category)?.where === 'anywhere';
}

/** A phrase standing for a thing alone, to find it by. */
const finding = (t: Target): StepAction => ({ word: 'find', target: t }) as StepAction;

/**
 * The element a failed phrase meant to act on when it never got to act (covered until its time ran
 * out): the first the frame has for its thing, shown or not, found once with no wait.
 */
async function meantElement(a: StepAction, ctx: RunCtx): Promise<Locator | undefined> {
  const t = a.target;
  if (!ctx.page || !t || 'it' in t || listOf(t) || !actsOnElement(a)) return undefined;
  const { find, host, t: own } = await finderFor(ctx, t, 'full');
  const [n] = await find.now(finding(own), own, 'full');
  return n && hold(ctx.page, host.last!, host.driver as BrowserDriver, n);
}

/**
 * The Main Area as the place a step looks in: its first shown match, when a project or profile
 * defines it and nothing else says where to look. Undefined when nobody defines it, when it shows
 * nothing now (the whole page then), or for the Main Area itself and the types that look anywhere
 * (Loading, dialogs, pop-ups).
 */
async function mainAreaOf(ctx: RunCtx, t: Target): Promise<Query | undefined> {
  if (ctx.at.scope || 'it' in t || !getCategory('Main Area')) return undefined;
  if (/^main area$/i.test(t.category ?? '') || looksAnywhere(t)) return undefined;
  const { snap } = await pageFrame(ctx.page);
  const d: Description = { category: 'Main Area', exact: true, states: [], context: [] };
  const hit = query(snap, thingQuery(d), { mode: 'human' })[0];
  if (hit) deepEntry('find', `in the Main Area (${snap.node(hit.ref).tag})`);
  return hit && `ref=${hit.ref}`;
}

/**
 * The frame finder on this page for one thing, in the place the context gives: what a context
 * scoped (else the Main Area where one is defined), what it placed and left out, and `it`. A type
 * that looks anywhere (Loading, dialogs) is looked for on the whole page.
 */
async function finderFor<T extends Target>(
  ctx: RunCtx,
  t0: T,
  mode: StepMode = ctx.mode,
  reveal?: RevealAllow,
) {
  // A named element as the place to look in (`click the "OK" Button in {{d}}`): that same element,
  // found the way a named target is, is the scope.
  const { t, named } = await namedPlace(ctx, t0);
  const main = named ? undefined : await mainAreaOf(ctx, t);
  const anywhere = !('it' in t) && looksAnywhere(t);
  const state: DriverState = {
    get scope(): Query | undefined {
      if (anywhere) return undefined;
      const outer = ctx.at.scope ?? main;
      if (!named) return outer;
      return outer
        ? {
            op: 'within',
            scope: typeof outer === 'string' ? parseQuery(outer) : outer,
            inner: parseQuery(named),
          }
        : named;
    },
    get prev() {
      return ctx.at.prev;
    },
    set prev(q) {
      ctx.at.prev = q;
    },
    with: anywhere ? undefined : ctx.at.with,
    apart: anywhere ? undefined : ctx.at.apart,
  };
  return {
    ...pageFinder(ctx.page, {
      mode,
      timeout: ctx.timeout ?? currentSettings().waitTime ?? 5000,
      state: () => state,
      ...(reveal ? { reveal } : {}),
      opened: (said) => {
        openedNow.push(said);
      },
      fill: text,
    }),
    t,
  };
}

/** A named element by its trusted key: the one element the frame has for it, in the place the step looks. */
function namedByKey(ctx: RunCtx): (css: string) => Promise<Locator | undefined> {
  return async (css) => {
    const { snap, driver } = await pageFrame(ctx.page);
    const own = parseQuery(`css=${css}`);
    const scope = ctx.at.scope;
    const q: Query = scope
      ? { op: 'within', scope: typeof scope === 'string' ? parseQuery(scope) : scope, inner: own }
      : own;
    const hits = query(snap, q, { mode: 'full' });
    return hits.length === 1 ? hold(ctx.page, snap, driver, snap.node(hits[0].ref)) : undefined;
  };
}

/** A thing placed in a named element (`in {{d}}`): the thing without that place, and the place as a query of the frame now. */
async function namedPlace<T extends Target>(ctx: RunCtx, t: T): Promise<{ t: T; named?: string }> {
  if ('it' in t) return { t };
  const d = t as Description;
  const c = d.context.find((x) => x.rel === 'in' && namedTarget(x.target));
  if (!c) return { t };
  const got = await findNamedLocator(namedTarget(c.target)!, namedByKey(ctx), (desc) =>
    findOne(readTarget(desc), ctx).catch(() => undefined),
  );
  if (got.warning) recordEvent({ type: 'log', level: 'warn', msg: got.warning });
  const now = got.found && (await nodeNow(got.found));
  if (!now)
    throw new PbError('E_NOT_FOUND', `${c.target.text}: the named element was not found`, {
      possibleCause: 'this may be because the element it names is no longer on the page',
    });
  return { t: { ...d, context: d.context.filter((x) => x !== c) } as T, named: `ref=${now.node.ref}` };
}
type RevealAllow = () => Partial<Record<RevealAction['action'], boolean>>;

/** Each node of a frame, held for input. */
function holdAll(ctx: RunCtx, host: DriverHost, nodes: SNode[]): Promise<Locator[]> {
  return Promise.all(nodes.map((n) => hold(ctx.page, host.last!, host.driver as BrowserDriver, n)));
}

/** The elements a thing names now, each held for input (none is an answer); `it` is the element the step before acted on. */
async function findNow(t: Target, ctx: RunCtx, mode: StepMode = ctx.mode): Promise<Locator[]> {
  if ('it' in t) return itNow(ctx);
  const { find, host, t: own } = await finderFor(ctx, t, mode);
  return holdAll(ctx, host, await find.now(finding(own), own, mode));
}

/**
 * The one element a thing names, waited for and brought into view as a person would; `it` is the
 * element the step before acted on.
 */
async function findOne(t: Target, ctx: RunCtx, mode: StepMode = ctx.mode): Promise<Locator> {
  if ('it' in t) {
    if (!ctx.prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
    return ctx.prev;
  }
  const { find, host, t: own } = await finderFor(ctx, t, mode);
  const n = await notFoundSaid(finding(t), ctx, () => find.target(find.desc(finding(own), own)));
  return hold(ctx.page, host.last!, host.driver as BrowserDriver, n);
}

/** The element a context names as the place to look in, held for the steps after it. */
async function findPlace(t: Target, ctx: RunCtx): Promise<Locator> {
  if ('it' in t) return findOne(t, ctx);
  const { find, host, t: own } = await finderFor(ctx, t);
  const n = await notFoundSaid(finding(t), ctx, () => find.place(find.desc(finding(own), own)));
  return hold(ctx.page, host.last!, host.driver as BrowserDriver, n);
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
    if (n && n.why === 'transparent') {
      let o = 1;
      for (let e: Element | null = n.el; e; e = e.parentElement) {
        const v = e.getAttribute('data-pb-opacity');
        if (v !== null) o *= Number(v);
      }
      throw new PbError(
        'E_STATE',
        `${targetLabel(d)} is transparent (opacity ${Math.round(o * 1000) / 1000}): a person cannot see it to ${a.word} it`,
        {
          possibleCause:
            'this may be because it is still fading in, or it is hidden on purpose (full mode acts on hidden elements)',
        },
      );
    }
    // There, but not drawn for a person (not displayed, out of the window's size): say which it is.
    if (n && n.level !== 'visible')
      throw new PbError(
        'E_STATE',
        `${said(a)}: ${n.ref} (${n.role}${n.name ? ` "${n.name}"` : ''}) is ${n.level === 'reachable' ? 'not shown yet' : 'hidden'}${n.why ? ` (${n.why})` : ''}: a person cannot see it to ${a.word} it`,
        {
          possibleCause:
            'this may be because it shows only at another window size, after something else is done, or not at all (full mode acts on hidden elements)',
        },
      );
    const hiddenName = !!n;
    throw new PbError(
      'E_NOT_FOUND',
      `${said(a)}: no ${d.category}${d.text !== undefined ? ` is called "${d.text}"` : ' was found'}${
        hiddenName ? ' that a person can see (the name is only under the hood)' : ''
      }`,
      {
        possibleCause: hiddenName
          ? 'this may be because the name is only an aria-label or another hidden name; in human mode only what a person can see names a thing (step out of human mode for this phrase, or name it by what shows)'
          : ((e as PbError).possibleCause ??
            'this may be because nothing on the page matches the description yet'),
      },
    );
  }
}

/**
 * Wait in the frame until one of these things shows to a person, the first by its place in the
 * list, held; gone, until one of them shows nowhere. Time running out fails, naming what it waited for.
 */
async function waitShown(
  ts: Target[],
  ctx: RunCtx,
  gone: boolean,
  timeout = currentSettings().waitTime ?? 5000,
): Promise<{ i: number; loc?: Locator }> {
  const end = Date.now() + timeout;
  for (;;) {
    for (const [i, t] of ts.entries()) {
      if ('it' in t) {
        const now = ctx.prev ? await nodeNow(ctx.prev) : undefined;
        const shows = !!now && now.node.level === 'visible';
        if (shows !== gone) return { i, ...(shows ? { loc: ctx.prev } : {}) };
        continue;
      }
      const { find, host, t: own } = await finderFor(ctx, t, 'human');
      const snap = await host.snap();
      const nodes = await find.matchAll(snap, find.words(own), 'human');
      if (!gone && nodes.length)
        return { i, loc: await hold(ctx.page, snap, host.driver as BrowserDriver, nodes[0]) };
      if (gone && !nodes.length) return { i };
    }
    if (Date.now() >= end)
      throw new PbError(
        'E_TIMEOUT',
        `${ts.map((t) => targetLabel(t)).join(' or ')} ${gone ? 'is still there' : 'did not appear'}: timed out after ${timeout} ms`,
      );
    await sleep(100);
  }
}

/** An element the lexicon found, held for input in the frame now. */
async function holdFound(ctx: RunCtx, n: PageNode): Promise<Locator> {
  const { snap, driver } = await pageFrame(ctx.page);
  return hold(ctx.page, snap, driver, snap.byRef.get(n.node.ref) ?? n.node);
}

/**
 * The groups checks found (`ensure every Checkbox is checked, then click them`), by the element `it`
 * holds first: a phrase on `it` or `them` visits each.
 */
const groups = new WeakMap<Locator, Locator[]>();

/** What a check found, as `it` and `them` for the phrase after: one element, a group, or none. */
function setThem(ctx: RunCtx, locs: Locator[]): void {
  ctx.prev = locs[0];
  if (locs.length > 1) groups.set(locs[0], locs);
}

/** What `it` holds: the group a check found, or the one element. */
function itNow(ctx: RunCtx): Locator[] {
  return ctx.prev ? (groups.get(ctx.prev) ?? [ctx.prev]) : [];
}

/** `it` for the phrase after: the element held, and the query that found it (for `the Button after it`). */
function setPrev(ctx: RunCtx, loc: Locator | undefined, q?: Query): void {
  ctx.prev = loc;
  ctx.at = { ...ctx.at, prev: q };
}

/** A waiter started before the phrase that triggers it (a download, a response). */
const armed = new WeakMap<StepAction, Promise<() => Promise<unknown>>>();

/** "/api/orders" matches any URL containing it; a pattern with * is a glob; re:... a regex. */
function urlMatcher(pattern: string): (url: string) => boolean {
  const p = String(resolve(pattern));
  if (p.startsWith('re:')) {
    const re = new RegExp(p.slice(3));
    return (u) => re.test(u);
  }
  if (p.includes('*')) {
    const re = new RegExp(
      `^${p
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '\u0000')
        .replace(/\*/g, '[^/]*')
        .replace(/\u0000/g, '.*')}$`,
    );
    return (u) => re.test(u);
  }
  return (u) => u.includes(p);
}

/** Start waiting for what the phrase waits for; the result is read when the phrase runs. */
function armWait(a: StepAction, ctx: RunCtx): Promise<() => Promise<unknown>> {
  const page = ctx.page;
  const timeout = a.timeout ?? ctx.timeout ?? 30_000;
  if (a.download) {
    const p = page.waitForEvent('download', { timeout });
    p.catch(() => {});
    return Promise.resolve(async () => {
      const d = await p;
      const name = d.suggestedFilename();
      const file =
        info()?.outputPath('downloads', name) ?? join(process.cwd(), '.playblocks', 'downloads', name);
      await d.saveAs(file);
      return { name, file, url: d.url() };
    });
  }
  const match = urlMatcher(a.value ?? '');
  const p = page.waitForResponse((r) => match(r.url()), { timeout });
  p.catch(() => {});
  return Promise.resolve(async () => {
    const r = await p;
    const text = await r.text().catch(() => '');
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { url: r.url(), status: r.status(), body };
  });
}

/** Answers and blocks per page and pattern, so "stop answering" can remove them. */
const routes = new WeakMap<Page, Map<string, (u: URL) => boolean>>();

/** The network in steps: answer, block, stop, offline, online, wait for a response. */
async function runNetwork(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const page = ctx.page;
  if (a.net === 'offline' || a.net === 'online') return page.context().setOffline(a.net === 'offline');
  if (a.net === 'await') return (await (armed.get(a) ?? armWait(a, ctx)))();
  const key = String(a.value);
  const mine = routes.get(page) ?? new Map();
  routes.set(page, mine);
  const old = mine.get(key);
  if (old) await page.unroute(old);
  if (a.net === 'stop') {
    mine.delete(key);
    return;
  }
  const match = urlMatcher(key);
  const fn = (u: URL) => match(u.toString());
  mine.set(key, fn);
  if (a.net === 'block') return page.route(fn, (r) => r.abort());
  const body = a.input !== undefined ? resolve(a.input) : '';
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
    const v = resolve(a.value ?? '');
    const d = new Date(v as string);
    if (Number.isNaN(d.getTime()))
      throw new PbError('E_INPUT', `can't read the time ${JSON.stringify(v)}`, {
        possibleCause: 'this may be because the time is not an ISO time such as "2026-01-01T09:00:00"',
      });
    return d;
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
      return page.clock.fastForward(a.ms!);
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

/** Save by the saving rules: to the run store, or to a scope; with the sentence's marks. */
function saveIt(ctx: RunCtx, a: StepAction, v0: unknown): void {
  // save … as mask|raw|key: the data side's convertDataType.
  const v = a.saveType ? convertDataType(v0, a.saveType) : v0;
  const h = a.saveHow ?? {};
  const mark =
    h.single ||
    h.constant ||
    h.rules?.length ||
    h.ignore?.length ||
    h.keep !== undefined ||
    h.secret ||
    h.linked
      ? {
          single: h.single,
          constant: h.constant,
          linked: h.linked,
          rules: h.rules,
          ignore: h.ignore,
          keep: h.keep,
          whenFull: h.whenFull,
          secret: h.secret,
        }
      : undefined;
  const opts = {
    oneEntry: h.oneEntry,
    ...(h.as ? { as: h.as } : {}),
    how:
      h.mode === 'insert' ? ('insert' as const) : h.mode === 'overwrite' ? ('overwrite' as const) : undefined,
    mark,
  };
  if ((a.saveTo ?? 'step') === 'run') saveToRun(a.saveAs!, v, opts);
  else saveValue(saveScope(ctx, a.saveTo), a.saveAs!, v, opts);
}

/** set "users[role='admin'].status" to "x": write into every match (all or nothing). */
function writeInto(ctx: RunCtx, a: StepAction, v: unknown): void {
  const path = a.saveAs!;
  const dot = lastTopDot(path);
  if (dot < 0) {
    saveIt(ctx, { ...a, saveHow: { mode: 'overwrite' } }, v);
    return;
  }
  const scope = saveScope(ctx, a.saveTo);
  writeMatches(scope, path.slice(0, dot), path.slice(dot + 1).replace(/^`|`$/g, ''), v, runQuery, (q) =>
    rootNames(q).map((r) => r.name),
  );
}

function lastTopDot(p: string): number {
  let depth = 0;
  let quote = '';
  let last = -1;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === '.' && depth === 0) last = i;
  }
  return last;
}

/** The scope a save goes to. */
function saveScope(ctx: RunCtx, to: StepAction['saveTo']): Scope {
  const c = ctx.caller;
  switch (to ?? 'step') {
    case 'step':
      return c;
    case 'parent':
      return c.kind === 'step' && c.parent ? c.parent : c;
    case 'test':
      return c.find('test') ?? c;
    case 'run':
      // Saves to the run go to the run store (saveIt); this is only reached for marks.
      return c.find('worker') ?? c.find('test') ?? c;
  }
}

/**
 * Naming a user makes its information current ({{user.*}}) for this and the following steps; it
 * does not change the browser (users and browsers are separate entities, AGENTS.md principle 16).
 */
async function pageForActor(a: StepAction, ctx: RunCtx): Promise<void> {
  if (a.actor) {
    setActor(ctx.ti, keyOf(a.actor), ctx.caller);
    applyUser(ctx);
  }
  focusCtx(ctx);
}

/** The current user's information as {{user.*}} in the running step ({{secret:...}} resolved). */
function applyUser(ctx: RunCtx): void {
  const key = currentActor(ctx.ti, ctx.caller);
  data.set('user', resolveDeep(userInfo(key)));
  const mode = actorDef(key)?.mode;
  if (mode) ctx.mode = mode;
}

/** Act in the browser in focus. */
/** The page steps act on now: a flow's own, else the browser in focus, else the test's page. */
export function pageInFocus(): Page | undefined {
  return (flowPage() as Page | undefined) ?? focusedBrowser(info())?.current ?? currentPage();
}

function focusCtx(ctx: RunCtx): void {
  const s = focusedBrowser(ctx.ti);
  if (ctx.pinnedFocus !== undefined && (s ?? null) === ctx.pinnedFocus) return;
  if (s && s !== ctx.session) {
    ctx.session = s;
    ctx.page = s.current;
    ctx.prev = undefined;
    ctx.root = undefined;
  }
}

function browserPick(a: StepAction): BrowserPick {
  if (a.index !== undefined) return { index: a.index };
  if (a.owner) return { user: keyOf(a.owner) };
  if (a.tab) return { which: a.tab };
  return { name: text(a.value) };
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
 * A named place: the current user's own definition first (users/alice.yaml apps: crm: ...), else
 * the data tree's apps/ or pages/ folder; a place nobody defined is an error. A place is a URL, or
 * an object with url (an app also its login steps); a page may give app and path instead.
 */
function placeOf(
  kind: 'app' | 'page',
  name: string,
  ctx: RunCtx,
): { url: string; def: Record<string, unknown> } {
  const folder = kind === 'app' ? 'apps' : 'pages';
  const pick = (all: unknown): unknown => {
    if (!all || typeof all !== 'object') return undefined;
    const k = Object.keys(all).find((x) => x.toLowerCase() === name.toLowerCase());
    return k ? (all as Record<string, unknown>)[k] : undefined;
  };
  const user = userInfo(currentActor(ctx.ti, ctx.caller));
  let def = pick(user[folder]) ?? pick(resolve(`{{data:${folder}}}`));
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
    const base = placeOf('app', d.app, ctx).url.replace(/\/$/, '');
    url = `${base}/${String(d.path ?? '').replace(/^\//, '')}`;
  }
  if (!url) throw new PbError('E_INPUT', `the "${name}" ${kind === 'app' ? 'App' : 'Page'} has no url`);
  return { url, def: d };
}

/**
 * A desktop app's own definition, if the project has one: data/apps/<name>.yaml (or the user's
 * apps:) with a program (and the window's title, when it differs from the name). An app with only
 * a url is a web app: it is navigated to, not opened.
 */
function desktopDef(name: string, ctx: RunCtx): { program?: string; window?: string } {
  const pick = (all: unknown): unknown => {
    if (!all || typeof all !== 'object') return undefined;
    // "Test App" is data/apps/test-app.yaml (or test_app, TestApp).
    const key = (x: string) => x.toLowerCase().replace(/[\s_-]+/g, '');
    const k = Object.keys(all).find((x) => key(x) === key(name));
    return k ? (all as Record<string, unknown>)[k] : undefined;
  };
  const def = pick(userInfo(currentActor(ctx.ti, ctx.caller)).apps) ?? pick(resolve('{{data:apps}}'));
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

function appOpts(ctx: RunCtx): { by: string; step?: string; cwd: string } {
  return { by: currentActor(ctx.ti, ctx.caller), step: data.scope.name, cwd: process.cwd() };
}

/**
 * A Text not found on a page with a canvas while canvas text is off: the text may be drawn on the
 * canvas, which nothing reads then. A tentative cause, never a verdict.
 */
async function canvasCause(e: Error, a: StepAction, ctx: RunCtx): Promise<void> {
  const t = a.target;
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

/** Close names on the page for a description that matched nothing, added to the error. */
async function suggestNames(e: Error, a: StepAction, ctx: RunCtx): Promise<void> {
  const t = a.target;
  if (!t || 'it' in t || !t.text || !ctx.page || ctx.page.isClosed()) return;
  if (!/element\(s\) not found|not found|nothing matches|to be visible|Timeout|is called/i.test(e.message))
    return;
  if (/did you mean/.test(e.message)) return;
  const want = t.text.toLowerCase();
  // The names a person reads on the page now, from the frame.
  const { snap } = await pageFrame(ctx.page);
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
    .map((n) => ({ n, d: editDistance(want, n.toLowerCase()) }))
    .filter(
      ({ n, d }) =>
        n.toLowerCase() !== want &&
        (d <= Math.max(2, Math.floor(want.length / 3)) ||
          n.toLowerCase().includes(want) ||
          want.includes(n.toLowerCase())),
    )
    .sort((x, y) => x.d - y.d)
    .slice(0, 3)
    .map(({ n }) => `"${n}"`);
  if (close.length)
    e.message = `${e.message}\nDid you mean ${close.join(' or ')}? Nothing on the page is named "${t.text}".`;
}

/** The desktop app a phrase with no context of its own acts in: the sentence's app, else the focused one. */
function appInFocus(ctx: RunCtx): App | undefined {
  return ctx.app ?? (ctx.pinnedFocus === undefined ? focusedApp(ctx.ti) : undefined);
}

/** Whether a phrase runs in a desktop app (runAction's rule): named with `in`, or an app is in focus. */
function runsInApp(a: StepAction, ctx: RunCtx): boolean {
  if (a.inApp) return true;
  return !a.inBrowser && !!appInFocus(ctx) && actsInApp(a);
}

/** Verbs a phrase can do inside a desktop app (anything else goes to the browser, or is an error). */
function actsInApp(a: StepAction): boolean {
  if (a.dialog) return true;
  switch (a.word) {
    case 'click':
    case 'middle-click':
    case 'shift-click':
    case 'control-click':
    case 'alt-click':
    case 'meta-click':
    case 'accept':
    case 'double-click':
    case 'right-click':
    case 'hover over':
    case 'clear':
    case 'enter':
    case 'paste':
    case 'select':
    case 'press':
    case 'scroll':
    case 'scroll up':
    case 'scroll down':
    case 'scroll left':
    case 'scroll right':
    case 'drag':
    case 'navigate to':
    case 'go back':
    case 'go forward':
    case 'reload the page':
      return !a.browserOp;
    case 'set':
      return !!a.target && a.saveAs === undefined && !a.browserOp && !a.clock;
    case 'in':
      return !!a.target && !a.contexts;
    case 'wait for':
      return !a.stepState && !a.download && !a.net;
    case 'ensure':
    case 'verify':
      return a.expect !== 'compare' && !a.kept;
    case 'save':
      return !!a.target && !a.passkey && !a.browserOp && !a.get;
    case 'switch to':
    case 'close':
      return a.kind === 'tab';
    default:
      return false;
  }
}

/** Run one phrase in a desktop app, through its driver (src/steps/ondriver.ts). */
async function runInApp(a: StepAction, app: App, ctx: RunCtx, state: DriverState): Promise<unknown> {
  let savedValue: unknown;
  try {
    await runAppPhrase();
  } catch (e) {
    // What the app looked like when the phrase failed: its accessibility outline and its window.
    const ti = ctx.ti;
    if (ti) {
      // An app with embedded web content: its pages are grafted into the failure's capture, so the
      // capture waits briefly for them.
      await (app.driver as { settleGraft?: (ms: number) => Promise<boolean> })
        .settleGraft?.(5000)
        .catch(() => false);
      const snap = await app.host.snap().catch(() => undefined);
      if (snap)
        await ti
          .attach(`app: ${app.name} (outline)`, {
            body: outline(snap, { max: 400, mode: 'full' }),
            contentType: 'text/plain',
          })
          .catch(() => {});
      const png = await app.driver.screenshot().catch(() => undefined);
      if (png) await ti.attach(`app: ${app.name}`, { body: png, contentType: 'image/png' }).catch(() => {});
      // The viewer: the window's picture with its accessibility tree drawn over it.
      if (snap && timelineOf(currentSettings()).viewer !== 'off') {
        const file = ti.outputPath('diagnosis', `viewer-${app.name.replace(/[^\w-]+/g, '_')}.html`);
        mkdirSync(dirname(file), { recursive: true });
        const picture = png ? `data:image/png;base64,${Buffer.from(png).toString('base64')}` : undefined;
        writeFileSync(
          file,
          maskText(viewerHtml(snap.file, { title: `${app.name}: the window at the failure`, picture })),
        );
        await ti
          .attach(`diagnosis: viewer (${app.name})`, { path: file, contentType: 'text/html' })
          .catch(() => {});
      }
    }
    throw e;
  }
  return savedValue;

  function runAppPhrase() {
    return phraseOnDriver(app.host, a, {
      mode: ctx.mode === 'human' ? 'human' : 'full',
      timeout: ctx.timeout,
      dialogWait: currentSettings().dialogWait,
      text: (v) => text(v),
      save: (_name, v, act) => {
        savedValue = v;
        saveIt(ctx, act, v);
      },
      state,
    });
  }
}

/**
 * Add a line to an error's message, and to its stack, which is what the test runner reports from
 * (Playwright reads the stack's first lines as the message).
 */
function addToError(e: Error, line: string, first = false): void {
  const old = e.message;
  // Right under the first line: long messages (a call log) are cut in records after a few lines.
  const [head, ...rest] = old.split('\n');
  e.message = first ? `${line}\n${old}` : [head, line, ...rest].join('\n');
  if (e.stack?.includes(old)) e.stack = e.stack.replace(old, e.message);
  else if (e.stack)
    e.stack = `${e.stack.split('\n')[0]}\n${line}\n${e.stack.split('\n').slice(1).join('\n')}`;
}

const networkCauses = new WeakMap<object, string>();

/** Name a certificate or proxy error as the root cause; later failures in the test point back to it. */
function flagNetworkCause(e: Error, ctx: RunCtx): void {
  const key = (ctx.ti ?? ctx.page) as object | undefined;
  const rc = networkRootCause(e.message, currentSettings().network);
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

/** The text of a gesture (phrases joined by ->), kept on its first phrase. */
const gestureText = new WeakMap<StepAction, string>();

function phraseText(a: StepAction): string {
  const g = gestureText.get(a);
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
  const t = JSON.stringify(v);
  return t === undefined || t.length <= 200 ? v : { size: t.length };
}

/**
 * Every phrase gives back a value that fits it: a check true or false,
 * a save what it saved, an element action the element (a short reference, never a copy), a get
 * what it collected. The full value is kept until the next phrase ({{it}}, a bare "save as"); the
 * phrase's light record (status, time, a small value) goes to the run log.
 */
/** Every text a phrase holds (its values, inputs, nested descriptions), for the names its templates read. */
function phraseStrings(x: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 8) return out;
  if (typeof x === 'string') {
    if (hasReference(x)) out.push(x);
  } else if (Array.isArray(x)) for (const v of x) phraseStrings(v, out, depth + 1);
  else if (x && typeof x === 'object')
    for (const v of Object.values(x as Record<string, unknown>)) phraseStrings(v, out, depth + 1);
  return out;
}

/**
 * A phrase runs with the async definitions it names worked out first and held for it (a `where`
 * entry that is an async function, a subflow, works in steps): the runner's resolves are
 * synchronous, so each async definition among the names the phrase's templates read is settled
 * before the phrase and gives that one value for the whole phrase.
 */
async function runPhrase(a: StepAction, ctx: RunCtx, run: () => Promise<unknown>): Promise<unknown> {
  const names = phraseStrings(a).flatMap(referenceRoots);
  if (names.length) await workOutFused(names, ctx);
  const release = names.length ? await holdDefinitions(names) : undefined;
  try {
    return await runPhraseHeld(a, ctx, run);
  } finally {
    release?.();
  }
}

/**
 * The built-in profile tree's branch for where a phrase runs: a desktop app reads
 * global, desktop and this system's profile; a page global, browser and its browser's.
 */
function treePlaceOf(ctx: RunCtx): void {
  try {
    if (ctx.app) setActiveBranch({ kind: 'desktop', os: process.platform });
    else if (ctx.page) {
      const name = ctx.page.context?.().browser?.()?.browserType?.().name?.();
      setActiveBranch({ kind: 'browser', ...(name ? { browser: name } : {}) });
    }
  } catch {
    // a page without a browser object (a stand-in): the branch stays
  }
}

/**
 * The level in force for a phrase here (intrusiveness.steps) and the level it needs: its driver's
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

async function runPhraseHeld(a: StepAction, ctx: RunCtx, run: () => Promise<unknown>): Promise<unknown> {
  const t0 = Date.now();
  // The change in Chrome's counters across the phrase, at the deep and trace log depths.
  const counting = await startPhraseCounters(ctx.page ?? currentPage()).catch(() => undefined);
  const countersNow = async () => {
    const c = await counting?.finish().catch(() => undefined);
    return c ? { counters: c } : {};
  };
  treePlaceOf(ctx);
  noteCoreOverrides();
  openedNow = [];
  watchLoads(ctx.page);
  newMoment();
  if (!inTrigger.getStore()) {
    const { triggers } = triggersInForce();
    const items = Object.values(triggers).filter((t) => t !== 'off');
    // Before its first phrase a step has no page of its own yet: the test's page is the one.
    if (items.length)
      await notePhraseStart(
        ctx.ti,
        ctx.page ?? currentPage(),
        items.some((t) => (t as { on?: string }).on === 'page load'),
      );
  }
  // Live reserved objects the step reads are worked out again (within their cache) before each phrase.
  if (ctx.sentence && /\$[A-Z]/.test(ctx.sentence))
    await refreshReserved(ctx.sentence, currentSettings().liveCache);
  let r: unknown;
  let status = 'passed';
  // Hooks before the phrase: by default, the page an element action acts on is kept first, as a
  // frame of the run record, for picture mode.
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
  const kit = phraseKit(a, ctx);
  // The level the phrase runs at (the setting in force for steps) and the level it needs.
  const level = phraseLevel(a, ctx);
  await runHooks('beforePhrase', hookInfo({}), kit);
  ctx.acted = undefined;
  const softBefore = outcome().soft;
  try {
    mayRun(`"${phraseText(a)}"`, level.needs, level.reach);
    r = await run();
    // After a step on an element, its keys are taken again where it is now.
    if (ctx.acted && isHeld(ctx.acted)) {
      const to = (a as { to?: Target }).to;
      const drop =
        a.word === 'drag' && to && !('it' in to) ? await findOne(to, ctx).catch(() => undefined) : undefined;
      await retake(ctx.acted, drop);
    }
    // A check that failed softly: the test carries on, so the page is kept as it is now.
    if (isCheck(a) && ctx.ti && outcome().soft > softBefore) {
      const kept = await keepSoftCopy(ctx.ti, ctx.page);
      if (kept)
        recordEvent({
          type: 'log',
          level: 'info',
          msg: `soft failure: the page at that moment is kept as frame ${kept} of the run record`,
        });
    }
    // What the browsers look like may have changed: $BROWSERS and $BROWSER are read afresh next time.
    staleReserved(['BROWSERS', 'BROWSER', 'APPS', 'APP']);
    // A page the phrase opened is watched from now on (and its loads counted, for triggers).
    await watchPage(ctx.ti, ctx.page);
    watchLoads(ctx.page);
    // The change log, for checks about the past.
    await recordChanges(ctx.page);
    await canvasTextHere(ctx.page);
  } catch (e) {
    // A failed check inside softly() (or a "softly" sentence) is recorded; the steps go on.
    if (isCheck(a) && isSoft()) {
      softFail(e as Error);
      // The test carries on: the page is kept as it is now, and any digging happens on that frame.
      const kept = await keepSoftCopy(ctx.ti, ctx.page);
      if (kept)
        recordEvent({
          type: 'log',
          level: 'info',
          msg: `soft failure: the page at that moment is kept as frame ${kept} of the run record`,
        });
      r = false;
      status = 'soft-failed';
    } else {
      recordEvent({
        type: 'phrase',
        phrase: phraseText(a),
        status: 'failed',
        level: level.reach.level,
        needs: level.needs,
        ms: Date.now() - t0,
        ...(await countersNow()),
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
              profileSections().causes,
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
      setIt(undefined);
      // The element the phrase was acting on: what listens to it, when the recording is on.
      // Reading its listeners marks the element: diagnosis that may reach anything after a hard failure.
      if (reaches(reachOf('hardFailure').level, 'anything')) {
        const acted = ctx.acted ?? (await meantElement(a, ctx).catch(() => undefined));
        if (acted) await noteFailingElement(ctx.ti, ctx.page, acted);
      }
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
  // The viewer after each page interaction, when the block asks for it (timeline.viewer: steps).
  if (timelineOf(currentSettings()).viewer === 'steps' && ctx.ti && ctx.page && movesOnPage(a))
    await attachStepViewer(ctx.ti, ctx.page, phraseText(a));
  // Hooks after the phrase: by default, a screenshot after each page interaction.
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
  await fireTriggers('phrase', kit);
  if (r === undefined && actsOnElement(a) && a.target && ctx.prev)
    r = { element: actedOnWords(a), locator: String(ctx.prev) };
  setIt(r);
  const value = lightValue(r);
  recordEvent({
    type: 'phrase',
    phrase: phraseText(a),
    status,
    level: level.reach.level,
    needs: level.needs,
    ms: Date.now() - t0,
    ...(value === undefined ? {} : { value }),
    ...(await countersNow()),
  });
  return r;
}

/** Run every action of a plan in order; dialog phrases are armed before the actions they follow. */

/**
 * Context phrases in a list (in A, and not in B; under the "Total" Text): where the phrases after
 * them look. An area is a scope of the frame finder (several joined by and: any of them; by or:
 * the first that is there); a place (under, above, near) is a relation each description gets; an
 * area or a place with not is a relation no match may have. Nothing is written into the page.
 */
async function applyContexts(list: NonNullable<StepAction['contexts']>, ctx: RunCtx): Promise<void> {
  const areas: { q: Query; loc: Locator }[] = [];
  const placed: Description['context'] = [];
  const apart: Description['context'] = [];
  let by = list.by;
  for (const item of list.items) {
    const l = listOf(item.target);
    const targets = l ? l.items : [item.target!];
    if (l && list.items.length === 1) by = l.joined === 'or' || l.quantifier === 'any' ? 'or' : 'and';
    for (const x of targets) {
      // The anchor is there (waited for as any step waits), or the context fails here. A place is
      // only where to look: what covers it does not matter.
      const loc = await findPlace(x, ctx);
      const d: Description | undefined = 'it' in x ? undefined : (x as Description);
      if (item.relation) {
        if (!d) throw new PbError('E_INPUT', `"${item.relation} it" needs a description of what it is`);
        const c = { rel: item.relation === 'under' ? ('below' as const) : item.relation, target: d };
        (item.not ? apart : placed).push(c);
        continue;
      }
      if (item.not) {
        if (!d) throw new PbError('E_INPUT', '"not in it" needs a description of what it is');
        apart.push({ rel: 'in', target: d });
        continue;
      }
      const now = await nodeNow(loc);
      const { find, t: own } = await finderFor(ctx, x);
      areas.push({ q: d ? find.words(own) : `ref=${now?.node.ref}`, loc });
    }
  }
  ctx.prev = undefined;
  ctx.at = {
    ...ctx.at,
    prev: undefined,
    with: [...(ctx.at.with ?? []), ...placed],
    apart: [...(ctx.at.apart ?? []), ...apart],
  };
  if (!areas.length) return;
  const one = by === 'or' ? areas[0] : areas.length === 1 ? areas[0] : undefined;
  ctx.root = (one ?? areas[0]).loc;
  ctx.at.scope = one
    ? one.q
    : { op: 'or', args: areas.map((x) => (typeof x.q === 'string' ? parseQuery(x.q) : x.q)) };
}

/** An inline if's condition: a value by its rule, or a check that passes or fails at once. */
/** A check run by its doer on this page (`checks.ts`), as `ensure` or `verify` runs it. */
function checked(a: StepAction, ctx: RunCtx): Promise<unknown> {
  return doerOf(a)!(a, kitOf(ctx));
}

/** A check that did not hold (it failed, or what it names is not there), not a broken one. */
function failedCheck(e: unknown): boolean {
  const code = (e as PbError).code;
  return code === 'E_ASSERT' || code === 'E_TIMEOUT' || code === 'E_NOT_FOUND' || code === 'E_STALE_REF';
}

/** Does a condition hold now, on a page (the one rule, `holds` in `loop.ts`). */
function conditionHolds(a: StepAction, ctx: RunCtx): Promise<boolean> {
  return holds(a, PAGE_SIDE, ctx);
}

/** For a line ending `if …:` or `else …:`: whether a branch of that if was taken, by the scope its lines are in. */
const ifTaken = new WeakMap<object, boolean>();

/** Each phrase's place in its sentence (from 1), for hooks: conditions (if, else) are not phrases. */
const phrasePos = new WeakMap<StepAction, { index: number; count: number }>();

async function runActions(actions: StepAction[], ctx: RunCtx): Promise<unknown> {
  applyUser(ctx);
  if (actions[0] && !phrasePos.has(actions[0])) {
    const real = actions.filter((x) => x.word !== 'if' && x.word !== 'else');
    for (const [i, x] of real.entries()) phrasePos.set(x, { index: i + 1, count: real.length });
  }
  return runPlan(actions, PAGE_SIDE, ctx);
}

/** The page's side of the one loop (`loop.ts`): how a phrase, a condition and a set are done here. */
const PAGE_SIDE: LoopSide<RunCtx> = {
  async phrase(a, ctx) {
    // return: the value given back (what the evaluator reads, or a value as written).
    if (a.word === 'return') {
      const r = await runAction(a, ctx);
      setIt(r);
      return r;
    }
    return runPhrase(a, ctx, () => inHumanMode(a, ctx));
  },
  reading(a, ctx) {
    // A condition reads like any phrase, at the level in force for steps.
    const level = phraseLevel(a, ctx);
    mayRun(`"${said(a)}"`, level.needs, level.reach);
  },
  async check(cond, ctx) {
    // A lexicon check (`"A-1" is not blank`) is that check. It does not hold is false; a broken
    // check (an unknown state) is still an error.
    if (cond.lex?.check) {
      try {
        const look: RunCtx = { ...ctx, timeout: currentSettings().conditionLook };
        await runAction({ ...cond, word: word('ensure') }, look);
        // `them` after `then` is what the condition found.
        if (look.prev) ctx.prev = look.prev;
        return true;
      } catch (e) {
        if (e instanceof PbError && e.code === 'E_ASSERT') return false;
        throw e;
      }
    }
    await preResolve(cond, ctx);
    try {
      // A quick look, not a wait: the "condition look" setting (250 ms by default). `it` after
      // `then` is the condition's thing, so what the check found stays on this context.
      const look: RunCtx = { ...ctx, timeout: currentSettings().conditionLook };
      await checked({ ...cond, word: word('ensure') }, look);
      if (look.prev) ctx.prev = look.prev;
      return true;
    } catch (e) {
      // A failed check is a false condition; a broken one (an unknown category, a bad value) is an error.
      if (failedCheck(e)) return false;
      throw e;
    }
  },
  attempt: (a, ctx, quick) =>
    runPhrase(a, ctx, () => runAction(a, quick ? { ...ctx, timeout: currentSettings().conditionLook } : ctx)),
  truth(a) {
    const v = resolve(a.value ?? '');
    const unfilled = takeHoles();
    if (a.truth === 'resolved') return !unfilled.length;
    switch (a.truth ?? 'true') {
      case 'false':
        return !truthy(v);
      case 'value':
        return hasValue(v);
      case 'novalue':
        return !hasValue(v);
      default:
        return truthy(v);
    }
  },
  soft: (err) => softFail(err),
  decided(a, holds, ms, ctx) {
    recordEvent({ type: 'condition', text: said(a), holds });
    // The condition is a phrase of its own: the live sweep and the log view light it like any.
    const level = phraseLevel(a, ctx);
    recordEvent({
      type: 'phrase',
      phrase: said(a),
      status: 'passed',
      level: level.reach.level,
      needs: level.needs,
      ms,
      value: holds,
    });
  },
  passedOver(_a, ctx, yes) {
    ctx.skippedLast = yes;
  },
  enter: (ctx) => ({ ...ctx }),
  leave(ctx, inner) {
    ctx.skippedLast = inner.skippedLast;
    // What the group changed beyond its own context (a tab switched to, an app) stays.
    ctx.page = inner.page;
    ctx.session = inner.session;
    ctx.app = inner.app;
  },
  keep: (name, v) => data.set(name, v),
  async guard(how, fn) {
    const g = await guarded(how, fn);
    return { ok: g.ok, value: g.value };
  },
  async eachContext(many, ctx, rest) {
    await forEachItem(
      targetLabel({ ...many, every: true, plural: false }),
      { need: 'any', context: true },
      () => {
        const r = eachRoot.getStore();
        return rest({
          ...ctx,
          prev: undefined,
          root: r?.loc ?? ctx.root,
          at: { ...ctx.at, prev: undefined, ...(r?.scope ? { scope: r.scope } : {}) },
        });
      },
      ctx,
    );
  },
  async repeatEach(a, ctx, body) {
    const e = a.each!;
    if (e.need === 'no') {
      // for no Row: runs nothing: the no-action label.
      noActionLabel(a, 'no');
      return;
    }
    await forEachItem(
      a.lex?.query?.kind === 'thing' ? a.lex.query : e.what,
      { need: e.need, context: e.context || !!e.as, shown: e.what },
      async (item) => {
        if (e.as) await namedStore(e.as, item, { what: e.what, loc: eachRoot.getStore()?.loc });
        return body?.(ctx);
      },
      ctx,
    );
  },
  pass: (k) => data.set('$loop', k),
  inBody: (ctx) => {
    const r = eachRoot.getStore();
    return {
      ...ctx,
      nested: undefined,
      prev: r?.loc,
      root: r?.loc ?? ctx.root,
      at: { ...ctx.at, ...(r?.scope ? { scope: r.scope, prev: r.scope } : {}) },
    };
  },
  nested: (ctx) => (ctx.nested ? () => Promise.resolve(ctx.nested!()) : undefined),
  async ahead(a, next, ctx) {
    // "click X, then wait for the download / the request to ...": start waiting before the click.
    if (!(a.download || a.net === 'await') && (next.download || next.net === 'await'))
      armed.set(next, armWait(next, ctx));
    // "click X and accept the Dialog" on a page: the page's handler is armed before the click, and
    // answers the dialog the moment it opens. In a desktop app the dialog is a window in the app's
    // tree, and the dialog phrase answers it there.
    if (!next.dialog || a.dialog || runsInApp(a, ctx)) return false;
    await pageForActor(next.actor ? next : a, ctx);
    if (ctx.session)
      ctx.session.armed = {
        action: next.dialog,
        text: next.value !== undefined ? text(next.value) : undefined,
      };
    return true;
  },
  async gesture(group, ctx) {
    const odd = group.find((x) => !actsOnElement(x) && !isGesture(x));
    if (odd)
      throw new PbError('E_INPUT', `"${phraseText(odd)}" cannot be part of a gesture joined by ->`, {
        possibleCause:
          'this may be because an arrow joins only actions on the page (move, hover, click, drag, press, type); other phrases join with a comma or a semicolon',
      });
    const a = group[0];
    // One unit in the run log, with the snapshot before and after it.
    gestureText.set(a, group.map((x) => phraseText(x)).join(' -> '));
    const r = await runPhrase(a, ctx, async () => {
      let v: unknown;
      for (const x of group) v = await inHumanMode(x, ctx);
      return v;
    });
    recordEvent({ type: 'gesture', phrases: group.length, text: gestureText.get(a) });
    return r;
  },
  async after(a, next, ctx) {
    if (a.nameAs) await nameFound(a, ctx);
    await betweenPhrases(a, next, ctx);
  },
  times: (t) => convert(resolveTimes(t), 'times') as number,
  stop: stopIfTold,
};

/**
 * Read a step (the bare template form): as written first, where a bare {{x}} stands as a
 * value; when that does not read, the bare forms are filled in (the data side's fillWildcards) and
 * the step is read from the filled text, so a bare {{x}} can stand for a word (`click {{which}}
 * Button`, `is {{not}} checked`). Filled when the step runs, never at a save check.
 */
/**
 * Given lines: `given "x" is <thing>` runs nothing. It waits here, per scope, for the next ordinary
 * step in the same scope, which takes it into its own definitions (its `defines`), worked out lazily
 * when something uses it; several given lines stack onto that one step.
 */
const pendingFused = new WeakMap<Scope, Record<string, unknown>>();
/** A given thing: the find it does when a step first uses its name. */
const fusedFinds = new WeakMap<object, { name: string; action: StepAction }>();
/** Given things being worked out now (a find that names itself does not loop). */
const fusedWorking = new Set<string>();

/** The definition a given line makes: a value given back when used, or a thing found when used. */
function fusedDefinition(a: StepAction): unknown {
  const d = a.define!;
  if (d.value !== undefined) {
    const value = d.value;
    return () => {
      recordEvent({ type: 'definition', name: d.name, worked: true });
      return value;
    };
  }
  const fn = () => {
    throw new PbError('E_INPUT', `"${d.name}" names a thing, found when a step uses {{${d.name}}}`, {
      possibleCause:
        'this may be because the name was read outside a step (a thing is found by the step that uses it)',
    });
  };
  fusedFinds.set(fn, { name: d.name, action: { ...a, define: undefined } });
  return fn;
}

/** A given line: it runs nothing, it adds a definition for the next step. */
function addFused(a: StepAction, sentence: string): undefined {
  const d = a.define!;
  recordEvent({ type: 'definition', sentence, name: d.name });
  const def = { [d.name]: fusedDefinition(a) };
  pendingFused.set(data.scope, { ...(pendingFused.get(data.scope) ?? {}), ...def });
  return undefined;
}

/**
 * Whenever lines: each is one trigger. A line with steps nested beneath it is a whenever block: its
 * trigger and those of the whenever lines just above it (fused into the block) are watched only
 * while those steps run. A line with nothing nested stands on its own scope (as in a profile's body,
 * where it reaches wherever the profile is in force) until the next whenever line in the same scope
 * takes it into its block.
 */
const pendingWhenever = new WeakMap<Scope, { name: string; rows: ReturnType<typeof rowsOf> }[]>();

/** The hooks or trigger a whenever row puts in force. */
function rowsOf(row: WheneverRow): { hooks?: HooksPatch; triggers?: Triggers } {
  const moment = (WHENEVER_ON.find((x) => x.on === row.on) as { hook?: string } | undefined)?.hook as
    | keyof HooksPatch
    | undefined;
  if (moment) return { hooks: { [moment]: { [row.name]: { step: row.step } } } as HooksPatch };
  const opts = {
    ...(row.once ? { once: true } : {}),
    ...(row.gap !== undefined ? { gap: row.gap } : {}),
    ...(row.delay !== undefined ? { delay: row.delay } : {}),
  };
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
  then?: (result: unknown) => unknown | Promise<unknown>,
): Promise<unknown> {
  recordEvent({ type: 'whenever', sentence, on: row.on });
  const here = data.scope;
  const rows = rowsOf(row);
  if (!then) {
    setRows(here, rows);
    pendingWhenever.set(here, [...(pendingWhenever.get(here) ?? []), { name: row.name, rows }]);
    return undefined;
  }
  const above = pendingWhenever.get(here) ?? [];
  pendingWhenever.delete(here);
  takeRows(
    here,
    above.map((a) => a.name),
  );
  const n = above.length + 1;
  return step(`whenever: ${n} trigger${n === 1 ? '' : 's'}`, async () => {
    const block = data.scope;
    const all = [...above.map((x) => x.rows), rows];
    for (const a of all) setRows(block, a);
    const placed = all.flatMap((a) =>
      Object.entries(a.triggers ?? {}).flatMap(([name, item]) => (item === 'off' ? [] : [{ name, item }])),
    );
    // Its dialog answers and its test-time watchdogs run alongside the block's steps, and end with it.
    const stopAnswering = answerWhileBlock(placed);
    const dogs = placed.filter((x) => x.item.on === 'test time');
    if (dogs.length) watchTriggers(block, dogs, info());
    try {
      return await then(undefined);
    } catch (e) {
      // A test-time watchdog of this block stopped it: its step runs as the cleanup, and the test goes on.
      if (e instanceof TriggerStop && e.scope === block && e.item.cleanup) {
        recordEvent({ type: 'trigger', name: e.trigger, on: e.item.on, stopped: true });
        await pb(e.item.cleanup);
        return undefined;
      }
      throw e;
    } finally {
      stopAnswering();
      unwatchStep(block);
    }
  });
}

/** The given lines waiting for the next ordinary step in the current scope, taken once. */
function takeFused(): Record<string, unknown> | undefined {
  const p = pendingFused.get(data.scope);
  if (p) pendingFused.delete(data.scope);
  return p;
}

/**
 * Work out the given things a phrase names, before it runs: each is found then, through
 * the normal find path, and named in the scope that holds the definition, so the step and its
 * nested steps read it as any named element from then on.
 */
async function workOutFused(names: string[], ctx: RunCtx): Promise<void> {
  for (const n of new Set(names)) {
    for (let s: Scope | undefined = data.scope; s; s = s.parent) {
      if (s.values.has(n)) break;
      const def = scopeDefinition(s, n);
      if (!def) continue;
      const f = fusedFinds.get(def.fn);
      if (!f || fusedWorking.has(n)) break;
      fusedWorking.add(n);
      try {
        await runInScope(s, () => runActions([{ ...f.action, nameAs: { name: n } }], ctx));
        recordEvent({ type: 'definition', name: n, worked: true });
      } finally {
        fusedWorking.delete(n);
      }
      break;
    }
  }
}

function readStep(sentence: string): ReturnType<typeof parseSentence> {
  try {
    return parseSentence(sentence);
  } catch (e) {
    if (!hasReference(sentence)) throw e;
    const f = fillWildcards(sentence);
    if (!f.filled.length || f.text === sentence) throw e;
    recordEvent({ type: 'deep', kind: 'fill', msg: `${sentence} -> ${f.text}` });
    // When the filled text does not read either, the step's own reading error is the one to show.
    try {
      return parseSentence(f.text);
    } catch {
      throw e;
    }
  }
}

/** A number of times: a number, {{n}}, or a count ("Rows count"). */
function resolveTimes(t: string): unknown {
  const s = t.trim();
  if (/^\d+$/.test(s)) return Number(s);
  return resolve(hasReference(s) ? s : `{{${s}}}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The page adapter for the lexicon's evaluator, over this phrase's context. */
function lexEvaluator(ctx: RunCtx): Evaluator<PageNode | import('../lexicon/index.ts').DataNode> {
  const adapter = pageAdapter({
    async find(d, within) {
      const { find, host } = await finderFor(ctx, d);
      if (within) {
        const q: Query = { op: 'within', scope: parseQuery(`ref=${within.node.ref}`), inner: thingQuery(d) };
        return (await find.matchAll(within.snap, q)).map((node) => ({ snap: within.snap, node }));
      }
      const snap = await host.snap();
      return (await find.matchAll(snap, find.words(d))).map((node) => ({ snap, node }));
    },
    it: async () => (ctx.prev ? nodeNow(ctx.prev) : undefined),
  });
  // Data elements answer beside the page's: a query can mix them.
  return new Evaluator(withData(adapter), {
    emptyEvery: currentSettings().emptyEvery ?? 'fail',
    modifier: currentSettings().comparison ?? DEFAULT_MODIFIER,
    profiles: profilesNow(),
    warn: (msg) => {
      // A step retried while it waits asks the same again: each warning is logged once a while.
      const now = Date.now();
      if ((warnedAt.get(msg) ?? 0) > now - 10_000) return;
      warnedAt.set(msg, now);
      if (warnedAt.size > 500) warnedAt.clear();
      recordEvent({ type: 'log', level: 'warn', msg });
    },
  });
}
/** When each evaluator warning was last logged. */
const warnedAt = new Map<string, number>();

/**
 * The profiles in force for definitions: the built-in profile tree's branch, the
 * platform profiles switched on, then the project's profile and its parents (`Pega/Claims`).
 */
// A profile's own value types apply where it is in force.
useProfilesInForce(() => {
  try {
    return profilesNow();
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
function profilesNow(): string[] {
  const p = (currentSettings().profile ?? '').split(/[\\/]/).filter(Boolean);
  return [...activeBranch(), ...packsNow(), ...p.map((_, i) => p.slice(0, i + 1).join('/'))];
}

/** Whether a check word is soft (verify) or hard (ensure): its definition, which a profile can override. */
/**
 * `as "d"` at the end of a phrase: the thing the phrase found goes into the
 * step's map under the name, the way a loop's `as` stores its member. It is the nearest thing before
 * the name: the last thing a relation leads to (`click the Link in the Row as "r"`: the Row the Link
 * is in), or the phrase's own thing when there is no relation or the thing was in parentheses.
 */
async function nameFound(a: StepAction, ctx: RunCtx): Promise<void> {
  const { name, whole } = a.nameAs!;
  const none = (what: string) =>
    new PbError(
      'E_NOT_FOUND',
      `as ${JSON.stringify(name)}: ${what} was not found, so there is nothing to name`,
    );
  if (a.lex) {
    const top = a.lex.check ? a.lex.check.subject : a.lex.query;
    if (!top || top.kind !== 'thing')
      throw new PbError('E_INPUT', `as ${JSON.stringify(name)} names a thing, and "${said(a)}" has none`);
    const ev = lexEvaluator(ctx);
    const plain = (t: LexThing): LexThing => ({ ...t, quant: undefined, count: undefined, test: undefined });
    let thing = top as LexThing;
    let node = (await ev.nodes(plain(thing)))[0];
    if (!node) throw none(said(a));
    while (!whole) {
      // The last relation of the thing, when it leads to another thing: that one is nearer.
      const f = thing.filters[thing.filters.length - 1];
      if (!f || f.kind !== 'couple' || f.object.kind !== 'thing' || f.not) break;
      const inner = f.object;
      let hit: typeof node | undefined;
      for (const m of await ev.nodes(plain(inner)))
        if (await ev.couple(node, f.word, { kind: 'fixed', nodes: [m] }, undefined)) {
          hit = m;
          break;
        }
      if (!hit) throw none(namedWords(a));
      node = hit;
      thing = inner;
    }
    if (node instanceof DataNode) {
      data.set(name, node.value);
      return;
    }
    await namedStore(name, node, {
      what: namedWords(a),
      loc: await holdFound(ctx, node as PageNode),
    });
    return;
  }
  const t = a.target;
  if (!t || 'it' in t || listOf(t))
    throw new PbError('E_INPUT', `as ${JSON.stringify(name)} names a thing, and "${said(a)}" has none`);
  const d = t as Description;
  // A context phrase made its thing the place the next phrases look in; anything else left it in prev.
  const own = a.word === 'in' ? ctx.root : (ctx.prev ?? (await findOne(d, ctx)));
  if (!own) throw none(namedWords(a));
  const last = d.context[d.context.length - 1];
  if (whole || !last || a.word === 'in') {
    await namedStore(name, own, { what: namedWords(a), loc: own });
    return;
  }
  if (last.rel !== 'in' && last.rel !== 'contains')
    throw new PbError(
      'E_UNSUPPORTED',
      `as ${JSON.stringify(name)} after "${last.rel} ..." is not built yet`,
      {
        possibleCause: `this may be because the name goes to the nearest thing, the one after "${last.rel}"; parentheses round the first thing name that one (click (the Link ${last.rel} the Row) as "${name}"), and a line of its own names the other`,
      },
    );
  // The thing the description placed it by: the one that holds it (in), or that it holds (contains).
  const at = await nodeNow(own);
  const set = await foundSet({ ...(last.target as Description), every: true } as Description, {
    ...ctx,
    prev: undefined,
  });
  const mine = at && set.snap.byRef.get(at.node.ref);
  for (const [k, n] of set.nodes.entries()) {
    const joined =
      !!mine && n !== mine && (last.rel === 'in' ? n.el.contains(mine.el) : mine.el.contains(n.el));
    if (joined) {
      await namedStore(name, set.locs[k], { what: namedWords(a), loc: set.locs[k] });
      return;
    }
  }
  throw none(namedWords(a));
}

/**
 * The words of what `as "name"` names, written by the grammar from the step's reading: what the
 * named element's description is, read again by `.query`.
 */
function namedWords(a: StepAction): string {
  const node = namedThing(a, stepEngine());
  if (!node)
    throw new PbError(
      'E_INPUT',
      `as ${JSON.stringify(a.nameAs?.name)} names a thing, and "${said(a)}" has none`,
    );
  return writeNode(stepEngine(), node);
}

/**
 * The words of the element a step acted on, as the grammar writes the step's object (`the Logged
 * Button`); a thing the step names otherwise, by its label.
 */
function actedOnWords(a: StepAction): string {
  const act = a.reading?.action as { obj?: unknown } | undefined;
  const obj = act && typeof act === 'object' ? act.obj : undefined;
  if (!obj || typeof obj !== 'object' || !('is' in obj)) return targetLabel(a.target);
  try {
    return writeNode(stepEngine(), obj as Parameters<typeof writeNode>[1]);
  } catch {
    // A piece the grammar has no wording for alone: the thing's label.
    return targetLabel(a.target);
  }
}

function softCheck(word?: string): boolean {
  const w = word ?? 'ensure';
  const d = definitionOf('acting', w, { profiles: profilesNow() });
  return d ? d.def.soft : w === 'verify';
}

const notedOverrides = new Set<string>();
/** An override of a core word (every, any, no, ensure, verify) is noted in the run log once. */
function noteCoreOverrides(): void {
  for (const m of coreOverrides({ profiles: profilesNow() }))
    if (!notedOverrides.has(m)) {
      notedOverrides.add(m);
      recordEvent({ type: 'log', level: 'warn', msg: m });
    }
}

/** The verbs whose slot is a value to read, not an element to act on. */
/** The words whose value the evaluator reads (a save, a log at any level, a get, a return). */
const readsValue = (a: StepAction): boolean =>
  a.level !== undefined || a.word === 'save' || a.word === 'get' || a.word === 'return';

/** What an evaluator operand reads to: one value, a list of values, the elements found, or a count. */
async function runLexOperand(q: import('../lexicon/index.ts').Operand, ctx: RunCtx): Promise<unknown> {
  const items = await lexEvaluator(ctx).set(q);
  const values = items.flatMap((x) => ('value' in x ? [x.value] : []));
  if (!values.length && items.length)
    return items.map((x) => ('node' in x ? (x.node as { loc?: unknown }).loc : undefined));
  if (values.length !== items.length) return items.length;
  const many = (q.kind === 'of' && !q.first) || (q.kind === 'thing' && (q.plural || q.quant === 'every'));
  return many ? values : values[0];
}

/**
 * A phrase in the locked grammar, run by the lexicon's evaluator: a check tallies
 * its members (every, any, no, the empty set), again and again until it passes or the wait time is
 * up; an action finds its members and runs on each, as "it".
 */
async function runLex(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const lx = a.lex!;
  const ev = lexEvaluator(ctx);
  const end = Date.now() + (ctx.timeout ?? currentSettings().waitTime ?? 5000);
  if (isCheck(a) && lx.check) {
    let r = await ev.check(lx.check.subject, lx.check.claim);
    while (!r.pass && Date.now() < end) {
      await sleep(200);
      r = await ev.check(lx.check.subject, lx.check.claim);
    }
    recordEvent({ type: 'condition', text: said(a), holds: r.pass });
    if (r.pass) {
      // What it found holding is `it` and `them` for the phrase after.
      const found = r.held.flatMap((x) =>
        'node' in x && !(x.node instanceof DataNode) ? [x.node as PageNode] : [],
      );
      if (found.length) setThem(ctx, await Promise.all(found.map((n) => holdFound(ctx, n))));
      return true;
    }
    const err = new PbError(
      'E_ASSERT',
      r.empty === 'fail'
        ? `${said(a)}: nothing was found, and every needs at least one`
        : `${said(a)}: it holds for ${r.passed} of ${r.members}`,
      r.empty === 'fail'
        ? {
            possibleCause:
              'this may be because the set is empty; the emptyEvery setting can lower this, or "any" allows none',
          }
        : undefined,
    );
    if (softCheck(a.word)) {
      softFail(err);
      return false;
    }
    throw err;
  }
  if (a.word === 'drag' && lx.to) return runLexDrag(a, ctx, ev, end);
  const q = lx.query!;
  let t = await ev.targets(q);
  // An action waits for its members to appear, as Playwright's actions do.
  while (!t.items.length && !t.noAction && Date.now() < end) {
    await sleep(200);
    t = await ev.targets(q);
  }
  if (t.noAction) {
    noActionLabel(a, t.noAction);
    return undefined;
  }
  if (!t.items.length)
    throw new PbError('E_NOT_FOUND', `${said(a)}: nothing was found`, {
      possibleCause: 'this may be because nothing on the page matches the description yet',
    });
  let r: unknown;
  for (const it of t.items) {
    if (!('node' in it) || it.node instanceof DataNode)
      throw new PbError('E_INPUT', `${said(a)}: a value cannot be acted on`);
    r = await runAction(
      { ...a, lex: undefined, target: { it: true } },
      { ...ctx, prev: await holdFound(ctx, it.node as PageNode) },
    );
  }
  return r;
}

/**
 * drag with locked-grammar queries on both sides: each member of the object is
 * dragged to the destination; a quantified destination (`to every Panel`) takes each one in turn
 * (the one quantified slot rule keeps the other side to one element), a plain one its first match.
 */
async function runLexDrag(
  a: StepAction,
  ctx: RunCtx,
  ev: ReturnType<typeof lexEvaluator>,
  end: number,
): Promise<unknown> {
  const lx = a.lex!;
  const settle = async (q: NonNullable<typeof lx.query>) => {
    let t = await ev.targets(q);
    while (!t.items.length && !t.noAction && Date.now() < end) {
      await sleep(200);
      t = await ev.targets(q);
    }
    return t;
  };
  const from = await settle(lx.query!);
  const to = await settle(lx.to!);
  if (from.noAction || to.noAction) {
    noActionLabel(a, (from.noAction ?? to.noAction)!);
    return undefined;
  }
  if (!from.items.length || !to.items.length)
    throw new PbError(
      'E_NOT_FOUND',
      `${said(a)}: ${from.items.length ? 'no destination' : 'nothing to drag'} was found`,
      {
        possibleCause: 'this may be because nothing on the page matches the description yet',
      },
    );
  const each = lx.to!.kind === 'thing' && lx.to!.quant !== undefined;
  const dests = each ? to.items : to.items.slice(0, 1);
  const nodes = (xs: typeof from.items) =>
    Promise.all(
      xs.map((x) => {
        if (!('node' in x) || x.node instanceof DataNode)
          throw new PbError('E_INPUT', `${said(a)}: a value cannot be dragged`);
        return holdFound(ctx, x.node as PageNode);
      }),
    );
  const srcs = await nodes(from.items);
  const tos = await nodes(dests);
  for (const s of srcs)
    for (const d of tos) {
      const here = { ...ctx, prev: s };
      const surface = surfaceOf(here);
      await surface.each(a, { it: true }, (from) => surface.drag(from, d, pathOf(a)));
    }
  return undefined;
}

/**
 * Human mode as a setting. It covers everything that
 * touches the screen: finding, checking and acting on elements. "human, strict" (the default):
 * a step that cannot see its element fails. "human with fallback": that step runs in full mode
 * instead, with a warning in the log. "full": full mode throughout. A project's playblocksMode or
 * a step's own mode still decides when given.
 */
async function inHumanMode(a: StepAction, ctx: RunCtx): Promise<unknown> {
  // Named under the hood: allowed in human mode, and noted in the run log.
  const hood = ctx.mode === 'human' ? underTheHood(a) : undefined;
  if (hood)
    recordEvent({ type: 'log', level: 'info', msg: `under the hood: "${phraseText(a)}" names ${hood}` });
  // Leaning on an attribute the profile marks untrustworthy is a warning, in any mode.
  const named = hood ?? underTheHood(a);
  if (named) warnIfDistrusted(named);
  const how = currentSettings().humanMode;
  if (ctx.mode === 'full' || how === 'strict' || (!actsOnElement(a) && !isCheck(a))) return runAction(a, ctx);
  if (how === 'full') {
    ctx.mode = 'full';
    try {
      return await runAction(a, ctx);
    } finally {
      ctx.mode = 'human';
    }
  }
  // Fallback: a person could not see or reach it; full mode can.
  try {
    return await runAction(a, ctx);
  } catch (e) {
    if (!couldNotSee(e as Error)) throw e;
    ctx.mode = 'full';
    try {
      const r = await runAction(a, ctx);
      const why = (e as Error).message.split('\n')[0];
      recordEvent({ type: 'humanFallback', phrase: phraseText(a), reason: why });
      recordEvent({
        type: 'log',
        level: 'warn',
        msg: `full mode: a person could not do "${phraseText(a)}" (${why})`,
      });
      return r;
    } finally {
      ctx.mode = 'human';
    }
  }
}

/** An error that says a person could not see or reach the element (not a wrong value). */
function couldNotSee(e: Error): boolean {
  return /not found|not visible|hidden|not.*reach|covered|intercepts pointer events|outside of the viewport|element is not|resolved to 0 elements|waiting for .* to be visible/i.test(
    e.message,
  );
}

/**
 * A past check: was visible, was "x" (at some moment since the last block, now included), negatable,
 * over the default window (since the last block) or its own.
 */
async function runTensedCheck(a: StepAction, ctx: RunCtx): Promise<void> {
  const page = ctx.page;
  if (!page) throw new PbError('E_STATE', 'there is no browser to look back in');
  const t = a.target;
  if (!t || 'it' in t)
    throw new PbError('E_INPUT', 'a past check names its element', {
      possibleCause:
        'this may be because the check names no element (the "Saved" Text was visible names one)',
    });
  const d = t as Description;
  const since = a.within !== undefined ? Date.now() - a.within : lastBlockStart(ctx.ti);
  const roles = d.category ? getCategory(d.category)?.roles : undefined;
  const v = a.value !== undefined ? text(a.value) : undefined;
  const fits = (e: ChangeEntry): boolean => {
    if (e.kind === 'hide') return false;
    switch (a.expect) {
      case 'value':
        return e.value !== undefined && compareStated('is', e.value, v ?? '', { adverb: a.compare });
      case 'text':
        return compareStated(a.op ?? 'is', e.text, v ?? '', { adverb: a.compare });
      case 'contains':
        return e.text.includes(v ?? '');
      // was "x": what it showed, a field's value else its text.
      case 'shows':
        return compareStated('is', e.value ?? e.text, v ?? '', { adverb: a.compare });
      default:
        return true;
    }
  };
  const entries = (await changesSince(page, since)).filter((e) => entryMatches(e, d, roles));
  // What holds now held a moment ago too.
  let holds =
    entries.some(fits) ||
    (await testPlan(
      [{ ...a, tense: undefined, within: undefined, not: false, word: word('ensure') }],
      ctx,
      200,
    ));
  if (a.not) holds = !holds;
  if (!holds)
    throw new PbError(
      'E_ASSERT',
      `${said(a)}: no${a.not ? ', it did' : ''} (looked back to ${new Date(since).toISOString().slice(11, 23)}; ${entries.length} change${entries.length === 1 ? '' : 's'} of that element seen)`,
    );
}

const inTrigger = new AsyncLocalStorage<true>();

/** Fire the triggers in force here whose condition holds (not from inside a trigger's own action). */
async function fireTriggers(point: 'phrase' | 'step', kit: HookKit): Promise<void> {
  if (inTrigger.getStore()) return;
  const { triggers, definedAt } = triggersInForce();
  const list = triggersHere(triggers, definedAt);
  if (!list.length) return;
  watchLoads(kit.page);
  await fireTriggersAt(point, list, {
    ti: kit.ti,
    page: kit.page,
    fire: (name, item) => inTrigger.run(true, () => runTriggerItem(name, item, kit)),
  });
}

/**
 * The joiner between two phrases: after a page interaction, the normal
 * joiner leaves a short pause for the page to react and may drop focus (by default after text
 * fields); the chained joiner (;) goes straight on and keeps focus. Both are settings.
 */
async function betweenPhrases(a: StepAction, next: StepAction | undefined, ctx: RunCtx): Promise<void> {
  if (!next || !ctx.page || !movesOnPage(a)) return;
  const st = currentSettings();
  const rule = next.chained ? st.focus.chained : st.focus.normal;
  // Dropping focus is a script of PlayBlocks' own in its isolated world: it needs the level isolated.
  if (rule === 'any' || (rule === 'text' && typesText(a))) {
    mayRun('dropping focus between phrases (the setting focus)', 'isolated', reachOf('steps'));
    await dropFocus(ctx.page);
  }
  const pause = next.chained ? st.chainedPause : st.phrasePause;
  if (pause > 0) await ctx.page.waitForTimeout(pause);
}

/** Each page's world for PlayBlocks' own scripts that act (dropping focus). */
const actWorlds = new WeakMap<Page, Promise<IsolatedWorld | undefined>>();

/** The page's focused element lets go of the focus, from PlayBlocks' isolated world. */
async function dropFocus(page: Page): Promise<void> {
  let w = actWorlds.get(page);
  if (!w) {
    w = (async () => {
      const world = new IsolatedWorld(page, { name: 'playblocks-act' });
      await world.start('');
      return world;
    })().catch(() => undefined);
    actWorlds.set(page, w);
  }
  const world = await w;
  const top = world?.top();
  if (world && top) await world.evaluate(top, 'document.activeElement?.blur?.()');
}

/** A viewer of the page as it is now (the picture and its boxes), attached to the report. */
async function attachStepViewer(ti: TestInfo, page: Page, phrase: string): Promise<void> {
  if (typeof page.evaluate !== 'function' || page.isClosed?.()) return;
  try {
    const { BrowserDriver } = await import('../driver-browser/index.ts');
    const { RECIPES } = await import('../snapshot/index.ts');
    const file = await new BrowserDriver(page).snapshot(RECIPES.agent);
    await ti.attach(`viewer: ${phrase}`, {
      body: maskText(viewerHtml(file, { title: phrase })),
      contentType: 'text/html',
    });
  } catch {
    // A page that closed or navigated away: no viewer for this phrase.
  }
}

/** What hooks around one phrase work with. */
function phraseKit(a: StepAction, ctx: RunCtx): HookKit {
  const kinds = new Set<'page' | 'element' | 'check' | 'wait'>();
  if (movesOnPage(a)) kinds.add('page');
  if (actsOnElement(a)) kinds.add('element');
  if (isCheck(a)) kinds.add('check');
  if (a.word === 'wait for' && !a.download && !a.net) kinds.add('wait');
  return {
    // The phrase may open the page (navigate, log in): read it when used.
    get page() {
      return ctx.page;
    },
    ti: ctx.ti,
    kinds,
    screenshot: (caption) => attachScreenshot(ctx.page, caption),
    keepPage: async () => {
      if (!ctx.page || !ctx.ti || typeof ctx.page.evaluate !== 'function' || ctx.page.isClosed?.()) return;
      await keepStepFrame(
        ctx.page,
        ctx.ti,
        ctx.sentence ?? phraseText(a),
        phraseText(a),
        a.target && !('it' in a.target) ? targetLabel(a.target) : undefined,
      );
    },
    sentence: (t, ifItFails, title) => hookSentence(t, ifItFails, title, ctx.page),
    pause: () => maybePause(ctx.sentence ?? phraseText(a), ctx.ti, ctx.page, true),
  };
}

/** A hook's sentence: an ordinary step of its own, shown as "<moment>: <name>" in the report. */
async function hookSentence(
  t: string,
  ifItFails: IfItFails,
  title: string,
  page: Page | undefined,
): Promise<unknown> {
  return step(title, () => pb(t, { ifItFails, ...(page ? { page } : {}) }));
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
    await page.mouse.wheel(b.x + b.width / 2 - at.win.width / 2, b.y + b.height / 2 - at.win.height / 2);
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const now = await read();
      const still = now.box.x === at.box.x && now.box.y === at.box.y;
      at = now;
      if (still && i) break;
    }
  }
  const masks = maskCover(page, currentSettings().maskScreenshots);
  const file = ti.outputPath(`pb-shots/${String(++shotN).padStart(4, '0')}-part.png`);
  await shot(page, { path: file, timeout: 3000, clip: at.clip, cover: masks.cover });
  // The part is kept in the page's pixels, where it stays after a scroll.
  const clip = { ...at.clip, x: at.clip.x + at.win.scroll.x, y: at.clip.y + at.win.scroll.y };
  const hash = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 12);
  recordEvent({ type: 'shot', name, img: hash, part: { ...clip } });
  await ti.attach(name, { path: file, contentType: 'image/png' });
}

/** A picture taken by a driver (a desktop window): stored and logged like a page's. */
export async function attachPicture(name: string, png: Buffer): Promise<void> {
  const ti = info();
  if (!ti) return;
  const file = ti.outputPath(`pb-shots/${String(++shotN).padStart(4, '0')}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, png);
  const hash = createHash('sha256').update(png).digest('hex').slice(0, 12);
  recordEvent({ type: 'shot', name, img: hash });
  await ti.attach(name, { path: file, contentType: 'image/png' });
}

const lastDrain = new WeakMap<Page, number>();

/** Record the page's changes since the last time they were read, as one delta. */
export async function recordDeltas(page: Page | undefined): Promise<void> {
  if (!page || page.isClosed?.()) return;
  const since = lastDrain.get(page) ?? 0;
  const now = Date.now();
  const changes = await changesSince(page, since).catch(() => []);
  lastDrain.set(page, now);
  if (changes.length) recordEvent({ type: 'delta', changes });
}

export async function attachScreenshot(page: Page | undefined, name: string): Promise<boolean> {
  const ti = info();
  if (!ti || !page || typeof page.screenshot !== 'function' || page.isClosed?.()) return false;
  try {
    // PNG: a reshoot is byte-identical, PlayBlocks decodes PNG
    // already, and on flat UI JPEG quality 60 was not smaller.
    const file = ti.outputPath(`pb-shots/${String(++shotN).padStart(4, '0')}.png`);
    // What changed on the page since the last capture, from its change log: the
    // deltas between pictures, so the page can be rebuilt at any moment.
    if (/^(after|appeared): /.test(name)) await recordDeltas(page);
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
    const masks = maskCover(page, mask);
    // A wider picture: the window or every screen, from outside. Where the page sits in it is not
    // known, so nothing can be painted over there: while a masked value shows, the picture is the
    // page's own.
    const wide =
      reach !== 'page' && !(await masks.cover()).length
        ? await pictureAtReach(page, reach).catch(() => undefined)
        : undefined;
    if (wide && !(await masks.cover()).length) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, wide);
    } else await shot(page, { path: file, timeout: 3000, cover: masks.cover });
    const masked = masks.shown();
    // Stored once: a picture with the same bytes as this
    // test's last one is not attached again; the log's shot entry points at the first.
    const hash = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 12);
    const last = lastShot.get(ti);
    lastShot.set(ti, hash);
    // Only the step pictures (after: ...) are folded; a captioned one asked for is always attached.
    if (last === hash && name.startsWith('after: ')) {
      recordEvent({ type: 'shot', name, img: hash, same: true });
      rmSync(file, { force: true });
      return true;
    }
    // Score only: a step picture is scored by the reporter on this
    // machine, then dropped; it is never attached, so no report keeps it.
    let keep = true;
    let score = true;
    try {
      const st = currentSettings();
      keep = timelineOf(st).keepPictures;
      score = st.visual.score !== false;
    } catch {}
    const step = /^(after|appeared): /.test(name);
    if (step && !keep && score) {
      recordEvent({ type: 'shot', name, img: hash, file });
      return true;
    }
    if (step && !keep) {
      rmSync(file, { force: true });
      return true;
    }
    recordEvent({ type: 'shot', name, img: hash, ...(masked ? { masked: true } : {}) });
    await ti.attach(name, { path: file, contentType: 'image/png' });
    return true;
  } catch {
    return false;
  }
}
const lastShot = new WeakMap<object, string>();

/**
 * {{key:name}} and {{step:sentence}} run something, which takes time, so they are resolved before
 * the phrase runs (templates elsewhere resolve on their own, synchronously). key: runs a named
 * step, a flow, or a service call, and gives what it returned ($RETURN); a plain data
 * key just reads it. step: runs one sentence inline and gives its return value.
 */
let preN = 0;
/** The sources that run something or read the page, filled before the phrase runs. */
const RUNS = new Set(['key', 'step', 'page']);
async function preResolve(a: StepAction, ctx: RunCtx): Promise<void> {
  const fields = ['value', 'input', 'subject'] as const;
  for (const f of fields) {
    const v = a[f];
    const heads = typeof v === 'string' ? scanTemplate(v) : [];
    if (!heads.some((p) => p.kind === 'ref' && RUNS.has(reference.readHead(p.raw).source ?? ''))) continue;
    let out = '';
    for (const p of heads) {
      if (p.kind === 'text') {
        out += p.text;
        continue;
      }
      const h = reference.readHead(p.raw);
      if (!RUNS.has(h.source ?? '')) {
        out += `{{${p.raw}}}`;
        continue;
      }
      let value: unknown;
      if (h.source === 'page') value = await pageData(h.rest, ctx);
      else value = h.source === 'step' ? await runInline(h.rest, ctx) : await runKeyed(h.rest, testOf(ctx));
      const name = `__pb${++preN}`;
      data.set(name, value);
      out += `{{${name}}}`;
    }
    (a as unknown as Record<string, unknown>)[f] = out;
  }
}

/**
 * {{page: query}} reads the current page as data: a snapshot's elements, queried with the same
 * JSONata as any data (`{{page: elements[checked].name}}`, `{{page: $count(elements[role="row"])}}`).
 * With no query it gives the whole snapshot data.
 */
async function pageData(q: string, ctx: RunCtx): Promise<unknown> {
  if (!ctx.page) throw new PbError('E_INPUT', '{{page: ...}} needs a page');
  const { pageCapture } = await import('./capture.ts');
  const snap = new Snapshot((await pageCapture(ctx.page)).file);
  const d = snapshotData(snap) as unknown as Record<string, unknown>;
  return q ? (runQuery(q, d) ?? null) : d;
}

// A saved snapshot in the data tree reads as its elements, like a live page.
registerFileShape(isSnapshotFile, (v) => snapshotData(new Snapshot(v as SnapshotFile)));

async function runInline(sentence: string, ctx: RunCtx): Promise<unknown> {
  const plan = parseSentence(sentence);
  return step(sentence, () => runActions(plan.actions, ctx), { box: true });
}

/** Actions already handed to a variant's own way (so "usual" and nested steps do not loop). */
const ownWay = new WeakSet<StepAction>();

/**
 * "Depending on": when the target's type has variants with their own way for this
 * verb, find which variant the element matched (the first, in order) and run that way: a step
 * sentence with "it" standing for the element (`run "<key>"` for a flow or step by key), or "usual"
 * for the default. The run log says which branch ran.
 */
let verbDepth = 0;
async function dependingOn(a: StepAction, ctx: RunCtx): Promise<{ done: boolean; value?: unknown }> {
  const t = a.target;
  if (!t || 'it' in t || listOf(t) || ownWay.has(a) || !ctx.page || isMany(t)) return { done: false };
  // A verb is looked up by name like everything else: the matched variant's, then the type's, then
  // the profile's verbs section (a click done the profile's way for every element). A verb's own
  // sentence does not look its verbs up again.
  if (verbDepth > 0) return { done: false };
  const cat = t.category ? getCategory(t.category) : undefined;
  // A verb switched off in the profiles ("off") is done the usual way again.
  const profileWay = profileSections().verbs[a.word];
  const general = profileWay === 'off' ? undefined : profileWay;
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
    const at = await nodeNow(loc);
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
  const usual = (w?: string) => !w || /^(usual|do the usual)$/i.test(w.trim());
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
  verbDepth++;
  try {
    // A way is one line or several, each a step sentence (`run "<key>"` runs a flow or step by key),
    // run in order as one step.
    const lines = way
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    // The value the step typed or chose is {{value}} in each sentence.
    const v = a.value !== undefined ? String(resolve(a.value)) : '';
    const sentences = lines.map((l) => mapReferences(l, (raw) => (raw === 'value' ? v : undefined)));
    const title =
      sentences.length === 1 ? sentences[0] : `${sentences[0]} (and ${sentences.length - 1} more lines)`;
    const value = await step(
      title,
      async () => {
        let last: unknown;
        for (const sentence of sentences) {
          // `it` is the element on every line of the way.
          ctx.prev = loc;
          last = await runActions(parseSentence(sentence).actions, ctx);
        }
        return last;
      },
      { box: true },
    );
    // A way gives back what the verb promises, whatever its last line gave: a verb acting on the
    // element gives the element (`it` after it is the element), as the built-in one does.
    if (verbRead(a.word)?.gives?.shape === 'the element') {
      ctx.prev = loc;
      return { done: true, value: undefined };
    }
    return { done: true, value };
  } finally {
    verbDepth--;
  }
}

/** Does a word work the thing it acts on (the tag `operates`), which an inert one refuses? */
const operates = (w: string): boolean => carriesTag('verb', w, 'operates');

/** Wait for the element `it` holds; when it never comes back, fail saying it was removed. */
async function itThere(loc: Locator, a: StepAction, timeout?: number): Promise<void> {
  const end = Date.now() + (timeout ?? currentSettings().waitTime ?? 5000);
  while (!(await nodeNow(loc))) {
    // "it" is the element the step before acted on: never found again by position or likeness.
    if (Date.now() >= end)
      throw new PbError('E_STALE_REF', `${said(a)}: it was removed`, {
        possibleCause:
          'this may be because the page removed or redrew it, and neither its ids nor the texts of its row point to an element now; a step that names it again finds it fresh',
      });
    await sleep(100);
  }
}

/** `the "Checkout" Clip is alike`: the screen now against a picture kept before. */
async function checkKept(a: StepAction): Promise<unknown> {
  if (a.kept === 'Frozen Page')
    return checkPage(text(a.value ?? ''), a.closeness !== undefined ? { closeness: a.closeness } : {});
  const { checkClip } = await import('./clips.ts');
  return checkClip(text(a.value ?? ''), a.closeness !== undefined ? { closeness: a.closeness } : {});
}

/** The browser's properties and storage: set, saved, cleared. */
async function browserStep(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const s = ctx.session ?? focusedBrowser(ctx.ti);
  if (!s)
    throw new PbError('E_STATE', 'no browser is open', {
      possibleCause: 'this may be because no step has navigated to a page yet',
    });
  const site = a.site !== undefined ? text(a.site) : undefined;
  if (a.browserOp === 'clear') return clearStored(s, a.store!);
  if (a.browserOp === 'save') {
    const v = await getStored(s, a.store!, text(a.prop!), site);
    if (v === undefined) return undefined; // nothing found: nothing saved
    saveIt(ctx, a, v);
    return v;
  }
  if (a.store) {
    const v = resolve(a.value ?? '');
    await setStored(s, a.store, text(a.prop!), v, site);
    return v;
  }
  await setBrowserProp(s, text(a.prop!), text(a.value ?? ''));
  return text(a.value ?? '');
}

/**
 * A dialog answered on its own (no phrase before it in the sentence to open it): the answer for a
 * dialog that opens within the step's wait. A dialog the step before opened was already answered
 * the moment it opened (a test answers dialogs at once): say so.
 */
async function dialogStep(a: StepAction, ctx: RunCtx): Promise<void> {
  const timeout = ctx.timeout;
  const s = ctx.session;
  if (!s) throw new PbError('E_STATE', "dialogs need PlayBlocks' test (or usePage)");
  const seen = s.dialogs ?? 0;
  s.armed = { action: a.dialog!, text: a.value !== undefined ? text(a.value) : undefined };
  const end = Date.now() + (timeout ?? currentSettings().waitTime ?? 5000);
  while (s.armed && Date.now() < end) await sleep(100);
  if (!s.armed) return;
  s.armed = undefined;
  throw new PbError('E_NOT_FOUND', `no dialog opened to ${a.dialog}`, {
    possibleCause:
      seen && s.lastDialogBy === 'default'
        ? `a dialog opened earlier ("${s.lastDialog}") and was dismissed at once; write the step that opens it and the answer in one sentence: click the "Delete" Button, then ${a.dialog} the Dialog, or answer every dialog with a trigger on "page blocked"`
        : 'this may be because nothing opened a dialog: the step that opens it goes before the answer, in the same sentence',
  });
}

/** A step that needs a browser where none is open. */
function noBrowser(): PbError {
  return new PbError('E_STATE', 'there is no browser to act in', {
    possibleCause:
      "this may be because no browser was opened before this step: no 'open a new Browser', no navigate step, and no page fixture ({ page }) in the test",
  });
}

async function runAction(a: StepAction, ctx: RunCtx): Promise<unknown> {
  // no and not with actions do nothing: the short no-action label.
  if (a.noAction) {
    noActionLabel(a, a.noAction);
    return undefined;
  }
  await pageForActor(a, ctx);
  // A named element as the target: {{order}} or {{order.live}} by identity,
  // {{order.query}} by its description again (the data side's findNamedLocator).
  const named = namedTarget(a.target);
  if (named) {
    const got = await findNamedLocator(named, namedByKey(ctx), (desc) =>
      findOne(readTarget(desc), ctx).catch(() => undefined),
    );
    if (got.warning) recordEvent({ type: 'log', level: 'warn', msg: got.warning });
    if (!got.found) throw new PbError('E_NOT_FOUND', `${said(a)}: the named element was not found`);
    return runAction({ ...a, target: { it: true } }, { ...ctx, prev: got.found });
  }
  // A value read by the evaluator: what a save, a log, a get or a return reads.
  if (a.lex?.query && !a.lex.check && readsValue(a)) {
    const v = await runLexOperand(a.lex.query, ctx);
    if (a.word === 'save') {
      setIt(v);
      return runAction({ ...a, lex: undefined, fromIt: true }, ctx);
    }
    if (a.level !== undefined) {
      const level = a.level ?? 'info';
      const msg = typeof v === 'string' ? v : JSON.stringify(v);
      recordEvent({ type: 'log', level, msg });
      if (level === 'error') throw new PbError('E_ASSERT', msg);
      return v;
    }
    setIt(v);
    return v;
  }
  if (a.lex) return runLex(a, ctx);
  await preResolve(a, ctx);
  const list = listOf(a.target);
  if (list) {
    // An explicit list: "all of (...)" applies to every item; "any of (...)" passes on one.
    const one = (t: Target): StepAction => ({ ...a, target: t });
    if (list.quantifier === 'all') {
      let r: unknown;
      for (const t of list.items) r = await runAction(one(t), ctx);
      return r;
    }
    // None of: a check holds when it holds for no item; an action cannot do "none".
    if (list.quantifier === 'none') {
      if (!isCheck(a))
        throw new PbError('E_INPUT', `"none of (...)" goes with a check, not with ${a.word}`, {
          possibleCause:
            'this may be because "none of" is for checks (ensure none of (the "A" Link, the "B" Button) are visible); an action needs something to act on',
        });
      const passed: string[] = [];
      for (const t of list.items)
        if (await testPlan([{ ...a, target: t, word: word('ensure') }], ctx, 300))
          passed.push(targetLabel(t));
      if (passed.length) {
        const err = new PbError('E_ASSERT', `${said(a)}: it holds for ${passed.join(', ')}`);
        if (softCheck(a.word)) softFail(err);
        else throw err;
      }
      return;
    }
    // Any (or): every item is watched at once; the first one ready is used.
    const n = list.items.length;
    const fail = () =>
      new PbError(isCheck(a) ? 'E_ASSERT' : 'E_NOT_FOUND', `none of the ${n} items passed: ${said(a)}`);
    if (isCheck(a)) {
      try {
        await Promise.any(list.items.map((t) => checked({ ...a, target: t, word: word('ensure') }, ctx)));
      } catch {
        throw fail();
      }
      return;
    }
    const waits = a.word === 'wait for';
    const wait = waits ? (a.timeout ?? ctx.timeout) : ctx.timeout;
    let first: { i: number; loc?: Locator };
    try {
      first = await waitShown(list.items, ctx, waits && !!a.gone, wait);
    } catch (e) {
      if (waits && a.orTime) {
        setIt(false);
        return false;
      }
      throw Object.assign(fail(), { cause: e });
    }
    if (waits) {
      if (first.loc) setPrev(ctx, first.loc);
      return a.orTime ? true : undefined;
    }
    const i = first.i;
    return runAction(one(list.items[i]), ctx);
  }
  if (a.inBrowser) {
    // "... in Alice's Browser": that browser for this phrase, then back to the one in focus.
    const before = focusedBrowser(ctx.ti);
    await switchBrowser(
      ctx.ti,
      a.inBrowser.owner ? { user: keyOf(a.inBrowser.owner) } : { name: text(a.inBrowser.name) },
    );
    const { inBrowser: _i, ...rest } = a;
    try {
      return await runAction(rest, ctx);
    } finally {
      if (before) await switchBrowser(ctx.ti, { key: before.key });
      focusCtx(ctx);
    }
  }
  // Desktop apps are contexts like browsers.
  if (a.inApp) {
    const app = await findApp(ctx.ti, a.inApp, appOpts(ctx));
    const { inApp: _a, ...rest } = a;
    return runInApp(rest, app, ctx, newAppState());
  }
  if (a.word === 'in' && a.app) {
    ctx.app = await findApp(ctx.ti, a.app, appOpts(ctx));
    ctx.appState = newAppState();
    return;
  }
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
  {
    const app = appInFocus(ctx);
    if (app && actsInApp(a)) {
      if (ctx.app !== app || !ctx.appState) {
        ctx.app = app;
        ctx.appState = newAppState();
      }
      return runInApp(a, app, ctx, ctx.appState);
    }
  }
  // A step that says where to go opens a browser when none is open:
  // it knows the destination. Any other step with no browser fails with a clear error.
  if (!ctx.page && (a.word === 'navigate to' || a.word === 'log in')) {
    await openBrowser(ctx.ti, { step: data.scope.name, by: currentActor(ctx.ti, ctx.caller) });
    focusCtx(ctx);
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
    if (!ctx.page) throw noBrowser();
    if (a.download) return (armed.get(a) ?? armWait(a, ctx)).then((f) => f());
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
    // Opening, switching, a plain wait, a wait on a step's status, a value check and closing an
    // app need no page.
    !['open', 'switch to'].includes(a.word) &&
    !(a.word === 'wait for' && a.ms !== undefined && !a.target && !a.loading) &&
    !(a.word === 'wait for' && a.stepState) &&
    !(isCheck(a) && a.expect === 'compare') &&
    !(a.word === 'close' && a.kind === 'app')
  )
    throw noBrowser();
  const { mode } = ctx;
  const page = ctx.page;
  const timeout = ctx.timeout;
  const _human = mode === 'human';
  switch (a.word) {
    case 'log in': {
      // Logging in is ordinary steps: the app's login sentences, run with the
      // current user's information ({{user.credentials.user}}) and the app's ({{app.url}}).
      const name = text(a.value);
      // An app folder's own "log in" flow: its steps, with the app's values.
      const own = a.place ? appFlow(name, 'log in') : undefined;
      if (own) {
        const v = appValues(name);
        if (typeof v.url === 'string' && page) await page.goto(String(resolve(v.url)));
        await own({ ...v });
        await noteAppVersion(name, v, page, ctx.ti);
        return;
      }
      const app = a.place ? placeOf('app', name, ctx) : { url: name, def: {} as Record<string, unknown> };
      await page.goto(app.url);
      const login = (app.def.login ?? {}) as { steps?: string[]; check?: string };
      if (!login.steps?.length)
        throw new PbError('E_INPUT', `the "${name}" App has no login steps`, {
          possibleCause: `this may be because apps/${name} has no login: { steps: [...] }`,
        });
      data.set('app', { ...app.def, url: app.url });
      for (const sentence of login.steps) {
        const plan = parseSentence(sentence);
        for (const x of plan.actions) await runAction(x, ctx);
      }
      if (login.check && !(await testPlan(parseSentence(login.check).actions, ctx, 5000, true)))
        throw new PbError('E_STATE', `logged in to "${name}", but the check "${login.check}" is still false`);
      await noteAppVersion(name, { ...app.def, url: app.url }, page, ctx.ti);
      return;
    }
    case 'open':
      if (a.kind === 'browser') {
        const props = (a.props ?? []).map(([k, v]) => [text(k), text(v)] as [string, string]);
        unfocusApps(ctx.ti);
        ctx.app = undefined;
        await openBrowser(ctx.ti, {
          name: a.value !== undefined ? text(a.value) : undefined,
          step: data.scope.name,
          by: currentActor(ctx.ti, ctx.caller),
          ...(props.length
            ? { options: openOptions(props) as Record<string, unknown>, props: Object.fromEntries(props) }
            : {}),
        });
        focusCtx(ctx);
        return;
      }
      {
        const name = text(a.value);
        const d = desktopDef(name, ctx);
        ctx.app = undefined;
        await openApp(ctx.ti, {
          name,
          program: d.program,
          window: d.window,
          ...appOpts(ctx),
        });
        return;
      }
    case 'in': {
      if (a.contexts) {
        await applyContexts(a.contexts, ctx);
        return;
      }
      const t = a.target as Description;
      if (t.category && /^(tab|window)s?$/i.test(t.category.trim()) && t.text !== undefined) {
        await switchTab(ctx, text(t.text));
        return;
      }
      if (t.category && /^browsers?$/i.test(t.category.trim()) && t.text !== undefined) {
        // "in the "Admin" Browser, ...": that browser for the phrases that follow.
        await switchBrowser(ctx.ti, { name: text(t.text) });
        focusCtx(ctx);
        return;
      }
      if (!a.not && !a.relation && !listOf(a.target)) {
        // The place the phrases after look in: found again each time by what it is (a frame means
        // its inside, which the frame holds under it). What covers it does not matter.
        const loc = await findPlace(a.target!, ctx);
        const { find, t: own } = await finderFor(ctx, a.target!);
        const scope =
          'it' in a.target! ? await nodeNow(loc).then((n) => n && `ref=${n.node.ref}`) : find.words(own);
        ctx.root = loc;
        ctx.prev = undefined;
        ctx.at = { ...ctx.at, scope, prev: undefined };
        return;
      }
      await applyContexts({ by: 'and', items: [a] }, ctx);
      return;
    }
    case 'switch to':
      if (a.kind === 'app') {
        const app = await findApp(ctx.ti, a.app ?? { name: text(a.value) }, {
          ...appOpts(ctx),
          window: a.value !== undefined ? desktopDef(text(a.value), ctx).window : undefined,
        });
        switchApp(ctx.ti, app);
        ctx.app = undefined;
        return;
      }
      if (a.kind === 'browser') {
        unfocusApps(ctx.ti);
        ctx.app = undefined;
        await switchBrowser(ctx.ti, browserPick(a));
        focusCtx(ctx);
        return;
      }
      if (a.tab || a.index !== undefined) {
        const s = ctx.session;
        if (!s) throw new PbError('E_STATE', "switching tabs needs PlayBlocks' test (or usePage)");
        if (a.index !== undefined) {
          // The Nth tab, in the order they opened (pickleball's Index Window).
          const t = s.pages.at(a.index > 0 ? a.index - 1 : a.index);
          if (!t) throw new PbError('E_NOT_FOUND', `there is no tab ${a.index} (${s.pages.length} open)`);
          s.current = t;
        } else if (a.tab === 'new') {
          const others = s.pages.filter((p) => p !== s.current);
          let target = others.at(-1);
          if (!target) target = await s.context.waitForEvent('page', { timeout: timeout ?? 5000 });
          await target.waitForLoadState();
          s.current = target;
        } else {
          // A position from the current tab: the one to its right (next) or to its left (previous),
          // in the order the tabs opened.
          const at = s.pages.indexOf(s.current);
          const t = s.pages[a.tab === 'next' ? at + 1 : at - 1];
          if (at < 0 || !t)
            throw new PbError(
              'E_NOT_FOUND',
              `there is no tab ${a.tab === 'next' ? 'after' : 'before'} this one`,
              {
                possibleCause: `this may be because the tabs are in the order they opened (${s.pages.length} open)`,
              },
            );
          s.current = t;
        }
        s.history.push(s.current);
        await s.current.bringToFront();
        ctx.page = s.current;
        ctx.root = undefined;
        return;
      }
      await switchTab(ctx, text(a.value), true);
      return;
    case 'close':
    case 'dismiss': {
      if (a.kind === 'browser') {
        await closeBrowser(ctx.ti);
        ctx.session = undefined;
        focusCtx(ctx);
        return;
      }
      const s = ctx.session;
      if (a.kind === 'app') {
        const app =
          a.value !== undefined ? await findApp(ctx.ti, { name: text(a.value) }, appOpts(ctx)) : undefined;
        await closeApp(ctx.ti, app ?? ctx.app);
        ctx.app = undefined;
        return;
      }
      if (a.value !== undefined) await switchTab(ctx, text(a.value));
      const p = ctx.page;
      await p.close();
      if (s) {
        ctx.page = s.current;
        await s.current.bringToFront().catch(() => {});
      }
      ctx.root = undefined;
      return;
    }
    case 'wait for':
      if (a.stepState) return waitForState(text(a.value), a.stepState, a.timeout ?? timeout ?? 30_000);
      if (a.ms !== undefined)
        return page ? page.waitForTimeout(a.ms) : new Promise((r) => setTimeout(r, a.ms));
      if (a.loading) {
        // The Loading category (editable in the project), looked for wherever it is set to look.
        try {
          await waitShown(
            [{ category: 'Loading', exact: false, every: true, states: [], context: [] } as Description],
            ctx,
            true,
            a.timeout ?? timeout ?? 30_000,
          );
        } catch (e) {
          if (a.orTime) return false;
          throw e;
        }
        // The wait's result is `it` for the phrase after it (`wait for the Loading, then save it`).
        return true;
      }
      {
        try {
          const got = await waitShown([a.target!], ctx, !!a.gone, a.timeout ?? timeout ?? 30_000);
          if (got.loc) setPrev(ctx, got.loc);
        } catch (e) {
          // "or 20 seconds": the time running out is an answer, not a failure.
          if (a.orTime) return false;
          throw e;
        }
        if (a.orTime) return true;
      }
      return;
    case 'take a screenshot': {
      // Always taken, whatever the hooks say: it was asked for.
      if (a.target) {
        const caption = a.value !== undefined ? text(a.value) : targetLabel(a.target);
        await attachPartScreenshot(
          page,
          `screenshot: ${caption}`,
          await findOne(a.target, ctx),
          a.around ?? 0,
        );
        return caption;
      }
      const caption = a.value !== undefined ? text(a.value) : 'screenshot';
      await attachScreenshot(page, `screenshot: ${caption}`);
      return caption;
    }
  }
  throw new PbError('E_INPUT', `"${a.word}" has no way to run here`);
}

/** The page's surface for a phrase: its finding by locator, its input and its controls. */
function surfaceOf(ctx: RunCtx): Surface<Locator> {
  return pageSurface(ctx.page, {
    each: (a, thing, visit) => eachOnPage(a, thing, visit, ctx),
    async count(thing) {
      if ('it' in thing) {
        let n = 0;
        for (const l of itNow(ctx)) if (await nodeNow(l)) n++;
        return n;
      }
      const { find, t: own } = await finderFor(ctx, thing);
      return find.count(finding(own), own);
    },
    async now(thing, m) {
      const locs = await findNow(thing, ctx, m ?? ctx.mode);
      if (locs[0] && !('it' in thing)) ctx.prev = locs[0];
      return locs;
    },
    them: (locs) => setThem(ctx, locs),
    async inside(l, q) {
      const at = await nodeNow(l);
      if (!at) return undefined;
      const hit = query(
        at.snap,
        { op: 'within', scope: parseQuery(`ref=${at.node.ref}`), inner: parseQuery(q) },
        { mode: 'full' },
      )[0];
      return hit && hold(ctx.page, at.snap, at.driver, at.snap.node(hit.ref));
    },
    async isA(l, types) {
      const at = await nodeNow(l);
      if (!at) return undefined;
      for (const type of types) {
        const all = thingQuery({ category: type, states: [], context: [], exact: false, every: true });
        if (query(at.snap, all, { mode: 'full' }).some((m) => m.ref === at.node.ref)) return type;
      }
      return undefined;
    },
    dialog: () => ctx.session?.lastDialog,
    root: () => ctx.root,
    mode: ctx.mode,
    timeout: ctx.timeout,
  });
}

/** What only a test reaches, for what a key names. */
function testOf(ctx: RunCtx): TestSide {
  return kitOf(ctx).test!;
}

/** What a word's doer is given on a page. */
function kitOf(ctx: RunCtx): DoKit {
  return {
    // A doer that reaches for the page where none is open is refused.
    get surface() {
      if (!ctx.page) throw noBrowser();
      return surfaceOf(ctx);
    },
    mode: ctx.mode,
    timeout: ctx.timeout ?? currentSettings().waitTime ?? 5000,
    failSoftly(a, err) {
      if (!softCheck(a.word)) return false;
      softFail(err);
      return true;
    },
    holds: (a) => conditionHolds(a, ctx),
    unfilled(v) {
      resolve(v);
      return [...new Set(takeHoles())];
    },
    past: (a) => runTensedCheck(a, ctx),
    text: (v, how) => (how ? textOut(v, how) : text(v)),
    value: (v) => resolve(v),
    path: (p) => localPath(p),
    it: () => currentIt(),
    keep(a, v) {
      // Text saved with templates still unfilled keeps them, to fill when it is read later.
      const holes = takeHoles();
      if (a.saveHow?.mode === 'set') return writeInto(ctx, a, v);
      saveIt(ctx, a, v);
      if (a.saveAs && typeof v === 'string') data.scope.owner(a.saveAs)?.markHoles(a.saveAs, holes);
    },
    forget: (name) => data.forget(name),
    say: (level, msg) => recordEvent({ type: 'log', level: level as 'info', msg }),
    async copies(thing) {
      const set = await foundSet(thing, ctx);
      return frozenCopies(set.snap, set.nodes);
    },
    test: {
      parent: () => parentMap(ctx.caller),
      named(name) {
        const sentence = namedSentences.get(name);
        return sentence === undefined ? undefined : () => pb(sentence, { page: ctx.page });
      },
      namedKeys: () => [...namedSentences.keys()],
      title: () => info()?.title,
      async place(kind, name) {
        const p = placeOf(kind, name, ctx);
        return {
          url: p.url,
          arrived: async () => {
            if (kind === 'app') await noteAppVersion(name, { ...p.def, url: p.url }, ctx.page, ctx.ti);
          },
        };
      },
      newFile(name, body) {
        // In the test's output folder, or .playblocks/files outside a test.
        const file = info()?.outputPath('files', name) ?? join(process.cwd(), '.playblocks', 'files', name);
        mkdirSync(join(file, '..'), { recursive: true });
        const v = resolve(body ?? '');
        writeFileSync(file, typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v, null, 2));
        return file;
      },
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
  const asAPerson = async (loc: Locator, n?: SNode) => {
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
    if (n && acts && ctx.mode === 'full' && n.level !== 'visible')
      recordEvent({
        type: 'log',
        level: 'warn',
        msg: `full mode: ${a.word} on ${label}, which a person cannot see`,
      });
    // Inside a screen block, the element is checked against (or recorded for) the screen's picture.
    if (inScreen() && !('it' in thing)) await screenElement(label, loc);
    ctx.prev = loc;
    ctx.acted = loc;
    await visit(loc);
  };
  // `it`: the element the step before acted on, held by its identity (a description with `it` in
  // it, `the Button after it`, is found by the finder from the query `it` was found by).
  if ('it' in thing && !(a.lex?.query && JSON.stringify(a.lex.query).includes('"kind":"it"'))) {
    const all = itNow(ctx);
    if (!all.length) throw new PbError('E_INPUT', '"it" has nothing to refer to');
    // One element, or each of the group a check found; after it, `it` is the same again.
    for (const loc of all) {
      if (isHeld(loc)) await itThere(loc, a, ctx.timeout);
      const now = isHeld(loc) ? await nodeNow(loc) : undefined;
      await asAPerson(loc, now?.node);
    }
    setThem(ctx, all);
    return;
  }
  const d = thing as Description;
  if (!('it' in thing) && d.quantity === 'no')
    throw new PbError('E_INPUT', `"no ${d.category ?? 'elements'}" goes with a check, not with ${a.word}`, {
      possibleCause:
        'this may be because "no" is for checks (ensure no Buttons are visible); an action needs something to act on',
    });
  // Auto-scroll off: working something out of view, or moving the mouse to it, fails, and nothing
  // scrolls on its own.
  const still = currentSettings().autoScroll === false && (acts || carriesTag('verb', a.word, 'mouse'));
  const {
    find,
    host,
    t: own,
  } = await finderFor(
    ctx,
    thing,
    ctx.mode,
    still ? () => ({ ...currentSettings().reveal, scroll: false }) : undefined,
  );
  const held = (n: SNode) => hold(ctx.page, host.last!, host.driver as BrowserDriver, n);
  if (still && !('it' in thing) && !isMany(d)) {
    const first = (await find.now(a, own))[0];
    if (first && !inWindow(host.last!, first))
      throw new PbError('E_STATE', `${said(a)}: it is out of view, and auto-scroll is off`, {
        possibleCause:
          'this may be because the page must be scrolled to it first (scroll to it), or auto-scroll is meant to be on',
      });
  }
  if (
    !('it' in thing) &&
    isMany(d) &&
    d.quantity !== 'any' &&
    (typeof d.quantity === 'number' || (d.plural && !d.every))
  ) {
    // How many there are is part of what it says: wait a little for the first, then count.
    const end = Date.now() + (ctx.timeout ?? currentSettings().waitTime ?? 5000);
    let n = await find.count(a, own);
    while (!n && Date.now() < end) {
      await sleep(200);
      n = await find.count(a, own);
    }
    if (typeof d.quantity === 'number' && n !== d.quantity)
      throw new PbError('E_ASSERT', `exactly ${d.quantity} expected, ${n} found: ${label}`);
    // A plural means more than one, as in plain English.
    if (d.plural && !d.every && n < 2)
      throw new PbError('E_NOT_FOUND', `"${d.category}" means more than one; ${n} found: ${label}`, {
        possibleCause: n
          ? `this may be because a plural asks for more than one, and only one is here (the ${categoryWord(d.category!)?.singular ?? 'element'}, or any ${categoryWord(d.category!)?.singular ?? 'element'}, takes one)`
          : undefined,
      });
  }
  try {
    await notFoundSaid(a, ctx, () => find.each(a, own, async (n) => asAPerson(await held(n), n)));
  } catch (e) {
    // every / all with nothing to act on is an error, as with "repeat for every" (the same word
    // means the same thing).
    if ((e as PbError).code === 'E_NOT_FOUND' && !('it' in thing) && d.every)
      throw new PbError('E_NOT_FOUND', `${label}: there is nothing to ${a.word}`, {
        possibleCause: `this may be because a plural needs at least one (any ${categoryWord(d.category ?? '')?.singular ?? 'element'} acts on one if there is one, and on none without failing)`,
      });
    throw e;
  }
}

async function switchTab(ctx: RunCtx, title: string, stay = false): Promise<void> {
  const s = ctx.session;
  if (!s) throw new PbError('E_STATE', "switching tabs needs PlayBlocks' test (or usePage)");
  const want = title.toLowerCase();
  let found: Page | undefined;
  await expect
    .poll(
      async () => {
        // By title, or by address (pickleball's Url Window).
        for (const p of s.pages)
          if (
            (await p.title().catch(() => '')).toLowerCase().includes(want) ||
            p.url().toLowerCase().includes(want)
          )
            return (found = p) && true;
        return false;
      },
      { timeout: ctx.timeout ?? 5000, message: `a tab titled "${title}" or at an address with it` },
    )
    .toBe(true);
  if (stay) {
    s.current = found!;
    s.history.push(found!);
    await found!.bringToFront();
  }
  ctx.page = found!;
  ctx.root = undefined;
}

/** Evaluate check phrases without failing: true when every check passes. */
async function testPlan(
  actions: StepAction[],
  ctx: RunCtx,
  timeout = 1000,
  allowActions = false,
): Promise<boolean> {
  for (const a of actions) {
    if (!isCheck(a) && a.word !== 'in' && !allowActions)
      throw new PbError(
        'E_INPUT',
        'pb.test() takes check sentences only, for example: the "Error" Text is visible',
      );
    try {
      await pageForActor(a, ctx);
      if (!isCheck(a)) {
        await runAction(a, ctx);
        continue;
      }
      await checked({ ...a, word: word('ensure') }, { ...ctx, timeout: ctx.timeout ?? timeout });
    } catch (e) {
      if (e instanceof PbError && (e.code === 'E_INPUT' || e.code === 'E_UNSUPPORTED')) throw e;
      return false;
    }
  }
  return true;
}

/**
 * A locator for what a query matches in the frame now (AND, OR, NOT, >>, colours, named selectors,
 * element descriptions), each element held by its identity, for example
 * `await locateQuery('the "Save" Button AND NOT css=.ghost')`. Works with expect() on what it held.
 */
export async function locateQuery(q: string, opts: { page?: Page; mode?: StepMode } = {}): Promise<Locator> {
  const page = opts.page ?? currentPage();
  if (!page)
    throw new PbError('E_STATE', 'locateQuery() has no page', {
      possibleCause: 'this may be because no page was given ({ page })',
    });
  const { snap, driver } = await pageFrame(page);
  const nodes = query(snap, q, { mode: opts.mode ?? 'human' }).map((m) => snap.node(m.ref));
  const held = await Promise.all(nodes.map((n) => hold(page, snap, driver, n)));
  return held.length ? held.reduce((x, y) => x.or(y)) : page.locator(`pb=${JSON.stringify({ pin: 'none' })}`);
}

void registerEngine();

// The frame finds names in attributes by the lists in force: the profile tree's, the setting
// `names` and the built-in profiles' own.
useNameLists(() => {
  const pattern = treeValue('prefixPattern');
  const shipped = { prefixes: treeList('prefixes'), attrs: treeList('nameAttributes') };
  let n: Settings['names'] | undefined;
  try {
    n = currentSettings().names;
  } catch {
    n = undefined;
  }
  return {
    clean: {
      prefixes: [...new Set([...shipped.prefixes, ...(n?.prefixes ?? []), ...packPrefixes()])],
      noise: n?.noise ?? NAME_NOISE,
      ...(pattern ? { pattern } : {}),
    },
    attrs: [...new Set([...shipped.attrs, ...packAttrs()])],
    pictures: n?.iconPictures ?? true,
  };
});

async function newCtx(
  opts: { page?: Page; mode?: StepMode; timeout?: number },
  ti: TestInfo | undefined,
  first?: StepAction,
): Promise<RunCtx> {
  const page = opts.page ?? currentPage();
  const projectMode = (ti?.project.use as { playblocksMode?: StepMode } | undefined)?.playblocksMode;
  const mode = opts.mode ?? projectMode ?? 'human';
  const ctx: RunCtx = { page: page as Page, mode, timeout: opts.timeout, caller: data.scope, ti, at: {} };
  if (opts.page) {
    registerTestSession(ti, opts.page);
    // A page passed on purpose stays the page; only a switch made in this sentence moves it.
    ctx.pinnedFocus = focusedBrowser(ti) ?? null;
    useEachRoot(ctx);
    return ctx;
  }
  // Steps act in the browser in focus: the test's own page, or one a step opened. A sentence may
  // open its first browser itself.
  focusCtx(ctx);
  useEachRoot(ctx);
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
  if (slot) {
    readStep(slot.rest); // a step that cannot be read is refused, never tried and ignored
    const r = await guarded(slot.ifItFails, () => runSentence(page, slot.rest, opts));
    return slot.ifItFails === 'ignore' ? r.ok : r.value;
  }
  const plan = readStep(sentence);
  registerTestSession(undefined, page);
  const ctx: RunCtx = { page, mode: opts.mode ?? 'human', timeout: opts.timeout, caller: data.scope, at: {} };
  // The browser in focus is this page's: a loop's member and context stay put between phrases.
  const s = focusedBrowser(undefined);
  if (s?.current === page) ctx.session = s;
  return runActions(plan.actions, ctx);
}

/**
 * Run a reusable step sentence, e.g. await pb('click the "Save" Button').
 * Runs as one test.step titled with the sentence; returns the last action's result.
 */
export async function pb(
  sentence: string,
  optsOrThen: PbOptions | ((result: unknown) => unknown | Promise<unknown>) = {},
  maybeThen?: (result: unknown) => unknown | Promise<unknown>,
): Promise<unknown> {
  // Steps nested under a step: pb(sentence, opts, async () => {... }).
  // They run after the sentence, inside its step and scope; its result is "it" and {{$RETURN}}.
  let opts: PbOptions = typeof optsOrThen === 'function' ? {} : optsOrThen;
  const then = typeof optsOrThen === 'function' ? optsOrThen : maybeThen;
  if (opts.skip) {
    takeFused(); // a disabled step's given lines go with it
    // Disabled: kept in the code, skipped, and reported as skipped.
    recordEvent({ type: 'skipped', sentence, disabled: true });
    if (opts.name) finishStep(opts.name, { $status: 'skipped' });
    return undefined;
  }
  await loadBlocks(process.cwd());
  await loadActorFiles(process.cwd());
  // A named profile switched on around here runs its body first (its standalone whenever lines).
  await runProfileBodies(data.scope);
  await loadUsersFromData(process.cwd());
  await loadSelectorFiles(process.cwd());
  // The profile in force before the sentence is read: its types are names the grammar knows;
  // its own blocks folder (its functions) loads once.
  await loadProfileBlocks(currentSettings().profile);
  ensureProfile(currentSettings().profile);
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
  const slot = failureSlot(sentence);
  if (slot) return pb(slot.rest, { ...opts, ifItFails: slot.ifItFails }, then);
  // `softly …` and `try to …` are dropped: `verify` / `try` in front (failureSlot).
  const how = opts.ifItFails ?? 'stop';
  if (how !== 'stop') {
    // Soft: keep going but mark it failed. Ignore: a try, giving back true or false.
    if (skipping()) {
      recordEvent({ type: 'skipped', sentence });
      if (opts.name) finishStep(opts.name, { $status: 'skipped' });
      return undefined;
    }
    const r = await guarded(how, () => pb(sentence, { ...opts, ifItFails: 'stop' }, then));
    const fixRecord = (k: string) => {
      const rec = finishedStep(k) ?? {};
      finishStep(k, {
        ...rec,
        $status: r.status,
        $passed: r.status === 'passed',
        ...(how === 'ignore' ? { $RETURN: r.ok } : {}),
        // The step's own record has the fuller error (with its kind); keep it.
        ...(r.error
          ? { $error: { ...r.error, ...((rec.$error as object) ?? {}), soft: how === 'soft' } }
          : {}),
      });
    };
    if (opts.name) fixRecord(opts.name);
    if (opts.id) fixRecord(`#${opts.id}`);
    if (how === 'ignore') {
      setIt(r.ok);
      return r.ok;
    }
    return r.value;
  }
  // After a hard failure inside walk(), the following steps are skipped, and listed as skipped.
  if (skipping()) {
    takeFused();
    recordEvent({ type: 'skipped', sentence });
    if (opts.name) finishStep(opts.name, { $status: 'skipped' });
    return undefined;
  }
  // A dynamic step resolves its templates first and only then reads the sentence, so templates
  // may supply verbs or whole phrases. Every other step is read first, and its
  // templates only ever fill values.
  if (/\$[A-Z]/.test(sentence)) await refreshReserved(sentence, currentSettings().liveCache);
  const plan = readStep(opts.dynamic ? String(resolve(sentence)) : sentence);
  // A given line runs nothing; the next ordinary step takes the waiting ones.
  if (plan.actions.length === 1 && plan.actions[0].define) return addFused(plan.actions[0], sentence);
  // A whenever line runs nothing by itself either: it puts its trigger where it is watched.
  if (plan.actions.length === 1 && plan.actions[0].whenever)
    return addWhenever(plan.actions[0].whenever, sentence, then);
  // Anything else between whenever lines ends their stack: those above stay on their own.
  pendingWhenever.delete(data.scope);
  {
    const fused = takeFused();
    if (fused) opts = { ...opts, defines: { ...fused, ...(opts.defines ?? {}) } };
  }
  // A failure-mode word that only shows once the templates are filled (a raw phrase: the dynamic
  // step above, or bare templates filled by readStep) counts here.
  if (plan.ifItFails) {
    const late = failureSlot(plan.sentence);
    if (late) return pb(late.rest, { ...opts, dynamic: false, ifItFails: late.ifItFails }, then);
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
    await maybePause(sentence, ti, ctx.page, asked === 'pause');
  }
  if (opts.reuse === 'run') {
    if (!opts.name)
      throw new PbError('E_INPUT', 'reuse needs a named step', {
        possibleCause:
          "this may be because the step has no name, and only a named step can be reused (pb(sentence, { name: 'logIn', reuse: 'run' }))",
      });
    return reuseStep(sentence, opts, ctx);
  }
  const saved: Record<string, unknown> = {};
  // A named step's record is live: running now, and how many times it has run.
  if (opts.name) markRunning(opts.name);
  const runs = opts.name ? Number(finishedStep(opts.name)?.$runs ?? 1) : undefined;
  const parent = namedStack.getStore();
  const me = { name: opts.name ?? opts.id, children: [] as string[] };
  const softBefore = outcome().soft;
  let result: unknown;
  let myScope: Scope | undefined;
  try {
    result = await namedStack.run(me.name ? me : parent, () =>
      step(
        sentence,
        () =>
          collecting.run(saved, async () => {
            watchStep(ti, sentence);
            // "Since the last block" starts at the step before this one (past checks).
            noteBlockStart(ti);
            await recordChanges(ctx.page);
            await canvasTextHere(ctx.page);
            // Watchdog triggers on this step's time (running alongside).
            myScope = data.scope;
            {
              const { triggers, definedAt } = triggersInForce();
              const dogs = triggersHere(triggers, definedAt).filter((x) => x.item.on === 'step time');
              if (dogs.length) watchTriggers(data.scope, dogs, ti);
            }
            if (opts.profile) useProfile(data.scope, opts.profile);
            await watchDensity(ti);
            // A block or step may raise the failure recording for itself, and the audit
            // follows the block the step is in.
            await recordPage(ti, ctx.page).catch(() => undefined);
            await syncAudit(ti, ctx.page);
            if (opts.table) useTable(opts.table, data.scope);
            if (opts.timeout === undefined) ctx.timeout = currentSettings().waitTime;
            for (const [k, v] of Object.entries(opts.with ?? {})) data.set(k, v);
            recordEvent({
              type: 'plan',
              sentence,
              // What the plan does; the line it was read from is the sentence above.
              plan: JSON.parse(JSON.stringify(plan.actions, (k, v) => (k === 'reading' ? undefined : v))),
              actor: currentActor(ti, ctx.caller),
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
            const stepKit = phraseKit(allActions(plan.actions)[0] ?? { verb: 'group' }, ctx);
            stepKit.kinds.clear();
            await runHooks('beforeStep', stepInfo, stepKit);
            // Health checks a test, flow or step attaches: once per test, before its first step.
            if (ti) await healthForStep(ti, ctx);
            const t0 = Date.now();
            let r: unknown;
            // A loop ending the sentence with a colon runs the nested steps on each pass.
            const lastAction = allActions(plan.actions).at(-1);
            const loopBody = !!then && !!plan.colon && lastAction?.word === 'repeat';
            if (loopBody) ctx.nested = () => then!(undefined);
            try {
              r = await runActions(plan.actions, ctx);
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
            await fireTriggers('step', stepKit);
            // A condition ending with a colon (`if X:`, `else if X:`, `else:`): the nested steps run
            // only on its branch; the line after a taken branch skips its else.
            const branch =
              then && plan.colon && lastAction
                ? lastAction.word === 'else' &&
                  (lastAction.cond || lastAction.works || lastAction.truth || lastAction.chain)
                  ? 'else if'
                  : lastAction.word
                : undefined;
            // A colon after a phrase an inline if guards: the nested steps run when that phrase did.
            let skipNested = !!(plan.colonGuard && ctx.skippedLast);
            if (branch === 'if' || branch === 'else if' || branch === 'else') {
              const parentScope = data.scope.parent ?? data.scope;
              const before = ifTaken.get(parentScope);
              const open = branch === 'if' ? true : before === false;
              const holds = open && (branch === 'else' ? true : await conditionHolds(lastAction!, ctx));
              ifTaken.set(parentScope, branch === 'if' ? holds : (before ?? false) || holds);
              skipNested = !holds;
            }
            if (then && !loopBody && !skipNested) {
              setIt(r);
              if (r !== undefined) data.set('$RETURN', r);
              // A colon at the end: what the last phrase found is the nested steps'
              // element context, as the repeat's colon does for its rows.
              if (plan.colon && ctx.root) await eachScoped(ctx.page, ctx.root, () => then(r));
              else await then(r);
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
    if (e instanceof TriggerStop && e.scope === myScope && e.item.onLimit === 'end step') {
      recordEvent({ type: 'trigger', name: e.trigger, ended: sentence });
      if (e.item.cleanup) await pb(e.item.cleanup, { page: ctx.page });
      return undefined;
    }
    // An end step aimed at a block around this one: this step did its job; the block handles it.
    if (e instanceof EndSignal) {
      const rec = { ...saved, ...(runs ? { $runs: runs } : {}), $status: 'passed', $passed: true };
      if (opts.name) finishStep(opts.name, rec);
      throw e;
    }
    // Every step keeps its record: status and error, reachable by key ({{name.$status}}), with a
    // kind code saying why.
    const kind = errorKind(e);
    if (e && typeof e === 'object' && !('kind' in e)) Object.assign(e, { kind });
    const err = {
      message: (e as Error).message,
      ...(e instanceof PbError ? { code: e.code } : {}),
      kind,
      soft: false,
    };
    const rec = {
      ...saved,
      ...(runs ? { $runs: runs } : {}),
      $status: 'failed',
      $passed: false,
      $error: err,
      ...(parent?.name ? { $parent: parent.name } : {}),
    };
    if (opts.name) finishStep(opts.name, rec);
    if (opts.id) finishStep(`#${opts.id}`, rec);
    if (me.name && parent) parent.children.push(me.name);
    if (hardFail(e as Error)) return undefined;
    throw e;
  }
  if (myScope) unwatchStep(myScope);
  // A named step: what it saved is reachable by its name ({{createOrder.id}}) or its ID, and
  // the run step can run it again by name. What it returned is its $RETURN: {{createOrder}} on
  // its own gives it. Its record holds its status, its parent and its children.
  const status = outcome().soft > softBefore ? 'soft-failed' : 'passed';
  // The pause between steps (a setting; none by default).
  const gap = lead ? 0 : currentSettings().stepPause;
  if (gap > 0) await new Promise((r) => setTimeout(r, gap));
  const done = {
    ...saved,
    ...(runs ? { $runs: runs } : {}),
    ...(result === undefined ? {} : { $RETURN: result }),
    $status: status,
    // Passed: with no soft failure inside.
    $passed: status === 'passed',
    ...(parent?.name ? { $parent: parent.name } : {}),
    ...(me.children.length ? { $children: me.children } : {}),
  };
  if (me.name && parent) parent.children.push(me.name);
  if (opts.name) {
    finishStep(opts.name, done);
    namedSentences.set(opts.name, sentence);
  }
  if (opts.id) finishStep(`#${opts.id}`, done);
  return result;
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

/**
 * A named step that opts in to running once per run (reuse is an option on any named step). The
 * first test in the run runs it and keeps what it left: the browser's cookies and storage, and the
 * values it saved. Later tests (in any worker) restore those instead of running it again, after the
 * optional check passes. Workers take turns through a lock; the reporter deletes kept results when
 * a run starts, so nothing carries to the next run.
 */
async function reuseStep(sentence: string, opts: PbOptions, ctx: RunCtx): Promise<unknown> {
  const name = opts.name!;
  const file = reuseFile(name);
  return withLock(file, async () => {
    if (existsSync(file)) {
      const kept = JSON.parse(readFileSync(file, 'utf8')) as {
        state?: Parameters<typeof restoreState>[1];
        values?: Record<string, unknown>;
      };
      return step(`${sentence} (kept from earlier in this run)`, async () => {
        const s = focusedBrowser(ctx.ti);
        if (s && kept.state) await restoreState(s, kept.state);
        for (const [k, v] of Object.entries(kept.values ?? {})) data.set(k, v);
        finishStep(name, kept.values ?? {});
        if (opts.check && !(await testPlan(parseSentence(opts.check).actions, ctx, 5000, true))) {
          // What was kept no longer works: run the step again and keep the new result.
          rmSync(file, { force: true });
          return runAndKeep();
        }
        return undefined;
      });
    }
    return runAndKeep();
  });
  async function runAndKeep(): Promise<unknown> {
    const saved: Record<string, unknown> = {};
    const result = await step(
      sentence,
      () => collecting.run(saved, () => runActions(parseSentence(sentence).actions, ctx)),
      {
        box: opts.box ?? true,
        kind: opts.kind,
        tags: opts.tags,
      },
    );
    finishStep(name, saved);
    const s = focusedBrowser(ctx.ti);
    const state = s ? await s.context.storageState() : undefined;
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify({ state, values: saved }));
    return result;
  }
}

const collecting = new AsyncLocalStorage<Record<string, unknown>>();

const namedSentences = new Map<string, string>();
onSave((e) => {
  const store = collecting.getStore();
  if (store) store[e.key] = e.value;
});

/**
 * Check sentences without failing: true when they all pass, false otherwise, for example
 * if (await pb.test('the "Cookie" Button is visible')) await pb('click it').
 * Only check phrases are allowed; the default wait is one second.
 */
pb.test = async (sentence: string, opts: { page?: Page; timeout?: number } = {}): Promise<boolean> => {
  await loadActorFiles(process.cwd());
  await loadUsersFromData(process.cwd());
  await loadSelectorFiles(process.cwd());
  ensureProfile(currentSettings().profile);
  const plan = readClaim(sentence);
  const ti = info();
  const ctx = await newCtx({ page: opts.page }, ti, plan.actions[0]);
  const ok = await testPlan(plan.actions, ctx, opts.timeout ?? 1000);
  recordEvent({ type: 'check', sentence, result: ok });
  return ok;
};

/**
 * Run steps as an actor, then go back to the actor before, for example
 * await actingAs('alice', async () => { await pb('click the "Cart" Link'); }).
 */
export async function actingAs<T>(actor: string, fn: () => Promise<T>): Promise<T> {
  const ti = info();
  await loadActorFiles(process.cwd());
  await loadUsersFromData(process.cwd());
  const key = actor === 'I' || actor === 'me' ? 'me' : actorDef(actor) ? actor : keyOf(actor);
  const name = key === 'me' ? 'me' : (actorDef(key)?.name ?? key);
  // The user holds for this group only: when it ends, the user of the level above is back.
  return step(`as ${name}`, async () => {
    setActor(ti, key, data.scope);
    return fn();
  });
}

// ---------- $BROWSERS and $BROWSER: live, read with the normal syntax ----------

async function browserFacts(s: Session, focus: Session | undefined, type?: string, version?: string) {
  const tabs = await Promise.all(
    s.pages
      .filter((p) => !p.isClosed())
      .map(async (p, index) => ({
        index: index + 1,
        title: await p.title().catch(() => ''),
        url: p.url(),
        current: p === s.current,
      })),
  );
  const stored = await storedFacts(s).catch(() => ({ cookies: {}, localStorage: {}, sessionStorage: {} }));
  const size = s.current.viewportSize?.();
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
    example: "[owner = 'alice'].tab.title",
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
    example: 'tab.title',
    about: 'The browser in focus here: the same fields as one of $BROWSERS.',
  },
);
