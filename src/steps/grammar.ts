// Reusable step sentences. The grammar (the backbone) reads every line and the binder makes the plan;
// this file holds the plan's shape (its actions, and the reading each came from, so an unedited
// sentence is written back exactly as it was typed) and writes a reading back in the grammar's
// wording.
import { BROWSER_PROPS } from './browserprops.ts';
import { type Description, customTagOf, thingLabel, useThingReader } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import {
  type Engine,
  filledIn,
  read,
  type Reading,
  type ReadingNode,
  type Source,
  TEMPLATES,
  WORDS,
  writeNode,
  writeReading,
} from '../backbone/index.ts';
import type { KeysBySystem, MousePath } from '../driver/index.ts';
import type { Answer, Turn } from './answers.ts';
import type { StepState } from './background.ts';
import type { Tense } from './tense.ts';
import { afterFailureSlot, bindLine, describeText, wheneverReading } from './bind.ts';
import { stepEngine, verbRead } from './core.ts';
import type { FromHere } from './session.ts';
import type { Check as LexCheck, LoopHead, Operand, Slot, ValueList } from '../lexicon/index.ts';

/** The mark of a word key the grammar has: only `word` and the binder give one. */
declare const grammarWord: unique symbol;

/**
 * What an action of the plan is, by the grammar's own name: the key of the word that made it (a
 * verb such as `double-click`, `ensure` for a check whatever its mode word, `if`, `in` for a context), or,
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

/**
 * A check: whatever mode word stands in front of it, its action is the default one's (`ensure`). How
 * its failure counts is that word's meaning (`ifItFails`), and the word itself is in its reading.
 */
export const isCheck = (a: { word: Word }): boolean => a.word === 'ensure';

/** Whether a check looks back over what the page did: when a name was saved is kept with what was saved. */
export const looksBack = (a: StepAction): boolean => !!a.tense && a.expect !== 'saved';

/** Whether a phrase waits for a value (`wait for "{{run: token}}"`), and not for a thing, a time or what comes under a name. */
export const waitsForValue = (a: StepAction): boolean =>
  a.word === 'wait for' && a.value !== undefined && !a.download && !a.stepState && !a.net;

/** Whether a phrase waits for what comes to the page: a download, the answer to a request. */
export const waitsForArrival = (a: StepAction): boolean => !!a.download || a.net === 'await';

const LEADING: ReadonlySet<string> = new Set(['in', 'opener.hood', 'repeat', 'group', 'if', 'else']);

/** Is this what leads to the rest of a line: where it runs, how often and whether? */
export const leads = (a: { word: Word }): boolean => LEADING.has(a.word);

/** What a phrase's word gives back, as its definition says. */
const givesShape = (a: StepAction): string | undefined => verbRead(a.word)?.gives?.shape;
/** The tags a phrase's word needs of what stands around it. */
const needsOf = (a: StepAction): string[] => {
  const needs = verbRead(a.word)?.needs;
  return typeof needs === 'string' ? [needs] : Object.values(needs ?? {});
};

/**
 * An action on an element of the page: its word gives the element back and ends in no state of
 * its own (an outcome verb's type says how it is done). A set of a saved name, the Clock or the
 * Browser's storage is no action on an element.
 */
export const actsOnElement = (a: StepAction, verb = verbRead(a.word)): boolean =>
  verb?.gives?.shape === 'the element' &&
  !verb.ends &&
  !a.browserOp &&
  a.setting === undefined &&
  !a.clock &&
  !(a.word === 'set' && a.saveAs !== undefined);

/** An action that moves the page: one on an element, or one whose word gives back the address. */
export const movesOnPage = (a: StepAction): boolean => actsOnElement(a) || givesShape(a) === 'the address';

/** An action that fills a field: its word needs a thing that takes typing, or one whose value is set. */
export const typesText = (a: StepAction): boolean =>
  actsOnElement(a) && needsOf(a).some((t) => t === 'typeable' || t === 'settable');

/**
 * What an arrow can join: an action on an element, a word that gives the page input as a person does
 * (tagged `input`) and goes nowhere by it, and a wait between them for a time or for what is on the page.
 * `verb` is the phrase's word as the grammar it is read by defines it.
 */
