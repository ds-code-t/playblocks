// Given lines: `given "x" is <thing>` runs nothing. The name is a definition, worked out when a step
// first uses it: a value is given back, a thing is found where the line that uses it starts, on a page
// and in an app alike. In a test the name is that of the next step and of what is nested under it; on a
// live session, where nothing is nested, it is there for the lines after it until it is given anew.
import { data, defines, runInScope, type Scope, scopeDefinition } from '../data/index.ts';
import { seeksUnseen } from '../element-types/index.ts';
import { type Claim, isPlural, isValue, type Operand } from '../lexicon/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { hasReference, onlyReference, referenceRoots, resolve } from '../template/index.ts';
import { element } from './bind.ts';
import type { DriverState } from './finder.ts';
import { isCheck, listOf, type StepAction, word } from './grammar.ts';
import { inOwnWords, nameAlone, whetherThere } from './inownwords.ts';
import { phraseStrings } from './itvalue.ts';
import { isAwaited, namesHere, notThereYet, referenceOf } from './named.ts';
import { valueReadAs } from './readas.ts';
import { isMany } from './tally.ts';

/** What a given line named that is found: how, when a step first uses its name. */
interface Found {
  by: StepAction;
  /** The name stands for what is read then: a value, or a list of several things, each kept. */
  value: boolean;
  /** It needs what it names: a value made, found or read off a thing, and so many of them. */
  needs: boolean;
  /** What the line names, as the evaluator reads it. */
  of: Operand;
  text: string;
}
const finds = new WeakMap<object, Found>();
/** Given things being worked out now (a find that names itself does not loop). */
const working = new Set<string>();

