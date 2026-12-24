// The Workbench's own tables: the blocks the canvas offers, the styles a block or a value shows
// (the colour roles among them) and the commands of the window. Each is a kind of the registry:
// made with the others (`src/steps/kinds.ts`), so a run knows it too, and what PlayBlocks ships of it is
// here, so that `grammar.words --kind block|style|command` and the reference pages list them and the
// Workbench depends on the library, never the reverse. The page is served the same tables
// (`pageTables`, as `tables.js`), with what the project's profile in force says over them: another
// name, group, look or shortcut, one switched off, a command more. No page script holds a copy.
//
// Meaning, not paint: a block and a value name the colour role they are drawn in, and the program
// says what each role is for. The colour of each role is one variable of the role sheet
// (`site/roles.css`, `--role-<id>`), judged by eye; no page script holds a colour value.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseHTML } from 'linkedom';
import { type KindEntry, moreOfKind } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import { keyOf, toolDefinitions } from '../steps/index.ts';
import { SAID_BY_READER } from './spec.ts';
import { type Draws, GROUPS, type GroupId, STRUCTURES } from './structures.ts';

/**
 * PlayBlocks' own of a kind with what the project says over them: each entry with the parts a
 * definition of its name gives, one a definition switches off marked so, and the ones only the project
 * has. Without a project, PlayBlocks' own.
 */
function here<T extends { off?: true }>(
  cwd: string | undefined,
  kind: string,
  own: readonly T[],
  key: (x: T) => string,
  said: { over?: (own: T, parts: object) => T; make?: (key: string, parts: object) => T } = {},
): T[] {
  if (cwd === undefined) return own.map((x) => ({ ...x }));
  const held = new Map(
    toolDefinitions(cwd, currentSettings().profile, kind).held.map((h) => [h.key.toLowerCase(), h]),
  );
  // What a definition says of itself is the registry's, not the window's.
  const partsOf = ({ about: _a, example: _e, ...parts }: Record<string, unknown>) => parts;
  const out = own.map((x) => {
    const h = held.get(key(x).toLowerCase());
    held.delete(key(x).toLowerCase());
    if (!h) return { ...x };
    if (!h.parts) return { ...x, off: true as const };
    const parts = partsOf(h.parts);
    return said.over ? said.over(x, parts) : { ...x, ...parts };
  });
  for (const h of held.values()) if (h.parts && said.make) out.push(said.make(h.key, partsOf(h.parts)));
  return out;
}

// ---------- colour roles ----------

interface Role {
  id: string;
  label: string;
  about: string;
}
const R = (id: string, label: string, about: string): Role => ({ id, label, about });

