// Running reusable steps on a Playwright page. pb() is an ordinary function call that
// wraps the plan in test.step, so reports show the sentence.
import {
  expect,
  type ElementHandle,
  type FrameLocator,
  type Locator,
  type Page,
  type TestInfo,
  test as base,
} from '@playwright/test';
import { AsyncLocalStorage } from 'node:async_hooks';
import { loadBlocks } from './blocks.ts';
import {
  currentIt,
  endTest,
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
  catalogEntry,
  flowNamed,
  flowNames,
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
  type ScopeKind,
  saveToRun,
  saveValue,
  step,
  writeMatches,
  fitsRule,
  type Rule,
  EndSignal,
  enclosingBlocks,
  namedElement,
  holdDefinitions,
  templateRootNames,
  scopeDefinition,
  runInScope,
} from '../data/index.ts';
import {
  activeVariants,
  type Category,
  categoryList,
  type Holds,
  hasProjectCategory,
  type Description,
  formatDescription,
  getCategory,
  nearPixels,
  slotOf,
  namedApart,
  type Variant,
  variantFind,
  variantName,
  stateDef,
  categoryWord,
  hasLineBreak,
  namePattern,
  normalizeText,
  textMatches,
  chooseAgain,
  type Signature,
  activeBranch,
  setActiveBranch,
  treeList,
  treeValue,
  parseDescription,
} from '../describe/index.ts';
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
  MARKER_CSS,
  MARKER_TYPE,
  outline,
  Snapshot,
  type SnapshotFile,
  snapshotData,
  viewerHtml,
  query,
  type SNode,
  type RevealAction,
  INPUT_ROLES as SNAP_INPUT_ROLES,
  NAME_NOISE,
  roleOf as snapRoleOf,
  TAG_ROLES as SNAP_TAG_ROLES,
  type WordsQuery,
  wordsFirst,
  drawnPseudo,
  IDENTITY_KEYS,
  wordsQueryFor,
} from '../snapshot/index.ts';
import { PbError } from '../registry/index.ts';
import {
  hasValue,
  nameForQuery,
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
} from '../template/index.ts';
import { causeLine, possibleCauses } from './causes.ts';
import { compileQuery, hasPicture, locatePicture, pageTreeOf, registerEngine } from './pagequery.ts';
import { categoryOf, keep, stateTree } from './predicate.ts';
import { ensurePacks, packAttrs, packPrefixes, packsNow } from './packs.ts';
import {
  ensureProfile,
  identityFallback,
  loadProfileBlocks,
  profileSections,
  trustedKeys,
  trustInForce,
  warnIfDistrusted,
} from './profiles.ts';
import {
  currentSettings,
  runSettings,
  SETTINGS_DEFAULTS,
  type Settings,
  diagnosisMay,
  type HooksPatch,
  type SettingsPatch,
  setRows,
  takeRows,
  useProfile,
  triggersInForce,
} from './settings.ts';
import { runProfileBodies } from './master.ts';
import { answerWhileBlock } from './blocked.ts';
import { keepSoftCopy, noteFailedTarget } from './failurecopy.ts';
import { inBackground, markRunning, waitForState } from './background.ts';
import { parseKeys } from './keys.ts';
import { afterTest, skipCleanups } from './pacing.ts';
import {
  clearStored,
  getStored,
  openOptions,
  setBrowserProp,
  setStored,
  storedFacts,
} from './browserprops.ts';
import { inScreen, screenElement } from './screen.ts';
import { isBigPage, newMoment, noteFindsHeld, noteFindTime } from './capture.ts';
import { checkPage, freezeForStep } from './frozen.ts';
import { maybePause, noteStep, scopeVerdict, takeRequest } from './breakpoints.ts';
import { type HookInfo, type HookKit, runHooks, runTriggerItem } from './hooks.ts';
import './convert.ts';
import { watchPage, watchStep } from './watching.ts';
import { noteFailingElement, recordPage } from './recording.ts';
import { syncAudit } from './auditblock.ts';
import { startPhraseCounters } from './phrasecounters.ts';
import { healthBefore, healthLine } from './health.ts';
import { namedSelectors } from '../select/index.ts';
import { appFlow, appsNamedIn, appValues, prepareApp } from './appfolders.ts';
import { noteAppVersion } from './appversion.ts';
import { recordCanvasText } from './canvastext.ts';
import { checkStandIn, findInClosed, isStandIn } from './closedfind.ts';
import { isPathRef, loadFlows, pathTarget, runTestByPath, testNamed } from './flows.ts';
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
import { resolveKeys } from '../driver/index.ts';
import { compareValues, type DriverState, runOnDriver } from './ondriver.ts';
import { blankedInLastShot, withMaskedPage } from './maskshot.ts';
import { pictureAtReach } from './reach.ts';
import { tagWay } from './tags.ts';
import { track } from './tracked.ts';
import {
  type ChangeEntry,
  changesSince,
  entryMatches,
  lastBlockStart,
  noteBlockStart,
  markSecretField,
  recordChanges,
} from './tense.ts';
import {
  fireTriggersAt,
  notePhraseStart,
  stopIfTold,
  TriggerStop,
  triggersHere,
  unwatchStep,
  watchLoads,
  watchStep as watchTriggers,
  type TriggerItem,
  type Triggers,
} from './triggers.ts';
import {
  failureSlot,
  listOf,
  parseSentence,
  VERB_RESULT,
  registerSentence,
  type StepAction,
  type Target,
  writeAction,
  underTheHood,
  writeTarget,
  ONLY_IF_RULES,
  type WheneverRow,
} from './grammar.ts';
import { WHENEVER_ON } from './whenon.ts';
import { allActions, readQuery, readsDataValues } from './bind.ts';
import {
  convert,
  coreOverrides,
  DataNode,
  DEFAULT_MODIFIER,
  type Operand as LexOperand,
  type Thing as LexThing,
  writeOperand as lexWriteOperand,
  definitionOf,
  Evaluator,
  ORDER_OPS,
  orderHolds,
  BLANKS,
  useBlanks,
  useLocale,
  useProfilesInForce,
  withData,
} from '../lexicon/index.ts';
import { local as localPath } from '../paths/index.ts';
import { pageAdapter } from './lexrun.ts';
import { findNamedLocator, nameLocator } from './named.ts';
import { isMany, quantityHolds } from './tally.ts';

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
  /** A readable address for this step (data-model decisions 7, 8, 20). */
  name?: string;
  /** A permanent ID, added by playblocks step.bookmark ({{#s7f3k2.id}}). */
  id?: string;
  /** Free labels for filtering (data-model decision 20). */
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
registerSource('parent', (key) => {
  const p = flowParent();
  if (!p)
    throw new PbError('E_STATE', `{{parent: ${key}}} is only for steps inside a flow`, {
      possibleCause:
        'this may be because the step runs outside any flow, so there is no parent to read (inside flow("Name", ...) there is one)',
    });
  return p.get(key);
});
// A flow given a user on purpose acts as that user (otherwise the test's user).
onFlowStart((input, scope, opts) => {
  if (typeof input.user === 'string' && input.user) setActor(info(), keyOf(input.user), scope);
  if (opts.profile) useProfile(scope, opts.profile as string | SettingsPatch);
});

export function currentPage(): Page | undefined {
  // A flow given a page on purpose uses it.
  const fp = flowPage() as Page | undefined;
  if (fp) return fp;
  const ti = info();
  return (ti && pages.get(ti)) ?? defaultPage;
}

// ---------- locating ----------

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function nameMatcher(
  text: string,
  exact: boolean,
  d?: Pick<Description, 'match' | 'caseSensitive' | 'mode'>,
): RegExp {
  const raw = String(resolve(text));
  // The comparing adverb decides the match (loosely: any case; precisely: exact; alphanumerically: letters).
  const mode = d?.mode ?? 'normal';
  if (d?.match === 'regex') return new RegExp(`^(?:${raw})$`, mode === 'ignore-case' ? 'i' : '');
  const how = d?.match === 'starts' ? 'starts' : d?.match === 'ends' ? 'ends' : exact ? 'is' : 'contains';
  return namePattern(raw, mode, how);
}

/** Where elements are looked for: a page, an element, or the inside of a frame. */
export type Root = Page | Locator | FrameLocator;

/** PlayBlocks' own layer (the Workbench overlay) is never a step's target. */
export const OUTSIDE_OVERLAY = ':not([data-pb-overlay], [data-pb-overlay] *)';
/**
 * The same, as a filter chained on a locator (loc.locator(NOT_OVERLAY)): it tests each candidate
 * instead of matching the whole document and intersecting.
 */
export const NOT_OVERLAY = `pb=${JSON.stringify({ op: 'operand', o: { k: 'css', v: '*' }, self: true })}`;

/** Roles that hold other things and are named by a heading or label near them, not by ink of their own. */
const CONTAINER_ROLES = new Set([
  'table',
  'grid',
  'treegrid',
  'list',
  'listbox',
  'region',
  'main',
  'navigation',
  'banner',
  'contentinfo',
  'complementary',
  'form',
  'search',
  'dialog',
  'alertdialog',
  'group',
  'tablist',
  'menu',
  'menubar',
  'tree',
  'toolbar',
  'article',
  'document',
  'radiogroup',
  'tabpanel',
  'figure',
  'section',
]);

const isFrame = (d: Description) => !!d.category && /^i?frames?$/i.test(d.category.trim());

/** Conditional variants of the type being found, settled on the page for this find. */
let holdsNow: Holds | undefined;
/** A row with no row markup, given as context: the words-first locator keeps its band. */
let rowBandNow: Description | undefined;
/** The words-first routes on (always, in steps); off only to measure against the engine without them. */
let wordsFirstOn = true;
/** Measurement only (scripts/wordsfirst-measure.ts): find without the words-first routes. */
export function setWordsFirst(on: boolean): void {
  wordsFirstOn = on;
}

/** The comparison word a description uses (the slots a type can route). */
function wordSlotOf(d: Description): 'is' | 'contains' | 'starts' | 'ends' | 'matches' {
  return d.match === 'starts'
    ? 'starts'
    : d.match === 'ends'
      ? 'ends'
      : d.match === 'regex'
        ? 'matches'
        : d.exact
          ? 'is'
          : 'contains';
}

/** The query a type stands for, apart from its words. */
function categoryQueryOf(c: Category): string | undefined {
  if (c.query) return c.query;
  if (c.css) return `css=${c.css}`;
  if (c.roles.length) return c.roles.map((r) => `role=${r}`).join(' OR ');
  return undefined;
}

/**
 * Attribute-name cleaning lists and the picture match switch (setting names). The
 * prefix lists live in profiles: the built-in profile tree's branch in force (the
 * general list on global), the platform profiles in force, then the project's own (`names.prefixes`);
 * the consonant-pair pattern comes from the tree too, and any profile node can switch it off.
 */
function nameLists(): { prefixes: string[]; noise: string[]; iconPictures: boolean; pattern?: string } {
  const pattern = treeValue('prefixPattern');
  const tree = { prefixes: treeList('prefixes'), ...(pattern ? { pattern } : {}) };
  try {
    const n = currentSettings().names;
    return {
      ...tree,
      prefixes: [...new Set([...tree.prefixes, ...(n?.prefixes ?? []), ...packPrefixes()])],
      noise: n?.noise ?? NAME_NOISE,
      iconPictures: n?.iconPictures ?? true,
    };
  } catch {
    return { ...tree, noise: NAME_NOISE, iconPictures: true };
  }
}

/**
 * How the words-first locator reached an element (every answer logs its route), read in
 * the page with the same function the engine runs. Only for the deep log.
 */
const routeFn = new Function(
  'el',
  'q',
  `const INPUT_ROLES = ${JSON.stringify(SNAP_INPUT_ROLES)};
const TAG_ROLES = ${JSON.stringify(SNAP_TAG_ROLES)};
${snapRoleOf.toString()}
const wordsFirst = ${wordsFirst.toString()};
const drawnPseudo = ${drawnPseudo.toString()};
const doc = el.ownerDocument;
const roots = [doc];
for (let i = 0; i < roots.length; i++) for (const e of roots[i].querySelectorAll('*')) if (e.shadowRoot) roots.push(e.shadowRoot);
const env = {
  roots,
  box: (e) => { const r = e.getBoundingClientRect(); return r.width || r.height ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : undefined; },
  shown: (e) => { try { return e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); } catch { return true; } },
  roleOf,
  style: (e) => { const cs = getComputedStyle(e); return [cs.fontWeight, cs.fontStyle, cs.backgroundColor, cs.color].join('|'); },
  pseudo: drawnPseudo,
};
const r = wordsFirst(q, env);
if (!r.found.includes(el)) return [];
const t = (el.textContent || '').replace(/[\\s\\u00a0]+/g, ' ').trim().slice(0, 24);
const id = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (t ? ' "' + t + '"' : '');
return [r.route[0], ...r.route.filter((l) => l.startsWith(id + ':'))].filter(Boolean);`,
) as (el: Element, q: WordsQuery) => string[];

async function wordsRoute(loc: Locator, t: Description, mode: StepMode): Promise<string | undefined> {
  if (t.text === undefined || !t.category) return undefined;
  const cat = getCategory(t.category);
  const q = cat
    ? wordsQueryFor(t, cat, { human: mode === 'human', clean: nameLists(), pictures: false })
    : undefined;
  if (!q) return undefined;
  const lines = await loc
    .first()
    .evaluate(routeFn, q)
    .catch(() => [] as string[]);
  return lines.length ? lines.join('; ') : undefined;
}

function candidates(root: Root, d: Description, mode: StepMode): Locator {
  if (d.selector) {
    const loc = compileQuery(root as Page, `@${d.selector}`, (r, dd) => candidates(r, dd, mode));
    return d.where ? loc.and(compileQuery(root as Page, d.where, (r, dd) => candidates(r, dd, mode))) : loc;
  }
  if (isFrame(d)) {
    const all = root.locator('iframe, frame');
    if (d.text === undefined) return all;
    const v = String(resolve(d.text)).replace(/"/g, '\\"');
    const byAttr = root.locator(
      `iframe[title="${v}" i], iframe[name="${v}" i], frame[title="${v}" i], frame[name="${v}" i]`,
    );
    // Also by its tab or a heading (linked names) and its id or name cleaned into words (batch 5,
    // G110 and G111): a frame's names are hidden names by nature, so human mode allows them.
    const cat = getCategory(d.category!);
    const wq = cat
      ? wordsQueryFor(d, { ...cat, hiddenNames: true }, { human: mode === 'human', clean: nameLists() })
      : undefined;
    return wq
      ? byAttr.or(root.locator(`pb=${JSON.stringify({ op: 'operand', o: { k: 'words', q: wq } })}`))
      : byAttr;
  }
  if (!d.category && d.text === undefined && d.where)
    return compileQuery(root as Page, d.where, (r, dd) => candidates(r, dd, mode)).locator(NOT_OVERLAY);
  const cat = d.category ? categoryOf(d, holdsNow) : undefined;
  if (d.category && !cat) throw new PbError('E_INPUT', `unknown element category "${d.category}"`);
  // What a comparison word reads: what the element holds. Text that is not
  // the exact name came with a comparison word (containing, starting with, ending with, matching,
  // with). On a type whose elements hold a value of their own (a Textbox, a Dropdown) it is compared
  // with what is typed or chosen, and only the name in front of the type and "labelled" read the
  // label. On any other type what an element holds is its text, found as before.
  // "with the text "Ann"" is the element's own text, exactly: the same reading.
  const ownText = d.spelling?.textWord === 'with the text';
  if (d.text !== undefined && (!d.exact || ownText) && !d.byName && namedApart(cat)) {
    const pattern = nameMatcher(d.text, d.exact, d);
    return candidates(
      root,
      { ...d, text: undefined, exact: true, match: undefined, mode: undefined, caseSensitive: undefined },
      mode,
    ).locator(
      `pb=${JSON.stringify({ op: 'operand', o: { k: 'held', re: pattern.source, flags: pattern.flags }, self: true })}`,
    );
  }
  // A type's own meaning for the comparison word: a routing block, a query with
  // $words standing for the quoted words; an empty slot keeps the built-in meaning.
  const slot = d.text !== undefined && cat?.words ? cat.words[wordSlotOf(d)] : undefined;
  if (slot) {
    const words = String(resolve(d.text!)).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const own = categoryQueryOf(cat!);
    const q = slot.replace(/\$words/g, words);
    let l = compileQuery(root, own ? `(${own}) AND (${q})` : q, (r, dd) => candidates(r, dd, mode));
    if (d.where) l = l.and(compileQuery(root as Page, d.where, (r, dd) => candidates(r, dd, mode)));
    return l.locator(NOT_OVERLAY);
  }
  const hiddenToo = mode === 'full' || d.states.includes('invisible');
  const name = d.text !== undefined ? nameMatcher(d.text, d.exact, d) : undefined;
  // States are no longer handed to getByRole: one predicate serves filters and checks.
  const st: Record<string, boolean> = {};
  let loc: Locator;
  if (cat?.query) {
    loc = compileQuery(root, cat.query, (r, dd) => candidates(r, dd, mode));
    // The name a person sees: its label, its own text, a placeholder, alt text, or a title. A label
    // wrapped round the control names it by the label's own words, never its options' text (G136:
    // Playwright's label text of `<label>Size <select>…</select></label>` is "Size SMLG"), so the
    // engine's name (the wrapping label without the control) is asked too.
    if (name)
      loc = loc.and(
        root
          .getByLabel(name)
          .or(
            root.locator(
              `pb=${JSON.stringify({ op: 'operand', o: { k: 'name', re: name.source, flags: name.flags } })}`,
            ),
          )
          .or(root.getByText(name))
          .or(root.getByPlaceholder(name))
          .or(root.getByAltText(name))
          .or(root.getByTitle(name)),
      );
  } else if (cat?.css) {
    loc = root.locator(cat.css);
    if (name) loc = loc.filter({ hasText: name });
  } else if (cat?.roles.length) {
    // On a very large page the name is compared in PlayBlocks' engine, chained on the role's
    // matches: the browser-side name reads each element's labels, which Chromium finds by walking
    // the whole document per element (20 s for 20,000 buttons).
    const fast = largeDocument && name && d.match !== 'regex';
    const opts = { ...(name && !fast ? { name } : {}), ...st, includeHidden: hiddenToo };
    const all = cat.roles.map((r) => {
      const l = root.getByRole(r as Parameters<Page['getByRole']>[0], opts);
      return fast && name
        ? l.locator(
            `pb=${JSON.stringify({ op: 'operand', o: { k: 'name', re: name.source, flags: name.flags }, self: true })}`,
          )
        : l;
    });
    if (name && cat.roles.some((r) => ['textbox', 'searchbox', 'spinbutton'].includes(r))) {
      all.push(root.getByLabel(name), root.getByPlaceholder(name));
    }
    loc = all.reduce((a, b) => a.or(b));
  } else {
    // A type found by its text with no text given (`the 1st Text`, `the Text containing "call"` in the
    // locked grammar): any element showing some text.
    loc = root.getByText(name ?? /\S/);
  }
  // Human mode names only what a person sees: the words a step
  // gives must be drawn on or for the element, not only heard by a screen reader or pushed out of
  // sight. An element type can allow hidden names (Category.hiddenNames, e.g. an icon button type).
  // Containers (tables, lists, regions, dialogs) are named by a heading or label near them, so
  // the rule is for the things a person acts on and reads. A control is also
  // found by the words it shows when they differ from its hidden name ("Dark" for "Dark mode").
  // Chained on the candidates (a "self" filter), so only they are tested.
  const letters = d.mode === 'letters';
  const cs = !!d.caseSensitive || d.mode === undefined || d.mode === 'normal' || d.mode === 'exact';
  const shown = (v: string, exact: boolean) =>
    `pb=${JSON.stringify({ op: 'operand', o: { k: 'shown', v, exact, letters, cs }, self: true })}`;
  if (
    mode === 'human' &&
    d.text !== undefined &&
    d.match !== 'regex' &&
    !cat?.hiddenNames &&
    !d.states.includes('invisible') &&
    !isFrame(d) &&
    !(cat?.roles.length && cat.roles.every((r) => CONTAINER_ROLES.has(r)))
  ) {
    const v = String(resolve(d.text)).trim();
    if (v) {
      const byShown =
        cat?.roles.length && !cat.query && !cat.css
          ? cat.roles
              .map((r) =>
                root.getByRole(r as Parameters<Page['getByRole']>[0], { ...st, includeHidden: false }),
              )
              .reduce((a, b) => a.or(b))
              .locator(shown(v, d.exact && !d.match))
          : undefined;
      loc = loc.locator(shown(v, false));
      if (byShown) loc = loc.or(byShown);
    }
  }
  // Words first: the quoted words, then the type's routes (linked, shared box, flat
  // run, column band, row label, value beside, linked name, attributes, look). Every element any
  // source names joins one set, in page order, no ranking. A type named by its look alone, and a
  // Column, are found by the route only.
  if (cat && !isFrame(d) && wordsFirstOn) {
    // A type defined by a query (a reference with its own variants, Toggle) tells its elements in the
    // page by that query; one the engine cannot run has no words route.
    const typeTree = !cat.roles.length && !cat.css && cat.query ? pageTreeOf(cat.query) : undefined;
    const wq =
      !cat.roles.length && !cat.css && cat.query && !typeTree
        ? undefined
        : wordsQueryFor(d, cat, {
            human: mode === 'human' && !d.states.includes('invisible'),
            clean: nameLists(),
            pictures: nameLists().iconPictures,
            ...(rowBandNow ? { row: rowBandNow } : {}),
            ...(typeTree ? { typeTree } : {}),
            attrs: [...new Set([...treeList('nameAttributes'), ...packAttrs()])],
          });
    if (wq) {
      const wl = root.locator(`pb=${JSON.stringify({ op: 'operand', o: { k: 'words', q: wq } })}`);
      // A type whose own words name it only when it has no header (a Cell)
      // is found by its words through the route alone: the role's own name would bring back every
      // cell that shows the words.
      const headerNamed = d.text !== undefined && !!cat.routes?.includes('on it without a header');
      loc =
        (cat.look && d.text === undefined) || cat.columnOnly || rowBandNow || headerNamed ? wl : loc.or(wl);
    }
  }
  // The type's unrestricted query joins outside human mode (two queries per definition).
  if (cat?.unrestricted && mode !== 'human') {
    let extra = compileQuery(root, cat.unrestricted, (r, dd) => candidates(r, dd, mode));
    if (name) extra = extra.filter({ hasText: name }).or(extra.and(root.getByLabel(name)));
    loc = loc.or(extra);
  }
  if (cat?.wordless)
    loc = loc.locator(`pb=${JSON.stringify({ op: 'operand', o: { k: 'wordless' }, self: true })}`);
  // Filters come from the same root, so they stay in the same frame.
  const page = { locator: (css: string) => root.locator(css) };
  for (const s of d.states) {
    // One predicate for filters and checks: the matched variant's slot, the type's,
    // the default element's, else the built-in meaning.
    const tree = stateTree(s, d.category, d.variant, holdsNow);
    if (tree) {
      loc = keep(loc, tree);
      continue;
    }
    // Shown or not: visible and displayed keep
    // the shown ones; invisible and hidden keep those present but not shown (by default they agree;
    // a type can tell them apart).
    if (s === 'visible' || s === 'displayed' || s === 'invisible' || s === 'hidden') {
      loc = loc.filter({ visible: s === 'visible' || s === 'displayed' });
      continue;
    }
    // The element type's own way of showing the state first, then the standard one.
    const css =
      cat?.states?.[s] ??
      {
        required: '[required], [aria-required="true"]',
        readonly: '[readonly], [aria-readonly="true"]',
        'read-only': '[readonly], [aria-readonly="true"]',
        focused: ':focus',
        editable: ':enabled:not([readonly])',
      }[s] ??
      stateDef(s)?.css;
    // Filled and empty read what the field holds now (the typed value), in the page.
    if (!css && (s === 'filled' || s === 'empty')) {
      loc = loc.and(
        page.locator(`pb=${JSON.stringify({ op: 'operand', o: { k: 'filled', want: s === 'filled' } })}`),
      );
      continue;
    }
    if (!css && stateDef(s))
      throw new PbError('E_UNSUPPORTED', `"${s}" works in checks, not yet as a filter: ensure ... is ${s}`);
    if (css) loc = loc.and(page.locator(css));
  }
  if (d.where) loc = loc.and(compileQuery(root as Page, d.where, (r, dd) => candidates(r, dd, mode)));
  return loc.locator(NOT_OVERLAY);
}

async function pick(loc: Locator, d: Description, page: Page, mode: StepMode): Promise<Locator> {
  const rels = d.context.filter((c) => c.rel !== 'in' && c.rel !== 'contains');
  if (!rels.length) {
    // No position: every match here; find() takes the first in reading order once every filter
    // (areas, exclusions) is applied.
    if (mode === 'full') {
      // Full mode ranks what a person sees first: shown ones, then
      // hidden ones, page order within each, for a single pick and for numbering alike.
      const shown = loc.filter({ visible: true });
      const hidden = loc.filter({ visible: false });
      const nShown = await shown.count();
      if (d.ordinal === undefined) return nShown ? shown : loc;
      if (d.ordinal === -1) return (await hidden.count()) ? hidden.last() : shown.last();
      return d.ordinal <= nShown ? shown.nth(d.ordinal - 1) : hidden.nth(d.ordinal - 1 - nShown);
    }
    if (d.ordinal === undefined) return loc;
    return d.ordinal === -1 ? loc.last() : loc.nth(d.ordinal - 1);
  }
  await loc.first().waitFor({ state: 'attached' });
  const n = await loc.count();
  let idx = [...Array(n).keys()];
  let sorted: number[] | undefined;
  for (const c of rels) {
    const tgt = (await locate(page, c.target, mode)).first();
    const tEl = await tgt.elementHandle();
    const tBox = await tgt.boundingBox();
    const keep: { i: number; d: number }[] = [];
    for (const i of idx) {
      const el = loc.nth(i);
      if (c.rel === 'after' || c.rel === 'before') {
        const pos = await el.evaluate((e, t) => (t as Node).compareDocumentPosition(e), tEl);
        const following = (pos & 4) !== 0 && (pos & 16) === 0;
        const preceding = (pos & 2) !== 0 && (pos & 8) === 0;
        if (c.rel === 'after' ? following : preceding) keep.push({ i, d: 0 });
        continue;
      }
      const b = await el.boundingBox();
      if (!b || !tBox) continue;
      const [cx, cy, tx, ty] = [
        b.x + b.width / 2,
        b.y + b.height / 2,
        tBox.x + tBox.width / 2,
        tBox.y + tBox.height / 2,
      ];
      const dist = Math.hypot(cx - tx, cy - ty);
      const sameRow = Math.abs(cy - ty) < Math.max(b.height, tBox.height);
      const sameCol = Math.abs(cx - tx) < Math.max(b.width, tBox.width);
      const ok =
        c.rel === 'near'
          ? dist <= nearPixels(d.category, d.variant) &&
            (await el.evaluate((e, t) => !e.contains(t as Node) && !(t as Node).contains(e), tEl))
          : c.rel === 'left of'
            ? cx < tBox.x && sameRow
            : c.rel === 'right of'
              ? cx > tBox.x + tBox.width && sameRow
              : c.rel === 'above'
                ? cy < tBox.y && sameCol
                : cy > tBox.y + tBox.height && sameCol;
      if (ok) keep.push({ i, d: dist });
    }
    if (c.rel === 'near' || c.rel.endsWith(' of') || c.rel === 'above' || c.rel === 'below')
      sorted = keep.sort((a, b) => a.d - b.d).map((k) => k.i);
    idx = keep.map((k) => k.i);
    if (sorted) idx = sorted;
  }
  if (!idx.length) throw new PbError('E_NOT_FOUND', 'no element matches the description and its context');
  const at = d.ordinal === undefined ? 0 : d.ordinal === -1 ? idx.length - 1 : d.ordinal - 1;
  if (idx[at] === undefined) throw new PbError('E_NOT_FOUND', `there is no element number ${d.ordinal}`);
  // Several matches and no position: the first in reading order.
  return loc.nth(idx[at]);
}

/** Set while a description on a very large page is turned into a locator (see candidates). */
let largeDocument = false;
const LARGE_DOCUMENT = 15_000;
const docSize = new WeakMap<Page, { at: number; n: number }>();

/** Whether the page's document is very large (counted at most every 2 s). */
async function isLargeDocument(page: Page): Promise<boolean> {
  if (typeof page?.evaluate !== 'function') return false;
  if (isBigPage(page)) return true;
  const k = docSize.get(page);
  if (k && Date.now() - k.at < 2000) return k.n > LARGE_DOCUMENT;
  const n = await page.evaluate(() => document.getElementsByTagName('*').length).catch(() => 0);
  docSize.set(page, { at: Date.now(), n });
  return n > LARGE_DOCUMENT;
}

/** Resolve an element description to a Playwright locator (under root, if given). */
export async function locate(
  page: Page,
  d: Description,
  mode: StepMode = 'human',
  start: Root = page,
): Promise<Locator> {
  const root: Root = start;
  if (d.group !== undefined)
    throw new PbError('E_INPUT', 'a group is never found by itself: say what is in it', {
      possibleCause:
        'this may be because a group is only a context for what is in it (every Row in the 2nd group)',
    });
  // "the first Cell with the text "Ann"" counts first, then filters: the first
  // Cell, if its text is Ann. "the first "Ann" Cell" filters first.
  if (d.spelling?.textWord === 'with the text' && d.ordinal !== undefined && d.text !== undefined) {
    const counted = await locate(
      page,
      { ...d, text: undefined, exact: true, spelling: undefined },
      mode,
      start,
    );
    const named = await locate(
      page,
      { ...d, ordinal: undefined, spelling: undefined, context: d.context.filter((c) => c.rel === 'in') },
      mode,
      start,
    );
    return counted.and(named);
  }
  // A column given as context ("in the "Price" Column"): the elements in that column's band.
  const colCtx = d.context.find(
    (x) => x.rel === 'in' && !!x.target.category && categoryWord(x.target.category)?.own === 'column',
  );
  if (colCtx) {
    const rest = { ...d, context: d.context.filter((x) => x !== colCtx) };
    const inner = await locate(page, { ...rest, ordinal: undefined, every: true }, mode, start);
    const col = await locate(page, { ...colCtx.target, every: true }, mode, start);
    const inCol = inner.and(col.or(col.locator('*')));
    if (d.every || d.plural || d.quantity !== undefined || d.ordinal === undefined) return inCol;
    return d.ordinal === -1 ? inCol.last() : inCol.nth(d.ordinal - 1);
  }
  // A row given as context on a grid with no row markup ("in the "Di" Row" on a div grid): when no
  // Row element answers, the row is its label's horizontal band (the words-first row band).
  const rowCtx = d.context.find(
    (x) =>
      x.rel === 'in' &&
      !!x.target.category &&
      categoryWord(x.target.category)?.own === 'row' &&
      x.target.text !== undefined,
  );
  if (rowCtx && d.category && getCategory(d.category)?.routes?.length && !rowBandNow) {
    // Only where no row markup holds the words at all: a marked-up row is named by its label
    // cell (on a clue) or its whole text, never guessed.
    const rows = await locate(
      page,
      { ...rowCtx.target, exact: false, match: undefined, every: true },
      mode,
      start,
    ).catch(() => undefined);
    if (rows && (await rows.count().catch(() => 0)) === 0) {
      rowBandNow = rowCtx.target;
      try {
        return await locate(page, { ...d, context: d.context.filter((x) => x !== rowCtx) }, mode, start);
      } finally {
        rowBandNow = undefined;
      }
    }
  }
  // Conditional variants: settle each "when" and "unless" query here, once per find.
  const raw = d.category ? getCategory(d.category) : undefined;
  const conds = [
    ...new Set(
      activeVariants(raw ?? { roles: [] }).flatMap((v) => [v.when, v.unless].filter((x): x is string => !!x)),
    ),
  ];
  const prevHolds = holdsNow;
  if (conds.length) {
    const held = new Map<string, boolean>();
    for (const q of conds)
      held.set(
        q,
        (await compileQuery(start, q, (r, dd) => candidates(r, dd, mode))
          .count()
          .catch(() => 0)) > 0,
      );
    holdsNow = (q) => held.get(q) ?? false;
    recordEvent({
      type: 'deep',
      kind: 'find',
      msg: `${d.category}: ${[...held].map(([q, h]) => `${q} ${h ? 'holds' : 'does not hold'}`).join('; ')}`,
    });
  }
  try {
    return await locateIn(page, d, mode, start, root);
  } finally {
    holdsNow = prevHolds;
  }
}

async function locateIn(
  page: Page,
  d: Description,
  mode: StepMode,
  start: Root,
  root0: Root,
): Promise<Locator> {
  let root = root0;
  for (const c of d.context.filter((x) => x.rel === 'in' && x.target.group === undefined)) {
    // A named element as the place to look in (`click the "OK" Button in {{d}}`; held 2026-12-11
    // 09:36): that same element, found the way a named target is.
    const ref = namedTarget(c.target);
    if (ref) {
      const got = await findNamedLocator(ref, root0 as Page | Locator, async (desc) => {
        const t = readTarget(desc);
        if ('it' in t) return undefined;
        return locate(page, t as Description, mode, root0)
          .then((l) => l.first())
          .catch(() => undefined);
      });
      if (got.warning) recordEvent({ type: 'log', level: 'warn', msg: got.warning });
      if (!got.found)
        throw new PbError('E_NOT_FOUND', `${c.target.text}: the named element was not found`, {
          possibleCause: 'this may be because the element it names is no longer on the page',
        });
      root = got.found;
      continue;
    }
    const inner = (await locate(page, c.target, mode, root)).first();
    if (isFrame(c.target)) {
      root = inner.contentFrame();
      continue;
    }
    root = inner;
    // The whole owns `in`: a type whose relations part says `in: opens` also holds what it opens
    // (aria-controls, aria-owns), a list drawn elsewhere on the page.
    if (
      c.target.category &&
      slotOf(c.target.category, 'relations', 'in', c.target.variant)?.value === 'opens'
    ) {
      const ids = await inner
        .evaluate((e) =>
          `${e.getAttribute('aria-controls') ?? ''} ${e.getAttribute('aria-owns') ?? ''}`
            .split(/\s+/)
            .filter(Boolean),
        )
        .catch(() => [] as string[]);
      for (const id of ids) root = (root as Locator).or(page.locator(`[id="${id.replace(/"/g, '\\"')}"]`));
    }
  }
  // "... in the 2nd group": the matches that share their closest
  // container, numbered in page order; a parent or grandparent group is the same step repeated.
  const inGroup = d.context.find((x) => x.rel === 'in' && x.target.group !== undefined);
  largeDocument = await isLargeDocument(page);
  let base: Locator;
  try {
    base = candidates(
      root,
      { ...d, context: d.context.filter((x) => x !== inGroup && x.rel !== 'contains'), item: undefined },
      mode,
    );
  } finally {
    largeDocument = false;
  }
  // A Section is found by its label too, unless the project defines it.
  if (d.text !== undefined && d.category && isBuiltinSection(d.category)) {
    const byLabel = await sectionsByLabel(root, d);
    if (byLabel) base = base.or(byLabel);
  }
  // "containing the "Total" Text": the elements that hold a match. A position in
  // the inner description counts inside each candidate first ("the Row containing the first Cell
  // with the text "Ann"": rows whose first cell is Ann).
  for (const c of d.context.filter((x) => x.rel === 'contains'))
    base = await holding(page, base, c.target, mode, start);
  const loc = inGroup ? await inGroupOf(base, inGroup.target) : base;
  const picked = d.every || d.plural || d.quantity !== undefined ? loc : await pick(loc, d, page, mode);
  if (d.parentLevel) return parentOf(picked, d.parentLevel);
  return d.item ? itemOf(picked, base, d) : picked;
}

/** The candidates that hold a match of the inner description (the "contains" relation). */
async function holding(
  page: Page,
  base: Locator,
  inner: Description,
  mode: StepMode,
  start: Root,
): Promise<Locator> {
  const nothing = base.and(base.locator('xpath=self::*[false()]'));
  if (inner.ordinal === undefined && !inner.context.length && inner.spelling?.textWord !== 'with the text') {
    const relative = isFrameLocator(start) ? start : page;
    return base.filter({ has: candidates(relative, { ...inner, every: false }, mode) });
  }
  const n = Math.min(await base.count().catch(() => 0), 500);
  const keep: Locator[] = [];
  for (let i = 0; i < n; i++) {
    const cand = base.nth(i);
    const hit = await locate(page, inner, mode, cand).catch(() => undefined);
    if (hit && (await hit.count().catch(() => 0)) > 0) keep.push(cand);
  }
  return keep.length ? keep.reduce((a, b) => a.or(b)) : nothing;
}

const isFrameLocator = (r: Root): boolean =>
  typeof (r as FrameLocator).frameLocator === 'function' && typeof (r as Locator).count !== 'function';

/**
 * The parent (or grandparent) of a Section: the nearest container that takes in another Section's
 * label, then the next one up (the same step as for groups).
 */
async function parentOf(picked: Locator, level: 1 | 2): Promise<Locator> {
  const one = picked.first();
  const up: number = await one.evaluate((el, level) => {
    const heads = (root: Element) =>
      Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"], legend')).filter((h) =>
        (h.textContent ?? '').trim(),
      ).length;
    let have = heads(el);
    let n = 0;
    let found = 0;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      n++;
      const now = heads(a);
      if (now > have) {
        found++;
        have = now;
        if (found === level) return n;
      }
    }
    return 0;
  }, level);
  if (!up)
    throw new PbError(
      'E_NOT_FOUND',
      `there is no ${level === 2 ? 'grandparent' : 'parent'} Section around it`,
    );
  return one.locator(`xpath=ancestor::*[${up}]`);
}

