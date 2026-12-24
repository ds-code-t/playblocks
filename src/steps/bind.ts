// The core of reading a step. A line is read by the grammar backbone, which alone
// says what may be written and what it means structurally; this file binds the one reading to the
// runner's plan. Nothing here reads text: every decision is made on the reading tree.
//
// Binding is decoupled the way the grammar is (principles 21 and 22): what a thing, a claim or a
// check is comes from the template that made it; what a verb does comes from a binder looked up by
// the verb's key (`defineBinder`), without touching the grammar. A verb with no binder has no
// meaning, and a line that uses it is refused. The plan is made here and nowhere else: a step
// reaches the runner only as the binding of the backbone's reading.
import {
  customRead,
  customSlots,
  endAt,
  type Engine,
  lookup,
  type Reading,
  type ReadingNode,
  read,
  readingEnd,
  readThing,
  slotTakes,
  slotWritten,
  timeOfClaim,
  wordsTagged,
} from '../backbone/index.ts';
import { failureOf } from './modes.ts';

/**
 * What the failure of a step does, by the meaning of the mode word in front of it (`verify`: keep
 * going, marked failed): nothing when it stops the test, as with no mode word. A mode word with no
 * meaning is refused when the line is read, as a verb with none is.
 */
function failureBy(mode: string | undefined, c: BindCtx): 'soft' | 'ignore' | undefined {
  if (mode === undefined) return undefined;
  const how = failureOf(mode);
  if (!how)
    throw new PbError('E_INPUT', `cannot read "${c.line}": \`${mode}\` has no meaning in this profile`, {
      possibleCause: `this may be because a mode word says what a step's failure does in its meaning (define('mode word', '${mode}', { meaning: { ifItFails: 'soft' } }), or 'stop' or 'ignore')`,
    });
  return how === 'stop' ? undefined : how;
}
import { modifierOf, saysWhen } from './adverbs.ts';
import type { Description } from '../element-types/index.ts';
import { getCategory, nests, stateAskedOf } from '../element-types/index.ts';
import type { KeysBySystem } from '../driver/index.ts';
import type {
  Check,
  Claim,
  Filter,
  FoundValue,
  Operand,
  Position,
  Sum,
  Thing,
  Value,
  ValueList,
} from '../lexicon/index.ts';
import {
  allOfIt,
  areValues,
  type Slot,
  isCount,
  isPluralAlone,
  rangeOf,
  readsMember,
  checkQuantifiedSlots,
  countWordOf,
  DURATION_UNITS,
  foundName,
  comparesValues,
  ofWords,
  convert,
  isBareNumber,
  ORDER_WORDS,
  isDataType,
  isKindOfValue,
  memberRead,
  readValue,
  saidRead,
  isValue,
  looksInside,
  neverFound,
  notAdded,
  spanUnit,
  thingIsNoValue,
  unitFamily,
  valueTypeDef,
  whyNot,
} from '../lexicon/index.ts';
import { editDistance, PbError, withArticle } from '../registry/index.ts';
import { isSetting, refusal, settingFrom, unknownSetting } from '../settings/index.ts';
import { byBoxes } from '../snapshot/index.ts';
import { ledgerName } from '../data/index.ts';
import {
  type Plan,
  type PlanParts,
  type StepAction,
  type WheneverRow,
  isCheck,
  isGesture,
  leads,
  listOf,
  waitsForArrival,
  waitsForValue,
  word,
  wordRead,
} from './grammar.ts';
import { WHENEVER_ON } from './whenon.ts';
import { IT, readName } from './itvalue.ts';
import { isMany } from './tally.ts';
import {
  hasReference,
  isExpression,
  isReference,
  isSteady,
  keepsSaved,
  onlyReference,
  quotedWords,
  reference,
  whyNeverSaved,
} from '../template/index.ts';

// ---------- the reading tree ----------

type N = ReadingNode;
const isNode = (r: unknown): r is N => typeof r === 'object' && r !== null && !Array.isArray(r) && 'is' in r;
const idOf = (n: N): string => n.is.split('/')[0];
const tagOf = (n: N): string | undefined => n.is.split('/')[1];
const many = (r: unknown): Reading[] =>
  r === undefined
    ? []
    : Array.isArray(r)
      ? (r as Reading[])
      : isNode(r) && Array.isArray(r.items) && !r.join
        ? (r.items as Reading[])
        : [r as Reading];
const str = (r: unknown): string | undefined => (typeof r === 'string' ? r : undefined);

/** A reading the binder cannot run, said where it stands. */
function cannot(n: N | undefined, line: string, what: string, cause?: string): PbError {
  const at = n ? line.slice(n.at, endAt(n) ?? n.at + 24) : line;
  return new PbError('E_UNSUPPORTED', `${what}: "${at}"`, cause ? { possibleCause: cause } : {});
}

// ---------- values ----------

/** The slot a token of the line is, with the kinds of what may fill it by the grammar in force. */
function slotIn(tok: string, c: BindCtx): Slot | undefined {
  const slot = slotWritten(tok);
  if (!slot) return undefined;
  const { things, values } = slotTakes(c.engine.defs, slot);
  return {
    written: slot.written,
    ...(things.length ? { things } : {}),
    ...(values.length ? { values } : {}),
  };
}

/** Whether a value of the line is a slot that a thing may fill, read as a kind of value or not (`'Textbox: {{x}}' value`). */
function slotForThing(r: Reading | undefined, c: BindCtx): boolean {
  const tok = isNode(r) && (idOf(r) === 'lit.typed' || idOf(r) === 'ref.typed') ? r.of : r;
  return typeof tok === 'string' && !!slotIn(tok, c)?.things;
}

/** Whether what fills a slot has to be of a kind the line says. */
const hasKinds = (o: Operand | undefined): boolean =>
  o?.kind === 'value' && !!(o.slot?.things || o.slot?.values);

