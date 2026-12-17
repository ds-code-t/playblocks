/* The block catalog (GUI plan W2): every whole block the canvas offers, with its plain-language
   name, its group and one line of help. The one list the block menu, the toolbox and `wb.blocks`
   read (the server runs this file in a sandbox, as it does styles.js), so agents and the menu
   see the same blocks. The phrase blocks are the four kinds of phrase; which verb, claim or part
   a phrase holds is chosen inside it, from the grammar's own words. */
(() => {
  const B = (type, name, group, help) => ({ type, name, group, help });
  const catalog = {
    // The main pieces first (Dan, 2026-12-15): a step, the things it acts on, and the four kinds of
    // phrase. Everything rarer sits in the lower groups, out of the way until wanted.
    groups: [
      { id: 'build', name: 'Build a step' },
      { id: 'tests', name: 'Test and group blocks' },
      { id: 'flows', name: 'Flow and call blocks' },
      { id: 'more', name: 'More blocks', secondary: true },
    ],
    blocks: [
      B(
        'pb_line',
        'step',
        'build',
        'One step: its phrases in a row. A colon at the end nests steps under it.',
      ),
      B(
        'sb_query',
        'thing',
        'build',
        'A thing on the page, or a value of a type: right-click to clip on a position, a name or "with …".',
      ),
      B(
        'sb_value',
        'value or reference',
        'build',
        'A value: text, a number, or a reference (a teal chip, its name without braces). Right-click to insert a reference into a text.',
      ),
      B(
        'sb_do',
        'action',
        'build',
        'An action: click, enter, select … Drop it in a step, or on its own to make one.',
      ),
      B(
        'sb_check',
        'check',
        'build',
        'A check: a thing, the claim in its own colour, and what it is compared with.',
      ),
      B(
        'sb_if',
        'if',
        'build',
        'An if: the rest of the line runs only when it holds; with nothing after it, the steps nested under it do.',
      ),
      B('sb_else', 'else', 'build', 'Else: runs when the if before it did not.'),
      B(
        'sb_within',
        'in …',
        'build',
        'In a thing: the rest of the line, or the steps nested under it, act inside it.',
      ),
      B('pb_test', 'test', 'tests', 'A test: its steps run in a fresh browser.'),
      B('pb_describe', 'group of tests', 'tests', 'A group of tests that share a title.'),
      B(
        'pb_group',
        'step group',
        'tests',
        'A named step that holds other steps; it shows as one step in the report.',
      ),
      B(
        'pb_log',
        'log block',
        'tests',
        'Steps inside a log message; or a container that passes its settings to them.',
      ),
      B(
        'pb_using',
        'using a profile',
        'tests',
        'A profile around steps: its words, types and settings hold for the steps inside only.',
      ),
      B('pb_screen', 'on the screen', 'tests', 'Steps that run against one screen or app.'),
      B(
        'pb_lock',
        'lock',
        'more',
        'Steps that hold a lock on a key (a host, a login, the machine): how many at once, the gap between them, their weight.',
      ),
      B('pb_flow', 'flow', 'flows', 'A named, reusable set of steps with parameters.'),
      B('pb_run', 'run a flow or test', 'flows', 'Run a flow or a test by name.'),
      B('pb_call', 'call a service', 'flows', 'A service call from calls/ (REST, SOAP, SQL).'),
      B('pb_repeat', 'repeat', 'more', 'Repeat the steps inside a number of times or until something holds.'),
      B(
        'pb_whenever',
        'whenever',
        'more',
        'Triggers, one per row: when a condition happens (the page loads, a step ends, every 5 seconds), its step runs; watched while the steps inside run.',
      ),
      B('pb_table', 'table', 'more', 'A table of rows, saved by the normal save rules.'),
      B('pb_data', 'data value', 'more', 'A value written in the spec: JSON, XML or YAML.'),
      B('pb_step', 'typed step', 'more', 'A step as text: a project step, or a sentence typed whole.'),
      B('pb_if', 'if (in code)', 'more', 'A TypeScript if around steps; an else is added from its menu.'),
      B('pb_loop', 'loop (in code)', 'more', 'A TypeScript loop (for or while) around the steps inside.'),
      B(
        'pb_code',
        'raw code',
        'more',
        'Code kept exactly as written; read-only when the blocks cannot show it.',
      ),
    ],
  };
  (typeof window !== 'undefined' ? window : globalThis).pbBlockCatalog = catalog;
})();
