// A written value read through a value type (`"hunter2" mask`, `"{{c}}" hex`, `"{{d}}" date text`), in
// whatever slot of a phrase it stands: the plan says which types (`readAs`), and here what the slot
// gives is converted through them in turn. A doer's kit does it for every slot it reads (`doers.ts`);
// the runner's own phrases (a dialog's answer, the network, the Clock, the Browser's storage) ask for
// it themselves.
import { getTestScope } from '../data/index.ts';
import { convert } from '../lexicon/index.ts';
import {
  addSecret,
  convertDataType,
  forUse,
  hasReference,
  isDataValueType,
  isKey,
  isReference,
  maskWritten,
} from '../template/index.ts';
import type { StepAction } from './grammar.ts';

/** The types a slot is written with, by its text in the plan. */
const typesOf = (a: StepAction, written: string | undefined): string[] =>
  a.readAs?.find((x) => x.written === written)?.types ?? [];

/** What a slot of a phrase gave, read through the types it is written with; `written` is its text in the plan. */
export function valueReadAs(a: StepAction, written: string | undefined, got: unknown): unknown {
  let v = got;
  for (const type of typesOf(a, written)) {
    if (!isDataValueType(type)) v = convert(v, type);
    // Nothing was found: there is nothing to mask or to keep raw.
    else if (v !== null && v !== undefined) v = convertDataType(v, type);
  }
  return v;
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
 * `{{$mask("hunter2")}}`) are secrets before it runs, for as long as the test does.
 */
export function maskLine(line: string, plan: unknown): void {
  maskWritten(line);
  const owner = getTestScope();
  const secret = (written: string | undefined) => {
    if (written && !hasReference(written)) addSecret(written, owner ? { owner } : {});
  };
  const look = (x: unknown): void => {
    if (!x || typeof x !== 'object') return;
    const a = x as StepAction;
    for (const r of a.readAs ?? []) if (r.types.includes('mask')) secret(r.written);
    if (a.saveHow?.secret) secret(a.value);
    for (const [k, v] of Object.entries(x)) if (k !== 'reading' && k !== 'readAs') look(v);
  };
  look(plan);
}