/** A written value (a token of the line) as the evaluator's value. */
function litValue(tok: string, c?: BindCtx): Value {
  if (tok.startsWith('"')) return { kind: 'value', quote: 'double', text: quotedWords(tok.slice(1, -1)) };
  if (tok.startsWith('[~')) return { kind: 'value', quote: 'double', text: tok };
  const slot = slotWritten(tok);
  if (slot)
    return { kind: 'value', quote: 'template', text: slot.ref, ...(c ? { slot: slotIn(tok, c) } : {}) };
  const fence = /^('+)([\s\S]*)\1$/.exec(tok);
  if (fence) return { kind: 'value', quote: 'single', text: fence[2] };
  if (tok.startsWith('/')) {
    const end = tok.lastIndexOf('/');
    const flags = tok.slice(end + 1);
    return { kind: 'value', quote: 'regex', text: tok.slice(1, end), ...(flags ? { flags } : {}) };
  }
  const ref = onlyReference(tok);
  if (ref !== undefined) return { kind: 'value', quote: 'template', text: ref };
  if (/^-?\d/.test(tok)) return { kind: 'value', quote: 'number', text: tok };
  return { kind: 'value', quote: 'double', text: tok };
}

/** A written value a thing or another value is held against: a number is one a number can hold. */
function heldValue(tok: string, c: BindCtx): Value {
  const v = litValue(tok, c);
  const why = v.quote === 'number' ? whyNot(v.text, 'number') : undefined;
  if (why)
    throw new PbError('E_INPUT', `cannot read "${c.line}": ${why.message}`, {
      possibleCause: `this may be because it is the name of something written in digits (an order, an account): in quotes it is compared as text ("${v.text}")`,
    });
  return v;
}

/** A written value as the runner's text slot holds it: quotes off, references kept as written. */
function textOf(tok: string): string {
  const v = litValue(tok);
  if (v.quote === 'template') return `{{${v.text}}}`;
  if (v.quote === 'regex') return tok;
  return v.text;
}

/** So many of a unit of time in milliseconds, the unit as long as the durations in force say. */
function spanOf(count: number, unit: Reading | undefined): number {
  const ms = spanUnit(str(unit) ?? '');
  if (ms === undefined)
    throw new PbError('E_INPUT', `nothing says how long ${str(unit)} is, as a unit of time`);
  return count * ms;
}

/** How long a stretch of time named like a noun is, in milliseconds (`the last 5 seconds`, `the last minute`). */
const windowOf = (n: N): number =>
  spanOf(
    isNode(n.position) && n.position.count !== undefined ? Number(n.position.count) : 1,
    n.unit as Reading,
  );

/** An amount of time in milliseconds (`2 minutes`). */
const msOf = (n: N): number | undefined =>
  idOf(n) === 'lit.amount' ? spanOf(Number(n.count), n.unit as Reading) : undefined;

/** A written value as the runner's text slot holds it: quotes off, references kept as written. */
function slotText(r: Reading | undefined): string | undefined {
  if (r === undefined) return undefined;
  if (typeof r === 'string') return textOf(r);
  if (idOf(r) === 'lit.amount') return `${r.count} ${r.unit}${Number(r.count) === 1 ? '' : 's'}`;
  if (idOf(r) === 'lit.typed' || idOf(r) === 'ref.typed') return slotText(r.of as Reading);
  return undefined;
}

/** Refuses a kind of value that stands where a value does (`save every zip-code as "z"`): nothing says where one is looked for. */
function noKind(o: Operand, at: Reading, c: BindCtx): void {
  if (o.kind !== 'value' || o.quote !== 'kind') return;
  throw cannot(
    isNode(at) ? at : undefined,
    c.line,
    `nothing says where the ${o.text} is`,
    `this may be because it is looked for in a text (the first ${o.text} in "{{x}}"), or a thing or a value is read as one (the "…" Text ${o.text})`,
  );
}

/** What one part reads what stands before it as: a member of it (`memberRead`), or a value type. */
const readOf = (p: N): string | undefined =>
  p.member !== undefined
    ? memberRead(String(p.member), p.name === undefined ? undefined : textOf(p.name as string))
    : str(p.type);

/** What a value is read through, in turn (`"{{x}}" date text`: as a date, then as text; `date's month`). */
const typesOf = (r: N): string[] =>
  many(r.parts).flatMap((p) => {
    const as = isNode(p) ? readOf(p) : undefined;
    return as ? [as] : [];
  });

/** What a value is made of or found in is the evaluator's to read, piece by piece. */
const MADE = new Set(['sum', 'noun.value']);

/** The written values under a reading that are read through value types, or stand in a slot, as the plan says them. */
function readAs(r: Reading, c: BindCtx): Pick<StepAction, 'readAs'> {
  const found: NonNullable<StepAction['readAs']> = [];
  const look = (x: unknown): void => {
    if (Array.isArray(x)) x.forEach(look);
    else if (typeof x === 'string') {
      const slot = slotIn(x, c);
      if (slot) found.push({ written: textOf(x), types: [], slot });
    } else if (isNode(x) && !MADE.has(idOf(x))) {
      if (idOf(x) === 'lit.typed' || idOf(x) === 'ref.typed') {
        const slot = typeof x.of === 'string' ? slotIn(x.of, c) : undefined;
        found.push({ written: slotText(x) ?? '', types: typesOf(x), ...(slot ? { slot } : {}) });
      } else for (const [k, v] of Object.entries(x)) if (k !== 'is' && k !== 'at') look(v);
    }
  };
  look(r);
  return found.length ? { readAs: found } : {};
}

/**
 * The values a line itself says are secrets, wherever one may stand in it (a description, a context, a
 * loop, a condition, a whenever line's step): what it reads through `mask`, and what it keeps secret.
 */
export function secretsSaid(reading: Reading): string[] {
  const found: string[] = [];
  const say = (r: Reading | undefined) => {
    const text = slotText(r);
    if (text) found.push(text);
  };
  const look = (x: unknown): void => {
    if (Array.isArray(x)) x.forEach(look);
    if (!isNode(x)) return;
    if (typesOf(x).includes('mask')) say(x.of as Reading | undefined);
    if (many(x.options).includes('kept secret')) say(x.a as Reading | undefined);
    Object.values(x).forEach(look);
  };
  look(reading);
  return found;
}

/** `immediately`, wherever it stands in a phrase: the phrase looks once, now, and waits for nothing. */
function looksOnce(r: Reading, c: BindCtx): Pick<StepAction, 'once'> {
  const says = (x: unknown): boolean =>
    Array.isArray(x)
      ? x.some(says)
      : isNode(x) &&
        ((typeof x.adverb === 'string' && saysWhen(x.adverb, c.engine.defs)) || Object.values(x).some(says));
  return says(r) ? { once: true } : {};
}

/** A piece of the line as it was written (`2 megabytes`). */
function writtenText(r: N, c: BindCtx): string {
  return c.line.slice(r.at, endAt(r) ?? r.at).trim();
}

/** A margin as written: a number, or an amount in a unit (`within 10 minutes`). */
function marginText(by: Reading, c: BindCtx): string {
  // A margin is read by what it is a margin of, whatever kind is named after it (`within "1.5" number`).
  if (isNode(by) && idOf(by) === 'lit.typed') return textOf(by.of as string);
  return isNode(by) ? writtenText(by, c) : textOf(by);
}

// ---------- things: the evaluator's query tree, from the noun templates ----------

const REL: Record<string, string> = { for: 'in', from: 'in' };

const ORDINAL = (s: string): number => Number.parseInt(s, 10);

function positionOf(n: N, line: string): Position | undefined {
  if (idOf(n) === 'position.nth') {
    if (tagOf(n) === 'range') return { n: ORDINAL(str(n.from) ?? ''), to: { n: ORDINAL(str(n.to) ?? '') } };
    if (tagOf(n) === 'tolast') return { n: ORDINAL(str(n.from) ?? ''), to: { n: 1, fromEnd: true } };
    if (tagOf(n) === 'tofromlast')
      return { n: ORDINAL(str(n.from) ?? ''), to: { n: ORDINAL(str(n.to) ?? ''), fromEnd: true } };
    return { n: ORDINAL(str(n.nth) ?? ''), ...(tagOf(n) === 'fromlast' ? { fromEnd: true } : {}) };
  }
  if (idOf(n) === 'position.end') {
    const k = n.count !== undefined ? Number(n.count) : undefined;
    if (n.word === 'first') return k ? { n: 1, to: { n: k } } : { n: 1 };
    if (n.word === 'last')
      return k ? { n: k, fromEnd: true, to: { n: 1, fromEnd: true } } : { n: 1, fromEnd: true };
    return undefined; // next, previous, new, other: the binder of the verb that takes them reads them
  }
  throw cannot(n, line, 'this position cannot be read');
}

function pickOf(p: string): { pick?: number; position?: Position } {
  const range = /^#(\d+) to #(\d+)$/.exec(p);
  if (range) return { position: { n: Number(range[1]), to: { n: Number(range[2]) } } };
  const last = /^#(\d+) from last$/.exec(p);
  if (last) return { position: { n: Number(last[1]), fromEnd: true } };
  return { pick: Number(p.slice(1)) };
}

/** What the binder knows while it reads one line. */
interface BindCtx {
  line: string;
  engine: Engine;
  /**
   * The line is a step's, so a Browser, a Tab or an App a thing says it is in is gone to. A description
   * read by itself (an agent's find) is of one page, where a Tab is one of its elements.
   */
  leads?: true;
}

/**
 * What a relation is to. A value may stand after `in` (`in {{orders}}`); a thing on the screen is in no
 * value read off another, where the type written there would say nothing.
 */
function placed(r: N, word: string, c: BindCtx): Operand {
  const o = operand(r.obj as Reading, c);
  if (word === 'in' && (o.kind === 'sum' || o.kind === 'found'))
    throw cannot(
      r,
      c.line,
      'a thing is in another thing or in stored data, never in a value that is made or found',
    );
  const type = word === 'in' && (o.kind === 'thing' || o.kind === 'of') ? o.vtype : undefined;
  if (type)
    throw cannot(
      r,
      c.line,
      `nothing is in the ${saidRead(type)} of a thing`,
      `this may be because the ${saidRead(type)} is that of what is asked for: it goes right after it (every Cell text in the "Orders" Table, every Cell's label in the "Orders" Table)`,
    );
  return o;
}

/** What is said after the nouns of a line, each once something has read it (`everythingRead`). */
const taken = new WeakSet<N>();
const take = <R extends Reading>(r: R): R => {
  if (isNode(r)) taken.add(r);
  return r;
};

/**
 * Refuse a line that says something of a thing that nothing has read: a step would act on what the line
 * rules out. So does an `or` with one thing said of it: the other was meant to be tried too. What a `whenever`
 * line runs is read when it runs.
 */
function everythingRead(r: Reading, line: string): void {
  const look = (x: unknown): void => {
    if (Array.isArray(x)) x.forEach(look);
    if (!isNode(x)) return;
    const said = many(x.filters);
    if (x.join === 'or' && said.length === 1)
      throw cannot(
        isNode(said[0]) ? said[0] : x,
        line,
        '"or" stands between two things said, and here is one',
        'this may be because another thing was meant to be tried: each is named (the "Pay" Button or the "Buy" Button in the 2nd Row)',
      );
    const left = said.find((f) => isNode(f) && !taken.has(f)) as N | undefined;
    if (left)
      throw cannot(
        left,
        line,
        'nothing reads what is said here',
        'this may be because what it stands after is taken by its name or its kind alone, whatever else is said of it',
      );
    for (const [k, v] of Object.entries(x)) if (!(k === 'step' && idOf(x) === 'step.whenever')) look(v);
  };
  look(r);
}

function filterOf(r: Reading, c: BindCtx): Filter[] {
  if (!isNode(r)) throw cannot(undefined, c.line, 'a description that cannot be read');
  take(r);
  switch (idOf(r)) {
    case 'relation.filter': {
      const word = REL[str(r.word) ?? ''] ?? (r.word as string);
      return [{ kind: 'couple', word, object: placed(r, word, c), ...(r.not ? { not: true } : {}) }];
    }
    case 'span.filter':
      return [
        {
          kind: 'couple',
          word: 'between',
          object: operand(r.from as Reading, c),
          and: operand(r.to as Reading, c),
          ...(r.not ? { not: true } : {}),
        },
      ];
    case 'claimverb.filter': {
      const part = r.word === 'with' ? valueHeld(r.obj as Reading, c) : undefined;
      if (part) return filtersOfClaim(not(part, r.not), r, c);
      const { object, none } = against(r.obj as Reading, c);
      return [{ kind: 'couple', word: r.word as string, object, ...(none !== !!r.not ? { not: true } : {}) }];
    }
    case 'alone.filter':
      // `existing`: everything found exists; `not existing` finds nothing.
      if (r.not) throw cannot(r, c.line, '"not existing" describes nothing that can be found');
      return [];
    case 'whose': {
      // A claim about a member, asked of what has it.
      const read = [readOf(r) as string, ...typesOf(r)];
      return [{ kind: 'part', read, claim: claimOf(r.claim as Reading, c).claim }];
    }
    case 'that': {
      // A past tense inside a description is read as it is now: the runner's look-back is a
      // check's, and a description finds what is on the page.
      const b = claimOf(r.claim as Reading, c);
      return filtersOfClaim(b.claim, r, c);
    }
    default:
      throw cannot(r, c.line, 'this description cannot be read');
  }
}

/** What is said of a value after its name, as claims about it: `that is greater than 9`, `containing "a"`. */
function conditionOf(r: N, c: BindCtx): Claim | undefined {
  const asClaim = (f: Filter): Claim =>
    f.kind === 'any' ? { ...f, items: f.items.map(asClaim) } : (f as Claim);
  const items = many(r.filters)
    .flatMap((f) => filterOf(f, c))
    .map(asClaim);
  return items.length > 1 ? { kind: r.join === 'or' ? 'any' : 'all', items } : items[0];
}

/**
 * `with a value`, `with a value that is greater than 5`: what a thing holds, that it holds something
 * and as the line says. A kind of value (`a number`) is none: it is looked for in the thing's text.
 */
function valueHeld(r: Reading, c: BindCtx): Claim | undefined {
  if (!isNode(r) || idOf(r) !== 'noun.value' || r.type !== 'value') return undefined;
  if (r.name !== undefined)
    throw cannot(
      r,
      c.line,
      'a value is compared, not named',
      'this may be because the text is what it holds (with a value that is "…", containing "…")',
    );
  const said = conditionOf(r, c);
  const claim: Claim = said ? { kind: 'part', read: ['value'], claim: said } : { kind: 'valued' };
  return not(claim, r.det === 'no');
}

/**
 * What a comparing word is held against, and whether it says there is none (`contains no number`
 * holds where `contains a number` does not).
 */
function against(r: Reading, c: BindCtx): { object: Operand; none: boolean } {
  const none = isNode(r) && idOf(r) === 'noun.value' && r.det === 'no';
  const object = operand(none ? ({ ...(r as N), det: 'a' } as N) : r, c);
  const no = object.kind === 'list' && object.items.find((x) => x.kind === 'found' && x.quant === 'no');
  if (no) throw notInList(foundName(no as FoundValue), r as N, c);
  return { object, none };
}

/** The refusal of `no email` among other things a comparing word is held against. */
const notInList = (name: string, at: N, c: BindCtx): PbError =>
  cannot(
    at,
    c.line,
    `"no ${name}" stands alone after its comparing word, not in a list`,
    `this may be because the whole list is denied (does not contain ${withArticle(name)} or …)`,
  );

function filtersOfClaim(cl: Claim, at: N, c: BindCtx): Filter[] {
  switch (cl.kind) {
    case 'exists':
      if (cl.not) throw cannot(at, c.line, '"that does not exist" describes nothing that can be found');
      return [];
    case 'state':
    case 'type':
    case 'valued':
    case 'part':
    case 'couple':
      return [cl as Filter];
    case 'all':
      return cl.not
        ? [
            {
              kind: 'any',
              items: cl.items.flatMap((x) => filtersOfClaim({ ...x, not: !x.not } as Claim, at, c)),
            },
          ]
        : cl.items.flatMap((x) => filtersOfClaim(x, at, c));
    case 'any': {
      const items = cl.items.flatMap((x) => filtersOfClaim(x, at, c));
      return [{ kind: 'any', items, ...(cl.not ? { not: true } : {}) }];
    }
    case 'same':
      throw cannot(at, c.line, '"that is the …" names one thing; as a description it says nothing more');
  }
}

/** A name a line gives, or reads something by: nothing fills a reference in it, so none stands there. */
function plainName(r: N, line: string): string {
  const name = textOf(r.name as string);
  if (!hasReference(name)) return name;
  throw cannot(
    r,
    line,
    'the name of what is kept is written as it is',
    `this may be because the name comes from a reference; a reference reads what is kept itself ({{users}})`,
  );
}

/** What is kept under the name a line writes (`the "users" data`): the reference that name makes. */
const keptUnder = (r: N, c: BindCtx): Value => ({
  kind: 'value',
  quote: 'template',
  text: plainName(r, c.line),
});

/** A noun or a value as the evaluator's operand. */
function operand(r: Reading, c: BindCtx): Operand {
  if (typeof r === 'string') return heldValue(r, c);
  switch (idOf(r)) {
    case 'noun.thing':
      return thingOf(r, c);
    case 'thing.selector':
      // A named selector (under the hood).
      return { kind: 'thing', states: [], filters: [], article: 'the', query: String(r.selector) };
    case 'noun.of': {
      const det = r.det as Reading;
      if (!isNode(r.of) && many(r.filters).length)
        throw cannot(
          r,
          c.line,
          'what is kept under a name is not narrowed here',
          'this may be because the things are described where they are found (save every Row containing "Ada" as "rows"), or the items of data are (every Data Row in {{rows}} …)',
        );
      // What is said after the set describes the set: `all of the Rows containing "Ada"`.
      const of = isNode(r.of) ? setOf(r) : (r.of as Reading);
      // `exactly 4 of the Rows within 1`: the margin stands after the noun, and is the count's.
      const counted = isNode(det) && (idOf(det) === 'order.of' || idOf(det) === 'of.number');
      const margin = counted && isNode(of) && of.det === 'the' && isNode(of.within) ? of.within : undefined;
      const within = margin ? { within: Number(margin.by) } : {};
      const { within: _, ...plain } = (margin ? of : {}) as N;
      const named = operand(margin ? (plain as N) : of, c);
      const inner: Operand =
        named.kind === 'it' ? { kind: 'thing', states: [], filters: [], among: named } : named;
      // So many of a list of values: `none of ("Save" and "Delete")`, `any of (the "Color" Dropdown's options)`.
      const readOff =
        (inner.kind === 'thing' || inner.kind === 'of') &&
        !!readsMember(inner.vtype) &&
        !isCount(inner.vtype);
      if (inner.kind === 'list' || inner.kind === 'value' || readOff) {
        const items = inner.kind === 'list' ? inner.items : [inner];
        const n = (x: unknown) => Number.parseInt(String(x), 10);
        const how: { word: string; n?: number } | undefined =
          isNode(det) && (idOf(det) === 'of.quant' || idOf(det) === 'of.quant.act')
            ? {
                word:
                  (
                    { every: 'every', all: 'every', any: 'any', no: 'no', none: 'no', some: 'any' } as Record<
                      string,
                      string
                    >
                  )[str(det.word) ?? ''] ?? (str(det.word) as string),
              }
            : isNode(det) && idOf(det) === 'order.of'
              ? orderedCount(det, c)
              : isNode(det) && idOf(det) === 'of.number'
                ? { word: 'exactly', n: n(det.count) }
                : undefined;
        if (!how) throw cannot(r, c.line, 'this how-many word cannot be read');
        return { kind: 'list', by: 'or', items, how };
      }
      if (inner.kind !== 'thing') throw cannot(r, c.line, 'so many of what is not a set of things');
      const base: Thing = { ...inner, article: undefined, quant: undefined, count: undefined };
      if (isNode(det) && (idOf(det) === 'of.quant' || idOf(det) === 'of.quant.act')) {
        const w = str(det.word) as Thing['quant'];
        return { ...base, quant: w };
      }
      if (isNode(det) && idOf(det) === 'order.of')
        return { ...base, count: { ...orderedCount(det, c), ...within } };
      if (isNode(det) && idOf(det) === 'of.number')
        return { ...base, count: { word: 'first', n: Number.parseInt(String(det.count), 10), ...within } };
      throw cannot(r, c.line, 'this how-many word cannot be read');
    }
    case 'noun.part':
      return partsOn(operand(r.of as Reading, c), r.parts as Reading, r, c);
    case 'noun.its': {
      const it: Operand = { kind: 'it', word: tagOf(r) === 'many' ? 'them' : 'it' };
      return partsOn({ kind: 'of', vtype: readOf(r) as string, inside: it }, r.parts as Reading, r, c);
    }
    case 'noun.member':
      return ofItsOwn(r, c, str(r.member) ?? '', r.name === undefined ? undefined : textOf(r.name as string));
    case 'noun.value': {
      // `a number`: a kind of value, as the object of a comparison.
      const type = str(r.type) ?? '';
      if (namesOwn(r, type, c)) return ofItsOwn(r, c, type);
      if (many(r.filters).some(looksIn)) return foundOf(r, c);
      if (r.det === 'no') throw notInList(type, r, c);
      const that = conditionOf(r, c);
      if (r.name === undefined) {
        // `at least 2 numbers`, `the first date`, `every email`: which of those in a text.
        if (r.position !== undefined || tagOf(r) === 'many' || typeof r.det !== 'string' || r.det === 'every')
          throw nowhere(type, r, c);
        return { kind: 'value', quote: 'kind', text: type, ...(that ? { that } : {}) };
      }
      if (that)
        throw cannot(r, c.line, `${withArticle(type)} named by its value says all there is to say of it`);
      // `the "users" data`: what is kept under that name, as `{{users}}` gives it.
      if (type === 'data') return keptUnder(r, c);
      return { ...litValue(r.name as string, c), vtype: type };
    }
    case 'noun.a.part': {
      const { parts, ...thing } = r;
      return partsOn(thingOf({ ...thing, is: 'noun.thing' } as N, c), parts as Reading, r, c);
    }
    case 'sum':
      return sumOf(r, c);
    case 'noun.ref': {
      const w = str(r.word);
      if (w === 'anything') return described({ kind: 'thing', states: [], filters: [] }, r, c);
      return narrowed({ kind: 'it', word: w === 'them' || w === 'they' ? 'them' : 'it' }, r, c);
    }
    case 'value.back':
      return { kind: 'it', word: str(r.word) === 'it' ? 'it' : 'them' };
    case 'noun.group':
      return narrowed(operand(r.group as Reading, c), r, c);
    case 'things':
    case 'anys':
    case 'values':
    case 'texts':
    case 'sames':
      return {
        kind: 'list',
        by: (r.join === 'or' ? 'or' : 'and') as ValueList['by'],
        items: (r.items as Reading[]).map((x) => operand(x, c)),
      };
    case 'lit.typed':
    case 'ref.typed': {
      const base = litValue(r.of as string, c);
      const types = typesOf(r);
      const via = types.slice(0, -1);
      return { ...base, vtype: types.at(-1), ...(via.length ? { via } : {}) };
    }
    case 'lit.amount':
      return { kind: 'value', quote: 'double', text: slotText(r) ?? '', vtype: 'duration' };
    case 'lit.measure': {
      // An amount in a unit: the value type the unit measures (2 megabytes is a size).
      const family = unitFamily(str(r.unit) ?? '');
      if (!family) throw cannot(r, c.line, `"${str(r.unit)}" is not the unit of a kind of value in force`);
      return { kind: 'value', quote: 'double', text: writtenText(r, c), vtype: family.vtype };
    }
    case 'lit.within':
      return { ...(operand(r.value as Reading, c) as Value), margin: marginText(r.by as Reading, c) };
    case 'lit.about':
      return { ...(operand(r.value as Reading, c) as Value), about: true };
    case 'noun.window':
      throw cannot(r, c.line, 'a time window stands after `in`, where a claim looks back');
    default:
      throw cannot(r, c.line, 'this cannot be read as a thing or a value');
  }
}

/**
 * `it` or a group with something said after it (`it in the 2nd Row`, `(the 2nd Row) containing "A"`): what
 * it names is found first, and of that, what is as said. With nothing said, it is what it is.
 */
function narrowed(among: Operand, r: N, c: BindCtx): Operand {
  if (!many(r.filters).length) return among;
  const said = (what: string, cause: string) => cannot(r, c.line, what, `this may be because ${cause}`);
  const names = (o: Operand): boolean =>
    o.kind === 'it' || (o.kind === 'thing' ? !o.vtype : o.kind === 'list' && !o.how && o.items.every(names));
  if (!names(among))
    throw said(
      'what is said here describes a thing, and this is a value',
      'a value is compared, never looked for: what it has to be goes in a check (ensure … contains …)',
    );
  const none = (among.kind === 'list' ? among.items : [among]).find(
    (o) => o.kind === 'thing' && (o.quant === 'no' || o.quant === 'some'),
  );
  if (none)
    throw said(
      `"${(none as Thing).quant}" does not say which things are meant here`,
      'the how-many word goes in front of the whole (none of (the Rows) containing "Ada")',
    );
  const t = described({ kind: 'thing', states: [], filters: [], among }, r, c);
  if (among.kind === 'it' && t.elsewhere)
    throw said(
      '`it` is where it was found',
      'a Browser, a Tab, an App or the Default Context says where to look: it goes with the thing by its own name, or in front of the line',
    );
  return t;
}

/** The one filter that says what a value is looked for in: `in "{{address}}"`, `in the "Contact" Section`. */
const looksIn = (f: Reading): boolean =>
  isNode(f) && idOf(f) === 'relation.filter' && !f.not && (REL[str(f.word) ?? ''] ?? f.word) === 'in';

/** A kind of value that is spelt like a member of its own thing: `the url` is the Page's, `the url in the "Alice" Browser` that of the Page there. */
const namesOwn = (r: N, type: string, c: BindCtx): boolean => {
  const said = many(r.filters);
  return (
    r.det === 'the' &&
    r.name === undefined &&
    r.position === undefined &&
    (!!c.leads || !said.length) &&
    said.every((f) => isNode(f) && !!placeIn(f)) &&
    !!c.engine.defs.members?.some((w) => w.key === type && w.held?.alone)
  );
};

/** The refusal of a kind of value with nothing to look for it in. */
const nowhere = (name: string, r: N, c: BindCtx): PbError =>
  cannot(
    r,
    c.line,
    `nothing says what the ${name} is looked for in`,
    `this may be because the text goes after \`in\` (the first ${name} in "{{x}}", every ${name} in the "Contact" Section)`,
  );

/**
 * What a noun finds in a text: the values of a kind (`the first zip-code in "{{address}}"`), or what a
 * pattern or a text matches (`every /R-\d+/ Match in …`). `inside` says what it is looked for in where
 * the noun does not (`replace every zip-code in …`).
 */
function foundOf(r: N, c: BindCtx, inside?: Operand): FoundValue {
  const type = str(r.type) ?? '';
  const isMatch = type === 'Match';
  const name = isMatch ? 'Match' : type;
  if (isMatch && r.name === undefined)
    throw cannot(
      r,
      c.line,
      'a Match is of a pattern or a text',
      'this may be because it goes in front (every /R-\\d+/ Match, the first "R-1" Match)',
    );
  if (!isMatch) {
    const never = neverFound(type);
    if (never) throw cannot(r, c.line, never);
  }
  if (r.states !== undefined || r.pick !== undefined || r.within !== undefined)
    throw cannot(
      r,
      c.line,
      `what is found in a text has no state and no number of its own (the 2nd ${name})`,
    );
  const said = many(r.filters);
  const places = said.filter(looksIn) as N[];
  if (inside ? places.length : places.length !== 1) {
    if (!places.length) throw nowhere(name, r, c);
    throw cannot(r, c.line, `the ${name} is looked for in one text`);
  }
  if (!inside && r.join === 'or' && said.length > 1)
    throw cannot(
      r,
      c.line,
      `what ${withArticle(name)} is looked for in is said of it, never one of two things said`,
    );
  const [place] = places.map(take);
  if (place && c.leads && placeIn(place))
    throw cannot(
      place,
      c.line,
      `${withArticle(name)} is looked for in a text, and a Browser, a Tab or an App is none`,
      `this may be because the thing whose text it is comes first (every ${name} in the "Contact" Section in the "Alice" Browser)`,
    );
  const whole = inside ?? operand(place.obj as Reading, c);
  if (whole.kind === 'sum')
    throw cannot(
      place,
      c.line,
      `the ${name} is looked for in what an amount is added to`,
      `this may be because the amount is added to the ${name}: what is found goes in parentheses ((the first ${name} in …) plus …)`,
    );
  noKind(whole, place?.obj as Reading, c);
  const that = conditionOf({ ...r, filters: said.filter((f) => f !== place) } as N, c);
  return {
    kind: 'found',
    what: isMatch ? litValue(r.name as string, c) : { kind: 'value', quote: 'kind', text: type },
    inside: whole,
    ...whichOf(r, c),
    ...(that ? { that } : {}),
  };
}

/** A value with amounts added and taken away. What its kind takes, where the line says both, is checked as it is read. */
function sumOf(r: N, c: BindCtx): Sum {
  const of = operand(r.of as Reading, c);
  if (!isValue(of) && of.kind !== 'it')
    throw cannot(
      r,
      c.line,
      'an amount is added to a value, never to a thing',
      'this may be because what it holds is meant: a kind of value goes right after it (the "Due" Cell date plus 3 days)',
    );
  noKind(of, r.of as Reading, c);
  const adds = many(r.adds).map((x) => {
    const n = x as N;
    const by = operand(n.by as Reading, c);
    if (!isValue(by) && by.kind !== 'it') throw cannot(n, c.line, 'what is added is a value, never a thing');
    noKind(by, n.by as Reading, c);
    return { by, ...(tagOf(n) === 'minus' ? { minus: true as const } : {}) };
  });
  // One known only as the step runs (a reference, a member) is asked then.
  const type = writtenType(of);
  for (const { by, minus } of type === undefined ? [] : adds) {
    const said = isNode(r.of) ? writtenText(r.of, c) : String(r.of);
    const never = notAdded(said, type === 'text' ? undefined : type, minus ? -1 : 1, writtenAmount(by));
    if (never) throw cannot(r, c.line, never.message, never.possibleCause);
  }
  return { kind: 'sum', of, adds };
}

/** An amount a line writes out, as the value it is; undefined for one known only as the step runs. */
function writtenAmount(o: Operand): { value: unknown } | undefined {
  if (o.kind !== 'value' || o.quote === 'template' || hasReference(o.text)) return undefined;
  if (o.quote === 'number') return { value: Number(o.text) };
  if (!o.vtype) return { value: o.text };
  // One that is none of its kind says so as the step reads it.
  return valueTypeDef(o.vtype) && !whyNot(o.text, o.vtype) ? { value: convert(o.text, o.vtype) } : undefined;
}

/** The kind of value the line itself says something is: `text` for words with none; undefined where only the step's run tells. */
function writtenType(o: Operand): string | undefined {
  if (o.kind === 'sum') return writtenType(o.of);
  if (o.kind === 'found') return o.what.quote === 'kind' ? o.what.text : 'text';
  if (o.kind !== 'value' && o.kind !== 'thing' && o.kind !== 'of') return undefined;
  const type = o.vtype && valueTypeDef(o.vtype);
  if (type) return type.hands || type.name === 'value' || type.name === 'data' ? undefined : type.name;
  if (o.kind !== 'value' || o.vtype) return undefined;
  if (o.quote === 'number') return 'number';
  return o.quote === 'template' || hasReference(o.text) ? undefined : 'text';
}

/** `the Step`, with nothing said of it: the one the line is in. */
const isPlainStep = (o: Operand): boolean =>
  o.kind === 'thing' && o.type === 'Step' && !o.vtype && !o.name && !o.states.length && !o.filters.length;

/** What is read off a thing or a value, left to right (`the Row address's zip`). */
function partsOn(of: Operand, parts: Reading | undefined, at: N, c: BindCtx): Operand {
  // What stands in parentheses is found first, then read.
  const first = isNode(at.of) && idOf(at.of) === 'noun.group';
  let cur: Operand = first && of.kind === 'thing' && of.filters.length ? { ...of, readAfter: true } : of;
  for (const p of many(parts)) {
    if (!isNode(p)) continue;
    if (p.dotted !== undefined) {
      // `{{user}}.name`: what is stored under a name is part of its reference.
      if (cur.kind === 'value' && cur.quote === 'template')
        cur = { ...cur, text: `${cur.text}${String(p.dotted)}` };
      else throw cannot(at, c.line, 'what is stored under a name is read off a stored value');
      continue;
    }
    const vtype = readOf(p);
    if (!vtype) throw cannot(at, c.line, 'this part cannot be read');
    // The round of the Step the line is in: which pass of its loop this is, as `{{$loop}}` gives it.
    if (p.member === 'round' && isPlainStep(cur)) {
      cur = { kind: 'value', quote: 'template', text: '$loop' };
      continue;
    }
    if (p.member === 'setting' && cur.kind === 'thing' && cur.type === 'Step') {
      if (!isPlainStep(cur))
        throw cannot(
          at,
          c.line,
          'only the step the line is in is asked for a setting (the "waitTime" setting)',
        );
      cur = settingRead(p, c);
      continue;
    }
    if (cur.kind === 'thing' && !cur.vtype)
      cur = { ...cur, vtype, ...(p.member === 'description' ? { said: writtenText(at.of as N, c) } : {}) };
    else if (cur.kind === 'value' && !cur.vtype) cur = { ...cur, vtype };
    else cur = { kind: 'of', vtype, inside: cur };
  }
  return cur;
}

/**
 * The setting a line names (`the "waitTime" setting`), by its name as the settings block has it. It is
 * written out, so what a line may do to it, and what it takes, is known as the line is read.
 */
function settingKey(r: N, c: BindCtx): string {
  const key = textOf(r.name as string).trim();
  if (hasReference(key)) throw cannot(r, c.line, 'a setting is named as it is written, never by a reference');
  if (!isSetting(key)) {
    const { message, candidates } = unknownSetting(key);
    throw new PbError('E_INPUT', `cannot read "${c.line}": ${message}`, { candidates });
  }
  return key;
}

/** A setting in force, as a value: what `{{settings: waitTime}}` gives. */
function settingRead(r: N, c: BindCtx): Value {
  const key = settingKey(r, c);
  const no = refusal(key, 'read');
  if (no) throw cannot(r, c.line, 'no step reads this setting', `this may be because ${no}`);
  return { kind: 'value', quote: 'template', text: `settings: ${key}` };
}

/** The setting a step changes from here on, where that is what it acts on; one no line changes is refused, with where to set it. */
function settingChanged(r: Reading | undefined, v: VerbInput): string | undefined {
  const part = (x: Reading | undefined): N | undefined => {
    if (!isNode(x)) return undefined;
    if (idOf(x) === 'noun.member') return x.member === 'setting' ? x : undefined;
    const p =
      idOf(x) === 'noun.part' && typeOf(x.of as Reading) === 'Step' ? many(x.parts).at(-1) : undefined;
    return isNode(p) && p.member === 'setting' && isPlainStep(operand((x as N).of as Reading, v.ctx))
      ? p
      : undefined;
  };
  if (isNode(r) && many(r.items).some(part))
    throw cannot(r, v.ctx.line, `one setting is ${v.word === 'clear' ? 'cleared' : 'set'} at a time`);
  const p = part(r);
  if (!p) return undefined;
  const key = settingKey(p, v.ctx);
  const no = refusal(key, 'line');
  if (no) throw cannot(p, v.ctx.line, 'a line does not set this setting', `this may be because ${no}`);
  return key;
}

/**
 * The one thing a member is of when a line names none (`the title`: the Page's); the Browser, Tab or App
 * it is said to be in is that thing's (`the title in the "Alice" Browser`).
 */
function ofItsOwn(r: N, c: BindCtx, member: string, name?: string): Operand {
  const type = c.engine.defs.members?.find((w) => w.key === member)?.held?.alone;
  if (!type) throw cannot(r, c.line, `nothing says whose ${member} this is`);
  const [f, more] = many(r.filters);
  const place = f && isNode(f) && c.leads ? placeIn(f) : undefined;
  if (more || (f && (!place || type === 'Step')))
    throw cannot(r, c.line, `the ${member} is the ${type}'s, and only one`);
  if (type === 'Step') return settingRead(r, c);
  return {
    kind: 'thing',
    states: [],
    filters: [],
    article: 'the',
    type,
    vtype: memberRead(member, name),
    ...(place ? { elsewhere: leadsOf(place, c) } : {}),
  };
}

/** An order word in front of a number of things, as the how-many it is (`greater than 3 Rows`, `at least 2 of the Rows`). */
function orderedCount(det: N, c: BindCtx): NonNullable<Thing['count']> & { n: number } {
  const word = countWordOf(str(det.word) ?? '');
  if (!word) throw cannot(det, c.line, `"${str(det.word)}" does not say how many`);
  return { word, n: Number.parseInt(String(det.count), 10) };
}

/** A thing with what is said after it: where it is, when that is another Browser, Tab or App, and its filters. */
function described(t: Thing, r: N, c: BindCtx, type?: string): Thing {
  const said = many(r.filters);
  const inStart = (f: Reading): boolean =>
    isNode(f) && typeOf(placeIn(f)?.obj as Reading | undefined) === START;
  const away = said.filter((f): f is N => isNode(f) && (inStart(f) || (!!c.leads && !!placeIn(f))));
  if (away.length > 1 || (away.length && r.join === 'or' && said.length > 1))
    throw cannot(r, c.line, 'a thing is in one Browser, Tab or App');
  // The Default Context also says that the thing is looked for all over the place it leads to.
  if (away.length && inStart(away[0])) t.everywhere = true;
  if (away.length) {
    const place = placeIn(take(away[0]))!;
    if (c.leads) t.elsewhere = leadsOf(place, c);
  }
  const filters = said.filter((f) => f !== away[0]).flatMap((f) => filterOf(f, c));
  saidOfThing(type, filters);
  t.filters = [
    ...t.filters,
    ...(r.join === 'or' && filters.length > 1 ? [{ kind: 'any' as const, items: filters }] : filters),
  ];
  return t;
}

/** How many a noun names, and which of them: its how-many word, its place, one or several. */
function whichOf(
  r: N,
  c: BindCtx,
): Pick<Thing, 'article' | 'quant' | 'count' | 'plural' | 'position' | 'nth'> {
  const t: ReturnType<typeof whichOf> = {};
  const det = r.det as Reading | undefined;
  if (typeof det === 'string') {
    if (det === 'the' || det === 'a') t.article = det;
    else t.quant = det as Thing['quant'];
  } else if (isNode(det)) {
    if (idOf(det) === 'det.number') t.count = { word: 'first', n: Number(det.count) };
    else if (idOf(det) === 'det.only')
      t.count = { word: 'the only', n: det.count !== undefined ? Number(det.count) : 1 };
    else if (idOf(det) === 'order.count') t.count = orderedCount(det, c);
  }
  if (r.number === 'many' || tagOf(r) === 'many') t.plural = true;
  if (isNode(r.position)) {
    const pos = positionOf(r.position, c.line);
    if (!pos)
      throw cannot(r, c.line, `"${r.position.word}" says which one only for a Tab, a Window or a Browser`);
    if (t.quant === 'every' && !pos.to) t.nth = pos;
    else t.position = pos;
  }
  return t;
}

function thingOf(r: N, c: BindCtx): Operand {
  if (r.type === 'Match') return foundOf(r, c);
  const t: Thing = { kind: 'thing', states: [], filters: [] };
  // `next` and `previous` are positions from "it":
  // `the next Button` is the first Button after it, `the previous 2 Buttons` the last two before it.
  const word = isNode(r.position) && idOf(r.position) === 'position.end' ? str(r.position.word) : undefined;
  const beside = word === 'next' || word === 'previous';
  Object.assign(t, whichOf((beside ? { ...r, position: undefined } : r) as N, c));
  if (beside) {
    t.filters.push({
      kind: 'couple',
      word: word === 'next' ? 'after' : 'before',
      object: { kind: 'it', word: 'it' },
    });
    t.position = positionOf({ ...(r.position as N), word: word === 'next' ? 'first' : 'last' }, c.line);
  }
  for (const s of many(r.states)) if (typeof s === 'string') t.states.push({ state: s });
  if (r.name !== undefined) {
    const nv = litValue(r.name as string, c);
    // A pattern in front of a type is its name's: `the /^Na/ Textbox`.
    if (nv.quote === 'regex')
      t.filters.push({
        kind: 'part',
        read: [memberRead('name')],
        claim: { kind: 'couple', word: 'contains', object: nv },
        front: true,
      });
    else t.name = nv;
  }
  const type = str(r.type);
  if (type) t.type = type;
  if (r.pick !== undefined) Object.assign(t, pickOf(String(r.pick)));
  if (isNode(r.within)) {
    if (!t.count)
      throw cannot(
        r.within,
        c.line,
        '`within` says how far off a count may be, and nothing is counted here',
        'this may be because the count stands before the type (exactly 3 Rows within 1, at least 2 Buttons within 1)',
      );
    t.count.within = Number(r.within.by);
  }
  described(t, r, c, type);
  // An Item is what stands round the thing it is of (`the Item of the "Pears" Text`); one that says which, or how
  // many, is in it: `the 2nd Item of the "Fruit" List`.
  if (
    type === 'Item' &&
    (t.article === 'a' || t.position || t.quant || t.count || t.plural || t.pick !== undefined)
  )
    for (const f of t.filters) if (f.kind === 'couple' && f.word === 'of') f.word = 'in';
  // A value type in front (`the number Cell`).
  const kind = str(r.kind);
  if (kind)
    t.filters.unshift({
      kind: 'couple',
      word: 'equals',
      object: { kind: 'value', quote: 'kind', text: kind },
    });
  return t;
}

// ---------- claims and checks ----------

interface Bound {
  claim: Claim;
  past?: boolean;
  /** A filter after a claim with no object: where or when the claim holds. */
  where?: Filter[];
  /** A time window in milliseconds (`in the last 5 seconds`). */
  within?: number;
  /** A margin on a compared value (`5 within 1`). */
  margin?: number;
  /** The Browser, Tab or App that what it is said of is looked for in. */
  there?: StepAction[];
}

const not = (cl: Claim, yes: unknown): Claim => (yes ? ({ ...cl, not: !cl.not } as Claim) : cl);

function stateClaim(r: Reading, c: BindCtx): Claim {
  if (typeof r === 'string') {
    if (r === 'present') return { kind: 'exists' };
    return { kind: 'state', state: r };
  }
  if (idOf(r) === 'state.group') return stateClaim(r.group as Reading, c);
  if (idOf(r) === 'states')
    return {
      kind: r.join === 'or' ? 'any' : 'all',
      items: (r.items as Reading[]).map((x) => stateClaim(x, c)),
    };
  throw cannot(r, c.line, 'this state cannot be read');
}

/** A value, or several joined by a word. */
const onlyValues = (o: Operand): boolean => isValue(o) || (o.kind === 'list' && o.items.every(onlyValues));

const pastOf = (tense: Reading | undefined): boolean => isNode(tense) && tagOf(tense) === 'past';

/** `equals "12.5" within '0.01'`: the margin the compared value carries (never dropped). */
const marginOf = (x: Reading): { margin?: number } =>
  isNode(x) && idOf(x) === 'lit.within' && !isNode(x.by) ? { margin: Number(textOf(x.by as string)) } : {};

/** `is a date` said of a thing named here is refused as it is read: no thing is a date, whatever it holds. */
function saidOfThing(type: string | undefined, said: (Claim | Filter)[]): void {
  // A data element is a value; a Thing may be either.
  if (!type || isDataType(type) || type === 'Thing') return;
  for (const x of said)
    if (x.kind === 'all' || x.kind === 'any') saidOfThing(type, x.items);
    else if (x.kind === 'type' && isKindOfValue(x.type)) throw thingIsNoValue(x.type);
}

/** The claims a check makes of its subject. */
function claimsOf(subject: Operand, r: Reading, c: BindCtx): Bound {
  const b = claimOf(r, c);
  if (subject.kind === 'thing' && !subject.vtype) saidOfThing(subject.type, [b.claim]);
  return b;
}

function claimOf(r: Reading, c: BindCtx): Bound {
  const b = saidOf(r, c);
  if (isNode(r) && r.adverb && (b.claim.kind === 'same' || b.claim.kind === 'type'))
    throw cannot(
      r,
      c.line,
      `\`${str(r.adverb)}\` says how two values are compared, and this asks what the thing itself is`,
    );
  return b;
}

/** What `is …` claims of what it names: compared with a value, or that very thing, or of that type. */
function isWhat(what: Reading, mod: (o: Operand) => Operand, c: BindCtx): Claim {
  const compared = (object: Operand): Claim => ({ kind: 'couple', word: 'equals', is: true, object });
  const wid = isNode(what) ? idOf(what) : undefined;
  if (typeof what === 'string' || wid === 'lit.within') return compared(mod(operand(what, c)));
  if (wid === 'noun.a') return isNoun(what, compared, c);
  // `is a Cell or a Row`, `is the 1st Cell or "12"`: each is asked as it would be alone.
  if (wid === 'sames' && many(what.items).some((x) => isNode(x) && idOf(x) === 'noun.a'))
    return {
      kind: what.join === 'or' ? 'any' : 'all',
      items: many(what.items).map((x) => isWhat(x, mod, c)),
    };
  const object = operand(what, c);
  // Values joined by a word (`is "a" or "b"`) are compared each; a thing is the one named or not.
  return onlyValues(object) ? compared(mod(object)) : { kind: 'same', object };
}

/** The same of a noun: `is the first zip-code in …`, `is the 2nd Row`, `is a number that is greater than 9`. */
function isNoun(what: N, compared: (o: Operand) => Claim, c: BindCtx): Claim {
  const type = str(what.type) ?? str(what.kind);
  // An element type has a capital, a value type none: a rule of the grammar.
  const ofValue = /^[a-z]/.test(str(what.type) ?? '');
  // `is the first zip-code in "{{address}}"`: compared with what is found there.
  if (what.type === 'Match' || (ofValue && (what.position || many(what.filters).some(looksIn))))
    return compared(foundOf(what, c));
  const thing = (det: Reading | undefined): Claim => ({
    kind: 'same',
    object: thingOf({ ...what, is: 'noun.thing', ...(det === undefined ? {} : { det }) } as N, c),
  });
  if (str(what.det) === 'the') return thing(undefined);
  if (type && what.name === undefined && !what.filters) return { kind: 'type', type };
  // Of that kind, and as the condition says.
  if (type && what.name === undefined && ofValue)
    return { kind: 'all', items: [{ kind: 'type', type }, conditionOf(what, c) as Claim] };
  return thing('the');
}

function saidOf(r: Reading, c: BindCtx): Bound {
  if (!isNode(r)) throw cannot(undefined, c.line, 'a claim that cannot be read');
  const timed = timeOfClaim(r);
  if (timed) {
    for (const f of timed.read) take(f);
    return { ...claimOf(timed.rest, c), within: windowOf(timed.time as N) };
  }
  const id = idOf(r);
  const past = pastOf(r.tense as Reading) || tagOf(r) === 'past';
  const mod = (o: Operand): Operand =>
    !r.adverb
      ? o
      : o.kind === 'list'
        ? { ...o, items: o.items.map(mod) }
        : o.kind === 'it' || o.kind === 'words'
          ? o
          : { ...o, modifier: modifierOf(str(r.adverb), c.engine.defs) };
  const where = (b: Bound): Bound => {
    if (r.where === undefined) return b;
    const w = r.where as N;
    if (c.leads && saysPlace(w))
      return {
        ...b,
        there: leadsOf(w, c),
        ...(typeOf(w.obj as Reading) === START ? { where: filterOf(w, c) } : {}),
      };
    return { ...b, where: filterOf(w, c) };
  };
  switch (id) {
    case 'claim.state':
    case 'claim.state.where':
      return where({ claim: not(stateClaim(r.states as Reading, c), r.not), past });
    case 'claim.is': {
      const what = r.what as Reading;
      const margin = isNode(what) ? marginOf(what) : {};
      return { claim: not(isWhat(what, mod, c), r.not), past, ...margin };
    }
    case 'relation.claim': {
      // `is in the "Alice" Browser`: such a thing is there.
      const { not: denied, ...f } = { ...r, is: 'relation.filter' } as N;
      if (c.leads && saysPlace(f as N) && typeOf(f.obj as Reading) !== START)
        return { claim: not({ kind: 'exists' }, denied), past, there: leadsOf(f as N, c) };
      const word = REL[str(r.word) ?? ''] ?? (r.word as string);
      return { claim: not({ kind: 'couple', word, object: placed(r, word, c) }, r.not), past };
    }
    case 'span.claim':
      return {
        claim: not(
          {
            kind: 'couple',
            word: 'between',
            object: operand(r.from as Reading, c),
            and: operand(r.to as Reading, c),
          },
          r.not,
        ),
        past,
      };
    case 'claimverb.claim': {
      const word = r.word as string;
      const neg = tagOf(r) === 'not';
      const obj = r.obj as Reading;
      // `has a value`, `has a value that is not "Zip"`.
      const part = word === 'with' ? valueHeld(obj, c) : undefined;
      if (part) return { claim: not(part, neg), past };
      const { object, none } = against(obj, c);
      return {
        claim: not({ kind: 'couple', word, object: mod(object) }, neg !== none),
        past,
        ...marginOf(obj),
      };
    }
    case 'alone.claim':
    case 'alone.claim.where':
      return where({ claim: { kind: 'exists', ...(tagOf(r) === 'not' ? { not: true } : {}) }, past });
    case 'order.claim':
      return {
        claim: not(
          { kind: 'couple', word: r.word as string, object: mod(operand(r.obj as Reading, c)) },
          r.not,
        ),
        past,
        ...marginOf(r.obj as Reading),
      };
    case 'claim.group':
      return claimOf(r.group as Reading, c);
    case 'claims': {
      const items = (r.items as Reading[]).map((x) => claimOf(x, c));
      if (items.some((x) => x.past || x.there || x.margin !== undefined || x.within !== undefined))
        throw cannot(
          r,
          c.line,
          'a list of claims holds claims the evaluator checks; a past, a margin or a Browser goes in a check of its own',
        );
      return {
        claim: { kind: r.join === 'or' ? 'any' : 'all', items: items.map((x) => x.claim) },
        where: items.flatMap((x) => x.where ?? []),
      };
    }
    default:
      throw cannot(r, c.line, 'this claim cannot be read');
  }
}

/** A lexicon thing as the runner's description, where one says it all. */
export function describeThing(o: Operand): Description | undefined {
  if (o.kind !== 'thing' || o.vtype || o.nth || o.test || o.among) return undefined;
  // How what is read off it is compared is the lexicon's.
  if (o.modifier) return undefined;
  // Data elements (row 16) are found in stored data by the lexicon, never on the page.
  if (/^Data( Row| Cell| Table)?$/.test(o.type ?? '')) return undefined;
  // So is a Thing in a stored value: each item the value holds.
  if (
    o.type === 'Thing' &&
    o.filters.some((f) => f.kind === 'couple' && f.word === 'in' && f.object.kind === 'value')
  )
    return undefined;
  // `the Item of …` and `the Parent of the 1st Group`: the runner's own item and group levels.
  if ((o.type === 'Item' || o.type === 'Parent') && o.filters.length === 1 && !o.name && !o.states.length) {
    const f = o.filters[0];
    if (f.kind === 'couple' && f.word === 'of' && !f.not && !f.and) {
      const found = describeThing(f.object);
      if (!found) return undefined;
      const inner = o.elsewhere ? { ...found, elsewhere: o.elsewhere } : found;
      if (o.type === 'Item') return inner.item ? undefined : { ...inner, item: true };
      if (inner.group !== undefined)
        return inner.group < 2 ? { ...inner, group: (inner.group + 1) as 1 | 2 } : undefined;
    }
  }
  const d: Description = {
    exact: true,
    states: [],
    context: [],
    ...(o.elsewhere ? { elsewhere: o.elsewhere } : {}),
    ...(o.everywhere ? { everywhere: true } : {}),
  };
  // A Group is the runner's group level (0: the group itself; the Parent of it: 1).
  if (o.type === 'Group' && !o.name) {
    d.group = 0;
    for (const s of o.states) d.states.push(s.state);
    if (o.position && !o.position.to) d.ordinal = o.position.fromEnd ? -o.position.n : o.position.n;
    return o.filters.length || o.quant || o.count || o.pick !== undefined ? undefined : d;
  }
  if (o.query) d.selector = o.query.replace(/^@/, '');
  // `the "Save" Element` is anything called that: the runner's description with no type.
  if (o.type && o.type !== 'Element') {
    d.category = o.type;
    if (!getCategory(o.type)) d.custom = true;
  }
  if (o.name) {
    if (hasKinds(o.name)) return undefined;
    if (o.name.quote === 'double') d.text = o.name.text;
    else if (o.name.quote === 'template') d.text = `{{${o.name.text}}}`;
    else return undefined;
  }
  for (const s of o.states) {
    if (s.not) return undefined;
    d.states.push(s.state);
  }
  if (o.quant === 'every') d.every = true;
  else if (o.quant === 'any' || o.quant === 'no') d.quantity = o.quant;
  else if (o.quant) return undefined;
  if (o.count) {
    if (o.count.word !== 'exactly' || typeof o.count.n !== 'number') return undefined;
    d.quantity = o.count.n;
    if (o.count.within !== undefined) d.within = o.count.within;
  }
  if (o.plural) d.plural = true;
  if (o.position) {
    if (o.position.to) return undefined;
    d.ordinal = o.position.fromEnd ? -o.position.n : o.position.n;
  } else if (o.article === 'a' && !d.every && d.quantity === undefined && !d.plural) {
    // `a`: any one, the first that fits; `the` is the one meant, so two that fit are an error.
    d.ordinal = 1;
  }
  if (o.pick !== undefined) return undefined;
  for (const f of o.filters) {
    // A state after the type (`the Links that are not displayed`) filters like one in front of it.
    if (f.kind === 'state') {
      d.states.push(f.not ? `not ${f.state}` : f.state);
      continue;
    }
    if (f.kind !== 'couple' || f.not || (f.and && f.word !== 'between')) return undefined;
    if (['in', 'of', 'near', 'before', 'after', 'above', 'below', 'left of', 'right of'].includes(f.word)) {
      // In a stored thing (`the Link in {{r}}`): what the reference holds; one of a slot's kinds, the evaluator asks.
      if (hasKinds(f.object)) return undefined;
      if (f.word !== 'of' && f.object.kind === 'value' && f.object.quote === 'template' && !f.object.vtype) {
        d.context.push({
          rel: f.word as never,
          target: { exact: true, states: [], context: [], text: `{{${f.object.text}}}` },
        });
        continue;
      }
      const t = describeThing(f.object);
      // A how-many word in a place (`in every Row`) works per member: the lexicon's reading.
      if (!t || t.every || t.quantity !== undefined) return undefined;
      d.context.push({ rel: f.word as never, target: t });
    } else if (f.word === 'between' && f.object.kind === 'thing' && f.and?.kind === 'thing') {
      const from = describeThing(f.object);
      const to = describeThing(f.and);
      if (!from || !to) return undefined;
      d.context.push({ rel: 'after', target: from, between: true }, { rel: 'before', target: to });
    } else if (
      (f.word === 'contains' || f.word === 'starts with' || f.word === 'ends with') &&
      f.object.kind === 'value' &&
      f.object.quote === 'double' &&
      // One read as a value type is compared as it reads: the evaluator's.
      !f.object.vtype &&
      d.text === undefined
    ) {
      d.text = f.object.text;
      d.exact = false;
      if (f.object.modifier) d.adverb = f.object.modifier;
      if (f.word !== 'contains') d.match = f.word;
    } else if ((f.word === 'contains' || f.word === 'with') && f.object.kind === 'thing') {
      // A thing inside it: the runner's own `contains` place (`the Dropdown with the "France" Selection`).
      const t = describeThing(f.object);
      if (!t || t.every || t.quantity !== undefined) return undefined;
      d.context.push({ rel: 'contains', target: t });
    } else return undefined;
  }
  return d;
}

/** What a check is on, as the runner's target: `it` (the thing the step before found), or a description. */
function runnerTarget(o: Operand): StepAction['target'] | undefined {
  if (o.kind === 'it' && o.word !== 'them') return { it: true };
  return describeThing(o);
}

/**
 * A list of described things as the runner's list target (all / any / none of). A how-many word
 * the runner does not run (2 of, at least 2 of) stays with the evaluator. Value lists are not these.
 */
function descriptionList(o: Operand): StepAction['target'] | undefined {
  if (o.kind !== 'list') return undefined;
  const how = o.how?.word;
  const quantifier =
    how === 'no' || how === 'none'
      ? 'none'
      : how === 'any' || how === 'some'
        ? 'any'
        : how === 'all' || how === 'every'
          ? 'all'
          : how
            ? undefined
            : o.by === 'or'
              ? 'any'
              : 'all';
  if (!quantifier) return undefined;
  const items: Description[] = [];
  for (const it of o.items) {
    const d = it.kind === 'thing' ? describeThing(it) : undefined;
    if (!d) return undefined;
    items.push(d);
  }
  if (!items.length) return undefined;
  return {
    ...items[0],
    list: {
      quantifier,
      items,
      // A bare join (`A or B`) writes back with its word; `none of (…)` writes the how-many word.
      ...(how ? {} : { joined: o.by }),
    },
  } as StepAction['target'];
}

/** Whether a thing says how many of it there are (`2 "A" Buttons`), or that it is none (`no "A" Button`). */
const saysHowMany = (o: Operand): boolean => o.kind === 'thing' && (!!o.count || o.quant === 'no');

/** An element slot: the runner's description where one says it all, the evaluator's query otherwise. */
export function element(o: Operand): Pick<StepAction, 'target' | 'lex' | 'noAction'> {
  if (allOfIt(o)) return { target: { it: true } };
  // How many of each there are, or that there is none, the evaluator says, as of one alone.
  if (o.kind === 'list' && o.items.some(saysHowMany)) return { target: { it: true }, lex: { query: o } };
  const listed = descriptionList(o);
  if (listed) return { target: listed };
  // A stored thing acted on (`click {{b}}`): what the reference holds.
  if (o.kind === 'value' && o.quote === 'template' && !o.vtype && !hasKinds(o))
    return { target: { exact: true, states: [], context: [], text: `{{${o.text}}}` } };
  // A count in an action takes the first that many found: the lexicon's count, not
  // the runner's exact quantity.
  // (The lexicon's query stands beside the runner's `it`; the query is what runs.)
  if (o.kind === 'thing' && o.count) return { target: { it: true }, lex: { query: o } };
  const d = describeThing(o);
  if (!d)
    return {
      target: { it: true },
      lex: { query: o },
      ...(o.kind === 'thing' && o.quant === 'no' ? { noAction: 'no' as const } : {}),
    };
  // `click no Button` does nothing: said so in the run log.
  return d.quantity === 'no' ? { target: d, noAction: 'no' } : { target: d };
}

/**
 * A value compared with a value by the runner's own comparison: the adverb it is compared by
 * (empty when none is written), when the two sides name one adverb at most. A pattern, which no text of the
 * plan says is one, and two adverbs stay with the lexicon's check.
 */
function heldValueCompare(subject: Operand, claim: Claim): string | undefined {
  if (subject.kind !== 'value' || claim.kind !== 'couple' || claim.object.kind !== 'value') return undefined;
  if (!asText(subject) || !asText(claim.object)) return undefined;
  const mods = new Set([subject.modifier, claim.object.modifier].filter((m): m is string => !!m));
  if (mods.size > 1) return undefined;
  return [...mods][0] ?? '';
}

const isPattern = (o: Operand): boolean => o.kind === 'value' && o.quote === 'regex';
/** Whether a value stands in the plan as its text: a kind of value and a pattern are more than theirs. */
const asText = (o: Operand): o is Value => o.kind === 'value' && o.quote !== 'kind' && !isPattern(o);

/** Is it a value type, which reads and converts, and no word for something a thing holds? */
const isType = (vtype: string | undefined): boolean => !!vtype && !!valueTypeDef(vtype);

/**
 * Is a comparison made by a value type's definition: a value read as a type with a plain form
 * (`the "Total" Text money`, `"{{t}}" minute-time`, `2 megabytes`), `about`, or a margin on
 * something that is not a written value?
 */
function typedCompare(subject: Operand, b: Bound): boolean {
  // What fills a slot is asked for its kind by the evaluator.
  if (hasKinds(subject)) return true;
  if (b.claim.kind !== 'couple') return false;
  // What is made of values, or found in a text, is worked out by the evaluator.
  const made = (o: Operand): boolean =>
    o.kind === 'sum' || o.kind === 'found' || (o.kind === 'list' && o.items.some(made));
  if (made(subject) || made(b.claim.object) || (b.claim.and && made(b.claim.and))) return true;
  const typed = (o: Operand) => o.kind === 'value' && isType(o.vtype) && o.quote !== 'kind';
  const objects = b.claim.object.kind === 'list' ? b.claim.object.items : [b.claim.object];
  if (objects.some((o) => o.kind === 'value' && (o.about || hasKinds(o)))) return true;
  // A margin in a unit (`within 10 minutes`) is read by the type.
  if (objects.some((o) => o.kind === 'value' && o.margin !== undefined && !readValue(o.margin, 'number').ok))
    return true;
  if (b.margin !== undefined && subject.kind !== 'value') return true;
  if (b.claim.word !== 'equals' && !ORDER_WORDS[b.claim.word]) return false;
  return typed(subject) || (subject.kind === 'thing' && isType(subject.vtype)) || objects.some(typed);
}

/** A check as the runner's assert. */
/**
 * With no claim written, the last filter is the claim (the locked grammar): `ensure the Row
 * containing "Done"` checks that the Row contains "Done".
 */
function bareCheck(subject: Operand): Check | undefined {
  if (subject.kind !== 'thing' || !subject.filters.length || subject.quant || subject.count) return undefined;
  const last = subject.filters[subject.filters.length - 1];
  if (last.kind === 'any') return undefined;
  return {
    subject: { ...subject, filters: subject.filters.slice(0, -1) },
    claim: last as Claim,
    popped: 'filter',
  };
}

function assertOf(check: N | Reading, mode: string | undefined, c: BindCtx, actor?: Reading): StepAction {
  const a = { ...assertOf0(check, mode, c), ...readAs(check, c), ...looksOnce(check, c) };
  // A check's reading is the step it is, with its mode word: `ensure the Row is checked`.
  a.reading ??= {
    is: 'step.check',
    at: (check as N).at,
    ...(actor !== undefined ? { actor } : {}),
    mode: mode ?? 'ensure',
    checks: check,
  } as N;
  return a;
}

/**
 * Whether an operand is a member of what a reference names (`{{row}}'s label`): a kept element is found
 * again and read as it is now, so the evaluator reads it and no plain comparison of two values does.
 */
const ofKept = (o: Operand | undefined): boolean =>
  o?.kind === 'value' && o.quote === 'template' && !!readsMember([...(o.via ?? []), o.vtype][0]);

function assertOf0(check: N | Reading, mode: string | undefined, c: BindCtx): StepAction {
  const r = check as N;
  // How a check's failure counts is its mode word's meaning; the word itself stays in the reading.
  const soft = failureBy(mode, c) === 'soft';
  const base: StepAction = {
    word: word('ensure'),
    ...(soft ? { ifItFails: 'soft' as const } : {}),
  };
  if (idOf(r) === 'check.bare') {
    const subject = operand(r.subject as Reading, c);
    // What fills a slot for a thing is there, as a thing the line names is.
    if (subject.kind === 'value' && subject.slot) {
      const claim: Claim = subject.slot.things ? { kind: 'exists' } : { kind: 'state', state: 'truthy' };
      return { ...base, lex: { check: { subject, claim } } };
    }
    // A value on its own is judged by its truth (the false-values rule).
    noKind(subject, r.subject as Reading, c);
    if (subject.kind === 'value') {
      if (!asText(subject))
        throw cannot(
          r,
          c.line,
          'a pattern by itself is not true or false',
          'this may be because what it is held against is missing (ensure "{{id}}" contains /R-\\d+/)',
        );
      return { ...base, expect: 'compare', subject: valueText(subject), truth: 'itself' };
    }
    if (subject.kind === 'sum')
      return { ...base, lex: { check: { subject, claim: { kind: 'state', state: 'truthy' } } } };
    const popped = bareCheck(subject);
    if (popped) return { ...base, lex: { check: popped } };
    const d = describeThing(subject);
    return d
      ? { ...base, target: d, expect: 'exists' }
      : { ...base, lex: { check: { subject, claim: { kind: 'exists' } } } };
  }
  if (idOf(r) !== 'check') throw cannot(r, c.line, 'this check cannot be read');
  const subjR = r.subject as Reading;
  noKind(operand(subjR, c), subjR, c);
  const b = claimsOf(operand(subjR, c), r.claims as Reading, c);
  if (
    b.margin !== undefined &&
    b.claim.kind === 'couple' &&
    [operand(subjR, c), b.claim.object].some(isPattern)
  )
    throw cannot(r, c.line, 'a pattern is matched or not, so no margin says how near it is');
  let subject = operand(subjR, c);
  if (b.there) base.there = b.there;
  if (b.where?.length) {
    if (subject.kind !== 'thing') throw cannot(r, c.line, 'a place narrows a thing, not a value');
    subject = { ...subject, filters: [...subject.filters, ...b.where] };
  }
  // Whether a name was saved is told by what was saved under it, on a page or on none.
  if (asksSaved(b.claim)) return savedOf(base, subject, b, r, c);
  // A written text with a state only an element has (`"Save" is enabled`): the thing called that
  // (`the "Save" Element`). The state table says what each state may be asked of.
  if (
    subject.kind === 'value' &&
    subject.quote === 'double' &&
    b.claim.kind === 'state' &&
    !stateAskedOf(b.claim.state).includes('value')
  )
    subject = { kind: 'thing', states: [], filters: [], article: 'the', name: subject, type: 'Element' };
  // A step's record answers a check on it (`checks.ts`), and it says how the step stands now.
  const onStep =
    subject.kind === 'thing' &&
    !!subject.type &&
    wordsTagged(c.engine.defs, 'runnable').includes(subject.type);
  if (onStep && b.past) throw cannot(r, c.line, 'a step is asked how it stands now, not how it stood');
  const pic = (x: Reading): StepAction['kept'] =>
    typeOf(x) === 'Clip' ? 'Clip' : typeOf(x) === 'Frozen Page' ? 'Frozen Page' : undefined;
  if (b.past && pic(isNode(subjR) && idOf(subjR) === 'noun.part' ? (subjR.of as Reading) : subjR))
    throw cannot(r, c.line, 'a kept picture is held against the page as it is now, not as it was');
  // How it stood is told before anything a plain comparison leaves out: its time, its adverb, its margin.
  if (b.past) return pastOf2(base, subject, b, r, c);
  // A comparison modifier the runner does not store is the lexicon's.
  // Ignoring case and as written are the runner's compare, so a margin stays with them.
  const held = heldValueCompare(subject, b.claim);
  // A comparison by a value type's definition (its precision and tolerance, `about`, a margin on
  // something read off the page) is the evaluator's.
  const adverbIn = (x: Operand | Claim) => JSON.stringify(x).includes('"modifier"');
  if (
    typedCompare(subject, b) ||
    (held === undefined && (adverbIn(b.claim) || (adverbIn(subject) && !describeThing(subject))))
  )
    return { ...base, lex: { check: { subject, claim: b.claim } } };
  // A picture kept before: `the "Checkout" Clip is alike`, `… Clip's likeness is at least 80`.
  if (pic(subjR) && b.claim.kind === 'state' && b.claim.state === 'alike')
    return { ...base, kept: pic(subjR), value: nameOf(subjR), ...(b.claim.not ? { not: true } : {}) };
  if (isNode(subjR) && idOf(subjR) === 'noun.part' && pic(subjR.of as Reading) && b.claim.kind === 'couple') {
    const n = Number(b.claim.object.kind === 'value' ? b.claim.object.text : Number.NaN);
    if (b.claim.word !== 'at least' || Number.isNaN(n))
      throw cannot(r, c.line, 'a likeness is checked with `is at least` and a percent');
    return {
      ...base,
      kept: pic(subjR.of as Reading),
      value: nameOf(subjR.of as Reading),
      closeness: n / 100,
    };
  }
  const kept =
    ofKept(subject) ||
    (b.claim.kind === 'couple' && ofKept(b.claim.object)) ||
    (subject.kind === 'value' && subject.quote === 'template' && holdsNamed(b.claim));
  // A margin: two values compared, so far apart at most. An adverb on that comparison stays.
  if (b.margin !== undefined && b.claim.kind === 'couple') {
    const mode =
      subject.kind === 'value' && b.claim.object.kind === 'value' ? heldValueCompare(subject, b.claim) : '';
    if (mode !== undefined)
      return {
        ...base,
        expect: 'compare',
        subject: subject.kind === 'value' ? valueText(subject) : undefined,
        op: opOf(b.claim),
        value: valueText(b.claim.object),
        ...numbersIn(subject, b.claim.object),
        margin: b.margin,
        ...(mode ? { compare: mode } : {}),
        ...(b.claim.not ? { not: true } : {}),
      };
  }
  // A value compared with a list of values (`"b" is "a" or "b" or "c"`): the runner's own list
  // comparison (each, or any, by the joining word).
  {
    const cl = b.claim;
    const obj = cl.kind === 'couple' ? cl.object : undefined;
    if (
      !kept &&
      cl.kind === 'couple' &&
      asText(subject) &&
      !subject.modifier &&
      obj?.kind === 'list' &&
      (obj.by === 'and' || obj.by === 'or') &&
      obj.items.every((x) => asText(x) && !x.modifier) &&
      comparesValues(cl.word)
    ) {
      const values = obj.items.map((x) => valueText(x));
      return {
        ...base,
        expect: 'compare',
        subject: valueText(subject),
        op: opOf(cl),
        value: values[0],
        valueList: { by: obj.by, ...(obj.how ? { how: obj.how } : {}), values },
        ...numbersIn(subject, obj),
        ...(cl.not ? { not: true } : {}),
      };
    }
  }
  // Two values compared (`{{r}} contains "Bo"`): the runner's own comparison.
  // `loosely` and `literally` are that comparison's mode, not a separate lexicon check.
  if (
    !kept &&
    subject.kind === 'value' &&
    b.claim.kind === 'couple' &&
    b.claim.object.kind === 'value' &&
    comparesValues(b.claim.word)
  ) {
    const mode = heldValueCompare(subject, b.claim);
    if (mode !== undefined)
      return {
        ...base,
        expect: 'compare',
        subject: valueText(subject),
        op: opOf(b.claim),
        value: valueText(b.claim.object),
        ...numbersIn(subject, b.claim.object),
        ...(mode ? { compare: mode } : {}),
        ...(b.claim.not ? { not: true } : {}),
      };
  }
  // `ensure "{{subject}}" is resolved`: the runner's own check (the writer's word is `resolved`).
  if (
    subject.kind === 'value' &&
    !subject.modifier &&
    b.claim.kind === 'state' &&
    b.claim.state === 'resolved'
  )
    return {
      ...base,
      expect: 'resolved',
      subject: valueText(subject),
      ...(b.claim.not ? { not: true } : {}),
    };
  const asked = checkOn(base, subject, b.claim);
  // Each state is asked of the record; how the check fails is said once, on the whole.
  const step = asked.lex && onStep && !countsWords(subject, b.claim) ? runnerTarget(subject) : undefined;
  const joined = step && stepStates({ word: base.word, target: step }, b.claim);
  return joined ? { ...joined, ...base } : asked;
}

/**
 * A check of a thing, or of a list of them: the runner's own, which every driver runs and which says how many
 * of a list it holds for, where a description says it all; else the evaluator's.
 */
export function checkOn(base: StepAction, subject: Operand, claim: Claim): StepAction {
  const target =
    descriptionList(subject) ?? (countsWords(subject, claim) ? undefined : runnerTarget(subject));
  const no = 'not' in claim && claim.not ? { not: true } : {};
  if (target) {
    if (claim.kind === 'state') return { ...base, target, expect: claim.state, ...no };
    if (claim.kind === 'exists') return { ...base, target, expect: 'exists', ...no };
    if (claim.kind === 'couple' && asText(claim.object) && !claim.object.modifier) {
      const against = { value: valueText(claim.object), ...no };
      if (claim.word === 'contains' && !holdsNamed(claim))
        return { ...base, target, expect: 'contains', ...against };
      if (claim.is)
        return { ...base, target, expect: 'shows', ...numbersIn(subject, claim.object), ...against };
    }
  }
  return { ...base, lex: { check: { subject, claim } as Check } };
}

/** Whether a claim asks if something was saved (`is saved`, `is saved and is not empty`). */
const asksSaved = (cl: Claim): boolean =>
  cl.kind === 'all' || cl.kind === 'any'
    ? cl.items.some(asksSaved)
    : cl.kind === 'state' && cl.state === 'saved';

/** A check of whether names were saved: one each, joined as the line joins them, and with what else it claims. */
function savedOf(base: StepAction, subject: Operand, b: Bound, at: N, c: BindCtx): StepAction {
  const { claim: cl } = b;
  const chain = (by: 'and' | 'or', items: StepAction[]): StepAction => ({
    ...base,
    chain: { by, items: items.map((cond) => ({ cond })) },
  });
  const plain: StepAction = { word: base.word };
  if (subject.kind === 'list' && !subject.how)
    return chain(
      subject.by,
      subject.items.map((x) => savedOf(plain, x, b, at, c)),
    );
  if (cl.kind === 'all' || cl.kind === 'any')
    return chain(
      // Not (A or B) is not A and not B.
      (cl.kind === 'any') === !cl.not ? 'or' : 'and',
      cl.items
        .map((x) => (cl.not ? { ...x, not: !('not' in x && x.not) } : x) as Claim)
        .map((claim) =>
          asksSaved(claim) ? savedOf(plain, subject, { ...b, claim }, at, c) : checkOn(plain, subject, claim),
        ),
    );
  const name =
    subject.kind === 'value' && asText(subject) && !subject.vtype && !subject.modifier && !subject.slot
      ? valueText(subject)
      : undefined;
  const ref = onlyReference(name);
  const why = ref === undefined ? undefined : whyNeverSaved(ref);
  if (ref === undefined || why)
    throw cannot(
      at,
      c.line,
      '`saved` is asked of a name',
      `this may be because ${why ?? 'the name it is saved under is meant ("{{total}}" is saved), or what it says (is resolved, has a value)'}`,
    );
  return {
    ...base,
    expect: 'saved',
    subject: name,
    ...(b.past ? { tense: 'past' as const } : {}),
    ...(b.within === undefined ? {} : { within: b.within }),
    ...('not' in cl && cl.not ? { not: true } : {}),
  };
}

/** States joined and asked of a step (`the "Upload" Step is passed or failed`): the runner's own chain of checks. */
function stepStates(on: StepAction, cl: Claim): StepAction | undefined {
  if (cl.kind === 'state') return { ...on, expect: cl.state, ...(cl.not ? { not: true } : {}) };
  if (cl.kind !== 'all' && cl.kind !== 'any') return undefined;
  const items = cl.items.flatMap((x) => stepStates(on, cl.not ? { ...x, not: !x.not } : x) ?? []);
  if (items.length < cl.items.length) return undefined;
  // Not (A or B) is not A and not B.
  const by = (cl.kind === 'any') === !cl.not ? 'or' : 'and';
  return { word: on.word, chain: { by, items: items.map((cond) => ({ cond })) } };
}

function opOf(cl: Extract<Claim, { kind: 'couple' }>): StepAction['op'] {
  if (cl.is) return 'is';
  return comparesValues(cl.word) ? cl.word : 'equals';
}
/** The sides of a comparison written as a number without quotes: a number, where quoted ones are text. */
function numbersIn(subject: Operand, object: Operand): Pick<StepAction, 'numbers'> {
  const is = (o: Operand): boolean =>
    o.kind === 'value' ? o.quote === 'number' : o.kind === 'list' && o.items.every(is);
  const numbers = [...(is(subject) ? ['subject' as const] : []), ...(is(object) ? ['value' as const] : [])];
  return numbers.length ? { numbers } : {};
}
/** A value as the plan's text, its references kept as written; what is more than its text is the evaluator's. */
function valueText(o: Operand): string {
  if (!asText(o)) throw new PbError('E_INPUT', 'a value is compared with a value');
  return o.quote === 'template' ? `{{${o.text}}}` : o.text;
}

/** The first place word in what a line says that hangs on where things stood in the window. */
export function placeWordIn(x: unknown): string | undefined {
  if (!x || typeof x !== 'object') return undefined;
  for (const [k, v] of Object.entries(x)) {
    if ((k === 'word' || k === 'rel') && typeof v === 'string' && byBoxes(v)) return v;
    const inside = placeWordIn(v);
    if (inside) return inside;
  }
  return undefined;
}

/**
 * Whether a check asks how many of a type say something, where they stand one in another (`no Text contains
 * "Total 40"`): the evaluator's to tell, since one whose words run over others in it is one of them.
 */
const countsWords = (o: Operand, claim: Claim): boolean =>
  o.kind === 'thing' &&
  (!!o.count || (!!o.quant && o.quant !== 'every')) &&
  nests(getCategory(o.type ?? '')) &&
  ofWords({ ...claim, not: false });

/** A claim in the past: the runner looks back over what the page did (two tenses). */
function pastOf2(base: StepAction, subject: Operand, b: Bound, at: N, c: BindCtx): StepAction {
  // An element kept under a name, as an action takes it; what is read off one is the evaluator's.
  const d =
    countsWords(subject, b.claim) || hasKinds(subject) || (subject.kind === 'value' && subject.vtype)
      ? undefined
      : subject.kind === 'value' && looksBackAt(subject)
        ? element(subject).target
        : runnerTarget(subject);
  if (!d && !looksBackAt(subject)) throw cannot(at, c.line, 'a past check looks back at a described thing');
  const place = placeWordIn([subject, b.claim]);
  if (place)
    throw cannot(
      at,
      c.line,
      `nothing keeps where things stood, so a past check cannot tell \`${place}\` (\`in\`, \`before\` and \`after\` are told)`,
    );
  const cl = b.claim;
  const out: StepAction = {
    ...base,
    ...(d ? { target: d } : {}),
    tense: 'past',
    ...(b.within !== undefined ? { within: b.within } : {}),
  };
  if (cl.not) out.not = true;
  if (d && cl.kind === 'state') return { ...out, expect: cl.state };
  if (d && cl.kind === 'exists') return { ...out, expect: 'exists' };
  if (d && cl.kind === 'couple' && asText(cl.object) && !cl.object.modifier && b.margin === undefined) {
    const held = { value: valueText(cl.object), ...numbersIn(subject, cl.object) };
    if (cl.is || cl.word === 'equals') return { ...out, expect: 'shows', ...held };
    if (cl.word === 'contains' && !holdsNamed(cl)) return { ...out, expect: 'contains', ...held };
  }
  // Any other thing or claim is the evaluator's to check: the runner asks it whether it held, `not` aside.
  const { target: _t, ...rest } = out;
  return { ...rest, lex: { check: { subject, claim: { ...cl, not: false }, stood: true } } };
}

/** Whether a page can be asked how it stood: a thing it holds, one kept under a name, what is read off one, or several of these. */
const looksBackAt = (o: Operand): boolean =>
  o.kind === 'thing' ||
  o.kind === 'of' ||
  (o.kind === 'value' && o.quote === 'template') ||
  (o.kind === 'list' && o.items.every(looksBackAt));

// ---------- verbs: one binder per verb key, replaceable ----------

/** What a verb's binder is given: the action reading, and the slots already read. */
interface VerbInput {
  /** The action node (action.do, action.put …). */
  node: N;
  /** The verb's key. */
  word: string;
  /** The first slot (what the verb acts on), the link word, and the second slot. */
  a?: Reading;
  link?: string;
  b?: Reading;
  adverb?: string;
  ctx: BindCtx;
  /** What its value slots name, read by the evaluator before the word is done (`valueSlot`). */
  reads: NonNullable<StepAction['reads']>;
  /** What its value slots hold as a kind of value that no word there says (`keptSlot`). */
  typed: NonNullable<StepAction['readAs']>;
}

/** Whether a slot holds a word that points back (`it`, `them`) with nothing said after it. */
const pointsBack = (r: Reading | undefined): r is N =>
  isNode(r) &&
  (idOf(r) === 'value.back' || (idOf(r) === 'noun.ref' && r.word !== 'anything' && !many(r.filters).length));

/**
 * A value slot of a verb as its doer fills it: the text as written, `{{it}}` where it points back, or a
 * reference to what its phrase reads for it first (`the "Name" Textbox value`, `its label`, `2 megabytes`).
 * Nothing written there is ever dropped: what no phrase can read is refused. `several`: a list of values
 * may stand there too.
 */
function valueSlot(r: Reading | undefined, v: VerbInput, several = false): string | undefined {
  if (r === undefined) return undefined;
  if (pointsBack(r)) return `{{${IT}}}`;
  // What is read off a slot for a thing is that thing's, and what fills it is no value of its own.
  const text = isNode(r) && slotForThing(r, v.ctx) ? undefined : slotText(r);
  if (text !== undefined) return text;
  const query = operand(r, v.ctx);
  const at = isNode(r) ? r : v.node;
  noKind(query, r, v.ctx);
  if (query.kind === 'list' && !(several && areValues(query)))
    throw cannot(
      at,
      v.ctx.line,
      'one value stands here, and this is a list',
      'this may be because a step of its own is meant for each',
    );
  if ('margin' in query || 'about' in query)
    throw cannot(
      at,
      v.ctx.line,
      'a margin says how near a value has to be, so it stands where two are compared',
    );
  return readFirst(query, at, v);
}

/** What the evaluator reads before a phrase's word is done, as the reference its slot holds. */
function readFirst(query: Operand, reading: N, v: VerbInput): string {
  v.reads.push({ query, reading });
  return `{{${readName(v.reads.length - 1)}}}`;
}

/**
 * A number written without quotes is kept as the number it is. One that a number does not hold as it is
 * written (`007`, an account of 20 digits) is kept as written.
 */
const asNumber = (tok: Reading | undefined): NonNullable<StepAction['readAs']> =>
  typeof tok === 'string' && litValue(tok).quote === 'number' && String(Number(tok)) === tok
    ? [{ written: tok, types: ['number'] }]
    : [];

/** A value slot whose value is kept; `several` where a list may be. */
function keptSlot(r: Reading | undefined, v: VerbInput, several = false): string | undefined {
  // A pattern is kept as one, which its text does not say.
  const pattern = typeof r === 'string' ? litValue(r) : undefined;
  if (pattern?.quote === 'regex') return readFirst(pattern, v.node, v);
  v.typed.push(...asNumber(r));
  return valueSlot(r, v, several);
}

/**
 * The name a value is kept under, as written. A reference in it is filled when the phrase runs
 * (`"total-{{user}}"`); one that is a reference and no more says neither what is kept under that name nor
 * the name it holds.
 */
function nameWritten(name: string, line: string): string {
  const ref = onlyReference(name);
  if (ref === undefined) return name;
  throw new PbError(
    'E_INPUT',
    `cannot read "${line}": a name is written as it is, and "${name}" is a reference`,
    {
      possibleCause: `this may be because what is kept as ${ref.trim()} is meant ("${ref.trim()}"); a name that is made of a value says more than the value ("total-${name}")`,
    },
  );
}

/** A slot that holds the name of something saved: `insert "x" into "basket"`, `into {{basket}}`. */
function savedName(r: Reading | undefined, v: VerbInput): string {
  const o = r === undefined || pointsBack(r) ? undefined : operand(r, v.ctx);
  if (o?.kind === 'value' && !o.vtype && !hasKinds(o)) {
    if (o.quote === 'double' || o.quote === 'single') return nameWritten(o.text, v.ctx.line);
    // A bare reference is what is kept under its name, or at its path.
    const { source, layers, rest } = reference.readHead(o.text);
    if (o.quote === 'template' && keepsSaved(source))
      throw cannot(
        v.node,
        v.ctx.line,
        'the ledger only adds entries, and none is changed or let go',
        `this may be because a new entry is meant: save … to the ledger as ${JSON.stringify(rest)}`,
      );
    const named = o.quote === 'template' && !source && !layers && !isExpression(rest);
    if (named && o.text.trim() !== IT) return o.text.trim();
  }
  throw cannot(v.node, v.ctx.line, `"${v.word}" needs the name of what is saved ("basket")`);
}

/** What a verb's binder gives: the action without its word, which the binder sets from the reading. */
type Unworded = Omit<StepAction, 'word'>;
type VerbBinder = (v: VerbInput) => Unworded;

const binders = new Map<string, VerbBinder>();

/** Give a verb its behaviour (a project may replace a shipped one: principle 22). */
function defineBinder(word: string, b: VerbBinder): void {
  binders.set(word, b);
}

/** The words that have a binder, for the test that holds binders and doers in step. */
export function binderWords(): string[] {
  return [...binders.keys()];
}

const el = (r: Reading | undefined, c: BindCtx) => (r === undefined ? {} : element(operand(r, c)));
const need = (r: Reading | undefined, v: VerbInput, what: string): Reading => {
  if (r === undefined) throw cannot(v.node, v.ctx.line, `this step needs ${what}`);
  return r;
};
const typeOf = (r: Reading | undefined): string | undefined =>
  isNode(r) && idOf(r) === 'noun.thing' ? str(r.type) : undefined;
const nameOf = (r: Reading | undefined): string | undefined =>
  isNode(r) && r.name !== undefined ? textOf(r.name as string) : undefined;
/**
 * A dialog step names the dialog that is open, or the one the phrase before it opens. A dialog
 * has no position on the page, so `next` and `previous` do not apply to it; a standing answer for
 * every dialog is a trigger on the page being blocked.
 */
function dialogPosition(n: N, line: string, verb: string) {
  return cannot(
    n,
    line,
    `a Dialog has no position: write the step that opens it, then \`${verb === 'answer' ? 'answer "…" to' : verb} the Dialog\` (\`click the "Delete" Button, then ${verb === 'answer' ? 'answer "Ava" to' : verb} the Dialog\`), or answer every dialog with a trigger on "page blocked"`,
  );
}

const positionWord = (r: Reading | undefined): string | undefined =>
  isNode(r) && isNode(r.position) ? str(r.position.word) : undefined;

function offset(r: Reading | undefined, v: VerbInput): { x: number; y: number } {
  const t = slotText(r);
  const m = t ? /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(t) : null;
  if (!m) throw cannot(v.node, v.ctx.line, "an offset is two numbers in single quotes: '40, 0'");
  return { x: Number(m[1]), y: Number(m[2]) };
}

/** `'Mac: Meta+A; Windows, Linux: Control+A'`: keys for each system, read by its shape. */
function keysBySystemOf(t: string): KeysBySystem | undefined {
  if (!/^[^:;]+:\s*[^;]+(;\s*[^:;]+:\s*[^;]+)*$/.test(t) || !/\b(mac|windows|linux|otherwise)\b/i.test(t))
    return undefined;
  const out: KeysBySystem = {};
  for (const part of t.split(';')) {
    const [who, keys] = part.split(':').map((x) => x.trim());
    for (const w of who.split(',').map((x) => x.trim().toLowerCase())) {
      if (!['mac', 'windows', 'linux', 'otherwise'].includes(w)) return undefined;
      out[w as keyof KeysBySystem] = keys;
    }
  }
  return out;
}

for (const k of [
  'click',
  'double-click',
  'right-click',
  'hover over',
  'expand',
  'collapse',
  'minimize',
  'maximize',
])
  defineBinder(k, (v) => el(v.a, v.ctx));
for (const [k, extra] of [
  ['middle-click', { button: 'middle' }],
  ['shift-click', { modifiers: ['Shift'] }],
  ['control-click', { modifiers: ['Control'] }],
  ['alt-click', { modifiers: ['Alt'] }],
  ['meta-click', { modifiers: ['Meta'] }],
] as const)
  defineBinder(k, (v) => ({ ...el(v.a, v.ctx), ...(extra as Partial<StepAction>) }));

defineBinder('press the mouse on', (v) => ({ mouse: 'down', ...el(v.a, v.ctx) }));
defineBinder('release the mouse', (v) => ({ mouse: 'up', ...el(v.b, v.ctx) }));
defineBinder('move the mouse', (v) =>
  v.link === 'by' ? { mouse: 'move', by: offset(v.b, v) } : { mouse: 'move', ...el(v.b, v.ctx) },
);
defineBinder('drag', (v) => {
  const from = operand(need(v.a, v, 'what it drags'), v.ctx);
  if (v.link === 'by') return { ...element(from), by: offset(v.b, v) };
  const to = operand(need(v.b, v, 'where it drags to'), v.ctx);
  const df = describeThing(from);
  const dt = describeThing(to);
  // So many of a thing are the evaluator's to take, as with any other verb, and so is each of several places.
  if (df && dt && !saysHowMany(from) && !saysHowMany(to) && !isMany(dt)) return { target: df, to: dt };
  return { lex: { query: from, to } };
});
defineBinder('enter', (v) =>
  v.b === undefined ? { value: valueSlot(v.a, v) } : { value: valueSlot(v.a, v), ...el(v.b, v.ctx) },
);
defineBinder('paste', (v) => ({ value: valueSlot(v.a, v), ...el(v.b, v.ctx) }));
defineBinder('press', (v) => {
  const t = valueSlot(v.a, v) ?? '';
  const keys = keysBySystemOf(t);
  return { ...(keys ? { keysBySystem: keys } : { value: t }), ...el(v.b, v.ctx) };
});
defineBinder('scroll', (v) => (v.b === undefined ? { direction: 'down' } : { ...el(v.b, v.ctx) }));
for (const d of ['up', 'down', 'left', 'right'] as const)
  defineBinder(`scroll ${d}`, (v) => ({
    direction: d as never,
    ...(v.b !== undefined ? { value: valueSlot(v.b, v) } : {}),
  }));
defineBinder('navigate to', (v) => {
  const t = typeOf(v.a);
  if (t === 'App' || t === 'Page') return { value: nameOf(v.a), place: t === 'App' ? 'app' : 'page' };
  return { value: valueSlot(v.a, v) };
});
defineBinder('go back', () => ({}));
defineBinder('go forward', () => ({}));
defineBinder('reload the page', () => ({}));

/** Things that are not on the page: the browser, its tabs, the desktop, apps. */
function place(r: Reading | undefined, line: string): Unworded | undefined {
  const t = typeOf(r);
  const name = nameOf(r);
  const pos = positionWord(r);
  /** `every Tab`, `2 Browsers`, `the Tabs`, `no Browser`: a line goes to one, opens one, closes one. */
  const one =
    isNode(r) && !isNode(r.det) && !['every', 'no'].includes(str(r.det) ?? '') && r.number !== 'many';
  if (t && ['Tab', 'Window', 'Browser', 'App'].includes(t) && many((r as N).filters).length)
    throw cannot(
      r as N,
      line,
      `a step takes ${withArticle(t)} by its name or its place alone`,
      'this may be because it is in another Browser: a context in front leads there (in the "Alice" Browser, close the 2nd Tab)',
    );
  switch (t) {
    case 'Tab':
    case 'Window':
    case 'Browser': {
      const nth = isNode(r) && isNode(r.position) ? positionOf(r.position, line) : undefined;
      if (nth?.to || !one) throw cannot(r as N, line, `a step takes one ${t}, not several`);
      return {
        kind: t === 'Tab' ? 'tab' : t === 'Window' ? 'window' : 'browser',
        // `the new Tab` is the one just opened; `next`, `previous` and `other` are places from the
        // current one: the tab to its right, the tab to its left, the one there is besides it.
        ...(pos === 'new' || pos === 'next' || pos === 'previous' || pos === 'other' ? { tab: pos } : {}),
        ...(name !== undefined ? { value: name } : {}),
        ...(nth ? { index: nth.fromEnd ? -nth.n : nth.n } : {}),
      };
    }
    case 'App':
      if (!one) throw cannot(r as N, line, 'a step takes one App, not several');
      return { kind: 'app', ...(name !== undefined ? { value: name } : {}) };
    case 'Root Context':
      return { kind: 'app', app: { desktop: true } };
    default:
      return undefined;
  }
}
/** The one a line goes to, or closes: a Browser is told by its name or by its place among those open. */
function oneOf(r: Reading | undefined, node: N, line: string): Unworded | undefined {
  const p = place(r, line);
  if (p?.kind === 'browser' && p.value !== undefined && (p.tab || p.index !== undefined))
    throw cannot(node, line, 'a Browser is told by its name or by its place, not by both');
  return p;
}
for (const k of ['switch to', 'close'])
  defineBinder(k, (v) => oneOf(v.a, v.node, v.ctx.line) ?? { kind: 'element', ...el(v.a, v.ctx) });
defineBinder('open', (v) => {
  const p = place(v.a, v.ctx.line);
  const placed = p?.index !== undefined || (p?.tab !== undefined && p.tab !== 'new');
  if (p?.kind === 'tab' && p.value === undefined && !placed) p.tab = 'new';
  else if (p?.kind === 'tab' || p?.kind === 'window' || (p?.kind === 'browser' && placed))
    throw cannot(
      v.node,
      v.ctx.line,
      'only a new Tab, a new Browser or an App is opened',
      'this may be because it is there already: switch to it (switch to the "Orders" Tab), or press one the page draws (click the "Orders" Tab)',
    );
  else if (p?.kind === 'app' && p.value === undefined)
    throw cannot(v.node, v.ctx.line, 'an App is opened by its name (open the "Notepad" App)');
  if (p?.kind === 'browser') {
    // Opening a Browser always opens a new one; `new` says so and is not a tab.
    delete p.tab;
    const set = v.node.options;
    const items =
      isNode(set) && Array.isArray(set.items) ? (set.items as Reading[]) : set === undefined ? [] : [set];
    const props: [string, string][] = items.flatMap((x) =>
      isNode(x)
        ? [[textOf(x.name as string), valueSlot(x.value as Reading, v) ?? ''] as [string, string]]
        : [],
    );
    if (props.length) p.props = props;
    return p;
  }
  if (v.node.options !== undefined)
    throw cannot(v.node, v.ctx.line, 'only a Browser is opened with settings');
  return p ?? { kind: 'element', ...el(v.a, v.ctx) };
});
for (const k of ['accept', 'dismiss'] as const)
  defineBinder(k, (v) => {
    if (typeOf(v.a) === 'Dialog') {
      if (positionWord(v.a) === 'next' || positionWord(v.a) === 'previous')
        throw dialogPosition(v.node, v.ctx.line, k);
      // An answer to a prompt is its own step: `with "Ava"` here would only describe the Dialog.
      if (isNode(v.a) && many((v.a as N).filters).length)
        throw cannot(v.node, v.ctx.line, 'a Dialog is answered with `answer "Ava" to the Dialog`');
      return { dialog: k };
    }
    // On any other thing, accepting is a click and dismissing closes that thing (never the tab).
    return k === 'accept' ? { ...el(v.a, v.ctx) } : { kind: 'element', ...el(v.a, v.ctx) };
  });

/** The storages of the Browser, by the member that names each. */
const STORES: Record<string, NonNullable<StepAction['store']>> = {
  cookie: 'cookie',
  'local-storage': 'local',
  'session-storage': 'session',
};

/** A member of the Browser that a step sets or clears: a setting, a cookie, a stored value. */
function browserPart(r: Reading | undefined): { prop?: string; store?: StepAction['store'] } | undefined {
  if (!isNode(r) || idOf(r) !== 'noun.part' || typeOf(r.of as Reading) !== 'Browser') return undefined;
  const p = many(r.parts).at(-1);
  if (!isNode(p) || p.member === undefined) return undefined;
  const prop = p.name !== undefined ? textOf(p.name as string) : undefined;
  const store = STORES[String(p.member)];
  return { ...(prop !== undefined ? { prop } : {}), ...(store ? { store } : {}) };
}

defineBinder('clear', (v) => {
  const setting = settingChanged(v.a, v);
  if (setting !== undefined) return { setting };
  const bp = browserPart(v.a);
  if (bp?.store)
    return {
      browserOp: 'clear',
      store: bp.store,
      ...(bp.prop !== undefined ? { prop: bp.prop } : {}),
    };
  return { ...el(v.a, v.ctx) };
});

defineBinder('set', (v) => {
  // `{{it}}` is what the phrase before gave, as `it` is.
  if (typeof v.a === 'string' && onlyReference(textOf(v.a))?.trim() === IT)
    return { target: { it: true }, value: valueSlot(v.b, v) };
  const setting = settingChanged(v.a, v);
  if (setting !== undefined) {
    const value = valueSlot(v.b, v);
    // What the line writes out is asked now whether the setting takes it, as the settings block asks.
    const plain = typeof v.b === 'string' || (isNode(v.b) && idOf(v.b) === 'lit.amount');
    if (plain && value !== undefined && !hasReference(value))
      try {
        settingFrom(setting, value, value, 'this line');
      } catch (e) {
        const { message, possibleCause } = e as PbError;
        throw new PbError('E_INPUT', `cannot read "${v.ctx.line}": ${message}`, { possibleCause });
      }
    return { setting, value };
  }
  const bp = browserPart(v.a);
  if (bp)
    return {
      browserOp: 'set',
      prop: bp.prop,
      ...(bp.store ? { store: bp.store } : {}),
      value: valueSlot(v.b, v),
    };
  const t = typeOf(v.a);
  if (t === 'Clock') return { clock: 'set', value: valueSlot(v.b, v) };
  if (typeof v.a === 'string' && !slotForThing(v.a, v.ctx)) {
    // A saved name, written clean: its history goes. A query into stored
    // data (`set "users[role='admin'].status" to "active"`) sets every match.
    const name = savedName(v.a, v);
    const value = keptSlot(v.b, v, true);
    // A bare reference is the thing it holds, where it holds one: told when the phrase runs.
    if (litValue(v.a).quote === 'template') return { value, orSaved: name, ...el(v.a, v.ctx) };
    return { value, saveAs: name, saveHow: { mode: 'set' } };
  }
  return { value: valueSlot(v.b, v), ...el(v.a, v.ctx) };
});
defineBinder('select', (v) => {
  const a = need(v.a, v, 'what it selects');
  const values =
    isNode(a) && Array.isArray(a.items)
      ? (a.items as Reading[]).map((x) => valueSlot(x, v) ?? '')
      : undefined;
  return { ...(values ? { values } : { value: valueSlot(a, v) }), ...el(v.b, v.ctx) };
});
defineBinder('attach', (v) => {
  const a = need(v.a, v, 'what it attaches');
  if (typeOf(a) === 'File') {
    // `attach a new "notes.txt" File containing "…" to …`: the file is made first.
    const n = a as N;
    const content = many(n.filters).find((f) => isNode(f) && f.word === 'contains') as N | undefined;
    return {
      ...(positionWord(a) === 'new' ? { newFile: true } : {}),
      value: nameOf(a),
      ...(content ? { input: valueSlot(take(content).obj as Reading, v) } : {}),
      ...el(v.b, v.ctx),
    };
  }
  return { value: valueSlot(a, v), ...el(v.b, v.ctx) };
});
defineBinder('wait for', (v) => waitFor(need(v.a, v, 'what it waits for'), v));

/** What is no thing of a page: a wait takes it by its name alone. */
const NAMED_ALONE = new Set(['Download', 'Request', 'Step']);

/** What a line waits for: a length of time, a thing or several, or what comes to the page or the test under a name. */
function waitFor(r: Reading, v: VerbInput): Unworded {
  if (slotForThing(r, v.ctx)) return element(operand(r, v.ctx));
  const value = valueAwaited(r, v);
  if (value) return value;
  const ms = lengthOf(r, v);
  if (ms !== undefined) return { ms };
  // `… or 20 seconds`: what stands before it, waited for at most that long, quietly.
  if (isNode(r) && idOf(r) === 'anys' && r.join === 'or') {
    const items = r.items as Reading[];
    const rest = items.slice(0, -1);
    const last = items.at(-1)!;
    const saved = savedText(last, v.ctx);
    const time = saved === undefined ? lengthOf(last, v) : saysLength(last, v.ctx) ? saved : undefined;
    const noTime = (x: Reading) =>
      savedText(x, v.ctx) === undefined ? lengthOf(x, v) === undefined : !saysLength(x, v.ctx);
    if (time !== undefined && rest.every(noTime))
      return {
        ...waitFor(rest.length > 1 ? { ...r, items: rest } : rest[0]!, v),
        ...(typeof time === 'number' ? { timeout: time } : { timeoutOf: time }),
        orTime: true,
      };
  }
  if (isNode(r) && idOf(r) === 'anys') {
    if (many(r.items).some((x) => isLength(x, v.ctx))) throw timeStandsLast(r, v);
    if (many(r.items).some((x) => savedText(x, v.ctx) !== undefined)) throw oneValueAtATime(r, v);
  }
  if (isNode(r) && idOf(r) === 'noun.group' && !many(r.filters).length) return waitFor(r.group as Reading, v);
  const t = typeOf(r);
  if (t && NAMED_ALONE.has(t)) return waitForNamed(r as N, t, v);
  const o = operand(r, v.ctx);
  if ((o.kind === 'list' ? o.items : [o]).some((x) => x.kind === 'found' || x.kind === 'sum'))
    throw cannot(
      isNode(r) ? r : v.node,
      v.ctx.line,
      'a wait is for a thing, for what a name holds ("{{token}}"), or for a length of time written whole (5 seconds)',
      'this may be because a value on the page is meant: a check waits for one too (ensure at least 1 email in the "Contact" Section)',
    );
  const alone = typesIn(o).find((x) => NAMED_ALONE.has(x));
  if (alone) throw oneAtATime(r, alone, v);
  // `no "Saving" Toast`: until none shows.
  if (o.kind === 'thing' && o.quant === 'no')
    return { ...element({ ...o, quant: undefined, article: 'the' }), gone: true };
  return element(o);
}

/** The types of the things a list or a set names. */
const typesIn = (o: Operand): string[] =>
  o.kind === 'list'
    ? o.items.flatMap(typesIn)
    : o.kind === 'thing'
      ? [...(o.type ? [o.type] : []), ...(o.among ? typesIn(o.among) : [])]
      : [];

const oneAtATime = (r: Reading, type: string, v: VerbInput) =>
  cannot(
    isNode(r) ? r : v.node,
    v.ctx.line,
    `one ${type} is waited for at a time, by its name`,
    `this may be because each has a wait of its own (…, then wait for the "a" ${type}, then wait for the "b" ${type})`,
  );

/** A wait for a file that is downloaded, an answer to a request, or a step of the test: one, by its name. */
function waitForNamed(n: N, type: string, v: VerbInput): Unworded {
  const det = str(n.det);
  const which = n.position !== undefined && !['new', 'next'].includes(positionWord(n) ?? '');
  if (
    which ||
    n.pick !== undefined ||
    n.number === 'many' ||
    isNode(n.det) ||
    det === 'every' ||
    det === 'no'
  )
    throw oneAtATime(n, type, v);
  const pattern = n.name === undefined ? undefined : litValue(n.name as string);
  const name = pattern?.quote === 'regex' ? `re:${pattern.text}` : nameOf(n);
  if (type === 'Download') return { download: true, ...(name === undefined ? {} : { value: name }) };
  if (type === 'Request') {
    // Its name is what its address holds, so `a Request containing "/api/orders"` says the same.
    const [f] = many(n.filters).filter(isNode);
    const held = f && f.word === 'contains' && !f.not ? slotText(f.obj as Reading) : undefined;
    if (name !== undefined || held === undefined) return { net: 'await', value: name };
    take(f);
    return { net: 'await', value: held };
  }
  const asked = (x: Reading): boolean => typeof x === 'string' && stateAskedOf(x).includes('step');
  const said = many(n.filters).find(
    (f): f is N => isNode(f) && isNode(f.claim) && !f.claim.not && many(f.claim.states).some(asked),
  );
  const st = [...many(n.states), ...(said ? many((take(said).claim as N).states) : [])].find(asked);
  return { value: name, stepState: (st ?? 'finished') as StepAction['stepState'] };
}

/** What a save, a get or a log reads: a thing, a part, a value, `it`. */
function readSlot(r: Reading, v: VerbInput): Partial<StepAction> {
  if (pointsBack(r)) return { fromIt: true };
  // What fills a slot for a thing is read as the thing it is, and a pattern is kept as one.
  const pattern = typeof r === 'string' && litValue(r).quote === 'regex';
  if (pattern || slotForThing(r, v.ctx)) return { lex: { query: operand(r, v.ctx) } };
  if (typeof r === 'string') return { value: keptSlot(r, v) };
  const o = operand(r, v.ctx);
  noKind(o, r, v.ctx);
  if ((idOf(r) === 'lit.typed' || idOf(r) === 'ref.typed') && !ofKept(o)) return { value: slotText(r) };
  if (o.kind === 'value' && o.quote === 'template' && !o.vtype) return { value: valueText(o) };
  // So many of a set (`save 2 Rows as "two"`) are the evaluator's to take, as an action takes them.
  const d = o.kind === 'thing' && o.count ? undefined : describeThing(o);
  if (d) return { target: d };
  return { lex: { query: o } };
}

defineBinder('save', (v) => {
  const a = need(v.a, v, 'what it saves');
  if (typeOf(a) === 'Passkey') return { passkey: 'save' };
  const out: Unworded = { ...readWhole(a, v) };
  for (const o of many(v.node.options)) applySaveOption(out, o, v);
  if (out.saveTo === 'ledger') refuseLedger(out, v);
  return out;
});
/** The refusal of what the ledger never does: it only adds, for every run to read, and keeps no secret. */
function refuseLedger({ saveHow: how = {} }: Unworded, v: VerbInput): void {
  const { secret, single, constant, linked, keep } = how;
  if (secret)
    throw cannot(
      v.node,
      v.ctx.line,
      'the ledger keeps no secret',
      'this may be because the value is for this run alone: … to the run kept secret as "token"',
    );
  if (single || constant || linked || keep !== undefined)
    throw cannot(
      v.node,
      v.ctx.line,
      'the ledger only adds entries, so nothing says how many a name keeps or which one is replaced',
      'this may be because the latest is meant, which is what {{ledger: service}} gives; {{ledger: $all(service)}} gives every one',
    );
}
/** Where a save goes, by the grammar's save option that says it. */
const SAVE_PLACES: Record<string, StepAction['saveTo']> = {
  'to the step': 'step',
  'to the parent': 'parent',
  'to the test': 'test',
  'to the run': 'run',
  'to the ledger': 'ledger',
};

function applySaveOption(out: Unworded, o: Reading, v: VerbInput): void {
  const how = (out.saveHow ??= {});
  if (isNode(o) && idOf(o) === 'saveopt.keep') {
    how.keep = Number(o.count);
    how.whenFull = tagOf(o) === 'last' ? 'roll' : tagOf(o) === 'first' ? 'ignore' : 'error';
    return;
  }
  const w = str(o) ?? '';
  const to = SAVE_PLACES[w];
  if (to) {
    if (out.saveTo && out.saveTo !== to)
      throw cannot(
        v.node,
        v.ctx.line,
        'a save goes to one place',
        'this may be because each needs a save of its own',
      );
    out.saveTo = to;
  } else if (w === 'kept whole') how.oneEntry = true;
  else if (w === 'kept constant') how.constant = true;
  else if (w === 'kept secret') how.secret = true;
  else if (w === 'kept per writer') how.linked = true;
  else if (w === 'kept single') how.single = true;
  else {
    const rule = /^(keeping|requiring) (numbers|text|non-blank|non-null)( only)?$/.exec(w);
    if (!rule) throw cannot(v.node, v.ctx.line, `"${w}" is not a save option`);
    const r = rule[2] as 'numbers' | 'text' | 'non-blank' | 'non-null';
    if (rule[1] === 'keeping') (how.ignore ??= []).push(r);
    else (how.rules ??= []).push(r);
  }
}
/**
 * Whether a description reads values out of data (`every '**.id' Data in "{{response}}"`): the
 * runner's own get, never a set of elements. The one rule for `get`, `save` and a `for` opener.
 */
export const readsDataValues = (o: Operand): o is Thing => o.kind === 'thing' && o.type === 'Data';

/** What a save or a get reads out of data by a query; undefined for anything else, which is read as the thing or the value it is. */
function collected(o: Operand): Pick<StepAction, 'get' | 'fromIt'> | undefined {
  if (!readsDataValues(o)) return undefined;
  const query = o.name?.kind === 'value' ? o.name.text : '$';
  const root = o.filters.find((f) => f.kind === 'couple' && f.word === 'in');
  return root?.kind === 'couple' && root.object.kind === 'value'
    ? { get: { query, from: valueText(root.object) } }
    : { get: { query }, fromIt: true };
}

defineBinder('get', (v) => readWhole(need(v.a, v, 'what it gets'), v));
/**
 * What a get reads and a save keeps. A name with no quotes stands for what it names, one of several too: a kept
 * thing is that thing, as in `click {{row}}`.
 */
function readWhole(a: Reading, v: VerbInput): Partial<StepAction> {
  const got: Partial<StepAction> = collected(operand(a, v.ctx)) ?? readSlot(a, v);
  return got.lex || (typeof a === 'string' && isReference(a)) ? { ...got, whole: true } : got;
}
// `replace every zip-code in "{{note}}" with "XXXXX"`: a new value, made of the one it looks in.
defineBinder('replace', (v) => {
  const { what: noun, in: inside, that } = need(v.a, v, 'what it replaces') as N;
  // What is said after the value is said of what is found in it, as it is where a save finds it.
  const said =
    isNode(that) && idOf(that) === 'thats'
      ? { filters: many(that.items), join: that.join }
      : { filters: many(that) };
  const what = that === undefined ? noun : ({ ...(noun as N), ...said } as N);
  const whole = operand(inside as Reading, v.ctx);
  if (!isValue(whole) && whole.kind !== 'it')
    throw cannot(
      v.node,
      v.ctx.line,
      'something is replaced in a value, never on the page',
      'this may be because what the thing holds is meant: a kind of value goes right after it (in the "Notes" Textarea text)',
    );
  const query = foundOf(what as N, v.ctx, whole);
  // A kind of value, written as its word alone: each one found is read as it.
  if (typeof v.b === 'string' && valueTypeDef(v.b)) return { lex: { query, as: v.b } };
  const by = operand(need(v.b, v, 'what it puts there'), v.ctx);
  noKind(by, v.b as Reading, v.ctx);
  if (!isValue(by) && by.kind !== 'it')
    throw cannot(v.node, v.ctx.line, 'a value stands in the place of another, never a thing');
  return { lex: { query, by } };
});
defineBinder('insert', (v) => ({
  value: keptSlot(v.a, v),
  saveAs: savedName(v.b, v),
  saveHow: { mode: 'insert' },
}));
for (const level of ['trace', 'debug', 'warn'] as const)
  defineBinder(level, (v) => ({ level, ...readSlot(need(v.a, v, 'what it logs'), v) }));
defineBinder('fail the step', (v) => ({
  level: 'error',
  ...readSlot(need(v.b, v, 'what it logs'), v),
}));
defineBinder('log', (v) => ({ level: 'info', ...readSlot(need(v.a, v, 'what it logs'), v) }));
defineBinder('log in', (v) =>
  v.b === undefined
    ? {}
    : {
        value: nameOf(v.b) ?? valueSlot(v.b, v),
        ...(typeOf(v.b) === 'App' ? { place: 'app' } : typeOf(v.b) === 'Page' ? { place: 'page' } : {}),
      },
);
/** What a run or a call is passed: a whole map of named values, or inputs by their names. */
function passed(o: N, v: VerbInput, out: Unworded): void {
  if (o.input !== undefined) {
    if (out.input !== undefined)
      throw cannot(
        o,
        v.ctx.line,
        'a run is passed one whole map of named values',
        'this may be because two are written: what one of them holds is passed by its name (passing "size" set to "{{order.size}}")',
      );
    out.input = valueSlot(o.input as Reading, v);
  }
  const inputs = o.inputs as N | undefined;
  for (const x of inputs === undefined ? [] : idOf(inputs) === 'inputs' ? (inputs.items as N[]) : [inputs]) {
    const name = textOf(x.name as string);
    out.passing ??= [];
    if (out.passing.some((p) => p.name === name))
      throw cannot(x, v.ctx.line, `the input ${JSON.stringify(name)} is set twice`);
    out.passing.push({ name, from: handedOn(x.value as Reading, x, v) });
  }
}
/** What a line hands on to what it runs, a value as it is written or a thing: a `get` of it, whole, done where the thing says it is. */
function handedOn(r: Reading, at: N, v: VerbInput): StepAction {
  const typed: VerbInput['typed'] = [];
  const slot = readSlot(r, { ...v, typed });
  const as = [...(readAs(r, v.ctx).readAs ?? []), ...typed];
  return {
    word: word('get'),
    ...slot,
    whole: true,
    ...(as.length ? { readAs: as } : {}),
    reading: at,
  };
}
/** A custom step: which one it is, and what each of its slots is filled with, by the slot's name. */
function customStep(n: N, c: BindCtx): StepAction {
  const { key, fills } = customRead(n)!;
  const step = c.engine.customSteps?.get(key);
  const names = step ? customSlots(step).map((s) => s.name) : [];
  const own = word('action.custom');
  const v: VerbInput = { node: n, word: own, ctx: c, reads: [], typed: [] };
  return {
    word: own,
    custom: key,
    ...(fills.length
      ? {
          passing: fills.map((f, i) => ({
            name: names[i] ?? String(i + 1),
            from:
              'plain' in f
                ? { word: word('get'), value: f.plain, whole: true, reading: f.node }
                : handedOn(f.piece, f.node, v),
          })),
        }
      : {}),
    ...looksOnce(n, c),
  };
}
for (const k of ['run', 'run test', 'run flow'] as const)
  defineBinder(k, (v) => {
    const out: Unworded = {
      value: valueSlot(v.a, v),
      ...(k === 'run test' ? { runs: 'test' } : k === 'run flow' ? { runs: 'flow' } : {}),
    };
    // `in the background passing "{{x}}" using the "admin" Profile`: the options, then the profile.
    const opts = v.node.options;
    const list = isNode(opts) && idOf(opts) === 'runopts' ? opts.list : undefined;
    const items =
      list === undefined
        ? []
        : isNode(list) && Array.isArray(list.items)
          ? (list.items as Reading[])
          : [list as Reading];
    if (isNode(opts) && opts.profile !== undefined) out.set = nameOf(opts.profile as Reading);
    for (const o of items) {
      if (isNode(o)) passed(o, v, out);
      const w = str(o);
      if (w === 'passing the current context') out.passContext = true;
      else if (w === 'in the background') out.background = true;
      else if (w === 'in isolation') out.isolated = true;
      else if (w === 'with own settings') out.ownSettings = true;
      else if (w === 'when the test ends') out.atEnd = true;
    }
    return out;
  });
defineBinder('go offline', () => ({ net: 'offline' }));
defineBinder('go online', () => ({ net: 'online' }));
defineBinder('block requests to', (v) => ({ net: 'block', value: valueSlot(v.a, v) }));
defineBinder('stop answering', (v) => ({ net: 'stop', value: valueSlot(v.a, v) }));
defineBinder('answer', (v) => {
  const b = need(v.b, v, 'the answer');
  // `answer "Ava" to the Dialog`: the answer a prompt gets.
  if (v.link === 'to') {
    if (positionWord(b) === 'next' || positionWord(b) === 'previous')
      throw dialogPosition(v.node, v.ctx.line, 'answer');
    // The answer is set before the phrase that opens the Dialog, so what that phrase gives is not there yet.
    if (pointsBack(v.a))
      throw cannot(
        v.a,
        v.ctx.line,
        'a Dialog is answered as it opens, before the phrase that opens it has given anything',
        'this may be because the answer was read before that phrase: a name says which (get the "Name" Text as "n", then click the "Rename" Button, then answer {{n}} to the Dialog)',
      );
    return { dialog: 'accept', value: valueSlot(v.a, v) };
  }
  if (isNode(b) && idOf(b) === 'noun.member' && b.member === 'status')
    return { net: 'answer', value: valueSlot(v.a, v), status: Number(textOf(b.name as string)) };
  return { net: 'answer', value: valueSlot(v.a, v), input: valueSlot(b, v) };
});
defineBinder('forget', (v) => {
  const a = need(v.a, v, 'what it forgets');
  const all = isNode(a) && Array.isArray(a.items) ? (a.items as Reading[]) : [a];
  return { values: all.map((x) => savedName(x, v)) };
});
defineBinder('pause', (v) => ({
  clock: 'pause',
  ...(v.b !== undefined ? { value: valueSlot(v.b, v) } : {}),
}));
defineBinder('resume', () => ({ clock: 'resume' }));
/**
 * How long a value written where a time goes is, in milliseconds (`2 minutes`, `"2.5 seconds"`);
 * undefined for a thing and for what a name holds (`{{b}}`). A value that is no length of time is
 * refused: nothing waits for it.
 */
function lengthOf(r: Reading, v: VerbInput): number | undefined {
  if (isNode(r) && idOf(r) === 'lit.amount') return msOf(r);
  if (slotForThing(r, v.ctx)) return undefined;
  if (typeof r === 'string' ? namesAThing(r, v.ctx) : !VALUE_NODES.has(idOf(r))) return undefined;
  const o = operand(r, v.ctx);
  if (o.kind !== 'value') return undefined;
  const written = o.quote === 'double' && !hasReference(o.text) && (!o.vtype || o.vtype === 'duration');
  if (written) {
    const read = readValue(o.text, 'duration');
    if (read.ok && !isBareNumber(o.text) && Number(read.plain) >= 0) return Number(read.plain);
  }
  const why =
    o.vtype === 'calendar-span'
      ? 'how long a month or a year is depends on its date: a time is said in weeks, days or less (30 days)'
      : o.quote === 'number' || isBareNumber(o.text)
        ? `its unit is missing (${o.text} seconds)`
        : hasReference(o.text) || o.quote === 'template'
          ? lengthSaved(o.text)
          : /^\s*-\s*\d/.test(o.text)
            ? 'time runs on, never back'
            : `a thing is named with its kind (the ${typeof r === 'string' ? r : JSON.stringify(o.text)} Text)`;
  throw cannot(v.node, v.ctx.line, 'this is no length of time', `this may be because ${why}`);
}
/**
 * The one reference a wait for a value is for (`"{{run: token}}"`), or how long to wait, for a saved length
 * of time (`{{pause}} duration`). Undefined where a line waits for a thing, or for a time written out.
 */
function valueAwaited(r: Reading, v: VerbInput): Unworded | undefined {
  const written = savedText(r, v.ctx);
  if (written === undefined) return undefined;
  if (saysLength(r, v.ctx)) return { msOf: written };
  const no = (what: string, why: string) =>
    cannot(isNode(r) ? r : v.node, v.ctx.line, what, `this may be because ${why}`);
  const ref = onlyReference(written);
  if (ref === undefined)
    throw no(
      'this is not one value to wait for',
      `${lengthSaved(written)}, and a thing is named with its kind (the ${JSON.stringify(written)} Text)`,
    );
  const { source, rest } = reference.readHead(ref);
  if (source && reference.STEP_SOURCES.has(source))
    throw no(
      `{{${source}: …}} is read once, so there is nothing to wait for`,
      source === 'page'
        ? 'a thing on the page is waited for by its name and its kind (the "Done" Text)'
        : 'what it runs has given its value by the time the phrase has it',
    );
  if (isSteady(ref))
    throw no(
      `{{${ref.trim()}}} is there from the start or never comes, so there is nothing to wait for`,
      `what a step saves is meant: it is read by its name alone ("{{${rest}}}")`,
    );
  if (isExpression(rest))
    throw no(
      'an expression is worked out at once, so there is nothing to wait for',
      `it is meant to come true: a loop asks it again (until ${JSON.stringify(written)}, wait for 1 second)`,
    );
  return { value: written };
}

/** The refusal of a list with a value in it: a wait is for one. */
const oneValueAtATime = (list: N, v: VerbInput) => {
  const last = savedText(many(list.items).at(-1)!, v.ctx);
  const why =
    list.join !== 'or'
      ? 'both are needed: each has a wait of its own (wait for "{{a}}", then wait for "{{b}}")'
      : last !== undefined && endsInTime(last)
        ? lengthSaved(last)
        : 'either will do: a loop asks for both (until "{{a}}" is resolved, or "{{b}}" is resolved, wait for 1 second)';
  return cannot(list, v.ctx.line, 'a wait is for one value', `this may be because ${why}`);
};

/** The refusal of a time that stands anywhere but at the end of what is waited for. */
const timeStandsLast = (list: N, v: VerbInput) =>
  cannot(
    list,
    v.ctx.line,
    'how long a wait lasts at most is one time, and stands at its end',
    list.join === 'or'
      ? 'this may be because it stands in front (wait for the "Done" Text or 5 seconds)'
      : 'this may be because both are needed: each has a wait of its own (wait for 5 seconds, then wait for the "Done" Text)',
  );

/** Whether a length of time is written there, or a saved one is said to be one. */
const isLength = (r: Reading, c: BindCtx): boolean =>
  (isNode(r) && idOf(r) === 'lit.amount') || saysLength(r, c);

/** Whether a saved value is said to be a length of time (`{{pause}} duration`, `'duration: {{pause}}'`). */
const saysLength = (r: Reading, c: BindCtx): boolean =>
  isNode(r)
    ? typesOf(r).at(-1) === 'duration'
    : typeof r === 'string' && slotIn(r, c)?.values?.join() === 'duration';

/** Whether a reference stands for a thing where a line waits: a bare one, and a slot that says no kind. */
const namesAThing = (r: string, c: BindCtx): boolean => {
  const slot = slotIn(r, c);
  return slot ? !slot.values : isReference(r);
};

/** A value written with a reference in it, as text; undefined for a thing, and for a value written out. */
function savedText(r: Reading, c: BindCtx): string | undefined {
  if (typeof r === 'string' ? namesAThing(r, c) : !VALUE_NODES.has(idOf(r))) return undefined;
  const text = slotText(r);
  return hasReference(text) ? text : undefined;
}

/** How a value with a kind or a unit is read. */
const VALUE_NODES = new Set(['lit.typed', 'ref.typed', 'lit.measure']);
/** Whether a text ends with a unit of time (`{{x}} seconds`). */
const endsInTime = (text: string): boolean => spanUnit(text.trim().split(/\s+/).at(-1)!) !== undefined;
/** How a saved length of time is written: a text that ends with a unit of time, as it stands. */
const lengthSaved = (written: string): string =>
  `a saved length of time is said to be one (${endsInTime(written) ? JSON.stringify(written) : '{{pause}}'} duration)`;

defineBinder('advance', (v) => {
  const b = need(v.b, v, 'how far');
  const saved = savedText(b, v.ctx);
  if (saved !== undefined && saysLength(b, v.ctx)) return { clock: 'forward', msOf: saved };
  const ms = lengthOf(b, v);
  if (ms === undefined)
    throw cannot(
      v.node,
      v.ctx.line,
      'this is no length of time',
      `this may be because ${lengthSaved(saved ?? '')}`,
    );
  return { clock: 'forward', ms };
});
// The browser's own are its Passkeys; a type of the project's that can be used has its own way.
defineBinder('add', (v) => (typeOf(v.a) === 'Passkey' ? { passkey: 'add' } : el(v.a, v.ctx)));
defineBinder('use', (v) => {
  if (typeOf(v.a) === 'Passkey') return { passkey: 'use', value: nameOf(v.a) };
  const ref = onlyReference(slotText(v.a));
  if (ref !== undefined)
    throw cannot(
      v.node,
      v.ctx.line,
      'what a step uses is named by its type',
      `this may be because it says what was kept and not what it is: use the "{{${ref}}}" Passkeys`,
    );
  return el(v.a, v.ctx);
});
/** The end step: what ends, how, a reason, what it gives back. */
function endStep(v: VerbInput, outcome: 'pass' | 'fail' | 'soft', target?: string): Unworded {
  const out: Unworded = { outcome, ...(target ? { endTarget: target } : {}) };
  if (v.b !== undefined) out.value = valueSlot(v.b, v);
  const o = v.node.options;
  const items =
    o === undefined ? [] : isNode(o) && Array.isArray(o.items) ? (o.items as Reading[]) : [o as Reading];
  for (const x of items) {
    if (isNode(x) && idOf(x) === 'endopt.returning') out.returns = valueSlot(x.returns as Reading, v);
    else if (str(x) === 'anyway') {
      if (outcome !== 'pass')
        throw cannot(v.node, v.ctx.line, '`anyway` passes after soft failures: it goes with `pass`');
      out.force = true;
    } else if (str(x) === 'without cleanup') out.noCleanup = true;
  }
  return out;
}
defineBinder('pass the test', (v) => endStep(v, 'pass'));
defineBinder('fail the test', (v) => endStep(v, 'fail'));
defineBinder('soft-fail the test', (v) => endStep(v, 'soft', 'test'));
defineBinder('leave this flow', (v) => endStep(v, 'pass', 'flow'));
defineBinder('fail this flow', (v) => endStep(v, 'fail', 'flow'));
defineBinder('soft-fail this flow', (v) => endStep(v, 'soft', 'flow'));
defineBinder('leave', (v) => endStep(v, 'pass', nameOf(need(v.a, v, 'the block it leaves'))));
defineBinder('fail', (v) => endStep(v, 'fail', nameOf(need(v.a, v, 'the block it ends'))));
defineBinder('soft-fail', (v) => endStep(v, 'soft', nameOf(need(v.a, v, 'the block it ends'))));
defineBinder('call', (v) => {
  const a = need(v.a, v, 'what it calls');
  if (typeOf(a) === 'Service' && isNode(a) && many((a as N).filters).length)
    throw cannot(
      v.node,
      v.ctx.line,
      'a call is given its input with `passing "…"`; `with` here would describe the Service',
    );
  const out: Unworded =
    typeOf(a) === 'Service' ? { value: nameOf(a), place: 'app' } : { value: valueSlot(a, v) };
  // What it is given: values, the current context.
  const opts = v.node.options;
  const items =
    opts === undefined
      ? []
      : isNode(opts) && idOf(opts) === 'callopts'
        ? (opts.items as Reading[])
        : [opts as Reading];
  for (const o of items.filter(isNode)) {
    passed(o, v, out);
    if (tagOf(o) === 'context') out.passContext = true;
  }
  return out;
});
defineBinder('return', (v) => {
  const a = need(v.a, v, 'what it returns');
  if (pointsBack(a)) return { fromIt: true };
  const s = slotText(a);
  if (s !== undefined) return { value: s };
  return { lex: { query: operand(a, v.ctx) } };
});
defineBinder('take a screenshot', (v) => ({
  ...el(v.b, v.ctx),
  ...(isNode(v.node.options) && v.node.options.around !== undefined
    ? { around: Number(v.node.options.around) }
    : {}),
}));
defineBinder('track', (v) => {
  const a = need(v.a, v, 'what it tracks');
  const out: Unworded = {
    ...(pointsBack(a) ? { fromIt: true } : { value: valueSlot(a, v) }),
    trackKind: valueSlot(v.b, v),
  };
  const what = str(v.node.options);
  if (what) out.trackRole = TRACK_ROLES[what];
  return out;
});

/** What a tracked value's role is, by the grammar's option that says it. */
const TRACK_ROLES: Record<string, StepAction['trackRole']> = {
  'that was created': 'created',
  'that was reused': 'reused',
  'that was modified': 'modified',
  'that was closed': 'closed',
};

// ---------- steps and lines ----------

interface Built {
  actions: StepAction[];
  ifItFails?: 'soft' | 'ignore';
}

function actorOf(r: Reading | undefined): string | undefined {
  if (!isNode(r)) return undefined;
  if (idOf(r) === 'actor.self') return 'I';
  if (idOf(r) === 'actor.named') return textOf(r.name as string);
  return undefined;
}

/** A verb of the project's own: the steps its definition says it runs, on what the line says. */
function ownVerb(v: VerbInput): Unworded {
  const { way } = v.ctx.engine.defs.words.find((w) => w.kind === 'verb' && w.key === v.word) ?? {};
  if (!way) throw new Error(`the verb ${v.word} has no binder and says no way`);
  const slots = [v.a, v.b].flatMap((r) => (r === undefined ? [] : [{ r, o: operand(r, v.ctx) }]));
  // What it acts on is the thing the line names, or else what its last reference holds; the other is a value.
  const on =
    slots.find((x) => x.o.kind !== 'value') ??
    slots.findLast((x) => x.o.kind === 'value' && x.o.quote === 'template' && !x.o.vtype);
  const value = slots.find((x) => x !== on);
  return { way, ...(value ? { value: valueSlot(value.r, v) } : {}), ...(on ? element(on.o) : {}) };
}

/** One action of a step, from its verb's binder. */
function bindAction(n: N, c: BindCtx): StepAction[] {
  if (idOf(n) === 'action.custom') return [customStep(n, c)];
  const words = n.word;
  const verbs = isNode(words) && Array.isArray(words.items) ? (words.items as string[]) : [words as string];
  const join = isNode(words) ? (words.join as string) : undefined;
  const a = n.obj ?? n.a;
  const out: StepAction[] = [];
  for (const w of verbs) {
    const b = binders.get(w);
    const input: VerbInput = {
      node: n,
      word: w,
      ...(a !== undefined ? { a: a as Reading } : {}),
      ...(n.link !== undefined && typeof n.link === 'string' ? { link: n.link } : {}),
      ...(n.b !== undefined ? { b: n.b as Reading } : {}),
      ...(typeof n.adverb === 'string' ? { adverb: n.adverb } : {}),
      ctx: c,
      reads: [],
      typed: [],
    };
    // One quantified slot per step: `drag every Card to every Region` says neither each
    // to each nor paired in order.
    if (a !== undefined && n.b !== undefined) {
      let slots: Operand[] = [];
      try {
        slots = [operand(a as Reading, c), operand(n.b as Reading, c)];
      } catch {
        // A slot that is not a thing or a value is checked by its binder.
      }
      checkQuantifiedSlots(slots, w);
    }
    // The plan keeps the word the grammar read: what it does and what it needs are that word's.
    const s: StepAction = {
      ...(b ?? ownVerb)(input),
      ...(input.reads.length ? { reads: input.reads } : {}),
      ...readAs(n, c),
      ...looksOnce(n, c),
      word: wordRead(w),
    };
    if (input.typed.length) s.readAs = [...(s.readAs ?? []), ...input.typed];
    // A path adverb is the mouse path, kept as the word read.
    const adv = str(n.adverb);
    if (adv && wordsTagged(c.engine.defs, 'path').includes(adv)) s.path = adv;
    out.push(s);
  }
  // `click or hover over the Button`: the first that works.
  if (join === 'or' && out.length > 1) return [orElse(out)];
  return out;
}

/** Refuse a name that is a path (`order.status`): an entry of the ledger is whole. */
function ledgerNamed(name: string, at: N, c: BindCtx): void {
  try {
    ledgerName(name);
  } catch (e) {
    throw cannot(at, c.line, (e as PbError).message, (e as PbError).possibleCause);
  }
}

/** Actions joined by `or`: the first that works; the rest run only when it fails. */
function orElse(xs: StepAction[]): StepAction {
  return xs.reduceRight((rest, x) => ({ ...x, orElse: rest }));
}

/** Whether a phrase finds one thing by its words, which a name can go to: not `it`, a list, a Dialog's answer or a Step. */
function findsOne(s: StepAction): boolean {
  if (s.stepState || s.dialog) return false;
  if (s.lex) return s.word === 'in' || (s.lex.check?.subject ?? s.lex.query)?.kind === 'thing';
  return !!s.target && !('it' in s.target) && !listOf(s.target);
}

/**
 * `as "name"`: a save key for save and a stored browser value; for a get, and a wait for a value, a file or
 * an answer, the name of what it read or what came; the key of what a step runs; a found thing's name
 * otherwise, refused when the step names no thing, before anything runs.
 */
function keepName(s: StepAction, naming: N, step: N, c: BindCtx, whole?: boolean): void {
  const name = textOf(naming.name as string);
  const saves = s.word === 'save' || s.word === 'replace';
  if (saves) {
    s.saveAs = nameWritten(name, c.line);
    if (s.saveTo === 'ledger' && !hasReference(name)) ledgerNamed(name, naming, c);
  } else if (s.word === 'get' || s.custom !== undefined || waitsForValue(s) || waitsForArrival(s))
    s.nameAs = { name: plainName(naming, c.line), whole: true };
  else if (wordsTagged(c.engine.defs, 'keyed').includes(s.word)) s.as = plainName(naming, c.line);
  // A Browser opened `as "Tokyo"` is known by that name.
  else if (s.word === 'open' && s.kind === 'browser') s.value = name;
  // A screenshot `as "Total"` is kept under that name.
  else if (s.word === 'take a screenshot') s.value = name;
  else if (s.kind === 'browser' || s.kind === 'tab' || s.kind === 'window' || s.kind === 'app')
    throw cannot(
      step,
      c.line,
      'a name is given to what is found on a page, not to a Tab, a Browser or an App',
      'this may be because a Browser is named as it is opened (open a new Browser as "Admin"), a Tab is told by its title or its place, and an App by its name',
    );
  else if (!findsOne(s) || !nearestThing(step, !!whole, c.engine))
    throw new PbError(
      'E_INPUT',
      `cannot read "${c.line}": as ${JSON.stringify(name)} names the thing a step finds, and this step finds none`,
      {
        possibleCause: `this may be because what is named is a thing on the page or in data (click the "Save" Button as "${name}"), or what a step runs (run "Checkout" as "${name}")`,
      },
    );
  else s.nameAs = { name: plainName(naming, c.line), ...(whole ? { whole: true } : {}) };
}

function bindStep(n: N, c: BindCtx): Built {
  const id = idOf(n);
  if (id === 'step.act') {
    const acts = bindAction(n.action as N, c);
    const actor = actorOf(n.actor as Reading);
    for (const s of acts) {
      if (actor) s.actor = actor;
      const name = isNode(n.naming) ? n.naming : undefined;
      // A name after parentheses names the whole thing in them.
      const act = n.action as N;
      const obj = isNode(act) ? ((act.obj ?? act.a) as Reading) : undefined;
      const whole = isNode(obj) && idOf(obj) === 'noun.group';
      if (name) keepName(s, name, n, c, whole);
      if (isNode(n.repeat)) s.repeatTimes = String(n.repeat.count);
    }
    for (const a of acts) a.reading ??= n;
    const how = failureBy(str(n.mode), c);
    return { actions: acts, ...(how ? { ifItFails: how } : {}) };
  }
  if (id === 'step.check') {
    const mode = str(n.mode);
    const actor = actorOf(n.actor as Reading);
    const checks = n.checks as N;
    const list = idOf(checks) === 'checks' ? (checks.items as Reading[]) : [checks];
    const asserts = list.map((x) => {
      const s = assertOf(x, mode, c, n.actor as Reading | undefined);
      if (actor) s.actor = actor;
      return s;
    });
    const out = idOf(checks) === 'checks' && checks.join === 'or' ? [orElse(asserts)] : asserts;
    // `ensure the "Save" Button is visible as "seen"`: what the check found is named.
    if (isNode(n.naming)) keepName(out[out.length - 1], n.naming, n, c);
    // How the failure counts is the mode word's meaning: a soft one is the check's own, one that
    // ignores it is the line's.
    const how = failureBy(mode, c);
    return { actions: out, ...(how === 'ignore' ? { ifItFails: how } : {}) };
  }
  if (id === 'step.define') {
    // A given line (`given "x" is <thing>`): it runs nothing and belongs to the step after it; a
    // value is kept as written (a template resolves when used), a thing is found when a step uses its name.
    const o = operand(n.value as Reading, c);
    const name = plainName(n, c.line);
    // The thing as written, from where the reading puts it in the line (a template or quote reads as itself).
    const v = n.value as Reading;
    const text = isNode(v) ? c.line.slice(v.at, readingEnd(v) ?? c.line.length).trim() : String(v);
    const value = slotText(v);
    const number = asNumber(v);
    if (o.kind === 'value' && o.quote !== 'regex' && o.quote !== 'kind' && value !== undefined)
      return {
        actions: [
          {
            word: word('step.define'),
            ...(number.length ? { readAs: number } : readAs(n, c)),
            define: { name, text, value },
            reading: n,
          },
        ],
      };
    // Several joined by `and` are a list, each read as it would be alone; an action on them takes one after another.
    const on: ReturnType<typeof element> =
      o.kind === 'list' && o.by === 'and' ? { target: { it: true }, lex: { query: o } } : element(o);
    return { actions: [{ word: word('step.define'), ...on, define: { name, text, of: o }, reading: n }] };
  }
  if (id === 'step.whenever')
    return { actions: [{ word: word('step.whenever'), whenever: wheneverRow(n, c), reading: n }] };
  throw cannot(n, c.line, 'this step cannot be read');
}

/** A span of time in a whenever line (`5 seconds`), in ms. */
const spanMs = (r: unknown): number | undefined =>
  isNode(r as Reading) ? spanOf(Number((r as N).count), (r as N).unit as Reading) : undefined;

/** What each when template (and its tag) watches for. */
const WHEN_ON: Record<string, WheneverRow['on']> = Object.fromEntries(
  WHENEVER_ON.flatMap((x) => ('when' in x ? [[x.when, x.on]] : [])),
);

/** A whenever line as its row: the condition from the grammar's own template and tag, the step as written. */
function wheneverRow(n: N, c: BindCtx): WheneverRow {
  const w = n.when as N;
  const step = n.step as Reading;
  const text = isNode(step) ? c.line.slice(step.at, readingEnd(step) ?? c.line.length).trim() : String(step);
  const wid = idOf(w);
  const on: WheneverRow['on'] =
    wid === 'when.every'
      ? 'every'
      : wid === 'when.signal'
        ? 'signal'
        : wid === 'when.loop'
          ? 'loop'
          : WHEN_ON[tagOf(w) ?? ''];
  if (!on) throw cannot(w, c.line, 'this condition cannot be read');
  const row: WheneverRow = { name: c.line.trim(), on, step: text };
  const ms = spanMs(w.span);
  if (ms !== undefined) row.ms = ms;
  if (w.passes !== undefined) row.passes = Number(w.passes);
  if (wid === 'when.signal') row.signal = textOf(w.signal as string);
  for (const o of many(n.opts).filter(isNode)) {
    const t = tagOf(o);
    if (t === 'once') row.once = true;
    if (t === 'gap') row.gap = spanMs(o.span);
    if (t === 'delay') row.delay = spanMs(o.span);
  }
  return row;
}

/**
 * The piece of a step's reading that `as "name"` names: the nearest thing before the name (the last
 * noun written in what the step acts on or checks), or, in parentheses, the whole of them. A
 * how-many word in front of it says how many the step took, not which it names: it is `the` there.
 */
export function namedThing(a: StepAction, engine: Engine): N | undefined {
  return a.reading ? nearestThing(a.reading as N, !!a.nameAs?.whole, engine) : undefined;
}

/** The thing a step's `as "name"` names: the nearest noun before the name, or the whole in parentheses. */
function nearestThing(step: N, whole: boolean, engine: Engine): N | undefined {
  const act = isNode(step.action) ? (step.action as N) : undefined;
  const checks = isNode(step.checks) ? (step.checks as N) : undefined;
  // What the step acts on or checks; for an opener, the opener itself (`in the Table as "t"`).
  const obj = (act?.obj ?? act?.a ?? checks?.subject ?? step) as Reading;
  if (!isNode(obj)) return undefined;
  if (whole && idOf(obj) === 'noun.group' && isNode(obj.group)) return obj.group as N;
  const nouns: N[] = [];
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) for (const y of x) walk(y);
    else if (isNode(x)) {
      if (engine.templates.get(idOf(x))?.opens) nouns.push(x);
      for (const [k, v] of Object.entries(x)) if (k !== 'is' && k !== 'at') walk(v);
    }
  };
  walk(obj);
  const near = nouns.sort((p, q) => p.at - q.at).at(-1);
  if (!near) return undefined;
  const set = setOf(near);
  const { det } = set;
  // `it` and a group say no how-many.
  return det === undefined || ['the', 'a'].includes(det as string) ? set : ({ ...set, det: 'the' } as N);
}