/** The built-in Section type (a project's own Section definition replaces the label rule). */
function isBuiltinSection(name: string): boolean {
  const w = categoryWord(name);
  return w?.own === 'section' && !hasProjectCategory('section');
}

/**
 * Sections found by their label: from the label text, climb the
 * ancestors and keep the biggest container where that text is still the first visible text, nothing
 * interactive comes before it, and real content follows it; stop before an ancestor that would also
 * take in a neighbouring section's label.
 */
async function sectionsByLabel(root: Root, d: Description): Promise<Locator | undefined> {
  const labels = root.getByText(d.text!, { exact: d.exact && d.match === undefined });
  const n = await labels.count();
  const found: Locator[] = [];
  for (let k = 0; k < Math.min(n, 20); k++) {
    const l = labels.nth(k);
    const up = await l
      .evaluate((label) => {
        const ACT =
          'a[href], button, input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"]), [role=button], [role=link], [role=checkbox], [role=tab], [role=menuitem]';
        const words = (e: Element) =>
          ((e as HTMLElement).innerText ?? e.textContent ?? '').replace(/\s+/g, ' ').trim();
        const want = words(label);
        if (!want) return -1;
        // A neighbouring section's label looks like this one: the same tag, or a heading of any level.
        const like = (e: Element) =>
          e !== label &&
          !label.contains(e) &&
          !e.contains(label) &&
          (e.tagName === label.tagName ||
            (/^H[1-6]$/.test(label.tagName) && /^H[1-6]$/.test(e.tagName)) ||
            (label.getAttribute('role') === 'heading' && e.getAttribute('role') === 'heading')) &&
          !!words(e);
        let best = 0;
        let depth = 0;
        for (
          let a = label.parentElement;
          a && a !== document.body && a !== document.documentElement;
          a = a.parentElement
        ) {
          depth++;
          if (!words(a).startsWith(want)) break;
          const before = Array.from(a.querySelectorAll(ACT)).some(
            (x) => !label.contains(x) && x.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING,
          );
          if (before) break;
          if (Array.from(a.querySelectorAll('*')).some(like)) break;
          // Real content follows the label: more than the label's own words.
          if (words(a).length > want.length) best = depth;
        }
        return best;
      })
      .catch(() => -1);
    if (up > 0) found.push(l.locator(`xpath=ancestor::*[${up}]`));
  }
  return found.length ? found.reduce((a, b) => a.or(b)) : undefined;
}

/** The composite's node for an element on the page (its ref from the last capture), if any. */
async function nodeOf(
  el: Locator,
): Promise<
  { snap: Snapshot; node: SNode; driver: { reveal(r: RevealAction[]): Promise<void> } } | undefined
