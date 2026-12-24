// PlayBlocks' own definitions for the grammar backbone: its kinds, its templates and its words,
// written exactly the way a project would write one. Nothing here is special to the engine: change a
// line and the proof reruns. How each is written: docs/reference/grammar-backbone-math.md, section 3.
// What each word and template is: `npx playblocks grammar.lookup <word>`.
import {
  type Definitions,
  type KindDef,
  makeForm,
  type TemplateDef,
  type Use,
  type WordDef,
} from './language.ts';
import { type TypeNames, typeNames } from '../element-types/index.ts';
import { type MemberDef, memberForms, shippedValueTypes } from '../lexicon/index.ts';

// ---------- kinds ----------

export const KINDS: KindDef[] = [
  // Structure: each word is a rule of the grammar by itself.
  {
    id: 'be',
    example: 'ensure the "Save" Button is enabled',
    layer: 'structure',
    about: 'links a thing to what is claimed about it, and carries the tense',
    roles: [
      { id: 'now', what: 'the present', make: 'key' },
      { id: 'past', what: 'the past' },
    ],
  },
  {
    id: 'do',
    example: 'ensure the Row does not contain "Ada"',
    layer: 'structure',
    about: 'carries `not` and the tense in front of a claim verb',
    roles: [
      { id: 'now', what: 'the present', make: 'key' },
      { id: 'past', what: 'the past' },
    ],
  },
  {
    id: 'reference',
    example: 'click it',
    layer: 'structure',
    about: 'points back to a thing or a value, or names the starting set',
    roles: [
      { id: 'word', what: 'where a thing stands', make: 'key' },
      { id: 'value', what: 'where a value stands', optional: true },
    ],
  },
  // Grammar words: a small set that fills a slot the templates define; a project may add one.
  {
    id: 'mode',
    example: 'verify the "Total" Text is "$40"',
    layer: 'grammar',
    about: 'says what happens to a step when it fails',
    roles: [
      { id: 'front', what: 'in front of a step', make: 'key' },
      { id: 's', what: 'after a named actor, in front of a check', make: 's' },
      { id: 'cond', what: 'after a condition word', optional: true },
    ],
  },
  {
    id: 'actor',
    example: 'I click the "Save" Button',
    layer: 'grammar',
    about: 'says who does the step',
    roles: [{ id: 'word', what: 'in front of the verb', make: 'key' }],
  },
  {
    id: 'condition',
    example: 'if the "Accept" Button is visible, click it',
    layer: 'grammar',
    about: 'opens a branch: what follows runs depending on whether something holds',
    roles: [{ id: 'word', what: 'opens the condition', make: 'key' }],
  },
  {
    id: 'article',
    example: 'click the "Save" Button',
    layer: 'grammar',
    about: 'the plain how-many: the one meant, or any one',
    roles: [{ id: 'word', what: 'in front of a noun', make: 'key' }],
  },
  {
    id: 'quantifier',
    example: 'ensure every Checkbox is checked',
    layer: 'grammar',
    about: 'says how many of a set',
    roles: [
      { id: 'word', what: 'in front of a noun, where something is asked', make: 'key' },
      { id: 'group', what: 'in front of `of` and a set' },
      { id: 'act', what: 'in front of what an action acts on', optional: true },
      { id: 'actof', what: 'in front of `of` and a set an action acts on', optional: true },
    ],
  },
  {
    id: 'order',
    example: 'ensure at least 2 Rows contain "Ada"',
    layer: 'grammar',
    about: 'compares an amount with a number',
    roles: [
      { id: 'word', what: 'after `is`, in front of a value', optional: true },
      { id: 'count', what: 'in front of a number of things', optional: true },
    ],
  },
  {
    id: 'position',
    example: 'click the last Row',
    layer: 'grammar',
    about: 'picks by place in a set',
    roles: [{ id: 'word', what: 'in front of a noun', make: 'key' }],
  },
  {
    id: 'relation',
    example: 'click the "Edit" Button in the "Address" Section',
    layer: 'grammar',
    about: 'relates what is on its left to what is on its right; `is` makes it a claim',
    roles: [
      {
        id: 'word',
        what: 'after a noun or after `is`; with nothing before it, it opens a sentence',
        make: 'key',
      },
    ],
    complete: ['ClaimCore', 'Filter'],
  },
  {
    id: 'claimverb',
    example: 'ensure the "Basket" Section contains "Red Shoes"',
    layer: 'grammar',
    about: 'claims something about what is on its left, as a verb of its own',
    stem: 'unS',
    roles: [
      { id: 'one', what: 'the claim about one thing', make: 'key' },
      { id: 'many', what: 'the claim about several, and after `does not`', make: 'stem' },
      { id: 'ing', what: 'the filter, after a noun', make: 'ing' },
      { id: 'past', what: 'the claim in the past', make: 'past' },
    ],
    complete: ['ClaimCore', 'Filter'],
  },
  {
    id: 'adverb',
    example: 'ensure the "Name" Text loosely equals "ada lovelace"',
    layer: 'grammar',
    about: 'says how something is done or compared',
    roles: [{ id: 'word', what: 'right before a verb or a comparing word', make: 'key' }],
  },
  {
    id: 'saveoption',
    example: 'save the "Token" Text to the run as "token"',
    layer: 'grammar',
    about: 'says where a saved value goes and how it is kept',
    roles: [{ id: 'word', what: 'after what `save` keeps, before its name', make: 'key' }],
  },
  {
    id: 'runoption',
    example: 'run "Checkout" in the background',
    layer: 'grammar',
    about: 'says how a flow or a test is run',
    roles: [{ id: 'word', what: 'after what `run` runs', make: 'key' }],
  },
  {
    id: 'endoption',
    example: 'pass the test anyway',
    layer: 'grammar',
    about: 'says how a step that ends the test or a flow ends it',
    roles: [{ id: 'word', what: 'after the verb that ends it, or its reason', make: 'key' }],
  },
  {
    id: 'trackoption',
    example: 'track "{{orderId}}" under "order" that was created',
    layer: 'grammar',
    about: 'says what happened to a tracked value',
    roles: [{ id: 'word', what: 'at the end of a `track` step', make: 'key' }],
  },
  {
    id: 'unit',
    example: 'wait for 2 seconds',
    layer: 'grammar',
    about: 'the unit of an amount of time',
    roles: [
      { id: 'one', what: 'after 1', make: 'key' },
      { id: 'many', what: 'after any other number', make: 'plural' },
    ],
  },
  {
    id: 'measure',
    example: 'ensure the "Upload" Text size is less than 2 megabytes',
    layer: 'grammar',
    about: 'the unit of an amount that is no duration: a size, a length, a share, money, or months and years',
    roles: [
      { id: 'one', what: 'after 1, and after any number when it has no other form', make: 'key' },
      { id: 'many', what: 'after any other number', optional: true },
    ],
  },
  // Vocabulary: open sets every project adds to.
  {
    id: 'verb',
    example: 'click the "Save" Button',
    layer: 'vocabulary',
    about: 'the step does something',
    roles: [
      { id: 'base', what: 'with no actor, or after `I`', make: 'key' },
      { id: 's', what: 'after a named actor', make: 's' },
    ],
  },
  {
    id: 'state',
    example: 'ensure the "Pay" Button is enabled',
    layer: 'vocabulary',
    about: 'says what a thing is like now',
    roles: [{ id: 'word', what: 'after `is`, or in front of a noun', make: 'key' }],
  },
  {
    id: 'valuetype',
    example: 'ensure the "Name" Textbox value is "Ada"',
    layer: 'vocabulary',
    about: 'a kind of value: says what a value is, or converts what stands before it',
    roles: [
      { id: 'one', what: 'everywhere', make: 'key' },
      { id: 'many', what: 'several', optional: true },
    ],
  },
  {
    id: 'member',
    example: `ensure the "Email" Textbox's label is "Email address"`,
    layer: 'vocabulary',
    about: 'a part that a thing or a value names, read off it with a possessive',
    roles: [
      { id: 'one', what: 'one of them', make: 'key' },
      { id: 'many', what: 'several', optional: true, sets: ['number', 'many'] },
    ],
  },
  {
    id: 'type',
    example: 'click the "Save" Button',
    layer: 'vocabulary',
    about: 'a kind of thing on the page, or in the data',
    roles: [
      { id: 'one', what: 'one of them', make: 'key' },
      { id: 'many', what: 'several', make: 'plural', sets: ['number', 'many'] },
    ],
  },
];

// ---------- templates ----------

const OBJ = ['Any', 'Thing', 'Value', 'ActAny', 'ActThing'];
/** What an action acts on: a thing in the how-many words an action takes, a value, or nothing. */
const ACT = ['ActAny', 'ActThing', 'Value', 'Text', '-'];

