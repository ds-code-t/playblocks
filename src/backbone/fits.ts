// Does a word fit where it stands: the one answer, asked of a reading and of nothing else.
//
// A word may need a tag (`needs`), and what it needs it of is what it is said of: a verb, the thing
// it acts on (a value it acts on, such as a cookie, is no thing: nothing is asked of it); a state,
// the thing or value it is claimed of; a comparing word, what stands on its left, and a value on its
// right where it asks something of a value; a value type, the thing it is read from; an adverb, the
// word it stands before, by that word's own tags. A tag is a thing's or a value's (`TagDef.of`), and
// each side stands for the other where the word asks for it: a thing compared by a word that asks
// something of a value stands for the value read from it, and a member of a thing (`the "Email"
// Textbox's label`) stands for its thing where a word asks something of a thing. An element type and a value type carry tags (a variant its parent's too). Where
// the tag is missing the line is refused, by the reader, the menus and the agents' tools alike: all
// of them ask here. A slot says what may fill it, and a word fits it when it fits one of those. Three
// things are not known until a step runs, and nothing is said of them: a bare reference (`it`,
// `{{row}}`), a type that only says where a thing sits (the Parent of a thing), and a thing compared
// as a value (its text may be a number or not).
//
// And does a word say anything where it stands: a project may add a word and give it no meaning, or
// one only of some things. What the words mean is not the grammar's to know, so that is asked of
// whoever does, over the same walk of the reading.
import { withArticle } from '../registry/index.ts';
import { hasReference, onlyReference } from '../template/index.ts';
import type { Engine, Reading, ReadingNode } from './engine.ts';
import {
  type Definitions,
  type Needs,
  needTags,
  parsePattern,
  type TemplateDef,
  type WordDef,
} from './language.ts';
import { type Slot, slotTakes, slotWritten } from './slots.ts';

/** What a word is said of. */
export type SaidOf =
  /** A thing named by its element type. */
  | { is: 'thing'; type: string }
  /**
   * A value: its value type when one is named, its writing when it is written out, the member it is
   * and what has that (`the "Email" Textbox's label`; nothing said: the one type it is of when it
   * stands alone), and the thing it is read off (`owner`). `several`: the noun names several of them.
   * `unit`: it is written as an amount in one.
   */
  | {
      is: 'value';
      type?: string;
      written?: string;
      unit?: string;
      /** It is written as a bare number (`5`, and not `"5"`). */
      number?: true;
      member?: string;
      holder?: SaidOf;
      owner?: SaidOf;
      several?: true;
    }
  /** What fills a slot: something of one of its kinds. */
  | { is: 'slot'; slot: Slot }
  /** A word (an adverb's verb). */
  | { is: 'word'; kind: string; key: string }
  /** Known only when the step runs, but for a reference whose definition says what it gives. */
  | { is: 'unknown'; ref?: string };

/** A word that does not fit: where it stands, the tag missing, and what lacks it, in words. */
export interface Misfit {
  at: number;
  word: string;
  kind: string;
  /** The tag missing; empty for a member, which needs none. */
  tag: string;
  /** What the word is said of, as a line names it (`the Textbox type`, `"abc"`, `the verb save`). */
  of: string;
  message: string;
}

type N = ReadingNode & Record<string, unknown>;
const isNode = (v: unknown): v is N => !!v && typeof v === 'object' && !Array.isArray(v) && 'is' in v;
const base = (n: N): string => n.is.split('/')[0];

/** Stands for the tags of the value types a writing may be one of, where no recogniser says which. */
const ANY_VALUE_TAG = '\u0000any';

const wordOf = (defs: Definitions, kind: string, key: string): WordDef | undefined =>
  (kind === 'member' ? (defs.members ?? []) : defs.words).find((w) => w.kind === kind && w.key === key);

/** Each thing and value that may fill a slot, as what a line names. */
export const mayFill = ({ defs }: Engine, slot: Slot): SaidOf[] => {
  const { things, values } = slotTakes(defs, slot);
  return [
    ...things.map((type) => ({ is: 'thing' as const, type })),
    ...values.map((type) => ({ is: 'value' as const, type })),
  ];
};

/** What a line names, a reference whose definition says what it gives as what fills a slot of those kinds. */
export function given(engine: Engine, said: SaidOf): SaidOf {
  const slot = said.is === 'unknown' && said.ref !== undefined ? slotGiven(engine, said.ref) : undefined;
  return slot ? { is: 'slot', slot } : said;
}

/** A reference whose definition says what it gives, as the slot it is. */
function slotGiven(engine: Engine, ref: string): Slot | undefined {
  const kinds = engine.givesOf?.(ref);
  return kinds?.length ? { written: `{{${ref}}}`, ref, kinds } : undefined;
}

/**
 * The members that what a line names has, each with its kind of value: an element type's, a value
 * type's with those up its variant line. Undefined when what it is, is known only when the step runs.
 */
