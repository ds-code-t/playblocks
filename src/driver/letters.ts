// The letters a person reads where a style changes them (`text-transform`): PAY NOW, where the markup
// says `pay now`. A reader from outside has what the browser drew of every text laid out; this gives
// the rest: a field's placeholder, a button's value, a text not laid out (an option, a closed part).
// In-page code cannot import, so the change log's observer and the reader in the page carry this same
// function's text; src/driver/letters.test.ts checks they match.

export const styledLetters = (text: string, transform: string): string => {
  if (/uppercase/.test(transform)) return text.toUpperCase();
  if (/lowercase/.test(transform)) return text.toLowerCase();
  if (!/capitalize/.test(transform)) return text;
  return text.replace(/(^|[^\p{L}\p{M}\p{N}'’])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());
};
