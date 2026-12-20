// The evaluator's tree: what a step's description, value or check means, as the binder makes it from
// the grammar's one reading (src/steps/bind.ts), and the writer that writes a tree back in the form
// each position calls for. Nothing here reads text: the grammar reads every line. How a word is
// written (`contains`, `containing`, `contain`; `near`, `is near`) is the grammar's: the steps module
// hands the writer the forms of the grammar in force (`useWordForms`).
import { formByRule } from './forms.ts';
import { quantityOf } from './quantity.ts';

/** The how-many words that wrap what they count. Their meaning is one row each in quantity.ts. */
export type Quantifier = 'every' | 'some' | 'any' | 'no';
/** The count words before a number: exactly is the default, never written. */
export type CountWord = 'exactly' | 'more than' | 'fewer than' | 'at least' | 'at most' | 'the only';

// ---------- the tree ----------

export interface Value {
  kind: 'value';
  /** The text inside its delimiters. */
  text: string;
  /**
   * double: a string; number: a plain number; template: {{x}}; slot: '...'; regex: /.../;
   * kind: `a number`, any value of the value type named in `text` (the Cell contains a number), as
   * the object of a comparison word.
   */
  quote: 'double' | 'number' | 'template' | 'slot' | 'regex' | 'kind';
  /** A value type after it: "5" number, {{x}} number. */
  vtype?: string;
  /** Value types it is read as first, in order, before `vtype` (`"{{x}}" date text`: date). */
  via?: string[];
  /** A comparison modifier after it, by its adverb: `"x" loosely` (written before the verb in a step). */
  modifier?: string;
  /** A margin written after it, as written (`5 within 1`, `2 hours within 10 minutes`). */
  margin?: string;
  /** Written after `about`: as near as its value type allows. */
  about?: true;
}

export interface ValueList {
  kind: 'list';
  /** The joiner between the items: and (every one) or or (at least one). */
  by: 'and' | 'or';
  /**
   * A how-many word in front of the list: none of, 2 of, at least 2 of. It
   * says how many of the items must hold, in place of the joiner; the word is a row of quantity.ts.
   */
  how?: { word: string; n?: number };
  items: Operand[];
}

/** A position: a number counted from the start or the end, with an optional `to` end (a range). */
export interface Position {
  n: number;
  fromEnd?: boolean;
  to?: { n: number; fromEnd?: boolean };
}

export interface Thing {
  kind: 'thing';
  /** every / any / no: wraps the description to its right. */
  quant?: Quantifier;
  /** every Nth: with quant every. */
  nth?: Position;
  /** An ordinal or a range wrapping everything after it. */
  position?: Position;
  /** A count before the type: exactly (unwritten), more than, fewer than, at least, at most. */
  count?: { word: CountWord; n: number | Value; within?: number };
  /** States in front (filters before any pick). */
  states: { state: string; not?: boolean }[];
  /** The name: quoted text before the type (its associated text). */
  name?: Value;
  /** The element type, as defined (singular); undefined when only a name is given. */
  type?: string;
  /** Written as a plural (the whole set). */
  plural?: boolean;
  /** `Cell #2`: picks first. */
  pick?: number;
  /** A value type reading this thing (`Price number`, `Cells count`). */
  vtype?: string;
  /** `(the Cells containing "5") count`: the count of the whole description, written after it. */
  countAfter?: true;
  /** An in-chain quantifier's own test (`Row with every Cell checked`: checked). */
  test?: Claim;
  filters: Filter[];
  /** The article as typed (kept for writing back). */
  article?: string;
  /**
   * The head (states, name, type, pick) as a person typed it into the Workbench's rows: written as
   * it is between the how-many words and the filters, and read by the grammar with the line.
   */
  words?: string;
  /**
   * Found by a named selector from the project's selectors file rather than by its type (under
   * the hood): `the @ui.nameBox`, written `@ui.nameBox` here. A query written in the step went
   *: a query belongs in a type's definition.
   */
  query?: string;
}

