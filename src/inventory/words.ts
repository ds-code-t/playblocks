// The word inventory (asked by Dan, voice, 2026-12-13 02:33 to 02:34): every reserved word of the
// grammar that has a meaning, each in exactly one category, with its written forms by position, its
// similar words and its opposite, and where it was decided. It records the decisions (docs/design.md,
// docs/research/grammar-changes-log.md); it does not drive the reader. The check (check.ts) flags what
// breaks the pattern, so that adding a word is adding a line to a category that already exists.
//
// Kept by hand from the record; a change to the grammar changes this file in the same commit.
// Status: locked (Dan approved), held (Dan agreed, not locked), open (asked, not settled).

export type Status = 'locked' | 'held' | 'open';

export interface Category {
  key: string;
  /** What a word of this category does, in one line. */
  job: string;
  /** Why it is a category of its own (Dan: named categories carry reasons, 2026-12-12 12:56). */
  reason: string;
  /** Where its words stand in a sentence. */
  position: string;
  /** A category that is one word by nature says why, so the check reports it as explained. */
  single?: string;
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
}

export interface Dropped {
  text: string;
  /** What is written instead; empty when nothing is. */
  instead: string;
  source: string;
}

export const CATEGORIES: Category[] = [
  {
    key: 'action-verb',
    job: 'does something by naming the input itself',
    reason:
      'the standard preparation (scrolling into view, focusing) is the same for every type (2026-12-13 00:46)',
    position: 'starts an action',
  },
  {
    key: 'outcome-verb',
    job: 'brings a thing to an end state; each type defines how',
    reason:
      'the same result is reached differently on different platforms and types (2026-12-12 02:18, 12:56; 2026-12-13 00:46)',
    position: 'starts an action',
  },
  {
    key: 'data-verb',
    job: 'reads or keeps a value',
    reason: 'acts on values and saved names, not on the page',
    position: 'starts an action',
  },
  {
    key: 'flow-verb',
    job: 'runs, calls or reports something outside the page',
    reason: 'acts on flows, services and the run log',
    position: 'starts an action',
  },
  {
    key: 'failure-mode',
    job: 'says what happens to a step when it fails',
    reason:
      'one slot in front of a step and inside a condition (2026-12-11 09:44; 2026-12-12 13:45 to 14:22)',
    position: 'in front of a step; its own form inside `if`',
  },
  {
    key: 'condition',
    job: 'opens a condition; `then` ends it',
    reason:
      'flow words, kind settled 2026-12-12 13:45 to 14:22; `until` an inverse `if` that loops (2026-12-13 02:26)',
    position: 'opens a step or a sentence',
  },
  {
    key: 'how-many',
    job: 'says how many of a set, for the whole description',
    reason: 'one slot in front of the type, one word per noun (2026-12-13 00:07)',
    position: 'in front of the type',
  },
  {
    key: 'position',
    job: 'picks one by its place in a set',
    reason: 'order is not a count (`the 2nd Row` picks; `#2` picks then filters)',
    position: 'in front of the type, or `#N` after it',
  },
  {
    key: 'comparison',
    job: 'compares a value with another',
    reason: 'every comparison word is both a filter and a claim (2026-12-12 11:41 to 12:30)',
    position: 'after a value or a part; filter form after a type',
  },
  {
    key: 'relation',
    job: 'relates a thing to another thing',
    reason: 'a filter form after a type, a claim form after `is`, an opener in front (2026-12-12 20:12)',
    position: 'after a type, after `is`, or in front as an opener',
  },
  {
    key: 'state',
    job: 'says what a thing is like now',
    reason: 'a filter in front of a type, a claim after `is`; which apply is the type’s',
    position: 'in front of the type, or after `is`',
  },
  {
    key: 'adverb',
    job: 'says how something is done or compared',
    reason:
      'stands right before the word it changes; each word lists the adverbs it takes (2026-12-12 12:56)',
    position: 'right before a verb or a comparison word',
  },
  {
    key: 'reference',
    job: 'points back to a thing, or names the starting set',
    reason: 'one `it` rule (2026-12-12 13:45 to 14:22); the starting set has a name (20:15)',
    position: 'where a thing stands',
  },
  {
    key: 'joiner',
    job: 'joins a list of pieces of one kind',
    reason: 'a list is a core rule for every kind (2026-12-12 20:00)',
    position: 'between the items of a list',
  },
  {
    key: 'negation',
    job: 'plain logical not',
    reason: 'opposites are one rule; `not` is the plain negation (2026-12-12 14:27)',
    position: 'before a claim word or a state',
    single: 'logic has one negation',
  },
  {
    key: 'naming',
    job: 'gives a value or a thing a name',
    reason: '`as` only names (2026-12-12 02:38)',
    position: 'after what it names',
    single: 'one naming word; a second job for `as` was dropped (02:38)',
  },
  {
    key: 'mark',
    job: 'punctuation of the grammar: how far an opener reaches, where a sentence ends',
    reason: 'structure, fixed and not overridable (2026-12-12 12:30, 20:57)',
    position: 'between phrases and sentences',
  },
  {
    key: 'delimiter',
    job: 'bookends a value or a group',
    reason: 'delimiters are one kind; each declares what it holds (2026-12-12 13:16, 13:22)',
    position: 'around a value; on word boundaries (12:21)',
  },
  {
    key: 'member',
    job: 'reads a member or a position of a value or a set',
    reason: 'the dot reads a stored member raw (2026-12-12 13:45 to 14:22); `#` a position',
    position: 'right after a value or a type',
  },
  {
    key: 'context',
    job: 'a context every step can name to get out of the current one',
    reason: 'structure: on these two the override setting is fixed (2026-12-12 21:21)',
    position: 'where a thing or an opener stands',
  },
  {
    key: 'element-type',
    job: 'a shipped element type the grammar itself relies on',
    reason:
      'found only in a context, with a place there (2026-12-13 01:40); the rest of the catalog is ordinary',
    position: 'where a thing stands, capitalised',
  },
  {
    key: 'value-type',
    job: 'a shipped kind of value, also usable as a part',
    reason:
      'can be written as a literal and converted (2026-12-13 01:40); a lowercase name is a value type (01:09)',
    position: 'after a value (type word), in front of a type (filter), or as a part after `with`',
  },
  {
    key: 'value-word',
    job: 'says what a value is, after it',
    reason: 'what a value is goes in a word after it (2026-12-12 12:23)',
    position: 'right after a value',
  },
];

