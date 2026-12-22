/**
 * Whether a name is said with `an`: by how it sounds, not how it is spelt (`an article`, `an hour`,
 * `a user`, `a unit`, `an unchecked box`). The one rule behind every message and every written line that
 * puts an article in front of a name it is given.
 */
export const takesAn = (name: string): boolean =>
  /^(?:[aeio]|hour|u(?!ni(?![dmn])|s[aeiu]|til|r[il]|u))/i.test(name);

/** A name with its article: `an article`, `a user`. */
export const withArticle = (name: string): string => `${takesAn(name) ? 'an' : 'a'} ${name}`;
