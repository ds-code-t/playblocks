// What code works out is there wherever a line reads it. A line reads what it says without waiting, so what
// waits (a user's values, a value of the project's own by an async function) is worked out in front of what
// reads it, and is one value until that is done. One place for all that reads: a phrase, a condition, what a
// loop goes through, the name of who acts, the answer to a dialog.
import {
  currentScope,
  definitionsWait,
  globalDefinition,
  isNeverAsked,
  runMap,
  scopeDefinition,
  type Scope,
  treeValue,
  ValueMap,
  withDefinitionsReady,
} from '../data/index.ts';
import { lookFor, namesOf, referenceRoots, references, stopsAt } from '../template/index.ts';
import { callsWait, projectFunctions } from './functions.ts';
import { phraseStrings } from './itvalue.ts';
import { codeOfUsers, isOfUser } from './users.ts';

/** What is stored under a name, as it is written: nothing is worked out for it. */
function stored(name: string): unknown {
  for (let s: Scope | undefined = currentScope(); s; s = s.parent) {
    if (s.map.has(name)) return s.map.read(name);
    const given = scopeDefinition(s, name);
    if (given) return given.says;
  }
  return globalDefinition(name)?.says ?? (runMap().has(name) ? runMap().read(name) : treeValue(name));
}

/** What a reference reads, itself and through what is stored under the names it reads. */
interface Reads {
  names: Set<string>;
  /** It reads a user. */
  user?: true;
  /** It calls a function of the project's that has to be waited for, or may. */
  waits?: true;
}

function readBy(ref: string, into: Reads = { names: new Set() }): Reads {
  if (/\$USERS?\b/.test(ref)) into.user = true;
  if (callsWait(ref)) into.waits = true;
  const { names } = into;
  // However a name is written (backticks, accents, a hyphen), and those of a reference or a filter inside it.
  for (const name of new Set([...namesOf(ref), ...referenceRoots(`{{${ref}}}`)])) {
    if (names.has(name)) continue;
    names.add(name);
    const v = stored(name);
    const texts = phraseStrings(v instanceof ValueMap ? v.values() : v);
    for (const { raw } of texts.flatMap(references)) readBy(raw, into);
  }
  return into;
}

/**
 * Do what reads `said` (a phrase, a condition, a set, a text) without waiting, with what code works out of it
 * worked out before, and held until it is done.
 */
export async function withWorkedOut<T>(said: unknown, run: () => Promise<T>): Promise<T> {
  const refs = new Set(phraseStrings(said).flatMap((t) => references(t).map((r) => r.raw)));
  // What reads nothing, and a project whose values are all there at once, pay nothing.
  if (!refs.size) return run();
  const users = codeOfUsers();
  if (!users && !projectFunctions().size && !definitionsWait()) return run();
  const read = [...refs].map((ref) => ({ ref, ...readBy(ref) }));
  return withDefinitionsReady(async (ready) => {
    // Code that was never asked is, in the places the reference reads it, to know whether it waits.
    for (const { ref, names, waits } of read)
      while (waits || [...names].some((n) => isNeverAsked(n))) {
        const { def, uses } = stopsAt(ref);
        ready.ahead(uses);
        if (!def) break;
        await ready.settle([def]);
      }
    await ready.settle(read.flatMap((r) => [...r.names]));
    if (users)
      for (const { ref, user } of read)
        if (user) await lookFor(ref, false, (uses) => ready.hold(uses.filter((u) => isOfUser(u.def))));
    return run();
  });
}
