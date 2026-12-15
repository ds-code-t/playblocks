// PlayBlocks' own definitions for the grammar backbone: its kinds, its templates and its words,
// written exactly the way a project would write one (// section 3). Nothing here is special to the engine: change a line and the proof reruns.
//
// How to read it:. What each word and template is:
// `npx playblocks grammar.lookup <word>`.
import {
  type Definitions,
  type KindDef,
  makeForm,
  type TemplateDef,
  type Use,
  type WordDef,
} from './language.ts';
import { CATALOG_TYPES } from './types.ts';

// ---------- kinds ----------

export const KINDS: KindDef[] = [
  // Structure: each word is a rule of the grammar by itself.
  {
    id: 'be',
    layer: 'structure',
    about: 'links a thing to what is claimed about it, and carries the tense',
    roles: [
      { id: 'now', what: 'the present', make: 'key' },
      { id: 'past', what: 'the past' },
    ],
  },
  {
    id: 'do',
    layer: 'structure',
    about: 'carries `not` and the tense in front of a claim verb',
    roles: [
      { id: 'now', what: 'the present', make: 'key' },
      { id: 'past', what: 'the past' },
    ],
  },
  {
    id: 'reference',
    layer: 'structure',
    about: 'points back to a thing, or names the starting set',
    roles: [{ id: 'word', what: 'where a thing stands', make: 'key' }],
  },
  // Grammar words: a small set that fills a slot the templates define; a project may add one.
  {
    id: 'mode',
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
    layer: 'grammar',
    about: 'says who does the step',
    roles: [{ id: 'word', what: 'in front of the verb', make: 'key' }],
  },
  {
    id: 'condition',
    layer: 'grammar',
    about: 'opens a branch: what follows runs depending on whether something holds',
    roles: [{ id: 'word', what: 'opens the condition', make: 'key' }],
  },
  {
    id: 'article',
    layer: 'grammar',
    about: 'the plain how-many: the one meant, or any one',
    roles: [{ id: 'word', what: 'in front of a noun', make: 'key' }],
  },
  {
    id: 'quantifier',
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
    layer: 'grammar',
    about: 'compares an amount with a number',
    roles: [
      { id: 'word', what: 'after `is`, in front of a value', optional: true },
      { id: 'count', what: 'in front of a number of things', optional: true },
    ],
  },
  {
    id: 'position',
    layer: 'grammar',
    about: 'picks by place in a set',
    roles: [{ id: 'word', what: 'in front of a noun', make: 'key' }],
  },
  {
    id: 'relation',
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
    layer: 'grammar',
    about: 'says how something is done or compared',
    roles: [{ id: 'word', what: 'right before a verb or a comparing word', make: 'key' }],
  },
  {
    id: 'saveoption',
    layer: 'grammar',
    about: 'says where a saved value goes and how it is kept',
    roles: [{ id: 'word', what: 'after what `save` keeps, before its name', make: 'key' }],
  },
  {
    id: 'runoption',
    layer: 'grammar',
    about: 'says how a flow or a test is run',
    roles: [{ id: 'word', what: 'after what `run` runs', make: 'key' }],
  },
  {
    id: 'endoption',
    layer: 'grammar',
    about: 'says how a step that ends the test or a flow ends it',
    roles: [{ id: 'word', what: 'after the verb that ends it, or its reason', make: 'key' }],
  },
  {
    id: 'trackoption',
    layer: 'grammar',
    about: 'says what happened to a tracked value',
    roles: [{ id: 'word', what: 'at the end of a `track` step', make: 'key' }],
  },
  {
    id: 'unit',
    layer: 'grammar',
    about: 'the unit of an amount of time',
    roles: [
      { id: 'one', what: 'after 1', make: 'key' },
      { id: 'many', what: 'after any other number', make: 'plural' },
    ],
  },
  // Vocabulary: open sets every project adds to.
  {
    id: 'verb',
    layer: 'vocabulary',
    about: 'the step does something',
    roles: [
      { id: 'base', what: 'with no actor, or after `I`', make: 'key' },
      { id: 's', what: 'after a named actor', make: 's' },
    ],
  },
  {
    id: 'state',
    layer: 'vocabulary',
    about: 'says what a thing is like now',
    roles: [{ id: 'word', what: 'after `is`, or in front of a noun', make: 'key' }],
  },
  {
    id: 'valuetype',
    layer: 'vocabulary',
    about: 'a kind of value: names a part of a thing, says what a value is, or converts it',
    roles: [
      { id: 'one', what: 'everywhere', make: 'key' },
      { id: 'many', what: 'after a number above 1', optional: true },
    ],
  },
  {
    id: 'type',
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
  },
  {
    id: 'chain.steps',
    makes: 'Chain',
    pass: true,
    pattern: 'Steps',
    about: 'The plain sentence: one step or several.',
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
  },
  {
    id: 'mark.cond',
    makes: 'CondSep',
    pattern: "[then] 'then' | [comma] ',' | [colon] ':'",
    about: 'What ends a condition: `then`, a comma or a colon.',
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
      'A step that checks: one check or several, and a name for what it found (held 2026-12-11 09:36). With an actor, the mode word follows it.',
    example: 'ensure the Row is checked',
  },
  {
    id: 'step.define',
    // A whole sentence of its own: it never joins other steps with `and`, `,` or `then`.
    makes: 'Sentence',
    pattern: "[next] TEXT:name 'is' Any:value ':>' | [prev] '<:' TEXT:name 'is' Any:value",
    about:
      'A fused definition (Dan, 2026-12-14 4:40 PM; replaces `given`): gives a name to a thing or a value. Ending in `:>` it belongs to the step after it; starting with `<:`, to the step before it. It runs nothing by itself.',
    example: '"x" is the Row with a "red" Cell :>',
  },
  {
    id: 'repeat',
    makes: 'Repeat',
    pattern: "NUMBER:count 'times'",
    about: 'How many times the action is done.',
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
    makes: 'Action',
    boundTo: 'verb',
    choices: { Obj: ACT },
    pattern: 'Adverb? <base>~Phrase {Obj/s} | Adverb? <s>~Phrase {Obj/s}',
    about: 'A verb and what it acts on. The verb says what it takes: things, values, either, or nothing.',
    example: 'click the "Save" Button',
  },
  {
    id: 'action.put',
    makes: 'Action',
    boundTo: 'verb',
    choices: { A: ACT, B: ACT.slice(0, 4) },
    pattern: 'Adverb? <base>~Phrase {A/s} <link> {B/s} | Adverb? <s>~Phrase {A/s} <link> {B/s}',
    about: 'A verb with two slots and its own fixed word between them.',
    example: 'enter "Dan" into the "Name" Textbox',
  },
  {
    id: 'action.put.optional',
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
    makes: 'Action',
    boundTo: 'verb',
    choices: { A: ACT },
    pattern: 'Adverb? <base>~Phrase {A/s} <flag> | Adverb? <s>~Phrase {A/s} <flag>',
    about: 'A verb, what it acts on, and a fixed phrase of its own that says how.',
    example: 'run "Checkout" passing the current context',
  },
  {
    id: 'action.options',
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
    makes: 'Action',
    boundTo: 'verb',
    choices: { A: ACT, B: ACT, O: ['TrackOpts', 'ShotOpts', 'EndOpts'] },
    pattern:
      'Adverb? <base>~Phrase {A/s} <link> {B/s} {O:options} | Adverb? <s>~Phrase {A/s} <link> {B/s} {O:options}',
    about: "A verb with two slots, and options of the verb's own kind after the second.",
    example: 'track "{{orderId}}" under "order" that was created',
  },
  {
    id: 'saveopts',
    makes: 'SaveOpts',
    seq: true,
    pattern: 'SaveOpt | SaveOpts SaveOpt',
    about: 'Save options, in a row.',
  },
  { id: 'saveopt.word', makes: 'SaveOpt', pass: true, pattern: 'Saveoption', about: 'One save option.' },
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
  },
  { id: 'runopt.word', makes: 'RunOpt', pass: true, pattern: 'Runoption', about: 'One run option.' },
  {
    id: 'runopt.input',
    makes: 'RunOpt',
    pattern: "'passing' Text1:input",
    about: 'A value a run is given as its input.',
    example: 'passing "{{order}}"',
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
  },
  {
    id: 'callopt',
    makes: 'CallOpt',
    pattern: "[context] 'passing' 'the' 'current' 'context' | [input] 'passing' Text1:input",
    about:
      'A call given the current context, or a value as its input (only these: what follows a thing could describe it).',
    example: 'passing "{{order}}"',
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
  },
  { id: 'endopt.word', makes: 'EndOpt', pass: true, pattern: 'Endoption', about: 'One end option.' },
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
    about: 'A filter with nothing before it: it describes anything, and sets the scene for what follows.',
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
    id: 'claim.is',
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
    pattern: 'Group | Pronoun | NounA',
    about: 'A noun a thing can be said to be.',
  },
  {
    id: 'same.one',
    makes: 'Same1',
    pass: true,
    pattern: 'SameN | Lit | Ref',
    about: 'What a thing can be said to be: one, bare.',
  },
  {
    id: 'same',
    makes: 'Same',
    run: true,
    pattern: 'Same1:head | SameN:head Links:links',
    about: 'What a thing can be said to be, and what describes it.',
  },
  {
    id: 'sames',
    makes: 'Sames',
    list: { join: 'Item', comma: 'never' },
    pattern: 'Same',
    about: 'What a thing can be said to be: one or several, joined by `and` or by `or`.',
  },
  {
    id: 'noun.a',
    makes: 'NounA',
    opens: true,
    pattern: 'Article:det Core | Article:det Core Parts:parts | Article:det ValueType:type',
    about: 'A noun with the plain how-many in front: the only kind `is` takes.',
    example: 'is the 2nd checked Row',
  },
  {
    id: 'states',
    makes: 'States',
    list: { join: 'State', comma: 'never' },
    pattern: 'StateItem',
    about: 'States joined by `and` or by `or`: one joiner in a list, and a group to mix them.',
    example: 'visible and (checked or enabled)',
  },
  { id: 'state.one', makes: 'StateItem', pass: true, pattern: 'State', about: 'One state.' },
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
  },
  {
    id: 'dont',
    makes: 'Dont',
    pattern: "[now] Do.now:skip 'not' | [past] Do.past:skip 'not'",
    about: '`not` in front of a claim verb, in the present or the past.',
  },
  { id: 'not', makes: 'Not', pattern: "'not'", about: 'Plain not.' },

  // ----- the predicate families: one pairing, in every position it can stand
  {
    id: 'relation.claim',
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
    id: 'alone.filter',
    family: 'alone',
    makes: 'Filter',
    boundTo: 'claimverb',
    pattern: 'Not? <ing>',
    about: 'A claim verb with no object, as a filter.',
    example: 'the Rows not existing',
  },
  {
    id: 'order.claim',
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

  // ----- slots: what a word may take (thing, value, either), in the shape the template asks for
  {
    id: 'thing.noun',
    makes: '@ThingN',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@NounT | @NounOf | Group | Pronoun',
    about: 'A thing named by a noun: it can be described.',
  },
  {
    id: 'thing.selector',
    makes: '@NounT',
    shapes: ['', 'Act'],
    pattern: "'the' SELECTOR:selector",
    about: "A thing found by a named selector from the project's selectors file (under the hood).",
    example: 'the @ui.nameBox',
  },
  {
    id: 'value.noun',
    makes: 'ValueN',
    pass: true,
    pattern: 'NounP | NounV | Group',
    about: 'A value named by a noun: it can be described.',
  },
  {
    id: 'any.noun',
    makes: '@AnyN',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@NounT | @NounOf | Group | Pronoun | @NounP | @NounV',
    about: 'A thing or a value named by a noun.',
  },
  {
    id: 'thing.one',
    makes: '@Thing1',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@ThingN | Ref',
    about: 'One thing, bare.',
  },
  {
    id: 'value.one',
    makes: 'Value1',
    pass: true,
    pattern: 'ValueN | Lit | Ref | NounW',
    about: 'One value, bare.',
  },
  {
    id: 'any.one',
    makes: '@Any1',
    shapes: ['', 'Act'],
    pass: true,
    pattern: '@AnyN | Lit | Ref | @NounW',
    about: 'One thing or value, bare.',
  },
  {
    id: 'text.one',
    makes: 'Text1',
    pass: true,
    pattern: 'Lit | Ref',
    about: 'One written value or stored value.',
  },
  {
    id: 'thing',
    makes: '@Thing',
    shapes: ['', 'Act'],
    run: true,
    pattern: '@Thing1:head | @ThingN:head Links:links',
    about: 'One thing and what describes it.',
  },
  {
    id: 'value',
    makes: 'Value',
    run: true,
    pattern: 'Value1:head | ValueN:head Links:links',
    about: 'One value and what describes it.',
  },
  {
    id: 'any',
    makes: '@Any',
    shapes: ['', 'Act'],
    run: true,
    pattern: '@Any1:head | @AnyN:head Links:links',
    about: 'One thing or value and what describes it.',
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
  },
  {
    id: 'anys',
    makes: '@Anys',
    shapes: ['', 'Act'],
    list: { join: 'Item', comma: 'never' },
    pattern: '@Any',
    about: 'Things or values joined by `and` or by `or`.',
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
    pattern: '@NounT:of Parts:parts | Group:of Parts:parts | Pronoun:of Parts:parts',
    about:
      'A part of a thing: the value type right after the noun reads it. What follows describes the thing, not the part.',
    example: 'the Row label',
  },
  {
    id: 'noun.value',
    makes: '@NounV',
    shapes: ['', 'Act'],
    opens: true,
    pattern: '@Det:det ValueType:type | @Det:det ValueType.many:type | @Det:det Name ValueType:type',
    about: 'A value named by its kind, with its name in front when it has one.',
    example: 'a number',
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
    makes: 'Group',
    opens: true,
    pattern: "'(' Anys:group ')'",
    about: 'A group: read first, then treated as one piece.',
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
  },
  {
    id: 'det.quant',
    makes: 'Det',
    pass: true,
    pattern: 'Quantifier',
    about: 'A how-many word, where something is asked: in a check or a filter.',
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
  },
  {
    id: 'name',
    makes: 'Name',
    pass: true,
    pattern: 'TEXT | PATTERN | VALUE | REF',
    about: 'The name of a thing, in front of its type.',
  },
  {
    id: 'parts',
    makes: 'Parts',
    seq: true,
    pattern: 'Part | Parts Part',
    about: 'Parts read one after another.',
    example: 'the Row address zip-code',
  },
  {
    id: 'part',
    makes: 'Part',
    pattern: 'ValueType:type | [many] ValueType.many:type | TEXT:name ValueType:type | MEMBER:member',
    about: 'One part: a value type, a named one, or a stored member.',
    example: 'the Link "href" attribute',
  },

  // ----- values
  {
    id: 'lit.quoted',
    makes: 'Quoted',
    pass: true,
    pattern: 'TEXT | VALUE | PATTERN',
    about: 'A value written out in quotes or slashes.',
  },
  { id: 'lit.plain', makes: 'Lit0', pass: true, pattern: 'Quoted | NUMBER', about: 'A value written out.' },
  { id: 'lit', makes: 'Lit', pass: true, pattern: 'Lit0', about: 'A written value, as it is.' },
  {
    id: 'lit.within',
    makes: 'Lit',
    pattern: "Lit0:value 'within' Lit0:by | Ref:value 'within' Lit0:by",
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
  { id: 'ref', makes: 'Ref', pass: true, pattern: 'REF', about: 'A stored value or thing.' },
  {
    id: 'ref.typed',
    makes: 'Ref',
    pattern: 'REF:of Parts:parts',
    about: 'A stored value read as a kind of value, or one of its members.',
    example: '{{a}} number',
  },
];

// ---------- words ----------

const word = (kind: string, key: string, extra: Partial<WordDef> = {}): WordDef => ({ key, kind, ...extra });
const many = (kind: string, keys: string, extra: Partial<WordDef> = {}): WordDef[] =>
  keys.split(', ').map((key) => word(kind, key, extra));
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
const verb = (key: string, uses: Use[], group: string, extra: Partial<WordDef> = {}): WordDef =>
  word('verb', key, { uses, group, ...extra });
const rel = (key: string, obj: string, group: string, extra: Partial<WordDef> = {}): WordDef =>
  word('relation', key, { uses: [{ template: 'relation', accepts: { Obj: obj } }], group, ...extra });
const claimVerb = (key: string, obj: string, group: string, extra: Partial<WordDef> = {}): WordDef =>
  word('claimverb', key, { uses: [{ template: 'claimverb', accepts: { Obj: obj } }], group, ...extra });

/** The catalog types the grammar itself relies on: a project may not redefine them. */
const FIXED_TYPES: Record<string, string> = {
  Element: 'the type every thing has',
  'Active Element': 'the one thing that has the focus',
  Loading: 'what the page shows while it is busy',
};

/** A note for a word that no decision placed: it is sorted by where it fits. */

export const WORDS: WordDef[] = [
  // ----- structure
  word('be', 'is', {
    forms: { past: 'was' },
    aliases: [
      { text: 'are', role: 'now', tags: ['many'] },
      { text: 'were', role: 'past', tags: ['many'] },
    ],
    fixed: 'the linking word of every claim',
  }),
  word('do', 'does', {
    forms: { past: 'did' },
    aliases: [{ text: 'do', role: 'now', tags: ['many'] }],
    fixed: 'carries `not` for every claim verb',
  }),
  word('reference', 'it', {
    aliases: [
      { text: 'them', role: 'word', tags: ['many'] },
      { text: 'they', role: 'word', tags: ['many', 'subject'] },
    ],
    fixed: 'points back to the thing the lines above are about',
  }),
  word('reference', 'anything', { fixed: 'names the starting set' }),

  // ----- grammar words
  word('mode', 'ensure', { about: 'The default: a step with no mode word is an `ensure`.' }),
  word('mode', 'verify', { forms: { cond: 'verified' } }),
  word('mode', 'try', { forms: { cond: 'able to' } }),
  word('actor', 'I', { uses: [{ template: 'actor.self' }] }),
  word('actor', 'User', { uses: [{ template: 'actor.named' }] }),
  word('condition', 'if', { uses: [{ template: 'cond.branch' }] }),
  word('condition', 'until', { uses: [{ template: 'cond.loop' }] }),
  word('article', 'the'),
  word('article', 'a', { aliases: [{ text: 'an', role: 'word', tags: ['before a vowel'] }] }),
  word('quantifier', 'every', { forms: { group: 'all', act: 'every', actof: 'all' } }),
  word('quantifier', 'any', { forms: { group: 'any', act: 'any', actof: 'any' } }),
  word('quantifier', 'some', {
    forms: { group: 'some' },
    about: 'Only where something is asked: `click some …` does not say which (held 2026-12-12 23:36).',
  }),
  word('quantifier', 'no', { forms: { group: 'none', act: 'no', actof: 'none' } }),
  word('order', 'greater than', {
    forms: { word: 'greater than', count: 'more than' },
    uses: [{ template: 'order' }],
    group: 'order',
  }),
  word('order', 'less than', {
    forms: { word: 'less than', count: 'fewer than' },
    uses: [{ template: 'order' }],
    group: 'order',
  }),
  word('order', 'at least', {
    forms: { word: 'at least', count: 'at least' },
    uses: [{ template: 'order' }],
    group: 'order',
  }),
  word('order', 'at most', {
    forms: { word: 'at most', count: 'at most' },
    uses: [{ template: 'order' }],
    group: 'order',
  }),
  word('order', 'exactly', {
    forms: { count: 'exactly' },
    uses: [{ template: 'order.count' }, { template: 'order.of' }],
    group: 'order',
    about: 'A how-many only. As a claim it is `is` or `equals`; as a way of comparing it is `precisely`.',
  }),
  word('position', 'first'),
  word('position', 'last'),
  ...many('position', 'next, previous, new, other', {
    about:
      '`next` is the thing after `it` on the page, `previous` the one before it (`click the next Button`); for a Tab or a Browser, the one to the right or left of the current one. `new` is the tab or browser opened last; `other` the one that is not current.',
  }),
  rel('in', 'Any', 'inclusion'),
  rel('of', 'Thing', 'inclusion'),
  rel('from', 'Any', 'inclusion'),
  rel('for', 'ActAny', 'inclusion', {
    about: 'What follows is done for each: it takes the how-many words of an action (`for 3 Buttons:`).',
  }),
  rel('near', 'Thing', 'place'),
  rel('above', 'Thing', 'place'),
  rel('below', 'Thing', 'place'),
  rel('left of', 'Thing', 'place'),
  rel('right of', 'Thing', 'place'),
  rel('before', 'Any', 'order', {
    about: 'Earlier in the order of what it compares: on the page for things, in the list for values.',
  }),
  rel('after', 'Any', 'order', {
    about: 'Later in the order of what it compares: on the page for things, in the list for values.',
  }),
  word('relation', 'between', { uses: [{ template: 'span', accepts: { Obj: 'Any' } }], group: 'order' }),
  claimVerb('contains', 'Any', 'inclusion'),
  claimVerb('equals', 'Value', 'identity'),
  claimVerb('starts with', 'Value', 'inclusion'),
  claimVerb('ends with', 'Value', 'inclusion'),
  claimVerb('overlaps', 'Thing', 'place'),
  claimVerb('with', 'Any', 'inclusion', {
    forms: { one: 'has', many: 'have', ing: 'with', past: 'had' },
    about: 'The filter is `with`; the claim is `has`.',
  }),
  word('claimverb', 'exists', { uses: [{ template: 'alone' }], group: 'presence' }),
  ...many('adverb', 'loosely, precisely, literally, numerically', { group: 'comparing' }),
  word('adverb', 'immediately', { group: 'timing' }),
  ...many('adverb', 'horizontally, vertically, straight', {
    group: 'path',
    about: 'The path the mouse takes: `horizontally hover over …` moves along first, then down.',
  }),
  ...many('saveoption', 'to the step, to the parent, to the test, to the run', { group: 'where' }),
  ...many('endoption', 'anyway, without cleanup', {
    about:
      '`pass the test anyway` passes after soft failures; `without cleanup` skips the cleanup steps (locked 2026-12-03).',
  }),
  ...many('saveoption', 'kept whole, kept constant, kept secret, kept per writer, kept single', {
    group: 'how',
  }),
  ...many(
    'saveoption',
    'keeping numbers only, keeping text only, keeping non-blank only, keeping non-null only, requiring numbers, requiring text, requiring non-blank, requiring non-null',
    { group: 'rules' },
  ),
  ...many(
    'runoption',
    'passing the current context, in the background, with its own settings, when the test ends',
  ),
  ...many('trackoption', 'that was created, that was reused, that was modified, that was closed'),
  ...many('unit', 'millisecond, second, minute, hour, day'),

  // ----- verbs
  ...['click', 'double-click', 'right-click', 'hover over', 'press the mouse on'].map((k) =>
    verb(k, [does('Thing')], 'input'),
  ),
  ...['close', 'expand', 'collapse', 'minimize', 'maximize', 'switch to', 'accept', 'dismiss'].map((k) =>
    verb(k, [does('Thing')], 'outcome'),
  ),
  verb(
    'open',
    [does('Thing'), { template: 'action.options', accepts: { A: 'ActThing', O: 'OpenOpts' } }],
    'outcome',
    {
      about:
        'A Browser may be opened with settings: `open a new Browser having "Device" set to "iPhone 13" as "Phone"`.',
    },
  ),
  verb('clear', [does('Any')], 'outcome', {
    about: 'A field, or a part of the Browser: `clear the Browser "token" cookie`.',
  }),
  verb('enter', [maybePuts('Value', 'into', 'Thing')], 'input', {
    about: 'With no target it goes into the Active Element.',
  }),
  verb('paste', [maybePuts('Value', 'into', 'Thing')], 'input'),
  verb('press', [maybePuts('Text', 'on', 'Thing')], 'input', {
    about:
      'Takes key names only, so it cannot be mistaken for `press the mouse on`. `press "Enter" on the "Search" Textbox` says where.',
  }),
  ...['middle-click', 'shift-click', 'control-click', 'alt-click', 'meta-click'].map((k) =>
    word('verb', k, { variantOf: 'click', group: 'input', about: 'A variant of `click`.' }),
  ),
  verb('scroll', [maybePuts('-', 'to', 'Thing')], 'input'),
  ...['scroll up', 'scroll down', 'scroll left', 'scroll right'].map((k) =>
    verb(k, [maybePuts('-', 'by', 'Value')], 'input', {
      about: '`scroll down by 600`: so many pixels; with no amount, one screen.',
    }),
  ),
  verb('drag', [puts('Thing', 'to', 'Thing'), puts('Thing', 'by', 'Value')], 'input', {
    about: "`drag the Slider by '40, 0'`: an offset is a value read by its shape.",
  }),
  verb('release the mouse', [maybePuts('-', 'on', 'Thing')], 'input'),
  verb('move the mouse', [puts('-', 'to', 'Thing'), puts('-', 'by', 'Value')], 'input'),
  verb('navigate to', [does('Any')], 'input', {
    about: 'An address, or a named App or Page: `navigate to the "Kitchen" Page`.',
  }),
  ...['go back', 'go forward', 'reload the page'].map((k) => verb(k, [does('-')], 'input')),
  verb('set', [puts('Any', 'to', 'Value')], 'outcome'),
  verb('select', [puts('Text', 'from', 'Thing')], 'outcome', {
    about: 'Takes written values only: `from` after a described thing would be a filter.',
  }),
  verb('attach', [puts('Any', 'to', 'Thing')], 'outcome', {
    about:
      'A file by its name, or a new File made first: `attach a new "notes.txt" File containing "{{notes}}" to …`.',
  }),
  verb('wait for', [does('Any')], 'outcome'),
  verb(
    'save',
    [does('Any'), { template: 'action.options', accepts: { A: 'ActAny', O: 'SaveOpts' } }],
    'data',
    {
      about:
        'Keeps what it names. The name is the step\'s own `as "…"`, like any step\'s; with none, it is named after what it found (held 2026-12-13 02:05).',
    },
  ),
  verb('get', [does('Any')], 'data'),
  verb('insert', [puts('Value', 'into', 'Value')], 'data'),
  verb('log', [does('Value')], 'flow', {
    about: 'Logs at the info level; `trace`, `debug` and `warn` log at theirs.',
  }),
  ...['trace', 'debug', 'warn'].map((k) =>
    verb(k, [does('Value')], 'flow', { about: `Logs at the ${k} level.` }),
  ),
  verb('fail the step', [puts('-', 'with', 'Value')], 'flow', {
    fixed: 'fails the step',
    about: 'Logs at the error level, which fails the step.',
  }),
  verb('log in', [maybePuts('-', 'to', 'Thing')], 'flow', {
    about: 'With no place named it logs in where the project says.',
  }),
  verb('run', [does('Text'), { template: 'action.options', accepts: { A: 'Text', O: 'RunOpts' } }], 'flow', {
    about:
      '`run "Checkout" using the "admin" Profile`; `run "Checkout" passing the current context` lets it read what the calling step can read (locked 2026-12-12 23:48); `passing "{{order}}"` gives it an input.',
  }),
  ...['run test', 'run flow'].map((k) =>
    word('verb', k, {
      variantOf: 'run',
      group: 'flow',
      about: 'The run step with the kind of thing said (held 2026-12-11 15:20).',
    }),
  ),
  ...['go offline', 'go online', 'audit the page'].map((k) => verb(k, [does('-')], 'flow')),
  verb('block requests to', [does('Text')], 'flow'),
  verb('answer', [puts('Text', 'with', 'Value'), puts('Text', 'to', 'Thing')], 'flow', {
    about:
      '`answer "/api/orders" with "{{orders}}"`: the page\'s calls to that address get this answer; `with a "500" status` answers with a status. `answer "Ava" to the Dialog`: the answer a prompt gets.',
  }),
  verb('stop answering', [does('Text')], 'flow'),
  verb('advance', [puts('Thing', 'by', 'Value')], 'flow', { about: '`advance the Clock by 2 minutes`.' }),
  verb('add', [puts('ActThing', 'to', 'Thing')], 'flow', { about: '`add a Passkey to the Browser`.' }),
  verb('use', [does('ActThing')], 'flow', { about: '`use the "{{keys}}" Passkeys`.' }),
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
      fixed: 'ends the run',
      about:
        "Ends the test here, passed: every later step is skipped. The reason goes after `with`; `anyway`, `without cleanup` and `returning …` say how (the end step, locked 2026-12-03, in the grammar core's wording).",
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
      fixed: 'ends the run',
      about:
        "Ends the test here, failed softly: the run goes on to the next test. The reason goes after `with`; `anyway`, `without cleanup` and `returning …` say how (the end step, locked 2026-12-03, in the grammar core's wording).",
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
      fixed: 'ends the run',
      about:
        "Ends this flow here, passed, and goes back to what ran it (outside a flow it ends the test). The reason goes after `with`; `anyway`, `without cleanup` and `returning …` say how (the end step, locked 2026-12-03, in the grammar core's wording).",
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
      fixed: 'ends the run',
      about:
        "Ends this flow here, failed. The reason goes after `with`; `anyway`, `without cleanup` and `returning …` say how (the end step, locked 2026-12-03, in the grammar core's wording).",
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
      fixed: 'ends the run',
      about:
        "Ends this flow here, failed softly. The reason goes after `with`; `anyway`, `without cleanup` and `returning …` say how (the end step, locked 2026-12-03, in the grammar core's wording).",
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
      about: '`track "{{orderId}}" under "order" that was created`.',
    },
  ),
  verb('forget', [does('Text')], 'data'),
  verb('pause', [maybePuts('Thing', 'at', 'Value')], 'flow', {
    about: "`pause the Clock at '10:00'`.",
  }),
  verb('resume', [does('Thing')], 'flow', { about: '`resume the Clock`.' }),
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
      fixed: 'ends the run',
      about:
        "Ends the test here, failed. The reason goes after `with`; `anyway`, `without cleanup` and `returning …` say how (the end step, locked 2026-12-03, in the grammar core's wording).",
    },
  ),
  verb(
    'leave',
    [does('Thing'), { template: 'action.options', accepts: { A: 'ActThing', O: 'EndOpts' } }],
    'flow',
    {
      fixed: 'ends the run',
      about:
        'Ends a named block the step is inside, passed: `leave the "Checkout" Step`; `fail the "Checkout" Step` ends it failed (a call of the grammar core, 2026-12-13).',
    },
  ),
  ...['fail', 'soft-fail'].map((k) =>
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
      {
        fixed: 'ends the run',
        about: `Ends a named block the step is inside, ${k === 'fail' ? 'failed' : 'failed softly'}: \`${k} the "Checkout" Step because "no stock"\` (\`with\` after a thing would read as a filter).`,
      },
    ),
  ),
  verb(
    'call',
    [does('Any'), { template: 'action.options', accepts: { A: 'ActAny', O: 'CallOpts' } }],
    'flow',
    {
      about:
        '`call the "Create order" Service`, or a stored function; it is given an input or the current context (`passing "{{order}}"`, `passing the current context`).',
    },
  ),
  verb('return', [does('Any')], 'flow', { fixed: 'ends a called step with what it names' }),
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
      about: 'With a margin: `take a screenshot of the "Total" Section reaching 10 pixels around it`.',
    },
  ),

  // ----- states
  ...many('state', 'visible, displayed, invisible, hidden, present', { group: 'presence' }),
  ...many(
    'state',
    'checked, unchecked, selected, unselected, enabled, disabled, expanded, collapsed, minimized, maximized, pressed, unpressed',
    { group: 'control' },
  ),
  ...many(
    'state',
    'required, optional, focused, editable, read-only, empty, filled, blank, invalid, valid, inert, interactive, busy, current',
    { group: 'field' },
  ),
  ...many('state', 'true, false, truthy, falsy, resolved', { group: 'value' }),
  ...many('state', 'running, finished, passed, failed', { group: 'step' }),
  word('state', 'alike', {
    group: 'picture',
    about:
      'A Clip or a Frozen Page is alike when the page looks as it did when it was kept: `ensure the "Checkout" Clip is alike`.',
  }),

  // ----- value types
  ...many(
    'valuetype',
    'text, boolean, color, time, duration, regex, query, element, uuid, lowercase, uppercase, count, content, identifier, raw, mask, key, zip-code',
  ),
  word('valuetype', 'number', {
    forms: { many: 'numbers' },
    aliases: [
      { text: 'integer', role: 'one' },
      { text: 'float', role: 'one' },
    ],
  }),
  word('valuetype', 'date', { forms: { many: 'dates' } }),
  word('valuetype', 'data', {
    aliases: [
      { text: 'json', role: 'one' },
      { text: 'yaml', role: 'one' },
      { text: 'xml', role: 'one' },
    ],
  }),
  word('valuetype', 'email', { forms: { many: 'emails' } }),
  word('valuetype', 'url', { forms: { many: 'urls' } }),
  word('valuetype', 'phone', { forms: { many: 'phones' } }),
  word('valuetype', 'address', {
    forms: { many: 'addresses' },
    aliases: [{ text: 'loose-address', role: 'one' }],
  }),
  word('valuetype', 'label', { forms: { many: 'labels' } }),
  word('valuetype', 'value', { forms: { many: 'values' } }),
  word('valuetype', 'attribute', { forms: { many: 'attributes' } }),
  word('valuetype', 'error', { forms: { many: 'errors' } }),
  word('valuetype', 'warning', { forms: { many: 'warnings' } }),
  word('valuetype', 'info'),
  word('valuetype', 'status', {
    forms: { many: 'statuses' },
    about: 'An HTTP status: `with a "500" status`.',
  }),
  word('valuetype', 'likeness', {
    about: 'How alike, in percent: `ensure the "Checkout" Clip likeness is at least 80`.',
  }),
  word('valuetype', 'setting', {
    forms: { many: 'settings' },
    about: 'A setting of the Browser: `set the Browser "Screen size" setting to "375x812"`.',
  }),
  word('valuetype', 'cookie', { forms: { many: 'cookies' } }),
  word('valuetype', 'option', {
    forms: { many: 'options' },
    about:
      'The options a Dropdown offers: `ensure the "Color" Dropdown options equal "Red" and "Blue"` (all of them, in any order), `… options contain "Red"`.',
  }),
  ...many('valuetype', 'local-storage, session-storage'),
  word('valuetype', 'round', {
    forms: { many: 'rounds' },
    about: 'How many times a loop has gone round: `the Step round`.',
  }),
  word('valuetype', 'title', { about: 'The page title: `ensure the title is "Main"`.' }),
  ...many('valuetype', 'resolve, unmask', {
    about: '`resolve` and `unmask` take a tagged value back to its plain form.',
  }),

  // ----- types: the ones the grammar itself relies on, the catalog PlayBlocks ships, the things steps
  // act on outside the page, and a few of a project's own for the examples
  word('type', 'Match', { fixed: 'what a pattern or a value type finds in a text' }),
  word('type', 'Data', { forms: { many: 'Data' }, fixed: 'what a query finds in stored data' }),
  word('type', 'Root Context', { fixed: 'the context every step can name to get out of the current one' }),
  word('type', 'Default Context', { fixed: 'the context a line starts in' }),
  ...CATALOG_TYPES.map((t) =>
    word('type', t.name, {
      forms: t.plural ? { many: t.plural } : undefined,
      aliases: (t.also ?? []).flatMap((text) => [
        { text, role: 'one' },
        { text: makeForm(text, 'plural') as string, role: 'many' },
      ]),
      fixed: FIXED_TYPES[t.name],
      group: 'catalog',
    }),
  ),
  ...many('type', 'Parent, Child, Ancestor, Descendant', {
    group: 'relative',
    about:
      'Proposed in the plan (4.3): found from what stands on their left (`a Row with a Child that is a Cell`, `the Parent of the Active Element`).',
  }),
  ...many(
    'type',
    'App, Browser, Page, Clock, Download, Request, Profile, Step, Service, File, Passkey, Clip, Frozen Page',
    {
      group: 'outside the page',
      about:
        'Things steps act on outside the page (`open the "Notepad" App`, `wait for the Download`). Not in the element catalog.',
    },
  ),
  ...many('type', 'Record, Header, Footer, Address, Price, Status', {
    group: 'examples',
    about: "A project's own type, here for the example sentences.",
  }),
];

