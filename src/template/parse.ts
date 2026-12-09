// Template scanner. Produces text parts and reference parts; a reference keeps
// its raw inner text so nested references resolve first, at resolve time.
import { PbError } from '../registry/index.ts';
import { taggedSpans } from './tagged.ts';

export type Part =
  | { kind: 'text'; text: string }
  | { kind: 'ref'; raw: string; start?: number; end?: number };

/**
 * Split a template into text and {{...}} parts. `\{{` is a literal `{{`. Only a real template counts
 * (batch 9, D5 8, 9, 12; Dan, 2026-12-07 02:55): `{{` and `}}` with no whitespace just inside either
 * brace and no line break inside. Anything else (`{{ price }}`, a pairing spread over lines in a
 * document) is plain text. Spaces in the middle stay allowed (`{{price * 2}}`).
 */
export function scan(src: string): Part[] {
  const parts: Part[] = [];
  let text = '';
  let i = 0;
  // Tagged literals ([~raw: …~], batch 16, G164) are text: nothing inside is ever a template.
  const spans = src.includes('[~') ? taggedSpans(src) : [];
  let nextSpan = 0;
  while (i < src.length) {
    if (nextSpan < spans.length && spans[nextSpan].start === i) {
      text += src.slice(i, spans[nextSpan].end);
      i = spans[nextSpan++].end;
      continue;
    }
    while (nextSpan < spans.length && spans[nextSpan].start < i) nextSpan++;
    if (src.startsWith('\\{{', i)) {
      text += '{{';
      i += 3;
      continue;
    }
    if (src.startsWith('{{', i) && !/\s/.test(src[i + 2] ?? ' ')) {
      const end = findClose(src, i + 2);
      if (end < 0) {
        // No close at all, on one line or over several: plain text, never an error (batch 9's
        // B9-1, confirmed by batch 14, G157). Only a whole reference on one line is a template.
        text += src[i++];
        continue;
      }
      const inner = src.slice(i + 2, end);
      // Whitespace just inside the closing braces, or a line break inside: plain text.
      if (/\s$/.test(inner) || /[\r\n]/.test(inner)) {
        text += src[i++];
        continue;
      }
      if (text) parts.push({ kind: 'text', text });
      text = '';
      parts.push({ kind: 'ref', raw: src.slice(i + 2, end).trim(), start: i, end: end + 2 });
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
