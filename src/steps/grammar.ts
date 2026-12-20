// Reusable step sentences: the phrase schema, the parser, and the writer. A sentence becomes a
// plan: actions (what runs), phrases (rows for the editor), and the raw text of each phrase and
// joiner (so an unedited sentence is written back exactly as it was typed).
//
// The grammar (the backbone) reads every line; the binder makes the plan; this file holds the
// plan's shape and writes a plan back in the grammar's wording.
import { BROWSER_PROPS } from './browserprops.ts';
import {
  type Description,
  customTagOf,
  formatDescription,
  quote,
  useThingReader,
} from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import {
  read,
  type Reading,
  type ReadingNode,
  type Source,
  TEMPLATES,
  WORDS,
  writeNode,
  writeReading,
} from '../backbone/index.ts';
import { isReference, referenceEnd, references } from '../template/index.ts';
import type { KeysBySystem, MousePath } from '../driver/index.ts';
import type { Tense } from './tense.ts';
import { afterFailureSlot, bindLine, describeText, wheneverReading } from './bind.ts';
import { afterActor, stepEngine } from './core.ts';
import {
  type Check as LexCheck,
  type LoopHead,
  type Operand,
  writeOperand as lexWriteOperand,
  writeLoopHead,
  ordersValues,
} from '../lexicon/index.ts';

/** The mark of a word key the grammar has: only `word` and the binder give one. */
declare const grammarWord: unique symbol;

/**
 * What an action of the plan is, by the grammar's own name: the key of the word that made it (a
 * verb such as `double-click`, `ensure` or `verify` for a check, `if`, `in` for a context), or,
 * where no word opens it, the template that did (`else`, `repeat`, `opener.hood`,
 * `step.whenever`, `step.define`), or `group`, the one name the plan adds: actions run as one (what
 * parentheses, a mode word with a colon or an opener cover). The runner has no names of its own.
 */
type Word = string & { readonly [grammarWord]: true };

const shippedKeys = new Set<string>(['group']);

/**
 * A word of the shipped grammar by its key, for code that names one (a binder, the runner). A key
 * the shipped grammar lacks fails at once, so no name of the runner's own can stand in a plan.
 */
export function word(key: string): Word {
  if (shippedKeys.size === 1)
    for (const k of [...WORDS.map((w) => w.key), ...TEMPLATES.map((t) => t.id)]) shippedKeys.add(k);
  if (!shippedKeys.has(key))
    throw new PbError(
      'E_INTERNAL',
      `"${key}" is no word of the grammar: a plan names its actions by the grammar's words`,
    );
  return key as Word;
}

/** A check: an action its mode word made (`ensure`, `verify`). */
export const isCheck = (a: { word: Word }): boolean => a.word === 'ensure' || a.word === 'verify';

/** The shipped grammar's verbs by key: what each word is tagged, needs and gives back. */
const VERB_DEFS = new Map(WORDS.filter((w) => w.kind === 'verb').map((w) => [w.key, w]));
const givesShape = (a: StepAction): string | undefined =>
  (VERB_DEFS.get(a.word)?.gives as { shape?: string } | undefined)?.shape;

/**
 * An action on an element of the page: its word gives the element back and ends in no state of
 * its own (an outcome verb's type says how it is done). A set of a saved name, the Clock or the
 * Browser's storage is no action on an element.
 */
export const actsOnElement = (a: StepAction): boolean =>
  givesShape(a) === 'the element' &&
  !VERB_DEFS.get(a.word)?.ends &&
  !a.browserOp &&
  !a.clock &&
  !(a.word === 'set' && a.saveAs !== undefined);

/** An action that moves the page: one on an element, or one whose word gives back the address. */
export const movesOnPage = (a: StepAction): boolean => actsOnElement(a) || givesShape(a) === 'the address';

/** An action that types into a field (its word needs a thing that takes typing, or sets a thing). */
export const typesText = (a: StepAction): boolean =>
  actsOnElement(a) &&
  (JSON.stringify(VERB_DEFS.get(a.word)?.needs ?? '').includes('typeable') || a.word === 'set');

/** What an arrow can join besides an action on an element: keys, typing at the focus, a wait, the mouse. */
export const isGesture = (a: StepAction): boolean =>
  a.word === 'press' ||
  (a.word === 'enter' && !a.target) ||
  (a.word === 'wait for' && !a.download && !a.net) ||
  !!a.mouse;

/** The key of the word a reading holds, as the binder takes it from the line (the project's own verbs too). */
export const wordRead = (key: string): Word => key as Word;

export type Target = Description | { it: true };

/**
 * One thing a get step collects: matches of a pattern (typed, or a name from the pattern library
 * at patterns.<name> in the data tree), a property wherever it is nested, or what a JSONata query
 * finds. Each result list is saved under its own name unless the step names a key.
 */
type GetItem = { match: string; pattern?: string } | { property: string } | { query: string };

interface GetSpec {
  /** What to collect; empty when the step collects elements themselves (frozen copies). */
  items: GetItem[];
  /** Where from: a value (text or data), or elements found on the page; none means "it". */
  from?: { value?: string; target?: Target };
}

import { IF_IT_FAILS } from './modes.ts';
import { WHENEVER_ON, type WheneverOn } from './whenon.ts';

