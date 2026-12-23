// Which files a secret is looked for in. A file is a text where its bytes are one, whatever it is called: a
// record of the network (`.har`), a `.env` and a file with no ending are of no kind that Playwright names a
// text. In bytes that are none (a picture, a film, a packed file) no text is found, and none can be changed;
// nor in a file longer than one text may be, half a gigabyte.
import { constants, isUtf8 } from 'node:buffer';
import { closeSync, openSync, readFileSync, readSync, statSync } from 'node:fs';

/** The kinds that say of themselves that they are a text, in whatever letters it is written. */
const SAYS_TEXT = /^text\/|json|markdown|xml/;

/**
 * How bytes write a text, undefined where they are none. One in an alphabet of its own (an older program's,
 * each letter a byte) is known only by its `kind`; two bytes a letter, as Windows writes a log, begin with a mark.
 */
function writtenIn(bytes: Buffer, kind: string): BufferEncoding | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xfe && bytes.length % 2 === 0) return 'utf16le';
  if (bytes.includes(0)) return undefined;
  if (isUtf8(bytes)) return 'utf8';
  return SAYS_TEXT.test(kind) ? 'latin1' : undefined;
}

/** Bytes with their text as `change` gives it, written as it was; undefined where they are no text or it stays. */
export function changedText(bytes: Buffer, change: (text: string) => string, kind = ''): Buffer | undefined {
  const as = writtenIn(bytes, kind);
  if (!as) return undefined;
  const text = bytes.toString(as);
  const now = change(text);
  return now === text ? undefined : Buffer.from(now, as);
}

/** How many bytes tell a film or a picture, which holds a zero in its first few, from a text. */
const HEAD = 4096;

/** The same of a file. A long one that is no text is known by how it begins, and not read. */
export function changedFile(
  file: string,
  change: (text: string) => string,
  kind?: string,
): Buffer | undefined {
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
    if (head.includes(0) && !(head[0] === 0xff && head[1] === 0xfe)) return undefined;
  }
  return changedText(readFileSync(file), change, kind);
}
