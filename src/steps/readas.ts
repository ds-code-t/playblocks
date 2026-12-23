// A written value read through a value type (`"hunter2" mask`, `"{{c}}" hex`, `"{{d}}" date's month`) or
// written in a slot (`'number: {{x}}'`), in whatever place of a phrase it stands: the plan says which
// types and which slot (`readAs`), and here what it gives is converted through them in turn. A doer's kit does it for every slot it reads (`doers.ts`);
// the runner's own phrases (a dialog's answer, the network, the Clock, the Browser's storage) ask for
// it themselves.
import { getTestScope } from '../data/index.ts';
import { fillsSlot, numberTyped, readsMember, readThrough, textOf, valueTypeDef } from '../lexicon/index.ts';
import {
  addSecret,
  forUse,
  hasReference,
  isReference,
  maskWritten,
  onlyReference,
  quotedWords,
} from '../template/index.ts';
import { secretsSaid } from './bind.ts';
import type { Plan, StepAction } from './grammar.ts';
import { textsForSecrets } from './secretname.ts';

/** How a value is written, by its text in the plan: the types and members it is read through, and its slot. */
const howWritten = (a: StepAction, written: string | undefined) =>
  a.readAs?.find((x) => x.written === written);

/** What a value of a phrase is read through: the kind its slot takes that it fits, then its types and members. */
function typesOf(a: StepAction, written: string | undefined, got: unknown): string[] {
  const how = howWritten(a, written);
  if (!how) return [];
  const is = how.slot && fillsSlot(got, how.slot, onlyReference(written) ?? '');
  return [...(is?.is === 'value' && is.type ? [is.type] : []), ...how.types];
}

/** The value type a value of a phrase is read as in the end; undefined where it is read as none, or as a member of one. */
export function lastTypeOf(a: StepAction, written: string, got: unknown): string | undefined {
  const type = typesOf(a, written, got).at(-1);
  return type && !readsMember(type) && !valueTypeDef(type)?.hands ? type : undefined;
}

/**
 * What a value of a phrase gave, read through the types it is written with; `written` is its text in the
 * plan. One written in a slot is asked for the slot's kinds first, and read as the one it fits.
 */
export function valueReadAs(a: StepAction, written: string | undefined, got: unknown): unknown {
  return readThrough(got, typesOf(a, written, got));
}

/**
 * A value as the text that leaves PlayBlocks: tagged literals come off, so a masked value is its secret. One
 * that goes into a field (`typed`) has its number as a person there writes it (`1,5`).
 */
export function asText(value: unknown, typed = false): string {
  const v = forUse(value);
  return typed && typeof v === 'number' ? numberTyped(v) : textOf(v);
}

/** Whether what a phrase does with a text puts it into a field, or picks it there. */
export const intoField = (how: string | undefined): boolean => how === 'typed' || how === 'selected';

/**
 * The same as text. One written in a slot is asked what it is before it is any text (`value`); every
 * other is read from the text its place gives (`text`).
 */
export function textReadAs(
  a: StepAction,
  written: string | undefined,
  { text, value }: { text: () => string; value: () => unknown },
  typed = false,
): string {
  const how = howWritten(a, written);
  if (how?.slot) return asText(valueReadAs(a, written, value()), typed);
  const got = text();
  // Unfilled and sent as written (`unresolved`): no value to read.
  if (!written || !how || (isReference(written) && got === written.trim())) return got;
  return asText(valueReadAs(a, written, got), typed);
}

/**
 * The values a line itself says are secret (`"hunter2" mask`, `save "hunter2" kept secret as "pin"`,
 * `{{$mask("hunter2")}}`, and what it gives to a field called "Password") are secrets before it runs, for
 * as long as the test does. They are asked of the line's reading, where each is one kind of piece
 * wherever it stands.
 */
export function maskLine(line: string, plan: Plan): void {
  maskWritten(line);
  const owner = getTestScope();
  for (const written of [...secretsSaid(plan.reading), ...textsForSecrets(plan.actions)])
    if (!hasReference(written)) addSecret(written, owner ? { owner } : {});
}

/** The same for a line nothing can read: it says a secret only by its form. */
export function maskUnread(line: string): void {
  maskWritten(line);
  const owner = getTestScope();
  for (const [, written] of line.matchAll(/"((?:\\.|[^"\\])*)"\s+(?:mask|kept secret)\b/g))
    if (!hasReference(written)) addSecret(quotedWords(written), owner ? { owner } : {});
}