/** Every colour role the Workbench draws with; the role sheet holds the colour of each. */
export const ROLES: Role[] = [
  // The blocks of a test, a flow and the structures around steps.
  R('test', 'Test', 'A test block.'),
  R('test-group', 'Group of tests', 'A group of tests that share a title.'),
  R('step', 'Typed step', 'A step typed as a whole sentence.'),
  R('step-group', 'Step group', 'A named step that holds other steps.'),
  R('log', 'Log block', 'Steps inside a log message.'),
  R('screen', 'On the screen', 'Steps that run against one screen or app.'),
  R('profile', 'Using a profile', 'A profile around steps.'),
  R('lock', 'Lock', 'Steps that hold a lock on a key.'),
  R('flow', 'Flow', 'A named, reusable set of steps.'),
  R('call', 'Run or call', 'Running a flow or a test, or calling a service.'),
  R('loop', 'Loop', 'A loop or a repeat around steps.'),
  R('code-if', 'If in code', 'A TypeScript if around steps.'),
  R('whenever', 'Whenever', 'Triggers watched while the steps inside run, and a trigger row.'),
  R('table', 'Table', 'A table of rows.'),
  R('data', 'Data value', 'A value written in the spec: JSON, XML or YAML.'),
  R('code', 'Raw code', 'Code kept exactly as written.'),
  R('held-step', 'Held step', 'The step a hook or a trigger runs.'),
  R('hook', 'Hook', 'A hook: its moment and the step it holds.'),
  // The root blocks and the settings around every test.
  R('master', 'Master block', 'The root profile, with every test inside it.'),
  R('defaults', 'Defaults', "PlayBlocks' own defaults, above the master block."),
  R('playwright-options', 'Playwright options', "Playwright's options inside the master block."),
  R('setting', 'Setting', 'One setting as a block of one field.'),
  R(
    'file-root',
    'Root block',
    'The root block of a work area, and the scratch area and query builder roots.',
  ),
  // The definition editor.
  R('definition', 'Element type', 'An element type opened as blocks.'),
  R('variant', 'Variant', 'A variant inside its element type.'),
  R('definition-part', 'Part of a definition', 'One part of a definition, as its kind describes it.'),
  R('value-type', 'Value type', 'A value type opened as blocks.'),
  R('verb-way', 'Way of a verb', "One line of a verb done a type's way."),
  R(
    'definition-line',
    'Read-only line',
    'A line of a definition shown read only, and a part no block draws.',
  ),
  R(
    'definition-entry',
    'Definition',
    'A definition of any other kind opened as blocks, or a collection of them.',
  ),
  R(
    'inherited',
    'Inherited definition',
    'A definition a profile has from one above it, opened there: read only until it is edited where it is or copied.',
  ),
  // A step: the line, and its phrases and words by what they say (each word kind of the grammar names
  // one of these, `KIND_LABELS`).
  R(
    'step-line',
    'Step',
    "The line that holds a step's phrases, and the arrow that folds the steps under it.",
  ),
  R('action', 'Action', 'What a step does: a verb, the words that say how, and the phrase they make.'),
  R('quiet-action', 'Quiet action', 'An action that does not work the page: its verb carries the tag quiet.'),
  R('check', 'Check', 'What a step claims about a thing: a state, a comparison, and the phrase they make.'),
  R('condition', 'Condition', 'What decides whether the rest runs: the phrases if and else.'),
  R('context', 'Context', 'Where a step looks: a relation, and the phrase "in …".'),
  R(
    'repeating',
    'Repeating',
    'A phrase that runs again: a word in it carries the tag repeats, whatever its kind.',
  ),
  R(
    'thing',
    'Thing',
    'A thing a step names, by its type, its name and its place; inside a phrase it takes the colour of the phrase.',
  ),
  R('value', 'Value', 'A value written in a step: text, a number, an amount.'),
  R('reference', 'Reference', 'A reference to a saved value or data, a chip in the value that holds it.'),
  R('kept-words', 'Words kept as written', 'A phrase the grammar has no kind for, kept as its words.'),
  R('switch-on', 'On', 'The switch of a value that is true.'),
  R('switch-off', 'Off', 'The switch of a value that is false.'),
  R('offer', 'Offer', 'A line not there yet, offered in place: the faint "+ else" at the foot of an if.'),
  R('offer-ground', 'Offer ground', 'What is behind the words of an offer.'),
  // The query builder.
  R('query', 'Query operand', 'One test of an element in a query.'),
  R('query-all', 'All of', 'Every test inside must hold.'),
  R('query-any', 'Any of', 'One test inside must hold.'),
  R('query-not', 'Not', 'The test inside must not hold.'),
  R('query-inside', 'Inside', 'A test found inside what another found.'),
  // The regions of a line, washed behind its phrases, and the marks of a run.
  R('region-if', 'After an if', 'The stretch of a line that runs only when the if holds.'),
  R('region-else', 'After an else', 'The stretch that runs only when the if did not hold.'),
  R('region-within', 'Inside "in …"', 'The stretch that acts inside a thing.'),
  R('region-loop', 'In a loop', 'The stretch that runs once each time round the loop.'),
  R('region-ctx', 'Inside what was found', 'The stretch that acts inside what the step found.'),
  R('region-none', 'Outside a region', 'Where a line is in no region (drawn see-through).'),
  R('run-sweep', 'Running', 'The light that sweeps over the phrase being run.'),
  R('warning-hatch', 'Warning', 'The hatching over a phrase that warned.'),
  // Small marks drawn on blocks.
  R('mark-ink', 'Mark', 'The arrow that folds a block and the disc behind the add mark.'),
  R('add', 'Add', 'The plus of the add mark.'),
  // The board the blocks stand on, in the light and the dark theme.
  R('board', 'Board', 'The background of every work area.'),
  R('board-grid', 'Board grid', 'The grid on the board.'),
  R('board-panel', 'Board panel', 'The panel of blocks beside a board.'),
  R('board-flyout', 'Board flyout', 'The flyout of blocks over a board.'),
  R('board-ink', 'Board ink', 'The text of the panel and the flyout.'),
  R('board-scrollbar', 'Board scrollbar', 'The scrollbars of a board.'),
  R(
    'board-mark',
    'Board mark',
    'Where a dragged block will go, the cursor and the glow of the selected block.',
  ),
];

// ---------- blocks ----------

interface Block {
  /** The Blockly block it makes. */
  type: string;
  /** Its plain name. */
  name: string;
  group: GroupId;
  /** What it is. */
  help: string;
  /** The colour role it is drawn in. */
  role: string;
  /** The part of a step's reading it draws (the examples gallery shows the forms that draw it). */
  draws?: Draws;
  /** The project switches it off: one in a file is drawn as ever, and none is offered. */
  off?: true;
}

/**
 * The phrase blocks a step is built of: what a phrase acts on and the four kinds of phrase. Which
 * verb, claim or part a phrase holds is chosen inside it, from the grammar's own words.
 */
