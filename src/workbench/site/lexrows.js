/* Steps in the locked grammar as editable rows (batches 19 to 28; judgment call 9 of 2026-12-09).

   The rows use the lexicon module itself (window.pbLex, served by libserve.ts): its claim splitter
   (popClaim, pushClaim), its word forms (formFor, writeClaim) and its writer (writeOperand), never
   a copy. Plain browser script; the pure part (`model`) takes the lexicon as an argument, so the
   unit tests run it in Node with the real module.

   A check (ensure, verify, if, wait until, repeat until / while) has a claim slot, marked yellow:
   the last state or coupling word at the subject's own level sits there in its claim form, agreeing
   with its subject (`is checked`, `are checked`, `contains`, `contain`); adding a piece pushes it
   back into the set in its filter form (`containing`, `that is checked`) and the new piece takes
   the slot; taking the claim away pops the next one out. An action has no claim slot. The
   position pill holds a number, an end and an optional `to` end (every Nth with `every`); the
   quantifier wrapper is every, any or no. */
(() => {
  const ORD = (n) =>
    `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

  /** The pure part: everything that needs only the lexicon. */
  function model(L) {
    const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

    /** A thing split into its lead (quantifier, position), its head and its filters at its own level. */
    function split(th) {
      if (th?.kind !== 'thing')
        return { lead: {}, head: th, filters: [], text: th ? L.writeOperand(th) : '' };
      const lead = {};
      for (const k of ['quant', 'nth', 'position', 'article'])
        if (th[k] !== undefined) lead[k] = clone(th[k]);
      const head = clone(th);
      for (const k of ['quant', 'nth', 'position', 'article']) delete head[k];
      head.filters = [];
      // The head's type is written singular unless it is a plural set of its own.
      return { lead, head, filters: clone(th.filters), text: L.writeOperand(head) };
    }

    /** The head text read back into a thing (or any operand); undefined when it does not read. */
    function readHead(text) {
      try {
        return L.parseQuery(String(text).trim()).query;
      } catch {
        return undefined;
      }
    }

    /** Lead, head and filters put back together. */
    function compose(lead, head, filters) {
      if (head?.kind !== 'thing') return head;
      const th = { ...clone(head), filters: [...clone(head.filters ?? []), ...clone(filters)] };
      for (const k of ['quant', 'nth', 'position', 'article']) delete th[k];
      if (lead.quant) th.quant = lead.quant;
      if (lead.quant === 'every' && lead.nth) th.nth = clone(lead.nth);
      if (!lead.quant && lead.position) th.position = clone(lead.position);
      if (!lead.quant) th.article = lead.article ?? (lead.position ? 'the' : undefined);
      if (th.article === undefined) delete th.article;
      // A quantifier wraps a singular type (every Row); a plural set stays plural without one.
      if (lead.quant && lead.quant !== 'no') delete th.plural;
      return th;
    }

    /**
     * The claim's dropdown value, with ! when negated: e (exists), s:<state>, t:<type>, c:<word>,
     * i (is with a value), m (is the same element), v (has a value), p:<part>:<word> (a where-filter:
     * where the label is, where the identifier contains; locked 2026-12-12 01:45; `is` is a word).
     */
    function claimKey(c) {
      if (!c || c.kind === 'exists') return c?.not ? 'e!' : 'e';
      const n = c.not ? '!' : '';
      if (c.kind === 'state') return `s${n}:${c.state}`;
      if (c.kind === 'type') return `t${n}:${c.type}`;
      if (c.kind === 'valued') return `v${n}`;
      if (c.kind === 'same') return `m${n}`;
      if (c.kind === 'part') return `p${n}:${c.part}:${c.is ? 'is' : (c.word ?? 'is')}`;
      if (c.is) return `i${n}`;
      return `c${n}:${c.word}`;
    }
    function filterKey(f) {
      return claimKey(f);
    }
    const EMPTY = { kind: 'value', text: '', quote: 'number' };
    /** A piece from its key, with an object (kept from the old piece when there was one). */
    function pieceOf(key, object, and) {
      const m = /^([ecstivmp])(!?)(?::(.*))?$/.exec(key);
      if (!m) return { kind: 'exists' };
      const not = m[2] ? { not: true } : {};
      const value =
        object && (object.kind === 'value' || object.kind === 'list')
          ? object
          : { kind: 'value', text: '', quote: 'double' };
      if (m[1] === 'e') return { kind: 'exists', ...not };
      if (m[1] === 's') return { kind: 'state', state: m[3], ...not };
      if (m[1] === 't') return { kind: 'type', type: m[3], ...not };
      if (m[1] === 'v') return { kind: 'valued', ...not };
      if (m[1] === 'm')
        return { kind: 'same', object: object ?? { kind: 'thing', states: [], filters: [] }, ...not };
      if (m[1] === 'i') return { kind: 'couple', word: 'equal', is: true, object: value, ...not };
      if (m[1] === 'p') {
        const [part, word] = m[3].split(':');
        return {
          kind: 'part',
          part,
          ...(!word || word === 'is' ? { word: 'equal', is: true } : { word }),
          object: value,
          ...not,
        };
      }
      return {
        kind: 'couple',
        word: m[3],
        object: object ?? { kind: 'value', text: '', quote: 'double' },
        ...(and ? { and } : {}),
        ...not,
      };
    }

    /** The claim's words without its object, agreeing with its subject. */
    function claimLabel(key, plural) {
      const c = pieceOf(key, EMPTY);
      return L.writeClaim(c, plural).replace(/\s+$/, '');
    }
    /** A filter's words in a set (filter form; a state after the type reads "that is"). */
    function filterLabel(key, plural) {
      const f = pieceOf(key, EMPTY);
      const be = plural ? 'are' : 'is';
      if (f.kind === 'state') return `that ${be} ${f.not ? 'not ' : ''}${f.state}`;
      if (f.kind === 'type')
        return `that ${be} ${f.not ? 'not ' : ''}${/^[aeiou]/i.test(f.type) ? 'an' : 'a'} ${f.type}`;
      if (f.kind === 'valued') return `that ${plural ? 'have' : 'has'} ${f.not ? 'no' : 'a'} value`;
      if (f.kind === 'part')
        return `where the ${f.part} ${L.writeClaim({ ...f, kind: 'couple', word: f.word ?? 'equal' }, false).replace(/\s+$/, '')}`;
      if (f.kind === 'same' || f.is) return `that ${be} ${f.not ? 'not ' : ''}`.trim();
      return `${f.not ? 'not ' : ''}${L.formFor(f.word, 'filter')}`;
    }
    /** Every state and coupling word, as dropdown keys (positive first, then negated). */
    function pieceKeys() {
      const out = [];
      for (const s of L.stateWords()) out.push(`s:${s}`);
      for (const w of L.couplingWords()) out.push(`c:${w.word}`);
      // has a value, and the parts compared with where (locked 2026-12-12 01:45).
      out.push('v');
      for (const part of ['identifier', 'label', 'text', 'value'])
        for (const w of ['is', 'contain', 'start with', 'end with']) out.push(`p:${part}:${w}`);
      return [...out, ...out.map((k) => (k.includes(':') ? k.replace(':', '!:') : `${k}!`))];
    }

    /** The check as text: a popped claim stays unwritten (in the set), a written one is written. */
    function checkText(check) {
      if (check.popped) return L.writeOperand(L.pushClaim(check));
      return L.writeCheck(check);
    }

    /** Add a piece (batch 24): the claim goes back into the set, the new piece takes the slot. */
    function addPiece(check, key) {
      const subject = check.claim && check.claim.kind !== 'exists' ? L.pushClaim(check) : check.subject;
      return { subject, claim: pieceOf(key), popped: 'filter' };
    }
    /** Take the claim away: the last piece at the subject's level pops out into the slot. */
    function dropClaim(check) {
      return L.popClaim(check.subject);
    }
    /** An action's query gets one more filter (no claim slot). */
    function addFilter(query, key) {
      if (query?.kind !== 'thing') return query;
      const f = pieceOf(key);
      return {
        ...query,
        filters: [
          ...query.filters,
          f.kind === 'state' ? { kind: 'state', state: f.state, ...(f.not ? { not: true } : {}) } : f,
        ],
      };
    }

    /** An object (or the value after a coupling word) as text, and read back. */
    function objectText(o, and) {
      return `${o ? L.writeOperand(o) : ''}${and ? ` and ${L.writeOperand(and)}` : ''}`;
    }
    function readObject(text) {
      const t = String(text ?? '').trim();
      if (!t) return { object: { kind: 'value', text: '', quote: 'double' } };
      const and = /^([\s\S]+?)\s+and\s+([\s\S]+)$/.exec(t);
      try {
        if (and) {
          return { object: L.parseQuery(and[1]).query, and: L.parseQuery(and[2]).query };
        }
      } catch {}
      try {
        return { object: L.parseQuery(t).query };
      } catch {
        // Words that are not a query are the text to compare with.
        return { object: { kind: 'value', text: t.replace(/^"|"$/g, ''), quote: 'double' } };
      }
    }

    /** The position pill's state from a lead: mode, the two ends. */
    function posOf(lead) {
      const p = lead.quant === 'every' ? lead.nth : lead.quant ? undefined : lead.position;
      if (!p) return { on: false, a: { n: 1 }, to: undefined };
      return {
        on: true,
        a: { n: p.n, fromEnd: !!p.fromEnd },
        to: p.to ? { n: p.to.n, fromEnd: !!p.to.fromEnd } : undefined,
      };
    }
    /** One end as its dropdown value: first, 2 to 20, last, -2 to -20 (from last). */
    function endKey(e) {
      if (e.n === 1) return e.fromEnd ? 'last' : 'first';
      return e.fromEnd ? `-${e.n}` : String(e.n);
    }
    function endLabel(k) {
      if (k === 'first' || k === 'last') return k;
      const n = Number(k);
      return n < 0 ? `${ORD(-n)} from last` : ORD(n);
    }
    function readEnd(k) {
      if (k === 'first') return { n: 1 };
      if (k === 'last') return { n: 1, fromEnd: true };
      const n = Number(k);
      return n < 0 ? { n: -n, fromEnd: true } : { n };
    }

    return {
      split,
      readHead,
      compose,
      claimKey,
      filterKey,
      pieceOf,
      claimLabel,
      filterLabel,
      pieceKeys,
      checkText,
      addPiece,
      dropClaim,
      addFilter,
      objectText,
      readObject,
      posOf,
      endKey,
      endLabel,
      readEnd,
    };
  }

  // ---------------------------------------------------------------------------------------------
  // The rows in the phrase block (Blockly). Everything below needs a browser.

  /** What kind of row an action gets here, or undefined (the block's older rows draw it). */
  function kindOf(a) {
    if (!a) return undefined;
    if (a.verb === 'assert' && a.lex?.check) return 'check';
    if (a.verb === 'if' && a.cond?.lex?.check) return 'if';
    if (a.verb === 'wait' && a.until !== undefined) return 'wait';
    if (a.verb === 'repeat' && a.loop) return a.loop.kind === 'times' ? 'times' : 'loop';
    if (a.verb === 'repeat' && a.each) return 'for';
    if (a.lex?.query && a.verb !== 'assert') return 'query';
    return undefined;
  }
  const handles = (a) => !!window.pbLex && kindOf(a) !== undefined;

  /** The check a row shows (subject, claim, popped), read from its action. */
  function checkOf(_M, a) {
    const L = window.pbLex;
    const k = kindOf(a);
    if (k === 'check') return a.lex.check;
    if (k === 'if') return a.cond.lex.check;
    const text = k === 'wait' ? a.until : a.loop.claim;
    try {
      const c = L.parseCheck(text);
      return { subject: c.subject, claim: c.claim, ...(c.popped ? { popped: c.popped } : {}) };
    } catch {
      return undefined;
    }
  }
  /** A `for` row's query: the need word in front of what it goes through. */
  function forQuery(a) {
    try {
      return window.pbLex.parseQuery(`${a.each.need} ${a.each.what}`).query;
    } catch {
      return undefined;
    }
  }
  function limitsText(a, k) {
    const L = window.pbLex;
    if (k === 'loop') return L.writeLimits(a.loop.limits).replace(/^ or /, '');
    if (k === 'wait' && a.orTime)
      return L.writeLimits({
        ...(a.timeout !== undefined ? { ms: a.timeout } : {}),
        ...(a.times !== undefined ? { times: a.times } : {}),
      }).replace(/^ or /, '');
    return '';
  }

  const LEADS = [
    ['the', 'the'],
    ['every', 'every'],
    ['any', 'any'],
    ['no', 'no'],
    ['–', ''],
  ];
  // A position's ends (batch 27): first and last are choices, then counted from either end.
  const ENDS = () => [
    ['first', 'first'],
    ...Array.from({ length: 19 }, (_, k) => [ORD(k + 2), String(k + 2)]),
    ['last', 'last'],
    ...Array.from({ length: 19 }, (_, k) => [`${ORD(k + 2)} from last`, String(-(k + 2))]),
  ];

  /** Mark the claim slot's fields (yellow) and the unwritten `exists` (ghost). */
  function markFields(block, p) {
    const at = () => {
      const f = (n) => block.getField(`${p}_${n}`);
      for (const n of ['CL', 'CLO', 'CLX']) f(n)?.getSvgRoot?.()?.classList.add('pb-claim-field');
      const ghost = f('CL')?.getValue() === 'e' && block.lexPopped_?.[p] === 'exists';
      f('CL')?.getSvgRoot?.()?.classList.toggle('pb-ghost-field', !!ghost);
      for (const fld of block.getInput(`${p}_ROW`)?.fieldRow ?? [])
        if (/_LPOS|_LN|_LTO|_LN2/.test(fld.name ?? '')) fld.getSvgRoot?.()?.classList.add('pb-pos-field');
    };
    at();
    setTimeout(at);
  }
  /** A short glow on the claim slot when a piece moved into it (batch 24's pop). */
  function flash(block, p) {
    setTimeout(() => {
      for (const n of ['CL', 'CLO']) {
        const g = block.getField(`${p}_${n}`)?.getSvgRoot?.();
        if (!g) continue;
        g.classList.remove('pb-pop-field');
        void g.getBBox?.();
        g.classList.add('pb-pop-field');
        setTimeout(() => g.classList.remove('pb-pop-field'), 900);
      }
    }, 30);
  }

  /** Recompute the dropdown labels that agree with the subject (plural, by position). */
  function relabel(block, p) {
    for (const fld of block.getInput(`${p}_ROW`)?.fieldRow ?? []) {
      if (!(fld instanceof Blockly.FieldDropdown)) continue;
      try {
        fld.getOptions(false);
        fld.doValueUpdate_?.(fld.getValue());
        fld.forceRerender?.();
      } catch {}
    }
    showPosFields(block, p);
    markFields(block, p);
  }
  function showPosFields(block, p) {
    const f = (n) => block.getField(`${p}_${n}`);
    const lead = f('LLEAD')?.getValue();
    const can = lead === 'the' || lead === 'every' || lead === '';
    const on = can && f('LPOS')?.getValue() === 'on';
    f('LPOS')?.setVisible(can);
    for (const n of ['LN', 'LTO']) f(n)?.setVisible(on);
    f('LN2')?.setVisible(on && f('LTO')?.getValue() === 'to');
  }

  /** The subject (or an action's query) as the row's fields show it now. */
  function readSubject(block, p, base) {
    const M = api.model(window.pbLex);
    const f = (n) => block.getField(`${p}_${n}`)?.getValue();
    const parts = M.split(base);
    let head = parts.head;
    const typed = f('LHEAD');
    if (typed !== undefined && typed !== parts.text) head = M.readHead(typed) ?? head;
    if (head?.kind !== 'thing') return head;
    const lead = {};
    const q = f('LLEAD');
    if (q === 'every' || q === 'any' || q === 'no') lead.quant = q;
    else if (q === 'the') lead.article = 'the';
    if (f('LPOS') === 'on' && (q === 'the' || q === 'every' || q === '' || q === undefined)) {
      const a = M.readEnd(f('LN'));
      const to = f('LTO') === 'to' ? M.readEnd(f('LN2')) : undefined;
      const pos = { ...a, ...(to ? { to } : {}) };
      if (lead.quant === 'every') lead.nth = pos;
      else lead.position = pos;
    }
    const filters = [];
    for (let k = 0; block.getField(`${p}_F${k}`); k++) {
      const old = parts.filters[k];
      const key = f(`F${k}`);
      const ob = block.getField(`${p}_F${k}O`) ? M.readObject(f(`F${k}O`)) : {};
      const piece = M.pieceOf(key, ob.object ?? old?.object, ob.and ?? old?.and);
      filters.push(
        piece.kind === 'state'
          ? { kind: 'state', state: piece.state, ...(piece.not ? { not: true } : {}) }
          : piece,
      );
    }
    return M.compose(lead, head, filters);
  }
  function readClaim(block, p, old) {
    const M = api.model(window.pbLex);
    const key = block.getField(`${p}_CL`)?.getValue();
    if (key === undefined) return old;
    const ob = block.getField(`${p}_CLO`) ? M.readObject(block.getFieldValue(`${p}_CLO`)) : {};
    return M.pieceOf(key, ob.object ?? old?.object, ob.and ?? old?.and);
  }

  /**
   * Draw the subject's pieces: the quantifier wrapper, the position pill, the head (editable text)
   * and each filter at its own level in its filter form.
   */
  function subjectFields(block, row, p, th, opts = {}) {
    const B = Blockly;
    const L = window.pbLex;
    const M = api.model(L);
    const parts = M.split(th);
    const lead = parts.lead;
    const again = () => setTimeout(() => !block.isDisposed() && relabel(block, p));
    const watch = (v) => {
      again();
      return v;
    };
    const leads = opts.leads ?? LEADS;
    const leadVal = lead.quant ?? (lead.article === 'the' || lead.position ? 'the' : '');
    row.appendField(new B.FieldDropdown(leads, watch), `${p}_LLEAD`);
    block.setFieldValue(leads.some((l) => l[1] === leadVal) ? leadVal : leads[0][1], `${p}_LLEAD`);
    // The position pill (batch 27): number, end, optional `to` end; every + a number is every Nth.
    const pos = M.posOf(lead);
    const ends = () => {
      const all = ENDS();
      return all;
    };
    const addEnd = (name, e) => {
      const k = M.endKey(e);
      const opts2 = ends();
      if (!opts2.some((o) => o[1] === k)) opts2.push([M.endLabel(k), k]);
      row.appendField(new B.FieldDropdown(opts2, watch), `${p}_${name}`);
      block.setFieldValue(k, `${p}_${name}`);
    };
    row.appendField(
      new B.FieldDropdown(
        [
          ['·', 'off'],
          ['#', 'on'],
        ],
        watch,
      ),
      `${p}_LPOS`,
    );
    block.setFieldValue(pos.on ? 'on' : 'off', `${p}_LPOS`);
    block
      .getField(`${p}_LPOS`)
      .setTooltip?.('A position (batch 27): a number, its end, and an optional "to" end');
    addEnd('LN', pos.a);
    row.appendField(
      new B.FieldDropdown(
        [
          ['·', 'none'],
          ['to', 'to'],
        ],
        watch,
      ),
      `${p}_LTO`,
    );
    block.setFieldValue(pos.to ? 'to' : 'none', `${p}_LTO`);
    addEnd('LN2', pos.to ?? { n: 1, fromEnd: true });
    // The head: count, front states, name, type, #pick, value type, as text read by the lexicon.
    row.appendField(
      new B.FieldTextInput(parts.text, (v) => {
        again();
        return v;
      }),
      `${p}_LHEAD`,
    );
    // Filters at the subject's own level, in their filter form (containing, that is checked).
    const plural = () => {
      const s = readSubject(block, p, th);
      // A value type reads its set as one value (Rows count equals 3); otherwise the lexicon decides.
      return !!s && window.pbLex.isPlural(s) && !(s.kind === 'thing' && s.vtype);
    };
    const keys = M.pieceKeys();
    parts.filters.forEach((fl, k) => {
      const key = M.filterKey(fl);
      const all = keys.includes(key) ? keys : [...keys, key];
      row.appendField(
        new B.FieldDropdown(() => all.map((x) => [M.filterLabel(x, plural()), x]), watch),
        `${p}_F${k}`,
      );
      block.setFieldValue(key, `${p}_F${k}`);
      // A piece with an object (a coupling word, a part named: with the label "Name").
      if (fl.kind === 'couple' || fl.kind === 'part')
        row.appendField(new B.FieldTextInput(M.objectText(fl.object, fl.and)), `${p}_F${k}O`);
    });
    return { plural };
  }

  /** The claim slot (batch 24): yellow, its words agreeing with the subject. */
  function claimFields(block, row, p, check, plural) {
    const B = Blockly;
    const M = api.model(window.pbLex);
    const keys = ['e', 'e!', ...M.pieceKeys()];
    const key = M.claimKey(check.claim);
    const all = keys.includes(key) ? keys : [...keys, key];
    row.appendField(
      new B.FieldDropdown(
        () => all.map((x) => [M.claimLabel(x, plural()), x]),
        (v) => {
          if (block.building_) return v;
          const had = !!block.getField(`${p}_CLO`);
          const needs = /^[cpim]/.test(v);
          if (had !== needs) block.lexReshape_(p);
          setTimeout(() => markFields(block, p));
          return v;
        },
      ),
      `${p}_CL`,
    );
    block.setFieldValue(key, `${p}_CL`);
    block
      .getField(`${p}_CL`)
      .setTooltip?.(
        'The claim slot (batch 24): the last state or coupling word of the subject moves here, in its claim form. Add a piece with + and it moves back into the set.',
      );
    if (check.claim?.kind === 'couple' || check.claim?.kind === 'part' || check.claim?.kind === 'same')
      row.appendField(new B.FieldTextInput(M.objectText(check.claim.object, check.claim.and)), `${p}_CLO`);
    if (check.claim && check.claim.kind !== 'exists')
      row.appendField(
        new B.FieldImage(X_SVG, 12, 12, 'take the claim away (the piece before it moves into the slot)', () =>
          block.lexDrop_(p),
        ),
        `${p}_CLX`,
      );
  }

  const svg = (body) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`)}`;
  const X_SVG = svg(
    '<circle cx="8" cy="8" r="7" fill="#fff" opacity=".85"/><path d="M5 5l6 6M11 5l-6 6" stroke="#b71c1c" stroke-width="2"/>',
  );

  /**
   * Adding a piece (Dan, 2026-12-12 03:21: one menu for adding to blocks, no + marks on the rows): the
   * row registers what can be added to it; the block's one Add… menu (right-click, or a click on the
   * block's gap) lists it with everything else that can be added there.
   */
  function addField(block, _row, p, label, onPick) {
    const M = api.model(window.pbLex);
    const keys = M.pieceKeys().filter((k) => !k.includes('!'));
    block.addMenus_ ??= {};
    block.addMenus_[p] = {
      label,
      items: keys.map((k) => ({ label: M.filterLabel(k, false).replace(/^that is /, ''), key: k })),
      pick: (key) => onPick(key),
    };
  }

  /** The no-action label (batch 28): short, flagged, with the quiet hint as its tooltip. */
  function noActionLabel(row, a, p) {
    if (!a?.noAction) return;
    const f = new Blockly.FieldLabelSerializable('no action', 'pb-noaction');
    row.appendField(f, `${p}_NOACT`);
    f.setTooltip?.(
      a.noAction === 'no'
        ? 'A hint, not a warning: "no" with an action acts on nothing, so this phrase does nothing (batch 28). The report shows a short "no action" label.'
        : 'A hint, not a warning: "do not …" does nothing (batch 28). The report shows a short "no action" label.',
    );
  }

  /** Draw an action's row. `block` is the phrase block; `row` its row input; `i` the row's index. */
  function build(block, row, a, i) {
    const B = Blockly;
    const p = `R${i}`;
    const k = kindOf(a);
    block.lexPopped_ ??= {};
    // Rebuild this row from what the fields show now (after a structural change).
    block.lexReshape_ ??= (pp) =>
      block.later_(Number(pp.slice(1)), () => {
        block.actions_ = block.readActions_();
        block.joins_ = block.readJoins_();
        block.updateShape_(Number(pp.slice(1)));
      });
    block.lexDrop_ ??= (pp) => {
      const n = Number(pp.slice(1));
      block.later_(n, () => {
        block.actions_ = block.readActions_();
        block.joins_ = block.readJoins_();
        const act = block.actions_[n];
        const c = checkOf(null, act);
        if (!c) return;
        block.actions_[n] = withCheck(act, api.model(window.pbLex).dropClaim(c));
        block.updateShape_(n);
        flash(block, pp);
      });
    };
    const verbLabel = (t) => row.appendField(new B.FieldLabelSerializable(t), `${p}_LVERB`);
    if (k === 'check') {
      row.appendField(
        new B.FieldDropdown([
          ['ensure', 'ensure'],
          ['verify', 'verify'],
        ]),
        `${p}_LCHK`,
      );
      block.setFieldValue(a.check === 'verify' ? 'verify' : 'ensure', `${p}_LCHK`);
    } else if (k === 'if') verbLabel('if');
    else if (k === 'wait') verbLabel('wait until');
    else if (k === 'loop') {
      row.appendField(
        new B.FieldDropdown([
          ['repeat until', 'until'],
          ['repeat while', 'while'],
        ]),
        `${p}_LLOOP`,
      );
      block.setFieldValue(a.loop.kind, `${p}_LLOOP`);
    } else if (k === 'times') {
      verbLabel('repeat');
      row.appendField(new B.FieldTextInput(String(a.loop.times)), `${p}_LTIMES`);
      row.appendField('times');
      return;
    } else if (k === 'for') verbLabel('for');
    else verbLabel(a.verb);

    if (k === 'query' || k === 'for') {
      const q = k === 'for' ? forQuery(a) : a.lex.query;
      if (!q) {
        row.appendField(new B.FieldLabelSerializable('(phrase kept as typed)'), `${p}_TXTONLY`);
        return;
      }
      subjectFields(block, row, p, q, k === 'for' ? { leads: LEADS.slice(1, 4) } : {});
      if (k === 'for') {
        row.appendField('as');
        row.appendField(new B.FieldTextInput(a.each.as ?? ''), `${p}_LAS`);
      }
      addField(block, row, p, '+ filter', (key) => {
        block.actions_ = block.readActions_();
        block.joins_ = block.readJoins_();
        const act = block.actions_[i];
        const query = k === 'for' ? forQuery(act) : act.lex.query;
        block.actions_[i] = withQuery(act, api.model(window.pbLex).addFilter(query, key));
        block.updateShape_(i);
      });
      noActionLabel(row, a, p);
      return;
    }
    const check = checkOf(null, a);
    if (!check) {
      row.appendField(new B.FieldLabelSerializable('(phrase kept as typed)'), `${p}_TXTONLY`);
      return;
    }
    block.lexPopped_[p] = check.popped;
    const { plural } = subjectFields(block, row, p, check.subject);
    claimFields(block, row, p, check, plural);
    addField(block, row, p, '+ piece', (key) => {
      block.actions_ = block.readActions_();
      block.joins_ = block.readJoins_();
      const act = block.actions_[i];
      const c = checkOf(null, act);
      if (!c) return;
      block.actions_[i] = withCheck(act, api.model(window.pbLex).addPiece(c, key));
      block.updateShape_(i);
      flash(block, p);
    });
    if (k === 'loop' || k === 'wait') {
      row.appendField('or');
      row.appendField(new B.FieldTextInput(limitsText(a, k)), `${p}_LLIM`);
      block
        .getField(`${p}_LLIM`)
        .setTooltip?.(
          'Limits after "or" end it quietly with true or false (5 seconds, 3 times); empty: the default time limit fails (batch 28)',
        );
    }
    setTimeout(() => relabel(block, p));
  }

  /** The action with a new check put back where it came from. */
  function withCheck(a, check) {
    const M = api.model(window.pbLex);
    const text = M.checkText(check);
    const k = kindOf(a);
    if (k === 'check') return { ...a, lex: { text, check } };
    if (k === 'if') return { ...a, cond: { ...a.cond, lex: { text, check } } };
    if (k === 'wait') return { ...a, until: text };
    return { ...a, loop: { ...a.loop, claim: text } };
  }
  function withQuery(a, q) {
    const L = window.pbLex;
    if (kindOf(a) === 'for') {
      const need = q.quant ?? a.each.need;
      const what = L.writeOperand({ ...q, quant: undefined, nth: undefined }).trim();
      return { ...a, each: { ...a.each, need, what } };
    }
    const out = { ...a, lex: { text: L.writeOperand(q), query: q } };
    if (q.kind === 'thing' && q.quant === 'no') out.noAction = 'no';
    else if (out.noAction === 'no') delete out.noAction;
    return out;
  }

  /** Read a row back into its action. */
  function read(block, a, i) {
    const L = window.pbLex;
    const p = `R${i}`;
    const k = kindOf(a);
    const f = (n) => block.getField(`${p}_${n}`)?.getValue();
    if (k === 'times') {
      const t = String(f('LTIMES') ?? a.loop.times).trim();
      return { ...a, loop: { ...a.loop, times: t } };
    }
    if (k === 'query' || k === 'for') {
      const base = k === 'for' ? forQuery(a) : a.lex.query;
      if (!base || !block.getField(`${p}_LHEAD`)) return a;
      const q = readSubject(block, p, base);
      if (!q) return a;
      const out = withQuery(a, q);
      if (k === 'for') {
        const as = String(f('LAS') ?? '').trim();
        if (as) out.each = { ...out.each, as };
        else {
          out.each = { ...out.each };
          delete out.each.as;
        }
      }
      return out;
    }
    const check = checkOf(null, a);
    if (!check || !block.getField(`${p}_LHEAD`)) return a;
    const subject = readSubject(block, p, check.subject);
    const claim = readClaim(block, p, check.claim);
    const next = { subject, claim, ...(check.popped ? { popped: check.popped } : {}) };
    if (next.popped === 'exists' && claim.kind !== 'exists') next.popped = 'filter';
    let out = withCheck(a, next);
    if (k === 'check') out = { ...out, check: f('LCHK') ?? a.check };
    if (k === 'loop') {
      out.loop = { ...out.loop, kind: f('LLOOP') ?? a.loop.kind };
      const lim = String(f('LLIM') ?? '').trim();
      const l = lim ? L.splitLimits(`x or ${lim}`).limits : undefined;
      if (l) out.loop.limits = l;
      else delete out.loop.limits;
    }
    if (k === 'wait') {
      const lim = String(f('LLIM') ?? '').trim();
      const l = lim ? L.splitLimits(`x or ${lim}`).limits : undefined;
      delete out.timeout;
      delete out.times;
      delete out.orTime;
      if (l)
        Object.assign(out, {
          orTime: true,
          ...(l.ms !== undefined ? { timeout: l.ms } : {}),
          ...(l.times !== undefined ? { times: l.times } : {}),
        });
    }
    return out;
  }

  const api = { model, kindOf, handles, build, read, noActionLabel, ORD };
  globalThis.pbLexRows = api;
})();