> {
  const page = el.page();
  try {
    const { pageCapture } = await import('./capture.ts');
    const cap = await pageCapture(page);
    const snap = new Snapshot(cap.file);
    const handle = await el.elementHandle({ timeout: 500 });
    const ref = handle ? await cap.driver.refOf(handle) : undefined;
    return ref && snap.byRef.has(ref) ? { snap, node: snap.node(ref), driver: cap.driver } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * What the composite says it takes to show an element no section or control names in the markup's
 * own words (a tab, a popover, a hover menu): do it when the setting "reveal" allows each step,
 * else fail at once and say what a person would do first. Covers
 * are left to the wait (they often go away by themselves); their reason is added if it times out.
 */
async function compositeReveal(first: Locator): Promise<void> {
  const found = await nodeOf(first);
  if (!found || found.node.level !== 'reachable') return;
  const steps = (found.node.reveal ?? []).filter((r) => r.action !== 'scroll' && r.action !== 'dismiss');
  if (!steps.length) return;
  const allow = currentSettings().reveal;
  const { revealWords } = await import('./ondriver.ts');
  const say = steps.map((r) => revealWords(found.snap, r)).join(', then ');
  if (steps.every((r) => allow[r.action as keyof typeof allow])) {
    autoOpened(say, [...new Set(steps.map((r) => r.action))]);
    await found.driver.reveal(steps);
    return;
  }
  const off = [...new Set(steps.map((r) => r.action).filter((x) => !allow[x as keyof typeof allow]))];
  const allowLine = `reveal: { ${off.map((x) => `${x}: true`).join(', ')} } would let steps do it on their own`;
  // Hover-only content is not displayed until hovered: "appears on hover".
  throw new PbError('E_STATE', `the element is not shown yet: a person would first ${say}`, {
    possibleCause: steps.some((r) => r.action === 'hover')
      ? `appears on hover: it may show only while the mouse is over it, and the test may not ${say} first (${allowLine})`
      : `the test may not ${say} first, and the setting reveal keeps steps from doing it on their own (${allowLine})`,
  });
}

/**
 * A step that timed out on its element: add what the composite knows (hidden and why, covered by
 * what, transparent, the reveal it needs), so the failure says why and not only that time ran out.
 */
/**
 * Which filter emptied a set ("3 Links start with "A", none of them is displayed"): the
 * description applied one filter at a time on the composite, counting after each.
 */
export function emptiedBy(snap: Snapshot, t: Description, mode: StepMode = 'human'): string | undefined {
  if (!t.category && t.text === undefined) return undefined;
  const count = (d: Description) => {
    try {
      return query(
        snap,
        formatDescription({ ...d, ordinal: undefined, every: true, plural: false, quantity: undefined }),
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
      ...(t.mode ? { mode: t.mode } : {}),
    };
    const how =
      t.match === 'starts'
        ? 'starting with'
        : t.match === 'ends'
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
    steps.push({ what: `${c.rel} ${formatDescription(c.target)}`, d });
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
    const hit = query(snap, writeTarget(t), { mode: 'full' })[0];
    if (!hit) {
      // An empty set: name the filter that emptied it.
      const line = emptiedBy(snap, t as Description, ctx.mode);
      if (line) addToError(e, `The filters: ${line}`);
      return;
    }
    const n = snap.node(hit.ref);
    const { revealWords } = await import('./ondriver.ts');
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

/** The matches inside one group (numbered by the group's place in the page). */
async function inGroupOf(loc: Locator, g: Description): Promise<Locator> {
  const els = await loc.elementHandles();
  const idx: number[] = await loc.page().evaluate(
    ({ els, level }) => {
      // Each match's group container: its nearest ancestor holding more than one match (none: on its
      // own). A parent group is the same step over the containers, and a grandparent once more.
      const holding = (from: Element, pool: Element[]): Element | null => {
        for (let a = from.parentElement; a; a = a.parentElement) {
          let n = 0;
          for (const x of pool) if (x !== a && a.contains(x) && ++n > 1) return a;
        }
        return null;
      };
      const list = els as Element[];
      let conts = list.map((e) => holding(e, list));
      for (let l = 0; l < level; l++) {
        const uniq = [...new Set(conts.filter((x): x is Element => !!x))];
        const up = new Map(uniq.map((c) => [c, holding(c, uniq)]));
        conts = conts.map((c) => (c ? (up.get(c) ?? c) : c));
      }
      const order: (Element | number)[] = [];
      return conts.map((c, k) => {
        const key = c ?? k;
        if (!order.includes(key)) order.push(key);
        return order.indexOf(key);
      });
    },
    { els, level: g.group ?? 0 },
  );
  const groups = new Set(idx).size;
  const want =
    g.ordinal === undefined ? (groups === 1 ? 0 : undefined) : g.ordinal === -1 ? groups - 1 : g.ordinal - 1;
  if (want === undefined)
    throw new PbError(
      'E_AMBIGUOUS',
      `there are ${groups} ${['groups', 'parent groups', 'grandparent groups'][g.group ?? 0]}: say which`,
      {
        possibleCause:
          'this may be because no position says which group (in the 1st group, in the last group)',
      },
    );
  const keep = idx.map((v, k) => (v === want ? k : -1)).filter((k) => k >= 0);
  if (!keep.length) return loc.locator('pb-no-match');
  return keep.map((k) => loc.nth(k)).reduce((a, b) => a.or(b));
}

/** The item of a match: its highest wrapper that holds no other match (just below its group). */
async function itemOf(picked: Locator, all: Locator, d: Description): Promise<Locator> {
  if (d.every || d.plural || d.quantity !== undefined)
    throw new PbError('E_UNSUPPORTED', '"the item of" works on one element', {
      possibleCause:
        'this may be because the element named matches several (the item of the 2nd Row names one)',
    });
  const one = picked.first();
  const pool = await all.elementHandles();
  const up: number = await one.evaluate((el, pool) => {
    let n = 0;
    for (let a = el.parentElement; a; a = a.parentElement) {
      if ((pool as Element[]).some((x) => x !== el && a.contains(x))) break;
      if (a === document.body || a === document.documentElement) break;
      n++;
    }
    return n;
  }, pool);
  return up ? one.locator(`xpath=ancestor::*[${up}]`) : one;
}

/**
 * Expand collapsed ancestors the way a person would, so the element can be seen. Only when the
 * setting "reveal" allows expanding (off by default); otherwise a step whose
 * element sits in a closed section fails and names the control that opens it.
 */
export async function revealLocator(loc: Locator, allowExpand = true): Promise<void> {
  const first = loc.first();
  // One look at the element: there, drawn, and not pushed off the page's start. One call instead
  // of three: on a big page each call costs a pass, and a trace snapshot.
  // evaluateAll does not wait: nothing there is an answer too.
  // Stand-ins (canvas text, closed roots) refuse evaluateAll, at once: the old way then.
  const look = await Promise.resolve()
    .then(() =>
      first.evaluateAll((els) => {
        const el = els[0];
        if (!el) return 'none' as const;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        // As Playwright's isVisible: a box, and drawn (a closed <details> keeps a box but is not).
        const drawn =
          (el as Element & { checkVisibility?: (o?: object) => boolean }).checkVisibility?.({
            visibilityProperty: true,
          }) !== false;
        return {
          shown: r.width > 0 && r.height > 0 && cs.visibility === 'visible' && drawn,
          off: r.right <= 0 || r.bottom <= 0,
        };
      }),
    )
    .catch(() => undefined);
  if (look === 'none') return;
  if (look?.shown && !look.off) return;
  if (!look && !(await first.count())) return;
  // A slide-out menu is drawn but pushed off the page's start, where no scrolling
  // reaches: closed like a collapsed panel, so it follows the same rule.
  if (!look && (await first.isVisible())) {
    let off = false;
    try {
      off = await first.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.right <= 0 || r.bottom <= 0;
      });
    } catch {
      // A stand-in (canvas text, a closed shadow part) has no page element to measure.
    }
    if (!off) return;
  }
  const list = await first.evaluateHandle((el) => {
    const out: Element[] = [];
    for (let a = el.parentElement; a; a = a.parentElement) {
      if (a.tagName === 'DETAILS' && !(a as HTMLDetailsElement).open) {
        const s = Array.from(a.children).find((c) => c.tagName === 'SUMMARY');
        if (s) out.unshift(s);
      }
      if (a.id) {
        const c = document.querySelector(`[aria-controls~="${CSS.escape(a.id)}"][aria-expanded="false"]`);
        if (c) out.unshift(c);
      }
    }
    return out;
  });
  const controls = [...(await list.getProperties()).values()].map((h) => h.asElement()).filter((e) => !!e);
  if (!controls.length) return compositeReveal(first);
  if (!allowExpand) {
    // The hint names the control by the project's own element type when one fits (call 20, a
    // Toggle), else as a person finds it: a summary by its text, anything else as a Button.
    const own = categoryList()
      .filter((c) => c.source === 'project')
      .map((c) => ({ name: c.name, css: getCategory(c.name)?.css }))
      .filter((c): c is { name: string; css: string } => !!c.css);
    const names = await Promise.all(
      controls.map(async (c) => {
        let kind: string | undefined;
        for (const t of own)
          if (await c.evaluate((el, q) => el.matches(q), t.css).catch(() => false)) {
            kind = t.name.replace(/\b\w/g, (x) => x.toUpperCase());
            break;
          }
        return c.evaluate((el, k) => {
          const name = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
          // A summary has no button role in the browser's accessibility tree: it is found by its text.
          const kind = k ?? (el.tagName === 'SUMMARY' ? 'Text' : 'Button');
          return `click the "${name.slice(0, 60)}" ${kind}`;
        }, kind);
      }),
    );
    const say = names.join(', then ');
    throw new PbError('E_STATE', `the element is in a closed section: a person would first ${say}`, {
      possibleCause: `the test may not ${say} first, and the setting reveal keeps steps from expanding sections on their own (reveal: { expand: true } would allow it)`,
    });
  }
  const opened = await Promise.all(
    controls.map((c) =>
      c.evaluate(
        (el) =>
          `click the "${(el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)}"`,
      ),
    ),
  );
  autoOpened(opened.join(', then '), ['expand']);
  for (const el of controls) await el.click();
}

/** What steps opened by themselves in the phrase running now. */
let openedNow: string[] = [];

/**
 * A step opened something by itself (a reveal kind the setting turned on): a run-log line each
 * time, and a failure in the same phrase says it tried.
 */
function autoOpened(what: string, kinds: string[]): void {
  openedNow.push(what);
  recordEvent({
    type: 'log',
    level: 'warn',
    msg: `opened by itself (reveal: ${kinds.join(', ')} on): ${what}`,
  });
}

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
  const v = resolve((a.value ?? '').replace(/\[\[([\s\S]*?)\]\]/g, '$1'));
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
const eachRoot = new AsyncLocalStorage<{ page: Page; loc: Locator } | undefined>();

function useEachRoot(ctx: RunCtx): void {
  const r = eachRoot.getStore();
  if (r && r.page === ctx.page) {
    ctx.root = r.loc;
    // "it" in steps nested under a colon with a subject is that subject.
    ctx.prev ??= r.loc;
  }
}

/**
 * Where a loop's "as" name goes: the data side stores a named element (its
 * description, trusted key and snapshot, with .live and .query). The default saves the member as it
 * was found; the data builder replaces it with its own store.
 */
export type NamedElementStore = (
  name: string,
  item: unknown,
  found: { what: string; loc?: Locator },
) => void | Promise<void>;
let namedStore: NamedElementStore = async (name, item, found) => {
  // An element: the data side's named element (description, trusted key, snapshot; .live, .query).
  if (found.loc) {
    const type =
      /^(?:the\s+|a\s+|an\s+)?(?:\d+(?:st|nd|rd|th)\s+|"[^"]*"\s+)*([A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)/.exec(
        found.what,
      )?.[1];
    const one = type ? (categoryWord(type)?.singular ?? type) : 'Element';
    await nameLocator(name, found.loc, {
      type: one[0].toUpperCase() + one.slice(1),
      description: found.what,
    });
    return;
  }
  data.set(name, item);
};
export function setNamedElementStore(fn: NamedElementStore): void {
  namedStore = fn;
}

/** A target that is only a named element's reference: {{order}}, {{order.live}}, {{order.query}}. */
function namedTarget(t?: Target): { $named: string; via: 'live' | 'query' } | undefined {
  if (!t || 'it' in t) return undefined;
  const d = t as Description;
  if (d.category || d.text === undefined || d.context.length) return undefined;
  const m = /^\{\{([A-Za-z_$][\w$-]*)(?:\.(live|query))?\}\}$/.exec(d.text.trim());
  if (!m || !namedElement(m[1])) return undefined;
  return { $named: m[1], via: (m[2] as 'live' | 'query' | undefined) ?? 'live' };
}

/** A description read back from its text (a named element's stored description). */
function readTarget(desc: string): Target {
  // A description is read by the grammar; one stored in the describe module's own words (a named
  // element saved before) is read by that module (the grammar core keeps the two apart).
  let a: StepAction | undefined;
  try {
    a = parseSentence(`click ${desc}`).actions[0];
  } catch {
    return parseDescription(desc);
  }
  if (a?.target) return a.target;
  throw new PbError('E_INPUT', `cannot read the description "${desc}"`);
}

/** The short "no action" label: the step ran on nothing, so nothing was done. */
function noActionLabel(a: StepAction, why: 'no' | 'not' | 'empty'): void {
  recordEvent({ type: 'noAction', text: writeAction({ ...a, noAction: undefined }), why });
  info()?.annotations.push({ type: 'no action', description: writeAction(a) });
}

/** The empty-set setting for every: fail (default), warn or silent. */
function emptyEveryAllows(what: string): boolean {
  const how = currentSettings().emptyEvery ?? 'fail';
  if (how === 'fail') return false;
  if (how === 'warn') recordEvent({ type: 'log', level: 'warn', msg: `every ${what}: none was found` });
  return true;
}

/** Run fn with element queries scoped to loc (the current item of a repeat with context). */
export function eachScoped<T>(page: Page, loc: Locator, fn: () => T): T {
  return eachRoot.run({ page, loc }, fn);
}

export interface EachOptions {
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
    throw new PbError('E_INPUT', `cannot repeat for ${lexWriteOperand(what)}: it is not a set of elements`);
  }
  const src = what.trim().replace(/\[\[([\s\S]*?)\]\]/g, '$1');
  if (/^\{\{[\s\S]*\}\}$/.test(src) && !/\}\}[\s\S]*\{\{/.test(src)) return { items: toList(resolve(src)) };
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
  if (plan.actions.length !== 1 || a.verb !== 'get' || !a.get)
    throw new PbError('E_INPUT', `cannot read what to repeat for: ${what}`, {
      possibleCause:
        'this may be because it is none of what repeat reads: a list ({{orders}}), a saved key (buyers), elements (the "Order" Rows), or what a get reads',
    });
  const ctx = ctxIn ?? (await newCtx({}, info()));
  const g = a.get;
  if (g.from?.target && !g.items.length) {
    const t = g.from.target;
    if (!ctx.page) throw new PbError('E_STATE', 'repeating over elements needs a page');
    const loc = await find('it' in t ? t : { ...t, every: true, ordinal: undefined }, ctx);
    const items = await frozenCopies(loc);
    // Each element is held by its pin (nothing is written into the page): a pass finds it by the
    // identity check, the same element or, redrawn, by its ids and its row's text keys; gone, it
    // is skipped.
    const pins = await Promise.all((await loc.elementHandles()).map(pinOf));
    return { items, page: ctx.page, locs: items.map((_, n) => loc.nth(n)), locAt: heldAt(pins) };
  }
  return { items: await runGet({ ...a, saveAs: '\u0000each' }, ctx, false) };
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
  // Data elements (row 16) go through as their values: `for every Data Row in {{orders}}:`.
  if (found.some((x) => 'node' in x && x.node instanceof DataNode))
    return {
      items: found.map((x) => ('node' in x ? (x.node as DataNode).value : x.value)),
      locs: [],
      page: ctx.page,
      locAt: async () => undefined,
    };
  const nodes = found.flatMap((x) => ('node' in x && !(x.node instanceof DataNode) ? [x.node] : []));
  const items = await Promise.all(nodes.map(async (n) => (await frozenCopies(n.loc))[0] ?? {}));
  const locs = nodes.map((n) => n.loc);
  const pins = await Promise.all(nodes.map((n) => pinOf(n.h)));
  return { items, locs, page: ctx.page, locAt: heldAt(pins) };
}

/** An element held by its pin in its own frame (the identity check gives it back), or undefined where it cannot be. */
async function pinOf(h: ElementHandle): Promise<Locator | undefined> {
  const id = `p${++pinSeq}`;
  const set = await h.$$(pinSetter(id)).catch(() => []);
  const frame = await h.ownerFrame().catch(() => null);
  return set.length && frame ? frame.locator(`pb=${JSON.stringify({ pin: id })}`) : undefined;
}

/** A loop's item k now: its pin's element, or undefined when the identity check finds none. */
function heldAt(pins: (Locator | undefined)[]): (k: number) => Promise<Locator | undefined> {
  return async (k) => {
    const p = pins[k];
    return p && (await p.count().catch(() => 0)) === 1 ? p : undefined;
  };
}

/**
 * Run body once per item, in order. Each pass saves the item as
 * {{$current}} and its place as {{$loop}} (from 1). With context, a map's properties are also saved
 * by name, and an element's queries search inside it. Gives back how many passes ran.
 */
export async function forEachItem(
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
    o.shown ?? (typeof what === 'string' ? what : Array.isArray(what) ? 'the list' : lexWriteOperand(what));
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

export interface RunCtx {
  page: Page;
  /** The last phrase of the line was skipped by an inline if that did not hold. */
  skippedLast?: boolean;
  mode: StepMode;
  timeout?: number;
  caller: Scope;
  prev?: Locator;
  /** The element or frame a leading context phrase scoped the following phrases to. */
  root?: Root;
  /** Areas left out by "not in" (tokens marked on the page). */
  exclude?: string[];
  /** Positions looked in (under, above, near): tokens marked on the page. */
  within?: string[];
  /** The sentence being run (for frozen pages). */
  sentence?: string;
  /** With a page passed on purpose: the browser in focus when the sentence started (not followed). */
  pinnedFocus?: Session | null;
  session?: Session;
  ti?: TestInfo;
  /** A drag's destination found by the lexicon, when both sides are locked-grammar queries. */
  dragTo?: Locator;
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
 * A slot's value when the step runs: [[pill]] markers are only marks, templates resolve. A value
 * that is one template finding nothing is an error here, because the step needs a value (a blank
 * template next to other text leaves a blank, and never changes how the sentence was read).
 */
const text = (v?: string) => {
  const src = (v ?? '').replace(/\[\[([\s\S]*?)\]\]/g, '$1');
  // An action uses the value: tagged literals come off. A value that is one
  // reference is the data side's lazy value, resolved here where the phrase uses it.
  const one = /^\s*\{\{[\s\S]*\}\}\s*$/.test(src) && !/\}\}[\s\S]*\{\{/.test(src);
  const lazy = one ? oneLazy(src.trim()) : undefined;
  const got = lazy?.get();
  const r = forUse(got ? (got.missing ? undefined : got.value) : resolve(src));
  if ((r === null || r === undefined) && /^\s*\{\{[\s\S]*\}\}\s*$/.test(src))
    throw new PbError('E_TEMPLATE', `the step needs a value, and ${src.trim()} found nothing`, {
      possibleCause:
        'this may be because nothing saved that value before this step, and it has no default ({{$default(x, "...")}})',
    });
  return r === null || r === undefined ? '' : typeof r === 'object' ? JSON.stringify(r) : String(r);
};

/**
 * A value that leaves PlayBlocks (typed, selected, navigated to): templates still unfilled in it
 * are a warning and a flag on the step by default, and a later failure names the step (batch 14,
 * G158, replacing G128's fail-at-use default); the block's `unresolved` setting makes them an error
 * (`error`) or sends them as written with no flag (`off`). Only templates from the step's own parse
 * count, never braces that came inside a value.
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
    out = (v ?? '').replace(/\[\[([\s\S]*?)\]\]/g, '$1').trim();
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

/**
 * What a found element is held by in the page: its pin (the identity check gives it back, src/snapshot/same.ts),
 * the root it was found under and, where the step named one thing and found exactly one, its query
 * as written. `it` asks the pin; the query as written runs again only where it is kept.
 */
interface Held {
  root: Page | Locator;
  pin: string;
  /** The query as written, kept only where it named one thing and found exactly one (no position). */
  again?: Locator;
}
const HELD = new WeakMap<Locator, Held>();

/**
 * After a step on a held element, its keys are taken again where it is now: found by its identity
 * anywhere, else, after a drag, where it was dropped (Dan, 2026-12-18: a drag to another list, a
 * reorder, an edit). Nothing found, the next step on it fails as removed.
 */
async function retakeHeld(loc: Locator, a: StepAction, ctx: RunCtx): Promise<void> {
  const held = HELD.get(loc);
  if (!held) return;
  const to = (a as { to?: Target }).to;
  const drop =
    a.verb === 'drag' && to && !('it' in to) ? await find(to, ctx).catch(() => undefined) : undefined;
  await (drop?.first() ?? held.root)
    .locator(`pb=${JSON.stringify({ pinRetake: held.pin })}`)
    .count()
    .catch(() => 0);
}

/**
 * The element `it` means: the same element by the identity check (Dan, 2026-12-17 night review).
 * A pick by position (`the second Row`, the first of several) is never found by its query again: the
 * pin is waited on, and a step on it fails as removed when the pin never gives it back. A query that
 * named one thing and found one runs again alongside the pin; the two finding different elements
 * are several, and refused.
 */
async function itOf(prev: Locator): Promise<Locator> {
  const held = HELD.get(prev);
  if (!held) return prev;
  const pinned = held.root.locator(`pb=${JSON.stringify({ pin: held.pin })}`);
  const out = held.again && (await pinned.count().catch(() => 0)) !== 1 ? pinned.or(held.again) : pinned;
  HELD.set(out, held);
  return out;
}

async function find(t: Target, ctx: RunCtx, mode = ctx.mode): Promise<Locator> {
  if ('it' in t) {
    if (!ctx.prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
    return itOf(ctx.prev);
  }
  // A project type whose query is a picture (`paint~`, `image=`) is found on a snapshot.
  // The page query compiler reads that operand as an element type, which it is not.
  if (t.category && !t.where && !t.selector) {
    const pictured = getCategory(t.category);
    if (pictured?.query && hasPicture(pictured.query)) {
      const loc = await locatePicture(ctx.page, pictured.query, mode === 'full' ? 'full' : 'human');
      const narrowed = t.text !== undefined ? loc.filter({ hasText: t.text }) : loc;
      if (t.ordinal === undefined || t.every) return narrowed;
      return t.ordinal === -1 ? narrowed.last() : narrowed.nth(t.ordinal - 1);
    }
  }
  // Picture operands (image=, paint~) run on a snapshot and walk back to an ordinary locator.
  const pic = t.selector ? `@${t.selector}` : t.where;
  if (pic && hasPicture(pic)) {
    const rest = t.selector
      ? undefined
      : formatDescription({ ...t, where: undefined, ordinal: undefined, every: false });
    const q = rest && (t.category || t.text !== undefined) ? `${rest} AND (${pic})` : pic;
    const loc = await locatePicture(ctx.page, q, mode);
    if (t.ordinal === undefined || t.every) return loc;
    return t.ordinal === -1 ? loc.last() : loc.nth(t.ordinal - 1);
  }
  // Built-in profiles: each frame's markers, once per address.
  await ensurePacks(ctx.page).catch(() => undefined);
  // The profile in force: its types above the project's own; an unsettled clash fails here.
  ensureProfile(currentSettings().profile);
  // The Main Area: when a project or profile defines it, every step without a
  // context of its own starts there (a frame means its inside); undefined, a step looks everywhere.
  const main = ctx.root ? undefined : await mainAreaRoot(t, ctx);
  const root = ctx.root ?? main ?? ctx.page;
  const here = withoutExcluded(await locate(ctx.page, t, mode, root), ctx);
  const loc = await lookAnywhere(t, ctx, mode, here, root, !ctx.root && !main && !mainAreaDefined());
  // One resolution counts the matches and, for a single element, holds it in the page's isolated
  // world. Where finding it was slow (a big page), the rest of the step uses the held element
  // instead of finding it again for each check and the action (Grok's Casita retest, 2026-12-06:
  // 22 s per click on 20,000 rows, the locator resolved seven times).
  const one = !isMany(t);
  const pinId = one && loc === here && typeof ctx.page?.context === 'function' ? `p${++pinSeq}` : undefined;
  const t0 = performance.now();
  // Chained on every match, the pin holds the first in reading order; the count is all of them.
  const n = await (pinId ? loc.locator(pinSetter(pinId)) : loc).count().catch(() => -1);
  // Its query as written may run again for `it` only where it named one thing and found exactly one.
  const again = t.ordinal === undefined && n === 1 ? loc : undefined;
  const findMs = Math.round(performance.now() - t0);
  // Every answer says its route: on it, linked, shared box, flat run, column band...
  const route = n > 0 && deepOn() ? await wordsRoute(loc, t, mode) : undefined;
  deepEntry(
    'find',
    `${n} match${n === 1 ? '' : 'es'} for ${writeTarget(t)}${route ? ` (route: ${route})` : ''}`,
    {
      ms: findMs,
    },
  );
  if (n > 0 && typeof ctx.page?.context === 'function') noteFindTime(ctx.page, findMs);
  if (pinId && n > 0 && (findMs > PIN_AFTER_MS || isBigPage(ctx.page))) {
    noteFindsHeld(ctx.page, findMs);
    const pinned = (root as Page).locator(`pb=${JSON.stringify({ pin: pinId })}`);
    HELD.set(pinned, { root: root as Page, pin: pinId, ...(again ? { again } : {}) });
    return pinned;
  }
  // Frames: every type looks everywhere unless a Main Area is defined (batch 10, G129, replacing
  // the 2026-12-03 rule that only Loading, dialogs, modals and pop-ups look anywhere).
  // Nothing found the ordinary way: what sits in closed shadow roots, through DevTools (Chromium).
  if (!t.selector && !t.where && typeof ctx.page?.context === 'function' && n === 0) {
    const closed = await findInClosed(ctx.page, t, mode).catch(() => undefined);
    if (closed) {
      if (t.ordinal !== undefined && !t.every)
        return t.ordinal === -1 ? closed.last() : closed.nth(t.ordinal - 1);
      return isMany(t) ? closed : closed.first();
    }
  }
  // With no position given, the first match in reading order (Dan, voice, 2026-12-04 15:34,
  // locked: as people speak; "the Last name Textbox" though another sits further down).
  const out = isMany(t) || t.ordinal !== undefined ? loc : loc.first();
  if (pinId && n > 0) HELD.set(out, { root: root as Page, pin: pinId, ...(again ? { again } : {}) });
  return out;
}

/**
 * A deep log entry (setting logDepth: deep or trace): what finding, waiting, hooks and triggers
 * did. Nothing is written at normal depth; deep entries are kept only where keepDeep says.
 */
/** Whether the deep log is on (logDepth deep or trace). */
function deepOn(): boolean {
  try {
    return currentSettings().logDepth !== 'normal';
  } catch {
    return false;
  }
}

export function deepEntry(kind: string, msg: string, d?: unknown): void {
  try {
    if (currentSettings().logDepth === 'normal') return;
  } catch {
    return;
  }
  recordEvent({ type: 'deep', kind, msg, ...(d !== undefined ? { d } : {}) });
}

let pinSeq = 0;
/** Finding an element slower than this holds it for the rest of its step. */
const PIN_AFTER_MS = 500;
/**
 * Hold the element a locator finds by a pin: its keys taken under the trusted list in force (the
 * profile's order over `IDENTITY_KEYS`) and the identity setting's limits.
 */
const pinSetter = (id: string) => {
  const set = currentSettings().identity as Partial<{ rows: number; spots: number }> | undefined;
  const lim = { rows: set?.rows ?? 3000, spots: set?.spots ?? 60 };
  return `pb=${JSON.stringify({ pinSet: id, cfg: { order: trustedKeys(IDENTITY_KEYS), groupMax: lim.rows, spotMax: lim.spots } })}`;
};
const isPinned = (l: Locator) => /pb=\{"pin":"p\d+"\}/.test(String(l));

/** A category that looks anywhere on the page: Loading, dialogs, pop-ups. */
function looksAnywhere(t: Description): boolean {
  return !!t.category && getCategory(t.category)?.where === 'anywhere';
}

/** Whether a project or a profile defines the reserved type Main Area. */
function mainAreaDefined(): boolean {
  return !!getCategory('Main Area');
}

/**
 * The Main Area as a root: its first shown match; a frame means its inside. Undefined when
 * nobody defines it, when it shows nothing now (the whole page then), or for the Main Area itself
 * and the types that look anywhere (Loading, dialogs, pop-ups).
 */
async function mainAreaRoot(t: Description, ctx: RunCtx): Promise<Root | undefined> {
  if (!mainAreaDefined() || /^main area$/i.test(t.category ?? '') || looksAnywhere(t)) return undefined;
  if (typeof ctx.page?.locator !== 'function') return undefined;
  const d: Description = { category: 'Main Area', exact: true, states: [], context: [] };
  const all = await locate(ctx.page, d, 'full', ctx.page).catch(() => undefined);
  if (!all) return undefined;
  const loc = all.filter({ visible: true }).first();
  if (!(await loc.count().catch(() => 0))) return undefined;
  const tag = await loc.evaluate((e) => e.tagName).catch(() => '');
  deepEntry('find', `in the Main Area (${tag.toLowerCase()})`);
  return tag === 'IFRAME' || tag === 'FRAME' ? loc.contentFrame() : loc;
}

/** Every place to look, in order: the current context, the top document, then every other frame. */
function lookRoots(ctx: RunCtx): Root[] {
  const roots: Root[] = [];
  if (ctx.root && ctx.root !== ctx.page) roots.push(ctx.root);
  roots.push(ctx.page);
  for (const f of ctx.page.frames()) if (f !== ctx.page.mainFrame()) roots.push(f as unknown as Root);
  return roots;
}

/**
 * Where to look: a category set to "anywhere" is searched here first, then outwards to the top
 * document, then in every other frame (open shadow roots are searched everywhere). The step's own
 * context is untouched, so it is back where it was afterwards. Nothing found anywhere: the
 * locator for here, so a wait keeps waiting and an error names the usual place.
 */
async function lookAnywhere(
  t: Description,
  ctx: RunCtx,
  mode: StepMode,
  here: Locator,
  searched: Root = ctx.root ?? ctx.page,
  everywhere = false,
): Promise<Locator> {
  // Batch 10: with no Main Area and no context of its own, every type looks everywhere: the
  // page first, then every frame (open shadow roots are searched everywhere); the first that has
  // matches gives them, so with no position the first is taken.
  if ((!everywhere && !looksAnywhere(t)) || typeof ctx.page.frames !== 'function') return here;
  if (await here.count().catch(() => 0)) return here;
  for (const r of lookRoots(ctx)) {
    if (r === searched) continue;
    const l = await locate(ctx.page, t, mode, r);
    if (await l.count().catch(() => 0)) return l;
  }
  return here;
}

/** Wait until an anywhere-category element is visible (or gone) in any frame. */
async function waitAnywhere(
  t: Description,
  ctx: RunCtx,
  gone: boolean,
  timeout = 30_000,
): Promise<Locator | undefined> {
  const end = Date.now() + timeout;
  for (;;) {
    let seen: Locator | undefined;
    for (const r of lookRoots(ctx)) {
      const l = (await locate(ctx.page, t, ctx.mode, r)).filter({ visible: true });
      if (await l.count().catch(() => 0)) {
        seen = l;
        break;
      }
    }
    if (gone ? !seen : seen) return seen;
    if (Date.now() > end)
      throw new PbError(
        'E_TIMEOUT',
        `${gone ? 'still there' : 'not found'} anywhere on the page after ${timeout} ms: ${writeTarget(t)}`,
      );
    await ctx.page.waitForTimeout(100);
  }
}

async function targetOf(t: Target, ctx: RunCtx): Promise<Locator> {
  const loc = await find(t, ctx);
  if (ctx.mode === 'human' && !('it' in t)) {
    // Collapsed content is hidden from the accessibility tree until a person opens it:
    // find it with hidden elements included, expand what a person would, then act.
    const expand = currentSettings().reveal.expand;
    // A held element (a big page) was found just now: no need to count it again.
    if (!isPinned(loc) && (await loc.count()) === 0) await revealLocator(await find(t, ctx, 'full'), expand);
    else await revealLocator(loc, expand);
  }
  return loc;
}

const handlers = new Map<string, (ctx: StepContext, ...args: string[]) => unknown>();

export interface StepContext {
  page: Page;
  mode: StepMode;
  /** Locate an element from a description. */
  locate(description: string): Promise<Locator>;
}

/**
 * Add a project sentence. The pattern must match a whole phrase; capture groups are
 * passed to the handler. A sentence the built-in grammar also reads is an error unless
 * { override: true } is given. Example:
 *   defineStep(/log in as "(.+)"/, async ({ page }, user) => { ... });
 */
/** The types a project step's slot may have: the Workbench builds each slot's field from its type. */
export const SLOT_TYPES = [
  'text',
  'number',
  'boolean',
  'choice',
  'colour',
  'element',
  'key',
  'date',
] as const;

/** A typed slot of a project step: the Workbench builds its field from this. */
export interface SlotDef {
  type: (typeof SLOT_TYPES)[number];
  help?: string;
  /** choice: the values the dropdown offers. */
  values?: string[];
}

export interface StepDef {
  help?: string;
  slots?: Record<string, SlotDef>;
  override?: boolean;
}

/** Every project step's sentence, help and typed slots (for the schema, the Workbench and agents). */
export const STEP_DEFS = new Map<string, { sentence: string } & StepDef>();

/**
 * Add a project sentence. The pattern is a sentence with {named} slots, each a quoted value when
 * written (defineStep('set the {theme} theme', { slots: { theme: { type: 'choice', values: [...] } } }, fn)),
 * or a regular expression. A sentence that also matches a built-in step is an error unless
 * { override: true } is given.
 */
export function defineStep(
  pattern: RegExp | string,
  fnOrDef: ((ctx: StepContext, ...args: string[]) => unknown) | StepDef,
  fnOrOpts?: ((ctx: StepContext, ...args: string[]) => unknown) | { override?: boolean },
): void {
  const def: StepDef = typeof fnOrDef === 'function' ? ((fnOrOpts as StepDef) ?? {}) : fnOrDef;
  const fn = (typeof fnOrDef === 'function' ? fnOrDef : fnOrOpts) as (
    ctx: StepContext,
    ...args: string[]
  ) => unknown;
  if (typeof fn !== 'function')
    throw new PbError('E_INPUT', 'defineStep needs the function that runs the step');
  const re =
    typeof pattern === 'string'
      ? new RegExp(
          `^${pattern
            .split(/(\{\w+\})/)
            .map((part) =>
              /^\{\w+\}$/.test(part)
                ? `(?:"((?:\\\\.|[^"\\\\])*)"|'((?:\\\\.|[^'\\\\])*)')`
                : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'),
            )
            .join('')}$`,
          'i',
        )
      : pattern;
  const name = `custom:${re.source}`;
  registerSentence(name, re, { override: def.override });
  // A string pattern's slots each capture double or single quotes: pass one value per slot.
  const slots = typeof pattern === 'string' ? (pattern.match(/\{\w+\}/g) ?? []).length : 0;
  handlers.set(
    name,
    slots
      ? (ctx: StepContext, ...args: string[]) => {
          const vals: string[] = [];
          for (let i = 0; i < slots; i++) vals.push(args[2 * i] ?? args[2 * i + 1] ?? '');
          return fn(ctx, ...vals);
        }
      : fn,
  );
  if (typeof pattern === 'string') STEP_DEFS.set(name, { sentence: pattern, ...def });
}

/** Normalize key names a person types (enter -> Enter, ctrl+a -> Control+a). */
export function keyName(k: string): string {
  const names: Record<string, string> = {
    enter: 'Enter',
    return: 'Enter',
    tab: 'Tab',
    escape: 'Escape',
    esc: 'Escape',
    space: 'Space',
    backspace: 'Backspace',
    delete: 'Delete',
    del: 'Delete',
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    arrowup: 'ArrowUp',
    arrowdown: 'ArrowDown',
    arrowleft: 'ArrowLeft',
    arrowright: 'ArrowRight',
    home: 'Home',
    end: 'End',
    pageup: 'PageUp',
    pagedown: 'PageDown',
    ctrl: 'Control',
    control: 'Control',
    shift: 'Shift',
    alt: 'Alt',
    meta: 'Meta',
    cmd: 'Meta',
    command: 'Meta',
    controlormeta: 'ControlOrMeta',
    insert: 'Insert',
  };
  return k
    .split('+')
    .map((p) => names[p.toLowerCase()] ?? (/^f\d+$/i.test(p) ? p.toUpperCase() : p))
    .join('+');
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
  if (a.verb === 'download') {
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

/** Where PlayBlocks last left the mouse on each page (for "move the mouse by ..."). */
/**
 * Where the mouse is, per page: a point, or the element it last clicked or hovered (its centre is
 * read only when a mouse path needs it, so ordinary steps pay nothing).
 */
const mouseAt = new WeakMap<Page, { x: number; y: number } | Locator>();

async function mousePoint(page: Page): Promise<{ x: number; y: number } | undefined> {
  const m = mouseAt.get(page);
  if (!m || 'x' in m) return m;
  const b = await m.boundingBox({ timeout: 300 }).catch(() => null);
  return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : undefined;
}

/** Verbs that give input to an element (an inert one refuses them). */
const INPUT_VERBS = new Set([
  'click',
  'dblclick',
  'rightclick',
  'enter',
  'paste',
  'overwrite',
  'clear',
  'select',
  'check',
  'uncheck',
  'press',
]);

/**
 * "every" over a page that changes as it goes.
 * The set is picked once, in page order; each element is held and keeps a signature (the nearest
 * ID up to the set's container, its text, tag, role, name, label, link, test id and the text of
 * its row or card). Before each action the held element is used if it is still there. When the
 * page redrew it, it is found again by scoring (describe/refind.ts):
 * every element matching now that was not acted on is scored, the only exact match wins outright,
 * otherwise one is taken only when it clearly beats the runner-up. Identical lookalikes are settled
 * by the count alone (as many left as still to do). With no clear winner the step stops and says
 * so. An element gone before its turn is skipped with a note.
 */
async function actOnEach(
  loc: Locator,
  n: number,
  act: (l: Locator) => Promise<unknown>,
  _ctx: RunCtx,
): Promise<void> {
  // Nothing is written into the page: each element is held by a
  // handle (DevTools keeps it; the page cannot see it) and by its signature for when it is redrawn.
  // The profile's trust in attributes: distrusted ones are no clue, trusted ones are.
  const trust = trustInForce();
  const sign = (els: Element[], tr: { trust: string[]; distrust: string[] }): Signature[] => {
    // The set's container: the nearest common ancestor; IDs count only inside it.
    let box: Element | null = els[0]?.parentElement ?? null;
    while (box && !els.every((e) => box!.contains(e))) box = box.parentElement;
    const clip = (t: string | null | undefined, n = 200) => (t ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
    return els.map((el, index) => {
      let id = '';
      if (!tr.distrust.includes('id'))
        for (let a: Element | null = el; a && a !== box; a = a.parentElement)
          if (a.id) {
            id = a.id;
            break;
          }
      const text = clip(el.textContent);
      const own = tr.trust
        .filter((k) => k !== 'id' && !tr.distrust.includes(k) && el.getAttribute(k))
        .map((k) => `${k}=${el.getAttribute(k)}`)
        .join(' ');
      // Its item: a row or card, else the highest wrapper that still holds no other match (the
      // group and item rules), whose words say which of the lookalikes it is.
      let item: Element | null = el.closest(
        'tr, li, article, [role="row"], [role="listitem"], [role="option"], [role="treeitem"]',
      );
      if (!item || item === el) {
        item = el;
        for (let p = el.parentElement; p && p !== box; p = p.parentElement) {
          const up = p;
          if (els.some((o) => o !== el && up.contains(o))) break;
          item = up;
        }
      }
      const around = item && item !== el ? clip(item.textContent, 400) : '';
      // Its row's stable key and its neighbours in order (the key and the line-up).
      const keyOf = (e: Element | null) =>
        e
          ? (e.getAttribute('data-key') ??
            e.getAttribute('data-row-key') ??
            e.getAttribute('data-rowid') ??
            e.getAttribute('row-id') ??
            e.getAttribute('aria-rowindex') ??
            e.getAttribute('data-rowindex') ??
            e.getAttribute('data-id') ??
            (e !== el ? e.id : '') ??
            '')
          : '';
      const sibs = item?.parentElement ? [...item.parentElement.children].slice(0, 500) : [];
      return {
        id,
        text,
        tag: el.tagName,
        name: el.getAttribute('name') ?? '',
        label: el.getAttribute('aria-label') ?? '',
        href: el.getAttribute('href') ?? '',
        role: el.getAttribute('role') ?? '',
        testid: tr.distrust.includes('data-testid')
          ? ''
          : (el.getAttribute('data-testid') ?? el.getAttribute('data-test') ?? ''),
        trusted: own,
        placeholder: el.getAttribute('placeholder') ?? '',
        type: el.getAttribute('type') ?? '',
        context: around ? clip(text ? around.replace(text, ' ') : around, 120) : '',
        index,
        key: keyOf(item && item !== el ? item : null) || '',
        siblings: sibs.map((x) => clip(x.textContent, 80)),
        itemPos: item ? sibs.indexOf(item) : -1,
      };
    });
  };
  const handles = await loc.elementHandles();
  const sigs = (await loc.evaluateAll(sign, trust)) as Signature[];
  const done = new Set<number>();
  for (let i = 0; i < n; i++) {
    const h = handles[i];
    // Still on the page: act on it where it now sits among the matches.
    const at = h
      ? ((await loc
          .evaluateAll((els, t) => (els as Element[]).indexOf(t as Element), h)
          .catch(() => -1)) as number)
      : -1;
    if (at >= 0) {
      done.add(i);
      await act(loc.nth(at));
      continue;
    }
    // Redrawn or gone: score what matches now (and was not acted on) against its signature.
    const nowEls = await loc.elementHandles();
    const isDone = await Promise.all(
      nowEls.map(async (e) => {
        for (const k of done)
          if (await e.evaluate((a, b) => a === b, handles[k]).catch(() => false)) return true;
        return false;
      }),
    );
    const free = isDone.flatMap((d, k) => (d ? [] : [k]));
    const now = ((await loc.evaluateAll(sign, trust)) as Signature[]).filter((_, k) => !isDone[k]);
    const choice = chooseAgain(sigs[i], now, { todo: n - i });
    if (choice.how === 'ambiguous')
      throw new PbError(
        'E_STATE',
        `every: the page changed and the element ${i + 1} of ${n} cannot be told apart: ${choice.why}`,
        {
          possibleCause:
            'this may be because the items are identical after the redraw, so nothing says which was which (repeat: <action> the first ..., until none is left needs no telling apart)',
        },
      );
    if (choice.pick === undefined) {
      recordEvent({ type: 'log', level: 'warn', msg: `every: element ${i + 1} of ${n} is gone; skipped` });
      continue;
    }
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `every: element ${i + 1} of ${n} found again (${choice.how}: ${choice.why})`,
    });
    // An identity fallback: found again with no trusted attribute to rest on.
    if (!restsOnTrusted(sigs[i], now[choice.pick])) identityFallback(`every: element ${i + 1} of ${n}`);
    const k = free[choice.pick];
    handles[i] = nowEls[k];
    done.add(i);
    await act(loc.nth(k));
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

/** The mouse phrases: press it on an element, release it, move it. */
/**
 * The path the mouse takes for this phrase: what the phrase says, else
 * its element type's default (a menu item goes horizontally first), else straight.
 */
function pathOf(a: StepAction, t: Target | undefined = a.target): 'straight' | 'horizontal' | 'vertical' {
  if (a.path) return a.path;
  const d = t && !('it' in t) && !listOf(t) ? (t as Description) : undefined;
  return (d?.category ? categoryOf(d)?.mousePath : undefined) ?? 'straight';
}

/** Move the mouse to a point along a path: straight, or one side of the corner first. */
async function moveAlong(
  page: Page,
  to: { x: number; y: number },
  path: 'straight' | 'horizontal' | 'vertical',
): Promise<void> {
  const from = await mousePoint(page);
  if (path !== 'straight' && from) {
    const corner = path === 'horizontal' ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
    await page.mouse.move(corner.x, corner.y, { steps: 5 });
  }
  await page.mouse.move(to.x, to.y, { steps: 5 });
  mouseAt.set(page, to);
}

/** The centre of an element on the page, scrolled into view; undefined for a stand-in with no box. */
async function centreOf(l: Locator, timeout?: number): Promise<{ x: number; y: number } | undefined> {
  try {
    await l.scrollIntoViewIfNeeded({ timeout });
    const b = await l.boundingBox({ timeout });
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : undefined;
  } catch {
    return undefined;
  }
}

async function runMouse(a: StepAction, ctx: RunCtx): Promise<void> {
  const page = ctx.page;
  const centre = async (t: Target) => {
    const loc = (await targetOf(t, ctx)).first();
    await loc.scrollIntoViewIfNeeded({ timeout: ctx.timeout });
    const box = await loc.boundingBox({ timeout: ctx.timeout });
    if (!box) throw new PbError('E_STATE', `${writeTarget(t)} has no box on the page`);
    ctx.prev = loc;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const go = (p: { x: number; y: number }) => moveAlong(page, p, a.by ? 'straight' : pathOf(a));
  if (a.mouse === 'move') {
    if (a.by) {
      const at = (await mousePoint(page)) ?? { x: 0, y: 0 };
      return go({ x: at.x + a.by.x, y: at.y + a.by.y });
    }
    return go(await centre(a.target!));
  }
  if (a.target) await go(await centre(a.target));
  if (a.mouse === 'down') await page.mouse.down();
  else await page.mouse.up();
}

/**
 * The keys a press phrase presses here: a shortcut's name (Select
 * all, Copy …) becomes its keys for this system; a key block takes this system's slot. Undefined:
 * the block has no keys for this system, so nothing is pressed.
 */
export function keysToPress(a: StepAction, text: (v: string) => string = (v) => v): string | undefined {
  const by = a.keysBySystem
    ? Object.fromEntries(Object.entries(a.keysBySystem).map(([k, v]) => [k, text(v ?? '')]))
    : undefined;
  return resolveKeys(text(a.value ?? ''), by);
}

/**
 * A key expression: "Control+A Backspace" presses two chords in turn; "Control[A B]"
 * holds Control while A then B are pressed; holds nest. A key held when something fails is
 * released, so the page is never left with a key down.
 */
async function runKeys(page: Page, expr: string): Promise<void> {
  const held: string[] = [];
  try {
    for (const op of parseKeys(expr)) {
      if ('press' in op) await page.keyboard.press(op.press);
      else if ('down' in op) {
        await page.keyboard.down(op.down);
        held.push(op.down);
      } else {
        await page.keyboard.up(op.up);
        held.splice(held.lastIndexOf(op.up), 1);
      }
    }
  } finally {
    for (const k of held.reverse()) await page.keyboard.up(k).catch(() => {});
  }
}

/**
 * Text as a compare mode sees it: one set of modes everywhere (describe/match.ts).
 * `lines`: the expected text has a line break, so line breaks count.
 */
export function compareText(v: unknown, mode: StepAction['compare'], lines = false): string {
  return normalizeText(v, mode ?? 'normal', lines);
}

const isNumberish = (v: unknown) =>
  typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)));

function compare(
  op: StepAction['op'],
  left: unknown,
  right: unknown,
  numeric: boolean,
  mode?: StepAction['compare'],
  margin?: number,
): boolean {
  const ln = Number(left);
  const rn = Number(right);
  // Numbers compare as numbers first (12.50 equals 12.5), unless the comparison is exact text.
  const asNumbers = numeric || (mode !== 'exact' && isNumberish(left) && isNumberish(right));
  // The line-break rule: line breaks count only when the expected text (the right side) has one.
  const multiline = typeof right === 'string' && hasLineBreak(right);
  const L = compareText(left, mode, multiline);
  const R = compareText(right, mode, multiline);
  switch (op ?? 'is') {
    case 'is':
    case 'equals':
      if (asNumbers) return margin !== undefined ? Math.abs(ln - rn) <= Math.abs(margin) : ln === rn;
      return L === R;
    case 'contains':
      return L.includes(R);
    case 'starts':
      return L.startsWith(R);
    case 'ends':
      return L.endsWith(R);
    case 'matches':
      return new RegExp(`^(?:${String(right)})$`, mode === 'ignore-case' ? 'i' : '').test(L);
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
    case 'longer':
    case 'shorter':
      // One rule for the order and length words (the lexicon's).
      return orderHolds(ORDER_OPS[op as string], left, right, mode === 'alphabetical');
  }
}

const HELD_WORDS: Record<string, string> = {
  is: 'be',
  equals: 'equal',
  contains: 'contain',
  starts: 'start with',
  ends: 'end with',
  matches: 'match',
};

/** Whether the element holds a value of its own: a field one types in, or a dropdown. */
async function isField(loc: Locator): Promise<boolean> {
  try {
    if (!(await loc.count())) return false;
    return await loc.first().evaluate((el) => {
      if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) return true;
      if (!(el instanceof HTMLInputElement)) return false;
      return !['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'file', 'hidden'].includes(el.type);
    });
  } catch {
    return false;
  }
}

/** What a field holds: what is typed in it, or the options chosen (their words, not their codes). */
function heldBy(loc: Locator): Promise<string> {
  return loc.first().evaluate((el) => {
    if (el instanceof HTMLSelectElement) return [...el.selectedOptions].map((o) => o.text.trim()).join(', ');
    return (el as HTMLInputElement).value ?? '';
  });
}

function textMatcher(op: StepAction['op'], v: string): string | RegExp {
  if (op === 'starts') return new RegExp(`^\\s*${escRe(v)}`);
  if (op === 'ends') return new RegExp(`${escRe(v)}\\s*$`);
  if (op === 'matches') return new RegExp(`^(?:${v})$`);
  if (op === 'contains') return new RegExp(escRe(v));
  return v;
}

async function checkState(
  e: typeof expect,
  loc: Locator,
  st: string,
  not: boolean,
  timeout?: number,
  d?: Description,
): Promise<void> {
  // One predicate: the check is the filter on the step's element, then an
  // assertion on what is left. A shown word keeps its own code unless a type's slot says otherwise
  // (Option's displayed: a person could pick it). In checks, displayed and visible are one word.
  // displayed and visible are similar words: each reads its own slot first,
  // then the other's; so do invisible and hidden.
  const tree =
    st === 'visible'
      ? (stateTree('visible', d?.category, d?.variant) ?? stateTree('displayed', d?.category, d?.variant))
      : st === 'displayed'
        ? (stateTree('displayed', d?.category, d?.variant) ?? stateTree('visible', d?.category, d?.variant))
        : st === 'hidden'
          ? stateTree('hidden', d?.category, d?.variant)
          : stateTree(st, d?.category, d?.variant);
  if (tree) {
    const one = loc.first();
    const holds = async () => {
      if ((await loc.count()) === 0) return not;
      return (await keep(one, tree).count()) > 0;
    };
    await e
      .poll(holds, { timeout, message: `${not ? 'not ' : ''}${st}` })
      .toBe(!not)
      .catch((err: Error) => {
        throw new PbError(
          'E_ASSERT',
          `${d ? formatDescription(d) : 'the element'} is ${not ? '' : 'not '}${st}`,
          {
            possibleCause: err.message.includes('0 elements') ? 'it may not be on the page' : undefined,
          },
        );
      });
    return;
  }
  const x = not ? e(loc).not : e(loc);
  const poll = (fn: (el: Element) => boolean) =>
    (not
      ? e.poll(() => loc.evaluate(fn), { timeout }).not
      : e.poll(() => loc.evaluate(fn), { timeout })
    ).toBe(true);
  // Visible means a person could see and read it: shown by the browser,
  // not nearly transparent, its text not under the "too small to read" floor and standing out
  // enough from its background. The floors are the inherited setting visibility (text, ink,
  // opacity); the answer is the same in human and full mode.
  const thr = currentSettings().visibility;
  const seen = async () =>
    (await loc.count()) > 0 &&
    (await loc.first().isVisible()) &&
    (await loc
      .first()
      .evaluate(readableBy, thr)
      .catch(() => true));
  switch (st) {
    case 'visible':
    case 'displayed': {
      // With auto-scroll off, visible is in the viewport now.
      if (st === 'visible' && currentSettings().autoScroll === false) {
        const inView = async () => (await seen()) && (await inViewport(loc.first()));
        return e.poll(inView, { timeout, message: 'in view now (auto-scroll is off)' }).toBe(!not);
      }
      if (not) return e.poll(seen, { timeout }).toBe(false);
      await x.toBeVisible({ timeout });
      return e
        .poll(seen, { timeout, message: 'visible, but too faint or too small for a person to read' })
        .toBe(true);
    }
    // hidden is there but not showing (held 2026-12-12 03:01 to 03:03; batch 5's hidden also passed
    // when it was missing: that is `not visible` now). By default it agrees with invisible.
    case 'hidden':
    case 'invisible': {
      // Present but not shown: a missing element is not invisible, it is not present.
      const holds = async () => (await loc.count()) > 0 && !(await seen());
      return (not ? e.poll(holds, { timeout }).not : e.poll(holds, { timeout })).toBe(true);
    }
    case 'enabled':
      return x.toBeEnabled({ timeout });
    case 'disabled':
      return x.toBeDisabled({ timeout });
    case 'checked':
      return x.toBeChecked({ timeout });
    case 'unchecked':
      return (not ? e(loc) : e(loc).not).toBeChecked({ timeout });
    case 'focused':
      return x.toBeFocused({ timeout });
    case 'editable':
      return x.toBeEditable({ timeout });
    case 'readonly':
      return (not ? e(loc) : e(loc).not).toBeEditable({ timeout });
    case 'empty':
      return x.toBeEmpty({ timeout });
    case 'expanded':
      return poll(
        (el) =>
          el.getAttribute('aria-expanded') === 'true' ||
          (el.tagName === 'DETAILS' && (el as HTMLDetailsElement).open),
      );
    case 'collapsed':
      return poll(
        (el) =>
          el.getAttribute('aria-expanded') === 'false' ||
          (el.tagName === 'DETAILS' && !(el as HTMLDetailsElement).open),
      );
    case 'required':
      return poll(
        (el) => (el as HTMLInputElement).required === true || el.getAttribute('aria-required') === 'true',
      );
    case 'selected':
      return poll(
        (el) => (el as HTMLOptionElement).selected === true || el.getAttribute('aria-selected') === 'true',
      );
  }
  const def = stateDef(st);
  if (def?.dom) return poll(def.dom);
  throw new PbError('E_INPUT', `unknown state "${st}"`);
}

async function runCheck(a: StepAction, ctx: RunCtx): Promise<void> {
  if (a.chain) return runChain(a, ctx);
  if (a.tense) return runTensedCheck(a, ctx);
  const tg = a.target;
  if (
    tg &&
    !('it' in tg) &&
    !listOf(tg) &&
    isMany(tg as Description) &&
    a.expect !== 'count' &&
    a.expect !== 'none'
  )
    return runQuantifiedCheck(a, ctx);
  const { page } = ctx;
  const timeout = ctx.timeout;
  // A verify's failure is caught where the check runs and recorded softly (runAction).
  const e = expect;
  const not = !!a.not;
  const v = a.value !== undefined ? text(a.value) : undefined;
  switch (a.expect) {
    case 'title':
    case 'url': {
      const m = a.op === 'is' || !a.op ? v! : textMatcher(a.op, v!);
      const x = not ? e(page).not : e(page);
      if (a.expect === 'title') await x.toHaveTitle(m, { timeout });
      else await x.toHaveURL(m, { timeout });
      return;
    }
    case 'resolved': {
      // Every template written in the text is filled: only templates from the parse
      // count, never braces that came inside a value.
      resolve(a.subject ?? '');
      const unfilled = [...new Set(takeHoles())];
      if (!unfilled.length === !!not) {
        const err = new PbError(
          'E_ASSERT',
          not
            ? `"${a.subject}" is resolved`
            : `${unfilled.join(', ')} ${unfilled.length > 1 ? 'are' : 'is'} not filled`,
        );
        if (softCheck(a.check)) softFail(err);
        else throw err;
      }
      return;
    }
    case 'compare': {
      // Compared: tagged literals come off.
      const left = forUse(resolve(a.subject ?? ''));
      const right = forUse(resolve(a.value ?? ''));
      // The order and length words say for themselves what they compare (orderHolds).
      const numeric =
        (a.numbers?.includes('value') ?? false) || (typeof left === 'number' && typeof right === 'number');
      if (numeric && (Number.isNaN(Number(left)) || Number.isNaN(Number(right))))
        throw new PbError(
          'E_INPUT',
          `cannot compare as numbers: ${JSON.stringify(left)} and ${JSON.stringify(right)}`,
        );
      // A list of values (5 is greater than (6, 5, or 4)): each compared, joined by and or or.
      const rights = a.valueList ? a.valueList.values.map((x) => forUse(resolve(x))) : [right];
      const each = rights.map((r) => compare(a.op, left, r, numeric, a.compare, a.margin));
      const ok = a.valueList?.by === 'or' ? each.some(Boolean) : each.every(Boolean);
      const shown = a.valueList
        ? `(${rights.map((r) => JSON.stringify(r)).join(a.valueList.by === 'or' ? ', or ' : ', and ')})`
        : JSON.stringify(right);
      e(ok !== not, `${JSON.stringify(left)} ${not ? 'not ' : ''}${a.op ?? 'is'} ${shown}`).toBe(true);
      return;
    }
    case 'dialog': {
      const s = ctx.session;
      await e
        .poll(() => s?.lastDialog ?? '', { timeout, message: 'the last dialog message' })
        [a.op === 'contains' ? 'toContain' : 'toBe'](v!);
      return;
    }
    case 'options': {
      // A dropdown's options: at least these, in any order, or exactly
      // these, in this order; each compared in the quotes' match mode.
      const loc = (await find(a.target!, ctx)).first();
      ctx.prev = loc;
      const want = (a.values ?? []).map((x) => text(x));
      const mode = a.compare ?? 'normal';
      const read = () =>
        loc.evaluate((el) => {
          const own =
            el instanceof HTMLSelectElement
              ? Array.from(el.options)
              : Array.from(el.querySelectorAll('[role="option"], option'));
          const ctrl = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
          const list = !own.length && ctrl ? document.getElementById(ctrl) : null;
          const opts = own.length
            ? own
            : list
              ? Array.from(list.querySelectorAll('[role="option"], option'))
              : [];
          return opts.map((o) => (o as HTMLElement).innerText ?? o.textContent ?? '');
        });
      const holds = (have: string[]) =>
        a.exactOptions
          ? have.length === want.length && want.every((w, k) => textMatches(have[k], w, mode))
          : want.every((w) => have.some((h) => textMatches(h, w, mode)));
      let seen: string[] = [];
      await e
        .poll(
          async () => {
            seen = await read();
            return holds(seen);
          },
          {
            timeout,
            message: `${a.exactOptions ? 'exactly ' : ''}the options ${JSON.stringify(want)}`,
          },
        )
        .toBe(!not)
        .catch(() => {
          throw new PbError(
            'E_ASSERT',
            `${writeTarget(a.target!)} ${not ? 'has' : 'does not have'} ${a.exactOptions ? 'exactly ' : ''}the options ${JSON.stringify(want)}; it has ${JSON.stringify(seen)}`,
            {
              possibleCause: a.exactOptions
                ? 'this may be because "exactly" also requires no other options and the same order'
                : undefined,
            },
          );
        });
      return;
    }
    case 'none': {
      const loc = (await find(a.target!, ctx)).filter({ visible: true });
      await e(loc).toHaveCount(0, { timeout });
      return;
    }
    case 'count': {
      const loc = await find(a.target!, ctx);
      const n = Number(text(a.value));
      if (!a.op || a.op === 'is') await (not ? e(loc).not : e(loc)).toHaveCount(n, { timeout });
      else {
        const p = e.poll(() => loc.count(), { timeout });
        const m = {
          gt: 'toBeGreaterThan',
          gte: 'toBeGreaterThanOrEqual',
          lt: 'toBeLessThan',
          lte: 'toBeLessThanOrEqual',
        }[a.op as 'gt'];
        await (p as unknown as Record<string, (n: number) => Promise<void>>)[m](n);
      }
      return;
    }
  }
  // "invisible" looks for what is present but not shown, so it looks in full.
  const loc = await find(
    a.target!,
    ctx,
    a.expect === 'invisible' || a.expect === 'hidden' ? 'full' : ctx.mode,
  );
  ctx.prev = loc;
  // A check about something it names needs that thing there: when nothing is found it fails saying
  // so, never with the state of another element or a state turned round (the aria-label Checkbox
  // bug, locked 2026-12-12 01:45). In human mode, a name only a screen reader hears names nothing.
  if (!PRESENCE_CHECKS.has(a.expect ?? '') && !isStandIn(loc)) await presentOrSay(loc, a, ctx, timeout);
  if (a.expect === 'marker') return checkMarker(e, loc, a, not, v, timeout);
  if (a.expect === 'attribute') {
    // The HTML attribute itself: a starting value, not what a person sees now.
    const name = a.attr ?? '';
    let have: string | null = null;
    await e
      .poll(
        async () => {
          have = await loc.first().getAttribute(name, { timeout });
          if (v === undefined) return have !== null;
          return have !== null && textMatches(have, v, a.compare ?? 'exact');
        },
        { timeout, message: `the ${name} attribute${v !== undefined ? ` ${JSON.stringify(v)}` : ''}` },
      )
      .toBe(!not)
      .catch(() => {
        throw new PbError(
          'E_ASSERT',
          `${writeTarget(a.target!)} ${have === null ? 'has no' : `has the ${name} attribute ${JSON.stringify(have)}, not`}${have === null ? ` ${name} attribute` : ''}${not ? ' (expected none)' : ''}`,
          {
            possibleCause:
              name === 'value' || name === 'checked'
                ? `this may be because the ${name} attribute is only the starting value, not what a person sees now ("has value" or "is checked" reads that)`
                : undefined,
          },
        );
      });
    return;
  }
  // Inside a closed shadow root or drawn on a canvas: checked by polling (expect cannot take it).
  if (isStandIn(loc)) return checkStandIn(loc, a.expect!, not, v, timeout);
  const x = not ? e(loc).not : e(loc);
  // What a comparison word reads: what the element holds. A field holds
  // what is typed in it and a dropdown the options chosen, which is not its text (an input has none,
  // a text area's is what the page first drew, a dropdown's is every option), so a field is read
  // here and compared; any other element holds its text, compared as before.
  const held = (a.expect === 'contains' || a.expect === 'text') && (await isField(loc));
  // A compare mode other than normal reads the element's text and compares it that way.
  // An expected text with a line break is compared the same way: its line breaks must line up.
  if (
    (a.compare || (v !== undefined && hasLineBreak(v)) || held) &&
    (a.expect === 'contains' || a.expect === 'text' || a.expect === 'value')
  ) {
    let seen = '';
    const read = () =>
      a.expect === 'value'
        ? loc.first().inputValue({ timeout })
        : held
          ? heldBy(loc)
          : // biome-ignore lint/performance/useDomNodeTextContent: compare the text a person sees (no hidden text)
            loc.first().evaluate((el) => (el as HTMLElement).innerText ?? el.textContent ?? '');
    const op = a.expect === 'contains' ? 'contains' : (a.op ?? 'is');
    const polled = e
      .poll(
        async () => {
          seen = await read();
          return compare(op, held ? seen.trim() : seen, held ? (v ?? '').trim() : v, false, a.compare);
        },
        {
          timeout,
          message: `${a.expect} ${op} ${JSON.stringify(v)}${a.compare ? ` (${a.compare})` : ''}`,
        },
      )
      .toBe(!not);
    if (!held) {
      await polled;
      return;
    }
    await polled.catch(() => {
      throw new PbError(
        'E_ASSERT',
        `${writeTarget(a.target!)} holds ${JSON.stringify(seen)}; expected it ${not ? 'not ' : ''}to ${HELD_WORDS[op ?? 'is'] ?? op} ${JSON.stringify(v)}`,
        {
          possibleCause:
            'this may be because a comparison reads what the element holds (what is typed in a field, the option chosen in a dropdown); its label is read by the name in front of the type, or by "labelled"',
        },
      );
    });
    return;
  }
  switch (a.expect) {
    case 'shows': {
      // What the element shows: a field's value, a dropdown's chosen options, else its text.
      let seen = '';
      const read = () =>
        loc.first().evaluate((el) => {
          if (el instanceof HTMLSelectElement)
            return [...el.selectedOptions].map((o) => o.text.trim()).join(', ');
          if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value;
          // biome-ignore lint/performance/useDomNodeTextContent: what a person sees
          return ((el as HTMLElement).innerText ?? el.textContent ?? '').trim();
        });
      await e
        .poll(
          async () => {
            seen = await read().catch(() => '');
            return compare('is', seen.trim(), (v ?? '').trim(), false, a.compare);
          },
          { timeout, message: `is ${JSON.stringify(v)}` },
        )
        .toBe(!not)
        .catch(() => {
          throw new PbError(
            'E_ASSERT',
            `${writeTarget(a.target!)} is ${JSON.stringify(seen)}${not ? '' : `, not ${JSON.stringify(v)}`}`,
          );
        });
      return;
    }
    case 'exists':
      return x.toBeAttached({ timeout });
    case 'contains':
      return x.toContainText(v!, { timeout });
    case 'text':
      return x.toHaveText(textMatcher(a.op, v!), { timeout });
    case 'value':
      return x.toHaveValue(v!, { timeout });
  }
  const tc =
    a.target && !('it' in a.target) && !listOf(a.target) ? (a.target as Description).category : undefined;
  return checkState(e, loc, a.expect!, not, timeout, tc ? (a.target as Description) : undefined);
}

/** The words of the visible markers attached to an element: linked by aria-errormessage or
 * aria-describedby, or placed next to it (siblings and the field's container, up to two levels). */
export async function markersOf(
  loc: Locator,
  kind: 'error' | 'warning' | 'info',
): Promise<{ words: string[]; invalid: boolean }> {
  const css = getCategory(MARKER_TYPE[kind])?.css ?? MARKER_CSS[kind];
  return loc.first().evaluate(
    (el, { css, kind }) => {
      const CONTROLS =
        'input:not([type=hidden]), select, textarea, [role="textbox"], [role="combobox"], [role="checkbox"], [role="radio"], [contenteditable="true"]';
      const shown = (n: Element) => {
        const h = n as HTMLElement;
        const r = h.getBoundingClientRect();
        const st = getComputedStyle(h);
        return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
      };
      const words = (n: Element) => ((n as HTMLElement).innerText ?? n.textContent ?? '').trim();
      const found = new Set<Element>();
      const root = el.getRootNode() as Document | ShadowRoot;
      const ids = [
        ...(kind === 'error' ? (el.getAttribute('aria-errormessage') ?? '').split(/\s+/) : []),
        ...(el.getAttribute('aria-describedby') ?? '').split(/\s+/),
      ].filter(Boolean);
      for (const id of ids) {
        const m = root.getElementById?.(id) ?? document.getElementById(id);
        if (!m || !shown(m) || !words(m)) continue;
        // A linked error message counts as an error; a description counts only when it looks the part.
        const viaError = kind === 'error' && el.getAttribute('aria-errormessage')?.split(/\s+/).includes(id);
        if (viaError || m.matches(css) || m.querySelector(css)) found.add(m);
      }
      let box: Element | null = el.parentElement;
      for (let k = 0; box && k < 2; k++, box = box.parentElement) {
        for (const m of Array.from(box.querySelectorAll(css))) {
          if (m === el || m.contains(el) || el.contains(m)) continue;
          // Not another field's marker: the control nearest before it (or, failing that, after it) is this one.
          const ctrls = Array.from(box.querySelectorAll(CONTROLS));
          const before = ctrls.filter((c) => c.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING);
          const near = before.length
            ? before[before.length - 1]
            : ctrls.find((c) => m.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);
          if (near && near !== el && !el.contains(near) && !near.contains(el)) continue;
          if (shown(m) && words(m)) found.add(m);
        }
        if (found.size) break;
      }
      const out = [...found].filter((m) => ![...found].some((o) => o !== m && o.contains(m)));
      return {
        words: out.map(words),
        invalid: kind === 'error' && el.getAttribute('aria-invalid') === 'true',
      };
    },
    { css, kind },
  );
}

async function checkMarker(
  e: typeof expect,
  loc: Locator,
  a: StepAction,
  not: boolean,
  v: string | undefined,
  timeout?: number,
): Promise<void> {
  const kind = a.marker ?? 'error';
  if (isStandIn(loc))
    throw new PbError('E_UNSUPPORTED', `cannot read ${kind} markers on an element inside a closed part`, {
      possibleCause:
        'this may be because the field is inside a closed part, where its markers are not drawn (the marker itself can be checked: the "Email is required" Text is visible)',
    });
  let seen: string[] = [];
  const holds = async () => {
    const m = await markersOf(loc, kind);
    seen = m.words;
    if (v !== undefined)
      return m.words.some((w) => textMatches(w, v, a.compare ?? 'normal') || w.includes(v));
    return m.words.length > 0 || m.invalid;
  };
  await e
    .poll(holds, { timeout, message: `${kind} marker${v !== undefined ? ` ${JSON.stringify(v)}` : ''}` })
    .toBe(!not)
    .catch(() => {
      throw new PbError(
        'E_ASSERT',
        `${writeTarget(a.target!)} ${not ? 'has' : 'has no'} ${kind}${v !== undefined ? ` ${JSON.stringify(v)}` : ''}${seen.length ? `; markers seen: ${JSON.stringify(seen)}` : ''}`,
        {
          possibleCause: `this may be because no marker is linked by aria-errormessage or aria-describedby or drawn next to the field, or this app's markers look different (an element type named ${MARKER_TYPE[kind]} sets how they look)`,
        },
      );
    });
}

