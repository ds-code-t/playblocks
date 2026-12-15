// How the word inventory (src/inventory: the record of every decided word, by category) is carried
// in the backbone. Data only: the backbone reads nothing of the running project, so the test
// inventory.test.ts reads the inventory and checks every line here against both.
//
// An inventory form is carried in one of four ways:
//   - it is a form of a backbone word, whose kind is one its category maps to (found by itself);
//   - it is written in the templates as a fixed word, a mark or a lexeme: CARRIED gives a line
//     that reads and holds it;
//   - the backbone writes it another way: REWORDED gives the old line (refused) and the new one;
//   - the backbone leaves it out: LEFT_OUT says why, with a line that stays refused.

/** Each category of the inventory, and the kinds of backbone word that carry its words. */
export const CATEGORY_KINDS: Record<string, string[]> = {
  'action-verb': ['verb'],
  'outcome-verb': ['verb'],
  'data-verb': ['verb'],
  'flow-verb': ['verb', 'runoption'],
  state: ['state', 'claimverb'],
  'value-type': ['valuetype', 'unit'],
  'element-type': ['type'],
  context: ['type'],
  'failure-mode': ['mode'],
  actor: ['actor'],
  condition: ['condition'],
  'how-many': ['article', 'quantifier', 'order'],
  position: ['position'],
  comparison: ['claimverb', 'be', 'order'],
  relation: ['claimverb', 'relation'],
  adverb: ['adverb'],
  reference: ['reference'],
};

/** Categories whose words are not words with a kind in the backbone, and where they are instead. */
export const CATEGORY_HOW: Record<string, string> = {
  joiner:
    'The joiners of the definitions (`and`, `or`), each read together with the class of the word after it.',
  negation: 'The fixed word `not` of the templates `not` and `dont`.',
  naming:
    'Fixed words of the template `naming` (`as`); the fused-definition marks `:>` and `<:` of `step.define`.',
  mark: 'Fixed words and marks of the chain, step and link templates.',
  delimiter: 'Lexemes: a written text, value, pattern or reference is one word to the grammar.',
  member: 'The lexeme MEMBER: a dot and a name or number right after a reference.',
};

export interface Carried {
  /** The form as the inventory writes it (`…` for what is inside, `N` for a number). */
  form: string;
  /** A line that reads and holds the form. */
  line: string;
}

