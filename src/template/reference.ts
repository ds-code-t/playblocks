// A reference as its parts (principle 25: the one reading of `{{…}}` for the pills): one value
// slot's text <-> the parts the Workbench's pill editor shows (its layers, its query, the defaults
// and history pick wrapped around it, a position or a path reached into, a source). Every form it
// writes is ordinary template text. It runs in Node and, served by the Workbench
// (/lib/template/reference.js), in the page: the pills draw what it reads. Its words are the
// template module's own: the layers (expr.ts), the history picks and the true-or-false readings
// below (resolve.ts evaluates them), and the sources (structural ones here, the registered ones
// added by registerSource).
//
//   Save                      plain text, the sentence stays plain English
//   [[Save]]                  a live value (a variable) around plain text
//   {{42}} {{"x"}} {{true}}   a value with a type (number, text, true/false, null, list, object)
//   {{run,test:$ifEmpty($default(users.alice, "x"), "y")}}
//                             a reference: layers in order, then the query wrapped in the
//                             defaults ($default, $ifEmpty, $required) and a history pick ($all)
//   {{(price * qty)}}         a raw expression, written as typed
//   {{(users[role="admin"])[[0,2..6]].addr}}
//                             a position (#1,3-7, counted from one) and a reach-into path
//   {{file:users/alice.yaml#name}}  {{key:adminUser.name}}  {{page: elements[checked].name}}
/* eslint-disable */
import { LAYERS } from './expr.ts';

export { LAYERS };

/** The history picks: a name given to them alone stands for its saved history; `at` and `linked` take more. */
export const HISTORY_PICKS = [
  'all',
  'first',
  'last',
  'at',
  'lastNonEmpty',
  'firstNonEmpty',
  'firstNumber',
  'count',
  'linked',
] as const;
/** The picks that wrap one value and nothing more: a pill shows them as its pick. */
export const ONE_VALUE_PICKS: readonly string[] = HISTORY_PICKS.filter((p) => p !== 'at' && p !== 'linked');

/**
 * A true-or-false reading a pill carries as its outermost wrapper, each with its words: truthy is
 * "is true" (the false-values rule), asWritten is plain JavaScript.
 */
export const TRUTH_READS = [
  { fn: 'truthy', words: 'is true' },
  { fn: 'hasValue', words: 'has a value' },
  { fn: 'hasNoValue', words: 'has no value' },
  { fn: 'asWritten', words: 'as written' },
] as const;

/**
 * The prefixes a reference may name its source by: the structural ones read here (a file, a saved
 * key, a step, the page) and every source registered with the resolver (env, config, secret …).
 */
/** A reference's parts, as the pill editor shows them (kind, layers, base, wraps, pick, defaults …). */
// biome-ignore lint/suspicious/noExplicitAny: the parts are a loose record the editor fills in.
export type Parts = Record<string, any>;

export const SOURCES = new Set<string>(['file', 'key', 'step', 'page']);
export function addSource(prefix: string): void {
  SOURCES.add(prefix);
}

