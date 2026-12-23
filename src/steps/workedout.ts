// What code works out is there wherever a line reads it. A line reads what it says without waiting, so what
// waits (a user's values, a value of the project's own by an async function) is worked out in front of what
// reads it, and is one value until that is done. One place for all that reads: a phrase, a condition, what a
// loop goes through, the name of who acts, the answer to a dialog.
import {
  currentScope,
  definitionsWait,
  globalDefinition,
  holdDefinitions,
  holdUsed,
  runMap,
  scopeDefinition,
  type Scope,
  treeValue,
  ValueMap,
} from '../data/index.ts';
import { lookFor, referenceRoots, references } from '../template/index.ts';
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

/**
 * Whether a reference reads a user, itself or through what is stored under the names it reads; the names it
 * comes to on the way are added to `names`.
 */
function readsUser(ref: string, names: Set<string>): boolean {
  let user = /\$USERS?\b/.test(ref);
  for (const name of referenceRoots(`{{${ref}}}`)) {
    if (names.has(name)) continue;
    names.add(name);
    const v = stored(name);
    const texts = phraseStrings(v instanceof ValueMap ? v.values() : v);
    for (const { raw } of texts.flatMap(references)) user = readsUser(raw, names) || user;
  }
  return user;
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
  if (!users && !definitionsWait()) return run();
  const names = new Set<string>();
  const ofUsers = [...refs].filter((ref) => readsUser(ref, names));
  const releases = [await holdDefinitions([...names])];
  try {
    if (users)
      for (const ref of ofUsers)
        await lookFor(ref, false, (uses) => releases.push(holdUsed(uses.filter((u) => isOfUser(u.def)))));
    return await run();
  } finally {
    for (const release of releases) release();
  }
}