const PHRASES: Block[] = [
  {
    type: 'sb_query',
    draws: { piece: 'query' },
    name: 'thing',
    group: 'things',
    role: 'thing',
    help: 'A thing on the page, or a value of a type: right-click to clip on a position, a name or "with …".',
  },
  {
    type: 'sb_value',
    draws: { piece: 'value' },
    name: 'value or reference',
    group: 'things',
    role: 'value',
    help: 'A value: text, a number, or a reference (a teal chip, its name without braces). Right-click to insert a reference into a text.',
  },
  {
    type: 'sb_do',
    draws: { phrase: 'do' },
    name: 'action',
    group: 'actions',
    role: 'action',
    help: 'An action: click, enter, select … Drop it in a step, or on its own to make one.',
  },
  {
    type: 'sb_check',
    draws: { phrase: 'check' },
    name: 'check',
    group: 'checks',
    role: 'check',
    help: 'A check: a thing, the claim in its own colour, and what it is compared with.',
  },
  {
    type: 'sb_if',
    draws: { phrase: 'if' },
    name: 'if',
    group: 'conditions',
    role: 'condition',
    help: 'An if: the rest of the line runs only when it holds; with nothing after it, the steps nested under it do.',
  },
  {
    type: 'sb_else',
    draws: { phrase: 'else' },
    name: 'else',
    group: 'conditions',
    role: 'condition',
    help: 'Else: runs when the if before it did not.',
  },
  {
    type: 'sb_within',
    draws: { phrase: 'within' },
    name: 'in …',
    group: 'context',
    role: 'context',
    help: 'In a thing: the rest of the line, or the steps nested under it, act inside it.',
  },
];

/**
 * Every whole block the canvas offers, by group, with its plain name, what it is and its colour
 * role: in each group the phrase blocks first, then the structures, as the table of structures
 * holds them (`structures.ts`).
 */
export const BLOCKS: Block[] = GROUPS.flatMap((g) => [
  ...PHRASES.filter((b) => b.group === g.id),
  ...STRUCTURES.filter((s) => s.block && s.group === g.id).map((s) => ({
    type: s.block!,
    name: s.name,
    group: s.group,
    help: s.about,
    role: s.role!,
    ...(s.draws ? { draws: s.draws } : {}),
  })),
]);

/** The block catalog: its groups and its blocks, as the project has them; one it switches off is marked. */
export function blockCatalog(cwd?: string): {
  groups: { id: string; name: string; where: string }[];
  blocks: Block[];
} {
  return { groups: GROUPS.map((g) => ({ ...g })), blocks: here(cwd, 'block', BLOCKS, (b) => b.type) };
}

// ---------- styles ----------

interface ValueStyle {
  label: string;
  /** The mark beside the value. */
  glyph: string;
  /** The dash of its edge, as SVG writes it. */
  dash: string;
  /** The width of its edge. */
  width: number;
  help: string;
}
interface BlockStyle {
  label: string;
  /** How it looks, in words. */
  look: string;
  help: string;
}

/** How a value shows where it comes from and whether it can change. */
const VALUE_STYLES: Record<string, ValueStyle> = {
  normal: {
    label: 'Normal',
    glyph: '',
    dash: '',
    width: 1,
    help: 'A value used here, as written or looked up when the step runs.',
  },
  external: {
    label: 'External reference',
    glyph: '↗',
    dash: '6 3',
    width: 2,
    help: 'Points into another file (a data file, a key): it is edited there, and every step using it sees the change.',
  },
  'run-constant': {
    label: 'Run constant',
    glyph: '◆',
    dash: '',
    width: 3,
    help: 'Set once when the run starts and the same in every test and worker ($INITIATOR, defineConstant).',
  },
  constant: {
    label: 'Constant',
    glyph: '◇',
    dash: '',
    width: 3,
    help: 'Saved as a constant: set once, and an error if anything tries to change it.',
  },
  fixed: {
    label: 'Fixed at opening',
    glyph: '🔒',
    dash: '1 3',
    width: 2,
    help: 'Set only when its browser opens (Device, Time zone, Language, ...): read-only afterwards. Give it on the step that opens the browser.',
  },
  live: {
    label: 'Live',
    glyph: '∿',
    dash: '10 3',
    width: 2,
    help: 'Worked out again each time it is read ($BROWSER, $BROWSERS, defineLive).',
  },
  secret: {
    label: 'Secret',
    glyph: '•••',
    dash: '',
    width: 2,
    help: 'Saved as a secret, or masked where it is used: it works in steps, and shows as stars in logs, records and pages.',
  },
};