/** A span of time in a whenever line: the largest whole unit (2 seconds, 1 minute, 250 milliseconds). */
function writeSpan(ms: number): string {
  const units: [number, string][] = [
    [86_400_000, 'day'],
    [3_600_000, 'hour'],
    [60_000, 'minute'],
    [1000, 'second'],
    [1, 'millisecond'],
  ];
  const [size, unit] = units.find(([u]) => ms % u === 0 && ms >= u) ?? [1, 'millisecond'];
  const n = ms / size;
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** A whenever row written as its line: the condition, a comma, its step, then its options. */
function writeWhenever(r: Omit<WheneverRow, 'name'>): string {
  const ms = r.ms ?? 0;
  const cond: Record<WheneverRow['on'], string> = {
    ...(Object.fromEntries(WHENEVER_ON.map((x) => [x.on, x.words])) as Record<WheneverRow['on'], string>),
    every: `every ${writeSpan(ms)}`,
    signal: `the "${r.signal ?? ''}" signal shows`,
    'step time': `a step takes over ${writeSpan(ms)}`,
    'test time': `the test takes over ${writeSpan(ms)}`,
    loop:
      r.passes !== undefined ? `a loop runs over ${r.passes} passes` : `a loop runs over ${writeSpan(ms)}`,
  };
  const opts = [
    r.once ? 'once' : '',
    r.gap ? `spaced by ${writeSpan(r.gap)}` : '',
    r.delay ? `delayed by ${writeSpan(r.delay)}` : '',
  ].filter(Boolean);
  return `whenever ${cond[r.on]}, ${r.step}${opts.length ? ` ${opts.join(' ')}` : ''}`;
}

/** One whenever line, as the grammar reads it. */
export interface WheneverRow {
  name: string;
  on: WheneverOn;
  /** The one step it runs, as written. */
  step: string;
  /** every: how often (ms); step time, test time, loop: the limit (ms). */
  ms?: number;
  /** loop: the most passes. */
  passes?: number;
  /** signal: the signal's name. */
  signal?: string;
  once?: boolean;
  /** At least this long between two firings (ms). */
  gap?: number;
  /** Start watching this long after the test starts (ms). */
  delay?: number;
}

export interface StepAction {
  /**
   * The word that made this action, by its key in the grammar (`dismiss`, `set`, `ensure`, `if`):
   * what it does is that word's, and what the word needs of the thing it acts on is asked of it.
   */
  word: Word;
  /** The piece of the line's reading this action was bound from: what it says, written back. */
  reading?: ReadingNode;
  /** The actor doing this phrase ("I" or a registered actor name), when the phrase names one. */
  actor?: string;
  target?: Target;
  /** Second element (drag ... to ...). */
  to?: Target;
  /** Text, URL, option, key, file, or app name (may contain {{...}}). */
  value?: string;
  /**
   * Inline ifs: an if or else if marker holds its condition, either a
   * check (the "if" phrase read as a check) or a value (value) read by a true-or-false rule.
   */
  cond?: StepAction;
  /** A chain of conditions (if (A, or B), ...; ensure (A, and B)): each is a cond-like part. */
  chain?: { by: 'and' | 'or'; items: Pick<StepAction, 'cond' | 'value' | 'truth' | 'negate' | 'works'>[] };
  /** "not": flips a true-or-false condition. */
  negate?: boolean;
  /**
   * A step used as a condition: with `able`, true when it works and false when it fails; without, it
   * runs for real and its result is the condition.
   */
  works?: StepAction;
  /**
   * The failure-mode slot inside a condition. `if verified …` is the verify
   * mode: a condition that does not hold is also recorded as a soft failure. `if able to …` is the try
   * mode, the phrase-as-condition above written with its words. Both read after `else if` too.
   */
  verified?: boolean;
  able?: boolean;
  /** A context by position: under (below), above or near the target. */
  relation?: 'under' | 'above' | 'near';
  /** `under the hood, …`: the rest of the sentence may use the unrestricted query. */
  hood?: boolean;
  /** Context phrases in a list: (in A, and not in B). */
  contexts?: { by: 'and' | 'or'; items: StepAction[] };
  /**
   * The browser's properties: set the browser's "Screen size" to...;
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
  /** A picture kept before that the check compares the screen with (`the "Checkout" Clip is alike`). */
  kept?: 'Clip' | 'Frozen Page';
  /** check the frozen page "Receipt" [at least 70% alike]: closeness from 0 to 1. */
  closeness?: number;
  /** A value compared with each of a list: 5 is greater than (6, 5, or 4). */
  valueList?: { by: 'and' | 'or'; values: string[] };
  /** How a value condition is read: is true (the false-values rule, default), is false, has a value, has no value. */
  truth?: 'true' | 'false' | 'value' | 'novalue' | 'resolved';
  /** Several options (select "a", "b" from ...). */
  values?: string[];
  /**
   * What is checked: a state (visible, hidden, enabled, disabled, checked, unchecked, focused,
   * expanded, collapsed, required, selected, editable, read-only, empty), exists, contains, text,
   * value, title, url, compare (a value), count, none, dialog.
   */
  expect?: string;
  /** A marker check ("has an error"): which kind. */
  marker?: 'error' | 'warning' | 'info';
  /** An attribute check names the HTML attribute itself, under the hood. */
  attr?: string;
  /** Negated check (is not, does not contain, does not exist). */
  not?: boolean;
  /** The check's tense: past (was, had) or new (has appeared, has become). */
  tense?: Tense;
  /** A past or new check's time window in ms ("in the last 5 seconds"); default: since the last block. */
  within?: number;
  /**
   * The comparing word of a text, title, URL, value or count check, by its key in the grammar
   * (`is`, `equals`, `contains`, `starts with`, `greater than` …); what it means is the lexicon's.
   */
  op?: string;
  /** The comparing adverb a check compares by (`loosely`, `precisely` …); the default when none is written. */
  compare?: string;
  /** ensure "{{total}}" equals "12.5" within 0.01: how far apart two numbers (or times) may be. */
  margin?: number;
  /** Left side of a value check: ensure "{{total}}" equals "12.50". */
  subject?: string;
  /** Sides of a value check written as bare numbers (quoted numbers stay text). */
  numbers?: ('subject' | 'value')[];
  saveAs?: string;
  /** save as "x" (or save it as "x"): the full result of the phrase just before. */
  fromIt?: boolean;
  /** track "X" as an "order" [that was created]: the tracked map's kind and the value's role. */
  trackKind?: string;
  trackRole?: 'created' | 'reused' | 'modified' | 'closed';
  /** get...: what is collected and where from. */
  get?: GetSpec;
  /**
   * How a save goes in: oneEntry keeps a list whole; single replaces every time;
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
    /** "as a linked map": an ordered linked map, one entry per writer. */
    linked?: boolean;
    /** "under "key"": the linked map's entry key (default: who wrote it). */
    as?: string;
    mode?: 'insert' | 'overwrite' | 'set';
  };
  /** Where a save goes: step (default), parent, test, run, override. */
  saveTo?: 'step' | 'parent' | 'test' | 'run';
  direction?: 'up' | 'down' | 'left' | 'right';
  amount?: number;
  /** press ... N times */
  times?: number;
  /**
   * press 'Mac: Meta+A; Windows, Linux: Control+A': the key block, one slot per system;
   * `otherwise` covers the systems not named.
   */
  keysBySystem?: KeysBySystem;
  ms?: number;
  /** wait up to N for ...: the time limit. */
  timeout?: number;
  gone?: boolean;
  /**
   * wait for... or 20 seconds: the wait ends when either happens and
   * never fails; it gives back true when the thing happened, false when the time ran out.
   */
  orTime?: boolean;
  /** Joined to the phrase before by the chained joiner (;): no pause, focus kept. */
  chained?: boolean;
  /**
   * Joined to the phrase before by the arrow joiner (->): one unbroken gesture, nothing at all between
   * the phrases, logged as one unit.
   */
  gesture?: boolean;
  /**
   * The path the mouse takes to its element: the path adverb the line says (`horizontally`). An
   * element type may set its own default (a menu item); straight when neither says.
   */
  path?: MousePath;
  /**
   * repeat for every / any <what>: the rest of the sentence runs once per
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
   * repeat N times, repeat until|while <claim> [or limits]: `repeat` does the same
   * thing again with no subject; `for every|any|no` (in each) goes through members.
   */
  loop?: Exclude<LoopHead, { kind: 'for' }>;
  /** "... 3 times" after an action: only that phrase repeats. */
  repeatTimes?: string;
  /**
   * A phrase in the locked grammar that the older description cannot hold
   * (in-chain quantifiers, counts, #n picks, ranges, every Nth, value types, of): run by the lexicon's
   * evaluator. query: an action's object; check: a check's subject and claim.
   */
  lex?: { text: string; query?: Operand; check?: LexCheck; to?: Operand };
  /** The sentence ends with a colon after this phrase (a header of nested steps): written back with it. */
  endsColon?: boolean;
  /** no and not with actions: nothing is done; the report carries a short "no action" label. */
  noAction?: 'no' | 'not';
  /**
   * `as "d"` at the end of any phrase: what the phrase found is written
   * into the step's map under the name, for the rest of the line and the steps nested under it. It
   * names the nearest thing before it (`click the Link in the Row as "r"`: the Row); parentheses
   * name the whole (`click (the Link in the Row) as "l"`: the Link). save, get and a loop keep
   * their own `as`.
   */
  nameAs?: { name: string; whole?: boolean };
  /**
   * A given line: `given "x" is <thing>`. It runs nothing: the runner adds it to a step's own definitions, worked out when
   * a step uses `{{x}}`. `text` is the thing as written; `value` is set for a value; otherwise
   * `target` is the element it finds then.
   */
  define?: { name: string; text: string; value?: string };
  /**
   * A whenever line: one trigger. Its condition, its one step as written (run each time it fires),
   * its options, and its name (the line as written). It runs nothing when read: the block it fuses
   * into watches it while its nested steps run.
   */
  whenever?: WheneverRow;
  /** save "x" mask as "k" (written after the value): the value is stored as that data type. */
  saveType?: 'mask' | 'raw' | 'key';
  /** Keys held during a click (shift-click, click ... holding "Control"). */
  modifiers?: string[];
  /** The mouse button of a click, when not the left one. */
  button?: 'middle';
  /** The mouse phrases: press the mouse down, release it, or move it. */
  mouse?: 'down' | 'up' | 'move';
  /** drag ... by 40, 0 / move the mouse by 10, -5: an offset in pixels. */
  by?: { x: number; y: number };
  /** A picture of part of the screen: this many pixels around the element. */
  around?: number;
  /**
   * The network: answer matching requests with a value (and a status), block them,
   * stop answering, go offline or online, or wait for a request's response.
   */
  net?: 'answer' | 'block' | 'stop' | 'offline' | 'online' | 'await';
  /** An answer's HTTP status. */
  status?: number;
  /** The clock: set it to a time (fixed), pause it at a time, move it forward, or let it run. */
  clock?: 'set' | 'pause' | 'forward' | 'resume';
  /** Passkeys: add a virtual device, save the passkeys, use saved ones. */
  passkey?: 'add' | 'save' | 'use';
  /** end: "end the test here" (passed) or "fail the test" (with a message). */
  outcome?: 'pass' | 'fail' | 'soft';
  /**
   * The end step: what ends (the test by default, this flow, or a named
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
   * run test "…" / run flow "…": the kind of thing the step runs, said.
   * They are the run step, so they take what every step takes (the failure-mode slot, saving,
   * nested steps, use as a condition). Without the word, run "…" looks the name up as before.
   */
  runs?: 'test' | 'flow';
  /** run... in the background: start it and move straight on. */
  background?: boolean;
  /** wait until the "X" step has finished / is running / has passed / has failed. */
  stepState?: 'finished' | 'running' | 'passed' | 'failed';
  /** wait for loading to finish */
  loading?: boolean;
  /** wait for the Download: the next file the page downloads, saved with the run. */
  download?: boolean;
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
   * A desktop app as the context (apps are contexts like browsers). On a context phrase
   * ("in the \"Calculator\" App," / "in the Root Context,") it holds for the rest of the sentence; as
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
   * Always set on a dialog step: the dialog open now, or the one the phrase
   * before it opens (that phrase arms the answer), or one that opens within the step's wait.
   */
  now?: boolean;
  /** run "key" with "{{order}}": the input passed to the flow. */
  input?: string;
  /** run "Checkout" with "admin": the flow's named set of defaults. */
  set?: string;
  /** call ... passing the current context: the values of the step it is nested in go in too. */
  passParent?: boolean;
  /**
   * The run block's toggles: "without my settings" (the
   * caller's settings, hooks and triggers stay out; they come in by default), "passing the current
   * context" (everything the calling step can read passes, saved values included).
   */
  callSettings?: 'without' | 'nested';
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

/** The mark of a plan the binder made from the backbone's reading of a line. */
declare const boundReading: unique symbol;

/**
 * What a step sentence is to the runner: the binding of the backbone's one reading of the line.
 * Only the binder makes one (`bindLine`), so a sentence runs by being read by the grammar in force
 * and in no other way.
 */
export interface Plan {
  readonly [boundReading]: true;
  /** The line as written. */
  sentence: string;
  /** The backbone's one reading of the line: where every piece stands, and what it is. */
  reading: Reading;
  actions: StepAction[];
  /**
   * The sentence ends with a colon: what its last phrase
   * found is the element context of the steps nested under it.
   */
  colon?: boolean;
  /**
   * The colon ends a line whose last phrase an inline if guards (`if X then save Y:`): the nested
   * steps stand under the same condition, so they run only when that phrase ran.
   */
  colonGuard?: boolean;
  /** The failure-mode slot in front of the step (failureSlot): verify is soft, try is ignore. */
  ifItFails?: 'soft' | 'ignore';
}

/** A plan's parts as the binder fills them, before its mark. */
export type PlanParts = Omit<Plan, typeof boundReading>;

/**
 * The failure-mode word in front of a step, as the grammar reads it: `verify` in front of an action
 * is soft, `try` in front of a step ignores its failure (a check after it is an `ensure`). The step
 * without it, and how its failure counts; nothing when the line has none or does not read.
 */
export function failureSlot(sentence: string): { rest: string; ifItFails: 'soft' | 'ignore' } | undefined {
  let plan: Plan;
  try {
    plan = parseSentence(sentence);
  } catch {
    return undefined;
  }
  return plan.ifItFails ? { rest: afterFailureSlot(plan), ifItFails: plan.ifItFails } : undefined;
}

/**
 * `the Rows count in the "Orders" Table`: count goes right after the type,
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
  return slot ? withFailure(slot.ifItFails, written) : written;
}

/**
 * A sentence asked as a claim (`pb.test`): a check as written (`ensure …`, `verify …`), else the
 * claim read as a check with the default mode word in front, as the grammar reads it.
 */
export function readClaim(sentence: string): Plan {
  try {
    const plan = parseSentence(sentence);
    if (plan.actions[0] && isCheck(plan.actions[0])) return plan;
  } catch {
    // A bare claim reads only with its mode word.
  }
  return parseSentence(`${IF_IT_FAILS[0].word} ${sentence}`);
}

/**
 * A step written with the mode word that says how its failure counts (`verify click …`, `try …`); a
 * check's own word gives way to `try`, as the grammar reads `try the Toast is hidden`.
 */
export function withFailure(how: 'soft' | 'ignore', written: string): string {
  const mode = IF_IT_FAILS.find((x) => x.mode === how)!.word;
  if (how === 'soft') return `${mode} ${written}`;
  let first: StepAction | undefined;
  try {
    first = parseSentence(written).actions[0];
  } catch {
    // A step that reads only once its references are filled keeps its words as written.
  }
  return first && isCheck(first) && written.startsWith(`${first.word} `)
    ? `${mode} ${written.slice(first.word.length + 1)}`
    : `${mode} ${written}`;
}

// ---------- the schema ----------

// ---------- actors ----------

const actors = new Map<string, string>(); // lower-case name -> key

/** Register an actor name for sentences ("User Alice clicks ..."). I is always the default actor. */
export function registerActorName(name: string, key: string = name.toLowerCase()): void {
  const n = name.trim();
  if (!/^[A-Z][\w-]*(?: [A-Z][\w-]*)*$/.test(n))
    throw new PbError('E_INPUT', `actor names are capitalized words: "${name}"`);
  const clash = WORDS.some((w) => w.kind === 'verb' && w.key.toLowerCase() === n.toLowerCase());
  if (clash || ['then', 'and', 'the', 'it', 'i', 'user'].includes(n.toLowerCase()))
    throw new PbError('E_INPUT', `actor name "${n}" is a sentence keyword`);
  actors.set(n.toLowerCase(), key);
}

function actorNames(): { name: string; key: string }[] {
  return [...actors].map(([n, key]) => ({ name: n.replace(/\b\w/g, (c) => c.toUpperCase()), key }));
}

export function actorKey(name: string): string | undefined {
  // "I" and a plain "User" are the test's own default actor.
  if (name === 'I' || name === 'User') return 'me';
  return actors.get(name.toLowerCase());
}

/**
 * The subject keyword: "User Alice clicks..." names an actor, the way a quoted
 * name plus a category names an element; it is a context kind of element (a profile with its own
 * browser, settings and login) rather than a node on the page. The name is the capitalized words
 * after "User" ("User Mary Ann"); a plain "User" is the test's own default actor, like "I".
 * Without the keyword a capitalized first word is never taken for an actor, so it stays free for
 * elements and lists.
 */
export const ACTOR_KEYWORD = 'User';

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
    resolved: ' is resolved',
  }[a.truth ?? 'true'];
  const v = a.value ?? '';
  return `${isReference(v) && v === v.trim() ? v : V(v)}${rule}`;
}

