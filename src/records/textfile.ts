// Which files a secret is looked for in. A file is a text where its bytes are one, whatever it is called: a
// record of the network (`.har`), a `.env` and a file with no ending are of no kind that Playwright names a
// text. One that is no whole text any more (cut inside a letter, a few zeros where a machine went down) or is
// written in an old alphabet is read in each way it may be, and written back byte for byte but for what is
// changed. In bytes that are none (a picture, a film, a packed file) no text is found, and none can be
// changed; nor in a file longer than one text may be, half a gigabyte.
import { constants, isUtf8 } from 'node:buffer';
import { closeSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { alphabet, ALPHABETS } from '../template/index.ts';

/** The kinds that say of themselves that they are a text, whatever stands in it. An `openxml` is a packed file. */
const SAYS_TEXT = /^text\/|json|markdown|[-/+]xml/;

/** What no text is written with: the signs before the space, but for a break, a tab, a bell and a colour's. */
const NO_SIGN = Uint8Array.from({ length: 256 }, (_, b) =>
  (b < 32 && (b < 7 || b > 13) && b !== 27) || b === 127 ? 1 : 0,
);

/**
 * Whether bytes hold next to none of those. A text that was cut or left half written has one in hundreds;
 * what is drawn, played, packed or run has one in fifteen and more.
 */
function reads(bytes: Buffer): boolean {
  let none = 0;
  for (let i = 0; i < bytes.length; i++) none += NO_SIGN[bytes[i]];
  return none <= 1 + bytes.length / 25;
}

/** How many bytes tell what is no text, which has a zero among its first few. */
const HEAD = 4096;

/** Whether what a file is called, or the mark a text of two bytes a letter begins with, says that it is a text. */
const saysText = (bytes: Buffer, kind: string): boolean =>
  SAYS_TEXT.test(kind) ||
  (bytes[0] === 0xff && bytes[1] === 0xfe) ||
  (bytes[0] === 0xfe && bytes[1] === 0xff);

/** Bytes as a text, and that text, once it is changed, as bytes: those that are no letter come back as they were; nothing where they are no such text. */
type Way = (bytes: Buffer) => { text: string; back: (text: string) => Buffer } | undefined;

const inUtf8: Way = (bytes) => ({ text: bytes.toString('utf8'), back: (text) => Buffer.from(text, 'utf8') });

/** Letters nobody writes in stand for the bytes an alphabet has none for. */
const NOBODYS = 0xf700;
/**
 * An older program's alphabet, which a text is read in and written back in. One of two bytes a letter has a letter
 * for most of what another one has: a text is written in it where next to none of its bytes are left over.
 */
const inAlphabet =
  (name: string): Way =>
  (bytes) => {
    const { codes, bytesOf, firsts, twice } = alphabet(name);
    const isFirst = Uint8Array.from({ length: 256 }, (_, b) => (firsts.includes(b) ? 1 : 0));
    const letters = new Uint16Array(bytes.length);
    /** Of a letter that is there twice, how this text writes it. */
    const own = new Map<number, number>();
    let to = 0;
    let past = 0;
    let none = 0;
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b < 128) {
        letters[to++] = b;
        continue;
      }
      past++;
      const pair = isFirst[b] ? b * 256 + bytes[i + 1] : 0;
      const it = codes[pair] ? pair : b;
      const code = codes[it];
      if (code && twice.has(it) && !own.has(code)) own.set(code, it);
      if (code && (own.get(code) ?? it) === it) {
        if (it > 255) i++;
        if (code > 0xffff) letters[to++] = 0xd800 + ((code - 0x10000) >> 10);
        letters[to++] = code > 0xffff ? 0xdc00 + (code & 0x3ff) : code;
        continue;
      }
      if (!code) none++;
      // The other of two would not come back as it was: its bytes stay, both of them.
      for (const loose of it > 255 ? [b, bytes[++i]] : [b])
        letters[to++] = loose < 128 ? loose : NOBODYS + loose - 128;
    }
    if (firsts.length && none > 1 + past / 25) return undefined;
    return {
      text: Buffer.from(letters.buffer, 0, to * 2).toString('utf16le'),
      back(text) {
        const out = Buffer.allocUnsafe(text.length * 2);
        let end = 0;
        for (const c of text) {
          const code = c.codePointAt(0)!;
          const as =
            code < 128
              ? code
              : code >= NOBODYS && code < NOBODYS + 128
                ? code - NOBODYS + 128
                : (own.get(code) ?? bytesOf.get(code));
          if (as !== undefined && as > 255) out[end++] = as >> 8;
          out[end++] = as === undefined ? 63 : as & 255;
        }
        return out.subarray(0, end);
      },
    };
  };

