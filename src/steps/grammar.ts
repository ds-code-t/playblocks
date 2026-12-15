// Reusable step sentences: the phrase schema, the parser, and the writer. A sentence becomes a
// plan: actions (what runs), phrases (rows for the editor), and the raw text of each phrase and
// joiner (so an unedited sentence is written back exactly as it was typed).
//
// The schema (VERBS, CHECKS, keyword lists) is data: the parser reads its words from it, the
// writer writes its canonical words, and the Workbench builds its dropdowns from it, so the
// blocks can only offer what the parser reads.
import { BROWSER_PROPS } from './browserprops.ts';
import {
  type Description,
  formatDescription,
  NEW_STATE_NAMES,
  parseDescription,
  quote,
  tokenize,
  customTagOf,
} from '../describe/index.ts';
import { PbError } from '../registry/index.ts';
import { categoryWord, customCategory, getCategory } from '../describe/index.ts';
import type { KeysBySystem, System } from '../driver/index.ts';
import { type Tense, windowMs } from './tense.ts';
import { bindLine } from './bind.ts';
import { stepEngine } from './core.ts';
import {
  type Check as LexCheck,
  type Hint,
  type LoopHead,
  type Operand,
  checkQuantifiedSlots,
  parseCheck as lexParseCheck,
  parseQuery as lexParseQuery,
  writeOperand as lexWriteOperand,
  parseWaitUntil,
  singularOf,
  type TypeLookup,
  writeLoopHead,
} from '../lexicon/index.ts';

export type Verb =
  | 'navigate'
  | 'back'
  | 'forward'
  | 'reload'
  | 'click'
  | 'dblclick'
  | 'rightclick'
  | 'hover'
  | 'enter'
  | 'paste'
  | 'type'
  | 'overwrite'
  | 'clear'
  | 'select'
  | 'check'
  | 'uncheck'
  | 'press'
  | 'scroll'
  | 'drag'
  | 'attach'
  | 'wait'
  | 'switch'
  | 'close'
  // Outcome verbs (held 2026-12-12 02:27 to 02:28): each type says how; each has its state.
  | 'expand'
  | 'collapse'
  | 'minimize'
  | 'maximize'
  | 'dialog'
  | 'context'
  | 'open'
  | 'run'
  | 'assert'
  | 'save'
  | 'login'
  | 'log'
  | 'return'
  | 'get'
  | 'call'
  | 'screenshot'
  | 'mouse'
  | 'network'
  | 'clock'
  | 'passkey'
  | 'browser'
  | 'frozen'
  | 'clip'
  | 'download'
  | 'end'
  | 'forget'
  | 'track'
  | 'if'
  | 'elseif'
  | 'else'
  | 'repeat'
  /** Actions that run as one (the grammar core, 2026-12-13): what an opener or a condition covers. */
  | 'group'
  | 'custom';

export type Target = Description | { it: true };

/**
 * One thing a get step collects: matches of a pattern (typed, or a name from the pattern library
 * at patterns.<name> in the data tree), a property wherever it is nested, or what a JSONata query
 * finds. Each result list is saved under its own name unless the step names a key.
 */
export type GetItem = { match: string; pattern?: string } | { property: string } | { query: string };

export interface GetSpec {
  /** What to collect; empty when the step collects elements themselves (frozen copies). */
  items: GetItem[];
  /** Where from: a value (text or data), or elements found on the page; none means "it". */
  from?: { value?: string; target?: Target };
}

/** Check operators for values, text, title and URL. */
export type CheckOp =
  | 'is'
  | 'equals'
  | 'contains'
  | 'starts'
  | 'ends'
  | 'matches'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte';

export interface StepAction {
  verb: Verb;
  /** The actor doing this phrase ("I" or a registered actor name), when the phrase names one. */
  actor?: string;
  target?: Target;
  /** Second element (drag ... to ...). */
  to?: Target;
  /** Text, URL, option, key, file, or app name (may contain {{...}}). */
  value?: string;
  /**
   * Inline ifs (Dan, 2026-12-03, locked): an if or else if marker holds its condition, either a
   * check (the "if" phrase read as a check) or a value (value) read by a true-or-false rule.
   */
  cond?: StepAction;
  /** A chain of conditions (if (A, or B), ...; ensure (A, and B)): each is a cond-like part. */
  chain?: { by: 'and' | 'or'; items: Pick<StepAction, 'cond' | 'value' | 'truth' | 'negate' | 'works'>[] };
  /** "not": flips a true-or-false condition. */
  negate?: boolean;
  /**
   * A step used as a condition: with `able`, true when it works and false when it fails; without, it
   * runs for real and its result is the condition (held 2026-12-12 03:18 to 03:20).
   */
  works?: StepAction;
  /**
   * The failure-mode slot inside a condition (held 2026-12-11 09:44). `if verified …` is the verify
   * mode: a condition that does not hold is also recorded as a soft failure. `if able to …` is the try
   * mode, the phrase-as-condition above written with its words. Both read after `else if` too.
   */
  verified?: boolean;
  able?: boolean;
  /** A context by position (Dan, 2026-12-03, locked): under (below), above or near the target. */
  relation?: 'under' | 'above' | 'near';
  /** `under the hood, …`: the rest of the sentence may use the unrestricted query (locked 2026-12-12 01:45). */
  hood?: boolean;
  /** Context phrases in a list: (in A, and not in B). */
  contexts?: { by: 'and' | 'or'; items: StepAction[] };
  /**
   * The browser's properties (Dan, 2026-12-03, locked): set the browser's "Screen size" to ...;
   * storage: set / save / clear the browser's "token" cookie, local storage, session storage.
   * On open: open a new Browser with "Device" "iPhone 13" and "Time zone" "Asia/Tokyo".
   */
  browserOp?: 'set' | 'save' | 'clear';
  prop?: string;
  store?: 'cookie' | 'local' | 'session';
  site?: string;
  props?: [string, string][];
  /** has exactly the options (...): the same options, in the same order (default: at least these, any order). */
  exactOptions?: boolean;
  /** check the frozen page "Receipt" [at least 70% alike]: closeness from 0 to 1. */
  closeness?: number;
  /** A value compared with each of a list: 5 is greater than (6, 5, or 4). */
  valueList?: { by: 'and' | 'or'; values: string[] };
  /** How a value condition is read: is true (the false-values rule, default), is false, has a value, has no value. */
  truth?: 'true' | 'false' | 'value' | 'novalue' | 'resolved';
  /** Several options (select "a", "b" from ...). */
  values?: string[];
  /** ensure = hard check, verify = soft check. */
  check?: 'ensure' | 'verify';
  /**
   * What is checked: a state (visible, hidden, enabled, disabled, checked, unchecked, focused,
   * expanded, collapsed, required, selected, editable, readonly, empty), exists, contains, text,
   * value, title, url, compare (a value), count, none, dialog.
   */
  expect?: string;
  /** A marker check ("has an error"): which kind (Dan, 2026-12-06 01:47, call 19). */
  marker?: 'error' | 'warning' | 'info';
  /** An attribute check names the HTML attribute itself, under the hood (call 19). */
  attr?: string;
  /** Negated check (is not, does not contain, does not exist). */
  not?: boolean;
  /** The check's tense (2026-12-04): past (was, had) or new (has appeared, has become). */
  tense?: Tense;
  /** A past or new check's time window in ms ("in the last 5 seconds"); default: since the last block. */
  within?: number;
  /** Operator for text, title, URL, value and count checks. */
  op?: CheckOp;
  /**
   * How a check compares text (Dan, 2026-12-02), from the quote style or the compare dropdown:
   * normal ("x": spaces cleaned up, case kept), ignore-case ('x'), exact (`x`), letters (~x~).
   */
  compare?: 'ignore-case' | 'exact' | 'letters';
  /** ensure "{{total}}" equals "12.5" within 0.01: how far apart two numbers (or times) may be. */
  margin?: number;
  /** Left side of a value check: ensure "{{total}}" equals "12.50". */
  subject?: string;
  /** Sides of a value check written as bare numbers (quoted numbers stay text). */
  numbers?: ('subject' | 'value')[];
  saveAs?: string;
  /** save: what to save, read by the lexicon (a count of a filtered set, a pattern's matches). */
  lexValue?: string;
  /** save as "x" (or save it as "x"): the full result of the phrase just before. */
  fromIt?: boolean;
  /** track "X" as an "order" [that was created]: the tracked map's kind and the value's role. */
  trackKind?: string;
  trackRole?: 'created' | 'reused' | 'modified' | 'closed';
  /** get ...: what is collected and where from (Dan, 2026-12-02, locked). */
  get?: GetSpec;
  /**
   * How a save goes in (Dan, 2026-12-02): oneEntry keeps a list whole; single replaces every time;
   * constant never changes; rules skip values that do not fit; insert adds one item to a list;
   * overwrite replaces the whole history; set writes into every match of a query.
   */
  saveHow?: {
    oneEntry?: boolean;
    single?: boolean;
    constant?: boolean;
    /** Rules that throw when broken ("requiring non-blank"). */
    rules?: ('non-null' | 'non-blank' | 'numbers' | 'text')[];
    /** Rules whose broken values are skipped ("keeping non-blank only"). */
    ignore?: ('non-null' | 'non-blank' | 'numbers' | 'text')[];
    /** keep N: "keeping the last 3" (roll), "keeping the first 3" (ignore), "keeping 3 at most" (error). */
    keep?: number;
    whenFull?: 'roll' | 'ignore' | 'error';
    /** "as a secret": masked wherever it could leak. */
    secret?: boolean;
    /** "as a linked map": an ordered linked map, one entry per writer (2026-12-06). */
    linked?: boolean;
    /** "under "key"": the linked map's entry key (default: who wrote it). */
    as?: string;
    mode?: 'insert' | 'overwrite' | 'set';
  };
  /**
   * "if" on an action (Dan, 2026-12-03, locked): a quiet condition on what it works on. A state
   * of its element (click the "Cookie" Button if visible) or a rule on its value (save ... if
   * non-blank); a miss skips the action.
   */
  onlyIf?: string;
  /** Where a save goes: step (default), parent, test, run, override. */
  saveTo?: 'step' | 'parent' | 'test' | 'run' | 'override';
  direction?: 'up' | 'down' | 'left' | 'right';
  amount?: number;
  /** press ... N times */
  times?: number;
  /**
   * press "Meta+A" for Mac, "Control+A" for Windows and Linux (Dan, voice, 2026-12-04 17:15,
   * locked): the key block, one slot per system; `otherwise` covers the systems not named.
   */
  keysBySystem?: KeysBySystem;
  ms?: number;
  /** wait up to N for ...: the time limit. */
  timeout?: number;
  gone?: boolean;
  /**
   * wait for ... or 20 seconds (Dan, 2026-12-03, locked): the wait ends when either happens and
   * never fails; it gives back true when the thing happened, false when the time ran out.
   */
  orTime?: boolean;
  /** Joined to the phrase before by the chained joiner (;): no pause, focus kept (Dan, 2026-12-03). */
  chained?: boolean;
  /**
   * Joined to the phrase before by the arrow joiner (->): one unbroken gesture, nothing at all between
   * the phrases, logged as one unit (Dan, 2026-12-05, locked).
   */
  gesture?: boolean;
  /**
   * The path the mouse takes to its element (Dan, 2026-12-05, locked): straight (the default),
   * horizontally first, or vertically first. An element type may set its own default (a menu item).
   */
  path?: 'straight' | 'horizontal' | 'vertical';
  /**
   * repeat for every / any <what> (Dan, 2026-12-03, locked): the rest of the sentence runs once per
   * item. "every" needs at least one item; "any" allows none. A colon after it makes the current
   * item the context of the phrases that follow.
   */
  each?: {
    need: 'every' | 'any' | 'no' | 'count';
    what: string;
    context: boolean;
    as?: string;
    colon?: boolean;
  };
  /**
   * repeat N times, repeat until|while <claim> [or limits] (batch 28, G177): `repeat` does the same
   * thing again with no subject; `for every|any|no` (in each) goes through members.
   */
  loop?: Exclude<LoopHead, { kind: 'for' }>;
  /** "... 3 times" after an action (batch 28): only that phrase repeats. */
  repeatTimes?: string;
  /**
   * A phrase in the locked grammar (batches 17 to 28) that the older description cannot hold
   * (in-chain quantifiers, counts, #n picks, ranges, every Nth, value types, of): run by the lexicon's
   * evaluator. query: an action's object; check: a check's subject and claim.
   */
  lex?: { text: string; query?: Operand; check?: LexCheck; to?: Operand; hints?: Hint[] };
  /** The sentence ends with a colon after this phrase (a header of nested steps): written back with it. */
  endsColon?: boolean;
  /** no and not with actions (batch 28): nothing is done; the report carries a short "no action" label. */
  noAction?: 'no' | 'not';
  /**
   * `as "d"` at the end of any phrase (held 2026-12-11 09:36): what the phrase found is written
   * into the step's map under the name, for the rest of the line and the steps nested under it. It
   * names the nearest thing before it (`click the Link in the Row as "r"`: the Row); parentheses
   * name the whole (`click (the Link in the Row) as "l"`: the Link). save, get and a loop keep
   * their own `as`.
   */
  nameAs?: { name: string; whole?: boolean };
  /**
   * A fused definition (G219; Dan, 2026-12-14, locked): `"x" is <thing> :>` (next) or `<: "x" is
   * <thing>` (prev). It runs nothing: the runner adds it to a step's own definitions, worked out when
   * a step uses `{{x}}`. `text` is the thing as written; `value` is set for a value; otherwise
   * `target` is the element it finds then.
   */
  define?: { name: string; dir: 'next' | 'prev'; text: string; value?: string };
  /** save "x" mask as "k" (batch 16, G165; written after the value, 2026-12-12): the value is stored as that data type. */
  saveType?: 'mask' | 'raw' | 'key';
  /** Keys held during a click (shift-click, click ... holding "Control"). */
  modifiers?: string[];
  /** The mouse button of a click, when not the left one. */
  button?: 'middle';
  /** The mouse phrases: press the mouse down, release it, or move it. */
  mouse?: 'down' | 'up' | 'move';
  /** drag ... by 40, 0 / move the mouse by 10, -5: an offset in pixels. */
  by?: { x: number; y: number };
  /** A picture of part of the screen: this many pixels around the element (batch 3, G86). */
  around?: number;
  /**
   * The network (Phase 52): answer matching requests with a value (and a status), block them,
   * stop answering, go offline or online, or wait for a request's response.
   */
  net?: 'answer' | 'block' | 'stop' | 'offline' | 'online' | 'await';
  /** An answer's HTTP status. */
  status?: number;
  /** The clock (Phase 52): set it to a time (fixed), pause it at a time, move it forward, or let it run. */
  clock?: 'set' | 'pause' | 'forward' | 'resume';
  /** Passkeys (Dan, 2026-12-03, locked): add a virtual device, save the passkeys, use saved ones. */
  passkey?: 'add' | 'save' | 'use';
  /** end: "end the test here" (passed) or "fail the test" (with a message). */
  outcome?: 'pass' | 'fail' | 'soft';
  /**
   * The end step (Dan, 2026-12-03, locked): what ends (the test by default, this flow, or a named
   * block the step is inside), a value it returns, forcing a pass after soft failures, and
   * skipping cleanup steps.
   */
  endTarget?: string;
  returns?: string;
  force?: boolean;
  noCleanup?: boolean;
  /** attach a new file "notes.txt" with "...": the file is made first, with this text. */
  newFile?: boolean;
  /** when the test ends, run ...: registered now, run at the end of the test. */
  atEnd?: boolean;
  /**
   * run test "…" / run flow "…" (held 2026-12-11 15:20): the kind of thing the step runs, said.
   * They are the run step, so they take what every step takes (the failure-mode slot, saving,
   * nested steps, use as a condition). Without the word, run "…" looks the name up as before.
   */
  runs?: 'test' | 'flow';
  /** run ... in the background: start it and move straight on (Dan, 2026-12-03). */
  background?: boolean;
  /** wait until the "X" step has finished / is running / has passed / has failed. */
  stepState?: 'finished' | 'running' | 'passed' | 'failed';
  /** wait for loading to finish */
  loading?: boolean;
  /** switch to: new, previous, or a titled Tab/Window (in target). */
  tab?: 'new' | 'next' | 'previous';
  /** What switch/close acts on. */
  kind?: 'tab' | 'window' | 'app' | 'browser' | 'element';
  /** switch to the 2nd Browser: its place in the order browsers were opened (1-based). */
  index?: number;
  /** A user's browser: the one that user opened ("switch to Alice's Browser"). */
  owner?: string;
  /** "... in Alice's Browser" / "... in the \"Admin\" Browser": the browser for this phrase only. */
  inBrowser?: { owner?: string; name?: string };
  /**
   * A desktop app as the context (Phase 61: apps are contexts like browsers). On a context phrase
   * ("in the \"Calculator\" App," / "on the desktop,") it holds for the rest of the sentence; as
   * inApp at the end of a phrase ("... in the \"Calculator\" App") for that phrase only.
   */
  app?: AppRef;
  inApp?: AppRef;
  /** navigate / login: a named place (kind App or Page, read from apps/ or pages/) rather than a URL. */
  place?: 'app' | 'page';
  /** log: the level (trace, debug, info, warn, error; error fails the step). */
  level?: 'trace' | 'debug' | 'info' | 'warn' | 'error';
  /** dialog: accept or dismiss the dialog that is open or that the phrase before opens; value is the prompt text. */
  dialog?: 'accept' | 'dismiss';
  /**
   * Always set on a dialog step (Dan, 2026-12-14 9:40 PM): the dialog open now, or the one the phrase
   * before it opens (that phrase arms the answer), or one that opens within the step's wait.
   */
  now?: boolean;
  /** run "key" with "{{order}}": the input passed to the flow. */
  input?: string;
  /** run "Checkout" with "admin": the flow's named set of defaults (Dan, 2026-12-03). */
  set?: string;
  /** call ... passing the current context: the values of the step it is nested in go in too. */
  passParent?: boolean;
  /**
   * The run block's toggles (Dan, voice, 2026-12-04 16:16, locked): "without my settings" (the
   * caller's settings, hooks and triggers stay out; they come in by default), "passing the current
   * context" (held 2026-12-12 02:37: everything the calling step can read passes, saved values included).
   */
  callSettings?: 'without' | 'nested';
  /** For custom steps: the regex groups. */
  args?: string[];
  custom?: string;
  /** The actions of a group (verb `group`), run in order with their own conditions and contexts. */
  group?: StepAction[];
  /** A mode word with a colon (`verify:`, `try as "login":`): how the group's failures go, and its name. */
  wrap?: { ifItFails?: 'soft' | 'ignore'; as?: string };
  /** Joined to the next one by `or`: when this one fails, that one runs instead (the first that works). */
  orElse?: StepAction;
  /** This action's own failure mode, when the line has several steps (verify, try). */
  ifItFails?: 'soft' | 'ignore';
  /** A loop's condition, read by the grammar: checked before each pass. */
  untilAction?: StepAction;
  /** `in the last 5 seconds, …`: the window the checks of the group look back over, in ms. */
  window?: number;
}

