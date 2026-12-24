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
// that has them and finds that it cannot begin gives them back (`none`). A line whose next input is on another page
// lets go of the one before, so no two wait for the page that the other has.
//
// Each input is counted. So a line knows whether another gave any where it did since (`left`), with what it had the
// focus on by then, and what opens on a page is told of the line that has the hands there, or had them last (`Line`).
import { AsyncLocalStorage } from 'node:async_hooks';

/** Where input is given: a page, or a computer's desktop by its name. */
type Place = object | string;

/** Whose turn it is on a place, and who waits for it, in the order they came: each is told among whose turns it has its own. */
interface Turn {
  by: Holder;
  waiting: { who: Holder; go: (turns: Turns) => void }[];
}

/** The places somebody has the hands on, among all there is or in one holder. */
interface Turns {
  readonly of?: Holder;
  readonly now: Map<Place, Turn>;
}

/** A turn that a holder has or waits for: whose turns it is among is known once it has it. */
interface Taking {
  done: Promise<void>;
  among?: Turns;
}

/** What has the hands on a place, or may have: one input, an input of several parts, a line. */
interface Holder {
  readonly around?: Holder;
  /** Where it has them, or waits to have them. */
  readonly has: Map<Place, Taking>;
  /** Of these, where an input was given since it has them. */
  readonly gave: Set<Place>;
  /** The turns of what is in it. */
  readonly inside: Turns;
  /** It has the hands from its first input on, not for that input alone. */
  keeps: boolean;
  readonly line?: LineSoFar;
}

/** What is known of a line while it runs. */
interface LineSoFar {
  /** Where it holds the mouse's button down, which keeps the hands there too. */
  readonly down: Set<Place>;
  /** Where it lets go as soon as nothing in it waits for them. */
  readonly due: Set<Place>;
  /** The number of its last input on each place. */
  readonly last: Map<Place, number>;
  /** What it had there as another took over. */
  readonly left: Map<Place, Left>;
  over?: true;
}

/** What a line had on a place as another line took the mouse and the keyboard there. */
interface Left {
  /** Put the focus back where it was; false where that cannot be. */
  focus(): Promise<boolean>;
  /** Where the mouse was, as whoever moves it there keeps it. */
  readonly mouse?: unknown;
  /** Nobody asks for it any more. */
  free?(): void;
}

/** What an input is told of the hands it has. */
export interface Hands {
  /** Others had them first: the page may be another by then. */
  readonly waited: boolean;
  /** Whether others wait for them now, and would have them were they given back. */
  wanted(): boolean;
  /**
   * Nothing was given after all, or nothing that goes on from there (a scroll that brings a thing into view): they
   * are free for whoever waits, though it is a part of what would have kept them.
   */
  none(): void;
  /** What the line this is in had here, where another gave input since its last one; undefined where none did. */
  left(): Left | undefined;
}

/** A line, as what a page opens is told to be of it. */
export interface Line {
  /** Whether the hands on a place, or on any, are its own now, or of what is in it. */
  hasHands(on?: Place): boolean;
  /** The number of the last input given in it, on a place or on any; 0 where there is none. */
  gave(on?: Place): number;
  /** Whether it is in another. */
  isIn(other: Line): boolean;
}

/** What a line does with the hands from phrase to phrase. */
export interface Phrases {
  /** Before a phrase: whether it goes on from the one before, and whether the next goes on from it. */
  begins(goesOn: boolean, nextDoes: boolean): void;
  /** What stood together so far does no more: whoever waits has the hands, but where the mouse's button is down. */
  letsGo(): void;
}

const everywhere: Turns = { now: new Map() };
const here = new AsyncLocalStorage<Holder | undefined>();

/** The last input on each page there was, and on each desktop, by its number and what gave it. */
const lastOn = new WeakMap<object, { n: number; by: Holder }>();
let inputs = 0;
const desktops = new Map<string, object>();
/** What stands for a place in a map that keeps no page alive. */
function keyOf(on: Place): object {
  if (typeof on === 'object') return on;
  let key = desktops.get(on);
  if (!key) desktops.set(on, (key = {}));
  return key;
}

