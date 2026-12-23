// The guide's page of the Workbench's blocks (guide/blocks.md), written from the block catalog and
// the table of structures: a short index of the groups, then each group, then each block in it with
// what it is and, for a structure, the call it writes, an example and its parts. Only the frame below
// is written by hand: the title, the opening, how a step is built of phrases, and what is around the
// blocks rather than one of them. `npm run backbone` writes the page (it ships in the package); a test
// fails when the page on disk is not what this writes.
import { blockCatalog, type Part, STRUCTURES, WORD_SETS } from '../workbench/index.ts';

/** The page's file in the guide folder. */
export const BLOCKS_PAGE = 'blocks.md';

const TITLE = "The Workbench's blocks (what each writes)";

const OPENING =
  "The spec file is the truth; blocks are a view of it. Each block writes ordinary code, and code the blocks can't show stays as a code block, unchanged. Every block is in a group of the profile's Blocks tab, but a test, a group of tests and a flow, which a file holds: a right-click on the canvas adds one at the end of the open file.";

/** How a step is built of phrases: the grammar draws them, so no row of the table holds them. */
const PHRASES = [
  "A step is one sentence, `await pb('click the \"Save\" Button')`: a line of phrase blocks side by side, cut by the grammar's own reading (`sentence_read <line>` gives the same cut), so the blocks' text is the sentence exactly. A phrase dropped in the empty slot at a line's end joins it; dropped on a filled slot it goes in front; dropped loose it becomes a step of its own. Right-click a step: add an action, a check, an if or `in …` after it; Settings…, Audit this block, Table…, Pause here, disable, Make into a flow, test or service call; Show examples.",
  'The colon: a line ending in an `if`, an `else` or `in …` with nothing after it ends in a colon and is a C: the steps nested in it stand under that condition or context (`if X then:`, `else:`). On a line with an inline if, a colon after its last phrase stretches the same condition over the nested steps (`if X then save Y:`). Any other line nests steps only when given a colon (right-click ▸ Add a colon). An `if` line\'s C shows "+ else" at its foot: a click adds the `else:` line beneath.',
  'The thing is one blue-edged block: its head (`the 2nd "Save" Button`: article, position, name, type, each its own field) and the parts clipped onto it (`with …`, `in …`, `near …`). Right-click adds a position, a name or a part; every offer is a line the grammar reads, and one it refuses is greyed with its reason. With a part on, it folds into one pill (`the "View" Button  +1 part`); a click opens it in place, one at a time in a line.',
  "A value is shown without quotes or braces: text in its own colour, a reference as a teal chip holding its name (`user.name` for `{{user.name}}`); a text with references in it is one value holding its words and its chips. Type `{{name}}` into the words and it becomes a chip when you finish. A value that is only `{{true}}` or `{{false}}` is a switch: its chip has a toggle, a click flips it, and Shift+click opens it for typing. A thing's name shows without its quotes the same way. The file keeps the sentence exactly as written.",
];

/** What is around the blocks rather than one of them. */
const AROUND = [
  "**The look**: a block's colour says what it does (an action, muted when its verb carries the grammar's `quiet` tag: save, wait for, log …; a check; an if or else; `in …`; a loop, when a word in it carries the `repeats` tag: until, for every, and a whenever line); an action's colour is shaded by the type it acts on as the grammar reads it, one of five shades picked by the type's name, so every Button action has the same shade and a Checkbox action may differ; a project's own verbs and words take the same tags in its grammar (`tagged`), and look the same with no change to the editor; and a thing takes the colour of what its phrase does with it (blue acted on, orange checked, violet in a condition). The stretch of a line an if guards (or an else, or an `in …`) has a faint wash behind it and a band along its foot in that region's colour; the steps under a colon carry the same colour and a bar beside them. Blocks (the default) shows every division at full strength; Reading shows the steps almost as text: the blocks are faint, the step under the pointer lifts, and the step you are editing shows in full. Switch with Blocks and Reading in the canvas bar.",
  '**A run over the blocks**: while a test runs, the phrases of the running step fill in as they finish, a light sweeps over the one running, and one that takes long turns amber and then a pulsing deep orange. In the log view a slow phrase stays warm with its time, a phrase run several times shows a count (×3), a warning is hatched over its phrase, a failure is red, an inline if says "held" or "not held" and what it passed over is faded, and a slow step shows its time after its line.',
  "**The root block**: every work area has one, saying what it holds (a test, a file's setup, an element type, a profile's collection); it is always there and cannot be deleted. A value is never left loose: it goes back to its slot.",
  '**The examples gallery**: for each block a step is built of, a handful of the grammar\'s sentence forms whose example it draws a part of, from the grammar in force, opened on request (the canvas bar\'s Gallery, or right-click ▸ Show examples). An example opens in the scratch area, never in the project; Run plays it on the page open in the session and the log says what happened ("the if did not hold", "skipped: it stands under the else"). `gallery_list [--block sb_if]`, `gallery_open --block <type>` or `--example <id> [--run]`.',
  "**The flip book**: a run moment by moment, in a tab of its own: its pictures, the page each step met with the element it acted on numbered, what changed, and the log around the moment (a kind's button lists that kind alone, the entities say, and a click on a row goes there). Picture opens it at the selected step of the last run, Runs at the failure of the run the log view shows with another run beside it (the latest, the last pass or the golden run), and a test's right-click at its last run. Click an element on a page to add a step after the step shown, named so that it finds that element alone (inside the context the step stands in, relative to it); right-click for the check that it is there, the options a list must have, or the check of the page.",
  '**The settings panel** (a block\'s menu, Settings…): pauses, waits, focus, the failure recording, the audit toggle and its submenu, and hooks (inherited ones shown faintly, with "Off here" and "+ Add"). A value that a line above sets is shown with that line, and one it may set (under an `if`, in a loop) as what it may be. `{{ }}` beside a field gives it by a reference, and Pick… opens the picker a step\'s value has. In a line that sets a setting, the setting and, where it takes one of a few, its value are picked from menus. Blocks that set hooks have a dashed amber edge.',
  'Agents edit blocks through the same model: `spec_open`, `spec_save`, `spec_parse`, `spec_emit`, and drive the GUI with `wb_open`, `wb_view`, `wb_select`, `wb_state`. `wb_blocks` lists the blocks by group, and `wb_add <block>` adds one.',
  "The flip book reads the run records alone: `runs_flip` gives a run's moments from its log (steps, pictures, kept pages, the pointer), `runs_beside` the runs it is compared with, `frames_page` draws a kept page without scripts, `frames_pick` says how a step names an element of one, and `frozen_accept` makes the page a run saw a Frozen Page check's new saved page. `capture_screen` saves a session's page as a screen block's picture.",
];

