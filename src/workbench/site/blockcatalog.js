/* The block catalog (GUI plan W2): every whole block the canvas offers, with its plain-language
   name, its group and one line of help. The one list the block menu, the toolbox and `wb.blocks`
   read (the server runs this file in a sandbox, as it does styles.js), so agents and the menu
   see the same blocks. The steps' own verbs (action, check, data, flow) stay in the sentence's
   verb menu, which the grammar fills; they are not separate blocks. */
(() => {
  const B = (type, name, group, help) => ({ type, name, group, help });
  const catalog = {
    groups: [
      { id: 'steps', name: 'Steps' },
      { id: 'structure', name: 'Structure' },
      { id: 'flows', name: 'Flows and calls' },
      { id: 'control', name: 'Control' },
      { id: 'values', name: 'Values and data' },
      { id: 'code', name: 'Code' },
    ],
    blocks: [
      B(
        'pb_phrase',
        'sentence step',
        'steps',
        'A step written as a sentence; its verb menu holds the action, check, data and flow verbs.',
      ),
      B(
        'pb_step',
        'typed step',
        'steps',
        'A step as text: a sentence PlayBlocks reads, or a project step; it can save what it returns.',
      ),
      B('pb_test', 'test', 'structure', 'A test: its steps run in a fresh browser.'),
      B('pb_describe', 'group of tests', 'structure', 'A group of tests that share a title.'),
      B(
        'pb_group',
        'step group',
        'structure',
        'A named step that holds other steps; it shows as one step in the report.',
      ),
      B('pb_screen', 'on the screen', 'structure', 'Steps that run against one screen or app.'),
      B(
        'pb_log',
        'log block',
        'structure',
        'Steps inside a log message; or a container that passes its settings to them.',
      ),
      B('pb_flow', 'flow', 'flows', 'A named, reusable set of steps with parameters.'),
      B('pb_call', 'call a service', 'flows', 'A service call from calls/ (REST, SOAP, SQL).'),
      B('pb_run', 'run a flow or test', 'flows', 'Run a flow or a test by name.'),
      B('pb_if', 'if, try or verify', 'control', 'Run the steps inside on yes; else runs on no.'),
      B('pb_loop', 'loop', 'control', 'A loop (for or while) around the steps inside.'),
      B(
        'pb_whenever',
        'whenever',
        'control',
        'Triggers, one per row: when a condition happens (the page loads, a step ends, every 5 seconds), its step runs; watched while the steps inside run.',
      ),
      B(
        'pb_repeat',
        'repeat',
        'control',
        'Repeat the steps inside a number of times or until something holds.',
      ),
      B(
        'pb_pill',
        'text value',
        'values',
        'A value in quotes (the empty quote): text, a number or a reference.',
      ),
      B('pb_pos', 'pick by position', 'values', 'Pick one of a set by its position (#1, the last).'),
      B('pb_reach', 'reach into a value', 'values', 'Read a member of a value or a thing ( ( ).name ).'),
      B('pb_table', 'table', 'values', 'A table of rows, saved by the normal save rules.'),
      B('pb_data', 'data value', 'values', 'A value written in the spec: JSON, XML or YAML.'),
      B(
        'pb_code',
        'raw code',
        'code',
        'Code kept exactly as written; read-only when the blocks cannot show it.',
      ),
    ],
  };
  (typeof window !== 'undefined' ? window : globalThis).pbBlockCatalog = catalog;
})();
