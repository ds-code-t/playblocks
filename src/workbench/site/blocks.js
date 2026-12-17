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
    using: 25,
    table: 330,
    lock: 0,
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
      type: 'pb_using',
      message0: 'using the %1 Profile:',
      args0: [{ type: 'field_input', name: 'NAME', text: 'admin' }],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.using,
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
      // No else until one is asked for (right-click ▸ Add an else): an if is not forced to have one.
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.if,
      extensions: ['pb_if_starts_true', 'pb_if_form'],
    },
    {
      type: 'pb_log',
      message0: '%1 %2 %3 %4 %5 %6',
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
        { type: 'field_label', name: 'DONE_L', text: 'when done' },
        { type: 'field_input', name: 'DONE', text: '' },
        { type: 'field_label', name: 'FAILED_L', text: 'when it fails' },
        { type: 'field_input', name: 'FAILED', text: '' },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.log,
      extensions: ['pb_log_ends'],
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
    pb_using:
      'A profile around steps: its words, types and settings hold for the steps inside only. Click its head to see the profile on the right.',
    pb_log:
      'A log block: steps inside it, a message when it starts, one when it finishes and one if it fails; the type picks a level, or "container" (no messages: it holds steps and passes its settings to them). It gives back true or false. Right-click: "if it fails", Settings…',
    pb_table:
      'A table saved by the normal save rules (each row one entry). A blank cell saves nothing; null and empty text are special values. Right-click: Edit table…',
  };
  for (const d of defs) if (!d.tooltip && BLOCK_HELP[d.type]) d.tooltip = BLOCK_HELP[d.type];
  // A new if block starts on "is true" (the false-values rule). An if
  // read from code keeps what the code says: no wrapper is "as written".
  // "When done" and "when it fails" are plain phrases that show once they say something: a new log
  // block reads as its message alone, and right-click ▸ Add… gives it either phrase.
  if (!B.Extensions.isRegistered?.('pb_log_ends'))
    B.Extensions.register('pb_log_ends', function () {
      this.showEnd_ = (name, on) => {
        for (const f of [name, `${name}_L`]) this.getField(f)?.setVisible(on);
        if (this.rendered) this.render();
      };
      this.setOnChange((e) => {
        if (e.type !== B.Events.BLOCK_CHANGE || e.blockId !== this.id) return;
        if ((e.name === 'DONE' || e.name === 'FAILED') && !e.newValue) this.showEnd_(e.name, false);
      });
      setTimeout(() => {
        if (this.isDisposed?.() || !this.workspace) return;
        for (const n of ['DONE', 'FAILED']) this.showEnd_(n, !!this.getFieldValue(n));
      });
    });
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
  // The if block's else is there only when asked for; it is saved with the block.
  {
    const base = B.Blocks.pb_if;
    B.Blocks.pb_if = {
      ...base,
      addElse_() {
        if (!this.getInput('ELSE')) this.appendStatementInput('ELSE').appendField('else');
      },
      removeElse_() {
        if (this.getInput('ELSE') && !this.getInputTargetBlock('ELSE')) this.removeInput('ELSE');
      },
      saveExtraState() {
        return { else: !!this.getInput('ELSE') };
      },
      loadExtraState(st) {
        if (st?.else) this.addElse_();
      },
    };
  }

  // The log block's "when done:" and "when it fails:" with a colon hold steps to run then (a C under
  // the block); without, they are messages. One or the other for each moment, saved with the block.
  {
    const base = B.Blocks.pb_log;
    const HELD = { DONE: 'when done:', FAILED: 'when it fails:' };
    B.Blocks.pb_log = {
      ...base,
      /** Add the C for steps; `asked`: a person's edit, one undoable change. */
      addHeld_(name, asked = false) {
        if (this.getInput(`${name}_STEPS`)) return;
        const was = asked ? JSON.stringify(this.saveExtraState()) : '';
        this.setFieldValue('', name);
        this.showEnd_?.(name, false);
        this.appendStatementInput(`${name}_STEPS`).appendField(HELD[name]);
        // When done comes before when it fails.
        if (name === 'DONE' && this.getInput('FAILED_STEPS'))
          this.moveInputBefore('DONE_STEPS', 'FAILED_STEPS');
        if (asked) {
          B.Events.fire(
            new B.Events.BlockChange(this, 'mutation', null, was, JSON.stringify(this.saveExtraState())),
          );
          if (this.rendered) this.render();
        }
      },
      removeHeld_(name) {
        if (this.getInput(`${name}_STEPS`) && !this.getInputTargetBlock(`${name}_STEPS`))
          this.removeInput(`${name}_STEPS`);
      },
      saveExtraState() {
        const done = !!this.getInput('DONE_STEPS');
        const failed = !!this.getInput('FAILED_STEPS');
        return done || failed ? { ...(done ? { done } : {}), ...(failed ? { failed } : {}) } : null;
      },
      loadExtraState(st) {
        if (st?.done) this.addHeld_('DONE');
        if (st?.failed) this.addHeld_('FAILED');
      },
    };
  }

  // ---- what the grammar's words mean (phrases.schema), for block info and the add-step picker ----
  // A step is a line of phrase blocks (sentence.js); its words come from the grammar's own schema.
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
    const direct = aboutOf(verb);
    if (direct) return direct;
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
  const svg = (body) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`)}`;
  const PLUS_SVG = svg(
    '<circle cx="8" cy="8" r="7" fill="#fff" opacity=".85"/><path d="M8 4v8M4 8h8" stroke="#2e7d32" stroke-width="2"/>',
  );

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
  /**
   * The lock block: the steps inside hold a lock on a key (a host, a login, the machine: any value,
   * a template worked out). Everyone with the same key shares one pool of slots.
   */
  B.Blocks.pb_lock = {
    init() {
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour('#8d6e63');
      this.setTooltip(
        'A lock around steps: everyone who works out the same key shares one pool. Slots: how many at once (1: one at a time); gap: at least this many ms between two entries; weight: how many slots these steps take.',
      );
      const num = (v) => {
        const n = Number(v);
        return v === '' ? '' : Number.isFinite(n) && n >= 0 ? String(n) : null;
      };
      this.appendDummyInput('HEAD')
        .appendField('lock on')
        .appendField(new B.FieldTextInput('{{$PAGE.host}}'), 'KEY')
        .appendField('slots')
        .appendField(new B.FieldTextInput('1', num), 'SLOTS')
        .appendField('gap ms')
        .appendField(new B.FieldTextInput('', num), 'GAP')
        .appendField('weight')
        .appendField(new B.FieldTextInput('', num), 'WEIGHT');
      this.appendStatementInput('BODY');
    },
  };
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
        'Run a flow (by its name, wherever it is defined, or a path: flows/x.ts > Name), a test (tests/a.spec.ts > its title, as its own run), ' +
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
          // A key passed under its own name is written short, as JavaScript writes it: { name }.
          if (v) parts.push(v === this.keys_[k] ? v : `${this.keys_[k]}: ${v}`);
        }
        // No keys: as the file had it, an empty map or nothing.
        return parts.length ? `{ ${parts.join(', ')} }` : this.args0_?.trim() === '{}' ? '{}' : '';
      }
      const out = [];
      for (let k = 0; this.getField(`A${k}`); k++) out.push(this.getFieldValue(`A${k}`));
      while (out.length && !out.at(-1).trim()) out.pop();
      return out.join(', ');
    },
    setCall_(name, args, params, saveAs, map) {
      this.args0_ = args;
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
  // ---- a definition as blocks (GUI plan W7, Dan 2026-12-14 2:16 PM; every part, 2026-12-16) ----
  // An element type is one block: its name on top, then one block per part it has (what it is, its
  // names, how it is found, each state, each comparison word, how a relation reads for it, each verb
  // done its way, what it takes …), then its variants nested inside, each collapsed to one line. A
  // variant is the same: a name, its parts (its find rule, a reference, when or unless it applies)
  // and its own variants. A part is added from the type's or variant's right-click menu, which
  // offers only the parts not there yet, and taken off with Delete. A query part holds query blocks.
  const DEF_COLOUR = '#7a5c2e';
  const VARIANT_COLOUR = '#9a7a44';
  const PART_COLOUR = '#8c6d3f';
  /**
   * The parts of a type or a variant: what each says, how it is drawn, and where it is stored.
   * kind: text (one value), list (each value its own block), csv (a list in one field), query (query
   * blocks), map-query (a key and a query per block), map-choice, choice, number, fixed (present or
   * not), flag (true when present), verb (a verb and its lines). on: type, variant or both.
   */
  const TYPE_PARTS = [
    { id: 'about', label: 'what it is', kind: 'text', key: 'about', on: 'type' },
    { id: 'example', label: 'an example step', kind: 'text', key: 'example', on: 'type' },
    { id: 'alias', label: 'also called', kind: 'list', key: 'aliases', on: 'type' },
    { id: 'plural', label: 'more than one is called', kind: 'text', key: 'plural', on: 'type' },
    { id: 'find', label: 'found on the page by', kind: 'query', key: 'query', on: 'both' },
    { id: 'roles', label: 'found by the roles', kind: 'csv', key: 'roles', on: 'both' },
    { id: 'css', label: 'found by the CSS selector', kind: 'text', key: 'css', on: 'both' },
    {
      id: 'unrestricted',
      label: 'outside human mode, also found by',
      kind: 'query',
      key: 'unrestricted',
      on: 'type',
    },
    { id: 'usual', label: 'is found as PlayBlocks finds the', kind: 'text', key: 'usual', on: 'variant' },
    { id: 'ref', label: 'uses the find rule of', kind: 'text', key: 'ref', on: 'variant' },
    { id: 'when', label: 'only where this is on the page', kind: 'query', key: 'when', on: 'variant' },
    {
      id: 'unless',
      label: 'only where this is not on the page',
      kind: 'query',
      key: 'unless',
      on: 'variant',
    },
    { id: 'keep', label: 'keeping only what also matches', kind: 'query', key: 'keep', on: 'both' },
    { id: 'where', label: 'looks', kind: 'choice', key: 'where', values: ['here', 'anywhere'], on: 'type' },
    { id: 'state', label: 'it is', kind: 'map-query', key: 'states', after: 'when it matches', on: 'both' },
    {
      id: 'word',
      label: 'quoted words it',
      kind: 'map-query',
      key: 'words',
      keys: ['is', 'contains', 'starts', 'ends', 'matches'],
      after: 'are found by',
      on: 'both',
    },
    {
      id: 'of',
      label: 'a',
      kind: 'map-choice',
      key: 'of',
      after: 'is one of it by',
      values: [
        ['its label', 'builtin:label'],
        ['the column header above it', 'builtin:header'],
        ['being inside it', 'in'],
      ],
      on: 'both',
    },
    {
      id: 'in',
      label: 'what it opens is in it too',
      kind: 'fixed',
      key: 'relations.in',
      value: 'opens',
      on: 'both',
    },
    {
      id: 'near',
      label: 'near it means within',
      kind: 'number',
      key: 'relations.near',
      after: 'pixels',
      on: 'both',
    },
    { id: 'verb', label: 'to', kind: 'verb', key: 'verbs', on: 'both' },
    { id: 'content', label: 'its content is its', kind: 'text', key: 'content', on: 'type' },
    { id: 'default', label: 'saved, it gives its', kind: 'text', key: 'defaultValue', on: 'type' },
    { id: 'routes', label: 'quoted words reach it by', kind: 'csv', key: 'routes', on: 'both' },
    {
      id: 'acceptsStates',
      label: 'takes only the states',
      kind: 'csv',
      pick: 'states',
      key: 'accepts.states',
      on: 'type',
    },
    {
      id: 'acceptsVerbs',
      label: 'takes only the verbs',
      kind: 'csv',
      pick: 'verbs',
      key: 'accepts.verbs',
      on: 'type',
    },
    {
      id: 'mouse',
      label: 'the mouse goes to it',
      kind: 'choice',
      key: 'mousePath',
      values: ['straight', 'horizontal', 'vertical'],
      on: 'both',
    },
    {
      id: 'waitFor',
      label: 'waiting for it waits until it',
      kind: 'choice',
      key: 'waitFor',
      values: ['appears', 'gone'],
      on: 'type',
    },
    { id: 'hidden', label: 'names a person cannot see count', kind: 'flag', key: 'hiddenNames', on: 'both' },
    { id: 'movable', label: 'it can move to another container', kind: 'flag', key: 'movable', on: 'both' },
    { id: 'wordless', label: 'it has no words of its own', kind: 'flag', key: 'wordless', on: 'type' },
    { id: 'look', label: 'named by its look:', kind: 'text', key: 'look', on: 'type' },
    {
      id: 'severity',
      label: 'it stands for',
      kind: 'choice',
      key: 'severity',
      values: ['error', 'warning', 'info', 'success'],
      on: 'type',
    },
    {
      id: 'textOnly',
      label: 'found by its text alone, whatever element holds it',
      kind: 'flag',
      key: 'textOnly',
      on: 'type',
    },
    {
      id: 'columnOnly',
      label: 'named only through a column header',
      kind: 'flag',
      key: 'columnOnly',
      on: 'type',
    },
    { id: 'data', label: 'found inside a value, never on the page', kind: 'flag', key: 'data', on: 'type' },
    {
      id: 'formsConfirmed',
      label: 'its word forms are confirmed by a person',
      kind: 'flag',
      key: 'formsConfirmed',
      on: 'type',
    },
    { id: 'lookToken', label: 'its look shows by the class', kind: 'list', key: 'lookTokens', on: 'type' },
    {
      id: 'fingerprint',
      label: 'it is drawn with the path fingerprint',
      kind: 'list',
      key: 'fingerprints',
      on: 'type',
    },
  ];
  /** Keys a definition keeps that no part draws: bookkeeping, shown in the editor's header. */
  const DEF_META = ['name', 'variants', 'parked', 'copied', 'pack', 'version', 'narrowedTo'];
  /**
   * A list of words picked from the menus' own (a type's accepts): a click opens a check box per
   * word the menus offer; the value stays the words, comma-separated.
   */
  const PICKS = {
    states: () => [...(schema().grammar?.state ?? [])].map((w) => [w, w]),
    verbs: () =>
      (schema().verbs ?? []).map((v) => [
        v.verb,
        `${v.verb}${v.words?.[0] && v.words[0] !== v.verb ? ` (${v.words[0]})` : ''}`,
      ]),
  };
  class ChecklistField extends B.FieldTextInput {
    constructor(pick) {
      super('');
      this.pick_ = pick;
    }
    showEditor_() {
      const now = new Set(
        String(this.getValue() ?? '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      );
      const box = document.createElement('div');
      box.className = 'pb-checklist';
      const put = () => this.setValue([...now].join(', '));
      const seen = new Set();
      for (const [w, label] of PICKS[this.pick_]?.() ?? []) {
        if (seen.has(w)) continue;
        seen.add(w);
        const l = document.createElement('label');
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.value = w;
        c.checked = now.has(w);
        c.onchange = () => {
          if (c.checked) now.add(w);
          else now.delete(w);
          put();
        };
        l.append(c, ` ${label}`);
        box.append(l);
      }
      // A word written by hand that the menus do not offer stays, ticked.
      for (const w of now)
        if (!seen.has(w)) {
          const l = document.createElement('label');
          l.className = 'other';
          const c = document.createElement('input');
          c.type = 'checkbox';
          c.checked = true;
          c.onchange = () => {
            if (c.checked) now.add(w);
            else now.delete(w);
            put();
          };
          l.append(c, ` ${w}`);
          box.append(l);
        }
      const r = this.getSvgRoot()?.getBoundingClientRect();
      box.style.left = `${Math.round(r?.left ?? 0)}px`;
      box.style.top = `${Math.round((r?.bottom ?? 0) + 4)}px`;
      document.body.append(box);
      const close = (e) => {
        if (box.contains(e.target)) return;
        box.remove();
        document.removeEventListener('pointerdown', close, true);
      };
      setTimeout(() => document.addEventListener('pointerdown', close, true));
    }
  }
  const partBlock = (p) => ({
    init() {
      this.setPreviousStatement(true, 'pb_part');
      this.setNextStatement(true, 'pb_part');
      this.setColour(PART_COLOUR);
      this.setInputsInline(true);
      this.setTooltip(`${p.label}${p.after ? ` … ${p.after}` : ''} (${p.key})`);
      const row = this.appendDummyInput('ROW').appendField(p.label);
      switch (p.kind) {
        case 'text':
        case 'list':
          row.appendField(new B.FieldTextInput(''), 'V');
          break;
        case 'csv':
          row.appendField(p.pick ? new ChecklistField(p.pick) : new B.FieldTextInput(''), 'V');
          break;
        case 'number':
          row.appendField(new B.FieldNumber(0, 0), 'V');
          break;
        case 'map-number':
          row.appendField(new B.FieldTextInput('hour'), 'K');
          row.appendField(p.after);
          row.appendField(new B.FieldNumber(1, 0), 'V');
          break;
        case 'choice':
          row.appendField(new B.FieldDropdown(p.values.map((v) => [v, v])), 'V');
          break;
        case 'map-query':
          row.appendField(
            p.keys ? new B.FieldDropdown(p.keys.map((k) => [k, k])) : new B.FieldTextInput('checked'),
            'K',
          );
          break;
        case 'map-choice':
          row.appendField(new B.FieldTextInput('label'), 'K');
          row.appendField(p.after);
          row.appendField(new B.FieldDropdown(p.values), 'V');
          break;
        case 'verb':
          row.appendField(new B.FieldTextInput('click'), 'K').appendField('it:');
          break;
      }
      if (p.kind === 'query' || p.kind === 'map-query')
        this.appendValueInput('Q')
          .setCheck('Q')
          .appendField(p.kind === 'map-query' ? p.after : '');
      if (p.kind === 'number' || p.kind === 'text' || p.kind === 'csv')
        if (p.after && p.kind !== 'map-choice') row.appendField(p.after);
      if (p.kind === 'verb') {
        this.setInputsInline(false);
        this.appendStatementInput('LINES').setCheck('pb_wayline');
      }
    },
    ...(p.kind === 'verb'
      ? {
          customContextMenu(options) {
            if (this.workspace.options.readOnly) return;
            options.push({
              text: 'Add a line',
              enabled: true,
              callback: () => window.pbDefEditor?.addLine(this),
            });
          },
        }
      : {}),
  });
  /** How a part is offered in Add a part…, where its own words alone would not say what it is. */
  const PART_MENU = {
    where: 'where it looks: here, or anywhere on the page',
    state: 'a state: how it shows it is checked, selected …',
    word: 'a comparison word: how quoted words find it',
    of: 'a part of it (of): how a Label or a Header belongs to it',
    verb: 'a verb done its own way: the steps it runs',
    in: 'in: what it opens is in it too',
    near: 'near: how close counts, in pixels',
  };
  for (const p of TYPE_PARTS) {
    if (PART_MENU[p.id]) p.menu = PART_MENU[p.id];
    p.block = `pd_${p.id}`;
    B.Blocks[p.block] = partBlock(p);
  }
  /**
   * A value type's parts a file can hold (its pattern, check, what it is a variant of, examples); what
   * only code can say (how it reads, writes and compares values, its tolerance and units) is listed
   * read only on the block, with where it is written.
   */
  const VALUE_PARTS = [
    { id: 'about', label: 'what it is', kind: 'text', key: 'about', on: 'value' },
    { id: 'of', label: 'a variant of the value type', kind: 'text', key: 'of', on: 'value' },
    { id: 'pattern', label: 'found in text by the pattern', kind: 'text', key: 'pattern', on: 'value' },
    { id: 'flags', label: 'the pattern’s flags', kind: 'text', key: 'flags', on: 'value' },
    { id: 'mustMatch', label: 'and the whole value must match', kind: 'text', key: 'mustMatch', on: 'value' },
    { id: 'example', label: 'an example', kind: 'list', key: 'examples', on: 'value' },
    {
      id: 'readsAs',
      label: 'its match reads as its parent’s writing',
      kind: 'text',
      key: 'readsAs',
      on: 'value',
      menu: 'how it reads as the type it is a variant of ("$2 $1")',
    },
    {
      id: 'tolerance',
      label: 'two values within',
      kind: 'number',
      key: 'tolerance',
      after: 'of each other are equal',
      on: 'value',
    },
    { id: 'step', label: 'it compares at a precision of', kind: 'number', key: 'step', on: 'value' },
    {
      id: 'nearFraction',
      label: '"about" allows a share of',
      kind: 'number',
      key: 'near.fraction',
      after: 'of the value',
      on: 'value',
    },
    { id: 'nearBy', label: '"about" allows at least', kind: 'number', key: 'near.by', on: 'value' },
    { id: 'unit', label: 'a bare number of it is in', kind: 'text', key: 'unit', on: 'value' },
    {
      id: 'units',
      label: 'one',
      kind: 'map-number',
      key: 'units',
      after: 'is',
      on: 'value',
      menu: 'a unit: its word and its size on the plain scale',
    },
  ];
  for (const p of VALUE_PARTS) {
    p.block = `pv_${p.id}`;
    B.Blocks[p.block] = partBlock(p);
  }
  B.Blocks.pb_valuetypedef = {
    init() {
      this.setColour('#5b7a8c');
      this.setTooltip(
        'A value type: how a value of it is found in text and checked, and what it is a variant of. How it reads, writes and compares values is code, listed here read only.',
      );
      this.appendDummyInput('T')
        .appendField('Value type')
        .appendField(new B.FieldTextInput(''), 'NAME')
        .appendField(new B.FieldLabel('', 'pb-readonly'), 'META');
      this.appendStatementInput('PARTS').setCheck('pb_part');
      this.appendDummyInput('CODE').appendField(new B.FieldLabel('', 'pb-readonly'), 'CODE');
      this.setDeletable(false);
      this.setMovable(false);
    },
    customContextMenu(options) {
      if (this.workspace.options.readOnly || !window.pbDefEditor?.addPart) return;
      options.push({ text: 'Add a part…', enabled: true, callback: () => window.pbDefEditor.addPart(this) });
    },
  };
  // One line of a verb done a type's way: a step sentence, `it` the element, {{value}} what was typed.
  B.Blocks.pb_wayline = {
    init() {
      this.setPreviousStatement(true, 'pb_wayline');
      this.setNextStatement(true, 'pb_wayline');
      this.setColour(140);
      this.appendDummyInput().appendField(new B.FieldTextInput('click it'), 'S');
      this.setTooltip(
        'A step: "it" is the element, {{value}} what the step typed or chose; "run <key>" runs a flow; "usual" does it the usual way. Read by the grammar when saved.',
      );
    },
  };
  // A part no block draws yet: kept as it is in the file, shown read only (principle 14).
  B.Blocks.pd_kept = {
    init() {
      this.setPreviousStatement(true, 'pb_part');
      this.setNextStatement(true, 'pb_part');
      this.setColour('#8a8f9c');
      this.appendDummyInput()
        .appendField('kept as it is:')
        .appendField(new B.FieldLabel(''), 'K')
        .appendField(new B.FieldLabel('', 'pb-readonly'), 'V');
      this.setTooltip('A part of the definition the editor does not draw: written back exactly as it is.');
    },
  };
  B.Blocks.pb_typedef = {
    init() {
      this.setColour(DEF_COLOUR);
      this.setTooltip(
        'An element type: its parts (right-click › Add a part…) and its variants. Saved whole; checked so every type still resolves and every verb line reads.',
      );
      this.appendDummyInput('T')
        .appendField('Element type')
        .appendField(new B.FieldLabel(''), 'NAME')
        .appendField(new B.FieldLabel('', 'pb-readonly'), 'META');
      this.appendStatementInput('PARTS').setCheck('pb_part');
      this.appendStatementInput('VARIANTS')
        .setCheck('pb_variant')
        .appendField('variants')
        .appendField(new B.FieldLabel(''), 'NOVAR');
      this.setDeletable(false);
      this.setMovable(false);
    },
    customContextMenu(options) {
      addPartItems(this, options);
    },
  };
  /** Right-click on a type or a variant: a part, or a variant at the end of its variants. */
  function addPartItems(block, options) {
    if (block.workspace.options.readOnly || !window.pbDefEditor?.addVariant) return;
    options.push({ text: 'Add a part…', enabled: true, callback: () => window.pbDefEditor.addPart(block) });
    options.push({
      text: 'Add a variant',
      enabled: true,
      callback: () => window.pbDefEditor.addVariant(block),
    });
  }
  // One entry of the registry of definitions, as the profile editor opens it: read only, its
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
      this.setColour(VARIANT_COLOUR);
      this.setTooltip(
        'A variant: accepted wherever its type is, and only stricter. Its find rule tells its elements; every other part it has is its own for them.',
      );
      this.appendDummyInput('T').appendField('variant').appendField(new B.FieldTextInput(''), 'NAME');
      this.appendStatementInput('PARTS').setCheck('pb_part');
      this.appendStatementInput('VARIANTS')
        .setCheck('pb_variant')
        .appendField('its variants')
        .appendField(new B.FieldLabel(''), 'NOVAR');
      this.setPreviousStatement(true, 'pb_variant');
      this.setNextStatement(true, 'pb_variant');
    },
    /** Folded to one line: its name and how it is found. */
    toString(max) {
      const name = this.getFieldValue('NAME') || 'variant';
      const parts = [];
      for (let p = this.getInputTargetBlock('PARTS'); p; p = p.getNextBlock())
        if (/^pd_(find|ref|usual|when|unless|css|roles)$/.test(p.type))
          parts.push(p.toString().replace(/\s+\?/g, ''));
      const n = [];
      for (let v = this.getInputTargetBlock('VARIANTS'); v; v = v.getNextBlock()) n.push(v);
      const text = `variant ${name}${parts.length ? `: ${parts.join(', ')}` : ''}${n.length ? ` (+${n.length} variants)` : ''}`;
      return max && text.length > max ? `${text.slice(0, max - 1)}…` : text;
    },
    customContextMenu(options) {
      addPartItems(this, options);
      const ref = window.pbDefEditor?.refOf?.(this);
      if (ref)
        options.push({
          text: `Open ${ref}`,
          enabled: true,
          callback: () => window.pbDefEditor?.openRef(ref),
        });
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
  // A profile's collection, as the definition editor opens a profile or a kind: read only, one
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
        if (window.pbSentence?.isPhrase(b) && !b.getParent()) window.pbSentence.dropLoose(b);
        else if (b?.outputConnection && !b.getParent() && rootsOf(ws).length && !opts.keepsLoose) {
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
    // Called a moment after the block is made: the work area may have been cleared since.
    if (b.type !== 'pb_flow' || b.isDisposed?.() || b.disposed) return;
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

  /** The head a profile wrapper says, from the profile's name. */
  const usingHead = (name) => `using the "${name}" Profile`;
  /** A container with a named profile and nothing else of its own is the profile wrapper. */
  const usingOf = (m) =>
    m.kind === 'log' &&
    m.type === 'container' &&
    !!m.profileName &&
    m.message === usingHead(m.profileName) &&
    !m.done &&
    !m.failed &&
    !m.doneSteps &&
    !m.failedSteps &&
    !m.settings &&
    !m.table &&
    !m.screenshot &&
    !m.ifItFails &&
    !m.name &&
    !m.saveAs;
  /** Model block -> Blockly block (recursively). */
  function toBlockly(ws, m) {
    const phrase = m.kind === 'step' && m.phrase;
    // A sentence that is one run or call phrase opens as the run block.
    const one = phrase && phrase.actions?.length === 1 ? phrase.actions[0] : undefined;
    const runner = one && ((one.verb === 'run' && !one.atEnd) || one.verb === 'call') ? one : undefined;
    // A sentence the grammar reads is a line of phrase blocks, cut by the grammar's own reading.
    const type = runner
      ? 'pb_run'
      : m.kind === 'step' && m.pieces
        ? 'pb_line'
        : usingOf(m)
          ? 'pb_using'
          : `pb_${m.kind}`;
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
        if (type === 'pb_line') {
          window.pbSentence.fromModel(b, m);
          if (m.hood) extra.hood = m.hood;
          if (m.phrase) extra.phrase = m.phrase;
          extra.sentence = m.sentence;
          extra.saveAs = m.saveAs;
          if (m.params) extra.params = m.params;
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
      case 'lock':
        b.setFieldValue(m.key, 'KEY');
        b.setFieldValue(m.slots === undefined ? '' : String(m.slots), 'SLOTS');
        b.setFieldValue(m.gap === undefined ? '' : String(m.gap), 'GAP');
        b.setFieldValue(m.weight === undefined ? '' : String(m.weight), 'WEIGHT');
        if (m.saveAs) extra.saveAs = m.saveAs;
        break;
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
        if (type === 'pb_using') {
          b.setFieldValue(m.profileName, 'NAME');
          break;
        }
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
    if (m.kind === 'if' && m.else) {
      b.addElse_();
      connectList(ws, b.getInput('ELSE').connection, m.else);
    }
    for (const [name, list] of [
      ['DONE', m.doneSteps],
      ['FAILED', m.failedSteps],
    ])
      if (m.kind === 'log' && list && b.addHeld_) {
        b.addHeld_(name);
        connectList(ws, b.getInput(`${name}_STEPS`).connection, list);
      }
    if (m.kind === 'if' && m.form) {
      b.appendStatementInput('QUESTION').appendField('when these work');
      b.moveInputBefore('QUESTION', 'BODY');
      if (m.question?.length) connectList(ws, b.getInput('QUESTION').connection, m.question);
    }
    for (const d of b.getDescendants(false)) d.initSvg();
    // Every block is queued to draw: a phrase put into a line before the line drew is drawn too.
    for (const d of b.getDescendants(false)) d.queueRender?.();
    b.render();
    return b;
  }

  // ---- nesting under any step ----
  // Every step block is a plain line. While a block is dragged, each step opens a slot under it
  // (an upside-down L); a slot left empty when the drag ends closes again.
  const NESTABLE = new Set(['pb_line', 'pb_step', 'pb_run']);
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
    if (b.type === 'pb_line') return b.sentence_();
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
        // A step line takes nested steps only where its colon says so (its C is always there then).
        if (b.type === 'pb_line') continue;
        if (e.isStart) {
          if (!b.getInput('THEN')) {
            thenInput(b);
            b.render?.();
          }
        } else if (b.getInput('THEN') && !b.getInputTargetBlock('THEN')) {
          // A line that ends in an if, an else or `in …` keeps its C: the colon is its own.
          if (b.refresh_) b.refresh_();
          else b.removeInput('THEN');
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
    // Built, then joined from the last up: each join is at the top of a short stack, since joining at
    // the foot of a long one walks the whole stack (opening a long test grew with its square).
    const kids = (window.pbFused ? window.pbFused.fold(list) : list).map((m) => toBlockly(ws, m));
    for (let k = kids.length - 1; k > 0; k--) kids[k - 1].nextConnection.connect(kids[k].previousConnection);
    if (kids.length) conn.connect(kids[0].previousConnection);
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
      case 'pb_line':
        return keep({
          kind: 'step',
          sentence: b.sentence_(),
          // The blocks as they stand, so the line opens again as it was left (a test switched away from).
          pieces: window.pbSentence.piecesFromBlocks(b),
          // What the grammar read in the sentence as it was opened (until it is changed).
          ...(d.phrase && b.sentence_() === d.sentence ? { phrase: d.phrase } : {}),
          ...(d.hood ? { hood: d.hood } : {}),
          ...(d.saveAs ? { saveAs: d.saveAs } : {}),
          ...(d.ifItFails ? { ifItFails: d.ifItFails } : {}),
          ...(d.opts ? { opts: d.opts } : {}),
          ...(d.settings ? { settings: d.settings } : {}),
          ...(d.params ? { params: d.params } : {}),
          ...blockTable(d),
          ...(disabledOf(b) ? { skip: true } : {}),
          ...nestedFrom(b),
        });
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
          // What the file said of the call goes back as it was: its parameters and its one-map form.
          ...(b.params_ ? { params: b.params_ } : {}),
          ...(b.map_ ? { map: true } : {}),
          ...(f('SAVEAS') && !d.background ? { saveAs: f('SAVEAS') } : {}),
          ...(d.background ? { background: d.background } : {}),
        });
      case 'pb_loop':
        return keep({ kind: 'loop', keyword: f('KEYWORD'), head_: f('HEAD'), body: body() });
      case 'pb_lock': {
        const n = (name) => (f(name) === '' ? undefined : Number(f(name)));
        return keep({
          kind: 'lock',
          key: f('KEY'),
          ...(n('SLOTS') !== undefined ? { slots: n('SLOTS') } : {}),
          ...(n('GAP') !== undefined ? { gap: n('GAP') } : {}),
          ...(n('WEIGHT') !== undefined ? { weight: n('WEIGHT') } : {}),
          ...(d.saveAs ? { saveAs: d.saveAs } : {}),
          body: body(),
        });
      }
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
      case 'pb_using':
        return keep({
          kind: 'log',
          message: usingHead(f('NAME')),
          type: 'container',
          profileName: f('NAME'),
          ...(disabledOf(b) ? { skip: true } : {}),
          body: body(),
        });
      case 'pb_log':
        return keep({
          kind: 'log',
          message: f('MESSAGE'),
          ...(f('TYPE') !== 'log' ? { type: f('TYPE') } : {}),
          ...(d.screenshot ? { screenshot: true } : {}),
          ...(d.settings ? { settings: d.settings } : {}),
          ...blockTable(d),
          ...(b.getInput('DONE_STEPS')
            ? { doneSteps: listFrom(b.getInputTargetBlock('DONE_STEPS')) }
            : f('DONE')
              ? { done: f('DONE') }
              : {}),
          ...(b.getInput('FAILED_STEPS')
            ? { failedSteps: listFrom(b.getInputTargetBlock('FAILED_STEPS')) }
            : f('FAILED')
              ? { failed: f('FAILED') }
              : {}),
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
        if (b.getInput('ELSE')) m.else = listFrom(elseFirst);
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
    return {
      blocks: [...header, ...tops.flatMap((t) => (isLoose(ws, t) ? [parkedModel(t)] : listFrom(t)))],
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
  /** The kinds of query operand, from the library's one table (phrases.schema). */
  const KINDS = () =>
    (schema().queryOperands ?? []).map((k) => ({ ...k, re: new RegExp(k.pattern, k.flags) }));
  /** An operand's kind, as the engines read it: the first whose pattern matches, else an element. */
  const operandKind = (src) => {
    const all = KINDS();
    return all.find((k) => k.re.test(String(src).trim())) ?? all.find((k) => k.kind === 'desc');
  };
  /** As the runner reads a slot's text: written as a query (an operand of a kind, or operators), else CSS. */
  const looksLikeQuery = (text) => {
    const s = String(text).trim();
    return operandKind(s)?.kind !== 'desc' || /^\(|\s(AND|OR|NOT)\s|>>/.test(s);
  };
  const opOfSrc = (src) => {
    const k = operandKind(src);
    if (!k || k.kind === 'desc') return ['desc', src];
    // An XPath written bare, or with its engine named, keeps all of it.
    return [k.kind, k.prefix && src.startsWith(k.prefix) ? src.slice(k.prefix.length) : src];
  };
  // A part inside a query is selectable but not dragged out of it (queryparts.js).
  const keepInQuery = window.pbQueryParts.keepInQuery;
  /**
   * The right-click of every query block: wrap it in all of, any of, NOT or "inside" (it becomes the
   * first part of the new block), and on all of and any of, add another part or take an empty one off.
   */
  function queryMenu(block, options) {
    if (block.workspace.options.readOnly || block.isInFlyout) return;
    const wrap = (type, input) => {
      const ws = block.workspace;
      const up = block.outputConnection.targetConnection;
      const w = ws.newBlock(type);
      w.initSvg();
      w.render();
      if (up) {
        block.unplug();
        up.connect(w.outputConnection);
      } else {
        const xy = block.getRelativeToSurfaceXY();
        w.moveTo(xy);
      }
      w.getInput(input).connection.connect(block.outputConnection);
      window.pbQueryParts.keepAll(ws);
      w.select?.();
    };
    options.push(
      { text: 'Wrap in all of (AND)', enabled: true, callback: () => wrap('q_and', 'X0') },
      { text: 'Wrap in any of (OR)', enabled: true, callback: () => wrap('q_or', 'X0') },
      { text: 'Wrap in NOT', enabled: true, callback: () => wrap('q_not', 'X') },
      {
        text: 'Wrap: look inside what this finds (>>)',
        enabled: true,
        callback: () => wrap('q_within', 'SCOPE'),
      },
    );
    if (block.type === 'q_and' || block.type === 'q_or') {
      options.push({
        text: 'Add another part',
        enabled: true,
        callback: () => {
          block.count_++;
          block.updateShape_();
        },
      });
      const last = block.count_ - 1;
      options.push({
        text: 'Take off the last empty part',
        enabled: block.count_ > 2 && !block.getInputTargetBlock(`X${last}`),
        callback: () => {
          block.count_--;
          block.updateShape_();
        },
      });
    }
  }
  B.Blocks.q_op = {
    onchange: keepInQuery,
    customContextMenu(options) {
      queryMenu(this, options);
    },
    init() {
      this.appendDummyInput()
        .appendField(new B.FieldDropdown(() => KINDS().map((k) => [k.label, k.kind])), 'KIND')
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
    customContextMenu(options) {
      queryMenu(this, options);
    },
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
    customContextMenu(options) {
      queryMenu(this, options);
    },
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
    customContextMenu(options) {
      queryMenu(this, options);
    },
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
        const p = KINDS().find((x) => x.kind === k)?.prefix ?? '';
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

  /**
   * What a block is, for Block info: a short line for the hover tooltip (with what its first word
   * is, from the registry), and the details under the profile's tree. From the block
   * catalog, the registry's explanation of each action's word, and the style dictionary.
   */
  function info(block) {
    const cat = window.pbBlockCatalog?.blocks.find((x) => x.type === block.type);
    const name = cat?.name ?? block.type.replace(/^pb_/, '');
    // A step's verbs: the first word of each action phrase in it.
    const verbs = (block.type === 'pb_line' ? block.getDescendants(true) : [block])
      .filter((d) => d.type === 'sb_do')
      .map((d) => String(d.getFieldValue('W0') ?? '').trim())
      .filter(Boolean);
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
    QUERY_TOOLBOX,
    TYPE_PARTS,
    VALUE_PARTS,
    DEF_META,
    queryToBlocks,
    blocksToQuery,
    formatQuery,
    pillKind,
    pillTextOf: textOf,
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
    operandKind,
    looksLikeQuery,
  };
})();