export interface Phrase {
  kind: 'action' | 'target' | 'value' | 'context' | 'joiner' | 'check' | 'actor';
  text: string;
}

export interface Plan {
  sentence: string;
  actions: StepAction[];
  /**
   * The sentence ends with a colon (Dan, voice, 2026-12-04 13:48, locked): what its last phrase
   * found is the element context of the steps nested under it.
   */
  colon?: boolean;
  phrases: Phrase[];
  /** Each phrase as typed, and the joiner typed before each phrase after the first. */
  raw: { phrases: string[]; joins: string[] };
  /** The failure-mode slot in front of the step (failureSlot): verify is soft, try is ignore. */
  ifItFails?: 'soft' | 'ignore';
}

/**
 * The failure-mode slot in front of a step (held 2026-12-11 09:44). ensure, verify and try are one
 * family and differ only in what a failure does: ensure stops the flow (on an action it is the
 * default and is not written), verify records a soft failure and goes on, try ignores the failure.
 * They are the step's "if it fails" (stop, soft, ignore; locked 2026-12-02) written as one word.
 * Read here: verify or try in front of an action or of its actor, and try in front of a claim.
 * `ensure <claim>` and `verify <claim>` are the checks they always were, and `try …` keeps its form.
 */
export function failureSlot(sentence: string): { rest: string; ifItFails: 'soft' | 'ignore' } | undefined {
  const m = /^\s*(verify|try)\s+(?!to\s)([\s\S]+)$/i.exec(sentence);
  if (!m) return undefined;
  const mode = m[1].toLowerCase();
  const w = /^([A-Za-z][\w-]*)/.exec(m[2])?.[1] ?? '';
  const action =
    (VERB_WORDS.has(w.toLowerCase()) && !/^(ensure|verify|try)$/i.test(w)) ||
    w === ACTOR_KEYWORD ||
    w === 'I';
  if (action) return { rest: m[2], ifItFails: mode === 'verify' ? 'soft' : 'ignore' };
  return mode === 'try' ? { rest: `ensure ${m[2]}`, ifItFails: 'ignore' } : undefined;
}

/**
 * `the Rows count in the "Orders" Table` (locked 2026-12-12 01:45): count goes right after the type,
 * before the places it is looked in.
 */
function countOf(t: Target | undefined, T: (t: Target | undefined) => string): string {
  const d = t as Description | undefined;
  if (!d || !('context' in d)) return `the ${T(t).replace(/^the /, '')} count`;
  const whole = T({ ...d, plural: true } as Target);
  const base = T({ ...d, plural: true, context: [] } as Target);
  const art = /^(the|every|any|no|all)\s/i.test(base) ? '' : 'the ';
  return `${art}${base} count${whole.slice(base.length)}`;
}

/**
 * Put the failure-mode word typed in front of a step back in front of its rewritten sentence (the
 * writer writes a plan's actions, and the slot is not one of them). `try the Toast is hidden` is
 * read as the check `ensure the Toast is hidden` with its failure ignored, so its `ensure` goes
 * back to `try`.
 */
export function withFailureSlot(typed: string, written: string): string {
  const slot = failureSlot(typed);
  if (!slot) return written;
  if (slot.ifItFails === 'soft') return `verify ${written}`;
  const claim = !/^\s*try\s+ensure\b/i.test(typed) && /^ensure\s/.test(slot.rest);
  return claim ? written.replace(/^ensure\s+/, 'try ') : `try ${written}`;
}

// ---------- the schema ----------

export type SlotType =
  | 'element'
  | 'text'
  | 'url'
  | 'keys'
  | 'file'
  | 'option'
  | 'number'
  | 'duration'
  | 'name'
  | 'app';

export interface VerbSig {
  verb: Verb;
  /** Accepted words; the first is canonical. */
  words: string[];
  /** Slots in order, as written by the canonical form; joiners are fixed words. */
  slots: ({ slot: SlotType; name: string; optional?: boolean } | { joiner: string })[];
  /** Drivers that can run it. */
  drivers: ('browser' | 'desktop')[];
  example: string;
}