export type Filter =
  | { kind: 'state'; state: string; not?: boolean }
  /** `that is a Row`: a type check as a filter; nothing is searched for. */
  | { kind: 'type'; type: string; not?: boolean }
  /** `that has a value`, `that has no value`. */
  | { kind: 'valued'; not?: boolean }
  /**
   * A part of the thing compared: `with the label "Name"`,
   * `with the identifier containing "Case"`. The identifier is what the type is found by, the text
   * in front of the type; with no comparison word it is exactly that match. The label is the label
   * itself. Any comparison word and modifier of the grammar fits; with none, the part equals.
   */
  | PartFilter
  | { kind: 'couple'; word: string; not?: boolean; object: Operand; and?: Operand }
  /**
   * Filters joined by `or`: a candidate passes when one of them does. All
   * that describes one thing is one list with one joiner; `and` is the plain list of filters.
   */
  | { kind: 'any'; items: Filter[]; not?: boolean };

/**
 * A part compared: `where the label is "Name"`, `where the identifier
 * contains /Case/`, `where the attribute "href" contains "/help"`. The comparison word is always
 * written (`is` kept as typed); `with` only relates things. A pattern in front of a type (`the
 * /^Case/ Field`) is `where the identifier contains /^Case/`, written back in front (`front`).
 */
export interface PartFilter {
  kind: 'part';
  part: string;
  /** The attribute's name, for `the attribute "href"`. */
  attr?: string;
  word?: string;
  /** Written with `is` (a word of its own that means equals unless defined). */
  is?: true;
  /** A pattern typed in front of the type. */
  front?: true;
  object: Value | ValueList;
  not?: boolean;
}

/** A value type wrapping what is on its right with `of`: `count of Rows`, `matches of /x/ in...`. */
export interface OfWrapper {
  kind: 'of';
  vtype: string;
  /** `the /x/ match in …`: the first match only. */
  first?: true;
  /** The article as typed. */
  article?: string;
  /** An extra input (the pattern of `matches of`). */
  extra?: Value;
  inside: Operand;
}

interface ItRef {
  kind: 'it';
  word: 'it' | 'them';
}

/**
 * Words as a person typed them into a piece of the Workbench's rows: written into the line as they
 * are, and read by the grammar when the line is read. Never run: the evaluator refuses it.
 */
export interface Words {
  kind: 'words';
  text: string;
}

export type Operand = Thing | Value | ValueList | OfWrapper | ItRef | Words;

export type Claim =
  | { kind: 'exists'; not?: boolean }
  | { kind: 'state'; state: string; not?: boolean }
  | { kind: 'type'; type: string; not?: boolean }
  /**
   * `has a value`, `has no value` (held 2026-12-11 15:08; Dan, 23:33: "Empty text box does not have
   * a value"): what the thing holds is not empty. 0, false and spaces are values; unset, null and
   * empty text are not.
   */
  | { kind: 'valued'; not?: boolean }
  /** A part compared, kept only when a where-filter is pushed back as a claim (no form of its own). */
  | PartFilter
  /** `is the 2nd checked Row`: the same element as the one found. */
  | { kind: 'same'; object: Operand; not?: boolean }
  /** `is` set: written `is "Open"`: a comparison word of its own, equals by default. */
  | { kind: 'couple'; word: string; not?: boolean; object: Operand; and?: Operand; is?: true }
  /**
   * Claims joined by `and` (all) or `or` (any), or a group of them:
   * `is visible and (checked or enabled)`, `contains "A" and is enabled`.
   */
  | { kind: 'all' | 'any'; items: Claim[]; not?: boolean };

export interface Check {
  subject: Operand;
  claim: Claim;
  /** The claim popped out of the subject's own filters, or `exists` was taken. */
  popped?: 'filter' | 'exists';
}

// ---------- how a word is written ----------

/** The forms of a comparison or relation word (as a filter, and as a claim about one or several), or of a type (one and many). */
export interface WordForms {
  filter: string;
  one: string;
  many: string;
}

let formsOf: (key: string) => WordForms | undefined = () => undefined;

/** Who knows how each word is written: the grammar in force (the steps module, or the Workbench's page). */
export function useWordForms(f: (key: string) => WordForms | undefined): void {
  formsOf = f;
}

/** A word in the form its place calls for; a word the grammar does not give is a relation (`near`). */
export function formFor(key: string, role: 'filter' | 'claim', plural = false): string {
  const f = formsOf(key) ?? { filter: key, one: `is ${key}`, many: `are ${key}` };
  return role === 'filter' ? f.filter : plural ? f.many : f.one;
}

