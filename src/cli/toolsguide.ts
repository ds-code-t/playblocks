// The agents' map of tools (guide/tools.md), written from the operations: each operation on the map
// names its layer and the call that comes next where it is defined (`guide` in `defineOp`), and its
// line is its name as MCP lists it, its summary and that call. Only the frame below is written by
// hand: the title, the opening, a layer's intro and the notes that are about a parameter, a reply's
// rows or a surface rather than one operation. `npm run backbone` writes the page (it ships in the
// package); a test fails when the page on disk is not what this writes.
import { GUIDE_LAYERS, type GuideLayer, type OpDef } from '../registry/index.ts';

/** The page's file in the guide folder. */
export const TOOLS_PAGE = 'tools.md';

const TITLE = 'Tools, in layers';

const OPENING =
  'Start at the top layer that can answer. Each line is one tool, what it returns, and the call that comes next. Every operation of this version is the `operations` chapter. The DevTools layer comes late: the computer returns a summary, not a body or a heap to read.';

/** What a layer says besides its operations: a short intro, and notes after its lines. */
const FRAME: Partial<Record<GuideLayer, { intro?: string; notes?: string[] }>> = {
  isolate: {
    notes: [
      'A page dialog (alert, confirm, prompt) blocks the page. `snap` then returns `{"blocked": "dialog"}` and one line, `dialog confirm "..." [blocking]`; a `step` that opened it says so in its reply, and any other call that needs the page fails at once with `E_STATE`. Answer it with `npx playblocks step \'accept the Dialog\'` (or `dismiss`, or `answer "Ava" to the Dialog` for a prompt), or `dialog accept|dismiss`. To answer it in the same call, put the answer after the step that opens it: `npx playblocks step \'click the "Delete" Button, then dismiss the Dialog\'` answers the confirm as it opens, goes on, and lists it under `dialogs`; where the click opens none, the line fails and no later dialog has the answer. Two dialogs that one click opens after each other take two answers (`…, then accept the Dialog, then dismiss the Dialog`), and of several things (`click every "Delete" Button, then accept the Dialog`) the dialog of each has the answer. A line that a dialog stopped does nothing more once that is answered. What it said is what the Dialog says in the lines after (`ensure the Dialog contains "Order"`, `save the Dialog text as "told"`), until a phrase, an `act` or an `open` does something else.',
      'The sentences of a session share values as the steps of one test do: what one `step` saves or names (`save the "Order" Text as "order"`, `click the "Go" Button as "go"`) the next reads (`{{order}}`, `click {{go}}`), until the session stops; what a line saves `to the step` ends with it, as in a test. A name a line gives (`as "go"`) stands over what is saved under it until something is saved there again. The reply says under `noted` what the line let pass: a soft failure (`verify …`), a step tried that did not work (`try …`), a reference with no value; and, for `act` too, a date the page emptied once it was whole.',
      "Every operation, step and part of the capture needs a level: how far it reaches into the app (`outside`, `isolated`, `page`, `anything`, least first; `ops` shows each operation's as `lvl:`). The setting `level` says the level in force for the steps of a test, diagnosis after a hard and a soft failure, and agents. A call or a step that needs more fails with `E_LEVEL`, naming the level it needs, the level in force and where that is set; it is never raised quietly. Ask the person before setting a higher level (`level: { agents: 'anything' }` on the master block).",
    ],
  },
  control: {
    notes: [
      'A listen request on MCP is the stream `events_wait` reads, pushed.',
      '`guide_place`, `ask --near` and `point --in workbench` take `wb:` targets in the Workbench window.',
    ],
  },
  devtools: {
    intro:
      'Most of these are the `devtools` group. Ask for the summary. Do not ask for a raw body or the text of a heap snapshot.',
    notes: [
      'A saved test records the names `state_digest` gives, never values, at its start and end (`k: state` entries on the log).',
      '`session_start --profile \'{"timeline":"dense"}\'` also records async frames behind an uncaught error (on the page error row, after `async:`), media player errors (`log`/`media` rows) and Reporting API reports (`log`/`report` rows). A Chrome without one of these leaves one `log`/`dense` note.',
      'A `console` row on `watch` keeps up to three non-text arguments as JSON previews in `args`, 80 characters each. Read `args` before you reach for `eval`.',
    ],
  },
  cheaper: {
    notes: [
      "`--help`, `-h` or `help <op>` is `ops <op>`: the operation's parameters. An unknown flag's error lists the parameters; an unknown operation names the nearest one; a sentence with an unknown word names the grammar's nearest words.",
      "`act click page --x 320 --y 180` clicks (or `dblclick`, `rightclick`, `hover`) at a point on the page, as a person's pointer does: what is drawn rather than listed (a canvas) is reached this way. On the Workbench's own page, each block is a `treeitem` named by its words on the outline, so human mode finds it there and clicks it at its place.",
      '`snap --fp none` leaves the `fp:` fingerprints off the lines (about a third smaller). `act` and `find` still take `fp:` from an earlier snap.',
      '`snap --under <ref or fp:...>` is only that element and what it holds; `snap --roles button,link` is only those kinds of element. Both read the same snapshot; nothing else is captured.',
      '`--lines` (CLI) and `encoding: "lines"` (MCP) print a one-line text item, such as an outline line, as itself, with no quotes or escapes.',
      'With a session host running, `ops` is answered by the host, without loading every module.',
    ],
  },
};

/** An operation's name as an agent writes it on MCP. */
const toolName = (name: string): string => name.replaceAll('.', '_');

/** A sentence ends with a full stop. */
const sentence = (s: string): string => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** One operation's line: its name, its summary and the call that comes next. */
function line(op: OpDef): string {
  const next = op.guide?.next ? ` Next: ${sentence(op.guide.next)}` : '';
  return `- \`${toolName(op.name)}\`: ${sentence(op.summary)}${next}`;
}

/** The page, from the operations that name a layer and the frame. */
export function toolsPage(ops: OpDef[]): string {
  const out = [
    `# ${TITLE}`,
    '',
    "Generated by `npm run backbone` from each operation's `guide` (its layer and the call that comes next) and the frame in `src/cli/toolsguide.ts`; do not edit by hand.",
    '',
    OPENING,
  ];
  for (const layer of Object.keys(GUIDE_LAYERS) as GuideLayer[]) {
    const frame = FRAME[layer] ?? {};
    const mine = ops
      .filter((o) => o.guide?.layer === layer)
      .sort(
        (a, b) =>
          (a.guide?.rank ?? Number.MAX_SAFE_INTEGER) - (b.guide?.rank ?? Number.MAX_SAFE_INTEGER) ||
          a.name.localeCompare(b.name),
      );
    out.push('', `## ${GUIDE_LAYERS[layer]}`, '');
    if (frame.intro) out.push(frame.intro, '');
    out.push(...mine.map(line), ...(frame.notes ?? []).map((n) => `- ${n}`));
  }
  return `${out.join('\n')}\n`;
}
