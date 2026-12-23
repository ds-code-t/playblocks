// How a slot is written: single quotes, the kinds that may fill it in front of a colon, and one
// reference (`'Button/Link: {{x}}'`). Text alone, so that a page reads and writes a slot as the grammar
// does (served at lib/backbone/slottext.js); what each kind is, the grammar says (`slots.ts`).

/** What a kind is: a name of words, with the mark of a tag or a kind of word in front. */
const KIND = /^(?:[@~]?[A-Za-z][\w-]*|[A-Za-z][\w-]*(?: [\w-]+)*)$/;

/** The text inside single quotes; undefined for any other text. */
export const quoteless = (s: string): string | undefined => /^('+)([\s\S]*)\1$/.exec(s)?.[2];

/** Whether a value as written is read as a custom step, and as no text: one in single quotes that is wholly in parentheses. */
export const readsAsStep = (written: string): boolean => /^'\([\s\S]*\)'$/.test(written.trim());

/** The names in front of a slot's colon, or of a kind written on its own (`Button/@draggable/number`). */
export const namesIn = (text: string): string[] | undefined => {
  const names = text.split('/').map((x) => x.trim());
  return names.every((n) => KIND.test(n)) ? names : undefined;
};

/**
 * A text in single quotes, cut as a slot is: its kinds, and what stands where its reference does. It is a
 * slot when that is one reference, which whoever reads references says.
 */
export function slotText(written: string): { kinds: string[]; rest: string } | undefined {
  const inner = quoteless(written)?.trim();
  if (inner === undefined) return undefined;
  const [, front, rest] = /^([^:]+):\s*([\s\S]*)$/.exec(inner) ?? [];
  const kinds = front && namesIn(front.trim());
  return kinds ? { kinds, rest } : { kinds: [], rest: inner };
}

/** A slot written: a reference, and the kinds of what may fill it (none for any). */
export const writeSlot = (ref: string, kinds: readonly string[]): string =>
  `'${kinds.length ? `${kinds.join('/')}: ` : ''}{{${ref}}}'`;
