/* The pill model: one value slot's text <-> the parts the pill editor shows.
   Plain browser script, no dependencies; the Workbench loads it before blocks.js, and the unit
   tests import it in Node. Every form it writes is ordinary template text:

     Save                      a grey pill: plain text, the sentence stays plain English
     [[Save]]                  a live pill (a variable) around plain text
     {{42}} {{"x"}} {{true}}   a value with a type (number, text, true/false, null, list, object)
     {{run,test:$ifEmpty($default(users.alice, "x"), "y")}}
                               a reference: layers in order, then the query wrapped in the
                               defaults ($default, $ifEmpty, $required) and a history pick ($all)
     {{(price * qty)}}         a raw expression, written as typed
     {{(users[role="admin"])[[0,2..6]].addr}}
                               a position (#1,3-7, counted from one) and a reach-into path
     {{file:users/alice.yaml#name}}  {{key:adminUser.name}}  {{page: elements[checked].name}}
*/
(() => {
  const LAYERS = ['override', 'step', 'test', 'run', 'steps', 'data'];
  const PICKS = ['all', 'first', 'last', 'lastNonEmpty', 'firstNonEmpty', 'firstNumber', 'count'];
  const PREFIXES = ['file', 'key', 'step', 'page', 'env', 'secret', 'config'];

  /** The index of the bracket closing the one at `at` (quotes skipped), or -1. */
  function closing(s, at) {
    const open = s[at];
    const close = { '(': ')', '[': ']', '{': '}' }[open];
    let depth = 0;
    let q = '';
    for (let i = at; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '\\') i++;
        else if (c === q) q = '';
        continue;
      }
      if (c === '"' || c === "'" || c === '`') q = c;
      else if (c === open) depth++;
      else if (c === close && !--depth) return i;
    }
    return -1;
  }

  /** "1,3-7" (counted from one) -> the zero-based JSONata index: [0] or [[0,2..6]]. */
  function positionIndex(spec) {
    const parts = String(spec)
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (!parts.length) throw new Error('a position needs a number');
    const z = parts.map((p) => {
      const r = /^(-?\d+)(?:\s*-\s*(\d+))?$/.exec(p);
      if (!r) throw new Error(`"${p}" is not a position (use 2, 1,3 or 3-7)`);
      const a = Number(r[1]);
      const b = r[2] === undefined ? undefined : Number(r[2]);
      if (a === 0 || b === 0) throw new Error('positions count from 1');
      const zero = (n) => (n < 0 ? n : n - 1);
      return b === undefined ? String(zero(a)) : `${zero(a)}..${zero(b)}`;
    });
    return z.length === 1 && !z[0].includes('..') ? `[${z[0]}]` : `[[${z.join(',')}]]`;
  }

  /** The zero-based index back to the one-based spec, or undefined when it is not one we write. */
  function positionSpec(idx) {
    const one = /^\[(-?\d+)\]$/.exec(idx);
    const back = (n) => (Number(n) < 0 ? Number(n) : Number(n) + 1);
    if (one) return String(back(one[1]));
    const many = /^\[\[([-\d.,\s]+)\]\]$/.exec(idx);
    if (!many) return undefined;
    return many[1]
      .split(',')
      .map((p) => {
        const [a, b] = p.trim().split('..');
        return b === undefined ? String(back(a)) : `${back(a)}-${back(b)}`;
      })
      .join(',');
  }

  /** Peel position and reach-into wrappers: (q)[1].path -> { base: q, wraps: [{ pos, reach }] }. */
  function unwrap(core) {
    const wraps = [];
    let s = core.trim();
    for (;;) {
      if (!s.startsWith('(')) break;
      const end = closing(s, 0);
      if (end < 0) break;
      const rest = s.slice(end + 1);
      const m = /^(\[\[[-\d.,\s]+\]\]|\[-?\d+\])?(?:\.(.+))?$/.exec(rest);
      if (!m || (!m[1] && !m[2])) break;
      const pos = m[1] ? positionSpec(m[1]) : undefined;
      if (m[1] && pos === undefined) break;
      wraps.unshift({ ...(pos ? { pos } : {}), ...(m[2] ? { reach: m[2] } : {}) });
      s = s.slice(1, end).trim();
    }
    return { base: s, wraps };
  }

  function wrap(base, wraps) {
    let s = base;
    for (const w of wraps) {
      s = `(${s})${w.pos ? positionIndex(w.pos) : ''}${w.reach ? `.${w.reach}` : ''}`;
    }
    return s;
  }

  /** a.b.c with "ignore case" -> $key($key(a, "b"), "c"); and back. */
  function ignoreCasePath(path) {
    const segs = path.split('.');
    if (segs.length < 2 || segs.some((x) => !/^[A-Za-z_][\w]*$/.test(x))) return undefined;
    return segs.slice(1).reduce((acc, seg) => `$key(${acc}, "${seg}")`, segs[0]);
  }
  function fromIgnoreCase(s) {
    let x = s;
    const tail = [];
    for (;;) {
      const m = /^\$key\(([\s\S]*),\s*"([A-Za-z_]\w*)"\)$/.exec(x);
      if (!m) break;
      tail.unshift(m[2]);
      x = m[1].trim();
    }
    return tail.length && /^[A-Za-z_]\w*$/.test(x) ? [x, ...tail].join('.') : undefined;
  }

  const unq = (s) => {
    const m = /^(['"])([\s\S]*)\1$/.exec(s.trim());
    return m ? m[2].replace(/\\(.)/g, '$1') : undefined;
  };
  // Double quotes: a sentence's JavaScript string is single-quoted, so they need no escaping there.
  const q = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

  /** The literal's type inside {{ }}, or undefined when it is a reference or a query. */
  function literalType(x) {
    const t = x.trim();
    if (unq(t) !== undefined) return 'text';
    if (/^-?\d+(\.\d+)?$/.test(t)) return 'number';
    if (t === 'true' || t === 'false') return 'bool';
    if (t === 'null') return 'null';
    if (t.startsWith('[') && closing(t, 0) === t.length - 1) return 'list';
    if (t.startsWith('{') && closing(t, 0) === t.length - 1) return 'object';
    return undefined;
  }

  /** True when the parts carry a default, a pick or required (written as $ wrappers). */
  function hasWrappers(p) {
    return !!(
      p.pick ||
      p.required ||
      p.truth ||
      p.asJson ||
      (p.def ?? '') !== '' ||
      (p.ifEmpty ?? '') !== ''
    );
  }

  /**
   * A true-or-false pill carries its own rule: the outermost wrapper.
   * truthy is "is true" (the false-values rule), asWritten is plain JavaScript.
   */
  const TRUTH = ['truthy', 'hasValue', 'hasNoValue', 'asWritten'];

  /** Take the outer $required, $ifEmpty and $default wrappers off, into the parts. */
  function peel(src, out) {
    let s = src.trim();
    const call = (name) => {
      const head = `$${name}(`;
      if (!s.startsWith(head) || closing(s, head.length - 1) !== s.length - 1) return undefined;
      return splitArgs(s.slice(head.length, -1));
    };
    let a = call('jsonText');
    if (a?.length === 1) {
      // "As JSON text": the outermost wrapper.
      out.asJson = true;
      s = a[0].trim();
    }
    for (const t of TRUTH) {
      a = call(t);
      if (a?.length === 1) {
        out.truth = t;
        s = a[0].trim();
        break;
      }
    }
    a = call('required');
    if (a?.length === 1) {
      out.required = true;
      s = a[0];
    }
    a = call('ifEmpty');
    if (a?.length === 2 && unq(a[1]) !== undefined) {
      out.ifEmpty = unq(a[1]);
      s = a[0];
    }
    a = call('default');
    if (a?.length === 2 && unq(a[1]) !== undefined) {
      out.def = unq(a[1]);
      s = a[0];
    }
    return s;
  }

  /** Text -> parts. Kinds: plain, live, value, ref, file, key, page, step, query, mixed. */
  function parse(text) {
    const t = String(text ?? '');
    const live = /^\[\[([\s\S]*)\]\]$/.exec(t);
    if (live && !live[1].includes(']]')) return { kind: 'live', value: live[1] };
    const tm = /^\{\{([\s\S]*)\}\}$/.exec(t.trim());
    // Only a real template counts: no whitespace just inside a brace, no line break inside.
    if (!tm || closingBraces(t.trim()) !== t.trim().length - 2 || /^\s|\s$|[\r\n]/.test(tm[1]))
      return t.includes('{{') || t.includes('[[') ? { kind: 'mixed', value: t } : { kind: 'plain', value: t };
    const out = {
      kind: 'ref',
      layers: null,
      base: '',
      wraps: [],
      pick: '',
      def: undefined,
      ifEmpty: undefined,
    };
    let core = tm[1].trim();
    // The repeat's special pills: the current item and the loop count.
    const loop = /^\$(current|loop)((?:\.[\s\S]*)?)$/.exec(core);
    if (loop) return { kind: loop[1], path: loop[2].replace(/^\./, '') };
    // Reserved objects: $INITIATOR, $BROWSERS, $BROWSER and a project's own.
    const reserved = /^\$([A-Z][A-Z0-9_]*)((?:[.[][\s\S]*)?)$/.exec(core);
    if (reserved) return { kind: 'reserved', name: reserved[1], path: reserved[2].replace(/^\./, '') };
    const pre = /^([a-z][a-z0-9-]*(?:\s*,\s*[a-z][a-z0-9-]*)*)\s*:([\s\S]*)$/.exec(core);
    if (pre) {
      const names = pre[1].split(',').map((x) => x.trim());
      if (names.length === 1 && PREFIXES.includes(names[0])) {
        const kind = names[0];
        const rest = pre[2].trim();
        if (kind === 'file') {
          const [path, reach] = rest.split('#');
          return { ...out, kind, path, reach: reach ?? '' };
        }
        // A source reads names from itself, so its defaults wrap the name after the prefix.
        const base = kind === 'page' ? rest : peel(rest, out);
        return {
          ...out,
          kind: ['key', 'page', 'step'].includes(kind) ? kind : 'source',
          source: kind,
          base,
        };
      }
      if (names.every((n) => LAYERS.includes(n))) {
        out.layers = names;
        core = pre[2].trim();
      }
    }
    core = peel(core, out);
    const lt = !out.layers && !hasWrappers(out) ? literalType(core) : undefined;
    if (lt) {
      const v = lt === 'text' ? unq(core) : core;
      return { kind: 'value', type: lt, value: v };
    }
    const { base: unwrapped, wraps } = unwrap(core);
    out.wraps = wraps;
    let base = unwrapped;
    const pm = /^\$(\w+)\(([\s\S]*)\)$/.exec(base);
    if (pm && PICKS.includes(pm[1]) && closing(base, pm[1].length + 1) === base.length - 1) {
      out.pick = pm[1];
      base = pm[2].trim();
    }
    const ic = fromIgnoreCase(base);
    if (ic) {
      out.base = ic;
      out.ignoreCase = true;
    } else out.base = base;
    // A raw expression (it starts with a parenthesis) stays as typed: the expression pill.
    if (
      !out.pick &&
      !wraps.length &&
      !ic &&
      !out.layers &&
      !hasWrappers(out) &&
      base.startsWith('(') &&
      closing(base, 0) === base.length - 1
    )
      return { kind: 'expr', base };
    if (!/^[A-Za-z_$`][\w.`$ -]*$/.test(out.base.replace(/`[^`]*`/g, 'x')) || /[[(=<>!+*/&]/.test(out.base))
      out.query = true;
    return out;
  }
  // The }} that closes a {{ at 0, counting nested pairs (inner pills inside a path).
  function closingBraces(s) {
    let depth = 0;
    let q = '';
    for (let i = 0; i < s.length - 1; i++) {
      const c = s[i];
      if (q) {
        if (c === '\\') i++;
        else if (c === q) q = '';
        continue;
      }
      if ((c === '"' || c === "'") && depth) q = c;
      else if (s.startsWith('{{', i)) {
        depth++;
        i++;
      } else if (s.startsWith('}}', i)) {
        if (!--depth) return i;
        i++;
      }
    }
    return -1;
  }

  /** Parts -> text (the inverse of parse). */
  function write(p) {
    switch (p.kind) {
      case 'plain':
      case 'mixed':
        return p.value ?? '';
      case 'live':
        return `[[${p.value ?? ''}]]`;
      case 'value': {
        const v = p.value ?? '';
        if (p.type === 'text') return `{{${q(v)}}}`;
        if (p.type === 'null') return '{{null}}';
        if (p.type === 'bool') return `{{${v === true || v === 'true' ? 'true' : 'false'}}}`;
        return `{{${v}}}`;
      }
      case 'current':
        return `{{$current${p.path ? `.${p.path}` : ''}}}`;
      case 'loop':
        return '{{$loop}}';
      case 'reserved':
        return `{{$${p.name || 'INITIATOR'}${p.path ? (p.path.startsWith('[') ? p.path : `.${p.path}`) : ''}}}`;
      case 'file':
        // A file path is not a name, so a file pill carries no defaults (the data tree does).
        return `{{file:${p.path ?? ''}${p.reach ? `#${p.reach}` : ''}}}`;
      case 'page':
        return `{{page: ${(p.base ?? '').trim()}}}`;
      case 'expr': {
        // Raw JSONata, exactly as written; text that would read as a path gets parentheses.
        const x = (p.base ?? '').trim();
        return `{{${/^[($[{"'`]/.test(x) ? x : `(${x})`}}}`;
      }
      case 'key':
      case 'step':
        return `{{${p.kind}:${defaults(p, (p.base ?? '').trim())}}}`;
      case 'source':
        return `{{${p.source}:${defaults(p, p.base ?? '')}}}`;
      default: {
        let base = p.ignoreCase ? (ignoreCasePath(p.base) ?? p.base) : p.base;
        if (p.pick) base = `$${p.pick}(${base})`;
        const layers = p.layers?.length ? `${p.layers.join(',')}:` : '';
        return `{{${layers}${defaults(p, wrap(base, p.wraps ?? []))}}}`;
      }
    }
  }
  /** Wrap a query in the defaults it carries, innermost first: $default, $ifEmpty, $required. */
  function defaults(p, query) {
    let s = query;
    if (p.def !== undefined && p.def !== '') s = `$default(${s}, ${q(p.def)})`;
    if (p.ifEmpty !== undefined && p.ifEmpty !== '') s = `$ifEmpty(${s}, ${q(p.ifEmpty)})`;
    if (p.required) s = `$required(${s})`;
    if (p.truth) s = `$${p.truth}(${s})`;
    if (p.asJson) s = `$jsonText(${s})`;
    return s;
  }

  /**
   * What makes this pill's lookup differ from the standard one (reordered or skipped layers, a
   * pinned layer, defaults, ignore case), for the small marker and its tooltip; empty when none.
   */
  function changes(p) {
    const out = [];
    if (p.layers?.length) {
      const std = LAYERS.filter((l) => p.layers.includes(l));
      if (p.layers.length === 1) out.push(`pinned to the ${p.layers[0]} layer`);
      else if (std.join() !== p.layers.join()) out.push(`layers in a custom order: ${p.layers.join(', ')}`);
      if (p.layers.length > 1 && p.layers.length < LAYERS.length)
        out.push(`skips ${LAYERS.filter((l) => !p.layers.includes(l)).join(', ')}`);
    }
    if (p.def !== undefined && p.def !== '') out.push(`default "${p.def}" when missing or null`);
    if (p.ifEmpty !== undefined && p.ifEmpty !== '') out.push(`"${p.ifEmpty}" when empty`);
    if (p.ignoreCase) out.push('ignores case');
    if (p.required) out.push('fails when nothing is found');
    if (p.asJson) out.push('sent as JSON text');
    if (p.truth)
      out.push(
        `read as true or false: ${{ truthy: 'is true', hasValue: 'has a value', hasNoValue: 'has no value', asWritten: 'as written' }[p.truth]}`,
      );
    return out;
  }

  /** Colour family and short label for a pill. */
  /**
   * Tagged literals in a text: `[~raw: …~]`, `[~mask: …~]` and the like, closed by as
   * many tildes as opened them. Same reading as the template module's taggedSpans.
   */
  function taggedSpans(src) {
    const out = [];
    const open = /\[(~+)([A-Za-z][\w-]*):/y;
    let i = 0;
    while (i < src.length) {
      const at = src.indexOf('[~', i);
      if (at < 0) break;
      open.lastIndex = at;
      const m = open.exec(src);
      if (!m) {
        i = at + 2;
        continue;
      }
      const fence = `${m[1]}]`;
      let from = at + m[0].length;
      if (src[from] === ' ') from++;
      let k = from;
      let close = -1;
      for (;;) {
        k = src.indexOf(fence, k);
        if (k < 0) break;
        if (k > from && src[k - 1] === '~') {
          k++;
          continue;
        }
        close = k;
        break;
      }
      if (close < 0) {
        i = at + 2;
        continue;
      }
      out.push({ tag: m[2], text: src.slice(from, close), start: at, end: close + fence.length });
      i = close + fence.length;
    }
    return out;
  }

  /** A span as its pill shows it: raw as written, a mask only its key (never the text), others by tag. */
  function taggedLabel(s) {
    if (s.tag === 'mask') return `mask: ${/^pbm-[a-z0-9]+-[a-f0-9]{8}$/.test(s.text) ? s.text : '••••••'}`;
    return `${s.tag}: ${s.text}`;
  }

  function look(text) {
    const short = (s) => (s.length > 32 ? `${s.slice(0, 30)}…` : s);
    // A tagged literal is a small pill labelled with its tag.
    const spans = typeof text === 'string' && text.includes('[~') ? taggedSpans(text.trim()) : [];
    if (spans.length === 1 && spans[0].start === 0 && spans[0].end === text.trim().length) {
      const family = spans[0].tag === 'raw' || spans[0].tag === 'mask' ? spans[0].tag : 'tagged';
      return {
        family,
        label: short(taggedLabel(spans[0])),
        changed: false,
        parts: { kind: 'tagged', ...spans[0] },
      };
    }
    if (spans.length) {
      let label = '';
      let at = 0;
      const t = text.trim();
      for (const sp of spans) {
        label += `${t.slice(at, sp.start)}⟨${taggedLabel(sp)}⟩`;
        at = sp.end;
      }
      label += t.slice(at);
      return { family: 'tagged', label: short(label), changed: false, parts: { kind: 'tagged', spans } };
    }
    const p = parse(text);
    const changed = changes(p).length > 0;
    switch (p.kind) {
      case 'plain':
        return { family: 'grey', label: short(`"${p.value}"`), changed: false, parts: p };
      case 'live':
        return { family: 'text', label: short(p.value), changed: false, parts: p };
      case 'value':
        return {
          family: {
            text: 'text',
            number: 'number',
            bool: 'bool',
            null: 'empty',
            list: 'list',
            object: 'object',
          }[p.type],
          label: short(p.type === 'text' ? `"${p.value}"` : String(p.value)),
          changed: false,
          parts: p,
        };
      case 'mixed':
        return { family: 'text', label: short(p.value), changed: false, parts: p };
      case 'current':
        return {
          family: 'reference',
          label: short(`current item${p.path ? `.${p.path}` : ''}`),
          changed: false,
          parts: p,
        };
      case 'loop':
        return { family: 'number', label: 'loop count', changed: false, parts: p };
      case 'reserved':
        return {
          family: 'reserved',
          label: short(`${p.name}${p.path ? ` › ${p.path.replace(/^\[/, '[')}` : ''}`),
          changed: false,
          parts: p,
        };
      default: {
        const inner = /^\{\{([\s\S]*)\}\}$/.exec(text.trim())?.[1].trim() ?? text;
        const family =
          p.kind === 'ref'
            ? p.layers
              ? 'pinned'
              : p.query || p.raw || p.pick
                ? 'function'
                : 'reference'
            : p.kind === 'file' || p.kind === 'key'
              ? 'pinned'
              : 'function';
        return { family, label: `${changed ? '• ' : ''}${short(inner)}`, changed, parts: p };
      }
    }
  }

  /**
   * A value as JSON with a space inside every brace and bracket (`{ "a": { "b": 1 } }`), so a value
   * written inside a template never holds the `}}` that would end it.
   */
  function spacedJson(v) {
    if (Array.isArray(v)) return v.length ? `[ ${v.map(spacedJson).join(', ')} ]` : '[]';
    if (v && typeof v === 'object') {
      const e = Object.entries(v).filter(([, x]) => x !== undefined);
      return e.length
        ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${spacedJson(x)}`).join(', ')} }`
        : '{}';
    }
    return JSON.stringify(v);
  }
  /** Names the user can't write bare in JSONata are backticked (the tree picker writes them). */
  function pathName(name) {
    return /^[A-Za-z_$][\w$]*$/.test(name) &&
      !['i', 'm', 'and', 'or', 'in', 'true', 'false', 'null', 'function'].includes(name)
      ? name
      : `\`${name.replace(/`/g, '')}\``;
  }
  function joinPath(segs) {
    return segs
      .map((s) => (/^\d+$/.test(s) ? `[${s}]` : pathName(s)))
      .join('.')
      .replace(/\.\[/g, '[');
  }

  /** A typed list pill: comma-separated items (quotes and brackets respected). */
  function listItems(src) {
    return splitArgs(
      String(src)
        .trim()
        .replace(/^\[|\]$/g, ''),
    );
  }
  /** Split at top-level commas (quotes and brackets respected): call arguments, list items. */
  function splitArgs(t) {
    const out = [];
    let depth = 0;
    let qq = '';
    let cur = '';
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (qq) {
        cur += c;
        if (c === '\\') cur += t[++i] ?? '';
        else if (c === qq) qq = '';
        continue;
      }
      if (c === '"' || c === "'") qq = c;
      else if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) depth--;
      else if (c === ',' && !depth) {
        out.push(cur.trim());
        cur = '';
        continue;
      }
      cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  /**
   * The value-style dictionary: how a pill shows where its value comes
   * from and whether it can change, on top of its colour (its type). One place, so every surface
   * draws them the same way; the legend in the Workbench lists them.
   */
  const STYLES = globalThis.pbStyleDictionary.pills;

  /** Facts the Workbench knows about names: reserved kinds, keys saved as constants or secrets. */
  const known = { reserved: {}, constants: new Set(), secrets: new Set(), dataKeys: new Set() };

  /** The style of a pill's value (see STYLES). */
  function styleOf(text) {
    const p = parse(text);
    if (p.kind === 'reserved') {
      const k =
        known.reserved[p.name] ??
        (p.name === 'INITIATOR' ? 'constant' : /^BROWSERS?$/.test(p.name) ? 'live' : '');
      return k === 'live' ? 'live' : k === 'constant' ? 'run-constant' : 'normal';
    }
    if (p.kind === 'file' || p.kind === 'key') return 'external';
    // A change just here on a reference keeps the reference's own style.
    const delta = p.kind === 'expr' && /"\$delta"\s*:\s*"([^"]+)"/.exec(String(p.base ?? ''));
    if (delta) return styleOf(`{{${delta[1]}}}`);
    if (p.kind === 'ref') {
      const head = /^`?([^`.[\s]+)/.exec(String(p.base ?? '').trim())?.[1];
      if (head && known.secrets.has(head)) return 'secret';
      if (head && known.constants.has(head)) return 'constant';
      // A name that is a key in a data file points into that file.
      if (head && known.dataKeys.has(head) && !p.layers) return 'external';
    }
    return 'normal';
  }

  const api = {
    STYLES,
    known,
    styleOf,
    LAYERS,
    PICKS,
    parse,
    write,
    changes,
    look,
    positionIndex,
    positionSpec,
    pathName,
    joinPath,
    listItems,
    splitArgs,
    taggedSpans,
    spacedJson,
  };
  globalThis.pbPills = api;
})();