/** The definition a given line makes: a value given back when used, or a thing found when used. */
export function givenDefinition(a: StepAction): () => unknown {
  const d = a.define!;
  if (d.value !== undefined) {
    const value = d.value;
    // A reference on its own is what it names, a map or a list whole; what nothing gives stays as it is written.
    const names = typeof value === 'string' ? onlyReference(value) : undefined;
    const itself = names !== undefined && !referenceRoots(value).includes(d.name);
    const fn = () => {
      recordEvent({ type: 'definition', name: d.name, worked: true });
      if (a.readAs) return valueReadAs(a, value, resolve(value));
      return itself ? resolve(value) : value;
    };
    return Object.assign(fn, { says: value });
  }
  const fn = () => {
    throw new PbError('E_INPUT', `"${d.name}" names a thing, found when a step uses {{${d.name}}}`, {
      possibleCause: `this may be because the name was read outside a step: a thing is found by the step that uses it, and a run is handed it by its name (passing "${d.name}" set to {{${d.name}}})`,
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
  const needs = saysHowMany(d.of!) || isRead(d.of!);
  finds.set(fn, {
    by: value
      ? { ...a, word: word('get'), whole: true, define: undefined, given: true }
      : { ...a, ...(a.lex ? { target: undefined } : {}), word: word('in'), define: undefined },
    value,
    needs,
    of: d.of!,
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

/**
 * The names a phrase reads, by its templates (what `insert … into {{x}}` goes into stands in its reading alone),
 * and by what it changes a part of (`insert … into "x"`, `set "x.p" to …`).
 */
const namesRead = (a: StepAction): string[] => {
  const { saveAs, saveHow } = a;
  const into = saveHow?.mode === 'insert' || saveHow?.mode === 'set' ? saveAs : undefined;
  const changed = into === undefined || hasReference(into) ? [] : referenceRoots(`{{${into}}}`);
  const whole = saveHow?.mode === 'set' && changed[0] === into;
  return [...phraseStrings(a).flatMap(referenceRoots), ...(whole ? [] : changed)];
};

/** Whether a value, or a list of them alone, is what a line names: it is made, found or read off a thing. */
const isRead = (o: Operand): boolean => (o.kind === 'list' ? o.items.every(isValue) : isValue(o));

/** How a given line finds what a name stands for here; undefined for a name that something was saved under. */
function givenBy(name: string): Found | undefined {
  for (let s: Scope | undefined = data.scope; s; s = s.parent) {
    const def = scopeDefinition(s, name);
    if (def) return finds.get(def.fn);
    if (s.map.has(name)) return undefined;
  }
  return undefined;
}

/** Whether what is named is so many things, which fewer are not. */
const saysHowMany = (o: Operand): boolean =>
  o.kind === 'thing' && (o.count !== undefined || o.position?.to !== undefined);

/** Whether a claim says that a thing is not there, or does not show. */
const ofAbsence = (c: Claim): boolean =>
  c.kind === 'all' || c.kind === 'any'
    ? c.items.some(ofAbsence)
    : c.kind === 'exists'
      ? !!c.not
      : c.kind === 'state' && seeksUnseen(c.not ? `not ${c.state}` : c.state);

/** The name whose own thing a phrase waits for. */
function waitedFor(a: StepAction): string | undefined {
  const t = a.word === word('wait for') && !listOf(a.target) ? a.target : undefined;
  const ref = t && 'text' in t && !t.category ? onlyReference(t.text) : undefined;
  return ref === undefined ? undefined : referenceRoots(`{{${ref}}}`)[0];
}

/** The name that a check says is not there. */
function saidGone(a: StepAction): string | undefined {
  const { subject, claim } = a.lex?.check ?? {};
  return subject?.kind === 'value' && subject.quote === 'template' && !subject.vtype && ofAbsence(claim!)
    ? referenceRoots(`{{${subject.text}}}`)[0]
    : undefined;
}

/** What working out a given name takes of where a line runs. */
interface GivenPlace {
  /** Find it where the line starts, or read its value; `once` looks and waits for nothing. */
  find(a: StepAction, once: boolean): Promise<unknown>;
  /** Where the line starts. */
  start(): DriverState;
  /** A context in front has led the line somewhere else. */
  led: boolean;
}

/** A phrase as it is done once the names it reads are worked out. */
interface WorkedOut {
  a: StepAction;
  /** It is done where the line starts, in the own words of what a given line named. */
  fromStart?: true;
}

/**
 * Work out what given lines named among what a phrase or a condition reads, before it is read: a thing
 * gets its name and a value is kept under it, in the scope that holds the definition, so the step and what is
 * nested under it read it as any name from then on. A wait for several things, or for a value, is for them by
 * their own words, and so is a check or a condition (`asks`) on what is not there: a thing is not there, and a
 * value that nothing gives stops the test.
 */
export async function workOutGiven(a: StepAction, p: GivenPlace, asks = false): Promise<WorkedOut> {
  const alone = nameAlone(a);
  const thing = alone && givenBy(alone);
  // What stands on its own is there or not, whatever its words say (`if {{x}}` of a button that says Off).
  if (thing && !isRead(thing.of)) a = whetherThere(a, alone);
  let done: WorkedOut = { a };
  const names = new Set(namesRead(a));
  const waited = names.size ? waitedFor(a) : undefined;
  const gone = names.size ? (waited ?? saidGone(a)) : undefined;
  const checks = asks || isCheck(a);
  const onIt = isCheck(a) || a.word === word('in') ? undefined : referenceOf(a.target);
  for (const n of names) {
    for (let s: Scope | undefined = data.scope; s; s = s.parent) {
      // One that was not there as it was last asked for is looked for anew.
      if (s.map.has(n) && !isAwaited(s.map.read(n))) break;
      const def = scopeDefinition(s, n);
      if (!def) continue;
      const f = finds.get(def.fn);
      if (!f || working.has(n)) break;
      const { by, value, needs, of, text } = f;
      if (value && n === waited) {
        done = { a: { ...a, target: undefined, ...element(of) }, fromStart: true };
        break;
      }
      const at = s;
      if (at.map.has(n)) at.map.forget(n);
      working.add(n);
      try {
        await runInScope(at, async () => {
          // Asked about in its own words, else looked for anew by them wherever the phrase names it. That
          // none of several is there is so of the name, whatever word says how many of them are meant.
          const later = () => {
            const none = n === gone && of.kind === 'thing';
            const own = checks && !none ? inOwnWords(done.a, n, of) : undefined;
            if (own && (own.alone || !p.led)) done = own.alone ? { a: own.a, fromStart: true } : { a: own.a };
            else notThereYet(n, text, value || !by.target ? { of, k: 0 } : by.target, p.start());
          };
          try {
            const got = await p.find(value ? by : { ...by, nameAs: { name: n } }, n === gone);
            const none = Array.isArray(got) && !got.length;
            // An action does nothing on any of none, and a check could ask nothing about it.
            if (none && onIt === n)
              done = { a: { ...a, target: undefined, ...element(of) }, fromStart: true };
            else if (none && checks) later();
            else if (value) at.set(n, got);
          } catch (e) {
            // The line says that it is not there, waits until it is, or asks.
            if (!isGone(e) || (n !== gone && (!asks || needs))) throw e;
            later();
          }
        });
        recordEvent({ type: 'definition', name: n, worked: true });
      } finally {
        working.delete(n);
      }
      break;
    }
  }
  return done;
}

/** Whether a failure says that a thing is not there. */
const isGone = (e: unknown): boolean =>
  (e as PbError)?.code === 'E_NOT_FOUND' || (e as PbError)?.code === 'E_TIMEOUT';
