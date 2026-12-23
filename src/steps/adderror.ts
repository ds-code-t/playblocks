// A line added to an error where every report reads it: in its message, and in its stack, which is what
// the test runner reports from (Playwright reads the stack's first lines as the message).
import { valueSaid } from '../registry/index.ts';

/**
 * What code of the project threw, as an error that lines can be added to: a text or a number thrown is the
 * message of one, and an error that takes no change (a frozen one) is told by one that says the same.
 */
export function errorThrown(e: unknown): Error {
  if (!(e instanceof Error)) return new Error(typeof e === 'string' ? e : valueSaid(e), { cause: e });
  if (!Object.isFrozen(e)) return e;
  const same = new Error(e.message, { cause: e });
  same.name = e.name;
  same.stack = e.stack;
  return same;
}

/** Add a line right under the first line of an error's message (`first`: over it). */
export function addToError(e: Error, line: string, first = false): void {
  const old = e.message;
  // Right under the first line: long messages (a call log) are cut in records after a few lines.
  const [head, ...rest] = old.split('\n');
  e.message = first ? `${line}\n${old}` : [head, line, ...rest].join('\n');
  if (e.stack?.includes(old)) e.stack = e.stack.replace(old, () => e.message);
  else if (e.stack)
    e.stack = `${e.stack.split('\n')[0]}\n${line}\n${e.stack.split('\n').slice(1).join('\n')}`;
}
