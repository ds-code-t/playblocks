// A secret on its way into a page. A mask looks for the whole value, and while a secret is typed the
// page holds its beginnings, one letter more at each key: a page that repeats what is typed shows
// them, logs them and sends them, and a server's answer to an early key may come long after the last.
// Two things keep them out of what a run keeps:
//
// - For as long as a secret is typed, and until the page has answered what it asked meanwhile, nothing
//   a page says that tells how it begins is kept: the change log notes no such text (the change feed),
//   no picture is looked at (the bell), and an event or a row of the watch says `[redacted]`.
// - A page seen to repeat a secret, in what it shows (the change feed's observer) or in what it says (its
//   console, its errors, its addresses), may do so again, and nothing tells how much later (a timer).
//   So it is followed for as long as the test runs, and from the moment it is seen, how the secret
//   begins is masked by value too, wherever the secret is.
//
// A page may also write a secret the test knows letter by letter by itself, with nobody typing it (a key that
// comes as if it were typed, a code read out). That is found out by what the page says of it, once it has said
// enough to tell it from words of its own (`followKnown`).
//
// Of a text typed in plain that only a later line says is a secret nothing was kept out meanwhile. So what the
// run kept of its pages from its first letter on is heard again as the test ends (`hearAgain`): where it holds a
// beginning, in the field or in what the page says, how the secret begins is masked in all of that too.
//
// And a page may write a secret its own way in the very field it is typed into: in capitals, in groups
// of four (a licence key, a voucher, an IBAN), cut short. What that field holds is the secret all the
// same, so the text it was made into is masked by value too, there and wherever else it stands. A long
// one with a digit in it (`knownApart`) is known by its letters and digits in any text, typed or not: a page
// that takes a card or a key, or was made for whoever has it, says it in groups or in capitals.
import { getTestScope } from '../data/index.ts';
import {
  bareOf,
  type Begun,
  decoded,
  holdsValue,
  knownApart,
  LEAST_APART,
  type Masked,
  maskAll,
} from './masking.ts';
import { casedOf, edgesOf } from './edges.ts';
import { fieldsTogether } from './pieces.ts';
import {
  maskAs,
  maskBeginnings,
  maskedBeginnings,
  maskedValues,
  maskEndings,
  maskStamp,
  onSecret,
} from './resolve.ts';

/** A page still answers the last key this long after it, when it asked nothing (ms). */
const TAIL_MS = 300;

/** A secret in a text being typed: the text up to its end, and where in it it starts. */
interface TypedSecret {
  text: string;
  from: number;
}

/** A text with a secret in it on its way into a page, as the page's change feed follows it. */
interface Typing {
  readonly secrets: TypedSecret[];
  /** Whether a text tells how one of its secrets begins, whenever it is asked. */
  tells(text: string): boolean;
  /** The page asked something meanwhile: its answer may tell, until `answered`. */
  asked(): void;
  answered(): void;
  /** So many letters of each secret's beginning are words of the page's own, before the first is typed. */
  own(letters: number[]): void;
  /**
   * The page repeats what is typed: how each secret begins is masked from now on, past the words of its
   * own (`Password` in front of `Password123`).
   */
  repeats(): void;
  /** What a field it was typed into holds now, each time that is another text; `all`: nothing else was typed there. */
  holds(text: string, all: boolean): void;
}

/** The secrets a page may still tell of, and until when; `half` while the letters go in. */
const typing = new Set<TypedSecret & { until: number; half: boolean }>();

/** A secret typed into a page of the test running, followed in what its page says until it is seen repeated. */
interface Followed {
  value: string;
  owner?: object;
  own: number;
  /** The words that held letters of it, and how many each time (`repeated`). */
  seen: Map<string, number[]>;
}
const followed = new Map<string, Followed>();

/** The page repeats a secret: how it begins is masked by value from now on, `before` in the pictures taken until now too. */
function repeats(f: Followed, before = false): void {
  followed.delete(f.value);
  maskBeginnings(f.value, Math.max(3, f.own + 1), f.owner, before);
}

