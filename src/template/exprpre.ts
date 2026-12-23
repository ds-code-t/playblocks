// Expressions inside {{ }}.
//
// Before JSONata sees an expression, PlayBlocks prepares it in two passes, both on tokens of one
// parser that pairs every delimiter ({{ }}, quotes, backticks, parentheses, brackets, braces),
// never on plain text:
//
//   1. References inside it. A single-quoted `'{{x}}'` is a sealed operand: it becomes a call to
//      PlayBlocks' resolver, `$__pbref("x")`, resolved only when JSONata reaches it (short-circuits
//      hold), always one operand, and a filled value can never add operators. A bare `{{x}}` is
//      spliced in as text (the wildcard rule): it may supply an operator or any piece of syntax, but
//      the splice must be self-contained (its own delimiters paired), so it fills only its own spot.
//      A string with references among its words becomes a call too, `$__pbtext("Hi ", "name", "!")`,
//      filled only when JSONata reaches it, so a branch not taken is never looked up. A string that
//      names a step of a path (`order."{{part}}"`) has to be written out, so it is filled at once.
//   2. Familiar operators. ` && ` and ` || ` (spaces around) become `and` and `or`; `a ?? b` becomes
//      `$default(a, b)`, which evaluates its left side once. Quoted text is never touched.
//
// The trace keeps the expression before and after each pass.
import { PbError } from '../registry/index.ts';

interface PrepareHooks {
  /** The text a bare `{{raw}}` splices in. */
  bare(raw: string): string;
  /** The text a reference inside a quoted name of a path becomes (already escaped for that quote). */
  inString(raw: string, quote: string): string;
}

/** Index just after the `}}` closing a `{{` at `at` (nesting and quotes honoured), or -1. */
function refEnd(src: string, at: number): number {
  let depth = 0;
  let q = '';
  for (let i = at; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '\\' && q !== '`') i++;
      else if (c === q) q = '';
      continue;
    }
    if (src.startsWith('{{', i)) {
      depth++;
      i++;
    } else if (src.startsWith('}}', i)) {
      depth--;
      i++;
      if (!depth) return i + 1;
    } else if (depth > 1 && (c === '"' || c === "'" || c === '`')) q = c;
  }
  return -1;
}

/** The end of a quoted string starting at `at` (its closing quote's index), nested refs skipped. */
function quoteEnd(src: string, at: number): number {
  const q = src[at];
  for (let i = at + 1; i < src.length; i++) {
    const c = src[i];
    if (c === '\\' && q !== '`') {
      i++;
      continue;
    }
    if (src.startsWith('{{', i)) {
      const e = refEnd(src, i);
      if (e < 0) return -1;
      i = e - 1;
      continue;
    }
    if (c === q) return i;
  }
  return -1;
}

/** The first pass: sealed operands, bare splices and references inside strings. */
export function prepareReferences(src: string, hooks: PrepareHooks): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      const end = quoteEnd(src, i);
      if (end < 0) throw new PbError('E_TEMPLATE', `in {{${src}}}: a ${c} is not closed`);
      const body = src.slice(i + 1, end);
      // A single-quoted slot holding exactly one reference is a sealed operand.
      if (c === "'" && body.startsWith('{{') && refEnd(body, 0) === body.length) {
        out += `$__pbref(${JSON.stringify(body.slice(2, -2))})`;
      } else if (c === '`' || !body.includes('{{')) {
        out += src.slice(i, end + 1);
      } else {
        // Its words and its references in turn: words first, and last.
        const parts = [''];
        let j = 0;
        while (j < body.length) {
          const e = body.startsWith('{{', j) && !/\s/.test(body[j + 2] ?? ' ') ? refEnd(body, j) : -1;
          if (e > 0) {
            parts.push(body.slice(j + 2, e - 2), '');
            j = e;
          } else parts[parts.length - 1] += body[j++];
        }
        const isStep = /\.\s*$/.test(out) || /^\s*\./.test(src.slice(end + 1));
        if (isStep) out += c + parts.map((p, k) => (k % 2 ? hooks.inString(p, c) : p)).join('') + c;
        else if (parts.length === 1) out += c + body + c;
        else out += `$__pbtext(${parts.map((p, k) => (k % 2 ? JSON.stringify(p) : c + p + c)).join(', ')})`;
      }
      i = end + 1;
      continue;
    }
    if (src.startsWith('{{', i) && !/\s/.test(src[i + 2] ?? ' ')) {
      const e = refEnd(src, i);
      if (e > 0) {
        const raw = src.slice(i + 2, e - 2);
        const text = hooks.bare(raw);
        const bad = unpaired(text);
        if (bad)
          throw new PbError('E_TEMPLATE', `{{${raw}}} filled in ${JSON.stringify(text)}, which ${bad}`, {
            possibleCause:
              "this may be because a bare reference in an expression is spliced in as text and must be a whole piece on its own; a value goes in single quotes instead ('{{x}}')",
          });
        out += text;
        i = e;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

/** What is unpaired in a piece of expression text, or undefined when it is self-contained. */
function unpaired(text: string): string | undefined {
  const stack: string[] = [];
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') {
      const end = quoteEnd(text, i);
      if (end < 0) return `opens a ${c} it does not close`;
      i = end;
      continue;
    }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ')' || c === ']' || c === '}') {
      if (stack.pop() !== c) return `closes a "${c}" it did not open`;
    }
  }
  return stack.length ? `opens a bracket it does not close` : undefined;
}

