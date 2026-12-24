// Whether a page asks by itself: what one click leads to goes on for a few steps of the page's code (a timer,
// an answer), and a page that polls goes on for ever. Chrome gives a request with the code that sent it and
// what had that code run, as far back as it knows. A poll is told by the round before: a request from the
// same place, for the same thing, which this one's way back leads through.

/** A stack as DevTools gives it: frames, the innermost first, and what had them run. */
export interface CallStack {
  /** How the part before it had this one run: `setTimeout`, `Promise.then`, `await`. */
  description?: string;
  callFrames?: CallFrame[];
  parent?: CallStack;
}
interface CallFrame {
  functionName?: string;
  url: string;
  lineNumber: number;
  columnNumber?: number;
}

/** How far back what one click led to goes. */
const MOST_HOPS = 4;
/**
 * What may run over and over by itself, or once: a library sets every wait as a timer that repeats (RxJS), and a
 * page puts a load off to the next frame. So one of these is a poll's where the same was asked before by this way.
 */
const REPEATS = /^(?:setInterval|requestAnimationFrame)\b/;
/** Who drew an element, as React's development build tells it beside what ran (`<App>`): nothing that ran. */
const DREW = /^<.*>$/;
/** How long after the last one the same request is another round, and no second of a pair sent at once. */
const ROUND = 100;
/** How many requests of a page are remembered. */
const KEPT = 300;

const placeOf = (f: CallFrame): string =>
  `${f.functionName ?? ''} ${f.url}:${f.lineNumber}:${f.columnNumber ?? 0}`;
/** A function, wherever in it the code stands; one with no name is its place. */
const functionOf = (f: CallFrame): string => (f.functionName ? `${f.functionName} ${f.url}` : placeOf(f));

/** One way back from a request: how that part of the code was had to run, and by which function. */
interface Hop {
  by: string;
  frames: CallFrame[];
}
const hopsOf = (stack: CallStack): Hop[] => {
  const out: Hop[] = [];
  for (let s = stack.parent; s; s = s.parent)
    if (!DREW.test(s.description ?? '')) out.push({ by: s.description ?? '', frames: s.callFrames ?? [] });
  return out;
};
const keyOf = ({ by, frames }: Hop): string => `${by} ${frames[0] ? placeOf(frames[0]) : ''}`;

interface Sent {
  /** Where it was sent from, and its way back. */
  from: string;
  way: string[];
  url: string;
  at: number;
  /** It was sent again with no input since the last. */
  polls?: true;
  /** What an input led to, this one the last of them, where it may be: the addresses asked since. */
  since?: string[];
}

/** The hops a way has more than another, whose own stand in it in their order: those of one round; else undefined. */
function hopsMore(way: string[], other: string[]): number[] | undefined {
  const more: number[] = [];
  let k = 0;
  for (const [i, hop] of way.entries())
    if (hop === other[k]) k++;
    else more.push(i);
  // One round runs no part of it twice.
  const round = more.length > 0 && new Set(more.map((i) => way[i])).size === more.length;
  return k === other.length && round ? more : undefined;
}

/** The numbers of an address aside: a poll's own may say when it was sent, or what was read last. */
const numbersAside = (url: string): string => url.replace(/\d+/g, '0');

/** The requests one page has sent, as far as they tell which it sends by itself. */
export class PageAsks {
  readonly #sent: Sent[] = [];

  /**
   * Whether a request may be what the page's last input led to, by its stack alone; it is remembered for
   * those after it. `quiet`: since when the page was given no input, PlayBlocks' own or a person's.
   */
  led(stack: CallStack, url: string, quiet: number, now = Date.now()): boolean {
    const here = stack.callFrames ?? [];
    const hops = hopsOf(stack);
    const way = hops.map(keyOf);
    const from = here[0] ? placeOf(here[0]) : '';
    const before = this.#sent.filter((x) => x.from === from);
    // A round: what had it run once more is code that stands in what is left of its way too.
    const rounds = before.flatMap((x) => {
      const more = hopsMore(way, x.way);
      if (!more) return [];
      const rest = [here, ...hops.filter((_, i) => !more.includes(i)).map((h) => h.frames)];
      const known = new Set(rest.flat().map(functionOf));
      const again = more
        .map((i) => hops[i]!)
        .filter((h) => h.frames[0] && known.has(functionOf(h.frames[0])));
      return again.length ? [{ url: x.url, timed: more.some((i) => hops[i]!.by === 'setTimeout') }] : [];
    });
    const isWay = (x: Sent, of = way): boolean => x.way.join('\n') === of.join('\n');
    const same = before.find((x) => x.url === url && isWay(x));
    // A loop that waits tells nothing of the round before on its way back.
    if (same && same.at >= quiet && now - same.at >= ROUND) same.polls = true;
    const alike = (x: string): boolean => numbersAside(x) === numbersAside(url);
    // Sent as the answer to another came that an input led to, for something not asked since: it goes on from that.
    const [hop] = hops;
    const asker = hop?.frames[0] && placeOf(hop.frames[0]);
    const after = this.#sent.findLast((x) => x.from === asker && isWay(x, way.slice(1)));
    const goesOn = !!after?.since && !after.since.includes(url);
    const polls =
      !goesOn &&
      ((hops.some((h) => REPEATS.test(h.by)) && before.some((x) => alike(x.url) && isWay(x))) ||
        rounds.some((r) => (r.timed ? alike(r.url) : r.url === url)) ||
        !!same?.polls);
    // A timer set again until one has typed to the end is one.
    const far = rounds.length ? way : way.filter((hop, i) => hop !== way[i - 1]);
    const is = !polls && far.length <= MOST_HOPS;
    const sent = same ?? { from, way, url, at: now };
    sent.at = now;
    sent.since = is ? [...((goesOn && after.since) || []), url] : undefined;
    if (!same) this.#sent.push(sent);
    if (this.#sent.length > KEPT) this.#sent.shift();
    return is;
  }
}
