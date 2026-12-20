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
  endAt,
  type Engine,
  lookup,
  type Reading,
  type ReadingNode,
  read,
  readThing,
  wordsTagged,
} from '../backbone/index.ts';
import { modifierOf } from './adverbs.ts';
import type { Description } from '../element-types/index.ts';
import { getCategory, categoryWord, stateAskedOf } from '../element-types/index.ts';
import type { KeysBySystem } from '../driver/index.ts';
import type { Check, Claim, Filter, Operand, Position, Thing, Value, ValueList } from '../lexicon/index.ts';
import {
  checkQuantifiedSlots,
  definitionOf,
  DURATION_UNITS,
  hasReading,
  storedMode,
  unitFamily,
  writeCheck,
  writeOperand,
} from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import {
  OP_OF_WORD,
  type Phrase,
  type Plan,
  type PlanParts,
  type StepAction,
  type WheneverRow,
} from './grammar.ts';
import { WHENEVER_ON } from './whenon.ts';
import { isReference, onlyReference } from '../template/index.ts';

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

/** Where a noun ends with all that was attached to it (its filters come after it in the line). */
function fullEnd(r: Reading): number {
  if (!isNode(r)) return 0;
  let end = endAt(r) ?? r.at;
  for (const [k, v] of Object.entries(r)) {
    if (k === 'is' || k === 'at') continue;
    for (const x of Array.isArray(v) ? v : [v]) if (isNode(x)) end = Math.max(end, fullEnd(x));
  }
  return end;
}

/** A reading the binder cannot run, said where it stands. */
function cannot(n: N | undefined, line: string, what: string, cause?: string): PbError {
  const at = n ? line.slice(n.at, endAt(n) ?? n.at + 24) : line;
  return new PbError('E_UNSUPPORTED', `${what}: "${at}"`, cause ? { possibleCause: cause } : {});
}

// ---------- values ----------