export const CARRIED: Carried[] = [
  // verbs with a link or a phrase of their own
  { form: 'scroll to', line: 'scroll to the Footer' },
  { form: 'using', line: 'run "Checkout" using the "admin" Profile' },
  { form: 'passing the current context', line: 'run "Checkout" passing the current context' },
  { form: 'log in to', line: 'log in to the "Admin" App' },
  { form: 'take a screenshot of', line: 'take a screenshot of the Dialog' },
  // conditions
  { form: 'else', line: 'if the "Save" Button is visible then click it, else click the "Retry" Button' },
  { form: 'else if', line: 'else if verified the Row is checked then click it' },
  // how many
  { form: 'all of', line: 'click all of the Rows' },
  { form: 'any of', line: 'click any of the Rows' },
  { form: 'some of', line: 'ensure some of the Rows are checked' },
  { form: 'none of', line: 'ensure none of the Rows are checked' },
  { form: 'the only', line: 'click the only "Save" Button' },
  { form: 'N', line: 'click 3 Buttons' },
  { form: 'N of', line: 'click 2 of the Rows' },
  // positions
  { form: '2nd', line: 'click the 2nd Row' },
  { form: '#2', line: 'click Row #2' },
  { form: '1st', line: 'click the 1st Row' },
  { form: 'from last', line: 'click the 2nd from last Row' },
  { form: 'to', line: 'click Rows #1 to #3' },
  // comparisons and relations after `is`
  { form: 'is a', line: 'ensure a Row with a Child that is a Cell exists' },
  { form: 'is the', line: 'ensure the Row is the 2nd checked Row' },
  { form: 'is greater than', line: 'ensure the Rows count is greater than 3' },
  { form: 'is less than', line: 'ensure the Step duration is less than 30 seconds' },
  { form: 'is at least', line: 'ensure the Rows count is at least 3' },
  { form: 'is at most', line: 'ensure the Rows count is at most 3' },
  { form: 'is in', line: 'ensure the Row is in the Table' },
  { form: 'is from', line: 'ensure the Row is from the Table' },
  { form: 'is for', line: 'ensure the Row is for the "Name" Textbox' },
  { form: 'is of', line: 'ensure the Row is of the Table' },
  { form: 'is near', line: 'ensure the Row is near the Cell' },
  { form: 'is before', line: 'ensure the "Save" Button is before the "Cancel" Button' },
  { form: 'is after', line: 'ensure the "Cancel" Button is after the "Save" Button' },
  { form: 'is between', line: 'ensure {{n}} is between 3 and 5' },
  { form: 'is above', line: 'ensure the Row is above the Footer' },
  { form: 'is below', line: 'ensure the Row is below the Header' },
  { form: 'is left of', line: 'ensure the Row is left of the Cell' },
  { form: 'is right of', line: 'ensure the Row is right of the Cell' },
  // the margin
  { form: 'within N', line: 'ensure the Rows count is 5 within 1' },
  // joiners, negation, naming
  { form: 'and', line: 'click the Row and the Cell' },
  { form: 'or', line: 'click the Row or the Cell' },
  { form: 'not', line: 'ensure the Row is not visible' },
  { form: 'does not', line: 'ensure the Row does not contain "Dan"' },
  { form: 'do not', line: 'ensure the Rows do not contain "Dan"' },
  { form: 'as', line: 'click the Row as "r"' },
  { form: ':>', line: '"x" is the Row with a "red" Cell :>' },
  { form: '<:', line: '<: "x" is the Row with a "red" Cell' },
  // marks
  { form: ',', line: 'in the Table, click the Cell.' },
  { form: ':', line: 'in the Table: click the Cell.' },
  { form: '.', line: 'click the Row. click the Cell.' },
  { form: ';', line: 'click the Row; click the Cell' },
  { form: '->', line: 'click the "Save" Button -> click the "Next" Button' },
  { form: 'then', line: 'if the Row is checked then click it' },
  { form: 'then:', line: 'if the "Save" Button is visible then:' },
  { form: 'that', line: 'click the Checkbox #2 that is checked' },
  // delimiters and members
  { form: '"…"', line: 'click the "Save" Button' },
  { form: "'…'", line: "ensure the Cell value is '5'" },
  { form: "''…''", line: "ensure the Cell value is ''it's 'x' here''" },
  { form: '/…/', line: 'click the /^Case/ Field' },
  { form: '{{…}}', line: 'return {{total}}' },
  { form: '(…)', line: 'click the Row and (the Cell or the Link)' },
  { form: '[~raw: …~]', line: 'enter [~raw: a "b" c~] into the "Name" Textbox' },
  { form: '[~mask: …~]', line: 'enter [~mask: secret~] into the "Password" Textbox' },
  { form: '.name', line: 'ensure the "Total" Text is {{row}}.name' },
  { form: '.1g', line: 'ensure the "Total" Text is {{m}}.1g' },
  // the count of a repeated action
  { form: 'times', line: 'click the "Add" Button 3 times' },
];

export interface Reworded {
  form: string;
  /** The wording that no longer reads. */
  was: string;
  /** What is written instead. */
  now: string;
  why: string;
}

export const REWORDED: Reworded[] = [
  {
    form: 'User Alice',
    was: 'User Alice clicks the Row',
    now: 'User "Alice" clicks the Row',
    why: 'A name is a written text, in quotes, like every other name: a bare capitalised word is a type, and two of them never stand side by side (call B27; question 1 of the report).',
  },
];