export const TEMPLATES: TemplateDef[] = [
  // ----- a line
  {
    id: 'line',
    makes: 'Line',
    pass: true,
    pattern: "Sentences | Sentences '.'",
    about: 'A line is one sentence or several; a period ends each, and the last may go without.',
    example: 'click the "Add" Button. ensure the Toast is visible',
  },
  {
    id: 'sentences',
    makes: 'Sentences',
    seq: true,
    pattern: "Sentence | Sentences '.' Sentence",
    about: 'Sentences on one line, in order.',
    example: 'in the Table: click the Cell. click the Link.',
  },
  {
    id: 'sentence',
    makes: 'Sentence',
    pass: true,
    pattern: 'Chain | Else',
    about: 'A sentence is a chain of pieces, or an `else` with what follows it.',
    example: 'else click the "Cancel" Button',
  },
  {
    id: 'chain.steps',
    makes: 'Chain',
    pass: true,
    pattern: 'Steps',
    about: 'The plain sentence: one step or several.',
    example: 'click the "Add" Button, then click the "Save" Button',
  },
  {
    id: 'chain.block',
    makes: 'Chain',
    pattern: "Steps:steps ':'",
    about: 'Steps that end with a colon: the lines under them belong to the last one.',
    example: 'wait for the Dialog as "d":',
  },
  {
    id: 'chain.else',
    makes: 'Chain',
    pattern: "Steps:steps ',' Else:else",
    about: 'Steps, then a comma and the `else` that answers the `if` before them.',
    example: 'if the "Save" Button is visible then click it, else click the "Retry" Button',
  },
  {
    id: 'chain.scene',
    makes: 'Chain',
    pass: true,
    pattern: 'Scene',
    about: 'A sentence that starts with an opener or a condition.',
    example: 'in the "Address" Section, click the "Edit" Button',
  },
  {
    id: 'chain.after',
    makes: 'Chain',
    pattern: 'Steps:steps StepSep:mark Scene:then',
    about:
      'Steps, then an opener or a condition for the rest of the sentence: one may stand wherever a step may.',
    example: 'in the Table, verify the "Total" Text exists, in the Row:',
  },
  {
    id: 'chain.opener',
    makes: 'Scene',
    pattern: "Opener:opener OpenerSep:mark Chain:then | [block] Opener:opener ':'",
    about:
      'An opener sets the scene for what follows it: the rest of the sentence after a comma, the rest of the line and the lines under it after a colon.',
    example: 'in the Table, click the Cell',
  },
  {
    id: 'chain.cond',
    makes: 'Scene',
    pattern: "Cond:cond CondSep:mark Chain:then | [block] Cond:cond ':' | [block] Cond:cond 'then' ':'",
    about: 'A condition and what depends on it. A colon at the end hands it to the lines under it.',
    example: 'if the "Save" Button is visible then click it',
  },
  {
    id: 'chain.mode',
    makes: 'Scene',
    pattern: "Mode.front:mode Naming? ':' Chain:then | [block] Mode.front:mode Naming? ':'",
    about:
      'A mode word with a colon right after it holds for the rest of the line and the lines under it; a name after it names how they went.',
    example: 'try as "login":',
  },
  {
    id: 'else',
    makes: 'Else',
    partner: ['cond.branch'],
    miss: '`else` needs an `if` before it that has no `else` yet',
    pattern: "'else' Chain:then | [block] 'else' ':'",
    about: '`else` answers the nearest `if` before it that has no `else` yet.',
    example: 'else click the "Retry" Button',
  },
  {
    id: 'mark.opener',
    makes: 'OpenerSep',
    pattern: "[comma] ',' | [colon] ':'",
    about:
      'After an opener: a comma reaches to the end of the sentence, a colon to the end of the line and the lines under it.',
    example: 'in the Table: click the 1st Cell',
  },
  {
    id: 'mark.cond',
    makes: 'CondSep',
    pattern: "[then] 'then' | [comma] ',' | [colon] ':'",
    about: 'What ends a condition: `then`, a comma or a colon.',
    example: 'if the "Accept" Button is visible then click it',
  },

  // ----- steps
  {
    id: 'steps',
    makes: 'Steps',
    seq: true,
    pattern: 'Step | Steps StepSep:mark Step',
    about: 'Steps in a row, each separated from the next.',
    example: 'click the "Add" Button, click the "Save" Button',
  },
  {
    id: 'mark.step',
    makes: 'StepSep',
    pattern:
      "[comma] ',' | [semicolon] ';' | [arrow] '->' | [then] 'then' | [then] ',' 'then' | [join] ,?&~Phrase",
    about: 'Between two steps: a comma, a semicolon, an arrow, `then`, or `and` / `or` in front of a verb.',
    example: 'click the "Add" Button; click the "Save" Button',
  },
  {
    id: 'step.act',
    makes: 'Step',
    pattern: 'Mode? Actor? Action:action Naming? Repeat?',
    about:
      'A step that does something: who does it, the action, a name for what it found, and how many times.',
    example: 'click the "Add" Button 3 times',
  },
  {
    id: 'step.check',
    makes: 'Step',
    pattern:
      'Mode Checks:checks Naming? | Actor Mode Checks:checks Naming? | Actor Mode.s:mode Checks:checks Naming?',
    about:
      'A step that checks: one check or several, and a name for what it found. With an actor, the mode word follows it.',
    example: 'ensure the Row is checked',
  },
  {
    id: 'step.define',
    // A whole sentence of its own: it never joins other steps with `and`, `,` or `then`.
    makes: 'Sentence',
    pattern: "'given' TEXT:name 'is' Any:value",
    about:
      'A given line gives a name to a thing or a value for the step after it and the steps nested in it. Given lines stack above a step and fuse to each other and to it. It runs nothing by itself: what it names is found, or worked out, when a step first reads the name; a step on a name of several things is on each of them, as on `them`, and several values are a list.',
    example: 'given "x" is the Row with a "red" Cell',
  },
  {
    id: 'step.whenever',
    // A whole sentence of its own: one trigger, its condition, then its one step.
    makes: 'Sentence',
    pattern: "'whenever' When:when ',' Step:step | 'whenever' When:when ',' Step:step WhenOpts:opts",
    about:
      'A whenever line is one trigger: when its condition happens, its one step runs, at the next safe point. Whenever lines stack and fuse into one block; the steps nested beneath it are where the triggers are watched. Options (once, spaced by …, delayed by …) follow the step.',
    example: 'whenever the page loads, track "{{$uuid()}}" under "load"',
  },
  {
    id: 'when.step',
    makes: 'When',
    pattern: "[stepstarts] 'a' 'step' 'starts' | [stepends] 'a' 'step' 'ends'",
    about: 'Before or after each step inside the block.',
    example: 'whenever a step ends, log "done"',
  },
  {
    id: 'when.phrase',
    makes: 'When',
    pattern: "[phrasestarts] 'a' 'phrase' 'starts' | [phraseends] 'a' 'phrase' 'ends'",
    about: 'Before or after each phrase (one action of a step) inside the block.',
    example: 'whenever a phrase ends, take a screenshot as "after"',
  },
  {
    id: 'when.page',
    makes: 'When',
    pattern:
      "[pageloads] 'the' 'page' 'loads' | [pagechanges] 'the' 'page' 'changes' | [addresschanges] 'the' 'address' 'changes' | [pageblocked] 'the' 'page' 'is' 'blocked'",
    about:
      'The page loads a new document, its content changes, its address changes, or a dialog blocks it (a blocked page is answered at once, by the step: accept, dismiss or answer the Dialog). The page is the one the phrase is on.',
    example: 'whenever the page is blocked, dismiss the Dialog',
  },
  {
    id: 'when.every',
    makes: 'When',
    pattern: "'every' Span:span",
    about: 'A timer: every so long while the steps inside run.',
    example: 'whenever every 5 seconds, log "still here"',
  },
  {
    id: 'when.signal',
    makes: 'When',
    pattern: "'the' TEXT:signal 'signal' 'shows'",
    about:
      "A signal shows, checked live after each step on each page the step was on: its words or its picture are on the page, the screen is blank, a line of the log is new since the step before (the page's console, its errors and requests too), or PlayBlocks' own cost went past its number.",
    example: 'whenever the "out-of-stock" signal shows, fail the test with "no stock"',
  },
  {
    id: 'when.time',
    makes: 'When',
    pattern:
      "[steptime] 'a' 'step' 'takes' 'over' Span:span | [testtime] 'the' 'test' 'takes' 'over' Span:span",
    about:
      "A watchdog, running alongside: a step (or the test) takes longer than this. It is stopped at the next phrase or loop pass, never half-acting, and the line's step runs: failing the test, or a cleanup. After a step that was stopped the test goes on. A limit on the test ends the steps nested under its line, after which the test goes on too; standing alone, as in a profile, it stops the test.",
    example: 'whenever a step takes over 30 seconds, fail the test with "too slow"',
  },
  {
    id: 'when.loop',
    makes: 'When',
    pattern:
      "[passes] 'a' 'loop' 'runs' 'over' NUMBER:passes 'passes' | [time] 'a' 'loop' 'runs' 'over' Span:span",
    about: 'A watchdog on loops: one loop runs more passes than this, or for longer than this.',
    example: 'whenever a loop runs over 50 passes, fail the test with "the loop ran out"',
  },
  {
    id: 'when.span',
    makes: 'Span',
    pattern: 'NUMBER:count Unit:unit | NUMBER:count Unit.many:unit',
    about: 'How long, in a whenever line.',
    example: 'whenever every 5 seconds, log "tick"',
  },
  {
    id: 'when.opts',
    makes: 'WhenOpts',
    seq: true,
    pattern: 'WhenOpt | WhenOpts WhenOpt',
    about: "A whenever line's options, after its step.",
    example: 'whenever the page loads, log "loaded" once',
  },
  {
    id: 'when.opt',
    makes: 'WhenOpt',
    pattern: "[once] 'once' | [gap] 'spaced' 'by' Span:span | [delay] 'delayed' 'by' Span:span",
    about:
      'Fire at most once; leave at least this long between two firings; start watching only this long after the test starts.',
    example: 'whenever the page changes, log "changed" spaced by 2 seconds',
  },
  {
    id: 'repeat',
    makes: 'Repeat',
    pattern: "NUMBER:count 'times'",
    about: 'How many times the action is done.',
    example: 'click the "Add" Button 3 times',
  },
  {
    id: 'actor.self',
    makes: 'Actor',
    boundTo: 'actor',
    pattern: '<word>',
    about: 'The actor who needs no name.',
    example: 'I click the "Save" Button',
  },
  {
    id: 'actor.named',
    makes: 'Actor',
    boundTo: 'actor',
    pattern: '<word> TEXT:name',
    about: 'An actor with a name, in double quotes like every other name.',
    example: 'User "Alice" clicks the "Save" Button',
  },

  // ----- actions: a verb and what it acts on
  {
    id: 'action.do',
    adverbOn: 'action',
    makes: 'Action',
    boundTo: 'verb',
    choices: { Obj: ACT },
    pattern: 'Adverb? <base>~Phrase {Obj/s} | Adverb? <s>~Phrase {Obj/s}',
    about: 'A verb and what it acts on. The verb says what it takes: things, values, either, or nothing.',
    example: 'click the "Save" Button',
  },
  {
    id: 'action.put',
    adverbOn: 'action',
    makes: 'Action',
    boundTo: 'verb',
    choices: { A: [...ACT, 'Sought'], B: [...ACT.slice(0, 4), 'Anew'] },
    pattern: 'Adverb? <base>~Phrase {A/s} <link> {B/s} | Adverb? <s>~Phrase {A/s} <link> {B/s}',
    about: 'A verb with two slots and its own fixed word between them.',
    example: 'enter "Dan" into the "Name" Textbox',
  },
  {
    id: 'action.put.optional',
    adverbOn: 'action',
    makes: 'Action',
    boundTo: 'verb',
    choices: { A: ACT, B: ACT.slice(0, 4) },
    pattern:
      'Adverb? <base>~Phrase {A/s} <link> {B/s} | Adverb? <base>~Phrase {A/s} | Adverb? <s>~Phrase {A/s} <link> {B/s} | Adverb? <s>~Phrase {A/s}',
    about: 'A verb with two slots, the second of which may be left out.',
    example: 'enter "Dan"',
  },
  {
    id: 'action.flag',
    adverbOn: 'action',
    makes: 'Action',
    boundTo: 'verb',
    choices: { A: ACT },
    pattern: 'Adverb? <base>~Phrase {A/s} <flag> | Adverb? <s>~Phrase {A/s} <flag>',
    about: 'A verb, what it acts on, and a fixed phrase of its own that says how.',
    example: 'run "Checkout" passing the current context',
  },
  {
    id: 'action.options',
    adverbOn: 'action',
    makes: 'Action',
    boundTo: 'verb',
    choices: { A: ACT, O: ['SaveOpts', 'RunOpts', 'OpenOpts', 'EndOpts', 'CallOpts'] },
    pattern: 'Adverb? <base>~Phrase {A/s} {O:options} | Adverb? <s>~Phrase {A/s} {O:options}',
    about:
      "A verb, what it acts on, and options of the verb's own kind that say how (the options of one verb are not another's).",
    example: 'save the "Order ID" Text to the test',
  },
  {
    id: 'action.options.after',
    adverbOn: 'action',
    makes: 'Action',
    boundTo: 'verb',
    choices: { A: ACT, B: ACT, O: ['TrackOpts', 'ShotOpts', 'EndOpts'] },
    pattern:
      'Adverb? <base>~Phrase {A/s} <link> {B/s} {O:options} | Adverb? <s>~Phrase {A/s} <link> {B/s} {O:options}',
    about: "A verb with two slots, and options of the verb's own kind after the second.",
    example: 'track "{{orderId}}" under "order" that was created',
  },
  {
    id: 'action.custom',
    makes: 'Action',
    pattern: 'CUSTOM:skip CustomParts:parts CUSTOMEND:skip',
    about:
      "A custom step of the project's: its fixed words, with each slot in parentheses. The quote mark and the parenthesis open it together, and are closed together.",
    example: `'(apply discount to (the "Ada" Row) in (red))'`,
  },
  {
    id: 'custom.parts',
    makes: 'CustomParts',
    seq: true,
    pattern: 'CustomPart | CustomParts CustomPart',
    about: 'The fixed words and the slots of a custom step, in the order its definition gives them.',
    example: `'(move (the 1st Row) to (the "Done" Table))'`,
  },
  {
    id: 'custom.words',
    makes: 'CustomPart',
    pattern: 'WORDS:words',
    about:
      'Fixed words of a custom step, as one piece: they are its own, and never words of the grammar, whatever they are spelt like.',
    example: `'(archive the order)'`,
  },
  {
    id: 'custom.slot',
    makes: 'CustomPart',
    pattern: "'(' Any:fill ')' | [plain] '(' PLAIN:plain ')'",
    about:
      'A slot of a custom step: a thing or a value, read as anywhere else. Words that the slot lists itself, and plain lower-case words that begin no thing, are a value as they are written.',
    example: `'(mark (every Row with a "Late" Cell) as (needs review))'`,
  },
  {
    id: 'sought',
    makes: 'Soughts',
    pattern: "ActNounV:what 'in' Whole:in Thats:that? | ActNounT:what 'in' Whole:in Thats:that?",
    about:
      'What a verb takes out of a value: a kind of value, or what a pattern or a text matches, the value it is found in, and what each has to be.',
    example: 'replace every number in "{{note}}" that is greater than 9 with "#"',
  },
  {
    id: 'thats',
    makes: 'Thats',
    list: { join: 'That', comma: 'never' },
    pattern: 'That',
    about: 'What each of those found in a value has to be, joined by `and` or by `or`.',
    example: 'replace any number in "{{note}}" that is greater than 9 and that is less than 20 with "#"',
  },
  {
    id: 'anew',
    makes: 'Anews',
    pass: true,
    pattern: 'Value | ValueType',
    about: 'What stands in the place of what is found: a value, or the kind of value each one is read as.',
    example: 'replace every date in "{{note}}" with iso-date as "sorted"',
  },
  {
    id: 'whole',
    makes: 'Whole',
    pass: true,
    pattern: 'Lit0 | Ref | ActNounP | ActGroup | BackValue',
    about:
      'The value something is looked for in: written, stored, read off a thing, or what the phrase before gave, never the thing itself.',
    example: 'replace every date in the "Notes" Textarea text with "soon"',
  },
  {
    id: 'saveopts',
    makes: 'SaveOpts',
    seq: true,
    pattern: 'SaveOpt | SaveOpts SaveOpt',
    about: 'Save options, in a row.',
    example: 'save the "Token" Text to the run kept secret as "token"',
  },
  {
    id: 'saveopt.word',
    makes: 'SaveOpt',
    pass: true,
    pattern: 'Saveoption',
    about: 'One save option.',
    example: 'save the "Order" Text to the test as "order"',
  },
  {
    id: 'saveopt.keep',
    makes: 'SaveOpt',
    pattern:
      "[last] 'keeping' 'the' 'last' NUMBER:count | [first] 'keeping' 'the' 'first' NUMBER:count | [most] 'keeping' 'up' 'to' NUMBER:count",
    about:
      'How many values a saved name keeps: the last ones (the oldest roll off), the first ones (later ones are left out), or up to a number (more is an error).',
    example: 'keeping the last 3',
  },
  {
    id: 'settings',
    makes: 'Settings',
    list: { join: 'Item', comma: 'never' },
    pattern: 'Setting',
    about: 'Settings joined by `and`.',
    example: 'open a new Browser having "Device" set to "iPhone 13" and "Locale" set to "fr-FR"',
  },
  {
    id: 'setting',
    makes: 'Setting',
    pattern: "TEXT:name 'set' 'to' Text1:value",
    about: 'One setting by name and the value it is set to.',
    example: '"Time zone" set to "Asia/Tokyo"',
  },

  {
    id: 'runlist',
    makes: 'RunList',
    seq: true,
    pattern: 'RunOpt | RunList RunOpt',
    about: 'Run options, in a row.',
    example: 'run "Checkout" passing the current context in the background',
  },
  {
    id: 'runopt.word',
    makes: 'RunOpt',
    pass: true,
    pattern: 'Runoption',
    about: 'One run option.',
    example: 'run "Clean up" when the test ends',
  },
  {
    id: 'runopt.input',
    makes: 'RunOpt',
    pattern: "[map] 'passing' Text1:input | [named] 'passing' Inputs:inputs",
    about:
      'What a run is given: each input by its name, or a whole map of named values, which fills the inputs its names match.',
    example: 'passing "size" set to "Large"',
  },
  {
    id: 'inputs',
    makes: 'Inputs',
    list: { join: 'Item', comma: 'never' },
    pattern: 'Input',
    about: 'Inputs joined by `and`.',
    example: 'run "Checkout" passing "size" set to "Large" and "buyer" set to the "Ada" Row',
  },
  {
    id: 'input',
    makes: 'Input',
    pattern: "[value] TEXT:name 'set' 'to' Value1:value | [thing] TEXT:name 'set' 'to' NounT:value",
    about:
      'One input by its name, and the value or the thing it is set to. A thing is handed over as itself, and so is one a step kept (`{{row}}`); one described further goes in parentheses (`(the 1st Row in the "Orders" Table)`).',
    example: '"buyer" set to the "Ada" Row',
  },
  {
    id: 'runopts',
    makes: 'RunOpts',
    pattern: "RunList:list | [using] RunList:list? 'using' Thing:profile",
    about:
      'How a run goes: its options, and last the profile whose defaults it takes (last, as a thing may be described further).',
    example: 'in the background using the "admin" Profile',
  },
  {
    id: 'callopts',
    makes: 'CallOpts',
    seq: true,
    pattern: 'CallOpt | CallOpts CallOpt',
    about: 'What a call is given, in a row.',
    example: 'call the "Create order" Service passing "{{order}}"',
  },
  {
    id: 'callopt',
    makes: 'CallOpt',
    pattern:
      "[context] 'passing' 'the' 'current' 'context' | [input] 'passing' Text1:input | [named] 'passing' Inputs:inputs",
    about:
      'A call given the current context, values by their names, or a whole map of them (only these: what follows a thing could describe it).',
    example: 'passing "item" set to "pen"',
  },
  {
    id: 'openopts',
    makes: 'OpenOpts',
    pass: true,
    pattern: "'having' Settings",
    about: 'Settings a thing is opened with (`with` would read as a filter of what is opened).',
    example: 'having "Device" set to "iPhone 13"',
  },
  {
    id: 'endopts',
    makes: 'EndOpts',
    seq: true,
    pattern: 'EndOpt | EndOpts EndOpt',
    about: 'How a step that ends the test or a flow ends it, in a row.',
    example: 'pass the test anyway without cleanup',
  },
  {
    id: 'endopt.word',
    makes: 'EndOpt',
    pass: true,
    pattern: 'Endoption',
    about: 'One end option.',
    example: 'pass the test anyway',
  },
  {
    id: 'endopt.returning',
    makes: 'EndOpt',
    pattern: "'returning' Text1:returns",
    about: 'What a flow that ends gives back.',
    example: 'returning {{total}}',
  },
  {
    id: 'trackopts',
    makes: 'TrackOpts',
    pass: true,
    pattern: 'Trackoption',
    about: 'What happened to a tracked value.',
    example: 'that was created',
  },
  {
    id: 'shotopts',
    makes: 'ShotOpts',
    pattern: "'reaching' NUMBER:around 'pixels' 'around' 'it'",
    about: 'A margin around what a picture is taken of.',
    example: 'reaching 10 pixels around it',
  },
  // ----- conditions and openers
  {
    id: 'cond.branch',
    makes: 'Cond',
    boundTo: 'condition',
    pattern: '<word> Mode.cond? Checks:checks | <word> Mode.cond? Actor? Action:action Naming?',
    about:
      'A condition that is tried once; an `else` may answer it. An action as the condition may name what it found.',
    example: 'if the "Save" Button is visible',
  },
  {
    id: 'cond.loop',
    makes: 'Cond',
    boundTo: 'condition',
    pattern: '<word> Mode.cond? Checks:checks | <word> Mode.cond? Actor? Action:action',
    about: 'A condition that is tried again and again; no `else` answers it.',
    example: 'until {{count}} is greater than 5',
  },
  {
    id: 'opener',
    makes: 'Opener',
    run: true,
    implied: { is: 'noun.ref', word: 'anything' },
    pattern: 'Filter:first Naming? | Filter:first Links:links Naming?',
    about:
      'A filter with nothing before it: it describes anything, and sets the scene for what follows. Over several (`in every Row, …`) what follows is done in each; a count says how many there are (`in exactly 3 Rows, …`), and `any` takes each there is.',
    example: 'in the Table and above the Footer, click the Link',
  },
  {
    id: 'opener.hood',
    makes: 'Opener',
    pattern: "'under' 'the' 'hood'",
    about:
      'What follows is found and done under the hood: by what the page is made of, not only by what a person sees (CS 27).',
    example: 'under the hood, click the "b2" Checkbox',
  },
  {
    id: 'opener.times',
    makes: 'Opener',
    pattern: "NUMBER:count 'times'",
    about: 'Does what follows that many times.',
    example: '3 times: click the "Add" Button',
  },

  // ----- checks and claims
  {
    id: 'check.bare',
    makes: 'Checks',
    pattern: 'Anys:subject',
    about: 'A check with no claim: the thing is there, in the number its how-many word asks for.',
    example: 'ensure no "Error" Text',
  },
  {
    id: 'checks',
    makes: 'Checks',
    list: { join: 'Item', comma: 'only' },
    pattern: 'Check',
    about: 'Several checks in one step: each new one comes after a comma and `and` or `or`.',
    example: 'ensure exactly 3 Rows exist, and every Row is checked',
  },
  {
    id: 'check',
    makes: 'Check',
    pattern: 'Anys:subject Claims:claims',
    about: 'What is checked and what is claimed about it.',
    example: 'the Row is checked',
  },
  {
    id: 'claims',
    makes: 'Claims',
    list: { join: 'Claim', comma: 'never' },
    pattern: 'Claim',
    about: 'Several claims about the same subject, joined by `and` or by `or`, with no comma.',
    example: 'contains "Dan" and is enabled',
  },
  {
    id: 'claim',
    makes: 'Claim',
    pass: true,
    pattern: 'ClaimCores',
    about: 'A claim at the top of a check: its object may be a list, and each item may be described.',
    example: 'contains a number or a date',
  },
  {
    id: 'claim.group',
    makes: 'Claim',
    pattern: "'(' Claims:group ')'",
    about: 'A group of claims: read first, then treated as one claim.',
    example: '(contains "A" or contains "B") and is enabled',
  },
  {
    id: 'claim.state',
    shapes: ['1', 's'],
    makes: 'ClaimCore@',
    pattern: 'Is:tense States:states | Is:tense Not StateItem:states',
    about: 'Claims a state, or several joined by `and` or `or`.',
    example: 'is checked and enabled',
  },
  {
    id: 'claim.state.where',
    makes: 'ClaimCores',
    pattern: 'Is:tense States:states Filter:where | Is:tense Not StateItem:states Filter:where',
    about:
      'A state claimed, and where or when: a claim with no object may end with one filter, which narrows the claim.',
    example: 'was displayed in the last 5 seconds',
  },
  {
    id: 'claim.state.when',
    makes: 'ClaimCores',
    pattern:
      "Is:tense States:states Filter:where 'in' NounW:when | Is:tense Not StateItem:states Filter:where 'in' NounW:when",
    about: 'A state claimed in a place, with the time it looks back over.',
    example: 'was displayed in the Table in the last 5 seconds',
  },
  {
    id: 'claim.is',
    adverbOn: 'comparison',
    shapes: ['1', 's'],
    makes: 'ClaimCore@',
    pattern: 'Is:tense Not? Adverb? Same@:what',
    about: 'Claims what it is: a written or stored value, or a noun with `the`, `a` or `an` in front.',
    example: 'is a number',
  },
  {
    id: 'same.noun',
    makes: 'SameN',
    pass: true,
    pattern: 'Group | Pronoun | NounOf | NounA | NounAP',
    about: 'A noun a thing can be said to be.',
    example: 'ensure the Active Element is the "Email" Textbox',
  },
  {
    id: 'same.one',
    makes: 'Same1',
    pass: true,
    pattern: 'SameN | Lit | Ref | SameSum',
    about: 'What a thing can be said to be: one, bare.',
    example: 'ensure the "Total" Text is "$40"',
  },
  {
    id: 'same',
    makes: 'Same',
    run: true,
    pattern: 'Same1:head | SameN:head Links:links',
    about: 'What a thing can be said to be, and what describes it.',
    example: 'ensure the Active Element is the "Email" Textbox in the Dialog',
  },
  {
    id: 'same.when',
    makes: 'Same',
    pattern: "SameSum:head 'in' NounW:when",
    about: 'The same of what is read off a thing with an amount added to it.',
    example: 'ensure the "Due" Cell date was the "Start" Cell date plus 3 days in the last 5 seconds',
  },
  {
    id: 'value.when',
    makes: '@',
    shapes: ['Same', 'Any', 'Value'],
    pattern: "Lit:head 'in' NounW:when | Ref:head 'in' NounW:when",
    about: 'A written or stored value a claim that looks back is about, and the time it looks back over.',
    example: 'ensure the "State" Cell was "Saving" in the last 5 seconds',
  },
  {
    id: 'sames',
    makes: 'Sames',
    list: { join: 'Item', comma: 'never' },
    pattern: 'Same',
    about: 'What a thing can be said to be: one or several, joined by `and` or by `or`.',
    example: 'ensure the "Status" Text is "Open" or "Pending"',
  },
  {
    id: 'noun.a',
    makes: 'NounA',
    opens: true,
    pattern:
      'Article:det Core | Article:det Position? ValueType:type | [many] Article:det Position? ValueType.many:type',
    about: 'A noun with the plain how-many in front: the only kind `is` takes.',
    example: 'is the 2nd checked Row',
  },
  {
    id: 'noun.a.part',
    makes: 'NounAP',
    opens: true,
    pattern: 'Article:det Core Parts:parts',
    about: 'What is read off a thing, after `is`: what its value is compared with.',
    example: `is the 2nd Row's label`,
  },
  {
    id: 'states',
    makes: 'States',
    list: { join: 'State', comma: 'never' },
    pattern: 'StateItem',
    about: 'States joined by `and` or by `or`: one joiner in a list, and a group to mix them.',
    example: 'visible and (checked or enabled)',
  },
  {
    id: 'state.one',
    makes: 'StateItem',
    pass: true,
    pattern: 'State',
    about: 'One state.',
    example: 'ensure the "Pay" Button is enabled',
  },
  {
    id: 'state.group',
    makes: 'StateItem',
    pattern: "'(' States:group ')'",
    about: 'A group of states: read first, then treated as one state.',
    example: '(checked or enabled)',
  },
  {
    id: 'is',
    makes: 'Is',
    pattern: '[now] Be.now:skip | [past] Be.past:skip',
    about: 'The linking word, in the present or the past.',
    example: 'ensure the "Pay" Button was enabled',
  },
  {
    id: 'dont',
    makes: 'Dont',
    pattern: "[now] Do.now:skip 'not' | [past] Do.past:skip 'not'",
    about: '`not` in front of a claim verb, in the present or the past.',
    example: 'ensure the Row does not contain "Ada"',
  },
  {
    id: 'not',
    makes: 'Not',
    pattern: "'not'",
    about: 'Plain not.',
    example: 'ensure the "Pay" Button is not enabled',
  },

  // ----- the predicate families: one pairing, in every position it can stand
  {
    id: 'relation.claim',
    adverbOn: 'relation',
    shapes: ['1', 's'],
    family: 'relation',
    makes: 'ClaimCore@',
    boundTo: 'relation',
    choices: { Obj: OBJ },
    pattern: 'Is:tense Not? Adverb? <word> {Obj/@}',
    about: 'A relation as a claim: `is` in front of it.',
    example: 'is in the Table',
  },
  {
    id: 'relation.filter',
    family: 'relation',
    makes: 'Filter',
    boundTo: 'relation',
    choices: { Obj: OBJ },
    pattern: 'Not? <word> {Obj/1}',
    about: 'A relation as a filter: right after the noun.',
    example: 'the Row in the Table',
  },
  {
    id: 'span.claim',
    shapes: ['1', 's'],
    family: 'span',
    makes: 'ClaimCore@',
    boundTo: 'relation',
    choices: { Obj: OBJ },
    pattern: 'Is:tense Not? <word> {Obj/1:from} and~Item {Obj/1:to}',
    about: 'A relation between two ends, as a claim.',
    example: 'is between 3 and 5',
  },
  {
    id: 'span.when',
    shapes: ['s'],
    family: 'span',
    makes: 'ClaimCore@',
    boundTo: 'relation',
    choices: { Obj: OBJ },
    pattern: "Is:tense Not? <word> {Obj/1:from} and~Item {Obj/1:to} 'in' NounW:when",
    about: 'The same with the time it looks back over.',
    example: 'was between 3 and 5 in the last minute',
  },
  {
    id: 'span.filter',
    family: 'span',
    makes: 'Filter',
    boundTo: 'relation',
    choices: { Obj: OBJ },
    pattern: 'Not? <word> {Obj/1:from} and~Item {Obj/1:to}',
    about: 'A relation between two ends, as a filter.',
    example: 'the Row between the Header and the Footer',
  },
  {
    id: 'claimverb.claim',
    adverbOn: 'comparison',
    shapes: ['1', 's'],
    family: 'claimverb',
    makes: 'ClaimCore@',
    boundTo: 'claimverb',
    choices: { Obj: OBJ },
    pattern:
      '[now] Adverb? <one> {Obj/@} | [now] Adverb? <many> {Obj/@} | [not] Dont:tense Adverb? <many> {Obj/@} | [past] Adverb? <past> {Obj/@}',
    about: 'A claim verb and its object, in each of its forms.',
    example: 'contains "Dan"',
  },
  {
    id: 'claimverb.filter',
    family: 'claimverb',
    makes: 'Filter',
    boundTo: 'claimverb',
    choices: { Obj: OBJ },
    pattern: 'Not? <ing> {Obj/1}',
    about: 'A claim verb as a filter: its -ing form right after the noun.',
    example: 'the Row containing "Dan"',
  },
  {
    id: 'alone.claim',
    shapes: ['1', 's'],
    family: 'alone',
    makes: 'ClaimCore@',
    boundTo: 'claimverb',
    pattern: '[now] <one> | [now] <many> | [not] Dont:tense <many> | [past] <past>',
    about: 'A claim verb that takes no object.',
    example: 'exists',
  },
  {
    id: 'alone.claim.where',
    makes: 'ClaimCores',
    family: 'alone',
    boundTo: 'claimverb',
    pattern:
      '[now] <one> Filter:where | [now] <many> Filter:where | [not] Dont:tense <many> Filter:where | [past] <past> Filter:where',
    about: 'A claim verb with no object, and where or when.',
    example: 'exists in the Table',
  },
  {
    id: 'alone.claim.when',
    makes: 'ClaimCores',
    family: 'alone',
    boundTo: 'claimverb',
    pattern:
      "[not] Dont:tense <many> Filter:where 'in' NounW:when | [past] <past> Filter:where 'in' NounW:when",
    about: 'A claim verb with no object and where it holds, with the time it looks back over.',
    example: 'existed in the Table in the last 5 seconds',
  },
  {
    id: 'alone.filter',
    family: 'alone',
    makes: 'Filter',
    boundTo: 'claimverb',
    pattern: 'Not? <ing>',
    about: 'A claim verb with no object, as a filter.',
    example: 'the Rows existing',
  },
  {
    id: 'order.claim',
    adverbOn: 'comparison',
    shapes: ['1', 's'],
    family: 'order',
    makes: 'ClaimCore@',
    boundTo: 'order',
    pattern: 'Is:tense Not? Adverb? <word> Value@:obj',
    about: 'An ordering as a claim about a value.',
    example: 'is greater than 5',
  },
  {
    id: 'order.count',
    family: 'order',
    makes: 'Det',
    boundTo: 'order',
    pattern: '<count> NUMBER:count',
    about: 'An ordering as a how-many: in front of a number of things.',
    example: 'at least 3 Rows',
  },
  {
    id: 'order.of',
    family: 'order',
    makes: 'QuantOf',
    boundTo: 'order',
    pattern: '<count> COUNTOF:count',
    about: 'An ordering as a how-many of a set.',
    example: 'at least 2 of the Rows',
  },
  {
    id: 'naming',
    makes: 'Naming',
    pattern: "'as' TEXT:name",
    about: 'Gives what stands before it a name, for the rest of the line and the lines under it.',
    example: 'for every Row as "r":',
  },

  // ----- runs: a noun and what describes it
  {
    id: 'links',
    makes: 'Links',
    seq: true,
    pattern: 'Link | Links Link',
    about: 'What follows a noun, in order.',
    example: 'click the Checkbox in the Row containing "Ada"',
  },
  {
    id: 'link.next',
    makes: 'Link',
    attach: 'nearest',
    pattern: 'Filter:what',
    about: 'A filter with nothing in front of it describes the nearest noun before it.',
    example: 'the Row with a Cell containing "A" with a Button',
  },
  {
    id: 'link.and',
    makes: 'Link',
    attach: 'first',
    pattern: '&~Filter Filter:what',
    about:
      'A filter after `and` or `or` goes back to the first noun of the phrase. One joiner for all that describes one noun.',
    example: 'the Row with a Cell containing "A" and with a Button',
  },
  {
    id: 'link.that',
    makes: 'Link',
    attach: 'nearest',
    pattern: 'That:what',
    about: 'A that-clause describes the nearest noun before it.',
    example: 'the Checkbox that is checked',
  },
  {
    id: 'link.andthat',
    makes: 'Link',
    attach: 'like',
    like: ['link.that', 'link.andthat'],
    miss: '`and that` needs a `that` before it: it describes the same thing',
    pattern: '&~That That:what',
    about: '`and that` or `or that` describes the same noun as the `that` before it.',
    example: 'a Cell that contains "A" and that contains "B"',
  },
  {
    id: 'that',
    makes: 'That',
    pattern: "'that' ClaimCore1:claim",
    about: 'A claim used as a filter. Its object is one thing or value, never a list.',
    example: 'that is checked',
  },
  {
    id: 'whose',
    makes: 'That',
    pattern: "'whose' Name:name? MEMBER:member Parts:parts? ClaimCore1:claim",
    about: 'A claim about a member, used as a filter on what has it.',
    example: 'whose label is "Name"',
  },

  // ----- slots: what a word may take (thing, value, either), in the shape the template asks for
  {
    id: 'thing.noun',
    makes: '@ThingN',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@NounT | @NounOf | @Group | Pronoun',
    about: 'A thing named by a noun: it can be described.',
    example: 'click the "Save" Button',
  },
  {
    id: 'thing.selector',
    makes: '@NounT',
    shapes: ['', 'Act'],
    pattern: "'the' SELECTOR:selector",
    about: "A thing found by a named selector of the project's (under the hood).",
    example: 'the @ui.nameBox',
  },
  {
    id: 'value.noun',
    makes: 'ValueN',
    pass: true,
    pattern: 'NounP | NounV | Group',
    about: 'A value named by a noun: it can be described.',
    example: 'ensure the "Name" Textbox value is "Ada"',
  },
  {
    id: 'any.noun',
    makes: '@AnyN',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@NounT | @NounOf | @Group | Pronoun | @NounP | @NounV',
    about: 'A thing or a value named by a noun.',
    example: 'ensure the "Basket" Section contains the "Red Shoes" Text',
  },
  {
    id: 'thing.one',
    makes: '@Thing1',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@ThingN | Ref',
    about: 'One thing, bare.',
    example: 'click {{saveButton}}',
  },
  {
    id: 'value.one',
    makes: 'Value1',
    pass: true,
    pattern: 'ValueN | Lit | Ref | NounW | NounSum | BackValue',
    about: 'One value, bare.',
    example: 'enter "Ada" into the "Name" Textbox',
  },
  {
    id: 'value.back',
    makes: 'BackValue',
    pattern: 'Reference.value:word',
    about:
      'A word that points back, where a value stands: the value the phrase before gave, or that of the thing it was on.',
    example: 'get the "Total" Text, then enter it into the "Amount" Textbox',
  },
  {
    id: 'any.one',
    makes: '@Any1',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@AnyN | Lit | Ref | @NounW | @NounSum',
    about: 'One thing or value, bare.',
    example: 'ensure "{{total}}" equals "$40"',
  },
  {
    id: 'text.one',
    makes: 'Text1',
    pass: true,
    pattern: 'Lit | Ref | BackValue',
    about: 'One written value or stored value, or what the phrase before gave.',
    example: 'run "{{flow}}"',
  },
  {
    id: 'thing',
    makes: '@Thing',
    shapes: ['', 'Act'],
    run: true,
    pattern: '@Thing1:head | @ThingN:head Links:links',
    about: 'One thing and what describes it.',
    example: 'click the Checkbox in the Row containing "Ada"',
  },
  {
    id: 'value',
    makes: 'Value',
    run: true,
    pattern: 'Value1:head | ValueN:head Links:links',
    about: 'One value and what describes it.',
    example: 'ensure the "Name" Textbox value contains "Ada"',
  },
  {
    id: 'any',
    makes: '@Any',
    shapes: ['', 'Act'],
    run: true,
    pattern: '@Any1:head | @AnyN:head Links:links',
    about: 'One thing or value and what describes it.',
    example: 'ensure the "Basket" Section contains "Red Shoes"',
  },
  {
    id: 'things',
    makes: '@Things',
    shapes: ['', 'Act'],
    list: { join: 'Item', comma: 'never' },
    pattern: '@Thing',
    about: 'Things joined by `and` or by `or`.',
    example: 'the "Save" Button and the "Cancel" Button',
  },
  {
    id: 'values',
    makes: 'Values',
    list: { join: 'Item', comma: 'never' },
    pattern: 'Value',
    about: 'Values joined by `and` or by `or`.',
    example: 'select "Red" and "Blue" from the "Colours" Listbox',
  },
  {
    id: 'anys',
    makes: '@Anys',
    shapes: ['', 'Act'],
    list: { join: 'Item', comma: 'never' },
    pattern: '@Any',
    about: 'Things or values joined by `and` or by `or`.',
    example: 'ensure the Row contains "Ada" and "Lovelace"',
  },
  {
    id: 'texts',
    makes: 'Texts',
    list: { join: 'Item', comma: 'never' },
    pattern: 'Text1',
    about: 'Written values joined by `and` or by `or`.',
    example: '"Red" and "Blue"',
  },

  // ----- nouns
  {
    id: 'noun.core',
    makes: 'Core',
    inline: true,
    pattern: 'Position? FrontStates:states? ValueType:kind? Name? TYPE:type PICK:pick? Within?',
    about:
      'What a noun is made of after its how-many: a place, states, the kind of value it holds, its name, its type, a pick by number, and a margin on its count.',
    example: 'click the 2nd enabled "Edit" Button #1',
  },
  {
    id: 'within',
    makes: 'Within',
    pattern: "'within' NUMBER:by",
    about: 'How far off a count may be: a number of things.',
    example: 'exactly 3 Rows within 1',
  },
  {
    id: 'noun.thing',
    makes: '@NounT',
    shapes: ['', 'Act'],
    opens: true,
    pattern: '@Det:det Core | Name? TYPE:type PICK:pick?',
    about:
      'A thing: how many, which place, its states, the kind of value it holds, its name, its type, and a pick by number. Where it is acted on, its how-many word is one an action takes.',
    example: 'the 2nd checked "Save" Button',
  },
  {
    id: 'noun.part',
    makes: '@NounP',
    shapes: ['', 'Act'],
    pattern: '@NounT:of Parts:parts | @Group:of Parts:parts | Pronoun:of Parts:parts',
    about:
      'What is read off a thing: a member after a possessive, or a value type right after the noun, which converts the thing to it. What follows describes the thing, not what is read.',
    example: "the Row's label",
  },
  {
    id: 'noun.its',
    makes: '@NounP',
    shapes: ['', 'Act'],
    pattern:
      "[one] 'its' Name:name? MEMBER:member Parts:parts? | [many] 'their' Name:name? MEMBER:member Parts:parts?",
    about: 'A member of what the lines above are about: of `it`, or of each of `them`.',
    example: 'click the Row, then ensure its label is "Ada"',
  },
  {
    id: 'noun.member',
    makes: '@NounV',
    shapes: ['', 'Act'],
    opens: true,
    pattern: '@Det:det Name:name? MEMBER:member',
    about:
      'A member with nothing named that has it: that of the one thing it is a part of (the Page has a title).',
    example: 'ensure the title is "Checkout"',
  },
  {
    id: 'noun.value',
    makes: '@NounV',
    shapes: ['', 'Act'],
    opens: true,
    pattern:
      '@Det:det Position? ValueType:type | [many] @Det:det Position? ValueType.many:type | @Det:det Name ValueType:type',
    about:
      'A value named by its kind, with its name in front when it has one; with a place or several, those found in what follows `in`.',
    example: 'save the first zip-code in "{{address}}" as "zip"',
  },
  {
    id: 'noun.window',
    makes: '@NounW',
    shapes: ['', 'Act'],
    pattern: '@Det:det Position Unit:unit | @Det:det Position Unit.many:unit',
    about: 'A stretch of time, named like a noun: `in` narrows over time as it does over place.',
    example: 'in the last 5 seconds',
  },
  {
    id: 'noun.of',
    makes: '@NounOf',
    shapes: ['', 'Act'],
    opens: true,
    pattern: '@QuantOf:det OfBase:of',
    about: 'So many of a set.',
    example: 'none of the Rows',
  },
  {
    id: 'noun.group',
    makes: '@Group',
    shapes: ['', 'Act'],
    opens: true,
    pattern: "'(' @Anys:group ')'",
    about:
      'A group: read first, then treated as one piece. Its how-many words are those of what it stands in: a plain number where something is acted on, a count word where something is asked.',
    example: '(the 2nd Row) containing "A"',
  },
  {
    id: 'noun.ref',
    makes: 'Pronoun',
    opens: true,
    pattern: 'Reference:word',
    about: 'A word that points back, or stands for anything.',
    example: 'click it',
  },
  {
    id: 'of.base',
    makes: 'OfBase',
    pass: true,
    pattern: 'NounT | Group | Ref | Pronoun',
    about: 'The set that `of` takes from.',
    example: 'click all of the Rows containing "Ada"',
  },
  {
    id: 'of.quant',
    makes: 'QuantOf',
    pattern: "Quantifier.group:word 'of'",
    about: 'A how-many word in its form in front of `of`, where something is asked.',
    example: 'none of the Rows',
  },
  {
    id: 'of.quant.act',
    makes: 'ActQuantOf',
    pattern: "Quantifier.actof:word 'of'",
    about: 'A how-many word in its form in front of `of`, in front of what an action acts on.',
    example: 'click all of the Rows',
  },
  {
    id: 'of.number',
    makes: 'ActQuantOf',
    pattern: 'COUNTOF:count',
    about: 'A plain number of a set to act on. A number right before `of` always counts.',
    example: 'click 2 of the Rows',
  },
  {
    id: 'det.article',
    makes: '@Det',
    shapes: ['', 'Act'],
    pass: true,
    pattern: 'Article',
    about: 'The plain how-many.',
    example: 'click a Row containing "Ada"',
  },
  {
    id: 'det.quant',
    makes: 'Det',
    pass: true,
    pattern: 'Quantifier',
    about: 'A how-many word, where something is asked: in a check or a filter.',
    example: 'ensure every Checkbox is checked',
  },
  {
    id: 'det.quant.act',
    makes: 'ActDet',
    pass: true,
    pattern: 'Quantifier.act',
    about: 'A how-many word in front of what an action acts on.',
    example: 'click every Button',
  },
  {
    id: 'det.number',
    makes: 'ActDet',
    pattern: 'NUMBER:count',
    about:
      'A plain number of things to act on: the first that many found. In a check or a filter the count word is written (`exactly 3`, `at least 3`).',
    example: 'click 3 Buttons',
  },
  {
    id: 'det.only',
    makes: '@Det',
    shapes: ['', 'Act'],
    pattern: "'the' 'only' | 'the' 'only' NUMBER:count",
    about: 'These and no others.',
    example: 'the only 3 Rows',
  },
  {
    id: 'position.nth',
    makes: 'Position',
    pattern:
      "ORDINAL:nth | [fromlast] ORDINAL:nth 'from' 'last' | [range] ORDINAL:from 'to' ORDINAL:to | [tolast] ORDINAL:from 'to' 'last' | [tofromlast] ORDINAL:from 'to' ORDINAL:to 'from' 'last'",
    about:
      'A place by number, from the start or from the end, or a range of places (`the 2nd to last Rows`: from the 2nd to the last).',
    example: 'the 2nd from last Row',
  },
  {
    id: 'position.end',
    makes: 'Position',
    pattern: 'Position.word:word | Position.word:word NUMBER:count',
    about: 'The first or the last, or so many of them.',
    example: 'the first 3 Rows',
  },
  {
    id: 'front.states',
    makes: 'FrontStates',
    seq: true,
    pattern: 'State | FrontStates State',
    about: 'States in front of a noun.',
    example: 'click the 1st enabled visible Button',
  },
  {
    id: 'name',
    makes: 'Name',
    pass: true,
    pattern: 'TEXT | PATTERN | VALUE | REF | SLOT',
    about: 'The name of a thing, in front of its type.',
    example: 'click the "Save" Button',
  },
  {
    id: 'parts',
    makes: 'Parts',
    seq: true,
    pattern: 'Part | Parts Part',
    about: 'Parts read one after another.',
    example: "the Row address's zip",
  },
  {
    id: 'part',
    makes: 'Part',
    pattern: 'ValueType:type | [many] ValueType.many:type | DOTTED:dotted',
    about: 'What stands before it, converted to a value type, or what is stored in it under a name.',
    example: 'the "Total" Cell money',
  },
  {
    id: 'part.member',
    makes: 'Part',
    pattern: 'POSSESSIVE:skip Name:name? MEMBER:member',
    about: 'A member of what stands before it, with a name in front when it takes one.',
    example: `the Link's "href" attribute`,
  },

  // ----- values
  {
    id: 'lit.quoted',
    makes: 'Quoted',
    pass: true,
    pattern: 'TEXT | VALUE | PATTERN',
    about: 'A value written out in quotes or slashes.',
    example: 'enter "Ada" into the "Name" Textbox',
  },
  {
    id: 'lit.plain',
    makes: 'Lit0',
    pass: true,
    pattern: 'Quoted | NUMBER',
    about: 'A value written out.',
    example: 'scroll down by 600',
  },
  {
    id: 'lit',
    makes: 'Lit',
    pass: true,
    pattern: 'Lit0 | LitSum',
    about: 'A written value, as it is, or with an amount added to it.',
    example: 'ensure the "Total" Text equals "$40"',
  },
  {
    id: 'lit.within',
    makes: 'Lit',
    pattern:
      "Lit0:value 'within' Lit0:by | Ref:value 'within' Lit0:by | LitSum:value 'within' Lit0:by | Lit0:value 'within' SLOT:by | Ref:value 'within' SLOT:by | LitSum:value 'within' SLOT:by",
    about:
      'A value with a margin: how far off what is compared with it may be. The margin stands right after the value.',
    example: 'equals 5 within 1',
  },
  {
    id: 'lit.typed',
    makes: 'Lit0',
    pattern: 'Quoted:of Parts:parts',
    about: 'A written value read as a kind of value.',
    example: '"hunter2" mask',
  },
  {
    id: 'lit.amount',
    makes: 'Lit0',
    pattern: 'NUMBER:count Unit:unit | NUMBER:count Unit.many:unit',
    about: 'An amount of time.',
    example: '30 seconds',
  },
  {
    id: 'lit.measure',
    makes: 'Lit0',
    pattern: 'NUMBER:count Measure:unit | NUMBER:count Measure.many:unit',
    about: 'An amount in a unit of its kind of value: a size, a length, a share, money, or months and years.',
    example: '2 megabytes',
  },
  {
    id: 'lit.about',
    makes: 'Lit',
    pattern: "'about' Lit0:value | 'about' Ref:value | 'about' LitSum:value",
    about:
      'A value compared loosely by its kind: as near to it as the kind allows (5% of a number, five minutes of a time).',
    example: 'is about 10',
  },
  {
    id: 'sum',
    makes: '@Sum',
    shapes: ['Lit', 'Noun', 'ActNoun', 'Same'],
    pattern: '@Whole:of Adds:adds',
    about:
      'A value with amounts added to it and taken from it, left to right: written, stored or read off a thing, never the thing itself. What comes of it is of its kind.',
    example: 'set "deadline" to "{{shipped}}" date plus 3 days',
  },
  {
    id: 'sum.lit',
    makes: 'LitWhole',
    pass: true,
    pattern: 'Lit0 | Ref',
    about: 'What an amount is added to: a written or a stored value.',
    example: 'ensure "{{shipped}}" date plus 3 days is before "{{due}}" date',
  },
  {
    id: 'sum.noun',
    makes: '@NounWhole',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@NounP | @Group | Pronoun',
    about:
      'What an amount is added to: what is read off a thing, what stands in parentheses, or what the phrase before gave.',
    example: 'ensure the "Due" Cell date plus 3 days is after "{{today}}" date',
  },
  {
    id: 'sum.same',
    makes: 'SameWhole',
    pass: true,
    pattern: 'NounAP | Group',
    about: 'The same, after `is`.',
    example: 'ensure the "Due" Cell date is the "Start" Cell date plus 3 days',
  },
  {
    id: 'adds',
    makes: 'Adds',
    seq: true,
    pattern: 'Add | Adds Add',
    about: 'What is added and taken away, in order.',
    example: 'log "{{shipped}}" date plus 3 days minus 2 hours',
  },
  {
    id: 'add',
    makes: 'Add',
    pattern: "[plus] 'plus' Amount:by | [minus] 'minus' Amount:by",
    about: 'One amount added, or taken away.',
    example: 'log "{{total}}" money minus 5 dollars',
  },
  {
    id: 'amount',
    makes: 'Amount',
    pass: true,
    pattern: 'Lit0 | Ref | NounP | Group | Pronoun',
    about:
      'What is added or taken away: a written or a stored value, what is read off a thing, what stands in parentheses, or what the phrase before gave.',
    example: 'ensure the "Total" Cell money is the "Price" Cell money plus the "Tax" Cell money',
  },
  {
    id: 'ref',
    makes: 'Ref',
    pass: true,
    pattern: 'REF',
    about: 'A stored value or thing.',
    example: 'enter "{{order.id}}" into the "Search" Textbox',
  },
  {
    id: 'ref.typed',
    makes: 'Ref',
    pattern: 'REF:of Parts:parts | SLOT:of Parts:parts',
    about: 'A stored value read as a kind of value, or one of its members.',
    example: '{{a}} number',
  },
  {
    id: 'ref.slot',
    makes: 'Ref',
    pass: true,
    pattern: 'SLOT',
    about:
      'A slot: a stored value or thing whose kind the line says, checked against what fills it when its phrase runs. A slot for a word is filled before the line is read, and is that word.',
    example: `click 'Button/Link: {{target}}'`,
  },
];