function membersOf(engine: Engine, of: SaidOf | undefined): Record<string, string> | undefined {
  const { defs } = engine;
  const said = of && given(engine, of);
  if (!said || said.is === 'unknown' || said.is === 'word') return undefined;
  if (said.is === 'slot') {
    // What one of its kinds has; one whose members are known only when the step runs may have any.
    const all = mayFill(engine, said.slot).map((x) => membersOf(engine, x));
    return all.length && all.every((x) => x) ? Object.assign({}, ...all.reverse()) : undefined;
  }
  if (said.is === 'thing') {
    const word = wordOf(defs, 'type', said.type);
    if (word?.tags?.some((t) => defs.tags?.[t]?.open)) return undefined;
    return word ? (word.has ?? {}) : engine.openNames ? engine.openMembers : undefined;
  }
  const type = kindSaid(engine, said);
  if (type === undefined) return undefined;
  const out: Record<string, string> = {};
  const seen = new Set<string>();
  for (
    let w = wordOf(defs, 'valuetype', type);
    w && !seen.has(w.key);
    w = w.variantOf ? wordOf(defs, w.kind, w.variantOf) : undefined
  ) {
    seen.add(w.key);
    for (const [name, kind] of Object.entries(w.has ?? {})) out[name] ??= kind;
    // What it reads is told only when the step runs (its value, a raw text).
    if (w.tags?.some((t) => defs.tags?.[t]?.open)) return undefined;
  }
  // Several values together are a list, and have what a list has: how many they are.
  return said.several ? { ...membersOf(engine, { is: 'value', type: LIST }), ...out } : out;
}

/** The value type of keys, values and lists. */
const LIST = 'structure';

/** The value type a value is said to be: the one named, or its member's kind; undefined for any value at all. */
export function kindSaid(engine: Engine, said: SaidOf): string | undefined {
  if (said.is !== 'value') return undefined;
  if (said.member === undefined) return said.type;
  const alone = wordOf(engine.defs, 'member', said.member)?.held?.alone;
  const kind = membersOf(engine, said.holder ?? (alone ? { is: 'thing', type: alone } : undefined))?.[
    said.member
  ];
  return kind === engine.defs.roots.value ? undefined : kind;
}

/** A word's tags: its own and, up its variant line, every parent's. */
export function tagsOf(defs: Definitions, word: WordDef | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (let w = word; w && !seen.has(w.key); w = w.variantOf ? wordOf(defs, w.kind, w.variantOf) : undefined) {
    seen.add(w.key);
    out.push(...(w.tags ?? []));
  }
  return [...new Set(out)];
}

/** The tags of which a word needs one here: its one need, or the one for what it holds on its right. */
function needOf(word: WordDef, holds: 'thing' | 'value' | undefined): string[] {
  if (typeof word.needs === 'string') return [word.needs];
  return [(holds && (word.needs as Needs | undefined)?.[holds]) ?? []].flat();
}

/** The tags what a word is said of carries; undefined when that is known only when the step runs. */
function carried(engine: Engine, of: SaidOf): string[] | undefined {
  const { defs } = engine;
  const said = given(engine, of);
  const lib = defs.tags ?? {};
  const open = (tags: string[]) => tags.some((t) => lib[t]?.open);
  if (said.is === 'unknown') return undefined;
  if (said.is === 'slot') {
    const all = mayFill(engine, said.slot).map((x) => carried(engine, x));
    return all.length && all.every((x) => x) ? [...new Set(all.flat() as string[])] : undefined;
  }
  if (said.is === 'word') return tagsOf(defs, wordOf(defs, said.kind, said.key));
  if (said.is === 'thing') {
    const word = wordOf(defs, 'type', said.type);
    // A name no definition has is the fallback type's.
    const tags = word ? tagsOf(defs, word) : engine.openNames ? (engine.openTags ?? []) : undefined;
    return !tags || open(tags) ? undefined : tags;
  }
  if (said.type !== undefined || said.member !== undefined) {
    const type = kindSaid(engine, said);
    const word = type === undefined ? undefined : wordOf(defs, 'valuetype', type);
    const tags = word ? tagsOf(defs, word) : undefined;
    return !tags || open(tags) ? undefined : tags;
  }
  // A written value with no type named is one of the root value type, and of each value type the
  // writing is wholly a value of (the engine's recogniser says which; without one only the root's
  // tags are known, so nothing is said of the others). A reference inside it is filled when the
  // step runs.
  if (said.written === undefined || hasReference(said.written)) return undefined;
  const own = engine.valueTypesOf?.(said.written) ?? [];
  // What an amount is, whose unit no kind of value reads by itself, only the unit's meaning says.
  if (said.unit && !own.length) return undefined;
  const types = [defs.roots.value, ...own];
  const tags = [...new Set(types.flatMap((t) => tagsOf(defs, wordOf(defs, 'valuetype', t))))];
  return engine.valueTypesOf ? tags : [...tags, ANY_VALUE_TAG];
}

/**
 * The tag a word needs that what it is said of does not carry (`a or b` where either would do), or
 * undefined when the word fits.
 * `holds`: what the word holds on its right, when its need goes by that. `adverb`: the adverb
 * written before it, which may supply the tag.
 */
