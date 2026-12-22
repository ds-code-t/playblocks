// A name only a screen reader hears: an `aria-label` or a title that says something else than what a
// person reads on the control (`Close` on one that shows `×`), or that stands on one with no words at
// all. In human mode no step finds the control by it, so what names it for an agent says so.
import { textMatches } from '../lexicon/index.ts';
import type { SNode } from './model.ts';
import { contentText, INTERACTIVE, norm } from './roles.ts';

/** The symbols of an icon font, which a capture notes among the words a control shows. */
const GLYPHS = /[\uE000-\uF8FF]/g;

/**
 * What a control's own name is where a person does not read it, and what is read on it instead (its
 * words, its label; empty where nothing is). Undefined where the name is read, and on a desktop, whose
 * capture notes no words shown.
 */
export function hoodName(n: SNode): { name: string; shows: string } | undefined {
  const noted = INTERACTIVE.has(n.role) ? n.el.getAttribute('data-pb-shown') : null;
  if (noted === null || !n.name || n.from?.name === 'override') return undefined;
  const given = ['aria-label', 'title'].some((a) => norm(n.el.getAttribute(a)) === n.name);
  if (!given || contentText(n.el) === n.name) return undefined;
  const words = noted.replace(GLYPHS, ' ').split(' | ').map(norm).filter(Boolean);
  if ([...words, words.join(' ')].some((w) => textMatches(w, n.name))) return undefined;
  return { name: n.name, shows: words[0] ?? '' };
}

/** Why a name finds nothing in human mode though an element has it, for a refusal. */
export const HOOD_NAME =
  'this may be because the name is only an aria-label or another hidden name; in human mode only what a person can see names a thing (step out of human mode for this phrase, or name it by what shows)';