/** The set a noun is so many of, with what is said after it (`all of the Rows containing "Ada"`); any other noun is itself. */
export function setOf(r: N): N {
  if (idOf(r) !== 'noun.of' || !isNode(r.of)) return r;
  const said = [...many(r.of.filters), ...many(r.filters)];
  return { ...r.of, ...(said.length ? { filters: said } : {}), ...(r.join ? { join: r.join } : {}) } as N;
}

/** A span of time as the reading of `5 seconds`: the largest unit it is a whole number of. */
function spanReading(ms: number): N {
  const [unit, size] = Object.entries(DURATION_UNITS)
    .sort((a, b) => b[1] - a[1])
    .find(([, u]) => ms >= u && ms % u === 0) ?? ['millisecond', 1];
  return { is: 'when.span', at: 0, count: String(ms / size), unit } as N;
}

/**
 * A whenever row as the reading of its line (what the editor's whenever block edits): the moment by
 * the grammar's own template and tag, the step as the grammar reads it, then the options. The
 * inverse of `wheneverRow`.
 */
export function wheneverReading(row: Omit<WheneverRow, 'name'>, engine: Engine): N {
  const moment = WHENEVER_ON.find((x) => x.on === row.on);
  let when: N;
  if (row.on === 'every') when = { is: 'when.every', at: 0, span: spanReading(row.ms ?? 0) } as N;
  else if (row.on === 'signal')
    when = { is: 'when.signal', at: 0, signal: `"${(row.signal ?? '').replace(/["\\]/g, '\\$&')}"` } as N;
  else if (row.on === 'loop')
    when = (
      row.passes !== undefined
        ? { is: 'when.loop/passes', at: 0, passes: String(row.passes) }
        : { is: 'when.loop/time', at: 0, span: spanReading(row.ms ?? 0) }
    ) as N;
  else {
    const tag = moment && 'when' in moment ? moment.when : undefined;
    // The template whose form carries the tag is the grammar's, not a list of the runner's.
    const template = [...engine.compiled.meta.values()].find(
      (m) => m.tag === tag && m.template?.startsWith('when.'),
    )?.template;
    if (!tag || !template) throw new PbError('E_INPUT', `a whenever line cannot watch for "${row.on}"`);
    when = {
      is: `${template}/${tag}`,
      at: 0,
      ...(moment && 'takes' in moment && moment.takes === 'span' ? { span: spanReading(row.ms ?? 0) } : {}),
    } as N;
  }
  const step = read(engine, row.step);
  if (!step.ok) throw new PbError('E_INPUT', `cannot read "${row.step}": ${step.message}`);
  const opts: N[] = [
    ...(row.once ? [{ is: 'when.opt/once', at: 0 } as N] : []),
    ...(row.gap ? [{ is: 'when.opt/gap', at: 0, span: spanReading(row.gap) } as N] : []),
    ...(row.delay ? [{ is: 'when.opt/delay', at: 0, span: spanReading(row.delay) } as N] : []),
  ];
  return {
    is: 'step.whenever',
    at: 0,
    when,
    step: step.reading,
    ...(opts.length
      ? { opts: opts.length === 1 ? opts[0] : ({ is: 'when.opts', at: 0, items: opts } as N) }
      : {}),
  } as N;
}

