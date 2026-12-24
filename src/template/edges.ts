// How much of a masked value a text shows at its ends. A page may write a key in parts that no mask of the
// whole finds: letter by letter into a field, with dots or any other signs for the letters still to come
// (`Kv7-ab••••`), in groups, from its end on, or going round in a ticker (`x9Z Kv7-ab`). At any moment such a
// text ends with how the value begins, or begins with how it ends, so it is asked for that alone, whatever it
// said before and with nobody following it.
//
// A word of the page's own may do so too (`item-12`, where a key is `item-12345`). In a picture a word covered too
// much costs little (`seen`). A text somebody reads loses such a part only where the text itself says that it is
// one (`said`): signs stand for the letters to come, or the rest of the value stands at its other end.
import { apartAt, bareIn, LETTER } from './apart.ts';
import { bareOf, knownApart, type Masked } from './masking.ts';

/** What a part of a value is looked for in: a picture, or a text somebody reads. */
type Telling = 'seen' | 'said';

/** The fewest letters that tell anything as a word by themselves, and how many do wherever they stand and in any case. */
const FEW = 3;
const SURE = 6;
/** The fewest of how a value ends: a page shows the last four of a card on purpose. */
const LAST = 5;
/** The most letters of a value that are looked for at one end of a text. */
const MOST = 2000;
/** Signs that stand for letters to come. */
const SIGNS = '[*_\\u00b7\\u2022\\u2219\\u25a0\\u25aa\\u25cb\\u25cf\\u25e6\\u2588\\u2591-\\u2593]{2}';
const TO_COME = new RegExp(`^\\s?${SIGNS}`);
const ANY_TO_COME = new RegExp(SIGNS);

interface Form extends Masked {
  /** Its letters and digits alone, in small letters, and in the case it has. */
  letters: string;
  cased: string;
  /** It may stand in groups (`knownApart`). */
  apart: boolean;
}

/** Where a text shows a part of a value: from, up to, and which value; `ends`: it is how that ends. */
interface EdgePart {
  from: number;
  to: number;
  value: string;
  ends?: true;
}
type Between = [from: number, to: number];

/** A text's letters and digits alone, in the case they have. */
export const casedOf = (text: string): string => text.replace(/[^\p{L}\p{N}]+/gu, '');

/** The parts of these values at the ends of a text; the whole of one is no part. */
export function edgesOf(values: readonly Masked[]): (text: string, telling: Telling) => EdgePart[] {
  const starts = new Map<string, Form[]>();
  const ends = new Map<string, Form[]>();
  /** The values with these two letters side by side, and where: one that goes round is cut between them. */
  const cuts = new Map<string, { form: Form; at: number }[]>();
  let most = 0;
  const put = <T>(by: Map<string, T[]>, key: string, one: T) => {
    const like = by.get(key);
    if (like) like.push(one);
    else by.set(key, [one]);
  };
  for (const { value, anyCase, part } of values) {
    const letters = bareOf(value);
    // A piece of a value tells nothing in pieces of its own.
    if (part || letters.length <= FEW) continue;
    const form = { value, anyCase, letters, cased: casedOf(value), apart: knownApart(letters) };
    put(starts, letters.slice(0, FEW), form);
    put(ends, letters.slice(-FEW), form);
    most = Math.max(most, Math.min(MOST, letters.length));
    if (form.apart && letters.length <= MOST)
      for (let at = 1; at < letters.length; at++) put(cuts, letters.slice(at - 1, at + 1), { form, at });
  }
  /** So much of a text's end is looked at: letters in groups, and a sign for each that is still to come. */
  const room = most * 4 + 40;

  /** Whether a part of a text, from one of its letters to another, is written as the value has it, or in groups. */
  const asWritten = (
    form: Form,
    text: string,
    letters: ReturnType<typeof bareIn>,
    at: Between,
    first: boolean,
  ) => {
    const part = text.slice(letters.at[at[0]], letters.at[at[1] - 1]! + 1);
    const said = casedOf(part);
    const own = first ? form.cased.startsWith(said) : form.cased.endsWith(said);
    if (!own && !form.anyCase && !(form.apart && said.length >= SURE)) return false;
    const [value, looked] = [form.value.toLowerCase(), part.toLowerCase()];
    if (first ? value.startsWith(looked) : value.endsWith(looked)) return true;
    return form.apart && !!apartAt(text, letters, ...at);
  };

  /** How a value begins at the end of a text (`first`), or how one ends at its beginning. */
  const oneEnd = (text: string, telling: Telling, first: boolean): EdgePart[] => {
    const base = first ? Math.max(0, text.length - room) : 0;
    const looked = first ? text.slice(base) : text.slice(0, room);
    if (telling === 'said' && !ANY_TO_COME.test(looked)) return [];
    const letters = bareIn(looked);
    const all = letters.letters.length;
    const by = first ? starts : ends;
    for (let many = Math.min(all, most); many >= (first ? FEW : LAST); many--) {
      const at: Between = first ? [all - many, all] : [0, many];
      const said = letters.letters.slice(...at);
      for (const form of by.get(first ? said.slice(0, FEW) : said.slice(-FEW)) ?? []) {
        if (first ? !form.letters.startsWith(said) : !form.letters.endsWith(said)) continue;
        if (!asWritten(form, looked, letters, at, first)) continue;
        if (many === form.letters.length) return [];
        const [from, to] = [letters.at[at[0]]!, letters.at[at[1] - 1]! + 1];
        const beside = first ? looked[from - 1] : looked[to];
        if (many < SURE && beside && LETTER.test(beside)) continue;
        if (telling === 'said' && !TO_COME.test(looked.slice(to))) continue;
        return [{ from: base + from, to: base + to, value: form.value, ...(first ? {} : { ends: true }) }];
      }
    }
    return [];
  };

  /** A value that goes round in a text: how it ends at the text's beginning, and how it begins at its end. */
  const round = (text: string): EdgePart[] => {
    const first = /[\p{L}\p{N}]/u.exec(text)?.[0].toLowerCase();
    const last = first && /[\p{L}\p{N}](?=[^\p{L}\p{N}]{0,40}$)/u.exec(text.slice(-42))?.[0].toLowerCase();
    const mayBe = last && cuts.get(last + first);
    if (!mayBe) return [];
    const letters = bareIn(text);
    const said = letters.letters;
    for (const { form, at } of mayBe) {
      const many = form.letters.length;
      if (
        said.length < many ||
        !said.startsWith(form.letters.slice(at)) ||
        !said.endsWith(form.letters.slice(0, at))
      )
        continue;
      const [head, tail] = [
        apartAt(text, letters, 0, many - at),
        apartAt(text, letters, said.length - at, said.length),
      ];
      const { value } = form;
      if (head && tail)
        return [
          { from: head[0], to: head[1], value, ends: true },
          { from: tail[0], to: tail[1], value },
        ];
    }
    return [];
  };

  return (text, telling) => {
    if (!most || text.length < FEW) return [];
    const parts = round(text);
    if (parts.length) return parts;
    return [...(telling === 'seen' ? oneEnd(text, telling, false) : []), ...oneEnd(text, telling, true)];
  };
}
