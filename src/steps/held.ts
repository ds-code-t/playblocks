// An element held, not described: what `it` is, the place a context or a loop's pass looks in, and one
// kept under a name. It is found by its identity in each frame a step reads, so a page that draws its
// list again between two looks still gives the same element. A query and a description take one as they
// take any thing (`Description.held`).
import { type Description, type Held, thingLabel } from '../element-types/index.ts';
import { recordEvent } from '../records/index.ts';
import { toldShort } from '../registry/index.ts';
import type { Node } from '../select/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  type Identity,
  IDENTITY_KEYS,
  identityOf,
  mayBe,
  outOfSight,
  type Query,
  replay,
  type SaidOf,
  type Snapshot,
  type SNode,
} from '../snapshot/index.ts';
import type { DriverHost, DriverState } from './finder.ts';
import { ledOf, ledTo } from './led.ts';
import { typeOf } from './naming.ts';
import { trustedKeys } from './profiles.ts';

/** The trusted list in force and the identity limits, as the one "same element" takes them. */
export const trusted = () => {
  const set = currentSettings().identity as Partial<{ rows: number; spots: number }> | undefined;
  return { trusted: trustedKeys(IDENTITY_KEYS), rows: set?.rows ?? 3000, spots: set?.spots ?? 60 };
};
/** The identity setting's limits. */
export const limits = () => {
  const { rows, spots } = trusted();
  return { rows, spots };
};
/** An element's identity in a frame: the live one it is, where the frame's driver tells it, and what a line said to find it. */
export const identityIn = (
  snap: Snapshot,
  n: SNode,
  liveOf: ((ref: string) => string | undefined) | undefined,
  led: SaidOf | Identity | undefined,
): Identity => identityOf(snap, n.ref, { ...trusted(), live: liveOf?.(n.ref), liveOf, led });

/** A lower entry of the trusted list pointing elsewhere is a note in the run log. */
export const noted = <T extends { note?: string }>(r: T): T => {
  if (r.note) recordEvent({ type: 'log', level: 'info', msg: `finding it again: ${r.note}` });
  return r;
};

/** The live element behind each ref of a frame, as the driver that read it tells them. */
const live = new WeakMap<Snapshot, (ref: string) => string | undefined>();

/** What a frame was read by: a host, or a page's driver and the frame it just read. */
type ReadBy = Pick<DriverHost, 'driver' | 'last' | 'session'>;

/** The host's frame, with what tells its elements live, for those held to be found in it again. */
export function frameOn(h: ReadBy, snap: Snapshot): Snapshot {
  const of = live.has(snap) || h.last !== snap ? undefined : h.driver.liveOf?.();
  if (of) live.set(snap, of);
  return snap;
}

/** The app or session a host stands for, the same from one step to the next. */
export const appOf = (h: ReadBy): object => h.session ?? h.driver;

/** How many times each app or session was given input. */
const inputs = new WeakMap<object, number>();
export const inputsTo = (h: ReadBy): number => inputs.get(appOf(h)) ?? 0;
/** Input was given: a frame read before it no longer says how the app stands. */
export const inputGiven = (h: ReadBy): void => void inputs.set(appOf(h), inputsTo(h) + 1);

/** An element as it stood in a frame. */
interface Stood {
  snap: Snapshot;
  node: SNode;
}

/** The words a place was found by, which find it again where the page drew it anew with nothing that tells it. */
export interface PlaceWords {
  said: string;
  /** The one element they name in a frame, if there is one. */
  find(snap: Snapshot): SNode | undefined;
  /** They are its name or its type and nothing more, so what answers to them later is that place still. */
  last: boolean;
  /** They are its type alone, so whichever of it is there is that place. */
  bare: boolean;
}

/**
 * One element held by its identity, in an app, a session or a page. Found in a frame, it is held as it
 * stands there. It shows nothing of itself to what walks a saved value (the log, the masks).
 */
export class HeldNode implements Held {
  readonly #app: object;
  /** Where it was last found; its identity is taken from there when another frame is asked. */
  #at: Stood | undefined;
  #id: Identity | undefined;
  /** What a line said to find it there. */
  #led: ReturnType<typeof ledOf>;
  /** What each frame gave, for one asked twice. */
  readonly #in = new WeakMap<Snapshot, SNode[]>();
  #keep = true;
  /** What it is called in a message: its words and its role. */
  #said = { text: '', role: '' };
  /** A place's words, for as long as they may stand for it. */
  #by: PlaceWords | undefined;
  /** A place something was found in, and one that is that very element since. */
  #used = false;
  #stays = false;