/** A text on its way into a page: from when, and until when (the page's answer to the last key too). */
interface TypedText {
  at: number;
  until: number;
  owner?: object;
}
/** What the running test typed so far (outside a test: this process): a later line may say that it, or a part of it, is a secret. */
const typedSoFar = new Map<string, TypedText>();
/** How many of those are kept, the last ones. */
const TYPED_MAX = 2000;
/** Those that a line kept secret since. */
const late = new Map<string, TypedText>();
onSecret((values, part) => {
  for (const value of part ? [] : values)
    for (const [text, typed] of typedSoFar)
      if (!typedSecrets.has(value) && text.includes(value) && !late.has(value)) late.set(value, typed);
});

/** Each text in a value that a run keeps. */
const textsIn = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(textsIn) : [];

/**
 * What a run kept of the test's pages, each with when it was said, heard again where a line kept secret what was
 * typed in plain before it. How it begins is masked, in what was kept before as well, where anything said it
 * while the letters went in (a page that was read then, the page's console), or the page repeats it later. The
 * words the page had before stay, however the secret begins.
 */
export function hearAgain(said: () => Iterable<[at: number, said: unknown]>): void {
  if (!late.size) return;
  const all = [...said()].flatMap(([at, words]) => textsIn(words).map((text) => ({ at, text })));
  for (const [value, { at, until, owner }] of late) {
    const f: Followed = { value, owner, own: 0, seen: new Map() };
    for (const t of all) if (t.at < at) f.own = Math.max(f.own, begunIn(t.text, value));
    const least = Math.max(3, f.own + 1);
    const again = all.filter(
      (t) =>
        t.at >= at && ((t.at <= until && begunIn(t.text, value) >= least) || repeated(t.text, value, f.seen)),
    );
    if (again.length) repeats(f, true);
  }
  late.clear();
}

/** How many of a secret's first letters stand somewhere in a text, the whole of it left out. */
function begunIn(text: string, value: string): number {
  const secret = value.toLowerCase();
  const rest = text.toLowerCase().split(secret).join(' ');
  let n = 0;
  while (n < secret.length && rest.includes(secret.slice(0, n + 1))) n++;
  return n;
}

/** A page's words (a console line, an error, an address): whether one says a typed secret again, a letter longer. */
function follow(text: string): void {
  for (const f of followed.values()) if (repeated(text, f.value, f.seen)) repeats(f);
}

/** How many letters a secret nobody typed is followed from: so many of a shorter one are in words of the page's own. */
const KNOWN = 6;
/** Those the test knows that no page was seen to write letter by letter, by its masks as they are now. */
let known:
  | {
      stamp: number;
      owner?: object;
      /** Each by its first three letters, those written from their end on apart. */
      all: { way: Way; ends: boolean; by: Map<string, Sought[]> }[];
      edges: ReturnType<typeof edgesOf>;
    }
  | undefined;
/** A value is looked for as it is written, a long one by its letters and digits alone too (`knownApart`). */
type Way = 'written' | 'apart';
interface Sought {
  value: string;
  /** Its letters, in small letters, as they are looked for. */
  as: string;
}
/** Those whose endings are masked too, since a page writes them from their end on, or lets them go round. */
const ended = new Set<string>();
/** A text from its end on. */
const turned = (text: string): string => [...text].reverse().join('');
/** The words that held letters of each in one element, and how many each time. */
const knownSeen = new Map<string, Map<string, number[]>>();
/** What each element that says one thing after the other said last, for a secret the test knows only later. */
const lately = new Map<string, string[]>();
/** So many of an element's texts, of so many elements, so many letters of each. */
const LATELY = { texts: 12, elements: 300, letters: 300 };

/**
 * What an element of a page says, or its console, or an address it asks, before it is masked: a secret the test
 * knows that the page writes letter by letter by itself. It is told by three different beginnings behind the same
 * words of that element, the longest of them the whole of it, or six letters with a digit among them; or by two
 * such long ones, more than half of it. Fewer, or a word, may be the page's own (`Welcome`, of `Welcome1`), and so
 * may be what each row of a list says (`item-1`, `item-12`). One look is enough where the text itself says that it
 * is a part (`edgesOf`: dots for the letters to come, a key that goes round). So is one told that is written from
 * its end on. From then on how it begins is masked too, in what was kept before as well. A long one is told by its
 * letters and digits, since a page may write it in groups or in capitals; one it says whole so is that secret at
 * once (`pageSays`).
 */
