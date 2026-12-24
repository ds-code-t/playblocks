// Known secrets (values saved under secret keys, secret sources) are masked in everything the watch
// and the change feed keep. The steps hand the masker over; this module knows no secret itself.

/** A text with a secret in it on its way into a page, as the change feed tells of it. */
export interface Typing {
  /** Each secret: the text up to its end, and where in it it starts. */
  readonly secrets: { text: string; from: number }[];
  /** Whether a text tells how one of them begins. */
  tells(text: string): boolean;
  /** The page asked something meanwhile, so its answer may tell; and it has answered. */
  asked(): void;
  answered(): void;
  /** So many letters of each secret are words of the page's own; and it repeats what is typed. */
  own(letters: number[]): void;
  repeats(): void;
  /** What a field it was typed into holds now, however the page writes it; `all`: nothing else was typed there. */
  holds(text: string, all: boolean): void;
}

interface Masker {
  /** The text with every known secret masked. */
  mask(text: string): string;
  /** The text without one value nobody marked as a secret (what a password field holds). */
  without(text: string, value: string): string;
  /** Texts that stand in a row on a page, each without its part of a known secret they show together. */
  pieces(texts: string[]): string[];
  /** Type a text into a page, told of the known secrets in it, if any. */
  typed<T>(text: string, type: (typing?: Typing) => Promise<T>): Promise<T>;
  /** A page's words as they may be kept: while a secret is typed, not how it begins. */
  withoutTyped<T>(value: T): T;
  /**
   * Whether a text tells how the secret in `typed` from `from` on begins, `own` letters of it being
   * the page's own words. It runs in the tab too: it uses nothing outside its body.
   */
  begins(text: string, typed: string, from: number, own?: number): boolean;
  /**
   * How many of its first letters the same words held of a secret so far, this text's among them, where a text
   * says it again with more of them or fewer (`seen`). It runs in the tab too.
   */
  repeated(text: string, secret: string, seen: Map<string, number[]>): number[] | undefined;
  /** What an element of a page says, before it is masked: a known secret it writes letter by letter is found by it. */
  follow(text: string, element: string): void;
}

export let masker: Masker = {
  mask: (text) => text,
  without: (text) => text,
  pieces: (texts) => texts,
  typed: (_text, type) => type(),
  withoutTyped: (value) => value,
  begins: () => false,
  repeated: () => undefined,
  follow: () => {},
};

/** Mask known secrets in what the watch and the change feed keep. */
export function setWatchMasker(m: Masker): void {
  masker = m;
}

/** The text with every known secret masked. */
export function masked(text: string): string {
  return masker.mask(text);
}

/** A page's words (a text, a list, a map) as a row keeps them: no known secret, whole or begun, nor what `less` takes out. */
export function words(value: unknown, less = (text: string) => text): unknown {
  const walk = (v: unknown): unknown =>
    typeof v === 'string'
      ? less(masked(v))
      : Array.isArray(v)
        ? v.map(walk)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v;
  return walk(masker.withoutTyped(value));
}