export const isGesture = (a: StepAction, verb: ReturnType<typeof verbRead>): boolean => {
  if (a.word === 'wait for') return !waitsForArrival(a) && !waitsForValue(a) && !a.stepState;
  return actsOnElement(a, verb) || (verb?.gives?.shape !== 'the address' && !!verb?.tags?.includes('input'));
};

/**
 * Whether a phrase goes on where the one before it left the mouse and the focus: one of a gesture (`->`), and an
 * input that keeps the focus (`;`) or names no thing of its own (`press "Enter"`, `release the mouse`).
 */
export const goesOn = (a: StepAction): boolean =>
  !!a.gesture || ((!!a.chained || !a.target) && a.word !== 'wait for' && isGesture(a, verbRead(a.word)));

/**
 * Whether a phrase gives an input itself, to its thing or where the focus is: no wait, no answer to a Dialog, and
 * nothing that runs others.
 */
export const givesInput = (a: StepAction): boolean =>
  a.word !== 'wait for' &&
  !a.dialog &&
  (isGesture(a, verbRead(a.word)) || (!!a.target && !!verbRead(a.word)?.tags?.includes('operates')));

/**
 * Whether a phrase may work the page, so that what comes to it next is of its doing: any but a check, what
 * leads to others, a word tagged `quiet`, a name given or set, a setting, and one that does nothing.
 */
export const worksPage = (a: StepAction): boolean =>
  !isCheck(a) &&
  !leads(a) &&
  !verbRead(a.word)?.tags?.includes('quiet') &&
  !a.define &&
  !a.noAction &&
  a.setting === undefined &&
  !(a.word === 'set' && a.saveAs !== undefined);

/**
 * Whether a phrase is one of those after which a dialog of the browser's own is over, with what it said: any that
 * may work the page, but for the answer to that dialog, and for what runs a flow or a test (tagged `runs`), whose
 * own phrases say it. One done several times is one phrase: what a dialog said at any of them stands.
 */
export const endsDialog = (a: StepAction): boolean =>
  worksPage(a) && !a.dialog && !a.again && !verbRead(a.word)?.tags?.includes('runs');

/** The key of the word a reading holds, as the binder takes it from the line (the project's own verbs too). */
export const wordRead = (key: string): Word => key as Word;

export type Target = Description | { it: true };

import { modeWordFor } from './modes.ts';
import type { WheneverOn } from './whenon.ts';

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

/** Several values a claim is asked of each: how many must hold, by the joining word or the how-many word in front. */
export type Joined = Pick<ValueList, 'by' | 'how'>;

