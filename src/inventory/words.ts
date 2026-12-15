// The word inventory (asked by Dan, voice, 2026-12-13 02:33 to 02:34): every reserved word of the
// grammar that has a meaning, each in exactly one category, with its written forms by position, its
// similar words and its opposite, and where it was decided. It records the decisions (docs/design.md,
// docs/research/grammar-changes-log.md); it does not drive the reader. The check (check.ts) flags what
// breaks the pattern, so that adding a word is adding a line to a category that already exists.
//
// Kept by hand from the record; a change to the grammar changes this file in the same commit.
// Status: locked (Dan approved), held (Dan agreed, not locked), open (asked, not settled).
//
// Reviewed 2026-12-13 by chat grammar-review-1213 (docs/review/grammar-review-2026-12-13.md). A line
// marked `review: 'J…'` was changed by one of that review's judgment calls and waits for Dan's yes;
// `review: 'F…'` brings the line in step with a decision already in the record. Take the mark off
// once Dan has gone through the call.

export type Status = 'locked' | 'held' | 'open';

/**
 * Which part of the language a category belongs to (review call J1).
 * - structure: each of its marks or words is a rule of the grammar by itself; fixed, never overridden,
 *   and a new one is a change to the grammar (2026-12-12 12:56: "the structure is fixed").
 * - grammar: a small set of words that fill a slot the rules already define; each word's meaning is a
 *   shipped default that a type, a profile or a project may override, and a project may add a word.
 * - vocabulary: an open set that every project adds to and redefines (verbs, states, types).
 */
export type Layer = 'structure' | 'grammar' | 'vocabulary';

export interface Category {
  key: string;
  layer: Layer;
  /** What a word of this category does, in one line. */
  job: string;
  /** Why it is a category of its own (Dan: named categories carry reasons, 2026-12-12 12:56). */
  reason: string;
  /** Where its words stand in a sentence. */
  position: string;
  /** A category that is one word by nature says why, so the check reports it as explained. */
  single?: string;
  /** The review call that changed this line and waits for Dan (see the head of the file). */
  review?: string;
}

export interface Form {
  /** The written form. An empty string is the unwritten form (`ensure` on an action). */
  text: string;
  /** The position that picks this form. */
  where: string;
}

export interface Entry {
  /** One key per word identity; the reference spelling. */
  key: string;
  category: string;
  forms: Form[];
  /** The key of the group of similar words it belongs to (same default, each overridable apart). */
  similar?: string;
  /** The key of its named opposite (there, in the other state; 2026-12-12 14:27). */
  opposite?: string;
  status: Status;
  /** Where it was decided: a time and day, as written in docs/design.md. */
  source: string;
  note?: string;
  /** Why this one word is fixed though its category can be overridden (2026-12-12 12:56, 21:21). */
  fixed?: string;
  /** The review call that changed this line and waits for Dan (see the head of the file). */
  review?: string;
}

export interface Dropped {
  text: string;
  /** What is written instead; empty when nothing is. */
  instead: string;
  source: string;
  review?: string;
}

/** A form the code still reads that has no entry here: for phase 1 of the core redesign to sort. */
export interface Uncovered {
  /** The form as the code reads it. */
  text: string;
  /** What it is today. */
  what: string;
  /** Where it would go by the rules already locked, or which rule it breaks. */
  fits: string;
}

export const CATEGORIES: Category[] = [
  // ---- vocabulary: open sets a project adds to and redefines
  {
    key: 'action-verb',
    layer: 'vocabulary',
    job: 'the step is one input a person makes: a click, keys, a scroll, a drag',
    reason:
      'the standard preparation (scrolling into view, focusing) is the same for every type (2026-12-13 00:46)',
    position: 'starts an action, after a failure mode and an actor; its slot words are its own',
  },
  {
    key: 'outcome-verb',
    layer: 'vocabulary',
    job: 'brings a thing to an end state, or waits for it; each type defines how',
    reason:
      'the same result is reached differently on different platforms and types (2026-12-12 02:18, 12:56; 2026-12-13 00:46)',
    position: 'starts an action, after a failure mode and an actor; its slot words are its own',
  },
  {
    key: 'data-verb',
    layer: 'vocabulary',
    job: 'reads or keeps a value',
    reason: 'acts on values and saved names, not on the page',
    position: 'starts an action',
  },
  {
    key: 'flow-verb',
    layer: 'vocabulary',
    job: 'runs, calls, reports or ends something outside the page',
    reason: 'acts on flows, services and the run log',
    position: 'starts an action',
  },
  {
    key: 'state',
    layer: 'vocabulary',
    job: 'says what a thing is like now',
    reason: 'a filter in front of a type, a claim after `is`; which apply is the type’s',
    position: 'in front of the type, or after `is`',
  },
  {
    key: 'value-type',
    layer: 'vocabulary',
    job: 'a kind of value: says what a value is, converts it, or reads a part of a thing',
    reason:
      'can be written as a literal and converted (2026-12-13 01:40); a lowercase name is a value type (01:09); what a value is goes in a word after it (2026-12-12 12:23, 02:39)',
    position: 'after a value (type word), in front of a type (filter), or as a part after `with`',
    review: 'F8',
  },
  {
    key: 'element-type',
    layer: 'vocabulary',
    job: 'a shipped element type the grammar itself relies on',
    reason:
      'found only in a context, with a place there (2026-12-13 01:40); the rest of the catalog is ordinary',
    position: 'where a thing stands, capitalised',
  },

  // ---- grammar words: a slot the rules define; the meaning is a default a project may override
  {
    key: 'failure-mode',
    layer: 'grammar',
    job: 'says what happens to a step when it fails',
    reason:
      'one slot in front of a step and inside a condition (2026-12-11 09:44; 2026-12-12 13:45 to 14:22)',
    position: 'in front of a step; its own form inside `if`',
  },
  {
    key: 'actor',
    layer: 'grammar',
    job: 'says who does the step',
    reason:
      'one slot between the failure mode and the verb; the verb takes its -s form after a named actor (2026-12-02; 2026-12-11 09:59; batch 31)',
    position: 'in front of the verb',
    review: 'J20',
  },
  {
    key: 'condition',
    layer: 'grammar',
    job: 'opens a branch: what follows runs depending on whether something holds',
    reason:
      'flow words, kind settled 2026-12-12 13:45 to 14:22; `until` an inverse `if` that loops (2026-12-13 02:26)',
    position: 'opens a sentence or a step; the claim after it ends at `then`',
    review: 'J2',
  },
  {
    key: 'how-many',
    layer: 'grammar',
    job: 'says how many of a set, for the whole description',
    reason:
      'one slot in front of the type, one word per noun (2026-12-13 00:07); before a list, a group or a reference the word takes `of` (2026-12-12 16:22)',
    position: 'in front of the type',
  },
  {
    key: 'position',
    layer: 'grammar',
    job: 'picks by place in a set',
    reason:
      'order is not a count; in front of the type it picks after the filters, after the type (`#`) before them (batch 19; batch 30)',
    position: 'in front of the type, or `#N` after it',
  },
  {
    key: 'comparison',
    layer: 'grammar',
    job: 'compares a value with another',
    reason: 'every comparison word is both a filter and a claim (2026-12-12 11:41 to 12:30)',
    position:
      'after a value or a part; filter form after a type; an ordering word also has a count form in front of a type (2026-12-12 17:13)',
  },
  {
    key: 'relation',
    layer: 'grammar',
    job: 'relates a thing to another thing',
    reason: 'a filter form after a type, a claim form after `is`, an opener in front (2026-12-12 20:12)',
    position: 'after a type, after `is`, or in front as an opener; every relation takes all three',
  },
  {
    key: 'adverb',
    layer: 'grammar',
    job: 'says how something is done or compared',
    reason:
      'stands right before the word it changes; each word lists the adverbs it takes (2026-12-12 12:56)',
    position: 'right before a verb, a comparison word or a relation',
  },
  {
    key: 'joiner',
    layer: 'grammar',
    job: 'joins a list of pieces of one kind',
    reason: 'a list is a core rule for every kind (2026-12-12 20:00)',
    position: 'between the items of a list',
  },

  // ---- structure: each one is a rule of the grammar; fixed
  {
    key: 'reference',
    layer: 'structure',
    job: 'points back to a thing, or names the starting set',
    reason: 'one `it` rule (2026-12-12 13:45 to 14:22); the starting set has a name (20:15)',
    position: 'where a thing stands',
  },
  {
    key: 'context',
    layer: 'structure',
    job: 'a context every step can name to get out of the current one',
    reason: 'structure: on these two the override setting is fixed (2026-12-12 21:21)',
    position: 'where a thing or an opener stands',
  },
  {
    key: 'negation',
    layer: 'structure',
    job: 'plain logical not',
    reason: 'opposites are one rule; `not` is the plain negation (2026-12-12 14:27)',
    position: 'before a claim word, a state or a relation',
    single: 'logic has one negation',
  },
  {
    key: 'naming',
    layer: 'structure',
    job: 'gives a value or a thing a name',
    reason:
      '`as` only names (2026-12-12 02:38); a fused definition (`:>`, `<:`) names a thing for the step it belongs to (2026-12-14 16:40, replacing `given`)',
    position: '`as` after what it names; `:>` at the end of a definition, `<:` at its start',
    review: 'F5',
  },
  {
    key: 'mark',
    layer: 'structure',
    job: 'says where a piece of the sentence starts or ends and how far it reaches',
    reason: 'structure, fixed and not overridable (2026-12-12 12:30, 20:57)',
    position:
      'between phrases and sentences; `then` after a condition; `that` before a claim used as a filter',
    review: 'J2',
  },
  {
    key: 'delimiter',
    layer: 'structure',
    job: 'bookends a value or a group',
    reason: 'delimiters are one kind; each declares what it holds (2026-12-12 13:16, 13:22)',
    position: 'around a value; on word boundaries (12:21)',
  },
  {
    key: 'member',
    layer: 'structure',
    job: 'reads a stored member of a value or a thing, raw',
    reason:
      'the dot reads a stored member raw; a type word goes through the type (2026-12-12 13:45 to 14:22)',
    position: 'right after a value or a thing, with no space',
    single: 'one mark reads a member; the possessive is parked (2026-12-12 01:26)',
    review: 'F7',
  },
];