/** Save by the saving rules: to the run store, or to a scope; with the sentence's marks. */
function saveIt(ctx: RunCtx, a: StepAction, v0: unknown): void {
  // save … as mask|raw|key: the data side's convertDataType.
  const v = a.saveType ? convertDataType(v0, a.saveType) : v0;
  const h = a.saveHow ?? {};
  // "save ... if non-blank": a value that does not fit is not saved, quietly.
  if (a.onlyIf && (ONLY_IF_RULES as string[]).includes(a.onlyIf) && !fitsRule(v, a.onlyIf as Rule)) {
    recordEvent({ type: 'condition', text: `save as ${a.saveAs} if ${a.onlyIf}`, holds: false });
    return;
  }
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

/** The scope a save goes to (data-model decision 5). */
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
    case 'override':
      throw new PbError('E_UNSUPPORTED', 'saving to the override layer is not supported yet', {
        possibleCause:
          'this may be because the override layer cannot be saved to yet (the run and the test can)',
      });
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
  for (const o of state.origins ?? []) {
    const put = (x: { origin: string; items: { name: string; value: string }[] }) => {
      if (location.origin !== x.origin) return;
      for (const i of x.items) localStorage.setItem(i.name, i.value);
    };
    const arg = { origin: o.origin, items: o.localStorage };
    await s.context.addInitScript(put, arg);
    for (const p of s.pages) await p.evaluate(put, arg).catch(() => {});
  }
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

/** Edit distance, for "did you mean". */
function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return d[b.length];
}

