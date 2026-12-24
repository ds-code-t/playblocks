// The answers lines have ready for the Dialogs their phrases open. A page stands still until its Dialog is
// answered, so a line makes its answer ready before the phrase that opens the Dialog. A browser may have several
// ready: those of one line for the Dialogs that one press opens after each other, a flow's own while the answer of
// the line that runs it waits, two lines' at once. Each is for one Dialog, and none counts as given but by one.
//
// No page tells who opened a Dialog, so it is told by the inputs given there (`Line`): it is of the line that has
// the mouse and the keyboard there, else of the one that first gave an input there since its answer was ready.
import type { Dialog } from '@playwright/test';
import { inputsSoFar, type Line, lineHere } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';

export interface Answer {
  readonly action: 'accept' | 'dismiss';
  /** What is typed into a prompt; its own text stays where this is left out. */
  readonly text?: string;
  /** It answers every Dialog until it is taken back. */
  readonly stays?: true;
  /** What runs the line it is of, where several give theirs to one session. */
  readonly by?: object;
}

/** Of a phrase whose Dialogs have answers ready: how it goes from one of several things to the next. */
export interface Turn {
  /** It did something on a thing since the last turn. */
  did: boolean;
  /** Before the next is looked for: the Dialogs of the one before have their answers, and the next has its own ready. */
  next(): Promise<void>;
}

/** What the answers that are made ready together are for: a phrase of a line. */
interface Opens {
  line?: Line;
  /** How many inputs were given by then. */
  since: number;
  /** The phrase gives an input itself: before it did, no Dialog is of it. */
  acts: boolean;
  /** The phrase is over, or there is none: any Dialog that comes may be the one. */
  over: boolean;
}

/** How near a line is to a Dialog that gave no input since its answer was ready. */
const NONE_GIVEN = 4;

export class Answers {
  /** Those of one phrase stand in the order they are given, the last first. */
  #ready: { answer: Answer; opens: Opens }[] = [];
  readonly #given = new WeakSet<Answer>();

  /** Make a line's answers ready, the first for the first Dialog that opens; `acts`: for those of a phrase that gives an input. */
  add(own: readonly Answer[], acts = false): void {
    const opens: Opens = { line: lineHere(), since: inputsSoFar(), acts, over: false };
    this.#ready.push(...own.map((answer) => ({ answer, opens })).reverse());
  }

  /** Whether one is ready. */
  get ready(): boolean {
    return this.#ready.length > 0;
  }

  /** The answer for a Dialog that is open on a page; undefined where none that is ready is for it. */
  next(on?: object): Answer | undefined {
    /** How near its line is to the Dialog: the less the nearer; of two that gave an input, the one that did first. */
    const nearness = ({ line, since }: Opens): [step: number, input: number] => {
      const last = (there?: object) => {
        const n = line?.gave(there) ?? 0;
        return n > since ? n : 0;
      };
      // A press may open another tab, whose Dialog comes there.
      if (on && line?.hasHands(on)) return [0, 0];
      if (on && last(on)) return [1, last(on)];
      if (line?.hasHands()) return [2, 0];
      return last() ? [3, last()] : [NONE_GIVEN, 0];
    };
    const near = new Map([...new Set(this.#ready.map((x) => x.opens))].map((o) => [o, nearness(o)]));
    const may = this.#ready.filter(
      ({ opens }) => !opens.acts || opens.over || near.get(opens)![0] < NONE_GIVEN,
    );
    // A line that runs others has what theirs leave.
    const left = may.filter(
      ({ opens: { line } }) => !may.some((x) => line && x.opens.line !== line && x.opens.line?.isIn(line)),
    );
    let best: (typeof left)[number] | undefined;
    for (const x of left) {
      const [[a, b], [c, d]] = [near.get(x.opens)!, near.get((best ?? x).opens)!];
      if (a < c || (a === c && b <= d)) best = x;
    }
    return best?.answer;
  }

  /** Give a Dialog on a page its answer. */
  give(on?: object): Answer | undefined {
    const next = this.next(on);
    if (!next) return undefined;
    if (!next.stays) this.#takeOut(next);
    this.#given.add(next);
    return next;
  }

  #takeOut(answer: Answer): void {
    this.#ready = this.#ready.filter((x) => x.answer !== answer);
  }

  /** Whether a Dialog has an answer. */
  given(answer: Answer): boolean {
    return this.#given.has(answer);
  }

  /** Whether a Dialog takes an answer within a time, now that its phrase is over; it is taken back where none does. */
  async givenIn(answer: Answer, ms: number): Promise<boolean> {
    for (const x of this.#ready) if (x.answer === answer) x.opens.over = true;
    for (const end = Date.now() + ms; !this.given(answer) && Date.now() < end; )
      await new Promise((r) => setTimeout(r, Math.min(50, Math.max(1, end - Date.now()))));
    return !this.takeBack(answer);
  }

  /** Take back an answer no Dialog has had; false where one has it. */
  takeBack(answer: Answer): boolean {
    this.#takeOut(answer);
    return !this.given(answer);
  }
}

/** Answer a Dialog as a person does: OK gives a prompt's own text where no other is typed. */
export const answerDialog = (
  d: Pick<Dialog, 'accept' | 'dismiss' | 'defaultValue'>,
  { action, text }: Answer,
): Promise<void> => (action === 'accept' ? d.accept(text ?? d.defaultValue()) : d.dismiss());

/** What a line says that answers a Dialog where none opened. */
export const noDialog = (action: Answer['action'], why?: string): PbError =>
  new PbError('E_NOT_FOUND', `no dialog opened to ${action}`, {
    possibleCause:
      why ??
      'this may be because nothing opened a dialog: the step that opens it goes before the answer, in the same sentence: click the "Delete" Button, then accept the Dialog',
  });

/** A line's answers made ready together, for the Dialogs that one phrase opens on one thing. */
export function readyAll(on: Answers, own: readonly Answer[], acts?: boolean) {
  let now = [...own];
  on.add(now, acts);
  return {
    /** The one at a place, as it is ready now. */
    at: (k: number): Answer => now[k]!,
    given: (k: number, ms: number): Promise<boolean> => on.givenIn(now[k]!, ms),
    back: (): number => now.filter((x) => !on.takeBack(x)).length,
    again(): void {
      now = own.map((x) => ({ ...x }));
      on.add(now, acts);
    },
  };
}

/** Do what no line answers for: its Dialogs are dismissed, whatever is ready for another's. */
export async function unspoken<T>(
  on: Answers,
  fn: () => Promise<T>,
  acts?: boolean,
  by?: object,
): Promise<T> {
  const no: Answer = { action: 'dismiss', stays: true, by };
  on.add([no], acts);
  try {
    return await fn();
  } finally {
    on.takeBack(no);
  }
}
