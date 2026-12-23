// Which element of the page as it stood earlier one of the page now was. While the page keeps an element, it
// is that one; a list drawn anew holds others in their place, so the one identity check says which of them it
// was, and where it points to none or to several, which of them it could have been. Both pages are put
// together from what the page kept (`src/watch/past.ts`), so an element has one ref in all of them. What a line
// said to find it counts then too, and two that stood side by side on a page in between are two.
import {
  couldBe,
  type Identity,
  identityOf,
  isCalledElse,
  pointedTo,
  type Snapshot,
  type SNode,
} from '../snapshot/index.ts';
import { limits, trusted } from './held.ts';

/**
 * An element's identity; one that does not show counts too, since whether it showed is what is asked. `as` is one
 * whose line found it by words of its own; a place alone says nothing of how it stood before.
 */
function whoIs(snap: Snapshot, ref: string, as?: Identity): Identity {
  const words = as?.fingerprint.led?.some((l) => l.up === 0 && l.words?.length);
  const id = identityOf(snap, ref, { ...trusted(), live: ref, ...(words ? { led: as } : {}) });
  return { ...id, fingerprint: { ...id.fingerprint, visible: false } };
}

const pointed = (snap: Snapshot, id: Identity): SNode[] =>
  pointedTo(snap, id, { ...limits(), liveOf: (ref) => ref });

/** The elements of the page now, looked for in the pages before it. */
export class StoodAs {
  readonly #now: () => Snapshot;
  readonly #between: (snap: Snapshot) => Iterable<Snapshot>;
  readonly #who = new Map<string, Identity | undefined>();

  /** `between`: the pages after an earlier one and before the page now, in their order. */
  constructor(now: () => Snapshot, between: (snap: Snapshot) => Iterable<Snapshot> = () => []) {
    this.#now = now;
    this.#between = between;
  }

  /**
   * The elements of an earlier page this one was or could have been: one where that is told, as many as may
   * be it where it is not, and none where nothing of its kind stood where it stands. `as` is how the line that
   * found it knows it.
   */
  on(snap: Snapshot, ref: string, as?: Identity): { told?: SNode; perhaps: SNode[] } {
    if (!this.#who.has(ref)) {
      const now = this.#now();
      this.#who.set(ref, now.byRef.has(ref) ? whoIs(now, ref, as) : undefined);
    }
    const id = this.#who.get(ref);
    if (!id) return { told: snap.byRef.get(ref), perhaps: [] };
    const all = pointed(snap, id);
    if (all.length === 1) return { told: all[0]!, perhaps: [] };
    return { perhaps: all.length ? all : couldBe(snap, id, limits()) };
  }

  /**
   * Whether one of an earlier page is another than this one now: on a page in between both stood, each told from
   * the page next to it.
   */
  isAnother(snap: Snapshot, node: SNode, ref: string): boolean {
    let mine = this.#who.get(ref);
    if (!mine || node.ref === ref) return false;
    const pages = [...this.#between(snap)];
    // From now back: where this one stood on each.
    const stood = new Map<Snapshot, SNode>();
    for (const page of pages.toReversed()) {
      const [at, more] = pointed(page, mine);
      if (!at || more) continue;
      stood.set(page, at);
      mine = whoIs(page, at.ref, mine);
    }
    // From then on: where that one went.
    let its = whoIs(snap, node.ref);
    for (const page of pages) {
      const [at, more] = pointed(page, its);
      if (!at || more) continue;
      const here = stood.get(page);
      if (here && here !== at) return true;
      its = whoIs(page, at.ref);
    }
    return false;
  }

  /** Whether one of an earlier page is this one now; undefined where nobody can tell. */
  became(snap: Snapshot, node: SNode, ref: string): boolean | undefined {
    if (this.isAnother(snap, node, ref)) return false;
    const now = pointed(this.#now(), whoIs(snap, node.ref));
    if (!now.some((n) => n.ref === ref)) return now.length ? false : undefined;
    const id = this.#who.get(ref);
    return (now.length === 1 && !(id && isCalledElse(snap, node, id))) || undefined;
  }
}