/** How a block shows a fact about itself. */
const BLOCK_STYLES: Record<string, BlockStyle> = {
  'full-mode': {
    label: 'Full mode',
    look: 'an amber outline',
    help: 'This block runs in full mode: it can find and act on elements a person cannot see (hidden, see-through, called so only under the hood). Set by the humanMode setting here or on a block around it; the block info says where.',
  },
  'full-mode-source': {
    label: 'Full mode starts here',
    look: 'a thicker amber outline',
    help: 'This block sets full mode itself (its humanMode setting); the blocks inside inherit it.',
  },
  'switches whenever rows': {
    label: 'Whenever rows switched here',
    look: 'a dashed amber edge',
    help: "This block switches named whenever rows on or off for itself and what is inside it (PlayBlocks' screenshot after each page interaction, for one); open its settings to see which.",
  },
  selected: {
    label: 'Selected',
    look: 'a strong blue outline, the same on every selected block, and a "selected by you" or "selected by agent" label',
    help: 'This block is in the shared selection (click one, Shift+click a range, Ctrl+click to add or take one out). It stays selected when you click elsewhere in the Workbench; agents see the same selection, so "these blocks" means them.',
  },
  anchor: {
    label: 'Selection anchor',
    look: 'a thicker outline and the label "anchor"',
    help: 'The block a Shift+click range starts from: the last block clicked without Shift.',
  },
  'selected-agent': {
    label: 'Selected by the agent',
    look: 'the selected outline with a double line and the label "selected by agent"',
    help: 'The agent put this block in the shared selection (wb.select).',
  },
  highlighted: {
    label: 'Highlighted by the agent',
    look: 'a dashed purple outline labelled "highlighted by agent"',
    help: 'The agent is pointing at this block (wb.highlight); the selection is unchanged.',
  },
  inherited: {
    label: 'Inherited',
    look: 'faint text with "from …"',
    help: 'A setting or hook this block does not set itself: it comes from the block named, the master block, or the launch block. Pin here copies it onto the block.',
  },
  parked: {
    label: 'Parked',
    look: 'greyed, lying loose beside the root block',
    help: 'Left loose beside the root block: kept in the file inside parked(...), it never runs and is never a test. Drag it into the root block to use it again.',
  },
  disabled: {
    label: 'Switched off',
    look: 'faded',
    help: 'This block is skipped when the test runs, with everything inside it (skip: true).',
  },
};

/** How a colour role is named among the styles: as the variable of the role sheet that holds its colour. */
const roleKey = (id: string): string => `--role-${id}`;

/**
 * The style dictionary: every visual style in the blocks with its meaning, the same for the block
 * info and for agents (`wb.styles`): the styles of a value, the styles of a block, and the colour
 * roles, as the project has them.
 */
export function styleDictionary(cwd?: string): {
  pills: Record<string, ValueStyle>;
  blocks: Record<string, BlockStyle>;
  roles: Record<string, { label: string; help: string }>;
} {
  // One switched off is not among them: a value it was for shows as any other.
  const styles = <T extends object>(own: Record<string, T>): Record<string, T> =>
    Object.fromEntries(
      here<{ key: string; off?: true }>(
        cwd,
        'style',
        Object.entries(own).map(([key, s]) => ({ key, ...s })),
        (s) => s.key,
      )
        .filter((s) => !s.off)
        .map(({ key, ...s }) => [key, s as T]),
    );
  const roles = styles(
    Object.fromEntries(ROLES.map((r) => [roleKey(r.id), { label: r.label, help: r.about }])),
  );
  return {
    pills: styles(VALUE_STYLES),
    blocks: styles(BLOCK_STYLES),
    roles: Object.fromEntries(ROLES.map((r) => [r.id, roles[roleKey(r.id)]])),
  };
}

// ---------- commands ----------

/** The menus of the window's bar, in order. */
export const MENUS = ['File', 'View', 'Run', 'Settings', 'Help'];

interface Command {
  id: string;
  title: string;
  /** The menu it is listed in: one of the bar's, one of the project's own, or a heading of the palette. */
  menu: string;
  /** Its menu is a heading of the palette alone, where no menu of the bar has it. */
  palette?: true;
  /** The registry operation behind it: the one of what it clicks or does. */
  op?: string;
  /** The control of the window it clicks, by selector. */
  click?: string;
  /** Or the named action of the window's shell it does. */
  do?: string;
  /** Its key; a person may change any of them (`localStorage['pb.shortcuts']`). */
  shortcut?: string;
  /**
   * The project says it: `over` one of PlayBlocks', whose item in the menus shows its words, its key and
   * what it does as they are here, or a `new` one, with an item of its own.
   */
  own?: 'over' | 'new';
  /** Said over one of PlayBlocks' that clicks: the control that one clicks, which is its item in the menu. */
  item?: string;
  /** The project switches it off: it is in no menu and no list, and its key does nothing. */
  off?: true;
}
const C = (
  id: string,
  title: string,
  menu: string,
  op: string,
  how: { click: string } | { do: string },
  shortcut?: string,
): Command => ({
  id,
  title,
  menu,
  ...(MENUS.includes(menu) ? {} : { palette: true as const }),
  op,
  ...how,
  ...(shortcut ? { shortcut } : {}),
});

/**
 * The Workbench's one command registry: every menu item, shortcut, context-menu entry and palette
 * entry, each naming the operation behind it (the window is a thin layer over the registry).
 */
