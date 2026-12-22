// The words a person reads on a page as it was kept: those of what is drawn (`drawn`, the rule a check
// asks), never its markup's: a closed dialog, a closed list's options and what only a screen reader
// says are in the page and nobody saw them. What a field holds, its placeholder and a button's label
// are read too. The run record keeps them with each page it keeps (`src/records/screen.ts`).
import { drawn } from '../element-types/index.ts';
import type { SNode } from './model.ts';
import { INTERACTIVE, norm, SPACED } from './roles.ts';
import type { Snapshot } from './snapshot.ts';

/** What a person reads on a page. */
export interface PageWords {
  /** In the window. */
  text: string;
  /** Out of the window, with only scrolling between; none when all of it is in the window. */
  beyond?: string;
}

/** Fields whose value is no words: ticked, dragged, or shown as dots. */
const NO_WORDS = /^(checkbox|radio|range|color|file|image|hidden|password)$/;

/** What a field or a button that is an input shows; undefined for what is no such control. */
function fieldWords(n: SNode): string | undefined {
  if (n.tag !== 'input' && n.tag !== 'textarea' && n.tag !== 'select') return undefined;
  const type = n.tag === 'input' ? (n.el.getAttribute('type') ?? 'text').toLowerCase() : '';
  if (NO_WORDS.test(type)) return '';
  if (/^(submit|button|reset)$/.test(type)) return n.name;
  return n.value || n.el.getAttribute('data-pb-words') || n.el.getAttribute('placeholder') || '';
}

/**
 * Whether two elements that follow each other with no text between read as two words: a control beside
 * anything does, and so do two that are drawn with a gap or on two lines.
 */
function readApart(a: SNode | undefined, b: SNode | undefined): boolean {
  if (!a || !b) return false;
  if (INTERACTIVE.has(a.role) || INTERACTIVE.has(b.role)) return true;
  if (!a.box || !b.box) return false;
  return b.box.x - (a.box.x + a.box.w) > 1 || b.box.y >= a.box.y + a.box.h / 2;
}

/** The words of a page (or an app's window) that a person sees, in the order they stand in it. */
export function pageWords(snap: Snapshot): PageWords {
  const said = { text: '', beyond: '' };
  const add = (n: SNode, words: string) => {
    said[n.level === 'visible' ? 'text' : 'beyond'] += words;
  };
  const apart = () => {
    said.text += ' ';
    said.beyond += ' ';
  };
  const walk = (el: Element) => {
    const n = snap.byEl.get(el);
    if (!n) return;
    const shows = drawn(n);
    const spaced = SPACED.test(n.tag);
    if (spaced) apart();
    const field = shows ? fieldWords(n) : undefined;
    if (field !== undefined) add(n, ` ${field} `);
    // An app's control says its name where it holds no text; a page's label for a screen reader is not seen.
    else if (shows && snap.file.kind === 'desktop' && !norm(el.textContent)) add(n, ` ${n.name} `);
    if (n.tag !== 'textarea')
      for (let c = el.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 1) {
          const before = c.previousSibling?.nodeType === 1 ? (c.previousSibling as Element) : undefined;
          if (before && readApart(snap.byEl.get(before), snap.byEl.get(c as Element))) apart();
          walk(c as Element);
        } else if (c.nodeType === 3 && shows && n.tag !== 'select') add(n, (c as Text).data);
      }
    if (spaced) apart();
  };
  walk(snap.root);
  const [text, beyond] = [norm(said.text), norm(said.beyond)];
  return { text, ...(beyond ? { beyond } : {}) };
}