export interface LeftOut {
  form: string;
  /** A line that stays refused. */
  line: string;
  why: string;
}

export const LEFT_OUT: LeftOut[] = [
  {
    form: 'about',
    line: 'ensure the Rows count is about 5',
    why: 'Open in the inventory itself: what `about` means was never decided (the margin is written `within`). It gets a template when it gets a meaning.',
  },
];

/** Words of the backbone that the inventory does not hold (types aside), and where each comes from. */
export const ADDED: Record<string, string> = {
  does: 'The carrier of `not` for a claim verb (`does not contain`); the inventory lists it as a form of `not`.',
  next: 'Read by the older reader in front of a type; sorted as a position.',
  previous: 'Read by the older reader in front of a type; sorted as a position.',
  new: 'Read by the older reader in front of a type; sorted as a position.',
  other: 'Read by the older reader in front of a type; sorted as a position.',
  'middle-click': 'Read by the older reader; a variant of `click`.',
  'shift-click': 'Read by the older reader; a variant of `click`.',
  'control-click': 'Read by the older reader; a variant of `click`.',
  'log in': 'The inventory holds it under `log in to`; the place is optional.',
  'run test': 'The run step with the kind of thing said (held 2026-12-11 15:20); a variant of `run`.',
  'run flow': 'The run step with the kind of thing said (held 2026-12-11 15:20); a variant of `run`.',
  'go offline': 'Read by the older reader; sorted into `action.do` with nothing after it.',
  'go online': 'Read by the older reader; sorted into `action.do` with nothing after it.',
  'audit the page': 'Read by the older reader; sorted into `action.do` with nothing after it.',
  'block requests to': 'Read by the older reader; sorted into `action.do` with a text.',
  forget: 'Read by the older reader; sorted into `action.do` with a text.',
  pause: 'Read by the older reader (`pause the Clock at …`); sorted into `action.put.optional`.',
  resume: 'Read by the older reader (`resume the Clock`); sorted into `action.do`.',
  'fail the test': 'Read by the older reader; fixed, since it ends the run.',
  title: 'The older `the title`: a part of the page, sorted as a value type.',
  anyway:
    'An end option: `pass the test anyway` passes after soft failures (the end step, locked 2026-12-03). the grammar core (2026-12-13), a call for review.',
  'without cleanup':
    'An end option: the cleanup steps are skipped (the end step, locked 2026-12-03). the grammar core (2026-12-13), a call for review.',
  'soft-fail the test':
    'A fixed verb: ends the test, failed softly (the older `end the test as soft failed`). the grammar core (2026-12-13), a call for review.',
  'leave this flow':
    'A fixed verb: ends this flow, passed (the older `end this flow`). the grammar core (2026-12-13), a call for review.',
  'fail this flow': 'A fixed verb: ends this flow, failed. the grammar core (2026-12-13), a call for review.',
  'soft-fail this flow':
    'A fixed verb: ends this flow, failed softly. the grammar core (2026-12-13), a call for review.',
  fail: 'A verb: ends a named block the step is inside, failed (the older `end "Checkout" as failed`); the reason goes after `because`. the grammar core (2026-12-13), a call for review.',
  'soft-fail': 'A verb: ends a named block, failed softly. the grammar core (2026-12-13), a call for review.',
  leave:
    'A verb: ends a named block the step is inside, passed (the older `end "Checkout"`). the grammar core (2026-12-13), a call for review.',
  trace:
    'A verb: logs at the trace level (the older `log … as trace`). the grammar core (2026-12-13), a call for review.',
  debug: 'A verb: logs at the debug level. the grammar core (2026-12-13), a call for review.',
  warn: 'A verb: logs at the warn level. the grammar core (2026-12-13), a call for review.',
  'fail the step':
    'A fixed verb: logs at the error level, which fails the step (the older `log … as error`). the grammar core (2026-12-13), a call for review.',
  filled:
    'A state of the describe catalog (has a value), the opposite of `empty`. the grammar core (2026-12-13), a call for review.',
  option:
    'A value type: the options a Dropdown offers (the older `has exactly the options (…)`). the grammar core (2026-12-13), a call for review.',
  // Added with the grammar core (2026-12-13), a call for review: a wording for every form the older reader read that the inventory had none for.
  add: 'A verb with `to`: `add a Passkey to the Browser`. the grammar core (2026-12-13), a call for review.',
  advance:
    'A verb with `by`: `advance the Clock by 2 minutes`. the grammar core (2026-12-13), a call for review.',
  answer:
    'A verb: `answer "/api" with "{{orders}}"` (a page call), `answer "Ava" to the next Dialog` (a prompt). the grammar core (2026-12-13), a call for review.',
  'stop answering': 'A verb: `stop answering "/api"`. the grammar core (2026-12-13), a call for review.',
  use: 'A verb: `use the "{{keys}}" Passkeys`. the grammar core (2026-12-13), a call for review.',
  track:
    'A verb with `under` and what happened: `track "{{id}}" under "order" that was created`. the grammar core (2026-12-13), a call for review.',
  'pass the test':
    'A fixed verb that ends the test, passed: the pair of `fail the test`. the grammar core (2026-12-13), a call for review.',
  'alt-click':
    'Read by the older reader; a variant of `click`. the grammar core (2026-12-13), a call for review.',
  'meta-click':
    'Read by the older reader; a variant of `click`. the grammar core (2026-12-13), a call for review.',
  'scroll up': 'A verb with `by`: `scroll up by 600`. the grammar core (2026-12-13), a call for review.',
  'scroll down': 'A verb with `by`: `scroll down by 600`. the grammar core (2026-12-13), a call for review.',
  'scroll left': 'A verb with `by`. the grammar core (2026-12-13), a call for review.',
  'scroll right': 'A verb with `by`. the grammar core (2026-12-13), a call for review.',
  horizontally:
    "An adverb of a gesture's path, before the verb. the grammar core (2026-12-13), a call for review.",
  vertically:
    "An adverb of a gesture's path, before the verb. the grammar core (2026-12-13), a call for review.",
  straight:
    "An adverb of a gesture's path, before the verb. the grammar core (2026-12-13), a call for review.",
  running: 'A state of a Step or a run. the grammar core (2026-12-13), a call for review.',
  finished:
    'A state of a Step or a run (`has finished` is out: the tenses are `is` and `was`). the grammar core (2026-12-13), a call for review.',
  passed: 'A state of a Step or a run. the grammar core (2026-12-13), a call for review.',
  failed: 'A state of a Step or a run. the grammar core (2026-12-13), a call for review.',
  alike:
    'A state of a Clip or a Frozen Page: like the page now. the grammar core (2026-12-13), a call for review.',
  resolved:
    'A state of a stored value that was waited for. the grammar core (2026-12-13), a call for review.',
  status: 'A value type: `with a "500" status`. the grammar core (2026-12-13), a call for review.',
  round:
    'A value type: the round of a loop (`the Step round`). the grammar core (2026-12-13), a call for review.',
  likeness:
    'A value type: how like the page a Clip or a Frozen Page is, out of 100. the grammar core (2026-12-13), a call for review.',
  setting:
    'A value type, a part of the Browser: `the Browser "Screen size" setting`. the grammar core (2026-12-13), a call for review.',
  cookie:
    'A value type, a part of the Browser: `the Browser "token" cookie`. the grammar core (2026-12-13), a call for review.',
  'local-storage': 'A value type, a part of the Browser. the grammar core (2026-12-13), a call for review.',
  'session-storage': 'A value type, a part of the Browser. the grammar core (2026-12-13), a call for review.',
  'to the step': 'A save option: where the value is kept. the grammar core (2026-12-13), a call for review.',
  'to the parent':
    'A save option: where the value is kept. the grammar core (2026-12-13), a call for review.',
  'to the test': 'A save option: where the value is kept. the grammar core (2026-12-13), a call for review.',
  'to the run': 'A save option: where the value is kept. the grammar core (2026-12-13), a call for review.',
  'kept whole':
    'A save option: how the value is kept (`as` only names, 02:38). the grammar core (2026-12-13), a call for review.',
  'kept constant': 'A save option: how the value is kept. the grammar core (2026-12-13), a call for review.',
  'kept secret': 'A save option: how the value is kept. the grammar core (2026-12-13), a call for review.',
  'kept per writer':
    'A save option: how the value is kept. the grammar core (2026-12-13), a call for review.',
  'kept single':
    'A save option: how the value is kept (the older `as one entry`). the grammar core (2026-12-13), a call for review.',
  'keeping numbers only':
    'A save option: what is kept of a list. the grammar core (2026-12-13), a call for review.',
  'keeping text only':
    'A save option: what is kept of a list. the grammar core (2026-12-13), a call for review.',
  'keeping non-blank only':
    'A save option: what is kept of a list. the grammar core (2026-12-13), a call for review.',
  'keeping non-null only':
    'A save option: what is kept of a list. the grammar core (2026-12-13), a call for review.',
  'requiring numbers':
    'A save option: what a value must be. the grammar core (2026-12-13), a call for review.',
  'requiring text': 'A save option: what a value must be. the grammar core (2026-12-13), a call for review.',
  'requiring non-blank':
    'A save option: what a value must be. the grammar core (2026-12-13), a call for review.',
  'requiring non-null':
    'A save option: what a value must be. the grammar core (2026-12-13), a call for review.',
  'in the background': 'A run option. the grammar core (2026-12-13), a call for review.',
  'with its own settings':
    'A run option (the older `without my settings`). the grammar core (2026-12-13), a call for review.',
  'when the test ends':
    'A run option (the older opener `when the test ends,`). the grammar core (2026-12-13), a call for review.',
  'that was created': 'What happened to a tracked value. the grammar core (2026-12-13), a call for review.',
  'that was reused': 'What happened to a tracked value. the grammar core (2026-12-13), a call for review.',
  'that was modified': 'What happened to a tracked value. the grammar core (2026-12-13), a call for review.',
  'that was closed': 'What happened to a tracked value. the grammar core (2026-12-13), a call for review.',
};