function condAction(n: N, c: BindCtx): StepAction {
  const a = condAction0(n, c);
  a.reading ??= n;
  return a;
}

function condAction0(n: N, c: BindCtx): StepAction {
  const mode = str(n.mode);
  if (n.checks !== undefined) {
    const checks = n.checks as N;
    const list = idOf(checks) === 'checks' ? (checks.items as Reading[]) : [checks];
    const asserts = list.map((x) => assertOf(x, undefined, c));
    // A value judged by its truth: the runner's own condition (`if {{trial}}`, `if {{x}} is false`).
    const truth = asserts.length === 1 ? truthOf(asserts[0]) : undefined;
    const verified = failureBy(mode, c) === 'soft';
    if (truth)
      return {
        word: word('if'),
        ...truth,
        ...(verified ? { verified: true } : {}),
      };
    const cond =
      asserts.length === 1
        ? asserts[0]
        : {
            word: word('ensure'),
            chain: {
              by: (checks.join === 'or' ? 'or' : 'and') as 'and' | 'or',
              items: asserts.map(chainItem),
            },
            reading: { is: 'step.check', at: checks.at, mode: 'ensure', checks } as N,
          };
    return {
      word: word('if'),
      cond,
      ...(verified ? { verified: true } : {}),
    };
  }
  const acts = bindAction(n.action as N, c);
  const actor = actorOf(n.actor as Reading);
  if (actor) acts[0].actor = actor;
  if (isNode(n.naming)) keepName(acts[0], n.naming, n, c);
  // The step tried is the step it is: its actor, its action and its name.
  acts[0].reading = {
    is: 'step.act',
    at: (n.action as N).at,
    ...(n.actor !== undefined ? { actor: n.actor } : {}),
    action: n.action,
    ...(n.naming !== undefined ? { naming: n.naming } : {}),
  } as N;
  return {
    word: word('if'),
    works: acts[0],
    ...(failureBy(mode, c) === 'ignore' ? { able: true } : {}),
  };
}