/** A written value (a token of the line) as the evaluator's value. */
function litValue(tok: string): Value {
  if (tok.startsWith('"'))
    return { kind: 'value', quote: 'double', text: tok.slice(1, -1).replace(/\\(["\\])/g, '$1') };
  if (tok.startsWith('[~')) return { kind: 'value', quote: 'double', text: tok };
  const fence = /^('+)([\s\S]*)\1$/.exec(tok);
  if (fence) return { kind: 'value', quote: 'slot', text: fence[2] };
  if (tok.startsWith('/')) return { kind: 'value', quote: 'regex', text: tok.slice(1, tok.lastIndexOf('/')) };
  const ref = onlyReference(tok);
  if (ref !== undefined) return { kind: 'value', quote: 'template', text: ref };
  if (/^-?\d/.test(tok)) return { kind: 'value', quote: 'number', text: tok };
  return { kind: 'value', quote: 'double', text: tok };
}

/** A written value as the runner's text slot holds it: quotes off, references kept as written. */
function textOf(tok: string): string {
  const v = litValue(tok);
  if (v.quote === 'template') return tok;
  if (v.quote === 'regex') return tok;
  return v.text;
}

/** The milliseconds of a unit of time, from the duration's definition. */
const UNIT_MS: Readonly<Record<string, number>> = DURATION_UNITS;

/** An amount of time in milliseconds (`2 minutes`). */
function msOf(n: N): number | undefined {
  if (idOf(n) !== 'lit.amount') return undefined;
  return Number(n.count) * (UNIT_MS[str(n.unit) ?? ''] ?? 1);
}

/** A value slot of a verb as text: a written value, a reference, a number, an amount of time. */
function slotText(r: Reading | undefined): string | undefined {
  if (r === undefined) return undefined;
  if (typeof r === 'string') return textOf(r);
  if (idOf(r) === 'lit.amount') return `${r.count} ${r.unit}${Number(r.count) === 1 ? '' : 's'}`;
  if (idOf(r) === 'lit.typed' || idOf(r) === 'ref.typed') return slotText(r.of as Reading);
  return undefined;
}

/** A piece of the line as it was written (`2 megabytes`). */
function writtenText(r: N, c: BindCtx): string {
  return c.line.slice(r.at, endAt(r) ?? r.at).trim();
}

/** A margin as written: a number, or an amount in a unit (`within 10 minutes`). */
function marginText(by: Reading, c: BindCtx): string {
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
}

function filterOf(r: Reading, c: BindCtx): Filter[] {
  if (!isNode(r)) throw cannot(undefined, c.line, 'a description that cannot be read');
  switch (idOf(r)) {
    case 'relation.filter':
      return [
        {
          kind: 'couple',
          word: REL[str(r.word) ?? ''] ?? (r.word as string),
          object: operand(r.obj as Reading, c),
          ...(r.not ? { not: true } : {}),
        },
      ];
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
      const part = r.word === 'with' ? partOf(r.obj as Reading, c) : undefined;
      if (part) return [r.not ? ({ ...part, not: !part.not } as Filter) : part];
      return [
        {
          kind: 'couple',
          word: r.word as string,
          object: operand(r.obj as Reading, c),
          ...(r.not ? { not: true } : {}),
        },
      ];
    }
    case 'alone.filter':
      // `existing`: everything found exists; `not existing` finds nothing.
      if (r.not) throw cannot(r, c.line, '"not existing" describes nothing that can be found');
      return [];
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

/**
 * `with a "Name" label`, `with an identifier containing "Case"`, `with a value`: a part of the thing
 * compared (`with` takes parts).
 */
function partOf(r: Reading, c: BindCtx): Filter | undefined {
  if (!isNode(r) || idOf(r) !== 'noun.value') return undefined;
  const part = str(r.type) ?? '';
  const none = r.det === 'no';
  if (part === 'value' && r.name === undefined && !r.filters)
    return { kind: 'valued', ...(none ? { not: true } : {}) };
  const fs = many(r.filters);
  // `with an identifier that loosely equals "save"`: a part compared with an adverb (a filter
  // takes the adverb as `that …`).
  if (fs.length === 1 && isNode(fs[0]) && idOf(fs[0] as N) === 'that') {
    const cl = (fs[0] as N).claim as N;
    if (isNode(cl) && idOf(cl) === 'claimverb.claim' && cl.obj !== undefined) {
      const o = operand(cl.obj as Reading, c);
      const m = modifierOf(str(cl.adverb));
      return {
        kind: 'part',
        part,
        ...(part === 'attribute' && r.name !== undefined ? { attr: textOf(r.name as string) } : {}),
        word: cl.word as string,
        object: (m && o.kind === 'value' ? { ...o, modifier: m } : o) as Value,
        ...(none !== (tagOf(cl) === 'not') ? { not: true } : {}),
      };
    }
  }
  const compared = fs.length === 1 && isNode(fs[0]) && idOf(fs[0] as N) === 'claimverb.filter';
  // `with an "href" attribute containing "/help"`: a named attribute, compared.
  if (part === 'attribute' && r.name !== undefined && compared) {
    const f = fs[0] as N;
    return {
      kind: 'part',
      part,
      attr: textOf(r.name as string),
      word: f.word as string,
      object: operand(f.obj as Reading, c) as Value,
      ...(none !== !!f.not ? { not: true } : {}),
    };
  }
  if (r.name !== undefined) {
    if (part === 'attribute') return undefined;
    return { kind: 'part', part, object: litValue(r.name as string), ...(none ? { not: true } : {}) };
  }
  if (compared) {
    const f = fs[0] as N;
    return {
      kind: 'part',
      part,
      word: f.word as string,
      object: operand(f.obj as Reading, c) as Value,
      ...(none !== !!f.not ? { not: true } : {}),
    };
  }
  return undefined;
}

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

/** A noun or a value as the evaluator's operand. */
function operand(r: Reading, c: BindCtx): Operand {
  if (typeof r === 'string') return litValue(r);
  switch (idOf(r)) {
    case 'noun.thing':
      return thingOf(r, c);
    case 'thing.selector':
      // A named selector from the selectors file (under the hood).
      return { kind: 'thing', states: [], filters: [], article: 'the', query: String(r.selector) };
    case 'noun.of': {
      const inner = operand(r.of as Reading, c);
      const det = r.det as Reading;
      // So many of a list of values: `none of ("Save" and "Delete")`.
      if (inner.kind === 'list' || inner.kind === 'value') {
        const items = inner.kind === 'list' ? inner.items : [inner];
        const n = (x: unknown) => Number(String(x).replace(/ of$/, ''));
        const how: { word: string; n?: number } | undefined =
          isNode(det) && (idOf(det) === 'of.quant' || idOf(det) === 'of.quant.act')
            ? {
                word:
                  (
                    { every: 'all', all: 'all', any: 'any', no: 'no', none: 'no', some: 'any' } as Record<
                      string,
                      string
                    >
                  )[str(det.word) ?? ''] ?? (str(det.word) as string),
              }
            : isNode(det) && idOf(det) === 'order.of'
              ? { word: det.word as string, n: n(det.count) }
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
        return {
          ...base,
          count: { word: det.word as never, n: Number(String(det.count).replace(/ of$/, '')) },
        };
      if (isNode(det) && idOf(det) === 'of.number')
        return { ...base, count: { word: 'exactly', n: Number(String(det.count).replace(/ of$/, '')) } };
      throw cannot(r, c.line, 'this how-many word cannot be read');
    }
    case 'noun.part': {
      const of = operand(r.of as Reading, c);
      return partsOn(of, r.parts as Reading, r, c);
    }
    case 'noun.value': {
      // `a number`, `an "is required" error`: a kind of value, as the object of a comparison.
      const type = str(r.type) ?? '';
      if (r.name !== undefined) return { ...litValue(r.name as string), vtype: type };
      return { kind: 'value', quote: 'kind', text: type };
    }
    case 'noun.ref': {
      const w = str(r.word);
      if (w === 'anything') return { kind: 'thing', states: [], filters: [] };
      return { kind: 'it', word: w === 'them' || w === 'they' ? 'them' : 'it' };
    }
    case 'noun.group':
      return operand(r.group as Reading, c);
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
      const base = litValue(r.of as string);
      // Each type in turn: `"{{x}}" date text` reads it as a date, then writes that as text.
      const types = many(r.parts).map((p) => (isNode(p) ? str(p.type) : undefined));
      const via = types.slice(0, -1).filter((t): t is string => !!t);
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

/** Parts read off a thing or a value, left to right (`the Row address zip-code`). */
function partsOn(of: Operand, parts: Reading, at: N, c: BindCtx): Operand {
  let cur = of;
  for (const p of many(parts)) {
    if (!isNode(p)) continue;
    const vtype =
      p.member !== undefined
        ? undefined
        : p.name !== undefined && str(p.type) === 'attribute'
          ? `attribute:${textOf(p.name as string)}`
          : str(p.type);
    if (p.member !== undefined) {
      // `{{user}}.name`: a member of a stored value is part of its reference.
      if (cur.kind === 'value' && cur.quote === 'template')
        cur = { ...cur, text: `${cur.text}${String(p.member)}` };
      else throw cannot(at, c.line, 'a member is read off a stored value');
      continue;
    }
    if (!vtype) throw cannot(at, c.line, 'this part cannot be read');
    if (cur.kind === 'thing' && !cur.vtype) cur = { ...cur, vtype };
    else if (cur.kind === 'value' && !cur.vtype) cur = { ...cur, vtype };
    else cur = { kind: 'of', vtype, inside: cur };
  }
  return cur;
}

/** An ordering word as a how-many (`greater than` is `more than` in front of a count). */
const COUNT_OF: Record<
  string,
  Thing['count'] extends infer C ? (C extends { word: infer W } ? W : never) : never
> = {
  'greater than': 'more than',
  'less than': 'fewer than',
};

function thingOf(r: N, c: BindCtx): Operand {
  const t: Thing = { kind: 'thing', states: [], filters: [] };
  const det = r.det as Reading | undefined;
  if (typeof det === 'string') {
    if (det === 'the' || det === 'a') t.article = det;
    else t.quant = det as Thing['quant'];
  } else if (isNode(det)) {
    if (idOf(det) === 'det.number') t.count = { word: 'exactly', n: Number(det.count) };
    else if (idOf(det) === 'det.only')
      t.count = { word: 'the only', n: det.count !== undefined ? Number(det.count) : 1 };
    else if (idOf(det) === 'order.count')
      t.count = { word: COUNT_OF[str(det.word) ?? ''] ?? (det.word as never), n: Number(det.count) };
  }
  if (r.number === 'many') t.plural = true;
  // `next` and `previous` are positions from "it":
  // `the next Button` is the first Button after it, `the previous Button` the last one before it.
  const word = isNode(r.position) && idOf(r.position) === 'position.end' ? str(r.position.word) : undefined;
  if (word === 'next' || word === 'previous') {
    t.filters.push({
      kind: 'couple',
      word: word === 'next' ? 'after' : 'before',
      object: { kind: 'it', word: 'it' },
    });
    if (word === 'previous') t.position = { n: 1, fromEnd: true };
  } else if (isNode(r.position)) {
    const pos = positionOf(r.position, c.line);
    if (!pos)
      throw cannot(r, c.line, `"${r.position.word}" says which one only for a Tab, a Window or a Browser`);
    if (t.quant === 'every' && !pos.to) t.nth = pos;
    else t.position = pos;
  }
  for (const s of many(r.states)) if (typeof s === 'string') t.states.push({ state: s });
  if (r.name !== undefined) {
    const nv = litValue(r.name as string);
    // A pattern in front of a type is its identifier's: `the /^Na/ Textbox`.
    if (nv.quote === 'regex' && str(r.type) !== 'Match')
      t.filters.push({ kind: 'part', part: 'identifier', word: 'contains', front: true, object: nv });
    else t.name = nv;
  }
  const type = str(r.type);
  if (type) t.type = type;
  if (r.pick !== undefined) Object.assign(t, pickOf(String(r.pick)));
  if (r.by !== undefined && t.count) t.count.within = Number(r.by);
  const filters = many(r.filters).flatMap((f) => filterOf(f, c));
  t.filters = [
    ...t.filters,
    ...(r.join === 'or' && filters.length > 1 ? [{ kind: 'any' as const, items: filters }] : filters),
  ];
  // A value type in front (`the phone Match in the Address`, `the number Cell`).
  const kind = str(r.kind);
  if (kind && type === 'Match') {
    // What a value type finds in a text.
    const inside = t.filters.find((f) => f.kind === 'couple' && f.word === 'in');
    if (!inside || inside.kind !== 'couple') throw cannot(r, c.line, 'a Match is found in something: `in …`');
    return {
      kind: 'of',
      vtype: 'matches',
      extra: { kind: 'value', quote: 'kind', text: kind },
      inside: inside.object,
      ...(t.quant === 'every' || t.plural ? {} : { first: true }),
    };
  }
  if (type === 'Match' && t.name?.quote === 'regex') {
    const inside = t.filters.find((f) => f.kind === 'couple' && f.word === 'in');
    if (!inside || inside.kind !== 'couple') throw cannot(r, c.line, 'a Match is found in something: `in …`');
    return {
      kind: 'of',
      vtype: 'matches',
      extra: t.name,
      inside: inside.object,
      ...(t.quant === 'every' || t.plural ? {} : { first: true }),
    };
  }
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
  /** What the runner checks on its own, where the evaluator does not: a marker, an attribute. */
  special?: Partial<StepAction>;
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

const pastOf = (tense: Reading | undefined): boolean => isNode(tense) && tagOf(tense) === 'past';

/** `equals "12.5" within '0.01'`: the margin the compared value carries (never dropped). */
const marginOf = (x: Reading): { margin?: number } =>
  isNode(x) && idOf(x) === 'lit.within' && !isNode(x.by) ? { margin: Number(textOf(x.by as string)) } : {};

function claimOf(r: Reading, c: BindCtx): Bound {
  if (!isNode(r)) throw cannot(undefined, c.line, 'a claim that cannot be read');
  const id = idOf(r);
  const past = pastOf(r.tense as Reading) || tagOf(r) === 'past';
  const mod = (o: Operand): Operand =>
    r.adverb && o.kind === 'value'
      ? { ...o, modifier: modifierOf(str(r.adverb)) }
      : r.adverb && o.kind === 'list'
        ? { ...o, items: o.items.map(mod) }
        : o;
  const where = (b: Bound): Bound => {
    if (r.where === undefined) return b;
    const w = r.where as N;
    if (idOf(w) === 'relation.filter' && isNode(w.obj) && idOf(w.obj as N) === 'noun.window') {
      const win = w.obj as N;
      const k = isNode(win.position) && win.position.count !== undefined ? Number(win.position.count) : 1;
      return { ...b, within: k * (UNIT_MS[str(win.unit) ?? ''] ?? 1000) };
    }
    return { ...b, where: filterOf(w, c) };
  };
  switch (id) {
    case 'claim.state':
    case 'claim.state.where':
      return where({ claim: not(stateClaim(r.states as Reading, c), r.not), past });
    case 'claim.is': {
      const what = r.what as Reading;
      if (typeof what === 'string')
        return {
          claim: not({ kind: 'couple', word: 'equals', is: true, object: mod(litValue(what)) }, r.not),
          past,
        };
      const wid = idOf(what);
      if (wid === 'lit.within')
        return {
          claim: not({ kind: 'couple', word: 'equals', is: true, object: mod(operand(what, c)) }, r.not),
          past,
          ...marginOf(what),
        };
      if (wid === 'noun.a') {
        const det = str(what.det);
        if (det === 'the')
          return {
            claim: not({ kind: 'same', object: thingOf({ ...what, is: 'noun.thing' }, c) }, r.not),
            past,
          };
        const type = str(what.type) ?? str(what.kind);
        if (type && what.name === undefined && !what.filters)
          return { claim: not({ kind: 'type', type }, r.not), past };
        return {
          claim: not({ kind: 'same', object: thingOf({ ...what, is: 'noun.thing', det: 'the' }, c) }, r.not),
          past,
        };
      }
      if (
        wid === 'lit.typed' ||
        wid === 'ref.typed' ||
        wid === 'lit.amount' ||
        wid === 'lit.measure' ||
        wid === 'lit.about'
      )
        return {
          claim: not({ kind: 'couple', word: 'equals', is: true, object: mod(operand(what, c)) }, r.not),
          past,
        };
      return { claim: not({ kind: 'same', object: operand(what, c) }, r.not), past };
    }
    case 'relation.claim':
      return {
        claim: not(
          {
            kind: 'couple',
            word: REL[str(r.word) ?? ''] ?? (r.word as string),
            object: operand(r.obj as Reading, c),
          },
          r.not,
        ),
        past,
      };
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
      // `has an "is required" error`: what the page shows beside a field.
      if (word === 'with' && isNode(obj) && idOf(obj) === 'noun.value') {
        const type = str(obj.type) ?? '';
        const noneOf = obj.det === 'no';
        // `has a value`, `has no value`.
        if (type === 'value' && obj.name === undefined)
          return { claim: { kind: 'valued', ...(neg !== noneOf ? { not: true } : {}) }, past };
        if (type === 'error' || type === 'warning' || type === 'info')
          return {
            claim: { kind: 'exists' },
            past,
            special: {
              expect: 'marker',
              marker: type,
              ...(obj.name !== undefined ? { value: textOf(obj.name as string) } : {}),
              ...(neg !== noneOf ? { not: true } : {}),
            },
          };
        if (type === 'attribute' && obj.name !== undefined)
          return {
            claim: { kind: 'exists' },
            past,
            special: {
              expect: 'attribute',
              attr: textOf(obj.name as string),
              ...(neg !== noneOf ? { not: true } : {}),
            },
          };
        const pf = partOf(obj, c);
        if (pf && pf.kind === 'part' && obj.name === undefined) return { claim: not(pf as Claim, neg), past };
        if (obj.name !== undefined)
          return {
            claim: not(
              { kind: 'part', part: type, object: litValue(obj.name as string) } as Claim,
              neg !== noneOf,
            ),
            past,
          };
      }
      return {
        claim: not({ kind: 'couple', word, object: mod(operand(obj, c)) }, neg),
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
      if (items.some((x) => x.special || x.past || x.margin !== undefined || x.within !== undefined))
        throw cannot(
          r,
          c.line,
          'a list of claims holds claims the evaluator checks; a past, a margin or a marker goes in a check of its own',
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

/** A simple thing as the runner's description, for the steps the runner runs on its own. */
function describeThing(o: Operand): Description | undefined {
  if (o.kind !== 'thing' || o.vtype || o.nth || o.test || o.countAfter) return undefined;
  // A comparison modifier is the lexicon's: such a thing is found by the lexicon.
  if (JSON.stringify(o).includes('"modifier"')) return undefined;
  // Data elements (row 16) are found in stored data by the lexicon, never on the page.
  if (/^Data( Row| Cell| Table)?$/.test(o.type ?? '')) return undefined;
  // `the Item of …` and `the Parent of …` (the plan, 4.3): the runner's own item and parent levels.
  if ((o.type === 'Item' || o.type === 'Parent') && o.filters.length === 1 && !o.name && !o.states.length) {
    const f = o.filters[0];
    if (f.kind === 'couple' && f.word === 'of' && !f.not && !f.and) {
      const inner = describeThing(f.object);
      if (!inner) return undefined;
      if (o.type === 'Item') return inner.item ? undefined : { ...inner, item: true };
      if (inner.group !== undefined)
        return inner.group < 2 ? { ...inner, group: (inner.group + 1) as 1 | 2 } : undefined;
      const up = (inner.parentLevel ?? 0) + 1;
      return up <= 2 ? { ...inner, parentLevel: up as 1 | 2 } : undefined;
    }
  }
  const d: Description = { exact: true, states: [], context: [] };
  // A Group is the runner's group level (0: the group itself; the Parent of it: 1).
  if (o.type === 'Group' && !o.name) {
    d.group = 0;
    for (const s of o.states) d.states.push(s.state);
    if (o.position && !o.position.to) d.ordinal = o.position.fromEnd ? -o.position.n : o.position.n;
    return o.filters.length || o.quant || o.count || o.pick !== undefined ? undefined : d;
  }
  if (o.query) d.selector = o.query.replace(/^@/, '');
  // `the "Save" Element` is anything called that: the runner's description with no type (the
  // older `click "Save"`).
  if (o.type && o.type !== 'Element') {
    d.category = o.type;
    if (!getCategory(o.type)) d.custom = true;
  }
  if (o.name) {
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
  }
  if (o.plural) d.plural = true;
  if (o.position) {
    if (o.position.to) return undefined;
    d.ordinal = o.position.fromEnd ? -o.position.n : o.position.n;
  }
  if (o.pick !== undefined) return undefined;
  for (const f of o.filters) {
    // A state after the type (`the Links that are not displayed`) filters like one in front of it.
    if (f.kind === 'state') {
      d.states.push(f.not ? `not ${f.state}` : f.state);
      continue;
    }
    if (f.kind !== 'couple' || f.not || (f.and && f.word !== 'between')) return undefined;
    if (['in', 'near', 'before', 'after', 'above', 'below', 'left of', 'right of'].includes(f.word)) {
      // In a stored thing (`the Link in {{r}}`): what the reference holds, as the older reader read it.
      if (f.object.kind === 'value' && f.object.quote === 'template' && !f.object.vtype) {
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
      !f.object.modifier &&
      d.text === undefined
    ) {
      d.text = f.object.text;
      d.exact = false;
      if (f.word !== 'contains') d.match = f.word === 'starts with' ? 'starts' : 'ends';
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

/** An element slot: the runner's description where one says it all, the evaluator's query otherwise. */
function element(o: Operand): Pick<StepAction, 'target' | 'lex' | 'inApp' | 'noAction'> {
  if (o.kind === 'it') return { target: { it: true } };
  const listed = descriptionList(o);
  if (listed) return { target: listed };
  // A stored thing acted on (`click {{b}}`): what the reference holds, as the older reader read it.
  if (o.kind === 'value' && o.quote === 'template' && !o.vtype)
    return { target: { exact: true, states: [], context: [], text: `{{${o.text}}}` } };
  // A count in an action takes the first that many found: the lexicon's count, not
  // the runner's exact quantity.
  // (The lexicon's query stands beside the runner's `it`, as the older reader wrote it: the blocks
  // read it so.)
  if (o.kind === 'thing' && o.count) return { target: { it: true }, lex: { text: '', query: o } };
  const d = describeThing(o);
  if (!d)
    return {
      target: { it: true },
      lex: { text: '', query: o },
      ...(o.kind === 'thing' && o.quant === 'no' ? { noAction: 'no' as const } : {}),
    };
  // `in the "Calculator" App` on an element says which app it is in (the runner's own field).
  const app = d.context.findIndex((x) => x.rel === 'in' && x.target.category === 'App' && x.target.text);
  if (app >= 0) {
    const name = d.context[app].target.text as string;
    return { target: { ...d, context: d.context.filter((_, i) => i !== app) }, inApp: { name } };
  }
  // `click no Button` does nothing: said so in the run log.
  return d.quantity === 'no' ? { target: d, noAction: 'no' } : { target: d };
}

/**
 * A value compared with a value, when every modifier is one the runner stores.
 * `loosely` is ignore-case, `literally` is exact, `numerically` is the ordinary comparison.
 * Anything else stays with the lexicon.
 */
function heldValueCompare(
  subject: Operand,
  claim: Claim,
): 'ignore-case' | 'exact' | 'letters' | 'alphabetical' | 'plain' | undefined {
  if (subject.kind !== 'value' || claim.kind !== 'couple' || claim.object.kind !== 'value') return undefined;
  if (subject.quote === 'kind' || claim.object.quote === 'kind') return undefined;
  const mods = [subject.modifier, claim.object.modifier].filter((m): m is string => !!m);
  if (mods.length && (subject.quote === 'regex' || claim.object.quote === 'regex')) return undefined;
  if (!mods.length) return 'plain';
  const modes = mods.map((m) => {
    const stored = storedMode(m);
    // A project's own modifier is compared by the modifier itself, not a held mode.
    return stored === 'normal' ? 'plain' : (stored ?? 'other');
  });
  const kinds = new Set(modes.filter((m) => m !== 'plain'));
  if (modes.includes('other') || kinds.size > 1) return undefined;
  if (modes.includes('letters')) return 'letters';
  if (modes.includes('alphabetical')) return 'alphabetical';
  if (modes.includes('ignore-case')) return 'ignore-case';
  if (modes.includes('exact')) return 'exact';
  return 'plain';
}

/**
 * Is a comparison made by a value type's definition: a value read as a type with a plain form
 * (`the "Total" Text money`, `"{{t}}" minute-time`, `2 megabytes`), `about`, or a margin on
 * something that is not a written value?
 */
function typedCompare(subject: Operand, b: Bound): boolean {
  if (b.claim.kind !== 'couple' || b.past || b.special) return false;
  const typed = (o: Operand) => o.kind === 'value' && !!o.vtype && o.quote !== 'kind' && hasReading(o.vtype);
  const objects = b.claim.object.kind === 'list' ? b.claim.object.items : [b.claim.object];
  if (objects.some((o) => o.kind === 'value' && o.about)) return true;
  // A margin in a unit (`within 10 minutes`) is read by the type.
  if (objects.some((o) => o.kind === 'value' && o.margin !== undefined && Number.isNaN(Number(o.margin))))
    return true;
  if (b.margin !== undefined && subject.kind !== 'value') return true;
  if (!['equals', 'greater than', 'less than', 'at least', 'at most'].includes(b.claim.word)) return false;
  return (
    typed(subject) ||
    (subject.kind === 'thing' && !!subject.vtype && subject.vtype !== 'count' && hasReading(subject.vtype)) ||
    objects.some(typed)
  );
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

function assertOf(check: N | Reading, mode: string | undefined, c: BindCtx): StepAction {
  const r = check as N;
  const base: StepAction = { verb: 'assert', check: mode === 'verify' ? 'verify' : 'ensure' };
  if (idOf(r) === 'check.bare') {
    const subject = operand(r.subject as Reading, c);
    // A value on its own is judged by its truth (the false-values rule).
    if (subject.kind === 'value')
      return { ...base, expect: 'compare', subject: valueText(subject), truth: 'true' };
    const popped = bareCheck(subject);
    if (popped) return { ...base, lex: { text: '', check: popped } };
    const d = describeThing(subject);
    return d
      ? { ...base, target: d, expect: 'exists' }
      : { ...base, lex: { text: '', check: { subject, claim: { kind: 'exists' } } } };
  }
  if (idOf(r) !== 'check') throw cannot(r, c.line, 'this check cannot be read');
  const subjR = r.subject as Reading;
  const b = claimOf(r.claims as Reading, c);
  // A comparison modifier the runner does not store is the lexicon's.
  // Ignoring case and as written are the runner's compare, so a margin stays with them.
  // The options of a Dropdown are the runner's, with a compare mode (below).
  const optionsOf =
    isNode(subjR) &&
    idOf(subjR) === 'noun.part' &&
    many(subjR.parts).length === 1 &&
    str((many(subjR.parts)[0] as N).type) === 'option';
  const held = heldValueCompare(operand(subjR, c), b.claim);
  // A comparison by a value type's definition (its precision and tolerance, `about`, a margin on
  // something read off the page) is the evaluator's.
  if (!optionsOf && typedCompare(operand(subjR, c), b))
    return { ...base, lex: { text: '', check: { subject: operand(subjR, c), claim: b.claim } } };
  if (
    !optionsOf &&
    held === undefined &&
    (JSON.stringify(b.claim).includes('"modifier"') ||
      JSON.stringify(operand(subjR, c)).includes('"modifier"'))
  )
    return { ...base, lex: { text: '', check: { subject: operand(subjR, c), claim: b.claim } } };
  // A picture kept before: `the "Checkout" Clip is alike`, `… likeness is at least 80`.
  const pic = (x: Reading): 'clip' | 'frozen' | undefined =>
    typeOf(x) === 'Clip' ? 'clip' : typeOf(x) === 'Frozen Page' ? 'frozen' : undefined;
  if (pic(subjR) && b.claim.kind === 'state' && b.claim.state === 'alike')
    return { verb: pic(subjR)!, value: nameOf(subjR), ...(b.claim.not ? { not: true } : {}) };
  if (isNode(subjR) && idOf(subjR) === 'noun.part' && pic(subjR.of as Reading) && b.claim.kind === 'couple') {
    const n = Number(b.claim.object.kind === 'value' ? b.claim.object.text : Number.NaN);
    if (b.claim.word !== 'at least' || Number.isNaN(n))
      throw cannot(r, c.line, 'a likeness is checked with `is at least` and a percent');
    return { verb: pic(subjR.of as Reading)!, value: nameOf(subjR.of as Reading), closeness: n / 100 };
  }
  // The options a Dropdown offers: `… options equal "Red" and "Blue"` (all of them), `… options contain "Red"`.
  if (isNode(subjR) && idOf(subjR) === 'noun.part' && b.claim.kind === 'couple' && !b.claim.not) {
    const p = many(subjR.parts);
    const last = p[p.length - 1];
    if (
      p.length === 1 &&
      isNode(last) &&
      str(last.type) === 'option' &&
      (b.claim.word === 'equals' || b.claim.word === 'contains')
    ) {
      const o = b.claim.object;
      const items = o.kind === 'list' ? o.items : [o];
      const d = describeThing(operand(subjR.of as Reading, c));
      if (d && items.every((x) => x.kind === 'value'))
        return {
          ...base,
          expect: 'options',
          target: d,
          values: items.map((x) => valueText(x)),
          ...(b.claim.word === 'equals' ? { exactOptions: true } : {}),
          // `options loosely contain "red"`: the older `('red')`, any case.
          ...(items.some((x) => x.kind === 'value' && storedMode(x.modifier) === 'ignore-case')
            ? { compare: 'ignore-case' as const }
            : items.some((x) => x.kind === 'value' && x.modifier && storedMode(x.modifier) === 'exact')
              ? { compare: 'exact' as const }
              : items.some((x) => x.kind === 'value' && storedMode(x.modifier) === 'letters')
                ? { compare: 'letters' as const }
                : {}),
        };
    }
  }
  // The page's own values: `the url contains "/cart"`, `the title is "Shop"`.
  if (isNode(subjR) && idOf(subjR) === 'noun.value' && subjR.name === undefined) {
    const t = str(subjR.type);
    if ((t === 'url' || t === 'title') && b.claim.kind === 'couple') {
      return {
        ...base,
        expect: t,
        op: opOf(b.claim),
        value: valueText(b.claim.object),
        ...(b.claim.not ? { not: true } : {}),
      };
    }
  }
  // `the "Name" Textbox "value" attribute is "Ada"`: the runner reads the attribute itself.
  if (
    isNode(subjR) &&
    idOf(subjR) === 'noun.part' &&
    b.claim.kind === 'couple' &&
    b.margin === undefined &&
    !b.past
  ) {
    const p = many(subjR.parts);
    const last = p.at(-1);
    const owner = describeThing(operand(subjR.of as Reading, c));
    if (p.length === 1 && isNode(last) && last.type === 'attribute' && last.name !== undefined && owner)
      return {
        ...base,
        target: owner,
        expect: 'attribute',
        attr: textOf(last.name as string),
        op: opOf(b.claim),
        value: valueText(b.claim.object),
        ...(b.claim.not ? { not: true } : {}),
      };
  }
  let subject = operand(subjR, c);
  if (b.where?.length) {
    if (subject.kind !== 'thing') throw cannot(r, c.line, 'a place narrows a thing, not a value');
    subject = { ...subject, filters: [...subject.filters, ...b.where] };
  }
  if (b.special) {
    const d = runnerTarget(subject);
    if (!d) throw cannot(r, c.line, 'a marker or an attribute is checked on one described thing');
    return { ...base, target: d, ...b.special };
  }
  // A margin: two values compared, so far apart at most. An adverb on that comparison stays.
  if (b.margin !== undefined && b.claim.kind === 'couple') {
    const mode =
      subject.kind === 'value' && b.claim.object.kind === 'value'
        ? heldValueCompare(subject, b.claim)
        : ('plain' as const);
    if (mode !== undefined)
      return {
        ...base,
        expect: 'compare',
        subject: subject.kind === 'value' ? valueText(subject) : undefined,
        op: opOf(b.claim),
        value: valueText(b.claim.object),
        margin: b.margin,
        ...(mode !== 'plain' ? { compare: mode } : {}),
        ...(b.claim.not ? { not: true } : {}),
      };
  }
  // A written text with a state only an element has (`"Save" is enabled`): the thing called that
  // (`the "Save" Element`). The state table says what each state may be asked of.
  if (
    subject.kind === 'value' &&
    subject.quote === 'double' &&
    b.claim.kind === 'state' &&
    !stateAskedOf(b.claim.state).includes('value')
  )
    subject = { kind: 'thing', states: [], filters: [], article: 'the', name: subject, type: 'Element' };
  if (b.past) return pastOf2(base, subject, b, r, c);
  // A value compared with a list of values (`"b" is "a" or "b" or "c"`): the runner's own list
  // comparison, as the older reader planned it (each, or any, by the joining word).
  {
    const cl = b.claim;
    const obj = cl.kind === 'couple' || cl.kind === 'same' ? cl.object : undefined;
    const word = cl.kind === 'couple' ? cl.word : 'equals';
    if (
      subject.kind === 'value' &&
      !subject.modifier &&
      b.within === undefined &&
      obj?.kind === 'list' &&
      (obj.by === 'and' || obj.by === 'or') &&
      obj.items.every((x) => x.kind === 'value' && !x.modifier) &&
      OP_OF_WORD[word] !== undefined
    ) {
      const values = obj.items.map((x) => valueText(x));
      return {
        ...base,
        expect: 'compare',
        subject: valueText(subject),
        op: cl.kind === 'same' ? 'is' : opOf(cl as Extract<Claim, { kind: 'couple' }>),
        value: values[0],
        valueList: { by: obj.by, values },
        ...(cl.not ? { not: true } : {}),
      };
    }
  }
  // Two values compared (`{{r}} contains "Bo"`): the runner's own comparison.
  // `loosely` and `literally` are that comparison's mode, not a separate lexicon check.
  if (
    subject.kind === 'value' &&
    b.within === undefined &&
    b.claim.kind === 'couple' &&
    b.claim.object.kind === 'value' &&
    b.claim.object.quote !== 'kind' &&
    OP_OF_WORD[b.claim.word] !== undefined
  ) {
    const mode = heldValueCompare(subject, b.claim);
    if (mode !== undefined)
      return {
        ...base,
        expect: 'compare',
        subject: valueText(subject),
        op: opOf(b.claim),
        value: valueText(b.claim.object),
        ...(mode !== 'plain' ? { compare: mode } : {}),
        ...(b.claim.not ? { not: true } : {}),
      };
  }
  // `ensure "{{subject}}" is resolved`: the runner's own check (the writer's word is `resolved`).
  if (
    subject.kind === 'value' &&
    !subject.modifier &&
    b.within === undefined &&
    b.claim.kind === 'state' &&
    b.claim.state === 'resolved'
  )
    return {
      ...base,
      expect: 'resolved',
      subject: valueText(subject),
      ...(b.claim.not ? { not: true } : {}),
    };
  // `ensure the Dialog is "Saved!"`: the native dialog's message, not an element on the page.
  // A named Dialog (`the "Settings" Dialog is visible`) stays an element check.
  if (
    subject.kind === 'thing' &&
    subject.type === 'Dialog' &&
    !subject.name &&
    !subject.states.length &&
    !subject.filters.length &&
    !subject.quant &&
    !subject.count &&
    b.within === undefined &&
    b.claim.kind === 'couple' &&
    (b.claim.is || b.claim.word === 'contains') &&
    b.claim.object.kind === 'value' &&
    !b.claim.object.modifier &&
    b.claim.object.quote !== 'kind' &&
    b.claim.object.quote !== 'regex'
  )
    return {
      ...base,
      expect: 'dialog',
      op: b.claim.word === 'contains' ? 'contains' : 'is',
      value: valueText(b.claim.object),
      ...(b.claim.not ? { not: true } : {}),
    };
  // A list of described things (`A or B is visible`, `none of (A and B) are visible`): the runner's
  // own list, so the message stays "none of the N items passed" / "it holds for …".
  const listed = b.within === undefined ? descriptionList(subject) : undefined;
  if (listed) {
    const cl = b.claim;
    const no = cl.not ? { not: true } : {};
    if (cl.kind === 'state') return { ...base, target: listed, expect: cl.state, ...no };
    if (cl.kind === 'exists') return { ...base, target: listed, expect: 'exists', ...no };
    if (
      cl.kind === 'couple' &&
      cl.object.kind === 'value' &&
      !cl.object.modifier &&
      cl.object.quote !== 'kind' &&
      cl.object.quote !== 'regex'
    ) {
      if (cl.word === 'contains')
        return { ...base, target: listed, expect: 'contains', value: valueText(cl.object), ...no };
      if (cl.is) return { ...base, target: listed, expect: 'shows', value: valueText(cl.object), ...no };
    }
  }
  // A plain check on one described thing: the runner's own check, which every driver runs.
  const d = runnerTarget(subject);
  if (d && b.within === undefined) {
    const cl = b.claim;
    const no = cl.not ? { not: true } : {};
    if (cl.kind === 'state') return { ...base, target: d, expect: cl.state, ...no };
    if (cl.kind === 'exists') return { ...base, target: d, expect: 'exists', ...no };
    if (
      cl.kind === 'couple' &&
      cl.object.kind === 'value' &&
      !cl.object.modifier &&
      cl.object.quote !== 'kind' &&
      cl.object.quote !== 'regex'
    ) {
      if (cl.word === 'contains')
        return { ...base, target: d, expect: 'contains', value: valueText(cl.object), ...no };
      if (cl.is) return { ...base, target: d, expect: 'shows', value: valueText(cl.object), ...no };
    }
  }
  const out: StepAction = { ...base, lex: { text: '', check: { subject, claim: b.claim } as Check } };
  if (b.within !== undefined) out.within = b.within;
  return out;
}

function opOf(cl: Extract<Claim, { kind: 'couple' }>): StepAction['op'] {
  if (cl.is) return 'is';
  return OP_OF_WORD[cl.word] ?? 'equals';
}
function valueText(o: Operand): string {
  if (o.kind !== 'value') throw new PbError('E_INPUT', 'a value is compared with a value');
  if (o.quote === 'template') return `{{${o.text}}}`;
  if (o.quote === 'regex') return `/${o.text}/`;
  return o.text;
}

/** A claim in the past: the runner looks back over what the page did (two tenses). */
function pastOf2(base: StepAction, subject: Operand, b: Bound, at: N, c: BindCtx): StepAction {
  const d = runnerTarget(subject);
  if (!d) throw cannot(at, c.line, 'a past check looks back at one described thing');
  const cl = b.claim;
  const out: StepAction = {
    ...base,
    target: d,
    tense: 'past',
    ...(b.within !== undefined ? { within: b.within } : {}),
  };
  if (cl.not) out.not = true;
  if (cl.kind === 'state') return { ...out, expect: cl.state };
  if (cl.kind === 'exists') return { ...out, expect: 'exists' };
  if (cl.kind === 'couple' && cl.object.kind === 'value') {
    if (cl.is || cl.word === 'equals') return { ...out, expect: 'shows', value: valueText(cl.object) };
    if (cl.word === 'contains') return { ...out, expect: 'contains', value: valueText(cl.object) };
  }
  // Any other claim: the evaluator checks it, and the runner looks back as far as it can.
  void at;
  void c;
  const { target: _t, ...rest } = out;
  return { ...rest, lex: { text: '', check: { subject, claim: cl } as Check } };
}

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
}

type VerbBinder = (v: VerbInput) => StepAction;

const binders = new Map<string, VerbBinder>();

/** Give a verb its behaviour (a project may replace a shipped one: principle 22). */
export function defineBinder(word: string, b: VerbBinder): void {
  binders.set(word, b);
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

function simple(verb: StepAction['verb']): VerbBinder {
  return (v) => ({ verb, ...el(v.a, v.ctx) });
}

for (const [k, verb] of [
  ['click', 'click'],
  ['double-click', 'dblclick'],
  ['right-click', 'rightclick'],
  ['hover over', 'hover'],
  ['expand', 'expand'],
  ['collapse', 'collapse'],
  ['minimize', 'minimize'],
  ['maximize', 'maximize'],
] as const)
  defineBinder(k, simple(verb));
for (const [k, extra] of [
  ['middle-click', { button: 'middle' }],
  ['shift-click', { modifiers: ['Shift'] }],
  ['control-click', { modifiers: ['Control'] }],
  ['alt-click', { modifiers: ['Alt'] }],
  ['meta-click', { modifiers: ['Meta'] }],
] as const)
  defineBinder(k, (v) => ({ verb: 'click', ...el(v.a, v.ctx), ...(extra as Partial<StepAction>) }));

defineBinder('press the mouse on', (v) => ({ verb: 'mouse', mouse: 'down', ...el(v.a, v.ctx) }));
defineBinder('release the mouse', (v) => ({ verb: 'mouse', mouse: 'up', ...el(v.b, v.ctx) }));
defineBinder('move the mouse', (v) =>
  v.link === 'by'
    ? { verb: 'mouse', mouse: 'move', by: offset(v.b, v) }
    : { verb: 'mouse', mouse: 'move', ...el(v.b, v.ctx) },
);
defineBinder('drag', (v) => {
  const from = operand(need(v.a, v, 'what it drags'), v.ctx);
  if (v.link === 'by') return { verb: 'drag', ...element(from), by: offset(v.b, v) };
  const to = operand(need(v.b, v, 'where it drags to'), v.ctx);
  const df = describeThing(from);
  const dt = describeThing(to);
  if (df && dt) return { verb: 'drag', target: df, to: dt };
  return { verb: 'drag', lex: { text: '', query: from, to } };
});
defineBinder('enter', (v) =>
  v.b === undefined
    ? { verb: 'type', value: slotText(v.a) }
    : { verb: 'enter', value: slotText(v.a), ...el(v.b, v.ctx) },
);
defineBinder('paste', (v) => ({ verb: 'paste', value: slotText(v.a), ...el(v.b, v.ctx) }));
defineBinder('press', (v) => {
  const t = slotText(v.a) ?? '';
  const keys = keysBySystemOf(t);
  return { verb: 'press', ...(keys ? { keysBySystem: keys } : { value: t }), ...el(v.b, v.ctx) };
});
defineBinder('scroll', (v) =>
  v.b === undefined ? { verb: 'scroll', direction: 'down' } : { verb: 'scroll', ...el(v.b, v.ctx) },
);
for (const d of ['up', 'down', 'left', 'right'] as const)
  defineBinder(`scroll ${d}`, (v) => ({
    verb: 'scroll',
    direction: d as never,
    ...(v.b !== undefined ? { amount: Number(slotText(v.b)) } : {}),
  }));
defineBinder('navigate to', (v) => {
  const t = typeOf(v.a);
  if (t === 'App' || t === 'Page')
    return { verb: 'navigate', value: nameOf(v.a), place: t === 'App' ? 'app' : 'page' };
  return { verb: 'navigate', value: slotText(v.a) };
});
defineBinder('go back', () => ({ verb: 'back' }));
defineBinder('go forward', () => ({ verb: 'forward' }));
defineBinder('reload the page', () => ({ verb: 'reload' }));

/** Things that are not on the page: the browser, its tabs, the desktop, apps. */
function place(r: Reading | undefined, verb: StepAction['verb'], v: VerbInput): StepAction | undefined {
  const t = typeOf(r);
  const name = nameOf(r);
  const pos = positionWord(r);
  switch (t) {
    case 'Tab':
    case 'Window':
    case 'Browser':
      return {
        verb,
        kind: t === 'Tab' ? 'tab' : t === 'Window' ? 'window' : 'browser',
        // `the new Tab` is the one just opened; `next` and `previous` are positions from the current
        // one: the tab to its right, the tab to its left.
        ...(pos === 'new'
          ? { tab: 'new' as const }
          : pos === 'next' || pos === 'previous'
            ? { tab: pos }
            : {}),
        ...(name !== undefined ? { value: name } : {}),
        ...(isNode(r) && isNode(r.position) && idOf(r.position) === 'position.nth'
          ? { index: ORDINAL(str(r.position.nth) ?? '') }
          : {}),
      };
    case 'App':
      return { verb, kind: 'app', ...(name !== undefined ? { value: name } : {}) };
    case 'Root Context':
      return { verb, kind: 'app', app: { desktop: true } };
    default:
      void v;
      return undefined;
  }
}
for (const k of ['switch to', 'close'] as const) {
  const verb = k === 'switch to' ? 'switch' : k;
  defineBinder(k, (v) => place(v.a, verb, v) ?? { verb, kind: 'element', ...el(v.a, v.ctx) });
}
defineBinder('open', (v) => {
  const p = place(v.a, 'open', v);
  if (p?.kind === 'browser') {
    // Opening a Browser always opens a new one; `new` says so and is not a tab.
    delete p.tab;
    const set = v.node.options;
    const items =
      isNode(set) && Array.isArray(set.items) ? (set.items as Reading[]) : set === undefined ? [] : [set];
    const props: [string, string][] = items.flatMap((x) =>
      isNode(x) ? [[textOf(x.name as string), slotText(x.value as Reading) ?? ''] as [string, string]] : [],
    );
    if (props.length) p.props = props;
    return p;
  }
  if (v.node.options !== undefined)
    throw cannot(v.node, v.ctx.line, 'only a Browser is opened with settings');
  return p ?? { verb: 'open', kind: 'element', ...el(v.a, v.ctx) };
});
for (const k of ['accept', 'dismiss'] as const)
  defineBinder(k, (v) => {
    if (typeOf(v.a) === 'Dialog') {
      if (positionWord(v.a) === 'next' || positionWord(v.a) === 'previous')
        throw dialogPosition(v.node, v.ctx.line, k);
      // An answer to a prompt is its own step: `with "Ava"` here would only describe the Dialog.
      if (isNode(v.a) && many((v.a as N).filters).length)
        throw cannot(v.node, v.ctx.line, 'a Dialog is answered with `answer "Ava" to the Dialog`');
      return { verb: 'dialog', dialog: k, now: true };
    }
    // On any other thing, accepting is a click and dismissing closes that thing (never the tab).
    return k === 'accept'
      ? { verb: 'click', ...el(v.a, v.ctx) }
      : { verb: 'close', kind: 'element', ...el(v.a, v.ctx) };
  });

/** A part of the Browser: a setting, a cookie, a stored value (`the Browser "token" cookie`). */
function browserPart(
  r: Reading | undefined,
): { prop?: string; store?: StepAction['store']; setting?: boolean } | undefined {
  if (!isNode(r) || idOf(r) !== 'noun.part' || typeOf(r.of as Reading) !== 'Browser') return undefined;
  const p = many(r.parts).at(-1);
  if (!isNode(p)) return undefined;
  const prop = p.name !== undefined ? textOf(p.name as string) : undefined;
  const t = str(p.type);
  if (t === 'setting') return { prop, setting: true };
  const store =
    t === 'cookie'
      ? 'cookie'
      : t === 'local-storage'
        ? 'local'
        : t === 'session-storage'
          ? 'session'
          : undefined;
  return store ? { ...(prop !== undefined ? { prop } : {}), store } : undefined;
}

defineBinder('clear', (v) => {
  const bp = browserPart(v.a);
  if (bp?.store)
    return {
      verb: 'browser',
      browserOp: 'clear',
      store: bp.store,
      ...(bp.prop !== undefined ? { prop: bp.prop } : {}),
    };
  return { verb: 'clear', ...el(v.a, v.ctx) };
});

defineBinder('set', (v) => {
  const bp = browserPart(v.a);
  if (bp)
    return {
      verb: 'browser',
      browserOp: 'set',
      prop: bp.prop,
      ...(bp.store ? { store: bp.store } : {}),
      value: slotText(v.b),
    };
  const t = typeOf(v.a);
  if (t === 'Clock') return { verb: 'clock', clock: 'set', value: slotText(v.b) };
  if (typeof v.a === 'string' && !isNode(v.a))
    // A saved name, written clean: its history goes. A query into stored
    // data (`set "users[role='admin'].status" to "active"`) sets every match, as the older reader did.
    return {
      verb: 'save',
      value: slotText(v.b),
      saveAs: textOf(v.a),
      saveHow: { mode: /[[\]*.]/.test(textOf(v.a)) ? 'set' : 'overwrite' },
    };
  return { verb: 'overwrite', value: slotText(v.b), ...el(v.a, v.ctx) };
});
defineBinder('select', (v) => {
  const a = need(v.a, v, 'what it selects');
  const values =
    isNode(a) && Array.isArray(a.items) ? (a.items as Reading[]).map((x) => slotText(x) ?? '') : undefined;
  return { verb: 'select', ...(values ? { values } : { value: slotText(a) }), ...el(v.b, v.ctx) };
});
defineBinder('attach', (v) => {
  const a = need(v.a, v, 'what it attaches');
  if (typeOf(a) === 'File') {
    // `attach a new "notes.txt" File containing "…" to …`: the file is made first.
    const n = a as N;
    const content = many(n.filters).find((f) => isNode(f) && f.word === 'contains') as N | undefined;
    return {
      verb: 'attach',
      ...(positionWord(a) === 'new' ? { newFile: true } : {}),
      value: nameOf(a),
      ...(content ? { input: slotText(content.obj as Reading) } : {}),
      ...el(v.b, v.ctx),
    };
  }
  return { verb: 'attach', value: slotText(a), ...el(v.b, v.ctx) };
});
defineBinder('wait for', (v) => {
  const a = need(v.a, v, 'what it waits for');
  if (isNode(a) && idOf(a) === 'lit.amount') return { verb: 'wait', ms: msOf(a) };
  const t = typeOf(a);
  if (t === 'Loading') return { verb: 'wait', loading: true };
  if (t === 'Download') return { verb: 'download' };
  if (t === 'Request') return { verb: 'network', net: 'await', value: nameOf(a) };
  if (t === 'Step') {
    const n = a as N;
    const st = [
      ...many(n.states),
      ...many(n.filters).flatMap((f) => (isNode(f) && isNode(f.claim) ? many(f.claim.states) : [])),
    ]
      .map((x) => str(x))
      .find((x) => !!x && stateAskedOf(x).includes('step'));
    return { verb: 'wait', value: nameOf(a), stepState: (st ?? 'finished') as StepAction['stepState'] };
  }
  // `wait for the "Done" Text or 20 seconds`: a thing, waited for at most that long, quietly.
  if (isNode(a) && idOf(a) === 'anys' && a.join === 'or') {
    const items = a.items as Reading[];
    const last = items[items.length - 1];
    if (items.length === 2 && isNode(last) && idOf(last) === 'lit.amount') {
      const o = operand(items[0], v.ctx);
      return { verb: 'wait', ...element(o), gone: false, timeout: msOf(last), orTime: true };
    }
  }
  const o = operand(a, v.ctx);
  const target = element(o);
  // Each type says what waiting for it means: the Loading is gone.
  const own = t ? categoryWord(t)?.own : undefined;
  const gone = !!(own && getCategory(own)?.waitFor === 'gone');
  return { verb: 'wait', ...target, gone };
});

/** What a save, a get or a log reads: a thing, a part, a value, `it`. */
function readSlot(r: Reading, v: VerbInput): Partial<StepAction> {
  if (isNode(r) && idOf(r) === 'noun.ref' && (r.word === 'it' || r.word === 'them')) return { fromIt: true };
  if (typeof r === 'string') return { value: textOf(r) };
  if (isNode(r) && idOf(r) === 'lit.typed') {
    const last = many(r.parts).at(-1);
    const type = isNode(last) ? str(last.type) : undefined;
    // A value converted to a value type with a plain form (`"{{c}}" hex`, `"{{x}}" date text`): the
    // evaluator converts it.
    if (many(r.parts).some((p) => isNode(p) && hasReading(str(p.type) ?? '')))
      return { lex: { text: '', query: operand(r, v.ctx) } };
    return {
      value: textOf(r.of as string),
      ...(type === 'mask' || type === 'raw' || type === 'key' ? { saveType: type } : {}),
    };
  }
  const o = operand(r, v.ctx);
  const d = describeThing(o);
  if (d) return { target: d };
  return { lex: { text: '', query: o } };
}

defineBinder('save', (v) => {
  const a = need(v.a, v, 'what it saves');
  if (typeOf(a) === 'Passkey') return { verb: 'passkey', passkey: 'save' };
  const bp = browserPart(a);
  if (bp?.store)
    return {
      verb: 'browser',
      browserOp: 'save',
      store: bp.store,
      ...(bp.prop !== undefined ? { prop: bp.prop } : {}),
    };
  const out: StepAction = { verb: 'save', ...readSlot(a, v) };
  for (const o of many(v.node.options)) applySaveOption(out, o, v);
  return out;
});
function applySaveOption(out: StepAction, o: Reading, v: VerbInput): void {
  const how = (out.saveHow ??= {});
  if (isNode(o) && idOf(o) === 'saveopt.keep') {
    how.keep = Number(o.count);
    how.whenFull = tagOf(o) === 'last' ? 'roll' : tagOf(o) === 'first' ? 'ignore' : 'error';
    return;
  }
  const w = str(o) ?? '';
  const to = /^to the (step|parent|test|run)$/.exec(w);
  if (to) out.saveTo = to[1] as StepAction['saveTo'];
  else if (w === 'kept whole') how.oneEntry = true;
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

defineBinder('get', (v) => {
  const a = need(v.a, v, 'what it gets');
  const o = operand(a, v.ctx);
  if (o.kind === 'of' && o.vtype === 'matches' && o.extra) {
    const from =
      o.inside.kind === 'value'
        ? { value: valueText(o.inside) }
        : { target: describeThing(o.inside) ?? undefined };
    // A pattern written in place is that pattern; a value type's name is looked up in the pattern
    // library (data/patterns), as the runner does for a name with no pattern.
    if (o.extra.quote === 'regex')
      return { verb: 'get', get: { items: [{ match: o.extra.text, pattern: o.extra.text }], from } };
    return { verb: 'get', get: { items: [{ match: o.extra.text }], from } };
  }
  if (readsDataValues(o)) return dataGet(o, undefined);
  const d = describeThing(o);
  if (d) return { verb: 'get', get: { items: [], from: { target: d } } };
  return { verb: 'get', lex: { text: '', query: o } };
});
defineBinder('insert', (v) => ({
  verb: 'save',
  value: slotText(v.a),
  saveAs: slotText(v.b),
  saveHow: { mode: 'insert' },
}));
for (const level of ['trace', 'debug', 'warn'] as const)
  defineBinder(level, (v) => ({ verb: 'log', level, ...readSlot(need(v.a, v, 'what it logs'), v) }));
defineBinder('fail the step', (v) => ({
  verb: 'log',
  level: 'error',
  ...readSlot(need(v.b, v, 'what it logs'), v),
}));
defineBinder('log', (v) => ({ verb: 'log', level: 'info', ...readSlot(need(v.a, v, 'what it logs'), v) }));
defineBinder('log in', (v) =>
  v.b === undefined
    ? { verb: 'login' }
    : {
        verb: 'login',
        value: nameOf(v.b) ?? slotText(v.b),
        ...(typeOf(v.b) === 'App' ? { place: 'app' } : typeOf(v.b) === 'Page' ? { place: 'page' } : {}),
      },
);
for (const k of ['run', 'run test', 'run flow'] as const)
  defineBinder(k, (v) => {
    const out: StepAction = {
      verb: 'run',
      value: slotText(v.a),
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
      if (isNode(o) && idOf(o) === 'runopt.input') {
        out.input = slotText(o.input as Reading);
        continue;
      }
      const w = str(o);
      if (w === 'passing the current context')
        Object.assign(out, { callSettings: 'nested', passParent: true });
      else if (w === 'in the background') out.background = true;
      else if (w === 'with its own settings') out.callSettings = 'without';
      else if (w === 'when the test ends') out.atEnd = true;
    }
    return out;
  });
defineBinder('go offline', () => ({ verb: 'network', net: 'offline' }));
defineBinder('go online', () => ({ verb: 'network', net: 'online' }));
defineBinder('block requests to', (v) => ({ verb: 'network', net: 'block', value: slotText(v.a) }));
defineBinder('stop answering', (v) => ({ verb: 'network', net: 'stop', value: slotText(v.a) }));
defineBinder('answer', (v) => {
  const b = need(v.b, v, 'the answer');
  // `answer "Ava" to the Dialog`: the answer a prompt gets.
  if (v.link === 'to') {
    if (positionWord(b) === 'next' || positionWord(b) === 'previous')
      throw dialogPosition(v.node, v.ctx.line, 'answer');
    return { verb: 'dialog', dialog: 'accept', value: slotText(v.a), now: true };
  }
  if (isNode(b) && idOf(b) === 'noun.value' && b.type === 'status')
    return { verb: 'network', net: 'answer', value: slotText(v.a), status: Number(nameOf(b)) };
  return { verb: 'network', net: 'answer', value: slotText(v.a), input: slotText(b) };
});
defineBinder('forget', (v) => {
  const a = need(v.a, v, 'what it forgets');
  const values =
    isNode(a) && Array.isArray(a.items)
      ? (a.items as Reading[]).map((x) => slotText(x) ?? '')
      : [slotText(a) ?? ''];
  return { verb: 'forget', values };
});
defineBinder('pause', (v) => ({
  verb: 'clock',
  clock: 'pause',
  ...(v.b !== undefined ? { value: slotText(v.b) } : {}),
}));
defineBinder('resume', () => ({ verb: 'clock', clock: 'resume' }));
defineBinder('advance', (v) => {
  const b = need(v.b, v, 'how far');
  return { verb: 'clock', clock: 'forward', ms: isNode(b) ? msOf(b) : Number(slotText(b)) };
});
defineBinder('add', () => ({ verb: 'passkey', passkey: 'add' }));
defineBinder('use', (v) => ({ verb: 'passkey', passkey: 'use', value: nameOf(v.a) }));
/** The end step: what ends, how, a reason, what it gives back. */
function endStep(v: VerbInput, outcome: 'pass' | 'fail' | 'soft', target?: string): StepAction {
  const out: StepAction = { verb: 'end', outcome, ...(target ? { endTarget: target } : {}) };
  if (v.b !== undefined) out.value = slotText(v.b);
  const o = v.node.options;
  const items =
    o === undefined ? [] : isNode(o) && Array.isArray(o.items) ? (o.items as Reading[]) : [o as Reading];
  for (const x of items) {
    if (isNode(x) && idOf(x) === 'endopt.returning') out.returns = slotText(x.returns as Reading);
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
  const out: StepAction =
    typeOf(a) === 'Service'
      ? { verb: 'call', value: nameOf(a), place: 'app' }
      : { verb: 'call', value: slotText(a) };
  // What it is given: an input, the current context.
  const opts = v.node.options;
  const items =
    opts === undefined
      ? []
      : isNode(opts) && idOf(opts) === 'callopts'
        ? (opts.items as Reading[])
        : [opts as Reading];
  for (const o of items) {
    if (isNode(o) && tagOf(o) === 'input') out.input = slotText(o.input as Reading);
    else if (isNode(o) && tagOf(o) === 'context') out.passParent = true;
  }
  return out;
});
defineBinder('return', (v) => {
  const a = need(v.a, v, 'what it returns');
  const s = slotText(a);
  if (s !== undefined) return { verb: 'return', value: s };
  return { verb: 'return', lex: { text: '', query: operand(a, v.ctx) } };
});
defineBinder('take a screenshot', (v) => ({
  verb: 'screenshot',
  ...el(v.b, v.ctx),
  ...(isNode(v.node.options) && v.node.options.around !== undefined
    ? { around: Number(v.node.options.around) }
    : {}),
}));
defineBinder('track', (v) => {
  const a = need(v.a, v, 'what it tracks');
  const out: StepAction = {
    verb: 'track',
    ...(isNode(a) && idOf(a) === 'noun.ref' ? { fromIt: true } : { value: slotText(a) }),
    trackKind: slotText(v.b),
  };
  const what = str(v.node.options);
  if (what) out.trackRole = what.replace(/^that was /, '') as StepAction['trackRole'];
  return out;
});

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

/** One action of a step, from its verb's binder. */
function bindAction(n: N, c: BindCtx): StepAction[] {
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
    // A verb the grammar reads and nothing gives a meaning: the line is refused, as a reserved
    // word with no meaning is.
    if (!b)
      throw new PbError('E_INPUT', `cannot read "${c.line}": \`${w}\` has no meaning in this profile`, {
        possibleCause: `this may be because the grammar in force adds the verb \`${w}\` and nothing says what it does; a project's own code is a code line in its test`,
      });
    const s = b(input);
    // The plan keeps the word the grammar read: what the word needs is asked of it.
    s.word = w;
    // A path adverb is the mouse path, kept as the word read.
    const adv = str(n.adverb);
    if (adv && wordsTagged(c.engine.defs, 'path').includes(adv)) s.path = adv;
    out.push(s);
  }
  // `click or hover over the Button`: the first that works.
  if (join === 'or' && out.length > 1) return [orElse(out)];
  return out;
}

/** Actions joined by `or`: the first that works; the rest run only when it fails. */
function orElse(xs: StepAction[]): StepAction {
  return xs.reduceRight((rest, x) => ({ ...x, orElse: rest }));
}

/** `as "name"`: a save key for get, save and a stored browser value; a found thing's name otherwise. */
function keepName(s: StepAction, name: string, whole?: boolean): void {
  if (s.verb === 'save' || s.verb === 'passkey' || s.verb === 'get') s.saveAs = name;
  else if (s.verb === 'browser' && s.browserOp === 'save') s.saveAs = name;
  // A Browser opened `as "Tokyo"` is known by that name (the older reader's reading).
  else if (s.verb === 'open' && s.kind === 'browser') s.value = name;
  // A screenshot `as "Total"` is kept under that name (the older reader's reading).
  else if (s.verb === 'screenshot') s.value = name;
  else s.nameAs = { name, ...(whole ? { whole: true } : {}) };
}

/** `save every '**.email' Data in "{{inbox}}" as "mails"`: the runner's get, the same as `get`. */
function dataGet(q: Thing, saveAs: string | undefined): StepAction {
  const root = q.filters.find((f) => f.kind === 'couple' && f.word === 'in');
  const query = q.name?.kind === 'value' ? q.name.text : '$';
  const from =
    root && root.kind === 'couple' && root.object.kind === 'value'
      ? { value: valueText(root.object) }
      : undefined;
  return {
    verb: 'get',
    ...(saveAs !== undefined ? { saveAs } : {}),
    get: { items: [{ query }], ...(from ? { from } : {}) },
  };
}

function bindStep(n: N, c: BindCtx): Built {
  const id = idOf(n);
  if (id === 'step.act') {
    const acts = bindAction(n.action as N, c);
    const actor = actorOf(n.actor as Reading);
    for (const s of acts) {
      if (actor) s.actor = actor;
      const name = isNode(n.naming) ? textOf(n.naming.name as string) : undefined;
      // A name after parentheses names the whole thing in them.
      const act = n.action as N;
      const obj = isNode(act) ? ((act.obj ?? act.a) as Reading) : undefined;
      const whole = isNode(obj) && idOf(obj) === 'noun.group';
      if (name) keepName(s, name, whole);
      if (isNode(n.repeat)) s.repeatTimes = String(n.repeat.count);
    }
    // `save every /R-(\d+)/ Match in "{{email}}" as "ref"`: the runner's own get, which keeps a
    // pattern's group and saves the list under the name (the older `get "ref" matching …`).
    for (const [k, s] of acts.entries()) {
      const q = s.verb === 'save' && s.saveAs !== undefined && !s.saveHow ? s.lex?.query : undefined;
      if (q?.kind === 'thing' && q.type === 'Data') {
        const got = dataGet(q, s.saveAs);
        if (got) acts[k] = got;
        continue;
      }
      if (q?.kind !== 'of' || q.vtype !== 'matches' || !q.extra || q.first) continue;
      const from =
        q.inside.kind === 'value'
          ? { value: valueText(q.inside) }
          : { target: describeThing(q.inside) ?? undefined };
      if (from.target === undefined && !('value' in from)) continue;
      if (q.extra.quote === 'regex')
        acts[k] = {
          verb: 'get',
          get: { items: [{ match: s.saveAs as string, pattern: q.extra.text }], from },
        };
      else if (q.extra.quote === 'kind' && q.extra.text === s.saveAs)
        acts[k] = { verb: 'get', get: { items: [{ match: q.extra.text }], from } };
    }
    const mode = str(n.mode);
    return {
      actions: acts,
      ...(mode === 'verify' ? { ifItFails: 'soft' } : mode === 'try' ? { ifItFails: 'ignore' } : {}),
    };
  }
  if (id === 'step.check') {
    const mode = str(n.mode);
    const actor = actorOf(n.actor as Reading);
    const checks = n.checks as N;
    const list = idOf(checks) === 'checks' ? (checks.items as Reading[]) : [checks];
    const asserts = list.map((x) => {
      const s = assertOf(x, mode, c);
      if (actor) s.actor = actor;
      return s;
    });
    const out = idOf(checks) === 'checks' && checks.join === 'or' ? [orElse(asserts)] : asserts;
    // `ensure the "Save" Button is visible as "seen"`: what the check found is named.
    if (isNode(n.naming)) out[out.length - 1].nameAs = { name: textOf(n.naming.name as string) };
    return { actions: out, ...(mode === 'try' ? { ifItFails: 'ignore' } : {}) };
  }
  if (id === 'step.define') {
    // A given line (`given "x" is <thing>`): it runs nothing and belongs to the step after it; a
    // value is kept as written (a template resolves when used), a thing is found when a step uses its name.
    const o = operand(n.value as Reading, c);
    const name = textOf(n.name as string);
    // The thing as written, from where the reading puts it in the line (a template or quote reads as itself).
    const v = n.value as Reading;
    const text = isNode(v) ? c.line.slice(v.at, readingEnd(v) ?? c.line.length).trim() : String(v);
    if (o.kind === 'value' && !o.vtype && o.quote !== 'regex' && o.quote !== 'kind')
      return {
        actions: [
          {
            verb: 'get',
            define: { name, text, value: o.quote === 'template' ? `{{${o.text}}}` : o.text },
          },
        ],
      };
    return { actions: [{ verb: 'get', ...element(o), define: { name, text } }] };
  }
  if (id === 'step.whenever') return { actions: [{ verb: 'whenever', whenever: wheneverRow(n, c) }] };
  throw cannot(n, c.line, 'this step cannot be read');
}

/** A span of time in a whenever line (`5 seconds`), in ms. */
const spanMs = (r: unknown): number | undefined =>
  isNode(r as Reading) ? Number((r as N).count) * (UNIT_MS[str((r as N).unit) ?? ''] ?? 1) : undefined;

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

/** Where a reading ends in its line: the furthest end of the node and every node inside it. */
function readingEnd(r: unknown): number | undefined {
  if (Array.isArray(r)) {
    const ends = r.map(readingEnd).filter((e): e is number => e !== undefined);
    return ends.length ? Math.max(...ends) : undefined;
  }
  if (!isNode(r as Reading)) return undefined;
  const n = r as N;
  let end = endAt(n);
  for (const [k, v] of Object.entries(n)) {
    if (k === 'is' || k === 'at') continue;
    const e = readingEnd(v);
    if (e !== undefined && (end === undefined || e > end)) end = e;
  }
  return end;
}

function condAction(n: N, c: BindCtx): StepAction {
  const mode = str(n.mode);
  if (n.checks !== undefined) {
    const checks = n.checks as N;
    const list = idOf(checks) === 'checks' ? (checks.items as Reading[]) : [checks];
    const asserts = list.map((x) => assertOf(x, undefined, c));
    // A value judged by its truth: the runner's own condition (`if {{trial}}`, `if {{x}} is false`).
    const truth = asserts.length === 1 ? truthOf(asserts[0]) : undefined;
    if (truth)
      return {
        verb: 'if',
        ...truth,
        ...(mode === 'verified' || mode === 'verify' ? { verified: true } : {}),
      };
    const cond =
      asserts.length === 1
        ? asserts[0]
        : {
            verb: 'assert' as const,
            chain: {
              by: (checks.join === 'or' ? 'or' : 'and') as 'and' | 'or',
              items: asserts.map(chainItem),
            },
          };
    return { verb: 'if', cond, ...(mode === 'verified' || mode === 'verify' ? { verified: true } : {}) };
  }
  const acts = bindAction(n.action as N, c);
  const actor = actorOf(n.actor as Reading);
  if (actor) acts[0].actor = actor;
  if (isNode(n.naming)) keepName(acts[0], textOf(n.naming.name as string));
  return { verb: 'if', works: acts[0], ...(mode === 'able to' || mode === 'try' ? { able: true } : {}) };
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
  if (!ch || ch.subject.kind !== 'value') return undefined;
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
const group = (actions: StepAction[]): StepAction => ({ verb: 'group', group: actions });

interface ChainOut {
  actions: StepAction[];
  colon?: boolean;
  ifItFails?: 'soft' | 'ignore';
  /** A colon opener's group: the sentences after a period on the same line still go in it. */
  tail?: StepAction[];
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
        if (mark === 'arrow') b.actions[0].gesture = true;
        if (mark === 'or') {
          // `click A or click B`: the first that works.
          const prev = out.pop() as StepAction;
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
      const steps = bindChain(n.steps as Reading, c, marks);
      const els = bindChain(n.else as Reading, c, marks);
      return { actions: [...steps.actions, ...els.actions], ...(els.colon ? { colon: true } : {}) };
    }
    case 'else': {
      if (tagOf(n) === 'block') return { actions: [{ verb: 'else', endsColon: true }], colon: true };
      const then = n.then as N;
      // `else if …`: one else that is an if; what it covers stays in the same if, flat.
      if (
        isNode(then) &&
        idOf(then) === 'chain.cond' &&
        idOf(then.cond as N) === 'cond.branch' &&
        tagOf(then) !== 'block'
      ) {
        const head = { ...condAction(then.cond as N, c), verb: 'elseif' as const };
        const inner = bindChain(then.then as Reading, c, marks);
        return { ...inner, actions: [head, ...inner.actions] };
      }
      if (isNode(then) && idOf(then) === 'chain.cond' && idOf(then.cond as N) === 'cond.branch')
        return {
          actions: [{ ...condAction(then.cond as N, c), verb: 'elseif', endsColon: true }],
          colon: true,
        };
      const rest = bindChain(then, c, marks);
      return { ...rest, actions: [{ verb: 'else' }, ...rest.actions] };
    }
    case 'chain.after': {
      const steps = bindChain(n.steps as Reading, c, marks);
      const then = bindChain(n.then as Reading, c, marks);
      return {
        actions: [...steps.actions, ...then.actions],
        ...(then.colon ? { colon: true } : {}),
        ...(then.tail ? { tail: then.tail } : {}),
      };
    }
    case 'chain.opener': {
      const head = openerAction(n.opener as N, n, c);
      if (tagOf(n) === 'block') {
        head.endsColon = true;
        if (head.verb === 'repeat' && head.each) head.each.colon = true;
        return { actions: [head], colon: true };
      }
      const colon = isNode(n.mark) && tagOf(n.mark as N) === 'colon';
      if (colon && head.verb === 'repeat' && head.each) head.each.colon = true;
      const then = bindChain(n.then as Reading, c, marks);
      // The opener covers the rest of its sentence: the runner's context and loop run to the end of
      // the actions they head, so they go in a group of their own. After a colon it covers the rest
      // of the line too.
      if (head.verb === 'group' && head.window !== undefined) {
        const within = head.window;
        const mark = (xs: StepAction[]) => {
          for (const x of xs) {
            if (x.verb === 'assert' && x.within === undefined) x.within = within;
            if (x.group) mark(x.group);
          }
        };
        mark(then.actions);
      }
      const g = group([head, ...then.actions]);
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
        const then = bindChain(n.then as Reading, c, marks);
        return { actions: [group([head, ...then.actions])], ...(then.colon ? { colon: true } : {}) };
      }
      const head = condAction(cond, c);
      if (tagOf(n) === 'block') return { actions: [{ ...head, endsColon: true }], colon: true };
      const then = n.then as N;
      const inner = bindChain(then, c, marks);
      // A condition inside a condition: the inner one and its else stay together.
      const nested = isNode(then) && idOf(then) === 'chain.cond';
      return {
        actions: [group([head, ...(nested ? [group(inner.actions)] : inner.actions)])],
        ...(inner.colon ? { colon: true } : {}),
      };
    }
    case 'chain.mode': {
      const mode = str(n.mode);
      const name = isNode(n.naming) ? textOf(n.naming.name as string) : undefined;
      const how = mode === 'verify' ? 'soft' : mode === 'try' ? 'ignore' : undefined;
      const head: StepAction = {
        verb: 'group',
        group: [],
        wrap: { ...(how ? { ifItFails: how } : {}), ...(name ? { as: name } : {}) },
      };
      if (tagOf(n) === 'block') return { actions: [{ ...head, endsColon: true }], colon: true };
      const then = bindChain(n.then as Reading, c, marks);
      const g = { ...head, group: then.actions };
      return { actions: [g], ...(then.colon ? { colon: true } : {}), tail: then.tail ?? g.group };
    }
    default:
      throw cannot(n, c.line, 'this line cannot be read');
  }
}

/** An opener: a context (`in the Table`), a loop over things (`for every Row`), or a count (`3 times`). */
function openerAction(o: N, chain: N, c: BindCtx): StepAction {
  if (idOf(o) === 'opener.times') return { verb: 'repeat', loop: { kind: 'times', times: String(o.count) } };
  if (idOf(o) === 'opener.hood') return { verb: 'context', hood: true };
  const head = o.head as N;
  const f0 = many(head.filters)[0];
  if (isNode(f0) && f0.word === 'in' && isNode(f0.obj) && idOf(f0.obj as N) === 'noun.window') {
    // `in the last 5 seconds, …`: the window the checks after it look back over.
    const win = f0.obj as N;
    const k = isNode(win.position) && win.position.count !== undefined ? Number(win.position.count) : 1;
    return { verb: 'group', group: [], window: k * (UNIT_MS[str(win.unit) ?? ''] ?? 1000) };
  }
  const filters = many(head.filters);
  const name = isNode(o.naming) ? textOf(o.naming.name as string) : undefined;
  const colon = isNode(chain.mark) ? tagOf(chain.mark as N) === 'colon' : tagOf(chain) === 'block';
  // `for every Row`: once for each one, which is `it` there.
  if (filters.length === 1 && isNode(filters[0]) && filters[0].word === 'for') {
    const obj = filters[0].obj as N;
    // `for all of {{orders}}`: once for each item of a stored list, saved as {{$current}} (the
    // older `for every {{orders}}`).
    if (idOf(obj) === 'noun.of' && typeof obj.of === 'string' && isReference(obj.of) && isNode(obj.det)) {
      const w = str((obj.det as N).word);
      const need = w === 'any' ? 'any' : w === 'none' || w === 'no' ? 'no' : 'every';
      return {
        verb: 'repeat',
        each: {
          need,
          what: obj.of,
          context: true,
          ...(name ? { as: name } : {}),
          ...(colon ? { colon: true } : {}),
        },
      };
    }
    const what = operand(obj, c);
    const det = obj.det;
    const need: 'every' | 'any' | 'no' | 'count' =
      det === 'every' || det === 'any' || det === 'no'
        ? (det as 'every' | 'any' | 'no')
        : isNode(det)
          ? 'count'
          : 'every';
    return {
      verb: 'repeat',
      each: {
        need,
        // The members as the runner finds them: the noun with its how-many word, which `need` carries.
        what: c.line.slice(obj.at, fullEnd(obj)).replace(/^(every|any|no)\s+/, ''),
        context: true,
        ...(name ? { as: name } : {}),
        ...(colon ? { colon: true } : {}),
      },
      // Values read out of data are the runner's get (as `get` binds them), not a set of elements.
      ...(readsDataValues(what) ? {} : { lex: { text: '', query: what } }),
    };
  }
  // A context: what follows is looked for in what it names.
  const items = filters.map((f) => contextAction(f as N, c));
  const joined = head.join === 'or' ? 'or' : 'and';
  const out: StepAction =
    items.length === 1 ? items[0] : { verb: 'context', contexts: { by: joined, items } };
  if (name) out.nameAs = { name };
  if (colon) out.endsColon = false;
  return out;
}

function contextAction(f: N, c: BindCtx): StepAction {
  const fs = filterOf(f, c);
  if (fs.length !== 1 || fs[0].kind !== 'couple') throw cannot(f, c.line, 'this opener cannot be read');
  const word = fs[0].word;
  const obj = fs[0].object;
  if (isNode(f.obj) && typeOf(f.obj as Reading) === 'Root Context')
    return { verb: 'context', app: { desktop: true } };
  if (isNode(f.obj) && typeOf(f.obj as Reading) === 'App')
    return { verb: 'context', app: { name: nameOf(f.obj as Reading) } };
  const d = describeThing(obj);
  const listed = descriptionList(obj);
  const rel = word === 'below' ? 'under' : word === 'above' || word === 'near' ? word : undefined;
  if (word === 'in' || rel) {
    const target = listed ?? d;
    if (target)
      return {
        verb: 'context',
        target,
        ...(rel ? { relation: rel } : {}),
        ...(f.not ? { not: true } : {}),
      };
    return { verb: 'context', lex: { text: '', query: obj }, ...(rel ? { relation: rel } : {}) };
  }
  // Any other filter in front: what follows is looked for in anything it describes.
  return { verb: 'context', lex: { text: '', query: { kind: 'thing', states: [], filters: fs } } };
}

/** `until <claim> then …`: a loop that checks before each pass; `or the Step duration …` is a limit. */
function loopAction(cond: N, c: BindCtx): StepAction {
  const checks = cond.checks as N;
  if (checks === undefined) {
    const acts = bindAction(cond.action as N, c);
    return {
      verb: 'repeat',
      loop: { kind: 'until', claim: '' },
      untilAction: { verb: 'if', works: acts[0], able: true },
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
      if (part.type === 'duration' && isNode(objR)) limits.ms = msOf(objR as N);
      else if (part.type === 'round' && cl.kind === 'couple' && cl.object.kind === 'value')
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
          verb: 'assert',
          chain: { by: checks.join === 'or' ? 'or' : 'and', items: asserts.map(chainItem) },
        };
  return {
    verb: 'repeat',
    loop: {
      kind: 'until',
      claim: '',
      ...(limits.ms !== undefined || limits.times !== undefined ? { limits } : {}),
    },
    untilAction: lifted ? { verb: 'if', ...lifted } : { verb: 'if', cond: cond2 },
  };
}

// ---------- the line ----------

/** Edit distance between two words. */
function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

/** The grammar's words closest to an unknown one: only those at the smallest distance, at most 3. */
function nearestWords(word: string, pool: string[]): string[] {
  const words = pool.filter((w) => /^[a-z][a-z -]*$/.test(w));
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
  return operand(r.reading, { line, engine });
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
  if (idOf(n) === 'check.bare')
    return bareCheck(subject) ?? { subject, claim: { kind: 'exists' }, popped: 'exists' };
  return { subject, claim: claimOf(n.claims as Reading, c).claim };
}

export function bindLine(line: string, engine: Engine): Plan {
  const r = read(engine, line);
  if (!r.ok) {
    // An unknown word: the nearest words the grammar has, from its own lookup (no sentence matching).
    const unknown = /^"([a-z][\w-]*)" is not a known word$/.exec(r.message)?.[1];
    const near = unknown ? nearestWords(unknown, lookup(unknown).near) : [];
    throw new PbError('E_INPUT', `cannot read "${line}": ${r.message}`, {
      possibleCause: r.tryThis?.length
        ? `this may be because a small change is needed: ${r.tryThis[0]}`
        : r.expected?.length
          ? `this may be because something else stands there: ${r.expected.slice(0, 8).join(', ')}`
          : near.length
            ? `this may be a misspelling of ${near.map((w) => `"${w}"`).join(' or ')} (grammar.lookup <word> says what a word does)`
            : unknown
              ? `the grammar has no word like "${unknown}" (npx playblocks phrases lists the forms)`
              : undefined,
      ...(r.tryThis?.length ? { candidates: r.tryThis } : near.length ? { candidates: near } : {}),
    });
  }
  // A reserved word (`where`) holds its place in the grammar but means nothing until a profile gives
  // it a meaning: written with none in force, the line is refused.
  const reserved = new Set(engine.defs.words.filter((w) => w.tags?.includes('reserved')).map((w) => w.key));
  if (reserved.size) {
    const seen: string[] = [];
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (isNode(x))
        for (const [k, v] of Object.entries(x)) {
          if (k === 'word' && typeof v === 'string' && reserved.has(v)) seen.push(v);
          else walk(v);
        }
    };
    walk(r.reading);
    const loose = seen.find((w) => !definitionOf('coupling', w));
    if (loose)
      throw new PbError('E_INPUT', `cannot read "${line}": \`${loose}\` has no meaning in this profile`, {
        possibleCause: `this may be because \`${loose}\` is reserved: a profile gives it a meaning (defineDefinition('coupling', '${loose}', …)); \`with\` or \`containing\` may say what is meant`,
      });
  }
  const c: BindCtx = { line, engine };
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
      into.push(out.actions.length === 1 ? out.actions[0] : group(out.actions));
    }
    // A colon opener reaches past the period, to the end of the line.
    if (out.tail) into = out.tail;
    if (i === sentences.length - 1 && out.colon) colon = true;
  });
  browserOpeners(actions);
  // A colon opens a block for the step before it: only a phrase that finds something, a context,
  // a loop or a wrapper can hold one (the older reader's rule, kept).
  const last = allActions(actions).at(-1);
  let colonGuard = false;
  if (colon && last?.endsColon && !last.nameAs) {
    if (last.verb === 'run')
      throw new PbError('E_INPUT', `"${line.trim()}" a step that runs a flow takes no colon`, {
        possibleCause:
          'this may be because a flow is sealed and gets only its map, so it cannot be a context; steps nested under it are ordinary follow-ups',
      });
    // On a line with an inline if, the colon stretches the condition over the nested steps.
    if (allActions(actions).some((a) => a.verb === 'if')) colonGuard = true;
    else if (!['context', 'repeat', 'group', 'if', 'elseif', 'else'].includes(last.verb))
      throw new PbError('E_INPUT', `"${line.trim()}" a colon goes after a phrase that finds something`, {
        possibleCause:
          'this may be because only a phrase that finds something can be the context of nested steps (in the "Orders" Table:)',
      });
  }
  for (const a of allActions(actions)) inBrowserOf(a);
  saidOf(actions);
  // The text as typed, for writing an unchanged line back; the mode word in front is the plan's own.
  const check = allActions(actions)[0]?.verb === 'assert';
  const typed = (
    ifItFails ? line.trim().replace(/^(verify|try)\s+/, check ? 'ensure ' : '') : line.trim()
  ).replace(/\.$/, '');
  // A line the lexicon runs is one piece, as the older reader gave it (the blocks open it as a row).
  const phrases =
    actions.length === 1 && actions[0].lex?.query && !actions[0].loop
      ? [{ kind: 'action' as const, text: typed }]
      : piecesOf(r.reading, line, typed);
  const plan: PlanParts = {
    sentence: line,
    actions,
    phrases,
    raw: { phrases: [typed], joins: [] },
    ...(colon ? { colon: true } : {}),
    ...(colonGuard ? { colonGuard: true } : {}),
    ...(ifItFails ? { ifItFails } : {}),
  };
  // The one place a plan is made: the binding of the reading above.
  return plan as Plan;
}

/**
 * The line in pieces, for the blocks and for `parse --phrases`: the verb, what it acts on, the link
 * word and the second slot (`enter` · `"Ava"` · `into` · `the "Name" Textbox`), read from the
 * reading's own places. A line of another shape is one piece.
 */
function piecesOf(reading: Reading, line: string, typed: string): Phrase[] {
  const step = isNode(reading) && idOf(reading) === 'step.act' ? reading : undefined;
  const act = step && isNode(step.action) ? (step.action as N) : undefined;
  if (!act || step?.actor !== undefined || step?.naming !== undefined || step?.repeat !== undefined)
    return [{ kind: 'action', text: typed }];
  const slot = (k: string) =>
    isNode(act[k]) || typeof act[k] === 'string' ? (act[k] as Reading) : undefined;
  const a = slot('obj') ?? slot('a');
  const b = slot('b');
  const at = (x: Reading | undefined): number | undefined => (isNode(x) ? x.at : undefined);
  const kindOf = (x: Reading): Phrase['kind'] =>
    isNode(x) && (idOf(x) === 'noun.thing' || idOf(x) === 'noun.of' || idOf(x) === 'thing.selector')
      ? 'target'
      : 'value';
  // Where a bare written value starts: the first quote, reference or number after the verb.
  const startOf = (x: Reading | undefined, from: number): number | undefined => {
    if (x === undefined) return undefined;
    const n = at(x);
    if (n !== undefined) return n;
    const k = line.indexOf(String(x), from);
    return k >= 0 ? k : undefined;
  };
  const end = line.replace(/[.\s]+$/, '').length;
  const aAt = startOf(a, act.at);
  if (aAt === undefined) return [{ kind: 'action', text: typed }];
  const out: Phrase[] = [{ kind: 'action', text: line.slice(act.at, aAt).trimEnd() }];
  const bAt = startOf(b, aAt);
  if (b === undefined || bAt === undefined || typeof act.link !== 'string') {
    out.push({ kind: kindOf(a as Reading), text: line.slice(aAt, end) });
    return out;
  }
  const linkAt = line.lastIndexOf(` ${act.link} `, bAt);
  if (linkAt < aAt) return [{ kind: 'action', text: typed }];
  out.push({ kind: kindOf(a as Reading), text: line.slice(aAt, linkAt) });
  out.push({ kind: 'joiner', text: act.link });
  out.push({ kind: kindOf(b), text: line.slice(bAt, end) });
  return out;
}

/** What a lexicon query or check says, for the run log and its messages: written from what was read. */
function saidOf(x: unknown): void {
  if (Array.isArray(x)) {
    for (const y of x) saidOf(y);
    return;
  }
  if (!x || typeof x !== 'object') return;
  const o = x as Record<string, unknown>;
  const lx = o.lex as { text?: string; check?: Check; query?: Operand } | undefined;
  if (lx && typeof lx === 'object' && 'text' in lx && !lx.text) {
    try {
      lx.text = lx.check ? writeCheck(lx.check) : lx.query ? writeOperand(lx.query) : '';
    } catch {
      // A form the lexicon's writer has no words for keeps an empty text; the run still has the plan.
    }
  }
  for (const [k, v] of Object.entries(o)) if (k !== 'lex' && v && typeof v === 'object') saidOf(v);
}

/** Every action of a plan, groups opened, in order (for tools that look at what a line does). */
/**
 * `… in the "Bob" Browser`: a Browser is not a place in the page but the browser the step runs in,
 * the runner's own `inBrowser` (a browser of that name, or the one that user opened).
 */
function browserOpeners(actions: StepAction[]): void {
  for (const a of actions) {
    if (a.verb !== 'group' || !a.group) continue;
    const head = a.group[0];
    const t = head?.target as Description | undefined;
    if (head?.verb === 'context' && t && !('it' in t) && t.category === 'Browser' && t.text !== undefined) {
      a.group.shift();
      for (const x of allActions(a.group)) x.inBrowser ??= { name: t.text };
    }
    browserOpeners(a.group);
  }
}

function inBrowserOf(a: StepAction): void {
  for (const k of ['target', 'cond'] as const) {
    const x = k === 'cond' ? a.cond : a;
    const t = x?.target as Description | undefined;
    if (t && 'it' in t) continue;
    const at = t?.context?.findIndex((r) => r.rel === 'in' && r.target?.category === 'Browser');
    if (!t || at === undefined || at < 0) continue;
    const b = t.context![at].target!;
    t.context!.splice(at, 1);
    if (b.text !== undefined) x!.inBrowser = { name: b.text };
  }
}

export function allActions(actions: StepAction[]): StepAction[] {
  return actions.flatMap((a) =>
    a.verb === 'group' ? allActions(a.group ?? []) : a.orElse ? [a, ...allActions([a.orElse])] : [a],
  );
}