export interface StepAction {
  /**
   * The word that made this action, by its key in the grammar (`dismiss`, `set`, `ensure`, `if`):
   * what it does is that word's, and what the word needs of the thing it acts on is asked of it.
   */
  word: Word;
  /** The piece of the line's reading this action was bound from: what it says, written back. */
  reading?: ReadingNode;
  /** Who does this phrase, when it says so: `I`, or a user's name as the line writes it. */
  actor?: string;
  target?: Target;
  /** Second element (drag ... to ...). */
  to?: Target;
  /** Text, URL, option, key, file, or app name (may contain {{...}}). */
  value?: string;
  /** A custom step of the project's, by its key; `passing` is what its slots are filled with. */
  custom?: string;
  /** A verb of the project's own: the steps its definition runs, on the target and with the value. */
  way?: string;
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
   * storage: set, save and clear the Browser's "token" cookie, its local-storage, its session-storage.
   * On open: open a new Browser with "Device" "iPhone 13" and "Time zone" "Asia/Tokyo".
   */
  browserOp?: 'set' | 'clear';
  prop?: string;
  store?: 'cookie' | 'local' | 'session';
  site?: string;
  props?: [string, string][];
  /** set, clear: the setting it changes from here on, by its key (a part by its path: `reveal.expand`). */
  setting?: string;
  /** A picture kept before that the check compares the screen with (`the "Checkout" Clip is alike`). */
  kept?: 'Clip' | 'Frozen Page';
  /** check the frozen page "Receipt" [at least 70% alike]: closeness from 0 to 1. */
  closeness?: number;
  /** A value compared with each of a list: 5 is greater than (6, 5, or 4). */
  valueList?: Joined & { values: string[] };
  /**
   * How a value condition is read: is true (the false-values rule), as a value on its own is too (`itself`: what a
   * given line names is asked whether it is there), is false, has a value, has no value.
   */
  truth?: 'itself' | 'true' | 'false' | 'value' | 'novalue' | 'resolved';
  /** Several options (select "a", "b" from ...). */
  values?: string[];
  /**
   * What is checked: a state, by its key; whether it `exists`; what it says (`contains`, or `shows`, that
   * it is the value); a value (`compare`), that its references are filled (`resolved`), or that something was
   * saved under the name it is (`saved`).
   */
  expect?: string;
  /** Negated check (is not, does not contain, does not exist). */
  not?: boolean;
  /**
   * The check's tense, when it is past (was, had): the runner looks back over what the page did, or, where it is
   * asked whether a name was `saved`, over the times that is kept with (`looksBack`).
   */
  tense?: Tense;
  /** A past check's time window in ms ("in the last 5 seconds"); default: since the last block. */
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
  /** Sides of a comparison written as numbers without quotes (a quoted number is text). */
  numbers?: ('subject' | 'value')[];
  saveAs?: string;
  /**
   * `set {{x}} to …`: the name what it sets is kept under, where that holds no thing on the page. Told when
   * the phrase runs (`settled` in `loop.ts`): one that holds a thing is set as a field is.
   */
  orSaved?: string;
  /** What it reads is `it`: what the phrase before gave, kept as it is (`save it as "x"`). */
  fromIt?: boolean;
  /**
   * What its value slots name (`enter the "Name" Textbox value into …`), read by the evaluator before its
   * word is done; the slot holds a reference to it, by its place here (`readName`).
   */
  reads?: { query: Operand; reading: ReadingNode }[];
  /** track "X" as an "order" [that was created]: the tracked map's kind and the value's role. */
  trackKind?: string;
  trackRole?: 'created' | 'reused' | 'modified' | 'closed';
  /**
   * How a save goes in: oneEntry keeps a list whole; single replaces every time;
   * constant never changes; rules skip values that do not fit; insert adds one item to a list;
   * set replaces a value with its whole history, or writes into every match of a query.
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
    mode?: 'insert' | 'set';
  };
  /** Where a save goes by its words; without them, a plain save: the nearest flow or group with a name, else the test. */
  saveTo?: 'step' | 'parent' | 'test' | 'run' | 'ledger';
  direction?: 'up' | 'down' | 'left' | 'right';
  /** press ... N times */
  times?: number;
  /**
   * press 'Mac: Meta+A; Windows, Linux: Control+A': the key block, one slot per system;
   * `otherwise` covers the systems not named.
   */
  keysBySystem?: KeysBySystem;
  ms?: number;
  /** wait for {{pause}} duration: how long is what this value holds, read when the phrase runs. */
  msOf?: string;
  /** wait up to N for ...: the time limit. */
  timeout?: number;
  /** An adverb of timing (`immediately`): the phrase looks once, now, and waits for nothing. */
  once?: true;
  /** wait for no ...: until none of what it names shows. */
  gone?: boolean;
  /**
   * wait for... or 20 seconds: the wait ends when either happens and
   * never fails; it gives back true when the thing happened, false when the time ran out.
   */
  orTime?: boolean;
  /** That time as a saved length of time (`or {{pause}} duration`), known when the phrase runs. */
  timeoutOf?: string;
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
    /** So many of a stored list (`for 2 of {{orders}}`): the first ones. */
    first?: number;
    what: string;
    /** The loop as the line says it (`for every Row`). */
    written: string;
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
   * What the runner's description cannot hold (in-chain quantifiers, counts, #n picks, ranges,
   * every Nth, value types, of): run by the lexicon's evaluator. query: an action's object; check: a check's subject and claim.
   */
  lex?: {
    query?: Operand;
    check?: LexCheck;
    to?: Operand;
    /** `replace`: what stands in the place of what is found, a value, or the kind each one is read as. */
    by?: Operand;
    as?: string;
  };
  /** One of a phrase repeated so many times, after the first: with it, one phrase. */
  again?: true;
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
  define?: { name: string; text: string; value?: string; of?: Operand };
  /** It reads the value of a given line's name, for the phrase that uses it: it gives that phrase nothing else. */
  given?: true;
  /**
   * A whenever line: one trigger. Its condition, its one step as written (run each time it fires),
   * its options, and its name (the line as written). It runs nothing when read: the block it fuses
   * into watches it while its nested steps run.
   */
  whenever?: WheneverRow;
  /**
   * The written values of the phrase that are read through value types (`"hunter2" mask`,
   * `"{{d}}" date text`) or stand in a slot (`'number: {{x}}'`): each as the plan holds it, with its
   * types in turn and the slot whose kinds it is asked for first.
   */
  readAs?: {
    written: string;
    types: string[];
    slot?: Slot;
  }[];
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
   * nested steps, use as a condition). Without the word, run "…" looks the name up.
   */
  runs?: 'test' | 'flow';
  /** run... in the background: start it and move straight on. */
  background?: boolean;
  /** wait until the "X" step has finished / is running / has passed / has failed. */
  stepState?: StepState;
  /** wait for the Download: the next file the page downloads (named by `value`), saved with the run. */
  download?: boolean;
  /** switch to, close: the Tab or Browser opened last, or the one at a place told from the one in use. */
  tab?: 'new' | FromHere;
  /** What switch/close acts on. */
  kind?: 'tab' | 'window' | 'app' | 'browser' | 'element';
  /** The 2nd Browser, the last Tab: its place in the order they were opened (1-based, or -1 for the last). */
  index?: number;
  /**
   * Where a phrase's own thing is ("... in the \"Admin\" Browser", "... in the 2nd Tab"), for this phrase
   * only: the contexts that lead there, the same ones that stand in front of a line (`in`, of the kind
   * `browser` or `tab`), told as `switch to` tells them.
   */
  there?: StepAction[];
  /**
   * A desktop app as the context (apps are contexts like browsers). On a context phrase
   * ("in the \"Calculator\" App," / "in the Root Context,") it holds for the rest of the sentence; as
   * inApp at the end of a phrase ("... in the \"Calculator\" App") for that phrase only.
   */
  app?: AppRef;
  inApp?: AppRef;
  /** in the Default Context: what the line started in is where the phrases after it look again. */
  asStarted?: boolean;
  /** A check of two things of which one alone is in the Default Context: the line has to be on its page still. */
  onePage?: boolean;
  /** navigate / login: a named place (kind App or Page, read from apps/ or pages/) rather than a URL. */
  place?: 'app' | 'page';
  /** log: the level (trace, debug, info, warn, error; error fails the step). */
  level?: 'trace' | 'debug' | 'info' | 'warn' | 'error';
  /** dialog: accept or dismiss the dialog that is open or that the phrase before opens; value is the prompt text. */
  dialog?: 'accept' | 'dismiss';
  /** Of a phrase that answers a Dialog, on a session: its answer was made ready before the phrase that opens it, with those after it. */
  readied?: { answer: Answer; back(): number };
  /** Of a phrase whose Dialogs the ones after it answer, where it is on several things. */
  turn?: Turn;
  /** Of a phrase that answers a Dialog: the one before it opened none in the step's time. */
  unopened?: true;
  /** run and call, `as "checkout"`: the key of what is run, which what is saved in it is read by. */
  as?: string;
  /** run "Checkout" passing "{{order}}": a whole map of named values. */
  input?: string;
  /**
   * run "Checkout" passing "size" set to "Large": each input by its name, with the phrase that reads what
   * it is set to, as `get` does (a value, or the element a thing or a reference names).
   */
  passing?: { name: string; from: StepAction }[];
  /** get: an element its value refers to is that element, not the value it holds (a bare {{row}}, by itself or among several, and what a run is passed). */
  whole?: boolean;
  /** run "Checkout" using the "admin" Profile: the flow's named set of values. */
  set?: string;
  /** run and call, `passing the current context`: what the step it is nested in can read goes in too. */
  passContext?: boolean;
  /** run "Checkout" in isolation: the flow reads only what it is passed. */
  isolated?: boolean;
  /** run "Checkout" with own settings: the caller's settings, hooks and triggers stay out. */
  ownSettings?: boolean;
  /** The actions of a group (verb `group`), run in order with their own conditions and contexts. */
  group?: StepAction[];
  /** A mode word with a colon (`verify:`, `try as "login":`): how the group's failures go, and its name. */
  wrap?: { ifItFails?: 'soft' | 'ignore'; as?: string };
  /** Joined to the next one by `or`: when this one fails, that one runs instead (the first that works). */
  orElse?: StepAction;
  /** This action's own failure mode, when the line has several steps (verify, try). */
  ifItFails?: 'soft' | 'ignore';
  /** A check that is only asked, as a condition and `pb.test` ask one: no is an answer. */
  asked?: true;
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
  // A mode word that stands in a slot is known once the slot is filled.
  if (!plan.ifItFails || modeInSlot(plan.reading)) return undefined;
  return { rest: afterFailureSlot(plan), ifItFails: plan.ifItFails };
}

