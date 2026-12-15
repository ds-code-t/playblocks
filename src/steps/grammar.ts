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
  LOOP_START,
  parseLoopHead,
  parseQuery as lexParseQuery,
  writeOperand as lexWriteOperand,
  parseWaitUntil,
  singularOf,
  type TypeLookup,
  writeLimits,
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
  /** wait until <claim> (batch 28): blocks and checks again and again; with an or limit it ends quietly. */
  until?: string;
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

/** Base form of an agreeing verb phrase (clicks -> click), or undefined if it does not agree. */
function disagree(phrase: string): string | undefined {
  const parts = phrase.split(' ');
  const i = /^(double|right)$/i.test(parts[0]) ? 1 : 0;
  const w = parts[i];
  if (!w) return undefined;
  let base: string | undefined;
  if (/-/.test(w)) {
    const [a, b] = w.split('-');
    const bb = disagree(b);
    base = bb ? `${a}-${bb}` : undefined;
  } else if (/^goes$/i.test(w)) base = 'go';
  else if (/[^aeiou]ies$/i.test(w)) base = `${w.slice(0, -3)}y`;
  else if (/(s|sh|ch|x|z)es$/i.test(w)) base = w.slice(0, -2);
  else if (/[^s]s$/i.test(w)) base = w.slice(0, -1);
  if (!base) return undefined;
  parts[i] = base;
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

/** "switch to Alice's Browser", "in User Mary Ann's Browser": the browser a user opened. */
const BROWSER_OF = /^(?:switch\s+to|in)\s+(?:User\s+)?([A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)'s\s+browser$/i;

/** Split off a leading subject ("User Alice clicks ..." / "I click ..."): the actor and the rest in base form. */
function subjectOf(raw: string): { actor?: string; rest: string } {
  const s = raw.trim();
  if (/^I\s/.test(s)) return { actor: 'I', rest: s.slice(2).trim() };
  const m = new RegExp(`^${ACTOR_KEYWORD}((?:\\s+[A-Z][\\w-]*)*)\\s+(.+)$`).exec(s);
  if (!m) return { rest: s };
  const words = m[1].trim();
  const after = m[2];
  const base = (rest: string) => {
    const b = disagree(rest);
    return b && VERB_WORDS.has(b.split(' ')[0].toLowerCase()) ? b : rest;
  };
  if (!words) return { actor: ACTOR_KEYWORD, rest: base(after) };
  // The longest registered name the capitalized words start with ("User Mary Ann Smith clicks").
  const names = [...actors.keys()].sort((a, b) => b.length - a.length);
  for (const n of names) {
    const lw = words.toLowerCase();
    if (lw === n || lw.startsWith(`${n} `)) {
      const extra = words.slice(n.length).trim();
      return { actor: words.slice(0, n.length), rest: base(`${extra ? `${extra} ` : ''}${after}`) };
    }
  }
  // Users are data (users/alice.yaml): a name nobody registered yet is all the capitalized words.
  // Whether that user exists is checked when the step runs (keyOf), against the data.
  return { actor: words, rest: base(after) };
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

/**
 * Split a sentence into phrases at " _ ", ", then", " then", " and then", " and <verb>", and a bare
 * "," before a verb or a subject, outside quotes. Returns the phrases and the joiners as typed.
 */
const CONTEXT_START =
  /^\s*(?:under\s+the\s+hood\b|(?:not\s+)?(?:in|over|above|below|near|next\s+to|after|before|left\s+of|right\s+of)\s)/i;

export function splitWithJoins(sentence: string): { phrases: string[]; joins: string[] } {
  const phrases: string[] = [];
  const joins: string[] = [];
  let cur = '';
  let i = 0;
  const s = sentence;
  const startsPhrase = (rest: string) => {
    const w = /^\s*([A-Za-z][\w-]*)/.exec(rest)?.[1];
    if (!w) return false;
    if (VERB_WORDS.has(w.toLowerCase()) || w === 'I' || w === ACTOR_KEYWORD) return true;
    if (/^for$/i.test(w)) return LOOP_START.test(rest);
    return /^(ensure|verify|save|if|else|repeat)$/i.test(w) || /^(ensure|verify|save)/i.test(w);
  };
  // A phrase with no verb of its own after a comma carries the verb before it (Dan, 2026-12-03,
  // locked): "ensure the "Terms" Checkbox is checked, the "Pay" Button is enabled".
  const startsTarget = (rest: string) =>
    /^\s*(?:the|a|an|all\s+of|any\s+of|none\s+of|every|no)\s/i.test(rest) && !startsPhrase(rest);
  let depth = 0;
  let quote = '';
  while (i < s.length) {
    const c = s[i];
    if (c === '\\' && quote) {
      cur += c + (s[i + 1] ?? '');
      i += 2;
      continue;
    }
    if (quote) {
      cur += c;
      if (c === quote || (quote === '“' && c === '”')) quote = '';
      i++;
      continue;
    }
    // A ' opens a quote only at a word start, so "doesn't" and "O'Brien" stay words.
    if (
      c === '"' ||
      c === '“' ||
      c === '`' ||
      ((c === "'" || c === '~') && /^$|[\s=(,]$/.test(s[i - 1] ?? ''))
    ) {
      quote = c;
      cur += c;
      i++;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    if (depth) {
      cur += c;
      i++;
      continue;
    }
    const rest = s.slice(i);
    // " _ " (an underscore with spaces around it) always ends a phrase: a separator for when two
    // phrases could run together. It is kept as the joiner, so the sentence is written back as typed.
    // ";" is the chained joiner (Dan, 2026-12-03, locked): the next phrase runs at once, with no
    // pause and focus kept where it is.
    // "->" is the arrow joiner (Dan, 2026-12-05, locked): the most immediate, one unbroken gesture
    // with nothing at all between the phrases (no pause, no focus change, no hooks).
    const arrow = /^\s*->\s*/.exec(rest);
    if (arrow && cur.trim()) {
      phrases.push(cur.trim());
      joins.push(arrow[0]);
      cur = '';
      i += arrow[0].length;
      continue;
    }
    const chain = /^\s*;\s*/.exec(rest);
    if (chain && cur.trim()) {
      phrases.push(cur.trim());
      joins.push(chain[0]);
      cur = '';
      i += chain[0].length;
      continue;
    }
    // "repeat for every <what>: ..." (Dan, 2026-12-03, locked): the colon ends the repeat phrase and
    // makes the item the context. Outside {{ }} only, so a map's colons stay where they are.
    const colon = /^:\s+/.exec(rest);
    // A colon after a phrase that finds something (Dan, voice, 2026-12-04 13:48, locked): a context
    // phrase or a repeat over elements passes what it found as the context of what follows.
    if (
      colon &&
      (/^\s*repeat\b/i.test(cur) || LOOP_START.test(`${cur} `) || CONTEXT_START.test(cur)) &&
      (cur.match(/\{\{/g) ?? []).length === (cur.match(/\}\}/g) ?? []).length
    ) {
      phrases.push(cur.trim());
      joins.push(colon[0]);
      cur = '';
      i += colon[0].length;
      continue;
    }
    const sep = /^\s+_\s+/.exec(rest);
    if (sep && cur.trim()) {
      phrases.push(cur.trim());
      joins.push(sep[0]);
      cur = '';
      i += sep[0].length;
      continue;
    }
    const m = /^(,\s*and then\s+|,\s*then\s+|\s+and then\s+|\s+then\s+|,\s*and\s+|\s+and\s+|,\s*)/i.exec(
      rest,
    );
    if (m && cur.trim()) {
      const after = rest.slice(m[0].length);
      const isThen = /then/i.test(m[0]);
      const isComma = /^,\s*$/.test(m[0]);
      const isAnd = /and\s+$/i.test(m[0]) && !isThen;
      // "then" always splits; "and" and a bare comma only before a new phrase.
      // (get lists what it collects with commas: "get "ref" matching "...", the "caseId" pattern".)
      const carries = isComma && startsTarget(after) && !/^\s*get\s/i.test(cur);
      if (isThen || ((isAnd || isComma) && startsPhrase(after)) || carries) {
        // A leading context line ("in the X Table, click ...") also splits at its comma.
        phrases.push(cur.trim());
        joins.push(m[0]);
        cur = '';
        i += m[0].length;
        continue;
      }
    }
    cur += c;
    i++;
  }
  if (quote) throw new PbError('E_INPUT', `unclosed quote in "${sentence}"`);
  if (cur.trim()) phrases.push(cur.trim());
  // "when the test ends, run ..." is one phrase.
  for (let k = 0; k < phrases.length - 1; k++)
    if (/^when\s+the\s+test\s+ends$/i.test(phrases[k])) {
      phrases.splice(k, 2, `${phrases[k]}${joins[k]}${phrases[k + 1]}`);
      joins.splice(k, 1);
    }
  // "else click ...": the else marker and its first phrase are two parts.
  for (let k = 0; k < phrases.length; k++) {
    const e = /^(else)\s+(?!if\b)(\S[\s\S]*)$/i.exec(phrases[k]);
    if (e && startsPhrase(e[2])) {
      phrases.splice(k, 1, e[1], e[2]);
      joins.splice(k, 0, ' ');
    }
  }
  return { phrases, joins };
}

/** "Shift+Control" or "shift-ctrl" -> Playwright's modifier names. */
function modifiersOf(t: string): string[] {
  const names: Record<string, string> = {
    shift: 'Shift',
    control: 'Control',
    ctrl: 'Control',
    alt: 'Alt',
    option: 'Alt',
    meta: 'Meta',
    command: 'Meta',
    cmd: 'Meta',
  };
  return t
    .split(/[+\s-]+/)
    .filter(Boolean)
    .map((k) => {
      const n = names[k.toLowerCase()];
      if (!n)
        throw new PbError('E_INPUT', `"${k}" is not a key that can be held for a click`, {
          possibleCause:
            'the held key may be one that cannot be held for a click (only Shift, Control, Alt and Meta can)',
        });
      return n;
    });
}

/** The condition of an inline if: a value read by a rule, or a check phrase. */
function parseCondition(
  c: string,
): Pick<StepAction, 'cond' | 'value' | 'truth' | 'negate' | 'chain' | 'works' | 'verified' | 'able'> {
  const t = c.trim();
  // The failure-mode slot inside a condition (held 2026-12-11 09:44): able to is the try mode (the
  // step is attempted, and a failure gives false); verified is the verify mode (a condition that
  // does not hold is also recorded as a soft failure). ensure is not read here: it stops the flow,
  // so it could never give false.
  const able = /^able\s+to\s+([\s\S]+)$/i.exec(t);
  if (able) return { works: parsePhrase(able[1].trim()), able: true };
  const verified = /^verified\s+([\s\S]+)$/i.exec(t);
  if (verified) return { ...parseCondition(verified[1]), verified: true };
  // "not" flips a true-or-false value (Dan, 2026-12-03, locked).
  const not = /^not\s+([\s\S]+)$/i.exec(t);
  if (not) {
    const inner = parseCondition(not[1]);
    return { ...inner, negate: !inner.negate };
  }
  // A chain in parentheses: (the "A" Button is visible, or {{x}} is true).
  const chain = parenList(t);
  if (chain) return { chain: { by: chain.by, items: chain.items.map((x) => parseCondition(x)) } };
  // A step as a condition (held 2026-12-12 03:18 to 03:20): it runs for real and its result is the
  // condition (its returned value, else true); `if able to <step>` is the one that catches a failure.
  const w = /^([A-Za-z][\w-]*)/.exec(t)?.[1]?.toLowerCase();
  if (w && VERB_WORDS.has(w) && !/^(ensure|verify)$/.test(w)) return { works: parsePhrase(t) };
  const rules: [RegExp, NonNullable<StepAction['truth']>][] = [
    [/\s+is\s+true$/i, 'true'],
    [/\s+is\s+false$/i, 'false'],
    [/\s+has\s+a\s+value$/i, 'value'],
    [/\s+has\s+no\s+value$/i, 'novalue'],
    // provisional P10: "if {{x}} exists" is the explicit form of a value as a condition.
    [/\s+exists$/i, 'value'],
    [/\s+is\s+fully\s+resolved$/i, 'resolved'],
  ];
  // A value on its own ({{loggedIn}}, "{{x}}"), optionally with a rule after it.
  for (const [re, truth] of [...rules, [/$/, 'true'] as [RegExp, NonNullable<StepAction['truth']>]]) {
    const head = t.replace(re, '');
    if (head === t && truth !== 'true') continue;
    if (/^\u0002\d+\u0002$/.test(head) || /^"[^"]*"$/.test(head) || /^\{\{[\s\S]*\}\}$/.test(head))
      return { value: head.replace(/^"([\s\S]*)"$/, '$1'), truth };
  }
  let a: StepAction;
  try {
    a = parsePhrase(`ensure ${t}`);
  } catch (e) {
    const err = e as PbError;
    throw new PbError(err.code ?? 'E_INPUT', `in the condition "if ${t}": ${err.message}`, {
      possibleCause:
        err.possibleCause ??
        'what follows "if" is neither a check (if the "Accept" Button is visible, ...) nor a value (if {{x}}, ...)',
      candidates: err.candidates,
    });
  }
  if (a.verb !== 'assert')
    throw new PbError('E_INPUT', `can't read the condition "if ${t}"`, {
      possibleCause:
        'this may be because what follows "if" is neither a check (if the "Cookie" Banner is visible, ...) nor a value (if {{loggedIn}}, ...)',
    });
  return { cond: a };
}

/** A claim read as an if's condition (repeat until|while, wait until; batch 28). */
export function parseConditionAction(c: string): StepAction {
  return { verb: 'if', ...parseCondition(c) };
}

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

/** Split a sentence into phrases (see splitWithJoins). */
export function splitPhrases(sentence: string): string[] {
  return splitWithJoins(sentence).phrases;
}

// ---------- parsing ----------

const Q = String.raw`"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|“([^”]*)”`;
const QV = `(?:${Q})`;
/** A quoted value without capturing groups (for patterns with named groups). */
const QNC = String.raw`(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|“[^”]*”)`;
const unq = (s: string) => s.replace(/\\(["'`\\])/g, '$1');
const SYS = '(?:mac|windows|linux|others)';
const SYS_LIST = `${SYS}(?:(?:\\s*,\\s*|\\s+and\\s+)${SYS})*`;
/** `"Meta+A" for Mac, "Control+A" for Windows and Linux` (or `for others`) -> one slot per system. */
function parseKeysBySystem(list: string): KeysBySystem {
  const out: KeysBySystem = {};
  const re = new RegExp(`(${QNC})\\s+for\\s+(${SYS_LIST})`, 'gi');
  for (const m of list.matchAll(re)) {
    const v = unq(m[1].slice(1, -1));
    for (const sys of m[2].toLowerCase().split(/\s*,\s*|\s+and\s+/))
      out[sys === 'others' ? 'otherwise' : (sys as System)] = v;
  }
  return out;
}
const qv = (m: RegExpExecArray, at: number) => unq(m[at] ?? m[at + 1] ?? m[at + 2] ?? '');
const alt = (words: string[]) =>
  words
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'))
    .join('|');
const wordsOf = (verb: Verb) => VERBS.filter((v) => v.verb === verb).flatMap((v) => v.words);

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
export function parenList(src: string): { by: 'and' | 'or'; items: string[] } | undefined {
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

const DUR = String.raw`(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?)`;
function durationMs(n: string, unit: string): number {
  const u = unit.toLowerCase();
  const f = /^ms|^milli/.test(u) ? 1 : /^m(in|$)/.test(u) ? 60_000 : /^h/.test(u) ? 3_600_000 : 1000;
  return Number(n) * f;
}

function saveTarget(w?: string): { saveTo?: 'step' | 'parent' | 'test' | 'run' } {
  if (!w) return {};
  return { saveTo: w.toLowerCase().startsWith('parent') ? 'parent' : (w.toLowerCase() as 'test') };
}

/** Parse the part after ensure/verify. */
function parseCheck(check: 'ensure' | 'verify', src0: string): StepAction {
  // The compare mode comes from the quote style; if either side uses one, both compare that way.
  // `x` and ~x~ are read as "x" with the mode kept; 'x' is ignore-case.
  let compare: StepAction['compare'];
  let src = src0.replace(/`((?:\\.|[^`\\])*)`/g, (_m, x: string) => {
    compare = 'exact';
    return `"${x.replace(/"/g, '\\"')}"`;
  });
  src = src.replace(/(^|[\s(,])~((?:\\.|[^~\\])*)~(?=[\s,)]|$)/g, (_m, pre: string, x: string) => {
    compare ??= 'letters';
    return `${pre}"${x.replace(/"/g, '\\"')}"`;
  });
  if (!compare && /(^|[\s(,])'(?:\\.|[^'\\])*'(?=[\s,)]|$)/.test(src)) compare = 'ignore-case';
  let margin: number | undefined;
  src = src.replace(/\s+within\s+(-?\d+(?:\.\d+)?)\s*$/i, (_m, n: string) => {
    margin = Number(n);
    return '';
  });
  // A chain of checks in parentheses (Dan, 2026-12-03, locked): (A is visible, or B is hidden).
  const chain = parenList(src);
  if (chain)
    try {
      return {
        verb: 'assert',
        check,
        chain: { by: chain.by, items: chain.items.map((x) => parseCondition(x)) },
      };
    } catch {}
  // A value compared with a list of values: 5 is greater than (6, 5, or 4).
  const vl = /^((?:"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?)\s[\s\S]*?)\s+(\([\s\S]*\))$/.exec(src);
  const list = vl ? parenList(vl[2]) : undefined;
  if (vl && list) {
    const a = parseCheckSrc(check, `${vl[1]} "\u0003"`);
    if (a.expect === 'compare') {
      const values = list.items.map((x) => x.replace(/^"([\s\S]*)"$/, '$1'));
      return {
        ...a,
        value: values[0],
        valueList: { by: list.by, values },
        ...(compare ? { compare } : {}),
        ...(margin !== undefined ? { margin } : {}),
      };
    }
  }
  const a = parseCheckSrc(check, src);
  return { ...a, ...(compare ? { compare } : {}), ...(margin !== undefined ? { margin } : {}) };
}

/**
 * Tense and the time window on a check (Dan, voice, 2026-12-04 12:56 to 13:06, locked): read the
 * past or new form as its present form plus a tense, and "in the last N seconds" as a window.
 */
function parseCheckSrc(check: 'ensure' | 'verify', src: string): StepAction {
  let s = src;
  let within: number | undefined;
  const win = /\s+in\s+the\s+last\s+(\d+)\s+(ms|milliseconds?|seconds?|minutes?|hours?)$/i.exec(s);
  if (win) {
    within = windowMs(Number(win[1]), win[2]);
    s = s.slice(0, win.index);
  }
  let tense: Tense | undefined;
  let t: RegExpExecArray | null;
  if ((t = /^(.+?)\s+(?:has|have)\s+(not\s+)?appeared$/i.exec(s))) {
    tense = 'new';
    s = `${t[1]} is ${t[2] ? 'not ' : ''}visible`;
  } else if ((t = new RegExp(`^(.+?)\\s+(?:has|have)\\s+(not\\s+)?become\\s+(${QNC})$`, 'i').exec(s))) {
    tense = 'new';
    s = `${t[1]} is ${t[2] ? 'not ' : ''}${t[3]}`;
  } else if (
    (t = new RegExp(`^(.+?)\\s+(?:was|were)\\s+(not\\s+)?(${CHECK_STATES.join('|')})$`, 'i').exec(s))
  ) {
    tense = 'past';
    s = `${t[1]} is ${t[2] ? 'not ' : ''}${t[3]}`;
  } else if ((t = new RegExp(`^(.+?)\\s+(?:was|were)\\s+(not\\s+)?(${QNC})$`, 'i').exec(s))) {
    // was "x" (2026-12-12: has text and has value are dropped, so their past forms go too).
    tense = 'past';
    s = `${t[1]} is ${t[2] ? 'not ' : ''}${t[3]}`;
  } else if ((t = new RegExp(`^(.+?)\\s+did\\s+not\\s+(contain)\\s+(${QNC})$`, 'i').exec(s))) {
    tense = 'past';
    s = `${t[1]} does not ${t[2].toLowerCase().replace(/\s+/g, ' ')} ${t[3]}`;
  } else if ((t = new RegExp(`^(.+?)\\s+contained\\s+(${QNC})$`, 'i').exec(s))) {
    tense = 'past';
    s = `${t[1]} contains ${t[2]}`;
  }
  const a = parseCheckPresent(check, s);
  if (tense && !a.target)
    throw new PbError('E_INPUT', `"${src}": a past or new check is about an element on the page`, {
      possibleCause:
        'this may be because past and new checks read what an element did (the "Saved" Text was visible, the "Name" Textbox was "Ada", the "Saved" Text has appeared)',
    });
  if (within !== undefined && !tense)
    throw new PbError('E_INPUT', `"${src}": a time window goes with a past or new check`, {
      possibleCause:
        'this may be because a time window only says how far back a past or new check looks (the "Saved" Text was visible in the last 5 seconds)',
    });
  return { ...a, ...(tense ? { tense } : {}), ...(within !== undefined ? { within } : {}) };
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

function parseCheckPresent(check: 'ensure' | 'verify', src: string): StepAction {
  // A list reads as plural: "all of (...) are visible" is "... is visible" for each.
  let s = /^(?:all|any|none)\s+of\s+\(/i.test(src) ? src.replace(/\)\s+are\s+/i, ') is ') : src;
  const base = { verb: 'assert' as const, check };
  let m: RegExpExecArray | null;
  // "is not" before a value means "is", negated.
  s = s.replace(/\s+is\s+not\s+(?=["'“\d-])/i, ' isnot ');
  // the title / the URL
  if (
    (m = new RegExp(
      `^the\\s+(?:page\\s+)?(title|url)\\s+(does\\s+not\\s+|is\\s+not\\s+)?(${alt(OPS.flatMap((o) => o.words))}|isnot|contain|start\\s+with|end\\s+with|match)\\s+${QV}$`,
      'i',
    ).exec(s))
  ) {
    return { ...base, expect: m[1].toLowerCase(), ...opOf(m[3], !!m[2]), value: qv(m, 4) };
  }
  // the Rows count is N: the lexicon's (locked 2026-12-12 01:45; `the number of` is dropped).
  // there is no <el> / no <el> is visible
  if ((m = /^there\s+(?:is|are)\s+no\s+(.+)$/i.exec(s)))
    return { ...base, expect: 'none', target: target(`the ${m[1]}`) };
  // "<text>" is fully resolved: no template in it is still unfilled (2026-12-05, locked).
  if ((m = new RegExp(`^${QV}\\s+is\\s+(not\\s+)?fully\\s+resolved$`, 'i').exec(s)))
    return { ...base, expect: 'resolved', subject: qv(m, 1), ...(m[4] ? { not: true } : {}) };
  // the Dialog says / contains "x"
  if ((m = new RegExp(`^the\\s+(?:last\\s+)?dialog\\s+(says|contains|said)\\s+${QV}$`, 'i').exec(s)))
    return { ...base, expect: 'dialog', op: /contain/i.test(m[1]) ? 'contains' : 'is', value: qv(m, 2) };
  // a value: "<v>" op "<w>" / number
  if (
    (m = new RegExp(
      `^(${QV}|-?\\d+(?:\\.\\d+)?)\\s+(is\\s+not\\s+|does\\s+not\\s+)?(${alt(OPS.flatMap((o) => o.words))}|isnot|is\\s+empty|contain|start\\s+with|end\\s+with|match|equal)(?:\\s+(${QV}|-?\\d+(?:\\.\\d+)?))?$`,
      'i',
    ).exec(s))
  ) {
    const leftNum = /^-?\d/.test(m[1]);
    const left = leftNum ? m[1] : qv(m, 2);
    if (/^is\s+empty$/i.test(m[6]))
      return {
        ...base,
        expect: 'compare',
        subject: left,
        op: 'is',
        value: '',
        ...(m[5] ? { not: true } : {}),
      };
    const rv = m[7];
    if (rv === undefined) throw new PbError('E_INPUT', `the check "${s}" needs a value to compare with`);
    const rightNum = /^-?\d/.test(rv);
    const right = rightNum ? rv : qv(m, 8);
    const numbers = [...(leftNum ? ['subject' as const] : []), ...(rightNum ? ['value' as const] : [])];
    return {
      ...base,
      expect: 'compare',
      subject: left,
      ...opOf(m[6], !!m[5]),
      value: right,
      ...(numbers.length ? { numbers } : {}),
    };
  }
  // <el> has [exactly] the options (...) (Dan, 2026-12-03, locked): a dropdown's options; at least
  // these, in any order, or exactly these, in this order.
  if ((m = /^(.+?)\s+(has|does\s+not\s+have)\s+(exactly\s+)?the\s+options?\s+([\s\S]+)$/i.exec(s))) {
    const listSrc = m[4].trim();
    const pl = parenList(listSrc);
    const items = pl ? pl.items : [listSrc];
    const values = items.map((x) => {
      const q = new RegExp(`^${QV}$`).exec(x.trim());
      if (!q)
        throw new PbError('E_INPUT', `each option is quoted: ${x}`, {
          possibleCause:
            'this may be because an option without quotes is not read as an option ("Red", "Blue", or "Green")',
        });
      return qv(q, 1);
    });
    return {
      ...base,
      expect: 'options',
      target: target(m[1]),
      values,
      ...(m[3] ? { exactOptions: true } : {}),
      ...(/not/i.test(m[2]) ? { not: true } : {}),
    };
  }
  // <el> exists / does not exist
  if ((m = /^(.+?)\s+(exists|does\s+not\s+exist)$/i.exec(s)))
    return { ...base, expect: 'exists', target: target(m[1]), ...(/not/i.test(m[2]) ? { not: true } : {}) };
  // <el> is [not] <state>
  if ((m = new RegExp(`^(.+?)\\s+(?:(?:is|are)\\s+)?(not\\s+)?(${CHECK_STATES.join('|')})$`, 'i').exec(s))) {
    const raw = m[3].toLowerCase();
    const st =
      raw === 'read-only'
        ? 'readonly'
        : raw === 'in error'
          ? 'invalid'
          : raw === 'not required'
            ? 'optional'
            : raw === 'on'
              ? 'checked'
              : raw === 'off'
                ? 'unchecked'
                : raw;
    return { ...base, target: target(m[1]), expect: st, ...(m[2] ? { not: true } : {}) };
  }
  // <el> has the value attribute "x" / has the "data-id" attribute / has no title attribute: the
  // HTML attribute itself, under the hood (call 19); plain "has value" is the live value.
  if (
    (m = new RegExp(
      `^(.+?)\\s+(?:has|have)\\s+(no\\s+|an?\\s+|the\\s+)?(?:([a-z][\\w:.-]*)|(${QNC}))\\s+attribute(?:\\s+${QV})?$`,
      'i',
    ).exec(s))
  ) {
    const name = m[3] ?? unq(m[4].slice(1, -1));
    const q = m.slice(5).find((x) => x !== undefined);
    return {
      ...base,
      target: target(m[1]),
      expect: 'attribute',
      attr: name,
      ...(q !== undefined ? { value: unq(q) } : {}),
      ...(/^no/i.test(m[2] ?? '') ? { not: true } : {}),
    };
  }
  // <el> has an error / a warning / info ["text"], or has no error (markers attached to it; call 19)
  if (
    (m = new RegExp(
      `^(.+?)\\s+(?:has|have)\\s+(no\\s+|an?\\s+)?(errors?|warnings?|info|information)(?:\\s+${QV})?$`,
      'i',
    ).exec(s))
  ) {
    const kind = /^warn/i.test(m[3]) ? 'warning' : /^info/i.test(m[3]) ? 'info' : 'error';
    const q = m.slice(4).find((x) => x !== undefined);
    return {
      ...base,
      target: target(m[1]),
      expect: 'marker',
      marker: kind,
      ...(q !== undefined ? { value: unq(q) } : {}),
      ...(/^no/i.test(m[2] ?? '') ? { not: true } : {}),
    };
  }
  // <el> [does not] contain(s) / starts with / ends with "x" (has text, has value and matches are
  // dropped, 2026-12-12: `is "x"` says what it shows; a pattern is compared by is/contains).
  if (
    (m = new RegExp(
      `^(.+?)\\s+(does\\s+not\\s+|doesn't\\s+)?(contains?|starts?\\s+with|ends?\\s+with)\\s+${QV}$`,
      'i',
    ).exec(s))
  ) {
    const w = m[3].toLowerCase().replace(/\s+/g, ' ');
    const not = !!m[2];
    const v = qv(m, 4);
    if (/text$/.test(w))
      return { ...base, target: target(m[1]), expect: 'text', value: v, ...(not ? { not } : {}) };
    if (/value$/.test(w))
      return { ...base, target: target(m[1]), expect: 'value', value: v, ...(not ? { not } : {}) };
    if (/^contain/.test(w))
      return { ...base, target: target(m[1]), expect: 'contains', value: v, ...(not ? { not } : {}) };
    return {
      ...base,
      target: target(m[1]),
      expect: 'text',
      op: /^start/.test(w) ? 'starts' : /^end/.test(w) ? 'ends' : 'matches',
      value: v,
      ...(not ? { not } : {}),
    };
  }
  // <el> is [not] "x" (batch 10, G137): what the element shows is exactly that: a field's value, a
  // dropdown's chosen option, else its text (`the Selection in the "Country" Dropdown is "France"`).
  if ((m = new RegExp(`^(.+?)\\s+(is|isnot|are)\\s+${QV}$`, 'i').exec(s))) {
    let t: Target | undefined;
    try {
      t = target(m[1]);
    } catch {
      t = undefined;
    }
    if (t)
      return {
        ...base,
        target: t,
        expect: 'shows',
        value: qv(m, 3),
        ...(/isnot/i.test(m[2]) ? { not: true } : {}),
      };
  }
  throw new PbError('E_INPUT', `cannot read the check "${s}"`, {
    possibleCause:
      'this may be because it matches none of the check forms (the "Save" Button is visible, the "Total" Text is "$5", the title contains "Shop", "{{n}}" is greater than 3)',
  });
}

function opOf(words: string, negated: boolean): { op: CheckOp; not?: boolean } {
  const w = words.toLowerCase().replace(/\s+/g, ' ');
  if (w === 'isnot') return { op: 'is', not: true };
  const base = w.replace(/^(contain|start with|end with|match|equal)$/, (x) =>
    x === 'contain'
      ? 'contains'
      : x === 'start with'
        ? 'starts with'
        : x === 'end with'
          ? 'ends with'
          : x === 'match'
            ? 'matches'
            : 'equals',
  );
  const found = OPS.find((o) => o.words.includes(base));
  if (!found) throw new PbError('E_INPUT', `unknown comparison "${words}"`);
  return { op: found.op, ...(negated ? { not: true } : {}) };
}

/**
 * get <what>[, <what>...] [from <value or elements>] [as "key"] [to the test|run|...]
 *   get "caseId" matching "CASE-\\d+" from "{{email.body}}"
 *   get the "caseId" pattern, the "email" property from "{{inbox}}"
 *   get the query "users[active].name" from "{{data}}" as "names"
 *   get every Row in the "Orders" Table as "rows"        (frozen copies of the elements)
 */
function parseGet(s: string): StepAction | undefined {
  const m = new RegExp(
    `^get\\s+(.+?)(?:\\s+from\\s+(.+?))?(?:\\s+as\\s+${QV})?(?:\\s+(?:to|in)\\s+the\\s+(parent\\s+step|step|test|run))?$`,
    'i',
  ).exec(s);
  if (!m) return undefined;
  const saveAs = m[3] !== undefined || m[4] !== undefined || m[5] !== undefined ? qv(m, 3) : undefined;
  const to = m[6]
    ? m[6].toLowerCase().startsWith('parent')
      ? 'parent'
      : (m[6].toLowerCase() as 'test')
    : undefined;
  const parts = splitTopCommas(m[1]);
  const items: GetItem[] = [];
  for (const p of parts) {
    let x: RegExpExecArray | null;
    if ((x = new RegExp(`^${QV}\\s+matching\\s+${QV}$`, 'i').exec(p)))
      items.push({ match: qv(x, 1), pattern: qv(x, 4) });
    else if ((x = new RegExp(`^the\\s+${QV}\\s+pattern$`, 'i').exec(p))) items.push({ match: qv(x, 1) });
    else if ((x = new RegExp(`^the\\s+${QV}\\s+propert(?:y|ies)$`, 'i').exec(p)))
      items.push({ property: qv(x, 1) });
    else if ((x = new RegExp(`^the\\s+query\\s+${QV}$`, 'i').exec(p))) items.push({ query: qv(x, 1) });
    else if (parts.length === 1 && !m[2]) {
      // Elements themselves: saved as frozen copies.
      return {
        verb: 'get',
        get: { items: [], from: { target: target(p) } },
        ...(saveAs !== undefined ? { saveAs } : {}),
        ...(to ? { saveTo: to } : {}),
      };
    } else
      throw new PbError('E_INPUT', `cannot read what to get: ${p}`, {
        possibleCause:
          'this may be because it matches none of the forms get reads: "name" matching "pattern", the "name" pattern, the "name" property, the query "..."',
      });
  }
  let from: GetSpec['from'];
  if (m[2]) {
    const q = new RegExp(`^${QV}$`).exec(m[2].trim());
    from = q ? { value: qv(q, 1) } : { target: target(m[2].trim()) };
  }
  return {
    verb: 'get',
    get: { items, ...(from ? { from } : {}) },
    ...(saveAs !== undefined ? { saveAs } : {}),
    ...(to ? { saveTo: to } : {}),
  };
}

function parseAction(raw: string): StepAction {
  // A bare "save as" saves the phrase just before: the same as "save it as".
  const s = raw.trim().replace(/^save\s+as\s+/i, 'save it as ');
  let m: RegExpExecArray | null;
  const W = (verb: Verb) => alt(wordsOf(verb));
  // The network, the clock and downloads in steps (Phase 52).
  if (
    (m = new RegExp(
      `^when\\s+the\\s+page\\s+calls\\s+${QV},?\\s+answer\\s+with\\s+(?:status\\s+(\\d{3})(?:\\s+and\\s+)?)?(?:${QV})?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'network',
      net: 'answer',
      value: qv(m, 1),
      ...(m[4] ? { status: Number(m[4]) } : {}),
      ...(m[5] !== undefined || m[6] !== undefined || m[7] !== undefined ? { input: qv(m, 5) } : {}),
    };
  if ((m = new RegExp(`^block\\s+(?:the\\s+)?requests\\s+to\\s+${QV}$`, 'i').exec(s)))
    return { verb: 'network', net: 'block', value: qv(m, 1) };
  if ((m = new RegExp(`^stop\\s+answering\\s+${QV}$`, 'i').exec(s)))
    return { verb: 'network', net: 'stop', value: qv(m, 1) };
  if ((m = /^go\s+(offline|online)$/i.exec(s)))
    return { verb: 'network', net: m[1].toLowerCase() as 'offline' };
  if (
    (m = new RegExp(
      `^wait\\s+(?:up\\s+to\\s+${DUR}\\s+)?for\\s+the\\s+(?:request|response)\\s+(?:to|from)\\s+${QV}$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'network',
      net: 'await',
      value: qv(m, 3),
      ...(m[1] ? { timeout: durationMs(m[1], m[2]) } : {}),
    };
  if ((m = new RegExp(`^set\\s+the\\s+(?:page's\\s+)?clock\\s+to\\s+${QV}$`, 'i').exec(s)))
    return { verb: 'clock', clock: 'set', value: qv(m, 1) };
  if ((m = new RegExp(`^pause\\s+the\\s+(?:page's\\s+)?clock\\s+at\\s+${QV}$`, 'i').exec(s)))
    return { verb: 'clock', clock: 'pause', value: qv(m, 1) };
  if ((m = new RegExp(`^move\\s+the\\s+(?:page's\\s+)?clock\\s+forward\\s+(?:by\\s+)?${DUR}$`, 'i').exec(s)))
    return { verb: 'clock', clock: 'forward', ms: durationMs(m[1], m[2]) };
  if ((m = /^(?:let\s+the\s+(?:page's\s+)?clock\s+run|resume\s+the\s+(?:page's\s+)?clock)$/i.exec(s)))
    return { verb: 'clock', clock: 'resume' };
  // Passkeys (Dan, 2026-12-03, locked): a virtual authenticator in the browser (Chromium).
  if (/^add\s+a\s+passkey\s+device\s+to\s+the\s+browser$/i.test(s))
    return { verb: 'passkey', passkey: 'add' };
  if (
    (m = new RegExp(
      `^save\\s+the\\s+passkeys\\s+as\\s+${QV}(?:\\s+to\\s+the\\s+(parent\\s+step|step|test|run))?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'passkey',
      passkey: 'save',
      saveAs: qv(m, 1),
      ...(m[4]
        ? { saveTo: m[4].toLowerCase().startsWith('parent') ? 'parent' : (m[4].toLowerCase() as 'test') }
        : {}),
    };
  if ((m = new RegExp(`^use\\s+the\\s+passkeys\\s+${QV}$`, 'i').exec(s)))
    return { verb: 'passkey', passkey: 'use', value: qv(m, 1) };
  if ((m = /^wait\s+for\s+the\s+download$/i.exec(s))) return { verb: 'download' };
  // The mouse in the step language (Phase 52): modifier clicks, the middle button, pressing and
  // releasing the mouse, moving it, and dragging by an offset.
  if (
    (m =
      /^((?:shift|control|ctrl|alt|meta|command|cmd|option)(?:[+-](?:shift|control|ctrl|alt|meta|command|cmd|option))*)[- ]click\s+(.+)$/i.exec(
        s,
      ))
  )
    return { verb: 'click', target: target(m[2]), modifiers: modifiersOf(m[1]) };
  if ((m = new RegExp(`^click\\s+(.+?)\\s+(?:while\\s+)?holding\\s+${QV}$`, 'i').exec(s)))
    return { verb: 'click', target: target(m[1]), modifiers: modifiersOf(qv(m, 2)) };
  if ((m = /^middle[- ]click\s+(.+)$/i.exec(s)))
    return { verb: 'click', target: target(m[1]), button: 'middle' };
  if ((m = /^press\s+the\s+mouse\s+(?:down\s+)?on\s+(.+)$/i.exec(s)))
    return { verb: 'mouse', mouse: 'down', target: target(m[1]) };
  if ((m = /^release\s+the\s+mouse(?:\s+(?:on|over)\s+(.+))?$/i.exec(s)))
    return { verb: 'mouse', mouse: 'up', ...(m[1] ? { target: target(m[1]) } : {}) };
  if ((m = /^move\s+the\s+mouse\s+by\s+(-?\d+)\s*,\s*(-?\d+)$/i.exec(s)))
    return { verb: 'mouse', mouse: 'move', by: { x: Number(m[1]), y: Number(m[2]) } };
  if ((m = /^move\s+the\s+mouse\s+(?:to|over)\s+(.+)$/i.exec(s)))
    return { verb: 'mouse', mouse: 'move', target: target(m[1]) };
  if ((m = /^drag\s+(.+?)\s+by\s+(-?\d+)\s*,\s*(-?\d+)$/i.exec(s)))
    return { verb: 'drag', target: target(m[1]), by: { x: Number(m[2]), y: Number(m[3]) } };
  if ((m = new RegExp(`^(?:${W('back')})$`, 'i').exec(s))) return { verb: 'back' };
  if ((m = new RegExp(`^(?:${W('forward')})$`, 'i').exec(s))) return { verb: 'forward' };
  if ((m = new RegExp(`^(?:${W('reload')})$`, 'i').exec(s))) return { verb: 'reload' };
  // Browsers (separate from users: AGENTS.md principle 16).
  if (
    (m = new RegExp(
      `^open\\s+(?:a\\s+)?new\\s+browser(?:\\s+as\\s+${QV})?(?<props>\\s+with\\s+${QNC}\\s+${QNC}(?:\\s*(?:,|and)\\s+${QNC}\\s+${QNC})*)?$`,
      'i',
    ).exec(s))
  ) {
    const props: [string, string][] = [];
    const q = [...(m.groups?.props ?? '').matchAll(new RegExp(QV, 'g'))].map((x) =>
      unq(x[1] ?? x[2] ?? x[3] ?? ''),
    );
    for (let k = 0; k + 1 < q.length; k += 2) props.push([q[k], q[k + 1]]);
    return {
      verb: 'open',
      kind: 'browser',
      ...(m[1] !== undefined || m[2] !== undefined || m[3] !== undefined ? { value: qv(m, 1) } : {}),
      ...(props.length ? { props } : {}),
    };
  }
  // The "audit the page" step is gone (Phase 58): audits are the cascading `audit` setting, by block.
  if (/^audit\s+the\s+page\b/i.test(s))
    throw new PbError('E_INPUT', 'there is no "audit the page" step any more', {
      possibleCause:
        "this may be because audits became a setting on a block (settings: { audit: 'on' }, Workbench runs only), the Workbench's \"Audit page\" and the audit tool",
    });
  // The frozen-page check as a sentence (Dan, 2026-12-03, locked): explicit, never automatic.
  if (
    (m = new RegExp(
      `^check\\s+the\\s+frozen\\s+page\\s+${QV}(?:\\s+(?:at\\s+least\\s+)?(\\d+(?:\\.\\d+)?)\\s*%\\s+alike)?$`,
      'i',
    ).exec(s))
  )
    return { verb: 'frozen', value: qv(m, 1), ...(m[4] ? { closeness: Number(m[4]) / 100 } : {}) };
  // A clip (Dan, 2026-12-06 18:49, batch 3, G93): the screen now against a stretch of an earlier run
  // kept as plain data in clips/, by structure and by picture.
  if (
    (m = new RegExp(
      `^check\\s+the\\s+clip\\s+${QV}(?:\\s+(?:at\\s+least\\s+)?(\\d+(?:\\.\\d+)?)\\s*%\\s+alike)?$`,
      'i',
    ).exec(s))
  )
    return { verb: 'clip', value: qv(m, 1), ...(m[4] ? { closeness: Number(m[4]) / 100 } : {}) };
  // The browser's properties and storage (Dan, 2026-12-03, locked).
  const STORE = String.raw`(cookie|local\s+storage|session\s+storage)`;
  const storeOf = (x: string) =>
    (/^cookie/i.test(x) ? 'cookie' : /^local/i.test(x) ? 'local' : 'session') as 'cookie';
  if (
    (m = new RegExp(
      `^set\\s+the\\s+browser's\\s+${QV}\\s+${STORE}(?:\\s+for\\s+${QV})?\\s+to\\s+${QV}$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'browser',
      browserOp: 'set',
      prop: qv(m, 1),
      store: storeOf(m[4]),
      ...(m[5] !== undefined || m[6] !== undefined || m[7] !== undefined ? { site: qv(m, 5) } : {}),
      value: qv(m, 8),
    };
  if ((m = new RegExp(`^set\\s+the\\s+browser's\\s+${QV}\\s+to\\s+${QV}$`, 'i').exec(s)))
    return { verb: 'browser', browserOp: 'set', prop: qv(m, 1), value: qv(m, 4) };
  if (
    (m = new RegExp(
      `^save\\s+the\\s+browser's\\s+${QV}\\s+${STORE}(?:\\s+for\\s+${QV})?\\s+as\\s+${QV}(?:\\s+(?:to|in)\\s+the\\s+(parent\\s+step|step|test|run))?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'browser',
      browserOp: 'save',
      prop: qv(m, 1),
      store: storeOf(m[4]),
      ...(m[5] !== undefined || m[6] !== undefined || m[7] !== undefined ? { site: qv(m, 5) } : {}),
      saveAs: qv(m, 8),
      ...(m[11]
        ? { saveTo: (m[11].toLowerCase().startsWith('parent') ? 'parent' : m[11].toLowerCase()) as 'test' }
        : {}),
    };
  if ((m = /^clear\s+the\s+browser's\s+(cookies|local\s+storage|session\s+storage)$/i.exec(s)))
    return { verb: 'browser', browserOp: 'clear', store: storeOf(m[1]) };
  if ((m = /^switch\s+to\s+the\s+(new|previous|other|next|last)\s+browser$/i.exec(s)))
    return { verb: 'switch', kind: 'browser', tab: /previous|other/i.test(m[1]) ? 'previous' : 'new' };
  if ((m = /^switch\s+to\s+the\s+(\d+)(?:st|nd|rd|th)\s+browser$/i.exec(s)))
    return { verb: 'switch', kind: 'browser', index: Number(m[1]) };
  if ((m = new RegExp(`^switch\\s+to\\s+(?:the\\s+)?${QV}\\s+browser$`, 'i').exec(s)))
    return { verb: 'switch', kind: 'browser', value: qv(m, 1) };
  if ((m = BROWSER_OF.exec(s)) && /^(?:switch\s+to|in)\s+/i.test(s))
    return { verb: 'switch', kind: 'browser', owner: m[1] };
  if (/^close\s+the\s+browser$/i.test(s)) return { verb: 'close', kind: 'browser' };
  if ((m = /^open\s+the\s+(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')\s+app$/i.exec(s)))
    return { verb: 'open', kind: 'app', value: unq(m[1] ?? m[2]) };
  // A named place: the kind word picks the folder (apps/, pages/); the action decides what is read.
  if ((m = new RegExp(`^navigate\\s+to\\s+the\\s+${QV}\\s+(app|page)$`, 'i').exec(s)))
    return { verb: 'navigate', value: qv(m, 1), place: m[4].toLowerCase() as 'app' | 'page' };
  if ((m = new RegExp(`^log\\s+in(?:to|\\s+to)\\s+(?:the\\s+${QV}\\s+app|${QV})$`, 'i').exec(s)))
    return m[1] !== undefined || m[2] !== undefined || m[3] !== undefined
      ? { verb: 'login', value: qv(m, 1), place: 'app' }
      : { verb: 'login', value: qv(m, 4) };
  // call the "X" Service: a service call kept in calls/ (or any value that is a call definition).
  if (
    (m = new RegExp(
      `^call\\s+(?:the\\s+${QV}\\s+service|${QV})(?:\\s+with\\s+${QV})?(\\s+passing\\s+the\\s+current\\s+context)?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'call',
      value: m[1] !== undefined || m[2] !== undefined || m[3] !== undefined ? qv(m, 1) : qv(m, 4),
      ...(m[1] !== undefined || m[2] !== undefined || m[3] !== undefined ? { place: 'app' as const } : {}),
      ...(m[7] !== undefined || m[8] !== undefined || m[9] !== undefined ? { input: qv(m, 7) } : {}),
      ...(m[10] ? { passParent: true } : {}),
    };
  const got = parseGet(s);
  if (got) return got;
  // return "x": ends the sentence and hands back the value ($RETURN).
  if ((m = new RegExp(`^return\\s+${QV}$`, 'i').exec(s))) return { verb: 'return', value: qv(m, 1) };
  if ((m = /^log\s+in$/i.exec(s)))
    throw new PbError('E_INPUT', 'say where to log in: log in to the "<name>" App', {
      possibleCause: 'this may be because the step names no app, and nothing assumes a default app',
    });
  // A captioned screenshot (Dan, 2026-12-03, locked): the run's captioned screenshots make the
  // illustrated report.
  // A picture of part of the screen (Dan, 2026-12-06, batch 3, G86): one element, or the area round
  // it. An extra attachment only: never the step's own picture, never compared step to step.
  if (
    (m = new RegExp(
      `^take\\s+a\\s+screenshot\\s+of\\s+(.+?)(?:\\s+with\\s+(\\d+)\\s*(?:px|pixels)\\s+around\\s+it)?(?:\\s+as\\s+${QV})?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'screenshot',
      target: target(m[1]),
      ...(m[2] !== undefined ? { around: Number(m[2]) } : {}),
      ...(m[3] !== undefined || m[4] !== undefined || m[5] !== undefined ? { value: qv(m, 3) } : {}),
    };
  if ((m = new RegExp(`^take\\s+a\\s+screenshot(?:\\s+as\\s+${QV})?$`, 'i').exec(s)))
    return {
      verb: 'screenshot',
      ...(m[1] !== undefined || m[2] !== undefined || m[3] !== undefined ? { value: qv(m, 1) } : {}),
    };
  if ((m = new RegExp(`^log\\s+${QV}(?:\\s+as\\s+(trace|debug|info|warn|warning|error))?$`, 'i').exec(s)))
    return {
      verb: 'log',
      value: qv(m, 1),
      level: (m[4]
        ? m[4].toLowerCase() === 'warning'
          ? 'warn'
          : m[4].toLowerCase()
        : 'info') as StepAction['level'],
    };
  if ((m = new RegExp(`^navigate\\s+to\\s+${QV}$`, 'i').exec(s)))
    return { verb: 'navigate', value: qv(m, 1) };
  if ((m = /^(double[ -]click|right[ -]click|click)(?:\s+on)?\s+(.+)$/i.exec(s))) {
    const v = /^double/i.test(m[1]) ? 'dblclick' : /^right/i.test(m[1]) ? 'rightclick' : 'click';
    return { verb: v, target: target(m[2]) };
  }
  if ((m = /^hover\s+over\s+(.+)$/i.exec(s))) return { verb: 'hover', target: target(m[1]) };
  if ((m = new RegExp(`^enter\\s+${QV}\\s+(?:into|in)\\s+(.+)$`, 'i').exec(s)))
    return { verb: 'enter', value: qv(m, 1), target: target(m[4]) };
  // enter with no target (held 2026-12-12 02:43; `type` is dropped as a verb): the context's
  // target when there is one, else whatever has focus (the Active Element). Run as keys typed.
  if ((m = new RegExp(`^enter\\s+${QV}$`, 'i').exec(s))) return { verb: 'type', value: qv(m, 1) };
  if ((m = new RegExp(`^paste\\s+${QV}\\s+(?:into|in)\\s+(.+)$`, 'i').exec(s)))
    return { verb: 'paste', value: qv(m, 1), target: target(m[4]) };
  if (
    (m = new RegExp(`^overwrite\\s+(.+?)\\s+with\\s+${QV}$`, 'i').exec(s)) &&
    !new RegExp(`^${QV}$`).test(m[1].trim())
  )
    return { verb: 'overwrite', target: target(m[1]), value: qv(m, 2) };
  if ((m = /^clear\s+(.+)$/i.exec(s))) return { verb: 'clear', target: target(m[1]) };
  if (
    (m = new RegExp(
      `^select\\s+((?:${QV})(?:\\s*,\\s*(?:and\\s+)?${QV}|\\s+and\\s+${QV})*)\\s+(?:from|in)\\s+(.+)$`,
      'i',
    ).exec(s))
  ) {
    const opts = tokenize(m[1])
      .filter((t) => t.quoted)
      .map((t) => t.text);
    const tgt = target(m[m.length - 1]);
    return opts.length > 1
      ? { verb: 'select', values: opts, target: tgt }
      : { verb: 'select', value: opts[0], target: tgt };
  }
  // check and uncheck are not verbs (held 2026-12-12 02:27): a box is clicked; "check" is a query word.
  // The key block: keys for each system, in one phrase.
  if (
    (m = new RegExp(
      `^press\\s+(${QNC}\\s+for\\s+${SYS_LIST}(?:\\s*,\\s*(?:and\\s+)?${QNC}\\s+for\\s+${SYS_LIST})*)(?:\\s+(?:on|in)\\s+(.+?))?(?:\\s+(\\d+)\\s+times)?$`,
      'i',
    ).exec(s))
  ) {
    const keysBySystem = parseKeysBySystem(m[1]);
    return {
      verb: 'press',
      value: Object.values(keysBySystem)[0] ?? '',
      keysBySystem,
      ...(m[2] ? { target: target(m[2]) } : {}),
      ...(m[3] ? { times: Number(m[3]) } : {}),
    };
  }
  if ((m = new RegExp(`^press\\s+${QV}(?:\\s+(?:on|in)\\s+(.+?))?(?:\\s+(\\d+)\\s+times)?$`, 'i').exec(s)))
    return {
      verb: 'press',
      value: qv(m, 1),
      ...(m[4] ? { target: target(m[4]) } : {}),
      ...(m[5] ? { times: Number(m[5]) } : {}),
    };
  if ((m = /^scroll\s+(up|down)(?:\s+by\s+(\d+))?$/i.exec(s)))
    return { verb: 'scroll', direction: m[1].toLowerCase() as 'up', amount: m[2] ? Number(m[2]) : 600 };
  if ((m = /^scroll\s+(?:to\s+)?(.+)$/i.exec(s))) return { verb: 'scroll', target: target(m[1]) };
  if ((m = /^drag\s+(.+?)\s+(?:to|onto)\s+(.+)$/i.exec(s)))
    return { verb: 'drag', target: target(m[1]), to: target(m[2]) };
  // Ending the test, forgetting saved values, and a file made on the spot (Phase 52).
  if (
    (m = new RegExp(
      `^end\\s+(?<what>this\\s+flow|the\\s+test|${QV})(?:\\s+here)?(?:\\s+as\\s+(?<how>passed(?:\\s+anyway)?|failed|soft\\s+failed))?(?:\\s+returning\\s+(?<ret>${QNC}|\\{\\{[\\s\\S]*?\\}\\}))?(?:\\s+because\\s+(?<why>${QNC}))?(?<nc>\\s+without\\s+cleanup)?$`,
      'i',
    ).exec(s)) &&
    (m.groups?.how || m.groups?.ret || m.groups?.nc || !/^the\s+test$/i.test(m.groups?.what ?? ''))
  ) {
    const g = m.groups ?? {};
    const what = /^this\s+flow$/i.test(g.what) ? 'flow' : /^the\s+test$/i.test(g.what) ? 'test' : qv(m, 2);
    const how = (g.how ?? 'passed').toLowerCase();
    const strip = (x?: string) =>
      x === undefined ? undefined : unq(x.replace(/^["'“]([\s\S]*)["'”]$/, '$1'));
    return {
      verb: 'end',
      endTarget: what,
      outcome: /soft/.test(how) ? 'soft' : /fail/.test(how) ? 'fail' : 'pass',
      ...(/anyway/.test(how) ? { force: true } : {}),
      ...(g.ret !== undefined ? { returns: strip(g.ret) } : {}),
      ...(g.why !== undefined ? { value: strip(g.why) } : {}),
      ...(g.nc ? { noCleanup: true } : {}),
    };
  }
  if ((m = new RegExp(`^end\\s+the\\s+test(?:\\s+here)?(?:\\s+because\\s+${QV})?$`, 'i').exec(s)))
    return {
      verb: 'end',
      outcome: 'pass',
      ...(m[1] !== undefined || m[2] !== undefined || m[3] !== undefined ? { value: qv(m, 1) } : {}),
    };
  if ((m = new RegExp(`^fail\\s+the\\s+test(?:\\s+with\\s+${QV})?$`, 'i').exec(s)))
    return {
      verb: 'end',
      outcome: 'fail',
      ...(m[1] !== undefined || m[2] !== undefined || m[3] !== undefined ? { value: qv(m, 1) } : {}),
    };
  if ((m = new RegExp(`^forget\\s+(?:the\\s+saved\\s+)?${QV}((?:\\s*,\\s*${QV})*)$`, 'i').exec(s))) {
    const names = [
      qv(m, 1),
      ...[...(m[4] ?? '').matchAll(new RegExp(QV, 'g'))].map((x) => unq(x[1] ?? x[2] ?? x[3] ?? '')),
    ];
    return { verb: 'forget', values: names };
  }
  // The tracked map (Dan, voice, 2026-12-04 14:26, agreed): track "{{orderId}}" as an "order",
  // optionally saying its role: ... that was created (reused, modified, closed).
  if (
    (m = new RegExp(
      `^track\\s+(?:${QV}|(it))\\s+as\\s+(?:an?\\s+|the\\s+)?${QV}(?:\\s+that\\s+was\\s+(created|reused|modified|closed))?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'track',
      ...(m[4] ? { fromIt: true } : { value: qv(m, 1) }),
      trackKind: qv(m, 5),
      ...(m[8] ? { trackRole: m[8].toLowerCase() as 'created' } : {}),
    };
  if ((m = new RegExp(`^attach\\s+a\\s+new\\s+file\\s+${QV}\\s+with\\s+${QV}\\s+to\\s+(.+)$`, 'i').exec(s)))
    return { verb: 'attach', newFile: true, value: qv(m, 1), input: qv(m, 4), target: target(m[7]) };
  if ((m = new RegExp(`^attach\\s+${QV}\\s+to\\s+(.+)$`, 'i').exec(s)))
    return { verb: 'attach', value: qv(m, 1), target: target(m[4]) };
  if (
    (m = new RegExp(
      `^wait\\s+for\\s+(?:the\\s+)?(?:page\\s+)?loading(?:\\s+to\\s+finish)?(?:\\s+or\\s+${DUR})?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'wait',
      loading: true,
      ...(m[1] ? { timeout: durationMs(m[1], m[2]), orTime: true } : {}),
    };
  if (
    (m = new RegExp(
      // `to disappear` is dropped (held 2026-12-12 03:18): wait until it is not displayed.
      `^wait\\s+for\\s+(.+?)()\\s+or\\s+${DUR}$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'wait',
      target: target(m[1]),
      gone: !!m[2],
      timeout: durationMs(m[3], m[4]),
      orTime: true,
    };
  if ((m = new RegExp(`^wait(?:\\s+for)?\\s+${DUR}$`, 'i').exec(s)))
    return { verb: 'wait', ms: durationMs(m[1], m[2]) };
  if ((m = new RegExp(`^wait\\s+(?:up\\s+to\\s+${DUR}\\s+)?for\\s+(.+?)()$`, 'i').exec(s)))
    return {
      verb: 'wait',
      target: target(m[3]),
      ...(m[4] ? { gone: true } : { gone: false }),
      ...(m[1] ? { timeout: durationMs(m[1], m[2]) } : {}),
    };
  if ((m = /^switch\s+to\s+the\s+(\d+)(?:st|nd|rd|th)\s+(tab|window)$/i.exec(s)))
    return { verb: 'switch', kind: m[2].toLowerCase() as 'tab', index: Number(m[1]) };
  if ((m = /^switch\s+to\s+the\s+(new|previous|next|last)\s+(tab|window)$/i.exec(s)))
    return {
      verb: 'switch',
      kind: m[2].toLowerCase() as 'tab',
      tab: /new|next|last/i.test(m[1]) ? 'new' : 'previous',
    };
  if ((m = new RegExp(`^switch\\s+to\\s+(?:the\\s+)?${QV}\\s+(tab|window)$`, 'i').exec(s)))
    return { verb: 'switch', kind: m[4].toLowerCase() as 'tab', value: qv(m, 1) };
  if ((m = /^close\s+the\s+(tab|window|app)$/i.exec(s)))
    return { verb: 'close', kind: m[1].toLowerCase() as 'tab' };
  // Desktop apps are contexts like browsers (Phase 61).
  if ((m = new RegExp(`^switch\\s+to\\s+(?:the\\s+)?${QV}\\s+app$`, 'i').exec(s)))
    return { verb: 'switch', kind: 'app', value: qv(m, 1) };
  if (/^switch\s+to\s+the\s+desktop$/i.test(s))
    return { verb: 'switch', kind: 'app', app: { desktop: true } };
  if ((m = new RegExp(`^in\\s+the\\s+${QV}\\s+app$`, 'i').exec(s)))
    return { verb: 'context', app: { name: qv(m, 1) } };
  if (/^on\s+the\s+desktop$/i.test(s)) return { verb: 'context', app: { desktop: true } };
  if ((m = new RegExp(`^close\\s+(?:the\\s+)?${QV}\\s+(tab|window|app)$`, 'i').exec(s)))
    return { verb: 'close', kind: m[4].toLowerCase() as 'tab', value: qv(m, 1) };
  // Closing an element (lexicon row 11, held 10:04): the close action looks for a Close Button in it
  // (the type's own `close` verb, or the profile's, does it another way).
  if ((m = /^close\s+(?!the\s+(?:browser|tab|window|app)$)(.+)$/i.exec(s)) && /[A-Z]/.test(m[1]))
    return { verb: 'close', kind: 'element', target: target(m[1]) };
  // The outcome verbs (held 2026-12-12 02:27 to 02:28): open, close, expand, collapse, minimize,
  // maximize an element. Each type says how (its verbs), and each ends in its state: open visible,
  // close hidden, expand expanded, collapse collapsed, minimize minimized, maximize maximized.
  // (`open "url"` is dropped: navigate to.)
  if ((m = /^(expand|collapse|minimize|maximize)\s+(.+)$/i.exec(s)) && /[A-Z]/.test(m[2]))
    return { verb: m[1].toLowerCase() as 'expand', target: target(m[2]) };
  if (
    (m = /^open\s+(?!a\s+new\s+browser\b|the\s+(?:"[^"]*"|'[^']*')\s+app$)(.+)$/i.exec(s)) &&
    /[A-Z]/.test(m[1])
  )
    return { verb: 'open', kind: 'element', target: target(m[1]) };
  if (
    (m = new RegExp(
      `^(accept|dismiss)\\s+the\\s+(?:next\\s+)?(?:dialog|alert|confirm|prompt)(?:\\s+with\\s+${QV})?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'dialog',
      dialog: m[1].toLowerCase() as 'accept',
      ...(/^\S+\s+the\s+next\s/i.test(s) ? {} : { now: true }),
      ...(m[2] !== undefined || m[3] !== undefined || m[4] !== undefined ? { value: qv(m, 2) } : {}),
    };
  if (/^under\s+the\s+hood$/i.test(s)) return { verb: 'context', hood: true };
  if ((m = /^(not\s+)?(in|below|above|near)\s+(.+)$/i.exec(s))) {
    const w = m[2].toLowerCase();
    const relation = w === 'below' ? 'under' : ['under', 'above', 'near'].includes(w) ? w : undefined;
    return {
      verb: 'context',
      target: target(m[3]),
      ...(m[1] ? { not: true } : {}),
      ...(relation ? { relation: relation as 'under' } : {}),
    };
  }
  // Context phrases in a list (Dan, 2026-12-03, locked): (in the "A" Section, and not in the "B" Section).
  const ctxList = /^\(\s*(?:not\s+)?(?:in|below|above|near)\s/i.test(s) ? parenList(s) : undefined;
  if (ctxList) {
    const items = ctxList.items.map((x) => parseAction(x));
    if (items.some((x) => x.verb !== 'context'))
      throw new PbError('E_INPUT', `every item of "${s}" is a context phrase (in ..., not in ...)`);
    return { verb: 'context', contexts: { by: ctxList.by, items } };
  }
  // run test "…" / run flow "…" (held 2026-12-11 15:20): the run step with the kind of thing said.
  const kinded = /^((?:when\s+the\s+test\s+ends,?\s+)?run)\s+(test|flow)\s+(?=["'“])/i.exec(s);
  if (kinded) {
    const a = parseAction(`${kinded[1]} ${s.slice(kinded[0].length)}`);
    if (a.verb === 'run') return { ...a, runs: kinded[2].toLowerCase() as 'test' | 'flow' };
  }
  // Cleanup registered from inside a step (Phase 52): it runs when the test ends, whatever happened.
  if ((m = new RegExp(`^when\\s+the\\s+test\\s+ends,?\\s+run\\s+${QV}(?:\\s+with\\s+${QV})?$`, 'i').exec(s)))
    return {
      verb: 'run',
      value: qv(m, 1),
      atEnd: true,
      ...(m[4] !== undefined || m[5] !== undefined || m[6] !== undefined ? { input: qv(m, 4) } : {}),
    };
  // run "Checkout" [with {{map}}] [using the "admin" profile] [passing the current context] [in the
  // background] [without my settings] (2026-12-03, locked; held 2026-12-12 02:30 to 02:37: a set of
  // defaults is a profile, `using the "admin" profile`; `passing the current context` replaces `as if
  // nested` and `passing the parent's map`; `with` only hands in a map).
  if (
    (m = new RegExp(
      `^run\\s+${QV}(?:\\s+with\\s+${QV})?(?:\\s+using\\s+the\\s+${QV}\\s+profile)?(\\s+passing\\s+the\\s+current\\s+context)?(\\s+in\\s+the\\s+background)?(\\s+without\\s+my\\s+settings)?$`,
      'i',
    ).exec(s))
  ) {
    const has = (k: number) => m![k] !== undefined || m![k + 1] !== undefined || m![k + 2] !== undefined;
    return {
      verb: 'run',
      value: qv(m, 1),
      ...(has(7) ? { set: qv(m, 7) } : {}),
      ...(has(4) ? { input: qv(m, 4) } : {}),
      ...(m[10] ? { callSettings: 'nested' as const, passParent: true } : {}),
      ...(m[11] ? { background: true } : {}),
      ...(m[12] ? { callSettings: 'without' as const } : {}),
    };
  }
  if (
    (m = new RegExp(
      `^wait\\s+(?:up\\s+to\\s+${DUR}\\s+)?until\\s+the\\s+${QV}\\s+step\\s+(has\\s+finished|is\\s+running|has\\s+passed|has\\s+failed)$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'wait',
      value: qv(m, 3),
      stepState: m[6].split(/\s+/)[1].toLowerCase() as 'finished',
      ...(m[1] ? { timeout: durationMs(m[1], m[2]) } : {}),
    };
  if ((m = /^(ensure|verify)\s+(?:that\s+)?(.+)$/i.exec(s)))
    return parseCheck(m[1].toLowerCase() as 'ensure', m[2]);
  // insert "x" into "path": one item into a list at any path.
  if (
    (m = new RegExp(
      `^insert\\s+${QV}\\s+into\\s+${QV}(?:\\s+(?:to|in)\\s+the\\s+(parent\\s+step|step|test|run))?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'save',
      value: qv(m, 1),
      saveAs: qv(m, 4),
      saveHow: { mode: 'insert' },
      ...saveTarget(m[7]),
    };
  // overwrite "name" with "x": the whole history becomes one entry (a bare quoted name is data;
  // with a kind word it is an element).
  if (
    (m = new RegExp(
      `^overwrite\\s+${QV}\\s+with\\s+${QV}(?:\\s+(?:to|in)\\s+the\\s+(parent\\s+step|step|test|run))?$`,
      'i',
    ).exec(s))
  )
    return {
      verb: 'save',
      value: qv(m, 4),
      saveAs: qv(m, 1),
      saveHow: { mode: 'overwrite' },
      ...saveTarget(m[7]),
    };
  // set "users[role='admin'].status" to "active": into every match of a query.
  if (
    (m = new RegExp(
      `^set\\s+${QV}\\s+to\\s+${QV}(?:\\s+(?:to|in)\\s+the\\s+(parent\\s+step|step|test|run))?$`,
      'i',
    ).exec(s))
  )
    return { verb: 'save', value: qv(m, 4), saveAs: qv(m, 1), saveHow: { mode: 'set' }, ...saveTarget(m[7]) };
  if (
    (m = new RegExp(
      `^save\\s+(.+?)\\s+as\\s+(?:(a\\s+constant|a\\s+single\\s+value|one\\s+entry|a\\s+linked\\s+map)\\s+)?${QV}(?:\\s+(as\\s+one\\s+entry|as\\s+a\\s+constant|as\\s+a\\s+single\\s+value|as\\s+a\\s+linked\\s+map))?(?:\\s+under\\s+"(?<under>[^"]+)")?(?<secret>\\s+as\\s+a\\s+secret)?(?:\\s+keeping\\s+(?<keepHow>the\\s+last|the\\s+first)\\s+(?<keepN>\\d+)|\\s+keeping\\s+(?<keepMax>\\d+)\\s+at\\s+most)?(?:\\s+keeping\\s+(?<only>(?:non-null|non-blank|numbers|text)(?:\\s*(?:,|and)\\s*(?:non-null|non-blank|numbers|text))*)\\s+only)?(?:\\s+requiring\\s+(?<req>(?:non-null|non-blank|numbers|text)(?:\\s*(?:,|and)\\s*(?:non-null|non-blank|numbers|text))*))?(?:\\s+(?:to|in)\\s+the\\s+(?<to>parent\\s+step|step|test|run|override))?$`,
      'i',
    ).exec(s))
  ) {
    const what = m[1].trim();
    const how = `${m[2] ?? ''} ${m[6] ?? ''}`.toLowerCase();
    const g = m.groups ?? {};
    type R = 'non-null' | 'non-blank' | 'numbers' | 'text';
    const list = (x?: string) => (x ? (x.toLowerCase().split(/\s*(?:,|and)\s*/) as R[]) : undefined);
    const ignore = list(g.only);
    const rules = list(g.req);
    const keepN = g.keepN ?? g.keepMax;
    const saveHow = {
      ...(/one\s+entry/.test(how) ? { oneEntry: true } : {}),
      ...(/single/.test(how) ? { single: true } : {}),
      ...(/constant/.test(how) ? { constant: true } : {}),
      ...(/linked/.test(how) ? { linked: true } : {}),
      ...(g.under ? { as: g.under } : {}),
      ...(g.secret ? { secret: true } : {}),
      ...(keepN
        ? {
            keep: Number(keepN),
            whenFull: g.keepMax
              ? ('error' as const)
              : /first/i.test(g.keepHow ?? '')
                ? ('ignore' as const)
                : ('roll' as const),
          }
        : {}),
      ...(ignore ? { ignore } : {}),
      ...(rules ? { rules } : {}),
    };
    const to = g.to
      ? g.to.toLowerCase().startsWith('parent')
        ? 'parent'
        : (g.to.toLowerCase() as 'test')
      : undefined;
    const q = new RegExp(`^${QV}$`).exec(what);
    // the Rows count (locked 2026-12-12 01:45; `the number of` and `count of` are dropped).
    const cntM = /^(the\s+(?:[\w-]+\s+)*?[A-Z][\w-]*)\s+count\b(.*)$/.exec(what);
    const cnt =
      cntM && !LOCKED_ONLY.some((re) => re.test(outsideQuotes(what)))
        ? [cntM[0], `${cntM[1]}${cntM[2]}`]
        : null;
    // A value only the lexicon reads: a count of a filtered set, a pattern's matches.
    const lexOnly =
      !q &&
      !/^it$/i.test(what) &&
      (/^\(/.test(what) || (!!cntM && !cnt) || /\bmatch(?:es)?\s+in\b/.test(what));
    return {
      verb: 'save',
      ...(/^it$/i.test(what)
        ? { fromIt: true }
        : q
          ? { value: qv(q, 1) }
          : lexOnly
            ? { lexValue: what }
            : cnt
              ? { target: target(cnt[1]), expect: 'count' }
              : { target: target(what) }),
      saveAs: qv(m, 3),
      ...(Object.keys(saveHow).length ? { saveHow } : {}),
      ...(to ? { saveTo: to } : {}),
    };
  }
  if (
    (m = new RegExp(
      `^save\\s+(.+?)\\s+as\\s+${QV}(?:\\s+(?:to|in)\\s+the\\s+(parent\\s+step|step|test|run|override))?$`,
      'i',
    ).exec(s))
  ) {
    const what = m[1].trim();
    const to = m[5]
      ? m[5].toLowerCase().startsWith('parent')
        ? 'parent'
        : (m[5].toLowerCase() as 'test')
      : undefined;
    const q = new RegExp(`^${QV}$`).exec(what);
    // the Rows count (locked 2026-12-12 01:45; `the number of` and `count of` are dropped).
    const cntM = /^(the\s+(?:[\w-]+\s+)*?[A-Z][\w-]*)\s+count\b(.*)$/.exec(what);
    const cnt =
      cntM && !LOCKED_ONLY.some((re) => re.test(outsideQuotes(what)))
        ? [cntM[0], `${cntM[1]}${cntM[2]}`]
        : null;
    // A value only the lexicon reads: a count of a filtered set, a pattern's matches.
    const lexOnly =
      !q &&
      !/^it$/i.test(what) &&
      (/^\(/.test(what) || (!!cntM && !cnt) || /\bmatch(?:es)?\s+in\b/.test(what));
    return {
      verb: 'save',
      ...(/^it$/i.test(what)
        ? { fromIt: true }
        : q
          ? { value: qv(q, 1) }
          : lexOnly
            ? { lexValue: what }
            : cnt
              ? { target: target(cnt[1]), expect: 'count' }
              : { target: target(what) }),
      saveAs: qv(m, 2),
      ...(to ? { saveTo: to } : {}),
    };
  }
  throw new PbError('E_INPUT', `cannot read step "${s}"`, {
    possibleCause:
      'this may be because it does not start with an action PlayBlocks knows (navigate to, click, enter, type, select, check, press, scroll, drag, attach, wait, switch to, accept, in, ensure, verify, save) or a project step',
  });
}

/** What "if" can follow an action with: states of its element, or rules on its value. */
export const ONLY_IF_STATES = [
  'visible',
  'displayed',
  'invisible',
  'hidden',
  'enabled',
  'disabled',
  'checked',
  'unchecked',
  'present',
  'not present',
];
export const ONLY_IF_RULES = ['non-blank', 'non-null', 'numbers', 'text'];
const ONLY_IF = [...ONLY_IF_STATES, ...ONLY_IF_RULES].map((w) => w.replace(/ /g, '\\s+'));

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

/**
 * Words only the locked grammar has (batches 17 to 28), outside quotes: a phrase with one of these
 * goes to the lexicon's evaluator even when the older parser would read something from it.
 */
const LOCKED_ONLY = [
  /#\d/,
  // Data elements (lexicon row 16) are read only by the lexicon.
  /\bData\s+(?:Table|Row|Cell)s?\b/,
  /\bevery\s+(?:\d+(?:st|nd|rd|th)|first|second|third|last)\b/i,
  /\bfrom\s+last\b/i,
  /\b(?:\d+(?:st|nd|rd|th)|first|last)\s+to\s+(?:\d+(?:st|nd|rd|th)|last)\b/i,
  /\b(?:with|has|have|containing)\s+(?:every|any|no)\s+[A-Z]/,
  /\b(?:more\s+than|fewer\s+than|at\s+least|at\s+most)\s+\d+\s+[a-z]*\s*[A-Z]/,
  /\b(?:with|has|have|containing)\s+\d+\s+[a-z]*\s*[A-Z]/,
  /\bequaling\b/i,
  // A part compared (locked 2026-12-12 01:45): the lexicon reads it with any comparison word.
  /\bwhere\s+the\s+(?:label|identifier|text|value|content|attribute)\b/i,
  // A pattern in front of a type (locked 2026-12-12 01:45): the lexicon's.
  // A pattern anywhere (held 2026-12-12 02:51): compared by is/contains/starts with/ends with.
  /(?:^|[\s(])\/(?:\\.|[^/\\\s])(?:\\.|[^/\\])*\/(?=[\s),]|$)/,
  /\bmatch(?:es)?\s+in\b/,
  /[A-Za-z]\s+count\b/,
  /\bin\s+(?:every|any)\s+[A-Z]/,
  /\b(?:every|any|no)\s+[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*\s+(?:is|are)\s+(?:empty|blank)\b/,
];

const outsideQuotes = (s: string) => s.replace(/"(?:\\.|[^"\\])*"|\u0002\d+\u0002/g, '""');

/** Element actions the lexicon's evaluator can feed (their object is a query). */
const LEX_ACTIONS =
  /^(click|double-click|dblclick|right-click|rightclick|hover\s+over|clear|focus|scroll\s+to|enter|overwrite|paste|select|drag|open|close|expand|collapse|minimize|maximize)\b/i;

/**
 * A phrase in the locked grammar, read by the lexicon (G166 to G177), or undefined.
 * provisional P4: ensure stops the test, verify records and goes on, as built; provisional P9: an if
 * reads its claim through here too (parseCondition reads it as an ensure).
 */
/**
 * A bare {{x}} sealed as a quoted token ("\u0002n\u0002") is a template value in the lexicon, not a
 * string (round 2 finding 4: it was written back quoted). The value's text is the marker until the
 * sentence is restored; parseSentence then takes the braces off.
 */
function bareTemplates<T>(x: T): T {
  if (Array.isArray(x)) return x.map(bareTemplates) as T;
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (
      o.kind === 'value' &&
      o.quote === 'double' &&
      typeof o.text === 'string' &&
      /^\u0002\d+\u0002$/.test(o.text)
    )
      return { ...o, quote: 'template' } as T;
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, bareTemplates(v)])) as T;
  }
  return x;
}

/** After restoring: a template value's text is the reference inside its braces. */
function unbraceTemplates<T>(x: T): T {
  if (Array.isArray(x)) return x.map(unbraceTemplates) as T;
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (
      o.kind === 'value' &&
      o.quote === 'template' &&
      typeof o.text === 'string' &&
      /^\{\{[\s\S]*\}\}$/.test(o.text)
    )
      return { ...o, text: o.text.slice(2, -2) } as T;
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, unbraceTemplates(v)])) as T;
  }
  return x;
}

function lexPhrase(rest: string): StepAction | undefined {
  const r = lexPhraseSealed(rest);
  if (!r?.lex) return r;
  const lex = bareTemplates(r.lex);
  return { ...r, lex: { ...lex, text: lex.text.replace(/"(\u0002\d+\u0002)"/g, '$1') } };
}

function lexPhraseSealed(rest: string): StepAction | undefined {
  const s = rest.trim();
  const chk = /^(ensure|verify)\s+(?:that\s+)?([\s\S]+)$/i.exec(s);
  if (chk) {
    const c = lexParseCheck(chk[2], { types: lexTypes });
    return {
      verb: 'assert',
      check: chk[1].toLowerCase() as 'ensure' | 'verify',
      lex: {
        text: chk[2],
        check: { subject: c.subject, claim: c.claim, ...(c.popped ? { popped: c.popped } : {}) },
        ...(c.hints.length ? { hints: c.hints } : {}),
      },
    };
  }
  if (!LEX_ACTIONS.test(s)) return undefined;
  // drag with locked-grammar queries on both sides (batch 28, G177): split at a `to` or `onto` that
  // leaves a query on each side; one quantified slot per step still holds.
  const dm = /^drag\s+([\s\S]+)$/i.exec(s);
  if (dm) {
    const body = dm[1];
    for (const m of outsideQuotes(body).matchAll(/\s+(?:to|onto)\s+/gi)) {
      const left = body.slice(0, m.index).trim();
      const right = body.slice(m.index! + m[0].length).trim();
      let q1: ReturnType<typeof lexParseQuery>;
      let q2: ReturnType<typeof lexParseQuery>;
      try {
        q1 = lexParseQuery(left, { types: lexTypes, filterOnly: true });
        q2 = lexParseQuery(right, { types: lexTypes, filterOnly: true });
      } catch {
        continue;
      }
      checkQuantifiedSlots([q1.query, q2.query], 'drag');
      const hints = [...q1.hints, ...q2.hints];
      return {
        verb: 'drag',
        target: { it: true },
        to: { it: true },
        lex: { text: left, query: q1.query, to: q2.query, ...(hints.length ? { hints } : {}) },
      };
    }
  }
  // The object: the shortest verb part that reads with "it" in its place, the rest a query.
  const cuts = [...s.matchAll(/\s+/g)].map((m) => m.index!);
  for (const k of cuts) {
    const head = s.slice(0, k);
    const tail = s.slice(k).trim();
    let base: StepAction;
    try {
      base = parseAction(`${head} it`);
    } catch {
      continue;
    }
    try {
      const q = lexParseQuery(tail, { types: lexTypes, filterOnly: true });
      return {
        ...base,
        target: { it: true },
        lex: { text: tail, query: q.query, ...(q.hints.length ? { hints: q.hints } : {}) },
      };
    } catch {}
  }
  // The object in the middle (`overwrite the Textbox where the label is "Notes" with "done"`): the
  // verb part before it and the rest after it read with "it" in its place.
  for (const k of cuts) {
    const head = s.slice(0, k);
    for (const j of cuts.filter((x) => x > k).reverse()) {
      const mid = s.slice(k, j).trim();
      const after = s.slice(j).trim();
      if (/^\u0002|^"/.test(mid) && !/[A-Z]/.test(outsideQuotes(mid))) continue;
      let base: StepAction;
      try {
        base = parseAction(`${head} it ${after}`);
      } catch {
        continue;
      }
      try {
        const q = lexParseQuery(mid, { types: lexTypes, filterOnly: true });
        return {
          ...base,
          target: { it: true },
          lex: { text: mid, query: q.query, ...(q.hints.length ? { hints: q.hints } : {}) },
        };
      } catch {}
    }
  }
  return undefined;
}

/**
 * The older phrase parser, with the locked grammar's forms around it (batch 28): wait until <claim>,
 * do not <action>, "... N times" after an action, and the lexicon for what only it reads.
 */
function parseActionLex(rest: string): StepAction {
  const wu = parseWaitUntil(rest);
  if (wu) {
    return {
      verb: 'wait',
      until: wu.claim,
      ...(wu.limits?.ms !== undefined ? { timeout: wu.limits.ms, orTime: true } : {}),
      ...(wu.limits?.times !== undefined ? { times: wu.limits.times, orTime: true } : {}),
    };
  }
  // A saved value's type goes after the value (held 2026-12-12 02:38 to 02:39): `save "hunter2"
  // mask as "pw"`; `as` only names, so `save X as mask "pw"` is dropped.
  const typed = /^(save\s+("[^"]*"|\u0002\d+\u0002))\s+(mask|raw|key)\s+(as\s[\s\S]*)$/i.exec(rest.trim());
  if (typed)
    return {
      ...parseActionLex(`${typed[1]} ${typed[4]}`),
      saveType: typed[3].toLowerCase() as 'mask' | 'raw' | 'key',
    };
  // `do not <action>` is dropped (locked 2026-12-12 01:45): a step that does nothing is not written.
  let old: StepAction | undefined;
  let err: unknown;
  const locked = LOCKED_ONLY.some((re) => re.test(outsideQuotes(rest)));
  if (!locked) {
    try {
      old = parseAction(rest);
    } catch (e) {
      err = e;
    }
  }
  if (old) {
    // "wait for the Loading": each type defines what wait for means (batch 28); Loading's is until gone.
    const wt = old.target as Description | undefined;
    if (
      old.verb === 'wait' &&
      wt &&
      !('it' in wt) &&
      wt.category &&
      !old.gone &&
      !/\bto\s+appear\b/i.test(rest)
    ) {
      const own = categoryWord(wt.category)?.own;
      if (own && getCategory(own)?.waitFor === 'gone') old = { ...old, gone: true };
    }
    // One quantified slot per step (batch 28): every Card to every Panel says neither each to each
    // nor paired in order.
    const quantOf = (x?: Target): Operand | undefined => {
      if (!x || 'it' in x) return undefined;
      const d = x as Description;
      const q = d.every ? 'every' : d.quantity === 'any' ? 'any' : undefined;
      return q ? { kind: 'thing', quant: q, states: [], filters: [] } : undefined;
    };
    checkQuantifiedSlots([quantOf(old.target), quantOf(old.to)], old.verb);
    // "click no Button": runs on zero members, so nothing is done (batch 28).
    const t = old.target as Description | undefined;
    if (t && !('it' in t) && t.quantity === 'no' && old.verb !== 'assert' && old.verb !== 'wait')
      return { ...old, noAction: 'no' };
    return old;
  }
  // "click the Button 3 times": only that phrase repeats (batch 28).
  const times = /^([\s\S]+?)\s+(\d+|\u0002\d+\u0002|"\u0002\d+\u0002")\s+times$/i.exec(rest.trim());
  if (times && !/^(?:press|repeat|wait)\b/i.test(rest.trim()))
    return { ...parseActionLex(times[1]), repeatTimes: unquoteWhole(times[2]) };
  let lex: StepAction | undefined;
  try {
    lex = lexPhrase(rest);
  } catch (e) {
    if (!err) err = e;
  }
  if (lex) {
    if (lex.lex?.query?.kind === 'thing' && lex.lex.query.quant === 'no') lex.noAction = 'no';
    return lex;
  }
  if (!err)
    try {
      return parseAction(rest);
    } catch (e) {
      err = e;
    }
  // `as "d"` after anything (held 2026-12-11 09:36). Read last, so a phrase with an `as` of its own
  // (save, get) keeps its reading.
  const named = /^([\s\S]+?)\s+as\s+("(?:\\.|[^"\\])*"|\u0002\d+\u0002)$/.exec(rest.trim());
  if (named && !/^(?:save|get)\b/i.test(rest.trim())) {
    const group = /^([\s\S]*?)\(([^()]+)\)$/.exec(named[1]);
    const inner = group ? `${group[1]}${group[2]}` : named[1];
    let read: StepAction | undefined;
    try {
      read = parseActionLex(inner);
    } catch {}
    if (read && !read.nameAs)
      return { ...read, nameAs: { name: unquoteWhole(named[2]), ...(group ? { whole: true } : {}) } };
  }
  throw err;
}

function parsePhrase(raw: string): StepAction {
  let actor: string | undefined;
  let rest: string;
  try {
    ({ actor, rest } = subjectOf(raw));
  } catch (e) {
    // "Word verbs ..." may be a project sentence rather than an unknown actor.
    const s = raw.trim();
    const c = custom.find((x) => x.pattern.test(s));
    if (!c) throw e;
    const m = c.pattern.exec(s)!;
    return { verb: 'custom', custom: c.name, args: m.slice(1).map((x) => (x === undefined ? x : unq(x))) };
  }
  let builtIn: StepAction | undefined;
  let err: unknown;
  // "... if visible", "... if non-blank" at the end: a quiet condition on what the action works on.
  let onlyIf: string | undefined;
  const cond = new RegExp(`\\s+if\\s+(${ONLY_IF.join('|')})$`, 'i').exec(rest);
  if (cond && !/^(?:if|else|ensure|verify)\b/i.test(rest)) {
    onlyIf = cond[1].toLowerCase().replace(/\s+/g, ' ');
    rest = rest.slice(0, cond.index);
  }
  // "... in Alice's Browser" / "... in the "Admin" Browser" at the end: that browser, for this phrase.
  let inBrowser: StepAction['inBrowser'];
  const tail =
    /\s+in\s+(?:User\s+)?([A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)'s\s+Browser$/.exec(rest) ??
    new RegExp(`\\s+in\\s+the\\s+${QV}\\s+Browser$`).exec(rest);
  if (tail && !/^(?:switch|open|close)\b/i.test(rest)) {
    inBrowser = tail[0].includes("'s") ? { owner: tail[1] } : { name: qv(tail, 1) };
    rest = rest.slice(0, tail.index);
  }
  // "... in the "Calculator" App" / "... on the desktop" at the end: that app, for this phrase.
  let inApp: StepAction['inApp'];
  const appTail =
    new RegExp(`\\s+in\\s+the\\s+${QV}\\s+App$`).exec(rest) ?? /\s+on\s+the\s+desktop$/.exec(rest);
  if (!inBrowser && appTail && !/^(?:switch|open|close|in|on)\b/i.test(rest)) {
    inApp = appTail[0].includes('desktop') ? { desktop: true } : { name: qv(appTail, 1) };
    rest = rest.slice(0, appTail.index);
  }
  // "... horizontally first" / "vertically first" / "straight" at the end of an action that moves
  // the mouse: the path it takes (Dan, 2026-12-05, locked).
  let path: StepAction['path'];
  const pathTail = /\s+(straight|horizontally\s+first|vertically\s+first)$/i.exec(rest);
  if (pathTail && /^(?:hover|move|drag)\b/i.test(rest)) {
    path = /^h/i.test(pathTail[1]) ? 'horizontal' : /^v/i.test(pathTail[1]) ? 'vertical' : 'straight';
    rest = rest.slice(0, pathTail.index);
  }
  try {
    builtIn = parseActionLex(rest);
    if (path) builtIn = { ...builtIn, path };
    if (inBrowser) builtIn = { ...builtIn, inBrowser };
    if (inApp) builtIn = { ...builtIn, inApp };
    if (onlyIf) builtIn = { ...builtIn, onlyIf };
  } catch (e) {
    err = e;
  }
  const s = raw.trim();
  for (const c of custom) {
    const m = c.pattern.exec(s);
    if (!m) continue;
    if (builtIn && !c.override)
      throw new PbError(
        'E_AMBIGUOUS',
        `"${s}" matches both a built-in step and the project step "${c.name}"`,
        {
          possibleCause: `this may be because the project step's pattern also reads as a built-in step, and it is not registered with { override: true }`,
        },
      );
    return { verb: 'custom', custom: c.name, args: m.slice(1).map((x) => (x === undefined ? x : unq(x))) };
  }
  if (!builtIn) {
    // "Alice clicks ..." (the old form): say how to write it now.
    const first = s.split(/\s+/).slice(0, 3).join(' ').toLowerCase();
    const name = [...actors.keys()].find((n) => first === n || first.startsWith(`${n} `));
    if (name && err instanceof PbError)
      throw new PbError('E_INPUT', `${err.message}; to name an actor, write "${ACTOR_KEYWORD} ${s}"`, {
        possibleCause: `this may be because a name before the verb is read as an actor only with ${ACTOR_KEYWORD} (${ACTOR_KEYWORD} ${s})`,
      });
    throw err;
  }
  return actor ? { actor, ...builtIn } : builtIn;
}

// ---------- writing ----------

/** (A, B, or C); two items: (A or B). */
export function writeParenList(items: string[], by: 'and' | 'or'): string {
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
  if (a.verb === 'wait' && a.until !== undefined)
    return `wait until ${a.until}${a.orTime ? writeLimits({ ...(a.timeout !== undefined ? { ms: a.timeout } : {}), ...(a.times !== undefined ? { times: a.times } : {}) }) : ''}`;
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

/**
 * Write a plan as a sentence. Phrases whose action is unchanged keep the text they were typed
 * with, and joiners keep their spelling; new or edited phrases use the canonical words.
 */
/** The older writer of a whole sentence: kept for the older reader's own tests. The grammar's is write.ts. */
export function writeLegacySentence(
  actions: StepAction[],
  raw?: Plan['raw'],
  original?: StepAction[],
): string {
  let out = '';
  actions.forEach((a, i) => {
    const same = raw && original?.[i] && JSON.stringify(original[i]) === JSON.stringify(a);
    const text = same ? raw.phrases[i] : a.verb === 'custom' ? (raw?.phrases[i] ?? '') : writeAction(a);
    const prev = actions[i - 1]?.verb;
    const join = a.gesture
      ? ' -> '
      : a.chained
        ? '; '
        : prev === 'else'
          ? ' '
          : prev === 'repeat'
            ? actions[i - 1].each?.colon
              ? ': '
              : ', '
            : prev === 'context' ||
                prev === 'if' ||
                prev === 'elseif' ||
                a.verb === 'else' ||
                a.verb === 'elseif'
              ? ', '
              : ', then ';
    if (i) out += raw?.joins[i - 1] ?? join;
    out += text;
  });
  if (actions[actions.length - 1]?.endsColon && !out.trimEnd().endsWith(':')) out += ':';
  return out;
}

// ---------- the editor's phrase rows ----------

function phraseOf(a: StepAction, raw: string): Phrase[] {
  if (a.verb === 'custom') return [{ kind: 'action', text: raw }];
  if (a.verb === 'if' || a.verb === 'elseif' || a.verb === 'else' || a.verb === 'repeat')
    return [{ kind: 'action', text: writeAction(a) }];
  const p: Phrase[] = [];
  if (a.actor) p.push({ kind: 'actor', text: a.actor });
  const text = writeAction({ ...a, actor: undefined });
  const t = a.target ? T(a.target) : '';
  const v = a.value !== undefined ? V(a.value) : '';
  // Split the canonical text into action words, values and targets for the phrase rows.
  if (a.verb === 'context' && a.contexts) return [...p, { kind: 'context', text: writeAction(a) }];
  if (a.verb === 'context')
    return [
      ...p,
      { kind: 'context', text: `${a.not ? 'not ' : ''}${a.relation ?? 'in'}` },
      { kind: 'target', text: t },
    ];
  if (a.verb === 'assert')
    return [...p, { kind: 'action', text: a.check! }, { kind: 'check', text: checkText(a) }];
  const at = t ? text.indexOf(t) : -1;
  const av = v ? text.indexOf(v) : -1;
  const cuts = [
    ...(at >= 0 ? [{ at, len: t.length, kind: 'target' as const }] : []),
    ...(av >= 0 ? [{ at: av, len: v.length, kind: 'value' as const }] : []),
  ].sort((x, y) => x.at - y.at);
  let pos = 0;
  let first = true;
  for (const c of cuts) {
    const before = text.slice(pos, c.at).trim();
    if (before) p.push({ kind: first ? 'action' : 'joiner', text: before });
    first = false;
    p.push({ kind: c.kind, text: text.slice(c.at, c.at + c.len) });
    pos = c.at + c.len;
  }
  const after = text.slice(pos).trim();
  if (after) p.push({ kind: first ? 'action' : 'joiner', text: after });
  return p;
}

/** Parse a whole sentence (one or more chained phrases). */
/**
 * The first pass (Dan, 2026-12-02): templates ({{ }}) and pills ([[ ]]) are sealed into one token
 * each before the sentence is read, so nothing inside them counts as syntax (a quote, a pipe, an
 * underscore, a bracket). A sealed token outside quotes stands as a quoted value. After parsing,
 * the tokens are put back as written.
 */
function seal(sentence: string): { text: string; restore: <T>(v: T) => T } {
  const tokens: string[] = [];
  let out = '';
  let quote = '';
  for (let i = 0; i < sentence.length; ) {
    const c = sentence[i];
    const open = sentence.startsWith('{{', i) ? '{{' : sentence.startsWith('[[', i) ? '[[' : '';
    if (open) {
      const close = open === '{{' ? '}}' : ']]';
      let depth = 0;
      let q = '';
      let j = i;
      for (; j < sentence.length; j++) {
        const d = sentence[j];
        if (q) {
          if (d === '\\') j++;
          else if (d === q) q = '';
          continue;
        }
        if (open === '{{' && (d === '"' || d === "'")) q = d;
        else if (sentence.startsWith(open, j)) {
          depth++;
          j++;
        } else if (sentence.startsWith(close, j)) {
          depth--;
          j++;
          if (!depth) break;
        }
      }
      if (depth) {
        out += c;
        i++;
        continue;
      }
      const tok = sentence.slice(i, j + 1);
      tokens.push(tok);
      out += quote ? `\u0001${tokens.length - 1}\u0001` : `"\u0002${tokens.length - 1}\u0002"`;
      i = j + 1;
      continue;
    }
    if (quote) {
      if (c === '\\') {
        out += c + (sentence[i + 1] ?? '');
        i += 2;
        continue;
      }
      if (c === quote || (quote === '“' && c === '”')) quote = '';
    } else if (
      c === '"' ||
      c === '“' ||
      c === '`' ||
      ((c === "'" || c === '~') && !/\w/.test(sentence[i - 1] ?? ''))
    )
      quote = c;
    out += c;
    i++;
  }
  const restore = <T>(v: T): T => {
    if (typeof v === 'string')
      return (
        /[\u0001\u0002]/.test(v)
          ? v.replace(/[\u0001\u0002](\d+)[\u0001\u0002]/g, (_m, n: string) => tokens[Number(n)])
          : v
      ) as T;
    if (Array.isArray(v)) return v.map(restore) as T;
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, restore(x)])) as T;
    return v;
  };
  return { text: out, restore };
}

/** Set while reading a sentence whose "it" is given from outside (a type's own way, G116). */
let itFromOutside = false;

/** Read a sentence in which "it" stands for an element given from outside (a variant's own verb). */
export function parseSentenceWithIt(sentence: string): Plan {
  itFromOutside = true;
  try {
    return parseSentence(sentence);
  } finally {
    itFromOutside = false;
  }
}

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

/**
 * The reader of the wordings before the grammar core: kept only to move older steps to the grammar
 * (grammar.migrate). Nothing runs from it.
 */
export function parseLegacy(sentence: string): Plan {
  const slot = failureSlot(sentence);
  if (slot) return { ...parseLegacy(slot.rest), sentence, ifItFails: slot.ifItFails };
  if (!tokensIn(sentence)) return parseSealed(sentence);
  const { text, restore } = seal(sentence);
  try {
    const p = parseSealed(text);
    const out = restore({
      ...p,
      sentence,
      raw: { phrases: p.raw.phrases.map((x) => unsealRaw(x, restore)), joins: p.raw.joins },
    });
    out.actions = out.actions.map((a) => (a.lex ? { ...a, lex: unbraceTemplates(a.lex) } : a));
    return out;
  } catch (e) {
    if (e instanceof PbError)
      throw new PbError(e.code, restore(e.message), {
        possibleCause: restore(e.possibleCause),
        candidates: restore(e.candidates),
      });
    throw e;
  }
}

/** A what that is one quoted value ("{{orders}}") loses its quotes; anything else is kept as written. */
const unquoteWhole = (s: string) => {
  const m = /^"([^"]*)"$/.exec(s);
  return m ? m[1] : s;
};

const tokensIn = (s: string) => s.includes('{{') || s.includes('[[');

/** Raw phrase text as written: auto-quoted tokens lose the quotes they were given. */
function unsealRaw(x: string, restore: <T>(v: T) => T): string {
  return restore(x.replace(/"(\u0002\d+\u0002)"/g, '$1'));
}

const startsWithVerb = (raw: string) => {
  const w = /^\s*([A-Za-z][\w-]*)/.exec(raw)?.[1];
  return (
    !!w &&
    (VERB_WORDS.has(w.toLowerCase()) ||
      w === 'I' ||
      w === ACTOR_KEYWORD ||
      /^(if|else|repeat)$/i.test(w) ||
      (/^for$/i.test(w) && LOOP_START.test(raw)))
  );
};

/** The words of `prev` that make `raw` a phrase: its verb (with an actor before it, if any). */
function verbPrefix(prev: string, raw: string): string {
  const words = prev.trim().split(/\s+/);
  for (let n = 1; n <= Math.min(5, words.length - 1); n++) {
    const prefix = words.slice(0, n).join(' ');
    try {
      parsePhrase(`${prefix} ${raw}`);
      return prefix;
    } catch {}
  }
  throw new PbError('E_INPUT', `"${raw}" has no verb, and the one before it ("${prev}") doesn't fit it`, {
    possibleCause: `this may be because the phrase has no verb of its own and does not continue the one before it ("ensure ${raw}" has one)`,
  });
}

function carryVerb(prev: string, raw: string): StepAction {
  return parsePhrase(`${verbPrefix(prev, raw)} ${raw}`);
}

/**
 * Parse a phrase; when it fails because two phrases ran together with "and" and no comma, say so
 * (Dan, 2026-12-03, locked: a missing comma is an error with a hint, never a guess).
 */
function parsePhraseOrHint(raw: string): StepAction {
  try {
    return parsePhrase(raw);
  } catch (e) {
    // A more precise error already says what is wrong ("mixes or and and").
    if (/mixes/.test((e as Error).message)) throw e;
    const re = /\s+and\s+(?=(?:the|a|an|all\s+of|any\s+of)\s)/gi;
    for (let m = re.exec(raw); m; m = re.exec(raw)) {
      const left = raw.slice(0, m.index);
      const right = raw.slice(m.index + m[0].length);
      try {
        parsePhrase(left);
        carryVerb(left, right);
      } catch {
        continue;
      }
      throw new PbError('E_INPUT', `two phrases run together in "${raw}": a comma separates them`, {
        possibleCause: `this may be because no comma between the two phrases (${left}, ${right})`,
      });
    }
    throw e;
  }
}

function parseSealed(full: string): Plan {
  // Periods mean nothing (2026-12-04, locked): a stray one at the end is left out. A colon at the
  // end hands what the last phrase found to the nested steps.
  let sentence = full.trimEnd();
  // More than one at the end is a slip, said as one (R12-10), not read as part of the last word.
  const dots = /\.{2,}$/.exec(sentence);
  if (dots)
    throw new PbError('E_INPUT', `a sentence can end in one period; remove the extra "${dots[0]}"`, {
      possibleCause: `this may be because the sentence ends in "${dots[0]}" (${sentence.slice(0, -dots[0].length)}. ends in one)`,
    });
  if (/[^.]\.$/.test(sentence)) sentence = sentence.slice(0, -1).trimEnd();
  const colon = sentence.endsWith(':');
  if (colon) sentence = sentence.slice(0, -1).trimEnd();
  const { phrases: parts, joins } = splitWithJoins(sentence);
  if (!parts.length) throw new PbError('E_INPUT', 'empty step');
  const actions: StepAction[] = [];
  const phrases: Phrase[] = [];
  const carried: string[] = [];
  let ifs = 0;
  parts.forEach((raw, i) => {
    let a: StepAction;
    let m: RegExpExecArray | null;
    if ((m = /^else\s+if\s+([\s\S]+)$/i.exec(raw))) a = { verb: 'elseif', ...parseCondition(m[1]) };
    else if (/^else$/i.test(raw)) a = { verb: 'else' };
    else if ((m = /^if\s+([\s\S]+)$/i.exec(raw))) a = { verb: 'if', ...parseCondition(m[1]) };
    else if (/^repeat\s/i.test(raw) || LOOP_START.test(raw)) {
      // for every|any|no <what> [as "name"], repeat N times, repeat until|while <claim> (batch 28);
      // a loop takes any how-many word an action takes (held 2026-12-11 18:25): for 3 Buttons, for the only 3 Rows;
      // the old "repeat for every|any" reads as for (judgment call 5).
      const h = parseLoopHead(raw);
      if (!h)
        throw new PbError('E_INPUT', `cannot read the loop head "${raw}"`, {
          possibleCause:
            'this may be because the loop names nothing to go through (for every Row, repeat 3 times, repeat until …)',
        });
      a =
        h.kind === 'for'
          ? {
              verb: 'repeat',
              each: {
                need: h.need,
                what: unquoteWhole(h.what),
                // for is a context phrase like "in the Row" (batch 28): its member scopes what
                // follows and is "it" there, colon or not.
                context: true,
                ...(/^:/.test(joins[i] ?? '') ? { colon: true } : {}),
                ...(h.as ? { as: h.as } : {}),
              },
            }
          : {
              verb: 'repeat',
              loop: h.kind === 'times' ? { kind: 'times', times: unquoteWhole(h.times) } : h,
            };
    } else if (i && /^,\s*$/.test(joins[i - 1] ?? '') && !startsWithVerb(raw)) {
      // No verb of its own after a comma: the verb before it carries over.
      const prev = carried[i - 1] ?? parts[i - 1];
      a = carryVerb(prev, raw);
      carried[i] = `${verbPrefix(prev, raw)} ${raw}`;
    } else a = parsePhraseOrHint(raw);
    if (i && /^\s*;\s*$/.test(joins[i - 1] ?? '')) a.chained = true;
    if (i && /^\s*->\s*$/.test(joins[i - 1] ?? '')) a.gesture = true;
    if (a.verb === 'if' && ++ifs > 1)
      throw new PbError('E_INPUT', `one "if" per sentence: "${sentence}"`, {
        possibleCause:
          'this may be because a sentence holds one "if"; ifs inside ifs are if blocks or separate steps',
      });
    if ((a.verb === 'elseif' || a.verb === 'else') && !actions.some((x) => x.verb === 'if'))
      throw new PbError('E_INPUT', `"${raw}" has no "if" before it`);
    if (a.verb === 'else' && actions.some((x) => x.verb === 'else'))
      throw new PbError('E_INPUT', `two "else" parts in "${sentence}"`);
    if (a.verb === 'repeat' && actions.some((x) => x.verb === 'repeat'))
      throw new PbError('E_INPUT', `one "repeat" per sentence: "${sentence}"`, {
        possibleCause:
          'this may be because a sentence holds one "repeat"; a loop inside a loop is a repeat block inside a repeat block',
      });
    if ((a.verb === 'elseif' || a.verb === 'else') && actions.some((x) => x.verb === 'repeat'))
      throw new PbError('E_INPUT', `"${raw}" after a repeat: the repeat covers the rest of the sentence`, {
        possibleCause:
          'this may be because the repeat takes in the rest of the sentence, so the if lands in the loop (an if before the repeat, or blocks, keep them apart)',
      });
    if (
      ['if', 'elseif', 'else', 'repeat'].includes(a.verb) &&
      i === parts.length - 1 &&
      !(colon && a.verb === 'repeat')
    )
      throw new PbError('E_INPUT', `"${raw}" has no phrase after it`, {
        possibleCause:
          'this may be because an "if" or "repeat" at the end of a sentence has nothing to run (if the "Cookie" Banner is visible, click the "Accept" Button)',
      });
    const named = (x?: Target) => x && !('it' in x);
    const refers = (x?: Target) => x && 'it' in x;
    if (
      !itFromOutside &&
      !a.lex &&
      // A loop over members hands each one down as "it" (batch 26).
      !actions.some((x) => x.verb === 'repeat' && x.each) &&
      (refers(a.target) || refers(a.to)) &&
      !actions.some((x) => named(x.target) || named(x.to) || named(x.cond?.target))
    ) {
      throw new PbError('E_INPUT', `"it" in "${raw}" has nothing to refer to`, {
        possibleCause: 'this may be because no element is named before "it" in the sentence',
      });
    }
    // `it` after two subjects joined by `and` is refused (lexicon, references, held 11:42 to 11:49,
    // row 14): `them` means all of them; `it` would have to guess one.
    if (!itFromOutside && (refers(a.target) || refers(a.to)) && /(^|[\s,(])it(?=$|[\s,.)])/i.test(raw)) {
      const prev = [...actions]
        .reverse()
        .find((x) => named(x.target) || named(x.to) || named(x.cond?.target));
      const subj = prev ? [prev.target, prev.to, prev.cond?.target].find(named) : undefined;
      const list = subj ? (subj as { list?: { items: unknown[]; joined?: string } }).list : undefined;
      if (list && list.joined === 'and' && list.items.length > 1)
        throw new PbError(
          'E_INPUT',
          `"it" in "${raw}" could mean any of ${list.items.length} subjects joined by "and"`,
          {
            possibleCause:
              'this may be because "it" stands for one thing; say "them" for all of them, or name the one meant',
            candidates: [raw.replace(/(^|[\s,(])it(?=$|[\s,.)])/i, '$1them')],
          },
        );
    }
    if (a.verb === 'context' && i === parts.length - 1 && !colon)
      throw new PbError('E_INPUT', `"${raw}" sets a context but no phrase follows it`, {
        possibleCause:
          'this may be because a context phrase applies to what follows it; with nothing after it, the colon that makes it the context of nested steps is missing',
      });
    if (colon && i === parts.length - 1 && a.verb === 'run')
      throw new PbError('E_INPUT', `"${raw}:" a step that runs a flow takes no colon`, {
        possibleCause:
          'this may be because a flow is sealed and gets only its map, so it cannot be a context; steps nested under it are ordinary follow-ups',
      });
    // A phrase that names what it found (as "d") hands the name to the steps nested under its colon.
    if (colon && i === parts.length - 1 && a.verb !== 'context' && a.verb !== 'repeat' && !a.nameAs)
      throw new PbError('E_INPUT', `"${raw}:" a colon goes after a phrase that finds something`, {
        possibleCause:
          'this may be because only a phrase that finds something can be the context of nested steps (in the "Orders" Table:)',
      });
    actions.push(a);
    if (i)
      phrases.push({
        kind: 'joiner',
        text:
          actions[i - 1].verb === 'repeat'
            ? actions[i - 1].each?.colon
              ? ':'
              : ','
            : actions[i - 1].verb === 'context'
              ? ','
              : 'then',
      });
    phrases.push(...phraseOf(a, raw));
  });
  // A colon header keeps its colon on the last phrase, so writing it back keeps it (round 2 finding 1).
  if (colon && actions.length) {
    const last = actions[actions.length - 1];
    last.endsColon = true;
    if (last.verb === 'repeat' && last.each) last.each.colon = true;
  }
  return {
    sentence: full,
    actions,
    phrases,
    raw: { phrases: parts, joins },
    ...(colon ? { colon: true } : {}),
  };
}

// ---------- the phrase table ----------

/**
 * One example of every sentence form the grammar reads, by verb. The Workbench offers these;
 * a test checks that each parses and that writing the parse gives the example back.
 */
/**
 * The phrase table in the grammar's wording (the grammar core, 2026-12-13): one example of each form,
 * as the writer writes it. LEGACY_PHRASES keeps the older wording for the older reader's tests.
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

export const LEGACY_PHRASES: { verb: string; example: string }[] = [
  ...VERBS.map((v) => ({ verb: v.verb, example: v.example })),
  { verb: 'press', example: 'press "Enter" on the "Search" Textbox' },
  { verb: 'press', example: 'press "Tab" 3 times' },
  { verb: 'press', example: 'press "Control[A C]" on the "Notes" Textbox' },
  { verb: 'press', example: 'press "Select all"' },
  { verb: 'press', example: 'press "Meta+A" for Mac, "Control+A" for Windows and Linux' },
  { verb: 'press', example: 'press "Control+Shift[ArrowLeft ArrowLeft]"' },
  { verb: 'click', example: 'click the "Row 3" Cell holding "Shift"' },
  { verb: 'click', example: 'middle-click the "Docs" Link' },
  { verb: 'mouse', example: 'release the mouse on the "Bin" Region' },
  { verb: 'mouse', example: 'move the mouse by 40, 0' },
  { verb: 'drag', example: 'drag the "Slider" Slider by 40, 0' },
  { verb: 'network', example: 'when the page calls "/api/orders", answer with "{{orders}}"' },
  { verb: 'network', example: 'when the page calls "/api/pay", answer with status 500' },
  { verb: 'network', example: 'block requests to "analytics"' },
  { verb: 'network', example: 'stop answering "/api/orders"' },
  { verb: 'network', example: 'go offline' },
  { verb: 'network', example: 'wait for the request to "/api/save"' },
  { verb: 'clock', example: 'set the clock to "2026-01-01T09:00:00"' },
  { verb: 'clock', example: 'move the clock forward 2 minutes' },
  { verb: 'clock', example: 'let the clock run' },
  { verb: 'passkey', example: 'add a passkey device to the browser' },
  { verb: 'passkey', example: 'save the passkeys as "keys"' },
  { verb: 'passkey', example: 'use the passkeys "{{keys}}"' },
  { verb: 'download', example: 'wait for the download' },
  { verb: 'end', example: 'end the test here because "the feature is off"' },
  { verb: 'end', example: 'fail the test with "the order was not created"' },
  { verb: 'forget', example: 'forget "token", "orderId"' },
  { verb: 'track', example: 'track "{{orderId}}" as an "order" that was created' },
  { verb: 'track', example: 'track it as a "case"' },
  { verb: 'attach', example: 'attach a new file "notes.txt" with "{{notes}}" to the "Upload" Button' },
  { verb: 'select', example: 'select "Red", "Blue" from the "Colors" Listbox' },
  { verb: 'wait', example: 'wait until the "Loading" Text is not displayed' },
  { verb: 'wait', example: 'wait up to 2 minutes for the "Report" Link' },
  { verb: 'wait', example: 'wait for loading to finish' },
  { verb: 'wait', example: 'wait for the "Done" Text or 20 seconds' },
  {
    verb: 'hover',
    example: 'hover over the "File" Menuitem; hover over the "Export" Menuitem; click the "PDF" Menuitem',
  },
  {
    verb: 'hover',
    example: 'hover over the "File" Menuitem -> hover over the "Export" Menuitem -> click the "PDF" Menuitem',
  },
  { verb: 'hover', example: 'hover over the "Export" Menuitem horizontally first' },
  { verb: 'drag', example: 'drag the "Card" Item to the "Done" List vertically first' },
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
  { verb: 'switch', example: "switch to Alice's Browser" },
  { verb: 'close', example: 'close the Browser' },
  // Desktop apps are contexts like browsers (Phase 61).
  { verb: 'switch', example: 'switch to the "Calculator" App' },
  { verb: 'switch', example: 'switch to the desktop' },
  { verb: 'context', example: 'in the "Calculator" App, click the "Seven" Button' },
  { verb: 'context', example: 'on the desktop, click the "Start" Button' },
  { verb: 'click', example: 'click the "Seven" Button in the "Calculator" App' },
  { verb: 'close', example: 'close the App' },
  { verb: 'close', example: 'close the "Notepad" App' },
  { verb: 'dialog', example: 'accept the Dialog with "Ava"' },
  { verb: 'if', example: 'if the "Accept cookies" Button is visible, click it' },
  // The locked grammar (batches 17 to 28).
  { verb: 'repeat', example: 'for every "Order" Row, click it' },
  { verb: 'repeat', example: 'repeat 3 times, click the "Add" Button' },
  { verb: 'repeat', example: 'repeat until the "Done" Text is visible or 5 times, click the "Next" Button' },
  { verb: 'click', example: 'click the "Add" Button 3 times' },
  { verb: 'click', example: 'click the 2nd Cell in every Row' },
  { verb: 'wait', example: 'wait until the "Done" Text is visible or 20 seconds' },
  { verb: 'assert', example: 'ensure the Row with every Checkbox checked' },
  { verb: 'assert', example: 'ensure Checkbox #2 is checked' },
  {
    verb: 'if',
    example:
      'if the "Plan" Text is "Pro", click the "Upgrade" Link, else if {{trial}}, click the "Extend" Link, else click the "Buy" Button',
  },
  {
    verb: 'if',
    example:
      'click the "Menu" Button, then if {{note}} has a value, enter "{{note}}" into the "Note" Textbox',
  },
  { verb: 'dialog', example: 'dismiss the Dialog' },
  { verb: 'click', example: 'click every "Remove" Button' },
  { verb: 'click', example: 'click the Button starting with "Sav"' },
  { verb: 'assert', example: 'verify the "Total" Text contains "12"' },
  { verb: 'assert', example: 'ensure the "Total" Text is "$12.50"' },
  { verb: 'assert', example: 'ensure the "Total" Text starts with "$"' },
  { verb: 'assert', example: 'ensure the "Name" Textbox is "Ada"' },
  { verb: 'assert', example: 'ensure the "Email" Textbox has an error "is required"' },
  { verb: 'assert', example: 'ensure the "Email" Textbox has no error' },
  { verb: 'assert', example: 'ensure the "Name" Textbox has the value attribute "Ada"' },
  { verb: 'assert', example: 'ensure the "Save" Button has no data-busy attribute' },
  { verb: 'assert', example: 'ensure the "Name" Textbox has a warning' },
  { verb: 'assert', example: 'ensure the "Password" Textbox has info "8 letters"' },
  { verb: 'assert', example: 'ensure the "Error" Text is not visible' },
  { verb: 'assert', example: 'ensure the "Saved" Text was visible' },
  { verb: 'assert', example: 'ensure the "Saved" Text has appeared' },
  { verb: 'assert', example: 'ensure the "Error" Text was not visible in the last 5 seconds' },
  { verb: 'assert', example: 'ensure the "Status" Text has become "Done"' },
  { verb: 'assert', example: 'ensure the "Name" Textbox was "Ada"' },
  { verb: 'assert', example: 'ensure the "Panel" Button is expanded' },
  { verb: 'assert', example: 'ensure the "Draft" Text exists' },
  { verb: 'assert', example: 'ensure the "Cart" Region does not contain "pen"' },
  { verb: 'assert', example: 'ensure the title is "Shop"' },
  { verb: 'assert', example: 'verify the URL contains "/cart"' },
  { verb: 'assert', example: 'ensure the Rows count in the "Orders" Table is 3' },
  { verb: 'assert', example: 'ensure there is no "Error" Text' },
  { verb: 'assert', example: 'ensure "{{total}}" equals "12.50"' },
  { verb: 'assert', example: 'ensure "{{count}}" is greater than 3' },
  { verb: 'assert', example: 'ensure the Dialog says "Saved"' },
  { verb: 'run', example: 'run "Sign in" with "{{users.admin}}"' },
  { verb: 'run', example: 'run "Upload" in the background' },
  { verb: 'run', example: 'run "Greet" without my settings' },
  { verb: 'run', example: 'run "Greet" passing the current context' },
  { verb: 'run', example: 'when the test ends, run "Delete the order" with "{{order}}"' },
  { verb: 'wait', example: 'wait until the "Upload" step has finished' },
  { verb: 'wait', example: 'wait up to 2 minutes until the "Report" step has passed' },
  { verb: 'save', example: 'save "Ada" as "name"' },
  { verb: 'save', example: 'save as "total"' },
  { verb: 'get', example: 'get "caseId" matching "CASE-\\\\d+" from "{{email.body}}"' },
  { verb: 'get', example: 'get the "email" property from "{{inbox}}" as "mails"' },
  { verb: 'get', example: 'get the query "users[active].name" from "{{data}}" as "names"' },
  { verb: 'get', example: 'get every Row in the "Orders" Table as "rows"' },
  { verb: 'save', example: 'save the "Order ID" Text as "id" to the test' },
  { verb: 'save', example: 'save the Rows count in the "Orders" Table as "rows"' },
  { verb: 'save', example: 'save "{{rows}}" as "rows" as one entry' },
  { verb: 'save', example: 'save "{{env}}" as "baseEnv" as a constant to the run' },
  { verb: 'save', example: 'save the "Total" Text as "totals" keeping numbers only' },
  { verb: 'save', example: 'insert "Ada" into "order.names"' },
  { verb: 'save', example: 'overwrite "orderId" with "O-1"' },
  { verb: 'save', example: 'set "users[role=\'admin\'].status" to "active"' },
];

/** The phrase table plus the project's own sentences (defineStep patterns). */
export function phraseTable(): { verb: string; example: string; custom?: boolean }[] {
  return [
    ...PHRASES,
    ...custom.map((c) => ({ verb: 'custom', example: c.name.replace(/^custom:/, ''), custom: true })),
  ];
}

/** Join phrase rows back into one sentence (quoted values are never touched). */
export function joinPhrases(phrases: Phrase[]): string {
  let out = '';
  for (const p of phrases) {
    const t = p.text.trim();
    if (!t) continue;
    if (p.kind === 'joiner' && t === 'then') out += ', then';
    else if (p.kind === 'joiner' && t === ',') out += ',';
    else out += `${out ? ' ' : ''}${t}`;
  }
  return out;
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
  dialog: 'Accept or dismiss the dialog that is open, or the one the phrase before opens; answer a prompt with text.',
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
