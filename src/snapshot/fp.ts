// A stable name for an element: role, name, the path of tags, and the test id when there is one.
// The per-snapshot ref stays as it is. The same element on the next snapshot hashes the same.
import { createHash } from 'node:crypto';
import type { SNode } from './model.ts';
import { contentText, Known } from './roles.ts';
import type { Snapshot } from './snapshot.ts';

/** Each snapshot's words, worked out once. */
const known = new WeakMap<Snapshot, Known>();

/** What a kept page writes for an element's words, a masked value left out (the steps module says). */
let kept: (words: string) => string = (words) => words;
export function useKeptWords(f: (words: string) => string): void {
  kept = f;
}

/** 12 hex characters. The same parts always hash the same. */
function fpValue(role: string, name: string, structure: string, testId = ''): string {
  return createHash('sha256').update(`${role}\n${name}\n${structure}\n${testId}`).digest('hex').slice(0, 12);
}

/** Tags from the document down to this node. Position and the ref are not part of it. */
function structureOf(snap: Snapshot, n: SNode): string {
  return [...snap.ancestors(n), n].map((x) => x.tag || x.role).join('>');
}

/** The test id the page gave the element, when it gave one. */
function testIdOf(n: SNode): string {
  return (
    n.el.getAttribute('data-testid') || n.el.getAttribute('data-test') || n.el.getAttribute('data-qa') || ''
  );
}

/** The fingerprint printed next to a ref (`fp:` plus 12 hex characters). */
export function nodeFp(snap: Snapshot, n: SNode): string {
  // A text node has no accessible name: its words are its name here (without them, `text "Name"`
  // and `text "Color"` under the same tags hash alike). The markup's words, so that a page just read,
  // which holds its text as drawn and every value too, and the file kept of it hash alike.
  let words = known.get(snap);
  if (!words) known.set(snap, (words = new Known(snap.doc)));
  const name = n.name || contentText(n.el, words).slice(0, 200);
  return fpValue(n.role, kept(name), structureOf(snap, n), testIdOf(n));
}
