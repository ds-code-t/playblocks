// A line cut into the pieces the Workbench's blocks show, from the grammar's one reading.
// Nothing here reads text: every cut comes from where the reading's nodes start and end, and
// joining the pieces' text gives the line back exactly.
import { customsIn } from './customstep.ts';
import { endAt, type Engine, type Reading, type ReadingNode, read } from './engine.ts';
import { beforeReading, slotsIn, slotTakes } from './slots.ts';
import { readingEnd } from './write.ts';
import type { Definitions } from './language.ts';
import { wordsTagged } from './tags.ts';

/** One piece of a phrase: grammar words, a value, or a thing found on the page (a query). */
export type Piece =
  | { t: 'word'; text: string; joint?: true }
  | { t: 'value'; text: string }
  | { t: 'query'; q: QueryPiece };

/** A query: its head (`the 2nd "Save" Button`) and the parts clipped onto it (`with the "x" Text`). */
type QueryPiece = {
  /** The head as written. */
  head: string;
  /** The head's words, when the head is only these (an article, a position, a name, a type). */
  det?: string;
  pos?: string;
  name?: string;
  type?: string;
  /** Whether the head is exactly `det pos name type` joined by single spaces (so it can be edited by part). */
  parts: boolean;
  /** The setting it names (`the "waitTime" setting`): its name as the head has it, quotes and all. */
  setting?: string;
  filters: { word: string; obj: Piece; rest: string }[];
};

/** What a phrase does, for its block's look. */
type PhraseKind = 'do' | 'check' | 'if' | 'else' | 'within' | 'other';

/**
 * How a phrase is drawn, from the grammar alone: `quiet` when its verb carries the `quiet` tag (it
 * does not work the page), `loop` when a word in it carries the `repeats` tag (or it is a `whenever`
 * line, whose fixed word carries no tags).
 */
type PhraseLook = { quiet?: true; loop?: true };

type PhrasePiece = {
  kind: PhraseKind;
  pieces: Piece[];
  look?: PhraseLook;
  /** The custom steps the phrase writes, by the names of their definitions. */
  custom?: string[];
};

/** A line: its phrases, the text between each pair, and what stands before and after them. */
type LinePieces = {
  lead: string;
  phrases: PhrasePiece[];
  joins: string[];
  /** After the last phrase: a colon (nested steps follow), a period, or nothing. */
  tail: string;
};

