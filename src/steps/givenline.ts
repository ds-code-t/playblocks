// Given lines: `given "x" is <thing>` runs nothing. The name is a definition, worked out when a step
// first uses it: a value is given back, a thing is found where the line that uses it starts, on a page
// and in an app alike. In a test the name is that of the next step and of what is nested under it; on a
// live session, where nothing is nested, it is there for the lines after it until it is given anew.
import { data, defines, runInScope, type Scope, scopeDefinition } from '../data/index.ts';
import { seeksUnseen } from '../element-types/index.ts';
import { type Claim, isPlural, isValue } from '../lexicon/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { onlyReference, referenceRoots, resolve } from '../template/index.ts';
import type { DriverState } from './finder.ts';
import { listOf, type StepAction, word } from './grammar.ts';
import { phraseStrings } from './itvalue.ts';
import { namesHere, notThereYet } from './named.ts';
import { valueReadAs } from './readas.ts';
import { isMany } from './tally.ts';

/** A given thing, or a value that is made, found or read off a thing: how it is found when a step first uses its name. */
const finds = new WeakMap<object, { by: StepAction; value: boolean; text: string }>();
/** Given things being worked out now (a find that names itself does not loop). */
const working = new Set<string>();

/** The definition a given line makes: a value given back when used, or a thing found when used. */
export function givenDefinition(a: StepAction): () => unknown {
  const d = a.define!;
  if (d.value !== undefined) {
    const value = d.value;
    const fn = () => {
      recordEvent({ type: 'definition', name: d.name, worked: true });
      return a.readAs ? valueReadAs(a, value, resolve(value)) : value;
    };
    return Object.assign(fn, { says: value });
  }
  const fn = () => {
    throw new PbError('E_INPUT', `"${d.name}" names a thing, found when a step uses {{${d.name}}}`, {
      possibleCause:
        'this may be because the name was read outside a step (a thing is found by the step that uses it)',
    });
  };
  // Found as a place is found: nothing is done to it. What the evaluator reads is not the `it` beside it.
  // A value that is made, found or read off a thing is read then, and is what the name stands for, as
  // several things are, each kept.
  const query = a.lex?.query;
  const t = a.target;
  const value = !query
    ? !!t && (!!listOf(t) || (!('it' in t) && isMany(t)))
    : query.kind === 'list'
      ? query.by === 'and' || query.items.every(isValue)
      : isValue(query) || isPlural(query) || (query.kind === 'thing' && query.quant === 'every');
  finds.set(fn, {
    by: value
      ? { ...a, word: word('get'), define: undefined, given: true }
      : { ...a, ...(a.lex ? { target: undefined } : {}), word: word('in'), define: undefined },
    value,
    text: d.text,
  });
  return fn;
}

/** Give a name from here on, on its line and, on a live session, the lines after it. Given anew, it is worked out anew. */
export function givesName(a: StepAction): void {
  const names = namesHere();
  names.map.forget(a.define!.name);
  defines({ [a.define!.name]: givenDefinition(a) }, names);
}

/** The names a phrase's templates read. */
const namesRead = (a: StepAction): string[] => phraseStrings(a).flatMap(referenceRoots);

/** Whether a claim says that a thing is not there, or does not show. */
const ofAbsence = (c: Claim): boolean =>
  c.kind === 'all' || c.kind === 'any'
    ? c.items.some(ofAbsence)
    : c.kind === 'exists'
      ? !!c.not
      : c.kind === 'state' && seeksUnseen(c.not ? `not ${c.state}` : c.state);

/** The name of what may well not be there as a phrase begins: what it waits for, or says is not there. */
function mayBeGone(a: StepAction): string | undefined {
  const { subject, claim } = a.lex?.check ?? {};
  if (subject?.kind === 'value' && subject.quote === 'template' && !subject.vtype && ofAbsence(claim!))
    return referenceRoots(`{{${subject.text}}}`)[0];
  const t = a.word === word('wait for') && !listOf(a.target) ? a.target : undefined;
  const ref = t && 'text' in t && !t.category ? onlyReference(t.text) : undefined;
  return ref === undefined ? undefined : referenceRoots(`{{${ref}}}`)[0];
}

/** What working out a given name takes of where a line runs. */
interface GivenPlace {
  /** Find it where the line starts, or read its value; `once` looks and waits for nothing. */
  find(a: StepAction, once: boolean): Promise<unknown>;
  /** Where the line starts. */
  start(): DriverState;
}

/**
 * Work out what given lines named among what a phrase or a condition reads, before it is read: a thing
 * gets its name and a value is kept under it, in the scope that holds the definition, so the step and what is
 * nested under it read it as any name from then on.
 */
export async function workOutGiven(a: StepAction, p: GivenPlace): Promise<void> {
  const names = new Set(namesRead(a));
  const gone = names.size ? mayBeGone(a) : undefined;
  for (const n of names) {
    for (let s: Scope | undefined = data.scope; s; s = s.parent) {
      if (s.map.has(n)) break;
      const def = scopeDefinition(s, n);
      if (!def) continue;
      const f = finds.get(def.fn);
      if (!f || working.has(n)) break;
      const { by, value, text } = f;
      const at = s;
      working.add(n);
      try {
        await runInScope(at, async () => {
          try {
            if (value) at.set(n, await p.find(by, n === gone));
            else await p.find({ ...by, nameAs: { name: n } }, n === gone);
          } catch (e) {
            // The line says that it is not there, or waits until it is: it is looked for anew each time.
            if (n !== gone || !isGone(e)) throw e;
            notThereYet(n, text, by, p.start());
          }
        });
        recordEvent({ type: 'definition', name: n, worked: true });
      } finally {
        working.delete(n);
      }
      break;
    }
  }
}

/** Whether a failure says that a thing is not there. */
export const isGone = (e: unknown): boolean =>
  (e as PbError)?.code === 'E_NOT_FOUND' || (e as PbError)?.code === 'E_TIMEOUT';
