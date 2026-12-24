// The words a page's style draws before and after what stands in an element (`::before`, `::after`: a
// count from an attribute, a unit, a star): a person reads them as any others, and the markup holds them
// in marks of their own (`data-pb-before`, `data-pb-after`).
import { ligature } from './besides.ts';
import { ATTR } from './model.ts';

/** Every element whose style draws words before or after what stands in it, or an icon. */
const STYLED = `[${ATTR.before}],[${ATTR.after}]`;

/** An icon font's signs: letters no page is written in. */
const SIGNS = /[\uE000-\uF8FF\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}]/gu;

/** What the style of an element draws before and after what stands in it, but for an icon. */
export function styleWords(el: Element): { before: string; after: string } {
  const words = (mark: string) => (el.getAttribute(mark) ?? '').replace(SIGNS, '');
  const [before, after] = [words(ATTR.before), words(ATTR.after)];
  return (before.trim() || after.trim()) && !ligature(el) ? { before, after } : { before: '', after: '' };
}

/** The elements of a page whose style draws words. */
export const drawnInto = (page: Document): Element[] =>
  [...page.querySelectorAll(STYLED)].filter((e) => {
    const { before, after } = styleWords(e);
    return !!(before + after).trim();
  });

/** Whether what a style draws says something: a letter or a number, not a sign alone (a dot, an arrow). */
export const saysWords = (drawn: string): boolean => /[\p{L}\p{N}]/u.test(drawn);

/**
 * Whether nobody sees the texts right on an element, whether or not it shows: they are in no colour, or out of its
 * box, or what a text area began with, which shows as its value alone, while nothing else is typed there.
 */
export const wordsUnseen = (el: Element): boolean =>
  el.hasAttribute(ATTR.inkless) || el.hasAttribute(ATTR.moved) || el.localName === 'textarea';

/** The texts right on an element that a person reads. */
export const textsOn = (el: Element): string[] =>
  wordsUnseen(el) ? [] : [...el.childNodes].filter((c) => c.nodeType === 3).map((c) => (c as Text).data);

/** The words right on an element: its own, and what its style draws beside them that says something. */
export function wordsOn(el: Element): string {
  const { before, after } = styleWords(el);
  return [saysWords(before) ? before : '', ...textsOn(el), saysWords(after) ? after : '']
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words that styles draw in an element, in their order, where it holds no others. */
export function onlyStyleWords(el: Element): string {
  const words = [el, ...el.querySelectorAll(STYLED)].map((e) => {
    const { before, after } = styleWords(e);
    return { e, before, after };
  });
  // What a style draws after an element comes after all it holds.
  const said: string[] = [];
  const open: { e: Element; after: string }[] = [];
  const shut = (next?: Element) => {
    while (open.length && !(next && open.at(-1)!.e.contains(next))) said.push(open.pop()!.after);
  };
  for (const { e, before, after } of words) {
    shut(e);
    said.push(before);
    open.push({ e, after });
  }
  shut();
  const text = said.join(' ').replace(/\s+/g, ' ').trim();
  return saysWords(text) ? text : '';
}