export const COMMANDS: Command[] = [
  C('file.new-test', 'New test', 'File', 'spec.new', { click: '[data-new="test"]' }),
  C('file.new-flow', 'New flow', 'File', 'spec.new', { click: '[data-new="flow"]' }),
  C('file.new-data', 'New data file', 'File', 'project.new', { click: '[data-new="data"]' }),
  C('file.save', 'Save', 'File', 'spec.save', { click: '#save' }, 'Ctrl+S'),
  C('file.new-function', 'New function', 'File', 'defs.add', { click: '#build' }),
  C('view.blocks', 'Blocks', 'View', 'wb.view', { click: '#look-blocks' }),
  C('view.reading', 'Reading', 'View', 'wb.view', { click: '#look-reading' }),
  C('view.picture', 'Picture', 'View', 'wb.view', { click: '#mode-picture' }),
  C('view.code', 'Code', 'View', 'wb.view', { click: '#code' }),
  C('view.map', 'Map of tests and flows', 'View', 'flows.map', { click: '#map' }),
  C('view.query', 'Query builder', 'View', 'wb.query', { click: '#query' }),
  C('view.runs', 'Runs', 'View', 'records.list', { click: '#runs' }),
  C('view.dashboard', 'Dashboard', 'View', 'wb.dashboard', { do: 'dashboard' }),
  C('view.overview', 'Project overview', 'View', 'settings.show', { click: '#master' }),
  C('view.project', 'Project map', 'View', 'project.files', { click: '#project' }),
  C(
    'view.explorer',
    'Show or hide the Explorer',
    'View',
    'wb.layout',
    { do: 'toggle:explorer' },
    'Alt+Shift+1',
  ),
  C(
    'view.inspector',
    'Show or hide the Profile panel',
    'View',
    'wb.layout',
    { do: 'toggle:inspector' },
    'Alt+Shift+3',
  ),
  C('view.page', 'Page and Record', 'View', 'wb.layout', { do: 'page' }),
  C('view.chat', 'Show or hide the Chat', 'View', 'wb.layout', { do: 'toggle:chat' }, 'Alt+Shift+4'),
  C('view.chat-dock', 'Dock the Chat', 'View', 'wb.layout', { click: '#chat-dock' }),
  C('view.theme.light', 'Theme: light', 'View', 'wb.layout', { do: 'theme:light' }),
  C('view.theme.dark', 'Theme: dark', 'View', 'wb.layout', { do: 'theme:dark' }),
  C('view.theme.system', 'Theme: system', 'View', 'wb.layout', { do: 'theme:system' }),
  C('view.density', 'Density: comfortable or compact', 'View', 'wb.layout', { do: 'density' }),
  C('view.reset', 'Reset layout', 'View', 'wb.layout', { do: 'reset' }),
  C('run.test', 'Run test', 'Run', 'test', { click: '#run' }, 'Ctrl+Enter'),
  C('run.configurations', 'Run configurations', 'Run', 'launch.show', { click: '#profiles' }),
  C('run.machines', 'Machines', 'Run', 'machines.list', { click: '#machines' }),
  C('settings.settings', 'Project settings', 'Settings', 'settings.show', { click: '#settings' }),
  C('settings.definitions', 'Profiles and definitions', 'Settings', 'wb.layout', { do: 'profile' }),
  C('settings.preferences', 'Workbench preferences', 'Settings', 'wb.layout', { do: 'prefs' }),
  C('settings.shortcuts', 'Keyboard shortcuts', 'Settings', 'wb.command', { do: 'shortcuts' }, '?'),
  C('help.tutorial', 'Tutorial: build your first test', 'Help', 'tutorial.start', {
    click: '#help-tutorial',
  }),
  C('help.tutorials', 'All tutorials', 'Help', 'tutorial.list', { click: '#help-tutorials' }),
  C('help.styles', 'Value styles', 'Help', 'wb.command', { click: '#help-styles' }),
  C('help.scratch', 'Scratch area (not saved)', 'Help', 'scratch.open', { click: '#help-scratch' }),
  C('explorer.tests', 'Explorer: tests', 'Explorer', 'wb.explorer', { do: 'explorer:tests' }),
  C('explorer.flows', 'Explorer: flows', 'Explorer', 'wb.explorer', { do: 'explorer:flows' }),
  C('explorer.data', 'Explorer: data', 'Explorer', 'wb.explorer', { do: 'explorer:data' }),
  C('explorer.files', 'Explorer: files', 'Explorer', 'wb.explorer', { do: 'explorer:files' }),
  C('focus.explorer', 'Focus the Explorer', 'Focus', 'wb.layout', { do: 'focus:explorer' }, 'Alt+1'),
  C('focus.canvas', 'Focus the canvas', 'Focus', 'wb.layout', { do: 'focus:canvas' }, 'Alt+2'),
  C('focus.inspector', 'Focus the Profile panel', 'Focus', 'wb.layout', { do: 'focus:inspector' }, 'Alt+3'),
  C('focus.chat', 'Focus the Chat', 'Focus', 'wb.layout', { do: 'focus:chat' }, 'Alt+4'),
  C('focus.next', 'Next panel', 'Focus', 'wb.layout', { do: 'focus:next' }, 'F6'),
  C('focus.previous', 'Previous panel', 'Focus', 'wb.layout', { do: 'focus:previous' }, 'Shift+F6'),
  C('search.focus', 'Search', 'Search', 'project.search', { do: 'search' }, 'Ctrl+K'),
];