// ---------- words ----------

const word = (kind: string, key: string, extra: Partial<WordDef> = {}): WordDef => ({ key, kind, ...extra });
/**
 * Several words made alike, each on its own line with its explanation, its example and the facts
 * that are its own (the tag it needs, its opposite, the tags it carries beside its group's).
 */
const explained = (
  table: Record<string, [string, string, Partial<WordDef>?]>,
  make: (key: string) => WordDef,
): WordDef[] =>
  Object.entries(table).map(([key, [about, example, own]]) => {
    const made = make(key);
    const tags = [...(made.tags ?? []), ...(own?.tags ?? [])];
    return { ...made, ...own, ...(tags.length ? { tags } : {}), about, example };
  });
/** In an action a thing is what is acted on: its how-many word is one an action takes. */
const act = (x: string): string => (x === 'Thing' || x === 'Any' ? `Act${x}` : x);
const does = (obj: string): Use => ({ template: 'action.do', accepts: { Obj: act(obj) } });
const puts = (a: string, link: string, b: string): Use => ({
  template: 'action.put',
  accepts: { A: act(a), B: act(b) },
  words: { link },
});
const maybePuts = (a: string, link: string, b: string): Use => ({
  template: 'action.put.optional',
  accepts: { A: act(a), B: act(b) },
  words: { link },
});
/** A word's tags: its group first, then what else it carries. */
const tagged = (group: string, extra: Partial<WordDef>): string[] => [group, ...(extra.tags ?? [])];
const verb = (key: string, uses: Use[], group: string, extra: Partial<WordDef> = {}): WordDef =>
  word('verb', key, { uses, ...extra, tags: tagged(group, extra) });