type Tok = { k: 'str' | 'open' | 'close' | 'sep' | 'nullish' | 'text'; v: string };

/** Tokens for the second pass: quoted text, comments and regexes stay whole and are never rewritten. */
function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  let text = '';
  const flush = () => {
    if (text) out.push({ k: 'text', v: text });
    text = '';
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      for (; j < src.length; j++) {
        if (src[j] === '\\' && c !== '`') j++;
        else if (src[j] === c) break;
      }
      flush();
      out.push({ k: 'str', v: src.slice(i, j + 1) });
      i = j;
    } else if (src.startsWith('/*', i)) {
      const j = src.indexOf('*/', i + 2);
      const e = j < 0 ? src.length : j + 2;
      flush();
      out.push({ k: 'str', v: src.slice(i, e) });
      i = e - 1;
    } else if (c === '(' || c === '[' || c === '{') {
      flush();
      out.push({ k: 'open', v: c });
    } else if (c === ')' || c === ']' || c === '}') {
      flush();
      out.push({ k: 'close', v: c });
    } else if (src.startsWith('??', i)) {
      flush();
      out.push({ k: 'nullish', v: '??' });
      i++;
    } else if (src.startsWith(':=', i)) {
      flush();
      out.push({ k: 'sep', v: ':=' });
      i++;
    } else if (c === ',' || c === ';' || c === ':' || c === '?') {
      flush();
      out.push({ k: 'sep', v: c });
    } else text += c;
  }
  flush();
  return out;
}

/** The second pass: ` && `, ` || ` and `??` into JSONata's own forms. */
export function rewriteOperators(src: string): string {
  if (!/&&|\|\||\?\?/.test(src)) return src;
  const toks = tokens(src);
  for (const t of toks)
    if (t.k === 'text') t.v = t.v.replace(/(\s)&&(?=\s)/g, '$1and').replace(/(\s)\|\|(?=\s)/g, '$1or');
  let pos = 0;
  // A group: everything up to its closing bracket. Its segments are split by , ; : ? and in each
  // segment `a ?? b ?? c` folds to $default($default(a, b), c).
  const group = (): string => {
    let out = '';
    let seg: string[] = [];
    let piece = '';
    const endSeg = () => {
      seg.push(piece);
      piece = '';
      out += seg.length > 1 ? fold(seg) : seg[0];
      seg = [];
    };
    while (pos < toks.length) {
      const t = toks[pos++];
      if (t.k === 'open') piece += t.v + group();
      else if (t.k === 'close') {
        endSeg();
        return out + t.v;
      } else if (t.k === 'nullish') {
        seg.push(piece);
        piece = '';
      } else if (t.k === 'sep') {
        endSeg();
        out += t.v;
      } else piece += t.v;
    }
    endSeg();
    return out;
  };
  return group();
}

function fold(parts: string[]): string {
  const lead = /^\s*/.exec(parts[0])?.[0] ?? '';
  const trail = /\s*$/.exec(parts.at(-1) ?? '')?.[0] ?? '';
  let acc = parts[0].trim();
  for (const p of parts.slice(1)) {
    if (!p.trim() || !acc) throw new PbError('E_TEMPLATE', '"??" needs a value on each side');
    acc = `$default(${acc}, ${p.trim()})`;
  }
  return lead + acc + trail;
}
