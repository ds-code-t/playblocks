/* Blockly blocks for the PlayBlocks shape, and conversion between spec blocks (the
   model from spec.open) and the Blockly workspace. Each Blockly block keeps the parts of
   the model it does not show (original text, signature) in block.data, so blocks that
   were not edited are saved back exactly as they were. */
window.pbBlocks = (() => {
  const B = Blockly;
  /** The colour of a block of the catalog, from the role the program gives it. */
  const roleOf = (type) => window.pbRole.ofBlock(type);
  const role = (id) => window.pbRole(id);
  /**
   * The table of structures the program serves (tables.js): each block of the spec shape with its
   * parts. A block's help, its menus' choices and the text of a new block's fields are read here.
   */
  const structures = () => window.pbStructures ?? [];
  const structureOf = (type) => structures().find((x) => x.block === type);
  /** The blocks whose structure has a part: a sentence, settings, a table … */
  const withPart = (key) =>
    structures()
      .filter((x) => x.block && x.parts.some((p) => p.key === key))
      .map((x) => x.block);
  /** What a block of the catalog is: its help. */
  const helpOf = (type) => window.pbBlockCatalog.blocks.find((b) => b.type === type)?.help ?? '';
  /** The part a block's field shows. */
  const partAt = (type, field) => structureOf(type).parts.find((p) => p.field === field);
  /** A part's own choices as a menu's rows. */
  const choicesAt = (type, field) => partAt(type, field).choices.map((c) => [c.label, c.value]);
  /**
   * A block's title is never blank: the comment above the code, else the function's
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

  /**
   * What the program serves for the blocks' menus (phrases.schema), each as [label, value] rows:
   * the forms of the condition block, what a log block is, the places a save may name after the
   * place left unwritten, what a repeat block's slot may be, and the units of a span of time.
   */
  const SERVED = {
    ifForms: () => (schema().ifForms ?? []).map((f) => [f.word, f.form]),
    logTypes: () => (schema().logTypes ?? []).map((t) => [t.words, t.type]),
    savePlaces: () => [['(default)', ''], ...(schema().savePlaces ?? []).map((w) => [w, w])],
    repeatSlots: () => repeatSlots().map((x) => [x.words, x.slot]),
    timeUnits: () => (schema().timeUnits ?? []).map((u) => [u.many, String(u.ms)]),
  };
  /**
   * A dropdown of rows the program serves. It keeps any value it is given and shows it as written,
   * so a block holds what its file says even when the menus in force do not offer it.
   */
  class ServedDropdown extends B.FieldDropdown {
    constructor(rows, validator) {
      super(function () {
        const list = [...rows()];
        for (const v of [this.given_, this.getValue?.()])
          if (typeof v === 'string' && !list.some((o) => o[1] === v)) list.push([v, v]);
        // A menu is never empty: before the schema arrives it holds one blank row.
        return list.length ? list : [['', '']];
      }, validator);
    }
    static fromJson(o) {
      return new this(SERVED[o.rows]);
    }
    doClassValidation_(v) {
      if (typeof v !== 'string') return null;
      // The rows are made again with the value among them, so the field shows it.
      this.given_ = v;
      this.getOptions(false);
      return v;
    }
  }
  if (!B.registry.hasItem(B.registry.Type.FIELD, 'pb_served'))
    B.fieldRegistry.register('pb_served', ServedDropdown);
  /**
   * A block's field as its part says: a menu of its own choices, a menu the program serves (the
   * grammar's words of a set, or one of the library's forms), a tick, or text, with what a new block
   * shows in it.
   */
  const fieldOf = (type, name) => {
    const p = partAt(type, name);
    if (p.kind === 'choice') return { type: 'field_dropdown', name, options: choicesAt(type, name) };
    if (p.kind === 'words' || p.kind === 'form') return { type: 'pb_served', name, rows: p.words ?? p.forms };
    if (p.kind === 'flag') return { type: 'field_checkbox', name, checked: false };
    return { type: 'field_input', name, text: p.text ?? '' };
  };

  const defs = [
    {
      type: 'pb_test',
      message0: 'test %1 ( %2 )',
      args0: [fieldOf('pb_test', 'TITLE'), fieldOf('pb_test', 'FIXTURES')],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_test'),
    },
    {
      type: 'pb_describe',
      message0: 'describe %1',
      args0: [fieldOf('pb_describe', 'TITLE')],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_describe'),
    },
    {
      type: 'pb_step',
      message0: '%1 %2',
      args0: [fieldOf('pb_step', 'SENTENCE'), fieldOf('pb_step', 'SAVEAS')],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_step'),
    },
    {
      type: 'pb_group',
      message0: 'step %1 boxed %2',
      args0: [fieldOf('pb_group', 'TITLE'), fieldOf('pb_group', 'BOX')],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_group'),
    },
    {
      type: 'pb_using',
      message0: 'using the %1 Profile:',
      args0: [fieldOf('pb_using', 'NAME')],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_using'),
    },
    {
      type: 'pb_flow',
      // What it takes is a row for each input, under its head (flowblocks.js).
      message0: 'flow %1 %2 boxed %3 %4',
      args0: [
        fieldOf('pb_flow', 'NAME'),
        fieldOf('pb_flow', 'TITLE'),
        fieldOf('pb_flow', 'BOX'),
        { type: 'input_dummy', name: 'HEAD' },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_flow'),
    },
    {
      type: 'pb_loop',
      message0: '%1 ( %2 )',
      args0: [fieldOf('pb_loop', 'KEYWORD'), fieldOf('pb_loop', 'HEAD')],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_loop'),
    },
    {
      type: 'pb_if',
      // The one condition block: if asks a condition; try and verify ask whether
      // the steps in "when these work" work. The steps inside run on yes; else runs on no.
      message0: '%1 ( %2 )',
      args0: [fieldOf('pb_if', 'FORM'), fieldOf('pb_if', 'COND')],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      // No else until one is asked for (right-click ▸ Add an else): an if is not forced to have one.
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_if'),
      extensions: ['pb_if_starts_true', 'pb_if_form'],
    },
    {
      type: 'pb_log',
      message0: '%1 %2 %3 %4 %5 %6',
      args0: [
        fieldOf('pb_log', 'TYPE'),
        fieldOf('pb_log', 'MESSAGE'),
        { type: 'field_label', name: 'DONE_L', text: partAt('pb_log', 'DONE').label },
        fieldOf('pb_log', 'DONE'),
        { type: 'field_label', name: 'FAILED_L', text: partAt('pb_log', 'FAILED').label },
        fieldOf('pb_log', 'FAILED'),
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_log'),
      extensions: ['pb_log_ends'],
    },
    {
      type: 'pb_table',
      message0: 'save table as %1 %2 %3',
      args0: [
        fieldOf('pb_table', 'NAME'),
        fieldOf('pb_table', 'TO'),
        { type: 'field_label_serializable', name: 'PREVIEW', text: '' },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_table'),
    },
    {
      type: 'pb_data',
      message0: '%1 %2 %3',
      args0: [
        fieldOf('pb_data', 'FORMAT'),
        fieldOf('pb_data', 'NAME'),
        { type: 'field_label_serializable', name: 'PREVIEW', text: '{ }' },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_data'),
    },
    {
      type: 'pb_code',
      message0: '%1',
      args0: [{ type: 'field_label_serializable', name: 'PREVIEW', text: '// code' }],
      previousStatement: null,
      nextStatement: null,
      colour: roleOf('pb_code'),
    },
  ];
  // What each block is, from the block catalog (the hover's details read the same).
  for (const d of defs) d.tooltip = helpOf(d.type);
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
        if (e.name === 'DONE' || e.name === 'FAILED') this.showEnd_(e.name, !!e.newValue);
      });
      setTimeout(() => {
        if (this.isDisposed?.() || !this.workspace) return;
        for (const n of ['DONE', 'FAILED']) this.showEnd_(n, !!this.getFieldValue(n));
      });
    });
  if (!B.Extensions.isRegistered?.('pb_if_starts_true'))
    B.Extensions.register('pb_if_starts_true', function () {
      this.data = JSON.stringify({ trueWhen: 'isTrue' });
      dress(this);
    });
  // Switching the form: try and verify ask with steps (a "when these work" slot, the text naming
  // the question); if asks a condition. Each form keeps its own text when switched back.
  if (!B.Extensions.isRegistered?.('pb_if_form'))
    B.Extensions.register('pb_if_form', function () {
      this.getField('FORM').setValidator((v) => {
        afterwards(this, () => setForm(this, v));
        return v;
      });
    });
  B.defineBlocksWithJsonArray(defs);
  // A typed step has a place for steps under it only where it holds some; it is saved with the block.
  B.Blocks.pb_step = {
    ...B.Blocks.pb_step,
    saveExtraState() {
      return this.getInput('THEN') ? { under: true } : null;
    },
    loadExtraState(st) {
      holdUnder(this, !!st?.under);
    },
  };
  /** Give a block a place for steps (its words, and the one it stands in front of), or take off one that holds none. */
  function placeFor(b, name, on, word, before) {
    if (on && !b.getInput(name)) {
      b.appendStatementInput(name).appendField(word);
      if (before && b.getInput(before)) b.moveInputBefore(name, before);
    } else if (!on && b.getInput(name) && !b.getInputTargetBlock(name)) b.removeInput(name);
    if (b.rendered) b.render();
  }
  /** Lay a block out by another state of its own, as one change to undo. */
  const layOut = (b, state) =>
    window.pbSentence.reshape(b, () => b.loadExtraState({ ...b.saveExtraState(), ...state }));
  // The if block's else is there only when asked for, and the place for its question where its form asks
  // with steps; both are saved with the block.
  B.Blocks.pb_if = {
    ...B.Blocks.pb_if,
    addElse_() {
      layOut(this, { else: true });
    },
    removeElse_() {
      layOut(this, { else: false });
    },
    saveExtraState() {
      return { else: !!this.getInput('ELSE'), question: !!this.getInput('QUESTION') };
    },
    loadExtraState(st) {
      placeFor(this, 'QUESTION', !!st?.question, 'when these work', 'BODY');
      placeFor(this, 'ELSE', !!st?.else, 'else');
    },
  };

  // The log block's "when done:" and "when it fails:" with a colon hold steps to run then (a C under
  // the block); without, they are messages. One or the other for each moment, saved with the block.
  B.Blocks.pb_log = {
    ...B.Blocks.pb_log,
    /** Hold steps for a moment, in the place of its message. */
    addHeld_(name) {
      window.pbSentence.asOne(() => {
        this.setFieldValue('', name);
        layOut(this, { [name.toLowerCase()]: true });
      });
    },
    saveExtraState() {
      const done = !!this.getInput('DONE_STEPS');
      const failed = !!this.getInput('FAILED_STEPS');
      return done || failed ? { ...(done ? { done } : {}), ...(failed ? { failed } : {}) } : null;
    },
    loadExtraState(st) {
      // When done comes before when it fails.
      placeFor(this, 'DONE_STEPS', !!st?.done, 'when done:', 'FAILED_STEPS');
      placeFor(this, 'FAILED_STEPS', !!st?.failed, 'when it fails:');
    },
  };

  // ---- what the grammar's words mean (phrases.schema), for block info and the add-step picker ----
  // A step is a line of phrase blocks (sentence.js); its words come from the grammar's own schema.
  const schema = () => window.pbSchema || { verbs: [], states: [], ops: [], categories: [] };
  /** What the words at the start of a text are, from the registry (phrases.schema's about): the longest word that fits. */
  const aboutOf = (text) => {
    const about = schema().about || {};
    const t = String(text ?? '').toLowerCase();
    const key = Object.keys(about)
      .filter((k) => t === k.toLowerCase() || t.startsWith(`${k.toLowerCase()} `))
      .sort((a, b) => b.length - a.length)[0];
    return key ? about[key] : '';
  };
  /** What an action is: the explanation of the grammar word its phrase starts with. */
  const actionAbout = (word) => aboutOf(word) ?? '';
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
    `<circle cx="8" cy="8" r="7" fill="${role('mark-ink')}" opacity=".85"/><path d="M8 4v8M4 8h8" stroke="${role('add')}" stroke-width="2"/>`,
  );

  // ---- "if it fails" (hidden while it is "stop the test") and "true when" on the if block ----
  /**
   * What a failure does, in words: the schema's `ifItFails`, each way of failing with the mode word
   * in force that says it.
   */
  const FAILS_MARK = { soft: '⚠', ignore: '↷' };
  const FAILS = new Proxy(
    {},
    {
      get: (_, v) => {
        const m = (window.pbSchema?.ifItFails ?? []).find((x) => x.mode === v && x.mode !== 'stop');
        return m ? `${FAILS_MARK[v] ?? ''} if it fails: ${m.words}`.trim() : undefined;
      },
    },
  );
  /**
   * What a block's data says and no field of its own holds, each a line of its own on the block (and the places it
   * stands in front of): that it does not stop the test when it fails, when its condition is true, the
   * profile it names, a flow's sets and that it runs as a test, its own table, the name code has what it
   * gives back by.
   */
  const UNDER = ['FOLD', 'THEN', 'DONE_STEPS', 'FAILED_STEPS'];
  const LINES = [
    { name: 'FAILS', says: (d) => FAILS[d.ifItFails], before: ['TABLE', ...UNDER] },
    { name: 'WHEN', on: 'pb_if', says: (d) => TRUE_WHEN[d.trueWhen], before: ['BODY'] },
    {
      name: 'PROFILE',
      on: 'pb_log',
      says: (d) => d.profileName && usingHead(d.profileName),
      before: ['BODY'],
    },
    { name: 'EXTRAS', on: 'pb_flow', says: flowExtras, before: ['BODY'] },
    { name: 'TABLE', says: (d) => tableLine(d.table), before: UNDER },
    { name: 'KEPT', says: (d, b) => !b.getField('SAVEAS') && d.saveAs && `→ ${d.saveAs}`, before: UNDER },
  ];
  /**
   * Draw on a block the lines its data says, and the given lines above it. How it looks alone changes, so that
   * is no step to undo.
   */
  function dress(b) {
    const d = getData(b);
    window.pbSentence.untold(() => {
      let drawn = showFused(b, d);
      for (const { name, on, says, before } of LINES) {
        const text = (!on || b.type === on) && says(d, b);
        const label = b.getField(`${name}LABEL`);
        if (text ? label?.getValue() === text : !label) continue;
        if (!text) b.removeInput(name);
        else if (label) label.setValue(text);
        else {
          b.appendDummyInput(name).appendField(new B.FieldLabel(text), `${name}LABEL`);
          const place = before.find((x) => b.getInput(x));
          if (place) b.moveInputBefore(name, place);
        }
        drawn = true;
      }
      if (drawn && b.rendered) b.render();
    });
    if (b.type === 'pb_repeat') showRefTable(b);
  }
  /** Once a field has taken its value: what that brings about, in the same step to undo. What is loaded or undone brings its own. */
  function afterwards(b, fn) {
    const S = window.pbSentence;
    if (!S.making()) return;
    const group = S.openStep();
    setTimeout(() => {
      if (!b.isDisposed?.() && b.workspace) S.inGroup(group, true, fn);
    });
  }
  function setFails(b, v) {
    const d = getData(b);
    if (v && v !== 'stop') d.ifItFails = v;
    else delete d.ifItFails;
    setData(b, d);
  }
  /** When a code condition is true, in words: the library's TRUE_WHEN (src/steps/modes.ts). */
  const TRUE_WHEN = new Proxy(
    {},
    {
      get: (_, v) => {
        const h = (window.pbSchema?.trueWhen ?? []).find((x) => x.helper === v);
        return h ? `true when: ${h.words}` : undefined;
      },
      ownKeys: () => (window.pbSchema?.trueWhen ?? []).map((x) => x.helper),
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    },
  );
  /** isTrue(x) / hasValue(x) / hasNoValue(x) / await works(() => x) -> [setting, x]. */
  function readCond(cond) {
    const c = cond.trim();
    for (const h of window.pbSchema?.trueWhen ?? []) {
      const m =
        h.form === 'await'
          ? new RegExp(`^await\\s+${h.helper}\\(\\s*(?:async\\s*)?\\(\\s*\\)\\s*=>\\s*([\\s\\S]*)\\)$`).exec(
              c,
            )
          : new RegExp(`^${h.helper}\\(([\\s\\S]*)\\)$`).exec(c);
      if (m && balanced(m[1])) return [h.helper, m[1].trim()];
    }
    return ['', cond];
  }
  function writeCond(how, inner) {
    const h = (window.pbSchema?.trueWhen ?? []).find((x) => x.helper === how);
    if (!h) return inner;
    return h.form === 'await' ? `await ${how}(() => ${inner})` : `${how}(${inner})`;
  }
  /** An if's condition: as it was written where it says the same. */
  function condOf(d, inner) {
    const [how, was] = readCond(d.cond ?? '');
    return d.cond !== undefined && how === (d.trueWhen ?? '') && was === inner
      ? d.cond
      : writeCond(d.trueWhen, inner);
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
  function setForm(b, form) {
    const d = getData(b);
    const was = d.form ?? 'if';
    if (was === form && (form === 'if') === !b.getInput('QUESTION')) return;
    // Each form keeps its own text: a condition for if, a title for try and verify.
    d[was === 'if' ? 'condText' : 'titleText'] = b.getFieldValue('COND');
    const next = form === 'if' ? d.condText : d.titleText;
    if (form === 'if') {
      delete d.form;
      d.trueWhen = d.trueWhenWas ?? 'isTrue';
      // The steps it asked with lie loose, for a person to put elsewhere.
      b.getInputTargetBlock('QUESTION')?.unplug(false);
    } else {
      d.form = form;
      if (d.trueWhen) d.trueWhenWas = d.trueWhen;
      delete d.trueWhen;
    }
    layOut(b, { question: form !== 'if' });
    setData(b, d);
    b.setFieldValue(next ?? (form === 'if' ? 'condition' : 'the steps work'), 'COND');
  }
  function setTrueWhen(b, v) {
    const d = getData(b);
    if (v) d.trueWhen = v;
    else delete d.trueWhen;
    setData(b, d);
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

  // ---- calls to the project's own functions ----
  // A plain block titled with the function name; its parameters, read from the definition's
  // source, are argument fields. A function the Workbench can't find keeps one arguments field.
  // ---- the screen block: steps written against a picture of the page ----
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
      this.setColour(roleOf('pb_lock'));
      this.setTooltip(helpOf('pb_lock'));
      const num = (v) => {
        const n = Number(v);
        return v === '' ? '' : Number.isFinite(n) && n >= 0 ? String(n) : null;
      };
      // Each field after its part's label, holding what a new block shows.
      const head = this.appendDummyInput('HEAD');
      for (const p of structureOf('pb_lock').parts.filter((x) => x.field))
        head
          .appendField(p.label)
          .appendField(new B.FieldTextInput(p.text ?? '', p.kind === 'number' ? num : undefined), p.field);
      this.appendStatementInput('BODY');
    },
  };
  B.Blocks.pb_screen = {
    init() {
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(roleOf('pb_screen'));
      this.setTooltip(helpOf('pb_screen'));
      this.appendDummyInput('HEAD')
        .appendField('on the screen')
        .appendField(
          new B.FieldTextInput(partAt('pb_screen', 'NAME').text, (v) => {
            setTimeout(() => this.loadPicture_(v));
            return v;
          }),
          'NAME',
        )
        .appendField(partAt('pb_screen', 'LOOK').label)
        .appendField(new B.FieldDropdown(choicesAt('pb_screen', 'LOOK')), 'LOOK');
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
  /** What a repeat block's slot may be: the library's table (REPEAT_SLOTS), from the schema. */
  const repeatSlots = () => schema().repeatSlots ?? [];
  B.Blocks.pb_repeat = {
    init() {
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(roleOf('pb_repeat'));
      this.setTooltip(helpOf('pb_repeat'));
      this.appendStatementInput('BODY');
      const [first] = repeatSlots();
      this.addSlot_(false, first.slot, first.example);
    },
    /** A slot over a list takes what to go through; one over items can make the item the context. */
    addSlot_(bottom, mode, value, context) {
      if (this.getInput('SLOT')) this.removeInput('SLOT');
      const slotOf = (id) => repeatSlots().find((x) => x.slot === id);
      const over = slotOf(mode)?.over;
      const list = !!over;
      // What the row is laid out for: its menu says another a moment before it is laid out anew.
      this.slot_ = mode;
      this.bottom_ = !list && !!bottom;
      const row = this.appendDummyInput('SLOT')
        .appendField(this.bottom_ ? 'repeat again' : 'repeat')
        .appendField(
          new ServedDropdown(SERVED[partAt('pb_repeat', 'MODE').forms], (v) => {
            // Setting the mode while the slot is being built is not a change.
            if (v !== this.getFieldValue('MODE') && !this.slotting_)
              afterwards(this, () => {
                layOut(this, { slot: v, value: slotOf(v).example });
              });
            return v;
          }),
          'MODE',
        )
        .appendField(
          new B.FieldTextInput(value, (v) => {
            setTimeout(() => showRefTable(this));
            return v;
          }),
          'VALUE',
        );
      if (over === 'items')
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
              const bottom = v === 'bottom';
              if (bottom !== this.bottom_ && !this.slotting_)
                afterwards(this, () => layOut(this, { bottom }));
              return v;
            },
          ),
          'AT',
        );
      this.slotting_ = true;
      try {
        this.setFieldValue(mode, 'MODE');
        if (!list) this.setFieldValue(this.bottom_ ? 'bottom' : 'top', 'AT');
      } finally {
        this.slotting_ = false;
      }
      if (!this.bottom_) this.moveInputBefore('SLOT', 'BODY');
      if (this.rendered) this.render();
      return row;
    },
    /** Its slot: where it stands, what it takes and what that is. */
    saveExtraState() {
      return {
        bottom: !!this.bottom_,
        slot: this.slot_,
        value: this.getFieldValue('VALUE'),
        context: !!this.getField('CONTEXT')?.getValueBoolean(),
      };
    },
    loadExtraState(st) {
      this.addSlot_(st.bottom, st.slot, st.value, st.context);
      showRefTable(this);
    },
  };

  B.Blocks.pb_call = {
    init() {
      this.params_ = null;
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(roleOf('pb_call'));
      this.setInputsInline(true);
      this.setTooltip(helpOf('pb_call'));
      this.updateShape_('flow', 'page', '');
    },
    /** What it calls and is given: that says which fields it has. */
    saveExtraState() {
      return {
        name: this.getFieldValue('NAME'),
        args: this.args_(),
        params: this.params_,
        saveAs: this.getFieldValue('SAVEAS'),
        ...(this.map_ ? { map: true } : {}),
      };
    },
    loadExtraState(st) {
      this.setCall_(st.name, st.args, st.params, st.saveAs, st.map);
    },
    /** The arguments as written: the argument fields joined, or the one field. A flow's are one map. */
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
        const how = this.getField('HOW') ? this.getFieldValue('HOW').trim() : '';
        const map = parts.length ? `{ ${parts.join(', ')} }` : how ? '{}' : '';
        const now = how ? `${map}, ${how}` : map;
        // As it was written where its fields say the same (an empty map, its keys in another order).
        return this.said_?.now === now ? this.said_.args : now;
      }
      const out = [];
      for (let k = 0; this.getField(`A${k}`); k++) out.push(this.getFieldValue(`A${k}`));
      while (out.length && !out.at(-1).trim()) out.pop();
      return out.join(', ');
    },
    setCall_(name, args, params, saveAs, map) {
      this.params_ = params ?? null;
      this.map_ = !!map;
      this.said_ = undefined;
      this.updateShape_(name, args, saveAs ?? '');
      this.said_ = { args, now: this.args_() };
    },
    updateShape_(name, args, saveAs) {
      for (const inp of [...this.inputList]) this.removeInput(inp.name);
      const row = this.appendDummyInput('CALL')
        .appendField('run')
        .appendField(new B.FieldTextInput(name), 'NAME');
      let given = window.pbPills.splitArgs(args || '');
      // A flow's call is one map ({ name: 'Ada' }): a field per key, the flow's keys first; and how it runs
      // ({ as: 'first', isolated: true }), where the call says so, as written.
      const how = this.map_ ? given.slice(1).join(', ') : '';
      const map = this.map_ && given.length < 3 ? flowMap(given[0]) : null;
      if (map) {
        const own = this.params_ ?? [];
        this.keys_ = [...own, ...Object.keys(map).filter((k) => !own.includes(k))];
        row.appendField('with');
        this.keys_.forEach((key, k) => {
          row.appendField(new B.FieldLabelSerializable(`${k ? ', ' : ''}${key}:`), `L${k}`);
          row.appendField(new B.FieldTextInput(map[key] ?? ''), `A${k}`);
        });
        if (how) row.appendField('run as').appendField(new B.FieldTextInput(how), 'HOW');
        given = null;
      } else if (this.params_?.length && !this.map_) {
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

  // The master block: E-shaped. Its top slot holds
  // Playwright's config as a fixed block of its own colour that cannot be dragged out; its header
  // holds PlayBlocks' settings; its lower slot holds every test and flow, which inherit from it.
  // ---- a definition as blocks, every part ----
  // An element type is one block: its name on top, then one block per part it has (what it is, its
  // names, how it is found, each state, each comparison word, how a relation reads for it, each verb
  // done its way, what it takes …), then its variants nested inside, each collapsed to one line. A
  // variant is the same: a name, its parts (its find rule, a reference, when or unless it applies)
  // and its own variants. A part is added from the type's or variant's right-click menu, which
  // offers only the parts not there yet, and taken off with Delete. A query part holds query blocks.
  /**
   * The parts of a type or a variant, and of a value type: the program's own tables (TYPE_PARTS in
   * src/element-types/typeparts.ts, VALUE_PARTS in src/lexicon/valueparts.ts), read from the schema. Each
   * part's block is made when the schema arrives (registerParts).
   */
  let TYPE_PARTS = [];
  let VALUE_PARTS = [];
  /** What a member is made of (MEMBER_PARTS in src/lexicon/members.ts), and those a type's or a value type's has. */
  let MEMBER_PARTS = [];
  const memberPartsOf = (p) =>
    MEMBER_PARTS.filter((m) => !m.kept && (!m.of || (m.of === 'thing') !== (p.on === 'value')));
  /** Keys a definition keeps that no part draws: bookkeeping, shown in the editor's header (UNDRAWN). */
  let DEF_META = [];
  /**
   * A list of words picked from a list the program gives (the tag library in force): a click opens a
   * check box per word; the value stays the words, comma-separated.
   */
  const PICKS = {
    tags: () => (schema().tags ?? []).map((t) => [t.name, t.name, t.about]),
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
      for (const [w, label, about] of PICKS[this.pick_]?.() ?? []) {
        if (seen.has(w)) continue;
        seen.add(w);
        const l = document.createElement('label');
        if (about) l.title = about;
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
  /**
   * A text as long as it is: the block shows its first line, and what does not go on one line is edited
   * in a box under it. Lists and maps are written as JSON there, code as it is.
   */
  class LongField extends B.FieldTextInput {
    constructor(as) {
      super('');
      this.as_ = as;
      this.maxDisplayLength = 70;
      this.setSpellcheck(false);
    }
    getText_() {
      const [first, ...more] = String(this.getValue() ?? '').split('\n');
      return more.length ? `${first} …` : first;
    }
    showEditor_(e, quiet) {
      const now = String(this.getValue() ?? '');
      if (this.as_ === 'text' && !now.includes('\n')) return super.showEditor_(e, quiet);
      const box = document.createElement('div');
      box.className = 'pb-longedit';
      const text = document.createElement('textarea');
      text.spellcheck = this.as_ === 'text';
      text.setAttribute('aria-label', this.getSourceBlock()?.tooltip ?? '');
      const pretty = (t) => {
        try {
          return JSON.stringify(JSON.parse(t), null, 2);
        } catch {
          return t;
        }
      };
      const shown = this.as_ === 'json' ? pretty(now) : now;
      text.value = shown;
      text.rows = Math.min(20, Math.max(3, shown.split('\n').length + 1));
      box.append(text);
      const r = this.getSvgRoot()?.getBoundingClientRect();
      box.style.left = `${Math.round(r?.left ?? 0)}px`;
      box.style.top = `${Math.round((r?.bottom ?? 0) + 4)}px`;
      document.body.append(box);
      text.focus();
      const close = (keep) => {
        document.removeEventListener('pointerdown', away, true);
        box.remove();
        if (keep && text.value !== shown)
          this.setValue(this.as_ === 'json' ? flat(text.value) : text.value.trim());
      };
      const flat = (t) => {
        try {
          return JSON.stringify(JSON.parse(t));
        } catch {
          return t.trim();
        }
      };
      const away = (x) => box.contains(x.target) || close(true);
      box.addEventListener('keydown', (x) => {
        if (x.key === 'Escape') close(false);
        else if (x.key === 'Enter' && (x.ctrlKey || x.metaKey)) close(true);
        else return;
        x.stopPropagation();
      });
      setTimeout(() => document.addEventListener('pointerdown', away, true));
    }
  }
  /** A part's value as the editor and the profile panel show it: a text as it is, anything else as JSON. */
  const writtenPart = (v) => (v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v));
  /** A part's value as typed: text as it is, a number, yes or no, a list or a map as JSON (a list also as a, b, c). */
  function partValue(p, typed) {
    // One that may be a map or a list instead is that where it is written as one.
    if (p.or && /^[[{]/.test(typed.trim())) return JSON.parse(typed);
    if (p.kind === 'text' || p.kind === 'choice') return typed;
    // What a reference holds, in place of the code or the map that would give it (a user's values).
    if (p.kind === 'code' && window.pbRef.onlyReference(typed) !== undefined) return typed.trim();
    if (p.kind === 'flag') return typed === 'true';
    try {
      return JSON.parse(typed);
    } catch {
      if (p.kind === 'list') return typed.split(',').map((x) => x.trim());
      if (p.kind === 'any') return typed;
      throw new Error(`${p.label}: ${p.about} (written as JSON)`);
    }
  }
  const partBlock = (p) => ({
    init() {
      this.setPreviousStatement(true, 'pb_part');
      this.setNextStatement(true, 'pb_part');
      this.setColour(role('definition-part'));
      this.setInputsInline(true);
      this.setTooltip(p.about ?? `${p.label}${p.after ? ` … ${p.after}` : ''} (${p.key})`);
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
        case 'map-text':
          row.appendField(new B.FieldTextInput(''), 'K');
          row.appendField(p.after);
          row.appendField(new B.FieldTextInput(''), 'V');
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
        // A part of a kind that has no table of its own, as the kind says it.
        case 'say':
          row.appendField(new LongField(p.as), 'V');
          break;
        case 'figure':
          row.appendField(new B.FieldNumber(0), 'V');
          break;
        case 'yesno':
          row.appendField(
            new B.FieldDropdown([
              ['yes', 'true'],
              ['no', 'false'],
            ]),
            'V',
          );
          break;
      }
      // A member: its name, then a field for each thing said of it (how it is read, as query blocks).
      if (p.kind === 'map-member') {
        row.appendField(new B.FieldTextInput('status'), 'K');
        for (const m of memberPartsOf(p)) {
          const at =
            m.key === 'read'
              ? this.appendValueInput('Q').setCheck('Q')
              : this.appendDummyInput(`ROW_${m.key}`);
          at.appendField(new B.FieldLabel(m.label));
          if (m.key !== 'read') at.appendField(new B.FieldTextInput(''), `M_${m.key}`);
        }
      }
      if (p.kind === 'query' || p.kind === 'map-query')
        this.appendValueInput('Q')
          .setCheck('Q')
          .appendField(p.kind === 'map-query' ? p.after : '');
      if (p.kind === 'number' || p.kind === 'text' || p.kind === 'csv')
        if (p.after && p.kind !== 'map-choice') row.appendField(p.after);
      if (p.kind === 'verb' || p.kind === 'steps') {
        this.setInputsInline(false);
        this.appendStatementInput('LINES').setCheck('pb_wayline');
      }
    },
    ...(p.kind === 'verb' || p.kind === 'steps'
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
  /**
   * The parts of every other kind, from what the kind says of itself: a block for each, a list, a map and
   * any value as JSON, code as its text.
   */
  let ENTRY_PARTS = {};
  const AS = { number: 'figure', choice: 'choice', flag: 'yesno' };
  const entryPart = (k) => (p) => ({
    id: p.key,
    key: p.key,
    label: p.label,
    menu: `${p.label}: ${p.about}`,
    about: p.about,
    on: 'entry',
    said: p,
    values: p.values,
    kind: p.steps ? 'steps' : (AS[p.kind] ?? 'say'),
    as: p.kind === 'code' ? 'code' : p.kind === 'text' && !p.or ? 'text' : 'json',
    block: `pk_${k.id}_${p.key}`.replace(/\W+/g, '_'),
  });
  /** The part blocks, made from the program's tables when the schema arrives (or again when it changes). */
  function registerParts(sc) {
    TYPE_PARTS = (sc.typeParts ?? []).map((p) => ({ ...p, block: `pd_${p.id}` }));
    VALUE_PARTS = (sc.valueParts ?? []).map((p) => ({ ...p, block: `pv_${p.id}` }));
    MEMBER_PARTS = sc.memberParts ?? [];
    DEF_META = sc.typeMeta ?? [];
    ENTRY_PARTS = Object.fromEntries((sc.kinds ?? []).map((k) => [k.id, (k.parts ?? []).map(entryPart(k))]));
    for (const p of [...TYPE_PARTS, ...VALUE_PARTS, ...Object.values(ENTRY_PARTS).flat()])
      B.Blocks[p.block] = partBlock(p);
    Object.assign(window.pbBlocks, {
      TYPE_PARTS,
      VALUE_PARTS,
      ENTRY_PARTS,
      memberPartsOf,
      DEF_META,
      VALUE_CODE_PARTS: Object.fromEntries((sc.valueCodeParts ?? []).map((p) => [p.key, p.label])),
    });
  }
  B.Blocks.pb_valuetypedef = {
    init() {
      this.setColour(role('value-type'));
      this.setTooltip(
        'A value type: the ways it is written, its members, what it is a variant of, and what it reads and refuses. How it reads, writes and compares values is code, listed here read only.',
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
      this.setColour(role('verb-way'));
      this.appendDummyInput().appendField(new B.FieldTextInput('click it'), 'S');
      this.setTooltip(
        'A step: "it" is the element, {{value}} what the step typed or chose; run "Pay" runs the flow Pay; "usual" by itself does it the usual way. Read by the grammar when saved.',
      );
    },
  };
  // A part no block draws yet: kept as it is in the file, shown read only (principle 14).
  B.Blocks.pd_kept = {
    init() {
      this.setPreviousStatement(true, 'pb_part');
      this.setNextStatement(true, 'pb_part');
      this.setColour(role('definition-line'));
      this.appendDummyInput()
        .appendField('kept as it is:')
        .appendField(new B.FieldLabel(''), 'K')
        .appendField(new B.FieldLabel('', 'pb-readonly'), 'V');
      this.setTooltip('A part of the definition the editor does not draw: written back exactly as it is.');
    },
  };
  B.Blocks.pb_typedef = {
    init() {
      this.setColour(role('definition'));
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
  // A definition of any other kind: its kind and name, where it comes from, and its parts, each a block of
  // its own as the kind says it. What stands in its file beside it is shown, and read by nothing.
  B.Blocks.pb_defentry = {
    init() {
      this.setColour(role('definition-entry'));
      this.setTooltip('A definition: its parts (right-click › Add a part…). Saved whole, and tried first.');
      this.appendDummyInput('T')
        .appendField(new B.FieldLabel(''), 'KIND')
        .appendField(new B.FieldLabel(''), 'KEY')
        .appendField(new B.FieldLabel('', 'pb-readonly'), 'META');
      this.appendStatementInput('PARTS').setCheck('pb_part');
      this.setDeletable(false);
      this.setMovable(false);
    },
    /** One that is in no file yet: its name is typed on it. */
    beNew() {
      this.new_ = true;
      const row = this.getInput('T');
      const at = row.fieldRow.findIndex((f) => f.name === 'KEY');
      row.removeField('KEY');
      row.insertFieldAt(at, new B.FieldTextInput(''), 'KEY');
    },
    saveExtraState() {
      return this.new_ ? { new: true } : null;
    },
    loadExtraState(x) {
      if (x?.new) this.beNew();
    },
    customContextMenu(options) {
      if (this.workspace.options.readOnly || !window.pbDefEditor?.addPart) return;
      options.push({ text: 'Add a part…', enabled: true, callback: () => window.pbDefEditor.addPart(this) });
    },
  };
  // Code in a part that is a map or a list, by its path in it.
  B.Blocks.pb_codeat = {
    init() {
      this.setPreviousStatement(true, 'pb_part');
      this.setNextStatement(true, 'pb_part');
      this.setColour(role('definition-part'));
      this.appendDummyInput()
        .appendField('code of')
        .appendField(new B.FieldLabel(''), 'K')
        .appendField(new LongField('code'), 'V');
      this.setTooltip('A part that is code, by its place in the definition. A test run alone imports it.');
    },
  };
  // What stands in a definition's file outside its shape: kept there, read by nothing, never changed here.
  B.Blocks.pb_beside = {
    init() {
      this.setPreviousStatement(true, 'pb_beside');
      this.setNextStatement(true, 'pb_beside');
      this.setColour(role('code'));
      this.appendDummyInput()
        .appendField('beside it in its file, read by nothing:')
        .appendField(new B.FieldLabel('', 'pb-readonly'), 'LINE');
      this.setTooltip('Code that is no part of the definition. No tool reads it; it is changed in the file.');
      this.setDeletable(false);
      this.setMovable(false);
      this.setEditable(false);
    },
    /** Its text, a line to a row. */
    say(text) {
      for (const line of text.split('\n').slice(0, 30))
        this.appendDummyInput().appendField(new B.FieldLabel(line || ' ', 'pb-code-line'));
    },
    saveExtraState() {
      return { text: this.text_ };
    },
    loadExtraState(x) {
      this.text_ = x.text;
      this.say(x.text ?? '');
    },
  };
  B.Blocks.pb_variant = {
    init() {
      this.setColour(role('variant'));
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
      this.setColour(role('file-root'));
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
  // A root that holds steps and is never saved: the scratch area.
  B.Blocks.pb_holder = {
    init() {
      this.setColour(role('file-root'));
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
      this.setColour(role('definition-entry'));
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
      this.setColour(role('definition-line'));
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
      this.setColour(role('file-root'));
      this.setTooltip('The query: the one block in its slot is what it finds.');
      this.appendValueInput('QUERY').appendField('the query');
      this.setDeletable(false);
    },
  };
  /** The work area's root: says what it holds; it and the blocks it sits in cannot be deleted. */
  function setRoot(ws, root, label) {
    if (label !== undefined && root.getField('LABEL')) root.setFieldValue(label, 'LABEL');
    // What a root holds stands in it: a line let go right under it or right above it, or a group it sits in,
    // lies loose.
    const closed = (b) => {
      b.setDeletable(false);
      if (b.nextConnection && !b.getNextBlock()) b.setNextStatement(false);
      if (b.previousConnection && !b.getParent()) b.setPreviousStatement(false);
    };
    closed(root);
    root.pbRoot_ = true;
    (ws.pbRoots ??= new Set()).add(root);
    for (let p = root.getParent(); p && p.type !== 'pb_master'; p = p.getParent()) {
      closed(p);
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
  /** A top block left loose beside the root: parked, never run. A value block is never loose. */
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
   * Watch a work area that has a root: loose stacks are greyed as they come and go, a phrase that comes
   * loose (dropped beside every slot, pasted) is a line of its own, and a value block dropped loose goes
   * back to the slot it came from (one from the toolbox is taken off again). What a dropped one pushes
   * out of its slot goes to the slot the dropped one left, if that takes it. A work area that keeps
   * everything as it lies (the scratch area, kept whole in browser storage) says so with keepsLoose.
   */
  function watchRoot(ws, opts = {}) {
    if (ws.pbWatched) return;
    ws.pbWatched = true;
    const slotOf = new Map();
    let queued = false;
    /** The value blocks in no slot; a phrase is not one of them. */
    const values = () =>
      ws.getTopBlocks(false).filter((t) => t.outputConnection && !window.pbSentence?.isPhrase(t));
    let lay = new Set();
    /** A value block in no slot put in this one, or else taken off, and said. */
    const settle = (b, was, said) => {
      const conn = was && ws.getBlockById(was.parent)?.getInput(was.input)?.connection;
      if (conn && !conn.targetBlock() && ws.connectionChecker.canConnect(conn, b.outputConnection, false))
        conn.connect(b.outputConnection);
      else {
        b.dispose(false);
        opts.note?.(said);
      }
    };
    ws.addChangeListener((e) => {
      const S = window.pbSentence;
      if (e.type === B.Events.BLOCK_MOVE && e.oldParentId && !e.newParentId) {
        const b = ws.getBlockById(e.blockId);
        if (b?.outputConnection) slotOf.set(e.blockId, { parent: e.oldParentId, input: e.oldInputName });
      }
      // One pasted, or made a copy of; one dragged out of the toolbox is let go somewhere yet.
      if (e.type === B.Events.BLOCK_CREATE && e.recordUndo && !ws.isDragging()) {
        const b = ws.getBlockById(e.blockId);
        if (S?.isPhrase(b) && !b.getParent()) S.comesOf(e, () => S.dropLoose(b));
      }
      // One made anew (pasted, brought back) has its fields: what its data says is drawn on it again.
      if (e.type === B.Events.BLOCK_CREATE) {
        const made = (e.ids ?? []).map((id) => ws.getBlockById(id)).filter(Boolean);
        for (const b of made) dress(b);
        if (e.recordUndo) S?.comesOf(e, () => nameFreely(ws, made));
      }
      if (e.type === B.Events.BLOCK_DRAG && e.isStart) lay = new Set(values().map((t) => t.id));
      if (e.type === B.Events.BLOCK_DRAG && !e.isStart) {
        const b = ws.getBlockById(e.blockId);
        // What becomes of a block dropped loose is undone with the drag.
        S?.inGroup(e.group || true, true, () => {
          if (S.isPhrase(b) && !b.getParent()) S.dropLoose(b);
          if (!rootsOf(ws).length || opts.keepsLoose) return;
          const was = slotOf.get(e.blockId);
          for (const t of values())
            if (t === b) settle(b, was, 'A value goes in a slot: drop it on one');
            else if (!lay.has(t.id)) settle(t, was, `${t} gave up its slot and is gone; undo brings it back`);
        });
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
  /** The part of a block that is its name in code: in a field of its own, or in its data. */
  const nameParts = () =>
    new Map(structures().flatMap((x) => (x.block ? [[x.block, x.parts.find((p) => p.inCode)]] : [])));
  const nameInCode = (b, part) =>
    (part && (part.field ? b.getFieldValue(part.field) : getData(b)[part.key])) ?? '';
  /** Give each of these blocks, made just now, a name in code no other has: two of one name stop the whole file. */
  function nameFreely(ws, blocks) {
    const parts = nameParts();
    for (const b of blocks) {
      const part = parts.get(b.type);
      const name = nameInCode(b, part);
      if (!name) continue;
      const others = ws.getAllBlocks(false).filter((x) => x !== b);
      const taken = new Set(others.map((x) => nameInCode(x, parts.get(x.type))));
      if (!taken.has(name)) continue;
      let n = 2;
      while (taken.has(`${name}${n}`)) n++;
      if (part.field) b.setFieldValue(`${name}${n}`, part.field);
      else setData(b, { ...getData(b), [part.key]: `${name}${n}` });
    }
  }
  /** The lines that hold steps and say nothing themselves, each by the first step under it: a run stops at one. */
  const speechless = (ws) =>
    ws
      .getAllBlocks(true)
      .filter((b) => b.sentence_ && !b.sentence_().trim() && !b.isInFlyout)
      .map((b) => String(b.getInputTargetBlock('THEN') ?? ''));
  /** What a save leaves out, as a value lives in a slot alone: each value block that lies in none, as a line writes it. */
  const leftOut = (ws) =>
    ws
      .getTopBlocks(true)
      .filter((t) => t.outputConnection)
      .map(String);
  /** A loose stack as the file keeps it: parked(async () => { ... }), its text kept when it came from the file. */
  function parkedModel(top) {
    return { kind: 'parked', ...keptOf(getData(top).parked ?? {}), body: listFrom(top) };
  }

  // One setting as a block of one field: a toggle, a number, a drop-down or text; a value that is a
  // whole map shows as text, changed in its file. On the defaults block it is locked: copy to change.
  B.Blocks.pb_setting = {
    init() {
      this.setColour(role('setting'));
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
      // A value given by a reference is its text, whatever the setting takes.
      if (window.pbRef?.hasReference(value)) f = new B.FieldTextInput(value, (x) => (set(x), x));
      else if (typeof value === 'boolean' || kind === 'boolean')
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
      this.setColour(role('held-step'));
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
        this.setColour(role(type === 'pb_hook' ? 'hook' : 'whenever'));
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
      this.setColour(role('defaults'));
      this.setTooltip(
        "PlayBlocks' defaults, Playwright's included: view only. Right-click a value to copy it to the root profile (or playwright.config.ts) and change it there.",
      );
      const caret = (open) =>
        `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><path d="${open ? 'M1 3h10L6 9z' : 'M3 1v10l6-5z'}" fill="${role('mark-ink')}"/></svg>`)}`;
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
  /** What a whenever row watches for, in words: the library's table (WHENEVER_ON), from the schema. */
  const wheneverOn = () => schema().wheneverOn ?? [];
  const WHEN_CONDS = () => wheneverOn().map((x) => [x.words, x.on]);
  /** What a row's condition takes besides: a `span`, a `signal`, a number of `passes`, or nothing. */
  const takenBy = (on) => wheneverOn().find((x) => x.on === on)?.takes;
  /**
   * A span in ms as a number and its unit, by the unit's length in ms: the largest of the grammar's
   * units of time it is a whole number of; an empty span is counted in seconds.
   */
  const spanOf = (ms) => {
    const sizes = (schema().timeUnits ?? []).map((u) => u.ms).sort((a, b) => b - a);
    const size = sizes.find((u) => (ms ? ms % u === 0 : u === 1000)) ?? 1;
    return [ms / size, String(size)];
  };
  /** What a new whenever row says. */
  const FIRST_ROW = { on: 'page load', step: 'log "loaded"' };
  B.Blocks.pb_whenever = {
    init() {
      this.setColour(roleOf('pb_whenever'));
      this.setTooltip(helpOf('pb_whenever'));
      this.appendDummyInput('HEAD').appendField('whenever');
      this.appendStatementInput('BODY').setCheck(null).appendField('while these run');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.rows_ = 0;
      // A new block starts with one row; one opened from a file or brought back has its own.
      this.addRow_(FIRST_ROW);
    },
    /** Its rows: how many there are says which fields it has. */
    saveExtraState() {
      return { rows: Array.from({ length: this.rows_ }, (_, i) => this.readRow_(i)) };
    },
    loadExtraState({ rows }) {
      while (this.rows_ > rows.length) this.removeInput(`ROW_${--this.rows_}`);
      for (const w of rows.slice(this.rows_)) this.addRow_(w);
      if (this.rendered) this.render();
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
        .appendField(new B.FieldNumber(w.passes ?? n, 0), `N_${i}`)
        .appendField(new ServedDropdown(SERVED.timeUnits), `UNIT_${i}`)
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
      const takes = takenBy(on);
      this.getField(`N_${i}`)?.setVisible(takes === 'span' || takes === 'passes');
      this.getField(`UNIT_${i}`)?.setVisible(takes === 'span');
      this.getField(`SIG_${i}`)?.setVisible(takes === 'signal');
      if (this.rendered) this.render();
    },
    /** A row's fields as a whenever row (the server writes its line). */
    readRow_(i) {
      const f = (k) => this.getFieldValue(`${k}_${i}`);
      const on = f('COND');
      const w = { on, step: f('STEP') };
      const takes = takenBy(on);
      if (takes === 'span') w.ms = Number(f('N')) * Number(f('UNIT'));
      if (takes === 'passes') w.passes = Number(f('N'));
      if (takes === 'signal') w.signal = f('SIG');
      if (f('ONCE') === 'TRUE') w.once = true;
      if (Number(f('GAP')) > 0) w.gap = Number(f('GAP')) * 1000;
      if (Number(f('DELAY')) > 0) w.delay = Number(f('DELAY')) * 1000;
      return w;
    },
    customContextMenu(options) {
      options.push({
        text: 'Add a whenever row',
        enabled: true,
        callback: () => layOut(this, { rows: [...this.saveExtraState().rows, FIRST_ROW] }),
      });
    },
  };

  B.Blocks.pb_master = {
    init() {
      this.setColour(role('master'));
      this.setTooltip(
        "The master block, the root profile (profiles/default/profile.ts): Playwright's config on top (constants, read once before any test), PlayBlocks' settings in the header, and every test and flow inside, inheriting from it.",
      );
      // In the main canvas it frames the open test (no dialog, no separate workspace): a
      // slim header line by default; the caret opens the Playwright slot and the settings in place.
      const caret = (open) =>
        `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><path d="${open ? 'M1 3h10L6 9z' : 'M3 1v10l6-5z'}" fill="${role('mark-ink')}"/></svg>`)}`;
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
      this.setColour(role('playwright-options'));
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

  const getData = (b) => (b.data ? JSON.parse(b.data) : {});
  // Block data is JSON, which has no undefined: a blank cell is kept as { blank: true }.
  const encodeRows = (rows) =>
    (rows ?? []).map((r) => Array.from(r, (v) => (v === undefined ? { blank: true } : v)));
  /** A block's own table in the model: { table: { rows, header } }, an empty one to remove it. */
  const blockTable = (d) =>
    d.table
      ? { table: { rows: decodeRows(d.table.rows ?? []), ...(d.table.header ? { header: 'side' } : {}) } }
      : {};
  /** A block's own table as a line at its bottom: its column names and how many rows it has; "Table…" in the block's menu edits it. */
  function tableLine(t) {
    const rows = decodeRows(t?.rows);
    if (!rows.length) return '';
    const names = t.header === 'side' ? rows.map((r) => r[0]) : rows[0];
    const n = t.header === 'side' ? Math.max(0, ...rows.map((r) => r.length)) - 1 : rows.length - 1;
    return `▦ table: ${names.join(', ')} · ${n} ${n === 1 ? 'row' : 'rows'}`;
  }
  /** A flow's named sets of values and that it runs as a test, as a line under its head: "▤ sets of values: admin, guest · runs as a test". */
  function flowExtras(d) {
    const names = Object.keys(d.sets ?? {});
    const parts = [
      names.length ? `sets of values: ${names.join(', ')}` : '',
      d.asTest ? 'runs as a test' : '',
    ].filter(Boolean);
    return parts.length ? `▤ ${parts.join(' · ')}` : '';
  }
  /**
   * A repeat for every row of a named table shows that table greyed out
   * and read-only under the block; "Table…" offers to edit the original (with a warning) or make
   * a local copy.
   */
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
      new B.FieldLabel(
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
  /** A block's data was changed: undone and done again as the value of a field is. */
  class DataChange extends B.Events.BlockChange {
    constructor(b, was) {
      super(b, 'data', undefined, was, b.data);
    }
    run(forward) {
      const b = this.getEventWorkspace_().getBlockById(this.blockId);
      if (b) putData(b, forward ? this.newValue : this.oldValue);
    }
  }
  function putData(b, text) {
    const was = b.data;
    b.data = text;
    if (was !== text && B.Events.isEnabled()) {
      // What the change brings about is of the same step to undo.
      if (window.pbSentence.making()) window.pbSentence.openStep();
      B.Events.fire(new DataChange(b, was));
    }
    dress(b);
  }
  const setData = (b, d) => putData(b, JSON.stringify(d));

  /** What of the file's own text a block keeps, for a save that leaves it as it was. */
  const KEPT = ['raw', 'sig', 'head', 'close', 'around', 'elseHead'];
  const keptOf = (d) => Object.fromEntries(KEPT.filter((k) => d[k] !== undefined).map((k) => [k, d[k]]));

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
  /**
   * Model block -> Blockly block, with all it holds, drawn; the page is told of it once, whole: every line
   * hears each event, so a long test told of a block at a time costs the square of its length.
   */
  const fromModel = (ws, m) =>
    window.pbSentence.whole(() => {
      const b = built(ws, m);
      b.render();
      return b;
    });
  /** The block of a model block with those it holds, joined and not drawn yet. */
  function built(ws, m) {
    // A line that runs one thing opens as the run block; any other the grammar reads is a line of phrase
    // blocks, cut by the grammar's own reading.
    const type =
      m.kind === 'step' && m.run
        ? 'pb_run'
        : m.kind === 'step' && m.pieces
          ? 'pb_line'
          : usingOf(m)
            ? 'pb_using'
            : `pb_${m.kind}`;
    const b = ws.newBlock(type);
    const extra = {
      ...keptOf(m),
      mod: m.mod,
      exported: m.exported,
      // The first of a loose stack says how the file keeps it.
      parked: m.parked,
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
        if (type === 'pb_run') {
          b.fill_(m.run);
          // The line nobody has edited yet, which keeps its sentence as it is written.
          b.loaded_ = b.sentence_();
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
        // A sentence the grammar does not read is kept exactly, with the reader's reason.
        if (m.invalid) b.setWarningText?.(m.invalid);
        break;
      case 'group':
        b.setFieldValue(m.title, 'TITLE');
        b.setFieldValue(m.box ? 'TRUE' : 'FALSE', 'BOX');
        break;
      case 'flow':
        b.setFieldValue(m.name, 'NAME');
        b.setFieldValue(m.title, 'TITLE');
        b.setFieldValue(m.box ? 'TRUE' : 'FALSE', 'BOX');
        b.showInputs_(m.inputs, m.inputsCode, m.inputsFrom);
        extra.params = m.params;
        if (m.opts) extra.opts = m.opts;
        if (m.sets) extra.sets = b.keptSets_(m.sets);
        if (m.asTest) extra.asTest = true;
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
        extra.cond = m.cond;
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
        if (m.screenshot) extra.screenshot = m.screenshot;
        if (m.table)
          extra.table = { rows: encodeRows(m.table.rows), ...(m.table.header ? { header: 'side' } : {}) };
        extra.ifItFails = m.ifItFails;
        extra.profileName = m.profileName;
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
        if (m.settings) extra.settings = m.settings;
        b.loadExtraState({ rows: [] });
        b.loadExtraState({ rows: m.rows.map((r) => r.phrase.actions[0].whenever) });
        break;
    }
    setData(b, extra);
    // Disabled in the code (skip: true, test.skip): faded and skipped.
    if (m.skip || (m.kind === 'test' && m.mod === 'skip')) setDisabled(b, true);
    // Its words are measured while it stands alone: the browser works out the look of each one anew, at a
    // cost that grows with how deep it stands (a step stands inside the one before it).
    for (const d of b.getDescendants(false)) {
      d.initSvg();
      // A folded one has a field for the words it is folded to.
      if (d.isCollapsed()) d.updateCollapsed();
      for (const inp of d.inputList) for (const f of inp.fieldRow) f.getSize();
      // Every block is queued to draw: a phrase put into a line before the line drew is drawn too.
      d.queueRender?.();
    }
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
      layOut(b, { question: true });
      if (m.question?.length) connectList(ws, b.getInput('QUESTION').connection, m.question);
    }
    return b;
  }

  // ---- nesting under any step ----
  // Every step block is a plain line. While a block is dragged, each step opens a slot under it
  // (an upside-down L); a slot left empty when the drag ends closes again.
  const NESTABLE = new Set(withPart('sentence'));
  function thenInput(b) {
    let inp = b.getInput('THEN');
    if (!inp) {
      inp = b.appendStatementInput('THEN');
      b.moveInputBefore('THEN', null);
    }
    return inp;
  }
  /** Give a block a place for steps under it, or take off one that holds none. */
  function holdUnder(b, on) {
    if (on) thenInput(b);
    else if (b.getInput('THEN') && !b.getInputTargetBlock('THEN')) b.removeInput('THEN');
  }
  function nestedFrom(b) {
    const first = b.getInputTargetBlock?.('THEN');
    return first ? { body: listFrom(first) } : {};
  }
  function enableNesting(ws) {
    // The blocks that were given a place for the time of the drag.
    const opened = new Set();
    // A step line takes nested steps only where its colon says so (its C is always there then).
    const open = (e) => {
      const dragged = ws.getBlockById(e.blockId);
      const moving = new Set(dragged ? dragged.getDescendants(false).map((x) => x.id) : []);
      for (const b of ws.getAllBlocks(false)) {
        if (!NESTABLE.has(b.type) || b.type === 'pb_line' || moving.has(b.id) || b.getInput('THEN')) continue;
        opened.add(b.id);
        thenInput(b);
        b.render?.();
      }
    };
    // Where the drag took the last step out, its place goes in the same step to undo.
    const close = (e) => {
      const { inGroup, reshape, untold } = window.pbSentence;
      const loose = ws.getBlockById(e.blockId);
      const at = loose && !loose.getParent() && loose.getRelativeToSurfaceXY();
      for (const b of ws.getAllBlocks(false)) {
        if (!NESTABLE.has(b.type)) continue;
        if (b.type === 'pb_line') b.dragOver_(e.group);
        if (!b.getInput('THEN') || b.getInputTargetBlock('THEN')) continue;
        inGroup(e.group, !opened.has(b.id), () =>
          b.type === 'pb_line' ? b.refresh_() : reshape(b, () => holdUnder(b, false)),
        );
        b.render?.();
      }
      opened.clear();
      // What was let go loose stays where it was let go: what it becomes there goes by its place.
      const now = at && loose.getRelativeToSurfaceXY();
      if (now) untold(() => loose.moveBy(at.x - now.x, at.y - now.y));
    };
    ws.addChangeListener((e) => {
      if (e.type === B.Events.BLOCK_DRAG) (e.isStart ? open : close)(e);
    });
  }

  /**
   * What holds a block: the block it stands in, past those before it in its stack. For a pass over many of
   * them: each stack is walked once, however long it is.
   */
  function holders() {
    const known = new Map();
    return (b) => {
      const passed = [];
      let up;
      for (let x = b; ; x = up) {
        if (known.has(x)) {
          up = known.get(x);
          break;
        }
        passed.push(x);
        up = x.getParent();
        if (up?.getNextBlock() !== x) break;
      }
      for (const x of passed) known.set(x, up);
      return up;
    };
  }
  /** What stands in a block: its pieces and the steps under it, never the steps after it. */
  const heldBy = (b) =>
    b
      .getChildren(false)
      .filter((c) => c !== b.getNextBlock())
      .flatMap((c) => c.getDescendants(false));

  /** Switch a block off, or on again. */
  function setDisabled(b, off) {
    if (b.setDisabledReason) b.setDisabledReason(off, 'MANUALLY_DISABLED');
    else b.setEnabled?.(!off);
  }
  /** Whether a block is switched off itself, as the canvas keeps it. */
  const disabledOf = (b) => (b.isEnabled ? !b.isEnabled() : false);

  /**
   * A step's given lines drawn as part of it: a thick top for each given line above it, each a row
   * with the marker "given x" and the line as written.
   */
  function showFused(b, d) {
    const rows = window.pbFused?.rows(d.fusedTop) ?? [];
    if (!rows.length || b.inputList.some((x) => /^FUSED_/.test(x.name))) return false;
    const first = b.inputList[0]?.name;
    rows.forEach((r, i) => {
      const name = `FUSED_${r.where}_${i}`;
      b.appendDummyInput(name).appendField(
        new B.FieldLabel(`▼ given ${r.name}: ${r.sentence}`, `pb-fused pb-fused-${r.where}`),
        `${name}_LABEL`,
      );
      if (r.where === 'top' && first) b.moveInputBefore(name, first);
    });
    return true;
  }

  function connectList(ws, conn, list) {
    const kids = (window.pbFused ? window.pbFused.fold(list) : list).map((m) => built(ws, m));
    for (const b of kids) {
      conn.connect(b.previousConnection);
      conn = b.nextConnection;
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
      const lines = window.pbFused ? window.pbFused.unfold(toModel(b), d.fusedTop) : [toModel(b)];
      if (saysWhich && lines.length) lines.at(-1).canvas = b.id;
      out.push(...lines);
    }
    return out;
  }
  /** Whether the models made now say which block each is of. */
  let saysWhich = false;
  /** What makes models of the blocks, each with the id of its block (`canvas`), for what is asked of them. */
  function withIds(make) {
    saysWhich = true;
    try {
      return make();
    } finally {
      saysWhich = false;
    }
  }

  /** Blockly block -> model block (recursively). */
  function toModel(b) {
    const d = getData(b);
    const keep = (m) => Object.assign(m, keptOf(d));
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
          // Its parts as they stand, so the line opens again as it was left (a test switched away from).
          run: { ...b.parts_(true), ...(b.wrong_ ? { wrong: b.wrong_ } : {}) },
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
          params: d.params ?? '',
          ...(b.readInputs_() ? { inputs: b.readInputs_() } : {}),
          ...(b.from_() ? { inputsFrom: b.from_() } : {}),
          ...(b.code_ ? { inputsCode: b.code_ } : {}),
          ...(d.exported ? { exported: true } : {}),
          ...(f('BOX') === 'TRUE' ? { box: true } : {}),
          ...(d.opts ? { opts: d.opts } : {}),
          ...(d.sets ? { sets: b.sets_() } : {}),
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
      case 'pb_whenever': {
        const lines = d.rows ?? [];
        // What the last line says for the steps in the block (its options, how it is written around them,
        // what its result is called) goes with them to a new row behind it.
        const { kind, sentence, phrase, raw, sig, ...held } = lines.at(-1) ?? {};
        const moves = b.rows_ > lines.length && Object.values(held).some((x) => x !== undefined);
        const lineAt = (i) => {
          if (moves && i === lines.length - 1) return { kind, sentence, phrase, raw };
          return lines[i] ?? { kind: 'step', sentence: '', ...(i === b.rows_ - 1 ? held : {}) };
        };
        return {
          kind: 'whenever',
          rows: Array.from({ length: b.rows_ }, (_, i) => {
            const r = lineAt(i);
            const w = b.readRow_(i);
            const was = r.phrase?.actions?.[0]?.whenever;
            const same =
              was &&
              ['on', 'step', 'ms', 'passes', 'signal', 'once', 'gap', 'delay'].every(
                (k) => (was[k] ?? null) === (w[k] ?? null),
              );
            if (same) return r;
            // An edited or new row: the server writes its line from the row.
            return { ...r, phrase: { actions: r.phrase?.actions ?? [], row: w } };
          }),
          ...(d.settings ? { settings: d.settings } : {}),
          ...(disabledOf(b) ? { skip: true } : {}),
          body: body(),
        };
      }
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
          ...(d.screenshot ? { screenshot: d.screenshot } : {}),
          ...(d.settings ? { settings: d.settings } : {}),
          ...(d.profileName ? { profileName: d.profileName } : {}),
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
            : { kind: 'if', cond: condOf(d, f('COND')), body: body() };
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

  /** Load a spec model into a workspace. */
  async function load(ws, model) {
    ws.clear();
    ws.pbRoots = new Set();
    // The file header (imports, comments) is not a block: kept aside, put back on save.
    const { header, body } = window.pbHeader.split(model.blocks);
    ws.pbHeader = header;
    const fold = (list) => (window.pbFused ? window.pbFused.fold(list) : list);
    // What is loaded is no act to undo.
    const tops = window.pbSentence.inGroup('', false, () =>
      fold(body).map((m) => {
        if (m.kind !== 'parked') return fromModel(ws, m);
        // A parked block is a loose stack again, greyed; its text is kept for an unchanged save.
        const [first, ...more] = fold(m.body).map((x, k) =>
          fromModel(ws, k ? x : { ...x, parked: keptOf(m) }),
        );
        let last = first;
        for (const b of more) {
          last.nextConnection.connect(b.previousConnection);
          last = b;
        }
        return first;
      }),
    );
    // Wait for rendering, then lay top-level blocks out in source order.
    if (Blockly.renderManagement?.finishQueuedRenders) await Blockly.renderManagement.finishQueuedRenders();
    let y = 20;
    const x0 = 20;
    for (const b of tops) {
      const xy = b.getRelativeToSurfaceXY();
      b.moveBy(x0 - xy.x, y - xy.y);
      y += b.getHeightWidth().height + 20;
    }
  }

  /** The model of one file: `file` picks a split file's blocks, null the main file's (untagged). */
  function save(ws, trailer) {
    // Top-level blocks keep file order (creation order); new ones go to the end. Loose stacks go as they
    // lie, from the top: one taken out and brought back is made anew.
    // A loose value block (dragged out of its slot) is not a statement of the spec.
    const tops = ws.getTopBlocks(false).filter((t) => !t.outputConnection && !isLoose(ws, t));
    const header = ws.pbHeader ?? [];
    return {
      blocks: [...header, ...tops.flatMap(listFrom), ...looseOf(ws).map(parkedModel)],
      trailer,
    };
  }

  // ---- query blocks ----
  // A query is built from blocks: operands, AND/OR groups (a nested block is a group, so no
  // parentheses are typed), NOT, and "inside" stages. The blocks write the same text query.
  /** The kinds of query operand, from the library's one table (phrases.schema). */
  const KINDS = () =>
    (schema().queryOperands ?? []).map((k) => ({ ...k, re: new RegExp(k.pattern, k.flags) }));
  /** An operand's kind, as the engines read it: the first whose pattern matches, else an element. */
  const operandKind = (src) => {
    const all = KINDS();
    return all.find((k) => k.re.test(String(src).trim())) ?? all.find((k) => k.kind === 'desc');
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
      this.setColour(role('query'));
      this.setTooltip(
        'One kind of element test: a description, role=, text=, css=, XPath, colours, an image, or a named selector',
      );
    },
  };
  const group = (word, colourRole) => ({
    onchange: keepInQuery,
    customContextMenu(options) {
      queryMenu(this, options);
    },
    init() {
      this.count_ = 2;
      this.setOutput(true, 'Q');
      this.setColour(role(colourRole));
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
  B.Blocks.q_and = group('AND', 'query-all');
  B.Blocks.q_or = group('OR', 'query-any');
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
      this.setColour(role('query-not'));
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
      this.setColour(role('query-inside'));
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
      actions: verbs.map((v) => ({ word: v, help: actionAbout(v) })),
      styles: stylesNote(block).trim(),
      text: firstLine(block.toString()),
    };
  }

  return {
    info,
    helpOf,
    withPart,
    aboutOf,
    load,
    setRoot,
    rootOf,
    rootsOf,
    isLoose,
    leftOut,
    speechless,
    looseOf,
    refreshParked,
    placeLoose,
    watchRoot,
    fromModel,
    save,
    withIds,
    toModel,
    getData,
    setData,
    firstLine,
    titleOf,
    QUERY_TOOLBOX,
    TYPE_PARTS,
    VALUE_PARTS,
    ENTRY_PARTS,
    DEF_META,
    registerParts,
    partValue,
    writtenPart,
    queryToBlocks,
    blocksToQuery,
    formatQuery,
    setFails,
    setTrueWhen,
    TRUE_WHEN,
    tablePreview,
    encodeRows,
    enableNesting,
    holdUnder,
    holders,
    heldBy,
    setDisabled,
    disabledOf,
    refKey,
    decodeRows,
  };
})();
