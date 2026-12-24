// A line added to an error where every report reads it: in its message, and in its stack, which is what
// the test runner reports from (Playwright reads the stack's first lines as the message).
import { valueSaid } from '../registry/index.ts';

/** Whether lines can be added to an error, and marks: some have a message that is worked out, and some take no change. */
function takesLines(e: Error): boolean {
  if (!Object.isExtensible(e)) return false;
  const { message, stack } = e;
  try {
    e.message = message;
    e.stack = stack;
    return true;
  } catch {
    return false;
  }
}

/**
 * What code of the project threw, as an error that lines can be added to: a text or a number thrown is the
 * message of one, and one that takes no change (it is frozen or sealed, or a wait that was stopped) is told by
 * one that says the same.
 */
export function errorThrown(e: unknown): Error {
  if (!(e instanceof Error)) return new Error(typeof e === 'string' ? e : valueSaid(e), { cause: e });
  if (takesLines(e)) return e;
  const same = new Error(e.message, { cause: e });
  same.name = e.name;
  same.stack = e.stack;
  return same;
}

/**
 * Add a line right under the first line of an error's message (`first`, and where that line is no more than the
 * bracket JSON begins with: over it). One that takes no change stays as it is.
 */
export function addToError(e: Error, line: string, first = false): void {
  if (!takesLines(e)) return;
  // The stack says the message as it was when it was first read.
  const { message: old, stack } = e;
  // Right under the first line: long messages (a call log) are cut in records after a few lines.
  const [head, ...rest] = old.split('\n');
  e.message = first || /^\s*[[{]\s*$/.test(head) ? `${line}\n${old}` : [head, line, ...rest].join('\n');
  if (stack?.includes(old)) e.stack = stack.replace(old, () => e.message);
  else if (stack) e.stack = `${stack.split('\n')[0]}\n${line}\n${stack.split('\n').slice(1).join('\n')}`;
}