/** Dropped words of the inventory whose spelling is still a form in the backbone, and why. */
export const DROPPED_BUT_SPELT: Record<string, { why: string; refused: string }> = {
  all: {
    why: 'Only as the form before `of` (`all of the Rows`), which the inventory lists under `every`. As a word in front of a type it stays dropped.',
    refused: 'click all Rows',
  },
};

/**
 * The forms the older reader still reads that the inventory has no entry for (its UNCOVERED list),
 * each sorted by the rules or left out. None of these was decided by Dan: every row is a call of the
 * backbone work (2026-12-13), recorded for his review. `now` lines read; `out` lines stay refused.
 */
export interface Older {
  /** The entry of the inventory's list. */
  text: string;
  now?: string[];
  out?: string[];
  call: string;
}

export const OLDER: Older[] = [
  {
    text: 'wait',
    now: ['wait for 2 seconds'],
    out: ['wait 2 seconds'],
    call: 'Dropped at 03:31; the verb is `wait for`.',
  },
  {
    text: 'open the',
    now: ['open the "Notepad" App', 'open a new Browser as "Admin"'],
    call: 'In: the outcome verb `open` with the types App and Browser; `new` is a position word.',
  },
  {
    text: 'check the clip',
    now: ['ensure the "Checkout" Clip likeness is at least 80', 'ensure the "Checkout" Clip is alike'],
    out: ['check the clip "Checkout" at least 80% alike'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): a Clip is a type, its likeness a value type and `alike` a state, checked after `ensure`. `check` stays dropped.',
  },
  {
    text: 'check the frozen page',
    now: ['ensure the "Receipt" Frozen Page likeness is at least 70'],
    out: ['check the frozen page "Receipt" at least 70% alike'],
    call: 'In another way, as `check the clip` (2026-12-13, the grammar core; a call for review).',
  },
  {
    text: "set the browser's",
    now: ['set the Browser "Screen size" setting to "375x812"'],
    out: ['set the browser’s "Screen size" to "375x812"'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): a setting is a part of the type Browser (the value type `setting`). The possessive stays parked.',
  },
  {
    text: "save the browser's",
    now: ['save the Browser cookies as "c"'],
    out: ['save the browser’s cookies as "c"'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): `cookie`, `local-storage` and `session-storage` are value types, parts of the Browser.',
  },
  {
    text: "clear the browser's",
    now: ['clear the Browser cookies'],
    out: ['clear the browser’s cookies'],
    call: 'In another way, as `save the browser’s` (2026-12-13, the grammar core; a call for review).',
  },
  { text: 'normal', call: 'Not a written word: the code’s name for comparing with no adverb.' },
  {
    text: 'middle-click',
    now: ['middle-click the Row', 'shift-click the Row', 'control-click the Row'],
    out: ['click the Row holding "Shift"'],
    call: 'In as variants of `click` (each narrows nothing and adds nothing). The second spelling with `holding` goes: one spelling for one step.',
  },
  {
    text: 'N times',
    now: ['press "Tab" 3 times', '3 times: click the "Add" Button'],
    out: ['repeat 3 times:'],
    call: 'In: a count after an action, or an opener in front. `repeat` goes (next row).',
  },
  {
    text: 'repeat',
    out: ['repeat 3 times, click the Row', 'repeat until the Row is checked, click it'],
    call: 'Out: a loop comes from a how-many word, a count or `until`; `repeat` adds a second way to say each.',
  },
  {
    text: 'for Mac',
    out: ['press "Meta+A" for Mac'],
    call: 'Out: a third job for `for`, and a comma inside one step. A platform is a condition or a profile; it needs its own decision.',
  },
  {
    text: 'on the desktop',
    now: ['in the Root Context, click the Row'],
    out: ['on the desktop, click the Row'],
    call: 'Out: `on` is no relation. The top of the desktop is the Root Context (21:19).',
  },
  {
    text: 'on (a slot word)',
    now: ['press "Enter" on the "Search" Textbox', 'release the mouse on the Cell'],
    out: ['release the mouse over the Cell'],
    call: 'In as the verb’s own link word (`on`); the second word `over` in the same place goes.',
  },
  {
    text: 'by',
    now: ['scroll down by 600', "move the mouse by '40, 0'"],
    out: ['move the mouse by 40, 0'],
    call: 'In (2026-12-13, the grammar core; a call for review): `scroll up/down/left/right` are verbs with `by`, and a pair of numbers is one value in single quotes.',
  },
  {
    text: 'to / onto',
    now: ['drag the Row to the Cell', 'move the mouse to the Cell'],
    out: ['drag the Row onto the Cell', 'move the mouse over the Cell'],
    call: 'One word in one place: `to` stays, `onto` and `over` go (16:22).',
  },
  {
    text: 'when',
    now: ['run "cleanup" when the test ends'],
    out: ['when the test ends, run "cleanup"'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): `when the test ends` is a run option after what is run; as an opener it stays out.',
  },
  {
    text: 'network steps',
    now: [
      'block requests to "/api"',
      'go offline',
      'go online',
      'wait for the Request',
      'stop answering "/api"',
      'answer "/api" with "{{orders}}"',
    ],
    out: ['wait for the Request to "/api"'],
    call: 'In where a template fits as written; `answer … with` and `stop answering` are verbs (2026-12-13, the grammar core; a call for review). `the Request to` stays out.',
  },
  {
    text: 'clock steps',
    now: [
      'set the Clock to "10:00"',
      "pause the Clock at '10:00'",
      'resume the Clock',
      'advance the Clock by 5 minutes',
    ],
    out: ['let the clock run', 'move the clock forward 5 minutes'],
    call: 'In with the type Clock. `let the clock run` is a second spelling of `resume the Clock` and goes; moving it forward is `advance the Clock by …` (2026-12-13, the grammar core; a call for review).',
  },
  {
    text: 'passkey steps',
    now: ['add a Passkey to the Browser', 'save the Passkeys as "keys"', 'use the "{{keys}}" Passkeys'],
    out: ['add a passkey device to the browser', 'save the passkeys as "keys"', 'use the passkeys'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): Passkey is a type, and `add … to` and `use` are verbs.',
  },
  {
    text: 'wait for the download',
    now: ['wait for the Download'],
    call: 'In: `wait for` and the type Download.',
  },
  {
    text: 'end the test here',
    now: ['fail the test', 'fail the test with "x"'],
    out: ['end the test here', 'end the test here because "done"'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): `pass the test` and `fail the test` (with a reason after `with`) end it. `fail the test` is a fixed verb. `end` cannot be a verb: `end` and `ends` would begin both a claim (`ends with`) and a step after a joiner. It needs another word (question 6 of the report).',
  },
  {
    text: 'forget',
    now: ['forget "token" and "orderId"'],
    out: ['forget "token", "orderId"'],
    call: 'In; its list takes `and` like every list (19:01).',
  },
  {
    text: 'track',
    now: ['track it under "case"', 'track "{{id}}" under "order" that was created'],
    out: ['track it as a "case"', 'track "{{id}}" as an "order" that was created'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): `as` only names (02:38), so the kind goes after `under`.',
  },
  {
    text: 'attach a new file',
    now: [
      'attach "notes.txt" to the "File" Field',
      'attach a new "notes.txt" File containing "x" to the "File" Field',
    ],
    out: ['attach a new file "notes.txt" with "x" to the "File" Field'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): the new File is a thing described by what it contains.',
  },
  {
    text: 'select a list',
    now: ['select "Red" and "Blue" from the "Colors" Listbox'],
    out: ['select "Red", "Blue" from the "Colors" Listbox'],
    call: 'A list takes `and`; a comma ends a piece (19:01).',
  },
  {
    text: 'older wait forms',
    now: ['wait for the Loading', 'until the Row is checked, wait for 1 second'],
    out: ['wait until the Row is checked', 'wait up to 5 seconds'],
    call: 'Dropped (02:26, 02:28); said by `wait for` and by `until`.',
  },
  {
    text: 'has finished',
    now: ['ensure the "Upload" Step is finished'],
    out: ['ensure the "Upload" Step has finished'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): `finished` is a state; the tenses stay `is` and `was` (21:21).',
  },
  {
    text: ' _ ',
    out: ['click the Row _ click the Cell'],
    call: 'Out: the comma, `then`, `;` and `->` separate steps.',
  },
  {
    text: ', then',
    now: ['click the Row, then click the Cell', 'click the Row then click the Cell'],
    out: ['click the Row and then click the Cell'],
    call: 'In: `then` between steps, with or without its comma (batch 31). `and then` goes: a joiner and a mark for one job.',
  },
  {
    text: 'horizontally first',
    now: ['horizontally hover over the Row'],
    out: ['hover over the Row horizontally first'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): `horizontally`, `vertically` and `straight` are adverbs, before the verb (12:56).',
  },
  {
    text: 'new / previous / next / other',
    now: ['switch to the previous Tab', 'click the next Dialog', 'click the new Tab', 'click the other Tab'],
    call: 'In as position words, by their job (`last` is one). Not decided by Dan.',
  },
  {
    text: "Alice's Browser",
    now: ['switch to the "Alice" Browser'],
    out: ['switch to Alice’s Browser'],
    call: 'Out as written: the possessive is parked. A name in front of the type says the same.',
  },
  {
    text: 'accept the next Dialog',
    now: ['accept the next Dialog'],
    call: 'In without the answer. With `with "Ava"` the line reads, but as a filter (the Dialog that has "Ava"), not as the answer to give: the answer needs another word (question 7 of the report).',
  },
  {
    text: 'has an error',
    now: ['ensure the Field has an "is required" error'],
    out: ['ensure the Field has an error "is required"'],
    call: 'The value stands in front of the part (01:17).',
  },
  {
    text: 'has the … attribute',
    now: ['ensure the Field has a "Ada" value', 'ensure the Field "value" attribute is "Ada"'],
    out: ['ensure the Field has the value attribute "Ada"'],
    call: 'Out: a third way to write an attribute. A named value type says it (a part in front, question 2).',
  },
  {
    text: 'the title / the URL',
    now: ['ensure the title is "Shop"', 'ensure the url contains "/cart"'],
    out: ['verify the URL contains "/cart"'],
    call: 'In as value types (`title`, `url`), lowercase like every value type.',
  },
  {
    text: 'says',
    now: ['ensure the Dialog contains "Saved"'],
    out: ['ensure the Dialog says "Saved"'],
    call: 'Out: a second word for `contains`.',
  },
  {
    text: 'run … in the background',
    now: [
      'run test "checkout as a guest"',
      'run flow "login"',
      'run "x" in the background',
      'run "x" with its own settings',
    ],
    out: ['run "x" without my settings'],
    call: '`run test` and `run flow` are in (held 15:20). `in the background` and `with its own settings` are run options (2026-12-13, the grammar core; a call for review); `without` stays dropped.',
  },
  {
    text: 'save … to the test',
    now: [
      'save the Row label as "id"',
      'save the Row label to the test as "id"',
      'save the Row label kept single as "id"',
    ],
    out: ['save the Row label as "id" to the test', 'save the Row label as one entry'],
    call: 'In another way (2026-12-13, the grammar core; a call for review): `as` only names (02:38), so where and how a value is kept are save options before it.',
  },
  {
    text: 'save as',
    now: ['save it as "total"'],
    out: ['save as "total"'],
    call: 'The thing is written: `it`.',
  },
  {
    text: 'older get forms',
    now: ["get every '**.email' Data in the Row"],
    out: ['get the "email" property from the Row'],
    call: 'Replaced (01:18, 02:08, 02:16).',
  },
  { text: 'audit the page', now: ['audit the page'], call: 'In as a verb that takes nothing.' },
  { text: 'log in', now: ['log in', 'log in to the "Admin" App'], call: 'In: the place is optional.' },
  {
    text: 'under the hood,',
    now: ['under the hood, click the Row', 'under the hood: click the Row'],
    call: 'In (2026-12-13, the grammar core; a call for review): an opener, as the steps and the Workbench use it (CS 27). The backbone first left it out as a setting on the step.',
  },
  {
    text: 'group',
    now: ['click every Row in the 2nd Group', 'click the Parent of the Row', 'click the Item of the Row'],
    out: ['click every Row in the 2nd group', 'click the parent Section'],
    call: 'The lowercase words go: Group, Item and Parent are types, capitalised like every type.',
  },
  {
    text: 'quote styles',
    out: ['ensure the Row is “checked”', 'click the `Save` Button'],
    call: 'Replaced by the three delimiters (13:22).',
  },
  {
    text: 'ensure that',
    now: ['ensure the Row is visible'],
    out: ['ensure that the Row is visible'],
    call: '`that` marks a filter (03:28) and has no second job.',
  },
  {
    text: 'over / next to',
    out: ['over the Row, click the Cell', 'next to the Row, click the Cell'],
    call: '`next to` was dropped (batch 31); `over` has no decision.',
  },
  {
    text: 'short unit names',
    now: ['wait for 2 milliseconds'],
    out: ['wait for 2 ms', 'wait for 2 s'],
    call: 'Out for now: aliases are decided one by one (23:53), and none of these was.',
  },
];