/** The claim slot: the last filter of the subject's own level pops out. */
export function popClaim(subject: Operand): Check {
  // A where-filter has no claim form: it stays in the subject.
  const tail = subject.kind === 'thing' ? subject.filters[subject.filters.length - 1] : undefined;
  if (subject.kind === 'thing' && subject.filters.length && tail?.kind !== 'part' && tail?.kind !== 'any') {
    const last = subject.filters[subject.filters.length - 1] as Exclude<Filter, { kind: 'any' }>;
    const rest = { ...subject, filters: subject.filters.slice(0, -1) };
    const claim: Claim =
      last.kind === 'state'
        ? { kind: 'state', state: last.state, ...(last.not ? { not: true } : {}) }
        : last.kind === 'type'
          ? { kind: 'type', type: last.type, ...(last.not ? { not: true } : {}) }
          : last.kind === 'valued'
            ? { kind: 'valued', ...(last.not ? { not: true } : {}) }
            : last.kind === 'part'
              ? { ...last }
              : {
                  kind: 'couple',
                  word: last.word,
                  object: last.object,
                  ...(last.and ? { and: last.and } : {}),
                  ...(last.not ? { not: true } : {}),
                };
    return { subject: rest, claim, popped: 'filter' };
  }
  return { subject, claim: { kind: 'exists' }, popped: 'exists' };
}

/** Push a claim back in as the subject's last filter (when another piece is added). */
export function pushClaim(c: Check): Operand {
  // exists has no filter form; is the … (same) stays a claim; is a <Type> goes in as its filter.
  if (
    c.subject.kind !== 'thing' ||
    c.claim.kind === 'exists' ||
    c.claim.kind === 'same' ||
    c.claim.kind === 'all' ||
    c.claim.kind === 'any'
  )
    return c.subject;
  const f: Filter =
    c.claim.kind === 'state'
      ? { kind: 'state', state: c.claim.state, ...(c.claim.not ? { not: true } : {}) }
      : c.claim.kind === 'type'
        ? { kind: 'type', type: c.claim.type, ...(c.claim.not ? { not: true } : {}) }
        : c.claim.kind === 'valued'
          ? { kind: 'valued', ...(c.claim.not ? { not: true } : {}) }
          : c.claim.kind === 'part'
            ? { ...c.claim }
            : {
                kind: 'couple',
                word: (c.claim as Extract<Claim, { kind: 'couple' }>).word,
                object: (c.claim as Extract<Claim, { kind: 'couple' }>).object,
                ...((c.claim as Extract<Claim, { kind: 'couple' }>).and
                  ? { and: (c.claim as Extract<Claim, { kind: 'couple' }>).and }
                  : {}),
                ...(c.claim.not ? { not: true } : {}),
              };
  return { ...c.subject, filters: [...c.subject.filters, f] };
}

// ---------- writing back: the form each position calls for ----------

const ORD = (n: number) =>
  `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

function posText(p: Position): string {
  const one = (x: { n: number; fromEnd?: boolean }) =>
    x.fromEnd ? (x.n === 1 ? 'last' : `${ORD(x.n)} from last`) : ORD(x.n);
  return p.to ? `${one(p)} to ${one(p.to)}` : one(p);
}

function valueText(v: Value): string {
  const body =
    v.quote === 'double'
      ? `"${v.text.replace(/(["\\])/g, '\\$1')}"`
      : v.quote === 'template'
        ? `{{${v.text}}}`
        : v.quote === 'slot'
          ? `'${v.text}'`
          : v.quote === 'regex'
            ? `/${v.text}/`
            : v.quote === 'kind'
              ? `${/^[aeiou]/i.test(v.text) ? 'an' : 'a'} ${v.text}`
              : v.text;
  const typed = v.vtype ? `${body} ${[...(v.via ?? []), v.vtype].join(' ')}` : body;
  const near = v.about ? `about ${typed}` : typed;
  const within = v.margin !== undefined ? `${near} within ${v.margin}` : near;
  return v.modifier ? `${within} ${v.modifier}` : within;
}

