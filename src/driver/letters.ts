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

/**
 * The words a style sheet's `content` draws (`::before`, `::after`), from its value as a script reads it;
 * undefined where a script cannot tell them (a counter, a quotation mark). Its reader in the page carries
 * the same text, and the change log's keeper is handed it.
 */
export const contentWords = (el: Element, content: string): string | undefined => {
  let out = '';
  const re = /"((?:[^"\\]|\\.)*)"|(url|image-set)\([^)]*\)|attr\(\s*([\w-]+)[^)]*\)|(\/)|\s+/gy;
  while (re.lastIndex < content.length) {
    const m = re.exec(content);
    if (!m) return undefined;
    // After the slash comes what a screen reader says instead: it is not drawn.
    if (m[4]) break;
    if (m[1] !== undefined) out += m[1].replace(/\\(.)/g, '$1');
    else if (m[3]) out += el.getAttribute(m[3]) ?? '';
  }
  return out;
};