/** The keys the browser keeps for itself, whatever a page asks for, and the one that closes a menu of the window. */
const NEVER = /^(?:Ctrl\+(?:Shift\+)?(?:[NTW]|Tab|PageUp|PageDown)|Escape)$/;

/**
 * A key as the window is asked for it, however a definition writes it: its modifiers in one order, a
 * letter in capitals (`shift+ctrl+y` is `Ctrl+Shift+Y`). An error where no such key ever comes.
 */
export function windowKey(written: string): string {
  const parts = written.split(/\+(?!$)/).map((k) => keyOf(k.trim()));
  const key = parts.pop()!;
  const held = new Set(parts.map((k) => (/^(?:Meta|ControlOrMeta)$/.test(k) ? 'Control' : k)));
  const no = (why: string): never => {
    throw new Error(`the key "${written}" never comes: ${why}`);
  };
  const stray = [...held].find((k) => !/^(?:Control|Alt|Shift)$/.test(k));
  if (stray) no(`${stray} is held by none (Ctrl, Alt and Shift are)`);
  if (/^(?:Control|Alt|Shift|Meta|ControlOrMeta)$/.test(key)) no('it names what is held and no key with it');
  if (/^(?:Digit|Key|Numpad)\w/.test(key)) no('a letter, a digit or a sign is written as itself');
  const sign = key.length === 1 && !/[\p{L}\d ]/u.test(key);
  if (sign && held.has('Shift')) no(`a sign is written as what is typed, with no Shift (?, not Shift+/)`);
  const name = [
    ...(held.has('Control') ? ['Ctrl'] : []),
    ...(held.has('Alt') ? ['Alt'] : []),
    ...(held.has('Shift') ? ['Shift'] : []),
    key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key,
  ].join('+');
  if (NEVER.test(name)) no(key === 'Escape' ? 'it closes a menu of the window' : 'the browser keeps it');
  return name;
}

/** What each command of PlayBlocks clicks or does, with the operation behind it. */
const BEHIND = new Map(COMMANDS.flatMap((c) => [c.click, c.do].flatMap((x) => (x ? [[x, c.op]] : []))));

/** A command of the project's as the window has it: its menu and its key as the window names them. */
function ownCommand(id: string, parts: object, own: 'over' | 'new'): Command {
  const { shortcut, menu, ...rest } = parts as Omit<Command, 'id'>;
  const like = COMMANDS.find((x) => x.menu.toLowerCase() === menu.trim().toLowerCase());
  const op = BEHIND.get(rest.click ?? rest.do ?? '');
  return {
    id,
    ...rest,
    menu: like?.menu ?? menu.trim(),
    ...(like?.palette ? { palette: true as const } : {}),
    ...(op ? { op } : {}),
    ...(shortcut ? { shortcut: windowKey(shortcut) } : {}),
    own,
  };
}

/** The commands of the window as the project has them; one it switches off is marked. */
const commandsHere = (cwd?: string): Command[] =>
  here(cwd, 'command', COMMANDS, (c) => c.id, {
    over: (own, parts) => ({
      ...ownCommand(own.id, parts, 'over'),
      ...(own.click ? { item: own.click } : {}),
    }),
    make: (id, parts) => ownCommand(id, parts, 'new'),
  });

// ---------- tutorials ----------

interface TutorialStep {
  title: string;
  text: string;
  /** The part of the window it points at, by selector. */
  target?: string;
  /** Shown with the scratch area open. */
  scratch?: boolean;
  /** Parts of the window shown while it is up. */
  show?: string[];
  /** What it waits for: a selector on the page, a block in the scratch area, a sentence written there. */
  until?: Record<string, string>;
}
interface Tutorial {
  id: string;
  kind: string;
  title: string;
  block?: string;
  steps: TutorialStep[];
}
/** The tutorials as they are written by hand (tutorials.json): writing, not definitions. */
interface Written {
  /** The tutorial of the whole Workbench. */
  workbench: Tutorial;
  /** The one thing to try with each block of the catalog, in the scratch area. */
  try: Record<string, string>;
  /** The blocks the window makes itself, never dragged in, each with its own steps. */
  made: { block: string; name: string; steps: TutorialStep[] }[];
}

/**
 * The shipped tutorials: the Workbench tutorial, one for each block of the catalog the project offers
 * (its name, where to find it and the thing to try), and one for each block the window makes itself.
 */
