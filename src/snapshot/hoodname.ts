// A name only a screen reader hears: an `aria-label` that says something else than what a person reads
// on the control (`Close` on one that shows `×`), or a label or words of its own that are out of sight.
// In human mode no step finds the control by it, so what names it for an agent says so.
import { textMatches } from '../element-types/index.ts';
import type { SNode } from './model.ts';
import { INTERACTIVE, norm } from './roles.ts';

/** The symbols of an icon font, which a capture notes among the words a control shows. */
const GLYPHS = /[\uE000-\uF8FF]/g;
/** What says the same however a text is broken into lines and parts. */
const squeezed = (s: string): string => s.replace(/\s+/g, '');

/**
 * What a control's own name is where a person does not read it, and what is read on it instead (its
 * words, its label; empty where nothing is). Undefined where the name is read, and on a desktop, whose
 * capture notes no words shown.
 */
export function hoodName(n: SNode): { name: string; shows: string } | undefined {
  const noted = INTERACTIVE.has(n.role) ? n.el.getAttribute('data-pb-shown') : null;
  if (noted === null || !n.name || n.from?.name === 'override') return undefined;
  // Named by a text beside it, which stands on the page; or not shown yet, and called by its own words.
  if (n.label?.near || n.reveal?.some((r) => /^(hover|expand|open|select)$/.test(r.action))) return undefined;
  const words = noted.replace(GLYPHS, ' ').split(' | ').map(norm).filter(Boolean);
  // A name the page gives stands for all that is read; any other is among it, or is out of sight.
  const read =
    norm(n.el.getAttribute('aria-label')) === n.name
      ? [...words, words.join(' ')].some((w) => textMatches(w, n.name))
      : squeezed(noted).includes(squeezed(n.name));
  return read ? undefined : { name: n.name, shows: words[0] ?? '' };
}

/** Why a name finds nothing in human mode though an element has it, for a refusal. */
export const HOOD_NAME =
  'this may be because the name is only an aria-label or another hidden name; in human mode only what a person can see names a thing (name it by what shows, a button that shows a picture alone as an Icon Button, or step out of human mode for this phrase)';