/** Where a group's blocks are found. */
const WHERE: Record<string, string> = {
  top: "At the top of the profile's Blocks tab, above the groups.",
  tab: "A group of the profile's Blocks tab.",
  canvas: 'A file holds these: a right-click on the canvas adds one at the end of the open file.',
};

/** A sentence ends with a full stop. */
const sentence = (s: string): string => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** What a part's value may be. */
function takes(p: Part): string {
  if (p.kind === 'choice') return `One of ${p.choices.map((c) => `${c.label} (\`${c.value}\`)`).join(', ')}`;
  if (p.kind === 'words')
    return `A word of the grammar in force, of the set \`${p.words}\`: ${WORD_SETS[p.words].about.replace(/\.$/, '')}`;
  if (p.kind === 'form') return `One of the library's forms, \`${p.forms}\``;
  return {
    text: 'Text',
    number: 'A number',
    flag: 'Yes or no',
    code: 'Code as written',
    sentence: 'A step sentence',
    steps: 'Steps',
    table: 'A table',
    settings: 'Settings',
    map: 'Named values',
    rows: 'Whenever lines',
  }[p.kind];
}

/** The page, from the block catalog, the table of structures and the frame. */
export function blocksPage(): string {
  const { groups, blocks } = blockCatalog();
  const parked = STRUCTURES.filter((s) => !s.block);
  const out = [
    `# ${TITLE}`,
    '',
    'Generated by `npm run backbone` from the block catalog and the table of structures (`src/workbench/structures.ts`) and the frame in `src/cli/blocksguide.ts`; do not edit by hand.',
    '',
    OPENING,
    '',
    '## A step and its phrases',
    '',
    ...PHRASES.flatMap((p) => [p, '']),
    '## The groups',
    '',
    ...groups.map(
      (g) =>
        `- **${g.name}**: ${[...blocks.filter((b) => b.group === g.id).map((b) => b.name), ...parked.filter((s) => s.group === g.id).map((s) => s.name)].join(', ')}.`,
    ),
  ];
  for (const g of groups) {
    out.push('', `## ${g.name}`, '', WHERE[g.where]);
    const items = [
      ...blocks.filter((b) => b.group === g.id).map((b) => ({ type: b.type, name: b.name, help: b.help })),
      ...parked
        .filter((s) => s.group === g.id)
        .map((s) => ({ type: undefined, name: s.name, help: s.about })),
    ];
    for (const b of items) {
      const s = STRUCTURES.find((x) => (b.type ? x.block === b.type : x.name === b.name));
      out.push('', `### ${b.name}${b.type ? ` (\`${b.type}\`)` : ''}`, '', sentence(b.help));
      if (!s) continue;
      out.push('', `It writes \`${s.call}\`:`, '', '```ts', s.example, '```', '');
      out.push(
        'Its parts:',
        '',
        ...s.parts.map((p) => `- **${p.label}** (\`${p.key}\`): ${sentence(p.about)} ${takes(p)}.`),
      );
    }
  }
  out.push('', '## Around the blocks', '', ...AROUND.map((a) => `- ${a}`));
  return `${out.join('\n')}\n`;
}
