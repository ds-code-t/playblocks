// What a flow says it takes: each input by its name, the kind of value it is (written as a slot of a line
// writes one), what it is, and a default where it has one. A call fills them by name; one it does not
// know, one it leaves out and one of another kind each stop it before its first step.
import { editDistance, PbError } from '../registry/index.ts';

/** One input. */
interface InputDef {
  /** What it takes, written as a slot of a line writes it: `text`, `number`, `Row`, `red/blue`; `data` takes any value. */
  kind: string;
  /** What it is. */
  help?: string;
  /** What it is where a call does not fill it; without one, a call has to. With null it may be left out, and is nothing then. */
  default?: unknown;
}

/** Inputs by their names, in order. */
export type Inputs = Readonly<Record<string, InputDef>>;

/** Named sets of values for the inputs, one of which a call picks by its name. */
export type InputSets = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/** What reads the value of an input as the kind it says: the steps module's, which knows the kinds. `what` names what is run. */
type ReadInput = (v: unknown, input: { name: string; kind: string; what: string }) => unknown;
let readInput: ReadInput = (v) => v;
export function onInput(read: ReadInput): void {
  readInput = read;
}

const written = (names: readonly string[]): string => names.map((n) => JSON.stringify(n)).join(', ');

/** What is wrong with a declaration, by the input or the set it is of. */
interface DeclaredWrong {
  input?: string;
  set?: string;
  wrong: PbError;
}

/** What a declaration gets wrong, whatever a call gives: a name that is none, an input that says no kind, a set that fills what is no input. `what` names it (`flow "Checkout"`). */
export function declarationWrongs(what: string, inputs: Inputs, sets: InputSets): DeclaredWrong[] {
  const out: DeclaredWrong[] = [];
  for (const [name, def] of Object.entries(inputs)) {
    if (!name.trim() || /[.[\]"{}]/.test(name))
      out.push({
        input: name,
        wrong: new PbError('E_INPUT', `${what}: ${JSON.stringify(name)} is no name of an input`, {
          possibleCause: 'this may be because an input has a plain name, read as {{name}} in the steps',
        }),
      });
    if (typeof def?.kind !== 'string' || !def.kind.trim())
      out.push({
        input: name,
        wrong: new PbError('E_INPUT', `${what}: its input ${JSON.stringify(name)} says no kind`, {
          possibleCause: `this may be because each input says what it takes ({ ${name}: { kind: 'text' } }); data takes any value`,
        }),
      });
  }
  for (const [set, values] of Object.entries(sets)) {
    const extra = Object.keys(values).filter((n) => !(n in inputs));
    if (extra.length)
      out.push({
        set,
        wrong: new PbError(
          'E_INPUT',
          `${what}: the set "${set}" fills ${written(extra)}, which it does not take`,
          {
            candidates: Object.keys(inputs),
            possibleCause:
              'this may be because a set fills inputs alone, and this one is not declared among them',
          },
        ),
      });
  }
  return out;
}

/** Refuse a declaration that gets something wrong. */
export function checkInputs(what: string, inputs: Inputs, sets: InputSets): void {
  const [first] = declarationWrongs(what, inputs, sets);
  if (first) throw first.wrong;
}

/** The refusal of a set that a flow has not; `what` names the flow. */
export function noSet(what: string, sets: InputSets, set: string): PbError {
  const names = Object.keys(sets);
  return new PbError(
    'E_NOT_FOUND',
    `flow ${what} has no set of values named "${set}"${names.length ? '' : ' (it has none; an input is filled by its name)'}`,
    {
      candidates: names,
      possibleCause: names.length
        ? `the set may be misnamed (one of: ${names.join(', ')})`
        : `the flow may declare no sets (flow(${what.replaceAll('"', "'")}, { inputs: { … }, sets: { ${set}: { … } } }, fn))`,
    },
  );
}

/** The declared input a name was probably meant as: the nearest one that is not filled. */
const meant = (name: string, inputs: Inputs, filled: Readonly<Record<string, unknown>>): string | undefined =>
  Object.keys(inputs)
    .filter((n) => filled[n] === undefined)
    .map((n) => ({ n, d: editDistance(n.toLowerCase(), name.toLowerCase(), 2) }))
    .filter((x) => x.d <= 2 && x.d < x.n.length)
    .sort((a, b) => a.d - b.d)[0]?.n;

/**
 * What a whole map of named values fills: the inputs its names match. `left` are the names that are no
 * input, each with the input it was probably meant as.
 */
export function matching(
  inputs: Inputs,
  map: Readonly<Record<string, unknown>>,
): { given: Record<string, unknown>; left: { name: string; meant?: string }[] } {
  const names = Object.keys(map).filter((n) => !n.startsWith('$'));
  const given = Object.fromEntries(names.filter((n) => n in inputs).map((n) => [n, map[n]]));
  const left = names
    .filter((n) => !(n in inputs))
    .map((name) => ({ name, meant: meant(name, inputs, given) }));
  return { given, left };
}

/**
 * What is wrong with the names a call gives: one that is no input, or an input it leaves out that has no
 * default. `what` names what is run (`"Checkout"`). Undefined when they are right.
 */
export function wrongNames(
  what: string,
  inputs: Inputs,
  given: Readonly<Record<string, unknown>>,
): PbError | undefined {
  const names = Object.keys(inputs);
  const extra = Object.keys(given).filter((n) => given[n] !== undefined && !(n in inputs));
  if (extra.length) {
    const near = meant(extra[0], inputs, given);
    return new PbError('E_INPUT', `${what} takes no input ${written(extra)}`, {
      candidates: names,
      possibleCause: near
        ? `the name may be misspelt: ${what} takes ${JSON.stringify(near)}, which is not filled`
        : `this may be because ${names.length ? `it takes ${written(names)} alone` : 'it declares no inputs'} (its flow declares each: inputs: { ${extra[0]}: { kind: 'text' } })`,
    });
  }
  const left = names.find((n) => given[n] === undefined && inputs[n].default === undefined);
  if (left === undefined) return undefined;
  return new PbError('E_INPUT', `${what} needs its input ${JSON.stringify(left)} (${inputs[left].kind})`, {
    possibleCause: `this may be because the call does not fill it, and it has no default (run ${what} passing ${JSON.stringify(left)} set to …)`,
  });
}

/** The value of each input: what the call gives it, else its default, read as its kind. */
export async function filledInputs(
  what: string,
  inputs: Inputs,
  given: Readonly<Record<string, unknown>>,
): Promise<Record<string, unknown>> {
  const wrong = wrongNames(what, inputs, given);
  if (wrong) throw wrong;
  const out: Record<string, unknown> = {};
  for (const [name, { kind, default: usual }] of Object.entries(inputs)) {
    const v = given[name] === undefined ? usual : given[name];
    out[name] = v === null && usual === null ? null : await readInput(v, { name, kind, what });
  }
  return out;
}
