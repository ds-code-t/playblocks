/* The examples gallery (Dan, 2026-12-15): a handful of runnable uses for each kind of block, opened
   when asked for (the canvas bar's Gallery button, or right-click ▸ Show examples on a block). An
   example opens in the scratch area, never in the project; Run plays it on a small page of its own
   and the log says, line by line, what happened and why ("the if did not hold, so this was skipped").

   This file is the gallery's only data, shipped with PlayBlocks and read by the page and by the
   server (`gallery.list`, through vm, as tutorials.js is). A line indented by two spaces is nested
   under the line above it. Only a few examples for now, to judge the look before filling it. */
(() => {
  // A small page the examples act on: a heading, a table of orders, and a form.
  const PAGE =
    'data:text/html,<title>Gallery</title><h1>Welcome</h1>' +
    '<table aria-label=Orders><tr><td>A-1</td><td><button>View</button></td></tr>' +
    '<tr><td>A-2</td><td><button>View</button></td></tr></table>' +
    '<label>Full name <input></label>';
  const OPEN = `navigate to "${PAGE}"`;

  const examples = [
    {
      id: 'if-else-inline',
      blocks: ['sb_if', 'sb_else'],
      title: 'An if and its else on one line',
      about:
        'The if covers the rest of the line up to its else. Only one side runs: watch the log say which.',
      lines: [
        OPEN,
        'if the "Welcome" Heading is visible then log "the heading is there", else log "no heading"',
      ],
    },
    {
      id: 'if-colon',
      blocks: ['sb_if', 'pb_line'],
      title: 'An if over nested steps (the colon)',
      about:
        'An if with nothing after it ends in a colon: the steps nested under it run only when it holds. The else line below it runs when it did not.',
      lines: [
        OPEN,
        'if the "Goodbye" Heading is visible then:',
        '  log "this line is skipped: there is no Goodbye heading"',
        'else:',
        '  log "the else ran, because the if did not hold"',
      ],
    },
    {
      id: 'query-parts',
      blocks: ['sb_query'],
      title: 'A thing with a position and a part clipped on',
      about:
        'Start from a type and a name (the "View" Button); clip on a position (2nd) and a part (in the "Orders" Table). Click the folded pill to open it in place.',
      lines: [
        OPEN,
        'click the 2nd "View" Button in the "Orders" Table',
        'log "clicked the View button of A-2"',
      ],
    },
    {
      id: 'check-compare',
      blocks: ['sb_check', 'sb_value'],
      title: 'Checks: the claim between the two sides',
      about:
        'A check is a thing or a value, the claim in its own colour, and what it is compared with. "loosely" ignores case.',
      lines: [
        OPEN,
        'ensure the "Welcome" Heading is visible',
        'ensure "Hello" loosely equals "HELLO"',
        'ensure "10" is greater than "9"',
      ],
    },
  ];

  const api = {
    page: PAGE,
    all: () => examples,
    /** The examples that show a block type (the first of its blocks is the one it is about). */
    of: (type) => examples.filter((e) => e.blocks.includes(type)),
  };
  (typeof window !== 'undefined' ? window : globalThis).pbGallery = api;
})();