/** Is the operand several things (the claim agrees with it)? */
export function isPlural(o: Operand): boolean {
  // A value type reading its left side (`Rows count`) is one value.
  if (o.kind === 'thing') {
    // A how-many word sets the number by its own row (quantity.ts): some Rows are, every Row is.
    if (o.quant) return quantityOf(o.quant)?.noun === 'many';
    return o.vtype !== 'count' && (!!o.plural || (o.count !== undefined && o.count.n !== 1));
  }
  if (o.kind === 'list') return o.by === 'and';
  return o.kind === 'it' && o.word === 'them';
}

function typeText(th: Thing): string {
  if (!th.type) return '';
  // In a chain `no` keeps the plural as written (`Row with no Cells checked`); a subject's
  // quantifier is written singular by writeCheck.
  // `some` takes the plural (with some Cells); every, any and a subject's no the singular.
  const many =
    th.quant === 'no'
      ? !!th.plural
      : th.quant
        ? quantityOf(th.quant)?.noun === 'many'
        : th.count
          ? th.count.n !== 1
          : !!th.plural;
  if (!many) return th.type;
  // The grammar's many form of the type; a name it does not give takes the usual rule.
  return formsOf(th.type)?.many ?? th.type.replace(/\S+$/, (w) => formByRule(w, 'plural'));
}

export function writeOperand(o: Operand): string {
  switch (o.kind) {
    case 'value':
      return valueText(o);
    case 'list': {
      const parts = o.items.map(writeOperand);
      // A how-many word in front: the items stand bare after it (none of "A" "B", at least 2 of …).
      if (o.how)
        return `${o.how.word === 'no' ? 'none of' : `${o.how.word === 'exactly' ? '' : `${o.how.word} `}${o.how.n} of`} ${parts.join(' ')}`;
      if (o.items.every((x) => x.kind === 'value'))
        return parts.length > 1
          ? `${parts.slice(0, -1).join(' ')} ${o.by} ${parts[parts.length - 1]}`
          : parts[0];
      return parts.join(` ${o.by} `);
    }
    case 'it':
      return o.word;
    case 'words':
      return o.text;
    case 'of':
      return `${o.article ? `${o.article} ` : ''}${o.extra ? (o.extra.quote === 'kind' ? o.extra.text : valueText(o.extra)) : ''} ${o.first ? 'match' : 'matches'} in ${writeOperand(o.inside)}`;
    case 'thing': {
      if (o.countAfter) return `(${writeOperand({ ...o, vtype: undefined, countAfter: undefined })}) count`;
      const parts: string[] = [];
      if (o.quant) parts.push(o.quant);
      if (o.nth) parts.push(posText(o.nth));
      if (!o.quant && o.article) parts.push(o.article);
      if (o.position) parts.push(posText(o.position));
      if (o.count) {
        if (o.count.word !== 'exactly') parts.push(o.count.word);
        // the only "Save" Button: the count one is not written.
        if (!(o.count.word === 'the only' && o.count.n === 1))
          parts.push(typeof o.count.n === 'number' ? String(o.count.n) : valueText(o.count.n));
      }
      if (o.words !== undefined) parts.push(o.words);
      else {
        for (const s of o.states) parts.push(s.not ? `not ${s.state}` : s.state);
        if (o.name) parts.push(valueText(o.name));
        const fp = o.filters.find((f): f is PartFilter => f.kind === 'part' && !!f.front);
        if (fp) parts.push(writeOperand(fp.object));
        if (o.type) parts.push(typeText(o));
        if (o.pick !== undefined) parts.push(`#${o.pick}`);
        if (o.vtype) parts.push(o.vtype);
      }
      if (o.test) parts.push(writeTest(o.test));
      // A `that` clause joins the one before with `and` only when that one is a `that` clause too
      // (`and that` needs a `that` before it): `containing "Open" that is a Row`.
      const isThat = (f: Filter | undefined) =>
        !!f && (f.kind === 'type' || f.kind === 'valued' || f.kind === 'state');
      o.filters.forEach((f, k) => {
        if (k && f.kind !== 'state' && !(isThat(f) && !isThat(o.filters[k - 1]))) parts.push('and');
        if (f.kind === 'type') {
          parts.push(
            `that ${o.plural && !o.quant ? 'are' : 'is'} ${f.not ? 'not ' : ''}${/^[aeiou]/i.test(f.type) ? 'an' : 'a'} ${f.type}`,
          );
        } else if (f.kind === 'part') {
          if (!f.front) parts.push(`where ${partText(f)}`);
        } else if (f.kind === 'valued') {
          parts.push(`that ${o.plural && !o.quant ? 'have' : 'has'} ${f.not ? 'no' : 'a'} value`);
        } else if (f.kind === 'state') {
          // After a pick a state reads "that is checked"; elsewhere it is written in front.
          parts.push(`that ${o.plural && !o.quant ? 'are' : 'is'} ${f.not ? 'not ' : ''}${f.state}`);
        } else if (f.kind === 'any') {
          parts.push(
            `(${f.items.map((x) => writeOperand({ kind: 'thing', states: [], filters: [x] }).replace(/^\S*\s*/, '')).join(' or ')})`,
          );
        } else {
          parts.push(`${f.not ? 'not ' : ''}${formFor(f.word, 'filter')} ${writeOperand(f.object)}`);
          if (f.and) parts.push(`and ${writeOperand(f.and)}`);
        }
      });
      return parts.join(' ');
    }
  }
}