export function followKnown(written: string, element: string): void {
  // An address writes a space between two groups as `%20`.
  const text = decoded(written);
  const texts = lately.get(element) ?? [];
  const last = text.slice(0, LATELY.letters);
  if (texts.at(-1) !== last) {
    // One that says something new stands behind those that said nothing since.
    lately.delete(element);
    lately.set(element, [...texts, last].slice(-LATELY.texts));
    if (lately.size > LATELY.elements) lately.delete(lately.keys().next().value!);
  }
  pageSays(() => text);
  followIn(text, element);
}

/** The same of what each element said last: a test may come to know a secret only after a page wrote it. */
export function followAgain(): void {
  for (const [element, texts] of lately)
    for (const text of texts) {
      pageSays(() => text);
      if (texts.length > 1) followIn(text, element);
    }
}

/**
 * How many of a value's first letters an element said so far, each number once, where most of them stand behind the
 * same words: what stands behind them may be other signs each time (dots for those to come, a cursor, any letters).
 */
function begunHere(text: string, letters: string, seen: Map<string, number[]>): number[] {
  let most = 0;
  let at = 0;
  for (let i = text.indexOf(letters[0]!); i >= 0; i = text.indexOf(letters[0]!, i + 1)) {
    let n = 1;
    while (n < letters.length && text[i + n] === letters[n]) n++;
    if (n > most) [most, at] = [n, i];
  }
  const front = text.slice(0, at).replace(/\d+/g, '0');
  const had = seen.get(front) ?? [];
  if (most && !had.includes(most)) seen.set(front, [...had, most]);
  return seen.get(front) ?? [];
}

function followIn(text: string, element: string): void {
  if (known?.stamp !== maskStamp()) {
    const owner = getTestScope();
    if (known?.owner !== owner) knownSeen.clear();
    const begun = new Set(maskedBeginnings().map((m) => m.value));
    const values = maskedValues().filter(({ value, part }) => value.length >= KNOWN && !part);
    const ways: Way[] = ['written', 'apart'];
    const all = [false, true].flatMap((ends) =>
      ways.map((way) => ({ way, ends, by: new Map<string, Sought[]>() })),
    );
    for (const { value } of values) {
      const letters = bareOf(value);
      for (const { way, ends, by } of all) {
        if ((ends ? ended : begun).has(value) || (way === 'apart' && !knownApart(letters))) continue;
        const as = way === 'apart' ? letters : value.toLowerCase();
        const one = { value, as: ends ? turned(as) : as };
        const like = by.get(one.as.slice(0, 3));
        if (like) like.push(one);
        else by.set(one.as.slice(0, 3), [one]);
      }
    }
    known = { stamp: maskStamp(), owner, all, edges: edgesOf(values) };
  }
  const { all, owner, edges } = known;
  if (!all.some(({ by }) => by.size)) return;
  // What says itself that it is a part of one is one at the first look.
  const parts = edges(text, 'said');
  for (const { from, to, value, ends } of parts) {
    if (ends) tellEnds(value, owner);
    else if (parts.length > 1 || /\p{N}/u.test(text.slice(from, to))) maskBeginnings(value, 3, owner, true);
  }
  if (parts.length) return;
  const said = { written: text.toLowerCase(), apart: bareOf(text) };
  const back = { written: turned(said.written), apart: turned(said.apart) };
  for (const { way, ends, by } of all) {
    const words = (ends ? back : said)[way];
    for (const one of startingIn(words, by)) followOne(one, way, ends, words, text, element, owner);
  }
}

/** Those of some values whose first three letters stand in a text, looked for by whichever is fewer: its letters, or these. */
function startingIn(words: string, by: ReadonlyMap<string, Sought[]>): Iterable<Sought> {
  if (words.length > by.size) return [...by].flatMap(([first, all]) => (words.includes(first) ? all : []));
  const found = new Set<Sought>();
  for (let i = 0; i + 3 <= words.length; i++)
    for (const one of by.get(words.slice(i, i + 3)) ?? []) found.add(one);
  return found;
}

