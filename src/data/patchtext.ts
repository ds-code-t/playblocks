// The payload editor's patch-back (Dan, voice, 2026-12-04 16:47 to 16:50, locked): one tree for
// JSON, YAML and XML bodies alike, and when an original is edited only the parts that were
// touched are written back into its text; everything else stays byte for byte. Each format is
// read by a small reader that remembers where each piece sits (no heavy library: the YAML side
// uses the `yaml` package already in use, whose nodes carry their ranges).
//
// What plain data cannot hold is shown as special nodes whose names cannot clash with real ones:
// `_comment`, `_cdata`, `_pi`, `_declaration`, `_doctype` (XML); attributes are `@name` and mixed
// text `#text`, as the XML reader for calls already does.
import { lazyModule, PbError } from '../registry/index.ts';
import { type PathPart, parsePath } from './path.ts';

const YAML = lazyModule<typeof import('yaml')>('yaml');

export type TextFormat = 'json' | 'yaml' | 'xml';

/** One change to a tree: set (or add) a value, or delete one. */
export interface TextChange {
  op: 'set' | 'delete';
  path: string | PathPart[];
  value?: unknown;
}

const partsOf = (p: string | PathPart[]) => (Array.isArray(p) ? p : parsePath(p));
const same = (a: PathPart[], b: PathPart[]) =>
  a.length === b.length && a.every((x, i) => String(x) === String(b[i]));

/** Which format a text is in, from its first character. */
export function formatOf(text: string): TextFormat {
  const t = text.trimStart();
  if (t.startsWith('<')) return 'xml';
  if (t.startsWith('{') || t.startsWith('[')) return 'json';
  return 'yaml';
}

/** Apply changes to a text, touching only what they change. */
export function patchText(text: string, changes: TextChange[], format: TextFormat = formatOf(text)): string {
  let out = text;
  for (const c of changes) {
    const parts = partsOf(c.path);
    if (!parts.length) throw new PbError('E_INPUT', 'a change needs a path');
    out =
      format === 'json'
        ? patchJson(out, parts, c)
        : format === 'yaml'
          ? patchYaml(out, parts, c)
          : patchXml(out, parts, c);
  }
  return out;
}

/** Read a text as a tree (plain data plus the special nodes). */
export function readTree(text: string, format: TextFormat = formatOf(text)): unknown {
  if (format === 'json') return JSON.parse(text);
  if (format === 'yaml') return YAML.parse(text);
  return xmlValue(parseXmlWithRanges(text));
}

// ---------------------------------------------------------------- JSON

interface JSpan {
  path: PathPart[];
  start: number;
  end: number;
  /** For an object member or array item: from its key (or value) to the end of its value. */
  memberStart: number;
  kind: 'object' | 'array' | 'scalar';
}

/** A JSON reader that keeps where each value sits. */
export function jsonSpans(text: string): JSpan[] {
  const spans: JSpan[] = [];
  let i = 0;
  const ws = () => {
    while (i < text.length && /\s/.test(text[i]!)) i++;
  };
  const str = () => {
    const s = i;
    i++;
    while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
    i++;
    return JSON.parse(text.slice(s, i)) as string;
  };
  const value = (path: PathPart[], memberStart: number): void => {
    ws();
    const start = i;
    const ch = text[i];
    if (ch === '{') {
      i++;
      ws();
      if (text[i] === '}') i++;
      else
        for (;;) {
          ws();
          const ms = i;
          const k = str();
          ws();
          if (text[i] !== ':') throw new PbError('E_INPUT', `JSON: ":" expected at ${i}`);
          i++;
          value([...path, k], ms);
          ws();
          if (text[i] === ',') {
            i++;
            continue;
          }
          if (text[i] === '}') {
            i++;
            break;
          }
          throw new PbError('E_INPUT', `JSON: "," or "}" expected at ${i}`);
        }
      spans.push({ path, start, end: i, memberStart, kind: 'object' });
    } else if (ch === '[') {
      i++;
      ws();
      let n = 0;
      if (text[i] === ']') i++;
      else
        for (;;) {
          ws();
          value([...path, n++], i);
          ws();
          if (text[i] === ',') {
            i++;
            continue;
          }
          if (text[i] === ']') {
            i++;
            break;
          }
          throw new PbError('E_INPUT', `JSON: "," or "]" expected at ${i}`);
        }
      spans.push({ path, start, end: i, memberStart, kind: 'array' });
    } else {
      if (ch === '"') str();
      else {
        const m = /^(-?\d[\d.eE+-]*|true|false|null)/.exec(text.slice(i));
        if (!m) throw new PbError('E_INPUT', `JSON: a value expected at ${i}`);
        i += m[0].length;
      }
      spans.push({ path, start, end: i, memberStart, kind: 'scalar' });
    }
  };
  value([], 0);
  return spans;
}