export function lacks(
  engine: Engine,
  word: WordDef,
  of: SaidOf,
  opts: { holds?: 'thing' | 'value'; adverb?: string } = {},
): string | undefined {
  const need = needOf(word, opts.holds);
  if (!need.length) return undefined;
  const said = given(engine, of);
  if (said.is === 'slot') {
    const all = mayFill(engine, said.slot);
    return !all.length || all.some((x) => !lacks(engine, word, x, opts)) ? undefined : need.join(' or ');
  }
  const { defs } = engine;
  const supplied = opts.adverb ? wordOf(defs, 'adverb', opts.adverb)?.supplies : undefined;
  if (supplied && need.includes(supplied)) return undefined;
  const ofValues = defs.tags?.[need[0]]?.of === 'value';
  // A thing compared by a word that asks something of a value stands for the value read from it.
  if (said.is === 'thing' && ofValues) return undefined;
  // A value never carries what is asked of a thing; a part of a thing stands for its thing there.
  if (said.is === 'value' && !ofValues)
    return said.owner ? lacks(engine, word, said.owner, opts) : need.join(' or ');
  const has = carried(engine, said);
  if (!has || need.some((t) => has.includes(t))) return undefined;
  return ofValues && has.includes(ANY_VALUE_TAG) ? undefined : need.join(' or ');
}

