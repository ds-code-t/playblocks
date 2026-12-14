// A stable name for an element (A9): role, name, the path of tags, and the test id when there is one.
// The per-snapshot ref stays as it is. The same element on the next snapshot hashes the same.
import { createHash } from 'node:crypto';
import type { SNode } from './model.ts';
import type { Snapshot } from './snapshot.ts';

/** 12 hex characters. The same parts always hash the same. */
export function fpValue(role: string, name: string, structure: string, testId = ''): string {
  return createHash('sha256').update(`${role}\n${name}\n${structure}\n${testId}`).digest('hex').slice(0, 12);
}

/** Tags from the document down to this node. Position and the ref are not part of it. */
export function structureOf(snap: Snapshot, n: SNode): string {
  return [...snap.ancestors(n), n].map((x) => x.tag || x.role).join('>');
}

/** The test id the page gave the element, when it gave one. */
export function testIdOf(n: SNode): string {
  return (
    n.el.getAttribute('data-testid') || n.el.getAttribute('data-test') || n.el.getAttribute('data-qa') || ''
  );
}

/** The fingerprint printed next to a ref (`fp:` plus 12 hex characters). */
export function nodeFp(snap: Snapshot, n: SNode): string {
  // A text node has no accessible name: its words are its name here (G-8: `text "Name"` and
  // `text "Color"` under the same tags hashed alike).
  return fpValue(n.role, n.name || n.text.trim().slice(0, 200), structureOf(snap, n), testIdOf(n));
}
