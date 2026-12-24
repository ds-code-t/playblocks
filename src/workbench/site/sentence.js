/* Sentence blocks: a step is a line of phrases, each phrase a block that can stand
   anywhere in the line, and every thing it acts on or checks is one query object with its parts
   clipped on. The server cuts each line by the grammar's one reading (`sentence.read`, the
   backbone's `readPieces`); joining the blocks' text gives the line back exactly, so an untouched
   line is saved as it was. Every offer in a menu is a line the grammar reads (principle 24): the
   editor asks the grammar first and greys what it refuses, with the grammar's reason.

   The blocks, each found in the block catalog by what it draws (`draws` on its row): the line (one
   step: its phrases in a row; a colon at the end nests steps under it, the C); a phrase of each
   kind, an action (`click …`), a check (`ensure … is visible`), an if, an else and an in … (`in
   the 2nd Row`); a thing (a thing on the page or a value of a type: its head, `the 2nd "Save"
   Button`, and the parts clipped onto it, `with the "x" Text`, folded to one tidy pill when it has
   parts, a click opening it in place); and a value as written (`"Ada"`, `{{order.id}}`, `3`). A
   phrase of no kind of its own is kept as its words in this page's own block. */
window.pbSentence = (() => {
  const B = Blockly;
  const call = (op, input) => window.pbApi.call(op, input);
  const data = (b) => window.pbBlocks.getData(b);
  const setData = (b, d) => window.pbBlocks.setData(b, d);
  const schema = () => window.pbSchema || {};
  const words = (k) => schema().grammar?.[k] || [];

  /** A colour, by its role (roles.css); a block of the catalog names its own. */
  const role = (id) => window.pbRole(id);
  /** The blocks of the catalog that draw a part of a step's reading (`draws` on each row). */
  const drawing = () => window.pbBlockCatalog.blocks.filter((b) => b.draws);
  /** The block of the catalog that draws a kind of phrase (`do`, `check` …), and its row. */
  const phraseRow = (kind) => drawing().find((b) => b.draws.phrase === kind);
  /**
   * A phrase of no kind the catalog draws (the reading's `other`: words it keeps as they are, or a
   * line it does not read) is drawn by this page's own block, which no menu offers.
   */
  const KEPT_AS_WORDS = 'sb_other';
  const phraseType = (kind) => phraseRow(kind)?.type ?? KEPT_AS_WORDS;
  /** The block that draws a piece of a phrase (`query`, `value`) or the whole line (`line`). */
  const drawnBy = (part) =>
    drawing().find((b) => (part === 'line' ? b.draws.line : b.draws.piece === part))?.type;
  const PHRASES = [
    ...drawing()
      .filter((b) => b.draws.phrase)
      .map((b) => b.type),
    KEPT_AS_WORDS,
  ];
  /** Each block this page draws a step with, by what it draws, as the catalog names it. */
  const T = {
    line: drawnBy('line'),
    query: drawnBy('query'),
    value: drawnBy('value'),
    do: phraseType('do'),
    check: phraseType('check'),
    if: phraseType('if'),
    else: phraseType('else'),
    within: phraseType('within'),
  };
  const isPhrase = (b) => !!b && PHRASES.includes(b.type);
  const isLine = (b) => b?.type === T.line;
  /** Whether a block holds one line: a line of phrases, or one that gives each part of its line a place (`holdsLine_`). */
  const holdsLine = (b) => isLine(b) || !!b?.holdsLine_;

  // ---- what is undone and done again ----
  /** Whether a change is being made; one loaded, undone or done again brings what came with it. */
  const making = () => B.Events.isEnabled() && B.Events.getRecordUndo();
  /** Do something in a group of events, recorded to be undone or not. */
  function inGroup(group, recorded, fn) {
    const was = [B.Events.getGroup(), B.Events.getRecordUndo()];
    B.Events.setGroup(group);
    B.Events.setRecordUndo(recorded);
    try {
      return fn();
    } finally {
      B.Events.setGroup(was[0]);
      B.Events.setRecordUndo(was[1]);
    }
  }
  /** Several changes as one step to undo. */
  const asOne = (fn) => inGroup(B.Events.getGroup() || true, B.Events.getRecordUndo(), fn);
  /** A field is taking a value: that change and what comes with it are one step, by the group given back. */
  function openStep() {
    if (B.Events.getGroup()) return B.Events.getGroup();
    B.Events.setGroup(true);
    const mine = B.Events.getGroup();
    setTimeout(() => {
      if (B.Events.getGroup() === mine) B.Events.setGroup(false);
    });
    return mine;
  }
  /** Do something nothing is told of: how it looks alone changes. */
  function untold(fn) {
    B.Events.disable();
    try {
      return fn();
    } finally {
      B.Events.enable();
    }
  }
  // What lies loose near a block drawn anew is pushed aside, whenever that is: never a step to undo, and
  // never one in the middle of another.
  const push = B.BlockSvg.prototype.bumpNeighbours;
  B.BlockSvg.prototype.bumpNeighbours = function () {
    untold(() => push.call(this));
  };
  /** What an event brings about goes with it: undone in the same step, and no step where the event is an undo. */
  function comesOf(e, fn) {
    // The event stands in the undo stack itself, so one of no group is given the one they share.
    if (e.recordUndo && !e.group) e.group = B.utils.idGenerator.genUid();
    return inGroup(e.group, e.recordUndo, fn);
  }
  /**
   * Make a block with all it holds, and only then tell of it: a creation is told with the block as it
   * is at that moment, and done again it makes that.
   */
  function whole(make) {
    const b = untold(make);
    if (B.Events.isEnabled()) B.Events.fire(new B.Events.BlockCreate(b));
    return b;
  }
  const newBlock = (ws, type, state, d) =>
    whole(() => {
      const b = ws.newBlock(type);
      if (d) setData(b, d);
      b.loadExtraState(state);
      return b;
    });
  /**
   * Lay a block out anew: its extra state says all of its layout, so that is what an undo brings back,
   * and what is moved on the way is no step of its own. That has a group to itself: Blockly makes one move
   * of two of a block that follow each other in a group, recorded or not, and an undo would miss the other.
   */
  function reshape(b, fn) {
    const state = () => JSON.stringify(b.saveExtraState());
    if (b.reshaping_ || !B.Events.isEnabled()) return fn();
    b.reshaping_ = true;
    const old = state();
    try {
      inGroup(true, false, fn);
    } finally {
      b.reshaping_ = false;
    }
    const now = state();
    if (old !== now) B.Events.fire(new B.Events.BlockChange(b, 'mutation', null, old, now));
  }

  // ---- text of the blocks ----
  /** A filter the grammar read with nothing after its word ("that is finished") has no slot to fill. */
  const bare = (obj) => !obj || (obj.t === 'value' && !obj.text);
  function operandText(b) {
    if (!b) return '"…"';
    if (b.type === T.value) return b.value_();
    if (b.type === T.query) return queryText(b);
    return '';
  }
  /** A query's head as the line says it: by its parts, whole, or with the setting it names picked from a menu. */
  function headText(b) {
    const f = (n) => (b.getField(n) ? b.getFieldValue(n) : '');
    if (b.parts_) return [f('DET'), f('POS'), f('NAME'), f('TYPE')].filter(Boolean).join(' ');
    return b.getField('SETTING') ? b.around_.join(settingName(b)) : f('HEAD');
  }
  /** The setting a query names, in the quotes its line wrote it in. */
  const settingName = (b) => `${b.quote_}${b.getFieldValue('SETTING')}${b.quote_}`;
  function queryText(b) {
    const f = (n) => (b.getField(n) ? b.getFieldValue(n) : '');
    const head = headText(b);
    return (
      head +
      b.filters_
        .map((x, k) => {
          const c = b.getInputTargetBlock(`F${k}`);
          return `${f(`FW${k}`)}${!c && x.bare ? '' : operandText(c)}${x.rest ?? ''}`;
        })
        .join('')
    );
  }
  function phraseText(b) {
    let out = '';
    b.tpl_.forEach((x, i) => {
      out +=
        x.slot !== undefined
          ? operandText(b.getInputTargetBlock(`X${x.slot}`))
          : (b.getFieldValue(`W${i}`) ?? '');
    });
    return out;
  }
  /** A line's phrase blocks, in order (each sits in its own slot, side by side). */
  function phrasesOf(line) {
    const out = [];
    for (let k = 0; line.getInput(`P${k}`); k++) {
      const p = line.getInputTargetBlock(`P${k}`);
      if (p) out.push({ k, p });
    }
    return out;
  }
  const lastPhrase = (line) => phrasesOf(line).at(-1)?.p;
  /** The phrases with the joins between them, as the line says them. */
  function bodyText(line) {
    return phrasesOf(line)
      .map(({ k, p }, i) => (i ? (line.getField(`J${k}`)?.getValue() ?? ', then ') : '') + phraseText(p))
      .join('');
  }
  function lineText(line) {
    return `${line.lead_ ?? ''}${bodyText(line)}${line.tail_ ?? ''}`;
  }

  // ---- the words a menu offers, from the grammar in force ----
  /** How two phrases may be joined: the grammar's marks and joiners (the schema's phraseJoins). */
  const JOINS = () => window.pbSchema?.phraseJoins ?? [', then '];
  /**
   * Claims a check can make, each with whether it compares with a value: the grammar's states, `is`
   * with a value, and its comparing words as the schema serves them (their form after one thing).
   */
  function claims() {
    const states = words('state').map((s) => [` is ${s}`, false]);
    const compare = (schema().claims || []).map((c) => [c.takes ? ` ${c.claim} ` : ` ${c.claim}`, c.takes]);
    const all = [...states, [' is ', true], ...compare];
    const seen = new Set();
    return all.filter(([w]) => !seen.has(w.trim()) && seen.add(w.trim()));
  }
  /**
   * The words that clip a part onto a thing (`the Row with a Cell`, `the Row in the Table`): the
   * grammar's claim verbs in their filter form (the schema's forms), then its relations.
   */
  const filterWords = () =>
    [...words('claimverb').map((w) => schema().forms?.[w]?.filter ?? w), ...words('relation')].map(
      (w) => ` ${w} `,
    );
  // The grammar's own words: its articles and quantifiers, and its position words after the first
  // few counted ones (an ordinal is any number written as one).
  const DETS = () => [...new Set([...words('article'), ...words('quantifier')])];
  const POSITIONS = () => [...['1st', '2nd', '3rd', '4th', '5th'], ...words('position')];
  const TYPES = () => words('type');
  const VERBS = () => words('verb');

  /** A dropdown that keeps any value it is given and offers the grammar's words. */
  function openDropdown(options, current, onPick) {
    const gen = function () {
      const v = this.getValue?.() ?? current;
      const opts = options();
      const list = opts.map((o) => (Array.isArray(o) ? o : [o.trim() || o, o]));
      if (v !== undefined && !list.some((o) => o[1] === v)) list.unshift([String(v).trim() || String(v), v]);
      // Asked and not answered yet: nothing says that any other word fits, so none is shown as if it did.
      if (this.getSourceBlock?.()?.asked_?.answered === false) {
        const other = list.filter(([, val]) => val !== v).map(([label, val]) => [`… ${label}`, val]);
        return [...list.filter(([, val]) => val === v), [NOT_YET_LABEL, NOT_HERE], ...other];
      }
      // What fits here comes first; what the grammar refuses here goes under a "not here" line.
      const fits = list.filter(([, val]) => val === v || !refused(this, val));
      const not = list.filter(([, val]) => val !== v && refused(this, val));
      return not.length
        ? [...fits, [NOT_HERE_LABEL, NOT_HERE], ...not.map(([label, val]) => [`⊘ ${label}`, val])]
        : fits;
    };
    const f = new B.FieldDropdown(gen);
    // A phrase's words are asked about when it is selected, which the click that opens this does too.
    const show = f.showEditor_;
    f.showEditor_ = function (...given) {
      const b = this.getSourceBlock();
      const open = () => show.apply(this, given);
      // Opened before the answer, it is drawn again with it, unless it was closed or picked from.
      const again = () => {
        if (!this.menu_) return;
        B.DropDownDiv.hideWithoutAnimation();
        open();
      };
      if (isPhrase(b)) whenAnswered(b, open, again);
      else open();
    };
    if (current !== undefined) f.setValue(current);
    // The validator is set after the first value, so building a block never counts as a change.
    // The "not here" line is a heading: picking it changes nothing.
    f.setValidator(function (v) {
      if (v === NOT_HERE) return null;
      if (v === this.getValue() || !onPick) return v;
      return onPick(v) ?? v;
    });
    return f;
  }
  // ---- a setting named in a line: its name from a menu, its value by the setting's own field ----
  /** Whether a query is the setting a phrase changes: what its verb, one that changes settings, acts on. */
  const changes = (query, phrase = query?.getParent()) =>
    phrase?.type === T.do &&
    phrase.getInputTargetBlock('X0') === query &&
    !!query.getField('SETTING') &&
    (schema().settingVerbs || []).includes(phrase.getFieldValue('W0')?.trim());
  /**
   * The menu of a setting's name: the settings a line may set where one is set or cleared, else those a
   * step may read, by the settings panel's groups, each saying what it is when it is pointed at.
   */
  function settingMenu(query, current, changed) {
    const rows = () => {
      const way = changes(query) ? 'set' : 'read';
      return (schema().settingNames || []).filter((r) => r[way]);
    };
    const options = () => {
      const groups = [...new Set(rows().map((r) => r.group))];
      return groups.flatMap((g) => [
        ...(g ? [[`── ${g} ──`, NOT_HERE]] : []),
        ...rows()
          .filter((r) => r.group === g)
          .map((r) => [r.label === r.key ? r.key : `${r.key}: ${r.label}`, r.key]),
      ]);
    };
    const f = openDropdown(options, current, (v) => {
      later(() => drawChoices(query.getParent()));
      return changed(v);
    });
    // Closed, it shows the setting as the line names it.
    f.getText_ = () => f.getValue();
    f.setTooltip(() => (schema().settingNames || []).find((r) => r.key === f.getValue())?.about ?? '');
    const show = f.showEditor_;
    f.showEditor_ = function (...given) {
      show.apply(this, given);
      const about = Object.fromEntries(rows().map((r) => [r.key, r.about]));
      const items = B.DropDownDiv.getContentDiv().querySelectorAll('[role="option"], .blocklyMenuItem');
      this.getOptions(true).forEach(([, key], i) => {
        if (about[key]) items[i]?.setAttribute('title', about[key]);
      });
    };
    return f;
  }
  /** What a value may be where a line gives it to a setting that takes one of a few; none for any other. */
  function choicesOf(value) {
    const phrase = value.getParent();
    const query = isPhrase(phrase) ? phrase.getInputTargetBlock('X0') : undefined;
    if (query?.type !== T.query || !changes(query, phrase)) return undefined;
    const key = query.getFieldValue('SETTING');
    const { field } = (schema().settingNames || []).find((r) => r.key === key) ?? {};
    return field === 'boolean' ? ['true', 'false'] : Array.isArray(field) ? field : undefined;
  }
  /** The value of a setting a phrase sets is drawn as the setting's own choices, again when the setting changes. */
  function drawChoices(phrase) {
    if (!isPhrase(phrase) || phrase.isDeadOrDying?.()) return;
    for (const v of phrase.getChildren(false).filter((b) => b.type === T.value)) {
      if (JSON.stringify(choicesOf(v)) === JSON.stringify(v.choices_)) continue;
      v.layout_();
      if (v.rendered) render(v);
    }
  }

  const NOT_HERE = '\u0000not-here';
  const NOT_HERE_LABEL = '──── not here ────';
  const NOT_YET_LABEL = '──── still being read ────';
  /** What the grammar said about an offer, when the editor asked it before the menu opened. */
  function refused(field, value) {
    const b = field?.getSourceBlock?.();
    return b?.refusals_?.[field.name]?.[value];
  }

  /** How long a menu waits for the grammar's answer (ms); after it, what was asked shows greyed. */
  const ANSWER_WAIT = 2000;
  /**
   * Open a menu of a block's offers once the grammar has answered about them: the click that selects the
   * block opens its menu too, so the answer may still be on its way. `late` hears of an answer that
   * comes after the menu opened without it.
   */
  function whenAnswered(block, open, late) {
    const asked = block.isInFlyout || !lineOf(block) ? undefined : asking(block);
    if (!asked || asked.answered) return open();
    const alive = () => !block.isDeadOrDying?.();
    Promise.race([asked.answer, new Promise((r) => setTimeout(r, ANSWER_WAIT))]).then(() => {
      if (!alive()) return;
      open();
      if (!asked.answered && late) asked.answer.then(() => alive() && late());
    });
  }
  const MENU_AFTER_ANSWER = {
    showContextMenu(e) {
      whenAnswered(this, () => B.BlockSvg.prototype.showContextMenu.call(this, e));
    },
  };

  // ---- blocks ----
  /** The classes the look keys on: the kind of block, its role, and each field's part in it. */
  function decorate(b) {
    setTimeout(() => {
      if (!b.rendered || b.isDeadOrDying?.()) return;
      const root = b.getSvgRoot();
      if (!root) return;
      root.classList.add(`sb-${b.type.replace(/^sb_|^pb_/, '')}`, 'sb-s');
      if (isPhrase(b)) root.classList.add('sb-phrase');
      // How the phrase is drawn is the grammar's (its look: a quiet verb, a repeating word).
      root.classList.toggle('sb-r-rest', b.type === T.do && !!b.look_?.quiet);
      root.classList.toggle('sb-r-loop', !!b.look_?.loop);
      if (b.type === T.value) {
        for (const k of ['ref', 'text', 'num', 'raw']) root.classList.remove(`sb-v-${k}`);
        root.classList.add(`sb-v-${b.cut_ ? b.kind_ : 'raw'}`);
      }
      for (const inp of b.inputList)
        for (const f of inp.fieldRow) {
          const g = f.getSvgRoot?.();
          if (!g) continue;
          if (f.name?.startsWith('W') && b.tpl_?.[Number(f.name.slice(1))]?.joint)
            g.classList.add('sb-joint');
          if (f.name === 'W0' && b.type === T.do) g.classList.add('sb-verb');
          if (f.name?.startsWith('W') && b.type !== T.do && !b.tpl_?.[Number(f.name.slice(1))]?.joint)
            g.classList.add('sb-keyword');
          if (/^J\d+$/.test(f.name ?? '')) g.classList.add('sb-join');
          if (f.name === 'TAIL') g.classList.add('sb-tail');
          if (f.name === 'GHOSTELSE') g.classList.add('sb-ghost-else');
          if (b.type === T.value && /^R\d+$/.test(f.name ?? '')) g.classList.add('sb-chip');
          if (b.type === T.value && /^(T\d+|V)$/.test(f.name ?? '')) g.classList.add('sb-words');
          if (b.type === T.query && f.name === 'NAME') g.classList.add('sb-words');
          if (f.name === 'KINDS') g.classList.add('sb-kinds');
          if (f.name === 'LABEL') g.classList.add('sb-resolved');
          if (/^FX\d+$/.test(f.name ?? '')) g.classList.add('sb-x');
        }
      window.pbLook?.paintSoon(b.workspace);
    });
  }

  /** A phrase: its words and its slots in a row, then the join and the next phrase. */
  function phraseDef(kind) {
    return {
      ...MENU_AFTER_ANSWER,
      init() {
        this.tpl_ = [];
        this.setOutput(true, 'Phrase');
        this.setInputsInline(true);
        this.setColour(kind === 'other' ? role('kept-words') : window.pbRole.ofBlock(this.type));
        this.setTooltip(
          `${phraseRow(kind)?.name ?? 'a'} phrase: right-click for more, or drop another phrase after it`,
        );
      },
      saveExtraState() {
        const tpl = this.tpl_.map((x, i) =>
          x.slot === undefined ? { ...x, text: this.getFieldValue(`W${i}`) ?? x.text } : x,
        );
        return {
          tpl,
          ...(this.look_ ? { look: this.look_ } : {}),
          ...(this.custom_ ? { custom: this.custom_ } : {}),
        };
      },
      loadExtraState(st) {
        this.look_ = st.look ?? null;
        // The custom steps it writes, by name: their words are their definitions' own.
        this.custom_ = st.custom ?? null;
        this.setTemplate_(st.tpl ?? []);
        if (st.build) buildSlots(this, st.build);
      },
      /** Lay out the words and slots; children already in slots stay. */
      setTemplate_(tpl) {
        const kept = {};
        for (const x of this.tpl_)
          if (x.slot !== undefined) {
            const c = this.getInputTargetBlock(`X${x.slot}`);
            if (c) {
              kept[x.slot] = c;
              c.outputConnection.disconnect();
            }
          }
        for (const inp of [...this.inputList]) this.removeInput(inp.name);
        this.tpl_ = tpl;
        let row = null;
        tpl.forEach((x, i) => {
          if (x.slot !== undefined) {
            row = this.appendValueInput(`X${x.slot}`).setCheck('Operand');
            const pending = this.pendingWords_ ?? [];
            for (const [f, n] of pending) row.appendField(f, n);
            this.pendingWords_ = [];
            row = null;
            return;
          }
          const f =
            x.joint && kind !== 'other'
              ? openDropdown(claimOptions, x.text, (v) => this.jointChanged_(i, v))
              : i === 0 && kind === 'do' && !this.custom_
                ? openDropdown(
                    () => VERBS().map((v) => `${v} `),
                    x.text,
                    (v) => {
                      later(() => {
                        decorate(this);
                        lineChanged(this);
                      });
                      return v;
                    },
                  )
                : new B.FieldLabelSerializable(x.text);
          (this.pendingWords_ ??= []).push([f, `W${i}`]);
        });
        if (this.pendingWords_?.length) {
          const tail = this.appendDummyInput('WORDS');
          for (const [f, n] of this.pendingWords_) tail.appendField(f, n);
        }
        this.pendingWords_ = [];
        for (const [slot, c] of Object.entries(kept)) {
          const inp = this.getInput(`X${slot}`);
          if (inp) inp.connection.connect(c.outputConnection);
          else c.dispose(false);
        }
        decorate(this);
      },
      /** A new claim: a value slot after it when it compares with one, none when it does not. */
      jointChanged_(i, v) {
        if (!making() || this.getFieldValue(`W${i}`) === v) return v;
        const takes = claims().find(([w]) => w === v)?.[1];
        const group = openStep();
        later(() => {
          if (this.isDeadOrDying?.()) return;
          const tpl = this.saveExtraState().tpl;
          const after = tpl[i + 1];
          inGroup(group, true, () => {
            if (takes && after?.slot === undefined) {
              const slot = Math.max(-1, ...tpl.filter((x) => x.slot !== undefined).map((x) => x.slot)) + 1;
              tpl.splice(i + 1, 0, { slot });
              reshape(this, () => this.setTemplate_(tpl));
              const v2 = newBlock(this.workspace, T.value, { raw: '"…"' });
              v2.initSvg?.();
              v2.render?.();
              this.getInput(`X${slot}`).connection.connect(v2.outputConnection);
            } else if (takes === false && after?.slot !== undefined) {
              this.getInputTargetBlock(`X${after.slot}`)?.dispose(false);
              tpl.splice(i + 1, 1);
              reshape(this, () => this.setTemplate_(tpl));
            }
          });
          lineChanged(this);
        });
        return v;
      },
      toString() {
        return phraseText(this);
      },
    };
  }
  const claimOptions = () => claims().map(([w]) => w);
  for (const b of drawing()) if (b.draws.phrase) B.Blocks[b.type] = phraseDef(b.draws.phrase);
  B.Blocks[KEPT_AS_WORDS] = phraseDef('other');

  /** The quotes the grammar reads (a text, then any other value), as the program serves them. */
  const quotes = () => schema().quotes || [];
  /** The quote a written value stands in, and its words; undefined when it stands in none. */
  const unquote = (s) => {
    const q = quotes().find((x) => s.length >= 2 && s.startsWith(x) && s.endsWith(x));
    return q === undefined ? undefined : { q, inner: s.slice(q.length, s.length - q.length) };
  };
  /**
   * Words written in quotes (a thing's name): shown and edited without the quotes, kept with them.
   * Typing your own quotes keeps them as typed.
   */
  class WordsField extends B.FieldTextInput {
    getText_() {
      const v = String(this.getValue() ?? '');
      return unquote(v)?.inner ?? v;
    }
    getEditorText_(value) {
      const v = String(value ?? '');
      return unquote(v)?.inner ?? v;
    }
    getValueFromEditorText_(text) {
      const t = String(text ?? '');
      if (unquote(t)) return t;
      const q = unquote(String(this.getValue() ?? ''))?.q ?? quotes()[0] ?? '';
      return `${q}${t}${q}`;
    }
  }

  // ---- values: text, a number, or references shown as chips (no braces, no quotes) ----
  // Where references are is the template module's reading (/lib/template/reference.js), and how a slot
  // is written the grammar's (/lib/backbone/slottext.js).
  const R = () => window.pbRef;
  const S = () => window.pbSlot;
  /**
   * A value as written, cut for showing: a quoted text (its words and the references in it), one
   * reference on its own (whole, whatever it holds), a slot (its kinds and its reference), or a number.
   * Anything else (a list of values, a word) is shown as written.
   */
  function segmentsOf(raw) {
    const s = String(raw ?? '');
    const lone = s === s.trim() ? R()?.onlyReference(s) : undefined;
    if (lone !== undefined) return { open: '', close: '', segs: [{ t: 'ref', v: lone, raw: lone }] };
    const slot = S()?.slotText(s);
    const ref = slot && R()?.onlyReference(slot.rest);
    if (ref !== undefined) return { slot: true, kinds: slot.kinds, segs: [{ t: 'ref', v: ref, raw: ref }] };
    for (const o of quotes()) {
      const c = o;
      if (s.length < 2 || !s.startsWith(o) || !s.endsWith(c)) continue;
      const inner = s.slice(o.length, s.length - c.length);
      if (inner.includes(c) || inner.includes('\\')) return null;
      const segs = [];
      let at = 0;
      for (const r of R()?.references(inner) ?? []) {
        if (r.start > at) segs.push({ t: 'text', v: inner.slice(at, r.start) });
        segs.push({ t: 'ref', v: r.raw, raw: r.raw });
        at = r.end;
      }
      if (at < inner.length || !segs.length) segs.push({ t: 'text', v: inner.slice(at) });
      return { open: o, close: c, segs };
    }
    if (/^-?\d+(\.\d+)?$/.test(s)) return { open: '', close: '', segs: [{ t: 'num', v: s }] };
    return null;
  }
  /** The value as written again, from its pieces (a reference left as it was keeps its spacing). */
  function rawOf(cut) {
    // A slot holds one reference; words beside it, or in its place, make it a text.
    if (cut.slot) {
      const [x, ...more] = cut.segs;
      if (x?.t === 'ref' && !more.length) return S().writeSlot(x.v, cut.kinds);
      const [q] = quotes();
      return rawOf({ open: q, close: q, segs: cut.segs });
    }
    return (
      cut.open +
      cut.segs
        .map((x) =>
          x.t === 'ref' ? `{{${x.raw !== undefined && x.raw.trim() === x.v ? x.raw : x.v}}}` : x.v,
        )
        .join('') +
      cut.close
    );
  }
  /**
   * A colour written as a colour (`#d32f2f`, `rgb(…)`, `rgba(…)`, `hsl(…)`, `hsla(…)`): its form and
   * its red, green, blue and alpha. A bare colour name gets no swatch: a quoted word is usually a
   * name on the page (`the "Orange" Button`).
   */
  function colourOf(text) {
    const t = String(text ?? '').trim();
    let form;
    if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(t)) form = 'hex';
    else if (/^rgba?\(/i.test(t)) form = 'rgb';
    else if (/^hsla?\(/i.test(t)) form = 'hsl';
    else return null;
    const c = colourOf.ctx ?? (colourOf.ctx = document.createElement('canvas').getContext('2d'));
    if (!c) return null;
    // The browser reads every CSS colour: two different starting colours both replaced means it read it.
    const read = (start) => {
      c.fillStyle = start;
      c.fillStyle = t;
      return c.fillStyle;
    };
    const a = read('black');
    if (a !== read('white')) return null;
    let r,
      g,
      bl,
      al = 1;
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(a);
    if (m) [r, g, bl] = m.slice(1).map((x) => parseInt(x, 16));
    else {
      const n = /rgba?\(([^)]+)\)/.exec(a)?.[1].split(',').map(Number);
      if (!n) return null;
      [r, g, bl] = n;
      al = n[3] ?? 1;
    }
    const alphaText = form !== 'hex' ? /[,/]\s*([\d.]+%?)\s*\)$/.exec(t)?.[1] : undefined;
    return { form, r, g, b: bl, a: al, alphaText, upper: form === 'hex' && t !== t.toLowerCase() };
  }
  /** A picked colour (`#rrggbb`) written back in the form the value had, keeping its transparency. */
  function inForm(was, hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const a = was.a;
    const alpha =
      a < 1
        ? Math.round(a * 255)
            .toString(16)
            .padStart(2, '0')
        : '';
    if (was.form === 'hex') {
      const out = `#${hex.slice(1)}${alpha}`;
      return was.upper ? out.toUpperCase() : out.toLowerCase();
    }
    // The colour function it was written with, and its transparency as it was written.
    const written = (...parts) =>
      a < 1
        ? `${was.form}a(${[...parts, was.alphaText ?? a].join(', ')})`
        : `${was.form}(${parts.join(', ')})`;
    if (was.form === 'rgb') return written(r, g, b);
    const [R, G, Bl] = [r, g, b].map((x) => x / 255);
    const max = Math.max(R, G, Bl);
    const min = Math.min(R, G, Bl);
    const l = (max + min) / 2;
    const d = max - min;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    let h = 0;
    if (d) h = max === R ? ((G - Bl) / d) % 6 : max === G ? (Bl - R) / d + 2 : (R - G) / d + 4;
    h = Math.round((h * 60 + 360) % 360);
    const S = Math.round(s * 100);
    const L = Math.round(l * 100);
    return written(h, `${S}%`, `${L}%`);
  }
  const hexOf = (c) => `#${[c.r, c.g, c.b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  const swatchSrc = (c) =>
    `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"><rect x=".5" y=".5" width="13" height="13" rx="3" fill="${hexOf(c)}" fill-opacity="${c.a}" stroke="currentColor" stroke-opacity=".4"/></svg>`,
    )}`;
  /** The colour of a value that is one colour written as a colour, else null. */
  const valueColour = (cut) =>
    cut && cut.open && cut.segs.length === 1 && cut.segs[0].t === 'text' ? colourOf(cut.segs[0].v) : null;

  /**
   * Lines read by the grammar under the profile of the block they belong to, or are to stand after (`{ after }`),
   * so the types of that profile's folder (and their accepts) count, as they do when the lines run.
   */
  const readLines = async (lines, at) => call('sentence.read', { lines, ...(await profileOf(at)) });
  const profileOf = async (at) => (await window.pbProfiles?.under(at)) ?? {};
  /**
   * A value that is one true-or-false reference (`{{true}}`, `"{{false}}"`) is a switch: whether it
   * is on and the other one as written, from the reference reader (`pbPills.switchOf`).
   */
  const switchOf = (cut) =>
    cut?.segs.length === 1 && cut.segs[0].t === 'ref'
      ? window.pbPills?.switchOf?.(`{{${cut.segs[0].v}}}`)
      : undefined;
  // The toggle of a switch, and the gap between it and the word after it.
  const SWITCH = { width: 26, height: 14, gap: 5 };
  const SWITCH_TIP = 'True or false: click to flip it. Shift+click to type a reference instead.';
  /** The toggle: a track in the colour of on or off, with its knob on that side. */
  function switchToggle(on) {
    const el = (name, attrs) => {
      const x = document.createElementNS('http://www.w3.org/2000/svg', name);
      for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, String(v));
      return x;
    };
    const g = el('g', { class: 'pb-switch', 'data-on': on });
    g.append(
      el('rect', {
        width: SWITCH.width,
        height: SWITCH.height,
        rx: SWITCH.height / 2,
        fill: role(on ? 'switch-on' : 'switch-off'),
        stroke: role('mark-ink'),
        'stroke-width': 1,
      }),
      el('circle', {
        cx: on ? SWITCH.width - SWITCH.height / 2 : SWITCH.height / 2,
        cy: SWITCH.height / 2,
        r: SWITCH.height / 2 - 1.5,
        fill: role('mark-ink'),
      }),
    );
    return g;
  }
  /** A text field that says when its editor closes (the value is laid out again only then). */
  class PieceField extends B.FieldTextInput {
    onFinishEditing_(v) {
      super.onFinishEditing_?.(v);
      this.done_?.(v);
    }
    /** A reference chip shows the mark of where its value comes from (the value-style dictionary). */
    getDisplayText_() {
      const t = super.getDisplayText_();
      return this.glyph_ ? `${this.glyph_} ${t}` : t;
    }
    /** A switch (`switch_`: whether it is on, and how to flip it) has its toggle in front of its word. */
    initView() {
      super.initView();
      if (!this.switch_) return;
      const g = this.getSvgRoot();
      g.classList.add('sb-switch');
      g.append(switchToggle(this.switch_.on));
    }
    /** The field is wider by its toggle: the toggle where the word stood, the word after it. */
    updateSize_(margin) {
      super.updateSize_(margin);
      const toggle = this.switch_ && this.getSvgRoot()?.querySelector(':scope > .pb-switch');
      if (!toggle) return;
      const text = this.getTextElement();
      const x = Number(text.getAttribute('x')) || 0;
      const room = SWITCH.width + SWITCH.gap;
      text.setAttribute('x', String(x + room));
      this.size_.width += room;
      this.positionBorderRect_();
      toggle.setAttribute('transform', `translate(${x}, ${(this.size_.height - SWITCH.height) / 2})`);
    }
    /**
     * A click on a switch flips it; with Shift held it opens the editor, as a click on any other
     * value does. A value a run resolved is being read, not edited, so it is not flipped.
     */
    showEditor_(e, ...rest) {
      if (this.switch_ && !e?.shiftKey && !this.getSourceBlock()?.resolved_) this.switch_.flip();
      else super.showEditor_(e, ...rest);
    }
  }
  /** The kinds in front of a slot's reference, as small words: a click opens their menu. */
  class KindsField extends B.FieldLabel {
    EDITABLE = true;
    SERIALIZABLE = false;
    CURSOR = 'pointer';
    isClickable() {
      return !this.getSourceBlock()?.isInFlyout;
    }
    showEditor_() {
      this.open_?.();
    }
  }
  /** A slot cut as the text its reference stands in, for words to go beside it. */
  const plainCut = (cut) => {
    if (!cut?.slot) return cut;
    const [q] = quotes();
    return { open: q, close: q, segs: cut.segs };
  };
  /** The style of a reference by its name (external, constant, live …), from the value-style dictionary. */
  const refStyle = (name) => window.pbPills?.styleOf?.(`{{${name}}}`) ?? 'normal';
  const styleDef = (id) => window.pbPills?.STYLES?.[id] ?? { label: '', glyph: '', dash: '', width: 1 };
  /** A reference's field takes its style, with the mark before its name; whether that changed it. */
  function markStyle(f) {
    const id = refStyle(f.getValue());
    if (f.style_ === id) return false;
    f.style_ = id;
    f.glyph_ = id === 'normal' ? '' : styleDef(id).glyph;
    return true;
  }
  const VALUE_TIP =
    'A value: text, a number, or a reference (the teal chip). Right-click to insert a reference.';
  B.Blocks.sb_value = {
    ...MENU_AFTER_ANSWER,
    init() {
      this.raw_ = '"…"';
      this.setOutput(true, 'Operand');
      this.setInputsInline(true);
      this.setColour(window.pbRole.ofBlock(this.type));
      this.setTooltip(VALUE_TIP);
      // The value without its quotes (`{{x}}` for `"{{x}}"`): what the log view matches a run's values to.
      Object.defineProperty(this, 'text_', {
        get: () => String(this.value_() ?? '').replace(/^(["'\u201c])([\s\S]*)["'\u201d]$/, '$2'),
        configurable: true,
      });
      this.layout_();
    },
    saveExtraState() {
      return { raw: this.value_() };
    },
    loadExtraState(st) {
      this.raw_ = st.raw ?? '"…"';
      this.layout_();
    },
    /** The value as written (`"Order {{order.id}}"`), from its fields as they stand. */
    value_() {
      const cut = this.cut_;
      if (!cut) return this.getField('V') ? this.getFieldValue('V') : this.raw_;
      return rawOf({ ...cut, segs: this.liveSegs_() });
    },
    liveSegs_() {
      return this.cut_.segs.map((x, i) => {
        const f = this.getField(`${x.t === 'ref' ? 'R' : 'T'}${i}`);
        return f ? { ...x, v: f.getValue() } : x;
      });
    },
    /**
     * Set the value as written. The chips and words are laid out again when the cut changes (a
     * reference added or emptied, `{{…}}` typed into the words); a change is one undoable step.
     */
    setValue_(raw) {
      const old = this.raw_;
      if (raw !== old) {
        this.raw_ = raw;
        if (this.workspace && !this.isInFlyout)
          B.Events.fire(
            new B.Events.BlockChange(
              this,
              'mutation',
              null,
              JSON.stringify({ raw: old }),
              JSON.stringify({ raw }),
            ),
          );
      }
      const shape = (c) =>
        JSON.stringify(
          c
            ? [
                c.open,
                c.kinds ?? null,
                c.segs.map((x) => x.t),
                valueColour(c) ? swatchSrc(valueColour(c)) : 0,
                switchOf(c)?.on ?? null,
              ]
            : null,
        );
      const now = segmentsOf(raw);
      const fieldsDiffer = now?.segs.some(
        (x, i) => this.getField(`${x.t === 'ref' ? 'R' : 'T'}${i}`)?.getValue() !== x.v,
      );
      if (shape(now) !== shape(this.cut_) || fieldsDiffer) {
        this.layout_();
        if (this.rendered) render(this);
      } else this.cut_ = now;
      later(() => lineChanged(this));
    },
    /** Its value written a moment after a field took one, in the same step to undo. */
    setLater_(raw) {
      const group = openStep();
      later(() => {
        if (!this.isDeadOrDying?.()) inGroup(group, true, () => this.setValue_(raw()));
      });
    },
    /** An edit ended: an emptied reference goes, the value is written again and the line read again. */
    commit_() {
      this.setLater_(() => {
        const cut = this.cut_;
        const [q] = quotes();
        if (!cut) {
          // Words in a slot of a custom step are a value as they are; any typed in their place stand in quotes.
          const typed = this.value_();
          const words = typed !== this.raw_ && this.getParent()?.custom_ && !/["'{}]/.test(typed);
          return words && !segmentsOf(typed)
            ? rawOf({ open: q, close: q, segs: [{ t: 'text', v: typed }] })
            : typed;
        }
        let segs = this.liveSegs_().filter((x) => x.t !== 'ref' || x.v.trim());
        if (!segs.length) segs = [{ t: 'text', v: '' }];
        if (cut.slot) return rawOf({ ...cut, segs });
        const quoted = cut.open || segs.length > 1 || segs.some((x) => x.t === 'text');
        const open = cut.open || (quoted ? '"' : '');
        const close = cut.open ? cut.close : open;
        const raw = rawOf({ open, close, segs });
        if (!S().readsAsStep(raw)) return raw;
        // A text wholly in parentheses goes in double quotes.
        const inside = segs.map((x) => (x.t === 'text' ? { ...x, v: R().inQuotes(x.v) } : x));
        return rawOf({ open: q, close: q, segs: inside });
      });
    },
    /** One field per word run and per reference; a value the cut does not take is one text field. */
    layout_() {
      const res = this.getInput('RES') ? this.getFieldValue('LABEL') : undefined;
      for (const inp of [...this.inputList]) this.removeInput(inp.name);
      const row = this.appendDummyInput('VAL');
      const cut = segmentsOf(this.raw_);
      this.cut_ = cut;
      this.choices_ = choicesOf(this);
      // A true-or-false value is a switch: 'true' or 'false', else undefined.
      const sw = switchOf(cut);
      this.switch_ = sw ? String(sw.on) : undefined;
      const field = (v, check) => {
        const f = new PieceField(v, check);
        f.SERIALIZABLE = false;
        f.done_ = () => this.commit_();
        return f;
      };
      if (!cut) {
        this.kind_ = 'raw';
        row.appendField(field(this.raw_), 'V');
      } else {
        const colour = valueColour(cut);
        if (colour) {
          const sw = new B.FieldImage(swatchSrc(colour), 14, 14, 'colour', () => this.pickColour_());
          sw.SERIALIZABLE = false;
          row.appendField(sw, 'SWATCH');
        }
        this.kind_ =
          cut.segs.length === 1 && cut.segs[0].t === 'ref'
            ? 'ref'
            : cut.segs[0]?.t === 'num'
              ? 'num'
              : 'text';
        // The kinds of what may fill a slot, in front of its reference: a click changes them.
        if (cut.kinds?.length) {
          const kinds = new KindsField(cut.kinds.join(' / '));
          kinds.open_ = () => openKindsMenu(this);
          row.appendField(kinds, 'KINDS');
        }
        cut.segs.forEach((x, i) => {
          if (x.t === 'ref') {
            const f = field(x.v, (v) => R()?.onlyReference(v) ?? String(v).trim());
            // Its style as it is made, so it is not drawn a second time for it.
            markStyle(f);
            if (sw) f.switch_ = { on: sw.on, flip: () => this.flipSwitch_() };
            row.appendField(f, `R${i}`);
          } else if (this.choices_ && cut.segs.length === 1) {
            const pick = openDropdown(
              () => this.choices_,
              x.v,
              (v) => {
                // A choice is a word, in quotes whatever stood there (a number stands without).
                const [open, close] = cut.open ? [cut.open, cut.close] : ['"', '"'];
                this.setLater_(() => rawOf({ open, close, segs: [{ t: 'text', v }] }));
                return v;
              },
            );
            pick.SERIALIZABLE = false;
            row.appendField(pick, `T${i}`);
          } else row.appendField(field(x.v), `T${i}`);
        });
      }
      if (res !== undefined) {
        this.appendDummyInput('RES').appendField(new B.FieldLabel(res), 'LABEL');
      }
      decorate(this);
      setTimeout(() => {
        if (!this.isDeadOrDying?.()) this.restyle_();
      });
    },
    /** The swatch's picker: the colour chosen is written back in the form the value had. */
    pickColour_() {
      const cut = this.cut_;
      const was = valueColour(cut);
      if (!was || this.isInFlyout) return;
      const input = document.createElement('input');
      input.type = 'color';
      input.value = hexOf(was);
      input.style.cssText = 'position:fixed;left:-100px;top:-100px;opacity:0';
      document.body.append(input);
      const put = () => this.setValue_(rawOf({ ...cut, segs: [{ t: 'text', v: inForm(was, input.value) }] }));
      input.addEventListener('change', () => {
        put();
        input.remove();
      });
      input.addEventListener('blur', () => setTimeout(() => input.remove(), 0));
      input.click();
    },
    /** Flip a switch: its value becomes the other of true and false, its quotes kept. */
    flipSwitch_() {
      const sw = switchOf(this.cut_);
      if (sw) this.setValue_(rawOf({ ...this.cut_, segs: segmentsOf(sw.flipped).segs }));
    },
    /**
     * The references of its step that cannot be read (a hint's `refs`, their insides as the step writes
     * them) and what is said of them: each that stands here is marked, the whole value when it is drawn
     * without chips.
     */
    setUnread_(refs, why) {
      const raw = String(this.value_() ?? '');
      this.unread_ = refs?.some((r) => raw.includes(`{{${r}}}`)) ? { refs, why } : undefined;
      this.restyle_();
    },
    /**
     * Where its value comes from, drawn on it: each reference chip by its own style (dashed for an
     * external reference, a mark before its name), and the whole value when it is fixed when a browser
     * opens (a property given on the opening step).
     */
    restyle_() {
      const root = this.getSvgRoot?.();
      root?.toggleAttribute('data-pb-unread', !!this.unread_ && !this.cut_);
      if (!this.cut_) return;
      this.cut_.segs.forEach((x, i) => {
        if (x.t !== 'ref') return;
        const f = this.getField(`R${i}`);
        if (!f) return;
        if (markStyle(f)) f.forceRerender?.();
        const id = f.style_;
        const st = styleDef(id);
        const unread = this.unread_?.refs.includes(f.getValue()) ? this.unread_.why : undefined;
        f.setTooltip?.(
          unread ?? (id !== 'normal' ? `${st.label}: ${st.help}` : this.switch_ ? SWITCH_TIP : VALUE_TIP),
        );
        const g = f.getSvgRoot?.();
        if (g) g.dataset.pbStyle = id;
        g?.toggleAttribute('data-pb-unread', !!unread);
      });
      // The style its outline shows: fixed, or its lone reference's, else normal.
      this.style_ = this.fixed_
        ? 'fixed'
        : this.kind_ === 'ref'
          ? (this.getField('R0')?.style_ ?? 'normal')
          : 'normal';
      if (root) root.dataset.pbStyle = this.style_;
    },
    /** Fixed when a browser opens: a property's name or value on the step that opens it. */
    setFixed_(on) {
      if (!!this.fixed_ === !!on) return;
      this.fixed_ = !!on;
      const st = styleDef('fixed');
      this.setTooltip(on ? `${st.label}: ${st.help}` : VALUE_TIP);
      this.restyle_();
    },
    /** Open the value picker (the data tree, layers, defaults, kinds) on the reference chip at `i`. */
    pickRef_(i) {
      const seg = () => this.cut_?.segs[i];
      if (seg()?.t !== 'ref' || !window.pbEditReference) return;
      window.pbEditReference(this, {
        get: () => `{{${this.getField(`R${i}`)?.getValue() ?? seg().v}}}`,
        set: (text) => {
          const cut = this.cut_;
          const segs = this.liveSegs_();
          const inner = R()?.onlyReference(text);
          if (inner !== undefined) segs[i] = { t: 'ref', v: inner };
          else segs[i] = { t: 'text', v: text };
          this.setValue_(rawOf({ ...cut, segs }));
        },
        ownEvents: true,
      });
    },
    /** Put a reference at the end (a number or a lone reference becomes a text holding it). */
    addRef_(name = 'name') {
      const cut = plainCut(this.cut_) ?? { open: '"', close: '"', segs: [{ t: 'text', v: this.value_() }] };
      let segs = this.cut_ ? this.liveSegs_() : cut.segs.map((y) => ({ ...y }));
      if (segs.length === 1 && segs[0].t === 'text' && !segs[0].v) segs = [];
      if (segs[0]?.t === 'num') segs = [{ t: 'text', v: segs[0].v }];
      const open = cut.open || '"';
      const close = cut.open ? cut.close : '"';
      const end = segs.at(-1);
      if (end?.t === 'ref') segs.push({ t: 'text', v: ' ' });
      else if (end?.t === 'text' && end.v && !/\s$/.test(end.v)) end.v += ' ';
      segs.push({ t: 'ref', v: name });
      this.setValue_(rawOf({ open, close, segs }));
      this.editLast_('R');
    },
    /** Words after the last reference, to type into. */
    addText_() {
      const cut = plainCut(this.cut_);
      if (!cut) return;
      const segs = this.liveSegs_();
      segs.push({ t: 'text', v: ' …' });
      this.setValue_(rawOf({ open: cut.open || '"', close: cut.open ? cut.close : '"', segs }));
      this.editLast_('T');
    },
    /** Open the editor of the last chip or the last words (after the layout has drawn them). */
    editLast_(prefix) {
      setTimeout(() => {
        const f = [...this.inputList.flatMap((i) => i.fieldRow)]
          .filter((x) => x.name?.startsWith(prefix))
          .at(-1);
        try {
          f?.showEditor?.();
        } catch {}
      }, 60);
    },
    /** Log view: the value it resolved to in the run, shown after it (undefined shows the value alone). */
    showResolved_(info) {
      this.resolved_ = info;
      if (!info) {
        if (this.getInput('RES')) this.removeInput('RES');
        this.setTooltip(VALUE_TIP);
        return;
      }
      const shown = typeof info.value === 'string' ? `"${info.value}"` : JSON.stringify(info.value);
      if (!this.getInput('RES')) this.appendDummyInput('RES').appendField(new B.FieldLabel(''), 'LABEL');
      this.setFieldValue(shown.length > 34 ? `${shown.slice(0, 32)}…` : shown, 'LABEL');
      this.setTooltip(
        `${this.text_} = ${JSON.stringify(info.value)} (from ${info.layers?.join(', ') || 'text'})`,
      );
    },
    toString() {
      return this.value_();
    },
  };

  /** The query object: its head by part, and the parts clipped onto it. */
  B.Blocks.sb_query = {
    ...MENU_AFTER_ANSWER,
    init() {
      this.parts_ = true;
      this.head_ = {};
      this.filters_ = [];
      this.setOutput(true, 'Operand');
      this.setInputsInline(true);
      this.setColour(window.pbRole.ofBlock(this.type));
      this.setTooltip(
        'A thing on the page (or a value of a type): right-click to clip on a position, a name, or "with …"',
      );
      this.layout_();
    },
    saveExtraState() {
      const f = (n) => (this.getField(n) ? this.getFieldValue(n) : undefined);
      return {
        parts: this.parts_,
        head: this.parts_
          ? { det: f('DET'), pos: f('POS'), name: f('NAME'), type: f('TYPE') }
          : {
              text: headText(this),
              ...(f('SETTING') === undefined ? {} : { setting: settingName(this) }),
            },
        filters: this.filters_.map((x, k) => ({
          word: f(`FW${k}`) ?? x.word,
          rest: x.rest ?? '',
          ...(x.bare ? { bare: true } : {}),
        })),
      };
    },
    loadExtraState(st) {
      this.parts_ = st.parts;
      this.head_ = st.head ?? {};
      this.filters_ = st.filters ?? [];
      this.layout_();
      if (st.build) buildFilters(this, st.build);
    },
    /** Lay the query out from parts_, head_ and filters_; filled filter slots stay. */
    layout_() {
      const kept = this.filters_.map((_, k) => {
        const c = this.getInputTargetBlock?.(`F${k}`);
        if (c) c.outputConnection.disconnect();
        return c;
      });
      for (const inp of [...this.inputList]) this.removeInput(inp.name);
      const head = this.appendDummyInput('HEADROW');
      const changed = (v) => {
        later(() => lineChanged(this));
        return v;
      };
      if (this.parts_) {
        const h = this.head_;
        if (h.det !== undefined) head.appendField(openDropdown(DETS, h.det, changed), 'DET');
        if (h.pos !== undefined) head.appendField(openDropdown(POSITIONS, h.pos, changed), 'POS');
        if (h.name !== undefined) head.appendField(new WordsField(h.name, changed), 'NAME');
        if (h.type !== undefined) head.appendField(openDropdown(TYPES, h.type, changed), 'TYPE');
      } else if (this.head_.setting) {
        // The words around the name are the line's own; the name is picked from the settings there are.
        this.around_ = this.head_.text.split(this.head_.setting);
        this.quote_ = this.head_.setting[0];
        head.appendField(new B.FieldLabel(this.around_[0].trim()));
        head.appendField(settingMenu(this, this.head_.setting.slice(1, -1), changed), 'SETTING');
        head.appendField(new B.FieldLabel(this.around_[1].trim()));
      } else head.appendField(new B.FieldTextInput(this.head_.text ?? '', changed), 'HEAD');
      this.filters_.forEach((x, k) => {
        const inp = this.appendValueInput(`F${k}`).setCheck('Operand');
        inp.appendField(openDropdown(filterWords, x.word, changed), `FW${k}`);
        if (kept[k]) inp.connection.connect(kept[k].outputConnection);
        if (x.rest)
          this.appendDummyInput(`FR${k}`).appendField(new B.FieldLabelSerializable(x.rest), `FRT${k}`);
        // An × on hover takes this part off, wherever it stands (the line is read again without it).
        const x_ = new B.FieldImage(CROSS, 10, 10, 'take off', () => {
          if (!this.isInFlyout) takeOff(this, k);
        });
        x_.SERIALIZABLE = false;
        x_.setTooltip?.(`Take off "${x.word.trim()} …"`);
        this.appendDummyInput(`FX${k}`).appendField(x_, `FX${k}`);
      });
      for (let k = this.filters_.length; k < kept.length; k++) kept[k]?.dispose(false);
      decorate(this);
    },
    /**
     * Blockly writes the words of a folded block at every draw, and measures them anew each time, at a cost
     * that grows with how deep the block stands: they are written where they changed.
     */
    updateCollapsed() {
      const { COLLAPSED_FIELD_NAME, COLLAPSED_INPUT_NAME } = B.constants;
      const said =
        this.isCollapsed() &&
        this.getFieldValue(COLLAPSED_FIELD_NAME) === this.toString() &&
        this.inputList.every((i) => i.name === COLLAPSED_INPUT_NAME || !i.isVisible());
      if (!said) B.BlockSvg.prototype.updateCollapsed.call(this);
    },
    /** The head's text, for the folded pill: `the "Save" Button  +1`. */
    toString() {
      const head = headText(this);
      const n = this.filters_.length;
      return n ? `${head}  +${n} ${n === 1 ? 'part' : 'parts'}` : head;
    },
  };

  /** The fold arrows of a line's nested steps: open (▾) and folded (▸). */
  const arrow = (d) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><path d="${d}" fill="${role('step-line')}"/></svg>`)}`;
  const ARROW_OPEN = arrow('M2 4h8l-4 5z');
  const ARROW_SHUT = arrow('M4 2v8l5-4z');
  /** The × that takes a part off a query. */
  const CROSS = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><path d="M2 2l6 6M8 2l-6 6" stroke="${role('mark-ink')}" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  )}`;

  /** One step: its phrases in a row, a colon and the steps nested under it. */
  B.Blocks.pb_line = {
    init() {
      this.lead_ = '';
      this.tail_ = '';
      this.colon_ = false;
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setInputsInline(true);
      this.setColour(window.pbRole.ofBlock(this.type));
      this.setTooltip(
        'A step: its phrases side by side. Drop a phrase in the empty slot at its end; a colon nests steps under it.',
      );
      this.appendDummyInput('END').appendField(new B.FieldLabelSerializable(''), 'TAIL');
      this.setSlots_([]);
    },
    /** All of its layout: its words, the join of each slot, and whether steps may nest under it. */
    saveExtraState() {
      const joins = [];
      for (let k = 1; this.getInput(`P${k}`); k++) joins.push(this.getField(`J${k}`).getValue());
      return {
        lead: this.lead_,
        tail: this.tail_,
        colon: this.colon_,
        joins,
        slots: joins.length,
        ...(this.nest_ ? { nest: true } : {}),
        ...(this.getInput('THEN') ? { under: true } : {}),
      };
    },
    loadExtraState(st) {
      this.lead_ = st.lead ?? '';
      this.tail_ = st.tail ?? '';
      this.colon_ = !!st.colon;
      this.nest_ = !!st.nest;
      const joins = st.joins ?? [];
      this.setSlots_(joins, st.slots ?? (st.joins ? joins.length + 1 : 0));
      this.refresh_();
      // The steps nested under it come in after.
      if (st.under) this.openThen_();
    },
    /**
     * One slot per phrase with the join in front of it, and one empty slot at the end that takes a
     * dropped phrase. `count` slots are made for phrases (their blocks come in after); a phrase whose
     * slot is there already stays in it.
     */
    setSlots_(joins, count = joins.length + 1) {
      const n = Math.max(0, count);
      const held = phrasesOf(this).filter(({ k }) => k <= n);
      for (const { p } of held) p.outputConnection.disconnect();
      for (const inp of [...this.inputList]) if (/^P\d+$/.test(inp.name)) this.removeInput(inp.name);
      for (let k = 0; k <= n; k++) {
        const inp = this.appendValueInput(`P${k}`).setCheck('Phrase');
        // A grip at the start of the line: what to grab to move the whole step.
        if (!k) inp.appendField(new B.FieldLabel('⠿', 'sb-grip'), 'GRIP');
        if (k)
          inp.appendField(
            openDropdown(JOINS, joins[k - 1] ?? ', then ', (v) => {
              later(() => lineChanged(this));
              return v;
            }),
            `J${k}`,
          );
        this.moveInputBefore(`P${k}`, 'END');
      }
      for (const { k, p } of held) this.getInput(`P${k}`).connection.connect(p.outputConnection);
    },
    /** Only joins between two phrases show; the last slot is an empty place to drop one. */
    slotsShown_() {
      const filled = phrasesOf(this).map(({ k }) => k);
      for (let k = 1; this.getInput(`P${k}`); k++)
        this.getField(`J${k}`)?.setVisible(filled.includes(k) && filled.some((j) => j < k));
    },
    /** Close gaps and keep one empty slot at the end, after a phrase was dropped in or taken out (the event). */
    tidy_(e) {
      const ps = phrasesOf(this);
      const joins = ps
        .slice(1)
        .map(
          ({ k }) =>
            this.getField(`J${k}`)?.getValue() ?? defaultJoin(ps[ps.findIndex((x) => x.k === k) - 1]?.p),
        );
      const lastK = (() => {
        let k = 0;
        while (this.getInput(`P${k + 1}`)) k++;
        return k;
      })();
      const tight = ps.every(({ k }, i) => k === i) && lastK === ps.length;
      // A line whose last phrase was dragged away, with nothing nested under it, goes too, and with it the
      // place it was the last to stand in, as part of its going: another that hears of it may be of no step.
      if (!ps.length && !this.getInputTargetBlock('THEN') && !this.isInFlyout) {
        later(() => {
          if (phrasesOf(this).length || this.getInputTargetBlock('THEN') || this.isDeadOrDying?.()) return;
          const over = this.getSurroundParent();
          comesOf(e, () => {
            this.dispose(true);
            if (!over?.getInput('THEN') || over.getInputTargetBlock('THEN')) return;
            if (isLine(over)) over.refresh_();
            else reshape(over, () => window.pbBlocks.holdUnder(over, false));
          });
        });
        return;
      }
      if (tight) return;
      this.place_(
        ps.map(({ p }) => p),
        joins,
      );
    },
    /** A drag is over (its group): the gap it left among the phrases closes in the same step, and a line left with none goes. */
    dragOver_(group) {
      const e = { group, recordUndo: true };
      this.tidying_ = true;
      try {
        comesOf(e, () => this.tidy_(e));
      } finally {
        this.tidying_ = false;
      }
    },
    /** Its phrases in this order with these joins: each that stands elsewhere is moved to its slot. */
    place_(ps, joins) {
      const moved = ps.filter((p, i) => this.getInputTargetBlock(`P${i}`) !== p);
      for (const p of moved) p.outputConnection.disconnect();
      reshape(this, () => this.setSlots_(joins, ps.length));
      for (const p of moved) this.getInput(`P${ps.indexOf(p)}`).connection.connect(p.outputConnection);
    },
    sentence_() {
      return lineText(this);
    },
    /** The step's text is its sentence as written (names keep their quotes here). */
    toString() {
      return lineText(this);
    },
    /**
     * The colon and its C: a line whose last phrase is an if, an else or an `in …` with nothing
     * after it always ends in a colon (the steps under it are what it guards); any other line has
     * one only when it holds nested steps or was written with one.
     */
    /** How many steps are nested under the line (the whole run under its C). */
    nestedCount_() {
      let n = 0;
      for (let b = this.getInputTargetBlock('THEN'); b; b = b.getNextBlock()) n++;
      return n;
    },
    /**
     * A line's nested steps fold behind an arrow: ▾ open, ▸ folded with how many ("2 steps"). Folding
     * is a view only: the file is the same either way.
     */
    foldMark_() {
      const n = this.getInputTargetBlock('THEN') ? this.nestedCount_() : 0;
      if (!n) {
        if (this.getInput('FOLD')) this.removeInput('FOLD');
        this.folded_ = false;
        return;
      }
      if (!this.getInput('FOLD')) {
        const arrow = new B.FieldImage(ARROW_OPEN, 12, 12, 'fold', () => this.foldNested_(!this.folded_));
        arrow.SERIALIZABLE = false;
        const count = new B.FieldLabel('');
        this.appendDummyInput('FOLD').appendField(arrow, 'FOLD_ARROW').appendField(count, 'FOLD_COUNT');
        this.moveInputBefore('FOLD', 'THEN');
      }
      this.getField('FOLD_ARROW').setValue(this.folded_ ? ARROW_SHUT : ARROW_OPEN);
      this.getField('FOLD_COUNT').setValue(this.folded_ ? `${n} step${n === 1 ? '' : 's'}` : '');
    },
    /** Fold the nested steps behind the arrow, or open them again. */
    foldNested_(on) {
      const input = this.getInput('THEN');
      if (!input) return;
      this.folded_ = !!on;
      input.setVisible(!on);
      this.foldMark_();
      if (this.rendered) this.render();
    },
    refresh_() {
      reshape(this, () => this.fit_());
      this.slotsShown_();
      this.ghostElse_();
      this.foldMark_();
      decorate(this);
      // Under the hood (human mode reaches past what a person sees): a light bluish outline and why.
      const hood = data(this).hood;
      setTimeout(() => {
        const g = this.getSvgRoot?.();
        if (!g) return;
        g.classList.toggle('pb-hood-step', !!hood);
        if (hood) g.setAttribute('data-pb-hood', hood);
        else g.removeAttribute('data-pb-hood');
        if (hood) this.setTooltip(`Under the hood: ${hood}`);
      });
    },
    /** A place for steps under it. */
    openThen_() {
      if (this.getInput('THEN')) return;
      this.appendStatementInput('THEN');
      if (this.getInput('GHOST')) this.moveInputBefore('THEN', 'GHOST');
    },
    /** Its colon and its C, as its last phrase and the steps under it have them. */
    fit_() {
      const last = lastPhrase(this);
      const opener = last && [T.if, T.else, T.within].includes(last.type);
      const nested = !!this.getInputTargetBlock('THEN');
      // The colon passes on what the line found or holds; steps nested under a plain action have
      // none (they run after it, inside its step).
      const colon = opener || this.colon_;
      const showThen = colon || nested || this.nest_;
      const typed = this.tail_ ?? '';
      let tail = typed;
      if (colon && !/:\s*$/.test(typed)) tail = last?.type === T.if ? ' then:' : ':';
      if (!colon && /:\s*$/.test(typed)) tail = typed.replace(/\s*(then\s*)?:\s*$/, '');
      this.tail_ = tail;
      this.setFieldValue(tail.trim(), 'TAIL');
      if (showThen) this.openThen_();
      // While a block is dragged other steps may open an L to take it; an empty one closes after.
      if (!showThen && this.getInput('THEN') && !nested && !this.workspace.isDragging?.())
        this.removeInput('THEN');
    },
    /** The faint "+ else" at the foot of an if's C (one always ends in a colon): a click adds the else line beneath. */
    ghostElse_() {
      const next = this.getNextBlock();
      const hasElse = isLine(next) && next.getInputTargetBlock('P0')?.type === T.else;
      const want = lastPhrase(this)?.type === T.if && !hasElse;
      if (want && !this.getInput('GHOST')) {
        this.appendDummyInput('GHOST').appendField(
          new B.FieldImage(GHOST_ELSE, 70, 22, '+ else'),
          'GHOSTELSE',
        );
      } else if (!want && this.getInput('GHOST')) this.removeInput('GHOST');
      if (this.getInput('GHOST')) this.moveInputBefore('GHOST', null);
    },
    /** Put a phrase into the line at a place; the phrases from there move one along. */
    insertAt_(b, at) {
      const ps = phrasesOf(this).map(({ p }) => p);
      const joins = phrasesOf(this)
        .slice(1)
        .map(({ k }) => this.getField(`J${k}`)?.getValue() ?? ', then ');
      ps.splice(at, 0, b);
      joins.splice(Math.max(0, at - 1), 0, defaultJoin(ps[at - 1]));
      this.tidying_ = true;
      try {
        this.place_(ps, joins);
      } finally {
        this.tidying_ = false;
      }
    },
    onchange(e) {
      if (this.isInFlyout || e.isUiEvent || this.tidying_) return;
      // Made with all it holds (a copy, a line brought back): what stands in it came in untold.
      if (e.type === B.Events.BLOCK_CREATE && e.ids?.includes(this.id)) {
        comesOf(e, () => this.refresh_());
        for (const { p } of phrasesOf(this)) drawChoices(p);
        lineChanged(this);
        return;
      }
      // A phrase dropped on a filled slot goes in front of the one there, which moves one along.
      // (A phrase the person drags out is theirs to place; one pushed out by a drop comes back.)
      if (
        e.type === B.Events.BLOCK_MOVE &&
        e.recordUndo &&
        e.oldParentId === this.id &&
        !e.newParentId &&
        /^P\d+$/.test(String(e.oldInputName)) &&
        e.blockId !== this.workspace.pbDraggedId
      ) {
        const bumped = this.workspace.getBlockById(e.blockId);
        const at = Number(String(e.oldInputName).slice(1));
        if (isPhrase(bumped)) {
          later(() => {
            const taker = this.getInputTargetBlock(`P${at}`);
            if (!bumped.getParent() && taker && taker !== bumped) {
              comesOf(e, () => {
                this.insertAt_(bumped, at + 1);
                this.refresh_();
              });
              render(this);
              lineChanged(this);
            }
          });
          return;
        }
      }
      if (e.type === B.Events.BLOCK_MOVE || e.type === B.Events.BLOCK_CHANGE) {
        const touches = e.blockId && this.workspace.getBlockById(e.blockId);
        const mine = e.newParentId === this.id || e.oldParentId === this.id;
        // The blocks the touched one sits inside (not the steps before it), worked out once per event:
        // every line hears every event, and each asking for its descendants, the steps after it
        // included, made opening a long test grow with the cube of its length.
        if (touches && !e.pbAbove) {
          e.pbAbove = new Set();
          for (let p = touches, up = p.getParent(); up; p = up, up = up.getParent())
            if (up.getNextBlock() !== p) e.pbAbove.add(up.id);
        }
        if (
          !touches ||
          mine ||
          touches === this ||
          e.pbAbove.has(this.id) ||
          touches === this.getNextBlock()
        ) {
          this.tidying_ = true;
          try {
            comesOf(e, () => {
              // One undone or done again brings its own places.
              if (mine && e.recordUndo && !this.workspace.isDragging?.()) this.tidy_(e);
              this.refresh_();
            });
          } finally {
            this.tidying_ = false;
          }
          lineChanged(this);
        }
      }
    },
  };
  const GHOST_ELSE =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="70" height="22"><rect x="1" y="1" width="68" height="20" rx="10" fill="${role('offer-ground')}" fill-opacity="0.35" stroke="${role('offer')}" stroke-width="1.5" stroke-dasharray="4 3"/><text x="35" y="15.5" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${role('offer')}" text-anchor="middle">+ else</text></svg>`,
    );

  // ---- building blocks from the server's pieces ----
  function operandBlock(ws, piece) {
    if (piece.t === 'query') {
      const q = piece.q;
      return newBlock(ws, T.query, {
        parts: q.parts,
        head: q.parts
          ? {
              ...(q.det !== undefined ? { det: q.det } : {}),
              ...(q.pos !== undefined ? { pos: q.pos } : {}),
              ...(q.name !== undefined ? { name: q.name } : {}),
              ...(q.type !== undefined ? { type: q.type } : {}),
            }
          : { text: q.head, ...(q.setting ? { setting: q.setting } : {}) },
        filters: q.filters.map((f) => ({
          word: f.word,
          rest: f.rest,
          ...(bare(f.obj) ? { bare: true } : {}),
        })),
        build: q.filters.map((f) => f.obj),
      });
    }
    return newBlock(ws, T.value, { raw: piece.text });
  }
  function buildFilters(q, objs) {
    objs.forEach((o, k) => {
      if (!o || (o.t === 'value' && !o.text)) return;
      const c = operandBlock(q.workspace, o);
      q.getInput(`F${k}`)?.connection.connect(c.outputConnection);
    });
  }
  function templateOf(pieces) {
    let slot = 0;
    return pieces.map((p) =>
      p.t === 'word' ? { text: p.text, ...(p.joint ? { joint: true } : {}) } : { slot: slot++ },
    );
  }
  function buildSlots(b, pieces) {
    pieces
      .filter((p) => p.t !== 'word')
      .forEach((p, k) => {
        const c = operandBlock(b.workspace, p);
        b.getInput(`X${k}`)?.connection.connect(c.outputConnection);
      });
    drawChoices(b);
  }
  /** What a phrase's block holds beside what stands in its slots. */
  const phraseState = (ph) => ({
    tpl: templateOf(ph.pieces),
    ...(ph.look ? { look: ph.look } : {}),
    ...(ph.custom ? { custom: ph.custom } : {}),
  });
  const phraseBlock = (ws, ph) => newBlock(ws, phraseType(ph.kind), { ...phraseState(ph), build: ph.pieces });
  /** Fill a line from its pieces: the phrases chained, the joins between them, the lead and the tail. */
  function buildLine(line, pieces) {
    const ws = line.workspace;
    for (const { p } of phrasesOf(line)) p.dispose(false);
    line.tidying_ = true;
    try {
      reshape(line, () => {
        line.lead_ = pieces.lead ?? '';
        line.tail_ = pieces.tail ?? '';
        line.colon_ = /:\s*$/.test(line.tail_);
        line.setSlots_(pieces.joins ?? [], pieces.phrases.length);
      });
      pieces.phrases.forEach((ph, i) => {
        line.getInput(`P${i}`).connection.connect(phraseBlock(ws, ph).outputConnection);
      });
    } finally {
      line.tidying_ = false;
    }
    foldQueries(line);
  }
  /** The join a new phrase gets after the one before it. */
  function defaultJoin(prev) {
    if (prev?.type === T.if) return ' then ';
    if (prev?.type === T.else) return ' ';
    if (prev?.type === T.within) return ', ';
    return ', then ';
  }
  function render(b) {
    if (!b.workspace.rendered) return;
    for (const d of b.getDescendants(false)) d.initSvg?.();
    for (const d of b.getDescendants(false)) d.queueRender?.();
    b.render?.();
  }

  // ---- folding: a query with parts is one tidy pill; a click opens it in place ----
  const LONG = 34;
  /** Folded by the page itself: a view, so no step to undo. */
  const fold = (q, on) => inGroup(B.Events.getGroup(), false, () => q.setCollapsed(on));
  function foldQueries(root) {
    for (const d of root.getDescendants(false))
      if (
        d.type === T.query &&
        d.getParent()?.type !== T.query &&
        (d.filters_.length || queryText(d).length > LONG)
      )
        fold(d, true);
  }
  /** The block that holds the line a block is a piece of, itself among them. */
  function lineOf(b) {
    for (let p = b; p; p = p.getParent()) if (holdsLine(p)) return p;
    return null;
  }
  /** Open a folded query; every other open query in its line folds again (one zoom at a time). */
  function zoom(q) {
    const line = lineOf(q);
    if (line)
      for (const d of line.getDescendants(false))
        if (
          d !== q &&
          d.type === T.query &&
          !d.isCollapsed() &&
          d.getParent()?.type !== T.query &&
          !q.getDescendants(false).includes(d) &&
          !d.getDescendants(false).includes(q)
        )
          if (d.filters_.length || queryText(d).length > LONG) fold(d, true);
    fold(q, false);
  }

  // ---- checking with the grammar ----
  const pending = new Map();
  /** Whether the definitions changed since the page loaded: what a file's own line was read with may be gone. */
  let redefined = false;
  /** What the grammar says of a line, shown on it: why it does not read, or how it is drawn. */
  function tell(line, r, text) {
    line.setWarningText(r.ok ? null : `The grammar does not read this line: ${r.message}`);
    line.getSvgRoot?.()?.classList.toggle('sb-unread', !r.ok);
    if (r.ok) applyLooks(line, r.pieces);
    line.read_?.(r, text);
  }
  /** A line changed: read it again (debounced); a line that does not read is marked with the reason. */
  function lineChanged(b) {
    const line = lineOf(b);
    if (!line || line.isInFlyout) return;
    for (const { p } of phrasesOf(line)) drawChoices(p);
    clearTimeout(pending.get(line.id));
    pending.set(
      line.id,
      setTimeout(async () => {
        pending.delete(line.id);
        if (line.isDeadOrDying?.() || !line.workspace) return;
        const text = line.sentence_();
        // A line as the file has it was read when the file opened.
        if (!redefined && (line.settled_ ? line.settled_(text) : text === data(line).sentence)) {
          line.setWarningText(null);
          line.warn_?.();
          line.getSvgRoot?.()?.classList.remove('sb-unread');
          if (line.looks_) applyLooks(line, { phrases: line.looks_ });
          return;
        }
        try {
          const at = await profileOf(line);
          const was = line.told_;
          const [r] =
            was?.text === text && was.profile === at.profile
              ? [was.r]
              : await call('sentence.read', { lines: [text], ...at });
          tell(line, r, text);
        } catch {}
      }, 350),
    );
  }
  /**
   * The definitions changed: every line of a canvas is read with them as they are now, and each says whether it
   * reads (`told_`: what was said, so a line that has only been drawn since is not asked about again). A step
   * kept as text because it did not read stays text.
   */
  async function readAgain(ws) {
    redefined = true;
    const textOf = (b) => (holdsLine(b) ? b.sentence_() : b.getFieldValue('SENTENCE'));
    const under = new Map();
    for (const b of ws.getAllBlocks(false)) {
      // Its menus are asked about anew when they open.
      b.asked_ = undefined;
      if (b.isInFlyout || !(holdsLine(b) || b.type === 'pb_step') || !textOf(b).trim()) continue;
      const { profile } = await profileOf(b);
      if (!under.has(profile)) under.set(profile, []);
      under.get(profile).push({ b, text: textOf(b) });
    }
    await Promise.all(
      [...under].map(async ([profile, lines]) => {
        let said;
        try {
          said = await call('sentence.read', { lines: lines.map((x) => x.text), profile });
        } catch (e) {
          // Definitions that do not load read no line, and the refusal says why; a server that is gone says nothing.
          if (!e.code) return;
          said = lines.map(() => ({ ok: false, message: e.message }));
        }
        lines.forEach(({ b, text }, i) => {
          if (b.isDeadOrDying() || textOf(b) !== text) return;
          if (holdsLine(b)) tell(b, (b.told_ = { text, profile, r: said[i] }).r, text);
          else b.setWarningText(said[i].ok ? null : said[i].message);
        });
      }),
    );
  }
  const later = (fn) => setTimeout(fn, 0);
  /** The grammar's look for each phrase of a line read again (a verb changed in place, a new thing). */
  function applyLooks(line, pieces) {
    const ps = phrasesOf(line).map((x) => x.p);
    if (!pieces?.phrases || ps.length !== pieces.phrases.length) return;
    ps.forEach((p, i) => {
      const look = pieces.phrases[i].look ?? null;
      if (JSON.stringify(look) === JSON.stringify(p.look_ ?? null)) return;
      p.look_ = look;
      decorate(p);
    });
  }

  /** The blocks whose offers are asked about: a query, a value and a phrase. */
  const hasOffers = (b) => b?.type === T.query || b?.type === T.value || isPhrase(b);
  /**
   * The asking about a block's offers for its line as it stands: the one under way or answered, or a
   * new one. `answered` once the grammar has said; a question that failed is asked again next time.
   */
  function asking(block) {
    const line = lineOf(block)?.sentence_();
    if (block.asked_?.line === line) return block.asked_;
    const mine = { line, answered: false };
    block.asked_ = mine;
    mine.answer = askAbout(block).then((ok) => {
      if (ok) mine.answered = true;
      else if (block.asked_ === mine) block.asked_ = undefined;
    });
    return mine;
  }
  /**
   * Ask the grammar about each offer of a block: every candidate line is read once, and an offer whose
   * line does not read is greyed with the grammar's reason. Whether it answered.
   */
  async function askAbout(block) {
    const line = lineOf(block);
    if (!line) return false;
    const text = line.sentence_();
    const offers = [];
    const swap = (from, to) => {
      const i = text.indexOf(from);
      return i < 0 ? null : text.slice(0, i) + to + text.slice(i + from.length);
    };
    if (block.type === T.query) {
      const now = queryText(block);
      for (const [label, next] of queryOffers(block)) {
        const cand = swap(now, next);
        if (cand) offers.push({ key: label, line: cand });
      }
    }
    if (block.type === T.value) {
      const cand = masking(block) && swap(block.value_(), masking(block).raw);
      if (cand) offers.push({ key: MASK, line: cand });
    }
    if (isPhrase(block)) {
      const now = phraseText(block);
      block.tpl_.forEach((x, i) => {
        if (x.slot !== undefined) return;
        const list = x.joint
          ? claimOptions()
          : i === 0 && block.type === T.do && !block.custom_
            ? VERBS().map((v) => `${v} `)
            : [];
        for (const w of list) {
          const parts = block.tpl_.map((y, k) =>
            y.slot !== undefined
              ? operandText(block.getInputTargetBlock(`X${y.slot}`))
              : k === i
                ? w
                : block.getFieldValue(`W${k}`),
          );
          const cand = swap(now, parts.join(''));
          if (cand) offers.push({ key: `W${i}\u0000${w}`, line: cand });
        }
      });
    }
    if (!offers.length) {
      block.refusals_ = {};
      return true;
    }
    try {
      const rs = await readLines(
        offers.map((o) => o.line),
        block,
      );
      const out = {};
      offers.forEach((o, k) => {
        if (rs[k].ok) return;
        const [field, value] = o.key.includes('\u0000') ? o.key.split('\u0000') : ['MENU', o.key];
        (out[field] ??= {})[value] = rs[k].message;
      });
      block.refusals_ = out;
      return true;
    } catch {
      return false;
    }
  }
  /** What a query offers to clip on: a position, a name, a type, each relation word with a placeholder thing. */
  function queryOffers(q) {
    const now = queryText(q);
    const head = q.parts_ ? q.head_ : null;
    const out = [];
    const f = (n) => (q.getField(n) ? q.getFieldValue(n) : undefined);
    const rebuild = (h) => [h.det, h.pos, h.name, h.type].filter(Boolean).join(' ') + now.slice(headLen(q));
    if (head) {
      const h = { det: f('DET'), pos: f('POS'), name: f('NAME'), type: f('TYPE') };
      if (h.pos === undefined)
        out.push(['a position (2nd)', rebuild({ ...h, det: h.det ?? 'the', pos: '2nd' })]);
      if (h.name === undefined) out.push(['a name ("…")', rebuild({ ...h, name: '"Name"' })]);
      if (h.type === undefined) out.push(['a type (Button)', rebuild({ ...h, type: 'Button' })]);
    }
    for (const w of filterWords()) out.push([`${w.trim()} …`, `${now}${w}the "…" Text`]);
    for (const m of schema().whose ?? []) out.push([`whose ${m} is …`, `${now} whose ${m} is "…"`]);
    return out;
  }
  const headLen = (q) => headText(q).length;

  // ---- changing the structure ----
  /** Read a new line text and lay the line out again from it (a part clipped on or taken off). */
  async function relayLine(line, text) {
    const [r] = await readLines([text], line);
    if (!r.ok) {
      window.pbStatus?.(`The grammar does not read that: ${r.message}`, true);
      return false;
    }
    asOne(() => {
      if (isLine(line)) {
        buildLine(line, r.pieces);
        line.refresh_();
      } else line.lay_(r);
      render(line);
    });
    lineChanged(line);
    return true;
  }
  /** A line's outer queries, in order (to open the same one again after the line is laid out anew). */
  const queriesOf = (line) =>
    line.getDescendants(true).filter((d) => d.type === T.query && d.getParent()?.type !== T.query);
  async function reopen(line, at) {
    const q = queriesOf(line)[at];
    if (q) zoom(q);
  }
  async function clipOn(q, label) {
    const line = lineOf(q);
    if (!line) return;
    const at = queriesOf(line).indexOf(q);
    const offer = queryOffers(q).find(([l]) => l === label);
    if (!offer) return;
    const why = q.refusals_?.MENU?.[label];
    if (why) return window.pbStatus?.(`Not here: ${why}`, true);
    const text = line.sentence_();
    const now = queryText(q);
    const i = text.indexOf(now);
    if (i < 0) return;
    if (await relayLine(line, text.slice(0, i) + offer[1] + text.slice(i + now.length))) reopen(line, at);
  }
  async function takeOff(q, k) {
    const line = lineOf(q);
    if (!line) return;
    const at = queriesOf(line).indexOf(q);
    const text = line.sentence_();
    const now = queryText(q);
    const i = text.indexOf(now);
    if (i < 0) return;
    const f = (n) => q.getField(n)?.getValue() ?? '';
    const piece = (x, j) => f(`FW${j}`) + operandText(q.getInputTargetBlock(`F${j}`)) + (x.rest ?? '');
    const before =
      now.slice(0, headLen(q)) +
      q.filters_
        .slice(0, k)
        .map((x, j) => piece(x, j))
        .join('');
    const rest = q.filters_
      .slice(k + 1)
      .map((x, j) => piece(x, j + k + 1))
      .join('');
    // A part's word carries the space in front of the next one: taken out, the two sides keep one.
    const after = before + (rest && !/\s$/.test(before) && !/^\s/.test(rest) ? ' ' : '') + rest;
    if (await relayLine(line, text.slice(0, i) + after + text.slice(i + now.length))) reopen(line, at);
  }
  function addElse(line) {
    const ws = line.workspace;
    asOne(() => {
      const e = whole(() => {
        const made = newBlock(ws, T.line, { lead: '', tail: ':', colon: true, joins: [] }, { sentence: '' });
        const word = newBlock(ws, T.else, { tpl: [{ text: 'else' }] });
        made.getInput('P0').connection.connect(word.outputConnection);
        return made;
      });
      const next = line.nextConnection.targetBlock();
      if (next) next.previousConnection.disconnect();
      line.nextConnection.connect(e.previousConnection);
      if (next) e.nextConnection.connect(next.previousConnection);
      render(e);
      line.refresh_();
      e.select?.();
    });
  }
  /** A phrase dropped loose becomes a line of its own, snapped to the nearest step when one is close. */
  function dropLoose(b) {
    const ws = b.workspace;
    const xy = b.getRelativeToSurfaceXY();
    return asOne(() => {
      const line = newBlock(ws, T.line, {}, { sentence: '' });
      line.initSvg?.();
      line.render?.();
      line.getInput('P0').connection.connect(b.outputConnection);
      line.refresh_();
      render(line);
      // Drawn, it is pushed aside by what it came to stand near: it is the place it was let go at that counts.
      line.moveTo(new B.utils.Coordinate(xy.x - 14, xy.y));
      const near = line.previousConnection.closest(48, { x: 0, y: 0 });
      if (near?.connection && !near.connection.targetBlock())
        near.connection.connect(line.previousConnection);
      else if (near?.connection) {
        const after = near.connection.targetBlock();
        near.connection.connect(line.previousConnection);
        if (after && !after.previousConnection.isConnected())
          line.nextConnection.connect(after.previousConnection);
      }
      lineChanged(line);
      return line;
    });
  }

  // ---- the context menus ----
  const REG = B.ContextMenuRegistry.registry;
  const SCOPE = B.ContextMenuRegistry.ScopeType.BLOCK;
  const add = (id, text, when, run, weight = 0) => {
    if (REG.getItem(id)) REG.unregister(id);
    REG.register({
      id,
      scopeType: SCOPE,
      displayText: typeof text === 'function' ? (s) => text(s.block) : text,
      preconditionFn: (s) => {
        const r = when(s.block);
        return r === true ? 'enabled' : r === 'disabled' ? 'disabled' : 'hidden';
      },
      callback: (s) => run(s.block),
      weight,
    });
  };
  /** Whether a menu's offer is greyed: the grammar refuses its line, or has not answered yet. */
  const notHere = (b, label) => !!lineOf(b) && (!b.asked_?.answered || !!b.refusals_?.MENU?.[label]);
  // Clip a part onto a query: each offer the grammar reads.
  const QUERY_PARTS = ['a position (2nd)', 'a name ("…")', 'a type (Button)'];
  for (const label of QUERY_PARTS)
    add(
      `sb_q_${label}`,
      `Add ${label}`,
      (b) =>
        b?.type === T.query &&
        !b.isCollapsed() &&
        queryOffers(b).some(([l]) => l === label) &&
        (notHere(b, label) ? 'disabled' : true),
      (b) => clipOn(b, label),
      -3,
    );
  add(
    'sb_q_filter',
    'Add a part: with, in, near … ▸',
    (b) => b?.type === T.query && !b.isCollapsed(),
    (b) => openFilterMenu(b),
    -2,
  );
  add(
    'sb_ph_options',
    'Adverbs and options ▸',
    (b) => isPhrase(b) && !b.isInFlyout && !!lineOf(b),
    (b) => openOptionsMenu(b),
    -2,
  );
  add(
    'sb_ph_custom',
    'Open the custom step',
    (b) => isPhrase(b) && !!b.custom_,
    (b) => window.pbProfiles.openDefinition('custom step', b.custom_[0], b),
    -2,
  );
  add(
    'sb_q_take',
    (b) => `Take off "${b.getFieldValue?.(`FW${b.filters_.length - 1}`)?.trim() ?? ''} …"`,
    (b) => b?.type === T.query && b.filters_?.length > 0 && !b.isCollapsed(),
    (b) => takeOff(b, b.filters_.length - 1),
    -1,
  );
  add(
    'sb_q_fold',
    (b) => (b.isCollapsed() ? 'Open it' : 'Fold it into one pill'),
    (b) => b?.type === T.query,
    (b) => (b.isCollapsed() ? zoom(b) : b.setCollapsed(true)),
    -4,
  );
  // A value: a reference goes in as a chip (its name only, no braces or quotes).
  add(
    'sb_v_ref',
    (b) => (b.kind_ === 'ref' ? 'Put it in a text, to add words around it' : 'Insert a reference'),
    (b) => b?.type === T.value,
    (b) => {
      if (b.kind_ === 'ref') {
        const name = b.liveSegs_()[0].v;
        b.setValue_(`"{{${name}}}"`);
        b.addText_();
      } else b.addRef_();
    },
    -3,
  );
  // The value picker on each reference chip (up to four): the data tree, layers, defaults, kinds.
  const refAt = (b, n) =>
    b?.type === T.value && !b.isInFlyout
      ? b.cut_?.segs.map((x, i) => [x, i]).filter(([x]) => x.t === 'ref')[n]
      : undefined;
  for (let n = 0; n < 4; n++)
    add(
      `sb_v_pick${n}`,
      (b) =>
        `Pick {{${b.getField(`R${refAt(b, n)[1]}`)?.getValue() ?? refAt(b, n)[0].v}}}: data, layers, defaults…`,
      (b) => !!refAt(b, n),
      (b) => b.pickRef_(refAt(b, n)[1]),
      -3,
    );
  add(
    'sb_v_words',
    'Add words after it',
    (b) => b?.type === T.value && b.kind_ === 'text' && b.cut_?.segs.at(-1)?.t === 'ref',
    (b) => b.addText_(),
    -3,
  );
  add(
    'sb_v_make_ref',
    'Make it a reference',
    (b) => b?.type === T.value && b.kind_ !== 'ref',
    (b) => {
      b.setValue_('{{name}}');
      b.editLast_('R');
    },
    -3,
  );
  /**
   * A value masked, or shown again (`pbPills.maskOf`): whether it is masked, and the value written the
   * other way. It is read as it is written, however it is drawn. Undefined for a value it does not go
   * for: a slot, a list, a value read as a type.
   */
  function masking(b) {
    if (b?.type !== T.value || b.isInFlyout) return undefined;
    const raw = String(b.value_() ?? '');
    const q = quotes()[0];
    const text = unquote(raw);
    // One text: another value's quote, or a quote inside it that no backslash makes plain, is none.
    if (text && (text.q !== q || text.inner.replace(/\\./gs, '').includes(q))) return undefined;
    const m = window.pbPills.maskOf(text ? R().quotedWords(text.inner) : raw, !!text);
    return m && { on: m.on, raw: m.quoted ? `${q}${R().inQuotes(m.text)}${q}` : m.text };
  }
  const MASK = 'Mask this value';
  add(
    'sb_v_kinds',
    (b) => (b.cut_?.slot ? 'What may fill it ▸' : 'Read as … ▸'),
    // A list of values, or a thing written as a value, is of no one kind.
    (b) => b?.type === T.value && !b.isInFlyout && !!b.cut_ && !!lineOf(b),
    (b) => openKindsMenu(b),
    -3,
  );
  add(
    'sb_v_mask',
    (b) => (masking(b).on ? 'Stop masking this value' : MASK),
    (b) => !!masking(b) && (notHere(b, MASK) ? 'disabled' : true),
    (b) => b.setValue_(masking(b).raw),
    -3,
  );
  add(
    'sb_line_colon',
    (b) => (b.colon_ || b.nest_ ? 'Nest no steps under it' : 'Nest steps under it'),
    (b) =>
      isLine(b) && !b.getInputTargetBlock('THEN') && ![T.if, T.else, T.within].includes(lastPhrase(b)?.type),
    async (b) => {
      const off = b.colon_ || b.nest_;
      // A colon where the grammar takes one (after a phrase that finds something, or one an
      // inline if guards): the nested steps act inside it. Otherwise they run after it, in its step.
      const text = b.sentence_().replace(/\s*$/, '');
      const [r] = off ? [] : await readLines([`${text}:`], b).catch(() => [{ ok: false }]);
      reshape(b, () => {
        b.colon_ = !off && r.ok;
        b.nest_ = !off && !r.ok;
        b.refresh_();
      });
      lineChanged(b);
    },
    -3,
  );
  add(
    'sb_line_else',
    'Add an else below',
    (b) =>
      isLine(b) &&
      lastPhrase(b)?.type === T.if &&
      !(isLine(b.getNextBlock()) && b.getNextBlock().getInputTargetBlock('P0')?.type === T.else),
    (b) => addElse(b),
    -3,
  );
  for (const [kind, text, label] of [
    ['do', 'click the "Save" Button', 'Add an action after it'],
    ['check', 'ensure the "Total" Text is visible', 'Add a check after it'],
    ['if', 'if the "Total" Text is visible', 'Add an if after it'],
    ['within', 'in the 2nd Row', 'Add "in …" after it'],
  ])
    add(
      `sb_add_${kind}`,
      label,
      (b) => isPhrase(b) || isLine(b),
      (b) => appendPhrase(b, text),
      -2,
    );

  // The if around steps in code: an else only when asked for, and taken away again while empty.
  add(
    'pb_if_add_else',
    'Add an else',
    (b) => b?.type === 'pb_if' && !b.getInput('ELSE'),
    (b) => b.addElse_(),
    -3,
  );
  add(
    'pb_if_remove_else',
    'Remove the empty else',
    (b) => b?.type === 'pb_if' && !!b.getInput('ELSE') && !b.getInputTargetBlock('ELSE'),
    (b) => b.removeElse_(),
    -3,
  );

  /** The relation words as a small menu at the pointer, each greyed when the grammar refuses it. */
  /** The kinds of word that say how a phrase is done: comparison adverbs and the options. */
  /** The kinds of option a phrase may take, each with its word and what each of its options says. */
  const OPTION_KINDS = () => window.pbSchema?.optionKinds ?? [];
  /**
   * Every way a phrase could take one of these words, each a line the grammar is asked about: put in
   * at each gap between the phrase's pieces, beside what is there; else, where the grammar takes no
   * two of them, in place of one that says the same sort of thing, and of no other; and, for a word
   * already there, the line without it. Only what the grammar reads is offered.
   */
  async function optionOffers(block) {
    const line = lineOf(block);
    if (!line) return [];
    const text = line.sentence_();
    const parts = block.tpl_.map((y, k) =>
      y.slot !== undefined
        ? operandText(block.getInputTargetBlock(`X${y.slot}`))
        : block.getFieldValue(`W${k}`),
    );
    const isWord = block.tpl_.map((y) => y.slot === undefined);
    const now = parts.join('');
    const at = text.indexOf(now);
    if (at < 0) return [];
    const inLine = (phrase) => text.slice(0, at) + phrase + text.slice(at + now.length);
    const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const has = (piece, w) => new RegExp(`(^|\\s)${esc(w)}(?=\\s|$)`).test(piece);
    const cands = [];
    for (const [kind, group, sorts] of OPTION_KINDS()) {
      const list = words(kind);
      const here = list.filter((w) => parts.some((p, k) => isWord[k] && has(p, w)));
      for (const w of list) {
        const tries = [];
        if (here.includes(w)) {
          // Already there: offered as the way to take it off.
          parts.forEach((p, k) => {
            if (!isWord[k] || !has(p, w)) return;
            const next = [...parts];
            next[k] = p.replace(new RegExp(`(^|\\s)${esc(w)}(?=\\s|$)`), '').replace(/\s{2,}/g, ' ');
            tries.push(next.join(''));
          });
          cands.push({ group, word: w, on: true, lines: tries.map(inLine) });
          continue;
        }
        // Put in at each gap after the phrase's first word.
        for (let k = 1; k <= parts.length; k++) {
          const left = parts.slice(0, k).join('');
          const right = parts.slice(k).join('');
          tries.push(`${left.replace(/\s*$/, '')} ${w}${right ? ` ${right.replace(/^\s*/, '')}` : ''}`);
        }
        // In place of one already there that says the same sort of thing.
        for (const o of here.filter((x) => sorts[x] === sorts[w]))
          parts.forEach((p, k) => {
            if (!isWord[k] || !has(p, o)) return;
            const next = [...parts];
            next[k] = p.replace(new RegExp(`(^|\\s)${esc(o)}(?=\\s|$)`), `$1${w}`);
            tries.push(next.join(''));
          });
        cands.push({ group, word: w, on: false, lines: [...new Set(tries)].map(inLine) });
      }
    }
    const all = cands.flatMap((c) => c.lines);
    if (!all.length) return [];
    let rs = [];
    try {
      rs = await readLines(all, block);
    } catch {
      return [];
    }
    let n = 0;
    const out = [];
    for (const c of cands) {
      const got = c.lines.map(() => rs[n++]);
      const k = got.findIndex((r) => r?.ok);
      if (k >= 0) out.push({ group: c.group, word: c.word, on: c.on, line: c.lines[k] });
    }
    return out;
  }
  /** The phrase's adverbs and options as a menu: what fits here, the ones it has ticked to take off. */
  async function openOptionsMenu(block) {
    const offers = await optionOffers(block);
    const menu = document.createElement('div');
    menu.className = 'sb-menu sb-options';
    if (!offers.length) {
      const none = document.createElement('div');
      none.className = 'sb-not-here';
      none.textContent = 'the grammar takes no adverb or option here';
      menu.append(none);
    }
    let group = '';
    for (const o of offers) {
      if (o.group !== group) {
        group = o.group;
        const head = document.createElement('div');
        head.className = 'sb-not-here';
        head.textContent = group;
        menu.append(head);
      }
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = `${o.on ? '✓ ' : ''}${o.word}`;
      item.title = o.on ? `Take "${o.word}" off: ${o.line}` : o.line;
      item.dataset.word = o.word;
      item.onclick = async () => {
        menu.remove();
        const line = lineOf(block);
        if (line) await relayLine(line, o.line);
      };
      menu.append(item);
    }
    const close = (e) => {
      if (!menu.contains(e.target)) {
        menu.remove();
        document.removeEventListener('pointerdown', close, true);
      }
    };
    const box = block.getSvgRoot().getBoundingClientRect();
    menu.style.left = `${Math.round(box.left)}px`;
    menu.style.top = `${Math.round(box.bottom + 4)}px`;
    document.body.append(menu);
    setTimeout(() => document.addEventListener('pointerdown', close, true));
    return offers;
  }
  /** Where a block's own text starts in its line as it is written. */
  function startOf(b) {
    const up = b.getParent();
    if (!up) return 0;
    if (up.startOf_) return up.startOf_(b);
    if (isPhrase(up)) {
      const k = up.tpl_.findIndex((x) => x.slot !== undefined && up.getInputTargetBlock(`X${x.slot}`) === b);
      const before = up.tpl_.slice(0, k).map((x, i) => {
        if (x.slot === undefined) return up.getFieldValue(`W${i}`) ?? '';
        return operandText(up.getInputTargetBlock(`X${x.slot}`));
      });
      return startOf(up) + before.join('').length;
    }
    if (up.type === T.query) {
      const k = up.filters_.findIndex((_, i) => up.getInputTargetBlock(`F${i}`) === b);
      const before = up.filters_.slice(0, k).map((x, i) => {
        const c = up.getInputTargetBlock(`F${i}`);
        return `${up.getFieldValue(`FW${i}`) ?? ''}${!c && x.bare ? '' : operandText(c)}${x.rest ?? ''}`;
      });
      return (
        startOf(up) + headLen(up) + before.join('').length + String(up.getFieldValue(`FW${k}`) ?? '').length
      );
    }
    // A phrase of its line: what stands before it, the joins included.
    let at = (up.lead_ ?? '').length;
    for (const [i, { k, p }] of phrasesOf(up).entries()) {
      if (i) at += (up.getField(`J${k}`)?.getValue() ?? ', then ').length;
      if (p === b) return at;
      at += phraseText(p).length;
    }
    return at;
  }
  /** What each group of kinds is, over its rows in the menu. */
  const KIND_GROUPS = {
    words: 'a word, filled before the line is read',
    values: 'a value of a type',
    things: 'a thing of a type',
    tags: 'anything that carries a tag',
  };
  /**
   * The menu of a value's kinds: those its line reads there, a slot's own ticked (a click takes one off
   * or puts one beside them), and for a slot of words the words that may stand in its place. A text is
   * written with the type chosen after it.
   */
  async function openKindsMenu(block) {
    const line = lineOf(block);
    if (!line) return;
    const text = line.sentence_();
    const value = block.value_();
    const at = startOf(block);
    const profile = await window.pbProfiles?.profileAt(block);
    const put = async (written) =>
      relayLine(line, text.slice(0, at) + written + text.slice(at + value.length));
    let got;
    try {
      [got] = [].concat(
        await call('sentence.kinds', { line: text, value, at, ...(profile ? { profile } : {}) }),
      );
    } catch (e) {
      window.pbStatus?.(e.message, true);
      return;
    }
    const cut = block.cut_;
    const has = cut?.kinds ?? [];
    findMenu(block.getSvgRoot(), 'Find a kind', ({ row, head }) => {
      if (got.words.length) {
        head('write a word in its place');
        for (const w of got.words) row(w, `Write "${w}" there`, () => put(w));
      }
      for (const [group, label] of Object.entries(KIND_GROUPS)) {
        const kinds = got.kinds.filter((x) => x.group === group);
        if (kinds.length) head(label);
        for (const x of kinds) {
          const on = has.includes(x.kind);
          const next = on ? has.filter((k) => k !== x.kind) : [...has, x.kind];
          // Another kind goes beside those a slot has; a value that is no slot yet is written as one.
          const to = cut?.slot ? S().writeSlot(cut.segs[0].v, next) : x.text;
          row(`${on ? '✓ ' : ''}${x.kind}`, to, () => put(to), x.kind);
        }
      }
    });
  }
  /**
   * A menu under a piece of the canvas, with a field that finds a row: `fill` puts its rows in (`row`: its words, what a
   * pointer over it says, what a click does, and the name it is found by) and the words over a group of them (`head`).
   */
  function findMenu(under, placeholder, fill) {
    const menu = document.createElement('div');
    menu.className = 'sb-menu sb-kinds-menu';
    const rows = document.createElement('div');
    rows.className = 'sb-menu-rows';
    const row = (label, title, run, kind = label) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = label;
      item.title = title;
      item.dataset.kind = kind;
      item.onclick = () => {
        menu.remove();
        run();
      };
      rows.append(item);
    };
    const head = (words) => {
      const x = document.createElement('div');
      x.className = 'sb-not-here';
      x.textContent = words;
      rows.append(x);
    };
    fill({ row, head });
    if (!rows.children.length) head('the grammar reads it as nothing else here');
    const find = document.createElement('input');
    find.type = 'search';
    find.placeholder = placeholder;
    find.oninput = () => {
      const q = find.value.trim().toLowerCase();
      for (const x of rows.children)
        x.hidden = x.dataset.kind === undefined ? !!q : !x.dataset.kind.toLowerCase().includes(q);
    };
    menu.append(find, rows);
    const close = (e) => {
      if (!menu.contains(e.target)) {
        menu.remove();
        document.removeEventListener('pointerdown', close, true);
      }
    };
    const box = under.getBoundingClientRect();
    menu.style.left = `${Math.round(box.left)}px`;
    menu.style.top = `${Math.round(box.bottom + 4)}px`;
    document.body.append(menu);
    // Up from it where there is no room under it.
    const over = menu.getBoundingClientRect().bottom - window.innerHeight + 8;
    if (over > 0) menu.style.top = `${Math.max(8, Math.round(box.bottom + 4 - over))}px`;
    find.focus();
    setTimeout(() => document.addEventListener('pointerdown', close, true));
  }
  function openFilterMenu(q) {
    const all = queryOffers(q).filter(([l]) => !QUERY_PARTS.includes(l));
    // What fits here first; what the grammar refuses here under a "not here" line.
    const fitsHere = ([l]) => !q.refusals_?.MENU?.[l];
    const offers = [...all.filter(fitsHere), ...all.filter((o) => !fitsHere(o))];
    const menu = document.createElement('div');
    menu.className = 'sb-menu';
    for (const [label] of offers) {
      const why = q.refusals_?.MENU?.[label];
      if (why && !menu.querySelector('.sb-not-here')) {
        const line = document.createElement('div');
        line.className = 'sb-not-here';
        line.textContent = 'not here';
        menu.append(line);
      }
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = label;
      if (why) {
        item.disabled = true;
        item.title = why;
      }
      item.onclick = () => {
        menu.remove();
        clipOn(q, label);
      };
      menu.append(item);
    }
    const close = (e) => {
      if (!menu.contains(e.target)) {
        menu.remove();
        document.removeEventListener('pointerdown', close, true);
      }
    };
    const box = q.getSvgRoot().getBoundingClientRect();
    menu.style.left = `${Math.round(box.left)}px`;
    menu.style.top = `${Math.round(box.bottom + 4)}px`;
    document.body.append(menu);
    setTimeout(() => document.addEventListener('pointerdown', close, true));
  }
  async function appendPhrase(b, text) {
    const line = isLine(b) ? b : lineOf(b);
    if (!line) return;
    const join = defaultJoin(lastPhrase(line));
    const body = `${line.lead_}${bodyText(line)}`;
    const tail = (line.tail_ ?? '').replace(/\s*(then\s*)?:\s*$/, '');
    const nested = !!line.getInputTargetBlock('THEN');
    const textNow = body ? `${body}${tail}${join}${text}` : text;
    // An if or an `in …` with nothing after it takes the steps nested under it: the colon.
    const opens = /^(if|in|else)\b/.test(text);
    await relayLine(line, nested || opens ? `${textNow}${/^if\b/.test(text) ? ' then' : ''}:` : textNow);
  }

  /** A line's pieces read back from its blocks (the same shape the server cuts), so a test the
      person switched away from opens again as it was left, edits included. */
  function operandPieces(b) {
    if (!b) return { t: 'value', text: '"…"' };
    if (b.type === T.value) return { t: 'value', text: b.value_() };
    const f = (n) => (b.getField(n) ? b.getFieldValue(n) : undefined);
    const q = { parts: b.parts_, filters: [] };
    if (b.parts_) {
      for (const [k, n] of [
        ['det', 'DET'],
        ['pos', 'POS'],
        ['name', 'NAME'],
        ['type', 'TYPE'],
      ])
        if (f(n) !== undefined) q[k] = f(n);
      q.head = [q.det, q.pos, q.name, q.type].filter(Boolean).join(' ');
    } else {
      q.head = headText(b);
      if (f('SETTING') !== undefined) q.setting = settingName(b);
    }
    b.filters_.forEach((x, k) => {
      const c = b.getInputTargetBlock(`F${k}`);
      q.filters.push({
        word: f(`FW${k}`) ?? x.word,
        obj: !c && x.bare ? { t: 'value', text: '' } : operandPieces(c),
        rest: x.rest ?? '',
      });
    });
    return { t: 'query', q };
  }
  function piecesFromBlocks(line) {
    const ps = phrasesOf(line);
    return {
      lead: line.lead_ ?? '',
      tail: line.tail_ ?? '',
      joins: ps.slice(1).map(({ k }) => line.getField(`J${k}`)?.getValue() ?? ', then '),
      phrases: ps.map(({ p }) => ({
        kind: p.type.replace(/^sb_/, ''),
        pieces: p.tpl_.map((x, i) =>
          x.slot !== undefined
            ? operandPieces(p.getInputTargetBlock(`X${x.slot}`))
            : { t: 'word', text: p.getFieldValue(`W${i}`) ?? x.text, ...(x.joint ? { joint: true } : {}) },
        ),
        // How it is drawn, and the custom steps it writes, are the reading's.
        ...(p.look_ ? { look: p.look_ } : {}),
        ...(p.custom_ ? { custom: p.custom_ } : {}),
      })),
    };
  }

  /**
   * Make a line block from a sentence (the add-step picker, the scratch area, the gallery), with the data
   * it carries; `place` puts it where it belongs, in the same step to undo, and it is read as a line there is:
   * in the place of the block `at`, or behind one (`{ after }`).
   */
  async function lineFromText(ws, text, place, d = { sentence: '' }, at = undefined) {
    const [r] = await readLines([text], at);
    return asOne(() => {
      const line = whole(() => {
        const made = newBlock(ws, T.line, {}, d);
        if (r.ok) buildLine(made, r.pieces);
        else
          made
            .getInput('P0')
            .connection.connect(newBlock(ws, KEPT_AS_WORDS, { tpl: [{ text }] }).outputConnection);
        made.refresh_();
        return made;
      });
      render(line);
      place?.(line);
      return line;
    });
  }
  /** Fill a line block from the model spec.open gives (its pieces), keeping its data for a byte-exact save. */
  function fromModel(line, m) {
    buildLine(line, m.pieces);
    // How the grammar has the line of the file drawn: undone to what the file says, it is not read again.
    line.looks_ = m.pieces.phrases.map(({ look }) => ({ look }));
    line.refresh_();
  }

  /** The canvas's own wiring: a click opens a folded query, a selected block asks the grammar about its menus. */
  /**
   * The query view: a click on a query draws what it means on the page of the live browser (the
   * places it looks in or by, the element it picks, the claim last). Without a browser, nothing.
   */
  function queryView(q) {
    const query = queryText(q);
    const ph = q.getParent();
    let claim;
    if (ph?.type === T.check) {
      const t = phraseText(ph);
      const at = t.indexOf(query);
      if (at >= 0) claim = t.slice(at + query.length).trim() || undefined;
    }
    call('query.view', { query, ...(claim ? { claim } : {}) }).catch(() => {});
  }
  function watch(ws) {
    if (ws.pbSentenceWatched) return;
    ws.pbSentenceWatched = true;
    // Thin walls at rest; a click thickens the piece and the pieces holding it.
    let held = [];
    ws.addChangeListener((e) => {
      if (e.type !== B.Events.SELECTED) return;
      for (const g of held) g.classList.remove('sb-held');
      held = [];
      for (let b = e.newElementId ? ws.getBlockById(e.newElementId) : null; b; b = b.getParent()) {
        const g = b.getSvgRoot?.();
        if (g?.classList.contains('sb-s')) {
          g.classList.add('sb-held');
          held.push(g);
        }
      }
    });
    // A double-click folds a piece into a pill, and opens a folded one (a code block edits instead).
    ws.getParentSvg().addEventListener('dblclick', (e) => {
      const g = e.target.closest?.('g.blocklyDraggable[data-id]');
      const b = g && ws.getBlockById(g.getAttribute('data-id'));
      if (!b || b.isInFlyout || !(isPhrase(b) || isLine(b) || b.type === T.query)) return;
      e.stopPropagation();
      if (b.isCollapsed()) {
        if (b.type === T.query) zoom(b);
        else b.setCollapsed(false);
      } else b.setCollapsed(true);
    });
    // A press on an if's "+ else" adds the else line; it never starts a drag of the line.
    ws.getParentSvg().addEventListener(
      'pointerdown',
      (e) => {
        const ghost = e.target.closest?.('g.sb-ghost-else');
        if (!ghost) return;
        const id = ghost.closest('g.blocklyDraggable[data-id]')?.getAttribute('data-id');
        const line = id && ws.getBlockById(id);
        if (!isLine(line)) return;
        e.stopPropagation();
        e.preventDefault();
        addElse(line);
      },
      true,
    );
    ws.addChangeListener((e) => {
      if (e.type === B.Events.BLOCK_DRAG) {
        if (e.isStart) ws.pbDraggedId = e.blockId;
        else setTimeout(() => (ws.pbDraggedId = null), 60);
      }
      if (e.type === B.Events.CLICK && e.blockId) {
        const b = ws.getBlockById(e.blockId);
        if (b?.type === T.query && !b.isInFlyout) queryView(b);
        if (b?.type === T.query && b.isCollapsed()) zoom(b);
      }
      if (e.type === B.Events.SELECTED && e.newElementId) {
        const b = ws.getBlockById(e.newElementId);
        if (b && hasOffers(b) && !b.isInFlyout) {
          // Asked afresh: the project's words may have changed since; a question under way stands.
          if (b.asked_?.answered) b.asked_ = undefined;
          asking(b);
        }
      }
    });
  }

  /** The pieces of the toolbox: each a real block built from a line the grammar reads. */
  const STARTERS = [
    ['line', 'click the "Save" Button'],
    ['do', 'click the "Save" Button'],
    ['check', 'ensure the "Total" Text is visible'],
    ['if', 'if the "Total" Text is visible then:'],
    ['else', 'else'],
    ['within', 'in the 2nd Row:'],
    ['query', 'click the "Save" Button'],
    ['value', 'enter "Ada" into the "Name" Textbox'],
    ['ref', 'enter {{user.name}} into the "Name" Textbox'],
  ];
  /** The serialized form of pieces (Blockly's JSON), for the toolbox and anything else that appends blocks. */
  function operandJson(p) {
    if (p.t !== 'query') return { type: T.value, extraState: { raw: p.text } };
    const q = p.q;
    const inputs = {};
    q.filters.forEach((f, k) => {
      if (f.obj && !(f.obj.t === 'value' && !f.obj.text)) inputs[`F${k}`] = { block: operandJson(f.obj) };
    });
    return {
      type: T.query,
      extraState: {
        parts: q.parts,
        head: q.parts
          ? Object.fromEntries(
              Object.entries({ det: q.det, pos: q.pos, name: q.name, type: q.type }).filter(
                ([, v]) => v !== undefined,
              ),
            )
          : { text: q.head, ...(q.setting ? { setting: q.setting } : {}) },
        filters: q.filters.map((f) => ({
          word: f.word,
          rest: f.rest,
          ...(bare(f.obj) ? { bare: true } : {}),
        })),
      },
      inputs,
    };
  }
  function phraseJson(ph) {
    const inputs = {};
    for (const [k, p] of ph.pieces.filter((x) => x.t !== 'word').entries())
      inputs[`X${k}`] = { block: operandJson(p) };
    return {
      type: phraseType(ph.kind),
      extraState: phraseState(ph),
      inputs,
    };
  }
  function lineJson(pieces) {
    const inputs = {};
    for (const [k, ph] of pieces.phrases.entries()) inputs[`P${k}`] = { block: phraseJson(ph) };
    return {
      type: T.line,
      extraState: {
        lead: pieces.lead,
        tail: pieces.tail,
        colon: /:\s*$/.test(pieces.tail),
        joins: pieces.joins,
      },
      inputs,
    };
  }
  /** The main pieces as blocks, each built from the grammar's cut of a starter line (pbStarters). */
  async function starterPieces() {
    const lines = STARTERS.map(([, t]) =>
      t === 'else' ? 'if {{x}}, click the "A" Button, else click the "B" Button' : t,
    );
    const rs = await call('sentence.read', { lines });
    const out = {};
    STARTERS.forEach(([k], i) => {
      const r = rs[i];
      if (!r.ok) return;
      const ph = r.pieces.phrases;
      let json;
      if (k === 'line') json = lineJson(r.pieces);
      else if (k === 'query' || k === 'value' || k === 'ref')
        json = operandJson(ph[0].pieces.find((x) => (k === 'query' ? x.t === 'query' : x.t === 'value')));
      else json = phraseJson(k === 'else' ? ph.find((x) => x.kind === 'else') : ph[0]);
      // Keyed by the block that draws it, as the catalog says; a value and a reference are two tools
      // of the one value block.
      const type =
        k === 'line' || k === 'query' || k === 'value' || k === 'ref'
          ? drawnBy(k === 'ref' ? 'value' : k)
          : phraseType(k);
      const entry = { kind: 'block', ...json };
      out[type] = out[type] ? [].concat(out[type], entry) : entry;
    });
    return out;
  }

  return {
    piecesFromBlocks,
    isPhrase,
    isLine,
    lineText,
    queryText,
    phraseText,
    fromModel,
    lineFromText,
    relayLine,
    dropLoose,
    addElse,
    zoom,
    watch,
    lineChanged,
    readAgain,
    starterPieces,
    appendPhrase,
    optionsMenu: openOptionsMenu,
    queryView,
    optionOffers,
    lineOf,
    // What a block that holds a line of its own is made with: the pieces of a line as blocks, and back.
    operandText,
    operandBlock,
    operandPieces,
    findMenu,
    KIND_GROUPS,
    readLines,
    render,
    // How it is undone: the step a change belongs to, a new layout as one state, a block told of whole.
    making,
    inGroup,
    comesOf,
    untold,
    asOne,
    openStep,
    reshape,
    whole,
  };
})();
