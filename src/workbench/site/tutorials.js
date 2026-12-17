/* The predefined tutorials (GUI plan W14, Dan t220u, 2:57 PM): shipped with PlayBlocks, run in the
   Workbench with no AI agent driving them. An agent may list and start one (tutorial.list,
   tutorial.start) but no op writes one: this file is the only place they are made. Read by the page
   (tutorial.js) and by the server (tutorial.list, through vm, like blockcatalog.js).

   A step shows a card next to its target and waits for the person: a step with `until` waits until
   that is true (a selector on the page, a block in the scratch area, a sentence written there);
   one without waits for Next. Targets are CSS selectors of the Workbench window. */
(() => {
  /** The one practical thing to try with each block kind, in the scratch area. */
  const TRY = {
    pb_line:
      'It starts as a click on a "Save" Button. Drop an action, a check or an if into the empty slot at its end, or right-click it to add one.',
    sb_query:
      'Right-click it to clip on a position (2nd), a name, or a part such as "in the Orders Table"; with parts on, it folds into one pill: click to open it.',
    sb_value: 'Click its text and type: "text" in quotes, a number, or a {{reference}}.',
    sb_do: 'Pick the action from its first word; drop a thing or a value into its slots.',
    sb_check:
      'Pick the claim in the middle (is visible, equals, contains …): a claim that compares takes a value on its right.',
    sb_if:
      'Drop it at the end of a step: with nothing after it, it ends in a colon and the steps nested under it run only when it holds. Hover the foot of its C for + else.',
    sb_else: 'Put it on the line after an if: its nested steps run when the if did not hold.',
    sb_within:
      'Name a thing to work inside: the rest of the line, or the steps nested under it, act within it.',
    pb_step:
      'Type a sentence into it, for example click the "Save" Button. The grammar checks the words as you type.',
    pb_test: 'Drag a sentence step inside it: a test is a list of steps that runs in a fresh browser.',
    pb_describe: 'Put two tests inside it: a group of tests shares a name and its settings.',
    pb_group: 'Put two steps inside it and give it a title: the log shows them as one named step.',
    pb_screen: 'Name the screen and put steps inside: they act only on that screen.',
    pb_lock:
      'Give the key (a host, a login, the machine) and put steps inside: everyone with the same key takes turns.',
    pb_log: 'Write a message: the run log shows it, with what the steps inside it did.',
    pb_flow: 'Give it a name and steps: a flow is a reusable part that tests run by name.',
    pb_call: 'Pick a service from your calls folder: the step calls it and can save what came back.',
    pb_run: 'Pick a flow or a test to run from here; what it gives back can be saved.',
    pb_if: 'Write a condition, then the steps to run when it holds (and an else if you want one).',
    pb_loop: 'Loop over rows or a list: the steps inside run once for each item.',
    pb_repeat: 'Set how many times, or until when: the steps inside repeat.',
    pb_whenever:
      'Pick a condition for its row and the step it runs; right-click to add a row. Put steps inside: the triggers are watched only while they run.',
    pb_pill: 'Click it: it grows in place to show its kind and value. Esc shrinks it; Ctrl+Z undoes.',
    pb_pos: 'Pick the 1st, 2nd or last of several matching elements.',
    pb_reach: 'Reach into a stored value, for example the name of {{user}}.',
    pb_table: 'Type a few rows: a table becomes data the steps inside can use row by row.',
    pb_data: 'Write a small piece of JSON or YAML that the test can refer to by name.',
    pb_code: 'Plain TypeScript the blocks cannot show as words: it runs as written.',
  };

  /** Values: they go in a slot, not among the steps. */
  const VALUES = new Set(['pb_pill', 'pb_pos', 'pb_reach']);

  /** The block kinds and what they are for, from the one block catalog. */
  const catalog = () =>
    globalThis.pbBlockCatalog ??
    (typeof window !== 'undefined' ? window.pbBlockCatalog : undefined) ?? { groups: [], blocks: [] };

  function blockTutorial(b) {
    const group = catalog().groups.find((g) => g.id === b.group)?.name ?? b.group;
    return {
      id: `block:${b.type}`,
      kind: 'block',
      block: b.type,
      title: `How the "${b.name}" block works`,
      steps: [
        {
          title: b.name,
          text: `${b.help}. You will try it in the scratch area, which is never saved into your project.`,
          target: '#tabs',
          scratch: true,
        },
        {
          title: 'Find it',
          text: `In the scratch area's block list on its left, open "${group}" and drag "${b.name}" ${VALUES.has(b.type) ? 'onto the scratch area' : 'into the "Scratch area" block, where the steps tried live'}.`,
          target: '#scratch-panel',
          until: { scratchBlock: b.type },
        },
        { title: 'Try it', text: TRY[b.type] ?? b.help, target: '#scratch-panel' },
      ],
    };
  }

  const WORKBENCH = {
    id: 'workbench',
    kind: 'workbench',
    title: 'Build your first test: one click step',
    steps: [
      {
        title: 'The top bar',
        text: 'File, View, Run and Settings hold every command. The search box finds tests, flows, data and definitions (type > for commands). The chip says who drives: you, or an agent.',
        target: '#topbar',
      },
      {
        title: 'The Explorer',
        text: 'On the left, what you work on, one kind per tab, each a tree: "Tests" lists your test files, each with the tests in it, and the suites (with "New test" at the top). "Flows" lists the flow files, each with its flows. "Data" lists your data folders and files; one opens in the data editor. "Files" is every file of the project, as on disk. The "«" collapses the Explorer; the "»" on the rail it leaves brings it back.',
        target: '#explorer-modes',
      },
      {
        title: 'A scratch area',
        text: 'Open the scratch area: Help ▸ Scratch area. Nothing you do there is saved into your project.',
        target: '#menu-help',
        until: { selector: '#scratch-panel.on' },
      },
      {
        title: 'The canvas',
        show: ['#tabs'],
        text: 'The middle is the canvas. Everything you open there is a tab above it: a test, a flow, a data branch, this scratch area (a dot means unsaved edits; ✕ closes it). An open test has four views above it, one at a time: Text, Blocks, Picture (the page each step acted on in the last run) and Code.',
        target: '#scratch-panel',
      },
      {
        title: 'Add a step',
        text: 'In the profile on the right, open Blocks › "Build a step" and drag the first block, "step", into the "Scratch area" block, where the steps tried live.',
        target: '#profile-editor',
        until: { scratchBlock: 'pb_line' },
      },
      {
        title: 'A click',
        text: 'The step clicks the "Save" Button. Its thing is one blue-edged block: "the", the name in quotes, and its type (Button, Link, Field…). Click its name to change it; right-click the thing to clip on a position or "in …".',
        target: '#scratch-panel',
        until: { scratchSentence: '^click\\b' },
      },
      {
        title: 'Try it on a page',
        text: 'With a page open (View ▸ Page and Record), "Try on the page" runs the step there. Without one, the step is still checked as you write it.',
        target: '#scratch-try',
      },
      {
        title: 'The profile',
        text: 'On the right is the profile: everything you can use, in one tree (blocks, verbs, element types, settings …), each drawn as its block. Drag one onto the canvas; hover it to see its forms; right-click it to edit, override, copy, switch off or see examples. The search box on top finds anything in it. What you select is explained under the tree.',
        target: '#profile-editor',
      },
      {
        title: 'Done',
        text: 'That is a whole step. Put it inside a test (File ▸ open a test, or the test block) to keep it. Right-click any block and pick "Show me how" for its own short tutorial.',
        target: '#topbar',
      },
    ],
  };

  /**
   * The blocks the window makes itself, never dragged from the profile's tree (Grok r2, HCR 72): the
   * master block of the project overview, its Playwright options, and an element type with its
   * variants in the definition editor. Their mini tutorials point at where they are.
   */
  const MADE = [
    {
      type: 'pb_master',
      name: 'Master block',
      steps: [
        [
          'The master block',
          "The master block is the root profile: View ▸ Project overview shows it with every test inside it. Its header holds PlayBlocks' settings and Playwright's options; every test and flow inherits them. A test opened on its own shows only itself.",
          '#menu-view',
        ],
        [
          'Open and close it',
          'Click the small arrow on the master block to open its settings in place, and again to fold them away. A setting changed there changes it for every test in the project.',
          '#menu-view',
        ],
        [
          'Its options list',
          'The full list of Playwright options is in the profile on the right: pick Project in the breadcrumb, then "Playwright config" in its tree.',
          '#profile-editor',
        ],
      ],
    },
    {
      type: 'pb_pwconfig',
      name: 'Playwright options',
      steps: [
        [
          'Playwright options',
          'Inside the master block, the Playwright options are read once before any test runs: the browser, the base address, timeouts. They are constants for the whole run.',
          '#menu-view',
        ],
        [
          'Change one',
          "In the project overview, change a value in the master block's options row: playwright.config.ts changes the same way. Tests read the new value on their next run.",
          '#menu-view',
        ],
      ],
    },
    {
      type: 'pb_typedef',
      name: 'Element type',
      steps: [
        [
          'An element type',
          'An element type says how to find one kind of element on a page (a Button, a Picker). It lives in a profile, or in the project itself, and every step that names the type uses it.',
          '#profile-editor',
        ],
        [
          'Open one as blocks',
          'In the profile on the right, pick a profile in the breadcrumb and open Things › element types in its tree, then double-click a type: it opens in its own editor as one block, with how it is found and what it keeps.',
          '#profile-editor',
        ],
        [
          'Copy before you change',
          'A type that comes from another profile or from PlayBlocks is never changed where it comes from: right-click it and choose "Override here", and the profile shown gets its own copy to change.',
          '#profile-editor',
        ],
      ],
    },
    {
      type: 'pb_variant',
      name: 'Variant',
      steps: [
        [
          'A variant',
          'A variant is another way the same kind of element can look: a Picker that is a dropdown on one screen and a list on another. Variants nest inside their element type.',
          '#profile-editor',
        ],
        [
          'Add one',
          'In an element type opened as blocks, drag a variant into "its variants". Choose "found by" with its own rule, or "uses the find rule of" another type\'s variant to share it.',
          '#profile-editor',
        ],
      ],
    },
  ];
  function madeTutorial(m) {
    return {
      id: `block:${m.type}`,
      kind: 'block',
      block: m.type,
      title: `How the "${m.name}" block works`,
      steps: m.steps.map(([title, text, target]) => ({ title, text, target })),
    };
  }

  function all() {
    return [WORKBENCH, ...catalog().blocks.map(blockTutorial), ...MADE.map(madeTutorial)];
  }
  const api = { all, get: (id) => all().find((t) => t.id === id), TRY, MADE: MADE.map((m) => m.type) };
  globalThis.pbTutorials = api;
  if (typeof window !== 'undefined') window.pbTutorials = api;
})();