/** One claim of a chain: a value's truth is the runner's own fields; anything else stays a check. */
function chainItem(a: StepAction): Pick<StepAction, 'cond' | 'value' | 'truth' | 'negate' | 'works'> {
  return truthOf(a) ?? { cond: a };
}

/** A check of a value's truth as the runner's own condition fields. */
function truthOf(a: StepAction): Pick<StepAction, 'value' | 'truth' | 'negate'> | undefined {
  if (a.expect === 'compare' && a.truth) return { value: a.subject, truth: a.truth };
  if (a.expect === 'resolved')
    return { value: a.subject, truth: 'resolved', ...(a.not ? { negate: true } : {}) };
  const ch = a.lex?.check;
  // What fills a slot is asked for its kind first: the evaluator's.
  if (!ch || ch.subject.kind !== 'value' || ch.subject.slot) return undefined;
  const v = valueText(ch.subject);
  const cl = ch.claim;
  if (cl.kind === 'valued') return { value: v, truth: cl.not ? 'novalue' : 'value' };
  // A state asked only of a value, whose truth the runner tells (`empty` and `blank` are the evaluator's).
  if (cl.kind === 'state' && stateAskedOf(cl.state).every((x) => x === 'value')) {
    const falseish = cl.state === 'false' || cl.state === 'falsy';
    if (cl.state === 'resolved') return { value: v, truth: 'resolved', ...(cl.not ? { negate: true } : {}) };
    return { value: v, truth: falseish !== !!cl.not ? 'false' : 'true' };
  }
  return undefined;
}