function followOne(
  { value, as }: Sought,
  way: Way,
  ends: boolean,
  words: string,
  text: string,
  element: string,
  owner?: object,
): void {
  // One that was typed is followed as it is written by `follow`, which knows no groups.
  const typedIn = followed.get(value);
  if (typedIn && (ends || way === 'written')) return;
  const at = `${element} ${way} ${ends} ${value}`;
  let seen = knownSeen.get(at);
  if (!seen) knownSeen.set(at, (seen = new Map()));
  const letters = begunHere(words, as, seen);
  const most = Math.max(...letters);
  const digit = as.search(/\p{N}/u);
  const longs = letters.filter((n) => n >= KNOWN && digit >= 0 && digit < n);
  if (letters.length < 3 && !(longs.length > 1 && most * 2 > as.length)) return;
  if (most < as.length && !longs.length) return;
  if (ends) {
    tellEnds(value, owner);
    return;
  }
  // As the page writes it: in capitals or in small letters, and in groups so far.
  const begun = [...(lately.get(element) ?? []), text]
    .map((one) => begunAs(one, as))
    .reduce((a, b) => (b.length > a.length ? b : a));
  const first = casedOf(begun).slice(0, 3);
  for (const written of way === 'apart' ? [value.toUpperCase(), value.toLowerCase()] : [])
    if (!casedOf(value).startsWith(first) && casedOf(written).startsWith(first))
      maskAs(value, written, owner);
  maskBeginnings(value, Math.max(3, (typedIn?.own ?? 0) + 1), owner, true, begun);
}

/** A page writes a value from its end on: that is masked too, once. */
function tellEnds(value: string, owner?: object): void {
  if (ended.has(value)) return;
  ended.add(value);
  maskEndings(value, 3, owner);
}

/** A text's letters and digits, their case aside, each with where it stands. */
const lettersOf = (text: string): { c: string; at: number; end: number }[] =>
  [...text.matchAll(/[\p{L}\p{N}]/gu)].map((m) => ({
    c: m[0].toLowerCase(),
    at: m.index,
    end: m.index + m[0].length,
  }));

/**
 * The part of a text that says a value's letters and digits, however it writes them: in another case,
 * with other signs between them, or (`cut`) three of them at least where the text ends. Undefined where
 * no part does.
 */
function saidAs(text: string, value: string, cut: boolean): string | undefined {
  const there = lettersOf(text);
  const sought = lettersOf(value);
  for (let i = 0; i < there.length; i++) {
    let n = 0;
    while (n < sought.length && there[i + n]?.c === sought[n].c) n++;
    if (n && (n === sought.length || (cut && n >= 3 && i + n === there.length)))
      return text.slice(there[i].at, there[i + n - 1].end);
  }
  return undefined;
}

/** The part of a text that says the most of a value's first letters, in groups or not; none is empty. */
function begunAs(text: string, letters: string): string {
  const there = lettersOf(text);
  const sought = [...letters];
  let most = '';
  for (let i = 0; i < there.length; i++) {
    let n = 0;
    while (
      n < sought.length &&
      there[i + n]?.c === sought[n] &&
      (!n || there[i + n].at - there[i + n - 1].end <= 3)
    )
      n++;
    const part = n ? text.slice(there[i].at, there[i + n - 1].end) : '';
    if (part.length > most.length) most = part;
  }
  return most;
}

/**
 * What a field holds that these secrets were typed into is those secrets, however the page writes them:
 * each part that says one is masked from now on, and the whole of it where nothing else was typed there
 * and a part cannot be told. Fewer than three letters tell nothing.
 */
function held(text: string, all: boolean, secrets: Masked[], owner?: object): void {
  if (cutByAnother(text)) maskAs(secrets[0].value, text, owner);
  const parts = secrets.map((m) => (holdsValue(text, m) ? m.value : saidAs(text, m.value, all)));
  secrets.forEach(({ value }, i) => {
    const as = all && parts.includes(undefined) ? text.trim() : parts[i];
    if (!as || as.length < 3) return;
    maskAs(value, as, owner);
    typedSecrets.get(value)?.kept.add(bareOf(as));
    typedTimes++;
  });
}

/**
 * Whether one typed secret stands in a text cut in two by others that were typed into its middle (a press
 * on a field puts the caret there): with those that stand there whole taken out, it is whole too.
 */
function cutByAnother(text: string): boolean {
  const known = [...typedSecrets.keys()];
  const whole = known.filter((value) => text.includes(value));
  const rest = whole.reduce((left, value) => left.split(value).join(''), text);
  return known.some((value) => !whole.includes(value) && rest.includes(value));
}