const rel = (key: string, obj: string, group: string, extra: Partial<WordDef> = {}): WordDef =>
  word('relation', key, {
    uses: [{ template: 'relation', accepts: { Obj: obj } }],
    ...extra,
    tags: tagged(group, extra),
  });
const claimVerb = (key: string, obj: string, group: string, extra: Partial<WordDef> = {}): WordDef =>
  word('claimverb', key, {
    uses: [{ template: 'claimverb', accepts: { Obj: obj } }],
    ...extra,
    tags: tagged(group, extra),
  });
/** What a step gives back when its verb acts on an element: the element, with these fields of it. */
const element = (...fields: string[]): WordDef['gives'] => ({
  shape: 'the element',
  fields: ['name', 'role', ...fields],
});
/** What a step gives back when its verb goes somewhere: the address it ends at. */
const ADDRESS: WordDef['gives'] = { shape: 'the address', fields: ['url', 'title'] };
/** A verb that moves nothing on the page but the mouse. */
const MOUSE_ONLY: WordDef['gives'] = { shape: 'nothing: the mouse moves' };

/**
 * What a value type of the lexicon needs of its own as a word, beside what its definition there says
 * (its explanation, the type it is a variant of, its tags): its plural, and an example of it in a step.
 */
const VALUE_WORDS: Record<string, Partial<WordDef>> = {
  data: { example: 'save the "users" data as "users"' },
  value: { example: 'ensure the "Name" Textbox value is "Ada"', forms: { many: 'values' } },
  content: { example: 'log the "Terms" Section content' },
  text: { example: 'save the "Total" Cell text as "total"' },
  lowercase: { example: 'ensure the "Code" Text lowercase is "a-1"' },
  uppercase: { example: 'ensure the "Code" Text uppercase is "A-1"' },
  boolean: { example: 'ensure "{{done}}" boolean is "yes"' },
  regex: { example: 'ensure the "Order" Text equals /R-\\d+/' },
  duration: { example: 'ensure the "Wait" Text duration is less than 30 seconds' },
  date: { example: 'ensure "{{shipped}}" date is before "{{due}}" date' },
  structure: { example: 'save "{{reply}}" structure as "order"' },
  json: { example: 'save "{{reply}}" json as "order"' },
  yaml: { example: 'save "{{reply}}" yaml as "order"' },
  xml: { example: 'save "{{reply}}" xml as "order"' },
  raw: { example: 'log the "Notes" Textarea raw' },
  mask: { example: 'save "{{token}}" mask as "token"' },
  key: { example: 'log the "order" key' },
  resolve: { example: 'log "{{price}}" resolve' },
  unmask: { example: 'enter "{{token}}" unmask into the "Token" Textbox' },
};
/** The value types with a plural in use (`the last 2 emails in …`, `the Rows' numbers`), by the usual rules. */
const COUNTED = new Set(
  'number, integer, date, iso-date, minute-time, color-name, percentage, size, length, email, url, path, phone, address, loose-address, calendar-span, zip-code, uuid, color, duration'.split(
    ', ',
  ),
);
/** The lexicon's value types as words of the grammar. */
const valueTypeWords = (): WordDef[] =>
  shippedValueTypes().map(({ name, of, tags, members }) =>
    word('valuetype', name, {
      ...(COUNTED.has(name) ? { forms: { many: makeForm(name, 'plural') as string } } : {}),
      ...VALUE_WORDS[name],
      ...(of ? { variantOf: of } : {}),
      ...(tags.length ? { tags } : {}),
      ...(Object.keys(members).length ? { has: kindsOf(members) } : {}),
    }),
  );

/** Members as a type's word carries them: each name with the kind of value it is (a list is a structure). */
export function kindsOf(members: Record<string, MemberDef>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(members).map(([name, m]) => [name, m.several ? 'structure' : (m.kind ?? 'data')]),
  );
}

/**
 * The members several types define, as the words of their one kind: each name once, with what it is
 * (of each type that says it another way), an example, and its two forms.
 */