/** Two bytes a letter, the low one first or last; a last byte alone is half a letter. */
const inPairs =
  (lowLast: boolean): Way =>
  (bytes) => {
    const turned = (of: Buffer) => (lowLast ? of.swap16() : of);
    const end = bytes.length - (bytes.length % 2);
    return {
      text: turned(Buffer.from(bytes.subarray(0, end))).toString('utf16le'),
      back: (text) => Buffer.concat([turned(Buffer.from(text, 'utf16le')), bytes.subarray(end)]),
    };
  };

/**
 * The first byte of the letters that stand for a byte which is none (`\uf780` to `\uf7ff`: nobody writes in
 * them), and whether one of these begins at a place. One that a file does hold is read as three such bytes.
 */
const LOOSE = 0xef;
const looseAt = (bytes: Buffer, at: number): boolean =>
  bytes[at] === LOOSE && (bytes[at + 1] & 0xfe) === 0x9e;

/** How many bytes the letter takes that begins at a place, 0 where none does. */
function letterAt(bytes: Buffer, at: number): number {
  const first = bytes[at];
  if (first < 0x80) return 1;
  const many = first < 0xe0 ? 2 : first < 0xf0 ? 3 : 4;
  return !looseAt(bytes, at) && isUtf8(bytes.subarray(at, at + many)) ? many : 0;
}

/** UTF-8 with bytes in it that are no letter: each is read as a letter of nobody's. */
const inCutUtf8: Way = (bytes) => {
  const whole = Buffer.allocUnsafe(bytes.length * 3);
  let to = 0;
  for (let at = 0; at < bytes.length; ) {
    const many = letterAt(bytes, at);
    for (const end = at + many; at < end; ) whole[to++] = bytes[at++];
    if (many) continue;
    const byte = bytes[at++];
    whole[to++] = LOOSE;
    whole[to++] = byte < 0xc0 ? 0x9e : 0x9f;
    whole[to++] = byte & 0xbf;
  }
  return {
    text: whole.toString('utf8', 0, to),
    back: (text) => {
      const out = Buffer.from(text, 'utf8');
      let end = 0;
      for (let at = 0; at < out.length; at++) {
        const loose = looseAt(out, at);
        out[end++] = loose ? out[at + 2] | ((out[at + 1] & 1) << 6) : out[at];
        if (loose) at += 2;
      }
      return out.subarray(0, end);
    },
  };
};

/** What stands in no text of two bytes a letter: a sign no text is written with, half a letter, one there is none of. */
const NO_LETTER = /[\0-\x06\x0e-\x1a\x1c-\x1f\x7f-\x9f]|[\p{Cs}\p{Co}\p{Cn}]/gu;
/**
 * In which order bytes are a text of two bytes a letter that nothing says so of: read in the other, or where
 * they are none, one letter in six is no letter at all.
 */
function pairsIn(bytes: Buffer): Way[] {
  const head = bytes.subarray(0, HEAD);
  return [inPairs(false), inPairs(true)].filter((way) => {
    const { text } = way(head)!;
    return text.length > 1 && (text.match(NO_LETTER)?.length ?? 0) <= text.length / 25;
  });
}

/** The ways bytes may be read as a text, none where they are no text. */
function waysOf(bytes: Buffer, kind: string): Way[] {
  const zeros = bytes.includes(0);
  const whole = isUtf8(bytes);
  if (whole && !zeros) return [inUtf8];
  if (!saysText(bytes, kind)) {
    // A picture of one colour has hardly any of those, and a PDF says at which of its bytes each part stands.
    if (/^image\//.test(kind) || bytes.toString('latin1', 0, 5) === '%PDF-') return [];
    if (!reads(bytes.subarray(0, HEAD))) return pairsIn(bytes);
    if (!reads(bytes)) return [];
  }
  return [
    inCutUtf8,
    ...(whole ? [] : ALPHABETS.map(inAlphabet)),
    ...(zeros ? [inPairs(false), inPairs(true)] : []),
  ];
}

/** Bytes with their text as `change` gives it, written as it was; undefined where they are no text or it stays. */
export function changedText(bytes: Buffer, change: (text: string) => string, kind = ''): Buffer | undefined {
  let now = bytes;
  for (const way of waysOf(bytes, kind)) {
    const said = way(now);
    const as = said && change(said.text);
    if (said && as !== said.text) now = said.back(as!);
  }
  return now === bytes ? undefined : now;
}

/** The same of a file. A long one that is no text is known by how it begins, and not read. */
export function changedFile(file: string, change: (text: string) => string, kind = ''): Buffer | undefined {
  const { size } = statSync(file);
  if (size > constants.MAX_STRING_LENGTH) return undefined;
  if (size > HEAD) {
    const head = Buffer.alloc(HEAD);
    const fd = openSync(file, 'r');
    try {
      readSync(fd, head, 0, HEAD, 0);
    } finally {
      closeSync(fd);
    }
    if (head.includes(0) && !saysText(head, kind) && !reads(head) && !pairsIn(head).length) return undefined;
  }
  return changedText(readFileSync(file), change, kind);
}
