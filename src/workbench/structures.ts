// The table of structures: every block of the spec shape around the steps (a test, a group of
// tests, a step group, a log block, a repeat, a lock, a table, a call, an if and a loop in code, a
// flow, a parked block and the rest), one row each, and nothing about a structure is said anywhere
// else. A row holds the block that draws it, the kind of the spec model it is read into and written
// from, the library call it writes, its parts, what it is, an example as a spec writes it, its group
// and its colour role. The spec reader and writer (`spec.ts`), the block catalog (`tables.ts`), the
// Blockly blocks (served in `tables.js`) and the guide's blocks page read it.
//
// A part whose choices are words of the grammar names their set (`words`), never lists them, and the
// page fills its menu from the grammar it is served; a part whose choices are one of the library's
// own forms names that table (`forms`). Only choices that are no words of the grammar are written
// here (`choices`).
import { IF_FORMS, LOG_TYPES, savePlaces } from '../steps/index.ts';
import type { Block } from './spec.ts';

/**
 * The groups of the blocks, the same in the profile's Blocks tab, the block catalog (`wb.blocks`)
 * and the tutorials: the step block at the top of the tab, the groups the tab unfolds, and the blocks
 * a file holds, which a right-click on the canvas adds. A kind of the grammar's words names the
 * group it is listed in by the group's name.
 */
export const GROUPS = [
  { id: 'step', name: 'Step', where: 'top' },
  { id: 'things', name: 'Things', where: 'tab' },
  { id: 'actions', name: 'Actions', where: 'tab' },
  { id: 'checks', name: 'Checks', where: 'tab' },
  { id: 'conditions', name: 'Conditions, groups and flows', where: 'tab' },
  { id: 'context', name: 'Context', where: 'tab' },
  { id: 'more', name: 'More', where: 'tab' },
  { id: 'file', name: 'In a file', where: 'canvas' },
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];

/**
 * The sets of the grammar's words a part's choices may be, each read from the grammar in force: the
 * page fills the part's menu from the set of the same name it is served (`phrases.schema`).
 */
export const WORD_SETS = {
  savePlaces: {
    about:
      'The save options that say where a saved value goes, as the grammar in force writes them (`to the test`).',
    words: (cwd?: string): string[] => savePlaces(cwd),
  },
};
type WordSet = keyof typeof WORD_SETS;

/**
 * The library's own tables of forms a part's choices may be (`src/steps/modes.ts`), each named as
 * `phrases.schema` serves it: the forms of the condition block, what a log block is, what a repeat
 * block's slot may be, and what a failure does.
 */
type FormSet = 'ifForms' | 'logTypes' | 'repeatSlots' | 'ifItFails';

/** One choice a part offers that is no word of the grammar. */
interface Choice {
  value: string;
  label: string;
}

interface PartBase {
  /** The key it is kept under in the spec model. */
  key: string;
  label: string;
  about: string;
  /** The block's field that shows it, when one does. */
  field?: string;
  /** What a new block shows in that field. */
  text?: string;
  /** Its name in the options the call is given, when it is written there. */
  option?: string;
  /** It is the name the block has in code: one that code can have, and that nothing else of its place has. */
  inCode?: true;
}
/**
 * One part of a structure: a value of a kind; one of its own choices; one of the grammar's words,
 * named by their set; or one of the library's forms, named by their table.
 */
export type Part =
  | (PartBase & {
      kind:
        | 'text'
        | 'number'
        | 'flag'
        | 'code'
        | 'sentence'
        | 'steps'
        | 'table'
        | 'settings'
        | 'map'
        | 'rows';
    })
  | (PartBase & { kind: 'choice'; choices: readonly Choice[] })
  | (PartBase & { kind: 'words'; words: WordSet })
  | (PartBase & { kind: 'form'; forms: FormSet });

/**
 * What part of a step's reading a block draws, as the grammar cuts a line into pieces: the whole
 * line, a kind of phrase, or a piece of a phrase (what it acts on or checks, a value).
 */
export type Draws =
  | { line: true }
  | { phrase: 'do' | 'check' | 'if' | 'else' | 'within' }
  | { piece: 'query' | 'value' };

