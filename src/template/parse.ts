// Template scanner. Produces text parts and reference parts; a reference keeps
// its raw inner text so nested references resolve first, at resolve time.
import { PbError } from '../registry/index.ts';

export type Part = { kind: 'text'; text: string } | { kind: 'ref'; raw: string };

/** Split a template into text and {{...}} parts. `\{{` is a literal `{{`. */
export function scan(src: string): Part[] {
  const parts: Part[] = [];
  let text = '';
  let i = 0;
  while (i < src.length) {
    if (src.startsWith('\\{{', i)) {
      text += '{{';
      i += 3;
      continue;
    }
    if (src.startsWith('{{', i)) {
      const end = findClose(src, i + 2);
      if (end < 0)
        throw new PbError('E_TEMPLATE', `unclosed "{{" in "${src}"`, {
          possibleCause: 'close it with }} or write \\{{',
        });
      if (text) parts.push({ kind: 'text', text });
      text = '';
      parts.push({ kind: 'ref', raw: src.slice(i + 2, end).trim() });
      i = end + 2;
      continue;
    }
    text += src[i++];
  }
  if (text) parts.push({ kind: 'text', text });
  return parts;
}

/** Index of the `}}` closing a reference opened before `from`, honoring nesting and quotes. */
function findClose(src: string, from: number): number {
  let depth = 1;
  let quote = '';
  for (let i = from; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"') quote = c;
    else if (src.startsWith('{{', i)) {
      depth++;
      i++;
    } else if (src.startsWith('}}', i)) {
      depth--;
      if (depth === 0) return i;
      i++;
    }
  }
  return -1;
}

export function hasRefs(src: string): boolean {
  return scan(src).some((p) => p.kind === 'ref');
}

export interface Filter {
  name: string;
  args: unknown[];
}

/** Split "ref | f | g('x', 2)" on top-level pipes. */
export function splitPipes(raw: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote = '';
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (quote) {
      cur += c;
      if (c === '\\') cur += raw[++i] ?? '';
      else if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"') quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === '|' && depth === 0) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  out.push(cur.trim());
  return out;
}

export function parseFilter(src: string): Filter {
  const m = /^([a-zA-Z_][\w-]*)\s*(?:\((.*)\))?$/s.exec(src);
  if (!m) throw new PbError('E_TEMPLATE', `bad filter "${src}"`);
  return { name: m[1], args: m[2] === undefined ? [] : parseArgs(m[2]) };
}

function parseArgs(src: string): unknown[] {
  const args: unknown[] = [];
  const re = /\s*(?:'((?:\\.|[^'])*)'|"((?:\\.|[^"])*)"|(-?\d+(?:\.\d+)?)|(true|false|null))\s*(?:,|$)/gy;
  let last = 0;
  while (last < src.length) {
    const m = re.exec(src);
    if (!m) break;
    last = re.lastIndex;
    if (m[1] !== undefined) args.push(m[1].replace(/\\(.)/g, '$1'));
    else if (m[2] !== undefined) args.push(m[2].replace(/\\(.)/g, '$1'));
    else if (m[3] !== undefined) args.push(Number(m[3]));
    else args.push(JSON.parse(m[4]));
  }
  if (last < src.trim().length) throw new PbError('E_TEMPLATE', `bad filter arguments "(${src})"`);
  return args;
}