  constructor(h: ReadBy, snap: Snapshot, node: SNode, by?: PlaceWords) {
    this.#app = appOf(h);
    this.#by = by;
    frameOn(h, snap);
    this.#stands({ snap, node });
  }

  /** One that is gone: as it stood in the frame it was last found in, told by the identity it had there. */
  static gone(h: ReadBy, { snap, node }: Stood, id: Identity): HeldNode {
    const held = new HeldNode(h, snap, node);
    held.#id = id;
    return held;
  }

  #stands(at: Stood): void {
    this.#at = at;
    this.#led = ledOf(at.node);
    this.#id = undefined;
    this.#said = { text: wordsOn(at.node), role: at.node.role };
    this.#in.set(at.snap, [at.node]);
    if (!this.#keep) this.settle();
  }

  /** How the line that found it knows it. */
  get known(): Identity {
    return this.#who();
  }

  /** Its identity, taken once. */
  #who(): Identity {
    const { snap, node } = this.#at ?? {};
    this.#id ??= identityIn(snap!, node!, live.get(snap!), this.#led?.());
    return this.#id;
  }

  /** Kept for as long as its name is: it holds on to no frame. */
  settle(): this {
    this.#who();
    this.#at = undefined;
    this.#keep = false;
    return this;
  }

  /** One of several from here on: it holds on to no frame but the app's latest, which is kept anyway. */
  letGo(latest: Snapshot | undefined): void {
    if (this.#at && this.#at.snap !== latest) this.settle();
  }

  /** Something was found in this place. */
  use(): void {
    this.#used = true;
  }

  /**
   * From here on it is that very element, where something was found in it. Its words may name another by now
   * (`the 1st Row containing "Open"`, once a press closed it), so only its name still finds it.
   */
  stay(): void {
    if (!this.#used) return;
    this.#stays = true;
    if (!this.#by?.last) this.#by = undefined;
  }

  /** The words that say which it is: of a place nothing was found in yet. */
  get open(): PlaceWords | undefined {
    return this.#stays ? undefined : this.#by;
  }

  /** Whether a line says what stands in it by it: not of a place said by its type alone, which the next one is too. */
  get tells(): boolean {
    return !this.#by?.bare;
  }

  /** The words a message names it by where they still find it. */
  get asked(): string | undefined {
    return this.#by?.said;
  }

  /** The words it is known by. */
  get words(): string {
    return this.#said.text;
  }

  /** It as a message names it: its type and its words (its role, once its frame is let go). */
  called(): Pick<Description, 'category' | 'text'> {
    const type = this.#at ? typeOf(this.#at.snap, this.#at.node) : undefined;
    return calledBy(this.#said, type);
  }

  /** What tells its app from any other. */
  get app(): object {
    return this.#app;
  }

  /** Whether it is in this app. */
  isIn(h: DriverHost): boolean {
    return this.#app === appOf(h);
  }

  /** What tells it in a frame: its identity, or a place's words, where they may stand for it. */
  #tell(snap: Snapshot): SNode | undefined {
    try {
      const who = this.#who();
      const node = snap.node(noted(replay(snap, who, { ...limits(), liveOf: live.get(snap) })).ref);
      ledTo(node, () => who);
      return node;
    } catch {
      // Gone from this frame, or not told from others.
    }
    return this.#by?.find(snap);
  }

  in(frame: object): readonly SNode[] {
    const snap = frame as Snapshot;
    let got = this.#in.get(snap);
    if (!got) {
      const node = this.#tell(snap);
      this.#in.set(snap, (got = node ? [node] : []));
      if (node) this.#stands({ snap, node });
    }
    return got;
  }

  /** Whether it is in a frame still, out of sight there. */
  hides(snap: Snapshot): boolean {
    return !this.in(snap).length && !!outOfSight(snap, this.#who(), { ...limits(), liveOf: live.get(snap) });
  }

  /** Of how many in a frame it could be any, where nothing tells which; 0 where it is told, or gone. */
  mayBe(snap: Snapshot): number {
    return mayBe(snap, this.#who(), { ...limits(), liveOf: live.get(snap) }).length;
  }

  /**
   * Where it stands in a frame that is no look at the app now (a page as it stood): told, not found again.
   * Several are those it could have been.
   */
  standsIn(snap: Snapshot, nodes: readonly SNode[]): void {
    this.#in.set(snap, [...nodes]);
  }
  /**
   * The same of a place: what its words said then, where they still say which it is, and else the element, which
   * the page may have drawn anew since.
   */
  placedIn(snap: Snapshot, node: SNode | undefined, open: PlaceWords | undefined): void {
    const at = open ? open.find(snap) : (node ?? this.#tell(snap));
    this.standsIn(snap, at ? [at] : []);
  }

  /** The words that found it name another now, where it was drawn away before anything was done to it: it is that one. */
  isNow(snap: Snapshot, node: SNode): void {
    this.#stands({ snap, node });
  }

  /** The same element in the app's frame now; undefined when it is gone or cannot be told from others. */
  async now(h: DriverHost): Promise<Stood | undefined> {
    const snap = frameOn(h, await h.snap());
    const node = this.in(snap)[0];
    return node && { snap, node };
  }
}

/** An element as a message names it: its type, or its role where nothing tells one, and its words. */
const calledBy = (
  { role, text }: { role: string; text: string },
  type: string | undefined,
): Pick<Description, 'category' | 'text'> => {
  const category = type ?? (role && role[0]!.toUpperCase() + role.slice(1));
  return { ...(category ? { category } : {}), ...(text ? { text } : {}) };
};

/** The same of one in a frame, as words of a message. */
export const labelIn = ({ snap, node }: Stood): string =>
  thingLabel({
    exact: true,
    states: [],
    context: [],
    ...calledBy({ role: node.role, text: wordsOn(node) }, typeOf(snap, node)),
  });

/** Several elements held together: `them`, those a phrase was on. One named twice is one of them. */
class HeldGroup implements Held {
  readonly all: readonly HeldNode[];

  constructor(all: readonly HeldNode[]) {
    this.all = all;
  }
  called(): Pick<Description, 'category' | 'text'> {
    return this.all[0]?.called() ?? {};
  }
  in(frame: object): readonly SNode[] {
    return [...new Set(this.all.flatMap((x) => [...x.in(frame)]))];
  }
}

/** What an element is known by in a message: its name, or the first words on it when it has none. */
export function wordsOn(n: SNode): string {
  if (n.name) return n.name;
  return toldShort(n.text.replace(/\s+/g, ' ').trim(), 60);
}

/** An element held, as the thing others are placed by ({{order}} after `in`, `near`, `below`): of the type its name was given. */
export const heldThing = (held: HeldNode, type?: string): Description => ({
  ...(type ? { category: type } : {}),
  ...(held.words ? { text: held.words } : {}),
  exact: true,
  states: [],
  context: [],
  held,
});

/** Several elements held together, as the thing others are in: in any of them, or one of them. */
export const heldThings = (all: readonly HeldNode[], type?: string): Description => ({
  ...(type ? { category: type } : {}),
  exact: true,
  plural: true,
  states: [],
  context: [],
  held: new HeldGroup(all),
});

/** Elements held, as a query; what a message calls them is worked out when one is written. */
const heldNode = (held: HeldNode | HeldGroup, every: boolean): Node => {
  const thing: Description = { exact: true, states: [], context: [], every, held };
  return {
    op: 'operand',
    thing,
    get src() {
      const asked = held instanceof HeldNode ? held.asked : undefined;
      return asked ?? thingLabel({ ...thing, held: undefined, ...held.called() });
    },
  };
};

/** An element held, as a query: itself in whatever frame it is asked of. */
export const heldQuery = (held: HeldNode): Node => heldNode(held, false);

/** Several elements held already, as one query for them together. */
export const heldTogether = (all: readonly HeldNode[]): Node => heldNode(new HeldGroup(all), true);

const heldOf = (q: Query | undefined): Held | undefined =>
  typeof q === 'object' && q.op === 'operand' ? (q.thing as Description | undefined)?.held : undefined;

/** The element a query holds, when it is of one held and nothing more. */
export function heldBy(q: Query | undefined): HeldNode | undefined {
  const held = heldOf(q);
  return held instanceof HeldNode ? held : undefined;
}

/** Each element a query holds: one, a group's, or none where it holds words to look for. */
export function eachHeld(q: Query | undefined): readonly HeldNode[] {
  const held = heldOf(q);
  if (held instanceof HeldGroup) return held.all;
  return held instanceof HeldNode ? [held] : [];
}

/** The elements that say where a line looks: its places, those they were looked for in, and those they left out. */
export function placesOf(at: DriverState): HeldNode[] {
  const of = (q: Query | undefined): Held[] => {
    if (typeof q !== 'object') return [];
    if (q.op === 'or') return q.args.flatMap(of);
    const held = heldBy(q);
    return held ? [held] : [];
  };
  const told = [...(at.with ?? []), ...(at.apart ?? [])].map((c) => c.target.held);
  return [...of(at.scope), ...told, ...(at.from ? placesOf(at.from) : [])].filter(
    (x): x is HeldNode => x instanceof HeldNode,
  );
}

/** A phrase begins: the places the ones before it found something in are those elements now. */
export function placesStay(at: DriverState): void {
  for (const place of placesOf(at)) place.stay();
}
