// The way a verb is done, as a definition writes it: one line or several, each a step, or the usual by
// itself. The run and the check of a definition both read it here.

/** The lines of a way, each a step. */
export const linesOfWay = (way: string): string[] =>
  way
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/**
 * Whether a whole way is `usual`: a type, a variant, a tag or a profile leaves the verb to what comes after it,
 * PlayBlocks' own in the end. A verb of the project's own has none to leave it to, and among other lines it is
 * no step.
 */
export const isUsual = (way: string): boolean => /^(?:do the )?usual$/i.test(way.trim());