/** One slot per system, written back as the grammar reads it: `'Mac: Meta+A; Windows, Linux: Control+A'`. */
function keysBySystemText(k: KeysBySystem, _V?: (v: string | undefined) => string): string {
  const name = { mac: 'Mac', windows: 'Windows', linux: 'Linux', otherwise: 'otherwise' } as const;
  const groups = new Map<string, string[]>();
  for (const sys of ['mac', 'windows', 'linux', 'otherwise'] as const)
    if (k[sys] !== undefined) groups.set(k[sys]!, [...(groups.get(k[sys]!) ?? []), name[sys]]);
  const text = [...groups].map(([keys, systems]) => `${systems.join(', ')}: ${keys}`).join('; ');
  return `'${text.replace(/'/g, "\\'")}'`;
}

// ---------- parsing ----------

/**
 * An explicit list of elements (no implicit carrying forward): "all of (the "A"
 * Button, the "B" Button)" or "any of (...)". The action or check applies to every item (all) or
 * passes when one item does (any); nothing is guessed from commas outside the parentheses.
 */
interface ListTarget {
  /** all of, any of, none of (none of is new); each item keeps its own quantity. */
  quantifier: 'all' | 'any' | 'none';
  items: Target[];
  /**
   * Written as a combined pill: "the "A" Button or the "B" Link" (any:
   * every item is watched at once and the first one ready is used) or "... and ..." (all: each in
   * order, straight after another).
   */
  joined?: 'or' | 'and';
  /** Written as a list in parentheses: (A, B, or C). */
  paren?: boolean;
}