/** How many inputs were given till now: one whose number is higher came after. */
export const inputsSoFar = (): number => inputs;

let leaves: (on: Place) => Promise<Left | undefined> = async () => undefined;
/** Say how it is noted what has the focus on a place, and where the mouse is, as another line takes them; undefined where it cannot be told. */
export function onTakenOver(how: typeof leaves): void {
  leaves = how;
}
/** Of a place that nothing tells the focus of. */
const UNTOLD: Left = { focus: async () => false };

function holder(keeps: boolean, more: { line?: LineSoFar; around?: Holder } = {}): Holder {
  const inside: { of?: Holder; now: Turns['now'] } = { now: new Map() };
  const h: Holder = { around: here.getStore(), ...more, has: new Map(), gave: new Set(), inside, keeps };
  inside.of = h;
  return h;
}

/** Those a holder is in, itself first. */
function* outwards(h: Holder | undefined): Generator<Holder> {
  for (let at = h; at; at = at.around) yield at;
}
const isIn = (h: Holder, other: Holder): boolean => {
  for (const at of outwards(h)) if (at === other) return true;
  return false;
};
/** The first line outwards of which something is so. */
const lineOf = (h: Holder | undefined, is: (line: LineSoFar) => boolean = () => true): Holder | undefined => {
  for (const at of outwards(h)) if (at.line && is(at.line)) return at;
  return undefined;
};

/** The innermost, from here outwards, that has the hands on a place or is to have them. */
function keeperOf(h: Holder | undefined, on: Place): Holder | undefined {
  for (const at of outwards(h)) if (at.keeps || at.has.has(on) || at.line?.down.has(on)) return at;
  return undefined;
}

/** Take the hands on a place, once who has them, and who came before, is done. Whether that took a wait. */
async function take(h: Holder, on: Place): Promise<boolean> {
  const has = h.has.get(on);
  if (has) {
    if (h.keeps) h.line?.due.delete(on);
    await has.done;
    return false;
  }
  let waited = false;
  const taking: Taking = { done: Promise.resolve() };
  taking.done = (async () => {
    const keeper = keeperOf(h.around, on);
    if (keeper) waited = await take(keeper, on);
    const turns = keeper?.inside ?? everywhere;
    const turn = turns.now.get(on);
    if (!turn) turns.now.set(on, { by: h, waiting: [] });
    else waited = true;
    taking.among = turn ? await new Promise<Turns>((go) => turn.waiting.push({ who: h, go })) : turns;
  })();
  h.has.set(on, taking);
  await taking.done;
  return waited;
}

/** Let go of a place: whoever waits longest is next. */
function letGo(h: Holder, on: Place): void {
  const taking = h.has.get(on);
  h.has.delete(on);
  h.gave.delete(on);
  h.line?.due.delete(on);
  void taking?.done.then(() => {
    const { now, of } = taking.among!;
    const turn = now.get(on)!;
    const next = turn.waiting.shift();
    if (next) {
      turn.by = next.who;
      next.go(taking.among!);
      return;
    }
    now.delete(on);
    if (of?.line?.due.has(on)) letGo(of, on);
  });
}

/**
 * Let go of a place, but where the mouse's button is down there: at once, or, where something else than `from` gives
 * input in it, or waits to, once that is done.
 */
function letGoSoon(h: Holder, on: Place, from?: Holder): void {
  if (h.line?.down.has(on)) return;
  const turn = h.inside.now.get(on);
  const idle = turn ? !turn.waiting.length && !!from && isIn(from, turn.by) : !!h.has.get(on)?.among;
  if (idle) letGo(h, on);
  else h.line?.due.add(on);
}