/** One structure. */
interface Structure {
  /** The Blockly block that draws it; a parked block is drawn by the blocks it holds. */
  block?: string;
  /** Its plain name. */
  name: string;
  /** The kind of the spec model it is read into and written from. */
  kind: Block['kind'];
  /** The library call it writes, or the code it is when it writes none. */
  call: string;
  /** What it is. */
  about: string;
  /** How a spec writes it. */
  example: string;
  group: GroupId;
  /** The colour role its block is drawn in; none for a structure with no block of its own. */
  role?: string;
  parts: readonly Part[];
  /** The names its code may write that come from the package, so an edited file imports them. */
  imports?: readonly string[];
  /** Added at the end of the open file by a right-click on the canvas: the menu's words, the first title, and which files hold it. */
  add?: { label: string; title: string; in: 'tests' | 'flows' };
  /** Its view (the profile in force at it, with every setting it holds or inherits) can be exported as a profile. */
  view?: true;
  /** The part of a step's reading it draws, when it draws one. */
  draws?: Draws;
  /** The steps inside it run again each pass (a loop): the look draws them in a loop's region. */
  runsAgain?: true;
}

// ---------- the parts several structures share ----------

const SAVE_AS: Part = {
  key: 'saveAs',
  label: 'save as',
  about: 'The name its result is kept under in code (`const x = await …`).',
  kind: 'text',
  inCode: true,
};
const IF_IT_FAILS: Part = {
  key: 'ifItFails',
  label: 'if it fails',
  about: 'What a failure does to the test: stop it (the default), keep going marked failed, or ignore it.',
  kind: 'form',
  forms: 'ifItFails',
};
const SETTINGS: Part = {
  key: 'settings',
  label: 'settings',
  about: 'Its own unnamed profile: settings for it and what is inside it (Settings…).',
  kind: 'settings',
  option: 'profile',
};
const TABLE: Part = {
  key: 'table',
  label: 'table',
  about: 'A small table of its own (Table…), read by the steps inside as `{{table}}`.',
  kind: 'table',
  option: 'table',
};
const SKIP: Part = {
  key: 'skip',
  label: 'switched off',
  about: 'Skipped when the test runs, with everything inside it.',
  kind: 'flag',
  option: 'skip',
};
const BODY: Part = { key: 'body', label: 'steps', about: 'The steps inside it.', kind: 'steps' };
const NESTED: Part = {
  key: 'body',
  label: 'nested steps',
  about: 'Steps nested under it, run after its sentence inside its step.',
  kind: 'steps',
};
const text = (key: string, label: string, about: string, more: Partial<PartBase> = {}): Part => ({
  key,
  label,
  about,
  kind: 'text',
  ...more,
});
const STEP_PARTS = (sentence: Part, saveAs: Part = SAVE_AS): Part[] => [
  sentence,
  saveAs,
  IF_IT_FAILS,
  SETTINGS,
  TABLE,
  SKIP,
  NESTED,
];

