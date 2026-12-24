// The template functions a project defines (`define('template function', 'fee', { inputs, gives, run })`),
// called as $fee(...) inside {{ }}. What one takes is said as a flow says its inputs, and what is handed
// in and what comes back are read as those kinds: a value that is none stops the step, naming the
// function and the input. Its code is imported when a run first needs it; a tool reads it and never
// runs it.
import { AsyncDefinitionNeeded, type Inputs, toJson, useCall } from '../data/index.ts';
import { standsFor } from '../lexicon/index.ts';
import { ofProfiles, PbError } from '../registry/index.ts';
import { useProjectFunctions } from '../template/index.ts';
import { errorThrown, tellThrown } from './adderror.ts';
import { liveCode } from './definitioncode.ts';
import type { HeldDefinition } from './profilefiles.ts';

/** What a function says of itself: what it takes, in order, and the kind of value it gives back. */
export interface FunctionSays {
  about?: string;
  inputs?: Inputs;
  gives?: string;
}

/** What is wrong with a template function's definition, beside its parts; nothing when it is right. */
export function functionProblem(key: string, parts: Record<string, unknown> | 'off'): string | undefined {
  if (!/^[A-Za-z_]\w*$/.test(key))
    return `"${key}" is no name of a function: letters, digits and _, as a template calls it ($fee(...))`;
  if (parts === 'off') return undefined;
  for (const [name, i] of Object.entries((parts.inputs ?? {}) as Record<string, unknown>)) {
    if (!/^[A-Za-z_]\w*$/.test(name)) return `"${name}" is no name of an input: letters, digits and _`;
    const { kind, help, default: _d, ...more } = (i ?? {}) as Record<string, unknown>;
    const [odd] = Object.keys(more);
    if (odd) return `its input "${name}" has no "${odd}" (it takes kind, help, default)`;
    if (typeof kind !== 'string' || !kind.trim())
      return `its input "${name}" says no kind: { kind: 'text' }, or 'data' for any value`;
    if (help !== undefined && typeof help !== 'string') return `the help of its input "${name}" is text`;
  }
  return undefined;
}

/**
 * What reads a value as the kind a definition says (the grammar's one reader of a kind, which reads this module
 * too); `named`: a text may be the name of a thing.
 */
type AsKind = (v: unknown, kind: string, says: string, named?: boolean) => unknown;
let asKind: AsKind = (v) => v;
export function onCall(read: AsKind): void {
  asKind = read;
}

/** The functions the profiles in force define, by name: what each says of itself, and how a template calls it. */
const inForce = ofProfiles('template function', (defs: readonly HeldDefinition[]) => {
  const on = defs.flatMap((h) => (h.parts ? [{ h, says: h.parts as FunctionSays }] : []));
  return {
    says: new Map(on.map(({ h, says }) => [h.key, says])),
    called: Object.fromEntries(on.map(({ h, says }) => [h.key, callOf(h, says)])),
    ids: new Map(on.map(({ h }) => [h.key, idOf(h)])),
  };
});
export const projectFunctions = (): ReadonlyMap<string, FunctionSays> => inForce().says;
useProjectFunctions(() => inForce().called);

/** Whether what a function gives has to be waited for, by its code: the first call tells, and each after it. */
const waits = new Map<string, boolean>();
/** A number for each live object that a function was given (a page), which JSON has no way of writing. */
const objects = new WeakMap<object, number>();
let objectSeq = 0;
/** What a call was given, as text that tells it from any other. */
function givenAs(given: Record<string, unknown>): string {
  try {
    return toJson(given)!;
  } catch {
    const said = (v: unknown): string => {
      if (v === null || typeof v !== 'object') return `${typeof v} ${String(v)}`;
      if (!objects.has(v)) objects.set(v, ++objectSeq);
      return `#${objects.get(v)}`;
    };
    return Object.values(given).map(said).join();
  }
}
/** Which function a definition is, whatever profile it is read in. */
const idOf = (h: HeldDefinition): string => `${h.own.path} ${h.key}`;
/** Whether a reference calls a function that has to be waited for, or may: one nothing called yet. */
export function callsWait(ref: string): boolean {
  const { ids } = inForce();
  return [...ref.matchAll(/\$(\w+)/g)].some(([, name]) => {
    const id = ids.get(name!);
    return id !== undefined && waits.get(id) !== false;
  });
}

function callOf(h: HeldDefinition, { inputs = {}, gives }: FunctionSays): (...args: unknown[]) => unknown {
  const run = liveCode(h, 'run') as (given: Record<string, unknown>) => unknown;
  const said = `$${h.key}`;
  const names = Object.keys(inputs);
  return (...args) => {
    if (args.length > names.length)
      throw new PbError(
        'E_INPUT',
        `${said} takes ${names.length ? `${names.length} (${names.join(', ')})` : 'nothing'}, and this call gives ${args.length}`,
      );
    const given = Object.fromEntries(
      names.map((name, i) => {
        const { kind, default: other } = inputs[name];
        const v = args[i] ?? other;
        // One that may be left out, as a flow's: it is nothing then.
        if (v === null && other === null) return [name, null];
        // One of any kind comes as what it stands for (a date its text), one of a kind as a value of it.
        if (kind.trim() === 'data') {
          if (v !== undefined) return [name, Array.isArray(v) ? v.map(standsFor) : standsFor(v)];
          throw new PbError('E_INPUT', `the ${name} of ${said} is any value, and this is nothing`, {
            possibleCause:
              'this may be because the call leaves it out, or because what it names there has no value; one that may be left out says a default',
          });
        }
        return [name, asKind(v, kind, `the ${name} of ${said} is`)];
      }),
    );
    const failed = (thrown: unknown): never => {
      // Code that is not here yet is waited for.
      if (thrown instanceof AsyncDefinitionNeeded) throw thrown;
      const e = errorThrown(thrown);
      tellThrown(e, `the function ${said}`);
      throw e;
    };
    const read = (v: unknown) => (gives === undefined ? v : asKind(v, gives, `${said} gives`, true));
    return useCall(
      `${said}()`,
      () => `${idOf(h)} ${givenAs(given)}`,
      () => {
        let out: unknown;
        try {
          out = run(given);
        } catch (e) {
          failed(e);
        }
        waits.set(idOf(h), out instanceof Promise);
        return out instanceof Promise ? out.then(read, failed) : read(out);
      },
    );
  };
}
