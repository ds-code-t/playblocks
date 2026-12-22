// A written value read through a value type (`"hunter2" mask`, `"{{c}}" hex`, `"{{d}}" date's month`), in
// whatever slot of a phrase it stands: the plan says which types (`readAs`), and here what the slot
// gives is converted through them in turn. A doer's kit does it for every slot it reads (`doers.ts`);
// the runner's own phrases (a dialog's answer, the network, the Clock, the Browser's storage) ask for
// it themselves.
import { getTestScope } from '../data/index.ts';
import { readThrough } from '../lexicon/index.ts';
import {
  addSecret,
  forUse,
  hasReference,
  isKey,
  isReference,
  maskWritten,
  quotedWords,
} from '../template/index.ts';
import { secretsSaid } from './bind.ts';
import type { Plan, StepAction } from './grammar.ts';

/** The types and members a slot is read through, by its text in the plan. */
const typesOf = (a: StepAction, written: string | undefined): string[] =>
  a.readAs?.find((x) => x.written === written)?.types ?? [];

/** What a slot of a phrase gave, read through the types it is written with; `written` is its text in the plan. */
export function valueReadAs(a: StepAction, written: string | undefined, got: unknown): unknown {
  return readThrough(got, typesOf(a, written));
}

/** The same for a slot whose text leaves PlayBlocks: tagged literals come off, so a masked value is its secret. */
export function textReadAs(a: StepAction, written: string | undefined, got: string): string {
  // Unfilled and sent as written (`unresolved`): no value to read.
  if (!written || !typesOf(a, written).length || (isReference(written) && got === written.trim())) return got;
  const v = forUse(valueReadAs(a, written, got));
  if (v instanceof RegExp) return v.source;
  return v !== null && typeof v === 'object' && !isKey(v) ? JSON.stringify(v) : String(v ?? '');
}

/**
 * The values a line itself says are secret (`"hunter2" mask`, `save "hunter2" kept secret as "pin"`,
 * `{{$mask("hunter2")}}`) are secrets before it runs, for as long as the test does. They are asked of
 * the line's reading, where each is one kind of piece wherever it stands.
 */
export function maskLine(line: string, plan: Plan): void {
  maskWritten(line);
  const owner = getTestScope();
  for (const written of secretsSaid(plan.reading))
    if (!hasReference(written)) addSecret(written, owner ? { owner } : {});
}

/** The same for a line nothing can read: it says a secret only by its form. */
export function maskUnread(line: string): void {
  maskWritten(line);
  const owner = getTestScope();
  for (const [, written] of line.matchAll(/"((?:\\.|[^"\\])*)"\s+(?:mask|kept secret)\b/g))
    if (!hasReference(written)) addSecret(quotedWords(written), owner ? { owner } : {});
}
