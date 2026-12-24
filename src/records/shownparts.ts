// What the pages of one test made known of a secret in part: how it begins, where a page repeats it as it is
// typed, and the groups and cuts a field or an element shows it in. It is masked in what is that test's and
// nowhere else. Keys of one service begin alike: with `sec_live_` taken out of every test, all that is secret of
// another key would stand in clear beside it, and nobody would find that key once a later test tells of it. And a
// test that has no secret would lose words, styles and pictures to it.
import { type Begun, maskAll, maskedValues } from '../template/index.ts';
import type { StampedEvent } from './events.ts';
import { hashSecret, ToldSecrets, type ToldValues } from './told.ts';

export class ShownParts {
  readonly told = new ToldSecrets();
  /** How a value begins that this process knows itself: it is found in groups and between tags too. */
  readonly #begun = new Map<string, Begun>();

  learn(e: StampedEvent): void {
    this.told.add(e as Partial<ToldValues>);
    const { of, least } = (e.begun ?? {}) as { of?: string; least: number };
    if (of)
      for (const { value, anyCase } of maskedValues())
        if (hashSecret(value) === of)
          this.#begun.set(value, {
            value,
            anyCase,
            least: Math.min(least, this.#begun.get(value)?.least ?? least),
          });
  }

  /** A text of the test, its whole values masked by now, without these. */
  maskIn(text: string): string {
    return this.told.maskIn(this.#begun.size ? maskAll(text, [], [...this.#begun.values()]) : text);
  }
}
