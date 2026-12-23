// What the marks of a line tell, before anything of it is read: where a text in single quotes ends,
// and where a custom step stands (`'(apply discount to (the "Ada" Row) in (red))'`), with its fixed
// words and its slots. Quoted text and references are one piece each, whatever marks they hold.
import { opensReference, referenceEnd } from '../template/index.ts';

/**
 * Where a text in single quotes that opens at `i` ends (one past its last quote), or -1 when it is never
 * closed. A run of quotes is a fence, closed by a run as long; a reference inside is one piece, whatever
 * quotes it holds.
 */
export function quotedEnd(text: string, i: number): number {
  const open = (/^'+/.exec(text.slice(i)) as RegExpExecArray)[0].length;
  for (let j = i + open; j < text.length; ) {
    if (text[j] === "'") {
      const run = (/^'+/.exec(text.slice(j)) as RegExpExecArray)[0].length;
      j += run;
      if (run === open) return j;
    } else {
      const ref = opensReference(text, j) ? referenceEnd(text, j) : -1;
      j = ref < 0 ? j + 1 : ref;
    }
  }
  return -1;
}

/** Whether the quote mark at `i` is that of a word or a possessive (`Ada's`), which opens nothing. */
const ofAWord = (text: string, i: number): boolean => /[\w})]/.test(text[i - 1] ?? '');

/** Where the piece at `i` ends that is sealed by its marks: a reference, a text in double or in single quotes. */
function sealedEnd(text: string, i: number): number | undefined {
  if (opensReference(text, i)) {
    const end = referenceEnd(text, i);
    if (end > 0) return end;
  }
  if (text[i] === '"') {
    const said = /^"(?:\\.|[^"\\])*"/.exec(text.slice(i))?.[0];
    return said === undefined ? undefined : i + said.length;
  }
  if (text[i] === "'" && !ofAWord(text, i)) {
    const end = quotedEnd(text, i);
    if (end > 0) return end;
  }
  return undefined;
}

/** A piece of a custom step: its fixed words between two slots, or a slot with its parentheses. */
interface CustomPiece {
  slot: boolean;
  at: number;
  end: number;
}

/**
 * The custom step whose mark stands at `i`: where it ends (one past its closing mark), and its pieces in
 * order. One is there when a single quote mark and the parenthesis right after it are closed together, by
 * `)'`; in any other text in single quotes (`'(555) 123-4567'`) a parenthesis is a letter like any other. No
 * text in single quotes stands among its fixed words: two parentheses in quotes of their own
 * (`click the '(' Button, then click the ')' Button`) open and close none.
 */
export function customStepAt(text: string, i: number): { end: number; pieces: CustomPiece[] } | undefined {
  if (!text.startsWith("'(", i) || text[i - 1] === "'") return undefined;
  const pieces: CustomPiece[] = [];
  let depth = 1;
  let from = i + 2;
  const words = (to: number): void => {
    const said = text.slice(from, to);
    if (!said.trim()) return;
    const at = from + said.length - said.trimStart().length;
    pieces.push({ slot: false, at, end: at + said.trim().length });
  };
  for (let j = from; j < text.length; ) {
    const sealed = sealedEnd(text, j);
    if (sealed !== undefined) {
      if (depth === 1 && text[j] === "'") return undefined;
      j = sealed;
      continue;
    }
    if (text[j] === '(' && ++depth === 2) {
      words(j);
      from = j;
    } else if (text[j] === ')' && --depth === 1) {
      pieces.push({ slot: true, at: from, end: j + 1 });
      from = j + 1;
    } else if (!depth) {
      words(j);
      return /^\)'(?!')/.test(text.slice(j)) ? { end: j + 2, pieces } : undefined;
    }
    j++;
  }
  return undefined;
}

/** A text in quotes or a reference that stands among the fixed words of a custom step, where a definition has none. */
export function sealedAmong(text: string, { at, end }: CustomPiece): { at: number; end: number } | undefined {
  for (let i = at; i < end; i++) {
    const to = sealedEnd(text, i);
    if (to !== undefined) return { at: i, end: to };
  }
  return undefined;
}

/** A custom step as it is written: each of its fixed words' pieces and its slots, in order. */
export type CustomWritten = readonly { slot: boolean; text: string }[];

/** The pieces of a custom step, each as the line writes it. */
export const piecesWritten = (text: string, pieces: readonly CustomPiece[]): CustomWritten =>
  pieces.map((p) => ({ slot: p.slot, text: text.slice(p.at, p.end) }));

/** Every custom step a line writes, by its marks alone: its pieces' texts, in order. */
export function customStepsIn(text: string): CustomWritten[] {
  const out: CustomWritten[] = [];
  for (let i = 0; i < text.length; ) {
    const step = text[i] === "'" && !ofAWord(text, i) ? customStepAt(text, i) : undefined;
    if (step) out.push(piecesWritten(text, step.pieces));
    i = step?.end ?? sealedEnd(text, i) ?? i + 1;
  }
  return out;
}

/**
 * A line with the marks and the fixed words of its custom steps blanked, so that what fills their slots is
 * left where it stands, but for a slot (the piece `k`) that `plain` says holds words alone, a value as they are
 * written.
 */
export function slotsAlone(text: string, plain: (step: CustomWritten, k: number) => boolean): string {
  let out = text;
  const blank = (from: number, to: number): void => {
    out = out.slice(0, from) + ' '.repeat(to - from) + out.slice(to);
  };
  for (let i = 0; i < text.length; ) {
    const step = text[i] === "'" && !ofAWord(text, i) ? customStepAt(text, i) : undefined;
    if (step) {
      blank(i, i + 2);
      const written = piecesWritten(text, step.pieces);
      for (const [k, p] of step.pieces.entries()) {
        if (!p.slot || plain(written, k)) blank(p.at, p.end);
        else {
          blank(p.at, p.at + 1);
          blank(p.end - 1, p.end);
        }
      }
      blank(step.end - 2, step.end);
    }
    i = step?.end ?? sealedEnd(text, i) ?? i + 1;
  }
  return out;
}

/**
 * What stands in single quotes in a line, by its marks alone: in a line that may not read yet (a bare
 * reference in it still stands for words). It is sealed: no words are put in for a reference inside. A
 * custom step is no text in quotes: its slots are read as the rest of the line is.
 */
export function quotedIn(text: string): { at: number; end: number }[] {
  const out: { at: number; end: number }[] = [];
  for (let i = 0; i < text.length; ) {
    if (text[i] === "'" && !ofAWord(text, i) && customStepAt(text, i)) {
      i += 2;
      continue;
    }
    const end = sealedEnd(text, i);
    if (end !== undefined && text[i] === "'") out.push({ at: i, end });
    i = end ?? i + 1;
  }
  return out;
}