/**
 * The secrets the running test typed into a page so far (outside a test: this process), each once. `kept`:
 * the letters and digits of it that a field kept, its own but where a mask drops some.
 */
const typedSecrets = new Map<string, Masked & { owner?: object; kept: Set<string> }>();
/** Another number each time these change. */
let typedTimes = 0;

/**
 * What a page's fields hold in a row, as a read of it says: one that says a typed secret's letters holds
 * that secret, and one that holds a group of any secret, beside those that hold the others, that group.
 */
export function fieldsHold(texts: () => string[]): void {
  if (!maskedValues().length) return;
  const all = texts();
  for (const text of all)
    for (const m of typedSecrets.values()) if (!holdsValue(text, m)) held(text, false, [m], m.owner);
  // It is masked while the test runs, though the secret may be one of the whole run.
  for (const { value, part } of fieldsTogether(all).values())
    if (part.length >= 3) maskAs(value, part, getTestScope());
}

/** What may stand between two letters of a secret where a page writes them in groups. */
const APART = '[^\\p{L}\\p{N}<>]{0,3}';
/** The most letters a secret is known by alone: a whole reply that is one is said in no groups. */
const MOST_LETTERS = 200;

/** A secret known by its letters alone. */
interface Lettered {
  value: string;
  owner?: object;
  letters: string;
}
/** Those of every secret, made once for as long as what is masked stays: a page's every line asks them. */
let lettered: { of?: readonly Masked[]; all: Lettered[] } = { all: [] };
function allLettered(): Lettered[] {
  const of = maskedValues();
  if (lettered.of === of) return lettered.all;
  // A secret and the ways a page writes it have the same letters: the first of them stands for all.
  const all = new Map<string, Lettered>();
  for (const { value } of of) {
    const letters = value.length < 2 * MOST_LETTERS ? bareOf(value) : '';
    if (knownApart(letters) && letters.length <= MOST_LETTERS && !all.has(letters))
      all.set(letters, { value, letters });
  }
  lettered = { of, all: [...all.values()] };
  return lettered.all;
}

/** What `saidApart` gives, for as long as what is masked, what was typed and the test stay. */
let apartNow: { of?: readonly Masked[]; owner?: object; typed?: number; all: Lettered[] } = { all: [] };
/** The secrets a page may say in groups: those the test typed, by what its fields kept of each too, and every other. */
function saidApart(): Lettered[] {
  const of = maskedValues();
  const owner = getTestScope();
  if (apartNow.of === of && apartNow.owner === owner && apartNow.typed === typedTimes) return apartNow.all;
  const typed = [...typedSecrets.values()].flatMap((t) =>
    [...t.kept].filter(knownApart).map((letters) => ({ value: t.value, owner: t.owner, letters })),
  );
  const had = new Set(typed.map((t) => t.letters));
  // A page of this test says it: masked so while the test runs, though the secret may be one of the whole run.
  const others = allLettered().filter((a) => !had.has(a.letters));
  apartNow = { of, owner, typed: typedTimes, all: [...typed, ...others.map((a) => ({ ...a, owner }))] };
  return apartNow.all;
}

/** Whether a text is long enough to say a secret by its letters alone, and has a digit, as each of those has. */
const maySay = (text: string): boolean => text.length >= LEAST_APART && /\p{N}/u.test(text);

/**
 * What a page says: each other way it writes a long secret is that secret from now on. `rows`: what stands
 * in a row there with a part of it in each (buttons, the attributes of one element), where each group of
 * three letters or more is one by itself, as it is in fields.
 */
export function pageSays(text: () => string, rows: () => string[][] = () => []): void {
  const long = saidApart();
  if (!long.length) return;
  // An address writes a space between two groups as `%20`.
  const written = text();
  const said = maySay(written) ? decoded(written) : '';
  const bare = said && bareOf(said);
  for (const { value, owner, letters } of long)
    if (bare.includes(letters))
      for (const [as] of said.matchAll(new RegExp([...letters].join(APART), 'giu')))
        if (as !== value) maskAs(value, as, owner);
  for (const row of rows()) {
    const together = bareOf(row.join(''));
    for (const { value, owner, letters } of long.filter((l) => together.includes(l.letters)))
      for (const { part } of fieldsTogether(row, [{ value: letters }]).values())
        if (part.length >= 3) maskAs(value, part, owner);
  }
}

