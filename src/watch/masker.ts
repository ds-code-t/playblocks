// Known secrets (values saved under secret keys, secret sources) are masked in everything the watch
// and the change feed keep. The steps hand the masker over; this module knows no secret itself.
interface Masker {
  /** The text with every known secret masked. */
  mask(text: string): string;
  /** Type a text into a page, told whether it holds a known secret. */
  typed<T>(text: string, type: (secret: boolean) => Promise<T>): Promise<T>;
  /** A page's words as they may be kept: while a secret is typed, not how it begins. */
  withoutTyped<T>(value: T): T;
}

export let masker: Masker = {
  mask: (text) => text,
  typed: (_text, type) => type(false),
  withoutTyped: (value) => value,
};

/** Mask known secrets in what the watch and the change feed keep. */
export function setWatchMasker(m: Masker): void {
  masker = m;
}

/** The text with every known secret masked. */
export function masked(text: string): string {
  return masker.mask(text);
}

/** A page's words (a text, a list, a map) as a row keeps them: no known secret, whole or begun. */
export function words(value: unknown): unknown {
  const walk = (v: unknown): unknown =>
    typeof v === 'string'
      ? masked(v)
      : Array.isArray(v)
        ? v.map(walk)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v;
  return walk(masker.withoutTyped(value));
}
