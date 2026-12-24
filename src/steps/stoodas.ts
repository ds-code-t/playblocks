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
  mayBe,
  pointedTo,
  type Snapshot,
  type SNode,
} from '../snapshot/index.ts';
import { limits, trusted } from './held.ts';

/**
 * An element's identity; one that does not show counts too, since whether it showed is what is asked. `as` is one
 * whose line found it by words of its own; a place alone says nothing of how it stood before. Between two pages far
 * apart all that one says may have changed, a text at a time, so one the page kept is that one whatever it says. One
 * followed from page to page, for proof of what it became, is told by all (`all`) that told it from the others: two
 * of one name may have changed places in what else they say.
 */
function whoIs(snap: Snapshot, ref: string, { as, all }: { as?: Identity; all?: true } = {}): Identity {
  const words = as?.fingerprint.led?.some((l) => l.up === 0 && l.words?.length);
  const id = identityOf(snap, ref, { ...trusted(), live: ref, all, ...(words ? { led: as } : {}) });
  const { told: _told, amid: _amid, ...is } = id.fingerprint;
  const stands = is.stands.map(({ told: _box, ...box }) => box);
  return { ...id, fingerprint: { ...is, stands, visible: false } };
}

/** An element has one ref in every page put together. */
const itself = (ref: string): string => ref;
const pointed = (snap: Snapshot, id: Identity) => pointedTo(snap, id, { ...limits(), liveOf: itself });

/**
 * The elements of one page, looked for in the pages before it and after: the page now, or the last one that has an
 * element which is gone since.
 */
export class StoodAs {
  readonly #now: () => Snapshot;
  readonly #between: (snap: Snapshot) => Iterable<Snapshot>;
  readonly #after: (snap: Snapshot) => boolean;
  readonly #who = new Map<string, Identity | undefined>();

  /** `between`: the pages after an earlier one and before this one, in their order; `after`: whether one came after it. */
  constructor(
    now: () => Snapshot,
    between: (snap: Snapshot) => Iterable<Snapshot> = () => [],
    after: (snap: Snapshot) => boolean = () => false,
  ) {
    this.#now = now;
    this.#between = between;
    this.#after = after;
  }

  /**
   * The elements of another page this one was or could have been: one where that is told, as many as may
   * be it where it is not, and none where nothing of its kind stood where it stands. `as` is how the line that
   * found it knows it.
   */
  on(snap: Snapshot, ref: string, as?: Identity): { told?: SNode; perhaps: SNode[] } {
    if (!this.#who.has(ref)) {
      const now = this.#now();
      this.#who.set(ref, now.byRef.has(ref) ? whoIs(now, ref, { as }) : undefined);
    }
    const id = this.#who.get(ref);
    if (!id) return { told: snap.byRef.get(ref), perhaps: [] };
    const { is, may } = pointed(snap, id);
    if (is) return { told: is, perhaps: [] };
    // On a page after it, one that is none of them is gone, as on the page now.
    if (this.#after(snap)) return { perhaps: mayBe(snap, id, { ...limits(), liveOf: itself }) };
    return { perhaps: may.length ? may : couldBe(snap, id, limits()) };
  }

  /**
   * Whether one of an earlier page is another than this one now: on a page in between both stood, each told from
   * the page next to it. One of a later page is where it stood beside this one.
   */
  isAnother(snap: Snapshot, node: SNode, ref: string): boolean {
    let mine = this.#who.get(ref);
    if (!mine || node.ref === ref) return false;
    if (this.#after(snap)) return this.#now().byRef.has(node.ref);
    const pages = [...this.#between(snap)];
    // From now back: where this one stood on each.
    const stood = new Map<Snapshot, SNode>();
    for (const page of pages.toReversed()) {
      const at = pointed(page, mine).is;
      if (!at) continue;
      stood.set(page, at);
      mine = whoIs(page, at.ref, { as: mine, all: true });
    }
    // From then on: where that one went.
    let its = whoIs(snap, node.ref, { all: true });
    for (const page of pages) {
      const at = pointed(page, its).is;
      if (!at) continue;
      const here = stood.get(page);
      if (here && here !== at) return true;
      its = whoIs(page, at.ref, { all: true });
    }
    return false;
  }

  /** Whether one of an earlier page is this one now; undefined where nobody can tell. */
  became(snap: Snapshot, node: SNode, ref: string): boolean | undefined {
    if (this.isAnother(snap, node, ref)) return false;
    const { is, may } = pointed(this.#now(), whoIs(snap, node.ref, { all: true }));
    if (is && is.ref !== ref) return false;
    if (!is) return may.length && !may.some((n) => n.ref === ref) ? false : undefined;
    const id = this.#who.get(ref);
    return !(id && isCalledElse(snap, node, id)) || undefined;
  }
}
