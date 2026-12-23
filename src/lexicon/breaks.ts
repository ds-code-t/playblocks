// The sign that says where a word may break at a line's end (a soft hyphen): it is no letter, and nobody reads it.
// A comparison leaves it out, and so does what looks for something in a text or reads one as a kind of value.

/** Each of them in a text. */
export const BREAK = /\u00ad/g;

/** A piece of a text: where it stands, and its words. */
export interface Span {
  at: number;
  end: number;
  text: string;
}

/**
 * What is looked for in a text as a person reads it: the pieces found, each with where it stands in the text as it is
 * written, the signs inside it with it.
 */
export function lookUnbroken(text: string, look: (text: string) => Span[]): Span[] {
  const read = text.replace(BREAK, '');
  if (read === text) return look(text);
  const where = [...text.matchAll(/[^\u00ad]/g)].map((m) => m.index);
  return look(read).map((s) => ({ ...s, at: where[s.at]!, end: where[s.end - 1]! + 1 }));
}