/** It is over: it keeps nothing any more, whatever it left running. The mouse's button that is down is held by the line around. */
function end(h: Holder): void {
  h.keeps = false;
  const { line } = h;
  if (line) {
    line.over = true;
    const next = lineOf(h.around);
    for (const on of line.down) if (next) holdDown(next, h, on);
    line.down.clear();
    for (const on of [...line.left.keys()]) forget(line, on);
  }
  for (const on of [...h.has.keys()]) letGo(h, on);
}

/** The outermost of what is in a line, from here outwards, that has the hands on a place. */
function outermostIn(line: Holder, from: Holder, on: Place): Holder {
  let one = from;
  for (const at of outwards(from)) {
    if (at === line) break;
    if (at.has.has(on)) one = at;
  }
  return one;
}

/** The mouse's button goes down: the line has the hands from here on, and what had them has its turn in the line, as what waits in it. */
function holdDown(line: Holder, from: Holder, on: Place): void {
  line.line!.down.add(on);
  line.line!.due.delete(on);
  if (line.has.has(on)) return;
  const had = outermostIn(line, from, on);
  const its = had.has.get(on)!;
  const turn = its.among!.now.get(on)!;
  const waits = (inside: boolean) => turn.waiting.filter(({ who }) => isIn(who, line) === inside);
  line.has.set(on, its);
  line.inside.now.set(on, { by: had, waiting: waits(true) });
  its.among!.now.set(on, { by: line, waiting: waits(false) });
  had.has.set(on, { done: its.done, among: line.inside });
}

/** It is up again: what let go of it has the hands till it is over, and the line no more, unless it keeps them. */
function letUp(from: Holder, on: Place): void {
  const line = lineOf(from, ({ down }) => down.has(on));
  if (!line) return;
  line.line!.down.delete(on);
  if (line.keeps) return;
  if (line.inside.now.get(on)?.waiting.length) return void line.line!.due.add(on);
  const its = line.has.get(on)!;
  const had = outermostIn(line, from, on);
  its.among!.now.get(on)!.by = had;
  had.has.set(on, its);
  line.inside.now.delete(on);
  line.has.delete(on);
  line.gave.delete(on);
}

/** Whether others wait for what one here has, as far out as nothing was given yet, or what has it lets go. */
function isWanted(h: Holder, on: Place): boolean {
  const keeper = keeperOf(h.around, on);
  if ((keeper?.inside ?? everywhere).now.get(on)?.waiting.length) return true;
  return !!keeper && (!keeper.gave.has(on) || !!keeper.line?.due.has(on)) && isWanted(keeper, on);
}

/** An input goes to another page than the one before it: what it is in has the hands there no more. */
function leaveOthers(h: Holder, on: Place): void {
  for (const at of outwards(h.around))
    for (const other of [...at.has.keys()]) if (other !== on) letGoSoon(at, other, h);
}

/** Another line gave the last input here, and goes on: what has the focus now is noted for it, before this one moves it. */
async function noteLeft(h: Holder, on: Place): Promise<void> {
  const was = lastOn.get(keyOf(on));
  const lines = [...outwards(was?.by)].filter((x) => x.line && !x.line.over && !isIn(h, x));
  if (!lines.length) return;
  const left = (await leaves(on).catch(() => undefined)) ?? UNTOLD;
  let asked = lines.length;
  for (const { line } of lines) {
    forget(line!, on);
    line!.left.set(on, { ...left, free: () => void (--asked || left.free?.()) });
  }
}

/** What a line had on a place is of no use any more. */
function forget(line: LineSoFar, on: Place): void {
  const left = line.left.get(on);
  line.left.delete(on);
  left?.free?.();
}

/** What the line around one had on a place, where another gave the last input there. */
function leftBy(h: Holder, on: Place): Left | undefined {
  const line = lineOf(h, ({ last }) => last.has(on))?.line;
  return line && line.last.get(on) !== lastOn.get(keyOf(on))!.n ? line.left.get(on) : undefined;
}

/** An input was given: it is the last of every line it is in. */
function count(h: Holder, on: Place): void {
  const n = ++inputs;
  lastOn.set(keyOf(on), { n, by: h });
  for (const { line } of outwards(h)) {
    if (!line) continue;
    line.last.set(on, n);
    forget(line, on);
  }
}