const unquote = (s: string): string =>
  /^"[\s\S]*"$/.test(s)
    ? s.slice(1, -1).replace(/\\(["\\])/g, '$1')
    : /^'+[\s\S]*'+$/.test(s)
      ? s.replace(/^'+|'+$/g, '')
      : s;

/** The parts after a thing or a value, in the order written. */
const partsIn = (parts: unknown): N[] =>
  (isNode(parts) && Array.isArray(parts.items) ? parts.items : Array.isArray(parts) ? parts : [parts]).filter(
    isNode,
  );

/** What the parts after something read off it, one by one: a member of what stands before it, or a value type it is read as. */
function readOff(of: SaidOf, parts: unknown): SaidOf[] {
  const out = [of];
  for (const p of partsIn(parts)) {
    const before = out[out.length - 1];
    const owner = before.is === 'thing' ? before : before.is === 'value' ? before.owner : undefined;
    const own = owner ? { owner } : {};
    if (typeof p.member === 'string') out.push({ is: 'value', member: p.member, holder: before, ...own });
    else if (typeof p.type === 'string') out.push({ is: 'value', type: p.type, ...own });
    else out.push({ is: 'unknown' });
  }
  return out;
}
const lastRead = (of: SaidOf, parts: unknown): SaidOf => readOff(of, parts).at(-1) as SaidOf;

/** What each piece a word may be said of is: a thing by its type, a value by its type or its writing. */
export function saidOf(r: unknown): SaidOf[] {
  if (typeof r === 'number') return [{ is: 'value', written: String(r), number: true }];
  if (typeof r === 'string') {
    const slot = slotWritten(r);
    if (slot?.kinds.length) return [{ is: 'slot', slot }];
    const ref = slot?.ref ?? onlyReference(r);
    if (ref !== undefined) return [{ is: 'unknown', ref }];
    return [{ is: 'value', written: unquote(r), ...(/^\d+$/.test(r) ? { number: true as const } : {}) }];
  }
  if (Array.isArray(r)) return r.flatMap(saidOf);
  if (!isNode(r)) return [{ is: 'unknown' }];
  if (Array.isArray(r.items)) return (r.items as unknown[]).flatMap(saidOf);
  switch (base(r)) {
    case 'noun.thing':
      return typeof r.type === 'string' ? [{ is: 'thing', type: r.type }] : [{ is: 'unknown' }];
    case 'noun.part':
    case 'lit.typed':
    case 'ref.typed':
      return saidOf(r.of).map((of) => lastRead(of, r.parts));
    case 'noun.its':
      return [lastRead({ is: 'value', member: String(r.member), holder: { is: 'unknown' } }, r.parts ?? [])];
    case 'noun.member':
      return [{ is: 'value', member: String(r.member) }];
    case 'noun.value': {
      if (typeof r.type !== 'string') return [{ is: 'unknown' }];
      const one = r.is === base(r) && (r.det === 'the' || r.det === 'a');
      return [{ is: 'value', type: r.type, ...(one ? {} : { several: true as const }) }];
    }
    case 'noun.group':
      return saidOf(r.group);
    case 'noun.of':
      return saidOf(r.of);
    case 'lit.within':
    case 'lit.about':
      return saidOf(r.value);
    // An amount in a unit says its kind by itself: `40 dollars` is money.
    case 'lit.amount':
    case 'lit.measure':
      return [{ is: 'value', written: `${r.count} ${r.unit}`, unit: String(r.unit) }];
    // A sum is of the kind of its left side, and is no part of the thing that is read off.
    case 'sum':
      return saidOf(r.of).map((x) => (x.is === 'value' ? { ...x, owner: undefined } : x));
    default:
      return [{ is: 'unknown' }];
  }
}

/** An amount with its unit in the form that goes with its number (`40 dollars`), as a line writes it. */
function agreed(defs: Definitions, said: SaidOf): SaidOf {
  if (said.is !== 'value' || !said.unit || said.written === undefined) return said;
  const unit = wordOf(defs, 'measure', said.unit) ?? wordOf(defs, 'unit', said.unit);
  const count = said.written.slice(0, -said.unit.length);
  // The units of time are told in the plural by an `s` alone.
  const many = unit?.forms?.many ?? (unit?.kind === 'unit' ? `${unit.key}s` : said.unit);
  return Number(count) === 1 ? said : { ...said, written: count + many };
}

const named = (said: SaidOf): string =>
  said.is === 'thing'
    ? `the ${said.type} type`
    : said.is === 'value' && said.member !== undefined
      ? `the ${said.member}${said.holder && said.holder.is !== 'unknown' ? ` of ${named(said.holder)}` : ''}`
      : said.is === 'value'
        ? said.type
          ? `the value type ${said.type}`
          : `the value ${JSON.stringify(said.written ?? '')}`
        : said.is === 'word'
          ? `the ${said.kind} ${said.key}`
          : said.is === 'slot'
            ? `what fills ${said.slot.written}`
            : said.ref !== undefined
              ? `{{${said.ref}}}`
              : 'it';

/** What a word holds on its right: things, or values (a thing among them makes it things). */
function holdsOf(engine: Engine, ...objs: unknown[]): 'thing' | 'value' | undefined {
  const all = objs.flatMap(saidOf).flatMap((s) => {
    if (s.is !== 'slot') return [s];
    const may = mayFill(engine, s.slot);
    // One that takes both is told only by what fills it.
    return new Set(may.map((x) => x.is)).size === 1 ? may : [{ is: 'unknown' } as const];
  });
  if (!all.length) return undefined;
  return all.some((s) => s.is === 'thing')
    ? 'thing'
    : all.every((s) => s.is === 'value')
      ? 'value'
      : undefined;
}

/** The part of an action its verb acts on: the first its word narrows to a thing, else the first that may be one. */
function actedOn(engine: Engine, n: N, word: WordDef): unknown {
  if (n.obj !== undefined) return n.obj;
  const template = engine.templates.get(base(n));
  const uses = (word.uses ?? []).filter(
    (u) => u.template === template?.id || (!!template?.family && u.template === template.family),
  );
  const slotOf = (part: 'A' | 'B'): string | undefined => uses.map((u) => u.accepts?.[part]).find(Boolean);
  const things = (slot: string | undefined) => !!slot && /Thing$/.test(slot);
  const anys = (slot: string | undefined) => !!slot && /Any$/.test(slot);
  if (things(slotOf('A'))) return n.a;
  if (things(slotOf('B'))) return n.b;
  if (anys(slotOf('A'))) return n.a;
  if (anys(slotOf('B'))) return n.b;
  return n.a ?? n.b;
}

/** The part of an action that its verb acts on, as the action was read (`enter "x" into the "Name" Textbox`: the Textbox). */
export function actsOn(engine: Engine, action: ReadingNode): unknown {
  const n = action as N;
  const word = typeof n.word === 'string' ? wordOf(engine.defs, 'verb', n.word) : undefined;
  return word ? actedOn(engine, n, word) : (n.obj ?? n.a);
}

/** The slots a piece holds a word of its own in, and the kinds of word that fill them. */
const SAYS: Record<string, string[]> = {
  det: ['article'],
  type: ['type', 'valuetype'],
  unit: ['unit', 'measure'],
  options: ['saveoption', 'runoption', 'endoption', 'trackoption'],
  list: ['runoption'],
  items: ['saveoption', 'runoption', 'endoption'],
};

/** A word of a reading that says something, where it stands and what it says it of. */
export interface Asked {
  at: number;
  /** Its kind in the grammar (`state`, `adverb`, `relation` …) and its key. */
  kind: string;
  key: string;
  /** What it is said of: a verb the things it acts on, an adverb the word it stands before. */
  of: SaidOf[];
  /** What it holds on its right, when it holds anything known before the step runs. */
  holds?: 'thing' | 'value';
  /** The adverb written before it. */
  adverb?: string;
  /** Its form has no place for an adverb, so a refusal offers none. */
  bare?: true;
  /** An order word that says how many (`more than 3 Rows`), not how a value compares. */
  counts?: true;
  /** A member: a name stands in front of it, or a verb takes every one of them; nothing named has it; a verb changes it. */
  named?: true;
  alone?: true;
  changedBy?: string;
  /** `of` is the value on its right, held against it: a thing may stand there too when `orThing`. */
  right?: { orThing: boolean };
}

/**
 * Every word of a reading that says something, with what it says it of: the one walk both questions
 * about a word are asked over, whether it fits there (`misfits`) and whether anything gives it a
 * meaning there (`unmeant`).
 */
function asked(engine: Engine, reading: Reading | Reading[]): Asked[] {
  const { defs } = engine;
  const out: Asked[] = [];
  const ask = (
    kind: string,
    key: unknown,
    at: number,
    of: SaidOf[],
    opts: { holds?: 'thing' | 'value'; adverb?: unknown; bare?: true; counts?: true } = {},
  ): void => {
    if (typeof key !== 'string') return;
    const adverb = typeof opts.adverb === 'string' ? opts.adverb : undefined;
    out.push({
      at,
      kind,
      key,
      of,
      ...(opts.holds ? { holds: opts.holds } : {}),
      ...(adverb ? { adverb } : {}),
      ...(opts.bare ? { bare: true } : {}),
      ...(opts.counts ? { counts: true } : {}),
    });
    // The adverb is said of the word it stands before.
    if (adverb) out.push({ at, kind: 'adverb', key: adverb, of: [{ is: 'word', kind, key }] });
  };
  /** A comparing word asks the same of the value it is held against: `after "Billing"` never holds. */
  const against = (
    kind: string,
    key: unknown,
    at: number,
    objs: unknown[],
    opts: { adverb?: unknown; bare?: true } = {},
  ): void => {
    const word = typeof key === 'string' ? wordOf(defs, kind, key) : undefined;
    if (!word || defs.tags?.[needOf(word, 'value')[0]]?.of !== 'value') return;
    // A word that asks nothing of a thing takes one there: `after the "Billing" Element`.
    const right = { orThing: typeof word.needs === 'object' && !word.needs.thing };
    for (const obj of objs)
      out.push({
        at: isNode(obj) && typeof obj.at === 'number' ? obj.at : at,
        kind,
        key: word.key,
        of: saidOf(obj).filter(
          (x) =>
            x.is === 'value' || (x.is === 'slot' && mayFill(engine, x.slot).every((y) => y.is === 'value')),
        ),
        holds: 'value',
        ...(typeof opts.adverb === 'string' ? { adverb: opts.adverb } : {}),
        ...(opts.bare ? { bare: true } : {}),
        right,
      });
  };
  const states = (s: unknown, at: number, of: SaidOf[]): void => {
    if (typeof s === 'string') ask('state', s, at, of);
    else if (Array.isArray(s)) for (const x of s) states(x, at, of);
    else if (isNode(s)) {
      if (Array.isArray(s.items)) states(s.items, s.at, of);
      if (s.group !== undefined) states(s.group, s.at, of);
    }
  };
  /** A claim or a filter, said of `of`. */
  const claim = (c: unknown, of: SaidOf[]): void => {
    if (Array.isArray(c)) {
      for (const x of c) claim(x, of);
      return;
    }
    if (!isNode(c)) return;
    switch (base(c)) {
      case 'claims':
        claim(c.items, of);
        return;
      case 'claim.group':
        claim(c.group, of);
        return;
      case 'that':
        claim(c.claim, of);
        return;
      case 'whose':
        reads(c, of, [c, ...partsIn(c.parts)]);
        claim(
          c.claim,
          of.map((o) => lastRead(o, [c, ...partsIn(c.parts)])),
        );
        return;
      case '(first)':
        claim(c.what, of);
        return;
      case 'claim.state':
      case 'claim.state.where':
      case 'claim.state.when':
        states(c.states, c.at, of);
        if (c.where !== undefined) claim(c.where, of);
        return;
      case 'claim.is':
        // `is loosely "Ada"`: `is` compares as `equals` does.
        if (c.adverb !== undefined) ask('claimverb', 'equals', c.at, of, { adverb: c.adverb });
        visit(c.what);
        return;
      case 'relation.claim':
      case 'relation.filter':
        ask('relation', c.word, c.at, of, { holds: holdsOf(engine, c.obj), adverb: c.adverb });
        against('relation', c.word, c.at, [c.obj], { adverb: c.adverb });
        visit(c.obj);
        return;
      case 'span.claim':
      case 'span.when':
      case 'span.filter':
        ask('relation', c.word, c.at, of, { holds: holdsOf(engine, c.from, c.to), bare: true });
        against('relation', c.word, c.at, [c.from, c.to], { bare: true });
        visit(c.from);
        visit(c.to);
        return;
      case 'claimverb.claim':
      case 'claimverb.filter':
      case 'alone.claim':
      case 'alone.claim.where':
      case 'alone.claim.when':
      case 'alone.filter':
        ask('claimverb', c.word, c.at, of, { holds: holdsOf(engine, c.obj), adverb: c.adverb });
        visit(c.obj);
        if (c.where !== undefined) claim(c.where, of);
        return;
      case 'order.claim':
        ask('order', c.word, c.at, of, { adverb: c.adverb });
        against('order', c.word, c.at, [c.obj], { adverb: c.adverb });
        visit(c.obj);
        return;
      default:
        visit(c);
    }
  };
  /** What a verb acts on, by the last part read off it: that verb. */
  const actsOn = new Map<N, string>();
  /** Whether a verb takes every one of a member with no name said (`clear the Browser's cookies`). */
  const takenWhole = (p: N): boolean => {
    const verb = actsOn.get(p);
    const form = verb && wordOf(defs, 'member', String(p.member))?.held?.whole?.[verb];
    return !!form && form === (p.number === 'many' ? 'many' : 'one');
  };
  /** The members and the value types read off something, each asked of what stands before it. */
  const reads = (at: N, of: SaidOf[], parts: N[]): void => {
    for (const o of of.length ? of : [{ is: 'unknown' } as SaidOf]) {
      const line = readOff(o, parts);
      for (const [i, p] of parts.entries()) {
        if (typeof p.member === 'string')
          out.push({
            at: p.at ?? at.at,
            kind: 'member',
            key: p.member,
            of: [line[i]],
            ...(p.name === undefined && !takenWhole(p) ? {} : { named: true }),
          });
        else ask('valuetype', p.type, p.at, [line[i]]);
      }
    }
  };
  /** Anything else: each piece says what its own words are said of. */
  function visit(r: unknown): void {
    if (Array.isArray(r)) {
      for (const x of r) visit(x);
      return;
    }
    if (!isNode(r)) return;
    const id = base(r);
    if (id === 'check') {
      visit(r.subject);
      claim(r.claims, saidOf(r.subject));
      return;
    }
    if (id.startsWith('action.')) {
      // Several verbs joined (`click or dismiss the Button`) are each asked.
      const keys = isNode(r.word) && Array.isArray(r.word.items) ? r.word.items : [r.word];
      for (const key of keys) {
        const word = typeof key === 'string' ? wordOf(defs, 'verb', key) : undefined;
        if (!word) continue;
        // A verb acts on things: a value it acts on (a cookie, a saved name) is asked nothing.
        const on = actedOn(engine, r, word);
        const last = isNode(on) ? partsIn(on.parts).at(-1) : undefined;
        if (last) actsOn.set(last, word.key);
        const acted = saidOf(on);
        const things = acted.filter((x) => x.is !== 'value');
        ask('verb', word.key, r.at, things, { holds: 'thing', adverb: r.adverb });
        // One that changes what it acts on changes a member only when that says it may be.
        if (word.needs)
          for (const x of acted)
            if (x.is === 'value' && x.member !== undefined)
              out.push({
                at: r.at,
                kind: 'member',
                key: x.member,
                of: x.holder ? [x.holder] : [],
                changedBy: word.key,
              });
      }
    }
    // A how-many word says how many of what stands after it must pass or are taken.
    const many = id === 'of.quant' ? r.word : r.det;
    if (typeof many === 'string' && wordOf(defs, 'quantifier', many))
      ask('quantifier', many, r.at, saidOf(r));
    if (id === 'order.count' || id === 'order.of') ask('order', r.word, r.at, [], { counts: true });
    if (id === 'position.end') ask('position', r.word, r.at, []);
    // An actor with a name is that user, whatever stands before the name; with none, the word is all.
    if (id === 'actor.self') ask('actor', r.word, r.at, []);
    // The other words a piece is made with, each a word of its slot's kind: the article, the type
    // of a thing or of a value, the unit of an amount, and the options of a verb that has its own.
    for (const [slot, kinds] of Object.entries(SAYS))
      for (const x of [r[slot]].flat())
        for (const kind of typeof x === 'string' ? kinds : [])
          if (wordOf(defs, kind, x as string)) ask(kind, x, r.at, []);
    if (r.states !== undefined) states(r.states, r.at, saidOf(r));
    if (r.filters !== undefined) claim(r.filters, saidOf(r));
    // What is read off a thing or a value: its own need is asked of what stands before it.
    if (id === 'noun.part' || id === 'lit.typed' || id === 'ref.typed')
      reads(r, saidOf(r.of), partsIn(r.parts));
    if (id === 'noun.its') reads(r, [], [r, ...partsIn(r.parts)]);
    if (id === 'noun.member')
      out.push({
        at: r.at,
        kind: 'member',
        key: String(r.member),
        of: [],
        alone: true,
        ...(r.name === undefined ? {} : { named: true }),
      });
    for (const [k, v] of Object.entries(r))
      if (k !== 'is' && k !== 'at' && k !== 'filters' && k !== 'states') visit(v);
  }
  visit(reading);
  return out.sort((a, b) => a.at - b.at);
}

/** For each template: whether a part of it holds things alone or values alone, by its label; `<name>`: as the word narrows it. */
const partsHold = new WeakMap<TemplateDef, Record<string, 'thing' | 'value' | { choice: string }>>();
const holdsAlone = (symbol: string): 'thing' | 'value' | undefined =>
  /^(Act)?Thing/.test(symbol) ? 'thing' : /^(Value|Text|Name|SLOT$)/.test(symbol) ? 'value' : undefined;

function heldIn(t: TemplateDef): Record<string, 'thing' | 'value' | { choice: string }> {
  let out = partsHold.get(t);
  if (out) return out;
  out = {};
  // What a value type or a member is read off may be a thing, and so may a part another form has a noun for.
  const either = new Set(['of']);
  for (const form of parsePattern(t.pattern.replaceAll('@', t.shapes?.[0] ?? '')))
    for (const p of form.parts) {
      if (p.type !== 'choice' && p.type !== 'slot') continue;
      const label = p.label ?? p.name.toLowerCase();
      const holds = p.type === 'choice' ? { choice: p.name } : holdsAlone(p.name);
      if (holds) out[label] = holds;
      else if (/^Noun/.test(p.name)) either.add(label);
    }
  for (const label of either) delete out[label];
  partsHold.set(t, out);
  return out;
}

/**
 * The slots of a reading none of whose kinds may stand where they do (a value to click, a thing for a
 * name), and the references whose definitions give none that may.
 */
function misplaced(engine: Engine, reading: Reading | Reading[]): Misfit[] {
  const out: Misfit[] = [];
  /** A slot in one part of a piece: refused where that part takes neither of what may fill it. */
  const place = (n: N, label: string, slot: Slot, may: SaidOf[]): void => {
    const t = engine.templates.get(base(n));
    const held = t && heldIn(t)[label];
    if (!held) return;
    const word = typeof n.word === 'string' && t.boundTo ? wordOf(engine.defs, t.boundTo, n.word) : undefined;
    const takes =
      typeof held === 'string'
        ? held
        : (word?.uses ?? [])
            .filter((u) => u.template === t.id || (!!t.family && u.template === t.family))
            .map((u) => holdsAlone(u.accepts?.[held.choice] ?? ''))
            .find(Boolean);
    if (!takes || may.some((m) => m.is === takes)) return;
    const of = slot.written.startsWith('{') ? slot.written : `what fills ${slot.written}`;
    out.push({
      at: n.at,
      word: word?.key ?? slot.written,
      kind: word?.kind ?? 'slot',
      tag: '',
      of,
      message: `a ${takes} stands ${word ? `after "${word.key}"` : 'there'}, and ${of} is a ${takes === 'thing' ? 'value' : 'thing'}`,
    });
  };
  const visit = (n: unknown): void => {
    if (Array.isArray(n)) for (const x of n) visit(x);
    if (!isNode(n)) return;
    for (const [label, v] of Object.entries(n)) {
      if (label === 'is' || label === 'at') continue;
      const written = [v].flat().flatMap((x) => (isNode(x) && Array.isArray(x.items) ? x.items : [x]));
      for (const x of written) {
        const said = typeof x === 'string' ? (slotWritten(x) ?? onlyReference(x)) : undefined;
        const slot =
          typeof said === 'object' && said.kinds.length
            ? said
            : said && slotGiven(engine, typeof said === 'object' ? said.ref : said);
        const may = slot ? mayFill(engine, slot) : [];
        if (slot && may.length) place(n, label, slot, may);
      }
      visit(v);
    }
  };
  visit(reading);
  return out;
}

/** Whether a filter says what something is looked for in: `in "{{address}}"`, `in the "Contact" Section`. */
const saysWhere = (f: unknown): boolean =>
  isNode(f) && /^(?:in|for|from)$/.test(String(f.word)) && f.not === undefined;

/**
 * What is looked for in a text and is nothing that is found in one: a kind of value in front of a Match
 * (a kind is looked for by its own name), a Match with nothing to look for it in, and a thing where a verb
 * takes what it finds in a value.
 */
function neverSought(reading: Reading | Reading[]): Misfit[] {
  const out: Misfit[] = [];
  const inside = new Set<N>();
  const no = (n: N, word: string, kind: string, of: string, message: string): void =>
    void out.push({ at: n.at, word, kind, tag: '', of, message });
  const visit = (n: unknown): void => {
    if (Array.isArray(n)) for (const x of n) visit(x);
    if (!isNode(n)) return;
    if (n.type === 'Match' && typeof n.kind === 'string')
      no(
        n,
        n.kind,
        'valuetype',
        'the Match type',
        `a kind of value is looked for by its own name, with no Match after it (every ${n.kind} in …)`,
      );
    const sought = base(n) === 'sought' ? n.what : undefined;
    // What is replaced has the value it is looked for in beside it.
    if (isNode(sought)) inside.add(sought);
    // A Match read by itself, with no line, may be what is replaced.
    if (n !== reading && n.type === 'Match' && !inside.has(n) && ![n.filters ?? []].flat().some(saysWhere))
      no(
        n,
        'Match',
        'type',
        'the Match type',
        'nothing says what the Match is looked for in: the text goes after `in` (the first "x" Match in "{{x}}", every "x" Match in the "Contact" Section)',
      );
    if (isNode(sought) && base(sought) === 'noun.thing' && sought.type !== 'Match')
      no(
        sought,
        String(sought.type),
        'type',
        `the ${sought.type} type`,
        `what is replaced is found in a value: a kind of value (every date in …), or a Match of a pattern or a text (every "Save" Match in …), never ${withArticle(String(sought.type))}`,
      );
    for (const [k, v] of Object.entries(n)) if (k !== 'is' && k !== 'at') visit(v);
  };
  visit(reading);
  return out;
}

/**
 * Every word of a reading that does not fit what it is said of, in the order written. An empty list
 * is the grammar's yes: nothing here is refused later.
 */
export function misfits(engine: Engine, reading: Reading | Reading[]): Misfit[] {
  const { defs } = engine;
  const out: Misfit[] = [...misplaced(engine, reading), ...neverSought(reading)];
  for (const q of asked(engine, reading)) {
    const { at, kind, key, of, holds, adverb, bare, right } = q;
    const word = wordOf(defs, kind, key);
    const no =
      kind === 'member'
        ? memberMisfit(engine, q, word)
        : kind === 'valuetype'
          ? memberMeant(engine, q)
          : undefined;
    if (no) out.push({ at, word: key, kind, ...no });
    if (!word?.needs) continue;
    for (const said of of) {
      const tag = lacks(engine, word, said, { holds, adverb });
      if (!tag) continue;
      const lacked = tag.split(' or ');
      const gives = defs.words
        .filter((w) => w.kind === 'adverb' && !bare && w.supplies && lacked.includes(w.supplies))
        .map((w) => w.key);
      // An order of another kind it does have: a date is before or after another, never less than it.
      const carries = carried(engine, said) ?? [];
      const fit = word.tags?.includes('order')
        ? defs.words
            .filter(
              (w) =>
                w.tags?.includes('order') &&
                w !== word &&
                needTags(w.needs).some((t) => t !== 'sized' && carries.includes(t)),
            )
            .map((w) => w.key)
        : [];
      const written = said.is === 'value' ? (said.written ?? '') : '';
      // What is asked of a thing is asked of the thing a part is read from.
      const of = named(
        said.is === 'value' && said.owner && defs.tags?.[lacked[0]]?.of !== 'value'
          ? said.owner
          : agreed(defs, said),
      );
      out.push({
        at,
        word: word.key,
        kind,
        tag,
        of,
        message: `"${word.key}" needs the tag ${tag}, which ${of} does not carry${
          fit.length
            ? `; what orders it is ${fit.join(' or ')}`
            : gives.length
              ? `; ${gives.join(' or ')} gives it one (${gives[0]} ${word.key})`
              : right?.orThing
                ? `; an element is named with its type (${word.key} the ${JSON.stringify(written)} Element)`
                : ''
        }`,
      });
    }
  }
  return out;
}

type NoFit = Pick<Misfit, 'tag' | 'of' | 'message'>;

/** Why a member does not fit where it stands: what it is read off has none, or it is written or changed as it cannot be. */
function memberMisfit(engine: Engine, q: Asked, word: WordDef | undefined): NoFit | undefined {
  const { key } = q;
  const no = (of: string, message: string): NoFit => ({ tag: '', of, message });
  if (q.changedBy !== undefined) {
    const [holder] = q.of;
    const of = holder?.is === 'thing' ? holder.type : undefined;
    const own = of === undefined ? undefined : word?.held?.changesOf?.[of];
    const changes = own ?? word?.held?.changes;
    return changes?.includes(q.changedBy)
      ? undefined
      : no(
          `the member ${key}`,
          changes?.length
            ? `a step may ${changes.join(' or ')} ${own ? `the ${of}'s ${key}` : withArticle(key)}, not ${q.changedBy} it`
            : `${withArticle(key)} is read, never changed: "${q.changedBy}" acts on the thing itself`,
        );
  }
  if (q.alone && !word?.held?.alone)
    return no('nothing named', `"${key}" is a member: the line says whose it is (the "…" Element's ${key})`);
  for (const said of q.of) {
    const has = membersOf(engine, said);
    if (has && !(key in has)) {
      const names = Object.keys(has);
      return no(
        named(said),
        `${named(said)} has no member ${key}${names.length ? ` (it has ${names.join(', ')})` : ''}`,
      );
    }
  }
  if (word && !!word.held?.named !== !!q.named)
    return no(
      `the member ${key}`,
      word.held?.named
        ? `which ${key} is not said: its name goes in front, in quotes ("…" ${key})`
        : `"${key}" takes no name in front of it`,
    );
  return undefined;
}

/** A value type right after what has a member by that name: the member is meant, and takes its possessive. */
function memberMeant(engine: Engine, q: Asked): NoFit | undefined {
  for (const said of q.of) {
    if (!(q.key in (membersOf(engine, said) ?? {}))) continue;
    const of = named(said);
    return {
      tag: '',
      of,
      message: `${q.key} is a member of ${of}, and is read with a possessive ('s ${q.key})`,
    };
  }
  return undefined;
}

/** A word that says nothing where it stands: nothing gives it a meaning there. */
export interface Unmeant {
  at: number;
  kind: string;
  word: string;
  message: string;
  /** What may give it one, for the refusal's possible cause. */
  cause: string;
}

/**
 * The first word of a reading that nothing gives a meaning where it stands, asked of whoever knows
 * what the words mean (`Engine.meansNothing`): a line that holds one says less than it is written to
 * say, so it is refused like a word that does not fit. The grammar alone knows no meanings and
 * takes every word it has as meaning something.
 */
export function unmeant(engine: Engine, reading: Reading | Reading[]): Unmeant | undefined {
  if (!engine.meansNothing) return undefined;
  for (const q of asked(engine, reading)) {
    // The same word was asked of what stands on its left.
    if (q.right) continue;
    const no = engine.meansNothing(q);
    if (no) return { at: q.at, kind: q.kind, word: q.key, ...no };
  }
  return undefined;
}

/** A word's need in words: `the tag draggable`, or one for each thing it may hold. */
export function needsText(needs: string | Needs): string {
  if (typeof needs === 'string') return `the tag ${needs}`;
  return Object.entries(needs)
    .map(([holds, tag]) => `the tag ${tag} when it holds a ${holds}`)
    .join(', ');
}

/** What a verb's step gives back, in words: its shape and, for a record, its fields. */
export function givesText(gives: NonNullable<WordDef['gives']>): string {
  return gives.fields?.length ? `${gives.shape} (${gives.fields.join(', ')})` : gives.shape;
}
