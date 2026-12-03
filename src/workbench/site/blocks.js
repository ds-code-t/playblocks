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
    component: 290,
    call: 275,
    loop: 30,
    if: 50,
    data: 330,
    code: 0,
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
      type: 'pb_component',
      message0: 'component %1 %2 ( %3 ) boxed %4',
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
      colour: COLORS.component,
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
      message0: 'if ( %1 )',
      args0: [{ type: 'field_input', name: 'COND', text: 'condition' }],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'BODY' }],
      message2: 'else %1',
      args2: [{ type: 'input_statement', name: 'ELSE' }],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.if,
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
      type: 'pb_call',
      message0: 'run %1 ( %2 ) save as %3',
      args0: [
        { type: 'field_input', name: 'NAME', text: 'flow' },
        { type: 'field_input', name: 'ARGS', text: 'page' },
        { type: 'field_input', name: 'SAVEAS', text: '' },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: COLORS.call,
      tooltip: 'Run a component (a reusable flow) with its arguments',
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
  B.defineBlocksWithJsonArray(defs);

  // ---- the phrase-step block: a built-in sentence, locked into valid words ----
  // Each phrase is a row: who (actor), the action, then slots for elements and values. Every
  // dropdown comes from the grammar's own schema (phrases.schema), so the block can only build
  // sentences the parser reads. The server writes the sentence back (phrases.write), keeping
  // unchanged phrases exactly as they were typed.
  const schema = () => window.pbSchema || { verbs: [], states: [], ops: [], actors: [], categories: [] };
  const EL = (category = 'Button', text = '') => ({ exact: true, states: [], context: [], text, category });
  const MENU = [
    ['navigate to', 'navigate', () => ({ verb: 'navigate', value: '' })],
    ['go back', 'back', () => ({ verb: 'back' })],
    ['go forward', 'forward', () => ({ verb: 'forward' })],
    ['reload the page', 'reload', () => ({ verb: 'reload' })],
    ['click', 'click', () => ({ verb: 'click', target: EL() })],
    ['double click', 'dblclick', () => ({ verb: 'dblclick', target: EL() })],
    ['right click', 'rightclick', () => ({ verb: 'rightclick', target: EL() })],
    ['hover over', 'hover', () => ({ verb: 'hover', target: EL() })],
    ['enter', 'enter', () => ({ verb: 'enter', value: '', target: EL('Textbox') })],
    ['paste', 'paste', () => ({ verb: 'paste', value: '', target: EL('Textbox') })],
    ['type', 'type', () => ({ verb: 'type', value: '' })],
    ['overwrite', 'overwrite', () => ({ verb: 'overwrite', target: EL('Textbox'), value: '' })],
    ['clear', 'clear', () => ({ verb: 'clear', target: EL('Textbox') })],
    ['select', 'select', () => ({ verb: 'select', value: '', target: EL('Dropdown') })],
    ['check', 'check', () => ({ verb: 'check', target: EL('Checkbox') })],
    ['uncheck', 'uncheck', () => ({ verb: 'uncheck', target: EL('Checkbox') })],
    ['press', 'press', () => ({ verb: 'press', value: 'Enter' })],
    ['scroll to', 'scrollto', () => ({ verb: 'scroll', target: EL('Text') })],
    ['drag', 'drag', () => ({ verb: 'drag', target: EL('Text'), to: EL('Region') })],
    ['attach', 'attach', () => ({ verb: 'attach', value: '', target: EL() })],
    ['wait', 'waitms', () => ({ verb: 'wait', ms: 1000 })],
    ['wait for', 'waitfor', () => ({ verb: 'wait', target: EL('Text'), gone: false })],
    ['switch to the new Tab', 'tabnew', () => ({ verb: 'switch', kind: 'tab', tab: 'new' })],
    ['switch to the previous Tab', 'tabprev', () => ({ verb: 'switch', kind: 'tab', tab: 'previous' })],
    ['close the Tab', 'close', () => ({ verb: 'close', kind: 'tab' })],
    ['accept the next Dialog', 'accept', () => ({ verb: 'dialog', dialog: 'accept' })],
    ['dismiss the next Dialog', 'dismiss', () => ({ verb: 'dialog', dialog: 'dismiss' })],
    ['in (context)', 'context', () => ({ verb: 'context', target: EL('Region') })],
    ['run', 'run', () => ({ verb: 'run', value: '' })],
    ['ensure', 'ensure', () => ({ verb: 'assert', check: 'ensure', target: EL('Text'), expect: 'visible' })],
    ['verify', 'verify', () => ({ verb: 'assert', check: 'verify', target: EL('Text'), expect: 'visible' })],
    ['save', 'save', () => ({ verb: 'save', target: EL('Text'), saveAs: 'value' })],
  ];
  const menuKey = (a) => {
    if (a.verb === 'scroll') return a.target ? 'scrollto' : null;
    if (a.verb === 'wait') return a.ms !== undefined ? 'waitms' : a.target ? 'waitfor' : null;
    if (a.verb === 'switch') return a.tab === 'new' ? 'tabnew' : a.tab === 'previous' ? 'tabprev' : null;
    if (a.verb === 'close') return a.value === undefined && a.kind !== 'window' ? 'close' : null;
    if (a.verb === 'dialog') return a.value === undefined ? a.dialog : null;
    if (a.verb === 'assert') return a.check;
    if (a.verb === 'save') return a.target && a.expect !== 'count' ? 'save' : null;
    if (a.verb === 'select') return a.values ? null : 'select';
    if (a.verb === 'press') return a.target || a.times ? null : 'press';
    return MENU.some((m) => m[1] === a.verb) ? a.verb : null;
  };
  // Element checks the block can build: label -> fields of the check.
  const PRED = [
    ['is visible', { expect: 'visible' }],
    ['is not visible', { expect: 'visible', not: true }],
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
  ];
  const predKey = (a) =>
    PRED.findIndex(
      ([, f]) =>
        f.expect === a.expect &&
        !!f.not === !!a.not &&
        (f.op ?? undefined) === (a.op && a.op !== 'is' ? a.op : undefined),
    );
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

  /** True when the block can show this action as fields (otherwise the phrase stays as text). */
  const editable = (a) => {
    if (a.verb === 'custom') return false;
    if (a.verb === 'assert' && (predKey(a) < 0 || !a.target)) return false;
    return menuKey(a) !== null;
  };

  B.Blocks.pb_phrase = {
    init() {
      this.actions_ = [{ verb: 'click', target: EL('Button', 'Save') }];
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(COLORS.step);
      this.setTooltip('A reusable step: each row is one phrase, built from valid words only');
      this.updateShape_();
    },
    saveExtraState() {
      return { actions: this.actions_ };
    },
    loadExtraState(st) {
      this.actions_ = st.actions;
      this.updateShape_();
    },
    /** Read every row's fields back into actions (unchanged rows keep their original action). */
    readActions_() {
      return this.actions_.map((a, i) => this.readRow_(a, i));
    },
    readRow_(a, i) {
      const p = `R${i}`;
      if (!this.getInput(`${p}_ROW`)) return a;
      const f = (n) => {
        const inp = this.getInput(`${p}_${n}`);
        if (inp?.connection) return inp.connection.targetBlock()?.text_ ?? '';
        return this.getField(`${p}_${n}`) ? this.getFieldValue(`${p}_${n}`) : undefined;
      };
      const initial = this.initial_?.[i];
      const now = JSON.stringify(this.fieldValues_(i));
      if (initial === now) return a;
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
        if (ord === 'none') delete d.ordinal;
        else d.ordinal = Number(ord);
        const t = this.getFieldValue(`${p}_${prefix}TXT`);
        if (t === '') delete d.text;
        else d.text = t;
        if (cat === '(any)') delete d.category;
        else d.category = cat;
        return d;
      };
      if (this.getField(`${p}_CAT`)) out.target = el('', a.target);
      if (this.getField(`${p}_2CAT`)) out.to = el('2', a.to);
      if (f('VAL') !== undefined) out.value = f('VAL');
      if (f('SEC') !== undefined) out.ms = Math.round(Number(f('SEC')) * 1000);
      if (f('AS') !== undefined) out.saveAs = f('AS');
      if (this.getInput(`${p}_INPUT`)) {
        const v = f('INPUT');
        if (v) out.input = v;
        else delete out.input;
      }
      if (f('GONE') !== undefined) out.gone = f('GONE') === 'TRUE';
      if (f('PRED') !== undefined) {
        const [, fields, withValue] = PRED[Number(f('PRED'))];
        delete out.not;
        delete out.op;
        Object.assign(out, fields);
        if (!withValue) delete out.value;
        else if (out.value === undefined) out.value = '';
      }
      return out;
    },
    fieldValues_(i) {
      const out = {};
      const row = this.inputList.filter((inp) => inp.name.startsWith(`R${i}_`));
      for (const inp of row) {
        for (const fld of inp.fieldRow) if (fld.name) out[fld.name] = fld.getValue();
        const child = inp.connection?.targetBlock();
        if (child?.type === 'pb_pill') out[inp.name] = child.text_;
      }
      return out;
    },
    setVerb_(i, key) {
      this.actions_ = this.readActions_();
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
    addPhrase_() {
      this.actions_ = this.readActions_();
      this.actions_.push({ verb: 'click', target: EL() });
      this.updateShape_(this.actions_.length - 1);
    },
    removePhrase_() {
      if (this.actions_.length < 2) return;
      this.actions_ = this.readActions_();
      this.actions_.pop();
      this.updateShape_();
    },
    elementFields_(input, p, prefix, d) {
      const cats = [
        ...new Set([
          '(any)',
          'it',
          ...(schema().categories || []).map((c) => c.replace(/\b\w/g, (x) => x.toUpperCase())),
          ...(d?.category ? [d.category] : []),
        ]),
      ];
      const isIt = d && 'it' in d;
      input
        .appendField(new B.FieldDropdown(ORDS.map(([l, v]) => [l || 'the', v])), `${p}_${prefix}ORD`)
        .appendField(new B.FieldTextInput(isIt ? '' : (d?.text ?? '')), `${p}_${prefix}TXT`)
        .appendField(new B.FieldDropdown(cats.map((c) => [c, c])), `${p}_${prefix}CAT`);
      this.setFieldValue(isIt ? 'none' : ordOpt(d?.ordinal), `${p}_${prefix}ORD`);
      this.setFieldValue(isIt ? 'it' : (d?.category ?? '(any)'), `${p}_${prefix}CAT`);
    },
    /** Rebuild every row from this.actions_; rows whose fields are untouched read back as-is. */
    updateShape_(changed) {
      for (const inp of [...this.inputList]) this.removeInput(inp.name);
      // "User Alice" in the sentence; the dropdown shows the names ("User" alone is the test's own).
      const actors = ['(current)', 'I', 'User', ...(schema().actors || []).map((x) => x.name)];
      this.initial_ = [];
      this.actions_.forEach((a, i) => {
        const p = `R${i}`;
        let row = this.appendDummyInput(`${p}_ROW`);
        let k = 0;
        // A value slot holds a pill (data-model decision 15): text, a reference, a function...
        const pill = (name, v) => {
          const inp = this.appendValueInput(`${p}_${name}`).setCheck('Pill');
          if (this.workspace) {
            const pb = this.workspace.newBlock('pb_pill');
            pb.setPill_(v ?? '');
            if (this.rendered) {
              pb.initSvg();
              pb.render();
            }
            inp.connection.connect(pb.outputConnection);
          }
          row = this.appendDummyInput(`${p}_D${k++}`);
        };
        if (i) row.appendField(this.actions_[i - 1].verb === 'context' ? ',' : 'then');
        if (!editable(a)) {
          row.appendField(
            new B.FieldLabelSerializable(a.verb === 'custom' ? '(project step)' : '(phrase kept as typed)'),
            `${p}_TXTONLY`,
          );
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
            if (v !== menuKey(this.readRow_(this.actions_[i], i))) setTimeout(() => this.setVerb_(i, v));
            return v;
          },
        );
        row.appendField(verb, `${p}_VERB`);
        this.setFieldValue(menuKey(a), `${p}_VERB`);
        const text = (name, v) =>
          name === 'VAL' ? pill(name, v) : row.appendField(new B.FieldTextInput(v ?? ''), `${p}_${name}`);
        switch (a.verb) {
          case 'navigate':
          case 'type':
          case 'press':
            text('VAL', a.value);
            break;
          case 'enter':
          case 'paste':
          case 'select':
          case 'attach':
            text('VAL', a.value);
            row.appendField(
              a.verb === 'enter' || a.verb === 'paste' ? 'into' : a.verb === 'select' ? 'from' : 'to',
            );
            this.elementFields_(row, p, '', a.target);
            break;
          case 'overwrite':
            this.elementFields_(row, p, '', a.target);
            row.appendField('with');
            text('VAL', a.value);
            break;
          case 'drag':
            this.elementFields_(row, p, '', a.target);
            row.appendField('to');
            this.elementFields_(row, p, '2', a.to);
            break;
          case 'wait':
            if (a.ms !== undefined) {
              row.appendField(new B.FieldNumber(a.ms / 1000, 0), `${p}_SEC`).appendField('seconds');
            } else {
              this.elementFields_(row, p, '', a.target);
              row
                .appendField('to disappear')
                .appendField(new B.FieldCheckbox(a.gone ? 'TRUE' : 'FALSE'), `${p}_GONE`);
            }
            break;
          case 'assert':
            this.elementFields_(row, p, '', a.target);
            row.appendField(
              new B.FieldDropdown(
                PRED.map(([l], k) => [l, String(k)]),
                (v) => {
                  const needs = !!PRED[Number(v)][2];
                  if (needs !== !!this.getField(`${p}_VAL`))
                    setTimeout(() => {
                      this.actions_ = this.readActions_();
                      this.updateShape_(i);
                    });
                  return v;
                },
              ),
              `${p}_PRED`,
            );
            this.setFieldValue(String(predKey(a)), `${p}_PRED`);
            if (PRED[predKey(a)][2]) text('VAL', a.value);
            break;
          case 'save':
            this.elementFields_(row, p, '', a.target);
            row.appendField('as');
            text('AS', a.saveAs);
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
          case 'close':
          case 'dialog':
            break;
          default:
            if (a.target) this.elementFields_(row, p, '', a.target);
        }
        this.appendEndRowInput(`${p}_END`);
        // A row rebuilt because the person changed it is not "untouched".
        this.initial_[i] = i === changed ? '' : JSON.stringify(this.fieldValues_(i));
      });
      if (this.rendered) this.render();
    },
  };

  const getData = (b) => (b.data ? JSON.parse(b.data) : {});
  const setData = (b, d) => {
    b.data = JSON.stringify(d);
  };

  /** Model block -> Blockly block (recursively). */
  function toBlockly(ws, m) {
    const phrase = m.kind === 'step' && m.phrase;
    const type = phrase ? 'pb_phrase' : `pb_${m.kind}`;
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
        if (phrase) {
          b.loadExtraState({ actions: phrase.actions });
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
      case 'component':
        b.setFieldValue(m.name, 'NAME');
        b.setFieldValue(m.title, 'TITLE');
        b.setFieldValue(m.params, 'PARAMS');
        b.setFieldValue(m.box ? 'TRUE' : 'FALSE', 'BOX');
        break;
      case 'call':
        b.setFieldValue(m.name, 'NAME');
        b.setFieldValue(m.args, 'ARGS');
        b.setFieldValue(m.saveAs || '', 'SAVEAS');
        break;
      case 'loop':
        b.setFieldValue(m.keyword, 'KEYWORD');
        b.setFieldValue(m.head_, 'HEAD');
        break;
      case 'if':
        b.setFieldValue(m.cond, 'COND');
        extra.hasElse = !!m.else;
        break;
      case 'data':
        b.setFieldValue(m.format, 'FORMAT');
        b.setFieldValue(m.name, 'NAME');
        b.setFieldValue(firstLine(m.text), 'PREVIEW');
        extra.text = m.text;
        break;
      case 'code':
        b.setFieldValue(firstLine(m.code), 'PREVIEW');
        extra.code = m.code;
        break;
    }
    setData(b, extra);
    if (m.body) connectList(ws, b.getInput('BODY').connection, m.body);
    if (m.kind === 'if' && m.else) connectList(ws, b.getInput('ELSE').connection, m.else);
    for (const d of b.getDescendants(false)) d.initSvg();
    b.render();
    return b;
  }

  function connectList(ws, conn, list) {
    let c = conn;
    for (const m of list) {
      const child = toBlockly(ws, m);
      c.connect(child.previousConnection);
      c = child.nextConnection;
    }
  }

  function listFrom(first) {
    const out = [];
    for (let b = first; b; b = b.getNextBlock()) out.push(toModel(b));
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
          ...(d.mod ? { mod: d.mod } : {}),
          body: body(),
        });
      case 'pb_describe':
        return keep({ kind: 'describe', title: f('TITLE'), ...(d.mod ? { mod: d.mod } : {}), body: body() });
      case 'pb_phrase': {
        const edited = b.readActions_();
        return keep({
          kind: 'step',
          sentence: d.sentence ?? '',
          ...(d.saveAs ? { saveAs: d.saveAs } : {}),
          phrase: {
            actions: d.phrase?.actions ?? [],
            raw: d.phrase?.raw ?? { phrases: [], joins: [] },
            edited,
          },
        });
      }
      case 'pb_step':
        return keep({
          kind: 'step',
          sentence: f('SENTENCE'),
          ...(f('SAVEAS') ? { saveAs: f('SAVEAS') } : {}),
        });
      case 'pb_group':
        return keep({
          kind: 'group',
          title: f('TITLE'),
          ...(f('BOX') === 'TRUE' ? { box: true } : {}),
          body: body(),
        });
      case 'pb_component':
        return keep({
          kind: 'component',
          name: f('NAME'),
          title: f('TITLE'),
          params: f('PARAMS'),
          ...(d.exported ? { exported: true } : {}),
          ...(f('BOX') === 'TRUE' ? { box: true } : {}),
          body: body(),
        });
      case 'pb_call':
        return keep({
          kind: 'call',
          name: f('NAME'),
          args: f('ARGS'),
          ...(f('SAVEAS') ? { saveAs: f('SAVEAS') } : {}),
        });
      case 'pb_loop':
        return keep({ kind: 'loop', keyword: f('KEYWORD'), head_: f('HEAD'), body: body() });
      case 'pb_if': {
        const elseFirst = b.getInputTargetBlock('ELSE');
        const m = { kind: 'if', cond: f('COND'), body: body() };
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

  async function load(ws, model) {
    ws.clear();
    const tops = model.blocks.map((m) => toBlockly(ws, m));
    // Wait for rendering, then lay top-level blocks out in source order.
    if (Blockly.renderManagement?.finishQueuedRenders) await Blockly.renderManagement.finishQueuedRenders();
    let y = 20;
    for (const b of tops) {
      const xy = b.getRelativeToSurfaceXY();
      b.moveBy(20 - xy.x, y - xy.y);
      y += b.getHeightWidth().height + 20;
    }
  }

  function save(ws, trailer) {
    // Top-level blocks keep file order (creation order); new ones go to the end.
    const tops = ws.getTopBlocks(false);
    return { blocks: tops.flatMap((t) => listFrom(t)), trailer };
  }

  // ---- data pills (data-model decisions 11 and 15) ----
  // Compact by default and read like the text; colour says the type. Clicking opens the pill
  // editor (type, layers, how it comes back, and the data it points to).
  const PILL_COLORS = {
    text: 160,
    number: 210,
    bool: 20,
    empty: 0,
    list: 180,
    object: 290,
    reference: 260,
    pinned: 320,
    function: 30,
  };
  function pillKind(t) {
    const m = /^\{\{([\s\S]*)\}\}$/.exec(t.trim());
    if (!m || m[1].includes('}}')) return 'text';
    const x = m[1].trim();
    if (/^["']/.test(x)) return 'text';
    if (/^-?\d/.test(x)) return 'number';
    if (/^(true|false)$/.test(x)) return 'bool';
    if (x === 'null') return 'empty';
    if (x.startsWith('[')) return 'list';
    if (x.startsWith('{')) return 'object';
    if (/^[a-zA-Z_]\w*\s*\(/.test(x) || /\|/.test(x.replace(/\\\|/g, ''))) return 'function';
    if (/^[a-z][a-z0-9-]*(\s*,\s*[a-z][a-z0-9-]*)*\s*:/.test(x)) return 'pinned';
    return 'reference';
  }
  function pillLabel(t, kind) {
    const short = (s) => (s.length > 32 ? `${s.slice(0, 30)}…` : s);
    if (kind === 'text') return short(`"${t}"`);
    return short(t.trim().slice(2, -2).trim());
  }
  B.Blocks.pb_pill = {
    init() {
      this.text_ = '';
      this.appendDummyInput().appendField(new B.FieldLabelSerializable('""'), 'LABEL');
      this.setOutput(true, 'Pill');
      this.setColour(PILL_COLORS.text);
    },
    saveExtraState() {
      return { text: this.text_ };
    },
    loadExtraState(st) {
      this.setPill_(st.text);
    },
    /** Log view: show the value this pill resolved to in the last run (or undefined to show the template). */
    showResolved_(info) {
      this.resolved_ = info;
      const kind = this.kind_ ?? pillKind(this.text_);
      const shown = info
        ? typeof info.value === 'string'
          ? `"${info.value}"`
          : JSON.stringify(info.value)
        : pillLabel(this.text_, kind);
      this.setFieldValue(shown.length > 34 ? `${shown.slice(0, 32)}…` : shown, 'LABEL');
      this.setTooltip(
        info
          ? `${this.text_} = ${JSON.stringify(info.value)} (from ${info.layers?.join(', ') || 'text'})`
          : `${kind}: ${this.text_}`,
      );
    },
    setPill_(t) {
      this.text_ = t;
      const kind = pillKind(t);
      this.kind_ = kind;
      this.setColour(PILL_COLORS[kind]);
      this.setFieldValue(pillLabel(t, kind), 'LABEL');
      this.setTooltip(`${kind}: ${t} (click to edit)`);
    },
  };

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
  B.Blocks.q_op = {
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

  const TOOLBOX = {
    kind: 'flyoutToolbox',
    contents: [
      'pb_phrase',
      'pb_pill',
      'pb_step',
      'pb_group',
      'pb_test',
      'pb_describe',
      'pb_component',
      'pb_call',
      'pb_loop',
      'pb_if',
      'pb_data',
      'pb_code',
    ].map((type) => ({ kind: 'block', type })),
  };

  return {
    load,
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
  };
})();
