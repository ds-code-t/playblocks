// What the profiles in force define, as the modules that use it read it. The definitions in force are one
// set for the whole process, and blocks of two profiles at once take turns with it: each puts its own there,
// and at any wait of the one the other may put its own. So a module is never handed what it uses: it says
// what it makes of the definitions of a kind (`ofProfiles`), and whoever reads that has the profile of the
// block it stands in put in force first, by this one way, whatever the kind.

/** A definition of the profiles in force, as who uses its kind reads it. */
export interface ProfileDefinition<Parts = Record<string, unknown>> {
  readonly kind: string;
  readonly key: string;
  /** None: it is switched off. */
  readonly parts?: Parts;
  readonly own?: { readonly file: string };
}

let here: readonly ProfileDefinition[] = [];
let ask = (): void => {};

/** Who puts the profile of the place that reads in force (the steps module, which knows the profiles). */
export function onProfileRead(putInForce: () => void): void {
  ask = putInForce;
}

/** Put these definitions in force in place of the ones before, the innermost of each name. */
export function putDefinitions(defs: readonly ProfileDefinition[]): void {
  here = defs;
}

/** The definitions in force where this is asked: the same list for as long as they are the same. */
export function definitionsInForce(): readonly ProfileDefinition[] {
  ask();
  return here;
}

/**
 * What is made of the definitions of a kind: those in force where it is read, made once for each list of
 * them. After a wait it is read again: what stood there before may be another block's.
 */
export function ofProfiles<D extends ProfileDefinition<unknown>, T>(
  kind: string,
  make: (defs: readonly D[]) => T,
): () => T {
  const made = new WeakMap<readonly ProfileDefinition[], { it: T }>();
  return () => {
    const defs = definitionsInForce();
    let had = made.get(defs);
    if (!had) {
      had = { it: make(defs.filter((d) => d.kind === kind) as unknown as D[]) };
      made.set(defs, had);
    }
    return had.it;
  };
}