/** The index of the bracket closing the one at `at` (quotes skipped), or -1. */
export function closing(s: any, at: any) {
  const open = s[at];
  const close = ({ '(': ')', '[': ']', '{': '}' } as Record<string, string>)[open];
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
export function positionIndex(spec: any) {
  const parts = String(spec)
    .split(',')
    .map((p: any) => p.trim())
    .filter(Boolean);
  if (!parts.length) throw new Error('a position needs a number');
  const z = parts.map((p: any) => {
    const r = /^(-?\d+)(?:\s*-\s*(\d+))?$/.exec(p);
    if (!r) throw new Error(`"${p}" is not a position (use 2, 1,3 or 3-7)`);
    const a = Number(r[1]);
    const b = r[2] === undefined ? undefined : Number(r[2]);
    if (a === 0 || b === 0) throw new Error('positions count from 1');
    const zero = (n: any) => (n < 0 ? n : n - 1);
    return b === undefined ? String(zero(a)) : `${zero(a)}..${zero(b)}`;
  });
  return z.length === 1 && !z[0].includes('..') ? `[${z[0]}]` : `[[${z.join(',')}]]`;
}

/** The zero-based index back to the one-based spec, or undefined when it is not one we write. */
export function positionSpec(idx: any) {
  const one = /^\[(-?\d+)\]$/.exec(idx);
  const back = (n: any) => (Number(n) < 0 ? Number(n) : Number(n) + 1);
  if (one) return String(back(one[1]));
  const many = /^\[\[([-\d.,\s]+)\]\]$/.exec(idx);
  if (!many) return undefined;
  return many[1]
    .split(',')
    .map((p: any) => {
      const [a, b] = p.trim().split('..');
      return b === undefined ? String(back(a)) : `${back(a)}-${back(b)}`;
    })
    .join(',');
}

/** Peel position and reach-into wrappers: (q)[1].path -> { base: q, wraps: [{ pos, reach }] }. */
export function unwrap(core: any) {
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

export function wrap(base: any, wraps: any) {
  let s = base;
  for (const w of wraps) {
    s = `(${s})${w.pos ? positionIndex(w.pos) : ''}${w.reach ? `.${w.reach}` : ''}`;
  }
  return s;
}

/** a.b.c with "ignore case" -> $key($key(a, "b"), "c"); and back. */
export function ignoreCasePath(path: any) {
  const segs = path.split('.');
  if (segs.length < 2 || segs.some((x: any) => !/^[A-Za-z_][\w]*$/.test(x))) return undefined;
  return segs.slice(1).reduce((acc: string, seg: string) => `$key(${acc}, "${seg}")`, segs[0]);
}
export function fromIgnoreCase(s: any) {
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

export const unq = (s: any) => {
  const m = /^(['"])([\s\S]*)\1$/.exec(s.trim());
  return m ? m[2].replace(/\\(.)/g, '$1') : undefined;
};
// Double quotes: a sentence's JavaScript string is single-quoted, so they need no escaping there.
export const q = (s: any) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** The literal's type inside {{ }}, or undefined when it is a reference or a query. */
export function literalType(x: any) {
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
export function hasWrappers(p: any) {
  return !!(p.pick || p.required || p.truth || p.asJson || (p.def ?? '') !== '' || (p.ifEmpty ?? '') !== '');
}

/** Take the outer $required, $ifEmpty and $default wrappers off, into the parts. */
export function peel(src: any, out: any) {
  let s = src.trim();
  const call = (name: any) => {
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
  for (const { fn: t } of TRUTH_READS) {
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
export function parse(text: any): Parts {
  const t = String(text ?? '');
  const live = /^\[\[([\s\S]*)\]\]$/.exec(t);
  if (live && !live[1].includes(']]')) return { kind: 'live', value: live[1] };
  const tm = /^\{\{([\s\S]*)\}\}$/.exec(t.trim());
  // Only a real template counts: no whitespace just inside a brace, no line break inside.
  if (!tm || closingBraces(t.trim()) !== t.trim().length - 2 || /^\s|\s$|[\r\n]/.test(tm[1]))
    return t.includes('{{') || t.includes('[[') ? { kind: 'mixed', value: t } : { kind: 'plain', value: t };
  const out: Parts = {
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
    const names = pre[1].split(',').map((x: any) => x.trim());
    if (names.length === 1 && SOURCES.has(names[0])) {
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
    if (names.every((n: any) => (LAYERS as readonly string[]).includes(n))) {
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
  if (pm && ONE_VALUE_PICKS.includes(pm[1]) && closing(base, pm[1].length + 1) === base.length - 1) {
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
export function closingBraces(s: any) {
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
export function write(p: any) {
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
export function defaults(p: any, query: any) {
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
export function changes(p: any) {
  const out = [];
  if (p.layers?.length) {
    const std = LAYERS.filter((l: any) => p.layers.includes(l));
    if (p.layers.length === 1) out.push(`pinned to the ${p.layers[0]} layer`);
    else if (std.join() !== p.layers.join()) out.push(`layers in a custom order: ${p.layers.join(', ')}`);
    if (p.layers.length > 1 && p.layers.length < LAYERS.length)
      out.push(`skips ${LAYERS.filter((l: any) => !p.layers.includes(l)).join(', ')}`);
  }
  if (p.def !== undefined && p.def !== '') out.push(`default "${p.def}" when missing or null`);
  if (p.ifEmpty !== undefined && p.ifEmpty !== '') out.push(`"${p.ifEmpty}" when empty`);
  if (p.ignoreCase) out.push('ignores case');
  if (p.required) out.push('fails when nothing is found');
  if (p.asJson) out.push('sent as JSON text');
  if (p.truth)
    out.push(`read as true or false: ${TRUTH_READS.find((t) => t.fn === p.truth)?.words ?? p.truth}`);
  return out;
}

/** Colour family and short label for a pill. */
/** One tagged span inside a string. */
export interface TaggedSpan {
  /** The tag (raw, mask, or a project's own). */
  tag: string;
  /** The text inside, exactly as written (for mask: the key once sealed). */
  text: string;
  /** Index of the opening `[`. */
  start: number;
  /** Index just after the closing `]`. */
  end: number;
  /** How many tildes the fence uses. */
  tildes: number;
}

const OPEN = /\[(~+)([A-Za-z][\w-]*):/y;

/**
 * Find the tagged spans in a string. The text starts right after `tag:`, one space after the colon
 * is part of the wrapper (`[~raw: x~]` holds `x`), and the span closes at the first run of exactly as
 * many tildes followed by `]`. An opening with no closing is plain text.
 */
export function taggedSpans(src: string): TaggedSpan[] {
  const out: TaggedSpan[] = [];
  let i = 0;
  while (i < src.length) {
    const at = src.indexOf('[~', i);
    if (at < 0) break;
    OPEN.lastIndex = at;
    const m = OPEN.exec(src);
    if (!m) {
      i = at + 2;
      continue;
    }
    const tildes = m[1].length;
    let from = at + m[0].length;
    if (src[from] === ' ') from++;
    const close = closeOf(src, from, tildes);
    if (close < 0) {
      i = at + 2;
      continue;
    }
    out.push({ tag: m[2], text: src.slice(from, close), start: at, end: close + tildes + 1, tildes });
    i = close + tildes + 1;
  }
  return out;
}

/** Where a fence of `tildes` tildes closes (`~]` with exactly that many tildes), or -1. */
function closeOf(src: string, from: number, tildes: number): number {
  const fence = `${'~'.repeat(tildes)}]`;
  let j = from;
  for (;;) {
    const k = src.indexOf(fence, j);
    if (k < 0) return -1;
    // Exactly as many tildes: a longer run belongs to a longer fence.
    if (k > from && src[k - 1] === '~') {
      j = k + 1;
      continue;
    }
    return k;
  }
}

/** A span as its pill shows it: raw as written, a mask only its key (never the text), others by tag. */
export function taggedLabel(s: any) {
  if (s.tag === 'mask') return `mask: ${/^pbm-[a-z0-9]+-[a-f0-9]{8}$/.test(s.text) ? s.text : '••••••'}`;
  return `${s.tag}: ${s.text}`;
}

export function look(text: any): { family: string; label: string; changed: boolean; parts: Parts } {
  const short = (s: any) => (s.length > 32 ? `${s.slice(0, 30)}…` : s);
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
        family: (
          {
            text: 'text',
            number: 'number',
            bool: 'bool',
            null: 'empty',
            list: 'list',
            object: 'object',
          } as Record<string, string>
        )[p.type],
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
export function spacedJson(v: any): string {
  if (Array.isArray(v)) return v.length ? `[ ${v.map(spacedJson).join(', ')} ]` : '[]';
  if (v && typeof v === 'object') {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    return e.length
      ? `{ ${e.map(([k, x]: any) => `${JSON.stringify(k)}: ${spacedJson(x)}`).join(', ')} }`
      : '{}';
  }
  return JSON.stringify(v);
}
/** Names the user can't write bare in JSONata are backticked (the tree picker writes them). */
export function pathName(name: any) {
  return /^[A-Za-z_$][\w$]*$/.test(name) &&
    !['i', 'm', 'and', 'or', 'in', 'true', 'false', 'null', 'function'].includes(name)
    ? name
    : `\`${name.replace(/`/g, '')}\``;
}
export function joinPath(segs: any) {
  return segs
    .map((s: any) => (/^\d+$/.test(s) ? `[${s}]` : pathName(s)))
    .join('.')
    .replace(/\.\[/g, '[');
}

/** A typed list pill: comma-separated items (quotes and brackets respected). */
export function listItems(src: any) {
  return splitArgs(
    String(src)
      .trim()
      .replace(/^\[|\]$/g, ''),
  );
}
/** Split at top-level commas (quotes and brackets respected): call arguments, list items. */
export function splitArgs(t: any) {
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