/** Give a text to a page by typing it: `type` is told of the masked values in it, if any. */
export async function typed<T>(text: string, type: (typing?: Typing) => Promise<T>): Promise<T> {
  const owner = getTestScope();
  for (const [t, was] of typedSoFar) if (was.owner !== owner) typedSoFar.delete(t);
  if (typedSoFar.size >= TYPED_MAX) typedSoFar.delete(typedSoFar.keys().next().value!);
  const now = typedSoFar.get(text) ?? { at: Date.now(), until: Infinity, owner };
  typedSoFar.set(text, now);
  try {
    return await typeTold(text, type, owner);
  } finally {
    now.until = Date.now() + TAIL_MS;
  }
}

async function typeTold<T>(text: string, type: (typing?: Typing) => Promise<T>, owner?: object): Promise<T> {
  const now = maskedValues().flatMap(({ value, anyCase }) => {
    const from = anyCase ? text.toLowerCase().indexOf(value.toLowerCase()) : text.indexOf(value);
    return from < 0
      ? []
      : [{ text: text.slice(0, from + value.length), from, until: Infinity, half: true, value, anyCase }];
  });
  if (!now.length) return type();
  // What another test typed ended with it.
  for (const f of followed.values()) if (f.owner !== owner) followed.delete(f.value);
  for (const m of typedSecrets.values()) if (m.owner !== owner) typedSecrets.delete(m.value);
  for (const { value, anyCase } of now) {
    const kept = typedSecrets.get(value)?.kept ?? new Set([bareOf(value)]);
    typedSecrets.set(value, { value, anyCase, owner, kept });
  }
  typedTimes++;
  const mine = now.map(({ value }): Followed => ({ value, owner, own: 0, seen: new Map() }));
  for (const f of mine) followed.set(f.value, f);
  const until = (at: number) => {
    for (const t of now) {
      t.until = at;
      typing.add(t);
    }
  };
  let asked = false;
  until(Infinity);
  try {
    return await type({
      secrets: now.map(({ text: t, from }) => ({ text: t, from })),
      tells: (words) => now.some((t) => begins(words, t.text, t.from)),
      asked: () => {
        asked = true;
        until(Infinity);
      },
      answered: () => {
        if (asked) until(Date.now());
      },
      own: (letters) => {
        for (const [i, f] of mine.entries()) f.own = letters[i] ?? 0;
      },
      repeats: () => {
        for (const f of mine) repeats(f);
      },
      holds: (words, all) => held(words, all, now, owner),
    });
  } finally {
    for (const t of now) t.half = false;
    if (!asked) until(Date.now() + TAIL_MS);
  }
}

/** What a test typed into its pages ends with it: its values, and with them the test and its pages, are let go. */
export function forgetTyped(owner: object): void {
  for (const f of followed.values()) if (f.owner === owner) followed.delete(f.value);
  for (const m of typedSecrets.values()) if (m.owner === owner) typedSecrets.delete(m.value);
  for (const kept of [typedSoFar, late])
    for (const [text, typed] of kept) if (typed.owner === owner) kept.delete(text);
  apartNow = { all: [] };
  known = undefined;
  ended.clear();
  knownSeen.clear();
  lately.clear();
}

/** Whether a page may tell of a secret now: one is typed into it, or it has not answered yet. */
export function secretTyped(): boolean {
  for (const t of typing) if (t.until < Date.now()) typing.delete(t);
  return typing.size > 0;
}

/**
 * A page's words with how each secret begins masked in place, from three letters on, while the page may
 * still tell of it (`secretTyped`): for what is told at once and has to be read, where a row that may
 * tell can be left out (`withoutTyped`).
 */
export const maskTyping = (text: string): string => maskAll(text, [], typedNow());

/** How each secret begins that a page may still tell of, from so many of its letters on. */
const typedNow = (): Begun[] =>
  !secretTyped()
    ? []
    : [...typing].map((t) => {
        const value = t.text.slice(t.from);
        return { value, anyCase: false, least: Math.max(3, (followed.get(value)?.own ?? 0) + 1) };
      });

/**
 * A text that PlayBlocks writes round a page's words, as it may be told: every known secret masked, and
 * how one begins that a page repeats or may still tell of; PlayBlocks' own words that only begin like it
 * (`action`, where `act…` is typed) stay to be read.
 */
