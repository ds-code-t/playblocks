// What a line that runs a flow gets wrong of it, as far as the flow's declaration tells before anything
// runs: an input it does not take, one that is left out, a value that is not of its kind, a set it has not.
import { type Inputs, type InputSets, noSet, wrongNames } from '../data/index.ts';
import type { PbError } from '../registry/index.ts';
import { hasReference } from '../template/index.ts';
import { allActions } from './bind.ts';
import type { Plan, StepAction } from './grammar.ts';
import { inputOf } from './ofkind.ts';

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

/** A value a flow's file writes out, as far as it says one: what only running the file tells stands as null. */
const declaredValue = (v: unknown): unknown => (v === null || hasReference(v) ? undefined : v);

/** What stops a value, if anything does. */
function refusal(read: () => unknown): PbError | undefined {
  try {
    read();
    return undefined;
  } catch (e) {
    return e as PbError;
  }
}

/** What one run of a flow gets wrong. */
function wrongWith(a: StepAction, name: string, { inputs, sets }: FlowDeclared): PbError | undefined {
  const what = JSON.stringify(name);
  if (a.set !== undefined && !hasReference(a.set) && !(a.set in sets)) return noSet(what, sets, a.set);
  // What a reference names is known only when the line runs: a map, a set, the name of an input.
  const passed = (a.passing ?? []).filter((p) => !hasReference(p.name));
  const byName = Object.fromEntries(passed.map((p) => [p.name, p.from]));
  const set = a.set === undefined ? Object.values(sets)[0] : sets[a.set];
  const unknown =
    a.input !== undefined ||
    a.passContext ||
    (a.set !== undefined && !set) ||
    passed.length < (a.passing ?? []).length;
  const all = Object.fromEntries(Object.keys(inputs).map((n) => [n, true]));
  const given: Record<string, unknown> = { ...(unknown ? all : set), ...byName };
  const wrong = wrongNames(what, inputs, given);
  if (wrong) return wrong;
  for (const [n, { kind, default: usual }] of Object.entries(inputs)) {
    const from = byName[n];
    if (!from && unknown) continue;
    const value = from ? written(from) : declaredValue(set && n in set ? set[n] : usual);
    if (value === undefined) continue;
    const no = refusal(() => inputOf(value, { name: n, kind, what }));
    if (no) return no;
  }
  return undefined;
}

/**
 * What a line gets wrong of the flows it runs by their names; `declared` gives each as its file says it, and
 * `meant` the flow that a name nothing has was probably meant as.
 */
export function runProblems(
  plan: Plan,
  declared: (name: string) => FlowDeclared | undefined,
  meant: (name: string) => string | undefined = () => undefined,
): string[] {
  return allActions(plan.actions).flatMap((a) => {
    const { word, value } = a;
    if ((word !== 'run' && word !== 'run flow') || value === undefined || hasReference(value)) return [];
    const flow = declared(value);
    if (flow) return wrongWith(a, value, flow)?.message ?? [];
    const near = meant(value);
    const no = word === 'run flow' ? 'no flow' : 'nothing to run';
    return near ? [`${no} called ${JSON.stringify(value)} (did you mean ${JSON.stringify(near)}?)`] : [];
  });
}