/** The list of a target written as "all of (...)" / "any of (...)", if it is one. */
export function listOf(t?: Target): ListTarget | undefined {
  return t && !('it' in t) ? (t as { list?: ListTarget }).list : undefined;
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
/** A quoted value; references inside it are written as they are (they are sealed when read). */
const V = (x?: string) => {
  const v = x ?? '';
  const refs = references(v);
  if (!refs.length) return quote(v);
  const esc = (s: string) => s.replace(/["\\]/g, '\\$&');
  let out = '';
  let at = 0;
  for (const r of refs) {
    out += esc(v.slice(at, r.start)) + v.slice(r.start, r.end);
    at = r.end;
  }
  return `"${out}${esc(v.slice(at))}"`;
};
/** The words the writer puts for a comparing word (`is` in front of the order and length words). */
const OPW = (op?: string): string => {
  if (!op || op === 'is') return 'is';
  return ordersValues(op) ? `is ${op}` : op;
};

function secs(ms: number): string {
  if (ms % 60_000 === 0 && ms >= 60_000) return `${ms / 60_000} ${ms === 60_000 ? 'minute' : 'minutes'}`;
  if (ms % 1000 === 0 || ms >= 1000) return `${ms / 1000} ${ms === 1000 ? 'second' : 'seconds'}`;
  return `${ms} ms`;
}

function checkText(a: StepAction): string {
  // The way of comparing is its adverb, right before the comparing word (`loosely equals`, `is not
  // loosely`, `does not loosely contain`).
  const quoted = checkTextPlain(a, a.compare);
  let plural = listOf(a.target) ? quoted.replace(/\) is /, ') are ') : quoted;
  // More than one element reads as a plural: Buttons are visible, all Buttons have.
  const tg = a.target && !('it' in a.target) && !listOf(a.target) ? (a.target as Description) : undefined;
  const many =
    !!tg && (tg.plural || tg.quantity === 'no' || (typeof tg.quantity === 'number' && tg.quantity !== 1));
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

/** A comparing phrase with its adverb in place: `loosely equals`, `is not loosely`, `does not loosely contain`. */
function adverbed(phrase: string, adv: string | undefined): string {
  if (!adv) return phrase;
  const m = /^(is not|is|does not)(?: |$)(.*)$/.exec(phrase);
  return m ? `${m[1]} ${adv}${m[2] ? ` ${m[2]}` : ''}` : `${adv} ${phrase}`;
}

function checkTextPlain(a: StepAction, adv?: string): string {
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
      return `the ${a.expect === 'url' ? 'URL' : 'title'} ${adverbed(n, adv)} ${V(a.value)}`;
    }
    case 'count':
      return `${countOf(a.target, T)} ${a.op && a.op !== 'is' ? OPW(a.op) : 'is'} ${a.value}`;
    case 'none':
      return `there is no ${T(a.target).replace(/^the /, '')}`;
    case 'dialog':
      return `the Dialog ${a.op === 'contains' ? 'contains' : 'says'} ${V(a.value)}`;
    case 'resolved':
      return `${V(a.subject)} is ${not ? 'not ' : ''}resolved`;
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
      return `${left} ${adverbed(n, adv)} ${right}`;
    }
    case 'options': {
      const list = (a.values ?? []).map((x) => V(x));
      const l = list.length === 1 ? list[0] : writeParenList(list, 'and');
      return `${T(a.target)} ${not ? 'does not have' : 'has'} ${a.exactOptions ? 'exactly ' : ''}the options ${l}`;
    }
    case 'exists':
      return `${T(a.target)} ${not ? 'does not exist' : 'exists'}`;
    case 'contains':
      return `${T(a.target)} ${adverbed(not ? 'does not contain' : 'contains', adv)} ${V(a.value)}`;
    case 'value':
      return `${T(a.target)} ${not ? 'does not have value' : 'has value'} ${V(a.value)}`;
    case 'shows':
      return `${T(a.target)} ${adverbed(not ? 'is not' : 'is', adv)} ${V(a.value)}`;
    case 'text': {
      if (a.op && a.op !== 'is') {
        const w = a.op;
        return `${T(a.target)} ${adverbed(not ? `does not ${w.replace(/^(start|end|match)(e?s)/, '$1')}` : w, adv)} ${V(a.value)}`;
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
      return `${T(a.target)} is ${not ? 'not ' : ''}${a.expect}`;
  }
}

/**
 * What a phrase names explicitly under the hood: an HTML attribute,
 * a page query (CSS or XPath) or a named selector. Allowed anywhere, human mode included; the blocks
 * tint the phrase and the run log notes it. Undefined for a phrase that names only what a person sees.
 */
export function underTheHood(a: StepAction): string | undefined {
  if (a.expect === 'attribute') return `the ${a.attr} attribute`;
  if (a.hood) return 'what a person cannot see (an exception to human mode)';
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
    const end = referenceEnd(plain, /^save\s+/.exec(plain)?.[0].length ?? -1);
    if (end > 0) return `${plain.slice(0, end)} ${a.saveType}${plain.slice(end)}`;
    return plain.replace(/^(save\s+(?:"(?:\\.|[^"\\])*"|\S+))/, `$1 ${a.saveType}`);
  }
  if (a.repeatTimes !== undefined) {
    const n = a.repeatTimes;
    return `${writeAction({ ...a, repeatTimes: undefined })} ${/^\d+$/.test(n) ? n : V(n)} times`;
  }
  if (a.lex) {
    if (isCheck(a)) return `${a.word} ${a.lex.text}`;
    if (a.word === 'drag' && a.lex.to) return `drag ${a.lex.text} to ${lexWriteOperand(a.lex.to)}`;
    const head = writeAction({ ...a, lex: undefined, noAction: undefined });
    return head.replace(/\bit$|\bit(?=\s)/, a.lex.text);
  }
  if (a.inBrowser) {
    const { inBrowser, ...rest } = a;
    const where = inBrowser.owner ? `${inBrowser.owner}'s Browser` : `the ${V(inBrowser.name)} Browser`;
    return `${writeAction(rest)} in ${where}`;
  }
  if (a.inApp) {
    const { inApp, ...rest } = a;
    return `${writeAction(rest)} ${inApp.desktop ? 'in the Root Context' : `in the ${V(inApp.name)} App`}`;
  }
  if (a.path) {
    const { path, ...rest } = a;
    return `${path} ${writeAction(rest)}`;
  }
  const body = ((): string => {
    // The words whose object says what they do (a Clock, a Dialog, a request, the Browser's storage).
    if (a.net) return networkText(a);
    if (a.clock) return clockText(a);
    if (a.passkey) return passkeyText(a);
    if (a.browserOp) return browserText(a);
    if (a.dialog)
      return `${a.word === 'answer' ? `answer ${V(a.value)} to` : a.dialog} the ${a.now ? '' : 'next '}Dialog`;
    if (a.mouse) {
      if (a.mouse === 'down') return `press the mouse on ${T(a.target)}`;
      if (a.mouse === 'up') return `release the mouse${a.target ? ` on ${T(a.target)}` : ''}`;
      return a.by ? `move the mouse by ${a.by.x}, ${a.by.y}` : `move the mouse to ${T(a.target)}`;
    }
    if (a.outcome) return endText(a);
    if (a.kept)
      return `${a.word} the ${V(a.value)} ${a.kept}${a.closeness !== undefined ? ` likeness is at least ${Math.round(a.closeness * 100)}` : ' is alike'}`;
    if (a.download) return 'wait for the Download';
    switch (a.word) {
      // A whenever line from its row: as read when unchanged, written again from its fields when edited.
      case 'step.whenever':
        return a.whenever ? writeWhenever(a.whenever) : '';
      case 'group':
        return (a.group ?? []).map((x) => writeAction(x)).join(', ');
      case 'take a screenshot':
        return `take a screenshot${a.target ? ` of ${writeTarget(a.target)}${a.around !== undefined ? ` reaching ${a.around} pixels around it` : ''}` : ''}${a.value !== undefined ? ` as ${V(a.value)}` : ''}`;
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
      case 'else':
        return a.cond || a.works || a.truth || a.chain ? `else if ${conditionText(a)}` : 'else';
      case 'navigate to':
        return a.place
          ? `navigate to the ${V(a.value)} ${a.place === 'app' ? 'App' : 'Page'}`
          : `navigate to ${V(a.value)}`;
      case 'log in':
        return a.place ? `log in to the ${V(a.value)} App` : `log in to ${V(a.value)}`;
      case 'log':
      case 'trace':
      case 'debug':
      case 'warn':
      case 'fail the step':
        return `log ${V(a.value)}${a.level && a.level !== 'info' ? ` as ${a.level}` : ''}`;
      case 'return':
        return `return ${V(a.value)}`;
      case 'call':
        return `call ${a.place ? `the ${V(a.value)} Service` : V(a.value)}${a.input !== undefined ? ` with ${V(a.input)}` : ''}${a.passParent ? ' passing the current context' : ''}`;
      case 'go back':
      case 'go forward':
      case 'reload the page':
        return a.word;
      case 'click':
      case 'middle-click':
      case 'shift-click':
      case 'control-click':
      case 'alt-click':
      case 'meta-click':
      case 'double-click':
      case 'right-click':
      case 'hover over':
      case 'accept':
      case 'dismiss':
      case 'expand':
      case 'collapse':
      case 'minimize':
      case 'maximize':
        return `${a.word} ${T(a.target)}`;
      case 'forget':
        return `forget ${(a.values ?? []).map(V).join(', ')}`;
      case 'track':
        return `track ${a.fromIt ? 'it' : V(a.value)} as ${/^[aeiou]/i.test(a.trackKind ?? '') ? 'an' : 'a'} ${V(a.trackKind)}${a.trackRole ? ` that was ${a.trackRole}` : ''}`;
      case 'enter':
        return a.target ? `enter ${V(a.value)} into ${T(a.target)}` : `enter ${V(a.value)}`;
      case 'paste':
        return `paste ${V(a.value)} into ${T(a.target)}`;
      case 'clear':
        return `clear ${T(a.target)}`;
      case 'select':
        return `select ${(a.values ?? [a.value ?? '']).map(V).join(', ')} from ${T(a.target)}`;
      case 'press':
        return `press ${a.keysBySystem ? keysBySystemText(a.keysBySystem, V) : V(a.value)}${a.target ? ` on ${T(a.target)}` : ''}${a.times ? ` ${a.times} times` : ''}`;
      case 'scroll':
      case 'scroll up':
      case 'scroll down':
      case 'scroll left':
      case 'scroll right':
        return a.target ? `scroll to ${T(a.target)}` : `scroll ${a.direction} by ${a.amount}`;
      case 'drag':
        return a.by ? `drag ${T(a.target)} by ${a.by.x}, ${a.by.y}` : `drag ${T(a.target)} to ${T(a.to)}`;
      case 'attach':
        if (a.newFile) return `attach a new file ${V(a.value)} with ${V(a.input)} to ${T(a.target)}`;
        return `attach ${V(a.value)} to ${T(a.target)}`;
      case 'wait for':
        if (a.stepState)
          return `wait ${a.timeout ? `up to ${secs(a.timeout)} ` : ''}until the ${V(a.value)} step ${
            { finished: 'has finished', running: 'is running', passed: 'has passed', failed: 'has failed' }[
              a.stepState
            ]
          }`;
        if (a.loading) return `wait for loading to finish${a.orTime ? ` or ${secs(a.timeout!)}` : ''}`;
        if (a.ms !== undefined) return `wait ${secs(a.ms)}`;
        // gone comes from the type (a Loading is waited for until it is gone); `to disappear` is
        // dropped, so nothing is written for it.
        if (a.orTime) return `wait for ${T(a.target)} or ${secs(a.timeout!)}`;
        return `wait ${a.timeout ? `up to ${secs(a.timeout)} ` : ''}for ${T(a.target)}`;
      case 'switch to':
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
      case 'open':
        if (a.kind === 'browser')
          return `open a new Browser${a.value !== undefined ? ` as ${V(a.value)}` : ''}${
            a.props?.length ? ` with ${a.props.map(([k, v]) => `${V(k)} ${V(v)}`).join(' and ')}` : ''
          }`;
        if (a.kind === 'element') return `open ${T(a.target)}`;
        return `open the ${V(a.value)} App`;
      case 'opener.hood':
        return 'under the hood';
      case 'in':
        if (a.app) return a.app.desktop ? 'in the Root Context' : `in the ${V(a.app.name)} App`;
        if (a.contexts)
          return writeParenList(
            a.contexts.items.map((x) => writeAction(x)),
            a.contexts.by,
          );
        return `${a.not ? 'not ' : ''}${a.relation ?? 'in'} ${T(a.target)}`;
      case 'run':
      case 'run test':
      case 'run flow':
        if (a.atEnd)
          return `when the test ends, run ${a.runs ? `${a.runs} ` : ''}${V(a.value)}${a.input !== undefined ? ` with ${V(a.input)}` : ''}`;
        return `run ${a.runs ? `${a.runs} ` : ''}${V(a.value)}${a.input !== undefined ? ` with ${V(a.input)}` : ''}${
          a.set !== undefined ? ` using the ${V(a.set)} profile` : ''
        }${a.callSettings === 'nested' || a.passParent ? ' passing the current context' : ''}${a.background ? ' in the background' : ''}${
          a.callSettings === 'without' ? ' without my settings' : ''
        }`;
      case 'ensure':
      case 'verify':
        if (a.chain)
          return `${a.word} ${writeParenList(
            a.chain.items.map((x) => conditionText(x)),
            a.chain.by,
          )}`;
        return `${a.word} ${checkText(a)}`;
      case 'set':
        if (a.target) return `set ${T(a.target)} to ${V(a.value)}`;
        return `set ${V(a.saveAs)} to ${V(a.value)}${a.saveTo ? ` to the ${a.saveTo}` : ''}`;
      case 'step.define':
        return `given ${V(a.define?.name)} is ${a.define?.text ?? ''}`;
      case 'insert':
      case 'save': {
        if (a.get) return getText(a);
        const what = a.fromIt
          ? ''
          : a.expect === 'count'
            ? countOf(a.target, T)
            : a.target
              ? T(a.target)
              : V(a.value);
        const to = a.saveTo ? ` to the ${a.saveTo}` : '';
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
      case 'get':
        return getText(a);
      default:
        return `${a.word}${a.target ? ` ${T(a.target)}` : ''}`;
    }
  })();
  if (!a.actor) return body;
  if (a.actor === 'I') return `I ${body}`;
  const subject = a.actor === ACTOR_KEYWORD ? ACTOR_KEYWORD : `${ACTOR_KEYWORD} ${a.actor}`;
  // Agreement: the first word takes the form the grammar gives it after a named actor.
  return `${subject} ${afterActor(body)}`;
}

/** A network step written back. */
function networkText(a: StepAction): string {
  if (a.net === 'answer')
    return `when the page calls ${V(a.value)}, answer with ${a.status ? `status ${a.status}${a.input !== undefined ? ' and ' : ''}` : ''}${a.input !== undefined ? V(a.input) : ''}`;
  if (a.net === 'await')
    return `wait ${a.timeout ? `up to ${secs(a.timeout)} ` : ''}for the ${V(a.value)} Request`;
  if (a.net === 'block' || a.net === 'stop') return `${a.word} ${V(a.value)}`;
  return a.word;
}

/** A step on the Clock written back. */
function clockText(a: StepAction): string {
  if (a.clock === 'forward') return `advance the Clock by ${secs(a.ms!)}`;
  if (a.clock === 'resume') return 'resume the Clock';
  if (a.clock === 'pause') return `pause the Clock${a.value !== undefined ? ` at ${V(a.value)}` : ''}`;
  return `set the Clock to ${V(a.value)}`;
}

/** A passkey step written back. */
function passkeyText(a: StepAction): string {
  return a.passkey === 'add'
    ? 'add a passkey device to the browser'
    : a.passkey === 'save'
      ? `save the passkeys as ${V(a.saveAs)}${a.saveTo ? ` to the ${a.saveTo}` : ''}`
      : `use the passkeys ${V(a.value)}`;
}

/** A step on the Browser's settings or storage written back. */
function browserText(a: StepAction): string {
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
    return `save the browser's ${V(a.prop)}${store}${site} as ${V(a.saveAs)}${a.saveTo ? ` to the ${a.saveTo}` : ''}`;
  return `set the browser's ${V(a.prop)}${store}${site} to ${V(a.value)}`;
}

/** An end step written back. */
function endText(a: StepAction): string {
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
    }${a.returns !== undefined ? ` returning ${isReference(a.returns) ? a.returns : V(a.returns)}` : ''}${
      a.value !== undefined ? ` because ${V(a.value)}` : ''
    }${a.noCleanup ? ' without cleanup' : ''}`;
  return a.outcome === 'fail'
    ? `fail the test${a.value !== undefined ? ` with ${V(a.value)}` : ''}`
    : `end the test here${a.value !== undefined ? ` because ${V(a.value)}` : ''}`;
}

/** A get step written back: what it collects, where from, and its name. */
function getText(a: StepAction): string {
  const g = a.get ?? { items: [] };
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
  const from = items.length && g.from ? ` from ${g.from.target ? T(g.from.target) : V(g.from.value)}` : '';
  const to = a.saveTo ? ` to the ${a.saveTo}` : '';
  return `get ${what}${from}${a.saveAs !== undefined ? ` as ${V(a.saveAs)}` : ''}${to}`;
}

// ---------- the editor's phrase rows ----------

/**
 * Read a step: the grammar backbone reads the line and the binder turns its one reading into the
 * plan. This is the one way from a sentence's text to something that runs; what may be written, and
 * what it means, comes from the grammar in force.
 */
export function parseSentence(sentence: string): Plan {
  return bindLine(sentence, stepEngine());
}

/**
 * A plan's reading, edited, written back as its line in the grammar in force: what was not edited
 * keeps the words the line had for it.
 */
export function rewrite(plan: Plan, edited: Reading): string {
  return writeReading(stepEngine(), edited, [{ line: plan.sentence, reading: plan.reading }]);
}

/**
 * A whenever row written as its line (what the editor's whenever block edits): the reading of the
 * row, keeping the words of the line it was and of its step as typed.
 */
export function wheneverLine(row: Omit<WheneverRow, 'name'>, was?: string): string {
  const engine = stepEngine();
  const from: Source[] = [];
  for (const line of [row.step, was]) {
    const r = line ? read(engine, line) : undefined;
    if (r?.ok) from.push({ line: line as string, reading: r.reading });
  }
  return writeReading(engine, wheneverReading(row, engine), from);
}

/** What an action says, in the grammar's wording of the piece of its line it was bound from. */
export function said(a: StepAction): string {
  try {
    if (a.reading) return writeNode(stepEngine(), a.reading);
  } catch {
    // A piece the grammar has no wording for on its own is named by its word.
  }
  return a.word;
}

/** A description in words, read as a step's slot reads it, in the grammar in force: the one way in. */
export function describeInForce(text: string): Description {
  return describeText(text, stepEngine());
}
useThingReader(describeInForce);

// ---------- what the Workbench builds its blocks from ----------

/**
 * What every step's record holds, in the words blocks show: the same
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

/** The schema the Workbench builds its blocks from. */
export function schema() {
  return {
    record: RECORD_BASE,
    errorKinds: ERROR_KINDS,
    browserProps: BROWSER_PROPS.map((p) => ({
      name: p.names[0],
      names: p.names,
      openOnly: !!p.openOnly,
      help: p.help,
    })),
    actors: actorNames(),
  };
}