type N = ReadingNode & Record<string, unknown>;
const isNode = (v: unknown): v is N => !!v && typeof v === 'object' && !Array.isArray(v) && 'is' in v;
const base = (n: N): string => n.is.split('/')[0];
const CONTAINERS = new Set(['sentences', 'steps']);
const isContainer = (n: N) => CONTAINERS.has(base(n)) || n.is.startsWith('chain.');
/** A list of values written in a row (`"Cheese" and "Basil"`): one value piece. */
const VALUE_LISTS = new Set(['texts', 'values', 'things', 'anys', 'sames']);
/** Keys whose text is a grammar word, never a value. */
const WORD_KEYS = new Set([
  'is',
  'at',
  'word',
  'det',
  'type',
  'link',
  'states',
  'mode',
  'number',
  'join',
  'adverb',
]);
const valueLike = (s: string) => /^["'{@/#]|^-?\d/.test(s);

const kindOf = (n: N): PhraseKind => {
  const b = base(n);
  if (b === 'step.act') return 'do';
  if (b === 'step.check') return 'check';
  if (b === 'cond.branch' || b === 'cond.loop') return 'if';
  if (b === 'else') return 'else';
  if (b === 'opener') return 'within';
  return 'other';
};

/** The phrases and the marks between them, in order, without going into a phrase. */
function flatten(n: Reading, out: N[], marks: N[]): void {
  if (Array.isArray(n)) {
    for (const x of n) flatten(x, out, marks);
    return;
  }
  if (!isNode(n)) return;
  if (n.is.startsWith('mark.')) {
    marks.push(n);
    return;
  }
  if (isContainer(n)) {
    const kids = Object.entries(n)
      .filter(([k]) => k !== 'is' && k !== 'at')
      .flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
      .filter(isNode)
      .sort((a, b) => a.at - b.at);
    for (const k of kids) flatten(k, out, marks);
    return;
  }
  out.push(n);
  // `else <step>`: the else is a phrase of its own and the step after it another.
  if (base(n) === 'else' && n.then) flatten(n.then as Reading, out, marks);
}

/** Where each phrase of a line begins, in order: the phrases its blocks show. */
export function phraseStarts(reading: Reading): number[] {
  const flat: N[] = [];
  flatten(reading, flat, []);
  return flat.map((n) => n.at);
}

type Span = { at: number; end: number; piece: Piece };

/** The pieces a node's own children make, between `from` and `to` (text not covered becomes words). */
function piecesIn(
  line: string,
  n: N,
  from: number,
  to: number,
  words: Span[],
  skip?: (k: string) => boolean,
): Piece[] {
  const spans: Span[] = [];
  const taken = (at: number, end: number) => spans.some((s) => at < s.end && end > s.at);
  const leaves: { text: string; from: number }[] = [];
  const walk = (x: unknown, key: string, parentAt: number) => {
    if (Array.isArray(x)) {
      for (const y of x) walk(y, key, parentAt);
      return;
    }
    if (typeof x === 'string') {
      if (!WORD_KEYS.has(key) && valueLike(x)) leaves.push({ text: x, from: parentAt });
      return;
    }
    if (!isNode(x)) return;
    const end = readingEnd(x) ?? x.at;
    const b = base(x);
    // `in the Row` as an opener: an implicit subject whose filters hold the real thing.
    if (b === 'noun.ref' && x.word === 'anything') {
      for (const [k, v] of Object.entries(x)) if (k !== 'is' && k !== 'at') walk(v, k, x.at);
      return;
    }
    if (b.startsWith('noun.') || b === 'thing.selector') {
      spans.push({ at: x.at, end, piece: { t: 'query', q: queryOf(line, x, words) } });
      return;
    }
    if (b === 'custom.slot' && typeof x.plain === 'string') {
      // Plain words that fill a slot of a custom step are its value.
      const at = line.indexOf(x.plain, x.at);
      spans.push({ at, end: at + x.plain.length, piece: { t: 'value', text: x.plain } });
      return;
    }
    if (VALUE_LISTS.has(b) || b.startsWith('lit.')) {
      spans.push({ at: x.at, end, piece: { t: 'value', text: line.slice(x.at, end) } });
      return;
    }
    for (const [k, v] of Object.entries(x)) if (k !== 'is' && k !== 'at' && !skip?.(k)) walk(v, k, x.at);
  };
  for (const [k, v] of Object.entries(n)) if (k !== 'is' && k !== 'at' && !skip?.(k)) walk(v, k, n.at);
  // A value written as a plain word of the line: found from where its node starts, never inside a query.
  for (const leaf of leaves) {
    let i = line.indexOf(leaf.text, Math.max(leaf.from, from));
    while (i >= 0 && i + leaf.text.length <= to && taken(i, i + leaf.text.length))
      i = line.indexOf(leaf.text, i + 1);
    if (i >= 0 && i + leaf.text.length <= to)
      spans.push({ at: i, end: i + leaf.text.length, piece: { t: 'value', text: leaf.text } });
  }
  // A slot a word fills stands among the words.
  spans.push(...words.filter((s) => !taken(s.at, s.end)));
  const inRange = spans.filter((s) => s.at >= from && s.end <= to).sort((a, b) => a.at - b.at);
  const out: Piece[] = [];
  let cursor = from;
  for (const s of inRange) {
    if (s.at < cursor) continue;
    if (s.at > cursor) out.push({ t: 'word', text: line.slice(cursor, s.at) });
    out.push(s.piece);
    cursor = s.end;
  }
  if (cursor < to) out.push({ t: 'word', text: line.slice(cursor, to) });
  return out;
}

/** A query node: its head and the filters clipped onto it. */
function queryOf(line: string, n: N, words: Span[]): QueryPiece {
  const end = readingEnd(n) ?? n.at;
  const filters = Array.isArray(n.filters) ? (n.filters as unknown[]).filter(isNode) : [];
  const b = base(n);
  const structured = (b === 'noun.thing' || b === 'noun.value') && filters.every((f) => f.at > n.at);
  if (!structured) {
    const setting = b === 'noun.member' && n.member === 'setting' && typeof n.name === 'string' && n.name;
    return { head: line.slice(n.at, end), parts: false, ...(setting ? { setting } : {}), filters: [] };
  }
  const headEnd = filters.length ? filters[0].at : end;
  const head = line.slice(n.at, headEnd).trimEnd();
  const q: QueryPiece = { head, parts: false, filters: [] };
  // The head's words: the article, the position as written, the name, and the type as written.
  const det =
    typeof n.det === 'string' && (head === n.det || head.startsWith(`${n.det} `)) ? n.det : undefined;
  const name = typeof n.name === 'string' && head.includes(n.name) ? n.name : undefined;
  const posNode = isNode(n.position) ? n.position : undefined;
  let pos: string | undefined;
  if (posNode) pos = line.slice(posNode.at, endAt(posNode) ?? posNode.at).trim();
  let rest = head;
  if (det) rest = rest.slice(det.length).trimStart();
  if (pos && rest.startsWith(pos)) rest = rest.slice(pos.length).trimStart();
  else if (pos) pos = undefined;
  if (name && rest.startsWith(name)) rest = rest.slice(name.length).trimStart();
  const type = rest || undefined;
  q.det = det;
  q.pos = pos;
  q.name = name;
  q.type = type;
  q.parts = [det, pos, name, type].filter(Boolean).join(' ') === head;
  filters.forEach((f, i) => {
    const fEnd = i + 1 < filters.length ? filters[i + 1].at : end;
    // The space after the head belongs to the first filter's word.
    const inner = piecesIn(line, f, i ? f.at : n.at + head.length, fEnd, words);
    // What the filter is about, before a slot whose word is among the filter's own.
    const ofWords = (p: Piece) => p.t === 'value' && words.some((w) => textOf(w.piece) === p.text);
    const about = inner.findIndex((p) => p.t !== 'word' && !ofWords(p));
    const objAt = about < 0 ? inner.findIndex((p) => p.t !== 'word') : about;
    if (objAt < 0) {
      q.filters.push({
        word: line.slice(i ? f.at : n.at + head.length, fEnd),
        obj: { t: 'value', text: '' },
        rest: '',
      });
      return;
    }
    const word = inner
      .slice(0, objAt)
      .map((p) => (p as { text: string }).text)
      .join('');
    const rest = inner
      .slice(objAt + 1)
      .map((p) => textOf(p))
      .join('');
    q.filters.push({ word, obj: inner[objAt], rest });
  });
  return q;
}

/** The text of a piece, exactly as it stands in the line. */
function textOf(p: Piece): string {
  if (p.t !== 'query') return p.text;
  const q = p.q;
  return q.head + q.filters.map((f) => f.word + textOf(f.obj) + f.rest).join('');
}

/** The text of a phrase, exactly as it stands in the line. */
export function phraseText(p: PhrasePiece): string {
  return p.pieces.map(textOf).join('');
}

/** The text of a line from its pieces. */
export function lineText(l: LinePieces): string {
  return (
    l.lead +
    l.phrases.map((p, i) => (i ? l.joins[i - 1] : '') + p.pieces.map(textOf).join('')).join('') +
    l.tail
  );
}

/** Mark the words of a check's claim (`is visible`, `equals`) as its joint. */
function markJoint(pieces: Piece[], phraseAt: number, claimAt: number | undefined): Piece[] {
  if (claimAt === undefined) return pieces;
  let at = phraseAt;
  for (const p of pieces) {
    const len = textOf(p).length;
    if (p.t === 'word' && at + len > claimAt && at <= claimAt + 1) p.joint = true;
    at += len;
  }
  return pieces;
}

/** The claim node of a check-like phrase (`ensure …`, `if …`). */
function claimAt(n: N): number | undefined {
  const find = (x: unknown): number | undefined => {
    if (!isNode(x)) return undefined;
    if (x.claims && isNode(x.claims)) return x.claims.at;
    for (const [k, v] of Object.entries(x)) {
      if (k === 'is' || k === 'at' || k === 'then') continue;
      const hit = Array.isArray(v) ? v.map(find).find((y) => y !== undefined) : find(v);
      if (hit !== undefined) return hit;
    }
    return undefined;
  };
  return find(n);
}

/** The words of a phrase's own node, not those of a phrase nested in it. */
function ownWords(n: N, out: string[] = []): string[] {
  if (typeof n.word === 'string') out.push(n.word);
  for (const [k, v] of Object.entries(n)) {
    if (k === 'is' || k === 'at') continue;
    for (const x of Array.isArray(v) ? v : [v]) if (isNode(x) && !PHRASE_BASES.has(base(x))) ownWords(x, out);
  }
  return out;
}
const PHRASE_BASES = new Set(['step.act', 'step.check', 'cond.branch', 'cond.loop', 'else', 'opener']);
const tagSets = new WeakMap<Definitions, { quiet: Set<string>; repeats: Set<string> }>();
function lookOf(n: N, defs: Definitions | undefined): PhraseLook | undefined {
  if (!defs) return undefined;
  let t = tagSets.get(defs);
  if (!t) {
    t = { quiet: new Set(wordsTagged(defs, 'quiet')), repeats: new Set(wordsTagged(defs, 'repeats')) };
    tagSets.set(defs, t);
  }
  const words = ownWords(n);
  const act = isNode(n.action) && typeof n.action.word === 'string' ? n.action.word : undefined;
  const look: PhraseLook = {};
  if (base(n) === 'step.act' && act && t.quiet.has(act)) look.quiet = true;
  if (base(n) === 'step.whenever' || words.some((w) => t.repeats.has(w))) look.loop = true;
  return Object.keys(look).length ? look : undefined;
}

/** Cut a reading of a line into its phrases and pieces (with its look, given the grammar). */
export function piecesOf(
  line: string,
  reading: Reading,
  { defs, customSteps }: Partial<Pick<Engine, 'defs' | 'customSteps'>> = {},
): LinePieces {
  const tailM = /[\s:.]*$/.exec(line);
  const bodyEnd = tailM ? tailM.index : line.length;
  const flat: N[] = [];
  const marks: N[] = [];
  flatten(reading, flat, marks);
  const lead = flat.length ? line.slice(0, flat[0].at) : '';
  const phrases: PhrasePiece[] = [];
  const joins: string[] = [];
  const words: Span[] = !defs
    ? []
    : slotsIn(line)
        .filter((s) => beforeReading(slotTakes(defs, s.slot)))
        .map(({ at, end, slot }) => ({ at, end, piece: { t: 'value', text: slot.written } }));
  let prevEnd = -1;
  flat.forEach((n, i) => {
    const next = flat[i + 1];
    // A phrase runs to where the next one (or its mark) starts; its own end is where its words stop.
    const nextMark = marks.find((m) => m.at > n.at && (!next || m.at <= next.at));
    const limit = Math.min(next ? next.at : bodyEnd, nextMark ? nextMark.at : bodyEnd);
    const own = Math.min(readingEnd(n) ?? n.at, limit);
    const end = base(n) === 'else' && isNode(n.then) ? Math.min(n.then.at, own) : own;
    const stop = line.slice(n.at, end).trimEnd().length + n.at;
    if (i) joins.push(line.slice(prevEnd, n.at));
    const kind = kindOf(n);
    const skip = base(n) === 'else' ? (k: string) => k === 'then' : undefined;
    const pieces = piecesIn(line, n, n.at, stop, words, skip);
    const look = lookOf(n, defs);
    const custom = customsIn(kind === 'else' ? [] : n).flatMap((c) => customSteps?.get(c.key)?.name ?? []);
    phrases.push({
      kind,
      pieces: kind === 'check' || kind === 'if' ? markJoint(pieces, n.at, claimAt(n)) : pieces,
      ...(look ? { look } : {}),
      ...(custom.length ? { custom } : {}),
    });
    prevEnd = stop;
  });
  return { lead, phrases, joins, tail: prevEnd >= 0 ? line.slice(prevEnd) : line };
}

/** Read a line and cut it into pieces, or say where it stops. */
export function readPieces(
  engine: Engine,
  line: string,
): { ok: true; pieces: LinePieces } | { ok: false; at: number; message: string; unknown?: string } {
  const r = read(engine, line);
  if (!r.ok) return { ok: false, at: r.at, message: r.message, ...(r.unknown ? { unknown: r.unknown } : {}) };
  const pieces = piecesOf(line, r.reading, engine);
  // The pieces always give the line back; a reading they cannot cut is one plain phrase.
  if (lineText(pieces) !== line)
    return {
      ok: true,
      pieces: {
        lead: '',
        phrases: [{ kind: 'other', pieces: [{ t: 'word', text: line }] }],
        joins: [],
        tail: '',
      },
    };
  return { ok: true, pieces };
}