export function memberWords(
  types: { name: string; members?: Record<string, MemberDef>; value?: true }[],
): WordDef[] {
  const by = new Map<string, { of: string; def: MemberDef; value?: true }[]>();
  const outside = Object.entries(OUTSIDE_MEMBERS).map(([name, members]) => ({
    name,
    members,
    value: undefined,
  }));
  // What every element has is told as an Element's.
  const first = [...types].sort((a, b) => Number(b.name === 'Element') - Number(a.name === 'Element'));
  for (const { name, members, value } of [...first, ...outside])
    for (const [member, def] of Object.entries(members ?? {})) {
      const had = by.get(member) ?? [];
      // A type's own members are said where they are defined, not again by each type that is a kind of it.
      if (!had.some((x) => x.def === def || (x.def.about ?? '') === (def.about ?? '')))
        by.set(member, [...had, { of: name, def, ...(value ? { value } : {}) }]);
    }
  return [...by].map(([key, said]) => {
    // A value has one of each of its parts: only a thing's are several (`the Buttons' labels`).
    const things = said.find((x) => !x.value || x.def.plural || x.def.several);
    const many = things && memberForms(key, things.def).many;
    const abouts = said.filter((x) => x.def.about);
    const about =
      abouts.length > 1
        ? abouts.map((x) => `Of ${x.of}: ${x.def.about?.replace(/\.$/, '')}.`).join(' ')
        : abouts[0]?.def.about;
    const example = said.find((x) => x.def.example)?.def.example;
    const { named, whole } = said[0].def;
    const alone = said.find((x) => x.def.alone)?.def.alone;
    const changes = [...new Set(said.flatMap((x) => x.def.changes ?? []))];
    // Where one type's may be changed in fewer ways than another's, each says its own.
    const differs = said.some((x) => (x.def.changes ?? []).length !== changes.length);
    const held = {
      ...(named ? { named } : {}),
      ...(changes.length ? { changes } : {}),
      ...(changes.length && differs
        ? { changesOf: Object.fromEntries(said.map((x) => [x.of, x.def.changes ?? []])) }
        : {}),
      ...(whole ? { whole } : {}),
      ...(alone ? { alone } : {}),
    };
    return word('member', key, {
      ...(many ? { forms: { many } } : {}),
      ...(Object.keys(held).length ? { held } : {}),
      ...(about ? { about } : {}),
      ...(example ? { example } : {}),
    });
  });
}

/** The catalog types the grammar itself relies on: a project may not redefine them. */
const FIXED_TYPES: Record<string, string> = {
  Thing: 'the root of the element types',
  Element: 'the type of anything on a screen',
  'Active Element': 'the one thing that has the focus',
  Loading: 'what the page shows while it is busy',
  'Default Context': 'the context a line starts in',
};

/**
 * An element type as a word of the grammar, PlayBlocks' own and a project's alike: its name, its
 * declared plural, each other name in the one and the many form, and its tags after its group.
 */
export function typeWord(t: TypeNames, group?: string): WordDef {
  return word('type', t.name, {
    forms: t.plural ? { many: t.plural } : undefined,
    aliases: (t.also ?? []).flatMap((text) => [
      { text, role: 'one' },
      { text: makeForm(text, 'plural') as string, role: 'many' },
    ]),
    fixed: FIXED_TYPES[t.name],
    ...(group || t.tags?.length ? { tags: [...(group ? [group] : []), ...(t.tags ?? [])] } : {}),
    ...(t.members ? { has: kindsOf(t.members) } : {}),
  });
}

const LIKENESS: MemberDef = {
  kind: 'percentage',
  about: 'How alike it and the page now are, in percent.',
  example: `ensure the "Checkout" Clip's likeness is at least 95`,
};
/**
 * The members of what a line names outside the page: these types are words of the grammar alone, and
 * the runner reads their members where it keeps them (the browser, the run's record of a step).
 */
const OUTSIDE_MEMBERS: Record<string, Record<string, MemberDef>> = {
  Browser: {
    setting: {
      named: true,
      changes: ['set'],
      about: 'A setting of the browser, by name.',
      example: `set the Browser's "Screen size" setting to "390, 844"`,
    },
    cookie: {
      named: true,
      changes: ['set', 'clear'],
      whole: { clear: 'many' },
      about: 'A cookie of the browser, by name.',
      example: `clear the Browser's "token" cookie`,
    },
    'local-storage': {
      named: true,
      changes: ['set', 'clear'],
      whole: { clear: 'one' },
      about: 'A value the page keeps in its local storage, by name.',
      example: `log the Browser's "cart" local-storage`,
    },
    'session-storage': {
      named: true,
      changes: ['set', 'clear'],
      whole: { clear: 'one' },
      about: 'A value the page keeps in its session storage, by name.',
      example: `log the Browser's "step" session-storage`,
    },
  },
  Step: {
    setting: {
      named: true,
      alone: 'Step',
      changes: ['set', 'clear'],
      about:
        'A setting in force where the line stands, by the name a settings block gives it, a part by its path (`set the "reveal.expand" setting to "true"`). `set` changes it from the line on, to the end of the nearest block around the line that sets it itself, else of the flow or the test; `clear` takes off what a line set.',
      example: 'set the "waitTime" setting to 10 seconds',
    },
    duration: {
      kind: 'duration',
      about: 'How long it has taken, until now while it runs.',
      example: `ensure the "Checkout" Step's duration is less than 30 seconds`,
    },
    round: {
      kind: 'integer',
      about: 'How many times a loop has gone round, this time included.',
      example: `log the Step's round`,
    },
  },
  Request: {
    status: {
      kind: 'integer',
      alone: 'Request',
      named: true,
      about: 'The HTTP status it was answered with.',
      example: 'answer "/api/orders" with a "500" status',
    },
  },
  Clip: { likeness: LIKENESS },
  'Frozen Page': { likeness: LIKENESS },
};
const outside = (type: string): Partial<WordDef> =>
  OUTSIDE_MEMBERS[type] ? { has: kindsOf(OUTSIDE_MEMBERS[type]) } : {};