export function tutorials(cwd?: string): Tutorial[] {
  const w = JSON.parse(readFileSync(join(import.meta.dirname, 'tutorials.json'), 'utf8')) as Written;
  // Where a person finds a block: at the top of the profile's Blocks tab, in a group of it, or, for
  // the blocks a file holds, on the canvas of an open file.
  const findIt = (b: Block): TutorialStep => {
    const group = GROUPS.find((g) => g.id === b.group)!;
    if (group.where === 'canvas')
      return {
        title: 'Find it',
        text: `A ${b.name} is not in Blocks: a file holds it. With a file open, right-click the canvas and pick "${STRUCTURES.find((s) => s.block === b.type)!.add!.label}": it goes at the end of the file.`,
        target: '#tabs',
      };
    return {
      title: 'Find it',
      text: `In the profile on the right, ${group.where === 'top' ? 'at the top of Blocks' : `open Blocks › "${group.name}"`} and drag "${b.name}" into the "Scratch area" block, where the steps tried live.`,
      target: '#scratch-panel',
      until: { scratchBlock: b.type },
    };
  };
  const ofBlock = (b: Block): Tutorial => {
    const inFile = GROUPS.find((g) => g.id === b.group)!.where === 'canvas';
    return {
      id: `block:${b.type}`,
      kind: 'block',
      block: b.type,
      title: `How the "${b.name}" block works`,
      steps: [
        {
          title: b.name,
          text: inFile
            ? b.help
            : `${b.help} You will try it in the scratch area, which is never saved into your project.`,
          target: '#tabs',
          ...(inFile ? {} : { scratch: true }),
        },
        findIt(b),
        { title: 'Try it', text: w.try[b.type] ?? b.help, target: inFile ? '#tabs' : '#scratch-panel' },
      ],
    };
  };
  return [
    w.workbench,
    ...blockCatalog(cwd)
      .blocks.filter((b) => !b.off)
      .map(ofBlock),
    ...w.made.map((m) => ({
      id: `block:${m.block}`,
      kind: 'block',
      block: m.block,
      title: `How the "${m.name}" block works`,
      steps: m.steps,
    })),
  ];
}

// ---------- the window's arrangement ----------

/** One choice of the window's arrangement: each value with the words the preferences show, and its default. */
interface WindowChoice {
  values: readonly (readonly [value: string, words: string])[];
  default: string;
}

/**
 * What the window's arrangement is chosen from: the operation `wb.layout` takes these values, and the
 * window checks a stored one, falls back to its default and offers them, all from here.
 */
export const WINDOW_CHOICES = {
  explorerMode: {
    values: [
      ['tests', 'Tests'],
      ['flows', 'Flows'],
      ['data', 'Data'],
      ['files', 'Files'],
    ],
    default: 'tests',
  },
  theme: {
    values: [
      ['system', 'system'],
      ['light', 'light'],
      ['dark', 'dark'],
    ],
    default: 'system',
  },
  density: {
    values: [
      ['comfortable', 'comfortable'],
      ['compact', 'compact'],
    ],
    default: 'comfortable',
  },
  firstView: {
    values: [
      ['blocks', 'Blocks'],
      ['reading', 'Reading'],
    ],
    default: 'blocks',
  },
} as const satisfies Record<string, WindowChoice>;

/** The values one of them takes. */
export const windowValues = (of: keyof typeof WINDOW_CHOICES): string[] =>
  WINDOW_CHOICES[of].values.map(([v]) => v);

// ---------- what the page is served ----------

/**
 * The tables as the page is served them (`tables.js`, before every other page script): the block
 * catalog, the table of structures, the style dictionary, the commands, the tutorials, what the
 * window's arrangement is chosen from and what of a step's model the reader says.
 */
export function pageTables(cwd?: string): string {
  const set = (name: string, value: unknown) => `window.${name} = ${JSON.stringify(value)};`;
  return [
    "// The Workbench's own tables, served by the program (src/workbench/tables.ts).",
    set('pbBlockCatalog', blockCatalog(cwd)),
    set('pbStructures', STRUCTURES),
    set('pbStyleDictionary', styleDictionary(cwd)),
    set('pbCommands', commandsHere(cwd)),
    set('pbTutorialList', tutorials(cwd)),
    set('pbWindowChoices', WINDOW_CHOICES),
    set('pbSaidByReader', SAID_BY_READER),
    '',
  ].join('\n');
}

// ---------- the kinds ----------

const FILE = 'src/workbench/tables.ts';
const groupOf = (id: string) => GROUPS.find((g) => g.id === id);

moreOfKind('block', {
  file: FILE,
  entries: (): KindEntry[] =>
    BLOCKS.map((b) => ({
      key: b.type,
      about: `The "${b.name}" block. ${b.help}`,
      example: `npx playblocks wb.add ${b.type}`,
      group: groupOf(b.group)!.name,
    })),
  shipped: (key) => {
    const b = BLOCKS.find((x) => x.type === key);
    return b && { name: b.name, help: b.help, group: b.group, role: b.role };
  },
  check: (key, parts) => {
    const own = BLOCKS.find((b) => b.type === key);
    if (!own)
      return `the Workbench draws no block "${key}": a project names, groups and colours the ones there are, or switches one off`;
    if (parts === 'off') return undefined;
    const { group, role } = parts as Partial<Block>;
    if (group !== undefined && !groupOf(group))
      return `there is no group "${group}" (${GROUPS.map((g) => g.id).join(', ')})`;
    if (
      group !== undefined &&
      (groupOf(group)!.where === 'canvas') !== (groupOf(own.group)!.where === 'canvas')
    )
      return `the group "${group}" is not for "${key}": what a file holds is in its group, and nothing else is`;
    return role === undefined || ROLES.some((r) => r.id === role)
      ? undefined
      : `there is no colour role "${role}" (grammar.words --kind style --find role lists them)`;
  },
});