/** Whether the mode word of a line fills a slot (`'verify/try: {{how}}' click the "Save" Button`). */
function modeInSlot(r: unknown): boolean {
  if (Array.isArray(r)) return r.some(modeInSlot);
  if (!r || typeof r !== 'object') return false;
  const { mode, ...rest } = r as ReadingNode;
  return (
    (typeof mode === 'string' && filledIn(r as ReadingNode)?.[mode] !== undefined) ||
    Object.values(rest).some(modeInSlot)
  );
}

/**
 * A sentence asked as a claim (`pb.test`): a check as written (`ensure …`, `verify …`), else the
 * claim read as a check with the default mode word in front, as the grammar reads it.
 */
export function readClaim(sentence: string, engine: Engine = stepEngine()): Plan {
  try {
    return parseSentence(sentence, engine);
  } catch (e) {
    // A bare claim reads only with its mode word. A line that reads as written is refused for what it says.
    // Where neither reads, the refusal is the one that got further into the line: past an opener, a check
    // says its own mode word.
    const claim = `${modeWordFor('stop', engine)} ${sentence}`;
    const [written, asked] = [read(engine, sentence), read(engine, claim)];
    const added = claim.length - sentence.length;
    if (written.ok || (!asked.ok && written.at > asked.at - added)) throw e;
    return parseSentence(claim, engine);
  }
}