/** Every structure, each group's in the order the Blocks tab shows them. */
export const STRUCTURES: readonly Structure[] = [
  {
    block: 'pb_line',
    name: 'step',
    draws: { line: true },
    kind: 'step',
    call: 'pb',
    about: 'One step: its phrases in a row, cut by the grammar. A colon at the end nests steps under it.',
    example: `await pb('click the "Save" Button');`,
    group: 'step',
    role: 'step-line',
    parts: STEP_PARTS({
      key: 'sentence',
      label: 'sentence',
      about: 'The step, read by the grammar: its phrases side by side.',
      kind: 'sentence',
    }),
    imports: ['pb', 'table'],
    view: true,
  },
  {
    block: 'pb_call',
    name: 'call a service',
    kind: 'call',
    call: '<flow or function>(…)',
    about:
      'A call of a flow or a function of the project with its arguments, one argument for each of its parameters; right-click opens its definition, or runs it in the background.',
    example: 'await checkout({ user: "Ada" });',
    group: 'actions',
    role: 'call',
    parts: [
      text('name', 'name', 'The flow or function it calls.', { field: 'NAME' }),
      { key: 'args', label: 'arguments', about: 'The arguments, as written in code.', kind: 'code' },
      { ...SAVE_AS, field: 'SAVEAS' },
      text(
        'background',
        'in the background',
        'Run in the background under this name; the test moves straight on.',
      ),
    ],
    imports: ['inBackground'],
  },
  {
    block: 'pb_log',
    name: 'log block',
    kind: 'log',
    call: 'log',
    about:
      'A log block: steps inside it, a message when it starts, one when it finishes and one if it fails; its type is a level, or a container (no messages: it holds steps and passes its settings to them), or ensure or verify. It gives back true or false.',
    example: `await log('Checking out', async () => {\n  await pb('click the "Pay" Button');\n}, { done: 'Paid' });`,
    group: 'actions',
    role: 'log',
    parts: [
      {
        key: 'type',
        label: 'type',
        about: 'What it is: a log at a level, a container, ensure or verify.',
        kind: 'form',
        forms: 'logTypes',
        field: 'TYPE',
        option: 'type',
      },
      text('message', 'message', 'The message logged when it starts.', {
        field: 'MESSAGE',
        text: 'Checking out',
      }),
      text('done', 'when done', 'A message logged when the steps inside finish, or steps run then.', {
        field: 'DONE',
        option: 'done',
      }),
      text(
        'failed',
        'when it fails',
        'A message logged when one of them fails, or steps run then (`{{$error}}` reads the failure).',
        { field: 'FAILED', option: 'failed' },
      ),
      { ...IF_IT_FAILS, option: 'ifItFails' },
      text('name', 'name', 'The name its record is kept under.', { option: 'name' }),
      {
        key: 'screenshot',
        label: 'screenshot',
        about: 'A picture when it ends: of the screen, or of part of it.',
        kind: 'flag',
        option: 'screenshot',
      },
      SETTINGS,
      TABLE,
      SKIP,
      SAVE_AS,
      BODY,
    ],
    imports: ['log', ...LOG_TYPES.flatMap((t) => ('helper' in t ? [t.helper] : [])), 'table'],
    view: true,
  },
  {
    block: 'pb_repeat',
    name: 'repeat',
    kind: 'repeat',
    call: 'repeat',
    about:
      'Repeat the steps inside: a number of times, while or until a condition holds (checked at the top before each pass, or at the bottom after it), or for every or any item of a list or row of a table. Inside, `{{pass}}` is the pass number; for a list the current item can be the context of the steps inside.',
    example: `await repeat(3, async () => {\n  await pb('click the "Next" Button');\n});`,
    group: 'conditions',
    role: 'loop',
    runsAgain: true,
    parts: [
      {
        key: 'slot',
        label: 'repeat',
        about: 'What it repeats by: a number of times, while, until, for every, for any, for every row of.',
        kind: 'form',
        forms: 'repeatSlots',
        field: 'MODE',
      },
      {
        key: 'value',
        label: 'value',
        about: 'The number, the condition or the list, as written in code.',
        kind: 'code',
        field: 'VALUE',
      },
      {
        key: 'bottom',
        label: 'checked at the bottom',
        about: 'The condition is checked after each pass, so the steps run once first.',
        kind: 'flag',
        option: 'check',
      },
      text('counter', 'counter', 'The name the pass number is read by, when not `pass`.', {
        option: 'counter',
      }),
      {
        key: 'context',
        label: 'use as context',
        about: 'The current item is the context of the steps inside.',
        kind: 'flag',
        option: 'context',
      },
      SETTINGS,
      TABLE,
      SKIP,
      SAVE_AS,
      BODY,
    ],
    imports: ['repeat', 'table'],
    view: true,
  },
  {
    block: 'pb_whenever',
    name: 'whenever',
    kind: 'step',
    call: 'pb',
    about:
      'Triggers, one per row: when a condition happens (the page loads, a step ends, every 5 seconds), its one step runs at the next safe point; watched while the steps inside run, and not outside them.',
    example: `await pb('whenever the page loads, log "loaded"');`,
    group: 'conditions',
    role: 'whenever',
    runsAgain: true,
    parts: [
      {
        key: 'rows',
        label: 'triggers',
        about: 'One whenever line per trigger: its condition, the step it runs and its options.',
        kind: 'rows',
      },
      SETTINGS,
      SKIP,
      BODY,
    ],
    view: true,
  },
  {
    block: 'pb_group',
    name: 'step group',
    kind: 'group',
    call: 'step',
    about:
      'A named step that holds other steps; it shows as one step in the report. Boxed, an error inside points at it.',
    example: `await step('Fill in the address', async () => {\n  await pb('enter "Main St" into the "Street" Field');\n});`,
    group: 'conditions',
    role: 'step-group',
    parts: [
      text('title', 'title', 'Its name in the report.', { field: 'TITLE', text: 'group' }),
      {
        key: 'box',
        label: 'boxed',
        about: 'An error inside points at this step.',
        kind: 'flag',
        field: 'BOX',
        option: 'box',
      },
      SKIP,
      BODY,
    ],
    imports: ['step'],
    view: true,
  },
  {
    block: 'pb_run',
    name: 'run a flow or test',
    kind: 'step',
    call: 'pb',
    about:
      'Run a flow (by its name, wherever it is defined), a test (its file and title, as its own run) or a service call from calls/, by name. It has a slot for each input the flow declares, with a menu of what its kind may be set to, one for a whole map of values, the key that what it saves is read by, the named set of values it takes, and a tick for each way it may go (in the background, in isolation and the rest). Steps dragged under it run after it.',
    example: `await pb('run "Checkout"');`,
    group: 'conditions',
    role: 'call',
    parts: STEP_PARTS(
      {
        key: 'sentence',
        label: 'sentence',
        about: 'The one run or call phrase it is, as the grammar writes it.',
        kind: 'sentence',
      },
      { ...SAVE_AS, field: 'SAVEAS' },
    ),
    imports: ['pb', 'table'],
    view: true,
  },
  {
    block: 'pb_lock',
    name: 'lock',
    kind: 'lock',
    call: 'lock',
    about:
      'Steps that hold a lock on a key (a host, a login, the machine): everyone who works out the same key shares one pool. Slots: how many at once (1: one at a time); gap: at least this many ms between two entries; weight: how many slots these steps take.',
    example: `await lock({ key: '{{$PAGE.host}}', slots: 2 }, async () => {\n  await pb('click the "Book" Button');\n});`,
    group: 'conditions',
    role: 'lock',
    parts: [
      text('key', 'lock on', 'What it locks on; a template is worked out.', {
        field: 'KEY',
        text: '{{$PAGE.host}}',
        option: 'key',
      }),
      {
        key: 'slots',
        label: 'slots',
        about: 'How many hold it at once.',
        kind: 'number',
        field: 'SLOTS',
        text: '1',
        option: 'slots',
      },
      {
        key: 'gap',
        label: 'gap ms',
        about: 'At least this many ms between two entries.',
        kind: 'number',
        field: 'GAP',
        option: 'gap',
      },
      {
        key: 'weight',
        label: 'weight',
        about: 'How many slots these steps take.',
        kind: 'number',
        field: 'WEIGHT',
        option: 'weight',
      },
      SAVE_AS,
      BODY,
    ],
    imports: ['lock'],
  },
  {
    block: 'pb_using',
    name: 'using a profile',
    kind: 'log',
    call: 'log',
    about:
      'A profile around steps: its words, types and settings hold for the steps inside only. Click its head to see the profile on the right.',
    example: `await log('using the "admin" Profile', async () => {\n  await pb('click the "Users" Link');\n}, { type: 'container', profile: 'admin' });`,
    group: 'context',
    role: 'profile',
    parts: [
      text('profileName', 'profile', 'The profile in force for the steps inside.', {
        field: 'NAME',
        text: 'admin',
        option: 'profile',
      }),
      SKIP,
      BODY,
    ],
    imports: ['log'],
    view: true,
  },
  {
    block: 'pb_screen',
    name: 'on the screen',
    kind: 'screen',
    call: 'screen',
    about:
      'Steps written against a picture of the page (screens/<name>/): each step must still act on the element it was written against; layout also checks where, looks also how the page looks. The first run records the picture.',
    example: `await screen('Open account', async () => {\n  await pb('click the "Open" Button');\n});`,
    group: 'context',
    role: 'screen',
    parts: [
      text('name', 'screen', "The screen's name: its picture is screens/<name>/screen.png.", {
        field: 'NAME',
        text: 'Open account',
      }),
      {
        key: 'look',
        label: 'check',
        about: 'What the picture checks.',
        kind: 'choice',
        field: 'LOOK',
        option: 'look',
        choices: [
          { value: 'elements', label: 'the elements' },
          { value: 'layout', label: 'elements and layout' },
          { value: 'looks', label: 'elements, layout and looks' },
          { value: 'none', label: 'nothing' },
        ],
      },
      SAVE_AS,
      BODY,
    ],
    imports: ['screen'],
  },
  {
    block: 'pb_table',
    name: 'table',
    kind: 'table',
    call: 'pb',
    about:
      'A table of rows saved by the normal save rules, each row one entry. A blank cell saves nothing; null and empty text are special values. Right-click: Edit table…',
    example: `await pb('save "{{table}}" to the test as "users"', {\n  with: {\n    table: table([\n      ["name", "role"],\n      ["Ada", "admin"],\n    ]),\n  },\n});`,
    group: 'more',
    role: 'table',
    parts: [
      text('saveAs', 'save table as', 'The key the table is saved under.', { field: 'NAME', text: 'rows' }),
      {
        key: 'saveTo',
        label: 'where',
        about: 'Where it is saved; left unwritten, the save rules decide.',
        kind: 'words',
        words: 'savePlaces',
        field: 'TO',
      },
      {
        key: 'header',
        label: 'names',
        about: 'Where the names of the columns are.',
        kind: 'choice',
        choices: [
          { value: 'top', label: 'along the top' },
          { value: 'side', label: 'down the side' },
        ],
      },
      {
        key: 'rows',
        label: 'rows',
        about: 'The cells: text, numbers, true or false, null, or blank.',
        kind: 'table',
      },
    ],
    imports: ['pb', 'table'],
  },
  {
    block: 'pb_data',
    name: 'data value',
    kind: 'data',
    call: 'const',
    about: 'A value written in the spec, JSON, XML or YAML: right-click to edit it.',
    example: 'const payload = { "name": "Ada" };',
    group: 'more',
    role: 'data',
    parts: [
      {
        key: 'format',
        label: 'format',
        about: 'How the value is written.',
        kind: 'choice',
        field: 'FORMAT',
        choices: [
          { value: 'json', label: 'JSON' },
          { value: 'xml', label: 'XML' },
          { value: 'yaml', label: 'YAML' },
        ],
      },
      text('name', 'name', 'The name the value is read by.', {
        field: 'NAME',
        text: 'payload',
        inCode: true,
      }),
      { key: 'text', label: 'value', about: 'The value as written.', kind: 'code' },
      { key: 'exported', label: 'exported', about: 'Other files may import it.', kind: 'flag' },
    ],
    imports: ['yaml'],
  },
  {
    block: 'pb_step',
    name: 'typed step',
    kind: 'step',
    call: 'pb',
    about:
      'A step as text: a sentence typed whole, read by the grammar; the second field saves what it returns.',
    example: `const total = await pb('get the "Total" Text');`,
    group: 'more',
    role: 'step',
    parts: STEP_PARTS(
      {
        key: 'sentence',
        label: 'sentence',
        about: 'The sentence as typed.',
        kind: 'sentence',
        field: 'SENTENCE',
        text: 'click the "Save" Button',
      },
      { ...SAVE_AS, field: 'SAVEAS' },
    ),
    imports: ['pb', 'table'],
    view: true,
  },
  {
    block: 'pb_if',
    name: 'if (in code)',
    kind: 'if',
    call: 'if',
    about:
      'One condition block: if asks a condition; try and verify ask whether their steps work (a no is quiet for try, a soft failure for verify). The steps inside run on yes; an else, added from its menu, runs on no.',
    example: `if (isTrue(admin)) {\n  await pb('click the "Users" Link');\n}`,
    group: 'more',
    role: 'code-if',
    parts: [
      {
        key: 'form',
        label: 'form',
        about: 'If, try or verify.',
        kind: 'form',
        forms: 'ifForms',
        field: 'FORM',
      },
      {
        key: 'cond',
        label: 'condition',
        about: 'The condition, as written in code; for try and verify, the name of the question.',
        kind: 'code',
        field: 'COND',
        text: 'condition',
      },
      {
        key: 'question',
        label: 'when these work',
        about: 'For try and verify: the steps whose working is the question.',
        kind: 'steps',
      },
      BODY,
      { key: 'else', label: 'else', about: 'The steps run on no.', kind: 'steps' },
    ],
    imports: [
      ...IF_FORMS.flatMap((f) => ('helper' in f ? [f.helper] : [])),
      'works',
      'isTrue',
      'hasValue',
      'hasNoValue',
    ],
  },
  {
    block: 'pb_loop',
    name: 'loop (in code)',
    kind: 'loop',
    call: 'for',
    about: 'A TypeScript loop, for or while, around the steps inside.',
    example: `for (const user of users) {\n  await pb('enter "{{user.name}}" into the "Name" Field', { with: { user } });\n}`,
    group: 'more',
    role: 'loop',
    runsAgain: true,
    parts: [
      {
        key: 'keyword',
        label: 'loop',
        about: 'The kind of loop.',
        kind: 'choice',
        field: 'KEYWORD',
        choices: [
          { value: 'for', label: 'for' },
          { value: 'while', label: 'while' },
        ],
      },
      {
        key: 'head_',
        label: 'head',
        about: 'What it loops over, as written in code.',
        kind: 'code',
        field: 'HEAD',
        text: 'const item of items',
      },
      BODY,
    ],
  },
  {
    block: 'pb_code',
    name: 'raw code',
    kind: 'code',
    call: '<code>',
    about:
      'Code kept exactly as written; read-only when the blocks cannot show it. Right-click to edit its text.',
    example: `console.log('done');`,
    group: 'more',
    role: 'code',
    parts: [{ key: 'code', label: 'code', about: 'The code, kept exactly.', kind: 'code' }],
    imports: ['profile', 'waitFor'],
  },
  {
    block: 'pb_test',
    name: 'test',
    kind: 'test',
    call: 'test',
    about: 'A test: its steps run in a fresh browser; the second field lists what it uses (`{ page }`).',
    example: `test('Checkout', async ({ page }) => {\n  await pb('click the "Buy" Button');\n});`,
    group: 'file',
    role: 'test',
    parts: [
      text('title', 'title', "The test's title.", { field: 'TITLE', text: 'new test' }),
      {
        key: 'fixtures',
        label: 'uses',
        about: 'What it uses, as written in code.',
        kind: 'code',
        field: 'FIXTURES',
        text: '{ page }',
      },
      {
        key: 'mod',
        label: 'run',
        about: "Playwright's way of running it.",
        kind: 'choice',
        choices: [
          { value: 'only', label: 'only this' },
          { value: 'skip', label: 'skipped' },
          { value: 'fixme', label: 'to fix' },
          { value: 'fail', label: 'expected to fail' },
        ],
      },
      BODY,
    ],
    add: { label: 'Add a test', title: 'new test', in: 'tests' },
    view: true,
    imports: ['test'],
  },
  {
    block: 'pb_describe',
    name: 'group of tests',
    kind: 'describe',
    call: 'test.describe',
    about: 'A group of tests that share a title.',
    example: `test.describe('Checkout', () => {\n  test('pays', async ({ page }) => {\n    await pb('click the "Pay" Button');\n  });\n});`,
    group: 'file',
    role: 'test-group',
    parts: [
      text('title', 'title', "The group's title.", { field: 'TITLE', text: 'group' }),
      {
        key: 'mod',
        label: 'run',
        about: "Playwright's way of running the tests inside.",
        kind: 'choice',
        choices: [
          { value: 'only', label: 'only these' },
          { value: 'skip', label: 'skipped' },
          { value: 'serial', label: 'one after another' },
          { value: 'parallel', label: 'side by side' },
        ],
      },
      BODY,
    ],
    add: { label: 'Add a group of tests', title: 'group', in: 'tests' },
    view: true,
    imports: ['test'],
  },
  {
    block: 'pb_flow',
    name: 'flow',
    kind: 'flow',
    call: 'flow',
    about:
      'A flow: a named, reusable set of steps with the inputs it declares, its named sets of values for them, and whether it also runs as a test.',
    example: `export const checkout = flow('Checkout', { inputs: { name: { kind: 'text' } } }, async () => {\n  await pb('enter "{{name}}" into the "Name" Field');\n});`,
    group: 'file',
    role: 'flow',
    parts: [
      text('name', 'name', 'Its name in code.', { field: 'NAME', text: 'flow', inCode: true }),
      text('title', 'title', 'The name a step runs it by.', { field: 'TITLE', text: 'Flow' }),
      {
        key: 'inputs',
        label: 'takes',
        about:
          'What it takes: each input by its name, with its kind, its default where it has one, and what it is. Inputs that code works out show as that code.',
        kind: 'map',
        option: 'inputs',
      },
      {
        key: 'params',
        label: 'parameters',
        about: "Its function's parameters, kept as written.",
        kind: 'code',
      },
      {
        key: 'box',
        label: 'boxed',
        about: 'An error inside points at the step that runs it.',
        kind: 'flag',
        field: 'BOX',
        option: 'box',
      },
      { key: 'exported', label: 'exported', about: 'Other files may import it.', kind: 'flag' },
      {
        key: 'sets',
        label: 'sets',
        about: 'Named sets of values for its inputs (`{ admin: { who: "Alice" } }`).',
        kind: 'map',
        option: 'sets',
      },
      {
        key: 'asTest',
        label: 'also a test',
        about: 'It also runs as a test of its own.',
        kind: 'flag',
        option: 'test',
      },
      BODY,
    ],
    add: { label: 'Add a flow', title: 'New flow', in: 'flows' },
    imports: ['flow'],
  },
  {
    name: 'parked blocks',
    kind: 'parked',
    call: 'parked',
    about:
      "Blocks left loose beside the root block, kept at the file's top level: drawn greyed, never run and never a test. Dragged back into the root, they are used again.",
    example: `parked(async () => {\n  await pb('click the "Old" Button');\n});`,
    group: 'file',
    parts: [BODY],
    imports: ['parked'],
  },
];

