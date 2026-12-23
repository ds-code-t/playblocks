// What a style moves, shows or hides on a page by itself: an animation or a transition that runs. The
// compositor draws it with nothing written and with none of Chrome's counters moved, so two equal stamps
// of a page (`FeedStamp`) do not say that such a thing stood still between them. The stamp says beside
// them what turns, and on which leg of its way it is: from one keyframe to the next, in one round of one
// run. On one leg a thing goes one way, so one that stands at one place at two moments of a leg stood
// there all the while; over the end of a leg it may have been anywhere, and be back. One that goes round,
// or beyond its end and back (an easing that does), is on another leg at each moment.
//
// Told of no script, so not told here: what turns in a closed shadow root, and a `<marquee>`.

/** One thing that turns, at one moment. */
export interface Turning {
  /** The leg it is on: its run, the round of it, and the keyframe behind it; and how far it is, where it does not go one way. */
  leg: string;
  /**
   * What is drawn in it: its words in a row, each by itself, those of its fields and pictures; none where
   * that is not known: it moves what stands around it, or holds more than is asked for.
   */
  says?: string[];
  /** What touches it on each side, up to a space: a word may be drawn letter by letter. */
  beside?: [before: string, after: string];
}

/** What turned at a moment; none where nobody told. */
export type Turns = readonly Turning[] | undefined;

type Holds = (text: string) => boolean;

/** Whether something that turns says a text, or a part of one that what touches it says the rest of. */
const holdsIn = ({ says, beside }: Turning, holds: Holds): boolean =>
  !!says?.some(holds) ||
  (!!says && !!beside && holds(beside.join(says[0])) && !beside.some((side) => holds(side)));

/** The same, where what it says may not be known. */
const mayHold = (t: Turning, holds: Holds): boolean => !t.says || holdsIn(t, holds);

/** Whether a text may stand in what turns at a moment, as it may where nobody told. */
export const turnsIn = (turns: Turns, holds: Holds): boolean =>
  !turns || turns.some((t) => mayHold(t, holds));

/**
 * Whether what may hold a text began or ended a leg between the first and the last of these moments.
 * One of which nobody told says nothing.
 */
export function turnedIn(moments: readonly Turns[], holds: Holds): boolean {
  const told = moments.filter((m) => m !== undefined);
  const legs = told.map((m) => new Set(m.map((t) => t.leg)));
  return told.some((m) => m.some((t) => !legs.every((l) => l.has(t.leg)) && mayHold(t, holds)));
}
