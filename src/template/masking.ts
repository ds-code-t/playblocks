// A masked value in a text, however the text writes it. The mask works by value, and a file writes a
// value in its own way: a quote in JSON is `\"`, an `&` in markup is `&amp;`, a space in an address is
// `%20` or `+`. So a value is looked for letter by letter, each as it is and as those write it.
//
// How a value begins is found the same way (`maskBegun`): a page that repeats a secret as it is typed
// shows its first letters, and no mask of the whole finds those.

/** What stands in place of a masked value. */
export const MASK = '******';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** What markup and YAML write for a letter, as patterns, the longer first. */
const NAMED: Record<string, string[]> = {
  '&': ['&amp;', '&#38;'],
  '<': ['&lt;', '&#60;'],
  '>': ['&gt;', '&#62;'],
  '"': ['&quot;', '&#34;', '\\\\{3}"'],
  "'": ['&#39;', '&#x27;', '&apos;', "''", "\\\\'"],
  ' ': ['\\+'],
  '/': ['\\\\\\/'],
  '\\': ['\\\\{4}'],
};

/** A byte or a code unit in hex, whatever its case. */
const hex = (n: number, digits: number) =>
  n
    .toString(16)
    .padStart(digits, '0')
    .replace(/[a-f]/g, (c) => `[${c}${c.toUpperCase()}]`);

/** One letter as a pattern: as it is, and as JSON, markup, YAML and an address write it. */
function letter(c: string): string {
  if (/[\w-]/.test(c)) return c;
  const units = Array.from({ length: c.length }, (_, i) => `\\\\u${hex(c.charCodeAt(i), 4)}`).join('');
  const bytes = [...Buffer.from(c, 'utf8')].map((b) => `%${hex(b, 2)}`).join('');
  const json = JSON.stringify(c).slice(1, -1);
  const ways = [...(NAMED[c] ?? []), units, bytes, ...(json === c ? [] : [escapeRe(json)]), escapeRe(c)];
  return `(?:${ways.join('|')})`;
}

const lettersMade = new Map<string, string[]>();
/** A value's letters as patterns, made once. */
function lettersOf(value: string): string[] {
  let made = lettersMade.get(value);
  if (!made) {
    if (lettersMade.size > 200) lettersMade.clear();
    lettersMade.set(value, (made = Array.from(value, letter)));
  }
  return made;
}

const patterns = new Map<string, RegExp>();
/** A pattern made once; the memory stays small whatever a run masks. */
function pattern(source: string, flags: string): RegExp {
  const key = `${flags} ${source}`;
  let re = patterns.get(key);
  if (!re) {
    if (patterns.size > 1000) patterns.clear();
    patterns.set(key, (re = new RegExp(source, flags)));
  }
  re.lastIndex = 0;
  return re;
}

/** A masked value: whole, or how it begins. */
interface Masked {
  value: string;
  /** Masked whatever its case. */
  anyCase: boolean;
}

/** A text with a value masked in it (`as` stands in its place), in each way a file writes the value. */
export function maskWhole(text: string, { value, anyCase }: Masked, as = MASK): string {
  // Letters every file writes as they are: a plain search.
  if (!anyCase && /^[\w-]*$/.test(value)) return text.includes(value) ? text.split(value).join(as) : text;
  return text.replace(pattern(lettersOf(value).join(''), anyCase ? 'gi' : 'g'), as);
}

/** A text without a value nothing marked as a secret (what a password field holds): `[redacted]` in its place. */
export const withoutValue = (text: string, value: string): string =>
  maskWhole(text, { value, anyCase: false }, '[redacted]');

/** How a secret begins, masked too: from `least` letters of it on. */
interface Begun extends Masked {
  least: number;
}

/** A text with each beginning of a secret masked, as many of its letters as stand there. */
export function maskBegun(text: string, { value, anyCase, least }: Begun): string {
  const letters = lettersOf(value);
  if (letters.length <= least) return text;
  const i = anyCase ? 'i' : '';
  const head = pattern(letters.slice(0, least).join(''), `g${i}`);
  let out = '';
  let from = 0;
  for (let m = head.exec(text); m; m = head.exec(text)) {
    let end = head.lastIndex;
    for (const next of letters.slice(least)) {
      const re = pattern(next, `y${i}`);
      re.lastIndex = end;
      if (!re.test(text)) break;
      end = re.lastIndex;
    }
    out += text.slice(from, m.index) + MASK;
    from = head.lastIndex = end;
  }
  return from ? out + text.slice(from) : text;
}