/** The parts of a thing that `with the …` names. */
export const PART_WORDS = new Set(['identifier', 'label', 'text', 'value', 'content']);

function partText(f: PartFilter): string {
  const cmp = writeClaim(
    {
      kind: 'couple',
      word: f.word ?? 'equals',
      object: f.object,
      ...(f.is ? { is: true } : {}),
      ...(f.not ? { not: true } : {}),
    },
    false,
  );
  return `the ${f.part}${f.attr !== undefined ? ` "${f.attr.replace(/(["\\])/g, '\\$1')}"` : ''} ${cmp}`;
}

function writeTest(c: Claim): string {
  return c.kind === 'state' ? `${c.not ? 'not ' : ''}${c.state}` : '';
}

/** The claim in its claim form, agreeing with its subject. */
export function writeClaim(c: Claim, plural: boolean): string {
  const be = plural ? 'are' : 'is';
  switch (c.kind) {
    case 'exists':
      return c.not ? `${plural ? 'do' : 'does'} not exist` : plural ? 'exist' : 'exists';
    case 'state':
      return `${be} ${c.not ? 'not ' : ''}${c.state}`;
    case 'type':
      return `${be} ${c.not ? 'not ' : ''}${/^[aeiou]/i.test(c.type) ? 'an' : 'a'} ${c.type}`;
    case 'valued':
      return `${plural ? 'have' : 'has'} ${c.not ? 'no' : 'a'} value`;
    case 'part':
      return `where ${partText(c)}`;
    case 'same':
      return `${be} ${c.not ? 'not ' : ''}${writeOperand(c.object)}`;
    case 'all':
    case 'any': {
      const inner = c.items.map((x) => writeClaim(x, plural)).join(c.kind === 'all' ? ' and ' : ' or ');
      return c.not ? `not (${inner})` : `(${inner})`;
    }
    case 'couple': {
      const obj = `${writeOperand(c.object)}${c.and ? ` and ${writeOperand(c.and)}` : ''}`;
      if (c.is) return `${be} ${c.not ? 'not ' : ''}${obj}`;
      if (!c.not) return `${formFor(c.word, 'claim', plural)} ${obj}`;
      const claimForm = formFor(c.word, 'claim', plural);
      if (/^(is|are) /.test(claimForm)) return `${be} not ${claimForm.replace(/^(is|are) /, '')} ${obj}`;
      return `${plural ? 'do' : 'does'} not ${formFor(c.word, 'claim', true)} ${obj}`;
    }
  }
}

/** A check written back: the subject, then its claim (exists stays unwritten when it popped). */
export function writeCheck(c: Check): string {
  const plural = isPlural(c.subject);
  // A quantified subject is one member at a time: `no Row is checked`.
  const subj = writeOperand(
    c.subject.kind === 'thing' && c.subject.quant === 'no' ? { ...c.subject, plural: false } : c.subject,
  );
  if (c.claim.kind === 'exists' && c.popped === 'exists') return subj;
  return `${subj} ${writeClaim(c.claim, plural)}`;
}

/** Every quantified operand in a query, for the one-quantified-slot rule. */
export function quantifiedIn(o: Operand | undefined): Thing[] {
  if (!o) return [];
  if (o.kind === 'thing' && o.quant) return [o];
  return [];
}
