/* A flow in the blocks: what it takes, on the flow's own block, and how a step runs it, on the run block.

   The run block holds one line that runs a flow, a test or a service call: a slot for each input, the key,
   the named set and how the run goes. Its parts are the program's cut of the line (`run` of `spec.open`
   and `sentence.read`), with what the flow takes as its file declares it, and the line is put together from
   the grammar's own words (`runWords` of the schema, `runText` at lib/steps/runtext.js), so an untouched
   line is saved as it was and the block knows no word of the grammar. A line that says more than the
   block has a place for opens as a line of phrases. */
(() => {
  const B = Blockly;
  const S = window.pbSentence;
  const R = () => window.pbRef;
  const role = (type) => window.pbRole.ofBlock(type);
  const helpOf = (type) => window.pbBlockCatalog?.blocks.find((b) => b.type === type)?.help ?? '';
  const later = (fn) => setTimeout(fn, 0);

  // ---- a name or a key: shown without its quotes, written with them ----
  const quote = () => window.pbSchema?.quotes?.[0] ?? '"';
  const plain = (written) => {
    const s = String(written ?? '');
    const q = quote();
    return s.length > 1 && s.startsWith(q) && s.endsWith(q) ? R().quotedWords(s.slice(1, -1)) : s;
  };
  /** A field's text as the line writes it: as it was where it says the same, else in quotes; nothing for an empty one. */
  const written = (text, was) => {
    if (was !== undefined && plain(was) === text) return was;
    return text ? `${quote()}${R().inQuotes(text)}${quote()}` : undefined;
  };

  // ---- rows that come and go ----
  const { reshape, asOne } = S;
  /** A name nothing has yet: `input`, `input2` … */
  const freeName = (name, taken) => {
    let out = name;
    for (let n = 2; taken(out); n++) out = `${name}${n}`;
    return out;
  };

  // ---- the run block ----
  /** How each verb that runs something writes its line, from the grammar in force. */
  const WORDS = () => window.pbSchema?.runWords ?? {};
  const RUNS = [
    ['run the flow', 'flow'],
    ['run the test', 'test'],
    ['call the service', 'call'],
  ];
  /** The first verb of the grammar that runs a kind of thing. */
  const verbFor = (runs) => Object.keys(WORDS()).find((w) => WORDS()[w].runs === runs);
  /** A flow's or a test's own file and name (`tests/pay.spec.ts > Pays`) that names a test. */
  const TEST_PATH = /\.(spec|test)\.[cm]?[jt]s\s*>/;
  const PICK = svg('<path d="M7 2v10M2 7h10"/>');
  const MENU = svg('<path d="M3 5l4 4 4-4"/>');
  const MORE = svg('<path d="M3.5 7h.01M7 7h.01M10.5 7h.01"/>');
  const CROSS = svg('<path d="M4 4l6 6M10 4l-6 6"/>');
  function svg(path) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="7" fill="${window.pbRole('mark-ink')}" fill-opacity="0.18"/><g stroke="${window.pbRole('mark-ink')}" stroke-width="1.6" fill="none" stroke-linecap="round">${path}</g></svg>`,
    )}`;
  }
  /** A small picture to press, which is no part of what the block says; one that is a `view` alone works on a block nobody may change too. */
  function button(src, tip, press, view = false) {
    const f = new B.FieldImage(src, 14, 14, tip, (field) => {
      const b = field.getSourceBlock();
      if (b && !b.isInFlyout && (view || b.isEditable())) press();
    });
    f.SERIALIZABLE = false;
    f.setTooltip?.(tip);
    // It is no word of the block, so the block's own text leaves it out.
    f.getText_ = () => '';
    return f;
  }
  /** What a declared input is when the line leaves it out. */
  const usually = ({ default: usual }) =>
    `usually ${typeof usual === 'string' ? `"${usual}"` : JSON.stringify(usual)}`;
  /** What a declared input is, after its name: its kind, and its default. */
  const saidOf = (def) =>
    [def.kind, def.default === undefined ? '' : usually(def)].filter(Boolean).join(', ');

  B.Blocks.pb_run = {
    holdsLine_: true,
    init() {
      this.word_ = undefined;
      this.was_ = {};
      this.takes_ = undefined;
      this.rows_ = [];
      this.ticked_ = new Set();
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setInputsInline(true);
      this.setColour(role('pb_run'));
      this.setTooltip(helpOf('pb_run'));
      const changed = (v) => this.heard_(v);
      this.appendDummyInput('HEAD')
        .appendField(
          new B.FieldDropdown(RUNS, (v) => {
            if (!this.laying_ && S.making()) {
              S.openStep();
              reshape(this, () => this.setWord_(verbFor(v)));
            }
            return changed(v);
          }),
          'KIND',
        )
        .appendField(new B.FieldTextInput('Checkout', changed), 'NAME')
        // The list of what can run, read from the folders as they are (the targets op).
        .appendField(
          button(PICK, 'pick from the calls, apps, flows and tests', () => window.pbPickRunTarget?.(this)),
          'PICK',
        )
        .appendField('as')
        .appendField(new B.FieldTextInput('', changed), 'AS')
        .appendField('→')
        .appendField(new B.FieldTextInput(''), 'SAVEAS')
        .appendField(
          button(
            MORE,
            'every way it may be run: a whole map, its set, in isolation …',
            () => {
              this.open_ = !this.open_;
              this.fold_();
            },
            true,
          ),
          'MORE_WAYS',
        );
      this.getField('AS').setTooltip(
        'Its key: what it saves is read by it ({{checkout.total}} for checkout)',
      );
      this.getField('SAVEAS').setTooltip('The name in code of what it gives back');
      this.appendEndRowInput('HEAD_END');
      this.appendValueInput('MAP')
        .setCheck('Operand')
        .appendField(
          button(PICK, 'add an input by its name', () => this.addRow_()),
          'MORE',
        )
        .appendField('and all of');
      this.appendEndRowInput('MAP_END');
      this.setWord_(verbFor('flow'));
    },
    // A copy, an undo and a drag from the tab lay the same rows out again before their blocks go in.
    saveExtraState() {
      const { word, name, profile, as } = this.was_;
      return {
        word: this.word_,
        was: { word, name, profile, as },
        loaded: this.loaded_,
        takes: this.takes_,
        rows: this.rows_.map((r, k) => ({ ...r, name: this.rowName_(k) })),
        ticked: [...this.ticked_],
        set: this.set_(),
        ...(this.getInput('THEN') ? { under: true } : {}),
      };
    },
    loadExtraState(st) {
      this.was_ = st.was ?? {};
      this.loaded_ = st.loaded;
      this.takes_ = st.takes;
      window.pbBlocks.holdUnder(this, !!st.under);
      this.setWord_(st.word ?? this.word_, st.ticked, st.set);
      this.layRows_(st.rows ?? []);
    },
    /** The named set it runs with; one its verb has no place for is kept for a verb that has. */
    set_() {
      return (this.getField('SET') ? this.getFieldValue('SET') : this.kept_) ?? '';
    },
    /** The verb of its line, with the options and the named set that verb takes. */
    setWord_(word, ticked, set = this.set_()) {
      this.word_ = word;
      if (ticked) this.ticked_ = new Set(ticked);
      this.kept_ = set;
      const w = WORDS()[word] ?? { options: {} };
      for (const inp of [...this.inputList]) if (/^HOW/.test(inp.name)) this.removeInput(inp.name);
      const has = !!this.getInput('THEN');
      const put = (inp) => has && this.moveInputBefore(inp.name, 'THEN');
      const changed = (v) => this.heard_(v);
      if (w.profile && (w.runs !== 'test' || set)) {
        const sets = this.takes_?.sets ?? [];
        const row = this.appendDummyInput('HOW_SET').appendField('with the values of its set');
        row.appendField(
          sets.length
            ? new B.FieldDropdown(() => {
                const now = this.getFieldValue('SET') ?? set;
                return [
                  [`the first (${sets[0]})`, ''],
                  ...[...new Set([...sets, ...(now ? [now] : [])])].map((x) => [x, x]),
                ];
              }, changed)
            : new B.FieldTextInput('', changed),
          'SET',
        );
        this.setFieldValue(set, 'SET');
        put(row);
        put(this.appendEndRowInput('HOW_SET_END'));
      }
      const about = window.pbSchema?.about ?? {};
      Object.keys(w.options).forEach((o, i) => {
        // Three to a row.
        const at = `HOW_${Math.floor(i / 3)}`;
        const row = this.getInput(at) ?? this.appendDummyInput(at);
        if (i % 3 === 0) put(row);
        // One that another verb does not take is kept for the verb that does.
        const box = new B.FieldCheckbox(this.ticked_.has(o) ? 'TRUE' : 'FALSE', (v) => {
          this.ticked_[v === 'TRUE' ? 'add' : 'delete'](o);
          return changed(v);
        });
        box.setTooltip(about[o] ?? '');
        row.appendField(box, `O_${i}`).appendField(o, `OL_${i}`);
        if (i % 3 === 2) put(this.appendEndRowInput(`${at}_END`));
      });
      this.fold_();
    },
    /** What the line says nothing of is out of sight until it is asked for (a view alone: the line is the same). */
    fold_() {
      const show = (name, on) => {
        for (const n of [name, `${name}_END`]) this.getInput(n)?.setVisible(on);
      };
      show('MAP', !!this.open_ || !!this.getInputTargetBlock('MAP'));
      show('HOW_SET', !!this.open_ || !!this.getFieldValue('SET'));
      const on = new Set(this.options_());
      const all = Object.keys(WORDS()[this.word_]?.options ?? {});
      for (let row = 0; this.getInput(`HOW_${row}`); row++) {
        const mine = all.slice(row * 3, row * 3 + 3);
        const seen = mine.map((o) => !!this.open_ || on.has(o));
        show(`HOW_${row}`, seen.includes(true));
        mine.forEach((_, i) => {
          for (const f of ['O', 'OL']) this.getField(`${f}_${row * 3 + i}`)?.setVisible(seen[i]);
        });
      }
      if (this.rendered) this.render();
    },
    /** How the run goes: the grammar's words that are ticked. */
    options_() {
      return Object.keys(WORDS()[this.word_]?.options ?? {}).filter((o) => this.ticked_.has(o));
    },
    /** The name of the input a row sets, as it is shown. */
    rowName_(k) {
      return this.rows_[k].declared
        ? this.rows_[k].name
        : (this.getFieldValue(`N_${k}`) ?? this.rows_[k].name);
    },
    /** One row for each input: those its flow declares, in order, then any other the line sets. What stands in their slots goes along by name. */
    layRows_(rows) {
      const held = new Map();
      this.rows_.forEach((_, k) => {
        const b = this.getInputTargetBlock(`IN_${k}`);
        if (b) {
          b.outputConnection.disconnect();
          held.set(this.rowName_(k), b);
        }
      });
      for (const inp of [...this.inputList]) if (/^IN_/.test(inp.name)) this.removeInput(inp.name);
      this.rows_ = rows;
      rows.forEach((r, k) => {
        const inp = this.appendValueInput(`IN_${k}`).setCheck('Operand');
        const def = r.declared ? this.takes_?.inputs?.[r.name] : undefined;
        if (r.declared) {
          const name = new B.FieldLabel(r.name, 'pb-input-name');
          name.setTooltip(def?.help ?? '');
          inp
            .appendField(name)
            .appendField(new B.FieldLabel(def ? saidOf(def) : '', 'pb-input-kind'))
            .appendField(
              button(MENU, 'what it may be set to', () => this.offerFills_(k)),
              `M_${k}`,
            );
        } else
          inp
            .appendField(
              button(CROSS, 'take this input off', () => this.dropRow_(k)),
              `X_${k}`,
            )
            .appendField(new B.FieldTextInput(r.name, (v) => this.heard_(v)), `N_${k}`);
        this.moveInputBefore(inp.name, 'MAP');
        this.moveInputBefore(this.appendEndRowInput(`IN_${k}_END`).name, 'MAP');
        const b = held.get(r.name);
        if (b) inp.connection.connect(b.outputConnection);
        held.delete(r.name);
      });
      for (const b of held.values()) b.dispose(false);
    },
    /** What the flow of its name takes: a slot for each input it declares, and those the line sets kept. */
    setTakes_(takes) {
      if (JSON.stringify(takes ?? null) === JSON.stringify(this.takes_ ?? null)) return;
      const declared = Object.keys(takes?.inputs ?? {});
      const more = this.rows_
        .map((r, k) => ({ name: this.rowName_(k), filled: !!this.getInputTargetBlock(`IN_${k}`), r }))
        .filter((x) => !declared.includes(x.name) && (x.filled || !x.r.declared));
      const lay = () => {
        this.takes_ = takes;
        this.layRows_([
          ...declared.map((name) => ({ name, declared: true })),
          ...more.map(({ name }) => ({ name })),
        ]);
        this.setWord_(this.word_);
      };
      // The slots another name brings are undone with that name, where it is the last change made.
      const last = this.workspace.getUndoStack().at(-1)?.group;
      if (last && last === this.named_) S.inGroup(last, true, () => reshape(this, lay));
      else S.inGroup('', false, lay);
      S.render(this);
    },
    /** A slot for one more input, its name to be written. */
    addRow_() {
      const rows = this.rows_.map((r, k) => ({ ...r, name: this.rowName_(k) }));
      const name = freeName('name', (n) => rows.some((r) => r.name === n));
      asOne(() => {
        reshape(this, () => this.layRows_([...rows, { name }]));
        const b = S.operandBlock(this.workspace, { t: 'value', text: `${quote()}…${quote()}` });
        this.getInput(`IN_${rows.length}`).connection.connect(b.outputConnection);
      });
      S.render(this);
      this.changed_();
    },
    dropRow_(k) {
      const rows = this.rows_.map((r, i) => ({ ...r, name: this.rowName_(i) }));
      asOne(() => {
        this.getInputTargetBlock(`IN_${k}`)?.dispose(false);
        reshape(this, () => this.layRows_(rows.filter((_, i) => i !== k)));
      });
      S.render(this);
      this.changed_();
    },
    /** The parts of its line as they stand; `pieces`: each input with the piece its slot draws, to open again. */
    parts_(pieces = false) {
      const f = (n) => String(this.getFieldValue(n) ?? '').trim();
      const names = Object.fromEntries((this.was_.inputs ?? []).map((i) => [plain(i.name), i.name]));
      const inputs = this.rows_.flatMap((_, k) => {
        const b = this.getInputTargetBlock(`IN_${k}`);
        const name = this.rowName_(k).trim();
        if (!b || !name) return [];
        const piece = pieces ? S.operandPieces(b) : undefined;
        return [
          {
            name: written(name, names[name]),
            value: S.operandText(b),
            ...(piece?.t === 'query' ? { piece } : {}),
          },
        ];
      });
      const map = this.getInputTargetBlock('MAP');
      return {
        word: this.word_,
        name: written(f('NAME'), this.was_.name) ?? '',
        ...(map ? { map: S.operandText(map) } : {}),
        inputs,
        options: this.options_(),
        ...(f('SET') ? { profile: written(f('SET'), this.was_.profile) } : {}),
        ...(f('AS') ? { as: written(f('AS'), this.was_.as) } : {}),
        ...(pieces && this.takes_ ? { takes: this.takes_ } : {}),
      };
    },
    /** The line it writes. */
    sentence_() {
      const words = WORDS()[this.word_];
      return words ? window.pbRunText.runText(words, this.parts_()) : '';
    },
    /** Lay it out from the parts of a line that runs one thing. */
    fill_(run) {
      this.laying_ = true;
      try {
        const { runs, profile, options = {} } = WORDS()[run.word] ?? {};
        this.setFieldValue(runs === 'flow' && TEST_PATH.test(run.name) ? 'test' : runs, 'KIND');
        this.setFieldValue(plain(run.name), 'NAME');
        this.setFieldValue(plain(run.as), 'AS');
        for (const inp of this.inputList)
          if (/^(IN_\d+|MAP)$/.test(inp.name)) inp.connection?.targetBlock()?.dispose(false);
        const declared = Object.keys(run.takes?.inputs ?? {});
        const set = new Map(run.inputs.map((i) => [plain(i.name), i]));
        reshape(this, () => {
          this.was_ = run;
          this.takes_ = run.takes;
          // What its verb has no place for is no part of the line, so it stays as it was.
          const kept = [...this.ticked_].filter((o) => !(o in options));
          this.setWord_(run.word, [...run.options, ...kept], profile ? plain(run.profile) : this.set_());
          this.layRows_([
            ...declared.map((name) => ({ name, declared: true })),
            ...[...set.keys()].filter((n) => !declared.includes(n)).map((name) => ({ name })),
          ]);
        });
        const put = (input, piece) =>
          this.getInput(input).connection.connect(S.operandBlock(this.workspace, piece).outputConnection);
        this.rows_.forEach((r, k) => {
          const i = set.get(r.name);
          if (i) put(`IN_${k}`, i.piece ?? { t: 'value', text: i.value });
        });
        if (run.map) put('MAP', { t: 'value', text: run.map });
        this.fold_();
        this.readLast_ = this.sentence_();
      } finally {
        this.laying_ = false;
      }
      this.wrong_ = run.wrong;
      this.warn_();
    },
    /** What its line gets wrong of the flow it runs, beside any other warning it carries. */
    warn_() {
      this.setWarningText(this.wrong_ ?? null, 'run');
    },
    /** A field of it changed: its line is read again. */
    heard_(v) {
      if (!this.laying_) later(() => this.changed_());
      return v;
    },
    changed_() {
      if (!this.laying_ && !this.isDeadOrDying?.()) S.lineChanged(this);
    },
    /** Whether its line as it stands is the one read last. */
    settled_(text) {
      return text === this.readLast_;
    },
    /** Its line was read again: what the flow it names takes, and what the line gets wrong of it. */
    read_(r, text) {
      if (!r.ok) return;
      this.readLast_ = text;
      this.setTakes_(r.run?.takes);
      this.wrong_ = r.run?.wrong;
      this.warn_();
    },
    /** Its line written another way (a part clipped onto a thing, a value read as a kind): laid out from its reading. */
    lay_(r) {
      if (r.run) this.fill_(r.run);
    },
    /** Where the text of a block in one of its slots starts in its line. */
    startOf_(b) {
      const parts = this.parts_();
      const k = this.rows_.findIndex((_, i) => this.getInputTargetBlock(`IN_${i}`) === b);
      // The line up to the value: written with nothing after it.
      const name = k < 0 ? '' : this.rowName_(k).trim();
      const at = parts.inputs.findIndex((i) => plain(i.name) === name);
      const before = { word: parts.word, name: parts.name, options: [], inputs: [] };
      const upTo =
        k < 0
          ? { ...before, map: parts.map }
          : { ...before, map: parts.map, inputs: parts.inputs.slice(0, at + 1) };
      return window.pbRunText.runText(WORDS()[this.word_], upTo).length - S.operandText(b).length;
    },
    /** What a declared input may be set to, by its kind: each offer goes in as a line writes it. */
    async offerFills_(k) {
      const { name } = this.rows_[k];
      const def = this.takes_?.inputs?.[name];
      const profile = await window.pbProfiles?.profileAt(this);
      let fills = [];
      try {
        fills = await window.pbApi.call('sentence.fills', {
          kind: def?.kind ?? 'data',
          ...(profile ? { profile } : {}),
        });
      } catch (e) {
        window.pbStatus?.(e.message, true);
      }
      const filled = !!this.getInputTargetBlock(`IN_${k}`);
      S.findMenu(this.getField(`M_${k}`).getSvgRoot(), `Find a ${def?.kind ?? 'value'}`, ({ row, head }) => {
        if (filled && def?.default !== undefined)
          row(`leave it out: ${usually(def)}`, 'The line says nothing of it', () => this.put_(k, undefined));
        row('a value kept under a name', 'A reference: {{name}}', () => this.put_(k, '{{name}}'));
        for (const [group, label] of Object.entries({ ...S.KIND_GROUPS, words: 'one of its words' })) {
          const some = fills.filter((f) => f.group === group);
          if (some.length) head(label);
          for (const f of some) row(f.text, f.kind, () => this.put_(k, f.text), `${f.kind} ${f.text}`);
        }
      });
    },
    /** Set a row's input to a value as a line writes it (none: the line leaves it out), read by the grammar first. */
    async put_(k, text) {
      const name = this.rowName_(k);
      const parts = this.parts_();
      const inputs = parts.inputs.filter((i) => plain(i.name) !== name);
      if (text !== undefined) inputs.push({ name: written(name), value: text });
      const line = window.pbRunText.runText(WORDS()[this.word_], { ...parts, inputs });
      const [r] = await S.readLines([line], this);
      if (!r.ok || !r.run)
        return window.pbStatus?.(`The grammar does not read that: ${r.message ?? line}`, true);
      asOne(() => this.fill_(r.run));
      S.render(this);
      // A reference is picked where it stands.
      const b = this.getInputTargetBlock(`IN_${this.rows_.findIndex((x) => x.name === name)}`);
      if (b?.kind_ === 'ref') b.pickRef_(0);
      this.changed_();
    },
    onchange(e) {
      if (this.isInFlyout || e.isUiEvent || this.laying_) return;
      if (e.type === B.Events.BLOCK_CHANGE && e.blockId === this.id && e.name === 'NAME' && e.recordUndo) {
        e.group ||= B.utils.idGenerator.genUid();
        this.named_ = e.group;
      }
      if (e.type === B.Events.BLOCK_CREATE && e.ids?.includes(this.id)) this.changed_();
      if (e.type === B.Events.BLOCK_MOVE && (e.newParentId === this.id || e.oldParentId === this.id))
        this.changed_();
    },
  };

  // ---- what a flow takes, on its own block ----
  /**
   * A default as its field shows it: a text as it is, any other value as code writes it, and a text that
   * would be read as something else (an empty one, a number's digits) in quotes.
   */
  const showDefault = (v, kind) => {
    if (v === undefined) return '';
    return typeof v === 'string' && readDefault(v, kind) === v ? v : JSON.stringify(v);
  };
  /** What a field of a default says: nothing (the call has to fill it), a value of its kind, or a text. */
  const readDefault = (text, kind) => {
    const t = text.trim();
    if (!t) return undefined;
    const kinds = String(kind).split('/');
    // Digits are a number where the input takes one, and the text they are for any other kind (a zip code).
    const number = /^-?\d+(\.\d+)?$/.test(t) && kinds.some((k) => k === 'number' || k === 'integer');
    const coded = /^".*"$/s.test(t) || kinds.includes('data') || (number && !kinds.includes('text'));
    try {
      return coded ? JSON.parse(t) : text;
    } catch {
      return text;
    }
  };

  /** A name that is a number: a map in code gives those first, whatever stands in front of them. */
  const isNumber = (name) => /^\d+$/.test(name);

  /** Named sets of values with their inputs called otherwise (`names`: each name that changes, and what it becomes). */
  const named = (sets, names) =>
    sets &&
    Object.fromEntries(
      Object.entries(sets).map(([set, values]) => [
        set,
        Object.fromEntries(Object.entries(values ?? {}).map(([n, v]) => [names[n] ?? n, v])),
      ]),
    );

  /** Rows of the flow's block: each input by its name, its kind, its default and what it is. */
  const flow = B.Blocks.pb_flow;
  const shape = flow.init;
  Object.assign(flow, {
    init() {
      shape.call(this);
      this.inputs_ = [];
      this.getInput('HEAD')?.appendField(
        button(PICK, 'add an input', () => this.addInput_()),
        'MORE',
      );
    },
    saveExtraState() {
      const [inputs, from, typed] = [this.readInputs_(), this.from_(), this.typed_()];
      return {
        ...(inputs ? { inputs } : {}),
        ...(from ? { from } : {}),
        ...(typed ? { typed } : {}),
        ...(this.code_ ? { code: this.code_ } : {}),
      };
    },
    loadExtraState(st) {
      this.showInputs_(st.inputs, st.code, st.from, st.typed);
    },
    /**
     * Lay a row out for each input (`from`: the name in the file of each that has another; `typed`: what
     * stands in the field of each that is not saved under it); what only running the file tells is shown
     * as the code it is.
     */
    showInputs_(inputs, code, from = {}, typed = {}) {
      for (const inp of [...this.inputList]) if (/^IN_/.test(inp.name)) this.removeInput(inp.name);
      this.code_ = code;
      this.inputs_ = Object.entries(inputs ?? {}).map(([name, def]) => ({
        name,
        def,
        from: from[name] ?? name,
      }));
      this.ask_();
      const asked = (v) => {
        this.ask_();
        return v;
      };
      this.getField('MORE')?.setVisible(!code);
      const place = (inp) => this.moveInputBefore(inp.name, 'BODY');
      if (code) {
        const line = code.replace(/\s+/g, ' ');
        const label = new B.FieldLabel(
          `takes ${line.length > 60 ? `${line.slice(0, 58)}…` : line}`,
          'pb-input-kind',
        );
        label.setTooltip('Worked out in code: change it in the Code view');
        place(this.appendDummyInput('IN_CODE').appendField(label));
      }
      this.inputs_.forEach(({ name, def }, k) => {
        const text = (key, value, tip) => {
          const f = new B.FieldTextInput(value);
          f.setTooltip(tip);
          row.appendField(f, `${key}_${k}`);
          return f;
        };
        const row = this.appendDummyInput(`IN_${k}`).appendField(
          button(CROSS, 'take this input off', () => this.dropInput_(k)),
          `X_${k}`,
        );
        row.appendField('takes');
        text(
          'N',
          typed[name] ?? name,
          'Its name: the steps read it as {{name}}, and a call fills it by it',
        ).setValidator(asked);
        text(
          'K',
          def.kind,
          'Its kind: a value type (date), an element type (Row), a tag (@typeable) or words written out (red/blue), several with slashes',
        ).setValidator(asked);
        row.appendField(
          button(MENU, 'pick a kind', () => this.offerKinds_(k)),
          `KM_${k}`,
        );
        row.appendField('usually');
        text(
          'D',
          showDefault(def.default, def.kind),
          'Its value where a call leaves it out; empty: a call has to fill it',
        ).setValidator(asked);
        row.appendField('–');
        text('H', def.help ?? '', 'What it is, in a sentence');
        place(row);
      });
      this.askNames_();
    },
    /**
     * The name each row is saved under: its own, and for a row with none, with one that another row has or
     * with a number (code puts those in front of all others), the one it had. So no input is lost over its
     * name.
     */
    names_() {
      const said = this.said_();
      const out = said.map((n, k) => (n === this.inputs_[k].name ? n : undefined));
      said.forEach((n, k) => {
        if (out[k] === undefined)
          out[k] =
            n && !isNumber(n) && !out.includes(n)
              ? n
              : freeName(this.inputs_[k].name, (x) => [...out, ...said].includes(x));
      });
      return out;
    },
    /** What stands in the field of each row's name. */
    said_() {
      return this.inputs_.map((_, k) => String(this.getFieldValue(`N_${k}`) ?? '').trim());
    },
    /** What stands in the name's field of each input that is saved under another, by the name it is saved under. */
    typed_() {
      const said = this.said_();
      const other = this.names_().flatMap((n, k) => (n === said[k] ? [] : [[n, said[k]]]));
      return other.length ? Object.fromEntries(other) : undefined;
    },
    /** The name in the file of each input that has another now; undefined for none. */
    from_() {
      const moved = this.names_().flatMap((n, k) =>
        n === this.inputs_[k].from ? [] : [[n, this.inputs_[k].from]],
      );
      return moved.length ? Object.fromEntries(moved) : undefined;
    },
    /**
     * Its named sets of values, each value by the name its input has now. The block keeps them by the names in
     * the file, so an input that gets another name takes along what the sets give it.
     */
    sets_() {
      const now = Object.entries(this.from_() ?? {}).map(([name, was]) => [was, name]);
      return named(window.pbBlocks.getData(this).sets, Object.fromEntries(now));
    },
    /** Sets whose values go by the names the inputs have now, as the block keeps them. */
    keptSets_(sets) {
      return named(sets, this.from_() ?? {});
    },
    /** Its rows changed: what is wrong of them is said once they stand. */
    ask_() {
      if (this.isInFlyout) return;
      clearTimeout(this.asking_);
      this.asking_ = setTimeout(() => {
        if (this.isDeadOrDying?.()) return;
        this.askNames_();
        this.askDeclared_();
      });
    },
    /** Say which rows are not saved under the name they show. */
    askNames_() {
      const wrong = Object.entries(this.typed_() ?? {}).map(([n, said]) => {
        const why = isNumber(said)
          ? `"${said}" is a number and no name for an input`
          : said
            ? `Two inputs are called "${said}"`
            : 'An input has no name';
        return `${why}: it is saved as "${n}" until it has a name of its own`;
      });
      this.setWarningText(wrong.length ? wrong.join('\n') : null, 'name');
    },
    /** Say what its runs would refuse of what it takes and of its sets, in the words `check` says of it once it is saved. */
    async askDeclared_() {
      const [inputs, sets] = [this.readInputs_(), this.sets_()];
      const profile = await window.pbProfiles?.profileAt(this);
      const asking = this.asking_;
      let wrong = [];
      if ((inputs || sets) && !this.code_)
        try {
          wrong = await window.pbApi.call('flows.check', {
            title: this.getFieldValue('TITLE') ?? '',
            inputs: inputs ?? {},
            ...(sets ? { sets } : {}),
            ...(profile ? { profile } : {}),
          });
        } catch (e) {
          window.pbStatus?.(e.message, true);
        }
      if (this.isDeadOrDying?.() || this.asking_ !== asking) return;
      this.setWarningText(wrong.length ? wrong.map((x) => x.problem).join('\n') : null, 'declared');
    },
    /** The inputs as their rows say them; undefined for none. */
    readInputs_() {
      const names = this.names_();
      const rows = this.inputs_.map(({ def }, k) => {
        const f = (key) => String(this.getFieldValue(`${key}_${k}`) ?? '');
        const kind = f('K').trim();
        // One whose field was not touched keeps its value, whatever kind of value it is.
        const as = f('D') === showDefault(def.default, def.kind) ? def.default : readDefault(f('D'), kind);
        const { kind: _k, help: _h, default: _d, ...rest } = def;
        const help = f('H').trim();
        return [
          names[k],
          { kind, ...(help ? { help } : {}), ...rest, ...(as === undefined ? {} : { default: as }) },
        ];
      });
      return rows.length ? Object.fromEntries(rows) : undefined;
    },
    addInput_() {
      const now = this.readInputs_() ?? {};
      const name = freeName('input', (n) => n in now);
      const [from, typed] = [this.from_(), this.typed_()];
      reshape(this, () => this.showInputs_({ ...now, [name]: { kind: 'text' } }, undefined, from, typed));
      S.render(this);
      this.getField(`N_${this.inputs_.length - 1}`)?.showEditor?.();
    },
    dropInput_(k) {
      const gone = this.names_()[k];
      const left = Object.entries(this.readInputs_() ?? {}).filter(([name]) => name !== gone);
      const [from, typed] = [this.from_(), this.typed_()];
      reshape(this, () => this.showInputs_(Object.fromEntries(left), undefined, from, typed));
      S.render(this);
    },
    /** The kinds there are, by what each is; one that is picked goes beside those the input has, or is taken off. */
    offerKinds_(k) {
      const all = window.pbSchema?.slotKinds ?? {};
      const has = String(this.getFieldValue(`K_${k}`) ?? '')
        .split('/')
        .filter(Boolean);
      S.findMenu(this.getField(`KM_${k}`).getSvgRoot(), 'Find a kind', ({ row, head }) => {
        for (const group of ['values', 'things', 'tags']) {
          head(S.KIND_GROUPS[group]);
          for (const kind of all[group] ?? []) {
            const on = has.includes(kind);
            row(
              `${on ? '✓ ' : ''}${kind}`,
              on ? 'Take it off' : 'It may be one of these',
              () =>
                this.setFieldValue((on ? has.filter((x) => x !== kind) : [...has, kind]).join('/'), `K_${k}`),
              kind,
            );
          }
        }
      });
    },
  });
})();