const lineIndent = (text: string, at: number) => {
  const ls = text.lastIndexOf('\n', at - 1) + 1;
  return /^[ \t]*/.exec(text.slice(ls))![0];
};

function patchJson(text: string, parts: PathPart[], c: TextChange): string {
  const spans = jsonSpans(text);
  const hit = spans.find((s) => same(s.path, parts));
  const indentStep = /\n([ \t]+)"/.exec(text)?.[1] ?? '  ';
  const render = (v: unknown, base: string) =>
    JSON.stringify(v, null, text.includes('\n') ? indentStep : undefined).replace(/\n/g, `\n${base}`);
  if (c.op === 'set') {
    if (hit)
      return text.slice(0, hit.start) + render(c.value, lineIndent(text, hit.start)) + text.slice(hit.end);
    const parent = spans.find((s) => same(s.path, parts.slice(0, -1)));
    if (!parent || parent.kind === 'scalar')
      throw new PbError('E_INPUT', `JSON: nothing at ${parts.slice(0, -1).join('.') || 'the top'} to add to`);
    const key = parts.at(-1)!;
    const close = parent.end - 1;
    const empty = !spans.some(
      (s) => s.path.length === parent.path.length + 1 && same(s.path.slice(0, -1), parent.path),
    );
    const multi = text.slice(parent.start, parent.end).includes('\n');
    const inner = multi ? lineIndent(text, parent.start) + indentStep : '';
    const item =
      parent.kind === 'object'
        ? `${JSON.stringify(String(key))}: ${render(c.value, inner)}`
        : render(c.value, inner);
    // After the last member, keeping the closing bracket's own line.
    let at = close;
    while (at > parent.start + 1 && /\s/.test(text[at - 1]!)) at--;
    const lead = multi ? `\n${inner}` : empty ? '' : ' ';
    return (
      text.slice(0, at) +
      (empty ? '' : ',') +
      lead +
      item +
      (empty && multi ? `\n${lineIndent(text, parent.start)}` : '') +
      text.slice(at)
    );
  }
  if (!hit) return text; // deleting what is not there changes nothing
  let s = hit.memberStart;
  let e = hit.end;
  const after = /^\s*,/.exec(text.slice(e));
  if (after) {
    e += after[0].length;
    // A member on a line of its own takes its line with it.
    const ls = text.lastIndexOf('\n', s - 1) + 1;
    const tail = /^[ \t]*\n/.exec(text.slice(e));
    if (/^[ \t]*$/.test(text.slice(ls, s)) && tail) {
      s = ls;
      e += tail[0].length;
    } else e += /^[ \t]*/.exec(text.slice(e))![0].length;
  } else {
    const before = /,\s*$/.exec(text.slice(0, s));
    if (before) s -= before[0].length;
  }
  return text.slice(0, s) + text.slice(e);
}

// ---------------------------------------------------------------- YAML

function patchYaml(text: string, parts: PathPart[], c: TextChange): string {
  const doc = YAML.parseDocument(text);
  const node = doc.getIn(parts, true) as { range?: [number, number, number]; type?: string } | undefined;
  const scalar = (v: unknown) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
  if (c.op === 'set' && node && YAML.isScalar(node) && node.range && scalar(c.value)) {
    // A scalar for a scalar: only its own characters change, quoted the way it was when it can be.
    const old = text.slice(node.range[0], node.range[1]);
    const q = old[0] === '"' || old[0] === "'" ? old[0] : '';
    const s = typeof c.value === 'string' ? c.value : String(c.value);
    const out =
      q && typeof c.value === 'string'
        ? q === '"'
          ? JSON.stringify(s)
          : `'${s.replace(/'/g, "''")}'`
        : YAML.stringify(c.value).trimEnd();
    return text.slice(0, node.range[0]) + out + text.slice(node.range[1]);
  }
  // Anything bigger goes through the document, which keeps comments and the rest of the layout.
  if (c.op === 'set') doc.setIn(parts, c.value);
  else if (doc.hasIn(parts)) doc.deleteIn(parts);
  else return text;
  return String(doc);
}

