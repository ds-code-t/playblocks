// Known secrets (values saved under secret keys, secret sources) are masked in everything the watch
// and the change feed keep. The steps hand the masker over; this module knows no secret itself.
let masker: (text: string) => string = (s) => s;

/** Mask known secrets in what the watch and the change feed keep. */
export function setWatchMasker(fn: (text: string) => string): void {
  masker = fn;
}

/** The text with every known secret masked. */
export function masked(text: string): string {
  return masker(text);
}