/** Close names on the page for a description that matched nothing, added to the error. */
/**
 * Hover-only content: content that only appears while the mouse is over it or
 * its row (row actions, tooltips drawn by CSS) counts as not displayed until hovered, since hovering
 * is something a person does. A step aiming at it without hovering fails as any hidden element
 * does, with the possible cause "appears on hover": an element with the step's words that is hidden
 * now and that a `:hover` rule of the page's styles would show. A step that hovers first reaches it.
 */
async function hoverCause(e: Error, a: StepAction, ctx: RunCtx): Promise<void> {
  const t = a.target;
  if (!t || 'it' in t || !ctx.page || ctx.page.isClosed()) return;
  if (/appears on hover/.test(e.message)) return;
  if (!/not found|nothing matches|to be visible|not visible|hidden|Timeout|exceeded/i.test(e.message)) return;
  const words = (t.text ?? '').trim();
  if (!words) return;
  const where = (await ctx.page
    .evaluate((want: string) => {
      const rules: string[] = [];
      const walk = (list: CSSRuleList) => {
        for (const r of Array.from(list)) {
          const cr = r as CSSStyleRule & { cssRules?: CSSRuleList };
          if (cr.selectorText?.includes(':hover')) {
            const st = cr.style;
            if (st.display || st.visibility || st.opacity || st.maxHeight || st.clip || st.clipPath)
              rules.push(cr.selectorText);
          }
          if (cr.cssRules) walk(cr.cssRules);
        }
      };
      for (const sh of Array.from(document.styleSheets)) {
        try {
          walk(sh.cssRules);
        } catch {
          // a cross-origin sheet cannot be read
        }
      }
      if (!rules.length) return '';
      const low = want.toLowerCase();
      const named = (el: Element) =>
        [
          el.getAttribute('aria-label'),
          el.getAttribute('title'),
          (el as HTMLElement).innerText ?? el.textContent,
        ]
          .filter(Boolean)
          .some((x) => String(x).replace(/\s+/g, ' ').trim().toLowerCase() === low);
      const hidden = (el: Element) => {
        for (let x: Element | null = el; x; x = x.parentElement) {
          const cs = getComputedStyle(x);
          if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return true;
        }
        return false;
      };
      for (const el of Array.from(document.querySelectorAll('body *'))) {
        if (!named(el) || !hidden(el)) continue;
        for (const sel of rules) {
          for (const part of sel.split(',')) {
            if (!part.includes(':hover')) continue;
            const host = part.slice(0, part.lastIndexOf(':hover')).trim();
            const rest = part.replace(/:hover/g, '').trim();
            try {
              const shown = [el, ...Array.from(el.querySelectorAll('*'))].some((x) => x.matches(rest));
              const up = el.closest(rest) ?? (host ? el.closest(host) : null);
              if (shown || up) {
                const h = host ? el.closest(host) : null;
                const tag = h ? (h.getAttribute('role') ?? h.tagName.toLowerCase()) : 'its area';
                return h && h !== el ? `its ${tag === 'tr' ? 'row' : tag}` : 'it';
              }
            } catch {
              // a selector this browser cannot match
            }
          }
        }
      }
      return '';
    }, words)
    .catch(() => '')) as string;
  if (where)
    addToError(
      e,
      `Possible cause: appears on hover: "${words}" may show only while the mouse is over ${where}, and a person would hover first`,
    );
}