const L = 'locked' as const;
const O = 'open' as const;

const f = (text: string, where: string): Form => ({ text, where });

export const ENTRIES: Entry[] = [
  // ---- action verbs (name the input)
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
    note: 'types the keys, adding to what is there (changes today’s replacing)',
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
  { key: 'attach', category: 'action-verb', forms: [f('attach', 'action')], status: L, source: 'core' },
  { key: 'select', category: 'action-verb', forms: [f('select', 'action')], status: L, source: 'core' },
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
  { key: 'switch to', category: 'action-verb', forms: [f('switch to', 'action')], status: L, source: 'core' },
  {
    key: 'accept',
    category: 'action-verb',
    forms: [f('accept', 'action on a browser dialog')],
    status: L,
    source: 'core',
    note: 'shares the code key `dialog` with `dismiss` today (to split)',
  },
  {
    key: 'dismiss',
    category: 'action-verb',
    forms: [f('dismiss', 'action on a browser dialog')],
    status: L,
    source: 'core',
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
  {
    key: 'wait',
    category: 'action-verb',
    forms: [f('wait for', 'action: the meaning the thing’s type defines')],
    status: L,
    source: '2026-12-13 02:24',
    note: 'an element until displayed, Loading until gone, a duration that long; a time is written `wait for 1 second`; the bare `wait 1 second` is dropped (03:31)',
  },
  {
    key: 'take a screenshot',
    category: 'action-verb',
    forms: [f('take a screenshot', 'action'), f('take a screenshot of', 'action with a target')],
    status: L,
    source: 'core',
  },

  // ---- outcome verbs (name the end state)
  {
    key: 'open',
    category: 'outcome-verb',
    forms: [f('open', 'action')],
    status: L,
    source: '2026-12-12 02:18',
  },
  {
    key: 'close',
    category: 'outcome-verb',
    forms: [f('close', 'action')],
    status: L,
    source: '2026-12-12 02:18',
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
    forms: [f('get', 'action, then `from`')],
    status: L,
    source: '2026-12-13 02:08',
    note: 'fetches without saving; gives `it`',
  },
  {
    key: 'insert into',
    category: 'data-verb',
    forms: [f('insert', 'action, value first, then `into`')],
    status: L,
    source: 'saving, 2026-12-02',
  },

  // ---- flow verbs
  {
    key: 'run',
    category: 'flow-verb',
    forms: [f('run', 'action')],
    status: L,
    source: '2026-12-12 13:45 to 14:22',
  },
  { key: 'call', category: 'flow-verb', forms: [f('call', 'action')], status: L, source: 'core' },
  { key: 'log', category: 'flow-verb', forms: [f('log', 'action')], status: L, source: 'core' },
  { key: 'log in to', category: 'flow-verb', forms: [f('log in to', 'action')], status: L, source: 'core' },
  {
    key: 'return',
    category: 'flow-verb',
    forms: [f('return', 'ends a flow with a value')],
    status: L,
    source: '2026-12-12 13:45 to 14:22',
    note: 'the record calls it structure; filed here until the registry decides',
  },

  // ---- failure modes
  {
    key: 'ensure',
    category: 'failure-mode',
    forms: [f('ensure', 'in front of a claim'), f('', 'in front of an action'), f('', 'inside `if`')],
    status: L,
    source: '2026-12-12 20:58 to 20:59',
    note: 'a failed action stops the test; a claim stands as a test only with `ensure` or `verify` written',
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
    forms: [f('else', 'opens the other branch')],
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
  {
    key: 'then',
    category: 'condition',
    forms: [f('then', 'ends a condition')],
    status: L,
    source: '2026-12-11 15:26; 2026-12-13 02:30',
  },

  // ---- opener
  {
    key: 'for',
    category: 'relation',
    similar: 'in',
    forms: [f('for', 'filter and opener: the thing is the context and `it`')],
    status: L,
    source: '2026-12-12 13:45 to 14:22; 2026-12-13 03:35',
    note: 'no loop without a how-many word; a type may define it apart from `in`',
  },

  // ---- how-many words
  {
    key: 'default how-many',
    category: 'how-many',
    forms: [
      f('the', 'a singular subject, as written'),
      f('a', 'inside a relation, as written'),
      f('', 'unwritten'),
    ],
    status: L,
    source: '2026-12-12 23:27',
    note: 'no meaning of its own: the first found in an action, at least one in a claim; a plural with no word is `every`',
  },
  {
    key: 'every',
    category: 'how-many',
    forms: [f('every', 'before a type'), f('all of', 'before a list, a group or a reference')],
    status: L,
    source: '2026-12-12 16:22; 23:38',
    note: 'fails on none',
  },
  {
    key: 'any',
    category: 'how-many',
    forms: [f('any', 'before a type, in an action or a loop'), f('any of', 'before a list')],
    status: L,
    source: '2026-12-11 15:56',
    note: 'each one there; nothing on none',
  },
  {
    key: 'some',
    category: 'how-many',
    forms: [f('some', 'before a type, where something is tested'), f('some of', 'before a list')],
    status: L,
    source: '2026-12-11 15:56',
  },
  {
    key: 'no',
    category: 'how-many',
    forms: [f('no', 'before a type'), f('none of', 'before a list')],
    status: L,
    source: '2026-12-12 16:22; 2026-12-13 00:07',
    note: 'the count zero',
  },
  {
    key: 'exactly',
    category: 'how-many',
    forms: [f('exactly', 'with a number, in a check or a filter'), f('the only', 'in an action')],
    status: L,
    source: '2026-12-12 23:15',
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
    key: 'first',
    category: 'position',
    forms: [f('first', 'before a type'), f('1st', 'before a type')],
    status: L,
    source: '2026-12-12 03:13',
  },
  {
    key: 'last',
    category: 'position',
    forms: [f('last', 'before a type')],
    status: L,
    source: '2026-12-12 03:13',
  },
  {
    key: 'Nth',
    category: 'position',
    forms: [f('2nd', 'before a type (any number)')],
    status: L,
    source: '2026-12-12 23:57',
  },
  {
    key: 'from last',
    category: 'position',
    forms: [f('from last', 'after a position')],
    status: L,
    source: 'core',
  },
  {
    key: 'every Nth',
    category: 'position',
    forms: [f('every 2nd', 'before a type')],
    status: L,
    source: '2026-12-11 15:56',
  },

  // ---- comparisons
  {
    key: 'equals',
    category: 'comparison',
    forms: [f('equals', 'claim'), f('equal', 'claim, plural subject'), f('equaling', 'filter')],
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
    forms: [f('contains', 'claim'), f('contain', 'claim, plural subject'), f('containing', 'filter')],
    status: L,
    source: 'core',
    note: 'takes a value or a thing',
  },
  {
    key: 'starts with',
    category: 'comparison',
    forms: [
      f('starts with', 'claim'),
      f('start with', 'claim, plural subject'),
      f('starting with', 'filter'),
    ],
    status: L,
    source: 'core',
  },
  {
    key: 'ends with',
    category: 'comparison',
    forms: [f('ends with', 'claim'), f('end with', 'claim, plural subject'), f('ending with', 'filter')],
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
  {
    key: 'overlaps',
    category: 'comparison',
    forms: [f('overlaps', 'claim'), f('overlap', 'claim, plural subject'), f('overlapping', 'filter')],
    status: L,
    source: 'core',
  },

  // ---- relations
  {
    key: 'with',
    category: 'relation',
    forms: [f('with', 'filter'), f('has', 'claim'), f('have', 'claim, plural subject')],
    status: L,
    source: '2026-12-11; 2026-12-13 01:09',
    note: 'also takes parts (01:09, with Dan’s doubt noted); `has` is its claim form, one word in two positions (2026-12-13 03:19)',
  },
  {
    key: 'in',
    category: 'relation',
    forms: [f('in', 'filter and opener'), f('is in', 'claim')],
    similar: 'in',
    status: L,
    source: 'core; 2026-12-12 20:57',
  },
  {
    key: 'from',
    category: 'relation',
    forms: [f('from', 'filter and opener')],
    similar: 'in',
    status: L,
    source: '2026-12-12 20:57',
  },
  {
    key: 'not in',
    category: 'relation',
    forms: [f('not in', 'opener')],
    status: L,
    source: 'core',
    note: 'is `in` with plain `not`; listed because the code keeps it as a word',
  },
  {
    key: 'of',
    category: 'relation',
    forms: [f('of', 'filter'), f('is of', 'claim')],
    status: L,
    source: 'core',
  },
  {
    key: 'near',
    category: 'relation',
    forms: [f('near', 'filter and opener'), f('is near', 'claim')],
    status: L,
    source: 'core',
  },
  {
    key: 'before',
    category: 'relation',
    forms: [f('before', 'filter and opener'), f('is before', 'claim')],
    status: L,
    source: 'core',
  },
  {
    key: 'after',
    category: 'relation',
    forms: [f('after', 'filter and opener'), f('is after', 'claim')],
    status: L,
    source: 'core',
  },
  {
    key: 'between',
    category: 'relation',
    forms: [f('between', 'filter'), f('is between', 'claim')],
    status: L,
    source: 'core',
  },
  {
    key: 'above',
    category: 'relation',
    forms: [f('above', 'filter and opener'), f('is above', 'claim')],
    status: L,
    source: 'core',
  },
  {
    key: 'below',
    category: 'relation',
    forms: [f('below', 'filter and opener'), f('is below', 'claim')],
    status: L,
    source: '2026-12-12 02:17',
  },
  {
    key: 'left of',
    category: 'relation',
    forms: [f('left of', 'filter and opener'), f('is left of', 'claim')],
    status: L,
    source: 'core',
  },
  {
    key: 'right of',
    category: 'relation',
    forms: [f('right of', 'filter and opener'), f('is right of', 'claim')],
    status: L,
    source: 'core',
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
    status: L,
    source: '2026-12-12 03:01',
    note: 'there, not showing',
  },
  {
    key: 'hidden',
    category: 'state',
    forms: [f('hidden', 'filter, claim after `is`')],
    status: L,
    source: '2026-12-12 03:01',
    note: 'there, kept from view by the page',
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
    forms: [f('exists', 'claim'), f('existing', 'filter')],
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
    status: L,
    source: 'core',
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
    status: L,
    source: 'core',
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

  // ---- adverbs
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
    note: 'named as an example in the 13:08 hold; never held as a word',
  },
  {
    key: 'immediately',
    category: 'adverb',
    forms: [f('immediately', 'before a place relation')],
    status: L,
    source: 'batch 2026-12-10',
    note: 'a modifier on above, below, before, after, left of, right of',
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

  // ---- that
  {
    key: 'that',
    category: 'naming',
    forms: [f('that', 'before a claim inside a description: makes it a filter')],
    status: L,
    source: '2026-12-13 03:28',
    note: 'filed with `as` until the registry decides; it marks a filter, `as` names',
  },
  // ---- negation and naming
  {
    key: 'not',
    category: 'negation',
    forms: [f('not', 'before a claim word or a state')],
    status: L,
    source: '2026-12-12 14:27',
  },
  {
    key: 'as',
    category: 'naming',
    forms: [f('as', 'after what it names')],
    status: L,
    source: '2026-12-12 02:38',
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

  // ---- members
  {
    key: 'dot',
    category: 'member',
    forms: [f('.name', 'a stored member, read raw'), f('.1g', 'a numbered group of a Match')],
    status: L,
    source: '2026-12-12 13:45 to 14:22; 2026-12-13 01:52',
  },
  {
    key: 'hash',
    category: 'member',
    forms: [f('#N', 'after a type: picks the Nth, then filters')],
    status: L,
    source: 'batch 2026-12-10',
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
    note: 'renames `Main Area`; a project sets what it points at',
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
  { key: 'address', category: 'value-type', forms: [f('address', 'type word')], status: L, source: 'core' },
  { key: 'uuid', category: 'value-type', forms: [f('uuid', 'type word')], status: L, source: 'core' },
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
    forms: [f('attribute', 'part, with the attribute’s name')],
    status: L,
    source: 'night build',
  },

  // ---- value words
  {
    key: 'raw',
    category: 'value-word',
    forms: [f('raw', 'after a value')],
    status: L,
    source: '2026-12-12 12:23',
  },
  {
    key: 'mask',
    category: 'value-word',
    forms: [f('mask', 'after a value')],
    status: L,
    source: '2026-12-12 12:23',
  },
  {
    key: 'key',
    category: 'value-word',
    forms: [f('key', 'after a value')],
    status: L,
    source: '2026-12-12 12:23',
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
  { text: 'which', instead: 'that', source: '2026-12-12 night build' },
  { text: 'under', instead: 'below', source: '2026-12-12 02:17' },
  { text: 'within', instead: 'in (as a place)', source: '2026-12-12 02:16' },
  { text: 'inside', instead: 'in', source: '2026-12-12 02:16' },
  { text: 'shown', instead: 'visible', source: '2026-12-12 03:01' },
  { text: 'type', instead: 'enter', source: '2026-12-12 02:40' },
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
  { text: 'move to', instead: 'hover over', source: '2026-12-12 03:15' },
  { text: 'otherwise', instead: 'else', source: '2026-12-12 03:15' },
  { text: 'softly', instead: 'verify', source: '2026-12-12 03:15' },
  { text: 'try to', instead: 'try', source: '2026-12-12 03:15' },
  { text: 'readonly', instead: 'read-only', source: '2026-12-12 03:15' },
  { text: 'named', instead: 'a value in front of the type', source: '2026-12-12 03:15' },
  { text: 'called', instead: 'a value in front of the type', source: '2026-12-12 03:15' },
  { text: 'labeled', instead: 'with a label', source: '2026-12-12 03:15' },
  { text: 'has text', instead: 'contains', source: '2026-12-12 03:15' },
  { text: 'has value', instead: 'with a value equaling', source: '2026-12-12 03:15' },
  { text: 'the number of', instead: 'count', source: '2026-12-12 03:15' },
  { text: 'count of', instead: 'count', source: '2026-12-12 03:15' },
  { text: 'name', instead: 'label (the part word `name` is dropped)', source: '2026-12-12 01:45' },
  { text: 'as written', instead: 'precisely / literally', source: '2026-12-12 13:00; 23:48' },
  { text: 'has become', instead: 'two checks', source: '2026-12-12 21:21' },
  { text: 'has appeared', instead: 'two checks', source: '2026-12-12 21:21' },
  { text: 'there is', instead: 'no … is present', source: '2026-12-13 00:03' },
  { text: 'second (the ordinal)', instead: '2nd; `second` the unit stays', source: '2026-12-12 23:57' },
  { text: 'third', instead: '3rd (and every ordinal word to tenth)', source: '2026-12-12 23:57' },
  { text: 'overwrite', instead: 'set … to', source: '2026-12-13 00:53' },
  { text: 'where', instead: 'with (kept free for a later use)', source: '2026-12-13 01:09' },
  { text: 'red', instead: "with 'red' color", source: '2026-12-13 01:14' },
  { text: 'green', instead: "with 'green' color", source: '2026-12-13 01:14' },
  { text: 'blue', instead: "with 'blue' color", source: '2026-12-13 01:14' },
  { text: 'while', instead: 'until … not', source: '2026-12-13 02:29' },
  { text: 'wait until', instead: 'until … then wait', source: '2026-12-13 02:26' },
  { text: 'wait up to', instead: 'until … or the step’s duration …', source: '2026-12-13 02:28' },
  { text: 'get … matching', instead: 'save the /…/ Match in … as', source: '2026-12-13 01:18' },
  { text: 'ignoring case', instead: 'loosely', source: '2026-12-12 13:00' },
  { text: 'colour', instead: 'color', source: '2026-12-13 03:16' },
  { text: 'wait 1 second', instead: 'wait for 1 second', source: '2026-12-13 03:31' },
  { text: 'pattern', instead: 'regex (the value type’s name)', source: '2026-12-13 03:16' },
];

/** Asked and not settled; nothing here is a decision. */
export const OPEN: { topic: string; source: string }[] = [
  {
    topic: '`times` and `repeat` (`click the Button 3 times`, `repeat 3 times:`)',
    source: 'word identities, candidate 6',
  },
  { topic: 'the comma and the colon after `for`, `if` and `as`', source: '2026-12-12 20:57' },
  { topic: '`every` inside a relation', source: '2026-12-12 15:17 (parked)' },
  { topic: '`or` between verbs', source: '2026-12-12 20:00' },
  { topic: 'a reference that fills in empty inside single quotes', source: '2026-12-13 01:52' },
  { topic: 'naming a step’s running time and pass count', source: '2026-12-13 02:30' },
  { topic: 'the ZIP code list', source: 'audit decision 3' },
  {
    topic:
      'a time on its own after `wait`: `wait 1 second` (the 02:26 example) beside `wait for 2 seconds` (02:24)',
    source: '2026-12-13 02:24, 02:26',
  },
];
