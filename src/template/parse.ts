import { taggedSpans } from './tagged.ts';

type Part = { kind: 'text'; text: string } | { kind: 'ref'; raw: string; start?: number; end?: number };

/**
 * Split a template into text and {{...}} parts. `\{{` is a literal `{{`. Only a real template counts
 * (D5 8, 9, 12): `{{` and `}}` with no whitespace just inside either
 * brace and no line break inside. Anything else (`{{ price }}`, a pairing spread over lines in a
 * document) is plain text. Spaces in the middle stay allowed (`{{price * 2}}`).
 */
export function scan(src: string): Part[] {
  const parts: Part[] = [];
  let text = '';
  let i = 0;
  // Tagged literals ([~raw: …~]) are text: nothing inside is ever a template.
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
