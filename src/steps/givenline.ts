// Given lines: `given "x" is <thing>` runs nothing. The name is a definition, worked out when a step
// first uses it: a value is given back, a thing is found where the line that uses it starts, on a page
// and in an app alike. In a test the name is that of the next step and of what is nested under it; on a
// live session, where nothing is nested, it is there for the lines after it until it is given anew.
import { data, runInScope, type Scope, scopeDefinition } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { hasReference, referenceRoots, resolve } from '../template/index.ts';
import { type StepAction, word } from './grammar.ts';
import { valueReadAs } from './readas.ts';

/** A given thing: the find it does when a step first uses its name. */
const finds = new WeakMap<object, StepAction>();
/** Given things being worked out now (a find that names itself does not loop). */
const working = new Set<string>();

/** The definition a given line makes: a value given back when used, or a thing found when used. */
export function givenDefinition(a: StepAction): () => unknown {
  const d = a.define!;
  if (d.value !== undefined) {
    const value = d.value;
    return () => {
      recordEvent({ type: 'definition', name: d.name, worked: true });
      return a.readAs ? valueReadAs(a, value, resolve(value)) : value;
    };
  }
  const fn = () => {
    throw new PbError('E_INPUT', `"${d.name}" names a thing, found when a step uses {{${d.name}}}`, {
      possibleCause:
        'this may be because the name was read outside a step (a thing is found by the step that uses it)',
    });
  };
  // Found as a place is found: nothing is done to it. What the evaluator reads is not the `it` beside it.
  finds.set(fn, { ...a, ...(a.lex ? { target: undefined } : {}), word: word('in'), define: undefined });
  return fn;
}

/** Every text a phrase holds (its values, inputs, nested descriptions), for the names its templates read. */
function phraseStrings(x: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 8) return out;
  if (typeof x === 'string') {
    if (hasReference(x)) out.push(x);
  } else if (Array.isArray(x)) for (const v of x) phraseStrings(v, out, depth + 1);
  else if (x && typeof x === 'object')
    for (const v of Object.values(x as Record<string, unknown>)) phraseStrings(v, out, depth + 1);
  return out;
}

/** The names a phrase's templates read. */
export const namesRead = (a: StepAction): string[] => phraseStrings(a).flatMap(referenceRoots);

/**
 * Work out the given things among some names, before the phrase that reads them runs: `find` finds each and
 * gives it its name, in the scope that holds the definition, so the step and what is nested under it read
 * it as any named element from then on.
 */
export async function workOutGiven(
  names: string[],
  find: (a: StepAction) => Promise<unknown>,
): Promise<void> {
  for (const n of new Set(names)) {
    for (let s: Scope | undefined = data.scope; s; s = s.parent) {
      if (s.values.has(n)) break;
      const def = scopeDefinition(s, n);
      if (!def) continue;
      const f = finds.get(def.fn);
      if (!f || working.has(n)) break;
      working.add(n);
      try {
        await runInScope(s, () => find({ ...f, nameAs: { name: n } }));
        recordEvent({ type: 'definition', name: n, worked: true });
      } finally {
        working.delete(n);
      }
      break;
    }
  }
}