async function suggestNames(e: Error, a: StepAction, ctx: RunCtx): Promise<void> {
  const t = a.target;
  if (!t || 'it' in t || !t.text || !ctx.page || ctx.page.isClosed()) return;
  if (!/element\(s\) not found|not found|nothing matches|to be visible|Timeout|is called/i.test(e.message))
    return;
  if (/did you mean/.test(e.message)) return;
  const want = t.text.toLowerCase();
  const names = (await ctx.page.evaluate(() => {
    const out = new Set<string>();
    const add = (s: string | null | undefined) => {
      const v = (s ?? '').replace(/\s+/g, ' ').trim();
      if (v && v.length <= 80) out.add(v);
    };
    for (const el of Array.from(
      document.querySelectorAll(
        'button, a, label, h1, h2, h3, h4, [role], input, select, textarea, summary, legend, th, option',
      ),
    )) {
      add(el.getAttribute('aria-label'));
      add(el.getAttribute('placeholder'));
      add(el.getAttribute('title'));
      if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) add(el.textContent);
    }
    return [...out];
  })) as string[];
  const close = names
    .map((n) => ({ n, d: distance(want, n.toLowerCase()) }))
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
  switch (a.verb) {
    case 'click':
    case 'dblclick':
    case 'rightclick':
    case 'hover':
    case 'check':
    case 'uncheck':
    case 'clear':
    case 'enter':
    case 'paste':
    case 'type':
    case 'overwrite':
    case 'select':
    case 'press':
    case 'scroll':
    case 'drag':
    case 'dialog':
    case 'navigate':
    case 'back':
    case 'forward':
    case 'reload':
      return true;
    case 'context':
      return !!a.target && !a.contexts;
    case 'wait':
      return !a.stepState;
    case 'assert':
      return a.expect !== 'compare';
    case 'save':
      return !!a.target;
    case 'switch':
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
      const shot = await app.driver.screenshot().catch(() => undefined);
      if (shot) await ti.attach(`app: ${app.name}`, { body: shot, contentType: 'image/png' }).catch(() => {});
      // The viewer: the window's picture with its accessibility tree drawn over it.
      if (snap && currentSettings().viewer !== 'off') {
        const file = ti.outputPath('diagnosis', `viewer-${app.name.replace(/[^\w-]+/g, '_')}.html`);
        mkdirSync(dirname(file), { recursive: true });
        const picture = shot ? `data:image/png;base64,${Buffer.from(shot).toString('base64')}` : undefined;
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
    return runOnDriver(app.host, [a], {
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

/** Verbs that act on an element: their phrase gives back the element (a short reference). */
const ELEMENT_VERBS = new Set([
  'click',
  'dblclick',
  'rightclick',
  'hover',
  'enter',
  'type',
  'paste',
  'overwrite',
  'clear',
  'select',
  'check',
  'uncheck',
  'press',
  'scroll',
  'drag',
  'attach',
]);

/** A phrase as text for its record (a project step is named by its pattern's name). */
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
/** Verbs an arrow can join besides element actions: keys and typing with no element. */
const GESTURE_VERBS = new Set(['press', 'type', 'wait', 'mouse']);

function phraseText(a: StepAction): string {
  const g = gestureText.get(a);
  if (g) return g;
  if (a.verb === 'custom') return a.custom ?? 'custom step';
  try {
    return writeAction(a);
  } catch {
    return a.verb;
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
    if (x.includes('{{')) out.push(x);
  } else if (Array.isArray(x)) for (const v of x) phraseStrings(v, out, depth + 1);
  else if (x && typeof x === 'object')
    for (const v of Object.values(x as Record<string, unknown>)) phraseStrings(v, out, depth + 1);
  return out;
}

/**
 * A phrase runs with the async definitions it names worked out first and held for it (2026-12-09
 * round 2: a `where` entry that is an async function, a subflow, works in steps): the runner's
 * resolves are synchronous, so each async definition among the names the phrase's templates read is
 * settled before the phrase and gives that one value for the whole phrase.
 */
async function runPhrase(a: StepAction, ctx: RunCtx, run: () => Promise<unknown>): Promise<unknown> {
  const names = phraseStrings(a).flatMap(templateRootNames);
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
    // a page without a browser object (a frozen page, a stand-in): the branch stays
  }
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
  // Hooks before the phrase: by default, the page an element action acts on is frozen
  // first, for picture mode.
  const pos = phrasePos.get(a);
  const hookInfo = (extra: Partial<HookInfo>): HookInfo => ({
    moment: 'beforePhrase',
    kind: 'phrase',
    verb: a.verb,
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
  await runHooks('beforePhrase', hookInfo({}), kit);
  ctx.acted = undefined;
  const softBefore = outcome().soft;
  try {
    r = await run();
    // After a step on an element, its keys are taken again where it is now (Dan, 2026-12-18).
    if (ctx.acted) await retakeHeld(ctx.acted, a, ctx);
    // A check that failed softly: the test carries on, so the page is copied as it is now.
    if (a.verb === 'assert' && ctx.ti && outcome().soft > softBefore) {
      const kept = await keepSoftCopy(ctx.ti, ctx.page);
      if (kept)
        recordEvent({
          type: 'log',
          level: 'info',
          msg: `soft failure: the page at that moment is in ${kept}`,
        });
    }
    // What the browsers look like may have changed: $BROWSERS and $BROWSER are read afresh next time.
    staleReserved(['BROWSERS', 'BROWSER', 'APPS', 'APP']);
    // A page the phrase opened is watched from now on (and its loads counted, for triggers).
    await watchPage(ctx.ti, ctx.page);
    watchLoads(ctx.page);
    // The change log, for past and new checks.
    await recordChanges(ctx.page);
    // A known secret typed into any field makes it a secret field for the change log.
    if (TEXT_VERBS.has(a.verb) && ctx.prev && ctx.page) await markIfSecret(ctx.page, ctx.prev);
    await recordCanvasText(ctx.page);
  } catch (e) {
    // A failed check inside softly() (or a "softly" sentence) is recorded; the steps go on.
    if (a.verb === 'assert' && isSoft()) {
      softFail(e as Error);
      // The test carries on: the page is copied as it is now, and any digging happens on the copy.
      const kept = await keepSoftCopy(ctx.ti, ctx.page);
      if (kept)
        recordEvent({
          type: 'log',
          level: 'info',
          msg: `soft failure: the page at that moment is in ${kept}`,
        });
      r = false;
      status = 'soft-failed';
    } else {
      recordEvent({
        type: 'phrase',
        phrase: phraseText(a),
        status: 'failed',
        ms: Date.now() - t0,
        ...(await countersNow()),
      });
      // A certificate or proxy error is named as the likely root cause, here and on the timeouts
      // that follow it in the same test.
      flagNetworkCause(e as Error, ctx);
      // A PlayBlocks error's possible cause is its second line, in the message itself, so the run
      // record, record.json, error-context.md and the runner's report carry it.
      // Hover-only content: said before the registry's lines, so it sits under them.
      if (e instanceof Error) await hoverCause(e, a, ctx).catch(() => undefined);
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
      if (ELEMENT_VERBS.has(a.verb) || a.verb === 'assert') await explainTimeout(e as Error, a, ctx);
      if (a.target && !('it' in a.target) && !listOf(a.target))
        noteFailedTarget(ctx.ti, writeTarget(a.target));
      setIt(undefined);
      // The element the phrase was acting on: what listens to it, when the recording is on.
      // Reading its listeners marks the element and pauses scripts briefly: live diagnosis only.
      if (ctx.acted && diagnosisMay('hard') === 'live') await noteFailingElement(ctx.ti, ctx.page, ctx.acted);
      // Nothing matched the description: name what is there with a close name (field trial,
      // 2026-12-04: a misspelt "Archived" failed only as "toBeDisabled() failed").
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
  if (a.verb === 'assert' && status === 'passed') r = true;
  // The viewer after each page interaction, when the block asks for it (setting "viewer": steps).
  if (currentSettings().viewer === 'steps' && ctx.ti && ctx.page && PAGE_VERBS.has(a.verb))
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
  if (r === undefined && ELEMENT_VERBS.has(a.verb) && a.target && ctx.prev)
    r = { element: writeTarget(a.target), locator: String(ctx.prev) };
  setIt(r);
  const value = lightValue(r);
  recordEvent({
    type: 'phrase',
    phrase: phraseText(a),
    status,
    ms: Date.now() - t0,
    ...(value === undefined ? {} : { value }),
    ...(await countersNow()),
  });
  return r;
}

/** Run every action of a plan in order; dialog phrases are armed before the actions they follow. */

/**
 * Context lists: areas to look in, joined by "and" (all of them
 * combined) or "or" (the first that exists), and areas to leave out ("not in"). Left-out areas are
 * marked on the page with a token only this step uses, and every search afterwards skips them.
 */
async function applyContexts(list: NonNullable<StepAction['contexts']>, ctx: RunCtx): Promise<void> {
  const areas: Locator[] = [];
  let by = list.by;
  for (const item of list.items) {
    const l = listOf(item.target);
    const targets = l ? l.items : [item.target!];
    if (l && list.items.length === 1) by = l.joined === 'or' || l.quantifier === 'any' ? 'or' : 'and';
    for (const x of targets) {
      const loc = await targetOf(x, ctx);
      if (item.relation) {
        // Under, above or near: worked out from the anchor's box in the page's isolated engine;
        // nothing is written into the page. "not" leaves them out.
        const b = await loc
          .first()
          .evaluate((a) => {
            // Page coordinates: a scroll between here and the search does not move the box.
            const r = a.getBoundingClientRect();
            const [x, y] = [scrollX, scrollY];
            return [r.left + x, r.top + y, r.right + x, r.bottom + y] as [number, number, number, number];
          })
          .catch(() => undefined);
        if (!b) continue;
        const op = { k: 'rel', rel: item.relation, box: b };
        if (item.not)
          ctx.exclude = [
            ...(ctx.exclude ?? []),
            JSON.stringify({ op: 'not', arg: { op: 'operand', o: op } }),
          ];
        else ctx.within = [...(ctx.within ?? []), JSON.stringify({ op: 'operand', o: op })];
        continue;
      }
      if (item.not) {
        // Areas left out: their boxes, so what lies inside them is skipped.
        const boxes = await loc
          .evaluateAll((els) =>
            els.map((e) => {
              const r = e.getBoundingClientRect();
              return [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY] as [
                number,
                number,
                number,
                number,
              ];
            }),
          )
          .catch(() => [] as [number, number, number, number][]);
        ctx.exclude = [...(ctx.exclude ?? []), JSON.stringify({ op: 'operand', o: { k: 'outside', boxes } })];
      } else areas.push(loc);
    }
  }
  ctx.prev = undefined;
  if (!areas.length) return;
  if (by === 'or') {
    for (const a of areas)
      if (await a.count().catch(() => 0)) {
        ctx.root = a.first();
        return;
      }
    ctx.root = areas[0].first();
    return;
  }
  ctx.root = areas.reduce((u, a) => u.or(a));
}

/** Keep to the areas placed by relations and leave out the areas "not in" names (see applyContexts). */
function withoutExcluded(loc: Locator, ctx: RunCtx): Locator {
  if ((!ctx.exclude?.length && !ctx.within?.length) || typeof ctx.page?.locator !== 'function') return loc;
  const args = [...(ctx.within ?? []), ...(ctx.exclude ?? [])].map((t) => JSON.parse(t));
  return loc.and(ctx.page.locator(`pb=${JSON.stringify(args.length === 1 ? args[0] : { op: 'and', args })}`));
}

/**
 * A chain of checks under ensure or verify: looked at in quick rounds
 * until all hold (and) or one holds (or), or the wait time runs out.
 */
async function runChain(a: StepAction, ctx: RunCtx): Promise<void> {
  const ch = a.chain!;
  const timeout = ctx.timeout ?? currentSettings().waitTime ?? 5000;
  const end = Date.now() + timeout;
  let seen: boolean[] = [];
  for (;;) {
    seen = [];
    for (const item of ch.items) seen.push(await conditionHolds({ verb: 'if', ...item }, ctx));
    const ok = ch.by === 'or' ? seen.some(Boolean) : seen.every(Boolean);
    if (ok) return;
    if (Date.now() >= end) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const text = writeAction({ ...a, check: 'ensure' }).replace(/^ensure\s+/, '');
  const failed = ch.items.filter((_x, i) => !seen[i]).length;
  const msg = `${text}: ${ch.by === 'or' ? 'none of them held' : `${failed} of ${ch.items.length} did not hold`} after ${timeout} ms`;
  if (softCheck(a.check)) softFail(new PbError('E_ASSERT', msg));
  else throw new PbError('E_ASSERT', msg);
}

/** An inline if's condition: a value by its rule, or a check that passes or fails at once. */
async function conditionHolds(a: StepAction, ctx: RunCtx): Promise<boolean> {
  if (a.verified) {
    // if verified: the verify mode. A condition that does not hold gives
    // false, as any condition does, and is also recorded as a soft failure.
    const holds = await conditionHolds({ ...a, verified: false }, ctx);
    if (!holds)
      softFail(new PbError('E_ASSERT', `if verified: the condition did not hold (${writeAction(a)})`));
    return holds;
  }
  if (a.negate) return !(await conditionHolds({ ...a, negate: false }, ctx));
  if (a.chain) {
    for (const item of a.chain.items) {
      const h = await conditionHolds({ verb: 'if', ...item }, ctx);
      if (a.chain.by === 'or' && h) return true;
      if (a.chain.by === 'and' && !h) return false;
    }
    return a.chain.by === 'and';
  }
  // `if A, or B`: the chain is the condition's truth. It does not have to pass the way an ensure does.
  if (a.cond?.chain) return conditionHolds({ verb: 'if', chain: a.cond.chain }, ctx);
  // A lexicon check (`"A-1" is not blank`) is that check. It does not hold is false; a broken
  // check (an unknown state) is still an error.
  if (a.cond?.lex?.check) {
    try {
      await runAction({ ...a.cond, check: 'ensure' }, { ...ctx, timeout: currentSettings().conditionLook });
      return true;
    } catch (e) {
      if (e instanceof PbError && e.code === 'E_ASSERT') return false;
      throw e;
    }
  }
  if (a.works && !a.able) {
    // `if <step>`: the step runs for real (its failure fails the
    // test, as anywhere), and the condition is its result: the value it returned, read as true or
    // false, else true.
    const r = await runPhrase(a.works, ctx, () => runAction(a.works!, ctx));
    const holds = r === undefined ? true : truthy(r);
    recordEvent({ type: 'condition', text: writeAction(a.works), holds });
    return holds;
  }
  if (a.works) {
    // `if able to <step>`: the try mode; true when it works, its failure kept, never thrown.
    try {
      await runPhrase(a.works, ctx, () =>
        runAction(a.works!, { ...ctx, timeout: currentSettings().conditionLook }),
      );
      return true;
    } catch (e) {
      recordEvent({
        type: 'condition',
        text: writeAction(a.works),
        holds: false,
        error: (e as Error).message,
      });
      return false;
    }
  }
  if (!a.cond) {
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
  }
  await preResolve(a.cond, ctx);
  try {
    // A quick look, not a wait: the "condition look" setting (250 ms by default).
    // `it` after `then` is the condition's thing, so what the check found stays on this context.
    const look: RunCtx = { ...ctx, timeout: currentSettings().conditionLook };
    await runCheck({ ...a.cond, check: 'ensure' }, look);
    if (look.prev) ctx.prev = look.prev;
    return true;
  } catch (e) {
    // A failed check is a false condition; a broken one (an unknown category, a bad value) is an error.
    if (e instanceof PbError) throw e;
    return false;
  }
}

/** The "if" on an action: a state of its element, or a rule on its value. */
async function onlyIfHolds(a: StepAction, ctx: RunCtx): Promise<boolean> {
  const w = a.onlyIf!;
  if ((ONLY_IF_RULES as string[]).includes(w)) {
    // A save checks the value it is about to save (saveIt); anything else checks its own value.
    if (a.verb === 'save') return true;
    return fitsRule(resolve(a.value ?? ''), w as Rule);
  }
  if (!a.target || 'it' in a.target)
    throw new PbError('E_INPUT', `"if ${w}" needs an element to look at`, {
      possibleCause:
        'this may be because the condition names no element (click the "Cookie" Button if visible names one)',
    });
  const not = w.startsWith('not ');
  const state = w.replace(/^not\s+/, '');
  const cond: StepAction = {
    verb: 'assert',
    target: a.target,
    expect: state === 'present' ? 'exists' : state,
    ...(not ? { not: true } : {}),
  };
  return conditionHolds({ verb: 'if', cond }, ctx);
}

/** For a line ending `if …:` or `else …:`: whether a branch of that if was taken, by the scope its lines are in. */
const ifTaken = new WeakMap<object, boolean>();

/** Each phrase's place in its sentence (from 1), for hooks: conditions (if, else) are not phrases. */
const phrasePos = new WeakMap<StepAction, { index: number; count: number }>();

async function runActions(actions: StepAction[], ctx: RunCtx): Promise<unknown> {
  applyUser(ctx);
  if (actions[0] && !phrasePos.has(actions[0])) {
    const real = actions.filter((x) => x.verb !== 'if' && x.verb !== 'elseif' && x.verb !== 'else');
    for (const [i, x] of real.entries()) phrasePos.set(x, { index: i + 1, count: real.length });
  }
  let result: unknown;
  // Inline ifs: the if covers the rest of the sentence, split by else
  // if and else; phrases before it always run.
  let inIf = false;
  let active = true;
  let taken = false;
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i];
    if (a.verb === 'if' || a.verb === 'elseif' || a.verb === 'else') {
      const t0 = Date.now();
      if (a.verb === 'if') {
        inIf = true;
        active = await conditionHolds(a, ctx);
      } else if (a.verb === 'elseif') active = !taken && (await conditionHolds(a, ctx));
      else active = !taken;
      taken ||= active;
      recordEvent({ type: 'condition', text: writeAction(a), holds: active });
      // The condition is a phrase of its own: the live sweep and the log view light it like any.
      recordEvent({
        type: 'phrase',
        phrase: writeAction(a),
        status: 'passed',
        ms: Date.now() - t0,
        value: active,
      });
      continue;
    }
    if (inIf && !active) {
      ctx.skippedLast = true;
      continue;
    }
    ctx.skippedLast = false;
    // The grammar core: a group runs what an opener, a condition or a sentence covers;
    // its context ends with it. A mode word with a colon guards the group.
    if (a.verb === 'group') {
      const inner: RunCtx = { ...ctx };
      const run = () => runActions(a.group ?? [], inner);
      if (a.wrap?.ifItFails) {
        const g = await guarded(a.wrap.ifItFails, run);
        result = a.wrap.ifItFails === 'ignore' ? g.ok : g.value;
      } else result = await run();
      ctx.skippedLast = inner.skippedLast;
      if (a.wrap?.as) data.set(a.wrap.as, result);
      // What the group changed beyond its own context (a tab switched to, an app) stays.
      ctx.page = inner.page;
      ctx.session = inner.session;
      ctx.app = inner.app;
      continue;
    }
    // A step with its own failure mode on a line of several (verify, try).
    if (a.ifItFails) {
      const g = await guarded(a.ifItFails, () => runActions([{ ...a, ifItFails: undefined }], ctx));
      result = a.ifItFails === 'ignore' ? g.ok : g.value;
      continue;
    }
    // Joined by `or`: the first that works; a step that cannot be read is no failure to pass over.
    if (a.orElse) {
      try {
        result = await runActions([{ ...a, orElse: undefined }], ctx);
      } catch (e) {
        if (
          e instanceof EndSignal ||
          (e instanceof PbError && (e.code === 'E_INPUT' || e.code === 'E_UNSUPPORTED'))
        )
          throw e;
        recordEvent({
          type: 'log',
          level: 'info',
          msg: `${writeAction({ ...a, orElse: undefined })} did not work (${(e as Error).message.split('\n')[0]}); trying the next`,
        });
        result = await runActions([a.orElse], ctx);
      }
      continue;
    }
    // "... if visible", "... if non-blank": a miss skips this action, quietly.
    if (a.onlyIf && !(await onlyIfHolds(a, ctx))) {
      recordEvent({
        type: 'condition',
        text: `${writeAction({ ...a, onlyIf: undefined })} if ${a.onlyIf}`,
        holds: false,
      });
      continue;
    }
    // "in every Row,...": the rest of the sentence runs once in each match; a
    // context matching several elements otherwise takes the first.
    const only =
      a.verb !== 'context'
        ? undefined
        : a.contexts
          ? a.contexts.items.length === 1
            ? a.contexts.items[0]
            : undefined
          : a;
    const many =
      only?.target && !('it' in only.target) && !listOf(only.target)
        ? (only.target as Description)
        : undefined;
    if (many && !only!.relation && !only!.not && (many.every || many.plural)) {
      const rest = actions.slice(i + 1);
      await forEachItem(
        writeTarget({ ...many, every: true, plural: false }),
        { need: 'any', context: true },
        () => runActions(rest, { ...ctx, prev: undefined, root: eachRoot.getStore()?.loc ?? ctx.root }),
        ctx,
      );
      return result;
    }
    if (a.verb === 'repeat') {
      // A loop covers the rest of the sentence, or the steps nested under its colon.
      const rest = actions.slice(i + 1);
      const nested = ctx.nested;
      const body = rest.length
        ? () =>
            runActions(rest, {
              ...ctx,
              nested: undefined,
              prev: eachRoot.getStore()?.loc,
              root: eachRoot.getStore()?.loc ?? ctx.root,
            })
        : nested
          ? () => nested()
          : undefined;
      if (a.loop) return runLoop(a, body, ctx);
      const e = a.each!;
      if (e.need === 'no') {
        // for no Row: runs nothing: the no-action label.
        noActionLabel(a, 'no');
        return result;
      }
      await forEachItem(
        a.lex?.query?.kind === 'thing' ? a.lex.query : e.what,
        { need: e.need, context: e.context || !!e.as, shown: e.what },
        async (item) => {
          if (e.as) await namedStore(e.as, item, { what: e.what, loc: eachRoot.getStore()?.loc });
          return body?.();
        },
        ctx,
      );
      return result;
    }
    // "click X, then wait for the download / the request to ...": start waiting before the click.
    const after = actions[i + 1];
    if (
      after &&
      a.verb !== after.verb &&
      (after.verb === 'download' || (after.verb === 'network' && after.net === 'await'))
    )
      armed.set(after, armWait(after, ctx));
    // "click X and accept the Dialog" on a page: arm the page's handler before the click. In a
    // desktop app the dialog is a window in the app's tree, and the dialog phrase answers it there.
    const next = actions[i + 1];
    if (next?.verb === 'dialog' && a.verb !== 'dialog' && !runsInApp(a, ctx)) {
      await pageForActor(next.actor ? next : a, ctx);
      if (ctx.session)
        ctx.session.armed = {
          action: next.dialog!,
          text: next.value !== undefined ? text(next.value) : undefined,
        };
      result = await runPhrase(a, ctx, () => runAction(a, ctx));
      i++;
      continue;
    }
    if (a.verb === 'return' && a.lex?.query) {
      // return the Price: what the evaluator reads.
      const v = await runLexOperand(a.lex.query, ctx);
      setIt(v);
      return v;
    }
    if (a.verb === 'return') {
      // return "x": the sentence stops here and hands back the value.
      await preResolve(a, ctx);
      const r = resolve((a.value ?? '').replace(/\[\[([\s\S]*?)\]\]/g, '$1'));
      setIt(r === null ? undefined : r);
      return r === null ? undefined : r;
    }
    // A watchdog trigger stopped the step: stop here, before the next phrase (never mid-phrase).
    stopIfTold();
    // Phrases joined by arrows (->) are one gesture: nothing at all runs
    // between them (no pause, focus change, hooks or triggers), and the run log has one unit, with
    // the snapshot before and after it.
    if (actions[i + 1]?.gesture) {
      let j = i;
      while (actions[j + 1]?.gesture) j++;
      const group = actions.slice(i, j + 1);
      const odd = group.find((x) => !ELEMENT_VERBS.has(x.verb) && !GESTURE_VERBS.has(x.verb));
      if (odd)
        throw new PbError('E_INPUT', `"${phraseText(odd)}" cannot be part of a gesture joined by ->`, {
          possibleCause:
            'this may be because an arrow joins only actions on the page (move, hover, click, drag, press, type); other phrases join with a comma or a semicolon',
        });
      gestureText.set(a, group.map((x) => phraseText(x)).join(' -> '));
      result = await runPhrase(a, ctx, async () => {
        let r: unknown;
        for (const x of group) r = await inHumanMode(x, ctx);
        return r;
      });
      recordEvent({ type: 'gesture', phrases: group.length, text: gestureText.get(a) });
      i = j;
      await betweenPhrases(actions[j], actions[j + 1], ctx);
      continue;
    }
    if (a.repeatTimes !== undefined) {
      // "click the Button 3 times": only this phrase repeats.
      const n = convert(resolveTimes(a.repeatTimes), 'times') as number;
      const once = { ...a, repeatTimes: undefined };
      for (let k = 0; k < n; k++) result = await runPhrase(once, ctx, () => inHumanMode(once, ctx));
    } else result = await runPhrase(a, ctx, () => inHumanMode(a, ctx));
    if (a.nameAs) await nameFound(a, ctx);
    await betweenPhrases(a, actions[i + 1], ctx);
  }
  return result;
}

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
    if (!/\{\{/.test(sentence)) throw e;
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
  if (/\{\{/.test(s) && /^\{\{[\s\S]*\}\}$/.test(s)) return resolve(s);
  return resolve(s.includes('{{') ? s : `{{${s}}}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * repeat N times / repeat until|while <claim> [or limits]. A named limit ends the loop
 * quietly with true or false; with none, the safety limits (1000 passes, 10 minutes) apply and
 * running out fails (the 2026-12-03 wait rule, extended to repeat).
 */
async function runLoop(a: StepAction, body: (() => unknown) | undefined, ctx: RunCtx): Promise<unknown> {
  const h = a.loop!;
  if (h.kind === 'times') {
    const n = convert(resolveTimes(h.times), 'times') as number;
    for (let k = 1; k <= n; k++) {
      data.set('$loop', k);
      stopIfTold();
      await body?.();
    }
    return n;
  }
  const limited = h.limits !== undefined;
  const maxPasses = h.limits?.times ?? 1000;
  const end = Date.now() + (h.limits?.ms ?? 10 * 60_000);
  for (let pass = 1; ; pass++) {
    data.set('$loop', pass);
    stopIfTold();
    // A loop the grammar read checks its claim before each pass.
    if (a.untilAction && (await conditionHolds(a.untilAction, ctx))) return true;
    await body?.();
    if (pass >= maxPasses || Date.now() > end) {
      if (limited) return false;
      throw new PbError(
        'E_TIMEOUT',
        `${writeAction(a)}: ran out (${pass} passes) before the claim came true`,
        {
          possibleCause:
            'this may be because the claim never came true; name a limit with or (or 3 minutes, or 5 times) to end it quietly with false',
        },
      );
    }
    await sleep(currentSettings().checkGap ?? 200);
  }
}

/** The page adapter for the lexicon's evaluator, over this phrase's context. */
function lexEvaluator(
  ctx: RunCtx,
): Evaluator<import('./lexrun.ts').PageNode | import('../lexicon/index.ts').DataNode> {
  const root =
    ctx.root &&
    'count' in (ctx.root as object) &&
    typeof (ctx.root as Locator).count === 'function' &&
    ctx.root !== ctx.page
      ? (ctx.root as Locator)
      : undefined;
  const adapter = pageAdapter({
    page: ctx.page,
    root,
    locate: (d, within) => locate(ctx.page, d, ctx.mode, within ?? (ctx.root as Root) ?? ctx.page),
    state: async (loc, st) => {
      const plan = parseSentence(`ensure it is ${st}`);
      return testPlan(plan.actions, { ...ctx, prev: loc, timeout: 50 }, 50);
    },
    it: () => ctx.prev,
  });
  // Data elements (row 16) answer beside the page's: a query can mix them.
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
      throw new PbError(
        'E_INPUT',
        `as ${JSON.stringify(name)} names a thing, and "${writeAction({ ...a, nameAs: undefined })}" has none`,
      );
    const ev = lexEvaluator(ctx);
    const plain = (t: LexThing): LexThing => ({ ...t, quant: undefined, count: undefined, test: undefined });
    let thing = top as LexThing;
    let node = (await ev.nodes(plain(thing)))[0];
    if (!node) throw none(lexWriteOperand(thing));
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
      if (!hit) throw none(lexWriteOperand(inner));
      node = hit;
      thing = inner;
    }
    if (node instanceof DataNode) {
      data.set(name, node.value);
      return;
    }
    await namedStore(name, node, {
      what: lexWriteOperand(plain(thing)),
      loc: (node as { loc: Locator }).loc,
    });
    return;
  }
  const t = a.target;
  if (!t || 'it' in t || listOf(t))
    throw new PbError(
      'E_INPUT',
      `as ${JSON.stringify(name)} names a thing, and "${writeAction({ ...a, nameAs: undefined })}" has none`,
    );
  const d = t as Description;
  // A context phrase made its thing the place the next phrases look in; anything else left it in prev.
  const own = a.verb === 'context' ? (ctx.root as Locator) : (ctx.prev ?? (await find(d, ctx)));
  const last = d.context[d.context.length - 1];
  if (whole || !last || a.verb === 'context') {
    await namedStore(name, own, {
      what: writeTarget({ ...d, context: whole ? d.context : [] }),
      loc: own.first(),
    });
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
  const handle = await own.first().elementHandle();
  const all = await find({ ...(last.target as Description), every: true } as Description, {
    ...ctx,
    prev: undefined,
  });
  const n = await all.count();
  for (let k = 0; k < n; k++) {
    const c = all.nth(k);
    const joined = await c.evaluate(
      (x, [y, rel]) => (rel === 'in' ? x.contains(y as Node) : (y as Node).contains(x)) && x !== y,
      [handle, last.rel] as const,
    );
    if (joined) {
      await namedStore(name, c, { what: writeTarget(last.target as Description), loc: c });
      return;
    }
  }
  throw none(writeTarget(last.target as Description));
}

/** run test "…" / run flow "…" named something of the other kind. */
function notA(want: 'test' | 'flow', key: string, got: string): PbError {
  return new PbError('E_INPUT', `"${key}" is a ${got}, not a ${want}`, {
    possibleCause: `this may be because the step says what it runs; this one is run ${got === 'test' ? 'test' : 'flow'} "${key}" (or run "${key}", which takes either)`,
  });
}

/** run flow "…": no flow has the name (a named step is not a flow). */
function noFlow(key: string): PbError {
  return new PbError('E_NOT_FOUND', `no flow called "${key}"`, {
    possibleCause:
      'this may be because no flow (flow("Name", ...)) in the project has this name, or it is defined only in a test file that is not running; a path reaches a flow anywhere (run flow "flows/checkout.ts > Checkout")',
    candidates: flowNames().slice(0, 20),
  });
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
const VALUE_VERBS = new Set<StepAction['verb']>(['save', 'log', 'get', 'return']);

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
  if (a.verb === 'assert' && lx.check) {
    let r = await ev.check(lx.check.subject, lx.check.claim);
    while (!r.pass && Date.now() < end) {
      await sleep(200);
      r = await ev.check(lx.check.subject, lx.check.claim);
    }
    recordEvent({ type: 'condition', text: writeAction(a), holds: r.pass });
    if (r.pass) return true;
    const err = new PbError(
      'E_ASSERT',
      r.empty === 'fail'
        ? `${writeAction(a)}: nothing was found, and every needs at least one`
        : `${writeAction(a)}: it holds for ${r.passed} of ${r.members}`,
      r.empty === 'fail'
        ? {
            possibleCause:
              'this may be because the set is empty; the emptyEvery setting can lower this, or "any" allows none',
          }
        : undefined,
    );
    if (softCheck(a.check)) {
      softFail(err);
      return false;
    }
    throw err;
  }
  if (a.verb === 'drag' && lx.to) return runLexDrag(a, ctx, ev, end);
  const q = lx.query!;
  let t = await ev.targets(q);
  // provisional P5: an action waits for its members to appear, as Playwright's actions do.
  while (!t.items.length && !t.noAction && Date.now() < end) {
    await sleep(200);
    t = await ev.targets(q);
  }
  if (t.noAction) {
    noActionLabel(a, t.noAction);
    return undefined;
  }
  if (!t.items.length)
    throw new PbError('E_NOT_FOUND', `${writeAction(a)}: nothing was found`, {
      possibleCause: 'this may be because nothing on the page matches the description yet',
    });
  let r: unknown;
  for (const it of t.items) {
    if (!('node' in it) || it.node instanceof DataNode)
      throw new PbError('E_INPUT', `${writeAction(a)}: a value cannot be acted on`);
    r = await runAction({ ...a, lex: undefined, target: { it: true } }, { ...ctx, prev: it.node.loc });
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
      `${writeAction(a)}: ${from.items.length ? 'no destination' : 'nothing to drag'} was found`,
      {
        possibleCause: 'this may be because nothing on the page matches the description yet',
      },
    );
  const each = lx.to!.kind === 'thing' && lx.to!.quant !== undefined;
  const dests = each ? to.items : to.items.slice(0, 1);
  const nodes = (xs: typeof from.items) =>
    xs.map((x) => {
      if (!('node' in x) || x.node instanceof DataNode)
        throw new PbError('E_INPUT', `${writeAction(a)}: a value cannot be dragged`);
      return x.node.loc;
    });
  const srcs = nodes(from.items);
  const tos = nodes(dests);
  let r: unknown;
  for (const s of srcs)
    for (const d of tos)
      r = await runAction(
        { ...a, lex: undefined, target: { it: true }, to: { it: true } },
        { ...ctx, prev: s, dragTo: d },
      );
  return r;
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
  if (ctx.mode === 'full' || how === 'strict' || (!ELEMENT_VERBS.has(a.verb) && a.verb !== 'assert'))
    return runAction(a, ctx);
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
 * A past or new check: was visible, was "x" (at some moment since the
 * last block, now included), has appeared, has become "x" (not so when the window began, so at some
 * moment after), each negatable, over the default window (since the last block) or its own.
 */
async function runTensedCheck(a: StepAction, ctx: RunCtx): Promise<void> {
  const page = ctx.page;
  if (!page) throw new PbError('E_STATE', 'there is no browser to look back in');
  const t = a.target;
  if (!t || 'it' in t)
    throw new PbError('E_INPUT', 'a past or new check names its element', {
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
        return e.value !== undefined && compareValues('is', e.value, v ?? '', false, a.compare);
      case 'text':
        return compareValues(a.op ?? 'is', e.text, v ?? '', false, a.compare);
      case 'contains':
        return e.text.includes(v ?? '');
      // was "x", has become "x": what it showed, a field's value else its text.
      case 'shows':
        return compareValues('is', e.value ?? e.text, v ?? '', false, a.compare);
      default:
        return true;
    }
  };
  const entries = (await changesSince(page, since)).filter((e) => entryMatches(e, d, roles));
  let holds: boolean;
  if (a.tense === 'new')
    holds = entries.some((e) =>
      a.expect === 'visible' || a.expect === 'exists' ? e.kind === 'appear' : fits(e),
    );
  else {
    holds = entries.some(fits);
    // What holds now held a moment ago too.
    if (!holds)
      holds = await testPlan(
        [{ ...a, tense: undefined, within: undefined, not: false, check: 'ensure' }],
        ctx,
        200,
      );
  }
  if (a.not) holds = !holds;
  const said = writeAction(a);
  if (!holds) {
    const err = new PbError(
      'E_ASSERT',
      `${said}: no${a.not ? ', it did' : ''} (looked back to ${new Date(since).toISOString().slice(11, 23)}; ${entries.length} change${entries.length === 1 ? '' : 's'} of that element seen)`,
    );
    if (softCheck(a.check)) softFail(err);
    else throw err;
  }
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

/** The field now holds a known secret (masking would change its value): tell the change log. */
async function markIfSecret(page: Page, loc: Locator): Promise<void> {
  try {
    const el = loc.first();
    const v = await el
      .inputValue({ timeout: 500 })
      .catch(async () => (await el.textContent({ timeout: 500 })) ?? '');
    if (v && maskText(v) !== v) await markSecretField(page, await el.elementHandle({ timeout: 500 }));
  } catch {}
}

const TEXT_VERBS = new Set(['enter', 'type', 'paste', 'overwrite', 'clear']);
const PAGE_VERBS = new Set([...ELEMENT_VERBS, 'navigate', 'back', 'forward', 'reload', 'login']);

/**
 * The joiner between two phrases: after a page interaction, the normal
 * joiner leaves a short pause for the page to react and may drop focus (by default after text
 * fields); the chained joiner (;) goes straight on and keeps focus. Both are settings.
 */
async function betweenPhrases(a: StepAction, next: StepAction | undefined, ctx: RunCtx): Promise<void> {
  if (!next || !ctx.page || !PAGE_VERBS.has(a.verb)) return;
  const st = currentSettings();
  const rule = next.chained ? st.focus.chained : st.focus.normal;
  if (typeof ctx.page.evaluate !== 'function') return;
  if (rule === 'any' || (rule === 'text' && TEXT_VERBS.has(a.verb)))
    await ctx.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.()).catch(() => {});
  const pause = next.chained ? st.chainedPause : st.phrasePause;
  if (pause > 0) await ctx.page.waitForTimeout(pause);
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
  if (PAGE_VERBS.has(a.verb)) kinds.add('page');
  if (ELEMENT_VERBS.has(a.verb)) kinds.add('element');
  if (a.verb === 'assert') kinds.add('check');
  if (a.verb === 'wait') kinds.add('wait');
  return {
    // The phrase may open the page (navigate, log in): read it when used.
    get page() {
      return ctx.page;
    },
    ti: ctx.ti,
    kinds,
    screenshot: (caption) => attachScreenshot(ctx.page, caption),
    freeze: async () => {
      if (!ctx.page || !ctx.ti || typeof ctx.page.evaluate !== 'function' || ctx.page.isClosed?.()) return;
      await freezeForStep(
        ctx.page,
        ctx.ti,
        ctx.sentence ?? phraseText(a),
        phraseText(a),
        a.target && !('it' in a.target) ? writeTarget(a.target) : undefined,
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
 * A picture of part of the screen: the element's box, grown by
 * `around` pixels, cut from the whole page (so nothing scrolls: principle 19). An extra attachment:
 * never one of the step pictures, never compared step to step, taken whether or not step pictures
 * are on. Masked values are blanked for the instant, as in every PlayBlocks picture.
 */
export async function attachPartScreenshot(
  page: Page | undefined,
  name: string,
  loc: Locator,
  around: number,
): Promise<void> {
  const ti = info();
  if (!ti || !page) throw new PbError('E_STATE', 'a picture of part of the screen needs a page');
  const box = await loc.first().boundingBox({ timeout: 3000 });
  if (!box)
    throw new PbError('E_STATE', `${name.replace(/^screenshot: /, '')} has no box on the page to picture`);
  const doc = await page.evaluate(() => ({
    w: document.documentElement.scrollWidth,
    h: document.documentElement.scrollHeight,
    x: window.scrollX,
    y: window.scrollY,
  }));
  // The box is in viewport pixels; the full-page picture is in page pixels.
  const x = Math.max(0, box.x + doc.x - around);
  const y = Math.max(0, box.y + doc.y - around);
  const clip = {
    x,
    y,
    width: Math.max(1, Math.min(box.width + 2 * around, doc.w - x)),
    height: Math.max(1, Math.min(box.height + 2 * around, doc.h - y)),
  };
  const file = ti.outputPath(`pb-shots/${String(++shotN).padStart(4, '0')}-part.png`);
  await withMaskedPage(page, currentSettings().maskScreenshots, () =>
    page.screenshot({ path: file, type: 'png', timeout: 3000, caret: 'initial', fullPage: true, clip }),
  );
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

/** The complete copy with a step's picture, when completeCopy is 'steps'. */
async function keepCompleteCopy(page: Page, name: string): Promise<void> {
  let when: string | undefined;
  try {
    when = currentSettings().completeCopy;
  } catch {}
  if (when !== 'steps') return;
  const ti = info();
  if (!ti) return;
  const { completeCopy } = await import('../driver-browser/index.ts');
  const { secretFieldsOf } = await import('./failurecopy.ts');
  const copy = await completeCopy(page, { budgetMs: 3000, secretFields: secretFieldsOf(ti) });
  if (!copy.html) return;
  const file = ti.outputPath(`pb-copies/${String(shotN).padStart(4, '0')}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, maskText(copy.html));
  await ti.attach(`copy: ${name.replace(/^after: /, '')}`.slice(0, 160), {
    path: file,
    contentType: 'text/html',
  });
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
    // The heavy level forced here: the complete copy with this step's picture.
    if (name.startsWith('after: ')) await keepCompleteCopy(page, name).catch(() => undefined);
    // Masked values are blanked on the page for the instant of the shot; a picture
    // taken outside a step (something appeared) masks too.
    let mask = true;
    try {
      mask = currentSettings().maskScreenshots;
    } catch {}
    let reach: 'page' | 'window' | 'screen' = 'page';
    try {
      reach = currentSettings().pictureReach ?? 'page';
    } catch {}
    await withMaskedPage(page, mask, async () => {
      // A wider picture: the window or every screen, from outside.
      const wide = reach !== 'page' ? await pictureAtReach(page, reach).catch(() => undefined) : undefined;
      if (wide) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, wide);
        return;
      }
      // caret: 'initial' keeps the text caret as it is: Playwright's default hides it by writing a
      // style into the page, a change the page can see (AGENTS.md principle 19; research M49).
      await page.screenshot({ path: file, type: 'png', timeout: 3000, caret: 'initial' });
    });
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
    let v: ReturnType<typeof currentSettings>['visual'] | undefined;
    try {
      v = currentSettings().visual;
    } catch {}
    const step = /^(after|appeared): /.test(name);
    if (step && v?.keepPictures === false && v?.score !== false) {
      recordEvent({ type: 'shot', name, img: hash, file });
      return true;
    }
    if (step && v?.keepPictures === false) {
      rmSync(file, { force: true });
      return true;
    }
    recordEvent({ type: 'shot', name, img: hash, ...(blankedInLastShot() ? { masked: true } : {}) });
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
async function preResolve(a: StepAction, ctx: RunCtx): Promise<void> {
  const fields = ['value', 'input', 'subject'] as const;
  for (const f of fields) {
    const v = a[f];
    if (typeof v !== 'string' || !/\{\{\s*(key|step|page):/.test(v)) continue;
    let out = '';
    for (const p of scanTemplate(v)) {
      if (p.kind === 'text') {
        out += p.text;
        continue;
      }
      const m = /^(key|step|page):([\s\S]*)$/.exec(p.raw.trim());
      if (!m) {
        out += `{{${p.raw}}}`;
        continue;
      }
      let value: unknown;
      if (m[1] === 'page') value = await pageData(m[2].trim(), ctx);
      else value = m[1] === 'step' ? await runInline(m[2].trim(), ctx) : await runKeyed(m[2].trim(), ctx);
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

/** Every text leaf in a value, wherever it is nested (a value that is not text becomes text). */
function leaves(v: unknown, out: string[] = []): string[] {
  if (v === null || v === undefined) return out;
  if (Array.isArray(v)) for (const x of v) leaves(x, out);
  else if (typeof v === 'object') for (const x of Object.values(v)) leaves(x, out);
  else out.push(String(v));
  return out;
}

/** Every value of a property, wherever it is nested. */
function propertyValues(v: unknown, name: string, out: unknown[] = []): unknown[] {
  if (Array.isArray(v)) for (const x of v) propertyValues(x, name, out);
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (k === name) out.push(x);
      else propertyValues(x, name, out);
    }
  }
  return out;
}

/** Frozen copies of elements: what they showed and their attributes at that moment. */
async function frozenCopies(loc: Locator): Promise<Record<string, unknown>[]> {
  return loc.evaluateAll((els) =>
    els.map((e) => {
      const el = e as HTMLElement & { value?: string; checked?: boolean };
      const attributes: Record<string, string> = {};
      for (const at of Array.from(el.attributes)) attributes[at.name] = at.value;
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.innerText ?? el.textContent ?? '').trim(),
        ...(el.value !== undefined && typeof el.value === 'string' ? { value: el.value } : {}),
        ...(typeof el.checked === 'boolean' && /^(checkbox|radio)$/.test(el.getAttribute('type') ?? '')
          ? { checked: el.checked }
          : {}),
        attributes,
      };
    }),
  );
}

/**
 * get: collect matches, properties or query results from text, data or elements (Dan,
 * 2026-12-02, locked). Results come back as one flat list; each item's list is saved under its
 * own name (the match's name, the property's name) unless the step names a key.
 */
async function runGet(a: StepAction, ctx: RunCtx, save = true): Promise<unknown[]> {
  const g = a.get!;
  let source: unknown;
  if (g.from?.target) {
    source = await frozenCopies(await find(g.from.target, ctx));
    if (!g.items.length) {
      const name = a.saveAs;
      if (name === undefined)
        throw new PbError('E_INPUT', 'say where to save the elements: get ... as "name"', {
          possibleCause: `this may be because the phrase gives no name to save them as (${writeAction(a)} as "rows")`,
        });
      saveIt(ctx, { ...a, saveAs: name }, source);
      return source as unknown[];
    }
  } else if (g.from?.value !== undefined) {
    source = resolve(g.from.value.replace(/\[\[([\s\S]*?)\]\]/g, '$1'));
  } else {
    source = currentIt();
    if (source === undefined)
      throw new PbError('E_INPUT', 'say where to get it from: get ... from "{{value}}"', {
        possibleCause: 'this may be because the phrase before returned nothing, so there is no "it" to read',
      });
  }
  const all: unknown[] = [];
  const named: [string, unknown[]][] = [];
  for (const item of g.items) {
    let found: unknown[];
    let name: string | undefined;
    if ('match' in item) {
      name = item.match;
      const pattern = item.pattern ?? resolve(`{{data:patterns.${nameForQuery(item.match)}}}`);
      if (typeof pattern !== 'string' || !pattern)
        throw new PbError('E_NOT_FOUND', `no pattern named "${item.match}" in the pattern library`, {
          possibleCause: `this may be because data/patterns has no ${item.match} (a pattern written in place, "${item.match}" matching "...", needs none)`,
        });
      const re = new RegExp(pattern, 'g');
      // One capturing group gives that group; otherwise the whole match.
      found = leaves(source).flatMap((t) => [...t.matchAll(re)].map((m) => (m.length === 2 ? m[1] : m[0])));
    } else if ('property' in item) {
      name = item.property;
      found = propertyValues(source, item.property);
    } else {
      const r = runQuery(item.query, source as Record<string, unknown>);
      found = r === undefined ? [] : Array.isArray(r) ? r : [r];
    }
    all.push(...found);
    // A named item is saved under its name. A query with no name is the phrase's result, so
    // `get …, then save it as "name"` can keep it (the following save holds the key).
    if (a.saveAs === undefined && name !== undefined) named.push([name, found]);
  }
  if (!save) return all;
  if (a.saveAs !== undefined) saveIt(ctx, a, all);
  else for (const [name, found] of named) saveIt(ctx, { ...a, saveAs: name }, found);
  return all;
}

async function runInline(sentence: string, ctx: RunCtx): Promise<unknown> {
  const plan = parseSentence(sentence);
  return step(sentence, () => runActions(plan.actions, ctx), { box: true });
}

async function runKeyed(ref: string, ctx: RunCtx): Promise<unknown> {
  const [head, ...rest] = ref.split('.');
  const pick = (v: unknown) =>
    rest.length ? resolve(`{{__k.${rest.join('.')}}}`, { values: { __k: v } }) : v;
  if (!flowNamed(head)) await loadFlows();
  const c = flowNamed(head);
  if (c) return pick(await c());
  const sentence = namedSentences.get(head);
  if (sentence) return pick(await pb(sentence, { page: ctx.page, name: head }));
  const fin = finishedStep(head);
  if (fin) return pick('$RETURN' in fin && !rest.length ? fin.$RETURN : fin);
  const call = callEntry(head);
  if (call) return pick(await call());
  const v = resolve(`{{key:${ref}}}`);
  if (v === null)
    throw new PbError('E_NOT_FOUND', `nothing has the key "${head}"`, {
      possibleCause:
        'this may be because no named step (pb(..., { name })), flow, call in calls/ or file with that key: line exists, or it has another name; the key is ' +
        head,
    });
  return v;
}

/** A service call by key (calls/ in the data tree, or a .call file), run when used. */
function callEntry(key: string): (() => Promise<unknown>) | undefined {
  const def = resolve(`{{data:calls.${key}}}`) ?? (catalogEntry(key, 'call') ? `call:${key}` : null);
  if (def === null || def === undefined) return undefined;
  return async () => {
    const { call } = await import('../calls/index.ts');
    return call(key, {}, { unresolved: currentSettings().unresolved });
  };
}

/** Whether a re-found element rests on a trusted attribute (an id, a test id, the profile's own). */
function restsOnTrusted(want: Signature, got: Signature): boolean {
  return (
    (!!want.id && want.id === got.id) ||
    (!!want.testid && want.testid === got.testid) ||
    (!!want.trusted && want.trusted === got.trusted)
  );
}

/**
 * In the page: whether an element a browser shows can be seen and read by a person:
 * its opacity down the tree at least the floor; when it has text of its own, some of that text drawn
 * at least the "too small to read" floor (after zoom and scaling) and standing out from the colour
 * behind it by at least the ink floor (a background picture counts as standing out).
 */
const readableBy = (el: Element, t: { opacity: number; text: number; ink: number }): boolean => {
  let o = 1;
  for (let x: Element | null = el; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
  if (o < t.opacity) return false;
  const holders = new Set<Element>();
  const w = el.ownerDocument.createTreeWalker(el, 4);
  for (let n = w.nextNode(); n; n = w.nextNode())
    if ((n as Text).data.trim() && (n as Text).parentElement) holders.add((n as Text).parentElement!);
  if (!holders.size) return true;
  const rgb = (c: string) => {
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : undefined;
  };
  const lum = (c: { r: number; g: number; b: number }) => {
    const f = (v: number) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  for (const h of holders) {
    const cs = getComputedStyle(h);
    const he = h as HTMLElement;
    const r = h.getBoundingClientRect();
    const scale = he.offsetHeight > 0 && r.height > 0 ? r.height / he.offsetHeight : 1;
    if (parseFloat(cs.fontSize) * scale < t.text) continue;
    const fg = rgb(cs.color);
    if (!fg || fg.a === 0) continue;
    let bg: { r: number; g: number; b: number; a: number } | undefined;
    let picture = false;
    for (let x: Element | null = h; x; x = x.parentElement) {
      const xs = getComputedStyle(x);
      if (xs.backgroundImage && xs.backgroundImage !== 'none') {
        picture = true;
        break;
      }
      const c = rgb(xs.backgroundColor);
      if (c && c.a > 0) {
        bg = c;
        break;
      }
    }
    if (picture) return true;
    const b = bg ?? { r: 255, g: 255, b: 255, a: 1 };
    const [hi, lo] = [lum(fg), lum(b)].sort((p, q) => q - p);
    if ((hi + 0.05) / (lo + 0.05) >= t.ink) return true;
  }
  return false;
};

/** Actions already handed to a variant's own way (so "usual" and nested steps do not loop). */
const ownWay = new WeakSet<StepAction>();

/**
 * "Depending on": when the target's type has variants with their own way for this
 * verb, find which variant the element matched (the first, in order) and run that way: a step
 * sentence with "it" standing for the element, "run <key>" for a flow or step by key, or "usual"
 * for the default. The run log says which branch ran.
 */
let verbDepth = 0;
async function dependingOn(a: StepAction, ctx: RunCtx): Promise<{ done: boolean; value?: unknown }> {
  const t = a.target;
  if (!t || 'it' in t || listOf(t) || ownWay.has(a) || !ctx.page || isMany(t)) return { done: false };
  // Batch 11: a verb is looked up by name like everything else: the matched variant's, then
  // the type's, then the profile's verbs section (a click done the profile's way for every element).
  // A verb's own sentence does not look its verbs up again.
  if (verbDepth > 0) return { done: false };
  const cat = t.category ? getCategory(t.category) : undefined;
  // A verb switched off in the profiles ("off") is done the usual way again.
  const profileWay = profileSections().verbs[a.verb];
  const general = profileWay === 'off' ? undefined : profileWay;
  const typeWay = cat?.verbs?.[a.verb];
  const variants = (cat?.variants ?? []).map((v, i) => ({ v, i }));
  // A tag the type (or one of its variants) carries may do the verb its own way.
  const tagged = (variant?: string) => (t.category ? tagWay(a.verb, t.category, variant) : undefined);
  if (
    !variants.some(({ v }) => v.verbs?.[a.verb]) &&
    !typeWay &&
    !general &&
    !tagged(t.variant) &&
    !variants.some(({ v, i }) => tagged(variantName(v, i)))
  )
    return { done: false };
  const loc = await find(t, ctx);
  const root = ctx.root ?? ctx.page;
  let hit: { v: Variant; i: number } | undefined;
  if (variants.some(({ v }) => v.verbs?.[a.verb]))
    for (const x of variants) {
      if (x.v.when || x.v.unless) {
        const holds = (q: string) =>
          compileQuery(root as Page, q, (r, dd) => candidates(r, dd, ctx.mode))
            .count()
            .then((n) => n > 0);
        if (x.v.when && !(await holds(x.v.when))) continue;
        if (x.v.unless && (await holds(x.v.unless))) continue;
      }
      const q = variantFind(x.v);
      if (!q) continue;
      const n = await loc
        .first()
        .and(compileQuery(root as Page, q, (r, dd) => candidates(r, dd, ctx.mode)))
        .count()
        .catch(() => 0);
      if (n > 0) {
        hit = x;
        break;
      }
    }
  const name = hit ? variantName(hit.v, hit.i) : '(none)';
  const usual = (w?: string) => !w || /^(usual|do the usual)$/i.test(w.trim());
  // A variant's "usual" hands back to the click in force: the type's, else the profile's, else the
  // built-in one.
  const own = hit?.v.verbs?.[a.verb]?.trim();
  // The variant's way, the type's, a tag's (the type's tags in order, a variant's added ones after),
  // then the profile's.
  const byTag = tagged(hit ? variantName(hit.v, hit.i) : t.variant);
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
        msg: `depending on: ${t.category} matched ${name}; ${a.verb} does the usual`,
      });
    return { done: false };
  }
  recordEvent({
    type: 'log',
    level: 'info',
    msg: `depending on: ${t.category ?? 'the element'}${hit ? ` matched ${name}` : ''}; ${a.verb} runs "${way}" (from ${from})`,
  });
  ctx.prev = loc.first();
  ownWay.add(a);
  verbDepth++;
  try {
    // A way is one line or several, run in order as one step; each line a sentence, or `run <key>`.
    const lines = way
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const only = lines.length === 1 ? /^run\s+(\S+)$/i.exec(lines[0]) : null;
    if (only) return { done: true, value: await runKeyed(only[1], ctx) };
    // The value the step typed or chose is {{value}} in each sentence.
    const v = a.value !== undefined ? String(resolve(a.value)) : '';
    const sentences = lines.map((l) => l.replace(/\{\{\s*value\s*\}\}/g, v));
    const title =
      sentences.length === 1 ? sentences[0] : `${sentences[0]} (and ${sentences.length - 1} more lines)`;
    const value = await step(
      title,
      async () => {
        let last: unknown;
        for (const sentence of sentences) {
          // `it` is the element on every line of the way.
          ctx.prev = loc.first();
          const run = /^run\s+(\S+)$/i.exec(sentence);
          last = run ? await runKeyed(run[1], ctx) : await runActions(parseSentence(sentence).actions, ctx);
        }
        return last;
      },
      { box: true },
    );
    // A way gives back what the verb promises, whatever its last line gave: a verb acting on the
    // element gives the element (`it` after it is the element), as the built-in one does.
    if (VERB_RESULT[a.verb]?.shape === 'the element') {
      ctx.prev = loc.first();
      return { done: true, value: undefined };
    }
    return { done: true, value };
  } finally {
    verbDepth--;
  }
}

/**
 * Close an element: the close action looks for a Close Button inside it
 * (the type's own `close` verb, or the profile's, has already had its turn in dependingOn). The
 * definition it uses is the Close Button type in force, so a profile changes both at once.
 */
async function closeElement(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const el = (await find(a.target!, ctx)).first();
  const btn = el.locator(`pb=${JSON.stringify({ op: 'operand', o: { k: 'words', q: closeQuery(ctx) } })}`);
  const n = await btn.count();
  if (!n)
    throw new PbError('E_NOT_FOUND', `${writeAction(a)}: no Close Button in it`, {
      possibleCause:
        'this may be because it closes another way (give its type a close verb in its definition, or click the button meant)',
    });
  recordEvent({ type: 'log', level: 'info', msg: `${writeAction(a)}: clicks the Close Button in it` });
  await btn.first().click({ timeout: ctx.timeout });
  return undefined;
}

/** The state each outcome verb ends in. */
const OUTCOME_STATE: Record<string, string> = {
  open: 'visible',
  // close ends hidden, or gone from the page altogether.
  close: 'not visible',
  expand: 'expanded',
  collapse: 'collapsed',
  minimize: 'minimized',
  maximize: 'maximized',
};

/** Is any part of the element inside the viewport now? */
async function inViewport(l: Locator): Promise<boolean> {
  return l
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
    })
    .catch(() => false);
}

/** Checks that are about whether the thing is there or showing: a missing thing is an answer. */
const PRESENCE_CHECKS = new Set(['exists', 'visible', 'displayed', 'hidden', 'invisible', 'none', 'count']);

/** Wait for the checked element; when it never comes, fail saying nothing is called that. */
async function presentOrSay(loc: Locator, a: StepAction, ctx: RunCtx, timeout?: number): Promise<void> {
  const end = Date.now() + (timeout ?? currentSettings().waitTime ?? 5000);
  while ((await loc.count().catch(() => 0)) === 0) {
    if (Date.now() >= end) {
      // "it" is the element the step before acted on: never found again by position or likeness.
      if (a.target && 'it' in a.target)
        throw new PbError('E_STALE_REF', `${writeAction(a)}: it was removed`, {
          possibleCause:
            'this may be because the page removed or redrew it, and neither its ids nor the texts of its row point to an element now; a step that names it again finds it fresh',
        });
      const t = a.target && !('it' in a.target) ? (a.target as Description) : undefined;
      let hiddenName = false;
      if (t && ctx.mode === 'human') {
        const full = await find(t, ctx, 'full');
        if ((await full.count().catch(() => 0)) > 0) {
          // Its name is words a person would see once it shows (hover-only content, a closed
          // panel): the older diagnosis says how to reach it, so the step goes on to it.
          const shownName =
            t.text !== undefined &&
            (await full
              .first()
              .evaluate(
                (el, w) => ((el as HTMLElement).innerText || el.textContent || '').toLowerCase().includes(w),
                t.text.toLowerCase(),
              )
              .catch(() => false));
          if (shownName) return;
          hiddenName = true;
        }
      }
      throw new PbError(
        'E_NOT_FOUND',
        `${writeAction(a)}: no ${t?.category ?? 'element'}${t?.text !== undefined ? ` is called "${t.text}"` : ' was found'}${
          hiddenName ? ' that a person can see (the name is only under the hood)' : ''
        }`,
        {
          possibleCause: hiddenName
            ? 'this may be because the name is only an aria-label or another hidden name; in human mode only what a person can see names a thing (step out of human mode for this phrase, or name it by what shows)'
            : 'this may be because nothing on the page matches the description yet',
        },
      );
    }
    await sleep(100);
  }
}

/**
 * An outcome verb on an element: open, close, expand, collapse,
 * minimize, maximize. The type's own way (its verbs) has had its turn in dependingOn; the built-in
 * way works on the page's own signs: a disclosure (`details`, `aria-expanded`) is clicked open or
 * shut, a `dialog` shown or closed, a window's Minimize or Maximize button clicked, a Close Button
 * inside clicked. Then the step waits for the verb's state, and fails clearly when it never comes.
 */
async function outcomeVerb(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const verb = a.verb;
  // What is opened may not be shown yet (a closed dialog). In human mode what is not shown is not
  // there, so it is opened by what a person uses (its type's open verb);
  // outside human mode it is looked for among the hidden too.
  let el = (
    await find(a.target!, { ...ctx, timeout: Math.min(ctx.timeout ?? 1500, 1500) }).catch(() => undefined)
  )?.first();
  if ((!el || !(await el.count())) && (verb === 'open' || verb === 'expand' || verb === 'maximize')) {
    if (ctx.mode === 'human')
      throw new PbError(
        'E_NOT_FOUND',
        `${writeAction(a)}: it is not shown, so in human mode it is not there`,
        {
          possibleCause:
            'this may be because it is opened by something a person clicks (click that), or its type needs an open verb in its definition',
        },
      );
    el = (await find(a.target!, { ...ctx, mode: 'full' })).first();
  }
  if (!el) el = (await find(a.target!, ctx)).first();
  const signs = await el
    .evaluate((x) => ({
      tag: x.tagName,
      open: x.hasAttribute('open'),
      expanded: x.getAttribute('aria-expanded'),
      controls: x.getAttribute('aria-controls'),
    }))
    .catch(() => undefined);
  const said = writeAction(a);
  const clickToggle = async () => {
    if (signs?.tag === 'DETAILS')
      await el.locator(':scope > summary').first().click({ timeout: ctx.timeout });
    else await el.click({ timeout: ctx.timeout });
  };
  const opened = signs?.tag === 'DETAILS' ? signs.open : signs?.expanded === 'true';
  const disclosure = signs?.tag === 'DETAILS' || signs?.expanded === 'true' || signs?.expanded === 'false';
  let state = OUTCOME_STATE[verb];
  if ((verb === 'expand' || verb === 'open') && disclosure) {
    if (!opened) await clickToggle();
    state = 'expanded';
  } else if ((verb === 'collapse' || verb === 'close') && disclosure) {
    if (opened) await clickToggle();
    state = 'collapsed';
  } else if (verb === 'open' && signs?.tag === 'DIALOG') {
    await el.evaluate((d) => (d as HTMLDialogElement).show());
  } else if (verb === 'close' && signs?.tag === 'DIALOG' && !(await hasCloseButton(el, ctx))) {
    await el.evaluate((d) => (d as HTMLDialogElement).close());
  } else if (verb === 'close') {
    await closeElement(a, ctx);
  } else if (verb === 'minimize' || verb === 'maximize') {
    const word = verb === 'minimize' ? /^(minimi[sz]e|minimum)$/i : /^(maximi[sz]e|maximum|full ?screen)$/i;
    const btn = el.getByRole('button', { name: word });
    if (!(await btn.count()))
      throw new PbError(
        'E_NOT_FOUND',
        `${said}: no ${verb === 'minimize' ? 'Minimize' : 'Maximize'} button in it`,
        {
          possibleCause: `this may be because it ${verb}s another way (give its type a ${verb} verb in its definition)`,
        },
      );
    await btn.first().click({ timeout: ctx.timeout });
  } else {
    throw new PbError('E_INPUT', `${said}: it does not say how it is ${OUTCOME_STATE[verb]}`, {
      possibleCause: `this may be because it is neither a disclosure (details, aria-expanded) nor a dialog; give its type a ${verb} verb in its definition`,
    });
  }
  // The outcome: the verb's state, waited for (a hidden thing may be gone from the page altogether).
  const plan = parseSentence(`ensure it is ${state}`);
  const ok = await testPlan(
    plan.actions,
    { ...ctx, prev: el },
    ctx.timeout ?? currentSettings().waitTime ?? 5000,
  );
  if (!ok)
    throw new PbError('E_ASSERT', `${said}: it did not become ${state}`, {
      possibleCause: `this may be because the page did not respond to the ${verb}, or its type ${verb}s another way (give the type a ${verb} verb)`,
    });
  recordEvent({ type: 'log', level: 'info', msg: `${said}: it is ${state}` });
  return undefined;
}

async function hasCloseButton(el: Locator, ctx: RunCtx): Promise<boolean> {
  try {
    return (
      (await el
        .locator(`pb=${JSON.stringify({ op: 'operand', o: { k: 'words', q: closeQuery(ctx) } })}`)
        .count()) > 0
    );
  } catch {
    return false;
  }
}

/** The words-first query of the Close Button type in force, with no words: found by its look. */
function closeQuery(ctx: RunCtx) {
  const cat = getCategory('Close Button');
  if (!cat) throw new PbError('E_NOT_FOUND', 'the Close Button type is removed in this project');
  return wordsQueryFor(
    { category: 'Close Button', states: [], context: [], exact: true } as Description,
    cat,
    {
      human: ctx.mode === 'human',
      clean: nameLists(),
      pictures: false,
    },
  );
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
    const got = await findNamedLocator(named, (ctx.root as Locator | undefined) ?? ctx.page, async (desc) =>
      find(readTarget(desc), ctx).catch(() => undefined),
    );
    if (got.warning) recordEvent({ type: 'log', level: 'warn', msg: got.warning });
    if (!got.found) throw new PbError('E_NOT_FOUND', `${writeAction(a)}: the named element was not found`);
    return runAction({ ...a, target: { it: true } }, { ...ctx, prev: got.found });
  }
  // A value read by the evaluator: what a save, a log, a get or a return reads.
  if (a.lex?.query && !a.lex.check && VALUE_VERBS.has(a.verb)) {
    const v = await runLexOperand(a.lex.query, ctx);
    if (a.verb === 'save') {
      setIt(v);
      return runAction({ ...a, lex: undefined, fromIt: true }, ctx);
    }
    if (a.verb === 'log') {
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
      if (a.verb !== 'assert')
        throw new PbError('E_INPUT', `"none of (...)" goes with a check, not with ${a.verb}`, {
          possibleCause:
            'this may be because "none of" is for checks (ensure none of (the "A" Link, the "B" Button) are visible); an action needs something to act on',
        });
      const passed: string[] = [];
      for (const t of list.items)
        if (await testPlan([{ ...a, target: t, check: 'ensure' }], ctx, 300)) passed.push(writeTarget(t));
      if (passed.length) {
        const err = new PbError('E_ASSERT', `${writeAction(a)}: it holds for ${passed.join(', ')}`);
        if (softCheck(a.check)) softFail(err);
        else throw err;
      }
      return;
    }
    // Any (or): every item is watched at once; the first one ready is used.
    const n = list.items.length;
    const fail = () =>
      new PbError(
        a.verb === 'assert' ? 'E_ASSERT' : 'E_NOT_FOUND',
        `none of the ${n} items passed: ${writeAction(a)}`,
      );
    if (a.verb === 'assert') {
      try {
        await Promise.any(list.items.map((t) => runCheck({ ...a, target: t, check: 'ensure' }, ctx)));
      } catch {
        throw fail();
      }
      return;
    }
    const locs = await Promise.all(list.items.map((t) => find(t, ctx)));
    const state = a.verb === 'wait' && a.gone ? 'hidden' : 'visible';
    const wait = a.verb === 'wait' ? (a.timeout ?? ctx.timeout) : ctx.timeout;
    let first: number;
    try {
      first = await Promise.any(
        locs.map((l, i) =>
          l
            .first()
            .waitFor({ state, timeout: wait })
            .then(() => i),
        ),
      );
    } catch (e) {
      if (a.verb === 'wait' && a.orTime) {
        setIt(false);
        return false;
      }
      throw Object.assign(fail(), { cause: e });
    }
    if (a.verb === 'wait') {
      ctx.prev = locs[first];
      return a.orTime ? true : undefined;
    }
    return runAction(one(list.items[first]), ctx);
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
  if (a.verb === 'context' && a.app) {
    ctx.app = await findApp(ctx.ti, a.app, appOpts(ctx));
    ctx.appState = newAppState();
    return;
  }
  // `under the hood, …`: one phrase steps out of human mode and may use
  // the unrestricted query (an aria-label, a test id); it runs, and the log notes it.
  if (a.verb === 'context' && a.hood) {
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
  if (!ctx.page && (a.verb === 'navigate' || a.verb === 'login')) {
    await openBrowser(ctx.ti, { step: data.scope.name, by: currentActor(ctx.ti, ctx.caller) });
    focusCtx(ctx);
  }
  if (
    !ctx.page &&
    !['open', 'log', 'save', 'run', 'custom', 'switch', 'call', 'return', 'end', 'forget', 'track'].includes(
      a.verb,
    ) &&
    // A plain wait for some time needs no page.
    !(a.verb === 'wait' && a.ms !== undefined && !a.target && !a.loading) &&
    !(a.verb === 'get' && !a.get?.from?.target) &&
    // Waiting on a step's status needs no page.
    !(a.verb === 'wait' && a.stepState) &&
    // A value check compares two values; it needs no page.
    !(a.verb === 'assert' && a.expect === 'compare') &&
    // Closing a desktop app needs no browser either.
    !(a.verb === 'close' && a.kind === 'app')
  )
    throw new PbError('E_STATE', 'there is no browser to act in', {
      possibleCause:
        "this may be because no browser was opened before this step: no 'open a new Browser', no navigate step, and no page fixture ({ page }) in the test",
    });
  // One definition block per type, its verbs branching by the variant that matched ("depending
  // on", item 10, G116): the variant's own way for this verb, or the usual.
  {
    const own = await dependingOn(a, ctx);
    if (own.done) return own.value;
  }
  const { mode } = ctx;
  const page = ctx.page;
  const timeout = ctx.timeout;
  const human = mode === 'human';
  switch (a.verb) {
    case 'custom': {
      const fn = handlers.get(a.custom!)!;
      const { parseDescription } = await import('../describe/index.ts');
      return fn(
        { page, mode, locate: (d) => locate(page, parseDescription(d), mode) },
        ...(a.args ?? []).map((x) => text(x)),
      );
    }
    case 'navigate': {
      if (!a.place) {
        await page.goto(textOut(a.value, 'navigated to'));
        return;
      }
      const p = placeOf(a.place, text(a.value), ctx);
      await page.goto(p.url);
      if (a.place === 'app') await noteAppVersion(text(a.value), { ...p.def, url: p.url }, page, ctx.ti);
      return;
    }
    case 'login': {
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
    case 'call': {
      // A service call by name (calls/ in the data tree), or a call definition given inline.
      const { call } = await import('../calls/index.ts');
      const raw = (a.value ?? '').replace(/\[\[([\s\S]*?)\]\]/g, '$1');
      const v = resolve(raw);
      let params = a.input !== undefined ? (resolve(a.input) as Record<string, unknown>) : {};
      if (a.passParent) params = { ...parentMap(ctx.caller), ...(params ?? {}) };
      return call((v && typeof v === 'object' ? v : String(v)) as Parameters<typeof call>[0], params ?? {}, {
        unresolved: currentSettings().unresolved,
      });
    }
    case 'log': {
      // A log step only logs; at the error level it also fails the step with its message.
      const msg = text(a.value);
      const level = a.level ?? 'info';
      recordEvent({ type: 'log', level, msg });
      if (level === 'error') throw new PbError('E_ASSERT', msg);
      return;
    }
    case 'back':
      await page.goBack();
      return;
    case 'forward':
      await page.goForward();
      return;
    case 'reload':
      await page.reload();
      return;
    case 'open':
      if (a.kind === 'element') return outcomeVerb(a, ctx);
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
    case 'clip': {
      const { checkClip } = await import('./clips.ts');
      return checkClip(text(a.value ?? ''), a.closeness !== undefined ? { closeness: a.closeness } : {});
    }
    case 'frozen':
      return checkPage(text(a.value ?? ''), a.closeness !== undefined ? { closeness: a.closeness } : {});
    case 'browser': {
      // The browser's properties and storage.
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
    case 'run': {
      // Run and come back (data-model decision 18): a flow by name, or a named sentence. A flow
      // gets an explicit map of named values; nothing else.
      const key = text(a.value);
      if (a.atEnd) {
        // Resolved now (the values as they are), run when the test ends.
        const input = a.input !== undefined ? resolve(a.input) : undefined;
        const page = ctx.page;
        afterTest(key, async () => {
          if (a.runs === 'test') {
            const t = isPathRef(key) ? await pathTarget(key) : testNamed(key);
            if (t.kind !== 'test') throw notA('test', key, t.kind);
            return (await runTestByPath(t.file, t.title, (input as Record<string, unknown>) ?? {})).saved;
          }
          if (!flowNamed(key)) await loadFlows();
          const f = flowNamed(key);
          if (f) return f(input as Record<string, unknown> | undefined);
          if (a.runs === 'flow') throw noFlow(key);
          const sentence = namedSentences.get(key);
          if (sentence) return pb(sentence, { page });
          throw new PbError('E_NOT_FOUND', `nothing to run called "${key}"`);
        });
        return;
      }
      let input = a.input !== undefined ? resolve(a.input) : undefined;
      const inputHoles = takeHoles();
      if (input !== undefined && (input === null || typeof input !== 'object' || Array.isArray(input)))
        throw new PbError('E_INPUT', `run "${key}" with ... needs a map of named values`, {
          possibleCause: `this may be because what follows "with" is not a map of named values (run "${key}" with {{({"name": "Ada"})}}, or a saved map: {{buyer}})`,
        });
      // "passing the parent's map": the values of the step this sentence is nested in, under the
      // call's own map.
      if (a.passParent) input = { ...parentMap(ctx.caller), ...((input as Record<string, unknown>) ?? {}) };
      const set = a.set !== undefined ? text(a.set) : undefined;
      // The run block's toggles: bring my settings (on by default), run as if nested.
      const how = {
        ...(a.callSettings === 'without'
          ? { bringSettings: false }
          : a.callSettings === 'nested'
            ? { asIfNested: true }
            : {}),
        ...(inputHoles.length ? { holes: inputHoles } : {}),
      };
      // run test "…": the kind is said, so only a test will do. A path says
      // which file; a written name is the one test of the project with that title.
      if (a.runs === 'test') {
        if (set !== undefined)
          throw new PbError(
            'E_INPUT',
            `run test "${key}" with "${set}": a set of defaults belongs to a flow`,
            {
              possibleCause: `this may be because plain text after "with" names a flow's set of defaults; a test takes a map of named values (run test "${key}" with {{buyer}})`,
            },
          );
        const t = isPathRef(key) ? await pathTarget(key) : testNamed(key);
        if (t.kind !== 'test') throw notA('test', key, t.kind);
        const go = async () =>
          (await runTestByPath(t.file, t.title, (input as Record<string, unknown>) ?? {})).saved;
        if (a.background) {
          inBackground(key, go);
          return undefined;
        }
        return go();
      }
      // A plain name is a flow's name, wherever it is defined; a path reaches any flow or test.
      if (isPathRef(key)) {
        const t = await pathTarget(key);
        // run flow "…": the kind is said, so a test at that path is refused.
        if (a.runs === 'flow' && t.kind === 'test') throw notA('flow', key, t.kind);
        if (t.kind === 'call') {
          const { call } = await import('../calls/index.ts');
          const go = () =>
            call(t.def as Parameters<typeof call>[0], (input as Record<string, unknown>) ?? {}, {
              unresolved: currentSettings().unresolved,
            });
          if (a.background) {
            inBackground(key, go);
            return undefined;
          }
          return go();
        }
        if (t.kind === 'test') {
          const go = async () => {
            const r = await runTestByPath(t.file, t.title, (input as Record<string, unknown>) ?? {});
            return r.saved;
          };
          if (a.background) {
            inBackground(key, go);
            return undefined;
          }
          return go();
        }
        const f = t.flow;
        if (a.background) {
          inBackground(key, () => f(input as Record<string, unknown> | undefined, set, how));
          return undefined;
        }
        return f(input as Record<string, unknown> | undefined, set, how);
      }
      if (!flowNamed(key)) await loadFlows();
      const c = flowNamed(key);
      if (c && a.background) {
        // Start it and move straight on; its record is live ({{Name.$status}}).
        inBackground(key, () => c(input as Record<string, unknown> | undefined, set, how));
        return undefined;
      }
      if (c) return c(input as Record<string, unknown> | undefined, set, how);
      if (a.runs === 'flow') throw noFlow(key);
      if (set !== undefined)
        throw new PbError('E_NOT_FOUND', `no flow called "${key}" (a set of defaults belongs to a flow)`, {
          candidates: flowNames().slice(0, 20),
        });
      const sentence = namedSentences.get(key);
      if (sentence && a.background) {
        inBackground(key, () => pb(sentence, { page: ctx.page }));
        return undefined;
      }
      if (sentence) return pb(sentence, { page: ctx.page });
      throw new PbError('E_NOT_FOUND', `nothing to run called "${key}"`, {
        possibleCause:
          'this may be because no flow (flow("Name", ...)) or named step (pb(..., { name })) has this name, or it is not loaded yet',
        candidates: [...flowNames(), ...namedSentences.keys()].slice(0, 20),
      });
    }
    case 'context': {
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
        const loc = (await targetOf(a.target!, ctx)).first();
        ctx.root = isFrame(t) ? loc.contentFrame() : loc;
        ctx.prev = undefined;
        return;
      }
      await applyContexts({ by: 'and', items: [a] }, ctx);
      return;
    }
    case 'dialog': {
      // On its own (no phrase before it in the sentence to open it): the answer for a dialog that
      // opens within the step's wait. A dialog the step before opened was
      // already answered the moment it opened (a test answers dialogs at once): say so.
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
    case 'switch':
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
    case 'expand':
    case 'collapse':
    case 'minimize':
    case 'maximize':
      return outcomeVerb(a, ctx);
    case 'close': {
      if (a.kind === 'element') return outcomeVerb(a, ctx);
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
    case 'wait':
      if (a.stepState) return waitForState(text(a.value), a.stepState, a.timeout ?? timeout ?? 30_000);
      if (a.ms !== undefined)
        return page ? page.waitForTimeout(a.ms) : new Promise((r) => setTimeout(r, a.ms));
      if (a.loading) {
        // The Loading category (editable in the project), looked for wherever it is set to look.
        try {
          await waitAnywhere(
            { category: 'Loading', exact: false, every: true, states: [], context: [] } as Description,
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
      if (!('it' in a.target!) && looksAnywhere(a.target as Description) && !listOf(a.target)) {
        try {
          const l = await waitAnywhere(
            a.target as Description,
            ctx,
            !!a.gone,
            a.timeout ?? timeout ?? 30_000,
          );
          if (l) ctx.prev = l;
        } catch (e) {
          if (a.orTime) return false;
          throw e;
        }
        return a.orTime ? true : undefined;
      }
      {
        const loc = await find(a.target!, ctx);
        try {
          await loc.first().waitFor({ state: a.gone ? 'hidden' : 'visible', timeout: a.timeout ?? timeout });
        } catch (e) {
          // "or 20 seconds": the time running out is an answer, not a failure.
          if (a.orTime) return false;
          throw e;
        }
        ctx.prev = loc;
        if (a.orTime) return true;
      }
      return;
    case 'scroll':
      if (!a.target) {
        const by = (a.direction === 'up' || a.direction === 'left' ? -1 : 1) * (a.amount ?? 600);
        if (a.direction === 'left' || a.direction === 'right') await page.mouse.wheel(by, 0);
        else await page.mouse.wheel(0, by);
        return;
      }
      break;
    case 'press':
      if (!a.target) {
        const keys = keysToPress(a, text);
        for (let k = 0; keys !== undefined && k < (a.times ?? 1); k++) await runKeys(page, keys);
        return;
      }
      break;
    case 'type': {
      // enter "x" with no target: into the target the context gives (in the
      // "Notes" Text Area, enter "hello"), else into the Active Element, what has focus now.
      const root = ctx.root as Locator | undefined;
      if (root && root !== (page as unknown) && typeof (root as Locator).count === 'function') {
        const editable = await root
          .first()
          .evaluate((el) =>
            el.matches(
              'input, textarea, select, [contenteditable=""], [contenteditable=true], [role=textbox]',
            ),
          )
          .catch(() => false);
        if (editable) {
          await root.first().click({ timeout: ctx.timeout });
          await page.keyboard.press('End').catch(() => {});
        }
      }
      if (human) await page.keyboard.type(textOut(a.value, 'typed'));
      else await page.keyboard.insertText(textOut(a.value, 'typed'));
      return;
    }
    case 'assert':
      if (softCheck(a.check)) {
        // A verify fails softly: recorded, and the steps go on (its diagnosis uses the copy).
        try {
          return await runCheck(a, ctx);
        } catch (err) {
          const code = (err as PbError).code;
          if (
            (err as { matcherResult?: unknown }).matcherResult ||
            code === 'E_ASSERT' ||
            code === 'E_TIMEOUT'
          ) {
            softFail(err as Error);
            return false;
          }
          throw err;
        }
      }
      return runCheck(a, ctx);
    case 'mouse':
      return runMouse(a, ctx);
    case 'network':
      return runNetwork(a, ctx);
    case 'end': {
      const why = a.value !== undefined ? text(a.value) : '';
      const value = a.returns !== undefined ? resolve(a.returns) : undefined;
      const blocks = enclosingBlocks();
      // "end this flow" outside any flow ends the test, the same as "end the test".
      const target = a.endTarget === 'flow' && !blocks.inFlow ? 'test' : (a.endTarget ?? 'test');
      if (target !== 'test') {
        if (target !== 'flow' && !blocks.names.includes(target))
          throw new PbError('E_NOT_FOUND', `this step is not inside a block named "${target}"`, {
            candidates: blocks.names,
            possibleCause: blocks.names.length
              ? `the name may differ from the blocks around it: ${blocks.names.map((n) => `"${n}"`).join(', ')}`
              : 'this may be because no block around this step has a name (only "this flow" and "the test" can be ended here)',
          });
        throw new EndSignal(target, a.outcome ?? 'pass', value, why, !!a.force);
      }
      if (a.noCleanup) skipCleanups();
      if (a.outcome === 'fail') throw new PbError('E_ASSERT', why || 'the test failed on purpose');
      if (a.outcome === 'soft') softFail(new Error(why || 'the test ended as soft failed'));
      endTest(why);
      return value;
    }
    case 'forget':
      for (const n of a.values ?? []) data.forget(text(n));
      return;
    case 'track': {
      const v = a.fromIt ? currentIt() : resolve(a.value ?? '');
      track(text(a.trackKind ?? ''), String(v), a.trackRole, info()?.title);
      return;
    }
    case 'clock':
      return runClock(a, ctx);
    case 'passkey':
      return runPasskey(a, ctx);
    case 'download':
      return (armed.get(a) ?? armWait(a, ctx)).then((f) => f());
    case 'screenshot': {
      // Always taken, whatever the hooks say: it was asked for.
      if (a.target) {
        const caption = a.value !== undefined ? text(a.value) : writeTarget(a.target);
        await attachPartScreenshot(
          page,
          `screenshot: ${caption}`,
          await targetOf(a.target, ctx),
          a.around ?? 0,
        );
        return caption;
      }
      const caption = a.value !== undefined ? text(a.value) : 'screenshot';
      await attachScreenshot(page, `screenshot: ${caption}`);
      return caption;
    }
    case 'get':
      return runGet(a, ctx);
    case 'save':
      if (a.fromIt) {
        // save as "x": the full result of the phrase just before.
        const v = currentIt();
        if (v === undefined)
          throw new PbError('E_INPUT', 'the phrase before returned nothing to save', {
            possibleCause:
              'this may be because the phrase before returned nothing to save (a value or an element can be saved: save "{{x}}" as "y", save the "Total" Text as "y")',
          });
        saveIt(ctx, a, v);
        return v;
      }
      if (!a.target) {
        const v = resolve(a.value ?? '');
        const holes = takeHoles();
        if (a.saveHow?.mode === 'set') {
          writeInto(ctx, a, v);
          return v;
        }
        saveIt(ctx, a, v);
        // Text saved with templates still unfilled keeps them, to fill when it is read later.
        if (a.saveAs && typeof v === 'string') data.scope.owner(a.saveAs)?.markHoles(a.saveAs, holes);
        return v;
      }
      if (a.expect === 'count') {
        const n = await (await find(a.target, ctx)).count();
        saveIt(ctx, a, n);
        return n;
      }
      break;
  }
  const loc = await targetOf(a.target!, ctx);
  // Acting on what is not there fails saying so (the aria-label Checkbox bug: never another box).
  if (
    a.target &&
    ('it' in a.target
      ? isPinned(loc)
      : !isMany(a.target as Description) && (a.target as Description).quantity === undefined) &&
    !isStandIn(loc) &&
    typeof loc.count === 'function'
  )
    await presentOrSay(loc, a, ctx, ctx.timeout);
  // Auto-scroll off: acting on something out of view fails.
  if (
    currentSettings().autoScroll === false &&
    (INPUT_VERBS.has(a.verb) || a.verb === 'hover') &&
    a.target &&
    !('it' in a.target) &&
    !isStandIn(loc) &&
    !(await inViewport(loc.first()))
  )
    throw new PbError('E_STATE', `${writeAction(a)}: it is out of view, and auto-scroll is off`, {
      possibleCause:
        'this may be because the page must be scrolled to it first (scroll to it), or auto-scroll is meant to be on',
    });
  ctx.prev = loc;
  ctx.acted = loc;
  // Full mode may act on what a person cannot see, never silently.
  if (ctx.mode === 'full' && INPUT_VERBS.has(a.verb) && !('it' in a.target!)) {
    let shown = true;
    try {
      shown = await loc.first().isVisible();
    } catch {
      shown = true;
    }
    if (!shown)
      recordEvent({
        type: 'log',
        level: 'warn',
        msg: `full mode: ${a.verb} on ${writeTarget(a.target!)}, which a person cannot see`,
      });
  }
  // Inert content is seen but takes no input: say so at once in human mode,
  // instead of a click waiting out its time-out.
  if (ctx.mode === 'human' && INPUT_VERBS.has(a.verb) && !('it' in a.target!)) {
    // Stand-ins (closed roots, canvas text) refuse evaluate, even to look it up: treat as not inert.
    let inert = false;
    let faded = 1;
    const readFade = () =>
      loc
        .first()
        .evaluate(
          (el) => {
            // How faded it is, as a person sees it: opacity and filter opacity, multiplied down.
            let o = 1;
            for (let e: Element | null = el; e; e = e.parentElement) {
              const cs = getComputedStyle(e);
              o *= Number(cs.opacity);
              for (const m of (cs.filter || '').matchAll(/opacity\(\s*([\d.]+)(%?)\s*\)/g))
                o *= Number(m[1]) / (m[2] ? 100 : 1);
            }
            return [!!el.closest('[inert]'), o] as [boolean, number];
          },
          undefined,
          { timeout: 1000 },
        )
        .catch(() => [false, 1] as [boolean, number]);
    try {
      [inert, faded] = await readFade();
      // A fade-in is waited for, within the step's time.
      const until = Date.now() + (timeout ?? 5000);
      while (!inert && faded < currentSettings().visibility.opacity && Date.now() < until) {
        await new Promise((r) => setTimeout(r, 100));
        [inert, faded] = await readFade();
      }
    } catch {
      inert = false;
    }
    // Transparent (an opacity 0.01 button was clicked): a person cannot see it.
    if (faded < currentSettings().visibility.opacity)
      throw new PbError(
        'E_STATE',
        `${writeTarget(a.target!)} is transparent (opacity ${Math.round(faded * 1000) / 1000}): a person cannot see it to ${a.verb} it`,
        {
          possibleCause:
            'this may be because it is still fading in, or it is hidden on purpose (full mode acts on hidden elements)',
        },
      );
    if (inert)
      throw new PbError(
        'E_STATE',
        `${writeTarget(a.target!)} is visible but not interactive (inert): a person cannot ${a.verb} it`,
        {
          possibleCause:
            'this may be because the page has not made it active yet; an open dialog often makes the rest inert until it closes',
        },
      );
  }
  // Inside a screen block, the element is checked against (or recorded for) the screen's picture.
  if (inScreen() && !('it' in a.target!)) await screenElement(writeTarget(a.target!), loc);
  const act = async (l: Locator): Promise<unknown> => {
    switch (a.verb) {
      case 'click':
        if (a.modifiers?.length || a.button)
          return l.click({
            timeout,
            ...(a.button ? { button: a.button } : {}),
            modifiers: a.modifiers as ('Shift' | 'Control' | 'Alt' | 'Meta')[],
          });
        if (!human && !(await l.isVisible())) return l.dispatchEvent('click');
        await l.click({ timeout });
        // Where the mouse ends up, for a mouse path that starts here.
        mouseAt.set(page, l);
        return;
      case 'dblclick':
        return l.dblclick({ timeout });
      case 'rightclick':
        return l.click({ button: 'right', timeout });
      case 'hover': {
        const path = pathOf(a);
        const at = path !== 'straight' && mouseAt.has(page) ? await centreOf(l, timeout) : undefined;
        if (path !== 'straight' && at && (await mousePoint(page))) {
          await moveAlong(page, at, path);
          // The way there may have closed it (a submenu left on the way): say so, as a person would see.
          const under = await l
            .evaluate(
              (el, p) => {
                const e = document.elementFromPoint(p.x, p.y);
                return !!e && (e === el || el.contains(e));
              },
              at,
              { timeout: 500 },
            )
            // Not found any more (it closed on the way) counts as gone.
            .catch(() => false);
          if (!under)
            throw new PbError(
              'E_STATE',
              `the mouse went ${path === 'horizontal' ? 'horizontally' : 'vertically'} first and ${writeTarget(a.target!)} was gone when it arrived`,
              {
                possibleCause: `this may be because the path went over something that closed what was open (${path === 'horizontal' ? 'vertically first' : 'horizontally first'} or straight goes another way)`,
              },
            );
          return;
        }
        await l.hover({ timeout });
        mouseAt.set(page, l);
        return;
      }
      case 'enter':
        if (human) {
          await l.click({ timeout });
          await l.press('End');
          return l.pressSequentially(textOut(a.value, 'typed'), { timeout });
        }
        return l.fill((await l.inputValue({ timeout })) + textOut(a.value, 'typed'), { timeout });
      case 'paste':
        // A person's paste: the whole text arrives at once where the caret is.
        await l.click({ timeout });
        await l.press('End');
        return l.page().keyboard.insertText(text(a.value));
      case 'overwrite':
        {
          // `set … to`: the thing ends holding exactly that value; each kind
          // of element reaches it its own way.
          const kind = await l
            .evaluate((el) => {
              const e = el as HTMLInputElement;
              if (e.tagName === 'SELECT') return 'select';
              if (e.tagName === 'INPUT' && (e.type === 'checkbox' || e.type === 'radio')) return 'check';
              const role = e.getAttribute('role');
              return role === 'checkbox' || role === 'switch' || role === 'radio' ? 'check' : 'text';
            })
            .catch(() => 'text');
          if (kind === 'select') return l.selectOption({ label: textOut(a.value, 'typed') }, { timeout });
          if (kind === 'check') {
            const on = !/^(false|no|off|0|unchecked)$/i.test(textOut(a.value, 'typed').trim());
            return l.setChecked(on, { timeout });
          }
        }
        if (human) {
          await l.click({ timeout });
          await l.press('ControlOrMeta+a');
          return l.pressSequentially(textOut(a.value, 'typed'), { timeout });
        }
        return l.fill(textOut(a.value, 'typed'), { timeout });
      case 'clear':
        if (human) {
          await l.click({ timeout });
          await l.press('ControlOrMeta+a');
          return l.press('Backspace');
        }
        return l.fill('', { timeout });
      case 'select': {
        const opts = (a.values ?? [a.value ?? '']).map((x) => textOut(x, 'selected'));
        const native = await l.evaluate((e) => e.tagName === 'SELECT').catch(() => false);
        if (native)
          return l.selectOption(
            opts.map((label) => ({ label })),
            { timeout },
          );
        // A custom dropdown: open it the way a person would, then pick each option by name.
        for (const o of opts) {
          await l.click({ timeout });
          const opt = l
            .page()
            .getByRole('option', { name: o, exact: true })
            .or(l.page().getByRole('menuitem', { name: o, exact: true }));
          await opt.first().click({ timeout });
        }
        return;
      }
      case 'check':
        return l.check({ timeout, force: !human });
      case 'uncheck':
        return l.uncheck({ timeout, force: !human });
      case 'press':
        // Focus the element, then the keys (holds included) go to it.
        await l.focus({ timeout });
        {
          const keys = keysToPress(a, text);
          for (let k = 0; keys !== undefined && k < (a.times ?? 1); k++) await runKeys(page, keys);
        }
        return;
      case 'scroll':
        if (human) {
          for (
            let k = 0;
            k < 30 &&
            !(await l.first().evaluate((e) => {
              const r = e.getBoundingClientRect();
              return r.top >= 0 && r.bottom <= innerHeight;
            }));
            k++
          ) {
            const up = await l.first().evaluate((e) => e.getBoundingClientRect().top < 0);
            await page.mouse.wheel(0, up ? -300 : 300);
            await page.waitForTimeout(30);
          }
          return;
        }
        return l.scrollIntoViewIfNeeded({ timeout });
      case 'drag': {
        if (a.by) {
          // Drag by an offset: press at the centre, move in steps, release (a person's drag).
          const box = await l.boundingBox({ timeout });
          if (!box) throw new PbError('E_STATE', `${writeTarget(a.target!)} has no box to drag`);
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + a.by.x, y + a.by.y, { steps: 8 });
          await page.mouse.up();
          mouseAt.set(page, { x: x + a.by.x, y: y + a.by.y });
          return;
        }
        // A destination the lexicon found comes in ready; otherwise the step's own.
        const to = ctx.dragTo ?? (await targetOf(a.to!, ctx));
        const path = pathOf(a, a.to);
        if (path !== 'straight') {
          // A person's drag along the path: press at the centre, move round the corner, release.
          const from = await centreOf(l, timeout);
          const end = await centreOf(to.first(), timeout);
          if (from && end) {
            await moveAlong(page, from, 'straight');
            await page.mouse.down();
            await moveAlong(page, end, path);
            await page.mouse.up();
            return;
          }
        }
        return l.dragTo(to, { timeout });
      }
      case 'attach': {
        if (a.newFile) {
          // A file made on the spot, in the test's output folder (or .playblocks/files outside a test).
          const name = text(a.value);
          const file = info()?.outputPath('files', name) ?? join(process.cwd(), '.playblocks', 'files', name);
          mkdirSync(join(file, '..'), { recursive: true });
          const body = resolve(a.input ?? '');
          writeFileSync(
            file,
            typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body, null, 2),
          );
          await l.setInputFiles(file, { timeout });
          return { name, file };
        }
        // A path written in the step or data: relative to the project, or absolute on this computer.
        return l.setInputFiles(localPath(text(a.value)), { timeout });
      }
      case 'save': {
        const v = await l.evaluate((e) => {
          const el = e as HTMLInputElement;
          return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
            ? el.value
            : // biome-ignore lint/performance/useDomNodeTextContent: `save` keeps the rendered text a person sees (no hidden text, CSS-applied whitespace and case)
              (el as HTMLElement).innerText.trim();
        });
        saveIt(ctx, a, v);
        return v;
      }
    }
    throw new PbError('E_INPUT', `unknown action "${a.verb}"`);
  };
  const t = a.target as Target;
  if (!('it' in t) && isMany(t as Description)) {
    const d = t as Description;
    if (d.quantity === 'no')
      throw new PbError('E_INPUT', `"no ${d.category ?? 'elements'}" goes with a check, not with ${a.verb}`, {
        possibleCause:
          'this may be because "no" is for checks (ensure no Buttons are visible); an action needs something to act on',
      });
    // Elements that are still coming: wait a little for the first, never failing here.
    if (d.quantity !== 'any')
      await loc
        .first()
        .waitFor({ state: 'attached', timeout: ctx.timeout ?? 5000 })
        .catch(() => {});
    const n = await loc.count();
    // any: one if there is one, and no failure when there is none.
    if (d.quantity === 'any') return n ? act(loc.first()) : undefined;
    if (typeof d.quantity === 'number' && n !== d.quantity)
      throw new PbError('E_ASSERT', `exactly ${d.quantity} expected, ${n} found: ${writeTarget(d)}`);
    // every / all with nothing to act on is an error, as with "repeat for every" (2026-12-05
    // judgment call: the same word means the same thing).
    if (d.every && n === 0)
      throw new PbError('E_NOT_FOUND', `${writeTarget(d)}: there is nothing to ${a.verb}`, {
        possibleCause: `this may be because a plural needs at least one (any ${categoryWord(d.category ?? '')?.singular ?? 'element'} acts on one if there is one, and on none without failing)`,
      });
    // A plural means more than one, as in plain English.
    if (d.plural && !d.every && n < 2)
      throw new PbError('E_NOT_FOUND', `"${d.category}" means more than one; ${n} found: ${writeTarget(d)}`, {
        possibleCause: n
          ? `this may be because a plural asks for more than one, and only one is here (the ${categoryWord(d.category!)?.singular ?? 'element'}, or any ${categoryWord(d.category!)?.singular ?? 'element'}, takes one)`
          : undefined,
      });
    await actOnEach(loc, n, act, ctx);
    return;
  }
  return act(loc);
}

async function runQuantifiedCheck(a: StepAction, ctx: RunCtx): Promise<void> {
  const d = a.target as Description;
  const loc = await find(d, ctx);
  const end = Date.now() + (ctx.timeout ?? 5000);
  let n = 0;
  let ok = 0;
  for (;;) {
    n = await loc.count();
    ok = 0;
    for (let i = 0; i < n; i++)
      if (await testPlan([{ ...a, target: { it: true }, check: 'ensure' }], { ...ctx, prev: loc.nth(i) }, 50))
        ok++;
    // every needs something to check: a page that has not drawn its checkboxes yet must not pass
    // "every Checkbox is checked" (the one tally rule, tally.ts).
    const holds = quantityHolds(d, n, ok);
    if (holds) return;
    if (Date.now() > end) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const word = categoryWord(d.category ?? '')?.singular ?? 'element';
  const err = new PbError(
    'E_ASSERT',
    d.every && n === 0
      ? `${writeAction(a)}: no ${word} was found, and every needs at least one`
      : `${writeAction(a)}: it holds for ${ok} of ${n} ${d.category ?? 'elements'}`,
    d.every && n === 0
      ? {
          possibleCause: `this may be because the check needs at least one; when none is fine, the check is what must not be there (ensure no ${word} is not ...)`,
        }
      : undefined,
  );
  if (softCheck(a.check)) softFail(err);
  else throw err;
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
    if (a.verb !== 'assert' && a.verb !== 'context' && !allowActions)
      throw new PbError(
        'E_INPUT',
        'pb.test() takes check sentences only, for example: the "Error" Text is visible',
      );
    try {
      await pageForActor(a, ctx);
      if (a.verb !== 'assert') {
        await runAction(a, ctx);
        continue;
      }
      await runCheck({ ...a, check: 'ensure' }, { ...ctx, timeout: ctx.timeout ?? timeout });
    } catch (e) {
      if (e instanceof PbError && (e.code === 'E_INPUT' || e.code === 'E_UNSUPPORTED')) throw e;
      return false;
    }
  }
  return true;
}

/**
 * A locator for a query (AND, OR, NOT, >>, colours, named selectors, element descriptions),
 * for example locateQuery('the "Save" Button AND NOT css=.ghost'). Works with expect().
 */
export function locateQuery(query: string, opts: { page?: Page; mode?: StepMode } = {}): Locator {
  const page = opts.page ?? currentPage();
  if (!page)
    throw new PbError('E_STATE', 'locateQuery() has no page', {
      possibleCause: 'this may be because no page was given ({ page })',
    });
  const mode = opts.mode ?? 'human';
  return compileQuery(page, query, (r, d) => candidates(r, d, mode)).locator(NOT_OVERLAY);
}

void registerEngine();

async function newCtx(
  opts: { page?: Page; mode?: StepMode; timeout?: number },
  ti: TestInfo | undefined,
  first?: StepAction,
): Promise<RunCtx> {
  const page = opts.page ?? currentPage();
  const projectMode = (ti?.project.use as { playblocksMode?: StepMode } | undefined)?.playblocksMode;
  const mode = opts.mode ?? projectMode ?? 'human';
  const ctx: RunCtx = { page: page as Page, mode, timeout: opts.timeout, caller: data.scope, ti };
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
  const ctx: RunCtx = { page, mode: opts.mode ?? 'human', timeout: opts.timeout, caller: data.scope };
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
  // its own blocks folder (functions, steps) loads once.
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
  // A failure-mode word that only showed once the templates were filled (a raw phrase, held
  // 2026-12-11 09:56: the dynamic step above, or bare templates filled by readStep) counts now.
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
            // "Since the last block" starts at the step before this one (past and new checks).
            noteBlockStart(ti);
            await recordChanges(ctx.page);
            await recordCanvasText(ctx.page);
            // Watchdog triggers on this step's time (running alongside).
            myScope = data.scope;
            {
              const { triggers, definedAt } = triggersInForce();
              const dogs = triggersHere(triggers, definedAt).filter((x) => x.item.on === 'step time');
              if (dogs.length) watchTriggers(data.scope, dogs, ti);
            }
            if (opts.profile) useProfile(data.scope, opts.profile);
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
              plan: plan.actions,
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
            const stepKit = phraseKit(allActions(plan.actions)[0] ?? { verb: 'custom' }, ctx);
            stepKit.kinds.clear();
            await runHooks('beforeStep', stepInfo, stepKit);
            // Health checks a test, flow or step attaches: once per test, before its first step.
            if (ti) await healthForStep(ti, ctx);
            const t0 = Date.now();
            let r: unknown;
            // A loop ending the sentence with a colon runs the nested steps on each pass.
            const lastAction = allActions(plan.actions).at(-1);
            const loopBody = !!then && !!plan.colon && lastAction?.verb === 'repeat';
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
            const branch = then && plan.colon ? lastAction?.verb : undefined;
            // A colon after a phrase an inline if guards: the nested steps run when that phrase did.
            let skipNested = !!(plan.colonGuard && ctx.skippedLast);
            if (branch === 'if' || branch === 'elseif' || branch === 'else') {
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
              if (plan.colon && ctx.root && ctx.root !== ctx.page)
                await eachScoped(ctx.page, ctx.root as Locator, () => then(r));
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
export function errorKind(e: unknown): string {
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
 * A named step that opts in to running once per run (Dan, 2026-12-02: reuse is an option on any
 * named step). The first test in the run runs it and keeps what it left: the browser's cookies
 * and storage, and the values it saved. Later tests (in any worker) restore those instead of
 * running it again, after the optional check passes. Workers take turns through a lock; the
 * reporter deletes kept results when a run starts, so nothing carries to the next run.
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
  const plan = parseSentence(/^\s*(ensure|verify)\b/i.test(sentence) ? sentence : `ensure ${sentence}`);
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

defineBuiltIn('APPS', 'live', async () => {
  const { apps, focus } = allApps(info());
  return apps.map((a) => appFacts(a, focus));
});
defineBuiltIn('APP', 'live', async () => {
  const { apps, focus } = allApps(info());
  const a = focus ?? apps.at(-1);
  return a ? appFacts(a, focus) : null;
});
defineBuiltIn('BROWSERS', 'live', async () => {
  const { sessions, focus, type, version } = allBrowsers(info());
  return Promise.all(sessions.map((s) => browserFacts(s, focus, type, version)));
});
defineBuiltIn('BROWSER', 'live', async () => {
  const { sessions, focus, type, version } = allBrowsers(info());
  const s = focus ?? sessions[0];
  return s ? browserFacts(s, focus, type, version) : null;
});