/** A group of actions that runs as one: what an opener, a condition or a sentence covers. */
const group = (actions: StepAction[], reading: Reading): StepAction => ({
  word: word('group'),
  group: actions,
  reading: reading as N,
});

/**
 * What a condition covers up to the `else` that answers it, and from there on. The reading has that `else`
 * inside whatever stood before it (`if …, in the 2nd Row, …, else …`): an opener, a loop or a mode word of
 * the first branch ends with the branch.
 */
function tillElse(list: StepAction[]): [StepAction[], StepAction[]] {
  let open = false;
  for (const [i, a] of list.entries()) {
    if (a.word === 'if') open = true;
    else if (a.word === 'else') {
      if (!open) return [list.slice(0, i), list.slice(i)];
      open = !!(a.cond || a.works || a.truth || a.chain);
    } else if (a.group) {
      const [covered, other] = tillElse(a.group);
      if (other.length)
        return [
          [...list.slice(0, i), { ...a, group: covered }],
          [...other, ...list.slice(i + 1)],
        ];
    }
  }
  return [list, []];
}

interface ChainOut {
  actions: StepAction[];
  colon?: boolean;
  ifItFails?: 'soft' | 'ignore';
  /** A colon opener's group: the sentences after a period on the same line still go in it. */
  tail?: StepAction[];
}

