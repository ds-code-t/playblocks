/* Blockly blocks for the PlayBlocks shape, and conversion between spec blocks (the
   model from spec.open) and the Blockly workspace. Each Blockly block keeps the parts of
   the model it does not show (original text, signature) in block.data, so blocks that
   were not edited are saved back exactly as they were. */
window.pbBlocks = (() => {
  const B = Blockly;
  const COLORS = {
    test: 210,
    describe: 230,
    step: 140,
    group: 165,
    flow: 290,
    call: 275,
    loop: 30,
    if: 50,
    data: 330,
    code: 0,
    log: 190,
    table: 330,
  };
  /**
   * A block's title is never blank (new call 2): the comment above the code, else the function's
   * name, else a short summary of the code.
   */
  const titleOf = (code) => {
    const t = String(code || '').trim();
    const c = /^(?:\/\/\s*(.+)|\/\*+\s*([\s\S]*?)\*\/)/.exec(t);
    if (c) {
      const text = (c[1] ?? c[2] ?? '')
        .split('\n')
        .map((l) => l.replace(/^\s*\*\s?/, '').trim())
        .find(Boolean);
      if (text) return `// ${text.length > 66 ? `${text.slice(0, 64)}…` : text}`;
    }
    const fn =
      /^(?:export\s+)?(?:async\s+)?function\s+([\w$]+)|^(?:export\s+)?(?:const|let)\s+([\w$]+)\s*=/.exec(t);
    if (fn) return `${fn[1] ?? fn[2]} (code)`;
    return firstLine(t) || '(empty code)';
  };
  const firstLine = (s) => {
    const l = String(s || '').split('\n')[0];
    return l.length > 70 ? `${l.slice(0, 67)}…` : l;
  };

  const defs = [
    {
      type: 'pb_test',
      message0: 'test %1 ( %2 )',
      args0: [
        { type: 'field_input', name: 'TITLE', text: 'new test' },
        { type: 'field_input', name: 'FIXTURES', text: '{ page }' },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.test,
    },
    {
      type: 'pb_describe',
      message0: 'describe %1',
      args0: [{ type: 'field_input', name: 'TITLE', text: 'group' }],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.describe,
    },
    {
      type: 'pb_step',
      message0: '%1 %2',
      args0: [
        { type: 'field_input', name: 'SENTENCE', text: 'click the "Save" Button' },
        { type: 'field_input', name: 'SAVEAS', text: '' },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.step,
      tooltip: 'Reusable step sentence; the second field is "save as" (optional variable name)',
    },
    {
      type: 'pb_group',
      message0: 'step %1 boxed %2',
      args0: [
        { type: 'field_input', name: 'TITLE', text: 'group' },
        { type: 'field_checkbox', name: 'BOX', checked: false },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.group,
    },
    {
      type: 'pb_flow',
      message0: 'flow %1 %2 ( %3 ) boxed %4',
      args0: [
        { type: 'field_input', name: 'NAME', text: 'flow' },
        { type: 'field_input', name: 'TITLE', text: 'Flow' },
        { type: 'field_input', name: 'PARAMS', text: '' },
        { type: 'field_checkbox', name: 'BOX', checked: false },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.flow,
    },
    {
      type: 'pb_loop',
      message0: '%1 ( %2 )',
      args0: [
        {
          type: 'field_dropdown',
          name: 'KEYWORD',
          options: [
            ['for', 'for'],
            ['while', 'while'],
          ],
        },
        { type: 'field_input', name: 'HEAD', text: 'const item of items' },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.loop,
    },
    {
      type: 'pb_if',
      // The one condition block: if asks a condition; try and verify ask whether
      // the steps in "when these work" work. The steps inside run on yes; else runs on no.
      message0: '%1 ( %2 )',
      args0: [
        {
          type: 'field_dropdown',
          name: 'FORM',
          options: [
            ['if', 'if'],
            ['try', 'try'],
            ['verify', 'verify'],
          ],
        },
        { type: 'field_input', name: 'COND', text: 'condition' },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      message2: 'else %1',
      args2: [{ type: 'input_statement', name: 'ELSE' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.if,
      extensions: ['pb_if_starts_true', 'pb_if_form'],
    },
    {
      type: 'pb_log',
      message0: '%1 %2 when done %3 if it fails %4',
      args0: [
        {
          type: 'field_dropdown',
          name: 'TYPE',
          options: [
            ['log', 'log'],
            ['container', 'container'],
            ['ensure', 'ensure'],
            ['verify', 'verify'],
            ['trace', 'trace'],
            ['debug', 'debug'],
            ['info', 'info'],
            ['warning', 'warn'],
            ['error', 'error'],
          ],
        },
        { type: 'field_input', name: 'MESSAGE', text: 'Checking out' },
        { type: 'field_input', name: 'DONE', text: '' },
        { type: 'field_input', name: 'FAILED', text: '' },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.log,
    },
    {
      type: 'pb_table',
      message0: 'save table as %1 %2 %3',
      args0: [
        { type: 'field_input', name: 'NAME', text: 'rows' },
        {
          type: 'field_dropdown',
          name: 'TO',
          options: [
            ['(this step)', ''],
            ['to the parent step', 'parent step'],
            ['to the test', 'test'],
            ['to the run', 'run'],
          ],
        },
        { type: 'field_label_serializable', name: 'PREVIEW', text: '' },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.table,
    },
    {
      type: 'pb_data',
      message0: '%1 %2 %3',
      args0: [
        {
          type: 'field_dropdown',
          name: 'FORMAT',
          options: [
            ['JSON', 'json'],
            ['XML', 'xml'],
            ['YAML', 'yaml'],
          ],
        },
        { type: 'field_input', name: 'NAME', text: 'payload' },
        { type: 'field_label_serializable', name: 'PREVIEW', text: '{ }' },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.data,
      tooltip: 'Data value: right-click → Edit text',
    },
    {
      type: 'pb_code',
      message0: '%1',
      args0: [{ type: 'field_label_serializable', name: 'PREVIEW', text: '// code' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.code,
      tooltip: 'Custom code, kept exactly: right-click → Edit text',
    },
  ];
  // Help on every block (the info the Workbench shows on hover).
  const BLOCK_HELP = {
    pb_test: 'A test: its steps run in a fresh browser; the second field lists what it uses ({ page }).',
    pb_describe: 'A group of tests that share a title.',
    pb_step:
      'A step as text: a sentence PlayBlocks reads, or a project step; the second field saves what it returns.',
    pb_group:
      'A named step (test.step) that holds other steps; it shows as one step in the report. Boxed: errors point here.',
    pb_flow: 'A flow: a named, reusable set of steps with parameters.',
    pb_loop: 'A JavaScript loop (for / while) around the steps inside.',
    pb_if:
      'One condition block: if asks a condition; try and verify ask whether their steps work (a no is quiet for try, a soft failure for verify). The steps inside run on yes; else runs on no.',
    pb_data: 'A value written in the spec (JSON, XML or YAML): right-click to edit it.',
    pb_log:
      'A log block: steps inside it, a message when it starts, one when it finishes and one if it fails; the type picks a level, or "container" (no messages: it holds steps and passes its settings to them). It gives back true or false. Right-click: "if it fails", Settings…',
    pb_table:
      'A table saved by the normal save rules (each row one entry). A blank cell saves nothing; null and empty text are special values. Right-click: Edit table…',
  };
  for (const d of defs) if (!d.tooltip && BLOCK_HELP[d.type]) d.tooltip = BLOCK_HELP[d.type];
  // A new if block starts on "is true" (the false-values rule). An if
  // read from code keeps what the code says: no wrapper is "as written".
  if (!B.Extensions.isRegistered?.('pb_if_starts_true'))
    B.Extensions.register('pb_if_starts_true', function () {
      this.data = JSON.stringify({ trueWhen: 'isTrue' });
      setTimeout(() => {
        if (!this.isDisposed?.() && this.workspace) showTrueWhen(this);
      });
    });
  // Switching the form: try and verify ask with steps (a "when these work" slot, the text naming
  // the question); if asks a condition. Each form keeps its own text when switched back.
  if (!B.Extensions.isRegistered?.('pb_if_form'))
    B.Extensions.register('pb_if_form', function () {
      this.getField('FORM').setValidator((v) => {
        setTimeout(() => {
          if (!this.isDisposed?.() && this.workspace) setForm(this, v);
        });
        return v;
      });
    });
  B.defineBlocksWithJsonArray(defs);

  // ---- the phrase-step block: a built-in sentence, locked into valid words ----
  // Each phrase is a row: who (actor), the action, then slots for elements and values. Every
  // dropdown comes from the grammar's own schema (phrases.schema), so the block can only build
  // sentences the parser reads. The server writes the sentence back (phrases.write), keeping
  // unchanged phrases exactly as they were typed.
  const schema = () => window.pbSchema || { verbs: [], states: [], ops: [], actors: [], categories: [] };
  /** What the words at the start of a text are, from the registry (phrases.schema's about): the longest word that fits. */
  const aboutOf = (text) => {
    const about = schema().about || {};
    const t = String(text ?? '').toLowerCase();
    const key = Object.keys(about)
      .filter((k) => t === k.toLowerCase() || t.startsWith(`${k.toLowerCase()} `))
      .sort((a, b) => b.length - a.length)[0];
    return key ? about[key] : '';
  };
  /** What a runner action is: the explanation of the grammar word its sentence starts with. */
  const actionAbout = (verb) => {
    const v = (schema().verbs || []).find((x) => x.verb === verb);
    for (const w of v?.words ?? []) {
      const a = aboutOf(w);
      if (a) return a;
    }
    return '';
  };
  /** The block's styles, from the one style dictionary agents read too. */
  const stylesNote = (block) => {
    const ids = window.pbStylesOf?.(block) ?? [];
    const dict = window.pbStyleDictionary?.blocks ?? {};
    const lines = ids
      .filter((id) => dict[id])
      .map((id) => `${dict[id].label} (${dict[id].look}): ${dict[id].help}`);
    return lines.length ? `\n\nHow this block looks:\n${lines.join('\n')}` : '';
  };
  const EL = (category = 'Button', text = '') => ({ exact: true, states: [], context: [], text, category });
  const MENU = [
    ['navigate to', 'navigate', () => ({ verb: 'navigate', value: '' })],
    ['log in to the App', 'login', () => ({ verb: 'login', value: '', place: 'app' })],
    ['open a new Browser', 'openbrowser', () => ({ verb: 'open', kind: 'browser', value: '' })],
    ['go back', 'back', () => ({ verb: 'back' })],
    ['go forward', 'forward', () => ({ verb: 'forward' })],
    ['reload the page', 'reload', () => ({ verb: 'reload' })],
    ['click', 'click', () => ({ verb: 'click', target: EL() })],
    ['double click', 'dblclick', () => ({ verb: 'dblclick', target: EL() })],
    ['right click', 'rightclick', () => ({ verb: 'rightclick', target: EL() })],
    ['hover over', 'hover', () => ({ verb: 'hover', target: EL() })],
    ['enter', 'enter', () => ({ verb: 'enter', value: '', target: EL('Textbox') })],
    ['paste', 'paste', () => ({ verb: 'paste', value: '', target: EL('Textbox') })],
    // enter with no target: where the focus is.
    ['enter, where the focus is', 'type', () => ({ verb: 'type', value: '' })],
    // The grammar writes this outcome as `set … to` (the verb key stays overwrite, A36).
    ['set … to', 'overwrite', () => ({ verb: 'overwrite', target: EL('Textbox'), value: '' })],
    ['clear', 'clear', () => ({ verb: 'clear', target: EL('Textbox') })],
    ['select', 'select', () => ({ verb: 'select', value: '', target: EL('Dropdown') })],
    ['press', 'press', () => ({ verb: 'press', value: 'Enter' })],
    // The key block: one slot per system; the built-in shortcuts (Select
    // all, Copy, Paste …) are made from it and can be typed into any press block by name.
    [
      'press, by system',
      'presssys',
      () => ({
        verb: 'press',
        value: 'Meta+A',
        keysBySystem: { mac: 'Meta+A', windows: 'Control+A', linux: 'Control+A' },
      }),
    ],
    ['scroll to', 'scrollto', () => ({ verb: 'scroll', target: EL('Text') })],
    ['drag', 'drag', () => ({ verb: 'drag', target: EL('Text'), to: EL('Region') })],
    ['attach', 'attach', () => ({ verb: 'attach', value: '', target: EL() })],
    ['wait', 'waitms', () => ({ verb: 'wait', ms: 1000 })],
    ['wait for', 'waitfor', () => ({ verb: 'wait', target: EL('Text'), gone: false })],
    ['switch to the new Tab', 'tabnew', () => ({ verb: 'switch', kind: 'tab', tab: 'new' })],
    ['switch to the previous Tab', 'tabprev', () => ({ verb: 'switch', kind: 'tab', tab: 'previous' })],
    ['close the Tab', 'close', () => ({ verb: 'close', kind: 'tab' })],
    // The outcome verbs: each type says how; each ends in its state.
    ['open', 'openel', () => ({ verb: 'open', kind: 'element', target: EL('Dialog') })],
    ['close', 'closeel', () => ({ verb: 'close', kind: 'element', target: EL('Dialog') })],
    ['expand', 'expand', () => ({ verb: 'expand', target: EL() })],
    ['collapse', 'collapse', () => ({ verb: 'collapse', target: EL() })],
    ['minimize', 'minimize', () => ({ verb: 'minimize', target: EL('Window') })],
    ['maximize', 'maximize', () => ({ verb: 'maximize', target: EL('Window') })],
    ['accept the Dialog', 'accept', () => ({ verb: 'dialog', dialog: 'accept' })],
    ['dismiss the Dialog', 'dismiss', () => ({ verb: 'dialog', dialog: 'dismiss' })],
    ['in (context)', 'context', () => ({ verb: 'context', target: EL('Region') })],
    [
      "set the browser's",
      'browserset',
      () => ({ verb: 'browser', browserOp: 'set', prop: 'Screen size', value: '375x812' }),
    ],
    [
      "save the browser's",
      'browsersave',
      () => ({ verb: 'browser', browserOp: 'save', prop: 'token', store: 'cookie', saveAs: 'token' }),
    ],
    ["clear the browser's", 'browserclear', () => ({ verb: 'browser', browserOp: 'clear', store: 'cookie' })],
    ['run', 'run', () => ({ verb: 'run', value: '' })],
    ['call the Service', 'call', () => ({ verb: 'call', value: '', place: 'app' })],
    ['log', 'log', () => ({ verb: 'log', value: '', level: 'info' })],
    ['return', 'return', () => ({ verb: 'return', value: '' })],
    ['ensure', 'ensure', () => ({ verb: 'assert', check: 'ensure', target: EL('Text'), expect: 'visible' })],
    ['verify', 'verify', () => ({ verb: 'assert', check: 'verify', target: EL('Text'), expect: 'visible' })],
    [
      'ensure the value',
      'ensurevalue',
      () => ({ verb: 'assert', check: 'ensure', expect: 'compare', subject: '', op: 'equals', value: '' }),
    ],
    [
      'verify the value',
      'verifyvalue',
      () => ({ verb: 'assert', check: 'verify', expect: 'compare', subject: '', op: 'equals', value: '' }),
    ],
    ['save the element', 'save', () => ({ verb: 'save', target: EL('Text'), saveAs: 'value' })],
    ['save the value', 'savevalue', () => ({ verb: 'save', value: '', saveAs: 'value' })],
    ['save it (the phrase before)', 'saveit', () => ({ verb: 'save', fromIt: true, saveAs: 'value' })],
    [
      'get',
      'get',
      () => ({ verb: 'get', get: { items: [{ match: 'name', pattern: '' }], from: { value: '' } } }),
    ],
    [
      'insert into',
      'insert',
      () => ({ verb: 'save', value: '', saveAs: 'list', saveHow: { mode: 'insert' } }),
    ],
    [
      'set the saved to',
      'overwritevalue',
      () => ({ verb: 'save', value: '', saveAs: 'value', saveHow: { mode: 'overwrite' } }),
    ],
    [
      'set in every match',
      'set',
      () => ({ verb: 'save', value: '', saveAs: 'path', saveHow: { mode: 'set' } }),
    ],
  ];
  const menuKey = (a) => {
    if (a.verb === 'scroll') return a.target ? 'scrollto' : null;
    if (a.verb === 'wait') return a.ms !== undefined ? 'waitms' : a.target ? 'waitfor' : null;
    if (a.verb === 'switch') return a.tab === 'new' ? 'tabnew' : a.tab === 'previous' ? 'tabprev' : null;
    if (a.verb === 'close' && a.kind === 'element') return 'closeel';
    if (a.verb === 'close')
      return a.value === undefined && a.kind !== 'window' && a.kind !== 'browser' ? 'close' : null;
    if (a.verb === 'dialog') return a.value === undefined ? a.dialog : null;
    if (a.verb === 'open')
      return a.kind === 'browser' ? 'openbrowser' : a.kind === 'element' ? 'openel' : null;
    if (a.verb === 'browser') return a.site !== undefined ? null : `browser${a.browserOp}`;
    if (a.verb === 'login') return a.place === 'app' ? 'login' : null;
    if (a.verb === 'call') return a.place === 'app' ? 'call' : null;
    if (a.verb === 'navigate') return a.place ? null : 'navigate';
    if (a.verb === 'assert') return a.expect === 'compare' ? `${a.check}value` : a.check;
    if (a.verb === 'get') return a.get?.from?.target || !a.get?.items?.length ? null : 'get';
    if (a.verb === 'save') {
      if (a.fromIt) return 'saveit';
      const m = a.saveHow?.mode;
      if (m === 'insert') return 'insert';
      if (m === 'overwrite') return 'overwritevalue';
      if (m === 'set') return 'set';
      if (a.expect === 'count') return null;
      return a.target ? 'save' : 'savevalue';
    }
    if (a.verb === 'select') return a.values ? null : 'select';
    if (a.verb === 'press') return a.target || a.times ? null : a.keysBySystem ? 'presssys' : 'press';
    return MENU.some((m) => m[1] === a.verb) ? a.verb : null;
  };
  // Element checks the block can build: label -> fields of the check.
  const PRED = [
    ['is visible', { expect: 'visible' }],
    ['is not visible', { expect: 'visible', not: true }],
    // Tense: at some moment since the last block, or newly so since it began.
    ['was visible', { expect: 'visible', tense: 'past' }],
    ['was not visible', { expect: 'visible', tense: 'past', not: true }],
    ['has appeared', { expect: 'visible', tense: 'new' }],
    ['has not appeared', { expect: 'visible', tense: 'new', not: true }],
    ['is hidden', { expect: 'hidden' }],
    ['is enabled', { expect: 'enabled' }],
    ['is disabled', { expect: 'disabled' }],
    ['is checked', { expect: 'checked' }],
    ['is unchecked', { expect: 'unchecked' }],
    ['is focused', { expect: 'focused' }],
    ['is expanded', { expect: 'expanded' }],
    ['is collapsed', { expect: 'collapsed' }],
    ['is required', { expect: 'required' }],
    ['is selected', { expect: 'selected' }],
    ['is editable', { expect: 'editable' }],
    ['is read-only', { expect: 'readonly' }],
    ['is empty', { expect: 'empty' }],
    ['exists', { expect: 'exists' }],
    ['does not exist', { expect: 'exists', not: true }],
    ['has text', { expect: 'text' }, true],
    ['does not have text', { expect: 'text', not: true }, true],
    ['contains', { expect: 'contains' }, true],
    ['does not contain', { expect: 'contains', not: true }, true],
    ['has value', { expect: 'value' }, true],
    ['starts with', { expect: 'text', op: 'starts' }, true],
    ['ends with', { expect: 'text', op: 'ends' }, true],
    ['matches', { expect: 'text', op: 'matches' }, true],
    // Markers attached to a field; with words, a marker that says them.
    ['has an error', { expect: 'marker', marker: 'error' }],
    ['has an error saying', { expect: 'marker', marker: 'error' }, true],
    ['has no error', { expect: 'marker', marker: 'error', not: true }],
    ['has a warning', { expect: 'marker', marker: 'warning' }],
    ['has a warning saying', { expect: 'marker', marker: 'warning' }, true],
    ['has no warning', { expect: 'marker', marker: 'warning', not: true }],
    ['has info', { expect: 'marker', marker: 'info' }],
    ['has info saying', { expect: 'marker', marker: 'info' }, true],
  ];
  const predKey = (a) =>
    PRED.findIndex(
      ([, f]) =>
        f.expect === a.expect &&
        !!f.not === !!a.not &&
        (f.tense ?? undefined) === (a.tense ?? undefined) &&
        (f.op ?? undefined) === (a.op && a.op !== 'is' ? a.op : undefined) &&
        (f.marker ?? undefined) === (a.marker ?? undefined) &&
        (f.expect !== 'marker' || f.not || !!PRED.find((x) => x[1] === f)?.[2] === (a.value !== undefined)),
    );
  // Value checks: ensure "{{total}}" equals "12.50".
  const VOPS = [
    ['equals', 'equals'],
    ['does not equal', 'equals!'],
    ['contains', 'contains'],
    ['does not contain', 'contains!'],
    ['starts with', 'starts'],
    ['ends with', 'ends'],
    ['matches', 'matches'],
    ['is greater than', 'gt'],
    ['is at least', 'gte'],
    ['is less than', 'lt'],
    ['is at most', 'lte'],
  ];
  // How a check compares. The label is an adverb the writer emits (phrases.schema `compare`).
  // The stored value is the runner's. A word the writer cannot emit is not offered.
  // The fallback pairs match compareWords() for a page whose schema has not arrived.
  // A row lists every adverb that binds to its stored value (`literally / precisely`, A43); it is
  // kept when any of them is still an adverb in the project's grammar.
  const compareOptions = () => {
    const words = new Set(schema().grammar?.adverb || []);
    const pairs = schema().compare || [
      ['(no adverb) / numerically', 'normal'],
      ['loosely', 'ignore-case'],
      ['literally / precisely', 'exact'],
    ];
    return pairs.filter(
      (pair) => words.size === 0 || pair[0].split(' / ').some((w) => w === '(no adverb)' || words.has(w)),
    );
  };
  // How a save goes in, and the rules on the key name (one "rules" option on the key-name pill).
  const HOW = [
    ['(history)', 'normal'],
    ['as one entry', 'oneEntry'],
    ['as a single value', 'single'],
    ['as a constant', 'constant'],
    ['as a secret', 'secret'],
  ];
  const KEEP = [
    ['keeping all', ''],
    ['keeping non-null only', 'non-null'],
    ['keeping non-blank only', 'non-blank'],
    ['keeping numbers only', 'numbers'],
    ['keeping text only', 'text'],
    ['requiring non-null', 'req:non-null'],
    ['requiring non-blank', 'req:non-blank'],
    ['requiring numbers', 'req:numbers'],
    ['requiring text', 'req:text'],
  ];
  const SAVE_TO = [
    ['(this step)', ''],
    ['to the parent step', 'parent'],
    ['to the test', 'test'],
    ['to the run', 'run'],
  ];
  const LEVELS = ['trace', 'debug', 'info', 'warn', 'error'];
  const svg = (body) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`)}`;
  const PLUS_SVG = svg(
    '<circle cx="8" cy="8" r="7" fill="#fff" opacity=".85"/><path d="M8 4v8M4 8h8" stroke="#2e7d32" stroke-width="2"/>',
  );
  const JOINS = [
    [', then', ', then '],
    ['then', ' then '],
    ['and', ' and '],
    [',', ', '],
    ['_', ' _ '],
    // The chained joiner (no pause, focus kept) and the arrow (one unbroken gesture, nothing between).
    ['; (chained)', '; '],
    ['→ (one gesture)', ' -> '],
  ];
  // The mouse path: the element type's default, or the path adverb the step says. The labels are
  // the grammar's words (phrases.schema `paths`, A43); the fallback is for a page with no schema yet.
  const PATHS_FALLBACK = [
    ['(default path)', 'default'],
    ['straight', 'straight'],
    ['horizontally', 'horizontal'],
    ['vertically', 'vertical'],
  ];
  const pathOptions = () => schema().paths || PATHS_FALLBACK;
  const ORDS = [
    ['', 'none'],
    ['1st', '1'],
    ['2nd', '2'],
    ['3rd', '3'],
    ['4th', '4'],
    ['5th', '5'],
    ['last', '-1'],
  ];
  const ordOpt = (n) => (n === undefined ? 'none' : String(n));
  // Quantities at the front of the element pill: every,
  // any, no, a plain plural (two or more), exactly N. A plural shows its plural word in its own colour.
  const QTYS = [
    ['every', 'every'],
    ['any', 'any'],
    ['no', 'no'],
    ['more than one', 'plural'],
    ['exactly 1', 'x1'],
    ['exactly 2', 'x2'],
    ['exactly 3', 'x3'],
  ];
  const qtyOf = (d) =>
    !d || 'it' in d
      ? 'none'
      : d.every
        ? 'every'
        : d.quantity === 'any' || d.quantity === 'no'
          ? d.quantity
          : typeof d.quantity === 'number'
            ? `x${d.quantity}`
            : d.plural
              ? 'plural'
              : ordOpt(d.ordinal);
  const pluralQty = (q) => q === 'plural' || q === 'no' || (/^x\d+$/.test(q) && q !== 'x1');
  // A type written in the plural ("Buttons") is the singular type with a plural quantity.
  const singularOf = (c) => {
    if (!c) return c;
    const hit = Object.entries(schema().plurals || {}).find(([k, v]) => v === c.toLowerCase() && k !== v);
    return hit ? hit[0].replace(/\b\w/g, (x) => x.toUpperCase()) : c;
  };
  const CUSTOM = '__custom';
  /** The types that build on a type (types.family, fetched by the app), capitalised for the dropdown. */
  const variantsOf = (c) => {
    if (!c) return [];
    const fam = window.pbTypeFamily?.[String(c).toLowerCase()];
    return (fam?.variants ?? []).map((v) => v.replace(/\b\w/g, (x) => x.toUpperCase()));
  };
  const pluralWord = (c) => {
    const pl = (schema().plurals || {})[c.toLowerCase()];
    return pl ? pl.replace(/\b\w/g, (x) => x.toUpperCase()) : `${c}s`;
  };

  /** What a phrase names under the hood (matches underTheHood in grammar.ts), or undefined. */
  const hoodOf = (a) => {
    if (a.expect === 'attribute') return `the ${a.attr} attribute`;
    if (a.verb === 'context' && a.hood) return 'what a person cannot see (an exception to human mode)';
    for (const t of [a.target, a.to]) {
      if (!t || 'it' in t) continue;
      for (const d of t.list?.items ?? [t]) {
        if (d?.selector) return `the named selector @${d.selector}`;
        if (d?.where) return `the page query "${d.where}"`;
      }
    }
    return undefined;
  };
  /** The tooltip of a pill that checks something under the hood. */
  const hoodTipOf = (hood) =>
    `Under the hood: this checks ${hood}, something not visible in the app's interface. Allowed in human mode and noted in the run log.`;
  /** True when the block can show this action as fields (otherwise the phrase stays as text). */
  const editable = (a) => {
    if (a.verb === 'custom') return false;
    if (a.target?.list || a.to?.list) return false;
    if (a.verb === 'assert' && a.expect === 'compare') return !!VOPS.find((v) => v[1] === vopKey(a));
    if (a.verb === 'assert' && (predKey(a) < 0 || !a.target)) return false;
    return menuKey(a) !== null;
  };
  const vopKey = (a) => `${a.op === 'is' ? 'equals' : a.op}${a.not ? '!' : ''}`;

  /** The template text a slot's block holds: a pill, or a position / reach-into block around one. */
  function pillTextOf(b) {
    if (!b) return '';
    if (b.type === 'pb_pill') return b.text_;
    if (b.type === 'pb_pos' || b.type === 'pb_reach') {
      const inner = pillTextOf(b.getInputTargetBlock('PILL'));
      const parts = window.pbPills.parse(inner);
      const ref =
        parts.kind === 'ref'
          ? parts
          : parts.kind === 'plain' || parts.kind === 'live'
            ? { kind: 'ref', layers: null, base: parts.value, wraps: [] }
            : null;
      if (!ref) return inner;
      const w =
        b.type === 'pb_pos'
          ? { pos: b.getFieldValue('POS') || '1' }
          : { reach: b.getFieldValue('PATH') || 'name' };
      // (pill ).path after a position block joins the same wrap: (q)[0].path
      const last = ref.wraps.at(-1);
      if (w.reach && last?.pos && !last.reach) last.reach = w.reach;
      else ref.wraps.push(w);
      return window.pbPills.write(ref);
    }
    return b.text_ ?? '';
  }

  // ---- get: what to collect, written as the sentence says it ----
  const QV = '"((?:[^"\\\\]|\\\\.)*)"';
  const unq = (x) => x.replace(/\\(.)/g, '$1');
  const qq = (x) => `"${String(x).replace(/["\\]/g, '\\$&')}"`;
  function getItemsText(items) {
    return items
      .map((x) =>
        'match' in x
          ? x.pattern === undefined
            ? `the ${qq(x.match)} pattern`
            : `${qq(x.match)} matching ${qq(x.pattern)}`
          : 'property' in x
            ? `the ${qq(x.property)} property`
            : `the query ${qq(x.query)}`,
      )
      .join(', ');
  }
  /** The items typed in a get row, or undefined when one can't be read (the old ones stay). */
  function parseGetItems(text) {
    const parts = window.pbPills.splitArgs(text);
    const out = [];
    for (const p of parts) {
      let m;
      if ((m = new RegExp(`^${QV}\\s+matching\\s+${QV}$`, 'i').exec(p)))
        out.push({ match: unq(m[1]), pattern: unq(m[2]) });
      else if ((m = new RegExp(`^the\\s+${QV}\\s+pattern$`, 'i').exec(p))) out.push({ match: unq(m[1]) });
      else if ((m = new RegExp(`^the\\s+${QV}\\s+propert(?:y|ies)$`, 'i').exec(p)))
        out.push({ property: unq(m[1]) });
      else if ((m = new RegExp(`^the\\s+query\\s+${QV}$`, 'i').exec(p))) out.push({ query: unq(m[1]) });
      else return undefined;
    }
    return out.length ? out : undefined;
  }

  // ---- "if it fails" (hidden while it is "stop the test") and "true when" on the if block ----
  const FAILS = {
    soft: '⚠ if it fails: keep going, marked failed',
    ignore: '↷ if it fails: ignore it (true or false)',
  };
  /** Show or hide the small label that says a block does not stop the test when it fails. */
  function showFails(b) {
    const v = getData(b).ifItFails;
    let inp = b.getInput('FAILS');
    if (!v || !FAILS[v]) {
      if (inp) b.removeInput('FAILS');
      return;
    }
    if (!inp) inp = b.appendDummyInput('FAILS');
    if (!b.getField('FAILSLABEL')) inp.appendField(new B.FieldLabelSerializable(''), 'FAILSLABEL');
    b.setFieldValue(FAILS[v], 'FAILSLABEL');
  }
  function setFails(b, v) {
    const d = getData(b);
    if (v && v !== 'stop') d.ifItFails = v;
    else delete d.ifItFails;
    setData(b, d);
    showFails(b);
    b.render?.();
  }
  const TRUE_WHEN = {
    isTrue: 'true when: is true',
    hasValue: 'true when: has a value',
    hasNoValue: 'true when: has no value',
    works: 'true when: it works',
  };
  /** isTrue(x) / hasValue(x) / hasNoValue(x) / await works(() => x) -> [setting, x]. */
  function readCond(cond) {
    const c = cond.trim();
    let m = /^(isTrue|hasValue|hasNoValue)\(([\s\S]*)\)$/.exec(c);
    if (m && balanced(m[2])) return [m[1], m[2].trim()];
    m = /^await\s+works\(\s*(?:async\s*)?\(\s*\)\s*=>\s*([\s\S]*)\)$/.exec(c);
    if (m && balanced(m[1])) return ['works', m[1].trim()];
    return ['', cond];
  }
  function writeCond(how, inner) {
    if (how === 'works') return `await works(() => ${inner})`;
    return how ? `${how}(${inner})` : inner;
  }
  function balanced(t) {
    let depth = 0;
    let q = '';
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) {
        if (ch === '\\') i++;
        else if (ch === q) q = '';
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') q = ch;
      else if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch) && --depth < 0) return false;
    }
    return depth === 0 && !q;
  }
  function showTrueWhen(b) {
    const v = getData(b).trueWhen;
    let inp = b.getInput('WHEN');
    if (!v) {
      if (inp) b.removeInput('WHEN');
      return;
    }
    if (!inp) {
      inp = b.appendDummyInput('WHEN');
      b.moveInputBefore('WHEN', 'BODY');
    }
    if (!b.getField('WHENLABEL')) inp.appendField(new B.FieldLabelSerializable(''), 'WHENLABEL');
    b.setFieldValue(TRUE_WHEN[v], 'WHENLABEL');
  }
  function setForm(b, form) {
    const d = getData(b);
    const was = d.form ?? 'if';
    if (was === form && (form === 'if') === !b.getInput('QUESTION')) return;
    // Each form keeps its own text: a condition for if, a title for try and verify.
    d[was === 'if' ? 'condText' : 'titleText'] = b.getFieldValue('COND');
    const next = form === 'if' ? d.condText : d.titleText;
    if (form === 'if') {
      delete d.form;
      if (b.getInput('QUESTION')) b.removeInput('QUESTION');
      d.trueWhen = d.trueWhenWas ?? 'isTrue';
    } else {
      d.form = form;
      if (!b.getInput('QUESTION')) {
        b.appendStatementInput('QUESTION').appendField('when these work');
        b.moveInputBefore('QUESTION', 'BODY');
      }
      if (d.trueWhen) d.trueWhenWas = d.trueWhen;
      delete d.trueWhen;
    }
    setData(b, d);
    b.setFieldValue(next ?? (form === 'if' ? 'condition' : 'the steps work'), 'COND');
    showTrueWhen(b);
    b.render?.();
  }
  function setTrueWhen(b, v) {
    const d = getData(b);
    if (v) d.trueWhen = v;
    else delete d.trueWhen;
    setData(b, d);
    showTrueWhen(b);
    b.render?.();
  }

  // ---- tables: rows of cells; a blank cell is nothing, null and empty text are special values ----
  function tablePreview(rows, header) {
    const r = rows ?? [];
    const cols = Math.max(0, ...r.map((x) => x.length));
    const names = header === 'side' ? r.map((x) => x[0]) : (r[0] ?? []);
    const shown = names.map((x) => (x === undefined ? '?' : String(x))).join(' | ');
    const count = header === 'side' ? Math.max(0, cols - 1) : Math.max(0, r.length - 1);
    return `[ ${shown} ] ${count} row${count === 1 ? '' : 's'}${header === 'side' ? ' (names down the side)' : ''}`;
  }

  B.Blocks.pb_phrase = {
    init() {
      this.actions_ = [{ verb: 'click', target: EL('Button', 'Save') }];
      this.joins_ = [];
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(COLORS.step);
      this.setTooltip('A reusable step: each row is one phrase, built from valid words only');
      this.updateShape_();
    },
    saveExtraState() {
      return { actions: this.actions_, joins: this.joins_ };
    },
    loadExtraState(st) {
      this.actions_ = st.actions;
      this.joins_ = st.joins ?? [];
      this.updateShape_();
    },
    /** Read every row's fields back into actions (unchanged rows keep their original action). */
    readActions_() {
      return this.actions_.map((a, i) => this.readRow_(a, i));
    },
    /** The joiner before each phrase after the first, as chosen in the row's dropdown. */
    readJoins_() {
      return this.actions_.slice(1).map((_, k) => {
        const f = this.getField(`R${k + 1}_JOIN`);
        return f ? f.getValue() : this.joins_[k];
      });
    },
    readRow_(a, i) {
      const p = `R${i}`;
      if (!this.getInput(`${p}_ROW`)) return a;
      const f = (n) => {
        const inp = this.getInput(`${p}_${n}`);
        if (inp?.connection) return pillTextOf(inp.connection.targetBlock());
        return this.getField(`${p}_${n}`) ? this.getFieldValue(`${p}_${n}`) : undefined;
      };
      const initial = this.initial_?.[i];
      const now = JSON.stringify(this.fieldValues_(i));
      if (initial === now) return a;
      // Steps in the locked grammar: their own rows (lexrows.js, the lexicon module itself).
      if (window.pbLexRows?.handles(a)) return window.pbLexRows.read(this, a, i);
      if (!editable(a)) return a;
      const out = { ...a };
      const who = f('WHO');
      if (who === '(current)') delete out.actor;
      else out.actor = who;
      const el = (prefix, base) => {
        const cat = this.getFieldValue(`${p}_${prefix}CAT`);
        if (cat === 'it') return { it: true };
        const d = base && !('it' in base) ? { ...base } : EL();
        const ord = this.getFieldValue(`${p}_${prefix}ORD`);
        delete d.every;
        delete d.quantity;
        delete d.plural;
        delete d.ordinal;
        if (ord === 'every') d.every = true;
        else if (ord === 'any' || ord === 'no') d.quantity = ord;
        else if (ord === 'plural') d.plural = true;
        else if (/^x\d+$/.test(ord)) d.quantity = Number(ord.slice(1));
        else if (ord !== 'none') d.ordinal = Number(ord);
        const t = f(`${prefix}TXT`);
        if (t === '' || t === undefined) delete d.text;
        else d.text = t;
        if (cat === '(any)') delete d.category;
        else d.category = cat;
        return d;
      };
      if (this.getField(`${p}_CAT`)) out.target = el('', a.target);
      if (this.getField(`${p}_2CAT`)) out.to = el('2', a.to);
      if (f('VAL') !== undefined) out.value = f('VAL');
      if (f('KMAC') !== undefined) {
        const k = {};
        for (const [field, sys] of [
          ['KMAC', 'mac'],
          ['KWIN', 'windows'],
          ['KLIN', 'linux'],
        ])
          if (f(field)) k[sys] = f(field);
        out.keysBySystem = k;
        out.value = Object.values(k)[0] ?? '';
      }
      if (f('PROP') !== undefined) out.prop = f('PROP');
      if (f('PK0') !== undefined) {
        const props = [];
        for (let n = 0; f(`PK${n}`) !== undefined; n++) props.push([f(`PK${n}`), f(`PV${n}`) ?? '']);
        out.props = props;
      }
      if (f('SUBJ') !== undefined) out.subject = f('SUBJ');
      if (f('SEC') !== undefined) out.ms = Math.round(Number(f('SEC')) * 1000);
      if (f('AS') !== undefined) out.saveAs = f('AS');
      if (f('LEVEL') !== undefined) out.level = f('LEVEL');
      if (this.getInput(`${p}_INPUT`)) {
        const v = f('INPUT');
        if (v) out.input = v;
        else delete out.input;
      }
      if (f('GONE') !== undefined) out.gone = f('GONE') === 'TRUE';
      if (f('PATH') !== undefined) {
        if (f('PATH') !== 'default') out.path = f('PATH');
        else delete out.path;
      }
      if (f('PRED') !== undefined) {
        const [, fields, withValue] = PRED[Number(f('PRED'))];
        delete out.not;
        delete out.tense;
        delete out.op;
        delete out.marker;
        Object.assign(out, fields);
        if (!withValue) delete out.value;
        else if (out.value === undefined) out.value = '';
      }
      if (f('VOP') !== undefined) {
        const v = f('VOP');
        out.op = v.replace('!', '');
        if (v.endsWith('!')) out.not = true;
        else delete out.not;
      }
      if (f('CMP') !== undefined) {
        if (f('CMP') === 'normal') delete out.compare;
        else out.compare = f('CMP');
      }
      if (f('MARGIN') !== undefined) {
        const m = String(f('MARGIN')).trim();
        if (m && Number(m)) out.margin = Number(m);
        else delete out.margin;
      }
      if (f('HOW') !== undefined || f('KEEP') !== undefined) {
        const how = { ...(a.saveHow ?? {}) };
        delete how.oneEntry;
        delete how.single;
        delete how.constant;
        delete how.secret;
        if (f('HOW') && f('HOW') !== 'normal') how[f('HOW')] = true;
        const keep = f('KEEP');
        if (keep === '') {
          delete how.rules;
          delete how.ignore;
        } else if (keep && keep !== '(as typed)') {
          delete how.rules;
          delete how.ignore;
          if (keep.startsWith('req:')) how.rules = [keep.slice(4)];
          else how.ignore = [keep];
        }
        if (Object.keys(how).length) out.saveHow = how;
        else delete out.saveHow;
      }
      if (f('TO') !== undefined) {
        if (f('TO')) out.saveTo = f('TO');
        else delete out.saveTo;
      }
      if (a.verb === 'get') {
        const items = parseGetItems(f('WHAT') ?? '');
        const from = f('FROM') ?? '';
        out.get = { items: items ?? a.get.items, ...(from ? { from: { value: from } } : {}) };
        if (!out.saveAs) delete out.saveAs;
      }
      return out;
    },
    fieldValues_(i) {
      const out = {};
      const row = this.inputList.filter((inp) => inp.name.startsWith(`R${i}_`));
      for (const inp of row) {
        for (const fld of inp.fieldRow) if (fld.name) out[fld.name] = fld.getValue();
        const child = inp.connection?.targetBlock();
        if (child) out[inp.name] = pillTextOf(child);
      }
      return out;
    },
    setVerb_(i, key) {
      this.actions_ = this.readActions_();
      this.joins_ = this.readJoins_();
      const m = MENU.find((x) => x[1] === key);
      const fresh = m[2]();
      const old = this.actions_[i];
      if (old.actor) fresh.actor = old.actor;
      // Keep the element when both forms have one.
      if (old.target && fresh.target && !(old.verb === 'assert' && fresh.verb !== 'assert'))
        fresh.target = old.target;
      if (old.value !== undefined && fresh.value !== undefined) fresh.value = old.value;
      this.actions_[i] = fresh;
      this.updateShape_(i);
    },
    /** Add a phrase after row `after` (default: at the end). */
    addPhrase_(after, action) {
      this.actions_ = this.readActions_();
      this.joins_ = this.readJoins_();
      const at = after === undefined ? this.actions_.length : after + 1;
      this.actions_.splice(at, 0, action ?? { verb: 'click', target: EL() });
      this.joins_.splice(Math.max(0, at - 1), 0, ', then ');
      this.updateShape_(at);
    },
    removePhrase_(i) {
      if (this.actions_.length < 2) return;
      this.actions_ = this.readActions_();
      this.joins_ = this.readJoins_();
      const at = i === undefined ? this.actions_.length - 1 : i;
      this.actions_.splice(at, 1);
      this.joins_.splice(Math.max(0, at - 1), 1);
      this.edited_ = true;
      this.updateShape_();
    },
    /**
     * A validator must not reshape its block, so a reshape runs just after it (code review C14):
     * only if the block and its row still exist, in the same event group as the field change (one
     * undo puts back the old value and the old shape together), recorded as one mutation.
     */
    later_(i, reshape) {
      const E = B.Events;
      const own = !E.getGroup();
      if (own) E.setGroup(true);
      const group = E.getGroup();
      // The state before the field changed: a validator runs before the new value is stored, so
      // this is the old verb and the old shape. Taken later it would already hold the new value,
      // and one undo would put back the new verb's shape (Grok r2, pills.e2e.ts:271).
      const before = JSON.stringify(this.saveExtraState());
      setTimeout(() => {
        try {
          if (this.isDisposed() || !this.workspace || !this.readActions_()[i]) return;
          E.setGroup(group);
          reshape();
          const after = JSON.stringify(this.saveExtraState());
          if (before !== after && E.isEnabled())
            E.fire(new (E.get(E.BLOCK_CHANGE))(this, 'mutation', null, before, after));
        } finally {
          if (own || E.getGroup() === group) E.setGroup(false);
        }
      });
    },
    /** Rebuild every row from this.actions_; rows whose fields are untouched read back as-is. */
    updateShape_(changed) {
      this.building_ = true;
      // The row's own pill blocks come and go with the shape: the mutation event records the
      // change, so their create and delete events are not recorded on their own.
      const E = B.Events;
      const was = E.isEnabled();
      if (was) E.disable();
      try {
        this.buildRows_(changed);
      } finally {
        if (was) E.enable();
        this.building_ = false;
      }
    },
    buildRows_(changed) {
      // The slot blocks (pills) go with their rows; their values are in this.actions_ already.
      for (const inp of [...this.inputList]) {
        // Steps nested under this one stay where they are.
        if (inp.name === 'THEN') continue;
        inp.connection?.targetBlock()?.dispose(false);
        this.removeInput(inp.name);
      }
      // "User Alice" in the sentence; the dropdown shows the names ("User" alone is the test's own).
      const actors = ['(current)', 'I', 'User', ...(schema().actors || []).map((x) => x.name)];
      this.initial_ = [];
      // Rows naming something under the hood: a phrase kept as text marks the whole step instead.
      const hoodRows = [];
      let hoodText = '';
      this.actions_.forEach((a, i) => {
        const p = `R${i}`;
        let row = this.appendDummyInput(`${p}_ROW`);
        let k = 0;
        // Named under the hood: no text label; the phrase's
        // pills get a light bluish outline and a tooltip saying what it checks.
        const hood = hoodOf(a);
        const hoodTip = hood ? hoodTipOf(hood) : '';
        if (hood) hoodRows.push(hoodTip);
        let pilled = false;
        // A value slot holds a pill (data-model decision 15): grey plain text, a live variable,
        // a typed value, a reference, a function... Never one string pill for the whole sentence.
        const pill = (name, v, check = 'Pill', hint) => {
          const inp = this.appendValueInput(`${p}_${name}`).setCheck(check);
          if (this.workspace) {
            const pb = this.workspace.newBlock('pb_pill');
            if (hint) pb.hint_ = hint;
            // A slot or declared slot of the sentence: a placeholder pill of its category.
            const slot = (this.slots_ ?? []).find((sl) => sl.text === v);
            if (slot) pb.slot_ = slot;
            if (hood) {
              pb.hood_ = hoodTip;
              pb.setTooltip(hoodTip);
              pilled = true;
            }
            pb.setPill_(v ?? '');
            if (this.rendered) {
              pb.initSvg();
              pb.render();
            }
            inp.connection.connect(pb.outputConnection);
          }
          row = this.appendDummyInput(`${p}_D${k++}`);
        };
        const el = (prefix, d) => {
          const cats = [
            ...new Set([
              '(any)',
              'it',
              ...(schema().categories || []).map((c) => c.replace(/\b\w/g, (x) => x.toUpperCase())),
              ...(d?.category ? [singularOf(d.category)] : []),
            ]),
          ];
          const isIt = d && 'it' in d;
          const q0 = qtyOf(d);
          const qopts = [...ORDS.map(([l, v]) => [l || 'the', v]), ...QTYS];
          if (!qopts.some((o) => o[1] === q0)) qopts.push([`exactly ${q0.slice(1)}`, q0]);
          const block = this;
          const catName = `${p}_${prefix}CAT`;
          // The type's word follows the quantity: the declared plural, in its own colour.
          const markPlural = (q) => {
            const f = block.getField(catName);
            if (!f) return;
            f.doValueUpdate_?.(f.getValue());
            f.forceRerender?.();
            f.getSvgRoot?.()?.classList.toggle('pb-plural', pluralQty(q));
          };
          row.appendField(
            new B.FieldDropdown(qopts, (v) => {
              setTimeout(() => markPlural(v));
              return v;
            }),
            `${p}_${prefix}ORD`,
          );
          this.setFieldValue(q0, `${p}_${prefix}ORD`);
          pill(`${prefix}TXT`, isIt ? '' : (d?.text ?? ''));
          // `Custom *`: the fallback for a type PlayBlocks does not define, drawn
          // in amber; choosing it asks for the type's name. Beside a chosen type, a second dropdown
          // lists the types that build on it.
          const known = new Set(
            (schema().categories || []).map((c) => c.replace(/\b\w/g, (x) => x.toUpperCase())),
          );
          const markCustom = () => {
            const f = block.getField(catName);
            const v = f?.getValue();
            const custom = known.size > 0 && !!v && v !== '(any)' && v !== 'it' && !known.has(v);
            f?.getSvgRoot?.()?.classList.toggle('pb-custom-type', custom);
            f?.setTooltip?.(
              custom
                ? `${v}: not a type PlayBlocks defines. Read through the Custom * fallback (amber) until a definition exists.`
                : '',
            );
            const vf = block.getField(`${p}_${prefix}VAR`);
            if (vf) vf.setVisible(variantsOf(v).length > 0);
            if (block.rendered) block.render();
          };
          row.appendField(
            new B.FieldDropdown(
              () => {
                const pl = pluralQty(block.getFieldValue(`${p}_${prefix}ORD`) ?? 'none');
                return [
                  ...cats.map((c) => [pl && c !== '(any)' && c !== 'it' ? pluralWord(c) : c, c]),
                  ['Custom *…', CUSTOM],
                ];
              },
              (v) => {
                if (v !== CUSTOM) {
                  setTimeout(markCustom);
                  return v;
                }
                const name = window.prompt?.('A custom type (Custom *): its name, capitalised', '')?.trim();
                if (!name) return null;
                const typed = name.replace(/^\w/, (x) => x.toUpperCase());
                if (!cats.includes(typed)) cats.push(typed);
                setTimeout(() => {
                  // The options are cached: read them again so the new name is one of them.
                  block.getField(catName)?.getOptions(false);
                  block.setFieldValue(typed, catName);
                  markCustom();
                });
                return null;
              },
            ),
            catName,
          );
          this.setFieldValue(isIt ? 'it' : (singularOf(d?.category) ?? '(any)'), catName);
          row.appendField(
            new B.FieldDropdown(
              () => [['⋯', ''], ...variantsOf(block.getFieldValue(catName)).map((v) => [`variant: ${v}`, v])],
              (v) => {
                if (!v || block.building_) return v;
                setTimeout(() => {
                  if (!cats.includes(v)) cats.push(v);
                  block.getField(catName)?.getOptions(false);
                  block.setFieldValue(v, catName);
                  block.setFieldValue('', `${p}_${prefix}VAR`);
                  markCustom();
                });
                return v;
              },
            ),
            `${p}_${prefix}VAR`,
          );
          this.getField(`${p}_${prefix}VAR`).setTooltip?.('The types that build on this one (its variants)');
          setTimeout(() => {
            markPlural(q0);
            markCustom();
          });
        };
        const drop = (name, opts, value) => {
          const all = opts.some((o) => o[1] === value) ? opts : [...opts, [String(value), String(value)]];
          row.appendField(new B.FieldDropdown(all), `${p}_${name}`);
          this.setFieldValue(value, `${p}_${name}`);
        };
        if (i) {
          const j = this.joins_[i - 1] ?? (this.actions_[i - 1].verb === 'context' ? ', ' : ', then ');
          drop('JOIN', JOINS, j);
        }
        // No + mark on the row: the block's one Add… menu adds a phrase
        // after any row, and the pieces each row takes.
        const plus = () => {};
        if (window.pbLexRows?.handles(a)) {
          window.pbLexRows.build(this, row, a, i);
          plus();
          this.appendEndRowInput(`${p}_END`);
          this.initial_[i] = i === changed ? '' : JSON.stringify(this.fieldValues_(i));
          return;
        }
        if (!editable(a) && a.verb === 'group' && this.shown_?.lines?.length) {
          // The writer's lines for the group. Labels are not fields the row reads back, so an
          // untouched save keeps the typed sentence.
          this.shown_.lines.forEach((line, n) => {
            if (n) {
              const join = String(this.shown_.joins?.[n - 1] ?? ' ').trim();
              if (join) row.appendField(new B.FieldLabelSerializable(join));
            }
            row.appendField(new B.FieldLabelSerializable(line));
          });
          plus();
          this.appendEndRowInput(`${p}_END`);
          this.initial_[i] = JSON.stringify(this.fieldValues_(i));
          return;
        }
        if (!editable(a)) {
          const kept = new B.FieldLabelSerializable(
            a.verb === 'custom' ? '(project step)' : '(phrase kept as typed)',
          );
          row.appendField(kept, `${p}_TXTONLY`);
          if (hood) {
            hoodText = hoodTip;
            kept.setTooltip?.(hoodTip);
          }
          plus();
          this.appendEndRowInput(`${p}_END`);
          this.initial_[i] = JSON.stringify(this.fieldValues_(i));
          return;
        }
        const who = new B.FieldDropdown(actors.map((x) => [x, x]));
        row.appendField(who, `${p}_WHO`);
        if (a.actor && !actors.includes(a.actor)) actors.push(a.actor);
        this.setFieldValue(a.actor ?? '(current)', `${p}_WHO`);
        const verb = new B.FieldDropdown(
          MENU.map(([label, key]) => [label, key]),
          (v) => {
            if (this.building_) return v;
            if (v !== menuKey(this.readRow_(this.actions_[i], i))) this.later_(i, () => this.setVerb_(i, v));
            return v;
          },
        );
        // `do not …` stays written on the row (it does nothing, the label says so).
        row.appendField(verb, `${p}_VERB`);
        this.setFieldValue(menuKey(a), `${p}_VERB`);
        // The action's help shows in Block info (Dan, voice, 2026-12-14 3:48 PM: the info icon is retired).
        verb.setTooltip?.(actionAbout(a.verb));
        const text = (name, v) => pill(name, v);
        const saveRow = () => {
          drop(
            'HOW',
            HOW,
            a.saveHow?.constant
              ? 'constant'
              : a.saveHow?.secret
                ? 'secret'
                : a.saveHow?.single
                  ? 'single'
                  : a.saveHow?.oneEntry
                    ? 'oneEntry'
                    : 'normal',
          );
          const req = a.saveHow?.rules ?? [];
          const ign = a.saveHow?.ignore ?? [];
          drop(
            'KEEP',
            KEEP,
            req.length + ign.length > 1 || a.saveHow?.keep !== undefined
              ? '(as typed)'
              : req[0]
                ? `req:${req[0]}`
                : (ign[0] ?? ''),
          );
        };
        switch (a.verb) {
          case 'press':
            if (a.keysBySystem) {
              // One slot per system; an empty slot presses nothing on that system.
              const k = a.keysBySystem;
              row.appendField('Mac');
              text('KMAC', k.mac ?? k.otherwise ?? '');
              row.appendField('Windows');
              text('KWIN', k.windows ?? k.otherwise ?? '');
              row.appendField('Linux');
              text('KLIN', k.linux ?? k.otherwise ?? '');
              break;
            }
            text('VAL', a.value);
            break;
          case 'navigate':
          case 'type':
          case 'return':
            text('VAL', a.value);
            break;
          case 'login':
            text('VAL', a.value);
            row.appendField('App');
            break;
          case 'call':
            text('VAL', a.value);
            row.appendField('Service');
            break;
          case 'open':
            if (a.kind === 'element') {
              if (a.target) el('', a.target);
              break;
            }
            row.appendField('as');
            text('VAL', a.value ?? '');
            // Properties given when the browser opens are fixed afterwards (the fixed style).
            (a.props ?? []).forEach(([k, v], n) => {
              row.appendField(n ? 'and' : 'with');
              pill(`PK${n}`, k, 'Pill', 'fixed');
              pill(`PV${n}`, v, 'Pill', 'fixed');
            });
            break;
          case 'browser': {
            const STORE = { cookie: 'cookie', local: 'local storage', session: 'session storage' };
            if (a.browserOp === 'clear') {
              row.appendField(a.store === 'cookie' ? 'cookies' : STORE[a.store]);
              break;
            }
            const prop = (schema().browserProps ?? []).find((x) =>
              x.names.some((n) => n.toLowerCase() === String(a.prop ?? '').toLowerCase()),
            );
            pill('PROP', a.prop ?? '', 'Pill', !a.store && prop?.openOnly ? 'fixed' : undefined);
            if (a.store) row.appendField(STORE[a.store]);
            if (a.browserOp === 'save') {
              row.appendField('as');
              text('AS', a.saveAs);
            } else {
              row.appendField('to');
              text('VAL', a.value);
            }
            if (!a.store && prop?.openOnly) {
              this.fixedWarning_ = `"${prop.name}" is fixed when a browser opens: give it on the step that opens the browser (open a new Browser with "${prop.name}" "...").`;
              this.setWarningText?.(this.fixedWarning_, 'fixed');
            }
            break;
          }
          case 'log':
            text('VAL', a.value);
            row.appendField('as');
            drop(
              'LEVEL',
              LEVELS.map((l) => [l, l]),
              a.level ?? 'info',
            );
            break;
          case 'enter':
          case 'paste':
          case 'select':
          case 'attach':
            text('VAL', a.value);
            row.appendField(
              a.verb === 'enter' || a.verb === 'paste' ? 'into' : a.verb === 'select' ? 'from' : 'to',
            );
            el('', a.target);
            break;
          case 'overwrite':
            el('', a.target);
            row.appendField('with');
            text('VAL', a.value);
            break;
          case 'drag':
            el('', a.target);
            row.appendField('to');
            el('2', a.to);
            drop('PATH', pathOptions(), a.path ?? 'default');
            break;
          case 'wait':
            if (a.ms !== undefined) {
              row.appendField(new B.FieldNumber(a.ms / 1000, 0), `${p}_SEC`).appendField('seconds');
            } else {
              el('', a.target);
              row
                .appendField('to disappear')
                .appendField(new B.FieldCheckbox(a.gone ? 'TRUE' : 'FALSE'), `${p}_GONE`);
            }
            break;
          case 'assert':
            if (a.expect === 'compare') {
              pill('SUBJ', a.subject ?? '');
              drop('VOP', VOPS, vopKey(a));
              text('VAL', a.value);
              drop('CMP', compareOptions(), a.compare ?? 'normal');
              row.appendField('within');
              row.appendField(
                new B.FieldTextInput(a.margin !== undefined ? String(a.margin) : ''),
                `${p}_MARGIN`,
              );
              break;
            }
            el('', a.target);
            row.appendField(
              new B.FieldDropdown(
                PRED.map(([l], k) => [l, String(k)]),
                (v) => {
                  // Setting the value while the row is being built is not a change.
                  if (this.building_) return v;
                  const needs = !!PRED[Number(v)][2];
                  if (needs !== !!this.getInput(`${p}_VAL`))
                    this.later_(i, () => {
                      this.actions_ = this.readActions_();
                      this.joins_ = this.readJoins_();
                      this.updateShape_(i);
                    });
                  return v;
                },
              ),
              `${p}_PRED`,
            );
            this.setFieldValue(String(predKey(a)), `${p}_PRED`);
            if (PRED[predKey(a)][2]) {
              text('VAL', a.value);
              drop('CMP', compareOptions(), a.compare ?? 'normal');
            }
            // A past or new check looks back over a window: by default since the last block
            //, said on the block so it is never a surprise.
            if (a.tense && a.within === undefined)
              row.appendField(new B.FieldLabelSerializable('since the last block'), `${p}_SINCE`);
            else if (a.tense && a.within !== undefined)
              row.appendField(
                new B.FieldLabelSerializable(`in the last ${Math.round(a.within / 100) / 10} s`),
                `${p}_SINCE`,
              );
            break;
          case 'save': {
            const mode = a.saveHow?.mode;
            if (mode === 'insert') {
              text('VAL', a.value);
              row.appendField('into');
              pill('AS', a.saveAs);
            } else if (mode === 'overwrite') {
              pill('AS', a.saveAs);
              row.appendField('with');
              text('VAL', a.value);
            } else if (mode === 'set') {
              pill('AS', a.saveAs);
              row.appendField('to');
              text('VAL', a.value);
            } else {
              if (a.fromIt) row.appendField('it (the phrase before)');
              else if (a.target) el('', a.target);
              else text('VAL', a.value);
              row.appendField('as');
              // The key-name pill, with how it saves and its rules beside it.
              pill('AS', a.saveAs);
              saveRow();
            }
            drop('TO', SAVE_TO, a.saveTo ?? '');
            break;
          }
          case 'get':
            // What to collect, as the sentence says it; where from; the key (blank: each its own name).
            row.appendField(new B.FieldTextInput(getItemsText(a.get?.items ?? [])), `${p}_WHAT`);
            row.appendField('from');
            pill('FROM', a.get?.from?.value ?? '');
            row.appendField('as');
            pill('AS', a.saveAs ?? '');
            drop('TO', SAVE_TO, a.saveTo ?? '');
            break;
          case 'run':
            // Run and come back (decision 18): what to run, and an optional input.
            pill('VAL', a.value);
            row.appendField('with');
            pill('INPUT', a.input ?? '');
            break;
          case 'back':
          case 'forward':
          case 'reload':
          case 'switch':
          case 'dialog':
            break;
          case 'close':
            if (a.kind === 'element' && a.target) el('', a.target);
            break;
          default:
            if (a.target) el('', a.target);
            // The mouse path: a small dropdown on actions that move the mouse.
            if (a.verb === 'hover' || (a.verb === 'mouse' && a.mouse === 'move' && !a.by))
              drop('PATH', pathOptions(), a.path ?? 'default');
        }
        // `no` and `not` with an action do nothing: a short label, its hint as tooltip.
        window.pbLexRows?.noActionLabel(row, a, p);
        plus();
        this.appendEndRowInput(`${p}_END`);
        if (hood && !pilled) hoodText = hoodTip;
        // A row rebuilt because the person changed it is not "untouched".
        this.initial_[i] = i === changed ? '' : JSON.stringify(this.fieldValues_(i));
      });
      // A hood phrase with no pill of its own outlines the step.
      this.hood_ = hoodText;
      const markHood = () => {
        const g = this.getSvgRoot?.();
        if (!g) return;
        g.classList.toggle('pb-hood-step', !!this.hood_);
        if (this.hood_) g.setAttribute('data-pb-hood', this.hood_);
        else g.removeAttribute('data-pb-hood');
      };
      markHood();
      setTimeout(markHood);
      showFails(this);
      if (this.rendered) this.render();
    },
  };

  /** `{ name: 'Ada', size }` as key to value text (a shorthand key is its own value); null if not a map. */
  function flowMap(args) {
    const t = (args || '').trim();
    if (!t) return {};
    if (!t.startsWith('{') || !t.endsWith('}')) return null;
    const out = {};
    for (const part of window.pbPills.splitArgs(t.slice(1, -1))) {
      const p = part.trim();
      if (!p) continue;
      const m = /^([A-Za-z_$][\w$]*)\s*(?::\s*([\s\S]*))?$/.exec(p);
      if (!m) return null;
      out[m[1]] = m[2] ?? m[1];
    }
    return out;
  }

  // ---- calls to the project's own functions (new call 2) ----
  // A plain block titled with the function name; its parameters, read from the definition's
  // source, are argument pills. A function the Workbench can't find keeps one arguments field.
  // ---- the screen block (Phase 53): steps written against a picture of the page ----
  // Its face is the page's picture (screens/<name>/screen.png); the steps inside are ordinary
  // steps. "look" picks what the picture checks: the elements, also their places, or also the looks.
  B.Blocks.pb_screen = {
    init() {
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(COLORS.log);
      this.setTooltip(
        'A screen: the steps inside are written against a picture of the page. Each step must still act on the element it was written against; "layout" also checks where, "looks" also how the page looks. The first run records the picture.',
      );
      this.appendDummyInput('HEAD')
        .appendField('on the screen')
        .appendField(
          new B.FieldTextInput('Open account', (v) => {
            setTimeout(() => this.loadPicture_(v));
            return v;
          }),
          'NAME',
        )
        .appendField('check')
        .appendField(
          new B.FieldDropdown([
            ['the elements', 'elements'],
            ['elements and layout', 'layout'],
            ['elements, layout and looks', 'looks'],
            ['nothing', 'none'],
          ]),
          'LOOK',
        );
      this.appendDummyInput('PIC').appendField(new B.FieldImage('', 1, 1, 'no picture yet'), 'PICTURE');
      this.appendStatementInput('BODY');
    },
    /** Show the screen's picture, scaled to 240 px wide (none until the first run records it). */
    async loadPicture_(name) {
      try {
        const [r] = (await window.pbApi?.call('screen.picture', { name })) ?? [];
        if (this.isDisposed?.() || !r?.picture) return;
        const img = new Image();
        img.onload = () => {
          const w = 240;
          const h = Math.max(1, Math.round((img.height / img.width) * w));
          const f = new B.FieldImage(r.picture, w, Math.min(h, 360), `the "${name}" screen`);
          const inp = this.getInput('PIC');
          inp.removeField('PICTURE');
          inp.appendField(f, 'PICTURE');
          this.render?.();
        };
        img.src = r.picture;
      } catch {}
    },
  };

  // ---- the repeat block ----
  // One C-shaped block. Its slot takes a number (counted down) or a while / until condition, and
  // sits at the top (checked before each pass) or the bottom (checked after each pass): the flip
  // moves the slot row itself. The steps inside read the pass number as {{pass}}.
  B.Blocks.pb_repeat = {
    init() {
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(COLORS.loop);
      this.setTooltip(
        'Repeat the steps inside: a number of times (counted down, it ends at zero), or while / until a condition holds. ' +
          'Checked at the top, before each pass, or at the bottom, after each pass (so the steps run once first). ' +
          'Inside, {{pass}} is the pass number. Running out of the safety limit is an error. ' +
          'For every / for any go through a list (elements, a saved list, a key, what a get reads): every needs at least one item, any allows none. ' +
          'Inside, the "current item" and "loop count" pills read the item and its place; "use as context" makes the item the context of the steps inside.',
      );
      this.appendStatementInput('BODY');
      this.addSlot_(false, 'times', '3');
    },
    /** Modes over a list (every, any, rows) take what to go through; every and any can make the item the context. */
    addSlot_(bottom, mode, value, context) {
      if (this.getInput('SLOT')) this.removeInput('SLOT');
      const list = mode === 'every' || mode === 'any' || mode === 'rows';
      const defaults = {
        times: '3',
        while: '\'the "Next" Button is enabled\'',
        until: '\'the "Next" Button is enabled\'',
        every: '\'the "Order" Rows\'',
        any: "'{{orders}}'",
        rows: "'shoppers'",
      };
      const row = this.appendDummyInput('SLOT')
        .appendField(bottom ? 'repeat again' : 'repeat')
        .appendField(
          new B.FieldDropdown(
            [
              ['times', 'times'],
              ['while', 'while'],
              ['until', 'until'],
              ['for every', 'every'],
              ['for any', 'any'],
              ['for every row of', 'rows'],
            ],
            (v) => {
              const was = this.getFieldValue('MODE');
              // Setting the mode while the slot is being built is not a change.
              if (v === was || this.slotting_) return v;
              setTimeout(() => {
                this.addSlot_(this.bottom_, v, defaults[v], this.getField('CONTEXT')?.getValueBoolean?.());
                window.pbBlocks?.showRefTable?.(this);
              });
              return v;
            },
          ),
          'MODE',
        )
        .appendField(
          new B.FieldTextInput(value, (v) => {
            setTimeout(() => showRefTable(this));
            return v;
          }),
          'VALUE',
        );
      if (mode === 'every' || mode === 'any')
        row
          .appendField(new B.FieldCheckbox(context ? 'TRUE' : 'FALSE'), 'CONTEXT')
          .appendField('use as context');
      if (!list)
        row.appendField(
          new B.FieldDropdown(
            [
              ['checked at the top', 'top'],
              ['checked at the bottom', 'bottom'],
            ],
            (v) => {
              const want = v === 'bottom';
              if (want !== this.bottom_)
                setTimeout(() =>
                  this.addSlot_(want, this.getFieldValue('MODE'), this.getFieldValue('VALUE')),
                );
              return v;
            },
          ),
          'AT',
        );
      this.bottom_ = list ? false : bottom;
      this.slotting_ = true;
      try {
        this.setFieldValue(mode, 'MODE');
      } finally {
        this.slotting_ = false;
      }
      if (!list) this.setFieldValue(this.bottom_ ? 'bottom' : 'top', 'AT');
      if (!this.bottom_) this.moveInputBefore('SLOT', 'BODY');
      if (this.rendered) this.render();
      return row;
    },
    saveExtraState() {
      return { bottom: !!this.bottom_ };
    },
    loadExtraState(st) {
      if (!!st.bottom !== !!this.bottom_)
        this.addSlot_(
          !!st.bottom,
          this.getFieldValue('MODE'),
          this.getFieldValue('VALUE'),
          this.getField('CONTEXT')?.getValueBoolean?.(),
        );
    },
  };

  // ---- the run block ----
  // One block runs a flow, a test or a service call that lives elsewhere: it starts it and waits
  // (or runs it in the background). Nothing of the called thing is nested in it; steps dragged
  // under it are ordinary nesting and run after it, with its result. A flow takes a named set of
  // defaults (a profile) and a map; "passing the current context" lets it read what the step it sits
  // in can read.
  B.Blocks.pb_run = {
    init() {
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(COLORS.call);
      this.setTooltip(
        'Run a flow (by name from the flows folder, or a path: flows/x.ts > Name), a test (tests/a.spec.ts > its title, as its own run), ' +
          'or a service call (from calls/). It waits until it is done unless it runs in the background. ' +
          "Using the profile: a named set of the flow's defaults. With: a map of values. Passing the current context: it reads what this step can read. Steps dragged under it run after it.",
      );
      this.appendDummyInput('HEAD')
        .appendField(
          new B.FieldDropdown(
            [
              ['run the flow', 'flow'],
              ['run the test', 'test'],
              ['call the service', 'call'],
            ],
            (v) => {
              setTimeout(() => this.updateShape_(v));
              return v;
            },
          ),
          'KIND',
        )
        .appendField(new B.FieldTextInput('Checkout'), 'NAME')
        // The list of what can run, read from the folders as they are (the targets op).
        .appendField(
          new B.FieldImage(PLUS_SVG, 14, 14, 'pick from the calls, apps, flows and tests', () =>
            window.pbPickRunTarget?.(this),
          ),
          'PICK',
        );
      this.appendDummyInput('OPTS')
        .appendField('with')
        .appendField(new B.FieldTextInput(''), 'MAP')
        .appendField('using the profile', 'SETLABEL')
        .appendField(new B.FieldTextInput(''), 'SET')
        .appendField(new B.FieldCheckbox('FALSE'), 'PARENT')
        .appendField('passing the current context')
        .appendField(new B.FieldCheckbox('FALSE'), 'BG')
        .appendField('in the background', 'BGLABEL')
        .appendField('→')
        .appendField(new B.FieldTextInput(''), 'SAVEAS');
    },
    updateShape_(kind) {
      const flow = kind === 'flow';
      for (const n of ['SETLABEL', 'SET']) this.getField(n)?.setVisible(flow);
      for (const n of ['BG', 'BGLABEL']) this.getField(n)?.setVisible(kind !== 'call');
      if (this.rendered) this.render();
    },
    /** The sentence this block writes. */
    sentence_() {
      const f = (n) => this.getFieldValue(n);
      const kind = f('KIND');
      const q = (v) => `"${String(v).replace(/(["\\])/g, '\\$1')}"`;
      const map = f('MAP').trim();
      const parent = f('PARENT') === 'TRUE' ? ' passing the current context' : '';
      // The grammar's wording: options before the profile, which is last.
      if (kind === 'call')
        return `call the ${q(f('NAME'))} Service${parent}${map ? ` passing ${q(map)}` : ''}`;
      const set = kind === 'flow' ? f('SET').trim() : '';
      return `run ${q(f('NAME'))}${parent}${f('BG') === 'TRUE' ? ' in the background' : ''}${map ? ` passing ${q(map)}` : ''}${
        set ? ` using the ${q(set)} Profile` : ''
      }`;
    },
    /** Fill the fields from the sentence's one run or call phrase. */
    setFrom_(a) {
      const kind =
        a.verb === 'call' ? 'call' : /\.(spec|test)\.[cm]?[jt]s\s*>/.test(a.value ?? '') ? 'test' : 'flow';
      this.setFieldValue(kind, 'KIND');
      this.setFieldValue(a.value ?? '', 'NAME');
      this.setFieldValue(a.set ?? '', 'SET');
      this.setFieldValue(a.input ?? '', 'MAP');
      this.setFieldValue(a.passParent || a.callSettings === 'nested' ? 'TRUE' : 'FALSE', 'PARENT');
      this.setFieldValue(a.background ? 'TRUE' : 'FALSE', 'BG');
      this.updateShape_(kind);
      this.loaded_ = this.sentence_();
    },
  };

  B.Blocks.pb_call = {
    init() {
      this.params_ = null;
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(COLORS.call);
      this.setInputsInline(true);
      this.setTooltip('Run a function or flow with its arguments (right-click: open the definition)');
      this.updateShape_('flow', 'page', '');
    },
    saveExtraState() {
      return { params: this.params_, ...(this.map_ ? { map: true } : {}) };
    },
    loadExtraState(st) {
      this.params_ = st.params ?? null;
      this.map_ = !!st.map;
      this.updateShape_(this.getFieldValue('NAME'), this.args_(), this.getFieldValue('SAVEAS'));
    },
    /** The arguments as written: the pills joined, or the one field. A flow's are one map. */
    args_() {
      if (!this.getInput('CALL')) return '';
      if (this.getField('ARGS')) return this.getFieldValue('ARGS');
      if (this.map_) {
        const parts = [];
        for (let k = 0; this.getField(`A${k}`); k++) {
          const v = this.getFieldValue(`A${k}`).trim();
          if (v) parts.push(`${this.keys_[k]}: ${v}`);
        }
        return parts.length ? `{ ${parts.join(', ')} }` : '';
      }
      const out = [];
      for (let k = 0; this.getField(`A${k}`); k++) out.push(this.getFieldValue(`A${k}`));
      while (out.length && !out.at(-1).trim()) out.pop();
      return out.join(', ');
    },
    setCall_(name, args, params, saveAs, map) {
      this.params_ = params ?? null;
      this.map_ = !!map;
      this.updateShape_(name, args, saveAs ?? '');
    },
    updateShape_(name, args, saveAs) {
      for (const inp of [...this.inputList]) this.removeInput(inp.name);
      const row = this.appendDummyInput('CALL')
        .appendField('run')
        .appendField(new B.FieldTextInput(name), 'NAME');
      let given = window.pbPills.splitArgs(args || '');
      // A flow's call is one map ({ name: 'Ada' }): a pill per key, the flow's keys first.
      const map = this.map_ ? flowMap(args) : null;
      if (map) {
        const own = this.params_ ?? [];
        this.keys_ = [...own, ...Object.keys(map).filter((k) => !own.includes(k))];
        row.appendField('with');
        this.keys_.forEach((key, k) => {
          row.appendField(new B.FieldLabelSerializable(`${k ? ', ' : ''}${key}:`), `L${k}`);
          row.appendField(new B.FieldTextInput(map[key] ?? ''), `A${k}`);
        });
        given = null;
      } else if (this.params_?.length) {
        row.appendField('(');
        const n = Math.max(this.params_.length, given.length);
        for (let k = 0; k < n; k++) {
          const label = this.params_[k] ?? `arg ${k + 1}`;
          row.appendField(new B.FieldLabelSerializable(`${k ? ', ' : ''}${label}:`), `L${k}`);
          row.appendField(new B.FieldTextInput(given[k] ?? ''), `A${k}`);
        }
        row.appendField(')');
      } else if (given)
        row
          .appendField('(')
          .appendField(new B.FieldTextInput(args || ''), 'ARGS')
          .appendField(')');
      row.appendField('save as').appendField(new B.FieldTextInput(saveAs || ''), 'SAVEAS');
      if (this.rendered) this.render();
    },
  };

  // ---- position and reach-into blocks ----
  // A position block holds one pill and shows the position in front (#2, #1,3-7, counted from
  // one); it writes the pill's whole query in parentheses with the zero-based index after it.
  // A reach-into block draws real parentheses around the pill, then a dot and a path.
  // The master block: E-shaped. Its top slot holds
  // Playwright's config as a fixed block of its own colour that cannot be dragged out; its header
  // holds PlayBlocks' settings; its lower slot holds every test and flow, which inherit from it.
  // ---- a definition as blocks (GUI plan W7, Dan 2026-12-14 2:16 PM) ----
  // An element type: its names, where it looks, its own find rule, and its variants nested inside,
  // each collapsed to one line. A variant finds by a query of its own, by another definition's find
  // rule (a reference: type or type/variant), or by the usual built-in; it nests variants of its own.
  B.Blocks.pb_typedef = {
    init() {
      this.setColour('#7a5c2e');
      this.setTooltip(
        'An element type: how its elements are found, and its variants. Saved with categories.set; checked so no reference loops.',
      );
      this.appendDummyInput('T').appendField('Element type').appendField(new B.FieldLabel(''), 'NAME');
      this.appendDummyInput('NAMES')
        .appendField('plural')
        .appendField(new B.FieldTextInput(''), 'PLURAL')
        .appendField('also called')
        .appendField(new B.FieldTextInput(''), 'ALIASES');
      this.appendDummyInput('WHERE')
        .appendField('looks')
        .appendField(
          new B.FieldDropdown([
            ['here', 'here'],
            ['anywhere', 'anywhere'],
          ]),
          'WHERE',
        );
      this.appendDummyInput('FIND').appendField('found by').appendField(new B.FieldTextInput(''), 'QUERY');
      this.appendStatementInput('VARIANTS').setCheck('pb_variant').appendField('variants');
      this.setDeletable(false);
      this.setMovable(false);
    },
  };
  // One entry of the registry of definitions, as the Definitions explorer opens it: read only, its
  // file is where it changes.
  B.Blocks.pb_defentry = {
    init() {
      this.setColour('#6b6f7b');
      this.setTooltip('A definition: what it is and where it is defined. It changes in its file.');
      this.appendDummyInput('T')
        .appendField(new B.FieldLabel(''), 'KIND')
        .appendField(new B.FieldLabel(''), 'KEY');
      this.appendDummyInput('A').appendField('is').appendField(new B.FieldLabel(''), 'ABOUT');
      this.appendDummyInput('W').appendField('defined in').appendField(new B.FieldLabel(''), 'WHERE');
      this.appendDummyInput('M').appendField(new B.FieldLabel(''), 'MARK');
      this.setDeletable(false);
      this.setMovable(false);
    },
  };
  B.Blocks.pb_variant = {
    init() {
      this.setColour('#9a7a44');
      this.setTooltip(
        'A variant: accepted wherever its type is, and maps to it. Only its find rule is its own definition.',
      );
      this.appendDummyInput('T')
        .appendField('variant')
        .appendField(new B.FieldTextInput(''), 'NAME')
        .appendField(
          new B.FieldDropdown([
            ['found by', 'find'],
            ['uses the find rule of', 'ref'],
            ['the usual', 'usual'],
          ]),
          'KIND',
        )
        .appendField(new B.FieldTextInput(''), 'VALUE');
      this.appendDummyInput('KEEP').appendField('keeping only').appendField(new B.FieldTextInput(''), 'KEEP');
      this.appendStatementInput('VARIANTS').setCheck('pb_variant').appendField('its variants');
      this.setPreviousStatement(true, 'pb_variant');
      this.setNextStatement(true, 'pb_variant');
    },
    customContextMenu(options) {
      if (this.getFieldValue('KIND') !== 'ref' || !this.getFieldValue('VALUE')) return;
      const ref = this.getFieldValue('VALUE');
      options.push({ text: `Open ${ref}`, enabled: true, callback: () => window.pbDefEditor?.openRef(ref) });
    },
  };

  // ---- the root block and parked blocks ----
  // Every work area has one root block that says what it holds (a test, a file's setup, an element
  // type, a profile's collection): always there, never deleted. A block left loose beside it is
  // parked: kept in the file at its top level inside parked(...), drawn greyed, never run.
  B.Blocks.pb_file = {
    init() {
      this.setColour('#4b5563');
      this.setTooltip(
        "A file's setup: everything it holds outside its tests (hooks, code, groups), each test one locked line. The root of this work area; it is not written into the file.",
      );
      this.appendDummyInput('T').appendField(new B.FieldLabel(''), 'LABEL');
      this.appendStatementInput('BODY').setCheck(null);
      this.setPreviousStatement(true);
      this.setDeletable(false);
      this.setMovable(false);
    },
  };
  // A root that holds steps and is never saved: the scratch area, a new step's body.
  B.Blocks.pb_holder = {
    init() {
      this.setColour('#4b5563');
      this.setTooltip('The root of this work area: what it says is what the steps inside belong to.');
      this.appendDummyInput('T').appendField(new B.FieldLabel(''), 'LABEL');
      this.appendStatementInput('BODY').setCheck(null);
      this.setDeletable(false);
    },
  };
  // A profile's collection, as the Definitions explorer opens a profile or a kind: read only, one
  // line per entry; a click on an entry opens it.
  B.Blocks.pb_collection = {
    init() {
      this.setColour('#6b6f7b');
      this.setTooltip(
        "A profile's collection of definitions: one line per entry. Click an entry to open it.",
      );
      this.appendDummyInput('T').appendField(new B.FieldLabel(''), 'LABEL');
      this.appendStatementInput('BODY').setCheck('pb_defline');
      this.setDeletable(false);
    },
  };
  B.Blocks.pb_defline = {
    init() {
      this.setColour('#8a8f9c');
      this.appendDummyInput('T')
        .appendField(new B.FieldLabel(''), 'KIND')
        .appendField(new B.FieldLabel(''), 'KEY')
        .appendField(new B.FieldLabel('', 'pb-readonly'), 'MARK');
      this.setPreviousStatement(true, 'pb_defline');
      this.setNextStatement(true, 'pb_defline');
      this.setDeletable(false);
      this.setMovable(false);
    },
  };
  // A query builder's root: the query is the one block in its slot.
  B.Blocks.pb_queryroot = {
    init() {
      this.setColour('#4b5563');
      this.setTooltip('The query: the one block in its slot is what it finds.');
      this.appendValueInput('QUERY').appendField('the query');
      this.setDeletable(false);
    },
  };
  /** The work area's root: says what it holds; it and the blocks it sits in cannot be deleted. */
  function setRoot(ws, root, label) {
    if (label !== undefined && root.getField('LABEL')) root.setFieldValue(label, 'LABEL');
    root.setDeletable(false);
    root.pbRoot_ = true;
    (ws.pbRoots ??= new Set()).add(root);
    for (let p = root.getParent(); p && p.type !== 'pb_master'; p = p.getParent()) {
      p.setDeletable(false);
      p.setMovable(false);
    }
    // A test stays in the master block's body, where the canvas frames it.
    if (root.getParent() || root.type === 'pb_test') root.setMovable(false);
    refreshParked(ws);
    // Undo never takes the root away: the work area starts from it.
    ws.clearUndo?.();
    return root;
  }
  const rootsOf = (ws) => [...(ws.pbRoots ?? [])].filter((r) => !r.isDisposed?.() && r.workspace === ws);
  /** The first root of the work area (the main one; a split file adds its own). */
  const rootOf = (ws) => rootsOf(ws)[0] ?? null;
  const FRAMES = new Set(['pb_master', 'pb_pwconfig', 'pb_defaults']);
  /** A top block left loose beside the root: parked, never run. A value pill is never loose. */
  function isLoose(ws, top) {
    if (!top || top.getParent() || top.outputConnection || FRAMES.has(top.type)) return false;
    const roots = rootsOf(ws);
    if (!roots.length) return false;
    return !roots.some((r) => r.getRootBlock() === top);
  }
  const looseOf = (ws) => ws.getTopBlocks(true).filter((t) => isLoose(ws, t));
  /** Grey every loose stack; a block put back into the root is drawn as usual again. */
  function refreshParked(ws) {
    for (const b of ws.getAllBlocks(false))
      b.getSvgRoot?.()?.classList.toggle('pb-parked', !b.getParent() && isLoose(ws, b));
  }
  /** Lay the loose stacks out to the right of everything else. */
  function placeLoose(ws) {
    const loose = looseOf(ws);
    if (!loose.length) return;
    const others = ws.getTopBlocks(false).filter((t) => !loose.includes(t));
    let x = 20;
    for (const t of others) x = Math.max(x, t.getRelativeToSurfaceXY().x + t.getHeightWidth().width + 60);
    let y = 16;
    for (const t of loose) {
      const xy = t.getRelativeToSurfaceXY();
      t.moveBy(x - xy.x, y - xy.y);
      y += t.getHeightWidth().height + 24;
    }
  }
  /**
   * Watch a work area that has a root: loose stacks are greyed as they come and go, and a value pill
   * dropped loose goes back to the slot it came from (one from the toolbox is taken off again), so
   * nothing loose is ever lost on save. A work area that keeps everything as it lies (the scratch
   * area, kept whole in browser storage) says so with keepsLoose.
   */
  function watchRoot(ws, opts = {}) {
    if (ws.pbWatched) return;
    ws.pbWatched = true;
    const slotOf = new Map();
    let queued = false;
    ws.addChangeListener((e) => {
      if (e.type === B.Events.BLOCK_MOVE && e.oldParentId && !e.newParentId) {
        const b = ws.getBlockById(e.blockId);
        if (b?.outputConnection) slotOf.set(e.blockId, { parent: e.oldParentId, input: e.oldInputName });
      }
      if (e.type === B.Events.BLOCK_DRAG && !e.isStart) {
        const b = ws.getBlockById(e.blockId);
        if (b?.outputConnection && !b.getParent() && rootsOf(ws).length && !opts.keepsLoose) {
          const was = slotOf.get(b.id);
          const conn = was && ws.getBlockById(was.parent)?.getInput(was.input)?.connection;
          if (conn && !conn.targetBlock()) conn.connect(b.outputConnection);
          else {
            b.dispose(false);
            opts.note?.('A value goes in a slot: drop it on one');
          }
        }
        slotOf.delete(e.blockId);
      }
      if (e.isUiEvent || queued) return;
      queued = true;
      setTimeout(() => {
        queued = false;
        if (!ws.isDisposed?.()) refreshParked(ws);
      }, 0);
    });
  }
  /** A loose stack as the file keeps it: parked(async () => { ... }), its text kept when it came from the file. */
  function parkedModel(top) {
    const d = getData(top).parked;
    return { kind: 'parked', ...(d ?? {}), body: listFrom(top) };
  }

  // One setting as a block of one field: a toggle, a number, a drop-down or text; a value that is a
  // whole map shows as text, changed in its file. On the defaults block it is locked: copy to change.
  B.Blocks.pb_setting = {
    init() {
      this.setColour('#6b7280');
      this.appendDummyInput('ROW').appendField(new B.FieldLabel(''), 'KEY');
      this.setPreviousStatement(true, 'pb_setting');
      this.setNextStatement(true, 'pb_setting');
    },
    /** Its key, value and kind ('boolean', 'number', a list of choices, 'text'), and what a change does. */
    setup_(key, value, kind, help, onSet) {
      this.key_ = key;
      this.value_ = value;
      this.setFieldValue(key, 'KEY');
      const row = this.getInput('ROW');
      const set = (v) => (onSet?.(key, v), v);
      let f;
      if (typeof value === 'boolean' || kind === 'boolean')
        f = new B.FieldCheckbox(value ? 'TRUE' : 'FALSE', (x) => (set(x === 'TRUE'), x));
      else if (typeof value === 'number' || kind === 'number')
        f = new B.FieldNumber(
          Number(value ?? 0),
          undefined,
          undefined,
          undefined,
          (x) => (set(Number(x)), x),
        );
      else if (Array.isArray(kind) && (value === undefined || typeof value === 'string'))
        f = new B.FieldDropdown(
          [...new Set([...(value === undefined ? [] : [String(value)]), ...kind])].map((c) => [
            c || '(unset)',
            c,
          ]),
          (x) => (set(x), x),
        );
      else if (typeof value === 'string') f = new B.FieldTextInput(value, (x) => (set(x), x));
      else f = new B.FieldLabelSerializable(JSON.stringify(value));
      row.appendField(f, 'VALUE');
      if (help) this.setTooltip(help);
    },
    customContextMenu(options) {
      if (!this.copy_) return;
      options.push({
        text: `Copy ${this.key_} to change it`,
        enabled: true,
        callback: () => this.copy_(this.key_, this.value_),
      });
    },
  };
  // A step held by a hook or a trigger: the sentence it runs.
  B.Blocks.pb_heldstep = {
    init() {
      this.setColour(210);
      this.appendDummyInput().appendField('do').appendField(new B.FieldTextInput(''), 'SENTENCE');
      this.setPreviousStatement(true, 'pb_heldstep');
      this.setTooltip('The step this runs: a sentence like any step.');
    },
  };
  // A hook or a trigger: its moment or condition, and the step it holds.
  for (const [type, what] of [
    ['pb_hook', 'hook'],
    ['pb_trigger', 'trigger'],
  ])
    B.Blocks[type] = {
      init() {
        this.setColour(type === 'pb_hook' ? '#8a6d3b' : '#7a4f8a');
        this.appendDummyInput('HEAD')
          .appendField(what)
          .appendField(new B.FieldLabel(''), 'NAME')
          .appendField(new B.FieldLabel(''), 'WHEN');
        this.appendStatementInput('DO').setCheck('pb_heldstep');
        this.setPreviousStatement(true, 'pb_setting');
        this.setNextStatement(true, 'pb_setting');
        this.setTooltip(
          type === 'pb_hook'
            ? 'A hook: what runs before or after each phrase or step, by name; it holds the step it runs.'
            : 'A trigger: what runs when its condition happens; it holds the step it runs.',
        );
      },
    };
  // PlayBlocks' hard-coded defaults, Playwright's included, above the master block: collapsed to one
  // line, view only; a value is changed by copying it to the root profile (or playwright.config.ts).
  B.Blocks.pb_defaults = {
    init() {
      this.setColour('#4b5060');
      this.setTooltip(
        "PlayBlocks' defaults, Playwright's included: view only. Right-click a value to copy it to the root profile (or playwright.config.ts) and change it there.",
      );
      const caret = (open) =>
        `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><path d="${open ? 'M1 3h10L6 9z' : 'M3 1v10l6-5z'}" fill="#fff"/></svg>`)}`;
      this.caret_ = caret;
      this.appendDummyInput('T')
        .appendField(
          new B.FieldImage(caret(false), 12, 12, 'open or close the defaults', () =>
            this.setSlim_(!this.slim_),
          ),
          'CARET',
        )
        .appendField('PlayBlocks defaults · view only · copy to change');
      this.appendStatementInput('PB').setCheck('pb_setting').appendField('PlayBlocks');
      this.appendStatementInput('PWD').setCheck('pb_setting').appendField('Playwright');
      this.setDeletable(false);
      this.setMovable(false);
    },
    setSlim_(slim) {
      this.slim_ = slim;
      if (!slim) this.fill_?.();
      for (const inp of this.inputList) if (inp.name === 'PB' || inp.name === 'PWD') inp.setVisible(!slim);
      this.getField('CARET')?.setValue(this.caret_(!slim));
      if (this.rendered) this.render();
      this.onSlim_?.();
    },
  };

  // A whenever block: one row per trigger (whenever lines fuse into it), each its condition from a
  // drop-down with only the fields that condition needs, the one step it runs, and its options; the
  // steps nested beneath are where its triggers are watched. Collapsed it is one line: "3 triggers".
  const WHEN_CONDS = [
    ['a step starts', 'step starts'],
    ['a step ends', 'step ends'],
    ['a phrase starts', 'phrase starts'],
    ['a phrase ends', 'phrase ends'],
    ['the page loads', 'page load'],
    ['the page changes', 'page change'],
    ['the address changes', 'url change'],
    ['the page is blocked', 'page blocked'],
    ['every …', 'every'],
    ['a signal shows', 'signal'],
    ['a step takes over …', 'step time'],
    ['the test takes over …', 'test time'],
    ['a loop runs over … passes', 'loop'],
  ];
  const WHEN_UNITS = [
    ['seconds', '1000'],
    ['milliseconds', '1'],
    ['minutes', '60000'],
  ];
  /** A span in ms as a number and its unit (the largest whole unit of the three). */
  const spanOf = (ms) =>
    ms % 60000 === 0 && ms ? [ms / 60000, '60000'] : ms % 1000 === 0 ? [ms / 1000, '1000'] : [ms, '1'];
  B.Blocks.pb_whenever = {
    init() {
      this.setColour('#7a4f8a');
      this.setTooltip(
        'Whenever: one row per trigger, each its condition and the one step it runs, at the next safe point. The steps inside are where the triggers are watched; outside them they are not.',
      );
      this.appendDummyInput('HEAD').appendField('whenever');
      this.appendStatementInput('BODY').setCheck(null).appendField('while these run');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.rows_ = 0;
      // A new block from the toolbox starts with one row; one opened from a file gets its own rows.
      setTimeout(() => {
        if (!this.rows_ && !this.isDisposed?.()) this.addRow_({ on: 'page load', step: 'log "loaded"' });
      });
    },
    /** Collapsed: how many triggers it holds. */
    toString(max, empty) {
      if (this.isCollapsed()) return `${this.rows_} trigger${this.rows_ === 1 ? '' : 's'}`;
      return B.BlockSvg.prototype.toString.call(this, max, empty);
    },
    /** Add a row for one whenever line: its row (as the grammar read it) in fields. */
    addRow_(w) {
      const i = this.rows_++;
      const input = this.appendDummyInput(`ROW_${i}`);
      const [n, unit] = spanOf(w.ms ?? 0);
      input
        .appendField(new B.FieldDropdown(WHEN_CONDS, (v) => (this.showFields_(i, v), v)), `COND_${i}`)
        .appendField(new B.FieldNumber(w.on === 'loop' && w.passes !== undefined ? w.passes : n, 0), `N_${i}`)
        .appendField(new B.FieldDropdown(WHEN_UNITS), `UNIT_${i}`)
        .appendField(new B.FieldTextInput(w.signal ?? ''), `SIG_${i}`)
        .appendField(',', `COMMA_${i}`)
        .appendField(new B.FieldTextInput(w.step ?? ''), `STEP_${i}`)
        .appendField(new B.FieldCheckbox(w.once ? 'TRUE' : 'FALSE'), `ONCE_${i}`)
        .appendField('once', `ONCEL_${i}`)
        .appendField('spaced by (s)', `GAPL_${i}`)
        .appendField(new B.FieldNumber((w.gap ?? 0) / 1000, 0), `GAP_${i}`)
        .appendField('delayed by (s)', `DELAYL_${i}`)
        .appendField(new B.FieldNumber((w.delay ?? 0) / 1000, 0), `DELAY_${i}`);
      this.setFieldValue(w.on, `COND_${i}`);
      this.setFieldValue(unit, `UNIT_${i}`);
      this.moveInputBefore(`ROW_${i}`, 'BODY');
      this.showFields_(i, w.on);
    },
    /** Only the fields a row's condition needs. */
    showFields_(i, on) {
      const span = ['every', 'step time', 'test time'].includes(on);
      this.getField(`N_${i}`)?.setVisible(span || on === 'loop');
      this.getField(`UNIT_${i}`)?.setVisible(span);
      this.getField(`SIG_${i}`)?.setVisible(on === 'signal');
      if (this.rendered) this.render();
    },
    /** A row's fields as a whenever row (the server writes its line). */
    readRow_(i) {
      const f = (k) => this.getFieldValue(`${k}_${i}`);
      const on = f('COND');
      const w = { on, step: f('STEP') };
      if (['every', 'step time', 'test time'].includes(on)) w.ms = Number(f('N')) * Number(f('UNIT'));
      if (on === 'loop') w.passes = Number(f('N'));
      if (on === 'signal') w.signal = f('SIG');
      if (f('ONCE') === 'TRUE') w.once = true;
      if (Number(f('GAP')) > 0) w.gap = Number(f('GAP')) * 1000;
      if (Number(f('DELAY')) > 0) w.delay = Number(f('DELAY')) * 1000;
      return w;
    },
    customContextMenu(options) {
      options.push({
        text: 'Add a whenever row',
        enabled: true,
        callback: () => this.addRow_({ on: 'page load', step: 'log "loaded"' }),
      });
    },
  };

  B.Blocks.pb_master = {
    init() {
      this.setColour('#5b5f6b');
      this.setTooltip(
        "The master block, the root profile (profiles/default/profile.ts): Playwright's config on top (constants, read once before any test), PlayBlocks' settings in the header, and every test and flow inside, inheriting from it.",
      );
      // In the main canvas it frames the open test (Dan, t223u: no dialog, no separate workspace): a
      // slim header line by default; the caret opens the Playwright slot and the settings in place.
      const caret = (open) =>
        `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><path d="${open ? 'M1 3h10L6 9z' : 'M3 1v10l6-5z'}" fill="#fff"/></svg>`)}`;
      this.caret_ = caret;
      this.appendDummyInput('T')
        .appendField(
          new B.FieldImage(caret(false), 12, 12, 'open or close the master settings', () =>
            this.toggleSlim_?.(),
          ),
          'CARET',
        )
        .appendField('Master block')
        .appendField(new B.FieldLabel(''), 'SUMMARY');
      this.appendStatementInput('PW').setCheck('pwconfig').appendField('Playwright');
      // The root profile's settings: one block per setting, and hooks and triggers as blocks that hold steps.
      this.appendStatementInput('SETTINGS').setCheck('pb_setting').appendField('PlayBlocks settings');
      this.appendStatementInput('BODY').setCheck(null).appendField('every test and flow');
      this.setDeletable(false);
    },
    /** Slim: the header line and the body only; open: the Playwright slot and every setting too. */
    setSlim_(slim) {
      this.slim_ = slim;
      for (const inp of this.inputList)
        if (inp.name === 'PW' || inp.name === 'SETTINGS') inp.setVisible(!slim);
      this.getField('CARET')?.setValue(this.caret_(!slim));
      if (this.rendered) this.render();
    },
  };
  B.Blocks.pb_pwconfig = {
    init() {
      this.setColour('#2e7d6b');
      this.setPreviousStatement(true, 'pwconfig');
      this.setTooltip(
        'playwright.config.ts, as Playwright reads it. Plain values are fields that rewrite the file in place (its layout and comments kept); anything worked out in code opens as text. Never overridden by a step or a flow.',
      );
      this.appendDummyInput('T').appendField('playwright.config.ts');
      this.setMovable(false);
      this.setDeletable(false);
    },
    showValues_(values, onSet, onOpenText) {
      for (const inp of [...this.inputList]) if (inp.name.startsWith('V_')) this.removeInput(inp.name);
      for (const v of values) {
        const name = `V_${v.path}`;
        const row = this.appendDummyInput(name).appendField(v.path);
        if (!v.simple)
          row
            .appendField(new B.FieldLabelSerializable(String(v.code).slice(0, 40)), `PV_${v.path}`)
            .appendField(
              new B.FieldImage(PLUS_SVG, 12, 12, 'open as text', () => onOpenText(v)),
              `PO_${v.path}`,
            );
        else if (typeof v.value === 'boolean')
          row.appendField(
            new B.FieldCheckbox(v.value ? 'TRUE' : 'FALSE', (x) => (onSet(v.path, x === 'TRUE'), x)),
            `PV_${v.path}`,
          );
        else if (typeof v.value === 'number')
          row.appendField(
            new B.FieldNumber(v.value, undefined, undefined, undefined, (x) => (onSet(v.path, Number(x)), x)),
            `PV_${v.path}`,
          );
        else
          row.appendField(
            new B.FieldTextInput(String(v.value ?? ''), (x) => (onSet(v.path, x), x)),
            `PV_${v.path}`,
          );
      }
      if (this.rendered) this.render();
    },
  };

  B.Blocks.pb_pos = {
    init() {
      this.appendValueInput('PILL')
        .setCheck('Pill')
        .appendField('#')
        .appendField(
          new B.FieldTextInput('1', (v) => {
            try {
              window.pbPills.positionIndex(v);
              return v;
            } catch {
              return null;
            }
          }),
          'POS',
        );
      this.setInputsInline(true);
      this.setOutput(true, 'Pill');
      this.setColour(PILL_COLORS.function);
      this.setTooltip(
        'Pick a position from every match: 2, a list (1,3), a range (3-7) or a mix, counted from 1',
      );
    },
  };
  B.Blocks.pb_reach = {
    init() {
      this.appendValueInput('PILL').setCheck('Pill').appendField('(');
      this.appendDummyInput().appendField(').').appendField(new B.FieldTextInput('name'), 'PATH');
      this.setInputsInline(true);
      this.setOutput(true, 'Pill');
      this.setColour(PILL_COLORS.function);
      this.setTooltip('Reach into the result: a path after it, like (users[role="admin"])[0].addr.city');
    },
  };

  const getData = (b) => (b.data ? JSON.parse(b.data) : {});
  // Block data is JSON, which has no undefined: a blank cell is kept as { blank: true }.
  const encodeRows = (rows) =>
    (rows ?? []).map((r) => Array.from(r, (v) => (v === undefined ? { blank: true } : v)));
  /** A block's own table in the model: { table: { rows, header } }, an empty one to remove it. */
  const blockTable = (d) =>
    d.table
      ? { table: { rows: decodeRows(d.table.rows ?? []), ...(d.table.header ? { header: 'side' } : {}) } }
      : {};
  /**
   * A block's table hangs off its bottom: a row with its column names and
   * how many rows it has; "Table…" in the block's menu edits it.
   */
  function showTable(b) {
    const t = getData(b).table;
    const rows = t ? decodeRows(t.rows ?? []) : [];
    if (b.getInput('TABLE')) b.removeInput('TABLE');
    if (!rows.length) return;
    const names = t.header === 'side' ? rows.map((r) => r[0]) : rows[0];
    const n = t.header === 'side' ? Math.max(0, ...rows.map((r) => r.length)) - 1 : rows.length - 1;
    b.appendDummyInput('TABLE').appendField(
      new B.FieldLabelSerializable(`▦ table: ${(names ?? []).join(', ')} · ${n} ${n === 1 ? 'row' : 'rows'}`),
      'TABLELABEL',
    );
    b.render?.();
  }
  /**
   * A repeat for every row of a named table shows that table greyed out
   * and read-only under the block; "Table…" offers to edit the original (with a warning) or make
   * a local copy.
   */
  /**
   * A flow's named sets of defaults and its "runs as a test" mark, shown
   * as one line under its head: "▤ sets: admin, guest · runs as a test".
   */
  function showFlowExtras(b) {
    if (b.type !== 'pb_flow') return;
    const d = getData(b);
    if (b.getInput('EXTRAS')) b.removeInput('EXTRAS');
    const names = Object.keys(d.sets ?? {});
    const parts = [
      names.length ? `sets of defaults: ${names.join(', ')}` : '',
      d.asTest ? 'runs as a test' : '',
    ].filter(Boolean);
    if (parts.length) {
      b.appendDummyInput('EXTRAS').appendField(
        new B.FieldLabelSerializable(`▤ ${parts.join(' · ')}`),
        'EXTRASLABEL',
      );
      if (b.getInput('BODY')) b.moveInputBefore('EXTRAS', 'BODY');
    }
    b.render?.();
  }
  function refKey(b) {
    if (b.type !== 'pb_repeat' || b.getFieldValue('MODE') !== 'rows') return undefined;
    if (getData(b).table?.rows?.length) return undefined;
    return /^\s*['"]([\w.$-]+)['"]\s*$/.exec(b.getFieldValue('VALUE') ?? '')?.[1];
  }
  async function showRefTable(b) {
    const key = refKey(b);
    if (!key) {
      if (b.getInput?.('REFTABLE')) {
        b.removeInput('REFTABLE');
        b.render?.();
      }
      return;
    }
    const t = await window.pbRefTable?.(key, b.workspace);
    if (b.getInput('REFTABLE')) b.removeInput('REFTABLE');
    const rows = t?.rows ?? [];
    const names = rows[0] ?? [];
    const n = Math.max(0, rows.length - 1);
    b.appendDummyInput('REFTABLE').appendField(
      new B.FieldLabelSerializable(
        t
          ? `▦ ${key} (read-only, from ${t.from}): ${names.join(', ')} · ${n} ${n === 1 ? 'row' : 'rows'}`
          : `▦ ${key}: no table by that name yet`,
        'pb-readonly',
      ),
      'REFLABEL',
    );
    b.render?.();
  }
  const decodeRows = (rows) =>
    (rows ?? []).map((r) => r.map((v) => (v && typeof v === 'object' && v.blank ? undefined : v)));
  const setData = (b, d) => {
    b.data = JSON.stringify(d);
  };

  /** Model block -> Blockly block (recursively). */
  function toBlockly(ws, m) {
    const phrase = m.kind === 'step' && m.phrase;
    // A sentence that is one run or call phrase opens as the run block.
    const one = phrase && phrase.actions?.length === 1 ? phrase.actions[0] : undefined;
    const runner = one && ((one.verb === 'run' && !one.atEnd) || one.verb === 'call') ? one : undefined;
    const type = runner ? 'pb_run' : phrase ? 'pb_phrase' : `pb_${m.kind}`;
    const b = ws.newBlock(type);
    const extra = {
      raw: m.raw,
      sig: m.sig,
      head: m.head,
      tail: m.tail,
      close: m.close,
      elseHead: m.elseHead,
      elseTail: m.elseTail,
      mod: m.mod,
      exported: m.exported,
      // Given lines: those just above this step, kept whole and written back as their own lines on save.
      ...(m.fusedTop ? { fusedTop: m.fusedTop } : {}),
    };
    switch (m.kind) {
      case 'test':
        b.setFieldValue(m.title, 'TITLE');
        b.setFieldValue(m.fixtures, 'FIXTURES');
        break;
      case 'describe':
        b.setFieldValue(m.title, 'TITLE');
        break;
      case 'step':
        extra.ifItFails = m.ifItFails;
        extra.opts = m.opts;
        if (m.settings) extra.settings = m.settings;
        if (m.table)
          extra.table = { rows: encodeRows(m.table.rows), ...(m.table.header ? { header: 'side' } : {}) };
        if (runner) {
          b.setFrom_(runner);
          b.setFieldValue(m.saveAs || '', 'SAVEAS');
          extra.sentence = m.sentence;
          break;
        }
        if (phrase) {
          if (phrase.slots?.length) b.slots_ = phrase.slots;
          // Set before loadExtraState: that call rebuilds the rows at once.
          if (phrase.shown?.lines?.length) b.shown_ = phrase.shown;
          // `if <claim>, <action>` is read as one group (the condition and what it guards); the rows
          // show its members, as the older reader gave them, and the writer joins them back.
          const g = phrase.actions.length === 1 ? phrase.actions[0] : undefined;
          const plain =
            g?.verb === 'group' &&
            Object.keys(g).every((k) => k === 'verb' || k === 'group') &&
            g.group[0]?.verb === 'if' &&
            g.group.every((x) => x.verb !== 'group');
          // A model that carries unsaved edits (a tab's kept edits, or another test of the file
          // the person switched away from) loads its edited rows; the saved ones stay the
          // original, so saving writes the edit.
          const edits =
            Array.isArray(phrase.edited) && JSON.stringify(phrase.edited) !== JSON.stringify(phrase.actions)
              ? phrase.edited
              : null;
          const actions = edits ?? (plain ? g.group : phrase.actions);
          const joins = edits
            ? (phrase.joins ?? phrase.raw?.joins ?? [])
            : plain
              ? g.group.slice(1).map(() => ', ')
              : (phrase.raw?.joins ?? []);
          b.loadExtraState({ actions, joins });
          extra.sentence = m.sentence;
          extra.saveAs = m.saveAs;
          extra.phrase = phrase;
          break;
        }
        b.setFieldValue(m.sentence, 'SENTENCE');
        b.setFieldValue(m.saveAs || '', 'SAVEAS');
        // A sentence the grammar does not read is a custom step: kept exactly, with the reason.
        if (m.invalid) b.setWarningText?.(`Custom step (not a built-in phrase): ${m.invalid}`);
        break;
      case 'group':
        b.setFieldValue(m.title, 'TITLE');
        b.setFieldValue(m.box ? 'TRUE' : 'FALSE', 'BOX');
        break;
      case 'flow':
        b.setFieldValue(m.name, 'NAME');
        b.setFieldValue(m.title, 'TITLE');
        b.setFieldValue(m.params, 'PARAMS');
        b.setFieldValue(m.box ? 'TRUE' : 'FALSE', 'BOX');
        if (m.opts) extra.opts = m.opts;
        if (m.sets) extra.sets = m.sets;
        if (m.asTest) extra.asTest = true;
        setTimeout(() => showFlowExtras(b));
        break;
      case 'call':
        b.setCall_(m.name, m.args, m.params, m.saveAs || '', m.map);
        if (m.background) extra.background = m.background;
        break;
      case 'loop':
        b.setFieldValue(m.keyword, 'KEYWORD');
        b.setFieldValue(m.head_, 'HEAD');
        break;
      case 'if': {
        extra.hasElse = !!m.else;
        if (m.form) {
          b.setFieldValue(m.form, 'FORM');
          b.setFieldValue(m.title ?? '', 'COND');
          extra.form = m.form;
          break;
        }
        const [how, inner] = readCond(m.cond);
        b.setFieldValue(inner, 'COND');
        extra.trueWhen = how || undefined;
        break;
      }
      case 'screen':
        b.setFieldValue(m.name, 'NAME');
        b.setFieldValue(m.look ?? 'elements', 'LOOK');
        if (m.saveAs) extra.saveAs = m.saveAs;
        setTimeout(() => b.loadPicture_(m.name));
        break;
      case 'repeat':
        b.addSlot_(!!m.bottom, m.slot, m.value, !!m.context);
        if (m.counter) extra.counter = m.counter;
        if (m.extra) extra.extra = m.extra;
        if (m.params) extra.params = m.params;
        if (m.saveAs) extra.saveAs = m.saveAs;
        if (m.settings) extra.settings = m.settings;
        if (m.table)
          extra.table = { rows: encodeRows(m.table.rows), ...(m.table.header ? { header: 'side' } : {}) };
        setTimeout(() => showRefTable(b));
        break;
      case 'log':
        b.setFieldValue(m.type ?? 'log', 'TYPE');
        b.setFieldValue(m.message, 'MESSAGE');
        b.setFieldValue(m.done ?? '', 'DONE');
        b.setFieldValue(m.failed ?? '', 'FAILED');
        if (m.settings) extra.settings = m.settings;
        if (m.screenshot) extra.screenshot = true;
        if (m.table)
          extra.table = { rows: encodeRows(m.table.rows), ...(m.table.header ? { header: 'side' } : {}) };
        extra.ifItFails = m.ifItFails;
        extra.name = m.name;
        extra.saveAs = m.saveAs;
        break;
      case 'table':
        b.setFieldValue(m.saveAs, 'NAME');
        b.setFieldValue(m.saveTo ?? '', 'TO');
        b.setFieldValue(tablePreview(m.rows, m.header), 'PREVIEW');
        extra.rows = encodeRows(m.rows);
        extra.header = m.header;
        break;
      case 'data':
        b.setFieldValue(m.format, 'FORMAT');
        b.setFieldValue(m.name, 'NAME');
        b.setFieldValue(firstLine(m.text), 'PREVIEW');
        extra.text = m.text;
        break;
      case 'code':
        b.setFieldValue(titleOf(m.code), 'PREVIEW');
        extra.code = m.code;
        break;
      // Whenever lines fused into one block: each row's line kept whole, its fields drawn from its row.
      case 'whenever':
        extra.rows = m.rows;
        for (const r of m.rows) b.addRow_(r.phrase.actions[0].whenever);
        break;
    }
    setData(b, extra);
    // Disabled in the code (skip: true, test.skip): faded and skipped.
    if (m.skip || (m.kind === 'test' && m.mod === 'skip')) setDisabled(b, true);
    if (extra.table) showTable(b);
    if (extra.ifItFails) showFails(b);
    if (extra.trueWhen || m.kind === 'if') showTrueWhen(b);
    showFused(b, extra);
    if (m.body && m.kind === 'step') {
      // Steps nested under a step: the step opens into an L.
      if (m.body.length) connectList(ws, thenInput(b).connection, m.body);
    } else if (m.body) connectList(ws, b.getInput('BODY').connection, m.body);
    if (m.kind === 'if' && m.else) connectList(ws, b.getInput('ELSE').connection, m.else);
    if (m.kind === 'if' && m.form) {
      b.appendStatementInput('QUESTION').appendField('when these work');
      b.moveInputBefore('QUESTION', 'BODY');
      if (m.question?.length) connectList(ws, b.getInput('QUESTION').connection, m.question);
    }
    for (const d of b.getDescendants(false)) d.initSvg();
    b.render();
    return b;
  }

  // ---- nesting under any step ----
  // Every step block is a plain line. While a block is dragged, each step opens a slot under it
  // (an upside-down L); a slot left empty when the drag ends closes again.
  const NESTABLE = new Set(['pb_phrase', 'pb_step', 'pb_run']);
  function thenInput(b) {
    let inp = b.getInput('THEN');
    if (!inp) {
      inp = b.appendStatementInput('THEN');
      b.moveInputBefore('THEN', null);
    }
    return inp;
  }
  function nestedFrom(b) {
    const first = b.getInputTargetBlock?.('THEN');
    return first ? { body: listFrom(first) } : {};
  }
  /** A step block's sentence (phrase blocks keep it in their data). */
  function stepSentence(b) {
    if (b.type === 'pb_step') return b.getFieldValue('SENTENCE');
    if (b.type === 'pb_run') return getData(b).sentence ?? b.sentence_();
    return getData(b).sentence;
  }

  /**
   * Folding: a step block (or a run of steps) dropped on a pill becomes
   * that pill, {{step: ...}}, giving the slot what it returns (a return phrase inside, else its
   * last phrase). A step pill dragged out onto the board becomes a block again.
   */
  function foldOrUnfold(ws, dragged) {
    if (!dragged) return;
    if (NESTABLE.has(dragged.type)) {
      const box = dragged.getBoundingRectangle?.();
      if (!box) return;
      const pill = ws.getAllBlocks(false).find((p) => {
        if (p.type !== 'pb_pill' || dragged.getDescendants(false).includes(p)) return false;
        const r = p.getBoundingRectangle();
        return box.left >= r.left - 8 && box.left <= r.right && box.top >= r.top - 8 && box.top <= r.bottom;
      });
      if (!pill) return;
      const steps = [];
      for (let x = dragged; x; x = x.getNextBlock()) {
        if (!NESTABLE.has(x.type) || x.getInputTargetBlock?.('THEN')) return;
        const s = stepSentence(x);
        if (!s) return;
        steps.push(s);
      }
      pill.setPill_(`{{step: ${steps.join(', then ')}}}`);
      B.Events.setGroup(true);
      dragged.dispose(false);
      B.Events.setGroup(false);
      pill.getParent()?.render?.();
      window.dispatchEvent(new CustomEvent('pb-folded', { detail: { pill: pill.id, steps } }));
      return;
    }
    if (dragged.type === 'pb_pill' && !dragged.getParent()) {
      const m = /^\{\{\s*step:\s*([\s\S]*)\}\}$/.exec(dragged.text_ || '');
      if (!m) return;
      const xy = dragged.getRelativeToSurfaceXY();
      let prev = null;
      let first = null;
      for (const s of m[1].split(/,\s*then\s+/i)) {
        const b = ws.newBlock('pb_step');
        b.setFieldValue(s.trim(), 'SENTENCE');
        b.initSvg();
        b.render();
        if (prev) prev.nextConnection.connect(b.previousConnection);
        else first = b;
        prev = b;
      }
      first?.moveTo?.(xy) ?? first?.moveBy(xy.x, xy.y);
      dragged.dispose(false);
      window.dispatchEvent(new CustomEvent('pb-unfolded', { detail: { block: first?.id } }));
    }
  }

  function enableNesting(ws) {
    ws.addChangeListener((e) => {
      if (e.type !== B.Events.BLOCK_DRAG) return;
      if (!e.isStart) setTimeout(() => foldOrUnfold(ws, ws.getBlockById(e.blockId)), 0);
      const dragged = ws.getBlockById(e.blockId);
      const moving = new Set(dragged ? dragged.getDescendants(false).map((x) => x.id) : []);
      for (const b of ws.getAllBlocks(false)) {
        if (!NESTABLE.has(b.type) || moving.has(b.id)) continue;
        if (e.isStart) {
          if (!b.getInput('THEN')) {
            thenInput(b);
            b.render?.();
          }
        } else if (b.getInput('THEN') && !b.getInputTargetBlock('THEN')) {
          b.removeInput('THEN');
          b.render?.();
        }
      }
    });
  }

  function setDisabled(b, off) {
    if (b.setDisabledReason) b.setDisabledReason(off, 'MANUALLY_DISABLED');
    else b.setEnabled?.(!off);
  }
  const disabledOf = (b) => (b.isEnabled ? !b.isEnabled() : false);

  /**
   * A step's given lines drawn as part of it: a thick top for each given line above it, each a row
   * with the marker "given x" and the line as written.
   */
  function showFused(b, d) {
    const rows = window.pbFused?.rows(d.fusedTop) ?? [];
    if (!rows.length) return;
    const first = b.inputList[0]?.name;
    rows.forEach((r, i) => {
      const name = `FUSED_${r.where}_${i}`;
      b.appendDummyInput(name).appendField(
        new B.FieldLabelSerializable(`▼ given ${r.name}: ${r.sentence}`, `pb-fused pb-fused-${r.where}`),
        `${name}_LABEL`,
      );
      if (r.where === 'top' && first) b.moveInputBefore(name, first);
    });
  }

  function connectList(ws, conn, list) {
    let c = conn;
    for (const m of window.pbFused ? window.pbFused.fold(list) : list) {
      const child = toBlockly(ws, m);
      c.connect(child.previousConnection);
      c = child.nextConnection;
    }
  }

  function listFrom(first) {
    const out = [];
    for (let b = first; b; b = b.getNextBlock()) {
      // A file's root is not written: the file is what it holds.
      if (b.type === 'pb_file') {
        out.push(...listFrom(b.getInputTargetBlock('BODY')));
        continue;
      }
      const d = getData(b);
      // A step's given lines go back as their own lines just above it.
      out.push(...(window.pbFused ? window.pbFused.unfold(toModel(b), d.fusedTop) : [toModel(b)]));
    }
    return out;
  }

  /** Blockly block -> model block (recursively). */
  function toModel(b) {
    const d = getData(b);
    const keep = (m) => {
      for (const k of ['raw', 'sig', 'head', 'tail', 'close', 'elseHead', 'elseTail'])
        if (d[k] !== undefined) m[k] = d[k];
      return m;
    };
    const f = (n) => b.getFieldValue(n);
    const body = () => listFrom(b.getInputTargetBlock('BODY'));
    switch (b.type) {
      case 'pb_test':
        return keep({
          kind: 'test',
          title: f('TITLE'),
          fixtures: f('FIXTURES'),
          // A disabled test is test.skip; enabling it again drops the skip.
          ...(disabledOf(b) ? { mod: 'skip' } : d.mod && d.mod !== 'skip' ? { mod: d.mod } : {}),
          body: body(),
        });
      case 'pb_describe':
        return keep({ kind: 'describe', title: f('TITLE'), ...(d.mod ? { mod: d.mod } : {}), body: body() });
      case 'pb_phrase': {
        const edited = b.readActions_();
        const joins = b.readJoins_();
        return keep({
          kind: 'step',
          sentence: d.sentence ?? '',
          ...(d.saveAs ? { saveAs: d.saveAs } : {}),
          ...(d.ifItFails ? { ifItFails: d.ifItFails } : {}),
          ...(d.opts ? { opts: d.opts } : {}),
          ...(d.settings ? { settings: d.settings } : {}),
          ...blockTable(d),
          phrase: {
            actions: d.phrase?.actions ?? [],
            raw: d.phrase?.raw ?? { phrases: [], joins: [] },
            edited,
            joins,
          },
          ...(disabledOf(b) ? { skip: true } : {}),
          ...nestedFrom(b),
        });
      }
      case 'pb_run':
        return keep({
          kind: 'step',
          // Unchanged fields keep the sentence exactly as it was written.
          sentence: b.sentence_() === b.loaded_ && d.sentence ? d.sentence : b.sentence_(),
          ...(f('SAVEAS') ? { saveAs: f('SAVEAS') } : {}),
          ...(d.ifItFails ? { ifItFails: d.ifItFails } : {}),
          ...(d.opts ? { opts: d.opts } : {}),
          ...(d.settings ? { settings: d.settings } : {}),
          ...blockTable(d),
          ...(disabledOf(b) ? { skip: true } : {}),
          ...nestedFrom(b),
        });
      case 'pb_step':
        return keep({
          kind: 'step',
          sentence: f('SENTENCE'),
          ...(f('SAVEAS') ? { saveAs: f('SAVEAS') } : {}),
          ...(d.ifItFails ? { ifItFails: d.ifItFails } : {}),
          ...(d.opts ? { opts: d.opts } : {}),
          ...(d.settings ? { settings: d.settings } : {}),
          ...blockTable(d),
          ...(disabledOf(b) ? { skip: true } : {}),
          ...nestedFrom(b),
        });
      case 'pb_group':
        return keep({
          kind: 'group',
          title: f('TITLE'),
          ...(f('BOX') === 'TRUE' ? { box: true } : {}),
          ...(disabledOf(b) ? { skip: true } : {}),
          body: body(),
        });
      case 'pb_flow':
        return keep({
          kind: 'flow',
          name: f('NAME'),
          title: f('TITLE'),
          params: f('PARAMS'),
          ...(d.exported ? { exported: true } : {}),
          ...(f('BOX') === 'TRUE' ? { box: true } : {}),
          ...(d.opts ? { opts: d.opts } : {}),
          ...(d.sets ? { sets: d.sets } : {}),
          ...(d.asTest ? { asTest: true } : {}),
          body: body(),
        });
      case 'pb_call':
        return keep({
          kind: 'call',
          name: f('NAME'),
          args: b.args_(),
          ...(f('SAVEAS') && !d.background ? { saveAs: f('SAVEAS') } : {}),
          ...(d.background ? { background: d.background } : {}),
        });
      case 'pb_loop':
        return keep({ kind: 'loop', keyword: f('KEYWORD'), head_: f('HEAD'), body: body() });
      case 'pb_screen':
        return keep({
          kind: 'screen',
          name: f('NAME'),
          ...(f('LOOK') !== 'elements' ? { look: f('LOOK') } : {}),
          ...(d.saveAs ? { saveAs: d.saveAs } : {}),
          body: body(),
        });
      case 'pb_repeat':
        return keep({
          kind: 'repeat',
          slot: f('MODE'),
          value: f('VALUE'),
          ...(disabledOf(b) ? { skip: true } : {}),
          ...(b.getField('CONTEXT')?.getValueBoolean() ? { context: true } : {}),
          ...(b.bottom_ ? { bottom: true } : {}),
          ...(d.counter ? { counter: d.counter } : {}),
          ...(d.extra ? { extra: d.extra } : {}),
          ...(d.params ? { params: d.params } : {}),
          ...(d.saveAs ? { saveAs: d.saveAs } : {}),
          ...(d.settings ? { settings: d.settings } : {}),
          ...blockTable(d),
          body: body(),
        });
      // A whenever block: its rows as lines again, an edited row written by the server from its fields.
      case 'pb_whenever':
        return {
          kind: 'whenever',
          rows: Array.from(
            { length: b.rows_ },
            (_, i) => (d.rows ?? [])[i] ?? { kind: 'step', sentence: '' },
          ).map((row, i) => {
            // Only the last row holds the nested steps: a row that held them before is written anew.
            const { body: held, ...r } = row;
            if (held?.length && i < b.rows_ - 1) {
              delete r.raw;
              delete r.sig;
            }
            const w = b.readRow_(i);
            const was = r.phrase?.actions?.[0]?.whenever;
            const same =
              was &&
              ['on', 'step', 'ms', 'passes', 'signal', 'once', 'gap', 'delay'].every(
                (k) => (was[k] ?? null) === (w[k] ?? null),
              );
            if (same) return r;
            const action = { verb: 'whenever', whenever: w };
            // A new row has no reading yet: the server writes its line from the fields.
            return {
              ...r,
              phrase: {
                actions: r.phrase?.actions ?? [],
                raw: r.phrase?.raw ?? { phrases: [], joins: [] },
                edited: [action],
              },
            };
          }),
          body: body(),
        };
      case 'pb_log':
        return keep({
          kind: 'log',
          message: f('MESSAGE'),
          ...(f('TYPE') !== 'log' ? { type: f('TYPE') } : {}),
          ...(d.screenshot ? { screenshot: true } : {}),
          ...(d.settings ? { settings: d.settings } : {}),
          ...blockTable(d),
          ...(f('DONE') ? { done: f('DONE') } : {}),
          ...(f('FAILED') ? { failed: f('FAILED') } : {}),
          ...(d.ifItFails ? { ifItFails: d.ifItFails } : {}),
          ...(d.name ? { name: d.name } : {}),
          ...(d.saveAs ? { saveAs: d.saveAs } : {}),
          ...(disabledOf(b) ? { skip: true } : {}),
          body: body(),
        });
      case 'pb_table':
        return keep({
          kind: 'table',
          saveAs: f('NAME'),
          ...(f('TO') ? { saveTo: f('TO') } : {}),
          ...(d.header === 'side' ? { header: 'side' } : {}),
          rows: decodeRows(d.rows ?? [['name'], ['']]),
        });
      case 'pb_if': {
        const elseFirst = b.getInputTargetBlock('ELSE');
        const form = f('FORM');
        const m =
          form && form !== 'if'
            ? {
                kind: 'if',
                form,
                title: f('COND'),
                question: listFrom(b.getInputTargetBlock('QUESTION')),
                cond: '',
                body: body(),
              }
            : { kind: 'if', cond: writeCond(d.trueWhen, f('COND')), body: body() };
        if (elseFirst || d.hasElse) m.else = listFrom(elseFirst);
        return keep(m);
      }
      case 'pb_data':
        return keep({
          kind: 'data',
          name: f('NAME'),
          format: f('FORMAT'),
          text: d.text ?? ({ json: '{}', yaml: '\nkey: value\n' }[f('FORMAT')] || '<root/>'),
          ...(d.exported ? { exported: true } : {}),
        });
      default:
        return keep({ kind: 'code', code: d.code ?? '' });
    }
  }

  /**
   * Load a spec model into a workspace. With { append, file, dx } the blocks join what is there
   * (split view): each top block remembers its file, so Save writes each file its own blocks.
   */
  async function load(ws, model, opts = {}) {
    // Steps in the locked grammar are drawn with the lexicon module itself (lexrows.js).
    await window.pbLexReady;
    if (!opts.append) {
      ws.clear();
      ws.pbHeaders = new Map();
      ws.pbRoots = new Set();
    }
    // The file header (imports, comments) is not a block: kept aside, put back on save.
    const { header, body } = window.pbHeader.split(model.blocks);
    (ws.pbHeaders ??= new Map()).set(opts.file ?? null, header);
    const tops = [];
    for (const m of window.pbFused ? window.pbFused.fold(body) : body) {
      if (m.kind !== 'parked') {
        tops.push(toBlockly(ws, m));
        continue;
      }
      // A parked block is a loose stack again, greyed; its text is kept for an unchanged save.
      let first = null;
      let last = null;
      for (const x of window.pbFused ? window.pbFused.fold(m.body ?? []) : (m.body ?? [])) {
        const b = toBlockly(ws, x);
        if (last) last.nextConnection.connect(b.previousConnection);
        else first = b;
        last = b;
      }
      if (!first) continue;
      const { raw, sig, head, tail, close } = m;
      setData(first, { ...getData(first), parked: { raw, sig, head, tail, close } });
      tops.push(first);
    }
    if (opts.file) for (const t of tops) setData(t, { ...getData(t), file: opts.file });
    // Wait for rendering, then lay top-level blocks out in source order.
    if (Blockly.renderManagement?.finishQueuedRenders) await Blockly.renderManagement.finishQueuedRenders();
    let y = 20;
    const x0 = 20 + (opts.dx ?? 0);
    for (const b of tops) {
      const xy = b.getRelativeToSurfaceXY();
      b.moveBy(x0 - xy.x, y - xy.y);
      y += b.getHeightWidth().height + 20;
    }
  }

  /** The model of one file: `file` picks a split file's blocks, null the main file's (untagged). */
  function save(ws, trailer, file) {
    // Top-level blocks keep file order (creation order); new ones go to the end.
    // A loose pill (dragged out of its slot) is not a statement of the spec.
    const tops = ws
      .getTopBlocks(false)
      .filter((t) => !t.outputConnection)
      .filter((t) => file === undefined || (getData(t).file ?? null) === file);
    const header = ws.pbHeaders?.get(file ?? null) ?? [];
    // The master block frames the open file in the canvas; it is never part of the file (its edits go
    // to the root profile, profiles/default/profile.ts, and playwright.config.ts as they are made): the file is its body.
    return {
      blocks: [
        ...header,
        ...tops.flatMap((t) =>
          t.type === 'pb_master'
            ? listFrom(t.getInputTargetBlock('BODY'))
            : t.type === 'pb_pwconfig' || t.type === 'pb_defaults'
              ? []
              : isLoose(ws, t)
                ? [parkedModel(t)]
                : listFrom(t),
        ),
      ],
      trailer,
    };
  }

  // ---- data pills (data-model decisions 11 and 15) ----
  // Compact by default and read like the text; colour says the type. Clicking opens the pill
  // editor (type, layers, how it comes back, and the data it points to).
  const PILL_COLORS = {
    grey: '#9e9e9e',
    text: 160,
    number: 210,
    bool: 20,
    empty: 0,
    list: 180,
    object: 290,
    reference: 260,
    pinned: 320,
    function: 30,
    reserved: '#3fb6a8',
    // Tagged literals: raw as written, mask hidden, any other tag.
    raw: '#78909c',
    mask: '#455a64',
    tagged: '#607d8b',
    slot: '#8d6e63',
    bad: '#d32f2f',
  };
  /** The pill's family (kept for older callers): text, number, reference, ... */
  function pillKind(t) {
    const fam = window.pbPills.look(t).family;
    return fam === 'grey' ? 'text' : fam;
  }
  B.Blocks.pb_pill = {
    init() {
      this.text_ = '';
      this.appendDummyInput().appendField(new B.FieldLabelSerializable('""'), 'LABEL');
      this.setOutput(true, 'Pill');
      this.setColour(PILL_COLORS.grey);
    },
    saveExtraState() {
      return { text: this.text_, ...(this.hint_ ? { hint: this.hint_ } : {}) };
    },
    loadExtraState(st) {
      this.hint_ = st.hint;
      this.setPill_(st.text);
    },
    /** The outline of the pill's style: dashed for external references, dotted when fixed, ... */
    applyStyle_() {
      if (this.slot_) {
        this.pathObject?.svgPath?.setAttribute('stroke-dasharray', '4 3');
        return;
      }
      const st = window.pbPills.STYLES[this.style_ ?? 'normal'] ?? window.pbPills.STYLES.normal;
      const path = this.pathObject?.svgPath;
      if (!path) return;
      if (st.dash) path.setAttribute('stroke-dasharray', st.dash);
      else path.removeAttribute('stroke-dasharray');
      path.setAttribute('stroke-width', String(st.width));
      if (this.style_ && this.style_ !== 'normal') path.setAttribute('stroke', '#f5e9c8');
      path.setAttribute('data-pb-style', this.style_ ?? 'normal');
      // Under the hood: a light bluish outline, the tooltip says what it checks.
      const g = this.getSvgRoot?.();
      g?.classList.toggle('pb-hood', !!this.hood_);
      if (this.hood_) {
        g?.setAttribute('data-pb-hood', this.hood_);
        path.setAttribute('stroke', '#8ec5ff');
        path.setAttribute('stroke-width', '2.5');
      } else g?.removeAttribute('data-pb-hood');
    },
    render(...args) {
      const r = B.BlockSvg.prototype.render.apply(this, args);
      this.applyStyle_?.();
      this.drawSwitch_?.();
      return r;
    },
    /**
     * Switch pills: a true-or-false value drawn as a toggle, flipped
     * by clicking (shift-click opens the editor). It is an ordinary value: the text stays {{true}}
     * or {{false}}.
     */
    drawSwitch_() {
      const g = this.getSvgRoot?.();
      if (!g) return;
      const had = g.querySelector(':scope > .pb-switch');
      // Kept as it is when nothing changed, so renders do not churn the page.
      if (had && had.getAttribute('data-on') === String(this.switch_ === 'true') && this.switch_) return;
      had?.remove();
      if (!this.switch_) return;
      const NS = 'http://www.w3.org/2000/svg';
      const on = this.switch_ === 'true';
      const sw = document.createElementNS(NS, 'g');
      sw.setAttribute('class', 'pb-switch');
      sw.setAttribute('data-on', String(on));
      sw.setAttribute('transform', 'translate(10, 6)');
      const track = document.createElementNS(NS, 'rect');
      for (const [k, v] of Object.entries({
        width: 26,
        height: 14,
        rx: 7,
        fill: on ? '#2e7d32' : '#9e9e9e',
        stroke: '#fff',
        'stroke-width': 1,
      }))
        track.setAttribute(k, String(v));
      const knob = document.createElementNS(NS, 'circle');
      for (const [k, v] of Object.entries({ cx: on ? 19 : 7, cy: 7, r: 5.5, fill: '#fff' }))
        knob.setAttribute(k, String(v));
      sw.append(track, knob);
      g.append(sw);
    },
    /** Flip a switch pill. */
    toggleSwitch_() {
      if (!this.switch_) return false;
      this.setPill_(this.switch_ === 'true' ? '{{false}}' : '{{true}}');
      this.render?.();
      return true;
    },
    /**
     * A slot or declared slot: a pill of its category, a placeholder (dashed) because a
     * slot filled with nothing stays visible. A value last seen in a run is shown labelled as such;
     * nothing is resolved for it.
     */
    drawSlot_() {
      const sl = this.slot_;
      this.kind_ = 'slot';
      this.style_ = 'normal';
      this.setColour(PILL_COLORS.slot);
      const name = `${sl.category ? `${sl.category}: ` : ''}${sl.raw}`;
      const seen = this.lastSeen_;
      const label = seen !== undefined ? `${name} · last seen ${JSON.stringify(seen)}` : `‹${name}›`;
      this.setFieldValue(label.length > 40 ? `${label.slice(0, 38)}…` : label, 'LABEL');
      this.tip_ = `${sl.category ? `A declared slot of the category ${sl.category}` : 'A slot'} ({{${sl.raw}}}): filled when the step runs, never here. Filled with nothing, it stays this placeholder.${
        seen !== undefined ? `\nLast seen in a run: ${JSON.stringify(seen)} (shown, not resolved)` : ''
      }`;
      this.setTooltip(this.tip_);
      const path = this.pathObject?.svgPath;
      path?.setAttribute('stroke-dasharray', '4 3');
      path?.setAttribute('stroke', '#f5e9c8');
      this.getSvgRoot?.()?.classList.add('pb-slot');
    },
    /** Log view: show the value this pill resolved to in the last run (or undefined to show the template). */
    showResolved_(info) {
      if (this.slot_) {
        if (info) this.lastSeen_ = info.value;
        this.drawSlot_();
        return;
      }
      this.resolved_ = info;
      const look = window.pbPills.look(this.text_);
      const shown = info
        ? typeof info.value === 'string'
          ? `"${info.value}"`
          : JSON.stringify(info.value)
        : look.label;
      this.setFieldValue(shown.length > 34 ? `${shown.slice(0, 32)}…` : shown, 'LABEL');
      this.setTooltip(
        info
          ? `${this.text_} = ${JSON.stringify(info.value)} (from ${info.layers?.join(', ') || 'text'})`
          : this.tip_ || this.text_,
      );
    },
    /** A bad template turns the pill red with the reason (checked by the hub as you edit). */
    setProblem_(problem) {
      this.problem_ = problem || '';
      if (problem) {
        this.setColour(PILL_COLORS.bad);
        this.setWarningText?.(problem);
      } else {
        this.setColour(PILL_COLORS[window.pbPills.look(this.text_).family]);
        this.setWarningText?.(null);
      }
    },
    setPill_(t) {
      this.text_ = t;
      // A slot stays a slot while its text is the slot's (edited into something else, it is not).
      if (this.slot_ && this.slot_.text !== t) this.slot_ = undefined;
      if (this.slot_) {
        this.drawSlot_();
        return;
      }
      const look = window.pbPills.look(t);
      this.kind_ = look.family === 'grey' ? 'text' : look.family;
      this.setColour(PILL_COLORS[look.family]);
      // Where the value comes from and whether it can change (the value-style dictionary).
      this.style_ = this.hint_ ?? window.pbPills.styleOf(t);
      const st = window.pbPills.STYLES[this.style_] ?? window.pbPills.STYLES.normal;
      this.switch_ = /^\{\{\s*(true|false)\s*\}\}$/.exec(t)?.[1];
      // A switch pill leaves room on the left for the toggle drawn over it.
      const label = this.switch_ ? `\u2007\u2007\u2007\u2007\u2007 ${this.switch_}` : look.label;
      this.setFieldValue(st.glyph && !this.switch_ ? `${st.glyph} ${label}` : label, 'LABEL');
      this.applyStyle_();
      this.drawSwitch_?.();
      const changes = window.pbPills.changes(look.parts);
      this.tip_ =
        look.family === 'grey'
          ? `Plain text: ${t} (click to edit, or make it a variable)`
          : `${t}${changes.length ? `\nChanged from the standard lookup: ${changes.join('; ')}` : ''} (click to edit)`;
      if (this.style_ !== 'normal') this.tip_ = `${st.label}: ${st.help}\n${this.tip_}`;
      this.setTooltip(this.tip_);
      if (t.includes('{{')) window.pbCheckPill?.(this);
      else if (this.problem_) this.setProblem_('');
    },
  };
  /** The template text of a slot block (a pill or a wrapper around one). */
  const textOf = (b) => pillTextOf(b);

  // ---- query blocks (query-language decision 8) ----
  // A query is built from blocks: operands, AND/OR groups (a nested block is a group, so no
  // parentheses are typed), NOT, and "inside" stages. The blocks write the same text query.
  const Q_COLOR = 200;
  const KINDS = [
    ['element', 'desc', ''],
    ['role', 'role', 'role='],
    ['text', 'text', 'text='],
    ['css', 'css', 'css='],
    ['xpath', 'xpath', 'xpath='],
    ['text colour', 'fg', 'fg~'],
    ['background', 'bg', 'bg~'],
    ['image', 'image', 'image='],
    ['painted', 'paint', 'paint~'],
    ['named', 'named', '@'],
  ];
  const opOfSrc = (src) => {
    for (const [, k, p] of KINDS.slice(1)) if (p && src.startsWith(p)) return [k, src.slice(p.length)];
    if (src.startsWith('/')) return ['xpath', src];
    if (/^xpath[13]=/.test(src)) return ['xpath', src];
    return ['desc', src];
  };
  // A part inside a query is selectable but not dragged out of it (queryparts.js).
  const keepInQuery = window.pbQueryParts.keepInQuery;
  B.Blocks.q_op = {
    onchange: keepInQuery,
    init() {
      this.appendDummyInput()
        .appendField(new B.FieldDropdown(KINDS.map(([l, k]) => [l, k])), 'KIND')
        .appendField(new B.FieldTextInput('the "Save" Button'), 'TEXT')
        .appendField(new B.FieldLabelSerializable(''), 'COUNT');
      this.setOutput(true, 'Q');
      this.setColour(Q_COLOR);
      this.setTooltip(
        'One kind of element test: a description, role=, text=, css=, XPath, colours, an image, or a named selector',
      );
    },
  };
  const group = (word, colour) => ({
    onchange: keepInQuery,
    init() {
      this.count_ = 2;
      this.setOutput(true, 'Q');
      this.setColour(colour);
      this.setInputsInline(false);
      this.updateShape_();
    },
    saveExtraState() {
      return { count: this.count_ };
    },
    loadExtraState(st) {
      this.count_ = st.count;
      this.updateShape_();
    },
    updateShape_() {
      const kept = [];
      for (let i = 0; this.getInput(`X${i}`); i++) kept.push(this.getInputTargetBlock(`X${i}`));
      for (const inp of [...this.inputList]) this.removeInput(inp.name);
      for (let i = 0; i < this.count_; i++) {
        const inp = this.appendValueInput(`X${i}`).setCheck('Q');
        inp.appendField(i ? word : `${word === 'AND' ? 'all of' : 'any of'}`);
        if (!i) inp.appendField(new B.FieldLabelSerializable(''), 'COUNT');
        if (kept[i]) inp.connection.connect(kept[i].outputConnection);
      }
    },
  });
  B.Blocks.q_and = group('AND', 120);
  B.Blocks.q_or = group('OR', 60);
  B.Blocks.q_not = {
    onchange: keepInQuery,
    init() {
      this.appendValueInput('X')
        .setCheck('Q')
        .appendField('NOT')
        .appendField(new B.FieldLabelSerializable(''), 'COUNT');
      this.setOutput(true, 'Q');
      this.setColour(0);
    },
  };
  B.Blocks.q_within = {
    onchange: keepInQuery,
    init() {
      this.appendValueInput('SCOPE')
        .setCheck('Q')
        .appendField('inside')
        .appendField(new B.FieldLabelSerializable(''), 'COUNT');
      this.appendValueInput('INNER').setCheck('Q').appendField('find');
      this.setOutput(true, 'Q');
      this.setColour(270);
    },
  };

  /** Query tree (as select.parse returns it) -> blocks. */
  function queryToBlocks(ws, n) {
    let b;
    if (n.op === 'operand') {
      b = ws.newBlock('q_op');
      const [k, text] = opOfSrc(n.src);
      b.setFieldValue(k, 'KIND');
      b.setFieldValue(text, 'TEXT');
    } else if (n.op === 'and' || n.op === 'or') {
      b = ws.newBlock(`q_${n.op}`);
      b.loadExtraState({ count: n.args.length });
      n.args.forEach((a, i) => {
        b.getInput(`X${i}`).connection.connect(queryToBlocks(ws, a).outputConnection);
      });
    } else if (n.op === 'not') {
      b = ws.newBlock('q_not');
      b.getInput('X').connection.connect(queryToBlocks(ws, n.arg).outputConnection);
    } else {
      b = ws.newBlock('q_within');
      b.getInput('SCOPE').connection.connect(queryToBlocks(ws, n.scope).outputConnection);
      b.getInput('INNER').connection.connect(queryToBlocks(ws, n.inner).outputConnection);
    }
    b.initSvg();
    b.render();
    return b;
  }

  /** Blocks -> query tree (empty slots are skipped). */
  function blocksToQuery(b) {
    if (!b) return undefined;
    switch (b.type) {
      case 'q_op': {
        const k = b.getFieldValue('KIND');
        const t = b.getFieldValue('TEXT');
        const p = KINDS.find((x) => x[1] === k)[2];
        return {
          op: 'operand',
          src: k === 'xpath' && (/^xpath[13]=/.test(t) || t.startsWith('/')) ? t : p + t,
        };
      }
      case 'q_and':
      case 'q_or': {
        const args = [];
        for (let i = 0; b.getInput(`X${i}`); i++) {
          const a = blocksToQuery(b.getInputTargetBlock(`X${i}`));
          if (a) args.push(a);
        }
        if (!args.length) return undefined;
        return args.length === 1 ? args[0] : { op: b.type === 'q_and' ? 'and' : 'or', args };
      }
      case 'q_not': {
        const a = blocksToQuery(b.getInputTargetBlock('X'));
        return a && { op: 'not', arg: a };
      }
      case 'q_within': {
        const sc = blocksToQuery(b.getInputTargetBlock('SCOPE'));
        const inn = blocksToQuery(b.getInputTargetBlock('INNER'));
        return sc && inn ? { op: 'within', scope: sc, inner: inn } : sc || inn;
      }
    }
    return undefined;
  }

  /** The same text form the server writes (binding: >> 1, OR 2, AND 3, NOT 4). */
  function formatQuery(n, parent = 0) {
    const wrap = (s, own) => (own < parent ? `(${s})` : s);
    switch (n.op) {
      case 'operand':
        return n.src;
      case 'not':
        return wrap(`NOT ${formatQuery(n.arg, 4)}`, 4);
      case 'and':
        return wrap(n.args.map((a) => formatQuery(a, 4)).join(' AND '), 3);
      case 'or':
        return wrap(n.args.map((a) => formatQuery(a, 3)).join(' OR '), 2);
      default:
        return wrap(`${formatQuery(n.scope, 1)} >> ${formatQuery(n.inner, 2)}`, 1);
    }
  }

  const QUERY_TOOLBOX = {
    kind: 'flyoutToolbox',
    contents: ['q_op', 'q_and', 'q_or', 'q_not', 'q_within'].map((type) => ({ kind: 'block', type })),
  };

  // The toolbox is the categorized block menu docked beside the canvas: one category per
  // group of the one block catalog (blockcatalog.js), its blocks in catalog order.
  const catalog = window.pbBlockCatalog ?? { groups: [], blocks: [] };
  const TOOLBOX = {
    kind: 'categoryToolbox',
    contents: catalog.groups.map((g) => ({
      kind: 'category',
      name: g.name,
      contents: catalog.blocks.filter((b) => b.group === g.id).map((b) => ({ kind: 'block', type: b.type })),
    })),
  };

  /**
   * What a block is, for Block info: a short line for the hover tooltip (with what its first word
   * is, from the registry), and the details for the Inspector's Block info tab. From the block
   * catalog, the registry's explanation of each action's word, and the style dictionary.
   */
  function info(block) {
    const cat = window.pbBlockCatalog?.blocks.find((x) => x.type === block.type);
    const name = cat?.name ?? block.type.replace(/^pb_/, '');
    const verbs = (block.actions_ ?? []).map((a) => a?.verb).filter(Boolean);
    const what = verbs.length ? actionAbout(verbs[0]) : '';
    const short = `${name}${verbs.length ? `: ${verbs.join(', ')}` : ''} (${block.type})${what ? `\n${what}` : ''}`;
    return {
      short,
      name,
      type: block.type,
      ...(cat?.help ? { about: cat.help } : {}),
      actions: verbs.map((v) => ({ verb: v, help: actionAbout(v) })),
      styles: stylesNote(block).trim(),
      text: firstLine(block.toString()),
    };
  }

  return {
    info,
    aboutOf,
    load,
    setRoot,
    rootOf,
    rootsOf,
    isLoose,
    looseOf,
    refreshParked,
    placeLoose,
    watchRoot,
    fromModel: toBlockly,
    foldOrUnfold,
    save,
    toModel,
    getData,
    setData,
    firstLine,
    TOOLBOX,
    QUERY_TOOLBOX,
    queryToBlocks,
    blocksToQuery,
    formatQuery,
    pillKind,
    pillTextOf: textOf,
    MENU,
    setFails,
    setTrueWhen,
    TRUE_WHEN,
    tablePreview,
    encodeRows,
    showTable,
    showRefTable,
    showFlowExtras,
    enableNesting,
    refKey,
    decodeRows,
  };
})();
