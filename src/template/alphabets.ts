// The alphabets an older program, and an old page, write in: past ASCII each letter is a byte of its own, or,
// where a language has thousands of them, two. Nothing in a file or in an address says which of them it is, so
// who looks for a value there reads it in each (`textfile.ts` of the records, `written.ts`).

/** The one a browser takes where a page names none, that of Western Europe. */
export const WESTERN = 'windows-1252';
/** Those of one byte a letter: of Western Europe, Central Europe, Russia, Greece, Turkey and the Baltic. */
const OF_ONE = [
  ...[WESTERN, 'windows-1250', 'windows-1251', 'koi8-r', 'ibm866'],
  ...['windows-1253', 'windows-1254', 'windows-1257'],
];
/** All of them, those of two bytes a letter last: of Japan, China, Taiwan and Korea. */
export const ALPHABETS = [...OF_ONE, 'shift_jis', 'euc-jp', 'gbk', 'big5', 'euc-kr'];
/** One of them. Some bytes are one number: a byte by itself, or the first of two times 256 and the second. */
interface Alphabet {
  /** The letter each stands for, as its code point; 0 where it stands for none. */
  codes: Uint32Array;
  /** What is written for a letter, by its code point: the first of two. */
  bytesOf: ReadonlyMap<number, number>;
  /** The first bytes of the letters of two. */
  firsts: readonly number[];
  /** What stands for a letter that is there twice, either of the two: a program writes one of them. */
  twice: ReadonlySet<number>;
}

/** What stands for no letter there: a control sign, and a place that is left to whoever uses it. */
const NONE = /[\ufffd\p{Cc}\p{Co}]/u;

/** The bytes past ASCII. */
const PAST = Array.from({ length: 128 }, (_, i) => 128 + i);

function made(name: string): Alphabet {
  const codes = new Uint32Array(1 << 16);
  const bytesOf = new Map<number, number>();
  const twice = new Set<number>();
  const read = new TextDecoder(name);
  /** Note the letters some bytes are, each read on a line of its own, since what is none takes no other along. */
  const note = (firsts: number[], seconds: number[]) => {
    const all = Buffer.alloc(firsts.length * seconds.length * 3, '\n');
    let n = 0;
    for (const a of firsts)
      for (const b of seconds) {
        if (a) all[n++] = a;
        all[n++] = b;
        n++;
      }
    const letters = read.decode(all.subarray(0, n)).split('\n');
    for (const [i, letter] of letters.entries()) {
      const code = letter.codePointAt(0) ?? 0;
      if (code < 128 || letter.length > (code > 0xffff ? 2 : 1) || NONE.test(letter)) continue;
      const bytes = firsts[Math.floor(i / seconds.length)] * 256 + seconds[i % seconds.length];
      codes[bytes] = code;
      const had = bytesOf.get(code);
      if (had === undefined) bytesOf.set(code, bytes);
      else twice.add(had).add(bytes);
    }
  };
  note([0], PAST);
  // A byte that is a letter by itself is no half of one.
  const halves = PAST.filter((a) => !codes[a]);
  note(halves, [...Array.from({ length: 63 }, (_, i) => 64 + i), ...PAST]);
  const firsts = halves.filter((a) => codes.subarray(a * 256, (a + 1) * 256).some(Boolean));
  return { codes, bytesOf, firsts, twice };
}

const alphabets = new Map<string, Alphabet>();
/** One of them by its name, made once something is written in it. */
export function alphabet(name: string): Alphabet {
  let one = alphabets.get(name);
  if (!one) alphabets.set(name, (one = made(name)));
  return one;
}

/** Letters past ASCII up to here (`\u00fc`) are those of Europe: nobody writes them in an alphabet of pairs. */
const EUROPE = 0x250;
/** The bytes that one or another of these writes a letter as, each once; none for a letter of ASCII. */
export function bytesFor(letter: string): number[] {
  const code = letter.codePointAt(0) ?? 0;
  if (code < 128) return [];
  const all = (code < EUROPE ? OF_ONE : ALPHABETS).flatMap((name) => {
    const { bytesOf, twice, codes } = alphabet(name);
    const bytes = bytesOf.get(code);
    if (bytes === undefined) return [];
    return twice.has(bytes) ? [...twice].filter((b) => codes[b] === code) : [bytes];
  });
  return [...new Set(all)];
}
