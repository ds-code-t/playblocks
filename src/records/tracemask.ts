// Playwright's own trace without the secrets a run was told of. A trace is the page itself: what its fields
// hold at every call, its console, what it asked and was answered, the test's files and pictures of it all.
// Playwright writes it whole once a test is over, and its reports copy it as the run ends; between the two it
// is masked here, in its place, and opens in its viewer as before.
//
// - Rows (calls, logs, steps, requests) are masked text by text; what Playwright finds its things by stays.
// - A page is kept as a tree in which what did not change is named by where an earlier page has it. So a text
//   is masked where it stands, and every later page that names it is without it too. A value in pieces
//   (`Sek<b>ret</b>`) loses each piece, and so do fields that hold one together.
// - A field that held a secret may hold, on another page, how far it was typed, or its letters in another
//   order (a mask that moved the caret): nothing finds those by value, so they are known by their letters.
// - A secret that a test types in parts, a letter in each of a code's boxes, is known by its calls in a row.
// - A picture is masked nowhere, since nothing says where in it a text stands: it is one grey dot where
//   the page before it or the one after it shows a secret, where one went in and nothing says where to, and
//   where nobody saw the page it is of.
import { createHash } from 'node:crypto';
import { chmodSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { askedOnce, bareOf, MASK } from '../template/index.ts';
import { type RowAt, rowsOf, withRows } from './jsonrows.ts';
import { changedText } from './textfile.ts';
import { partsAcross, replaced } from './told.ts';
import { openZip, type Unopened } from './zip.ts';

/** How a run's secrets are found, for a trace of it. */
export interface TraceMasks {
  /** A text masked as the runner's own are: each value, each word of one, and how one begins where it was cut. */
  words(text: string): string;
  /** A text whose words are names too (a style, a script, a class): each value alone is masked. */
  values(text: string): string;
  /** Where the values stand in a text. */
  stretches(text: string): [from: number, to: number][];
  /** Whether a text is how a value begins. */
  begins(text: string): boolean;
  /** Which fields in a row hold a value together. */
  together(fields: readonly string[]): number[];
  /** The text of a file a test attached, by what it was attached as. */
  attached(text: string, as: { name: string; contentType: string }): string;
  /** What stands in the place of a file now that the trace has as it was, by the SHA-1 of its bytes. */
  now: ReadonlyMap<string, Buffer>;
  /** When PlayBlocks saw a secret on a page of the test: one may come and go between two calls. */
  seen: readonly Seen[];
  /** The pages of the test that PlayBlocks watched, by Playwright's names of them. */
  watched: ReadonlySet<string>;
  /** Whether the test told of a secret. */
  told: boolean;
  /** The picture in the place of one that may show a secret. */
  grey: Buffer;
  /** Files of the run's traces with no secret in them, by what they are (`Unopened.is`): the same page has the same ones in every test. */
  clean: Set<string>;
}

/** A moment at which a secret was seen, and from when until when it may have stood there. */
export interface Seen {
  at: number;
  from: number;
  until: number;
}

/** What Playwright finds its things by, and says of its own: never the test's or the page's. */
const ITS_OWN = new Set(
  `type callId parentId stepId pageId frameId class method phase origin messageType guid pageref _frameref
  _apiRequestRef file _file sha1 _sha1 snapshotName beforeSnapshot inputSnapshot afterSnapshot mimeType contentType
  sdkLanguage browserName channel platform playwrightVersion httpVersion startedDateTime`.split(/\s+/),
);
/** What holds a test's or a page's values, whose names say nothing of whose they are. */
const HELD =
  /^(?:params|result|value|args|headers|cookies|queryString|postData|options|annotations|error|title|subtitle)$/;
/** The name of a page or a frame, wherever it is told. */
const GUID = /^[a-z-]+@[\da-f]{32}$/;
/** Names in a page's markup that other parts of it, and its styles, go by: a word of a secret may be one. */
const NAMING =
  /^(?:class|id|name|for|form|list|style|type|role|rel|slot|part|is|lang|dir|target|aria-(?:controls|labelledby|describedby|owns))$/i;
/** What an element shows of its attributes. */
const SHOWN = /^(?:placeholder|alt|label)$/i;
/** Fields whose value nobody sees. */
const UNSEEN_FIELD = /^(?:password|hidden|checkbox|radio|range|color|file)$/i;
const BUTTON = /^(?:submit|button|reset)$/i;
/** Elements that stand in a line of text. */
const INLINE =
  /^(?:A|ABBR|B|BDI|BDO|BIG|CITE|CODE|DATA|DEL|DFN|EM|FONT|I|INS|KBD|LABEL|MARK|NOBR|Q|S|SAMP|SMALL|SPAN|STRONG|SUB|SUP|TIME|TT|U|VAR|WBR)$/i;
/** Elements whose text nobody reads on the page. */
const UNSAID = /^(?:SCRIPT|STYLE|TITLE|TEMPLATE|NOSCRIPT)$/i;
const VALUE = '__playwright_value_';
const SHEET = '__playwright_style_sheet_';

/** The longest line of text that is looked through for a value in pieces: a log coloured in one `<pre>` is one. */
const LINE = 2_000_000;
/** The most letters of a text that may be a part of a value which elements beside each other hold together. */
const PART = 60;
/** From so many letters on, what a field made of a secret is told by them in any text of the trace. */
const LONG = 6;

interface Row extends RowAt {
  /** What it says. */
  said: any;
  changed?: true;
}
interface Attrs {
  [name: string]: string;
}
/** An element's tag, its attributes and what is in it; a text; or where an earlier page has it: `[[pages ago, which]]`. */
type Node = string | [string, Attrs?, ...Node[]] | [[number, number]];

/** A field as one page has it. */
interface Field {
  row: Row;
  attrs: Attrs;
  /** What it holds, as the trace had it. */
  was: string;
  /** What it is known by on another page. */
  key: string;
  masked?: true;
  /** What was masked is more than a word of a secret by itself, and a person sees it there. */
  shows?: boolean;
}

/** A text or an element of a page, where it stands. */
interface Kept {
  row: Row;
  in: Node[];
  at: number;
  /** A text, as the trace had it. */
  was?: string;
  /** The texts of an element in a line; none where it breaks the line. */
  line?: Kept[];
  /** What it says, text by text, for whoever asks what stands beside it; null for more than a part of a value. */
  says: (Kept | null)[];
  fields: Field[];
  /** It holds a secret, and a person sees it. */
  holds: boolean;
  shows: boolean;
}

/** What a page was at a moment, all its frames together. */
interface Moment {
  page: string;
  from: number;
  to: number;
  holds: boolean;
  shows: boolean;
}

const isText = (n: Node): n is string => typeof n === 'string';
const isNamed = (n: Node): n is [[number, number]] => Array.isArray(n) && Array.isArray(n[0]);

/** The letters of a text, each as often as it is there. */
function lettersCounted(text: string): Map<string, number> {
  const many = new Map<string, number>();
  for (const c of text) many.set(c, (many.get(c) ?? 0) + 1);
  return many;
}

/** Whether some letters are all among others, in whatever order. */
function among(some: string, all: string): boolean {
  const there = lettersCounted(all);
  return [...lettersCounted(some)].every(([c, n]) => (there.get(c) ?? 0) >= n);
}

/** The rows of a file; one that was cut off as it was written is its text alone. */
function rowsIn(data: Buffer): Row[] {
  return [...rowsOf(data)].flatMap((at) => {
    const text = data.toString('utf8', at.from, at.end).trim();
    if (!text) return [];
    try {
      return [{ ...at, said: JSON.parse(text) }];
    } catch {
      return [{ ...at, said: { cut: text } }];
    }
  });
}

/** The file with the rows that were changed; undefined where none was. */
const rowsBack = (data: Buffer, rows: Row[]): Buffer | undefined =>
  withRows(
    data,
    rows.filter((r) => r.changed).map((r) => ({ ...r, now: r.said.cut ?? JSON.stringify(r.said) })),
  );

/** What a trace says, each text of it without the secrets. */
class Said {
  /** What fields made of a secret, which the values tell nothing of. */
  readonly #made: string[] = [];
  /** A trace says the same thing in many rows. */
  readonly #words: (text: string) => string;
  readonly values: (text: string) => string;

  constructor(masks: TraceMasks) {
    // What one was made into goes first: a word of the secret may stand in it.
    const without = (mask: (text: string) => string) => (text: string) =>
      mask(this.#made.reduce((left, made) => left.split(made).join(MASK), text));
    this.#words = askedOnce(without(masks.words));
    this.values = askedOnce(without(masks.values));
  }

  /** What a field made of a secret is masked everywhere from now on. */
  made(text: string): void {
    if (!this.#made.includes(text)) this.#made.push(text);
  }

  /** Whether a text of the trace was masked, now or before. */
  masked = false;

  words(text: string): string {
    const now = this.#words(text);
    this.masked ||= now.includes(MASK);
    return now;
  }

  /** Bytes that the trace writes in base64, masked where they are a text. */
  #bytes(packed: string): string {
    const now = changedText(Buffer.from(packed, 'base64'), (text) => this.words(text));
    return now ? now.toString('base64') : packed;
  }

  /** A row, or a part of one; the very same where nothing in it is masked. */
  in<T>(value: T, key = '', held = false): T {
    const as = (v: unknown): unknown => {
      if (typeof v === 'string') {
        if ((!held && ITS_OWN.has(key)) || GUID.test(v)) return v;
        return !held && key === 'base64' ? this.#bytes(v) : this.words(v);
      }
      if (typeof v === 'number') return held && this.words(String(v)) === MASK ? MASK : v;
      // Where in the code a call is.
      if (!v || typeof v !== 'object' || (key === 'stack' && !held)) return v;
      if (Array.isArray(v)) {
        const now = v.map((x) => this.in(x, key, held));
        return now.some((x, i) => x !== v[i]) ? now : v;
      }
      let changed = false;
      // An answer a test gives as bytes says so, and so does a frame of a socket (2: of bytes).
      const { isBase64, opcode } = v as { isBase64?: unknown; opcode?: unknown };
      const bytes = isBase64 === true ? 'body' : opcode === 2 ? 'data' : undefined;
      const now = Object.entries(v).map(([name, x]) => {
        const told = held ? this.words(name) : name;
        const is =
          name === bytes && typeof x === 'string'
            ? this.#bytes(x)
            : this.in(x, name, held || HELD.test(name));
        changed ||= told !== name || is !== x;
        return [told, is];
      });
      return changed ? Object.fromEntries(now) : v;
    };
    return as(value) as T;
  }
}

/** The pages of a trace, each frame's in their order. */
class Pages {
  /** What each frame's pages have, by its place in the page it stood in first. */
  readonly #frames = new Map<string, Kept[][]>();
  /** The fields of all pages, by their attributes. */
  readonly #fields = new Map<Attrs, Field>();
  readonly #masks: TraceMasks;
  readonly #said: Said;
  /** What the fields of the last page held, in a row, and which of them hold a value together. */
  #row = '';
  #boxes: number[] = [];
  /** Lines of text with no value in pieces. */
  readonly #whole = new Set<string>();
  /** The attributes that a style of the trace writes into the page. */
  readonly #drawn: () => Set<string>;

  constructor(masks: TraceMasks, said: Said, drawn: () => Set<string>) {
    this.#masks = masks;
    this.#said = said;
    this.#drawn = drawn;
  }

  /** The fields that a page has anew, each with what it holds. */
  fieldsOf(row: Row): Field[] {
    const found: Field[] = [];
    const look = (n: Node): void => {
      if (isText(n) || isNamed(n)) return;
      const [tag, attrs = {}, ...inside] = n;
      const was = attrs[VALUE];
      if (was !== undefined) {
        const { id, name, type, placeholder } = attrs;
        const key = JSON.stringify([tag, id, name, type, placeholder, attrs['aria-label']]);
        const field = { row, attrs, was, key };
        this.#fields.set(attrs, field);
        found.push(field);
      }
      inside.forEach(look);
    };
    look(row.said.snapshot.html);
    return found;
  }
  /** Mask a field, or a part of what it holds (`shows`: more than a word of a secret), and what its markup repeats of it. */
  hide(field: Field, as = MASK, shows = true): void {
    field.masked = true;
    field.shows = shows && !UNSEEN_FIELD.test(field.attrs.type ?? '');
    field.row.changed = true;
    if (field.attrs.value === field.was) field.attrs.value = as;
    field.attrs[VALUE] = as;
  }

  /** Mask a page's texts and attributes, and say whether it holds a secret, and whether it shows one. */
  mask(row: Row): { holds: boolean; shows: boolean } {
    const { snapshot } = row.said;
    const before = this.#frames.get(snapshot.frameId) ?? [];
    this.#frames.set(snapshot.frameId, before);
    const now: Kept[] = [];
    before.push(now);
    const named = ([[ago, which]]: [[number, number]]) => before[before.length - 1 - ago]?.[which];
    const visit = (inn: Node[], at: number, tag: string): Kept | undefined => {
      const n = inn[at];
      if (isNamed(n)) return named(n);
      const kept: Kept = { row, in: inn, at, says: [], fields: [], holds: false, shows: false };
      if (isText(n)) {
        kept.was = n;
        kept.line = [kept];
        if (n.trim()) kept.says = [n.length <= PART ? kept : null];
        this.#rewrite(kept, tag === 'STYLE' ? this.#said.values(n) : this.#said.words(n), tag !== 'TITLE');
      } else this.#element(n, kept, visit);
      now.push(kept);
      return kept;
    };
    const root = visit([snapshot.html], 0, '');
    if (!root) return { holds: false, shows: false };
    const held = root.fields.map((f) => f.was);
    const said = held.join('\0');
    // Most calls leave every field as it was.
    if (this.#row !== said) [this.#row, this.#boxes] = [said, this.#masks.together(held)];
    const boxes = this.#boxes;
    for (const i of boxes) this.hide(root.fields[i]);
    return {
      holds: root.holds || boxes.length > 0,
      shows: root.shows || boxes.some((i) => root.fields[i].shows),
    };
  }

  #rewrite(text: Kept, now: string, shows = true, inPieces = false): void {
    // Masked before: its pictures were looked at then.
    text.holds ||= now.includes(MASK);
    if (text.in[text.at] === now) return;
    text.in[text.at] = now;
    text.row.changed = true;
    // A word of a secret by itself tells next to nothing, and may be a word of the page's own.
    text.shows ||= shows && (inPieces || this.#said.values(text.was!) !== text.was);
  }

  #element(
    n: [string, Attrs?, ...Node[]],
    kept: Kept,
    visit: (inn: Node[], at: number, tag: string) => Kept | undefined,
  ): void {
    const [tag, attrs = {}] = n;
    const field = this.#fields.get(attrs);
    if (field) kept.fields.push(field);
    for (const [name, value] of Object.entries(attrs)) {
      if (field && (name === VALUE || (name === 'value' && field.masked))) continue;
      if (name.startsWith('__playwright_') && name !== SHEET && name !== '__playwright_current_src__')
        continue;
      const now = NAMING.test(name) || name === SHEET ? this.#said.values(value) : this.#said.words(value);
      kept.holds ||= now.includes(MASK);
      if (now === value) continue;
      attrs[name] = now;
      kept.row.changed = true;
      kept.shows ||=
        this.#said.values(value) !== value &&
        (SHOWN.test(name) ||
          name === SHEET ||
          (name === 'value' && BUTTON.test(attrs.type ?? '')) ||
          this.#drawn().has(name.toLowerCase()));
    }
    if (field) {
      kept.holds ||= attrs[VALUE].includes(MASK);
      kept.shows ||= !!field.shows;
    }
    /** The texts one after the other that nothing parts. */
    let line: Kept[] = [];
    let one = true;
    const ends = () => {
      if (this.#pieces(line)) kept.holds = kept.shows = true;
      line = [];
    };
    for (let at = 2; at < n.length; at++) {
      const child = visit(n as Node[], at, tag);
      if (!child) continue;
      kept.holds ||= child.holds;
      kept.shows ||= child.shows;
      for (const f of child.fields) kept.fields.push(f);
      // A line may have more texts than one call takes.
      if (!UNSAID.test(tag)) for (const t of child.says) kept.says.push(t);
      if (child.line) for (const t of child.line) line.push(t);
      else {
        ends();
        one = false;
      }
    }
    if (one && INLINE.test(tag)) {
      kept.line = line;
      return;
    }
    ends();
    if (this.#beside(kept.says)) kept.holds = kept.shows = true;
    if (kept.says.length > 1) kept.says = [null];
  }

  /**
   * Elements beside each other with one short text in each, the cells of a row, lose those that hold a value
   * together, a group or a sign of it in each. Whether any did.
   */
  #beside(says: (Kept | null)[]): boolean {
    let any = false;
    for (let from = 0; from < says.length; from++) {
      const more = says.indexOf(null, from);
      const row = says.slice(from, more < 0 ? undefined : more) as Kept[];
      from += row.length;
      if (row.length < 2) continue;
      const texts = row.map((t) => t.was!);
      const said = texts.join('\0');
      if (this.#whole.has(said)) continue;
      const parts = this.#masks.together(texts);
      if (!parts.length) this.#whole.add(said);
      // One that lost its piece of a line has the rest of its words.
      for (const i of parts) if (row[i].in[row[i].at] === row[i].was) this.#rewrite(row[i], MASK, true, true);
      any ||= parts.length > 0;
    }
    return any;
  }

  /** Texts in a line that hold a value together lose their pieces of it. Whether any did. */
  #pieces(line: Kept[]): boolean {
    if (line.length < 2) return false;
    const all = line.map((t) => t.was).join('');
    if (all.length > LINE || this.#whole.has(all)) return false;
    const parts = partsAcross(
      line.map((t) => t.was!),
      this.#masks.stretches,
    );
    const any = parts.some((mine) => mine.length);
    if (!any) this.#whole.add(all);
    line.forEach((text, i) => {
      if (parts[i].length)
        this.#rewrite(text, this.#said.words(replaced(text.was!, parts[i], MASK)), true, true);
    });
    return any;
  }
}

/** A word that a call types: what it is given, or, of the test's own part of a trace, what it is titled by. */
function wordTyped({ type, method, params = {}, title, apiName }: Row['said']): string | undefined {
  if (type !== 'before' || method === 'keyboardUp') return undefined;
  if (/^(?:press|keyboardPress|keyboardDown)$/.test(method)) return asKey(params.key);
  const given = /^(?:fill|type|keyboard\w+)$/.test(method) ? (params.value ?? params.text) : undefined;
  return given === undefined ? wordTitled(title ?? apiName ?? '') : asWord(given);
}
/** What the title of one of Playwright's calls says it types, where that is one word. */
export function wordTitled(title: string): string | undefined {
  const [, call, text] = /^(Fill|Type|Insert|Press) "(.+?)"/.exec(title) ?? [];
  return call === 'Press' ? asKey(text) : asWord(text);
}
/** A key that is a letter, by itself or with Shift, and no `Tab` or `Enter`. */
const asKey = (key: unknown): string | undefined =>
  typeof key === 'string' ? asWord(/^(?:Shift\+)?(.)$/u.exec(key)?.[1]) : undefined;
const asWord = (text: unknown): string | undefined =>
  typeof text === 'string' && text.length <= PART && /^[\p{L}\p{N}]+$/u.test(text) ? text : undefined;

/** A text that says what such a call typed, without it. */
export const withoutTyped = (said: string, part: string): string =>
  said.replaceAll(`"${part}"`, `"${MASK}"`).replaceAll(`"Shift+${part}"`, `"${MASK}"`);

/** A part of a trace, the test's own or a context's, with a clock of its own. */
interface Part {
  name: string;
  data: Buffer;
  rows: Row[];
  /** What the clock on the wall said at a time of its own. */
  wall(time: number): number;
}
function partOf(name: string, data: Buffer): Part {
  const rows = rowsIn(data);
  /** What the clock said as the trace began. */
  const { wallTime = 0, monotonicTime = 0 } = rows.find((r) => r.said.type === 'context-options')?.said ?? {};
  return { name, data, rows, wall: (time) => wallTime + time - monotonicTime };
}

/** A secret typed in parts: when, and what each call typed. */
export interface InParts extends RowAt {
  parts: string[];
}
/** Calls in a row as what they typed in parts: which of them hold one together (`held`), and when each was. */
export function inPartsOf(
  calls: readonly { word: string; from: number; end: number }[],
  held: ReadonlySet<number>,
): InParts[] {
  const all: InParts[] = [];
  calls.forEach(({ word, from, end }, i) => {
    if (!held.has(i)) return;
    if (!held.has(i - 1)) all.push({ from, end, parts: [] });
    const last = all.at(-1)!;
    last.parts.push(word.toLowerCase());
    last.end = end;
  });
  return all;
}
/**
 * Whether what a field holds at a time is how far one of them was typed by then, in one field or in a field for
 * each part. The last part may stand in its field, and be told of, for longer.
 */
export function howFar(all: readonly InParts[], at: number, held: string): boolean {
  const letters = bareOf(held);
  return (
    letters !== '' &&
    all.some(({ from, end, parts }) =>
      at < from
        ? false
        : at <= end + LATE
          ? parts.includes(letters) || parts.join('').startsWith(letters)
          : parts.at(-1) === letters,
    )
  );
}

/** What calls in a row type goes from them where it is a secret together, a part of it each. */
function maskTyped({ rows, wall }: Part, masks: TraceMasks): InParts[] {
  const typed = rows.flatMap(({ said }) => {
    const word = wordTyped(said);
    return word ? [{ word, id: said.callId, from: wall(said.startTime) }] : [];
  });
  const held = new Set(masks.together(typed.map((t) => t.word)));
  if (!held.size) return [];
  const of = new Map(typed.flatMap((t, i) => (held.has(i) ? [[t.id, t]] : [])));
  const ends = new Map<string, number>();
  for (const row of rows) {
    const { callId, type, endTime } = row.said;
    const t = of.get(callId);
    if (!t) continue;
    if (type === 'after') ends.set(callId, wall(endTime));
    row.said = withoutPart(row.said, t.word);
    row.changed = true;
  }
  return inPartsOf(
    typed.map((t) => ({ ...t, end: ends.get(t.id) ?? Infinity })),
    held,
  );
}

/** A row of a call without the part it types: what it is given, and where its title and its log say it. */
function withoutPart(said: Row['said'], part: string): Row['said'] {
  const walk = (v: unknown): unknown =>
    typeof v === 'string'
      ? withoutTyped(v, part)
      : Array.isArray(v)
        ? v.map(walk)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([name, x]) => [name, walk(x)]))
          : v;
  const now = walk(said) as Row['said'];
  for (const name of ['value', 'text']) if (now.params?.[name] === part) now.params[name] = MASK;
  if (asKey(now.params?.key) === part) now.params.key = MASK;
  return now;
}

/** What a test printed in two goes, a secret cut between them, is without both parts. */
function maskPrinted({ rows }: Part, masks: TraceMasks): void {
  for (const type of ['stdout', 'stderr']) {
    const printed = rows.filter((r) => r.said.type === type && typeof r.said.text === 'string');
    partsAcross(
      printed.map((r) => r.said.text),
      masks.stretches,
    ).forEach((parts, i) => {
      if (!parts.length) return;
      const { said } = printed[i];
      printed[i].said = { ...said, text: replaced(said.text, parts, MASK) };
      printed[i].changed = true;
    });
  }
}

/** The fields of a trace that hold a secret, or what one was made into on its way in, without it. */
function maskFields(fields: Field[], pages: Pages, said: Said, masks: TraceMasks): void {
  /** The letters of the secrets that each field held, on any page. */
  const held = new Map<string, Set<string>>();
  for (const f of fields)
    for (const [from, to] of masks.stretches(f.was)) {
      const letters = bareOf(f.was.slice(from, to));
      held.set(f.key, (held.get(f.key) ?? new Set()).add(letters));
    }
  const rest = fields.filter((f) => {
    const letters = bareOf(f.was);
    const made = letters.length >= 3 && [...(held.get(f.key) ?? [])].some((all) => among(letters, all));
    if (!made && !masks.begins(f.was)) return true;
    pages.hide(f);
    if (letters.length >= LONG) said.made(f.was.trim());
    return false;
  });
  // What was made of one is known in every text by now.
  for (const f of rest) {
    const now = said.words(f.was);
    if (now !== f.was) pages.hide(f, now, said.values(f.was) !== f.was);
  }
}

/** A page draws what changed some time after, and the clocks of its parts are a little apart. */
const LATE = 50;

/** The times in which a page's pictures may show a secret: a page that has none any more is drawn a little later. */
function shownTimes(moments: Moment[], calls: RowAt[], seen: readonly Seen[]): RowAt[] {
  const drawn = (m: Moment | undefined) => (m ? m.to + LATE : Infinity);
  const times = moments.flatMap((m, i) =>
    m.shows ? [{ from: moments[i - 1]?.from ?? -Infinity, end: drawn(moments[i + 1]) }] : [],
  );
  // One went in, and the page has it nowhere after: it may have stood there for a moment (a code that sends itself).
  for (const c of calls) {
    const after = moments.find((m) => m.from >= c.end);
    if (!after?.holds) times.push({ from: c.from, end: drawn(after) });
  }
  for (const { at, from, until } of seen) {
    const next = moments.find((m) => m.from >= at);
    times.push({ from: from - LATE, end: Math.max(drawn(next), until + LATE) });
  }
  return times;
}

/**
 * What was seen, each as long as it may have stood there: where a page of the trace has a secret then, the
 * trace tells itself how long, and it counts for that moment; where none does, as of a closed shadow root,
 * which Playwright leaves out of its pages, for all the time between the pages PlayBlocks saw without it.
 */
function seenApart(seen: readonly Seen[], inOrder: Moment[]): Seen[] {
  const pages = [...new Set(inOrder.map((m) => m.page))].map((page) =>
    inOrder.filter((m) => m.page === page),
  );
  return seen.map((s) => {
    const { at } = s;
    const told = pages.some(
      (of) => of.findLast((m) => m.from <= at)?.holds || of.find((m) => m.from >= at)?.holds,
    );
    return told ? { at, from: at, until: at } : s;
  });
}

/** Mask a trace in its place, and say whether it changed; undefined where nothing here can read the file. A zip that is no trace stays as it is. */
export function maskTrace(file: string, masks: TraceMasks): boolean | undefined {
  const zip = openZip(readFileSync(file));
  if (!zip) return undefined;
  const traces = zip.files.filter((f) => f.name.endsWith('.trace'));
  if (!traces.length) return false;
  const said = new Said(masks);
  const changed = new Map<string, Buffer>();
  const parts = traces.map((f) => partOf(f.name, f.data()));

  const drawn = () => (names ??= drawnNames(zip.files, parts));
  let names: Set<string> | undefined;
  const pages = new Pages(masks, said, drawn);
  // The fields first: what one made of a secret is looked for in every text.
  const inParts = parts.flatMap((p) => maskTyped(p, masks));
  for (const p of parts) maskPrinted(p, masks);
  const fields = parts.flatMap(({ rows, wall }) =>
    rows
      .filter((r) => r.said.type === 'frame-snapshot')
      .flatMap((r) => pages.fieldsOf(r).map((field) => ({ field, at: wall(r.said.snapshot.timestamp) }))),
  );
  for (const { field, at } of fields) if (howFar(inParts, at, field.was)) pages.hide(field);
  maskFields(
    fields.map((f) => f.field),
    pages,
    said,
    masks,
  );

  const moments = new Map<string, Moment>();
  const calls: RowAt[] = [];
  const pictures: { name: string; page: string; from: number; to: number }[] = [];
  const attached = new Map<string, { name: string; contentType: string }>();
  const fileOf = (of: { file?: string; sha1?: string }) => of.file ?? `resources/${of.sha1}`;
  for (const { rows, wall } of parts) {
    /** Calls that a secret was given to, and the steps that others stand in. */
    const given = new Map<string, number>();
    const around = new Set(rows.flatMap((r) => (r.said.method === 'test.step' ? [r.said.parentId] : [])));
    for (const row of rows) {
      const { type, snapshot } = row.said;
      if (type === 'frame-snapshot') {
        const { html, ...rest } = snapshot;
        const page = pages.mask(row);
        const now = said.in(rest);
        if (now !== rest) row.changed = true;
        row.said = { ...row.said, snapshot: { ...now, html } };
        const at = wall(snapshot.timestamp);
        const key = `${snapshot.pageId} ${snapshot.callId} ${snapshot.phase ?? snapshot.snapshotName}`;
        const m = moments.get(key) ?? { page: snapshot.pageId, from: at, to: at, holds: false, shows: false };
        moments.set(key, {
          ...m,
          to: at,
          holds: m.holds || page.holds,
          shows: m.shows || page.shows,
        });
        continue;
      }
      const now = said.in(row.said);
      if (now !== row.said) row.changed = true;
      row.said = now;
      if (type === 'before' && !around.has(now.callId)) {
        // Below Playwright 1.52 a step's title stands under another name.
        const { title = now.apiName, params } = now;
        if (JSON.stringify([title, params]).includes(MASK)) given.set(now.callId, wall(now.startTime));
      }
      if (type === 'after') {
        const from = given.get(now.callId);
        if (from !== undefined) calls.push({ from, end: wall(now.endTime) });
        for (const a of now.attachments ?? []) attached.set(fileOf(a), a);
      }
      if (type === 'screencast-frame' || type === 'screenshot') {
        const to = wall(now.timestamp);
        const drawnAt = now.frameSwapWallTime ?? to;
        pictures.push({ name: fileOf(now), page: now.pageId, from: Math.min(drawnAt, to), to });
      }
    }
  }
  for (const { name, data, rows } of parts) {
    const now = rowsBack(data, rows);
    if (now) changed.set(name, now);
  }

  const inOrder = [...moments.values()].sort((a, b) => a.from - b.from);
  const seen = seenApart(masks.seen, inOrder);
  for (const page of new Set(pictures.map((p) => p.page))) {
    const mine = inOrder.filter((m) => m.page === page);
    // Where Playwright kept no page and PlayBlocks saw none, nothing says what its pictures show.
    const unknown = !mine.length && !masks.watched.has(page) && (masks.told || said.masked);
    const times = unknown ? [{ from: -Infinity, end: Infinity }] : shownTimes(mine, calls, seen);
    for (const p of pictures)
      if (p.page === page && times.some((t) => p.to >= t.from && p.from <= t.end))
        changed.set(p.name, masks.grey);
  }

  const packages = packageFiles(parts);
  for (const f of zip.files) {
    if (changed.has(f.name) || /\.(?:trace|stacks)$/.test(f.name) || masks.clean.has(f.is)) continue;
    if (packages.has(basename(f.name, extname(f.name)).replace('src@', ''))) continue;
    const now = maskedFile(f, said, masks, attached.get(f.name));
    if (now) changed.set(f.name, now);
    // What a test attached says what it is only there.
    else if (!attached.has(f.name)) masks.clean.add(f.is);
  }
  if (!changed.size) return false;
  writeFileSync(`${file}.tmp`, zip.withChanged(changed));
  // Windows puts nothing in the place of a file that nobody may write to.
  chmodSync(file, statSync(file).mode | 0o200);
  renameSync(`${file}.tmp`, file);
  return true;
}

/**
 * The files of installed packages among the code a trace shows, by what it calls each, the SHA-1 of its path:
 * they are the same for whoever installs them.
 */
function packageFiles(parts: { rows: Row[] }[]): Set<string> {
  const files = new Set<string>();
  for (const { rows } of parts)
    for (const { said } of rows)
      if (said.type === 'before' && Array.isArray(said.stack))
        for (const { file } of said.stack) if (/[\\/]node_modules[\\/]/.test(file)) files.add(file);
  return new Set([...files].map((file) => createHash('sha1').update(file).digest('hex')));
}

/** The attributes that a style of a trace writes into the page (`content: attr(data-tip)`). */
function drawnNames(files: Unopened[], parts: { rows: Row[] }[]): Set<string> {
  const names = new Set<string>();
  const look = (style: string) => {
    for (const m of style.matchAll(/attr\(\s*([\w-]+)/g)) names.add(m[1].toLowerCase());
  };
  for (const f of files) if (/\.(?:css|html)$/.test(f.name)) look(f.data().toString('utf8'));
  for (const { rows } of parts)
    for (const r of rows) if (r.said.type === 'frame-snapshot') look(JSON.stringify(r.said.snapshot.html));
  return names;
}

/** What Playwright calls a text that a page was sent, in whatever letters its server writes it. */
const TEXT_NAME = /\.(?:html?|xhtml|css|[cm]?js|json|xml|svg|txt|csv)$/;

/** A file of a trace without the secrets in it; undefined where it holds none, or is no text. */
function maskedFile(
  f: Unopened,
  said: Said,
  masks: TraceMasks,
  attached?: { name: string; contentType: string },
): Buffer | undefined {
  const data = f.data();
  if (masks.now.size) {
    const now = masks.now.get(createHash('sha1').update(data).digest('hex'));
    if (now) return now;
  }
  const kind = attached?.contentType ?? (TEXT_NAME.test(f.name) ? 'text/plain' : '');
  return changedText(
    data,
    (text) => (attached ? masks.attached(text, attached) : maskedText(text, basename(f.name), said, masks)),
    kind,
  );
}

/** What a page was sent or sent, the rows of its requests, or a file of the test's code. */
function maskedText(text: string, name: string, said: Said, masks: TraceMasks): string {
  if (/\.(?:network|jsonl)$/.test(name)) {
    const data = Buffer.from(text, 'utf8');
    const rows = rowsIn(data).map((r): Row => {
      const now = said.in(r.said);
      return now === r.said ? r : { ...r, said: now, changed: true };
    });
    return rowsBack(data, rows)?.toString('utf8') ?? text;
  }
  if (/\.json$/.test(name)) return masks.attached(text, { name, contentType: 'application/json' });
  return /\.(?:[cm]?[jt]sx?|css|map)$|^src@/.test(name) ? said.values(text) : said.words(text);
}
