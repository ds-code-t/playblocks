// What a style moves, shows or hides on a page by itself: an animation or a transition that runs. The
// compositor draws it with nothing written and with none of Chrome's counters moved, so two equal stamps
// of a page (`FeedStamp`) do not say that such a thing stood still between them. The stamp says beside
// them what turns, and on which leg of its way it is: from one keyframe to the next, in one round of one
// run. On one leg a thing goes one way, so one that stands at one place at two moments of a leg stood
// there all the while; over the end of a leg it may have been anywhere, and be back. One that goes round,
// or beyond its end and back (an easing that does), is on another leg at each moment.
//
// A view transition is told as one that may have moved anything, on another leg at each moment: while it
// runs the page shows a picture of how it was. So is what a style moves by a property of the page's own
// (`--x`), which whatever reads that property goes with, and an accordion that opens or shuts, whose move the
// browser lists nowhere. Where the `@keyframes` stand in a sheet of another site, which nobody can read, it is
// told so until each part of its way was seen with no such property changed.

/** One thing that turns, at one moment. */
export interface Turning {
  /** The leg it is on: its run, the round of it, and the keyframe behind it; and how far it is, where it does not go one way. */
  leg: string;
  /**
   * What is drawn in it: its words in a row, each by itself, both in the letters a style draws where those
   * are others, those of its fields and pictures; none where that is not known: it moves what stands around
   * it, or holds more than is asked for.
   */
  says?: string[];
  /** What its fields hold, those from one to another of these: a text may stand in several, a part in each. */
  fields?: { texts: string[]; from: number; to: number };
  /** The page's words on each side of it: a word may be drawn letter by letter. */
  beside?: [before: string, after: string];
}

/** What turned at a moment; none where nobody told. */
export type Turns = readonly Turning[] | undefined;

/** A text that is looked for, or one of several. */
interface Looked {
  /** Whether a text holds it. */
  holds(text: string): boolean;
  /** Which of the fields in a row hold it together, by what each holds. */
  together?(fields: string[]): Iterable<number>;
}

/** Whether words hold a part of a text that those beside them hold the rest of. */
function partIn(words: string, [before, after]: [string, string], holds: (text: string) => boolean): boolean {
  if (!holds(before + words + after)) return false;
  // One that stands there whole is not theirs.
  let [from, to] = [before, after];
  while (holds(from)) from = from.slice(1);
  while (holds(to)) to = to.slice(0, -1);
  return holds(from + words + to);
}

/** Whether something that turns says a text, or a part of one that what stands beside it says the rest of. */
const holdsIn = ({ says, beside, fields }: Turning, { holds, together }: Looked): boolean =>
  !!says?.some(holds) ||
  (!!says && !!beside && partIn(says[0], beside, holds)) ||
  (!!fields && [...(together?.(fields.texts) ?? [])].some((i) => i >= fields.from && i < fields.to));

/** The same, where what it says may not be known. */
const mayHold = (t: Turning, text: Looked): boolean => !t.says || holdsIn(t, text);

/** Whether a text may stand in what turns at a moment, as it may where nobody told. */
export const turnsIn = (turns: Turns, text: Looked): boolean => !turns || turns.some((t) => mayHold(t, text));

/**
 * Whether what may hold a text began or ended a leg between the first and the last of these moments.
 * One of which nobody told says nothing.
 */
export function turnedIn(moments: readonly Turns[], text: Looked): boolean {
  const told = moments.filter((m) => m !== undefined);
  const legs = told.map((m) => new Set(m.map((t) => t.leg)));
  return told.some((m) => m.some((t) => !legs.every((l) => l.has(t.leg)) && mayHold(t, text)));
}