// ---------- the fixed words and marks: what each does (for lookup; the templates hold the rules) ----------

export const MARKS: [string, string][] = [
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
  ['not', 'Plain not: after `is`, after `does`, or in front of a filter.'],
  ['as', 'Gives what stands before it a name.'],
  [':>', 'Ends a definition that belongs to the step after it: `"x" is the Row with a "red" Cell :>`.'],
  ['<:', 'Starts a definition that belongs to the step before it: `<: "x" is the Row with a "red" Cell`.'],
  ['else', 'Answers the nearest `if` before it that has no `else` yet.'],
  ['times', 'After a number: how many times.'],
  ['only', 'In `the only`: these and no others.'],
  ['within', 'Right after a written or stored value: how far off what is compared with it may be.'],
  ['"…"', 'A name or a text, in double quotes.'],
  ["'…'", 'A value, in single quotes; doubled single quotes fence a value that holds one.'],
  ['[~raw: …~]', 'A tagged literal: a value with its kind written inside the brackets.'],
  ['/…/', 'A pattern.'],
  ['{{…}}', 'A stored value or thing, by name.'],
  ['#2', 'A pick by number, right after the type: `Row #2`, `Row #2 from last`, `Rows #1 to #3`.'],
  ['2nd', 'A place by number, in front of the type.'],
  ['.name', 'A stored member, right after a value or a thing with no space.'],
];

export const DEFINITIONS: Definitions = {
  kinds: KINDS,
  templates: TEMPLATES,
  words: WORDS,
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
};