/**
 * A step written with the mode word that says how its failure counts (`verify click …`, `try …`); a
 * check's own word gives way to `try`, as the grammar reads `try the Toast is hidden`.
 */
export function withFailure(how: 'soft' | 'ignore', written: string): string {
  const mode = modeWordFor(how, stepEngine());
  if (how === 'soft') return `${mode} ${written}`;
  let first: StepAction | undefined;
  try {
    first = parseSentence(written).actions[0];
  } catch {
    // A step that reads only once its references are filled keeps its words as written.
  }
  const own = first && isCheck(first) ? (first.reading as { mode?: string } | undefined)?.mode : undefined;
  return own && written.startsWith(`${own} `)
    ? `${mode} ${written.slice(own.length + 1)}`
    : `${mode} ${written}`;
}

// ---------- the schema ----------

/** A desktop app by name (its window's title or its program), or the desktop itself (taskbar, Start). */
export interface AppRef {
  name?: string;
  desktop?: boolean;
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

/**
 * What a phrase names explicitly under the hood: an HTML attribute,
 * a page query (CSS or XPath) or a named selector. Allowed anywhere, human mode included; the blocks
 * tint the phrase and the run log notes it. Undefined for a phrase that names only what a person sees.
 */
export function underTheHood(a: StepAction): string | undefined {
  const attribute = /"\.attribute:([^"]*)"/.exec(JSON.stringify(a.lex ?? ''))?.[1];
  if (attribute !== undefined) return `the ${attribute} attribute`;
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

// ---------- the editor's phrase rows ----------

/**
 * Read a step: the grammar backbone reads the line and the binder turns its one reading into the
 * plan. This is the one way from a sentence's text to something that runs; what may be written, and
 * what it means, comes from the grammar given (a project's), else the one in force in the working
 * folder.
 */
export function parseSentence(sentence: string, engine?: Engine): Plan {
  return bindLine(sentence, engine ?? stepEngine());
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

/** A target named in a message (`Button "Save"`, `it`, the items of a list): never a line of the grammar. */
export function targetLabel(t?: Target): string {
  if (!t) return '';
  if ('it' in t) return 'it';
  const list = listOf(t);
  return list ? list.items.map(targetLabel).join(', ') : thingLabel(t);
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
function describeInForce(text: string): Description {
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
  };
}
