// Who has the hands where input is given. A page has one mouse and one keyboard, and so has a computer's desktop,
// where lines may run at once: a mouse that another line takes away between its move and its press presses nothing
// that was meant, and letters go wherever the focus went. So whoever gives input there has the hands till it is
// done, and who comes meanwhile waits, in the order they came.
//
// An input of several parts (a press on a field and the text for it) has them from its first part to its last, and a
// line keeps them for a phrase that goes on where the one before left the mouse and the focus, and while it holds the
// mouse's button down. In what has them, its own parts take turns in the same way.
//
// What waits for a page to be ready waits with the hands free, since it may be another line that makes it so: one
// that has them and finds that it cannot begin gives them back (`none`).
import { AsyncLocalStorage } from 'node:async_hooks';

/** Where input is given: a page, or a computer's desktop by its name. */
type Place = object | string;

/** The places somebody has the hands on, and who waits for each. */
type Taken = Map<Place, (() => void)[]>;

/** What has the hands on a place, or may have: one input, an input of several parts, a line. */
interface Holder {
  readonly around?: Holder;
  /** Where it has them, or waits to have them: whose turn it took there. */
  readonly has: Map<Place, Promise<Taken>>;
  /** Of these, where an input was given since it has them. */
  readonly gave: Set<Place>;
  /** The turns of what is in it. */
  readonly inside: Taken;
  /** It has the hands from its first input on, not for that input alone. */
  keeps: boolean;
  /** For a line: where it holds the mouse's button down, which keeps them there too. */
  readonly down?: Set<Place>;
}

/** What an input is told of the hands it has. */
export interface Hands {
  /** Others had them first: the page may be another by then. */
  readonly waited: boolean;
  /** Whether others wait for them now, and would have them were they given back. */
  wanted(): boolean;
  /** Nothing was given after all: they are free for whoever waits, though it is a part of what would have kept them. */
  none(): void;
}

const everywhere: Taken = new Map();
const here = new AsyncLocalStorage<Holder>();

const holder = (keeps: boolean, down?: Set<Place>): Holder => ({
  around: here.getStore(),
  has: new Map(),
  gave: new Set(),
  inside: new Map(),
  keeps,
  down,
});

/** The innermost, from here outwards, that has the hands on a place or is to have them. */
function keeperOf(h: Holder | undefined, on: Place): Holder | undefined {
  for (let at = h; at; at = at.around) if (at.keeps || at.has.has(on) || at.down?.has(on)) return at;
  return undefined;
}

/** Take the hands on a place, once who has them, and who came before, is done. Whether that took a wait. */
async function take(h: Holder, on: Place): Promise<boolean> {
  const has = h.has.get(on);
  if (has) {
    await has;
    return false;
  }
  let waited = false;
  const taking = (async () => {
    const keeper = keeperOf(h.around, on);
    if (keeper) waited = await take(keeper, on);
    const turns = keeper?.inside ?? everywhere;
    const queue = turns.get(on);
    if (queue) {
      waited = true;
      await new Promise<void>((go) => queue.push(go));
    } else turns.set(on, []);
    return turns;
  })();
  h.has.set(on, taking);
  await taking;
  return waited;
}

/** Let go of a place: whoever waits longest is next. */
function letGo(h: Holder, on: Place): void {
  const taking = h.has.get(on);
  h.has.delete(on);
  h.gave.delete(on);
  void taking?.then((turns) => {
    const next = turns.get(on)!.shift();
    if (next) next();
    else turns.delete(on);
  });
}

/** It is over: it keeps nothing any more, whatever it left running. */
function end(h: Holder): void {
  h.keeps = false;
  h.down?.clear();
  for (const on of [...h.has.keys()]) letGo(h, on);
}

/** The line that all else here is in. */
function lineAround(h: Holder): Holder | undefined {
  let line: Holder | undefined;
  for (let at = h.around; at; at = at.around) if (at.down) line = at;
  return line;
}

/** The outermost of what is in a line, from here outwards, that has the hands on a place. */
function outermostIn(line: Holder, from: Holder, on: Place): Holder {
  let one = from;
  for (let at: Holder | undefined = from; at && at !== line; at = at.around) if (at.has.has(on)) one = at;
  return one;
}

/** The mouse's button goes down: the line has the hands from here on, and what had them has its turn in the line. */
function holdDown(line: Holder, from: Holder, on: Place): void {
  line.down!.add(on);
  if (line.has.has(on)) return;
  const had = outermostIn(line, from, on);
  line.has.set(on, had.has.get(on)!);
  line.inside.set(on, []);
  had.has.set(on, Promise.resolve(line.inside));
}

/** It is up again: what let go of it has the hands till it is over, and the line no more, unless it keeps them. */
function letUp(line: Holder, from: Holder, on: Place): void {
  if (!line.down!.delete(on) || line.keeps || line.inside.get(on)?.length) return;
  outermostIn(line, from, on).has.set(on, line.has.get(on)!);
  line.inside.delete(on);
  line.has.delete(on);
  line.gave.delete(on);
}

/** Whether others wait for what one here has, as far out as nothing was given yet. */
function isWanted(h: Holder, on: Place): boolean {
  const keeper = keeperOf(h.around, on);
  if ((keeper?.inside ?? everywhere).get(on)?.length) return true;
  return !!keeper && !keeper.gave.has(on) && isWanted(keeper, on);
}

/**
 * Give input on a page or a desktop with nobody else giving any there meanwhile. `button` is what the input does
 * with the mouse's button: a line that leaves it down keeps the hands till it is up, or the line is over.
 */
export async function withHands<T>(
  on: Place,
  give: (hands: Hands) => Promise<T>,
  button?: 'down' | 'up',
): Promise<T> {
  const me = holder(true);
  const line = button && lineAround(me);
  let gave = true;
  try {
    const waited = await take(me, on);
    if (line && button === 'down') holdDown(line, me, on);
    const hands: Hands = {
      waited,
      wanted: () => isWanted(me, on),
      none: () => {
        gave = false;
      },
    };
    return await here.run(me, () => give(hands));
  } finally {
    if (line && button === 'up') letUp(line, me, on);
    end(me);
    for (let at = me.around; at; at = at.around) {
      if (!at.has.has(on)) continue;
      if (gave) at.gave.add(on);
      // What is in it beside this one may have its turn by now.
      else if (at.gave.has(on) || at.inside.get(on)?.length) break;
      else letGo(at, on);
    }
  }
}

/** Do what is one input in several parts: from its first part on, nobody else gives any there till it is over. */
export async function inOneGo<T>(fn: () => Promise<T>): Promise<T> {
  const me = holder(true);
  try {
    return await here.run(me, fn);
  } finally {
    end(me);
  }
}

/**
 * Run a line. It says before each phrase whether that one goes on from the one before, and whether the next goes on
 * from it: between two such phrases nobody else gives input there.
 */
export async function inLine<T>(
  fn: (begins: (goesOn: boolean, nextDoes: boolean) => void) => Promise<T>,
): Promise<T> {
  const down = new Set<Place>();
  const me = holder(false, down);
  try {
    return await here.run(me, () =>
      fn((goesOn, nextDoes) => {
        me.keeps = nextDoes;
        if (!goesOn) for (const on of [...me.has.keys()]) if (!down.has(on)) letGo(me, on);
      }),
    );
  } finally {
    end(me);
  }
}