/**
 * Give input on a page or a desktop with nobody else giving any there meanwhile. `button` is what the input does
 * with the mouse's button: a line that leaves it down keeps the hands till it is up, or till it is over; then the
 * line around it does.
 */
export async function withHands<T>(
  on: Place,
  give: (hands: Hands) => Promise<T>,
  button?: 'down' | 'up',
): Promise<T> {
  const me = holder(true);
  let gave = true;
  try {
    leaveOthers(me, on);
    const waited = await take(me, on);
    await noteLeft(me, on);
    const line = lineOf(me);
    if (line && button === 'down') holdDown(line, me, on);
    const hands: Hands = {
      waited,
      wanted: () => isWanted(me, on),
      none: () => {
        gave = false;
      },
      left: () => leftBy(me, on),
    };
    return await here.run(me, () => give(hands));
  } finally {
    if (gave) count(me, on);
    if (button === 'up') letUp(me, on);
    end(me);
    for (const at of outwards(me.around)) {
      if (!at.has.has(on)) continue;
      if (gave) at.gave.add(on);
      // What is in it beside this one may have its turn by now.
      else if (at.gave.has(on) || at.inside.now.get(on)?.waiting.length) break;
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

const newLine = (): LineSoFar => ({ down: new Set(), due: new Set(), last: new Map(), left: new Map() });

/**
 * How long a phrase that goes on from the one before it has the hands before its own input (ms). Then what it waits
 * for may be what another line brings.
 */
const GOES_ON_IN = 2000;

/** Run a line. It says before each phrase what that one goes on from: between two such phrases nobody else gives input there. */
export async function inLine<T>(fn: (phrases: Phrases) => Promise<T>): Promise<T> {
  const me = holder(false, { line: newLine() });
  let late: ReturnType<typeof setTimeout> | undefined;
  const free = () => {
    for (const on of [...me.has.keys()]) letGoSoon(me, on);
  };
  try {
    return await here.run(me, () =>
      fn({
        begins(goesOn, nextDoes) {
          clearTimeout(late);
          me.keeps = nextDoes;
          if (!goesOn) free();
          else if (me.has.size) late = setTimeout(free, GOES_ON_IN);
        },
        letsGo() {
          for (const at of outwards(me)) {
            if (!at.line) continue;
            at.keeps = false;
            for (const on of [...at.has.keys()]) letGoSoon(at, on, me);
          }
        },
      }),
    );
  } finally {
    clearTimeout(late);
    end(me);
  }
}

/**
 * Run the steps that go one after the other by themselves, as a flow's do: each goes on where the one before left
 * the focus, and they hold the mouse's button down together. `apart`: they are in no line, whatever began them.
 */
export async function asOne<T>(fn: () => Promise<T>, how: { apart?: true } = {}): Promise<T> {
  const me = holder(false, { line: newLine(), ...(how.apart ? { around: undefined } : {}) });
  try {
    return await here.run(me, fn);
  } finally {
    end(me);
  }
}

const lines = new WeakMap<Holder, Line>();
const holders = new WeakMap<Line, Holder>();

/** The line that is here, the innermost; undefined where none is. */
export function lineHere(): Line | undefined {
  const h = lineOf(here.getStore());
  if (!h) return undefined;
  let told = lines.get(h);
  if (!told) {
    const { last } = h.line!;
    told = {
      hasHands: (on) =>
        (on === undefined ? [...everywhere.now.keys()] : [on]).some((place) => {
          let by = everywhere.now.get(place)?.by;
          for (let inner = by; inner; inner = inner.inside.now.get(place)?.by) by = inner;
          return !!by && isIn(by, h);
        }),
      gave: (on) => (on === undefined ? Math.max(0, ...last.values()) : (last.get(on) ?? 0)),
      isIn: (other) => isIn(h, holders.get(other)!),
    };
    lines.set(h, told);
    holders.set(told, h);
  }
  return told;
}
