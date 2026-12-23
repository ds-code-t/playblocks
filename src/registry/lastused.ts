// Things that cost much to make and much to keep, by their key: the ones used last stay, and any other is
// made again when it is asked for.

export class LastUsed<V> {
  readonly #most: number;
  readonly #kept = new Map<string, V>();
  constructor(most: number) {
    this.#most = most;
  }

  /** The one of a key, made when it is not kept. */
  get(key: string, make: () => V): V {
    const had = this.#kept.get(key);
    const v = had ?? make();
    this.#kept.delete(key);
    this.#kept.set(key, v);
    if (this.#kept.size > this.#most) this.#kept.delete(this.#kept.keys().next().value!);
    return v;
  }

  get size(): number {
    return this.#kept.size;
  }
}