const L = 'locked' as const;
const O = 'open' as const;

const f = (text: string, where: string): Form => ({ text, where });

/** Every relation has the same three positions (2026-12-12 20:12): filter, opener, claim after `is`. */
const rel = (word: string): Form[] => [f(word, 'filter and opener'), f(`is ${word}`, 'claim')];

export const ENTRIES: Entry[] = [
  // ---- action verbs (one input)
  { key: 'click', category: 'action-verb', forms: [f('click', 'action')], status: L, source: 'core' },
  {
    key: 'double-click',
    category: 'action-verb',
    forms: [f('double-click', 'action')],
    status: L,
    source: '2026-12-12 15:34',
  },
  {
    key: 'right-click',
    category: 'action-verb',
    forms: [f('right-click', 'action')],
    status: L,
    source: '2026-12-12 15:34',
  },
  {
    key: 'hover over',
    category: 'action-verb',
    forms: [f('hover over', 'action')],
    status: L,
    source: '2026-12-12 night build',
  },
  {
    key: 'enter',
    category: 'action-verb',
    forms: [f('enter', 'action, value first, then `into`')],
    status: L,
    source: '2026-12-12 02:40; 2026-12-13 00:46',
    note: 'types the keys, adding to what is there (changes today’s replacing); with no target, the Active Element',
  },
  { key: 'paste', category: 'action-verb', forms: [f('paste', 'action')], status: L, source: 'core' },
  { key: 'press', category: 'action-verb', forms: [f('press', 'action')], status: L, source: 'core' },
  {
    key: 'scroll',
    category: 'action-verb',
    forms: [f('scroll', 'action'), f('scroll to', 'action with a target')],
    status: L,
    source: 'core',
  },
  { key: 'drag', category: 'action-verb', forms: [f('drag', 'action')], status: L, source: 'core' },
  {
    key: 'navigate to',
    category: 'action-verb',
    forms: [f('navigate to', 'action')],
    status: L,
    source: '2026-12-12 03:15',
  },
  { key: 'go back', category: 'action-verb', forms: [f('go back', 'action')], status: L, source: 'core' },
  {
    key: 'go forward',
    category: 'action-verb',
    forms: [f('go forward', 'action')],
    status: L,
    source: 'core',
  },
  {
    key: 'reload the page',
    category: 'action-verb',
    forms: [f('reload the page', 'action')],
    status: L,
    source: '2026-12-12 15:34',
  },
  {
    key: 'press the mouse on',
    category: 'action-verb',
    forms: [f('press the mouse on', 'action')],
    status: L,
    source: 'core',
    note: 'shares the code key `mouse` (to split)',
  },
  {
    key: 'release the mouse',
    category: 'action-verb',
    forms: [f('release the mouse', 'action')],
    status: L,
    source: 'core',
  },
  {
    key: 'move the mouse',
    category: 'action-verb',
    forms: [f('move the mouse', 'action')],
    status: L,
    source: 'core',
  },

  // ---- outcome verbs (name the end state; each type defines how)
  {
    key: 'open',
    category: 'outcome-verb',
    forms: [f('open', 'action')],
    status: L,
    source: '2026-12-12 02:18',
    note: 'ends in `visible`',
  },
  {
    key: 'close',
    category: 'outcome-verb',
    forms: [f('close', 'action')],
    status: L,
    source: '2026-12-12 02:18',
    note: 'ends in `not visible`: the 02:27 hold said `hidden`, which since 03:01 needs the thing still there',
    review: 'J22',
  },
  {
    key: 'expand',
    category: 'outcome-verb',
    forms: [f('expand', 'action')],
    status: L,
    source: '2026-12-12 02:18',
    note: 'ends in `expanded`',
  },
  {
    key: 'collapse',
    category: 'outcome-verb',
    forms: [f('collapse', 'action')],
    status: L,
    source: '2026-12-12 02:18',
    note: 'ends in `collapsed`',
  },
  {
    key: 'minimize',
    category: 'outcome-verb',
    forms: [f('minimize', 'action')],
    status: L,
    source: '2026-12-12 02:18',
    note: 'ends in `minimized`',
  },
  {
    key: 'maximize',
    category: 'outcome-verb',
    forms: [f('maximize', 'action')],
    status: L,
    source: '2026-12-12 02:18',
    note: 'ends in `maximized`',
  },
  {
    key: 'clear',
    category: 'outcome-verb',
    forms: [f('clear', 'action')],
    status: L,
    source: '2026-12-13 00:46',
    note: 'the field ends empty',
  },
  {
    key: 'set',
    category: 'outcome-verb',
    forms: [f('set', 'action, thing first, then `to`')],
    status: L,
    source: '2026-12-13 00:53 to 00:58',
    note: 'the thing ends holding exactly that value; on a saved name writes it clean; builds a missing path',
  },
  {
    key: 'select',
    category: 'outcome-verb',
    forms: [f('select', 'action, option first, then `from`')],
    status: L,
    source: 'core',
    note: 'the option ends selected; a dropdown, a list and a radio group each do it their own way',
    review: 'J3',
  },
  {
    key: 'attach',
    category: 'outcome-verb',
    forms: [f('attach', 'action, file first, then `to`')],
    status: L,
    source: 'core',
    note: 'the file ends attached; a file chooser and a drop zone each do it their own way',
    review: 'J3',
  },
  {
    key: 'switch to',
    category: 'outcome-verb',
    forms: [f('switch to', 'action')],
    status: L,
    source: 'core',
    note: 'the Tab, Window, Browser or App ends as the current one',
    review: 'J3',
  },
  {
    key: 'accept',
    category: 'outcome-verb',
    forms: [f('accept', 'action on a dialog')],
    status: L,
    source: 'core; 2026-12-05 22:16',
    note: 'shares the code key `dialog` with `dismiss` today (to split)',
    review: 'J3',
  },
  {
    key: 'dismiss',
    category: 'outcome-verb',
    forms: [f('dismiss', 'action on a dialog')],
    status: L,
    source: 'core; 2026-12-05 22:16',
    note: 'means cancel: the type’s named part, falling back to Escape',
    review: 'J3',
  },
  {
    key: 'wait',
    category: 'outcome-verb',
    forms: [f('wait for', 'action: the end state the thing’s type defines')],
    status: L,
    source: '2026-12-13 02:24',
    note: 'an element until displayed, Loading until gone, a duration that long; a time is written `wait for 1 second`; the bare `wait 1 second` is dropped (03:31)',
    review: 'J3',
  },

  // ---- data verbs
  {
    key: 'save',
    category: 'data-verb',
    forms: [f('save', 'action, then `as` or the default name')],
    status: L,
    source: '2026-12-13 02:05, 02:06',
  },
  {
    key: 'get',
    category: 'data-verb',
    forms: [f('get', 'action')],
    status: L,
    source: '2026-12-13 02:08',
    note: 'fetches without saving; gives `it`; the `from` after it is the relation (`the phone Match from the Address`)',
  },
  {
    key: 'insert into',
    category: 'data-verb',
    forms: [f('insert', 'action, value first, then `into`')],
    status: L,
    source: 'saving, 2026-12-02',
    note: 'one item into a list at a path',
  },

  // ---- flow verbs
  {
    key: 'run',
    category: 'flow-verb',
    forms: [
      f('run', 'action'),
      f('using', 'its slot word for a profile: `run "Checkout" using the "admin" profile`'),
      f('passing the current context', 'its slot phrase: the flow reads what the calling step reads'),
    ],
    status: L,
    source: '2026-12-12 13:45 to 14:22; 02:30, 02:37',
  },
  { key: 'call', category: 'flow-verb', forms: [f('call', 'action')], status: L, source: 'core' },
  {
    key: 'log',
    category: 'flow-verb',
    forms: [f('log', 'action')],
    status: L,
    source: 'core; 2026-12-12 13:45 to 14:22',
    note: 'its level is an adverb (13:45 to 14:22); the level words are not written down yet',
  },
  { key: 'log in to', category: 'flow-verb', forms: [f('log in to', 'action')], status: L, source: 'core' },
  {
    key: 'take a screenshot',
    category: 'flow-verb',
    forms: [f('take a screenshot', 'action'), f('take a screenshot of', 'action with a target')],
    status: L,
    source: 'core; 2026-12-12 13:45 to 14:22',
    note: 'reports, like `log` (a lower-level action behind a verb)',
    review: 'J3',
  },
  {
    key: 'return',
    category: 'flow-verb',
    forms: [f('return', 'ends a flow with a value')],
    status: L,
    source: '2026-12-12 13:45 to 14:22',
    fixed: 'the record calls it structure: it ends the flow, so a project cannot redefine it',
    review: 'J4',
  },

  // ---- failure modes
  {
    key: 'ensure',
    category: 'failure-mode',
    forms: [f('ensure', 'in front of a claim'), f('', 'in front of an action'), f('', 'inside `if`')],
    status: L,
    source: '2026-12-12 20:58 to 20:59',
    note: 'a failed action stops the test; a claim stands as a test only with `ensure` or `verify` written; a bare query after it is judged by its set, as after `if`: the empty claim slot holds `is truthy` (batch 32; review call J14)',
  },
  {
    key: 'verify',
    category: 'failure-mode',
    forms: [f('verify', 'in front of a step'), f('verified', 'inside `if`')],
    status: L,
    source: '2026-12-12 20:58 to 20:59',
  },
  {
    key: 'try',
    category: 'failure-mode',
    forms: [f('try', 'in front of a step'), f('able to', 'inside `if`')],
    status: L,
    source: '2026-12-12 20:58 to 20:59',
  },

  // ---- actors
  {
    key: 'I',
    category: 'actor',
    forms: [f('I', 'in front of the verb'), f('', 'unwritten')],
    status: L,
    source: '2026-12-02; 2026-12-12 01:45',
    note: 'the test’s own actor; a lone `I` is never a type word',
    review: 'J20',
  },
  {
    key: 'User',
    category: 'actor',
    forms: [f('User Alice', 'in front of the verb, the name after it; the verb takes -s (`clicks`)')],
    status: L,
    source: '2026-12-02; 2026-12-11 09:59',
    note: 'a named actor; the name follows the word with no quotes, unlike an identifier in front of a type',
    review: 'J20',
  },

  // ---- conditions
  {
    key: 'if',
    category: 'condition',
    forms: [f('if', 'opens a condition')],
    status: L,
    source: '2026-12-12 13:45 to 14:22',
  },
  {
    key: 'else',
    category: 'condition',
    forms: [f('else', 'opens the other branch'), f('else if', 'with a condition of its own')],
    status: L,
    source: '2026-12-12 13:45 to 14:22',
  },
  {
    key: 'until',
    category: 'condition',
    forms: [f('until', 'opens a condition that loops; checked before each pass')],
    status: L,
    source: '2026-12-13 02:26',
  },

  // ---- how-many words
  {
    key: 'default how-many',
    category: 'how-many',
    forms: [
      f('the', 'a singular subject, as written'),
      f('a', 'inside a relation, as written'),
      f('an', 'the same, before a vowel sound'),
      f('', 'unwritten'),
    ],
    status: L,
    source: '2026-12-12 23:27',
    note: 'no meaning of its own: the first found in an action, at least one in a claim. A plural with no word is `every` where its members are acted on or judged; a slot that takes the set as one thing (a type word after it, `save`, `get`, `in the Rows`) takes the set (23:38, review call J13)',
  },
  {
    key: 'every',
    category: 'how-many',
    forms: [f('every', 'before a type'), f('all of', 'before a list, a group or a reference')],
    status: L,
    source: '2026-12-12 16:22; 23:38',
    note: 'each one, and there must be at least one: fails on none',
  },
  {
    key: 'any',
    category: 'how-many',
    forms: [f('any', 'before a type, in an action or a loop'), f('any of', 'before a list')],
    status: L,
    source: '2026-12-11 15:56',
    note: 'each one there; nothing on none; typed where something is tested it reads as `some`',
  },
  {
    key: 'some',
    category: 'how-many',
    forms: [f('some', 'before a type, where something is tested'), f('some of', 'before a list')],
    status: L,
    source: '2026-12-11 15:56',
    note: 'at least one; not offered in an action',
  },
  {
    key: 'no',
    category: 'how-many',
    forms: [f('no', 'before a type'), f('none of', 'before a list')],
    status: L,
    source: '2026-12-12 16:22; 2026-12-13 00:07',
    note: 'the count zero; in an action it reads and does nothing',
  },
  {
    key: 'exactly',
    category: 'how-many',
    forms: [f('exactly', 'with a number, in a check or a filter'), f('the only', 'in an action')],
    status: L,
    source: '2026-12-12 23:15',
    note: 'this many and no others; not a form of `equals` (23:14)',
  },
  {
    key: 'plain number',
    category: 'how-many',
    forms: [f('N', 'a number with no word, in an action only'), f('N of', 'before a list')],
    status: L,
    source: '2026-12-12 23:41, 23:45',
    note: 'the first N found; refused in a check or a relation',
  },

  // ---- positions
  {
    key: 'Nth',
    category: 'position',
    forms: [
      f('2nd', 'before a type (any number): picks after the filters'),
      f('#2', 'after a type: picks first, then what follows filters'),
    ],
    status: L,
    source: 'batch 19; batch 30; 2026-12-12 23:57',
    note: 'one position with two written forms; right after a how-many word it steps: `every 2nd Row` is the 2nd, 4th, 6th (batch 27)',
    review: 'F7',
  },
  {
    key: 'first',
    category: 'position',
    forms: [f('first', 'before a type'), f('1st', 'before a type, the number form')],
    status: L,
    source: '2026-12-12 03:13',
    note: 'position one; the lock calls `first` and `1st` similar words, filed here as two written forms of one position (review call J16)',
    review: 'J16',
  },
  {
    key: 'last',
    category: 'position',
    forms: [f('last', 'before a type')],
    status: L,
    source: '2026-12-12 03:13',
    note: 'position one from the far end',
  },
  {
    key: 'from last',
    category: 'position',
    forms: [f('from last', 'after a position: `2nd from last`, `#2 from last`')],
    status: L,
    source: 'core; 2026-12-11 05:30',
  },
  {
    key: 'range',
    category: 'position',
    forms: [f('to', 'between two positions: `1st to 3rd`, `#1 to #3`')],
    status: L,
    source: 'batch 17; batch 27; 2026-12-11 05:30',
    note: 'gives a set; backwards gives the reverse order',
    review: 'F7',
  },

  // ---- comparisons
  {
    key: 'equals',
    category: 'comparison',
    forms: [
      f('equals', 'claim'),
      f('equal', 'claim, plural subject'),
      f('equaling', 'filter'),
      f('equaled', 'claim, past'),
    ],
    similar: 'equals',
    status: L,
    source: 'core',
  },
  {
    key: 'is',
    category: 'comparison',
    forms: [
      f('is', 'claim, with a value; before a state or a relation’s filter form'),
      f('is a', 'claim, with a type'),
      f('is the', 'claim, with a description: both find the same thing (2026-12-12 01:37)'),
      f('are', 'plural'),
      f('was', 'past (2026-12-12 21:21)'),
      f('were', 'past, plural'),
    ],
    similar: 'equals',
    status: L,
    source: '2026-12-11 23:08; 2026-12-12 21:21',
    note: 'one word; what follows picks the check: a value compares, a type checks the kind, a state or a relation makes the claim; `was` reaches back to the last step or a named window (Dan, 2026-12-13 03:15)',
  },
  {
    key: 'contains',
    category: 'comparison',
    forms: [
      f('contains', 'claim'),
      f('contain', 'claim, plural subject'),
      f('containing', 'filter and opener'),
      f('contained', 'claim, past'),
    ],
    similar: 'with',
    status: L,
    source: 'core; 2026-12-12 02:12',
    note: 'takes a value or a thing; the similar word of `with` (02:12), which is a relation: which family it belongs to is an open question',
    review: 'J6',
  },
  {
    key: 'starts with',
    category: 'comparison',
    forms: [
      f('starts with', 'claim'),
      f('start with', 'claim, plural subject'),
      f('starting with', 'filter'),
      f('started with', 'claim, past'),
    ],
    status: L,
    source: 'core',
  },
  {
    key: 'ends with',
    category: 'comparison',
    forms: [
      f('ends with', 'claim'),
      f('end with', 'claim, plural subject'),
      f('ending with', 'filter'),
      f('ended with', 'claim, past'),
    ],
    status: L,
    source: 'core',
  },
  {
    key: 'greater than',
    category: 'comparison',
    forms: [f('is greater than', 'value form'), f('greater than', 'filter'), f('more than', 'count form')],
    status: L,
    source: '2026-12-12 17:13',
  },
  {
    key: 'less than',
    category: 'comparison',
    forms: [f('is less than', 'value form'), f('less than', 'filter'), f('fewer than', 'count form')],
    status: L,
    source: '2026-12-12 17:13',
  },
  {
    key: 'at least',
    category: 'comparison',
    forms: [f('is at least', 'value form'), f('at least', 'count form and filter')],
    status: L,
    source: '2026-12-12 17:13',
  },
  {
    key: 'at most',
    category: 'comparison',
    forms: [f('is at most', 'value form'), f('at most', 'count form and filter')],
    status: L,
    source: '2026-12-12 17:13',
  },

  // ---- relations
  {
    key: 'with',
    category: 'relation',
    forms: [
      f('with', 'filter and opener'),
      f('has', 'claim'),
      f('have', 'claim, plural subject'),
      f('had', 'claim, past'),
    ],
    similar: 'with',
    status: L,
    source: '2026-12-11; 2026-12-12 02:12; 2026-12-13 01:09',
    note: 'also takes parts (01:09, with Dan’s doubt noted); `has` is its claim form, one word in two positions (2026-12-13 03:19)',
  },
  {
    key: 'in',
    category: 'relation',
    forms: rel('in'),
    similar: 'in',
    status: L,
    source: 'core; 2026-12-12 20:57',
  },
  {
    key: 'from',
    category: 'relation',
    forms: rel('from'),
    similar: 'in',
    status: L,
    source: '2026-12-12 20:57',
  },
  {
    key: 'for',
    category: 'relation',
    forms: rel('for'),
    similar: 'in',
    status: L,
    source: '2026-12-12 13:45 to 14:22; 2026-12-13 03:35',
    note: 'the thing is the context and `it`; no loop without a how-many word; a type may define it apart from `in`',
  },
  { key: 'of', category: 'relation', forms: rel('of'), status: L, source: 'core' },
  { key: 'near', category: 'relation', forms: rel('near'), status: L, source: 'core' },
  { key: 'before', category: 'relation', forms: rel('before'), status: L, source: 'core' },
  { key: 'after', category: 'relation', forms: rel('after'), status: L, source: 'core' },
  {
    key: 'between',
    category: 'relation',
    forms: rel('between'),
    status: L,
    source: 'core; batch 30',
    note: 'takes exactly two things, joined by its own `and`',
  },
  { key: 'above', category: 'relation', forms: rel('above'), status: L, source: 'core' },
  { key: 'below', category: 'relation', forms: rel('below'), status: L, source: '2026-12-12 02:17' },
  { key: 'left of', category: 'relation', forms: rel('left of'), status: L, source: 'core' },
  { key: 'right of', category: 'relation', forms: rel('right of'), status: L, source: 'core' },
  {
    key: 'overlaps',
    category: 'relation',
    forms: [
      f('overlapping', 'filter and opener'),
      f('overlaps', 'claim'),
      f('overlap', 'claim, plural subject'),
      f('overlapped', 'claim, past'),
    ],
    status: L,
    source: 'core',
    note: 'relates two things by where they are drawn; its claim form is its own verb, as `has` is for `with`',
    review: 'J5',
  },

  // ---- states
  {
    key: 'visible',
    category: 'state',
    forms: [f('visible', 'filter, claim after `is`')],
    similar: 'visible',
    opposite: 'invisible',
    status: L,
    source: '2026-12-12 03:01',
  },
  {
    key: 'displayed',
    category: 'state',
    forms: [f('displayed', 'filter, claim after `is`')],
    similar: 'visible',
    status: L,
    source: '2026-12-12 03:01',
  },
  {
    key: 'invisible',
    category: 'state',
    forms: [f('invisible', 'filter, claim after `is`')],
    similar: 'invisible',
    status: L,
    source: '2026-12-12 03:01',
    note: 'there, not showing',
    review: 'F4',
  },
  {
    key: 'hidden',
    category: 'state',
    forms: [f('hidden', 'filter, claim after `is`')],
    similar: 'invisible',
    status: L,
    source: '2026-12-12 03:01',
    note: 'there, kept from view by the page',
    review: 'F4',
  },
  {
    key: 'present',
    category: 'state',
    forms: [f('present', 'filter, claim after `is`')],
    similar: 'present',
    status: L,
    source: '2026-12-13 00:10',
  },
  {
    key: 'exists',
    category: 'state',
    forms: [
      f('exists', 'claim'),
      f('exist', 'claim, plural subject'),
      f('existing', 'filter'),
      f('existed', 'claim, past'),
    ],
    similar: 'present',
    status: L,
    source: '2026-12-13 00:10',
  },
  {
    key: 'checked',
    category: 'state',
    forms: [f('checked', 'filter, claim after `is`')],
    opposite: 'unchecked',
    status: L,
    source: 'core',
  },
  {
    key: 'unchecked',
    category: 'state',
    forms: [f('unchecked', 'filter, claim after `is`')],
    status: L,
    source: 'core',
  },
  {
    key: 'selected',
    category: 'state',
    forms: [f('selected', 'filter, claim after `is`')],
    opposite: 'unselected',
    status: L,
    source: 'core',
  },
  {
    key: 'unselected',
    category: 'state',
    forms: [f('unselected', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'F5',
  },
  {
    key: 'enabled',
    category: 'state',
    forms: [f('enabled', 'filter, claim after `is`')],
    opposite: 'disabled',
    status: L,
    source: 'core',
  },
  {
    key: 'disabled',
    category: 'state',
    forms: [f('disabled', 'filter, claim after `is`')],
    status: L,
    source: 'core',
  },
  {
    key: 'expanded',
    category: 'state',
    forms: [f('expanded', 'filter, claim after `is`')],
    opposite: 'collapsed',
    status: L,
    source: '2026-12-12 02:18',
  },
  {
    key: 'collapsed',
    category: 'state',
    forms: [f('collapsed', 'filter, claim after `is`')],
    similar: 'collapsed',
    status: L,
    source: '2026-12-12 02:18',
  },
  {
    key: 'minimized',
    category: 'state',
    forms: [f('minimized', 'filter, claim after `is`')],
    similar: 'collapsed',
    status: L,
    source: '2026-12-12 02:18',
  },
  {
    key: 'maximized',
    category: 'state',
    forms: [f('maximized', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-12 02:18',
  },
  {
    key: 'required',
    category: 'state',
    forms: [f('required', 'filter, claim after `is`')],
    opposite: 'optional',
    status: L,
    source: 'core',
  },
  {
    key: 'optional',
    category: 'state',
    forms: [f('optional', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'F5',
  },
  {
    key: 'focused',
    category: 'state',
    forms: [f('focused', 'filter, claim after `is`')],
    status: L,
    source: 'core',
  },
  {
    key: 'editable',
    category: 'state',
    forms: [f('editable', 'filter, claim after `is`')],
    opposite: 'read-only',
    status: L,
    source: 'core',
  },
  {
    key: 'read-only',
    category: 'state',
    forms: [f('read-only', 'filter, claim after `is`')],
    status: L,
    source: 'core',
  },
  {
    key: 'empty',
    category: 'state',
    forms: [f('empty', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-12 03:04',
    note: 'no text at all',
  },
  {
    key: 'blank',
    category: 'state',
    forms: [f('blank', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-12 03:04',
  },
  {
    key: 'invalid',
    category: 'state',
    forms: [f('invalid', 'filter, claim after `is`')],
    opposite: 'valid',
    status: L,
    source: '2026-12-05 22:16',
    note: 'has an error; `is in error` was dropped for it (2026-12-12 15:34)',
    review: 'F5',
  },
  {
    key: 'valid',
    category: 'state',
    forms: [f('valid', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'F5',
  },
  {
    key: 'inert',
    category: 'state',
    forms: [f('inert', 'filter, claim after `is`')],
    opposite: 'interactive',
    status: L,
    source: '2026-12-05 22:16',
    note: 'showing, and not open to a click or keys',
    review: 'F5',
  },
  {
    key: 'interactive',
    category: 'state',
    forms: [f('interactive', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'F5',
  },
  {
    key: 'pressed',
    category: 'state',
    forms: [f('pressed', 'filter, claim after `is`')],
    opposite: 'unpressed',
    status: L,
    source: '2026-12-05 22:16',
    review: 'F5',
  },
  {
    key: 'unpressed',
    category: 'state',
    forms: [f('unpressed', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'F5',
  },
  {
    key: 'busy',
    category: 'state',
    forms: [f('busy', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'F5',
  },
  {
    key: 'current',
    category: 'state',
    forms: [f('current', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'F5',
  },

  {
    key: 'true',
    category: 'state',
    forms: [f('true', 'filter, claim after `is`')],
    opposite: 'false',
    status: L,
    source: 'batch 32; batch 33',
    note: 'strict: the value is true; also one of the two values of `boolean`',
    review: 'F5',
  },
  {
    key: 'false',
    category: 'state',
    forms: [f('false', 'filter, claim after `is`')],
    status: L,
    source: 'batch 32; batch 33',
    note: 'strict: set, and false; an unset value is neither true nor false',
    review: 'F5',
  },
  {
    key: 'truthy',
    category: 'state',
    forms: [f('truthy', 'filter, claim after `is`')],
    opposite: 'falsy',
    status: L,
    source: 'batch 32',
    note: 'loose: there, set, not empty or zero; what a check with no claim asks (batch 32)',
    review: 'F5',
  },
  {
    key: 'falsy',
    category: 'state',
    forms: [f('falsy', 'filter, claim after `is`')],
    status: L,
    source: 'batch 32; batch 33',
    note: 'batch 33 counts an unset value as falsy, which makes it the same as `not truthy`; by the opposites rule (2026-12-12 14:27) a named opposite needs the thing there (open question)',
    review: 'F5',
  },

  // ---- adverbs
  {
    key: 'default adverb',
    category: 'adverb',
    forms: [f('', 'unwritten')],
    status: O,
    source: '2026-12-12 12:56',
    note: 'each word names its default adverb, so a reference can choose it; its written name is not settled (the code calls it `normal`)',
  },
  {
    key: 'loosely',
    category: 'adverb',
    forms: [f('loosely', 'before a comparison word')],
    status: L,
    source: '2026-12-12 13:00; 2026-12-13 00:40',
    note: 'each value type defines it',
  },
  {
    key: 'precisely',
    category: 'adverb',
    forms: [f('precisely', 'before a comparison word')],
    status: L,
    source: '2026-12-12 13:00; 2026-12-13 00:40',
    note: 'each value type defines it',
  },
  {
    key: 'literally',
    category: 'adverb',
    forms: [f('literally', 'before a comparison word')],
    status: L,
    source: '2026-12-13 00:40',
    note: 'compares the original written forms, no conversion',
  },
  {
    key: 'numerically',
    category: 'adverb',
    forms: [f('numerically', 'before a comparison word')],
    status: O,
    source: '2026-12-12 13:08',
    note: 'named in the 12:56, 13:08 and 13:45 holds as the adverb that compares both sides as numbers; never held as a word, and a type word after each value says the same (00:17)',
  },
  {
    key: 'immediately',
    category: 'adverb',
    forms: [f('immediately', 'before a place relation')],
    status: L,
    source: 'batch 30',
    note: 'a modifier on above, below, before, after, left of, right of',
  },
  {
    key: 'within',
    category: 'adverb',
    forms: [f('within N', 'after the compared value: the margin, in the type’s unit')],
    status: L,
    source: 'batch 36; 2026-12-12 02:16',
    note: '`equals 5 within 1`; the one adverb that stands after the value and takes a number of its own',
    review: 'J17',
  },
  {
    key: 'about',
    category: 'adverb',
    forms: [f('about', 'before a compared value or a count')],
    status: O,
    source: 'batch 36',
    note: 'the looser margin of batch 36; `loosely` has had that job for every value type since 2026-12-13 00:40, and the count words held at 23:36 do not list it',
    review: 'J9',
  },

  // ---- joiners
  {
    key: 'and',
    category: 'joiner',
    forms: [f('and', 'between list items')],
    status: L,
    source: '2026-12-12 20:00',
    note: 'every item, in order',
  },
  {
    key: 'or',
    category: 'joiner',
    forms: [f('or', 'between list items')],
    status: L,
    source: '2026-12-12 20:00',
    note: 'the first that holds; between verbs still open',
  },

  // ---- references
  {
    key: 'it',
    category: 'reference',
    forms: [
      f('it', 'one thing, either position'),
      f('them', 'several, as the thing acted on'),
      f('they', 'several, as the subject of a claim'),
    ],
    status: L,
    source: '2026-12-12 20:03, 20:08',
  },
  {
    key: 'anything',
    category: 'reference',
    forms: [f('anything', 'in front of a relation opener'), f('', 'unwritten before a preposition')],
    status: L,
    source: '2026-12-12 20:15; 23:50',
  },

  // ---- contexts
  {
    key: 'Root Context',
    category: 'context',
    forms: [f('Root Context', 'a thing or an opener')],
    status: L,
    source: '2026-12-12 21:19, 21:21',
    note: 'cannot be set or redefined; only aliased',
  },
  {
    key: 'Default Context',
    category: 'context',
    forms: [f('Default Context', 'a thing or an opener')],
    status: L,
    source: '2026-12-12 21:19, 21:21',
    note: 'renames `Main Area`; a project sets what it points at; that it breaks out of the current context is fixed',
  },

  // ---- negation
  {
    key: 'not',
    category: 'negation',
    forms: [
      f('not', 'after `is`; before a state or a relation used as a filter'),
      f('does not', 'before a claim word with its own verb: `does not contain`'),
      f('do not', 'the same, plural subject'),
    ],
    status: L,
    source: '2026-12-12 14:27; 01:45',
    note: '`not in`, `not with` and `not present` are this word and the word after it; none is a word of its own',
  },

  // ---- naming
  {
    key: 'as',
    category: 'naming',
    forms: [f('as', 'after what it names')],
    status: L,
    source: '2026-12-12 02:38',
    note: 'the name is written to the step’s map and lasts for the step and the steps nested under it (2026-12-11 09:36); it is not an opener, so the mark after it belongs to the opener before it',
  },
  {
    key: 'fuse next',
    category: 'naming',
    forms: [f(':>', 'ends a definition that belongs to the step after it: `"x" is the Row … :>`')],
    status: L,
    source: '2026-12-14 16:40 (Dan, voice; replaces `given`)',
    note: 'a fused definition names a thing or a value for the step it belongs to; it runs nothing by itself',
  },
  {
    key: 'fuse previous',
    category: 'naming',
    forms: [f('<:', 'starts a definition that belongs to the step before it: `<: "x" is the Row …`')],
    status: L,
    source: '2026-12-14 16:40 (Dan, voice; replaces `given`)',
    note: 'the other direction of `:>`',
  },

  // ---- marks
  {
    key: 'comma',
    category: 'mark',
    forms: [f(',', 'next; after an opener, it reaches to the end of its sentence')],
    status: L,
    source: '2026-12-12 20:57',
  },
  {
    key: 'colon',
    category: 'mark',
    forms: [f(':', 'after an opener: the rest of the step and the nested steps')],
    status: L,
    source: '2026-12-12 20:57',
  },
  {
    key: 'period',
    category: 'mark',
    forms: [f('.', 'ends a sentence; not a colon opener')],
    status: L,
    source: '2026-12-12 20:57',
  },
  {
    key: 'semicolon',
    category: 'mark',
    forms: [f(';', 'next, with no pause and the focus kept')],
    status: L,
    source: '2026-12-03; 2026-12-06 00:12; batch 31',
    note: 'differs from the comma only in its settings (pause, focus, hooks)',
    review: 'F5',
  },
  {
    key: 'arrow',
    category: 'mark',
    forms: [f('->', 'next, as one unbroken gesture with nothing between the phrases')],
    status: L,
    source: '2026-12-06 00:12; batch 31',
    review: 'F5',
  },
  {
    key: 'then',
    category: 'mark',
    forms: [f('then', 'ends a condition'), f('then:', 'the same, the body nested')],
    status: L,
    source: '2026-12-11 15:26; 2026-12-13 02:30',
    note: 'one marker for every condition (`if`, `else if`, `until`); a comma or a bare colon typed there reads the same and the blocks print `then` (batch 31; review call J11)',
    review: 'J2',
  },
  {
    key: 'that',
    category: 'mark',
    forms: [f('that', 'before a claim inside a description: makes it a filter')],
    status: L,
    source: '2026-12-13 03:28',
    note: 'a structure word: it marks which claim is a filter, so the last claim is the assertion',
    review: 'J2',
  },

  // ---- delimiters
  {
    key: 'double quote',
    category: 'delimiter',
    forms: [f('"…"', 'text literal; one level')],
    status: L,
    source: '2026-12-12 13:22',
  },
  {
    key: 'single quote',
    category: 'delimiter',
    forms: [
      f("'…'", 'a value read by its shape, else by its slot'),
      f("''…''", 'a fence: a run of any length'),
    ],
    status: L,
    source: '2026-12-12 12:23, 13:22, 13:36',
  },
  {
    key: 'slash',
    category: 'delimiter',
    forms: [f('/…/', 'pattern literal')],
    status: L,
    source: '2026-12-12 13:19',
  },
  {
    key: 'braces',
    category: 'delimiter',
    forms: [f('{{…}}', 'reference')],
    status: L,
    source: '2026-12-12 13:16',
  },
  {
    key: 'parentheses',
    category: 'delimiter',
    forms: [f('(…)', 'group, not a literal')],
    status: L,
    source: '2026-12-12 13:16',
  },
  {
    key: 'tagged literal',
    category: 'delimiter',
    forms: [f('[~raw: …~]', 'inside text: kept unresolved'), f('[~mask: …~]', 'inside text: hidden')],
    status: L,
    source: 'batch 16',
    note: 'marks a part of a text value; for a whole value the type word after it says the same (`"hunter2" mask`, 2026-12-12 02:39)',
    review: 'F5',
  },

  // ---- members
  {
    key: 'dot',
    category: 'member',
    forms: [f('.name', 'a stored member, read raw'), f('.1g', 'a numbered group of a Match')],
    status: L,
    source: '2026-12-12 13:45 to 14:22; 2026-12-13 01:52',
  },

  // ---- element types the grammar relies on
  {
    key: 'Element',
    category: 'element-type',
    forms: [f('Element', 'any element')],
    status: L,
    source: '2026-12-11 10:49',
  },
  {
    key: 'Active Element',
    category: 'element-type',
    forms: [f('Active Element', 'what has focus')],
    status: L,
    source: '2026-12-12 02:40',
  },
  {
    key: 'Match',
    category: 'element-type',
    forms: [f('Match', 'singular'), f('Matches', 'plural')],
    status: L,
    source: '2026-12-13 01:20 to 01:52',
    note: 'what a pattern finds in text',
  },
  {
    key: 'Data',
    category: 'element-type',
    forms: [f('Data', 'anything found in a `data` value')],
    status: L,
    source: '2026-12-13 02:16',
    note: 'variants Data Table, Data Row, Data Cell (batch 17)',
  },
  {
    key: 'Loading',
    category: 'element-type',
    forms: [f('Loading', 'looks anywhere; `wait for` it waits until gone')],
    status: L,
    source: 'batch 28; 2026-12-13 02:24',
  },

  // ---- value types (also parts)
  {
    key: 'text',
    category: 'value-type',
    forms: [f('text', 'type word')],
    status: L,
    source: '2026-12-12 13:14',
  },
  {
    key: 'number',
    category: 'value-type',
    forms: [f('number', 'type word'), f('numbers', 'plural'), f('integer', 'variant'), f('float', 'variant')],
    status: L,
    source: '2026-12-12 13:14, 13:32',
    note: 'variants integer, float',
  },
  {
    key: 'boolean',
    category: 'value-type',
    forms: [f('boolean', 'type word')],
    status: L,
    source: 'batch 33',
    note: 'one word; `on-off` and the like are its variants',
    review: 'F5',
  },
  {
    key: 'color',
    category: 'value-type',
    forms: [f('color', 'type word, part')],
    status: L,
    source: '2026-12-12 13:45 to 14:22; 2026-12-13 01:14',
    note: 'spelled `color` (Dan, 2026-12-13 03:16)',
  },
  { key: 'date', category: 'value-type', forms: [f('date', 'type word')], status: L, source: 'core' },
  { key: 'time', category: 'value-type', forms: [f('time', 'type word')], status: L, source: 'core' },
  {
    key: 'duration',
    category: 'value-type',
    forms: [
      f('duration', 'type word'),
      f('second', 'unit variant'),
      f('seconds', 'plural'),
      f('minute', 'unit variant'),
      f('minutes', 'plural'),
      f('hour', 'unit variant'),
      f('hours', 'plural'),
      f('day', 'unit variant'),
      f('days', 'plural'),
      f('millisecond', 'unit variant'),
      f('milliseconds', 'plural'),
    ],
    status: L,
    source: '2026-12-12 14:22, 23:53',
    note: 'short unit names decided one by one in phase 1',
  },
  {
    key: 'times',
    category: 'value-type',
    forms: [f('times', 'after a number, after a phrase: `click the "Add" Button 3 times`')],
    status: L,
    source: 'batch 28; batch 30',
    note: 'how many times a phrase is done; to revisit with `repeat` (open question)',
    review: 'F5',
  },
  {
    key: 'regex',
    category: 'value-type',
    forms: [f('regex', 'type word')],
    status: L,
    source: '2026-12-12 13:19',
    note: 'named `regex` (Dan, 2026-12-13 03:16); written between slashes',
  },
  {
    key: 'query',
    category: 'value-type',
    forms: [f('query', 'type word'), f('', 'unwritten in front of `Data`')],
    status: L,
    source: '2026-12-13 02:16, 02:18',
    note: 'to revisit after the next build',
  },
  {
    key: 'data',
    category: 'value-type',
    forms: [f('data', 'type word'), f('json', 'variant'), f('yaml', 'variant'), f('xml', 'variant')],
    status: L,
    source: '2026-12-13 02:03',
  },
  {
    key: 'element',
    category: 'value-type',
    forms: [f('element', 'type word: the reference must already hold a found element')],
    status: L,
    source: 'batch 37; 2026-12-11 10:49',
    review: 'F5',
  },
  { key: 'email', category: 'value-type', forms: [f('email', 'type word')], status: L, source: 'core' },
  { key: 'url', category: 'value-type', forms: [f('url', 'type word')], status: L, source: 'core' },
  {
    key: 'phone',
    category: 'value-type',
    forms: [f('phone', 'type word'), f('phones', 'plural')],
    status: L,
    source: 'core',
  },
  {
    key: 'zip-code',
    category: 'value-type',
    forms: [f('zip-code', 'type word')],
    status: L,
    source: 'core',
    note: 'the shipped list is open (audit decision 3)',
  },
  {
    key: 'address',
    category: 'value-type',
    forms: [f('address', 'type word'), f('loose-address', 'variant: what only looks like one')],
    status: L,
    source: 'core; 2026-12-12 02:56',
  },
  { key: 'uuid', category: 'value-type', forms: [f('uuid', 'type word')], status: L, source: 'core' },
  {
    key: 'lowercase',
    category: 'value-type',
    forms: [f('lowercase', 'type word: converts that one value to lower-case text')],
    status: L,
    source: '2026-12-12 13:03',
    review: 'F5',
  },
  {
    key: 'uppercase',
    category: 'value-type',
    forms: [f('uppercase', 'type word: converts that one value to upper-case text')],
    status: L,
    source: '2026-12-12 13:03',
    review: 'F5',
  },
  {
    key: 'count',
    category: 'value-type',
    forms: [f('count', 'part: how many a set holds')],
    status: L,
    source: '2026-12-12 03:15',
    note: '`the Rows count`; `the number of` and `count of` dropped',
  },
  {
    key: 'label',
    category: 'value-type',
    forms: [f('label', 'part')],
    status: L,
    source: '2026-12-13 01:09',
  },
  {
    key: 'value',
    category: 'value-type',
    forms: [
      f(
        'value',
        'part: the text in a box; `has a value` / `with a value` is `with` with this part (2026-12-13 03:19)',
      ),
    ],
    status: L,
    source: '2026-12-13 01:10',
  },
  { key: 'content', category: 'value-type', forms: [f('content', 'part')], status: L, source: 'night build' },
  {
    key: 'identifier',
    category: 'value-type',
    forms: [f('identifier', 'part')],
    status: L,
    source: 'night build',
  },
  {
    key: 'attribute',
    category: 'value-type',
    forms: [f('attribute', 'part, with the attribute’s name in quotes after it')],
    status: L,
    source: 'night build; 2026-12-13 01:09',
    note: 'the one part whose name follows it (`the attribute "href"`); every other value stands in front of its type',
  },
  {
    key: 'error',
    category: 'value-type',
    forms: [f('error', 'part: the error marker on a field and what it says')],
    status: L,
    source: '2026-12-05 22:16',
    note: '`has an error`, `has no error`; with `with` taking parts (2026-12-13 01:09) it is a part like `label`',
    review: 'J21',
  },
  {
    key: 'warning',
    category: 'value-type',
    forms: [f('warning', 'part: the warning marker and what it says')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'J21',
  },
  {
    key: 'info',
    category: 'value-type',
    forms: [f('info', 'part: the info marker and what it says')],
    status: L,
    source: '2026-12-05 22:16',
    review: 'J21',
  },
  {
    key: 'raw',
    category: 'value-type',
    forms: [f('raw', 'type word: the reference is kept unresolved')],
    status: L,
    source: 'batch 16; 2026-12-12 12:23, 02:39',
    review: 'F8',
  },
  {
    key: 'mask',
    category: 'value-type',
    forms: [f('mask', 'type word: the value is hidden in logs and reports')],
    status: L,
    source: 'batch 16; 2026-12-12 12:23, 02:39',
    review: 'F8',
  },
  {
    key: 'key',
    category: 'value-type',
    forms: [f('key', 'type word: the value is a name given with `as`')],
    status: L,
    source: 'batch 33; 2026-12-12 12:23, 02:39',
    review: 'F8',
  },
  {
    key: 'resolve',
    category: 'value-type',
    forms: [f('resolve', 'type word: the reverse of `raw`')],
    status: O,
    source: 'batch 16; 2026-12-11 02:56',
    note: 'in the sandbox as Claude’s call; batch 16 left the word to name',
  },
  {
    key: 'unmask',
    category: 'value-type',
    forms: [f('unmask', 'type word: the reverse of `mask`')],
    status: O,
    source: 'batch 16; 2026-12-11 02:56',
    note: 'in the sandbox as Claude’s call; batch 16 left the word to name',
  },
];

/** Words dropped by a decision: gone with no hint (2026-12-12 03:15). */
export const DROPPED: Dropped[] = [
  { text: 'all', instead: 'every', source: '2026-12-11 15:56; 2026-12-12 15:34' },
  { text: 'without', instead: 'not with', source: '2026-12-12 15:34' },
  { text: 'repeat for every', instead: 'for every', source: '2026-12-12 15:34' },
  { text: 'click on', instead: 'click', source: '2026-12-12 15:34' },
  { text: 'refresh the page', instead: 'reload the page', source: '2026-12-12 15:34' },
  { text: 'reload', instead: 'reload the page', source: '2026-12-12 15:34' },
  { text: 'double click', instead: 'double-click', source: '2026-12-12 15:34' },
  { text: 'right click', instead: 'right-click', source: '2026-12-12 15:34' },
  { text: 'is on', instead: 'is checked', source: '2026-12-12 15:34' },
  { text: 'is off', instead: 'is unchecked', source: '2026-12-12 15:34' },
  { text: 'is in error', instead: 'is invalid', source: '2026-12-12 15:34' },
  { text: 'is filled', instead: 'has a value', source: '2026-12-12 15:34' },
  { text: 'whose', instead: '', source: '2026-12-12 15:34' },
  { text: 'given', instead: '"x" is … :>', source: '2026-12-14 16:40' },
  { text: 'which', instead: 'that', source: '2026-12-12 night build' },
  { text: 'under', instead: 'below', source: '2026-12-12 02:17' },
  { text: 'within (as a place)', instead: 'in', source: '2026-12-12 02:16' },
  { text: 'inside', instead: 'in', source: '2026-12-12 02:16' },
  { text: 'shown', instead: 'visible', source: '2026-12-12 03:01' },
  { text: 'open (the state)', instead: 'visible', source: '2026-12-12 02:27' },
  { text: 'closed', instead: 'hidden', source: '2026-12-12 02:27' },
  { text: 'type', instead: 'enter', source: '2026-12-12 02:40' },
  { text: 'append', instead: 'enter (it adds to what is there)', source: '2026-12-13 00:46', review: 'J8' },
  { text: 'check', instead: 'click', source: '2026-12-12 02:18' },
  { text: 'uncheck', instead: 'click', source: '2026-12-12 02:18' },
  { text: 'matches', instead: 'equals or contains with a pattern', source: '2026-12-12 02:46' },
  { text: 'matching', instead: 'equaling or containing with a pattern', source: '2026-12-12 02:46' },
  { text: 'gone', instead: 'not present', source: '2026-12-12 03:18' },
  { text: 'to disappear', instead: 'not present', source: '2026-12-12 03:18' },
  { text: 'go to', instead: 'navigate to', source: '2026-12-12 03:15' },
  { text: 'visit', instead: 'navigate to', source: '2026-12-12 03:15' },
  { text: 'choose', instead: 'select', source: '2026-12-12 03:15' },
  { text: 'upload', instead: 'attach', source: '2026-12-12 03:15' },
  { text: 'hover', instead: 'hover over', source: '2026-12-12 03:15' },
  { text: 'move to', instead: 'hover over', source: '2026-12-12 03:15' },
  { text: 'otherwise', instead: 'else', source: '2026-12-12 03:15' },
  { text: 'softly', instead: 'verify', source: '2026-12-12 03:15' },
  { text: 'try to', instead: 'try', source: '2026-12-12 03:15' },
  { text: 'do not (in front of an action)', instead: '`no`, or a condition', source: '2026-12-12 01:45' },
  { text: 'readonly', instead: 'read-only', source: '2026-12-12 03:15' },
  { text: 'named', instead: 'a value in front of the type', source: '2026-12-12 03:15' },
  { text: 'called', instead: 'a value in front of the type', source: '2026-12-12 03:15' },
  { text: 'labeled', instead: 'with a label', source: '2026-12-12 03:15' },
  { text: 'labelled', instead: 'with a label', source: '2026-12-12 01:45' },
  { text: 'has text', instead: 'contains', source: '2026-12-12 03:15' },
  { text: 'has value', instead: 'with a value equaling', source: '2026-12-12 03:15' },
  { text: 'the number of', instead: 'count', source: '2026-12-12 03:15' },
  { text: 'count of', instead: 'count', source: '2026-12-12 03:15' },
  { text: 'name', instead: 'label (the part word `name` is dropped)', source: '2026-12-12 01:45' },
  { text: 'as written', instead: 'precisely / literally', source: '2026-12-12 13:00; 23:48' },
  { text: 'ignoring case', instead: 'loosely', source: '2026-12-12 13:00' },
  {
    text: 'equals … exactly',
    instead: 'precisely equals',
    source: '2026-12-12 02:14, 23:15; 2026-12-13 00:40',
    review: 'J9',
  },
  { text: 'has become', instead: 'two checks', source: '2026-12-12 21:21' },
  { text: 'has appeared', instead: 'two checks', source: '2026-12-12 21:21' },
  { text: 'there is', instead: 'no … is present', source: '2026-12-13 00:03' },
  { text: 'second (the ordinal)', instead: '2nd; `second` the unit stays', source: '2026-12-12 23:57' },
  { text: 'third', instead: '3rd (and every ordinal word to tenth)', source: '2026-12-12 23:57' },
  { text: 'overwrite', instead: 'set … to', source: '2026-12-13 00:53' },
  { text: 'where', instead: 'with (kept free for a later use)', source: '2026-12-13 01:09' },
  {
    text: 'where the query is',
    instead: 'a selector in the type’s definition',
    source: '2026-12-13 01:01',
  },
  { text: 'red', instead: "with 'red' color", source: '2026-12-13 01:14' },
  { text: 'green', instead: "with 'green' color", source: '2026-12-13 01:14' },
  { text: 'blue', instead: "with 'blue' color", source: '2026-12-13 01:14' },
  { text: 'while', instead: 'until … not', source: '2026-12-13 02:29' },
  { text: 'wait until', instead: 'until … then wait', source: '2026-12-13 02:26' },
  { text: 'wait up to', instead: 'until … or the step’s duration …', source: '2026-12-13 02:28' },
  { text: 'get … matching', instead: 'save the /…/ Match in … as', source: '2026-12-13 01:18' },
  { text: 'colour', instead: 'color', source: '2026-12-13 03:16' },
  { text: 'wait 1 second', instead: 'wait for 1 second', source: '2026-12-13 03:31' },
  { text: 'pattern', instead: 'regex (the value type’s name)', source: '2026-12-13 03:16' },
  { text: 'Main Area', instead: 'Default Context', source: '2026-12-12 21:19' },
  { text: 'as if nested', instead: 'passing the current context', source: '2026-12-12 02:37' },
  { text: 'passing the parent’s map', instead: 'passing the current context', source: '2026-12-12 02:37' },
  { text: 'run … with', instead: 'run … using the "…" profile', source: '2026-12-12 02:30' },
  { text: 'User (with no name)', instead: 'I', source: '2026-12-12 03:15, 15:34 (the rule)', review: 'J10' },
];

/** Asked and not settled; nothing here is a decision. A proposal is the review’s, for Dan. */
export const OPEN: { topic: string; source: string; proposal?: string }[] = [
  {
    topic: '`contains`: a comparison word beside `equals`, or a relation beside its similar word `with`',
    source: '2026-12-12 02:12, 20:12; review question 1',
  },
  {
    topic:
      '`at least 3 Rows` and `more than 3 Rows`: forms of the comparison words (17:13), while `exactly 3 Rows` is a how-many word and not a form of `equals` (23:15)',
    source: '2026-12-12 17:13, 23:15; review question 2',
  },
  {
    topic:
      '`some`, `any` and the unwritten default: one word with forms by position, or three (in a check `the Row`, `a Row` and `some Rows` all mean at least one)',
    source: '2026-12-12 23:27 (not settled); review question 3',
  },
  {
    topic: '`every` inside a relation',
    source: '2026-12-12 15:17 (parked)',
    proposal:
      '`where` (freed at 01:09) takes a whole claim with its own subject, read inside the thing: `the Row where every Cell is checked`',
  },
  {
    topic: '`times` and `repeat` (`click the Button 3 times`, `repeat 3 times:`)',
    source: 'word identities, candidate 6',
    proposal:
      '`N times` is one identity in two positions (after a phrase; in front with a comma or a colon); `repeat` goes, since `until` and a how-many word already loop',
  },
  {
    topic: '`the only` and `exactly` in a check: `the only 3 Rows are checked` once meant three Rows in all',
    source: '2026-12-11 16:14; 2026-12-12 23:15; review question 6',
  },
  {
    topic: '`present` and `exists` by the similar-words test: what a type would define apart',
    source: '2026-12-13 00:10; review question 7',
  },
  {
    topic: '`first` and `1st`: similar words (03:13), or two written forms of position one',
    source: '2026-12-12 03:13; review call J16',
  },
  {
    topic: '`select "Large" from the Dropdown` beside `set the Dropdown to "Large"`',
    source: '2026-12-13 00:53; review question 9',
  },
  { topic: '`or` between verbs', source: '2026-12-12 20:00' },
  {
    topic: 'a reference that fills in empty inside single quotes',
    source: '2026-12-13 01:52',
    proposal:
      'a single-quoted value that holds a reference is never read by its shape: its slot, or a type word after it, says what it is (parse before resolve, batch 37; 13:36)',
  },
  {
    topic: 'naming a step’s running time and pass count',
    source: '2026-12-13 02:30',
    proposal:
      'a thing and a part word, with no possessive: `the Step duration`, `the Step pass`; `Step` a shipped type found by its own query, like `Active Element`',
  },
  {
    topic:
      'the attribute’s name: after the part word (`the attribute "href"`) or in front like every identifier (`the "href" attribute`)',
    source: '2026-12-12 01:45; 2026-12-13 01:09',
  },
  {
    topic:
      'adverbs left over: `numerically` (keep or drop), the name of the default adverb, `about` beside `loosely`, `within N` standing after the value',
    source: '2026-12-12 12:56, 13:08; batch 36',
  },
  { topic: 'the level words of `log`, as adverbs', source: '2026-12-12 13:45 to 14:22' },
  {
    topic:
      'may a verb use a grammar word as its own slot word (`accept the next Dialog with "Ava"`, `track it as a "case"`, `press … for Mac`)',
    source: '2026-12-13 00:53; review question 19',
  },
  {
    topic: 'is `return` the only verb a project may not redefine (`end the test here`, `fail the test with`)',
    source: '2026-12-12 13:45 to 14:22; review question 20',
  },
  {
    topic: 'which of `visible` and `displayed` `invisible` is the opposite of, where a type tells them apart',
    source: '2026-12-12 03:01, 14:27',
  },
  {
    topic: 'a named actor is written `User Alice` (name after, no quotes), not `the "Alice" User`',
    source: '2026-12-02; 2026-12-11 09:59',
  },
  {
    topic:
      '`falsy`: batch 33 counts an unset value as falsy, so `is falsy` is `is not truthy`; the opposites rule wants a named opposite to need the thing there',
    source: 'batch 32; batch 33; 2026-12-12 14:27; review question 21',
  },
  {
    topic: 'the possessive (`the Link’s "href" attribute`, `the step’s duration`)',
    source: '2026-12-12 01:26 (parked)',
  },
  {
    topic: 'the time window after `in` (`was visible in the last 5 seconds`): `last` before a value',
    source: '2026-12-04; 2026-12-12 21:21',
  },
  { topic: '`in any Table, click Row #2`: skip the Tables with no second Row?', source: '2026-12-11 09:10' },
  {
    topic: 'a query in front of `Data`: always say `query`? (after the next build)',
    source: '2026-12-13 02:20',
  },
  { topic: 'the ZIP code list', source: 'audit decision 3' },
];

/**
 * Forms the code still reads that have no entry above (review call J19): older step forms from before
 * the grammar talks, and words kept only by the older reader. Not a decision on any of them: phase 1
 * of the core redesign sorts each into a category or lets it go. `fits` is where the rules already
 * locked would put it, or the rule it breaks.
 */
export const UNCOVERED: Uncovered[] = [
  { text: 'wait', what: 'the bare `wait 2 seconds`', fits: 'dropped 03:31: `wait for 2 seconds`' },
  {
    text: 'open the',
    what: '`open the "Notepad" App`, `open a new Browser as "Admin"`',
    fits: 'the outcome verb `open`, with the App and Browser types defining how; `new` has no entry',
  },
  {
    text: 'check the clip',
    what: '`check the clip "Checkout" at least 80% alike`',
    fits: '`check` is dropped as a verb (02:18): a claim after `ensure`; `alike` and a percentage have no entry',
  },
  {
    text: 'check the frozen page',
    what: '`check the frozen page "Receipt" at least 70% alike`',
    fits: 'as `check the clip`',
  },
  {
    text: "set the browser's",
    what: '`set the browser’s "Screen size" to "375x812"`',
    fits: '`set … to` on a part of the Browser; the possessive is parked',
  },
  {
    text: "save the browser's",
    what: 'saves a cookie or storage',
    fits: '`save … as` on a part of the Browser',
  },
  {
    text: "clear the browser's",
    what: 'clears cookies or storage',
    fits: '`clear` on a part of the Browser',
  },
  { text: 'normal', what: 'the code’s name for the default comparison', fits: 'the default adverb (open)' },
  {
    text: 'middle-click',
    what: 'with `shift-click`, `control-click` and `click … holding "Shift"`',
    fits: 'action verbs; a held key has two spellings (a prefix, and `holding` after the target)',
  },
  {
    text: 'N times',
    what: '`press "Tab" 3 times`, `click the "Add" Button 3 times`, `repeat 3 times:`',
    fits: 'the open question on `times` and `repeat`',
  },
  {
    text: 'repeat',
    what: '`repeat 3 times, …`, `repeat until … or 5 times, …`',
    fits: 'no category: a loop comes from a how-many word (03:35) or from `until` (02:26)',
  },
  {
    text: 'for Mac',
    what: '`press "Meta+A" for Mac, "Control+A" for Windows and Linux`',
    fits: 'a third job for `for` (a relation since 03:35), and a comma inside one phrase; a platform is a condition or a profile',
  },
  {
    text: 'on the desktop',
    what: 'an opener, with `switch to the desktop`',
    fits: '`on` is no relation; the top of the desktop is the Root Context there (21:19, for phase 0)',
  },
  {
    text: 'on (a slot word)',
    what: '`press "Enter" on the "Search" Textbox`, `release the mouse on …`',
    fits: 'the verb’s own slot word; `release the mouse on` also reads `over`, two words in one position',
  },
  {
    text: 'by',
    what: '`scroll down by 600`, `move the mouse by 40, 0`, `drag … by 40, 0`',
    fits: 'the verb’s own slot word; the pair of numbers holds a comma',
  },
  {
    text: 'to / onto',
    what: '`drag … to …` also reads `onto`; `move the mouse to …` also reads `over`',
    fits: 'two words in one position: one goes (16:22)',
  },
  {
    text: 'when',
    what: '`when the page calls "/api", answer with …`, `when the test ends, run …`',
    fits: 'an opener no rule covers: neither a relation nor a condition on a claim',
  },
  {
    text: 'network steps',
    what: '`block requests to`, `stop answering`, `go offline`, `go online`, `wait for the request to`',
    fits: 'flow verbs; `wait for the request to "…"` is `wait for` and a thing',
  },
  {
    text: 'clock steps',
    what: '`set the clock to`, `pause the clock at`, `move the clock forward`, `let the clock run`, `resume the clock`',
    fits: '`set … to` on a Clock; the last two are two spellings of one step',
  },
  {
    text: 'passkey steps',
    what: '`add a passkey device to the browser`, `save the passkeys as`, `use the passkeys`',
    fits: 'flow verbs; `save … as` on a thing',
  },
  { text: 'wait for the download', what: 'waits for a file', fits: '`wait for` and a type `Download`' },
  {
    text: 'end the test here',
    what: '`end the test here because "…"`, `fail the test with "…"` (batch 31: `fail test`, `fail flow`)',
    fits: 'flow verbs that end the run, fixed like `return`; `with` there is a slot word that is also a relation',
  },
  {
    text: 'forget',
    what: '`forget "token", "orderId"`',
    fits: 'a data verb; its list holds a comma, where a list takes `and` (19:01)',
  },
  {
    text: 'track',
    what: '`track "{{id}}" as an "order" that was created`, `track it as a "case"`',
    fits: 'a data verb; `as` has a second job here (it only names, 02:38)',
  },
  {
    text: 'attach a new file',
    what: '`attach a new file "notes.txt" with "{{notes}}" to …`',
    fits: '`with` as a slot word, the clash `set … to` was given `to` for (00:53)',
  },
  {
    text: 'select a list',
    what: '`select "Red", "Blue" from the "Colors" Listbox`',
    fits: 'a list with a comma; a list takes `and` (19:01)',
  },
  {
    text: 'older wait forms',
    what: '`wait until …`, `wait up to …`, `wait for loading to finish`, `wait for X or 20 seconds`',
    fits: 'dropped (02:26, 02:28) or said by `wait for the Loading` and `until … or …`',
  },
  {
    text: 'has finished',
    what: '`wait until the "Upload" step has finished`, `… has passed`',
    fits: 'a third tense on a step’s state; the tenses are `is` and `was` (21:21)',
  },
  { text: ' _ ', what: 'the older separator between phrases', fits: 'the comma' },
  { text: ', then', what: '`then` and `and then` between phrases', fits: 'reads as a comma (batch 31)' },
  {
    text: 'horizontally first',
    what: '`hover over … horizontally first`, `drag … vertically first`',
    fits: 'an adverb stands right before its verb (12:56): `diagonally drag`',
  },
  {
    text: 'new / previous / next / other',
    what: '`switch to the previous Tab`, `the new Tab`, `the next Dialog`',
    fits: 'words in front of a type with no entry: positions by job (`last` is one), or states',
  },
  {
    text: "Alice's Browser",
    what: '`switch to Alice’s Browser`, `in User Mary Ann’s Browser`',
    fits: 'the possessive (parked)',
  },
  {
    text: 'accept the next Dialog',
    what: '`accept the next Dialog with "Ava"`: arms an answer before the dialog is there',
    fits: '`with` as a slot word; `the next` has no entry',
  },
  {
    text: 'has an error',
    what: '`has an error "is required"`, `has info "8 letters"`',
    fits: 'the part is an entry now; the value stands in front of the part (`has an "is required" error`, 01:17)',
  },
  {
    text: 'has the … attribute',
    what: '`has the value attribute "Ada"`, `has no data-busy attribute`',
    fits: 'a third way to write an attribute’s name (bare, in front of the word)',
  },
  {
    text: 'the title / the URL',
    what: '`ensure the title is "Shop"`, `verify the URL contains "/cart"`',
    fits: 'lowercase things with no entry: parts of the page, so value types (`title`; `url` is one)',
  },
  {
    text: 'says',
    what: '`ensure the Dialog says "Saved"`',
    fits: 'a comparison word with no decision: a second word for `contains` or `is` on a Dialog',
  },
  {
    text: 'run … in the background',
    what: 'with `run … without my settings` and `run test` / `run flow`',
    fits: '`run`’s own slot phrases; `without` was dropped (15:34) and needs another word',
  },
  {
    text: 'save … to the test',
    what: '`save … as "id" to the test`, `as one entry`, `as a constant`, `keeping numbers only`',
    fits: '`to the test` is a slot phrase; `as one entry` and `as a constant` give `as` a second job (02:38)',
  },
  {
    text: 'save as',
    what: '`save as "total"` with nothing named',
    fits: '`save it as "total"`: the empty slot defaults to `it`',
  },
  {
    text: 'older get forms',
    what: '`get "x" matching … from`, `get the "email" property from`, `get the query "…" from`, `get … as "rows"`',
    fits: 'replaced (01:18, 02:08, 02:16)',
  },
  { text: 'audit the page', what: 'a Workbench-only step', fits: 'a flow verb' },
  { text: 'log in', what: 'the bare form of `log in to`', fits: 'an empty slot with a default, or gone' },
  {
    text: 'under the hood,',
    what: 'in front of a phrase: it may use what a person cannot see (night call 38)',
    fits: 'says how the step is done: an adverb, or a setting on the phrase',
  },
  {
    text: 'group',
    what: '`every Row in the 2nd group`, `parent group`, `the item of …`, `the parent Section`',
    fits: 'locked 2026-12-05 23:45; lowercase words in front of or in place of a type, with no category',
  },
  {
    text: 'quote styles',
    what: 'curly quotes, backticks and `~x~`',
    fits: 'replaced by batch 17 and by the three literal delimiters (13:22)',
  },
  {
    text: 'ensure that',
    what: '`that` read past after `ensure`',
    fits: '`that` marks a filter (03:28); gone here',
  },
  {
    text: 'over / next to',
    what: 'context starters in the older splitter',
    fits: '`next to` was dropped in batch 31; `over` has no decision',
  },
  {
    text: 'short unit names',
    what: '`ms`, `s`, `sec`, `secs`, `m`, `min`, `mins`, `h`, `hr`, `hrs`, `d`',
    fits: 'aliases, decided one by one in phase 1 (23:53)',
  },
];
