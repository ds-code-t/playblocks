// How a typed reference is read. Everything inside {{ }} is
// JSONata, run by one engine; this only decides who writes the backticks:
//
//   - a reference that is wholly a literal (a number, quoted text, true, false, null) is that value;
//   - one that starts with (or $ (or [ or {, a list or an object) is raw JSONata, as written;
//   - anything else is a path: each bare part between dots is a name, backticked when it needs it,
//     so {{2fa.code}}, {{order-items.first}} and {{my key.name}} work. Square-bracket filters and
//     parenthesised groups inside a path are raw JSONata, where backticks are written by hand.
//
// So a-b outside parentheses is a name and (a - b) is subtraction. The Workbench's path pill and
// expression pill write these forms; nobody has to type them.
import { standsFor } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { closing } from './reference.ts';

/** Record fields a path may name ($RETURN, $status, ...): names, not JSONata variables. */
const RECORD_FIELDS = new Set([
  '$RETURN',
  '$status',
  '$runs',
  '$error',
  '$parent',
  '$children',
  '$key',
  // The current item of a repeat over a list, and its place from 1.
  '$current',
  '$loop',
  // A named step passed: true or false.
  '$passed',
  // Block timings: ms since the epoch, and durations in ms.
  '$startedAt',
  '$endedAt',
  '$took',
  '$since',
]);

const LITERAL = /^(?:-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|true|false|null)$/;