/**
 * What an opener, a condition, a loop or a mode word leads to: a mode word on its only phrase is that
 * phrase's (`in the 2nd Row, try click …`), since the line in front of it is not what is tried.
 */
function partOfLine(n: Reading, c: BindCtx, marks: string[]): ChainOut {
  const { ifItFails, ...out } = bindChain(n, c, marks);
  if (ifItFails) for (const a of out.actions) a.ifItFails = ifItFails;
  return out;
}

/** The refusal of what an arrow joins and no person does in one go with the mouse and the keys. */
const notInGesture = (at: N, c: BindCtx): PbError =>
  cannot(
    at,
    c.line,
    'this cannot be part of a gesture joined by `->`',
    'this may be because an arrow joins only actions on the page (move, hover, click, drag, press, type) with nothing between them; other phrases, contexts and conditions join with a comma or a semicolon',
  );

/** Refuse a step beside an arrow that is no action on the page, or that has one to fall back on (`or`). */
function inGesture(at: N, actions: StepAction[], c: BindCtx): void {
  const verb = (a: StepAction) => c.engine.defs.words.find((w) => w.kind === 'verb' && w.key === a.word);
  const fits = (a: StepAction): boolean => isGesture(a, verb(a)) && (!a.orElse || fits(a.orElse));
  if (!actions.every(fits)) throw notInGesture(at, c);
}

function bindChain(n: Reading, c: BindCtx, marks: string[]): ChainOut {
  if (!isNode(n)) throw cannot(undefined, c.line, 'this line cannot be read');
  const id = idOf(n);
  switch (id) {
    case 'steps':
    case 'step.act':
    case 'step.check':
    case 'step.define':
    case 'step.whenever': {
      const items = id === 'steps' ? (n.items as Reading[]) : [n];
      const out: StepAction[] = [];
      let ifItFails: ChainOut['ifItFails'];
      let mark: string | undefined;
      let before: N = n;
      let pendingOr: StepAction[] | undefined;
      for (const it of items) {
        if (isNode(it) && idOf(it) === 'mark.step') {
          mark = tagOf(it) === 'join' ? str((it as N).join) : tagOf(it);
          marks.push(mark ?? ',');
          continue;
        }
        const b = bindStep(it as N, c);
        if (b.ifItFails && items.length === 1) ifItFails = b.ifItFails;
        else if (b.ifItFails) for (const a of b.actions) a.ifItFails = b.ifItFails;
        if (mark === 'semicolon') b.actions[0].chained = true;
        if (mark === 'arrow') {
          inGesture(before, out.slice(-1), c);
          inGesture(it as N, b.actions, c);
          for (const a of b.actions) a.gesture = true;
        }
        before = it as N;
        if (mark === 'or') {
          // `click A or click B`: the first that works.
          const prev = out.pop() as StepAction;
          if (prev.gesture) inGesture(it as N, b.actions, c);
          pendingOr = [...(pendingOr ?? [prev]), ...b.actions];
          out.push(orElse(pendingOr));
        } else {
          pendingOr = undefined;
          out.push(...b.actions);
        }
        mark = undefined;
      }
      return { actions: out, ...(ifItFails ? { ifItFails } : {}) };
    }
    case 'chain.block': {
      const inner = bindChain(n.steps as Reading, c, marks);
      const last = inner.actions.at(-1);
      if (last) last.endsColon = true;
      return { ...inner, colon: true };
    }
    case 'chain.else': {
      const steps = partOfLine(n.steps as Reading, c, marks);
      const els = partOfLine(n.else as Reading, c, marks);
      return { actions: [...steps.actions, ...els.actions], ...(els.colon ? { colon: true } : {}) };
    }
    case 'else': {
      if (tagOf(n) === 'block')
        return { actions: [{ word: word('else'), endsColon: true, reading: n }], colon: true };
      const then = n.then as N;
      // `else if …`: one else that is an if; what it covers stays in the same if, flat.
      if (
        isNode(then) &&
        idOf(then) === 'chain.cond' &&
        idOf(then.cond as N) === 'cond.branch' &&
        tagOf(then) !== 'block'
      ) {
        const head = { ...condAction(then.cond as N, c), word: word('else'), reading: n };
        const inner = partOfLine(then.then as Reading, c, marks);
        return { ...inner, actions: [head, ...tillElse(inner.actions).flat()] };
      }
      if (isNode(then) && idOf(then) === 'chain.cond' && idOf(then.cond as N) === 'cond.branch')
        return {
          actions: [{ ...condAction(then.cond as N, c), word: word('else'), endsColon: true, reading: n }],
          colon: true,
        };
      const rest = partOfLine(then, c, marks);
      return { ...rest, actions: [{ word: word('else'), reading: n }, ...rest.actions] };
    }
    case 'chain.after': {
      if (tagOf(n.mark as N) === 'arrow') throw notInGesture(n.then as N, c);
      const steps = partOfLine(n.steps as Reading, c, marks);
      const then = partOfLine(n.then as Reading, c, marks);
      return {
        actions: [...steps.actions, ...then.actions],
        ...(then.colon ? { colon: true } : {}),
        ...(then.tail ? { tail: then.tail } : {}),
      };
    }
    case 'chain.opener': {
      const head = openerAction(n.opener as N, n, c);
      const heads = [...ledTo(head, c), head];
      if (tagOf(n) === 'block') {
        head.endsColon = true;
        if (head.word === 'repeat' && head.each) head.each.colon = true;
        return { actions: heads, colon: true };
      }
      const colon = isNode(n.mark) && tagOf(n.mark as N) === 'colon';
      if (colon && head.word === 'repeat' && head.each) head.each.colon = true;
      const then = partOfLine(n.then as Reading, c, marks);
      // The opener covers the rest of its sentence: the runner's context and loop run to the end of
      // the actions they head, so they go in a group of their own. After a colon it covers the rest
      // of the line too.
      if (head.word === 'group' && head.window !== undefined) {
        const within = head.window;
        const mark = (xs: StepAction[]) => {
          for (const x of xs) {
            if (isCheck(x) && x.within === undefined) x.within = within;
            if (x.group) mark(x.group);
            // What a line asks before it goes on looks back over it too.
            if (x.cond) mark([x.cond]);
            if (x.chain) mark(x.chain.items.flatMap(({ cond }) => cond ?? []));
          }
        };
        mark(then.actions);
      }
      const g = group([...heads, ...then.actions], n);
      return {
        actions: [g],
        ...(then.colon ? { colon: true } : {}),
        ...(then.tail ? { tail: then.tail } : colon ? { tail: g.group } : {}),
      };
    }
    case 'chain.cond': {
      const cond = n.cond as N;
      if (idOf(cond) === 'cond.loop') {
        const head = loopAction(cond, c);
        if (tagOf(n) === 'block') return { actions: [{ ...head, endsColon: true }], colon: true };
        const then = partOfLine(n.then as Reading, c, marks);
        return { actions: [group([head, ...then.actions], n)], ...(then.colon ? { colon: true } : {}) };
      }
      const head = condAction(cond, c);
      if (tagOf(n) === 'block') return { actions: [{ ...head, endsColon: true }], colon: true };
      const then = n.then as N;
      const inner = partOfLine(then, c, marks);
      // A condition inside a condition: the inner one and its else stay together.
      const nested = isNode(then) && idOf(then) === 'chain.cond';
      const covered = tillElse(nested ? [group(inner.actions, then)] : inner.actions).flat();
      return {
        actions: [group([head, ...covered], n)],
        ...(inner.colon ? { colon: true } : {}),
      };
    }
    case 'chain.mode': {
      const mode = str(n.mode);
      const name = isNode(n.naming) ? plainName(n.naming, c.line) : undefined;
      const how = failureBy(mode, c);
      const head: StepAction = {
        word: word('group'),
        group: [],
        wrap: { ...(how ? { ifItFails: how } : {}), ...(name ? { as: name } : {}) },
        reading: n,
      };
      if (tagOf(n) === 'block') return { actions: [{ ...head, endsColon: true }], colon: true };
      const then = partOfLine(n.then as Reading, c, marks);
      const g = { ...head, group: then.actions };
      return { actions: [g], ...(then.colon ? { colon: true } : {}), tail: then.tail ?? g.group };
    }
    default:
      throw cannot(n, c.line, 'this line cannot be read');
  }
}

/** An opener: a context (`in the Table`), a loop over things (`for every Row`), or a count (`3 times`). */
function openerAction(o: N, chain: N, c: BindCtx): StepAction {
  const a = openerAction0(o, chain, c);
  a.reading ??= o;
  return a;
}

function openerAction0(o: N, chain: N, c: BindCtx): StepAction {
  if (idOf(o) === 'opener.times')
    return { word: word('repeat'), loop: { kind: 'times', times: String(o.count) } };
  if (idOf(o) === 'opener.hood') return { word: word('opener.hood'), hood: true };
  const head = o.head as N;
  const f0 = many(head.filters)[0];
  if (isNode(f0) && f0.word === 'in' && isNode(f0.obj) && idOf(f0.obj as N) === 'noun.window') {
    take(f0);
    // `in the last 5 seconds, …`: the window the checks after it look back over.
    return { word: word('group'), group: [], window: windowOf(f0.obj as N) };
  }
  const filters = many(head.filters);
  const name = isNode(o.naming) ? plainName(o.naming, c.line) : undefined;
  const colon = isNode(chain.mark) ? tagOf(chain.mark as N) === 'colon' : tagOf(chain) === 'block';
  // `for every Row`: once for each one, which is `it` there.
  if (filters.length === 1 && isNode(filters[0]) && filters[0].word === 'for') {
    const { obj: over } = take(filters[0]);
    const written = c.line.slice(filters[0].at, readingEnd(filters[0]) ?? c.line.length).trim();
    // `for {{rows}}:`, `for all of {{orders}}:`: once for each item of a stored list, saved as {{$current}},
    // for each of what was saved under the name, or in the one thing it names.
    const { of, det: often } = (typeof over === 'string' ? { of: over } : over) as N;
    if (typeof over === 'string' && !isReference(over))
      throw cannot(filters[0], c.line, 'a loop goes through things, or a list a step saved');
    if (
      typeof of === 'string' &&
      isReference(of) &&
      (of === over || (idOf(over as N) === 'noun.of' && isNode(often)))
    ) {
      const w = isNode(often) ? str(often.word) : undefined;
      return {
        word: word('repeat'),
        each: {
          need: w === 'any' ? 'any' : w === 'none' || w === 'no' ? 'no' : 'every',
          ...(isNode(often) && often.count !== undefined ? { first: Number(often.count) } : {}),
          what: of,
          written,
          context: true,
          ...(name ? { as: name } : {}),
          ...(colon ? { colon: true } : {}),
        },
        lex: { query: operand(of, c) },
      };
    }
    const obj = over as N;
    const what = operand(obj, c);
    // What is read off things has the how-many word of the things; `all of` is `every`, of what is after it.
    const det = (idOf(obj) === 'noun.part' && isNode(obj.of) ? obj.of : obj).det;
    const ofSet = isNode(det) && idOf(det) === 'of.quant.act' && isNode(obj.of) ? obj.of : undefined;
    const said = ofSet ? str((det as N).word) : det;
    const need: 'every' | 'any' | 'no' | 'count' =
      said === 'every' || said === 'any' || said === 'no'
        ? (said as 'every' | 'any' | 'no')
        : isNode(det) || rangeOf(what)
          ? 'count'
          : 'every';
    return {
      word: word('repeat'),
      each: {
        need,
        // The members as the runner finds them: the noun after its how-many word, which `need` carries.
        what: afterDet(c.line.slice((ofSet ?? obj).at, readingEnd(obj) ?? obj.at), det),
        written,
        context: true,
        ...(name ? { as: name } : {}),
        ...(colon ? { colon: true } : {}),
      },
      // Values read out of data are the runner's get (as `get` binds them), not a set of elements.
      ...(readsDataValues(what) ? {} : { lex: { query: what } }),
    };
  }
  // A context: what follows is looked for in what it names.
  const items = filters.map((f) => ({ ...contextAction(f as N, c), reading: f as N }));
  const joined = head.join === 'or' ? 'or' : 'and';
  if (items.length > 1 && items.some((x) => x.asStarted))
    throw cannot(head, c.line, 'the Default Context holds every other place: it stands on its own');
  if (items.length > 1 && items.some(leadsAway))
    throw cannot(head, c.line, 'a Browser or an App is no part of a page: it stands on its own');
  const out: StepAction =
    items.length === 1 ? items[0] : { word: word('in'), contexts: { by: joined, items } };
  if (name && leadsAway(out))
    throw cannot(head, c.line, 'a name is given to what is found on a page, not to a Browser or an App');
  if (name) out.nameAs = { name };
  if (colon) out.endsColon = false;
  return out;
}

/** A context that is no part of the page the line looks at: another Browser, an App, the desktop. */
export const leadsAway = (a: StepAction): boolean => a.word === 'in' && (!!a.app || a.kind === 'browser');

/**
 * The Browser, Tab or App an opener's own thing is in (`in the 2nd Row in the "Alice" Browser, …`, `for
 * every Row in the "Orders" App:`), as contexts of their own before it: an opener covers the rest of the
 * line, so the rest of the line is there too.
 */
function ledTo(head: StepAction, c: BindCtx): StepAction[] {
  if (head.word !== 'in' && head.word !== 'repeat') return [];
  const leads = settlePlaces(head, c);
  delete head.there;
  delete head.inApp;
  return leads;
}

/** The things outside the page, which a line goes to; a Tab and a Window are those of the browser where nothing else is said of them. */
const OUTSIDE = ['Browser', 'App', 'Root Context'];
export const TABS: readonly string[] = ['Tab', 'Window'];
/** Where the line started, whatever it was led to since. */
const START = 'Default Context';

/**
 * Whether a filter says a Browser, a Tab of one or an App that a thing is in. A Tab with a state, or in
 * something of the page, is an element of the page; what stands on that one is `of` it.
 */
function saysPlace(f: N): boolean {
  if (idOf(f) !== 'relation.filter') return false;
  const type = typeOf(f.obj as Reading) ?? '';
  if (OUTSIDE.includes(type)) return true;
  return type === START ? isIn(f) : TABS.includes(type) && leadsToTab(f);
}

/** The place a filter says a thing is in: `in the "Alice" Browser`, `that is in the "Alice" Browser`. */
function placeIn(f: N): N | undefined {
  const claim =
    idOf(f) === 'that' && isNode(f.claim) && idOf(f.claim) === 'relation.claim' ? f.claim : undefined;
  const said = claim ? ({ ...claim, is: 'relation.filter' } as N) : f;
  return saysPlace(said) ? said : undefined;
}

const isIn = (f: N): boolean => (REL[str(f.word) ?? ''] ?? f.word) === 'in' && !f.not;

function leadsToTab(f: N): boolean {
  const { states, kind, pick, filters } = f.obj as N;
  return (
    isIn(f) &&
    !many(states).length &&
    kind === undefined &&
    pick === undefined &&
    many(filters).every(
      (x) => isNode(x) && idOf(x) === 'relation.filter' && typeOf(x.obj as Reading) === 'Browser',
    )
  );
}

/** The contexts that lead where a filter says a thing is, as they stand in front of a line. */
function leadsOf(f: N, c: BindCtx): StepAction[] {
  const { filters, ...obj } = take(f).obj as N;
  const word = REL[str(f.word) ?? ''] ?? f.word;
  const to = { ...contextAction({ ...f, word, obj } as N, c), reading: f };
  const said = many(filters) as N[];
  const type = typeOf(obj as N) ?? '';
  // A Tab says the Browser it is in. What is said of the others is meant of the thing, and never lost.
  if (said.length && !TABS.includes(type)) {
    const [x] = said;
    if (OUTSIDE.includes(typeOf(placeIn(x)?.obj as Reading) ?? ''))
      throw cannot(x, c.line, 'a thing is in one Browser, Tab or App');
    throw cannot(
      x,
      c.line,
      `this goes before the ${type}${idOf(x) === 'that' ? '' : ', or after `and`'}`,
      `this may be because a ${type} is told by its name or its place alone, and what stands after it is said of it, not of the thing (in the 2nd Row in the "Alice" Browser)`,
    );
  }
  return [...said.flatMap((x) => leadsOf(x, c)), to];
}

/**
 * Whether a context says how many of a thing there are, or that any or several of it are meant. A context is somewhere
 * there is, so none names no place, and `some` not which; and only what a line looks in is counted: `near
 * exactly 2 Rows` may be near the two there are, or near two of more.
 */
function howManyIn(o: Operand, f: N, c: BindCtx, only: boolean): boolean {
  if (o.kind === 'list') return o.items.map((x) => howManyIn(x, f, c, only)).includes(true);
  if (o.kind !== 'thing') return false;
  const noun = o.type ?? 'Element';
  if (o.quant === 'no' || o.quant === 'some')
    throw cannot(
      f,
      c.line,
      `a context is somewhere there is, and "${o.quant}" does not say where`,
      o.quant === 'no'
        ? `this may be because what is outside of each is meant (not in any ${noun}, …)`
        : `this may be because each there is is meant (in any ${noun}, …), or at least one (in at least 1 ${noun}, …)`,
    );
  if (o.count && only)
    throw cannot(
      f,
      c.line,
      `"${o.count.word}" says how many there are of what a line looks in`,
      `this may be because each of them is meant, which a context of its own says (in exactly 2 …), or one of them (${str(f.word)} the 1st ${noun})`,
    );
  return !!o.count || (o.quant === 'any' ? !only || !!f.not : !only && isPluralAlone(o));
}

