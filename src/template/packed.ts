// A text written in base64, where what stands round it says so: the name and the password of a request
// (`Basic …`), an address that holds what it leads to (`data:…;base64,…`), and what begins as JSON does there
// (`eyJ…`), a login's token above all, whose parts are each written so. No mask finds a value in one, so it is
// read back, and one that holds a secret goes as a whole. No other word is taken for base64.
import { isUtf8 } from 'node:buffer';

/** Letters of base64, and as an address and a text in quotes write them: a picture has millions, taken at one go. */
const LETTERS = '[\\w+/-]+(?:(?:\\\\/|%2[bBfF])[\\w+/-]*)*';
const PACKED = new RegExp(
  `([Bb]asic |BASIC |;base64,)(${LETTERS}(?:=|%3[dD]){0,2})|eyJ${LETTERS}(?:\\.${LETTERS})*`,
  'g',
);

/** Bytes as the text they are, in an old alphabet too; undefined where they are none (a picture). */
const textOf = (packed: string): string | undefined => {
  const bytes = Buffer.from(packed, 'base64');
  if (isUtf8(bytes)) return bytes.toString('utf8');
  return bytes.includes(0) ? undefined : bytes.toString('latin1');
};

/** What a text holds in base64: from, up to, and what it says; the parts of a token each in a line. */
export function* packedIn(text: string): Generator<{ from: number; to: number; said: string }> {
  for (const { 0: whole, 1: before = '', index } of text.matchAll(PACKED)) {
    const packed = whole
      .slice(before.length)
      .replace(/\\\/|%2f/gi, '/')
      .replace(/%2b/gi, '+');
    const said = packed.split('.').flatMap((part) => textOf(part) ?? []);
    if (said.length) yield { from: index + before.length, to: index + whole.length, said: said.join('\n') };
  }
}

/** A text with each part of it in base64 that `holds` says something of replaced. */
export function withoutPacked(text: string, holds: (said: string) => boolean, as: string): string {
  let out = '';
  let end = 0;
  for (const { from, to, said } of packedIn(text))
    if (holds(said)) {
      out += text.slice(end, from) + as;
      end = to;
    }
  return end ? out + text.slice(end) : text;
}
