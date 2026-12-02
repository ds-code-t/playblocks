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

  const getData = (b) => (b.data ? JSON.parse(b.data) : {});
  const setData = (b, d) => {
    b.data = JSON.stringify(d);
  };

  /** Model block -> Blockly block (recursively). */
  function toBlockly(ws, m) {
    const type = `pb_${m.kind}`;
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
        b.setFieldValue(m.sentence, 'SENTENCE');
        b.setFieldValue(m.saveAs || '', 'SAVEAS');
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
    b.initSvg();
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

  const TOOLBOX = {
    kind: 'flyoutToolbox',
    contents: [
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

  return { load, save, toModel, getData, setData, firstLine, TOOLBOX };
})();