/** True when the reference is raw JSONata rather than a path. */
export function isExpression(src: string): boolean {
  const s = src.trim();
  if (!s) return false;
  if (LITERAL.test(s)) return true;
  // A path that starts with a record field ({{$current.name}}, {{$loop}}) names that field.
  const f = /^\$[A-Za-z_]\w*/.exec(s)?.[0];
  if (f && RECORD_FIELDS.has(f) && /^(?:$|[.[])/.test(s.slice(f.length))) return false;
  // A path never starts with these; text that starts with a quote and goes on is an expression too.
  return /^[($[{"'`]/.test(s) && !/^`[^`]*`(?:$|[.[(])/.test(s);
}

/** A name as JSONata reads it: bare when it can be, else in backticks. */
function nameForQuery(name: string): string {
  if (/^[A-Za-z_][\w]*$/.test(name) && !/^(?:and|or|in|true|false|null|function|i|m)$/.test(name))
    return name;
  if (name.includes('`'))
    throw new PbError(
      'E_TEMPLATE',
      `the name ${JSON.stringify(name)} holds a backtick, which a path cannot name`,
    );
  return `\`${name}\``;
}

/** What to write in place of a `|` after a name: a function goes around the name. */
const around = (name: string, source = ''): string =>
  `a function goes around the name, as in {{${source}$uppercase(${pathToQuery(name) || 'name'})}}`;

/**
 * The name a source is asked for: what stands after its colon, whole (`env:HOME`, `file:apps/crm.yaml#prod.url`).
 * A backslash makes the next character plain, but in a file's path, where it is a folder separator. A
 * `|` stands in no such name: nothing follows it, and a function goes around it.
 */
export function sourceName(source: string, rest: string): string {
  // The page is asked with a query and a step is a sentence: each is read by its own reader.
  if (source === 'page' || source === 'step') return rest;
  const refuse = (why: string): never => {
    throw new PbError('E_TEMPLATE', `in {{${source}:${rest}}}: "|" in ${why}`);
  };
  if (source === 'file') {
    if (rest.includes('|'))
      refuse(
        `the path "${rest}": nothing follows a file's path; save what the file holds, and a function goes around the saved name`,
      );
    return rest;
  }
  const name = rest.replace(/\\(.)|\|/gs, (_, plain: string | undefined, at: number) =>
    plain === undefined
      ? refuse(
          `the name "${rest}": ${around(rest.slice(0, at), `${source}:`)}; a name with that character is written \\|`,
        )
      : plain,
  );
  if (!name) throw new PbError('E_TEMPLATE', `in {{${source}:}}: a name is missing after "${source}:"`);
  return name;
}

/**
 * Turn a path into the JSONata that reads it: every bare name backticked when it needs it,
 * filters and groups kept as written. users.order-items[0].(a - b) -> users.`order-items`[0].(a - b)
 */
function pathToQuery(src: string): string {
  const s = src.trim();
  let out = '';
  let i = 0;
  let segmentStart = true;
  const fail = (why: string): never => {
    throw new PbError('E_TEMPLATE', `in {{${src}}}: ${why}`, {
      possibleCause:
        'this may be because it is read as a path (names joined by dots), and a path has no such character; an expression starts with ( or $',
    });
  };
  while (i < s.length) {
    const c = s[i];
    if (segmentStart) {
      segmentStart = false;
      if (c === '`') {
        const end = s.indexOf('`', i + 1);
        if (end < 0) fail('a backtick is not closed');
        out += s.slice(i, end + 1);
        i = end + 1;
      } else if (c === '(' || c === '[' || c === '{') {
        const end = closing(s, i);
        if (end < 0) fail(`"${c}" is not closed`);
        out += s.slice(i, end + 1);
        i = end + 1;
      } else if (c === '$') {
        // A record field ($status) is a name; anything else with $ ($sum(...), $x) is JSONata.
        const m = /^\$[A-Za-z_]\w*/.exec(s.slice(i))!;
        if (m && RECORD_FIELDS.has(m[0]) && !/^\s*\(/.test(s.slice(i + m[0].length))) {
          out += `\`${m[0]}\``;
          i += m[0].length;
        } else {
          const name = m?.[0] ?? '$';
          let j = i + name.length;
          if (s[j] === '(') {
            const end = closing(s, j);
            if (end < 0) fail('"(" is not closed');
            j = end + 1;
          }
          out += s.slice(i, j);
          i = j;
        }
      } else if (c === '*' || c === '%') {
        const wild = s.startsWith('**', i) ? '**' : c;
        out += wild;
        i += wild.length;
      } else {
        // A bare name: everything up to the next dot, bracket or parenthesis.
        let j = i;
        while (j < s.length && !'.[('.includes(s[j])) j++;
        const name = s.slice(i, j).trim();
        if (!name) fail('a name is missing');
        if (s[j] === '(')
          fail(`"${name}(" looks like a function: functions start with $, as in $${name}(...)`);
        // A name holding an operator is almost always an expression typed without its
        // parentheses: say so instead of looking up an odd name.
        // One written as a source's name takes it (`env:A\|B`) is a name with that character in it.
        if (name.includes('\\|'))
          fail(
            `"\\|" in the name "${name}": a backslash is for a source's name; a name in a path with that character goes in backticks, as in {{${s.slice(0, i)}\`${name.replaceAll('\\|', '|')}\`${s.slice(j)}}}`,
          );
        const op = /[|=<>&!?;,"'*+/~:^]/.exec(name);
        if (op)
          fail(
            `"${op[0]}" in the name "${name}": ${
              op[0] === '|'
                ? around(s.slice(0, i + op.index))
                : `an expression goes inside parentheses, (${name})`
            }; a name with that character goes in backticks`,
          );
        out += nameForQuery(name);
        i = j;
      }
      continue;
    }
    if (c === '[' || c === '(') {
      const end = closing(s, i);
      if (end < 0) fail(`"${c}" is not closed`);
      out += s.slice(i, end + 1);
      i = end + 1;
    } else if (c === '.') {
      out += '.';
      i++;
      segmentStart = true;
    } else if (/\s/.test(c)) {
      i++;
    } else fail(`unexpected "${c}" after a name (write operators inside parentheses: (a - b))`);
  }
  if (segmentStart && s.length) fail('the path ends with a dot');
  return out;
}

/** The JSONata a reference is read as, by the rule above. */
export function toQuery(src: string): string {
  return isExpression(src) ? src.trim() : pathToQuery(src);
}

/** The false words: exactly one of these, once cleaned, is false. */
const FALSE_WORDS = ['false', 'no', 'null', 'nil', 'undefined', 'none', 'off', 'nan'];

const PAIRS: Record<string, string> = { '"': '"', "'": "'", '`': '`', '(': ')', '[': ']', '{': '}' };

/** True when the bracket or quote at 0 is closed by the very last character (a true pair). */
function wholePair(t: string): boolean {
  const open = t[0];
  const close = PAIRS[open];
  if (!close || t.length < 2 || t.at(-1) !== close) return false;
  if (open === close) return !t.slice(1, -1).includes(open);
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === open) depth++;
    else if (t[i] === close && --depth === 0) return i === t.length - 1;
  }
  return false;
}

/**
 * Text as the truthiness rule reads it: trimmed, matching pairs of quotes,
 * backticks, parentheses, brackets and braces peeled off both ends, any number of them, only true
 * pairs (`(no` keeps its bracket), then lowercased.
 */
function truthText(v: string): string {
  let t = v.trim();
  while (wholePair(t)) t = t.slice(1, -1).trim();
  return t.toLowerCase();
}

/**
 * What counts as false in a condition. Missing, null, the real false, 0 and NaN, an empty list or
 * object are false. Text is cleaned (truthText), then it is false when empty or blank, exactly one
 * of the false words (false, no, null, nil, undefined, none, off, nan), or a number equal to zero
 * (`0.00`, `-0`). Anything else is true (`no no`, `Nono`, `No thanks`, `100`). An unresolved
 * template is missing, so false. "As written" (plain JavaScript) stays a choice: $asWritten.
 */
export function truthy(given: unknown): boolean {
  const v = standsFor(given);
  if (v === undefined || v === null || v === false) return false;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') {
    const t = truthText(v);
    if (t === '') return false;
    if (FALSE_WORDS.includes(t)) return false;
    // Zero, by whichever mark its digits are written (0.00, 0,00, -0).
    return !/^[+-]?[.,]?0[0.,]*$/.test(t);
  }
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return Boolean(v);
}

/** "Has a value": anything but missing, null or blank text (so 0 and false are values). */
export function hasValue(given: unknown): boolean {
  const v = standsFor(given);
  return !(v === undefined || v === null || (typeof v === 'string' && v.trim() === ''));
}

/** The opposite of hasValue: missing, null or blank text. */
export function hasNoValue(v: unknown): boolean {
  return !hasValue(v);
}