/** Every action form the grammar reads, in the order the editor lists them. */
export const VERBS: VerbSig[] = [
  {
    verb: 'navigate',
    words: ['navigate to'],
    slots: [{ slot: 'url', name: 'value' }],
    drivers: ['browser'],
    example: 'navigate to "https://example.com"',
  },
  {
    verb: 'login',
    words: ['log in to'],
    slots: [{ slot: 'text', name: 'value' }],
    drivers: ['browser'],
    example: 'log in to the "CRM" App',
  },
  {
    verb: 'log',
    words: ['log'],
    slots: [{ slot: 'text', name: 'value' }],
    drivers: ['browser', 'desktop'],
    example: 'log "Order created"',
  },
  {
    verb: 'mouse',
    words: ['press the mouse on', 'release the mouse', 'move the mouse'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser'],
    example: 'press the mouse on the "Handle" Button',
  },
  {
    verb: 'screenshot',
    words: ['take a screenshot'],
    slots: [{ joiner: 'as' }, { slot: 'text', name: 'value' }],
    drivers: ['browser', 'desktop'],
    example: 'take a screenshot as "Cart before checkout"',
  },
  {
    verb: 'screenshot',
    words: ['take a screenshot of'],
    slots: [{ slot: 'element', name: 'target' }, { joiner: 'as' }, { slot: 'text', name: 'value' }],
    drivers: ['browser'],
    example: 'take a screenshot of the "Total" Section as "The total"',
  },
  {
    verb: 'call',
    words: ['call'],
    slots: [{ slot: 'text', name: 'value' }],
    drivers: ['browser', 'desktop'],
    example: 'call the "Create order" Service',
  },
  {
    verb: 'get',
    words: ['get'],
    slots: [{ slot: 'text', name: 'value' }],
    drivers: ['browser', 'desktop'],
    example: 'get "caseId" matching "CASE-\\\\d+" from "{{email.body}}"',
  },
  {
    verb: 'return',
    words: ['return'],
    slots: [{ slot: 'text', name: 'value' }],
    drivers: ['browser', 'desktop'],
    example: 'return "{{order.id}}"',
  },
  { verb: 'back', words: ['go back'], slots: [], drivers: ['browser'], example: 'go back' },
  { verb: 'forward', words: ['go forward'], slots: [], drivers: ['browser'], example: 'go forward' },
  {
    verb: 'reload',
    words: ['reload the page', 'reload', 'refresh the page'],
    slots: [],
    drivers: ['browser'],
    example: 'reload the page',
  },
  {
    verb: 'click',
    words: ['click', 'click on'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'click the "Save" Button',
  },
  {
    verb: 'dblclick',
    words: ['double click', 'double-click'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'double click the "Row 1" Cell',
  },
  {
    verb: 'rightclick',
    words: ['right click', 'right-click'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'right click the "File" Link',
  },
  {
    verb: 'hover',
    words: ['hover over'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'hover over the "Menu" Button',
  },
  {
    verb: 'enter',
    words: ['enter'],
    slots: [{ slot: 'text', name: 'value' }, { joiner: 'into' }, { slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'enter "text" into the "Name" Textbox',
  },
  {
    verb: 'paste',
    words: ['paste'],
    slots: [{ slot: 'text', name: 'value' }, { joiner: 'into' }, { slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'paste "a long text" into the "Notes" Textbox',
  },
  {
    // enter with no target (held 2026-12-12 02:43): the context's target, else the Active Element.
    verb: 'type',
    words: ['enter'],
    slots: [{ slot: 'text', name: 'value' }],
    drivers: ['browser', 'desktop'],
    example: 'enter "hello"',
  },
  {
    verb: 'overwrite',
    words: ['overwrite'],
    slots: [{ slot: 'element', name: 'target' }, { joiner: 'with' }, { slot: 'text', name: 'value' }],
    drivers: ['browser', 'desktop'],
    example: 'overwrite the "Name" Textbox with "text"',
  },
  {
    verb: 'clear',
    words: ['clear'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'clear the "Name" Textbox',
  },
  {
    verb: 'select',
    words: ['select'],
    slots: [{ slot: 'option', name: 'value' }, { joiner: 'from' }, { slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'select "Large" from the "Size" Dropdown',
  },
  {
    verb: 'press',
    words: ['press'],
    slots: [
      { slot: 'keys', name: 'value' },
      { joiner: 'on' },
      { slot: 'element', name: 'target', optional: true },
      { slot: 'number', name: 'times', optional: true },
    ],
    drivers: ['browser', 'desktop'],
    example: 'press "Enter"',
  },
  {
    verb: 'scroll',
    words: ['scroll'],
    slots: [{ joiner: 'down|up' }, { joiner: 'by' }, { slot: 'number', name: 'amount', optional: true }],
    drivers: ['browser', 'desktop'],
    example: 'scroll down by 600',
  },
  {
    verb: 'scroll',
    words: ['scroll to', 'scroll'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'scroll to the "Footer" Heading',
  },
  {
    verb: 'drag',
    words: ['drag'],
    slots: [{ slot: 'element', name: 'target' }, { joiner: 'to' }, { slot: 'element', name: 'to' }],
    drivers: ['browser', 'desktop'],
    example: 'drag the "Card 1" Item to the "Done" Region',
  },
  {
    verb: 'attach',
    words: ['attach'],
    slots: [{ slot: 'file', name: 'value' }, { joiner: 'to' }, { slot: 'element', name: 'target' }],
    drivers: ['browser'],
    example: 'attach "file.pdf" to the "Upload" Button',
  },
  {
    verb: 'wait',
    words: ['wait'],
    slots: [{ slot: 'duration', name: 'ms' }],
    drivers: ['browser', 'desktop'],
    example: 'wait 2 seconds',
  },
  {
    verb: 'wait',
    words: ['wait for', 'wait up to'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'wait for the "Saved" Text',
  },
  {
    verb: 'switch',
    words: ['switch to'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'switch to the new Tab',
  },
  {
    verb: 'close',
    words: ['close'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'close the Tab',
  },
  ...(['expand', 'collapse', 'minimize', 'maximize'] as const).map((v) => ({
    verb: v,
    words: [v],
    slots: [{ slot: 'element' as const, name: 'target' as const }],
    drivers: ['browser', 'desktop'] as ('browser' | 'desktop')[],
    example: `${v} the "${v === 'minimize' || v === 'maximize' ? 'Chat' : 'Details'}" ${v === 'minimize' || v === 'maximize' ? 'Window' : 'Section'}`,
  })),
  {
    verb: 'dialog',
    words: ['accept', 'dismiss'],
    slots: [{ joiner: 'the Dialog' }],
    drivers: ['browser', 'desktop'],
    example: 'accept the Dialog',
  },
  {
    verb: 'open',
    words: ['open the'],
    slots: [{ slot: 'app', name: 'value' }, { joiner: 'App' }],
    drivers: ['desktop'],
    example: 'open the "Notepad" App',
  },
  {
    verb: 'clip',
    words: ['check the clip'],
    slots: [{ slot: 'text', name: 'value' }],
    drivers: ['browser'],
    example: 'check the clip "Checkout" at least 80% alike',
  },
  {
    verb: 'frozen',
    words: ['check the frozen page'],
    slots: [{ slot: 'text', name: 'value' }],
    drivers: ['browser'],
    example: 'check the frozen page "Receipt" at least 70% alike',
  },
  {
    verb: 'browser',
    words: ["set the browser's", "save the browser's", "clear the browser's"],
    slots: [{ slot: 'text', name: 'prop' }, { joiner: 'to' }, { slot: 'text', name: 'value' }],
    drivers: ['browser'],
    example: 'set the browser\'s "Screen size" to "375x812"',
  },
  {
    verb: 'context',
    words: ['in', 'not in', 'below', 'above', 'near'],
    slots: [{ slot: 'element', name: 'target' }],
    drivers: ['browser', 'desktop'],
    example: 'in the "Orders" Table, click the 2nd "View" Link',
  },
  {
    verb: 'run',
    words: ['run'],
    slots: [{ slot: 'name', name: 'value' }],
    drivers: ['browser', 'desktop'],
    example: 'run "checkout.payByCard"',
  },
  {
    verb: 'assert',
    words: ['ensure', 'verify'],
    slots: [{ slot: 'element', name: 'check' }],
    drivers: ['browser', 'desktop'],
    example: 'ensure the "Save" Button is visible',
  },
  {
    verb: 'save',
    words: ['save'],
    slots: [{ slot: 'element', name: 'target' }, { joiner: 'as' }, { slot: 'name', name: 'saveAs' }],
    drivers: ['browser', 'desktop'],
    example: 'save the "Total" Text as "total"',
  },
];

/** States a check can test with "is" / "is not". */
export const CHECK_STATES = [
  'visible',
  // Item 19 (batch 5): displayed is present and visible, so "not displayed" holds when the element
  // is missing or hidden; invisible needs it present (stricter than Playwright's hidden).
  'displayed',
  'invisible',
  'hidden',
  'enabled',
  'disabled',
  'checked',
  'unchecked',
  'focused',
  'expanded',
  'collapsed',
  'required',
  'selected',
  'editable',
  // read-only stays; readonly is dropped (review A23, held 2026-12-12 03:15).
  'read-only',
  'empty',
  'on',
  'off',
  'in error',
  'not required',
  ...NEW_STATE_NAMES,
];

/** Operators by their words (canonical first). */
export const OPS: { op: CheckOp; words: string[] }[] = [
  // One spelling each (held 2026-12-12: second spellings dropped with no hint; a pattern is compared
  // by is, contains, starts with, ends with, so matches is not a comparison word).
  { op: 'equals', words: ['equals'] },
  { op: 'gte', words: ['is at least'] },
  { op: 'lte', words: ['is at most'] },
  { op: 'gt', words: ['is greater than'] },
  { op: 'lt', words: ['is less than'] },
  { op: 'contains', words: ['contains'] },
  { op: 'starts', words: ['starts with'] },
  { op: 'ends', words: ['ends with'] },
  { op: 'is', words: ['is'] },
];

/** Where a save can go (data-model decision 5). */
export const SAVE_TARGETS = {
  step: 'the step',
  parent: 'the parent step',
  test: 'the test',
  run: 'the run',
  override: 'the override',
} as const;

// ---------- actors ----------

const actors = new Map<string, string>(); // lower-case name -> key

/** Register an actor name for sentences ("User Alice clicks ..."). I is always the default actor. */
export function registerActorName(name: string, key: string = name.toLowerCase()): void {
  const n = name.trim();
  if (!/^[A-Z][\w-]*(?: [A-Z][\w-]*)*$/.test(n))
    throw new PbError('E_INPUT', `actor names are capitalized words: "${name}"`);
  const clash = VERBS.some((v) => v.words.some((w) => w.toLowerCase() === n.toLowerCase()));
  if (clash || ['then', 'and', 'the', 'it', 'i', 'user'].includes(n.toLowerCase()))
    throw new PbError('E_INPUT', `actor name "${n}" is a sentence keyword`);
  actors.set(n.toLowerCase(), key);
}

export function actorNames(): { name: string; key: string }[] {
  return [...actors].map(([n, key]) => ({ name: n.replace(/\b\w/g, (c) => c.toUpperCase()), key }));
}

export function actorKey(name: string): string | undefined {
  // "I" and a plain "User" are the test's own default actor.
  if (name === 'I' || name === 'User') return 'me';
  return actors.get(name.toLowerCase());
}

/** Third-person form of a verb phrase: click -> clicks, press -> presses, go back -> goes back. */
export function agree(words: string): string {
  const parts = words.split(' ');
  const i = parts[0] === 'double' || parts[0] === 'right' ? 1 : 0;
  const w = parts[i];
  if (w.includes('-')) {
    const [a, b] = w.split('-');
    parts[i] = `${a}-${agree(b)}`;
  } else if (w === 'go') parts[i] = 'goes';
  else if (/[^aeiou]y$/.test(w)) parts[i] = `${w.slice(0, -1)}ies`;
  else if (/(s|sh|ch|x|z)$/.test(w)) parts[i] = `${w}es`;
  else parts[i] = `${w}s`;
  return parts.join(' ');
}

const VERB_WORDS = new Set(
  VERBS.flatMap((v) => v.words.map((w) => w.split(' ')[0].toLowerCase())).concat([
    'end',
    'fail',
    'double',
    'right',
    'reload',
    'refresh',
    'go',
    'upload',
    'track',
  ]),
);

/**
 * The grammar's own symbols, in one place: the parser, the writer, the Workbench blocks and
 * the docs read them from here (also served by phrases.schema).
 */
export const SYMBOLS = {
  /** Ends a phrase where two could run together: `click the "A" Button _ click the "B" Link`. */
  separator: ' _ ',
  /** Quotes around values (also “ ”). */
  quotes: ['"', "'", '“'],
  /** Templates inside values: {{key}}, {{file:key}}, {{$fn(key)}}. */
  template: ['{{', '}}'],
  /** Names an actor: `User Alice clicks ...`; a plain `User` is the test's own. */
  actor: 'User',
} as const;

/**
 * The subject keyword (Dan, 2026-12-02): "User Alice clicks ..." names an actor, the way a quoted
 * name plus a category names an element; it is a context kind of element (a profile with its own
 * browser, settings and login) rather than a node on the page. The name is the capitalized words
 * after "User" ("User Mary Ann"); a plain "User" is the test's own default actor, like "I".
 * Without the keyword a capitalized first word is never taken for an actor, so it stays free for
 * elements, lists and project sentences.
 */
export const ACTOR_KEYWORD = SYMBOLS.actor;

/** A desktop app by name (its window's title or its program), or the desktop itself (taskbar, Start). */
export interface AppRef {
  name?: string;
  desktop?: boolean;
}

/** The error for a user nobody defined, listing the known ones. */
export function unknownUser(words: string): PbError {
  const known = actorNames().map((a) => a.name);
  return new PbError('E_INPUT', `unknown user "${words}"`, {
    possibleCause: known.length
      ? `the user may be misnamed; the known users are ${known.map((k) => `${ACTOR_KEYWORD} ${k}`).join(', ')} (and I / ${ACTOR_KEYWORD} for the test's own)`
      : 'the project may have no users yet (data/users/<name>.yaml or data/users.yaml); a step with no subject needs none',
    candidates: ['I', ACTOR_KEYWORD, ...known.map((k) => `${ACTOR_KEYWORD} ${k}`)],
  });
}

// ---------- custom sentences ----------

export interface CustomStep {
  name: string;
  pattern: RegExp;
  override?: boolean;
}

const custom: CustomStep[] = [];

/** Register a project sentence. The pattern must match a whole phrase. */
export function registerSentence(name: string, pattern: RegExp, opts: { override?: boolean } = {}): void {
  custom.push({
    name,
    pattern: new RegExp(`^(?:${pattern.source})$`, pattern.flags.replace('g', '')),
    override: opts.override,
  });
}

// ---------- splitting ----------

/** The condition as written after "if". */
function conditionText(
  a: Pick<StepAction, 'cond' | 'value' | 'truth' | 'negate' | 'chain' | 'works' | 'verified' | 'able'>,
): string {
  if (a.verified) return `verified ${conditionText({ ...a, verified: false })}`;
  if (a.negate) return `not ${conditionText({ ...a, negate: false })}`;
  if (a.chain)
    return writeParenList(
      a.chain.items.map((x) => conditionText(x)),
      a.chain.by,
    );
  if (a.works) return `${a.able ? 'able to ' : ''}${writeAction(a.works)}`;
  if (a.cond) return writeAction(a.cond).replace(/^ensure\s+/, '');
  const rule = {
    true: '',
    false: ' is false',
    value: ' has a value',
    novalue: ' has no value',
    resolved: ' is fully resolved',
  }[a.truth ?? 'true'];
  const v = a.value ?? '';
  return `${/^\{\{[\s\S]*\}\}$/.test(v) && !v.slice(2, -2).includes('}}') ? v : V(v)}${rule}`;
}

/** One slot per system, written back: `"Meta+A" for Mac, "Control+A" for Windows and Linux`. */
function keysBySystemText(k: KeysBySystem, V: (v: string | undefined) => string): string {
  const name = { mac: 'Mac', windows: 'Windows', linux: 'Linux', otherwise: 'others' } as const;
  const groups = new Map<string, string[]>();
  for (const sys of ['mac', 'windows', 'linux', 'otherwise'] as const)
    if (k[sys] !== undefined) groups.set(k[sys]!, [...(groups.get(k[sys]!) ?? []), name[sys]]);
  return [...groups]
    .map(
      ([keys, systems]) =>
        `${V(keys)} for ${systems.join(systems.length > 2 ? ', ' : ' and ').replace(/, ([^,]+)$/, ' and $1')}`,
    )
    .join(', ');
}

// ---------- parsing ----------

const unq = (s: string) => s.replace(/\\(["'`\\])/g, '$1');

/**
 * An explicit list of elements (Dan, 2026-12-02: no implicit carrying forward): "all of (the "A"
 * Button, the "B" Button)" or "any of (...)". The action or check applies to every item (all) or
 * passes when one item does (any); nothing is guessed from commas outside the parentheses.
 */
export interface ListTarget {
  /** all of, any of, none of (2026-12-04: none of is new); each item keeps its own quantity. */
  quantifier: 'all' | 'any' | 'none';
  items: Target[];
  /**
   * Written as a combined pill (Dan, 2026-12-03, locked): "the "A" Button or the "B" Link" (any:
   * every item is watched at once and the first one ready is used) or "... and ..." (all: each in
   * order, straight after another).
   */
  joined?: 'or' | 'and';
  /** Written as a list in parentheses (Dan, 2026-12-03, locked): (A, B, or C). */
  paren?: boolean;
}

/**
 * A list in parentheses (Dan, 2026-12-03, locked at 15:00): every item followed by a comma, the
 * last introduced by "and" or "or": (6, 5, or 4), (the "Save" Button, or the "OK" Button). Two
 * items may skip the comma: (A or B). Gives undefined when the text is not such a list.
 */
function parenList(src: string): { by: 'and' | 'or'; items: string[] } | undefined {
  const t = src.trim();
  if (!/^\(([\s\S]*)\)$/.test(t) || matchingParen(t) !== t.length - 1) return undefined;
  const inner = t.slice(1, -1);
  const parts = splitTopCommasRaw(inner);
  if (parts.length < 2) {
    const two = /^([\s\S]+?)\s+(and|or)\s+([\s\S]+)$/i.exec(inner);
    if (!two || splitJoinedSafe(inner)) return undefined;
    return { by: two[2].toLowerCase() as 'and' | 'or', items: [two[1].trim(), two[3].trim()] };
  }
  const last = /^(and|or)\s+([\s\S]+)$/i.exec(parts.at(-1)!);
  if (!last)
    throw new PbError('E_INPUT', `the list "${t}" needs "and" or "or" before its last item`, {
      possibleCause: `the last item has no "and" or "or" before it, so the list could mean either (${parts.slice(0, -1).join(', ')}, or ${parts.at(-1)})`,
    });
  return { by: last[1].toLowerCase() as 'and' | 'or', items: [...parts.slice(0, -1), last[2].trim()] };
}

/** Where the bracket opened at 0 closes (quotes skipped). */
function matchingParen(s: string): number {
  let depth = 0;
  let q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '\\') i++;
      else if (c === q) q = '';
      continue;
    }
    if (c === '"' || c === '`' || (c === "'" && /^$|[\s(,]$/.test(s[i - 1] ?? ''))) q = c;
    else if (c === '(') depth++;
    else if (c === ')' && !--depth) return i;
  }
  return -1;
}

function splitJoinedSafe(t: string): boolean {
  try {
    return !!splitJoined(t);
  } catch {
    return false;
  }
}

function target(src: string): Target {
  const t = src.trim();
  const list = /^(all|any|none)\s+of\s+\(([\s\S]*)\)$/i.exec(t);
  if (list) {
    const items = splitTopCommas(list[2]).map((x) => target(x));
    if (!items.length) throw new PbError('E_INPUT', `"${t}" lists nothing`);
    return {
      ...(items[0] as Description),
      list: { quantifier: list[1].toLowerCase() as 'all', items },
    } as Target;
  }
  // A combined pill: "the "A" Button or the "B" Link", "the "A" Box and the "B" Box".
  const joined = splitJoined(t);
  if (joined) {
    const items = joined.parts.map((x) => target(x));
    return {
      ...(items[0] as Description),
      list: { quantifier: joined.by === 'or' ? 'any' : 'all', items, joined: joined.by },
    } as Target;
  }
  // A list in parentheses: (the "Save" Button, or the "OK" Button).
  const pl = !/^\(\/\//.test(t) ? parenList(t) : undefined;
  if (pl) {
    const items = pl.items.map((x) => target(x));
    return {
      ...(items[0] as Description),
      list: { quantifier: pl.by === 'or' ? 'any' : 'all', items, joined: pl.by, paren: true },
    } as Target;
  }
  // Optional parentheses around one element, for clarity: (the "Save" Button).
  if (/^\(([\s\S]*)\)$/.test(t) && !/^\(\/\//.test(t)) return target(t.slice(1, -1));
  return /^it$/i.test(t) ? { it: true } : parseDescription(t);
}

/**
 * " or " / " and " between elements, outside quotes and brackets, where the next part starts an
 * element (the, a, an, @name, it). Mixing or and and in one pill is an error (use all of / any of).
 */
function splitJoined(t: string): { by: 'or' | 'and'; parts: string[] } | undefined {
  const parts: string[] = [];
  const bys = new Set<string>();
  let depth = 0;
  let q = '';
  let start = 0;
  let between = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '\\') i++;
      else if (c === q || (q === '“' && c === '”')) q = '';
      continue;
    }
    if (
      c === '"' ||
      c === '“' ||
      c === '`' ||
      ((c === "'" || c === '~') && /^$|[\s=(,]$/.test(t[i - 1] ?? ''))
    ) {
      q = c;
      continue;
    }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (!depth && /\s/.test(c)) {
      // "between A and B": that "and" belongs to the relation, not a combined pill.
      if (/^\s+between\s/i.test(t.slice(i))) between = true;
      const m = /^\s+(or|and)\s+(?=(?:the|an?)\s|@|it\b)/i.exec(t.slice(i));
      if (m && between && m[1].toLowerCase() === 'and') {
        between = false;
        i += m[0].length - 1;
        continue;
      }
      if (m) {
        parts.push(t.slice(start, i).trim());
        bys.add(m[1].toLowerCase());
        i += m[0].length - 1;
        start = i + 1;
      }
    }
  }
  if (!bys.size) return undefined;
  parts.push(t.slice(start).trim());
  if (bys.size > 1)
    throw new PbError('E_INPUT', `"${t}" mixes "or" and "and"`, {
      possibleCause:
        'this may be because one list cannot mean both "or" and "and" without parentheses (all of (...) / any of (...))',
    });
  return { by: [...bys][0] as 'or' | 'and', parts };
}

/** The list of a target written as "all of (...)" / "any of (...)", if it is one. */
export function listOf(t?: Target): ListTarget | undefined {
  return t && !('it' in t) ? (t as { list?: ListTarget }).list : undefined;
}

/** Top-level comma parts, as written. */
function splitTopCommasRaw(src: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let cur = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      cur += c;
      if (c === '\\') cur += src[++i] ?? '';
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === '`' || (c === "'" && /^$|[\s(,]$/.test(src[i - 1] ?? ''))) quote = c;
    if (c === '(' || c === '{') depth++;
    if (c === ')' || c === '}') depth--;
    if (c === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function splitTopCommas(src: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let cur = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      cur += c;
      if (c === '\\') cur += src[++i] ?? '';
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === '`' || (c === "'" && /^$|[\s(,]$/.test(src[i - 1] ?? ''))) quote = c;
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) {
      if (cur.trim()) out.push(cur.trim().replace(/^and\s+/i, ''));
      cur = '';
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim().replace(/^and\s+/i, ''));
  return out;
}

/** A check written back in its tense, with its window. */
function tensed(text: string, a: StepAction): string {
  if (!a.tense) return text;
  let out = text;
  if (a.tense === 'new') {
    out = out
      .replace(/ is not visible$/, ' has not appeared')
      .replace(/ is visible$/, ' has appeared')
      .replace(/ is not (["'{].*)$/, ' has not become $1')
      .replace(/ is (["'{].*)$/, ' has become $1');
  } else {
    out = out
      .replace(/ is (not )?(\S.*)$/, ' was $1$2')
      .replace(/ does not (contain) (\S.*)$/, ' did not $1 $2')
      .replace(/ contains (\S.*)$/, ' contained $1');
  }
  if (a.within !== undefined) {
    const s = a.within / 1000;
    out +=
      Number.isInteger(s / 60) && s >= 60
        ? ` in the last ${s / 60} minute${s === 60 ? '' : 's'}`
        : ` in the last ${s} second${s === 1 ? '' : 's'}`;
  }
  return out;
}

export const ONLY_IF_RULES = ['non-blank', 'non-null', 'numbers', 'text'];

/**
 * Element type names for the lexicon's parser (G161): the longest known name at the start of the
 * words, capitalised, its plural read as the same type.
 */
export const lexTypes: TypeLookup = (words) => {
  for (let n = Math.min(4, words.length); n >= 1; n--) {
    const typed = words.slice(0, n).join(' ');
    if (!/^[A-Z]/.test(typed)) continue;
    const w = categoryWord(typed);
    if (!w) continue;
    if (!w.plural) return { name: typed.replace(/_/g, ' '), length: n, plural: false };
    const sg = w.singular.split(' ').map((x, i) => (i === 0 ? x[0].toUpperCase() + x.slice(1) : x));
    return { name: sg.join(' '), length: n, plural: true };
  }
  // An unknown capitalised name goes to the Custom * fallback (lexicon row 9), longest first.
  for (let n = Math.min(4, words.length); n >= 1; n--) {
    const typed = words.slice(0, n).join(' ');
    if (!/^[A-Z][\w-]*(?: [A-Z][\w-]*)*$/.test(typed)) continue;
    const one = singularOf(typed);
    const plural = !!one && !one.unsure && one.word !== typed;
    const name = plural ? one!.word : typed;
    if (customCategory(name)) return { name, length: n, plural };
  }
  return undefined;
};

// ---------- writing ----------

/** (A, B, or C); two items: (A or B). */
function writeParenList(items: string[], by: 'and' | 'or'): string {
  if (items.length === 2) return `(${items[0]} ${by} ${items[1]})`;
  return `(${items.slice(0, -1).join(', ')}, ${by} ${items.at(-1)})`;
}

const ORD = (d: Description) => formatDescription(d);
const ORDINAL = (n: number) =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const T = (x?: Target): string => {
  if (!x) return '';
  if ('it' in x) return 'it';
  const list = (x as { list?: ListTarget }).list;
  if (list?.paren)
    return writeParenList(
      list.items.map((i) => T(i)),
      list.joined ?? 'and',
    );
  if (list?.joined) return list.items.map((i) => T(i)).join(` ${list.joined} `);
  if (list) return `${list.quantifier} of (${list.items.map((i) => T(i)).join(', ')})`;
  return ORD(x);
};
/** An element target as a sentence writes it (the "Save" Button, every Row, it). */
export const writeTarget = (x?: Target): string => T(x);
/** A quoted value; templates and pills inside it are written as they are (they are sealed when read). */
const V = (x?: string) => {
  const v = x ?? '';
  if (!/\{\{|\[\[/.test(v)) return quote(v);
  let out = '';
  let i = 0;
  while (i < v.length) {
    const open = v.startsWith('{{', i) ? '{{' : v.startsWith('[[', i) ? '[[' : '';
    if (open) {
      const close = open === '{{' ? '}}' : ']]';
      let depth = 0;
      let j = i;
      for (; j < v.length; j++) {
        if (v.startsWith(open, j)) {
          depth++;
          j++;
        } else if (v.startsWith(close, j)) {
          depth--;
          j++;
          if (!depth) break;
        }
      }
      out += v.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    const c = v[i++];
    out += c === '"' || c === '\\' ? `\\${c}` : c;
  }
  return `"${out}"`;
};
const OPW = (op?: CheckOp) => OPS.find((o) => o.op === (op ?? 'is'))!.words[0];

function secs(ms: number): string {
  if (ms % 60_000 === 0 && ms >= 60_000) return `${ms / 60_000} ${ms === 60_000 ? 'minute' : 'minutes'}`;
  if (ms % 1000 === 0 || ms >= 1000) return `${ms / 1000} ${ms === 1000 ? 'second' : 'seconds'}`;
  return `${ms} ms`;
}

function checkText(a: StepAction): string {
  const t = checkTextPlain(a);
  // Write the compare mode back as its quote style, and the margin.
  // Only the compared values take the style (the value; for a value check the subject too), never
  // an element's name.
  let quoted = t;
  if (a.compare) {
    const spots = [...t.matchAll(/"((?:\\.|[^"\\])*)"/g)];
    const pick = a.expect === 'compare' ? [spots[0], spots.at(-1)] : [spots.at(-1)];
    for (const m of [...new Set(pick)].filter(Boolean).sort((x, y) => y!.index! - x!.index!)) {
      const x = m![1].replace(/\\"/g, '"');
      const w =
        a.compare === 'exact'
          ? `\`${x}\``
          : a.compare === 'letters'
            ? `~${x}~`
            : /'/.test(x)
              ? m![0]
              : `'${x}'`;
      quoted = quoted.slice(0, m!.index!) + w + quoted.slice(m!.index! + m![0].length);
    }
  }
  let plural = listOf(a.target) ? quoted.replace(/\) is /, ') are ') : quoted;
  // More than one element reads as a plural (2026-12-04): Buttons are visible, all Buttons have.
  const tg = a.target && !('it' in a.target) && !listOf(a.target) ? (a.target as Description) : undefined;
  const many =
    !!tg &&
    (tg.plural ||
      tg.quantity === 'no' ||
      (typeof tg.quantity === 'number' && tg.quantity !== 1) ||
      (tg.every && tg.spelling?.article === 'all'));
  if (many && tg) {
    const head = T(tg);
    if (plural.startsWith(head))
      plural =
        head +
        plural
          .slice(head.length)
          .replace(
            /^ (is|has|does|was|exists|contains|had)\b/,
            (_m, v: string) =>
              ` ${({ is: 'are', has: 'have', does: 'do', was: 'were', exists: 'exist', contains: 'contain', had: 'had' } as Record<string, string>)[v]}`,
          );
  }
  return tensed(a.margin !== undefined ? `${plural} within ${a.margin}` : plural, a);
}

function checkTextPlain(a: StepAction): string {
  const not = a.not;
  switch (a.expect) {
    case 'title':
    case 'url': {
      const w = OPW(a.op);
      const n = not
        ? w === 'is'
          ? 'is not'
          : `does not ${w.replace(/s( |$)/, '$1').replace(/^matche$/, 'match')}`
        : w;
      return `the ${a.expect === 'url' ? 'URL' : 'title'} ${n} ${V(a.value)}`;
    }
    case 'count':
      return `${countOf(a.target, T)} ${a.op && a.op !== 'is' ? OPW(a.op) : 'is'} ${a.value}`;
    case 'none':
      return `there is no ${T(a.target).replace(/^the /, '')}`;
    case 'dialog':
      return `the Dialog ${a.op === 'contains' ? 'contains' : 'says'} ${V(a.value)}`;
    case 'resolved':
      return `${V(a.subject)} is ${not ? 'not ' : ''}fully resolved`;
    case 'compare': {
      const num = (side: 'subject' | 'value', x?: string) => (a.numbers?.includes(side) ? (x ?? '') : V(x));
      const left = num('subject', a.subject);
      if (a.op === 'is' && a.value === '') return `${left} is ${not ? 'not ' : ''}empty`;
      const w = OPW(a.op);
      const n = not
        ? w.startsWith('is ')
          ? `is not ${w.slice(3)}`
          : w === 'is'
            ? 'is not'
            : `does not ${w.replace(/^(contain|start|end|match|equal)(e?s)/, '$1')}`
        : w;
      const right = a.valueList
        ? writeParenList(
            a.valueList.values.map((x) => (/^-?\d+(?:\.\d+)?$/.test(x) ? x : V(x))),
            a.valueList.by,
          )
        : num('value', a.value);
      return `${left} ${n} ${right}`;
    }
    case 'options': {
      const list = (a.values ?? []).map((x) => V(x));
      const l = list.length === 1 ? list[0] : writeParenList(list, 'and');
      return `${T(a.target)} ${not ? 'does not have' : 'has'} ${a.exactOptions ? 'exactly ' : ''}the options ${l}`;
    }
    case 'exists':
      return `${T(a.target)} ${not ? 'does not exist' : 'exists'}`;
    case 'contains':
      return `${T(a.target)} ${not ? 'does not contain' : 'contains'} ${V(a.value)}`;
    case 'value':
      return `${T(a.target)} ${not ? 'does not have value' : 'has value'} ${V(a.value)}`;
    case 'shows':
      return `${T(a.target)} ${not ? 'is not' : 'is'} ${V(a.value)}`;
    case 'text': {
      if (a.op && a.op !== 'is') {
        const w = a.op === 'starts' ? 'starts with' : a.op === 'ends' ? 'ends with' : 'matches';
        return `${T(a.target)} ${not ? `does not ${w.replace(/^(start|end|match)(e?s)/, '$1')}` : w} ${V(a.value)}`;
      }
      return `${T(a.target)} ${not ? 'does not have text' : 'has text'} ${V(a.value)}`;
    }
    case 'attribute': {
      const n = /^[a-z][\w:.-]*$/i.test(a.attr ?? '') ? a.attr : V(a.attr ?? '');
      return `${T(a.target)} has ${not ? 'no' : 'the'} ${n} attribute${a.value !== undefined ? ` ${V(a.value)}` : ''}`;
    }
    case 'marker': {
      const word = a.marker === 'warning' ? 'warning' : a.marker === 'info' ? 'info' : 'error';
      const art = a.marker === 'info' ? '' : a.marker === 'warning' ? 'a ' : 'an ';
      return `${T(a.target)} has ${not ? 'no ' : art}${word}${a.value !== undefined ? ` ${V(a.value)}` : ''}`;
    }
    default:
      return `${T(a.target)} is ${not ? 'not ' : ''}${a.expect === 'readonly' ? 'read-only' : a.expect}`;
  }
}

/**
 * What a phrase names explicitly under the hood (call 19, Dan 2026-12-06 01:47): an HTML attribute,
 * a page query (CSS or XPath) or a named selector. Allowed anywhere, human mode included; the blocks
 * tint the phrase and the run log notes it. Undefined for a phrase that names only what a person sees.
 */
export function underTheHood(a: StepAction): string | undefined {
  if (a.expect === 'attribute') return `the ${a.attr} attribute`;
  if (a.verb === 'context' && a.hood) return 'what a person cannot see (an exception to human mode)';
  const ts: Target[] = [];
  if (a.target) ts.push(a.target);
  if (a.to) ts.push(a.to);
  for (const t of ts) {
    if ('it' in t) continue;
    const list = listOf(t)?.items;
    for (const d of (list ?? [t]) as Description[]) {
      if (!d || typeof d !== 'object') continue;
      if (d.selector) return `the named selector @${d.selector}`;
      if (d.custom)
        return `the unknown type "${d.category}" through Custom * (tried as the <${customTagOf(d.category!)}> tag)`;
      if (d.where) return `the page query "${d.where}"`;
    }
  }
  return undefined;
}

/** Write one action in canonical words (with the subject and agreeing verb, if any). */
export function writeAction(a: StepAction): string {
  if (a.nameAs) {
    // The name goes back at the end; parentheses go back round the thing they named.
    const text = writeAction({ ...a, nameAs: undefined });
    const thing = a.lex?.query
      ? lexWriteOperand(a.lex.query)
      : a.target && !('it' in a.target)
        ? writeTarget(a.target)
        : undefined;
    const grouped =
      a.nameAs.whole && thing && text.endsWith(thing) ? `${text.slice(0, -thing.length)}(${thing})` : text;
    return `${grouped} as ${JSON.stringify(a.nameAs.name)}`;
  }
  if (a.saveType) {
    const plain = writeAction({ ...a, saveType: undefined });
    return plain.replace(/^(save\s+(?:"(?:\\.|[^"\\])*"|\{\{[^}]*\}\}|\S+))/, `$1 ${a.saveType}`);
  }
  if (a.repeatTimes !== undefined) {
    const n = a.repeatTimes;
    return `${writeAction({ ...a, repeatTimes: undefined })} ${/^\d+$/.test(n) ? n : V(n)} times`;
  }
  if (a.lex) {
    if (a.verb === 'assert') return `${a.check ?? 'ensure'} ${a.lex.text}`;
    if (a.verb === 'drag' && a.lex.to) return `drag ${a.lex.text} to ${lexWriteOperand(a.lex.to)}`;
    const head = writeAction({ ...a, lex: undefined, noAction: undefined });
    return head.replace(/\bit$|\bit(?=\s)/, a.lex.text);
  }
  if (a.onlyIf) {
    const { onlyIf, ...rest } = a;
    return `${writeAction(rest)} if ${onlyIf}`;
  }
  if (a.inBrowser) {
    const { inBrowser, ...rest } = a;
    const where = inBrowser.owner ? `${inBrowser.owner}'s Browser` : `the ${V(inBrowser.name)} Browser`;
    return `${writeAction(rest)} in ${where}`;
  }
  if (a.inApp) {
    const { inApp, ...rest } = a;
    return `${writeAction(rest)} ${inApp.desktop ? 'on the desktop' : `in the ${V(inApp.name)} App`}`;
  }
  if (a.path) {
    const { path, ...rest } = a;
    return `${writeAction(rest)} ${path === 'horizontal' ? 'horizontally first' : path === 'vertical' ? 'vertically first' : 'straight'}`;
  }
  const body = ((): string => {
    switch (a.verb) {
      case 'group':
        return (a.group ?? []).map((x) => writeAction(x)).join(', ');
      case 'screenshot':
        return `take a screenshot${a.target ? ` of ${writeTarget(a.target)}${a.around !== undefined ? ` with ${a.around} px around it` : ''}` : ''}${a.value !== undefined ? ` as ${V(a.value)}` : ''}`;
      case 'repeat':
        return a.loop
          ? writeLoopHead(a.loop)
          : writeLoopHead({
              kind: 'for',
              need: a.each!.need,
              what: a.each!.what,
              ...(a.each!.as ? { as: a.each!.as } : {}),
            });
      case 'if':
        return `if ${conditionText(a)}`;
      case 'elseif':
        return `else if ${conditionText(a)}`;
      case 'else':
        return 'else';
      case 'navigate':
        return a.place
          ? `navigate to the ${V(a.value)} ${a.place === 'app' ? 'App' : 'Page'}`
          : `navigate to ${V(a.value)}`;
      case 'login':
        return a.place ? `log in to the ${V(a.value)} App` : `log in to ${V(a.value)}`;
      case 'log':
        return `log ${V(a.value)}${a.level && a.level !== 'info' ? ` as ${a.level}` : ''}`;
      case 'return':
        return `return ${V(a.value)}`;
      case 'call':
        return `call ${a.place ? `the ${V(a.value)} Service` : V(a.value)}${a.input !== undefined ? ` with ${V(a.input)}` : ''}${a.passParent ? ' passing the current context' : ''}`;
      case 'back':
        return 'go back';
      case 'forward':
        return 'go forward';
      case 'reload':
        return 'reload the page';
      case 'click':
        if (a.button === 'middle') return `middle-click ${T(a.target)}`;
        if (a.modifiers?.length) return `click ${T(a.target)} holding "${a.modifiers.join('+')}"`;
        return `click ${T(a.target)}`;
      case 'network':
        switch (a.net) {
          case 'answer':
            return `when the page calls ${V(a.value)}, answer with ${a.status ? `status ${a.status}${a.input !== undefined ? ' and ' : ''}` : ''}${a.input !== undefined ? V(a.input) : ''}`;
          case 'block':
            return `block requests to ${V(a.value)}`;
          case 'stop':
            return `stop answering ${V(a.value)}`;
          case 'await':
            return `wait ${a.timeout ? `up to ${secs(a.timeout)} ` : ''}for the request to ${V(a.value)}`;
          default:
            return `go ${a.net}`;
        }
      case 'clock':
        if (a.clock === 'forward') return `move the clock forward ${secs(a.ms!)}`;
        if (a.clock === 'resume') return 'let the clock run';
        return `${a.clock === 'set' ? 'set the clock to' : 'pause the clock at'} ${V(a.value)}`;
      case 'passkey':
        return a.passkey === 'add'
          ? 'add a passkey device to the browser'
          : a.passkey === 'save'
            ? `save the passkeys as ${V(a.saveAs)}${a.saveTo ? ` to the ${a.saveTo === 'parent' ? 'parent step' : a.saveTo}` : ''}`
            : `use the passkeys ${V(a.value)}`;
      case 'download':
        return 'wait for the download';
      case 'clip':
        return `check the clip ${V(a.value)}${a.closeness !== undefined ? ` at least ${Math.round(a.closeness * 100)}% alike` : ''}`;
      case 'frozen':
        return `check the frozen page ${V(a.value)}${a.closeness !== undefined ? ` at least ${Math.round(a.closeness * 100)}% alike` : ''}`;
      case 'browser': {
        const store =
          a.store === 'cookie'
            ? ' cookie'
            : a.store === 'local'
              ? ' local storage'
              : a.store === 'session'
                ? ' session storage'
                : '';
        const site = a.site !== undefined ? ` for ${V(a.site)}` : '';
        if (a.browserOp === 'clear')
          return `clear the browser's ${a.store === 'cookie' ? 'cookies' : a.store === 'local' ? 'local storage' : 'session storage'}`;
        if (a.browserOp === 'save')
          return `save the browser's ${V(a.prop)}${store}${site} as ${V(a.saveAs)}${a.saveTo ? ` to ${SAVE_TARGETS[a.saveTo]}` : ''}`;
        return `set the browser's ${V(a.prop)}${store}${site} to ${V(a.value)}`;
      }
      case 'end':
        if (
          a.endTarget &&
          (a.endTarget !== 'test' ||
            a.outcome === 'soft' ||
            a.force ||
            a.returns !== undefined ||
            a.noCleanup ||
            a.outcome === 'fail')
        )
          return `end ${a.endTarget === 'flow' ? 'this flow' : a.endTarget === 'test' ? 'the test' : V(a.endTarget)}${
            a.outcome === 'fail'
              ? ' as failed'
              : a.outcome === 'soft'
                ? ' as soft failed'
                : a.force
                  ? ' as passed anyway'
                  : ''
          }${a.returns !== undefined ? ` returning ${/^\{\{[\s\S]*\}\}$/.test(a.returns) ? a.returns : V(a.returns)}` : ''}${
            a.value !== undefined ? ` because ${V(a.value)}` : ''
          }${a.noCleanup ? ' without cleanup' : ''}`;
        return a.outcome === 'fail'
          ? `fail the test${a.value !== undefined ? ` with ${V(a.value)}` : ''}`
          : `end the test here${a.value !== undefined ? ` because ${V(a.value)}` : ''}`;
      case 'forget':
        return `forget ${(a.values ?? []).map(V).join(', ')}`;
      case 'track':
        return `track ${a.fromIt ? 'it' : V(a.value)} as ${/^[aeiou]/i.test(a.trackKind ?? '') ? 'an' : 'a'} ${V(a.trackKind)}${a.trackRole ? ` that was ${a.trackRole}` : ''}`;
      case 'mouse':
        if (a.mouse === 'down') return `press the mouse on ${T(a.target)}`;
        if (a.mouse === 'up') return `release the mouse${a.target ? ` on ${T(a.target)}` : ''}`;
        return a.by ? `move the mouse by ${a.by.x}, ${a.by.y}` : `move the mouse to ${T(a.target)}`;
      case 'dblclick':
        return `double click ${T(a.target)}`;
      case 'rightclick':
        return `right click ${T(a.target)}`;
      case 'hover':
        return `hover over ${T(a.target)}`;
      case 'enter':
        return `enter ${V(a.value)} into ${T(a.target)}`;
      case 'paste':
        return `paste ${V(a.value)} into ${T(a.target)}`;
      case 'type':
        return `enter ${V(a.value)}`;
      case 'overwrite':
        return `overwrite ${T(a.target)} with ${V(a.value)}`;
      case 'clear':
        return `clear ${T(a.target)}`;
      case 'select':
        return `select ${(a.values ?? [a.value ?? '']).map(V).join(', ')} from ${T(a.target)}`;
      case 'check':
      case 'uncheck':
        return `${a.verb} ${T(a.target)}`;
      case 'press':
        return `press ${a.keysBySystem ? keysBySystemText(a.keysBySystem, V) : V(a.value)}${a.target ? ` on ${T(a.target)}` : ''}${a.times ? ` ${a.times} times` : ''}`;
      case 'scroll':
        return a.target ? `scroll to ${T(a.target)}` : `scroll ${a.direction} by ${a.amount}`;
      case 'drag':
        return a.by ? `drag ${T(a.target)} by ${a.by.x}, ${a.by.y}` : `drag ${T(a.target)} to ${T(a.to)}`;
      case 'attach':
        if (a.newFile) return `attach a new file ${V(a.value)} with ${V(a.input)} to ${T(a.target)}`;
        return `attach ${V(a.value)} to ${T(a.target)}`;
      case 'wait':
        if (a.stepState)
          return `wait ${a.timeout ? `up to ${secs(a.timeout)} ` : ''}until the ${V(a.value)} step ${
            { finished: 'has finished', running: 'is running', passed: 'has passed', failed: 'has failed' }[
              a.stepState
            ]
          }`;
        if (a.loading) return `wait for loading to finish${a.orTime ? ` or ${secs(a.timeout!)}` : ''}`;
        if (a.ms !== undefined) return `wait ${secs(a.ms)}`;
        // gone comes from the type (a Loading is waited for until it is gone); `to disappear` is
        // dropped (2026-12-12), so nothing is written for it.
        if (a.orTime) return `wait for ${T(a.target)} or ${secs(a.timeout!)}`;
        return `wait ${a.timeout ? `up to ${secs(a.timeout)} ` : ''}for ${T(a.target)}`;
      case 'switch':
        if (a.kind === 'app')
          return a.app?.desktop ? 'switch to the desktop' : `switch to the ${V(a.value)} App`;
        if (a.kind === 'browser')
          return a.index !== undefined
            ? `switch to the ${ORDINAL(a.index)} Browser`
            : a.owner
              ? `switch to ${a.owner}'s Browser`
              : a.tab
                ? `switch to the ${a.tab} Browser`
                : `switch to the ${V(a.value)} Browser`;
        if (a.index !== undefined)
          return `switch to the ${ORDINAL(a.index)} ${a.kind === 'window' ? 'Window' : 'Tab'}`;
        return a.tab
          ? `switch to the ${a.tab} ${a.kind === 'window' ? 'Window' : 'Tab'}`
          : `switch to the ${V(a.value)} ${a.kind === 'window' ? 'Window' : 'Tab'}`;
      case 'close':
        if (a.kind === 'element') return `close ${T(a.target)}`;
        return a.value !== undefined
          ? `close the ${a.index !== undefined ? `${ORDINAL(a.index)} ` : ''}${V(a.value)} ${a.kind === 'window' ? 'Window' : a.kind === 'app' ? 'App' : 'Tab'}`
          : `close the ${a.kind === 'window' ? 'Window' : a.kind === 'browser' ? 'Browser' : a.kind === 'app' ? 'App' : 'Tab'}`;
      case 'expand':
      case 'collapse':
      case 'minimize':
      case 'maximize':
        return `${a.verb} ${T(a.target)}`;
      case 'dialog':
        return `${a.dialog} the ${a.now ? '' : 'next '}Dialog${a.value !== undefined ? ` with ${V(a.value)}` : ''}`;
      case 'open':
        if (a.kind === 'browser')
          return `open a new Browser${a.value !== undefined ? ` as ${V(a.value)}` : ''}${
            a.props?.length ? ` with ${a.props.map(([k, v]) => `${V(k)} ${V(v)}`).join(' and ')}` : ''
          }`;
        if (a.kind === 'element') return `open ${T(a.target)}`;
        return `open the ${V(a.value)} App`;
      case 'context':
        if (a.hood) return 'under the hood';
        if (a.app) return a.app.desktop ? 'on the desktop' : `in the ${V(a.app.name)} App`;
        if (a.contexts)
          return writeParenList(
            a.contexts.items.map((x) => writeAction(x)),
            a.contexts.by,
          );
        return `${a.not ? 'not ' : ''}${a.relation ?? 'in'} ${T(a.target)}`;
      case 'run':
        if (a.atEnd)
          return `when the test ends, run ${a.runs ? `${a.runs} ` : ''}${V(a.value)}${a.input !== undefined ? ` with ${V(a.input)}` : ''}`;
        return `run ${a.runs ? `${a.runs} ` : ''}${V(a.value)}${a.input !== undefined ? ` with ${V(a.input)}` : ''}${
          a.set !== undefined ? ` using the ${V(a.set)} profile` : ''
        }${a.callSettings === 'nested' || a.passParent ? ' passing the current context' : ''}${a.background ? ' in the background' : ''}${
          a.callSettings === 'without' ? ' without my settings' : ''
        }`;
      case 'assert':
        if (a.chain)
          return `${a.check} ${writeParenList(
            a.chain.items.map((x) => conditionText(x)),
            a.chain.by,
          )}`;
        return `${a.check} ${checkText(a)}`;
      case 'save': {
        const what = a.fromIt
          ? ''
          : a.lexValue !== undefined
            ? a.lexValue
            : a.expect === 'count'
              ? countOf(a.target, T)
              : a.target
                ? T(a.target)
                : V(a.value);
        const to = a.saveTo ? ` to ${SAVE_TARGETS[a.saveTo]}` : '';
        const h = a.saveHow;
        if (h?.mode === 'insert') return `insert ${V(a.value)} into ${V(a.saveAs)}${to}`;
        if (h?.mode === 'overwrite') return `overwrite ${V(a.saveAs)} with ${V(a.value)}${to}`;
        if (h?.mode === 'set') return `set ${V(a.saveAs)} to ${V(a.value)}${to}`;
        const mark = h?.constant
          ? ' as a constant'
          : h?.single
            ? ' as a single value'
            : h?.oneEntry
              ? ' as one entry'
              : h?.linked
                ? ' as a linked map'
                : '';
        const secret = `${h?.as ? ` under "${h.as}"` : ''}${h?.secret ? ' as a secret' : ''}`;
        const n =
          h?.keep === undefined
            ? ''
            : h.whenFull === 'error'
              ? ` keeping ${h.keep} at most`
              : ` keeping the ${h.whenFull === 'ignore' ? 'first' : 'last'} ${h.keep}`;
        const only = h?.ignore?.length ? ` keeping ${h.ignore.join(' and ')} only` : '';
        const req = h?.rules?.length ? ` requiring ${h.rules.join(' and ')}` : '';
        return `save ${what ? `${what} ` : ''}as ${V(a.saveAs)}${mark}${secret}${n}${only}${req}${to}`;
      }
      case 'get': {
        const g = a.get!;
        const items = g.items.map((x) =>
          'match' in x
            ? x.pattern === undefined
              ? `the ${V(x.match)} pattern`
              : `${V(x.match)} matching ${V(x.pattern)}`
            : 'property' in x
              ? `the ${V(x.property)} property`
              : `the query ${V(x.query)}`,
        );
        const what = items.length ? items.join(', ') : T(g.from?.target);
        const from =
          items.length && g.from ? ` from ${g.from.target ? T(g.from.target) : V(g.from.value)}` : '';
        const to = a.saveTo ? ` to ${SAVE_TARGETS[a.saveTo]}` : '';
        return `get ${what}${from}${a.saveAs !== undefined ? ` as ${V(a.saveAs)}` : ''}${to}`;
      }
      case 'custom':
        throw new PbError('E_INPUT', 'a custom step is written from its own text');
    }
  })();
  if (!a.actor) return body;
  if (a.actor === 'I') return `I ${body}`;
  const subject = a.actor === ACTOR_KEYWORD ? ACTOR_KEYWORD : `${ACTOR_KEYWORD} ${a.actor}`;
  // Agreement: the verb words (before the first quote or target) take the third-person form.
  const sig = VERBS.flatMap((v) => v.words)
    .sort((x, y) => y.length - x.length)
    .find((w) => body.toLowerCase().startsWith(`${w} `) || body.toLowerCase() === w);
  return sig
    ? `${subject} ${agree(body.slice(0, sig.length))}${body.slice(sig.length)}`
    : `${subject} ${body}`;
}

// ---------- the editor's phrase rows ----------

/**
 * Read a step. The grammar backbone reads it and the binder turns its one reading into the plan
 * (the grammar core, 2026-12-13): what may be written, and what it means, comes from the templates.
 * A sentence the project registered by pattern (registerSentence) still runs when the grammar does
 * not read the line, with a hint to write it as a word of the project's grammar.
 */
export function parseSentence(sentence: string): Plan {
  try {
    return bindLine(sentence, stepEngine());
  } catch (e) {
    const s = sentence.trim().replace(/[.:]$/, '');
    for (const c of custom) {
      const m = c.pattern.exec(s);
      if (m)
        return {
          sentence,
          actions: [
            { verb: 'custom', custom: c.name, args: m.slice(1).map((x) => (x === undefined ? x : unq(x))) },
          ],
          phrases: [{ kind: 'action', text: s }],
          raw: { phrases: [s], joins: [] },
        };
    }
    throw e;
  }
}

// ---------- the phrase table ----------

/**
 * One example of every sentence form the grammar reads, by verb. The Workbench offers these;
 * a test checks that each parses and that writing the parse gives the example back.
 */
/**
 * The phrase table: one example of each form, as the writer writes it.
 */
export const PHRASES: { verb: string; example: string }[] = [
  { verb: 'navigate', example: 'navigate to "https://example.com"' },
  { verb: 'login', example: 'log in to the "CRM" App' },
  { verb: 'log', example: 'log "Order created"' },
  { verb: 'mouse', example: 'press the mouse on the "Handle" Button' },
  { verb: 'screenshot', example: 'take a screenshot as "Cart before checkout"' },
  { verb: 'screenshot', example: 'take a screenshot of the "Total" Section as "The total"' },
  { verb: 'call', example: 'call the "Create order" Service' },
  { verb: 'get', example: 'save every /CASE-\\d+/ Match in "{{email.body}}" as "caseId"' },
  { verb: 'return', example: 'return "{{order.id}}"' },
  { verb: 'back', example: 'go back' },
  { verb: 'forward', example: 'go forward' },
  { verb: 'reload', example: 'reload the page' },
  { verb: 'click', example: 'click the "Save" Button' },
  { verb: 'dblclick', example: 'double-click the "Row 1" Cell' },
  { verb: 'rightclick', example: 'right-click the "File" Link' },
  { verb: 'hover', example: 'hover over the "Menu" Button' },
  { verb: 'enter', example: 'enter "text" into the "Name" Textbox' },
  { verb: 'paste', example: 'paste "a long text" into the "Notes" Textbox' },
  { verb: 'type', example: 'enter "hello"' },
  { verb: 'overwrite', example: 'set the "Name" Textbox to "text"' },
  { verb: 'clear', example: 'clear the "Name" Textbox' },
  { verb: 'select', example: 'select "Large" from the "Size" Dropdown' },
  { verb: 'press', example: 'press "Enter"' },
  { verb: 'scroll', example: 'scroll down by 600' },
  { verb: 'scroll', example: 'scroll to the "Footer" Heading' },
  { verb: 'drag', example: 'drag the "Card 1" Item to the "Done" Region' },
  { verb: 'attach', example: 'attach "file.pdf" to the "Upload" Button' },
  { verb: 'wait', example: 'wait for 2 seconds' },
  { verb: 'wait', example: 'wait for the "Saved" Text' },
  { verb: 'switch', example: 'switch to the new Tab' },
  { verb: 'close', example: 'close the Tab' },
  { verb: 'expand', example: 'expand the "Details" Section' },
  { verb: 'collapse', example: 'collapse the "Details" Section' },
  { verb: 'minimize', example: 'minimize the "Chat" Window' },
  { verb: 'maximize', example: 'maximize the "Chat" Window' },
  { verb: 'dialog', example: 'accept the Dialog' },
  { verb: 'open', example: 'open the "Notepad" App' },
  { verb: 'clip', example: 'ensure the "Checkout" Clip likeness is at least 80' },
  { verb: 'frozen', example: 'ensure the "Receipt" Frozen Page likeness is at least 70' },
  { verb: 'browser', example: 'set the Browser "Screen size" setting to "375x812"' },
  { verb: 'context', example: 'in the "Orders" Table, click the 2nd "View" Link' },
  { verb: 'run', example: 'run "checkout.payByCard"' },
  { verb: 'assert', example: 'ensure the "Save" Button is visible' },
  { verb: 'save', example: 'save the "Total" Text as "total"' },
  { verb: 'press', example: 'press "Enter" on the "Search" Textbox' },
  { verb: 'press', example: 'press "Tab" 3 times' },
  { verb: 'press', example: 'press "Control[A C]" on the "Notes" Textbox' },
  { verb: 'press', example: 'press "Select all"' },
  { verb: 'press', example: "press 'Mac: Meta+A; Windows, Linux: Control+A'" },
  { verb: 'press', example: 'press "Control+Shift[ArrowLeft ArrowLeft]"' },
  { verb: 'click', example: 'shift-click the "Row 3" Cell' },
  { verb: 'click', example: 'middle-click the "Docs" Link' },
  { verb: 'mouse', example: 'release the mouse on the "Bin" Region' },
  { verb: 'mouse', example: "move the mouse by '40, 0'" },
  { verb: 'drag', example: 'drag the "Slider" Slider by \'40, 0\'' },
  { verb: 'network', example: 'answer "/api/orders" with "{{orders}}"' },
  { verb: 'network', example: 'answer "/api/pay" with a "500" status' },
  { verb: 'network', example: 'block requests to "analytics"' },
  { verb: 'network', example: 'stop answering "/api/orders"' },
  { verb: 'network', example: 'go offline' },
  { verb: 'network', example: 'wait for the "/api/save" Request' },
  { verb: 'clock', example: 'set the Clock to "2026-01-01T09:00:00"' },
  { verb: 'clock', example: 'advance the Clock by 2 minutes' },
  { verb: 'clock', example: 'resume the Clock' },
  { verb: 'passkey', example: 'add a Passkey to the Browser' },
  { verb: 'passkey', example: 'save the Passkeys as "keys"' },
  { verb: 'passkey', example: 'use the "{{keys}}" Passkeys' },
  { verb: 'download', example: 'wait for the Download' },
  { verb: 'end', example: 'pass the test with "the feature is off"' },
  { verb: 'end', example: 'fail the test with "the order was not created"' },
  { verb: 'forget', example: 'forget "token" and "orderId"' },
  { verb: 'track', example: 'track "{{orderId}}" under "order" that was created' },
  { verb: 'track', example: 'track it under "case"' },
  { verb: 'attach', example: 'attach a new "notes.txt" File containing "{{notes}}" to the "Upload" Button' },
  { verb: 'select', example: 'select "Red" and "Blue" from the "Colors" Listbox' },
  { verb: 'wait', example: 'until the "Loading" Text is not displayed then wait for 1 second' },
  {
    verb: 'wait',
    example:
      'until the "Report" Link is visible, or the Step duration is greater than 2 minutes then wait for 1 second',
  },
  { verb: 'wait', example: 'wait for the Loading' },
  { verb: 'wait', example: 'wait for the "Done" Text or 20 seconds' },
  {
    verb: 'hover',
    example: 'hover over the "File" Menu Item; hover over the "Export" Menu Item; click the "PDF" Menu Item',
  },
  {
    verb: 'hover',
    example:
      'hover over the "File" Menu Item -> hover over the "Export" Menu Item -> click the "PDF" Menu Item',
  },
  { verb: 'hover', example: 'horizontally hover over the "Export" Menu Item' },
  { verb: 'drag', example: 'vertically drag the "Card" Item to the "Done" List' },
  { verb: 'wait', example: 'wait for the "Saved" Text or the "Error" Text' },
  { verb: 'click', example: 'click the "Accept" Button or the "OK" Button' },
  { verb: 'click', example: 'click the "Gift wrap" Checkbox and the "Express" Checkbox' },
  { verb: 'switch', example: 'switch to the previous Tab' },
  { verb: 'switch', example: 'switch to the "Checkout" Tab' },
  { verb: 'switch', example: 'switch to the 2nd Tab' },
  { verb: 'open', example: 'open a new Browser' },
  { verb: 'open', example: 'open a new Browser as "Admin"' },
  { verb: 'switch', example: 'switch to the "Admin" Browser' },
  { verb: 'switch', example: 'switch to the previous Browser' },
  { verb: 'switch', example: 'switch to the 2nd Browser' },
  { verb: 'switch', example: 'switch to the "Alice" Browser' },
  { verb: 'close', example: 'close the Browser' },
  { verb: 'switch', example: 'switch to the "Calculator" App' },
  { verb: 'switch', example: 'switch to the Root Context' },
  { verb: 'context', example: 'in the "Calculator" App, click the "Seven" Button' },
  { verb: 'context', example: 'in the Root Context, click the "Start" Button' },
  { verb: 'click', example: 'click the "Seven" Button in the "Calculator" App' },
  { verb: 'close', example: 'close the App' },
  { verb: 'close', example: 'close the "Notepad" App' },
  { verb: 'dialog', example: 'answer "Ava" to the Dialog' },
  { verb: 'if', example: 'if the "Accept cookies" Button is visible then click it' },
  { verb: 'repeat', example: 'for every "Order" Row, click it' },
  { verb: 'repeat', example: '3 times, click the "Add" Button' },
  {
    verb: 'repeat',
    example:
      'until the "Done" Text is visible, or the Step round is greater than 5 then click the "Next" Button',
  },
  { verb: 'click', example: 'click the "Add" Button 3 times' },
  { verb: 'click', example: 'click the 2nd Cell in every Row' },
  {
    verb: 'wait',
    example:
      'until the "Done" Text is visible, or the Step duration is greater than 20 seconds then wait for 1 second',
  },
  { verb: 'assert', example: 'ensure the Row has no Checkbox that is not checked' },
  { verb: 'assert', example: 'ensure Checkbox #2 is checked' },
  {
    verb: 'if',
    example:
      'if the "Plan" Text is "Pro" then click the "Upgrade" Link, else if "{{trial}}" then click the "Extend" Link, else click the "Buy" Button',
  },
  {
    verb: 'if',
    example:
      'click the "Menu" Button, then if "{{note}}" has a value then enter "{{note}}" into the "Note" Textbox',
  },
  { verb: 'dialog', example: 'dismiss the Dialog' },
  { verb: 'click', example: 'click every "Remove" Button' },
  { verb: 'click', example: 'click the Button starting with "Sav"' },
  { verb: 'assert', example: 'verify the "Total" Text contains "12"' },
  { verb: 'assert', example: 'ensure the "Total" Text is "$12.50"' },
  { verb: 'assert', example: 'ensure the "Total" Text starts with "$"' },
  { verb: 'assert', example: 'ensure the "Name" Textbox is "Ada"' },
  { verb: 'assert', example: 'ensure the "Email" Textbox has an "is required" error' },
  { verb: 'assert', example: 'ensure the "Email" Textbox has no error' },
  { verb: 'assert', example: 'ensure the "Name" Textbox "value" attribute is "Ada"' },
  { verb: 'assert', example: 'ensure the "Save" Button has no "data-busy" attribute' },
  { verb: 'assert', example: 'ensure the "Name" Textbox has a warning' },
  { verb: 'assert', example: 'ensure the "Password" Textbox has a "8 letters" info' },
  { verb: 'assert', example: 'ensure the "Error" Text is not visible' },
  { verb: 'assert', example: 'ensure the "Saved" Text was visible' },
  { verb: 'assert', example: 'ensure the "Saved" Text is visible' },
  { verb: 'assert', example: 'in the last 5 seconds, ensure the "Error" Text was not visible' },
  { verb: 'assert', example: 'ensure the "Status" Text is "Done"' },
  { verb: 'assert', example: 'ensure the "Name" Textbox was "Ada"' },
  { verb: 'assert', example: 'ensure the "Panel" Button is expanded' },
  { verb: 'assert', example: 'ensure the "Draft" Text exists' },
  { verb: 'assert', example: 'ensure the "Cart" Region does not contain "pen"' },
  { verb: 'assert', example: 'ensure the title is "Shop"' },
  { verb: 'assert', example: 'verify the url contains "/cart"' },
  { verb: 'assert', example: 'ensure the Rows count in the "Orders" Table is 3' },
  { verb: 'assert', example: 'ensure no "Error" Texts exist' },
  { verb: 'assert', example: 'ensure "{{total}}" equals "12.50"' },
  { verb: 'assert', example: 'ensure "{{count}}" is greater than "3"' },
  { verb: 'assert', example: 'ensure the Dialog is "Saved"' },
  { verb: 'run', example: 'run "Sign in" passing "{{users.admin}}"' },
  { verb: 'run', example: 'run "Upload" in the background' },
  { verb: 'run', example: 'run "Greet" with its own settings' },
  { verb: 'run', example: 'run "Greet" passing the current context' },
  { verb: 'run', example: 'run "Delete the order" when the test ends passing "{{order}}"' },
  { verb: 'wait', example: 'wait for the "Upload" Step that is finished' },
  {
    verb: 'wait',
    example:
      'until the "Report" Step is passed, or the Step duration is greater than 2 minutes then wait for 1 second',
  },
  { verb: 'save', example: 'save "Ada" as "name"' },
  { verb: 'save', example: 'save it as "total"' },
  { verb: 'get', example: 'save every /CASE-\\d+/ Match in "{{email.body}}" as "caseId"' },
  { verb: 'get', example: 'save every \'**.email\' Data in "{{inbox}}" as "mails"' },
  { verb: 'get', example: 'save every \'users[active].name\' Data in "{{data}}" as "names"' },
  { verb: 'get', example: 'get every Row in the "Orders" Table as "rows"' },
  { verb: 'save', example: 'save the "Order ID" Text to the test as "id"' },
  { verb: 'save', example: 'save the Rows count in the "Orders" Table as "rows"' },
  { verb: 'save', example: 'save "{{rows}}" kept whole as "rows"' },
  { verb: 'save', example: 'save "{{env}}" to the run kept constant as "baseEnv"' },
  { verb: 'save', example: 'save the "Total" Text keeping numbers only as "totals"' },
  { verb: 'save', example: 'insert "Ada" into "order.names"' },
  { verb: 'save', example: 'set "orderId" to "O-1"' },
  { verb: 'save', example: 'set "users[role=\'admin\'].status" to "active"' },
];

/** The phrase table plus the project's own sentences (defineStep patterns). */
export function phraseTable(): { verb: string; example: string; custom?: boolean }[] {
  return [
    ...PHRASES,
    ...custom.map((c) => ({ verb: 'custom', example: c.name.replace(/^custom:/, ''), custom: true })),
  ];
}

/** One line of help for each action, shown by the Workbench's info icons and to agents. */
export const VERB_HELP: Record<string, string> = {
  clip: 'Compare the screen now with a clip (a stretch of an earlier run kept in clips/): by structure (the same controls and key text) and by picture; says how alike, in parts, and what is missing or new.',
  frozen:
    'Compare the page now with its saved copy by meaning (the same controls, labels and key text in about the same order); the first run saves it. Steps nested under it run only when it holds.',
  browser:
    'The browser\'s properties: set its "Screen size", "Colour scheme", "Location" and more (Device, Time zone and Language only when it opens), and its storage: set, save or clear a cookie, local storage or session storage.',
  navigate: 'Open a URL, or a named App or Page from the data tree, in the current browser.',
  login: 'Log in to a named App with its login steps, as the current user.',
  log: 'Write a message to the run log at a level; an error-level log fails the step.',
  call: 'Run a service call (HTTP, SOAP, GraphQL or a database) defined in data/calls.',
  return: "Stop the sentence and hand back a value: the step's $RETURN.",
  reload: 'Reload the current page.',
  back: "Go back to the previous page in the browser's history.",
  forward: "Go forward to the next page in the browser's history.",
  click: 'Click an element.',
  dblclick: 'Double-click an element.',
  rightclick: 'Right-click an element.',
  hover: 'Move the mouse over an element.',
  enter: 'Type text into a field, replacing what is there.',
  paste: 'Paste text into a field in one go, as a person pasting from the clipboard.',
  type: 'Type text key by key into a field, after what is there.',
  overwrite: 'Replace the text of a field, or a saved value with a new one.',
  clear: 'Empty a field.',
  select: 'Pick an option in a dropdown or list.',
  check: 'Tick a checkbox or switch on.',
  uncheck: 'Untick a checkbox or switch off.',
  press: 'Press a key or a key combination.',
  scroll: 'Scroll the page or an element.',
  drag: 'Drag one element onto another.',
  attach: 'Attach a file to a file input.',
  wait: 'Wait for a time, or until an element reaches a state.',
  switch: 'Switch to another tab, window or browser.',
  close: 'Close a tab, window or browser, or an element (its type says how); it ends hidden.',
  expand: 'Expand an element (its type says how; a disclosure is clicked open); it ends expanded.',
  collapse: 'Collapse an element (its type says how; a disclosure is clicked shut); it ends collapsed.',
  minimize:
    'Minimize a window or panel (its type says how; its Minimize button by default); it ends minimized.',
  maximize:
    'Maximize a window or panel (its type says how; its Maximize button by default); it ends maximized.',
  dialog:
    'Accept or dismiss the dialog that is open, or the one the phrase before opens; answer a prompt with text.',
  open: 'Open a browser for a user ("in Alice\'s Browser"), a desktop app, or an element (its type says how; a dialog is shown, a disclosure opened); an element ends visible.',
  context: 'Run the following steps inside a frame or region.',
  run: 'Run a named step or flow.',
  mouse: 'Press the mouse down on an element, release it, or move it (to an element or by an offset).',
  network:
    "Answer the page's requests with a value or a status, block them, go offline, or wait for a request.",
  clock: "Control the page's clock: set it to a time, pause it, move it forward, let it run.",
  passkey:
    'Passkeys without hardware (Chromium): add a virtual passkey device to the browser, save its passkeys, or use saved ones in another test.',
  download: 'Wait for the download the phrase before starts, and keep the file.',
  end: 'End the test here as passed (later steps are skipped), or fail it with a message.',
  forget: 'Forget saved values: the names are gone from the test (and its history).',
  screenshot:
    'Take a screenshot with a caption; the captioned screenshots of a run make its illustrated report.',
  assert: 'Check something: an element state, a text, or two values compared.',
  save: 'Save a value under a name (history, one entry or a constant), to the step, test or run.',
  get: 'Collect matches, properties or query results from text, data or elements; each list is saved under its own name.',
};

/**
 * What every step's record holds (Dan, 2026-12-03, locked), in the words blocks show: the same
 * base fields for every step. Error kinds are a fixed list.
 */
export const RECORD_BASE: { field: string; label: string; help: string }[] = [
  { field: '$status', label: 'status', help: 'running, passed, soft-failed, failed or skipped' },
  {
    field: '$passed',
    label: 'passed',
    help: 'true when it ran to the end with no error and no soft failure inside',
  },
  { field: '$runs', label: 'runs', help: 'how many times it ran, from 1' },
  { field: '$RETURN', label: 'result', help: 'what it returned (see its action for the shape)' },
  { field: '$error.message', label: 'error message', help: 'why it failed' },
  {
    field: '$error.kind',
    label: 'error kind',
    help: 'not-found, not-visible, not-enabled, covered, timed-out, check-failed or error',
  },
  { field: '$error.soft', label: 'error was soft', help: 'true when only soft failures happened' },
];
export const ERROR_KINDS = [
  'not-found',
  'not-visible',
  'not-enabled',
  'covered',
  'timed-out',
  'check-failed',
  'error',
];

/** What each action returns (its result's shape), next to its help: one schema for every surface. */
export const VERB_RESULT: Record<string, { shape: string; fields?: string[] }> = {
  click: { shape: 'the element', fields: ['name', 'role', 'text'] },
  enter: { shape: 'the element', fields: ['name', 'role', 'value'] },
  select: { shape: 'the element', fields: ['name', 'role', 'value'] },
  check: { shape: 'the element', fields: ['name', 'role', 'checked'] },
  assert: { shape: 'true or false' },
  save: { shape: 'what it saved' },
  get: { shape: 'a list of what it collected' },
  call: { shape: 'the response', fields: ['status', 'body', 'headers'] },
  run: { shape: "the flow's or test's return value" },
  return: { shape: 'the value handed back' },
  navigate: { shape: 'the address', fields: ['url', 'title'] },
};

/** The schema the Workbench builds its blocks from. */
export function schema() {
  return {
    verbs: VERBS.map((v) => ({
      ...v,
      help: VERB_HELP[v.verb],
      ...(VERB_RESULT[v.verb] ? { result: VERB_RESULT[v.verb] } : {}),
    })),
    record: RECORD_BASE,
    errorKinds: ERROR_KINDS,
    browserProps: BROWSER_PROPS.map((p) => ({
      name: p.names[0],
      names: p.names,
      openOnly: !!p.openOnly,
      help: p.help,
    })),
    states: CHECK_STATES,
    ops: OPS,
    saveTargets: SAVE_TARGETS,
    symbols: SYMBOLS,
    actors: actorNames(),
    phrases: phraseTable(),
  };
}