// ---------------------------------------------------------------- XML

/** An XML node that remembers where it sits. Ranges are [start, end) offsets in the text. */
export interface XmlNode {
  kind: 'element' | 'text' | 'comment' | 'cdata' | 'pi' | 'declaration' | 'doctype';
  name?: string;
  /** For elements: each attribute's value and where that value sits (inside the quotes). */
  attrs?: { name: string; value: string; start: number; end: number; whole: [number, number] }[];
  children?: XmlNode[];
  /** For text, comments, CDATA, PIs: the content and where it sits. */
  value?: string;
  start: number;
  end: number;
  /** For elements: where the content sits, between the tags (start = end for a self-closed one). */
  inner?: [number, number];
  selfClosed?: boolean;
}

const ENT: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#')
      return String.fromCodePoint(
        e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1)),
      );
    return ENT[e] ?? m;
  });
const esc = (s: string, attr = false) =>
  s.replace(attr ? /[<&"]/g : /[<&>]/g, (ch) => `&${{ '<': 'lt', '>': 'gt', '&': 'amp', '"': 'quot' }[ch]};`);
const local = (n: string) => n.slice(n.indexOf(':') + 1);

/** Read XML keeping every piece and where it sits: comments, CDATA, PIs, the declaration, the doctype. */
export function parseXmlWithRanges(xml: string): XmlNode {
  const root: XmlNode = {
    kind: 'element',
    name: '#document',
    attrs: [],
    children: [],
    start: 0,
    end: xml.length,
  };
  const stack: XmlNode[] = [root];
  let i = 0;
  const top = () => stack.at(-1)!;
  const upto = (s: string, from: number) => {
    const at = xml.indexOf(s, from);
    if (at < 0) throw new PbError('E_INPUT', `XML: "${s}" expected after ${from}`);
    return at;
  };
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    const textEnd = lt < 0 ? xml.length : lt;
    if (textEnd > i)
      top().children!.push({ kind: 'text', value: decode(xml.slice(i, textEnd)), start: i, end: textEnd });
    if (lt < 0) break;
    if (xml.startsWith('<!--', lt)) {
      const e = upto('-->', lt + 4);
      top().children!.push({ kind: 'comment', value: xml.slice(lt + 4, e), start: lt, end: e + 3 });
      i = e + 3;
    } else if (xml.startsWith('<![CDATA[', lt)) {
      const e = upto(']]>', lt + 9);
      top().children!.push({ kind: 'cdata', value: xml.slice(lt + 9, e), start: lt, end: e + 3 });
      i = e + 3;
    } else if (xml.startsWith('<?', lt)) {
      const e = upto('?>', lt + 2);
      const body = xml.slice(lt + 2, e);
      const kind = /^xml\s/i.test(body) ? 'declaration' : 'pi';
      top().children!.push({ kind, value: body, start: lt, end: e + 2 });
      i = e + 2;
    } else if (xml.startsWith('<!', lt)) {
      // A doctype, with any internal subset in square brackets.
      let e = lt + 2;
      let depth = 0;
      while (e < xml.length && !(xml[e] === '>' && depth === 0)) {
        if (xml[e] === '[') depth++;
        else if (xml[e] === ']') depth--;
        e++;
      }
      top().children!.push({ kind: 'doctype', value: xml.slice(lt + 2, e), start: lt, end: e + 1 });
      i = e + 1;
    } else if (xml.startsWith('</', lt)) {
      const e = upto('>', lt);
      const name = xml.slice(lt + 2, e).trim();
      const open = stack.pop();
      if (!open || open.name !== name) throw new PbError('E_INPUT', `XML: unexpected </${name}>`);
      open.inner = [open.inner![0], lt];
      open.end = e + 1;
      i = e + 1;
    } else {
      // A start tag: read attributes one by one so quotes may hold ">".
      const m = /^<([^\s/>]+)/.exec(xml.slice(lt));
      if (!m) throw new PbError('E_INPUT', `XML: a tag name expected at ${lt}`);
      const node: XmlNode = { kind: 'element', name: m[1], attrs: [], children: [], start: lt, end: lt };
      let j = lt + m[0].length;
      for (;;) {
        while (/\s/.test(xml[j] ?? '')) j++;
        if (xml[j] === '/' && xml[j + 1] === '>') {
          node.selfClosed = true;
          j += 2;
          break;
        }
        if (xml[j] === '>') {
          j++;
          break;
        }
        const a = /^([^\s=/>]+)\s*=\s*(["'])/.exec(xml.slice(j));
        if (!a) throw new PbError('E_INPUT', `XML: an attribute expected at ${j} in <${m[1]}>`);
        const vs = j + a[0].length;
        const ve = upto(a[2]!, vs);
        node.attrs!.push({
          name: a[1]!,
          value: decode(xml.slice(vs, ve)),
          start: vs,
          end: ve,
          whole: [j, ve + 1],
        });
        j = ve + 1;
      }
      top().children!.push(node);
      if (node.selfClosed) {
        node.end = j;
        node.inner = [j, j];
      } else {
        node.inner = [j, j];
        stack.push(node);
      }
      i = j;
    }
  }
  if (stack.length !== 1) throw new PbError('E_INPUT', `XML: <${top().name}> is not closed`);
  return root;
}

const SPECIAL: Record<string, string> = {
  comment: '_comment',
  cdata: '_cdata',
  pi: '_pi',
  declaration: '_declaration',
  doctype: '_doctype',
};

const add = (out: Record<string, unknown>, k: string, v: unknown) => {
  if (k in out) out[k] = Array.isArray(out[k]) ? [...(out[k] as unknown[]), v] : [out[k], v];
  else out[k] = v;
};

/** The XML as a tree: elements by local name, `@attr`, `#text`, and the special nodes. */
export function xmlValue(n: XmlNode): unknown {
  const out: Record<string, unknown> = {};
  for (const a of n.attrs ?? []) if (!a.name.startsWith('xmlns')) out[`@${local(a.name)}`] = a.value;
  const kids = n.children ?? [];
  const text = kids
    .filter((c) => c.kind === 'text')
    .map((c) => c.value)
    .join('')
    .trim();
  const rest = kids.filter((c) => c.kind !== 'text');
  if (!rest.length && !Object.keys(out).length && n.name !== '#document') return text;
  for (const c of rest) {
    if (c.kind === 'element') add(out, local(c.name!), xmlValue(c));
    else add(out, SPECIAL[c.kind]!, c.value);
  }
  if (text) out['#text'] = text;
  return out;
}

/** Find the node a path names: element names (local), indexes for repeats, `@attr`, `#text`, `_comment`. */
function xmlFind(
  root: XmlNode,
  parts: PathPart[],
): { el: XmlNode; attr?: string; special?: XmlNode; parent?: XmlNode; name?: string; missing?: true } {
  let el = root;
  for (let k = 0; k < parts.length; k++) {
    const p = String(parts[k]);
    const last = k === parts.length - 1;
    if (p.startsWith('@')) {
      if (!last) throw new PbError('E_INPUT', `XML: nothing is inside the attribute ${p}`);
      return { el, attr: p.slice(1) };
    }
    if (p === '#text') return { el };
    const next = parts[k + 1];
    const idx = typeof next === 'number' || /^\d+$/.test(String(next ?? '')) ? Number(next) : undefined;
    const kindOf = Object.entries(SPECIAL).find(([, v]) => v === p)?.[0];
    const matches = (el.children ?? []).filter((c) =>
      kindOf ? c.kind === kindOf : c.kind === 'element' && local(c.name!) === p,
    );
    const hit = matches[idx ?? 0];
    if (!hit) return { el, parent: el, name: p, missing: true };
    if (kindOf) return { el, special: hit };
    el = hit;
    if (idx !== undefined) k++;
  }
  return { el };
}

function patchXml(text: string, parts: PathPart[], c: TextChange): string {
  const root = parseXmlWithRanges(text);
  const f = xmlFind(root, parts);
  const v = c.value;
  if (f.attr !== undefined) {
    const a = f.el.attrs!.find((x) => local(x.name) === f.attr);
    if (c.op === 'delete') {
      if (!a) return text;
      let s = a.whole[0];
      while (s > 0 && /\s/.test(text[s - 1]!)) s--;
      return text.slice(0, s) + text.slice(a.whole[1]);
    }
    const val = esc(String(v ?? ''), true);
    if (a) return text.slice(0, a.start) + val + text.slice(a.end);
    // A new attribute goes at the end of the start tag.
    const at = text.lastIndexOf(f.el.selfClosed ? '/>' : '>', f.el.inner![0]);
    return `${text.slice(0, at).replace(/\s*$/, '')} ${f.attr}="${val}"${f.el.selfClosed ? ' ' : ''}${text.slice(at)}`;
  }
  if (f.special) {
    if (c.op === 'delete') return text.slice(0, f.special.start) + text.slice(f.special.end);
    const open = (
      { comment: '<!--', cdata: '<![CDATA[', pi: '<?', declaration: '<?', doctype: '<!' } as Record<
        string,
        string
      >
    )[f.special.kind]!;
    const close = (
      { comment: '-->', cdata: ']]>', pi: '?>', declaration: '?>', doctype: '>' } as Record<string, string>
    )[f.special.kind]!;
    return text.slice(0, f.special.start) + open + String(v ?? '') + close + text.slice(f.special.end);
  }
  if (f.missing) {
    if (c.op === 'delete') return text;
    // A new element goes after its parent's last child, on its own line like its siblings.
    const p = f.parent!;
    const kids = (p.children ?? []).filter((k) => k.kind === 'element');
    const xml = renderXml(f.name!, v);
    if (p.selfClosed) {
      const at = text.lastIndexOf('/>', p.end);
      return `${text.slice(0, at).replace(/\s*$/, '')}>${xml}</${p.name}>${text.slice(p.end)}`;
    }
    const lastKid = kids.at(-1);
    if (lastKid) {
      const ind = lineIndent(text, lastKid.start);
      const sameLine = !text.slice(p.inner![0], lastKid.start).includes('\n');
      return text.slice(0, lastKid.end) + (sameLine ? '' : `\n${ind}`) + xml + text.slice(lastKid.end);
    }
    return text.slice(0, p.inner![1]) + xml + text.slice(p.inner![1]);
  }
  const el = f.el;
  if (c.op === 'delete') {
    let s = el.start;
    const ls = text.lastIndexOf('\n', s - 1);
    if (/^[ \t]*$/.test(text.slice(ls + 1, s))) s = ls < 0 ? 0 : ls;
    return text.slice(0, s) + text.slice(el.end);
  }
  // Setting an element: text for a plain value, its content rebuilt for an object.
  const inner =
    v !== null && typeof v === 'object'
      ? Object.entries(v as Record<string, unknown>)
          .filter(([k]) => !k.startsWith('@'))
          .map(([k, x]) => (k === '#text' ? esc(String(x)) : renderXml(k, x)))
          .join('')
      : esc(String(v ?? ''));
  if (el.selfClosed) {
    const at = text.lastIndexOf('/>', el.end);
    return `${text.slice(0, at).replace(/\s*$/, '')}>${inner}</${el.name}>${text.slice(el.end)}`;
  }
  return text.slice(0, el.inner![0]) + inner + text.slice(el.inner![1]);
}

function renderXml(name: string, v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => renderXml(name, x)).join('');
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const attrs = Object.entries(o)
      .filter(([k]) => k.startsWith('@'))
      .map(([k, x]) => ` ${k.slice(1)}="${esc(String(x), true)}"`)
      .join('');
    const body = Object.entries(o)
      .filter(([k]) => !k.startsWith('@'))
      .map(([k, x]) => (k === '#text' ? esc(String(x)) : renderXml(k, x)))
      .join('');
    return `<${name}${attrs}>${body}</${name}>`;
  }
  return `<${name}>${esc(String(v ?? ''))}</${name}>`;
}