export const WORDS: WordDef[] = [
  // ----- structure
  word('be', 'is', {
    about:
      'Links a thing to what is claimed about it, and carries the tense; `are`, `was` and `were` are its other forms. `was` asks the claim of the page as it stood at each moment of the time written, or since the step before began; with `not`, it was so at no moment.',
    example: 'ensure the "Save" Button is enabled',
    forms: { past: 'was' },
    aliases: [
      { text: 'are', role: 'now', tags: ['many'] },
      { text: 'were', role: 'past', tags: ['many'] },
    ],
    fixed: 'the linking word of every claim',
  }),
  word('do', 'does', {
    about: 'Carries `not` and the tense in front of a claim verb.',
    example: 'ensure the Row does not contain "Ada"',
    forms: { past: 'did' },
    aliases: [{ text: 'do', role: 'now', tags: ['many'] }],
    fixed: 'carries `not` for every claim verb',
  }),
  word('reference', 'it', {
    about:
      'Points back to the thing the lines above are about; `them` and `they` for several. Where a value stands it is the value the phrase before gave (a get, a save, a run, a call), or that of the thing it was on.',
    example: 'click it',
    forms: { value: 'it' },
    aliases: [
      { text: 'them', role: 'word', tags: ['many'] },
      { text: 'they', role: 'word', tags: ['many', 'subject'] },
      { text: 'them', role: 'value', tags: ['many'] },
    ],
    fixed: 'points back to the thing the lines above are about',
  }),
  word('reference', 'anything', {
    about: 'Names the starting set: whatever is there, before anything narrows it.',
    example: 'ensure anything containing "Error" is hidden',
    fixed: 'names the starting set',
  }),

  // ----- grammar words
  word('mode', 'ensure', {
    about: 'The step must hold: when it fails, the test stops. A step with no mode word is an `ensure`.',
    example: 'ensure the "Total" Text is "$40"',
  }),
  word('mode', 'verify', {
    about: 'The step should hold: when it fails, the failure is noted and the test goes on.',
    example: 'verify the "Total" Text is "$40"',
    forms: { cond: 'verified' },
  }),
  word('mode', 'try', {
    about: 'The step may fail: a failure is noted quietly and the test goes on.',
    example: 'try click the "Accept cookies" Button',
    forms: { cond: 'able to' },
  }),
  word('actor', 'I', {
    about: 'The person running the test does the step, and is no user of the project.',
    example: 'I click the "Save" Button',
    uses: [{ template: 'actor.self' }],
  }),
  word('actor', 'User', {
    about:
      'A user of the project does the step, and acts for the rest of the group the line is in: `User "Ada" clicks …`. What is known of the user is `{{$USER.email}}`.',
    example: 'User "Ada" clicks the "Save" Button',
    uses: [{ template: 'actor.named' }],
  }),
  word('condition', 'if', {
    about: 'What follows runs only when the claim holds.',
    example: 'if the "Accept" Button is visible, click it',
    uses: [{ template: 'cond.branch' }],
  }),
  word('condition', 'until', {
    about: 'What follows runs again and again until the claim holds.',
    example: 'until the "Next" Button is disabled, click it',
    uses: [{ template: 'cond.loop' }],
    tags: ['repeats'],
  }),
  word('article', 'the', {
    about: 'The one meant: exactly one must be found.',
    example: 'click the "Save" Button',
  }),
  word('article', 'a', {
    about: 'Any one: the first that fits; `an` before a vowel.',
    example: 'click a Row containing "Ada"',
    aliases: [{ text: 'an', role: 'word', tags: ['before a vowel'] }],
  }),
  word('quantifier', 'every', {
    about: 'All of them: a check holds for each one, an action is done to each one.',
    example: 'ensure every Checkbox is checked',
    forms: { group: 'all', act: 'every', actof: 'all' },
  }),
  word('quantifier', 'any', {
    about: 'Each one that exists, or none: an action is done to any there are.',
    example: 'click any "Close" Button',
    forms: { group: 'any', act: 'any', actof: 'any' },
  }),
  word('quantifier', 'some', {
    about:
      'At least one, where something is checked; an action does not take it, since it does not say which.',
    example: 'ensure some Row contains "Ada"',
    forms: { group: 'some' },
  }),
  word('quantifier', 'no', {
    about: 'None of them: the check holds when not one fits.',
    example: 'ensure no Error is displayed',
    forms: { group: 'none', act: 'no', actof: 'none' },
  }),
  word('order', 'greater than', {
    about: 'More than a number or a value; `more than` in a how-many.',
    example: 'ensure the "Total" Text is greater than 10',
    forms: { word: 'greater than', count: 'more than' },
    uses: [{ template: 'order' }],
    tags: ['order'],
    needs: 'orderable',
  }),
  word('order', 'less than', {
    about: 'Less than a number or a value; `fewer than` in a how-many.',
    example: `ensure the Rows' count is less than 5`,
    forms: { word: 'less than', count: 'fewer than' },
    uses: [{ template: 'order' }],
    tags: ['order'],
    needs: 'orderable',
  }),
  word('order', 'at least', {
    about: 'That number or more.',
    example: 'ensure at least 2 Rows contain "Ada"',
    forms: { word: 'at least', count: 'at least' },
    uses: [{ template: 'order' }],
    tags: ['order'],
    needs: 'orderable',
  }),
  word('order', 'at most', {
    about: 'That number or fewer.',
    example: 'ensure at most 3 Rows are checked',
    forms: { word: 'at most', count: 'at most' },
    uses: [{ template: 'order' }],
    tags: ['order'],
    needs: 'orderable',
  }),
  word('order', 'longer than', {
    about: 'Longer than a number of characters or items, or than another value: text and lists.',
    example: 'ensure the "Name" Textbox is longer than 2',
    forms: { word: 'longer than' },
    uses: [{ template: 'order.claim' }],
    tags: ['order'],
    needs: 'sized',
  }),
  word('order', 'shorter than', {
    about: 'Shorter than a number of characters or items, or than another value: text and lists.',
    example: 'ensure "{{code}}" is shorter than 9',
    forms: { word: 'shorter than' },
    uses: [{ template: 'order.claim' }],
    tags: ['order'],
    needs: 'sized',
  }),
  word('order', 'exactly', {
    about:
      'Exactly that many, in a how-many only. As a claim it is `is` or `equals`; as a way of comparing it is `precisely`.',
    example: 'ensure exactly 2 Rows contain "Ada"',
    forms: { count: 'exactly' },
    uses: [{ template: 'order.count' }, { template: 'order.of' }],
    tags: ['order'],
  }),
  word('position', 'first', { about: 'The first one, in page order.', example: 'click the first Row' }),
  word('position', 'last', { about: 'The last one, in page order.', example: 'click the last Row' }),
  ...explained(
    {
      next: [
        'The one after `it` on the page; for a Tab or a Browser, the one to the right of the current one.',
        'click the next Button',
      ],
      previous: [
        'The one before `it` on the page; for a Tab or a Browser, the one to the left of the current one.',
        'click the previous Button',
      ],
      'new': ['The Tab or Browser opened last.', 'switch to the new Tab'],
      other: ['The Tab or Browser that is not the current one.', 'switch to the other Tab'],
    },
    (k) => word('position', k),
  ),
  rel('in', 'Any', 'inclusion', {
    about: 'Inside what it names.',
    example: 'click the "Edit" Button in the "Address" Section',
  }),
  rel('of', 'Thing', 'inclusion', {
    about: 'Belonging to what it names: a part of it, or one of its members.',
    example: 'ensure the Label of the "Email" Textbox is "Email"',
  }),
  rel('from', 'Any', 'inclusion', {
    about: 'Taken out of what it names.',
    example: 'select "Blue" from the "Colour" Dropdown',
  }),
  rel('for', 'ActAny', 'inclusion', {
    about: 'What follows is done for each one; it takes the how-many words of an action.',
    example: 'for every Row containing "Ada":',
    tags: ['repeats'],
  }),
  rel('near', 'Thing', 'place', {
    needs: 'placed',
    about:
      'Close to what it names on the screen, from edge to edge: one thing is the nearest one, several are every one in reach (300 pixels, or what its type says).',
    example: 'click the Checkbox near the "Remember me" Text',
  }),
  rel('above', 'Thing', 'place', {
    needs: 'placed',
    about: 'Higher on the screen than what it names, some part of one over the other.',
    example: 'ensure the "Total" Text is above the "Pay" Button',
  }),
  rel('below', 'Thing', 'place', {
    needs: 'placed',
    about: 'Lower on the screen than what it names, some part of one under the other.',
    example: 'click the Link below the "Address" Heading',
  }),
  rel('left of', 'Thing', 'place', {
    needs: 'placed',
    about: 'To the left of what it names on the screen, on its row.',
    example: 'click the Checkbox left of the "Ada" Text',
  }),
  rel('right of', 'Thing', 'place', {
    needs: 'placed',
    about: 'To the right of what it names on the screen, on its row.',
    example: 'click the Button right of the "Ada" Text',
  }),
  rel('before', 'Any', 'order', {
    needs: { value: 'dated' },
    about: 'Earlier: on the page for things, by the calendar or the clock for dates and times of day.',
    example: 'ensure the "Ada" Row is before the "Bo" Row',
  }),
  rel('after', 'Any', 'order', {
    needs: { value: 'dated' },
    about: 'Later: on the page for things, by the calendar or the clock for dates and times of day.',
    example: 'ensure "{{shipped}}" date is after "2026-12-01"',
  }),
  word('relation', 'between', {
    about: 'Between two things or two values.',
    example: 'ensure the "Total" Text is between 10 and 20',
    uses: [{ template: 'span', accepts: { Obj: 'Any' } }],
    tags: ['order'],
    needs: { thing: 'placed', value: ['orderable', 'dated'] },
  }),
  claimVerb('contains', 'Any', 'inclusion', {
    about: 'Holds the text or the thing it names; `containing` in a description.',
    example: 'ensure the "Basket" Section contains "Red Shoes"',
  }),
  claimVerb('equals', 'Value', 'identity', {
    about: 'Is the same value, compared as the value type says; `equaling` in a description.',
    example: 'ensure the "Total" Text equals "$40"',
  }),
  claimVerb('starts with', 'Value', 'inclusion', {
    about: 'Its text begins with the value; `starting with` in a description.',
    example: 'ensure the "Order" Text starts with "R-"',
  }),
  claimVerb('ends with', 'Value', 'inclusion', {
    about: 'Its text ends with the value; `ending with` in a description.',
    example: 'ensure the "File" Text ends with ".pdf"',
  }),
  claimVerb('overlaps', 'Thing', 'place', {
    // The rules double a last consonant after one syllable only.
    forms: { ing: 'overlapping', past: 'overlapped' },
    needs: 'placed',
    about: 'Covers part of what it names on the screen.',
    example: 'ensure the Toast overlaps the "Pay" Button',
  }),
  claimVerb('with', 'Any', 'inclusion', {
    about: 'Has what it names inside it: the filter is `with`, the claim is `has`.',
    example: 'click the Row with a checked Checkbox',
    forms: { one: 'has', many: 'have', ing: 'with', past: 'had' },
  }),
  word('claimverb', 'where', {
    // Only the filter: `where` claims nothing on its own (`the Row where …`).
    uses: [{ template: 'claimverb.filter', accepts: { Obj: 'Any' } }],
    about:
      'Reserved: it stands where `with` and `containing` stand, and means nothing until a profile gives it a meaning (a coupling definition of its own); it is offered nowhere until then.',
    example: 'click the Row where "Open"',
    forms: { ing: 'where' },
    tags: ['inclusion', 'reserved'],
  }),
  word('claimverb', 'exists', {
    about: 'Is there at all, shown or not.',
    example: 'ensure the "Order" Heading exists',
    uses: [{ template: 'alone' }],
    tags: ['presence'],
  }),
  ...explained(
    {
      loosely: [
        'Compares loosely: case and spacing are not counted.',
        'ensure the "Name" Text loosely equals "ada lovelace"',
      ],
      precisely: [
        'Compares exactly as written, nothing cleaned up.',
        'ensure the "Code" Text precisely equals "A-1"',
      ],
      literally: [
        'Takes the value as plain text: no template is filled and nothing is read as a pattern.',
        'ensure the "Help" Text literally contains "{{name}}"',
      ],
      tidily: [
        'The plain comparison, and the one used when none is written: spacing tidied, case counted. Two texts are compared as texts, so "1.0" is not "1".',
        'ensure the "Name" Text tidily equals "Ada Lovelace"',
      ],
      numerically: [
        'Reads both sides as numbers, so "1.0" equals "1".',
        'ensure the "Total" Text numerically equals "40.00"',
      ],
      alphanumerically: [
        'Compares only the letters and digits: spaces, punctuation and case are not counted.',
        'ensure the "Code" Text alphanumerically equals "AB-12 c"',
      ],
      alphabetically: [
        'Orders text by its letters, as a dictionary does (case not counted), so text can be greater or less than other text.',
        'ensure the "Surname" Text is alphabetically greater than "Bo"',
      ],
    },
    (k) =>
      word('adverb', k, {
        tags: ['comparing'],
        appliesTo: { comparison: '' },
        ...(k === 'alphabetically' ? { supplies: 'orderable' } : {}),
      }),
  ),
  word('adverb', 'immediately', {
    about: 'Looks once, now, without waiting.',
    example: 'immediately click the "Save" Button',
    tags: ['timing'],
    appliesTo: {
      action: 'acts on it now, without waiting for it to be ready',
      comparison: 'checks once, now, without waiting for it to become true',
      relation: 'checks once, now, without waiting for it to become true',
    },
  }),
  ...explained(
    {
      straight: [
        'The mouse moves in a straight line to what it acts on.',
        'straight hover over the "Settings" Menu Item',
      ],
      horizontally: [
        'The mouse moves along first, then up or down, to reach what it acts on.',
        'horizontally hover over the "Settings" Menu Item',
      ],
      vertically: [
        'The mouse moves up or down first, then along, to reach what it acts on.',
        'vertically hover over the "Settings" Menu Item',
      ],
    },
    (k) => word('adverb', k, { tags: ['path'], appliesTo: { action: '' }, needs: 'mouse' }),
  ),
  ...explained(
    {
      'to the step': [
        'Only the steps nested under this one read the saved value.',
        'save the "Total" Text to the step as "total"',
      ],
      'to the parent': [
        'The saved value lasts until the group around the step ends: a pass of a loop, what is nested under an `if`, a block of steps.',
        'save the "Total" Text to the parent as "total"',
      ],
      'to the test': [
        'The saved value goes to the test, past any flow or group with a name of its own around the step.',
        'save the "Total" Text to the test as "total"',
      ],
      'to the run': [
        'The saved value lasts for the whole run, across tests.',
        'save the "Token" Text to the run as "token"',
      ],
      'to the ledger': [
        'An entry is added to the ledger, which outlives the run: later runs read it by `{{ledger: …}}`, and other machines once this run is published. It keeps the text, with every secret masked.',
        'save "service down" to the ledger as "account service"',
      ],
    },
    (k) => word('saveoption', k, { tags: ['where'] }),
  ),
  ...explained(
    {
      anyway: ['Ends with this outcome even after soft failures.', 'pass the test anyway'],
      'without cleanup': ['Ends without running the cleanup steps.', 'fail the test without cleanup'],
    },
    (k) => word('endoption', k),
  ),
  ...explained(
    {
      'kept whole': [
        'Saved as one value, a list not split into items.',
        'save "{{orders}}" kept whole as "orders"',
      ],
      'kept constant': [
        'Saved once: a later save under the name fails.',
        'save "{{id}}" kept constant as "id"',
      ],
      'kept secret': [
        'Saved masked: the value never shows in logs, records or pictures.',
        'save "{{token}}" kept secret as "token"',
      ],
      'kept per writer': [
        'Each writer keeps its own value under the name.',
        'save "{{count}}" kept per writer as "count"',
      ],
      'kept single': [
        'Only one value is kept under the name: a new save replaces it.',
        'save "{{order}}" kept single as "order"',
      ],
    },
    (k) => word('saveoption', k, { tags: ['how'] }),
  ),
  ...explained(
    {
      'keeping numbers only': [
        'Saves only the values that are numbers and drops the rest.',
        'save the Cells keeping numbers only as "amounts"',
      ],
      'keeping text only': [
        'Saves only the values that are text and drops the rest.',
        'save the Cells keeping text only as "names"',
      ],
      'keeping non-blank only': [
        'Drops blank values before saving.',
        'save the Cells keeping non-blank only as "names"',
      ],
      'keeping non-null only': [
        'Drops empty values (nothing at all) before saving.',
        'save the Cells keeping non-null only as "names"',
      ],
      'requiring numbers': [
        'Fails unless every value is a number.',
        'save the Cells requiring numbers as "amounts"',
      ],
      'requiring text': ['Fails unless every value is text.', 'save the Cells requiring text as "names"'],
      'requiring non-blank': [
        'Fails when a value is blank.',
        'save the Cells requiring non-blank as "names"',
      ],
      'requiring non-null': [
        'Fails when a value is empty (nothing at all).',
        'save the Cells requiring non-null as "names"',
      ],
    },
    (k) => word('saveoption', k, { tags: ['rules'] }),
  ),
  ...explained(
    {
      'passing the current context': [
        'The flow reads all that the calling step can read, what the groups around the call hold included.',
        'run "Checkout" passing the current context',
      ],
      'in the background': [
        'The flow runs alongside the steps after it.',
        'run "Watch prices" in the background',
      ],
      'in isolation': [
        'The flow reads only what it is passed, never what the test saved, and what it saves stays in it.',
        'run "Checkout" passing "size" set to "Large" in isolation',
      ],
      'with own settings': [
        "The flow runs with the settings its own blocks say, not the caller's. A user the same phrase names runs it.",
        'run "Checkout" with own settings',
      ],
      'when the test ends': [
        'The flow runs when the test ends, whatever happened, while its pages are still open.',
        'run "Clean up" when the test ends',
      ],
    },
    (k) => word('runoption', k),
  ),
  ...explained(
    {
      'that was created': [
        'The tracked value is something the test made.',
        'track "{{orderId}}" under "order" that was created',
      ],
      'that was reused': [
        'The tracked value is something the test used that was there before.',
        'track "{{userId}}" under "user" that was reused',
      ],
      'that was modified': [
        'The tracked value is something the test changed.',
        'track "{{orderId}}" under "order" that was modified',
      ],
      'that was closed': [
        'The tracked value is something the test closed or removed.',
        'track "{{orderId}}" under "order" that was closed',
      ],
    },
    (k) => word('trackoption', k),
  ),
  ...explained(
    {
      millisecond: ['A thousandth of a second.', 'wait for 500 milliseconds'],
      second: ['A second.', 'wait for 2 seconds'],
      minute: ['A minute.', 'wait for 1 minute'],
      hour: ['An hour.', 'advance the Clock by 2 hours'],
      day: ['A day.', 'advance the Clock by 1 day'],
      week: ['Seven days.', 'advance the Clock by 2 weeks'],
    },
    (k) => word('unit', k),
  ),
  ...explained(
    {
      byte: ['A byte of data.', 'ensure the "Upload" Text size is at least 512 bytes'],
      kilobyte: ['A thousand bytes (KB).', 'ensure the "Upload" Text size is less than 900 kilobytes'],
      megabyte: ['A million bytes (MB).', 'ensure the "Upload" Text size is less than 2 megabytes'],
      gigabyte: ['A thousand million bytes (GB).', 'ensure the "Disk" Text size is at least 1 gigabyte'],
      terabyte: ['A million million bytes (TB).', 'ensure the "Disk" Text size is less than 2 terabytes'],
      kibibyte: ['1024 bytes (KiB).', 'ensure the "Upload" Text size is less than 512 kibibytes'],
      mebibyte: ['1024 kibibytes (MiB).', 'ensure the "Upload" Text size is less than 2 mebibytes'],
      gibibyte: ['1024 mebibytes (GiB).', 'ensure the "Disk" Text size is at least 1 gibibyte'],
      pixel: ['A CSS pixel, a 96th of an inch.', 'ensure the "Width" Text length equals 320 pixels'],
      point: ['A point, a 72nd of an inch.', 'ensure the "Font" Text length equals 12 points'],
      millimeter: ['A millimetre.', 'ensure the "Margin" Text length is about 5 millimeters'],
      centimeter: ['A centimetre.', 'ensure the "Margin" Text length equals 1 centimeter'],
      dollar: ['A dollar, the main unit of money.', 'ensure the "Total" Text money is about 10 dollars'],
      cent: ['A hundredth of a dollar.', 'ensure the "Fee" Text money equals 50 cents'],
      month: [
        'A month of the calendar: how long it is depends on the date it is counted from.',
        'ensure "{{due}}" date equals "2026-11-24" within 1 month',
      ],
      year: ['Twelve months.', 'ensure "{{due}}" date equals "2025-12-24" within 1 year'],
    },
    (k) => word('measure', k, { forms: { many: `${k}s` } }),
  ),
  word('measure', 'inch', {
    about: 'An inch: 96 CSS pixels.',
    example: 'ensure the "Width" Text length equals 1 inch',
    forms: { many: 'inches' },
  }),
  word('measure', 'percent', {
    about: 'A hundredth: 50 percent is 50%.',
    example: 'ensure the "Progress" Text percentage is at least 50 percent',
  }),

  // ----- verbs
  ...explained(
    {
      click: ['Clicks it with the mouse, as a person does.', 'click the "Save" Button'],
      'double-click': ['Clicks it twice quickly.', 'double-click the "Report" Row'],
      'right-click': ['Clicks it with the right mouse button.', 'right-click the "Report" Row'],
      'hover over': ['Moves the mouse over it and leaves it there.', 'hover over the "Account" Menu'],
      'press the mouse on': [
        'Presses the mouse button down on it and holds it.',
        'press the mouse on the "Card" Drag Handle',
      ],
    },
    (k) =>
      verb(k, [does('Thing')], 'input', {
        // Moving over a thing or holding the mouse down on it does not work it.
        tags: k === 'hover over' || k === 'press the mouse on' ? ['mouse'] : ['mouse', 'operates'],
        gives: k === 'press the mouse on' ? MOUSE_ONLY : element('text'),
      }),
  ),
  verb('close', [does('Thing')], 'outcome', {
    about: 'Closes it, whatever closing takes for its type.',
    example: 'close the "Welcome" Dialog',
    // It ends hidden, or gone from the page altogether.
    ends: 'not visible',
    gives: element(),
  }),
  verb('expand', [does('Thing')], 'outcome', {
    about: 'Opens it so what it holds shows.',
    example: 'expand the "Details" Expandable Section',
    needs: 'expandable',
    ends: 'expanded',
    gives: element(),
  }),
  verb('collapse', [does('Thing')], 'outcome', {
    about: 'Closes it so what it holds is hidden.',
    example: 'collapse the "Details" Expandable Section',
    needs: 'expandable',
    ends: 'collapsed',
    gives: element(),
  }),
  verb('minimize', [does('Thing')], 'outcome', {
    about: 'Hides a window to the taskbar.',
    example: 'minimize the "Notepad" Window',
    needs: 'windowed',
    ends: 'minimized',
    gives: element(),
  }),
  verb('maximize', [does('Thing')], 'outcome', {
    about: 'Makes a window as big as the screen.',
    example: 'maximize the "Notepad" Window',
    needs: 'windowed',
    ends: 'maximized',
    gives: element(),
  }),
  verb('switch to', [does('Thing')], 'outcome', {
    about: 'Makes it the current one: a tab, a browser, a window, a frame.',
    example: 'switch to the new Tab',
    gives: { shape: 'the tab or frame it switched to' },
  }),
  verb('accept', [does('Thing')], 'outcome', {
    tags: ['operates'],
    about:
      'Accepts a dialog, as its OK button does: a prompt keeps the text it has. After a phrase it is for the dialog that phrase opens, on each of the things it is on.',
    example: 'accept the Dialog',
    gives: { shape: "the dialog's text" },
  }),
  verb('dismiss', [does('Thing')], 'outcome', {
    about: 'Dismisses a dialog or a message, as its cancel or close does.',
    example: 'dismiss the Dialog',
    needs: 'dismissible',
    ends: 'not visible',
    gives: { shape: "the dialog's text" },
  }),
  verb(
    'open',
    [does('Thing'), { template: 'action.options', accepts: { A: 'ActThing', O: 'OpenOpts' } }],
    'outcome',
    {
      about: 'Opens it: an app, a browser, a new tab, a menu. A Browser may be opened with settings.',
      example: 'open a new Browser having "Device" set to "iPhone 13" as "Phone"',
      ends: 'visible',
      gives: { shape: 'the browser, tab or app it opened' },
    },
  ),
  verb('clear', [does('Any')], 'outcome', {
    tags: ['operates'],
    needs: { thing: 'typeable' },
    about:
      'Empties it: a field, or a part of the Browser such as a cookie. A field that still holds a text fails the step.',
    example: 'clear the "Search" Textbox',
    gives: element('value'),
  }),
  verb('enter', [maybePuts('Value', 'into', 'Thing')], 'input', {
    tags: ['operates'],
    needs: 'typeable',
    about: 'Types a value into it, behind what it holds; with no target, into the Active Element.',
    example: 'enter "Ada" into the "Name" Textbox',
    gives: element('value'),
  }),
  verb('paste', [maybePuts('Value', 'into', 'Thing')], 'input', {
    tags: ['operates'],
    needs: 'typeable',
    about:
      'Pastes a value into it, as from the clipboard: the page is told of a paste and may take it itself; one that keeps it out fails the step.',
    example: 'paste "{{address}}" into the "Address" Textarea',
    gives: element('value'),
  }),
  verb('press', [maybePuts('Text', 'on', 'Thing')], 'input', {
    tags: ['operates'],
    about: 'Presses keys by their names, optionally on something.',
    example: 'press "Enter" on the "Search" Textbox',
    gives: element(),
  }),
  ...explained(
    {
      'middle-click': ['Clicks it with the middle mouse button.', 'middle-click the "Docs" Link'],
      'shift-click': ['Clicks it with Shift held.', 'shift-click the 3rd Row'],
      'control-click': ['Clicks it with Control held.', 'control-click the 3rd Row'],
      'alt-click': ['Clicks it with Alt held.', 'alt-click the "Docs" Link'],
      'meta-click': ['Clicks it with the Meta key (Command, Windows) held.', 'meta-click the "Docs" Link'],
    },
    (k) =>
      word('verb', k, { variantOf: 'click', tags: ['input', 'mouse', 'operates'], gives: element('text') }),
  ),
  verb('scroll', [maybePuts('-', 'to', 'Thing')], 'input', {
    about: 'Scrolls until it is in view.',
    example: 'scroll to the "Terms" Heading',
    gives: element(),
  }),
  ...explained(
    {
      'scroll up': ['Scrolls up by so many pixels, or one screen.', 'scroll up by 600'],
      'scroll down': ['Scrolls down by so many pixels, or one screen.', 'scroll down by 600'],
      'scroll left': ['Scrolls left by so many pixels, or one screen.', 'scroll left by 300'],
      'scroll right': ['Scrolls right by so many pixels, or one screen.', 'scroll right by 300'],
    },
    (k) => verb(k, [maybePuts('-', 'by', 'Value')], 'input', { gives: element() }),
  ),
  verb('drag', [puts('Thing', 'to', 'Thing'), puts('Thing', 'by', 'Value')], 'input', {
    needs: 'draggable',
    about: 'Drags it to another thing, or by an offset read by its shape.',
    example: 'drag the "Card" Drag Handle to the "Done" List',
    tags: ['mouse'],
    gives: element(),
  }),
  verb('release the mouse', [maybePuts('-', 'on', 'Thing')], 'input', {
    about: 'Lets go of the mouse button, optionally over something.',
    example: 'release the mouse on the "Done" List',
    tags: ['mouse'],
    gives: MOUSE_ONLY,
  }),
  verb('move the mouse', [puts('-', 'to', 'Thing'), puts('-', 'by', 'Value')], 'input', {
    about: 'Moves the mouse to a thing or by an offset, without clicking.',
    example: 'move the mouse to the "Help" Icon',
    tags: ['mouse'],
    gives: MOUSE_ONLY,
  }),
  verb('navigate to', [does('Any')], 'input', {
    about: 'Goes to an address, or to a named App or Page.',
    example: 'navigate to "https://shop.example.com"',
    gives: ADDRESS,
  }),
  ...explained(
    {
      'go back': ["Goes back a page, as the browser's back button does.", 'go back'],
      'go forward': ["Goes forward a page, as the browser's forward button does.", 'go forward'],
      'reload the page': ['Loads the page again.', 'reload the page'],
    },
    (k) => verb(k, [does('-')], 'input', { gives: ADDRESS }),
  ),
  verb('set', [puts('Any', 'to', 'Value')], 'outcome', {
    tags: ['operates'],
    needs: { thing: 'settable' },
    about:
      'Brings it to a value, however its type is set, and fails where a field takes none of a text (a box of tags hands on what is typed: that is `enter`).',
    example: 'set the "Volume" Slider to "80"',
    gives: element('value'),
  }),
  verb('select', [puts('Text', 'from', 'Thing')], 'outcome', {
    tags: ['operates'],
    needs: 'choosable',
    about: 'Chooses a written value from a list or a dropdown.',
    example: 'select "Blue" from the "Colour" Dropdown',
    gives: element('value'),
  }),
  verb('attach', [puts('Any', 'to', 'Thing')], 'outcome', {
    needs: 'attachable',
    about: 'Gives a file to a file upload: a file by its name, or a new File made first.',
    example: 'attach "report.pdf" to the File Upload',
    gives: element('value'),
  }),
  verb('wait for', [does('Any')], 'outcome', {
    about:
      'Waits until it is there, a thing on the page or a value nothing has saved yet, or until a time has passed.',
    example: 'wait for the "Saved" Toast',
    tags: ['quiet'],
    gives: {
      shape: 'what came, where that is a value, a file or an answer; false when the time beside it ran out',
    },
  }),
  verb(
    'save',
    [does('Any'), { template: 'action.options', accepts: { A: 'ActAny', O: 'SaveOpts' } }],
    'data',
    {
      about:
        'Keeps what it names under a name, for later steps: in the test, or in the flow or group with a name of its own that the step is in.',
      example: 'save the "Order" Text as "order"',
      tags: ['quiet'],
      gives: { shape: 'what it saved' },
    },
  ),
  verb('get', [does('Any')], 'data', {
    about:
      'Reads what it names and keeps nothing: what it read is `it` for the phrase after, and a name after `as` for the rest of the line and the steps nested under it. `save` keeps a value for later lines.',
    example: 'get the "Total" Text, then enter it into the "Amount" Textbox',
    tags: ['quiet'],
    gives: { shape: 'what it read' },
  }),
  verb('replace', [puts('Sought', 'with', 'Anew')], 'data', {
    about:
      'Makes a new value of one it looks in, with something else where it finds a kind of value, a pattern or a text. The value it looks in is not changed, and neither is the page.',
    example: 'replace every zip-code in "{{note}}" with "XXXXX" as "masked"',
    tags: ['quiet'],
    gives: { shape: 'the new value' },
  }),
  verb('insert', [puts('Value', 'into', 'Value')], 'data', {
    about:
      'Puts a value into a saved list or map. Under a name whose values were saved one by one it is one more of them.',
    example: 'insert "{{item}}" into {{basket}}',
    tags: ['quiet'],
  }),
  verb('log', [does('Value')], 'flow', {
    about: 'Writes a line to the run log at the info level.',
    example: 'log "Order {{order}} placed"',
    tags: ['quiet'],
    gives: { shape: 'the message logged' },
  }),
  ...explained(
    {
      trace: ['Writes a line to the run log at the trace level.', 'trace "{{response}}"'],
      debug: ['Writes a line to the run log at the debug level.', 'debug "basket: {{basket}}"'],
      warn: ['Writes a line to the run log at the warn level.', 'warn "slow search"'],
    },
    (k) => verb(k, [does('Value')], 'flow', { tags: ['quiet'], gives: { shape: 'the message logged' } }),
  ),
  verb('fail the step', [puts('-', 'with', 'Value')], 'flow', {
    about: 'Fails the step with a reason.',
    example: 'fail the step with "no stock"',
    fixed: 'fails the step',
    tags: ['quiet'],
  }),
  verb('log in', [maybePuts('-', 'to', 'Thing')], 'flow', {
    about: "Logs in with the project's own login steps; with no place named, where the project says.",
    example: 'log in to the "Shop" App',
    gives: ADDRESS,
  }),
  verb('run', [does('Text'), { template: 'action.options', accepts: { A: 'Text', O: 'RunOpts' } }], 'flow', {
    tags: ['runs', 'keyed'],
    about:
      'Runs a flow or a test by its name: what it is passed, the profile it takes, and with `as` the key that what it saves is read by.',
    example: 'run "Checkout" passing "size" set to "Large" as "checkout"',
    gives: { shape: "the flow's or test's return value" },
  }),
  ...explained(
    {
      'run test': ['Runs a test by its name.', 'run test "Checkout"'],
      'run flow': ['Runs a flow by its name.', 'run flow "Checkout"'],
    },
    (k) =>
      word('verb', k, {
        variantOf: 'run',
        tags: ['flow', 'runs', 'keyed'],
        gives: { shape: "the flow's or test's return value" },
      }),
  ),
  ...explained(
    {
      'go offline': ['Cuts the page off from the network.', 'go offline'],
      'go online': ['Gives the page its network back.', 'go online'],
    },
    (k) => verb(k, [does('-')], 'flow'),
  ),
  verb('block requests to', [does('Text')], 'flow', {
    about: "Makes the page's calls to an address fail.",
    example: 'block requests to "/api/ads"',
  }),
  verb('answer', [puts('Text', 'with', 'Value'), puts('Text', 'to', 'Thing')], 'flow', {
    about: "Answers the page's calls to an address with a value or a status, or answers a prompt.",
    example: 'answer "/api/orders" with "{{orders}}"',
  }),
  verb('stop answering', [does('Text')], 'flow', {
    about: "Stops answering the page's calls to an address.",
    example: 'stop answering "/api/orders"',
  }),
  verb('advance', [puts('Thing', 'by', 'Value')], 'flow', {
    about: 'Moves the Clock on by an amount of time.',
    example: 'advance the Clock by 2 minutes',
  }),
  verb('add', [puts('ActThing', 'to', 'Thing')], 'flow', {
    about: 'Adds something to a thing, such as a Passkey to the Browser.',
    example: 'add a Passkey to the Browser',
    needs: 'usable',
  }),
  verb('use', [does('ActThing')], 'flow', {
    about: 'Uses something kept, such as saved Passkeys.',
    example: 'use the "{{keys}}" Passkeys',
    needs: 'usable',
    tags: ['quiet'],
  }),
  verb(
    'pass the test',
    [
      maybePuts('-', 'with', 'Text'),
      { template: 'action.options', accepts: { A: '-', O: 'EndOpts' } },
      {
        template: 'action.options.after',
        accepts: { A: '-', B: 'Text', O: 'EndOpts' },
        words: { link: 'with' },
      },
    ],
    'flow',
    {
      about: 'Ends the test here, passed: every later step is skipped. A reason goes after `with`.',
      example: 'pass the test with "nothing to check today"',
      fixed: 'ends the run',
      tags: ['quiet'],
    },
  ),
  verb(
    'soft-fail the test',
    [
      maybePuts('-', 'with', 'Text'),
      { template: 'action.options', accepts: { A: '-', O: 'EndOpts' } },
      {
        template: 'action.options.after',
        accepts: { A: '-', B: 'Text', O: 'EndOpts' },
        words: { link: 'with' },
      },
    ],
    'flow',
    {
      about: 'Ends the test here, failed softly: the run goes on to the next test.',
      example: 'soft-fail the test with "stock data missing"',
      fixed: 'ends the run',
      tags: ['quiet'],
    },
  ),
  verb(
    'leave this flow',
    [
      maybePuts('-', 'with', 'Text'),
      { template: 'action.options', accepts: { A: '-', O: 'EndOpts' } },
      {
        template: 'action.options.after',
        accepts: { A: '-', B: 'Text', O: 'EndOpts' },
        words: { link: 'with' },
      },
    ],
    'flow',
    {
      about: 'Ends this flow here, passed, and goes back to what ran it; outside a flow it ends the test.',
      example: 'leave this flow',
      fixed: 'ends the run',
      tags: ['quiet'],
    },
  ),
  verb(
    'fail this flow',
    [
      maybePuts('-', 'with', 'Text'),
      { template: 'action.options', accepts: { A: '-', O: 'EndOpts' } },
      {
        template: 'action.options.after',
        accepts: { A: '-', B: 'Text', O: 'EndOpts' },
        words: { link: 'with' },
      },
    ],
    'flow',
    {
      about: 'Ends this flow here, failed.',
      example: 'fail this flow with "no stock"',
      fixed: 'ends the run',
      tags: ['quiet'],
    },
  ),
  verb(
    'soft-fail this flow',
    [
      maybePuts('-', 'with', 'Text'),
      { template: 'action.options', accepts: { A: '-', O: 'EndOpts' } },
      {
        template: 'action.options.after',
        accepts: { A: '-', B: 'Text', O: 'EndOpts' },
        words: { link: 'with' },
      },
    ],
    'flow',
    {
      about: 'Ends this flow here, failed softly.',
      example: 'soft-fail this flow with "no stock"',
      fixed: 'ends the run',
      tags: ['quiet'],
    },
  ),
  verb(
    'track',
    [
      puts('Any', 'under', 'Text'),
      {
        template: 'action.options.after',
        accepts: { A: 'ActAny', B: 'Text', O: 'TrackOpts' },
        words: { link: 'under' },
      },
    ],
    'data',
    {
      about: 'Records a business entity the test touched, under a name, with what happened to it.',
      example: 'track "{{orderId}}" under "order" that was created',
      tags: ['quiet'],
    },
  ),
  verb('forget', [does('Text')], 'data', {
    about: 'Lets a saved value go, with all that was saved under its name.',
    example: 'forget "order"',
    tags: ['quiet'],
  }),
  verb('pause', [maybePuts('Thing', 'at', 'Value')], 'flow', {
    about: 'Stops the Clock, optionally at a time.',
    example: "pause the Clock at '10:00'",
    tags: ['quiet'],
  }),
  verb('resume', [does('Thing')], 'flow', {
    about: 'Lets the Clock run again.',
    example: 'resume the Clock',
    tags: ['quiet'],
  }),
  verb(
    'fail the test',
    [
      maybePuts('-', 'with', 'Text'),
      { template: 'action.options', accepts: { A: '-', O: 'EndOpts' } },
      {
        template: 'action.options.after',
        accepts: { A: '-', B: 'Text', O: 'EndOpts' },
        words: { link: 'with' },
      },
    ],
    'flow',
    {
      about: 'Ends the test here, failed.',
      example: 'fail the test with "no stock"',
      fixed: 'ends the run',
      tags: ['quiet'],
    },
  ),
  verb(
    'leave',
    [does('Thing'), { template: 'action.options', accepts: { A: 'ActThing', O: 'EndOpts' } }],
    'flow',
    {
      about: 'Ends a named block the step is inside, passed.',
      example: 'leave the "Checkout" Step',
      fixed: 'ends the run',
      tags: ['quiet'],
    },
  ),
  ...explained(
    {
      fail: ['Ends a named block the step is inside, failed.', 'fail the "Checkout" Step because "no stock"'],
      'soft-fail': [
        'Ends a named block the step is inside, failed softly.',
        'soft-fail the "Checkout" Step because "no stock"',
      ],
    },
    (k) =>
      verb(
        k,
        [
          does('Thing'),
          { template: 'action.options', accepts: { A: 'ActThing', O: 'EndOpts' } },
          {
            template: 'action.options.after',
            accepts: { A: 'ActThing', B: 'Text', O: 'EndOpts' },
            words: { link: 'because' },
          },
          puts('Thing', 'because', 'Text'),
        ],
        'flow',
        { fixed: 'ends the run', tags: ['quiet'] },
      ),
  ),
  verb(
    'call',
    [does('Any'), { template: 'action.options', accepts: { A: 'ActAny', O: 'CallOpts' } }],
    'flow',
    {
      tags: ['keyed'],
      about:
        'Calls a service or a stored function: what it is passed, and with `as` the key that its response is read by.',
      example: 'call the "Create order" Service passing "item" set to "pen" as "order"',
      gives: { shape: 'the response', fields: ['status', 'body', 'headers'] },
    },
  ),
  verb('return', [does('Any')], 'flow', {
    about: 'Ends a called step and hands back what it names.',
    example: 'return "{{order}}"',
    fixed: 'ends a called step with what it names',
    tags: ['quiet'],
    gives: { shape: 'the value handed back' },
  }),
  verb(
    'take a screenshot',
    [
      maybePuts('-', 'of', 'Thing'),
      {
        template: 'action.options.after',
        accepts: { A: '-', B: 'ActThing', O: 'ShotOpts' },
        words: { link: 'of' },
      },
    ],
    'flow',
    {
      about: 'Takes a picture of the page or of one thing on it.',
      example: 'take a screenshot of the "Total" Section',
      tags: ['quiet'],
      gives: { shape: "the picture's file" },
    },
  ),

  // ----- states
  ...explained(
    {
      visible: [
        'A person could see it now, in the viewport.',
        'ensure the "Save" Button is visible',
        { opposite: 'invisible' },
      ],
      displayed: [
        'It is drawn on the page, in view or not.',
        'ensure the "Footer" Text is displayed',
        { opposite: 'hidden' },
      ],
      invisible: [
        'A person could not see it now.',
        'ensure the Loading is invisible',
        { opposite: 'visible' },
      ],
      hidden: [
        'It is not drawn on the page.',
        'ensure the "Details" Section is hidden',
        { opposite: 'displayed' },
      ],
      present: ['It is in the page, drawn or not.', 'ensure the "Token" Textbox is present'],
    },
    (k) => word('state', k, { tags: ['presence'], needs: 'placed' }),
  ),
  ...explained(
    {
      checked: [
        'Ticked or on.',
        'ensure the "I agree" Checkbox is checked',
        { needs: 'checkable', opposite: 'unchecked' },
      ],
      unchecked: [
        'Not ticked, off.',
        'ensure the "Newsletter" Checkbox is unchecked',
        { needs: 'checkable', opposite: 'checked' },
      ],
      selected: [
        'Chosen.',
        'ensure the "Express" Option is selected',
        { needs: 'selectable', opposite: 'unselected' },
      ],
      unselected: [
        'Not chosen.',
        'ensure the "Standard" Option is unselected',
        { needs: 'selectable', opposite: 'selected' },
      ],
      enabled: ['A person can use it.', 'ensure the "Pay" Button is enabled', { opposite: 'disabled' }],
      disabled: [
        'Greyed out: a person cannot use it.',
        'ensure the "Pay" Button is disabled',
        { opposite: 'enabled' },
      ],
      expanded: [
        'Open, showing what it holds.',
        'ensure the "Details" Expander is expanded',
        { needs: 'expandable', opposite: 'collapsed' },
      ],
      collapsed: [
        'Closed, hiding what it holds.',
        'ensure the "Details" Expander is collapsed',
        { needs: 'expandable', opposite: 'expanded' },
      ],
      minimized: [
        'A window hidden to the taskbar.',
        'ensure the "Notepad" Window is minimized',
        { needs: 'windowed' },
      ],
      maximized: [
        'A window as big as the screen.',
        'ensure the "Notepad" Window is maximized',
        { needs: 'windowed' },
      ],
      pressed: [
        'A toggle button pushed in.',
        'ensure the "Bold" Button is pressed',
        { needs: 'pressable', opposite: 'unpressed' },
      ],
      unpressed: [
        'A toggle button not pushed in.',
        'ensure the "Bold" Button is unpressed',
        { needs: 'pressable', opposite: 'pressed' },
      ],
    },
    (k) => word('state', k, { tags: ['control'] }),
  ),
  ...explained(
    {
      required: [
        'Must be filled in before the form is sent.',
        'ensure the "Email" Textbox is required',
        { needs: 'settable', opposite: 'optional' },
      ],
      optional: [
        'May be left empty.',
        'ensure the "Phone" Textbox is optional',
        { needs: 'settable', opposite: 'required' },
      ],
      focused: ['Has the keyboard focus.', 'ensure the "Email" Textbox is focused', { needs: 'placed' }],
      editable: [
        'Its value can be changed now.',
        'ensure the "Name" Textbox is editable',
        { needs: 'settable' },
      ],
      'read-only': [
        'Shows a value that cannot be changed.',
        'ensure the "Order" Textbox is read-only',
        { needs: 'settable' },
      ],
      empty: [
        'Has no value; for a value, an empty text.',
        'ensure the "Search" Textbox is empty',
        { opposite: 'filled' },
      ],
      filled: ['Has a value.', 'ensure the "Name" Textbox is filled', { opposite: 'empty' }],
      blank: ['Has nothing but spaces, or nothing at all.', 'ensure the "Notes" Textarea is blank'],
      invalid: [
        'Marked wrong, as a field with an error is.',
        'ensure the "Email" Textbox is invalid',
        { needs: 'settable', opposite: 'valid' },
      ],
      valid: [
        'Not marked wrong.',
        'ensure the "Email" Textbox is valid',
        { needs: 'settable', opposite: 'invalid' },
      ],
      inert: [
        'Shown but out of reach, as behind an open dialog.',
        'ensure the "Main" Region is inert',
        { needs: 'placed' },
      ],
      interactive: [
        'Something a person acts on (a control, a link, or what sits inside one) that can be acted on now: not inert, not disabled. A plain label or text is not interactive.',
        'ensure the "Pay" Button is interactive',
        { needs: 'placed' },
      ],
      busy: ['Marked as loading.', 'ensure the "Orders" Table is busy'],
      current: [
        'The current one of its set: the page, the step, the tab.',
        'ensure the "Billing" Tab is current',
      ],
    },
    (k) => word('state', k, { tags: ['field'] }),
  ),
  ...explained(
    {
      true: ['A value that is true.', 'ensure "{{done}}" is true', { opposite: 'false' }],
      false: ['A value that is false.', 'ensure "{{done}}" is false', { opposite: 'true' }],
      truthy: [
        'A value that counts as true: not empty, not zero, not false.',
        'ensure "{{token}}" is truthy',
        { opposite: 'falsy' },
      ],
      falsy: [
        'A value that counts as false: empty, zero or false.',
        'ensure "{{error}}" is falsy',
        { opposite: 'truthy' },
      ],
      resolved: ['A value with every template filled.', 'ensure "Hi {{name}}" is resolved'],
      saved: [
        'Something was saved under the name, an empty text too; `was saved` asks whether that was since the last step or in the time the line says.',
        'ensure "{{ledger: account service}}" was not saved in the last 1 hour',
      ],
    },
    (k) => word('state', k, { tags: ['value'] }),
  ),
  ...explained(
    {
      running: [
        'A step or a flow still running.',
        'ensure the "Watch prices" Step is running',
        { opposite: 'finished' },
      ],
      finished: [
        'A step or a flow that has ended.',
        'ensure the "Watch prices" Step is finished',
        { opposite: 'running' },
      ],
      passed: ['A step or a test that ended passed.', 'ensure the "Login" Step is passed'],
      failed: ['A step or a test that ended failed.', 'ensure the "Login" Step is failed'],
    },
    (k) => word('state', k, { tags: ['step'], needs: 'runnable' }),
  ),
  word('state', 'alike', {
    about: 'A Clip or a Frozen Page is alike when the page looks as it did when it was taken.',
    example: 'ensure the "Checkout" Clip is alike',
    tags: ['picture'],
    needs: 'pictured',
  }),

  // ----- value types: the lexicon's, the root first. A value type's tags say what can be asked of its
  // values; a variant keeps its parent's.
  ...valueTypeWords(),

  // ----- types: the ones the grammar itself relies on, the catalog PlayBlocks ships, the things steps
  // act on outside the page, and a few of a project's own for the examples
  word('type', 'Match', {
    about: 'What a pattern or a text matches in a text; a kind of value is found by its own name.',
    example: 'for every /R-\\d+/ Match in "{{email}}":',
    fixed: 'what a pattern or a text matches in a text',
    tags: ['stored'],
  }),
  word('type', 'Data', {
    about: 'What a query finds in stored data.',
    example: 'for every Data in {{orders}}:',
    forms: { many: 'Data' },
    fixed: 'what a query finds in stored data',
    tags: ['stored'],
  }),
  word('type', 'Root Context', {
    about: 'The context every step can name to get out of the current one: the whole screen.',
    example: 'in the Root Context, click the "Start" Button',
    fixed: 'the context every step can name to get out of the current one',
    tags: ['context', 'placed'],
  }),
  ...typeNames('shipped').map((t) => typeWord(t, 'catalog')),
  ...explained(
    {
      App: [
        'A desktop app or a named app of the project.',
        'open the "Notepad" App',
        { tags: ['placed', 'windowed'] },
      ],
      Browser: [
        'A browser, with its tabs, settings, cookies and storage.',
        'open a new Browser',
        { tags: ['placed', 'windowed'] },
      ],
      Clock: [
        "The page's clock, which a test may stop, set and move on.",
        'advance the Clock by 2 minutes',
        { tags: ['settable'] },
      ],
      Download: ['A file the browser downloaded, by its name.', 'wait for the "report.csv" Download'],
      Request: ['A call the page made to a server.', 'wait for a Request containing "/api/orders"'],
      Profile: ['A named profile of the project.', 'run "Checkout" using the "admin" Profile'],
      Step: ['A named step of the test.', 'leave the "Checkout" Step', { tags: ['runnable'] }],
      Service: ['A service call the project defines.', 'call the "Create order" Service'],
      File: [
        'A file, by its name.',
        'attach a new "notes.txt" File containing "{{notes}}" to the File Upload',
      ],
      Passkey: ['A passkey of the browser.', 'add a Passkey to the Browser', { tags: ['usable'] }],
      Clip: [
        'A picture of part of the page, kept to compare with later.',
        'ensure the "Checkout" Clip is alike',
        { tags: ['pictured'] },
      ],
      'Frozen Page': [
        'A copy of the page kept at a moment, to compare with later.',
        'ensure the "Basket" Frozen Page is alike',
        { tags: ['pictured'] },
      ],
    },
    (k) => word('type', k, { tags: ['outside'], ...outside(k) }),
  ),
  ...explained(
    {
      Record: ["A project's own element type, used by the example sentences.", 'click the "Order" Record'],
      Header: [
        "A project's own element type, used by the example sentences.",
        'ensure the Header contains "Shop"',
      ],
      Footer: [
        "A project's own element type, used by the example sentences.",
        'ensure the Footer contains "Contact"',
      ],
      Address: [
        "A project's own element type, used by the example sentences.",
        'ensure the Address contains "Main Street"',
      ],
      Price: ["A project's own element type, used by the example sentences.", 'ensure the Price is "$40"'],
      Status: [
        "A project's own element type, used by the example sentences.",
        'ensure the Status is "Shipped"',
      ],
    },
    (k) => word('type', k, { tags: ['examples', 'placed'] }),
  ),
];

