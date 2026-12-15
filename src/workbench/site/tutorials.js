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
    pb_phrase:
      'It starts as a click on a "Save" Button. Change the verb, the kind of element and its name from its own menus: only valid words are offered.',
    pb_step:
      'Type a sentence into it, for example click the "Save" Button. The grammar checks the words as you type.',
    pb_test: 'Drag a sentence step inside it: a test is a list of steps that runs in a fresh browser.',
    pb_describe: 'Put two tests inside it: a group of tests shares a name and its settings.',
    pb_group: 'Put two steps inside it and give it a title: the log shows them as one named step.',
    pb_screen: 'Name the screen and put steps inside: they act only on that screen.',
    pb_log: 'Write a message: the run log shows it, with what the steps inside it did.',
    pb_flow: 'Give it a name and steps: a flow is a reusable part that tests run by name.',
    pb_call: 'Pick a service from your calls folder: the step calls it and can save what came back.',
    pb_run: 'Pick a flow or a test to run from here; what it gives back can be saved.',
    pb_if: 'Write a condition, then the steps to run when it holds (and an else if you want one).',
    pb_loop: 'Loop over rows or a list: the steps inside run once for each item.',
    pb_repeat: 'Set how many times, or until when: the steps inside repeat.',
    pb_pill: 'Click it: it grows in place to show its kind and value. Esc shrinks it; Ctrl+Z undoes.',
    pb_pos: 'Pick the 1st, 2nd or last of several matching elements.',
    pb_reach: 'Reach into a stored value, for example the name of {{user}}.',
    pb_table: 'Type a few rows: a table becomes data the steps inside can use row by row.',
    pb_data: 'Write a small piece of JSON or YAML that the test can refer to by name.',
    pb_code: 'Plain TypeScript the blocks cannot show as words: it runs as written.',
  };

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
          text: `In the scratch area's block list on its left, open "${group}" and drag "${b.name}" onto the scratch area.`,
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
        text: 'On the left. Its four modes: "Tests" lists your test files, reusable flows and suites. "Data" shows your data files as one tree by key. "Files" is every file of the project, as on disk. "Definitions" holds element types, value types, words and profiles. Hover a mode for a reminder.',
        target: '#explorer-modes',
      },
      {
        title: 'A scratch area',
        text: 'Open the scratch area: Help ▸ Scratch area. Nothing you do there is saved into your project.',
        target: '#menu-help',
        until: { selector: '#scratch-panel:not([hidden])' },
      },
      {
        title: 'The canvas',
        text: 'The middle is the canvas. The tabs above it are the files you have open (a dot means unsaved edits); the scratch area sits over the canvas and is not one of them. For an open test, the view switch above the canvas has "Steps", which shows its blocks, and "Picture", which shows the page each step acted on in the last run.',
        target: '#scratch-panel',
      },
      {
        title: 'Add a typed step',
        text: 'In the scratch area\'s block list on its left, open "Steps", find "typed step" and drag it onto the scratch area.',
        target: '#scratch-panel',
        until: { scratchBlock: 'pb_step' },
      },
      {
        title: 'Write a click',
        text: 'Type into the typed step: click the "Save" Button. A click step names what to click: its text in quotes, then what kind of element it is (Button, Link, Field…).',
        target: '#scratch-panel',
        until: { scratchSentence: '^click\\b' },
      },
      {
        title: 'Try it on a page',
        text: 'With a page open (Inspector ▸ Page), "Try on the page" runs the step there. Without one, the step is still checked as you write it.',
        target: '#scratch-try',
      },
      {
        title: 'The Inspector',
        text: 'On the right. "Page" works with the open browser page, "Control & Record" records what you do, "Palette & References" holds picked elements and the values the file uses, "Definitions" shows the selected definition, and "Block info" explains the selected block.',
        target: '#inspector-tabs',
      },
      {
        title: 'Done',
        text: 'That is a whole step. Put it inside a test (File ▸ open a test, or the test block) to keep it. Right-click any block and pick "Show me how" for its own short tutorial.',
        target: '#topbar',
      },
    ],
  };

  function all() {
    return [WORKBENCH, ...catalog().blocks.map(blockTutorial)];
  }
  const api = { all, get: (id) => all().find((t) => t.id === id), TRY };
  globalThis.pbTutorials = api;
  if (typeof window !== 'undefined') window.pbTutorials = api;
})();