/** Every style with its parts as a definition gives them, and what shows it. */
const styleParts = (key: string): { on: 'value' | 'block' | 'colour'; parts: object } | undefined => {
  if (Object.hasOwn(VALUE_STYLES, key)) return { on: 'value', parts: { ...VALUE_STYLES[key] } };
  if (Object.hasOwn(BLOCK_STYLES, key)) return { on: 'block', parts: { ...BLOCK_STYLES[key] } };
  const r = ROLES.find((x) => roleKey(x.id) === key);
  return r && { on: 'colour', parts: { label: r.label, help: r.about } };
};

moreOfKind('style', {
  file: FILE,
  entries: (): KindEntry[] => [
    ...Object.entries(VALUE_STYLES).map(([key, s]) => ({
      key,
      about: `${s.label}: ${s.help}`,
      example: `npx playblocks wb.styles ${key}`,
      group: 'value',
    })),
    ...Object.entries(BLOCK_STYLES).map(([key, s]) => ({
      key,
      about: `${s.label} (${s.look}): ${s.help}`,
      example: `npx playblocks wb.styles "${key}"`,
      group: 'block',
    })),
    ...ROLES.map((r) => ({
      key: roleKey(r.id),
      about: `The colour role "${r.label}": ${r.about}`,
      example: `fill: var(${roleKey(r.id)})`,
      group: 'colour',
    })),
  ],
  shipped: (key) => styleParts(key)?.parts as Record<string, unknown> | undefined,
  check: (key, parts) => {
    const own = styleParts(key);
    if (!own)
      return `nothing shows a style "${key}": a project gives the ones there are other words, and a value's another look`;
    if (parts === 'off')
      return own.on === 'value' && key !== 'normal'
        ? undefined
        : `the style "${key}" is never switched off: ${own.on === 'colour' ? 'what is drawn in it would have no colour' : own.on === 'block' ? 'it says a fact about its block' : 'it is how a value shows that has no other'}`;
    const extra = Object.keys(parts).filter(
      (k) => ['look', 'glyph', 'dash', 'width'].includes(k) && !(k in own.parts),
    );
    return extra.length
      ? `the style "${key}" of a ${own.on} has no ${extra.join(', ')} (it has ${Object.keys(own.parts).join(', ')})`
      : undefined;
  },
});

moreOfKind('command', {
  file: FILE,
  entries: (): KindEntry[] =>
    COMMANDS.map((c) => ({
      key: c.id,
      about: `${c.title} (${c.menu}${c.shortcut ? `, ${c.shortcut}` : ''}): through ${c.op}.`,
      example: `npx playblocks wb.command ${c.id}`,
      group: c.menu,
    })),
  shipped: (key) => {
    const c = COMMANDS.find((x) => x.id === key);
    if (!c) return undefined;
    const { id: _id, op: _op, palette: _p, ...parts } = c;
    return parts;
  },
  check: (_key, parts) => {
    if (parts === 'off') return undefined;
    const { above, click, menu, shortcut } = parts as { above?: unknown } & Partial<Command>;
    if (above === undefined ? (click === undefined) === (parts.do === undefined) : click && parts.do)
      return 'a command does one thing: it clicks a control of the window (`click`) or does a named action of it (`do`)';
    if (menu !== undefined && !menu.trim())
      return `its menu has no name (${MENUS.join(', ')}, or a new one of the project's)`;
    if (parts.do !== undefined && !BEHIND.has(String(parts.do)))
      return `the window does no "${String(parts.do)}" (it does ${COMMANDS.flatMap((c) => c.do ?? []).join(', ')})`;
    try {
      if (click !== undefined) parseHTML('<html></html>').document.querySelector(click || '#');
    } catch (e) {
      return `no control of the window is found by "${click}": ${(e as Error).message}`;
    }
    try {
      if (shortcut !== undefined) windowKey(shortcut);
    } catch (e) {
      return (e as Error).message;
    }
    return undefined;
  },
  // One key does one thing.
  among: (_key, { shortcut }, others) => {
    if (!shortcut) return undefined;
    const mine = windowKey(String(shortcut));
    for (const [id, c] of others())
      if (c.shortcut && windowKey(String(c.shortcut)) === mine)
        return `the key ${mine} is that of "${String(c.title)}" (${id}): give that one another key, or switch it off`;
    return undefined;
  },
});