export const maskSaid = (text: string): string =>
  maskAll(text, maskedValues(), [...maskedBeginnings(), ...typedNow()], true);

/** A name PlayBlocks gives in a reply: no secret whole, and nothing of how one begins, which is chance there. */
export const maskName = (text: string): string => maskAll(text, maskedValues(), []);

/**
 * What tells how a secret begins whose letters go in now: a picture taken meanwhile shows the field
 * half filled, and no mask of the whole finds that. Asked before a page is read, for what it reads.
 */
export function halfTyped(): (text: string) => boolean {
  const now = [...typing].filter((t) => t.half);
  return (text) => now.some((t) => begins(text, t.text, t.from));
}

/**
 * Whether a text tells how a secret typed as `typed.slice(from)` begins, the whole of it left out (it
 * is masked as any secret is): three letters of it anywhere, or fewer standing alone, since one
 * letter is in every text. Their case is no matter: a page may write what is typed in capitals.
 * `own` letters of it are the page's own words, and tell nothing in a text.
 * It runs in the tab too (serialized: nothing outside its body is used).
 */
export function begins(text: string, typed: string, from: number, own = 0): boolean {
  const secret = typed.slice(from);
  for (const as of new Set([secret, encodeURIComponent(secret)])) {
    const v = as.toLowerCase();
    const rest = text.split(as).join(' ').toLowerCase();
    const least = Math.max(3, own + 1);
    if (v.length > least && rest.includes(v.slice(0, least))) return true;
    if (rest.split(/[^\p{L}\p{N}]+/u).some((w) => w && w.length < 3 && w !== v && v.startsWith(w)))
      return true;
  }
  // Typed on after other words: its first letter with them.
  return (
    !!from &&
    text
      .split(typed)
      .join(' ')
      .toLowerCase()
      .includes(typed.slice(0, from + 1).toLowerCase())
  );
}

/**
 * Whether a text says a secret again, a letter more or less of it: the same words were seen with
 * another number of its first letters, three at least in one of them (`for hun`, then `for hunt`),
 * whatever their case; then each such number so far. `seen` holds the words that held any. It runs in the tab
 * too (serialized).
 */
export function repeated(said: string, typed: string, seen: Map<string, number[]>): number[] | undefined {
  const text = said.toLowerCase();
  const secret = typed.toLowerCase();
  if (!text.includes(secret[0])) return undefined;
  let most = 0;
  let words = '';
  for (let i = 0; i < text.length && i < 2000; ) {
    let n = 0;
    while (n < secret.length && text[i + n] === secret[n]) n++;
    most = Math.max(most, n);
    words += n ? '\0' : text[i];
    i += n || 1;
  }
  // A count beside it changes with it (3 found for ...).
  words = words.replace(/\d+/g, '0');
  const had = seen.get(words) ?? [];
  const letters = had.includes(most) ? had : [...had, most];
  if (seen.size > 1000) seen.clear();
  seen.set(words, letters);
  return letters.length > 1 && Math.max(...letters) >= 3 ? letters : undefined;
}

/**
 * A text that may tell how a secret begins, as it may be kept: `[redacted]` where it does. An address
 * keeps the place it goes to, up to the part that tells.
 */
export function withoutBeginnings(text: string, tells: (text: string) => boolean): string {
  if (!tells(text)) return text;
  const [, site, path] = /^([a-z][\w+.-]*:\/\/[^/?#\s]*)([^?#\s]*)\S*$/i.exec(text) ?? [];
  if (!site || tells(site)) return '[redacted]';
  const parts = path.split('/');
  const at = parts.findIndex(tells);
  return `${site}${at < 0 ? `${path}?` : `${parts.slice(0, at).join('/')}/`}[redacted]`;
}

/** A page's words (a text, a list, a map) as they may be kept: while a secret is typed, not how it begins. */
export function withoutTyped<T>(value: T): T {
  if (typeof value === 'string') {
    pageSays(() => value);
    if (!followed.size && !secretTyped()) return value;
    follow(value);
    if (!secretTyped()) return value;
    return withoutBeginnings(value, (t) => [...typing].some((x) => begins(t, x.text, x.from))) as T;
  }
  if (Array.isArray(value)) return value.map(withoutTyped) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutTyped(v)])) as T;
  return value;
}
