// What a line that runs a flow gets wrong of it, as far as the flow's declaration tells before anything
// runs: an input it does not take, one that is left out, a value that is not of its kind, a set it has not.
import { BESIDE, type Inputs, type InputSets, wrongNames } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { hasReference } from '../template/index.ts';
import { allActions } from './bind.ts';
import type { Plan, StepAction } from './grammar.ts';
import { ofKind } from './ofkind.ts';

/** A flow as its file declares it. */
export interface FlowDeclared {
  inputs: Inputs;
  sets: InputSets;
}

/** What an input is set to as it is written; a thing, a reference and a value of a type say more when they are read. */
function written({ value, readAs }: StepAction): unknown {
  if (value === undefined || hasReference(value)) return undefined;
  const number =
    readAs?.length === 1 && readAs[0].types.join() === 'number' && String(Number(value)) === value;
  return number ? Number(value) : readAs ? undefined : value;
}

/** What one run of a flow gets wrong. */
function wrongWith(a: StepAction, name: string, { inputs, sets }: FlowDeclared): PbError | undefined {
  const what = JSON.stringify(name);
  const names = Object.keys(sets);
  if (a.set !== undefined && !hasReference(a.set) && !(a.set in sets))
    return new PbError('E_INPUT', `flow ${what} has no set of values named "${a.set}"`, {
      candidates: names,
    });
  // What a reference names is known only when the line runs: a map, a set, the name of an input.
  const passed = (a.passing ?? []).filter((p) => !hasReference(p.name));
  const byName = Object.fromEntries(passed.map((p) => [p.name, p.from]));
  const unknown =
    a.input !== undefined || a.passContext || a.set !== undefined || passed.length < (a.passing ?? []).length;
  const all = Object.keys(inputs).map((n): [string, unknown] => [n, true]);
  const given = { ...(unknown ? Object.fromEntries(all) : sets[names[0]]), ...byName };
  for (const n of BESIDE) if (!(n in inputs)) delete given[n];
  const wrong = wrongNames(what, inputs, given);
  if (wrong) return wrong;
  for (const [n, from] of Object.entries(byName)) {
    const value = written(from);
    if (!(n in inputs) || value === undefined) continue;
    try {
      ofKind(value, inputs[n].kind, `the ${n} of ${what} is`);
    } catch (e) {
      return e as PbError;
    }
  }
  return undefined;
}

/** What a line gets wrong of the flows it runs by their names; `declared` gives each as its file says it. */
export function runProblems(plan: Plan, declared: (name: string) => FlowDeclared | undefined): string[] {
  return allActions(plan.actions).flatMap((a) => {
    const runs =
      (a.word === 'run' || a.word === 'run flow') && a.value !== undefined && !hasReference(a.value);
    const flow = runs ? declared(a.value!) : undefined;
    return (flow && wrongWith(a, a.value!, flow)?.message) ?? [];
  });
}