/** Every member PlayBlocks ships, as words: those of its element types, of what is outside the page and of its value types. */
const MEMBERS: WordDef[] = memberWords([
  ...typeNames('shipped'),
  ...shippedValueTypes().map((t) => ({
    name: `the value type ${t.name}`,
    members: t.members,
    value: true as const,
  })),
]);

// ---------- the fixed words and marks: what each does (for lookup; the templates hold the rules) ----------

const MARKS: [string, string][] = [
  [
    ',',
    'Ends the piece before it: after an opener or a condition, between steps, and before `else`. Right before `and` or `or` it belongs to the joiner.',
  ],
  [
    ':',
    'After an opener or a condition: what follows, to the end of the line and the lines under it, belongs to it.',
  ],
  ['.', 'Ends a sentence. Right after a word with no space, it reads a stored member (`{{user}}.name`).'],
  [';', 'Between two steps.'],
  ['->', 'Between two steps.'],
  ['(', 'Opens a group: what is inside is read first and then treated as one piece.'],
  [')', 'Closes a group.'],
  [
    'and',
    'Joins like with like: what it joins is told by the word after it (a thing, a claim, a filter, `that`, a state, a verb).',
  ],
  ['or', 'Joins like with like, as `and` does. A list uses one joiner; mixing the two needs a group.'],
  ['then', 'Ends a condition.'],
  ['that', 'Turns a claim into a filter on the nearest noun before it.'],
  [
    "'s",
    `Right after a thing or a value: the word after it is a member of it, read off it (\`the "Email" Textbox's label\`); after a plural it is the quote mark alone (\`the Rows' labels\`).`,
  ],
  ['its', 'In front of a member: that of what the lines above are about (`its label`).'],
  ['their', 'In front of a member: that of each of what the lines above are about (`their labels`).'],
  [
    'whose',
    'Turns a claim about a member into a filter on what has it (`the Textbox whose label is "Name"`).',
  ],
  ['not', 'Plain not: after `is`, after `does`, or in front of a filter.'],
  ['as', 'Gives what stands before it a name.'],
  [
    'given',
    'Starts a definition that belongs to the step after it: `given "x" is the Row with a "red" Cell`.',
  ],
  [
    'whenever',
    'Starts a trigger: its condition, a comma, and the one step it runs: `whenever the page loads, log "loaded"`.',
  ],
  ['else', 'Answers the nearest `if` before it that has no `else` yet.'],
  ['times', 'After a number: how many times.'],
  ['only', 'In `the only`: these and no others.'],
  ['within', 'Right after a written or stored value: how far off what is compared with it may be.'],
  [
    'about',
    'Right before a written or stored value: what is compared with it may be as near as its kind of value allows.',
  ],
  ['"…"', 'A name or a text, in double quotes.'],
  [
    "'…'",
    "A value, in single quotes; doubled single quotes fence a value that holds one. Around one reference they make a slot, with the kinds of what may fill it in front (`'number: {{x}}'`).",
  ],
  [
    "'(…)'",
    "A custom step of the project's: its fixed words, with each slot in parentheses. A value that is wholly in parentheses goes in double quotes (`\"(x)\"`) or a double fence (`''(x)''`).",
  ],
  ['[~raw: …~]', 'A tagged literal: a value with its kind written inside the brackets.'],
  ['/…/', 'A pattern.'],
  ['{{…}}', 'A stored value or thing, by name.'],
  ['#2', 'A pick by number, right after the type: `Row #2`, `Row #2 from last`, `Rows #1 to #3`.'],
  ['2nd', 'A place by number, in front of the type.'],
  ['.name', 'A stored member, right after a value or a thing with no space.'],
];