function contextAction(f: N, c: BindCtx): StepAction {
  const away = typeOf(take(f).obj as Reading);
  if (away === 'Browser' || away === 'App' || away === 'Root Context') {
    // It is gone to: there is nothing near it, and nothing outside it to look in.
    if (f.word !== 'in' || f.not)
      throw cannot(f, c.line, 'a Browser or an App is no part of a page: only `in` goes with it');
    const to = oneOf(f.obj as Reading, f, c.line)!;
    if (away === 'Root Context') return { word: word('in'), app: { desktop: true } };
    if (away === 'App') return { word: word('in'), app: { name: nameOf(f.obj as Reading) } };
    return { word: word('in'), ...to };
  }
  if (c.leads && TABS.includes(away ?? '') && leadsToTab(f)) {
    const { filters, ...obj } = f.obj as N;
    const pos = positionWord(obj as N);
    return {
      word: word('in'),
      ...oneOf(obj as N, f, c.line),
      // In an app a Tab is one of its elements; the one just opened, and the other one, are the browser's alone.
      ...(pos === undefined || pos === 'first' || pos === 'last'
        ? { target: describeThing(operand(obj as N, c)) }
        : {}),
      ...(many(filters).length ? { there: many(filters).flatMap((x) => leadsOf(x as N, c)) } : {}),
    };
  }
  const fs = filterOf(f, c);
  if (fs.length !== 1 || fs[0].kind !== 'couple') throw cannot(f, c.line, 'this opener cannot be read');
  const by = fs[0].word;
  const obj = fs[0].object;
  // The context the line started in, whatever a phrase before it scoped.
  if (by === 'in' && !f.not && isNode(f.obj) && typeOf(f.obj as Reading) === START)
    return { word: word('in'), asStarted: true };
  const rel = by === 'below' ? 'under' : by === 'above' || by === 'near' ? by : undefined;
  if (by === 'in' || rel) {
    // How many of it there are, or that any is meant, the evaluator says: each there is, once it is so.
    const counted = howManyIn(obj, f, c, !!rel || !!f.not);
    const target = counted ? undefined : (descriptionList(obj) ?? describeThing(obj));
    if (target)
      return {
        word: word('in'),
        target,
        ...(rel ? { relation: rel } : {}),
        ...(f.not ? { not: true } : {}),
      };
    return {
      word: word('in'),
      lex: { query: obj },
      ...(rel ? { relation: rel } : {}),
      ...(f.not ? { not: true } : {}),
    };
  }
  // Any other filter in front: what follows is looked for in anything it describes.
  return { word: word('in'), lex: { query: { kind: 'thing', states: [], filters: fs } } };
}

/** `until <claim> then …`: a loop that checks before each pass; `or the Step's duration …` is a limit. */
function loopAction(cond: N, c: BindCtx): StepAction {
  const a = loopAction0(cond, c);
  a.reading ??= cond;
  if (a.untilAction) a.untilAction.reading ??= cond;
  if (a.untilAction?.works)
    a.untilAction.works.reading ??= { is: 'step.act', at: (cond.action as N).at, action: cond.action } as N;
  return a;
}

function loopAction0(cond: N, c: BindCtx): StepAction {
  const checks = cond.checks as N;
  if (checks === undefined) {
    const acts = bindAction(cond.action as N, c);
    return {
      word: word('repeat'),
      loop: { kind: 'until', claim: '' },
      untilAction: { word: word('if'), works: acts[0], able: true },
    };
  }
  const list = idOf(checks) === 'checks' ? (checks.items as N[]) : [checks];
  const limits: { ms?: number; times?: number } = {};
  const kept: N[] = [];
  for (const x of list) {
    const subj = x.subject as N;
    const isStep = isNode(subj) && idOf(subj) === 'noun.part' && typeOf(subj.of as Reading) === 'Step';
    if (isStep && checks.join === 'or') {
      const part = many(subj.parts).at(-1) as N;
      const cl = claimOf(x.claims as Reading, c).claim;
      const objR = isNode(x.claims) ? (x.claims as N).obj : undefined;
      if (part.member === 'duration' && isNode(objR)) limits.ms = msOf(objR as N);
      else if (part.member === 'round' && cl.kind === 'couple' && cl.object.kind === 'value')
        limits.times = Number(cl.object.text);
      else kept.push(x);
    } else kept.push(x);
  }
  const asserts = kept.map((x) => assertOf(x, undefined, c));
  const lifted = asserts.length === 1 ? truthOf(asserts[0]) : undefined;
  const cond2: StepAction =
    asserts.length === 1
      ? asserts[0]
      : {
          word: word('ensure'),
          chain: { by: checks.join === 'or' ? 'or' : 'and', items: asserts.map(chainItem) },
          reading: { is: 'step.check', at: checks.at, mode: 'ensure', checks } as N,
        };
  return {
    word: word('repeat'),
    loop: {
      kind: 'until',
      claim: '',
      ...(limits.ms !== undefined || limits.times !== undefined ? { limits } : {}),
    },
    untilAction: lifted ? { word: word('if'), ...lifted } : { word: word('if'), cond: cond2 },
  };
}

// ---------- the line ----------

/**
 * The grammar's words closest to an unknown one, of its kind (a name for a name, a word for a
 * word): only those at the smallest distance, at most 3.
 */
function nearestWords(word: string, pool: string[]): string[] {
  const kind = /^[A-Z]/.test(word) ? /^[A-Z][\w -]*$/ : /^[a-z][a-z -]*$/;
  const words = pool.filter((w) => kind.test(w));
  const scored = words.map((w) => ({ w, d: editDistance(word, w) }));
  const best = Math.min(...scored.map((x) => x.d));
  return scored
    .filter((x) => x.d === best)
    .map((x) => x.w)
    .slice(0, 3);
}

/** Read a line with the grammar and bind it to the runner's plan. Every refusal comes from the grammar. */
/**
 * What a description means, read by the grammar: text handed in by code (`repeat({ forEvery: 'the
 * "Order" Rows' })`) is read as the object of `get`, so nothing reads a description another way.
 */
export function readQuery(text: string, engine: Engine): Operand {
  const line = text.trim();
  const r = readThing(engine, line);
  if (!r.ok) throw new PbError('E_INPUT', `cannot read "${line}": ${r.message}`);
  const o = operand(r.reading, { line, engine });
  everythingRead(r.reading, line);
  return o;
}

/**
 * A description in words as the runner's target: the grammar's one reading of a thing
 * (`readThing`), bound as a step's slot binds it. Every way in that is handed a description in
 * words (an agent's find, a query over a snapshot or a live page, the dashboard's search, the
 * Workbench's query view) reads it here; a thing the runner's target cannot say is refused, naming
 * the step that can.
 */
export function describeText(text: string, engine: Engine): Description {
  const line = text.trim();
  const r = readThing(engine, line);
  if (!r.ok) throw new PbError('E_INPUT', `cannot read "${line}": ${r.message}`);
  const o = operand(r.reading, { line, engine });
  everythingRead(r.reading, line);
  if (o.kind !== 'thing')
    throw new PbError('E_INPUT', `"${line}" names no thing`, {
      possibleCause:
        'this may be because a thing is named by its type, with a text in front of it (the "Save" Button)',
    });
  const d = describeThing(o);
  if (!d)
    throw new PbError('E_INPUT', `"${line}" is read by the grammar, but not as a description to find`, {
      possibleCause: `this may be because it counts or compares what it finds, which a step does (ensure ${line} …)`,
    });
  return d;
}

/** What a check means, read by the grammar as the check of `ensure …`: its subject and its claim. */
export function readCheck(text: string, engine: Engine): Check {
  const line = `ensure ${text.trim()}`;
  const r = read(engine, line);
  if (!r.ok) throw new PbError('E_INPUT', `cannot read "${text.trim()}": ${r.message}`);
  const c: BindCtx = { line, engine };
  const find = (n: unknown): N | undefined => {
    if (!isNode(n)) return Array.isArray(n) ? n.map(find).find(Boolean) : undefined;
    if (idOf(n) === 'check' || idOf(n) === 'check.bare') return n;
    for (const [k, v] of Object.entries(n))
      if (k !== 'is' && k !== 'at') {
        const hit = find(v);
        if (hit) return hit;
      }
    return undefined;
  };
  const n = find(r.reading);
  if (!n) throw cannot(undefined, line, 'this is not one check');
  const subject = operand(n.subject as Reading, c);
  const check =
    idOf(n) === 'check.bare'
      ? (bareCheck(subject) ?? { subject, claim: { kind: 'exists' as const }, popped: 'exists' as const })
      : { subject, claim: claimsOf(subject, n.claims as Reading, c).claim };
  everythingRead(n, line);
  return check;
}

/** The lines a refusal may advise: those that are steps. Where none is, what a step may not say in one (`cannot`). */
function advised(tries: readonly string[] | undefined, engine: Engine): { lines: string[]; no?: PbError } {
  let no: PbError | undefined;
  const lines = (tries ?? []).filter((line) => {
    try {
      bindLine(line, engine);
      return true;
    } catch (e) {
      if (!(e instanceof PbError)) throw e;
      if (e.code === 'E_UNSUPPORTED') no ??= e;
      return false;
    }
  });
  return { lines, ...(no && !lines.length ? { no } : {}) };
}

export function bindLine(line: string, engine: Engine): Plan {
  const r = read(engine, line);
  if (!r.ok) {
    const { lines, no } = advised(r.tryThis, engine);
    if (no)
      throw new PbError('E_INPUT', `cannot read "${line}": ${no.message}`, {
        ...(no.possibleCause ? { possibleCause: no.possibleCause } : {}),
      });
    // A word or name the grammar does not know, as the reader states it: the nearest the grammar
    // has, from its own lookup.
    const { unknown } = r;
    const near = unknown ? nearestWords(unknown, lookup(unknown).near) : [];
    throw new PbError('E_INPUT', `cannot read "${line}": ${r.message}`, {
      possibleCause: r.unmeant
        ? r.unmeant.cause
        : lines.length
          ? `this may be because a small change is needed: ${lines[0]}`
          : r.expected?.length
            ? `this may be because something else stands there: ${r.expected.slice(0, 8).join(', ')}`
            : near.length
              ? `this may be a misspelling of ${near.map((w) => `"${w}"`).join(' or ')} (grammar.lookup <word> says what a word does)`
              : unknown
                ? `the grammar has nothing like "${unknown}" (npx playblocks phrases lists the forms)`
                : undefined,
      ...(lines.length ? { candidates: lines } : near.length ? { candidates: near } : {}),
    });
  }
  const c: BindCtx = { line, engine, leads: true };
  const sentences =
    isNode(r.reading) && idOf(r.reading) === 'sentences' ? (r.reading.items as Reading[]) : [r.reading];
  const actions: StepAction[] = [];
  let colon = false;
  let ifItFails: Plan['ifItFails'];
  const marks: string[] = [];
  let into = actions;
  sentences.forEach((s, i) => {
    const out = bindChain(s, c, marks);
    if (sentences.length === 1) {
      into.push(...out.actions);
      ifItFails = out.ifItFails;
    } else {
      // A period ends a sentence: its comma openers and conditions end with it.
      if (out.ifItFails) for (const a of out.actions) a.ifItFails = out.ifItFails;
      into.push(out.actions.length === 1 ? out.actions[0] : group(out.actions, s));
    }
    // A colon opener reaches past the period, to the end of the line.
    if (out.tail) into = out.tail;
    if (i === sentences.length - 1 && out.colon) colon = true;
  });
  // A colon opens a block for the step before it: only a phrase that finds something, a context,
  // a loop or a wrapper can hold one.
  const last = allActions(actions).at(-1);
  if (colon && last?.endsColon && !last.nameAs) {
    if (engine.defs.words.some((w) => w.kind === 'verb' && w.key === last.word && w.tags?.includes('runs')))
      throw new PbError('E_INPUT', `"${line.trim()}" a step that runs a flow takes no colon`, {
        possibleCause:
          'this may be because the steps of a flow are its own, and are no context for others; steps nested under it are ordinary follow-ups',
      });
    // On a line with an inline if, any phrase may hold them: the condition reaches over the nested steps.
    if (!leads(last) && !allActions(actions).some((a) => a.word === 'if'))
      throw new PbError('E_INPUT', `"${line.trim()}" a colon goes after a phrase that finds something`, {
        possibleCause:
          'this may be because only a phrase that finds something can be the context of nested steps (in the "Orders" Table:)',
      });
  }
  everythingRead(r.reading, line);
  for (const a of allActions(actions)) settlePlaces(a, c);
  const plan: PlanParts = {
    sentence: line,
    reading: r.reading,
    actions,
    ...(colon ? { colon: true } : {}),
    ...(ifItFails ? { ifItFails } : {}),
  };
  // The one place a plan is made: the binding of the reading above.
  return plan as Plan;
}

/**
 * The step after the failure-mode word in front of a line (`verify click …`, `try the … is
 * visible`), as written: the line from where the reading's step after it starts. A check there
 * takes its own word back.
 */
export function afterFailureSlot(plan: Plan): string {
  const body = afterMode(plan.reading) ?? 0;
  const first = allActions(plan.actions)[0];
  return `${first && isCheck(first) ? `${first.word} ` : ''}${plan.sentence.slice(body)}`
    .trim()
    .replace(/\.$/, '');
}

/** A noun's text after the how-many word the reading puts in front of it (`every`, `any`, `no`). */
function afterDet(text: string, det: unknown): string {
  return typeof det === 'string' && text.startsWith(`${det} `) ? text.slice(det.length).trimStart() : text;
}

/** Where the step after a failure-mode word (`verify click …`, `try the … is visible`) starts in its line. */
function afterMode(r: Reading): number | undefined {
  if (!isNode(r)) return undefined;
  if ((idOf(r) === 'step.act' || idOf(r) === 'step.check') && r.mode !== undefined) {
    // The first piece after the mode word: an actor, the action or the checks.
    const at = Object.values(r).flatMap((v) => (isNode(v) && typeof v.at === 'number' ? [v.at] : []));
    return at.length ? Math.min(...at) : undefined;
  }
  for (const v of Object.values(r)) {
    const at = Array.isArray(v) ? afterMode(v[0]) : afterMode(v as Reading);
    if (at !== undefined) return at;
  }
  return undefined;
}

/** What says where else it is, on its way into the plan. */
type Placed = { elsewhere?: readonly object[] };

/** Whether what a comparing word is held against is a value read off a thing. */
const readOffThing = (o: Operand): boolean =>
  o.kind === 'of' || o.kind === 'sum' || o.kind === 'found' || (o.kind === 'thing' && !!o.vtype);

/** What a value that is made, found or read off something is made of. */
const partsOfValue = (o: Operand): Operand[] =>
  o.kind === 'sum'
    ? [o.of, ...o.adds.map((x) => x.by)]
    : o.kind === 'of' || o.kind === 'found'
      ? [o.inside]
      : o.kind === 'list'
        ? o.items
        : [];

/**
 * The things among these that stand on one page with each other, each that says where that is: what a
 * phrase is on, what it is inside, beside or below, and those joined with it. A value read off another
 * thing only to be compared is read where that thing is: `apart` takes it.
 */
function onOnePage(o: Operand | Description, apart: (value: Operand) => void): Placed[] {
  if (!('kind' in o)) {
    const { list } = o as { list?: { items: Description[] } };
    return [
      ...(o.elsewhere ? [o] : []),
      ...[...(o.context ?? []).map((x) => x.target), ...(list?.items ?? [])].flatMap((x) =>
        onOnePage(x, apart),
      ),
    ];
  }
  if (o.kind !== 'thing') return partsOfValue(o).flatMap((x) => onOnePage(x, apart));
  return [
    ...(o.elsewhere ? [o] : []),
    ...(o.among ? onOnePage(o.among, apart) : []),
    ...[...o.filters, ...(o.test ? [o.test] : [])].flatMap((f) => sidesOf(f, apart)),
  ];
}

/** The word of a claim that asks whether two things are one (`is the "Kim" Cell`). */
const IS_THE = 'is the';

/**
 * Whether a claim says that what a reference names is in its thing (`contains {{k}}`): only as it runs is
 * that a kept thing, looked for as itself, or a value, looked for in the words, so the evaluator asks it.
 */
const holdsNamed = (c: Claim): boolean =>
  c.kind === 'couple' &&
  looksInside(c.word) &&
  (c.object.kind === 'list' ? c.object.items : [c.object]).some(
    (o) => o.kind === 'value' && o.quote === 'template',
  );

/** What a claim or a filter holds its thing against, each by itself, and the word it does it with. */
function heldAgainst(f: Filter | Claim): { of: Operand; by: string }[] {
  if (f.kind === 'all' || f.kind === 'any') return (f.items as (Filter | Claim)[]).flatMap(heldAgainst);
  if (f.kind !== 'couple' && f.kind !== 'same') return [];
  const by = f.kind === 'same' ? IS_THE : f.word;
  return [f.object, ...('and' in f && f.and ? [f.and] : [])].map((of) => ({ of, by }));
}

/** Whether that is a value, read apart from the thing, or things of which one is. */
const heldAsValue = (o: Operand): boolean =>
  readOffThing(o) || (o.kind === 'list' && o.items.some(readOffThing));

/** The same of what is said of a thing: `is the …` and the place words hold it against things of its page. */
function sidesOf(f: Filter | Claim, apart: (value: Operand) => void): Placed[] {
  return heldAgainst(f).flatMap(({ of }) => {
    if (!heldAsValue(of)) return onOnePage(of, apart);
    apart(of);
    return [];
  });
}

/** The same of what a phrase is on, and what its contexts are to. */
function onItself(a: StepAction, apart: (value: Operand) => void): Placed[] {
  const { check, query, to } = a.lex ?? {};
  const beheld = (a.contexts?.items ?? []).flatMap((x) => [x.target, x.lex?.query]);
  return [a.target, a.to, query, to, check?.subject, ...beheld].flatMap((x) =>
    x && !('it' in x) ? onOnePage(x as Description | Operand, apart) : [],
  );
}

/**
 * The values a phrase only holds its things against, or only uses (`enter the {{order}} text into …`), each
 * read off another thing (`equals the 1st Cell text in {{order}}`).
 */
export function comparedValues(a: StepAction): Operand[] {
  const out: Operand[] = [];
  const apart = (o: Operand): void => {
    for (const x of o.kind === 'list' ? o.items : [o]) {
      out.push(x);
      onOnePage(x, apart);
    }
  };
  onItself(a, apart);
  if (a.lex?.check) sidesOf(a.lex.check.claim, apart);
  for (const x of a.reads ?? []) apart(x.query);
  return out;
}

/** Whether a place is another one than the line started in: a Browser, a Tab or an App. */
export const isAway = (at: readonly StepAction[] | undefined): boolean =>
  !!at && !at.every((x) => x.asStarted);

/** Where they lead, told apart by what is written, not by where. */
const wayTo = (at: readonly object[]): string =>
  JSON.stringify(at, (k, v) => (k === 'reading' || k === 'target' ? undefined : v));

/**
 * Where a phrase's things are, when they say so (`the "Name" Textbox in the "Orders" App`, `the 1st Cell in
 * the 2nd Browser`): the phrase's own place, taken out of what they are found by. A value that a check
 * holds against them is read where its own thing says it is. A condition's claim and each of a chain say
 * their own. Gives the contexts that lead to the phrase's place.
 */
function settlePlaces(a: StepAction, c: BindCtx): StepAction[] {
  const says = (what: string, cause: string) => cannot(undefined, c.line, what, cause);
  /** The one place these say, no longer said by them. */
  const onlyOne = (from: Placed[]): StepAction[] | undefined => {
    const ways = from.map((x) => x.elsewhere as StepAction[]);
    for (const x of from) delete x.elsewhere;
    const other = ways.find((x) => wayTo(x) !== wayTo(ways[0]));
    if (other)
      throw says(
        `"${a.word}" names two places`,
        'this may be because one phrase runs in one app or browser, and all its things are there',
      );
    return ways[0];
  };
  const values: { of: Operand; at?: StepAction[] }[] = [];
  /** A value read apart: of several, the place that one says is that of those that say none. */
  const apart = (o: Operand): void => {
    const each = (o.kind === 'list' ? o.items : [o]).map((of) => ({ of, at: onlyOne(onOnePage(of, apart)) }));
    const said = each.flatMap((x) => x.at ?? []);
    const one =
      said.length && each.some((x) => !x.at)
        ? onlyOne(each.map((x) => ({ elsewhere: x.at })).filter((x) => x.elsewhere))
        : undefined;
    values.push(...each.map(({ of, at }) => ({ of, at: at ?? one })));
  };
  const { check } = a.lex ?? {};
  const about = onItself(a, apart);
  // What a description compares inside itself is read where that says, or with the thing itself.
  const inside = values.splice(0);
  // What its value slots name is read apart, as a value that a check holds against its things is.
  for (const x of a.reads ?? []) apart(x.query);
  const own = onlyOne([...about, ...(a.there ? [{ elsewhere: a.there }] : [])]);
  // What a check holds its thing against on one page, each by itself.
  const beside = (check ? heldAgainst(check.claim) : []).flatMap(({ of, by }) => {
    if (!heldAsValue(of)) return [{ of, by, at: onlyOne(onOnePage(of, apart)) }];
    apart(of);
    return [];
  });
  const places = [own, ...beside.map((x) => x.at)];
  const leaves = places.some(isAway);
  if (
    leaves &&
    check?.subject.kind !== 'value' &&
    beside.some((x) => x.by === IS_THE && (!own || (!x.at && readsPage(x.of))))
  )
    throw says(
      'nothing says that both are in one place',
      'this may be because `is the …` asks whether two things are one, which two of different pages never are: `text equals the … text in …` compares what they show, and `in the "Alice" Browser, ensure …` looks for both there',
    );
  const at = leaves ? onlyOne(places.flatMap((x) => (x ? [{ elsewhere: x }] : []))) : own;
  // Of two things of which one alone is in the Default Context, the other is where the line is. What
  // something contains is looked for inside it, unless it says where.
  if (!leaves)
    for (const x of beside) {
      const its = own ? (x.at || looksInside(x.by) || !readsPage(x.of) ? undefined : []) : x.at;
      if (!its) continue;
      readThere(x.of, its);
      a.onePage = true;
    }
  for (const v of [...inside, ...values]) {
    if (v.at && !(at && wayTo(v.at) === wayTo(at))) readThere(v.of, v.at);
    else if (!v.at && at && values.includes(v) && readsPage(v.of)) {
      if (isAway(at))
        throw says(
          'one side says where it is and the other does not',
          'this may be because both are there (say it of both), or the other is where the line is (say `in the Default Context` of it)',
        );
      // Beside a thing in the Default Context it can only be where the line is.
      readThere(v.of, []);
    }
  }
  delete a.there;
  if (at?.length === 1 && at[0].app) a.inApp = at[0].app;
  else if (at) a.there = at;
  const parts = [a.cond, a.works, a.untilAction, ...(a.chain?.items ?? [])];
  for (const x of [...parts, ...(a.passing ?? []).map((p) => p.from)])
    if (x) settlePlaces(x as StepAction, c);
  return at ?? [];
}

/** Whether a claim asks if a thing is another one (`is the "Kim" Cell`), or holds a kept one. */
export const asksWhichOne = (c: Claim): boolean =>
  c.kind === 'same' ||
  holdsNamed(c) ||
  ((c.kind === 'all' || c.kind === 'any') && c.items.some(asksWhichOne));

/** Have a value read, or a thing found, where it is said to be; an empty place is where the line is. */
function readThere(o: Operand, at: StepAction[]): void {
  if (o.kind === 'thing') o.elsewhere = at;
  else for (const x of partsOfValue(o)) readThere(x, at);
}

/** The same value, read where a step knows its thing to be. */
export function readAt(o: Operand, at: readonly object[]): Operand {
  if (o.kind === 'thing') return { ...o, elsewhere: at };
  if (o.kind === 'of' || o.kind === 'found') return { ...o, inside: readAt(o.inside, at) };
  if (o.kind !== 'sum') return o;
  return { ...o, of: readAt(o.of, at), adds: o.adds.map((x) => ({ ...x, by: readAt(x.by, at) })) };
}

/** Whether a value is read off something on a page, none that a step kept, with no word of which page; a thing too. */
export const readsPage = (o: Operand): boolean =>
  o.kind === 'thing' ? !o.elsewhere : partsOfValue(o).some(readsPage);

/** Every action of a plan, groups opened, in order (for tools that look at what a line does). */
export function allActions(actions: StepAction[]): StepAction[] {
  return actions.flatMap((a) =>
    a.word === 'group' ? allActions(a.group ?? []) : a.orElse ? [a, ...allActions([a.orElse])] : [a],
  );
}