/** The structures of one kind of the spec model. */
function structuresOf(kind: Block['kind']): Structure[] {
  return STRUCTURES.filter((s) => s.kind === kind);
}

/** A structure's part by its key, from the first structure of the kind that has it. */
function partOf(kind: Block['kind'], key: string): Part {
  const p = structuresOf(kind)
    .flatMap((s) => s.parts)
    .find((x) => x.key === key);
  if (!p) throw new Error(`no part ${key} of ${kind}`);
  return p;
}

/** The key a kind's name in code is kept under in the spec model; none for a kind that has no name there. */
export const nameKey = (kind: Block['kind']): string | undefined =>
  structuresOf(kind)
    .flatMap((s) => s.parts)
    .find((p) => p.inCode)?.key;

/** The values a part with its own choices offers. */
export function choicesOf(kind: Block['kind'], key: string): string[] {
  const p = partOf(kind, key);
  return p.kind === 'choice' ? p.choices.map((c) => c.value) : [];
}

/** The grammar's words a part of a kind names as its choices, as the grammar in force writes them. */
export function wordsOf(kind: Block['kind'], key: string, cwd?: string): string[] {
  const p = partOf(kind, key);
  return p.kind === 'words' ? WORD_SETS[p.words].words(cwd) : [];
}

/** The parts of the structures of a kind that are written in the options their call is given. */
export function optionParts(kind: Block['kind']): (Part & { option: string })[] {
  return structuresOf(kind)
    .flatMap((s) => s.parts)
    .filter((p): p is Part & { option: string } => p.option !== undefined);
}

/** The names of the package the blocks write, so an edited file imports them. */
export function packageNames(): string[] {
  return [...new Set(STRUCTURES.flatMap((s) => s.imports ?? []))];
}