/**
 * The tag library PlayBlocks ships. A tag's explanation says what the things carrying it have in
 * common, never which words need it or carry it: each word says that on its own line, and
 * `grammar.tags` lists them.
 */
const TAGS: Definitions['tags'] = {
  // ----- how the editor draws a phrase
  quiet: {
    about:
      'An action that does not work the page (keeping a value, writing to the log, waiting, ending the test): the editor draws its phrase muted.',
  },
  repeats: {
    about: 'Runs what follows again and again: the editor draws its phrase in the loop colour.',
  },
  reserved: {
    about:
      'A word the grammar keeps a place for but PlayBlocks gives no meaning: offered in no menu, block or word list, and refused when written, until a profile gives it a meaning.',
    hidden: true,
    locked: true,
    menus: false,
  },
  metadata: {
    about:
      'Says something about the run rather than what is on the screen (the key a value is saved under): `it` and `them` pass over it.',
    hidden: true,
    locked: true,
  },
  // ----- what can be asked of a thing and done to it: an element type carries these
  placed: {
    about:
      'It has a place on a screen: a person can see it there or not, and other things have a place relative to it. Everything that is a kind of Element carries it; stored data does not.',
  },
  typeable: { about: 'Text can be typed into it, pasted into it and cleared from it (a text box).' },
  choosable: { about: 'A value is chosen from its options (a dropdown, a list box).' },
  settable: {
    about:
      'It holds a value a person sets, however its type does that (a box, a check box, a slider, a file field), so it has the states of a field.',
  },
  expandable: {
    about: 'It opens and closes in place to show what it holds (a section, a tree item, a menu button).',
  },
  draggable: {
    about: 'It can be picked up and dropped somewhere else, the thing a drag moves (a card, a row).',
  },
  attachable: { about: 'It takes a file (a file upload).' },
  dismissible: { about: 'It goes away when cancelled or closed (a dialog, a message).' },
  checkable: {
    about:
      'It is ticked or not, on or off (a check box, a radio, a switch), and that, true or false, is its value.',
  },
  selectable: { about: 'It is one of a set from which some are chosen (an option, a tab, a row).' },
  pressable: { about: 'It stays pushed in when pressed, until pressed again (a toggle button).' },
  windowed: {
    about: 'It is a window, or has one: it can be as big as the screen or put away to the taskbar.',
  },
  runnable: { about: 'It runs and comes to an end, well or not (a step, a flow).' },
  usable: { about: 'It is given to the browser, which uses it for the person (a passkey).' },
  pictured: { about: 'It is kept as a picture or a copy of the page, to compare the page with later.' },
  // ----- what can be asked of a value: a value type carries these
  orderable: {
    about: 'Its values are amounts, one greater than another (a number, money, an amount in units).',
    of: 'value',
  },
  dated: {
    about: 'Its values come one before another (a date, a time of day).',
    of: 'value',
  },
  sized: { about: 'Its values have a length (text, a list).', of: 'value' },
  view: {
    about:
      'Read off a thing or a value when the step runs (its text, its label, its value, its plain form): what kind of value comes back is known only then.',
    of: 'value',
    open: true,
  },
  // ----- what an action does: a verb carries these
  mouse: { about: 'Moves the mouse to what it acts on, along a path a step may name.' },
  operates: {
    about:
      'Works the thing it acts on as a person does: presses it, types into it, chooses or sets what it holds. A thing a person cannot work (an inert one) refuses it.',
  },
  input: { about: 'Gives the page input as a person does: the mouse, the keyboard, the address bar.' },
  outcome: { about: 'Brings a thing to a state, however its type gets there.' },
  data: { about: 'Works with values: reads, keeps, tracks or drops them.' },
  flow: { about: 'Steers the run: logging, calling, running flows, ending a test, the network, the clock.' },
  runs: { about: 'Runs a flow or a test by its name and comes back with what it returns.' },
  keyed: {
    about:
      'What it runs is given a key with `as`: what is saved in it is read by the key ({{checkout.total}}), with how it went ({{checkout.$status}}).',
  },
  // ----- the groups of the other words
  order: { about: 'Compares two values by which comes first or which is the bigger.' },
  inclusion: { about: 'Says that one thing holds another, or belongs to it.' },
  place: { about: 'Says where a thing is on the screen relative to another.' },
  identity: { about: 'Says that two values are the same.' },
  presence: { about: 'Says whether a thing is there and whether it shows.' },
  control: { about: 'A state of a control: what a person has done with it, or may do.' },
  field: { about: 'A state of a field, or of what it holds.' },
  value: { about: 'A state of a value on its own, with nothing to compare it with.' },
  step: { about: 'A state of a step or a flow: whether it is still going, and how it went.' },
  picture: { about: 'A state of a kept picture: how it compares with the page now.' },
  comparing: { about: 'Says how two values are compared.' },
  timing: { about: 'Says when a step acts or checks.' },
  path: { about: 'Says the path the mouse takes.' },
  where: { about: 'Says how long a saved value lasts: where it is kept.' },
  how: { about: 'Says how a value is saved.' },
  rules: { about: 'Says which values a save keeps or requires.' },
  // ----- the groups of the type words
  catalog: { about: 'An element type PlayBlocks ships.' },
  relative: {
    about:
      'Named by where it sits among other elements (the Parent of a thing): what it is, is known only when it is found.',
    open: true,
  },
  momentary: {
    about:
      'Told by how the page stands at the moment (what has the focus, what is chosen now), not by what the element is: an element picked or recorded is never named by it.',
  },
  outside: {
    about:
      'A line can name it, and it is no part of what the screen shows (an app, a browser, a file, a step).',
  },
  stored: { about: 'Found in a value or in stored data, never on a screen.' },
  context: { about: 'A context a step may name to say where it looks.' },
  examples: { about: "A project's own element type, used by the example sentences." },
};

interface KindLabel {
  label: string;
  said?: string;
  option?: string;
  group?: string;
  colour: string;
}

/**
 * Each word kind's name for people (a heading over its words in the Workbench), what one of its
 * words is called where that is not the kind's id, and for a kind of
 * option a phrase may take, the word naming that option in the phrase's menu (how, saving …), and
 * the Blocks tab group its words are listed in (More when it names none: a new kind needs nothing),
 * and the colour role its words are drawn in, by what they say in a step: an action, a check, a
 * condition, the context, a thing or a value (the Workbench's `style` kind says what each role is).
 * The kinds that are definitions too (element types, value types, states) are named by the
 * registry's kinds; every other kind outside the structure layer has one here (the test checks).
 */
export const KIND_LABELS: Record<string, KindLabel> = {
  verb: { label: 'Actions', group: 'Actions', colour: 'action' },
  claimverb: { label: 'Comparisons', said: 'comparing word', group: 'Checks', colour: 'check' },
  condition: {
    label: 'Conditions',
    said: 'condition word',
    group: 'Conditions, groups and flows',
    colour: 'condition',
  },
  relation: { label: 'Context words', said: 'place word', group: 'Context', colour: 'context' },
  position: { label: 'Positions', said: 'position word', group: 'Context', colour: 'thing' },
  adverb: { label: 'Adverbs', option: 'how', colour: 'action' },
  unit: { label: 'Units', colour: 'value' },
  quantifier: { label: 'How many', said: 'how-many word', colour: 'thing' },
  measure: { label: 'Measures', colour: 'value' },
  member: { label: 'Members', colour: 'value' },
  order: { label: 'Orders', said: 'order word', colour: 'check' },
  saveoption: { label: 'Save options', said: 'save option', option: 'saving', colour: 'action' },
  runoption: { label: 'Run options', said: 'run option', option: 'running', colour: 'action' },
  trackoption: { label: 'Tracking options', said: 'tracking option', option: 'tracking', colour: 'action' },
  endoption: { label: 'End options', said: 'end option', option: 'ending', colour: 'action' },
  mode: { label: 'Modes', said: 'mode word', colour: 'check' },
  actor: { label: 'Actors', colour: 'action' },
  // The articles are part of every thing: none listed as words of their own.
  article: { label: 'Articles', group: '', colour: 'thing' },
};

export const DEFINITIONS: Definitions = {
  kinds: KINDS,
  templates: TEMPLATES,
  words: WORDS,
  members: MEMBERS,
  start: 'Line',
  joiners: ['and', 'or'],
  joinClasses: {
    Item: ['Any', 'ActAny'],
    Claim: ['Claim'],
    Filter: ['Filter'],
    That: ['That'],
    State: ['States'],
    Phrase: ['Step'],
  },
  joinSkips: ['adverb'],
  joinPast: ['('],
  hints: { kinds: ['article', 'be', 'do', 'mode', 'order', 'reference'], never: ['not', 'as'] },
  within: { Thing: 'Any', Value: ['Any', 'ActAny'], Text: 'Value', ActThing: 'ActAny' },
  marks: MARKS,
  tags: TAGS,
  roots: { thing: 'Thing', value: 'data' },
};
