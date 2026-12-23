// What code works out is there wherever a line reads it. A line reads what it says without waiting, so what
// waits (a user's values, a value of the project's own by an async function) is worked out in front of what
// reads it, and is one value until that is done. One place for all that reads: a phrase, a condition, what a
// loop goes through, the name of who acts, the answer to a dialog.
import {
  currentScope,
  definitionsWait,
  globalDefinition,
  holdDefinition,
  holdDefinitions,
  holdUsed,
  isNeverAsked,
  runMap,
  scopeDefinition,
  type Scope,
  treeValue,
  ValueMap,
} from '../data/index.ts';
import { lookFor, referenceRoots, references, stopsAt } from '../template/index.ts';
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
  const read = [...refs].map((ref) => {
    const names = new Set<string>();
    return { ref, user: readsUser(ref, names), names: [...names] };
  });
  const releases: (() => void)[] = [];
  try {
    // Code that was never asked is, in the places the reference reads it, to know whether it waits.
    for (const { ref, names } of read)
      while (names.some((n) => isNeverAsked(n))) {
        const { def, release } = stopsAt(ref);
        releases.push(release);
        if (!def) break;
        releases.push(await holdDefinition(def));
      }
    releases.push(await holdDefinitions(read.flatMap((r) => r.names)));
    if (users)
      for (const { ref, user } of read)
        if (user)
          await lookFor(ref, false, (uses) => releases.push(holdUsed(uses.filter((u) => isOfUser(u.def)))));
    return await run();
  } finally {
    for (const release of releases) release();
  }
}
