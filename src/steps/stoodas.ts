// Which element of the page as it stood earlier one of the page now was. While the page keeps an element, it
// is that one; a list drawn anew holds others in their place, so the one identity check says which of them it
// was, and where it points to none or to several, which of them it could have been. Both pages are put
// together from what the page kept (`src/watch/past.ts`), so an element has one ref in all of them.
import {
  couldBe,
  type Identity,
  identityOf,
  pointedTo,
  type Snapshot,
  type SNode,
} from '../snapshot/index.ts';
import { limits, trusted } from './held.ts';

/** An element's identity; one that does not show counts too, since whether it showed is what is asked. */
function whoIs(snap: Snapshot, ref: string): Identity {
  const id = identityOf(snap, ref, { ...trusted(), live: ref });
  return { ...id, fingerprint: { ...id.fingerprint, visible: false } };
}

const pointed = (snap: Snapshot, id: Identity): SNode[] =>
  pointedTo(snap, id, { ...limits(), liveOf: (ref) => ref });

/** The elements of the page now, looked for in the pages before it. */
export class StoodAs {
  readonly #now: () => Snapshot;
  readonly #who = new Map<string, Identity | undefined>();

  constructor(now: () => Snapshot) {
    this.#now = now;
  }

  /**
   * The elements of an earlier page this one was or could have been: one where that is told, as many as may
   * be it where it is not, and none where nothing of its kind stood where it stands.
   */
  on(snap: Snapshot, ref: string): { told?: SNode; perhaps: SNode[] } {
    if (!this.#who.has(ref)) {
      const now = this.#now();
      this.#who.set(ref, now.byRef.has(ref) ? whoIs(now, ref) : undefined);
    }
    const id = this.#who.get(ref);
    if (!id) return { told: snap.byRef.get(ref), perhaps: [] };
    const all = pointed(snap, id);
    if (all.length === 1) return { told: all[0]!, perhaps: [] };
    return { perhaps: all.length ? all : couldBe(snap, id, limits()) };
  }

  /** Whether one of an earlier page is this one now; undefined where nobody can tell. */
  became(snap: Snapshot, node: SNode, ref: string): boolean | undefined {
    const now = pointed(this.#now(), whoIs(snap, node.ref));
    if (!now.some((n) => n.ref === ref)) return now.length ? false : undefined;
    return now.length === 1 || undefined;
  }
}
