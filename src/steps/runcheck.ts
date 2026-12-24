// What a line that runs a flow gets wrong of it, as far as the flow's declaration tells before anything
// runs: an input it does not take, one that is left out, a value that is not of its kind, a set it has not.
// And what a flow's declaration itself gets wrong, for which its runs are refused.
import { declarationWrongs, type Inputs, type InputSets, namedIn, noSet, wrongNames } from '../data/index.ts';
import { readThrough } from '../lexicon/index.ts';
import type { PbError } from '../registry/index.ts';
import { hasReference } from '../template/index.ts';
import { allActions } from './bind.ts';
import type { Plan, StepAction } from './grammar.ts';
import { inputOf, kindsOf } from './ofkind.ts';
import { valueReadAs } from './readas.ts';

/** A flow as its file declares it. */
export interface FlowDeclared {
  inputs: Inputs;
  sets: InputSets;
}

/** What an input is set to as it is written, a value read as the type it says; a thing and a reference say more when they are read. */
function written(a: StepAction): unknown {
  const said = a.lex?.query;
  const typed = said?.kind === 'value' && said.vtype && !said.slot ? said : undefined;
  const value = a.value ?? typed?.text;
  if (value === undefined || hasReference(value)) return undefined;
  try {
    return typed ? readThrough(value, [typed.vtype!]) : valueReadAs(a, value, value);
  } catch {
    // The line itself is told that it is no such value.
    return undefined;
  }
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

/** What a flow's declaration gets wrong, by the input or the set it is of. */
export interface DeclaredProblem {
  input?: string;
  set?: string;
  problem: string;
}

/**
 * What a flow's declaration gets wrong, for which its runs are refused: a name that is none, a kind there is
 * none of, a default or a set's value that is not of its input's kind, a set that fills what the flow does
 * not take.
 */
export function declaredProblems(name: string, { inputs, sets }: FlowDeclared): DeclaredProblem[] {
  const what = JSON.stringify(name);
  const out = declarationWrongs(`flow ${what}`, inputs, sets).map(
    ({ wrong, ...of }): DeclaredProblem => ({ ...of, problem: wrong.message }),
  );
  const said = new Set(out.map((x) => x.input));
  for (const [input, { kind, default: usual }] of Object.entries(inputs)) {
    if (said.has(input)) continue;
    const noKind = refusal(() => kindsOf(kind));
    if (noKind) {
      out.push({ input, problem: `flow ${what}: its input ${JSON.stringify(input)}: ${noKind.message}` });
      continue;
    }
    const tell = (v: unknown, where: string, set?: string) => {
      const value = declaredValue(v);
      const no = value === undefined ? undefined : refusal(() => inputOf(value, { name: input, kind, what }));
      if (no) out.push({ input, ...(set === undefined ? {} : { set }), problem: `${no.message} (${where})` });
    };
    tell(usual, 'its default');
    for (const [set, values] of Object.entries(sets))
      tell(namedIn(values, input), `in its set "${set}"`, set);
  }
  return out;
}

/** What one run of a flow gets wrong. */
function wrongWith(a: StepAction, name: string, { inputs, sets }: FlowDeclared): PbError | undefined {
  const what = JSON.stringify(name);
  if (a.set !== undefined && !hasReference(a.set) && !Object.hasOwn(sets, a.set))
    return noSet(what, sets, a.set);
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
    const from = namedIn(byName, n);
    if (!from && unknown) continue;
    const value = from ? written(from) : declaredValue(set && Object.hasOwn(set, n) ? set[n] : usual);
    if (value === undefined) continue;
    const no = refusal(() => inputOf(value, { name: n, kind, what }));
    if (no) return no;
  }
  return undefined;
}

/** The phrases of a line that run a flow, or whatever else has the name, where the line writes the name out. */
const runsIn = (plan: Plan): (StepAction & { value: string })[] =>
  allActions(plan.actions).filter(
    (a): a is StepAction & { value: string } =>
      (a.word === 'run' || a.word === 'run flow') && a.value !== undefined && !hasReference(a.value),
  );

/**
 * What a line runs that nothing the project's files say has the name of (`gives`), each as it is said after who
 * runs it. A test's own code may still give it, so it is asked about.
 */
export const runsNothing = (plan: Plan, gives: (name: string, flowAlone: boolean) => boolean): string[] =>
  runsIn(plan).flatMap(({ word, value }) =>
    gives(value, word === 'run flow')
      ? []
      : [
          `runs ${JSON.stringify(value)}, and no file of the project gives ${word === 'run flow' ? 'a flow' : 'a flow, a step, a call or data'} of that name`,
        ],
  );

/**
 * What a line gets wrong of the flows it runs by their names; `declared` gives each as its file says it, and
 * `meant` the flow that a name nothing has was probably meant as.
 */
export function runProblems(
  plan: Plan,
  declared: (name: string) => FlowDeclared | undefined,
  meant: (name: string) => string | undefined = () => undefined,
): string[] {
  return runsIn(plan).flatMap((a) => {
    const { word, value } = a;
    const flow = declared(value);
    if (flow) return wrongWith(a, value, flow)?.message ?? [];
    const near = meant(value);
    const no = word === 'run flow' ? 'no flow' : 'nothing to run';
    return near ? [`${no} called ${JSON.stringify(value)} (did you mean ${JSON.stringify(near)}?)`] : [];
  });
}
