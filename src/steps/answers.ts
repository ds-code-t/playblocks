// The answers lines have ready for the Dialogs their phrases open. A page stands still until its Dialog is
// answered, so a line makes its answer ready before the phrase that opens the Dialog. A browser may have several
// ready: those of one line for the Dialogs that one press opens after each other, a flow's own while the answer of
// the line that runs it waits, two lines' at once. Each is for one Dialog, and none counts as given but by one.
import type { Dialog } from '@playwright/test';
import { PbError } from '../registry/index.ts';

export interface Answer {
  readonly action: 'accept' | 'dismiss';
  /** What is typed into a prompt; its own text stays where this is left out. */
  readonly text?: string;
  /** It answers every Dialog until it is taken back. */
  readonly stays?: true;
}

/** Of a phrase whose Dialogs have answers ready: how it goes from one of several things to the next. */
export interface Turn {
  /** It did something on a thing since the last turn. */
  did: boolean;
  /** Before the next is looked for: the Dialogs of the one before have their answers, and the next has its own ready. */
  next(): Promise<void>;
}

export class Answers {
  /** The next to be given is the last. */
  readonly #ready: Answer[] = [];
  readonly #given = new WeakSet<Answer>();

  /** Make a line's answers ready, the first for the first Dialog that opens: before those that are ready already. */
  add(...own: Answer[]): void {
    this.#ready.push(...own.reverse());
  }

  /** Whether one is ready. */
  get ready(): boolean {
    return this.#ready.length > 0;
  }

  /** The answer for a Dialog that is open. */
  give(): Answer | undefined {
    const next = this.#ready.at(-1);
    if (next && !next.stays) this.#ready.pop();
    if (next) this.#given.add(next);
    return next;
  }

  /** Whether a Dialog has an answer. */
  given(answer: Answer): boolean {
    return this.#given.has(answer);
  }

  /** Whether a Dialog takes an answer within a time; it is taken back where none does. */
  async givenIn(answer: Answer, ms: number): Promise<boolean> {
    for (const end = Date.now() + ms; !this.given(answer) && Date.now() < end; )
      await new Promise((r) => setTimeout(r, Math.min(50, Math.max(1, end - Date.now()))));
    return !this.takeBack(answer);
  }

  /** Take back an answer no Dialog has had; false where one has it. */
  takeBack(answer: Answer): boolean {
    const at = this.#ready.indexOf(answer);
    if (at >= 0) this.#ready.splice(at, 1);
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
export function readyAll(on: Answers, own: readonly Answer[]) {
  let now = [...own];
  on.add(...now);
  return {
    /** The one at a place, as it is ready now. */
    at: (k: number): Answer => now[k]!,
    given: (k: number, ms: number): Promise<boolean> => on.givenIn(now[k]!, ms),
    back: (): number => now.filter((x) => !on.takeBack(x)).length,
    again(): void {
      now = own.map((x) => ({ ...x }));
      on.add(...now);
    },
  };
}

/** Do what no line answers for: its Dialogs are dismissed, whatever is ready for another's. */
export async function unspoken<T>(on: Answers, fn: () => Promise<T>): Promise<T> {
  const no: Answer = { action: 'dismiss', stays: true };
  on.add(no);
  try {
    return await fn();
  } finally {
    on.takeBack(no);
  }
}
