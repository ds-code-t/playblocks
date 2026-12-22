// Does a word fit where it stands: the one answer, asked of a reading and of nothing else.
//
// A word may need a tag (`needs`), and what it needs it of is what it is said of: a verb, the thing
// it acts on (a value it acts on, such as a cookie, is no thing: nothing is asked of it); a state,
// the thing or value it is claimed of; a comparing word, what stands on its left, and a value on its
// right where it asks something of a value; a value type, the thing it is read from; an adverb, the
// word it stands before, by that word's own tags. A tag is a thing's or a value's (`TagDef.of`), and
// each side stands for the other where the word asks for it: a thing compared by a word that asks
// something of a value stands for the value read from it, and a part of a thing (`the "Email" Textbox
// label`) stands for its thing where a word asks something of a thing. An element type and a value type carry tags (a variant its parent's too). Where
// the tag is missing the line is refused, by the reader, the menus and the agents' tools alike: all
// of them ask here. Three things are not known until a step runs, and nothing is said of them: a
// bare reference (`it`, `{{row}}`), a type that only says where a thing sits (the Parent of a
// thing), and a thing compared as a value (its text may be a number or not).
//
// And does a word say anything where it stands: a project may add a word and give it no meaning, or
// one only of some things. What the words mean is not the grammar's to know, so that is asked of
// whoever does, over the same walk of the reading.
import { hasReference, isReference } from '../template/index.ts';
import type { Engine, Reading, ReadingNode } from './engine.ts';
import { type Definitions, type Needs, needTags, type WordDef } from './language.ts';

/** What a word is said of. */
export type SaidOf =
  /** A thing named by its element type. */
  | { is: 'thing'; type: string }
  /**
   * A value: its value type when one is named, its writing when it is written out, and the thing it
   * is a part of when it is read off one (`the "Email" Textbox label`).
   */
  | { is: 'value'; type?: string; written?: string; owner?: SaidOf }
  /** A word (an adverb's verb). */
  | { is: 'word'; kind: string; key: string }
  /** Known only when the step runs. */
  | { is: 'unknown' };

/** A word that does not fit: where it stands, the tag missing, and what lacks it, in words. */
export interface Misfit {
  at: number;
  word: string;
  kind: string;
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
  defs.words.find((w) => w.kind === kind && w.key === key);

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
function carried(engine: Engine, said: SaidOf): string[] | undefined {
  const { defs } = engine;
  const lib = defs.tags ?? {};
  const open = (tags: string[]) => tags.some((t) => lib[t]?.open);
  if (said.is === 'unknown') return undefined;
  if (said.is === 'word') return tagsOf(defs, wordOf(defs, said.kind, said.key));
  if (said.is === 'thing') {
    const word = wordOf(defs, 'type', said.type);
    // A name no definition has is the fallback type's.
    const tags = word ? tagsOf(defs, word) : engine.openNames ? (engine.openTags ?? []) : undefined;
    return !tags || open(tags) ? undefined : tags;
  }
  if (said.type !== undefined) {
    const word = wordOf(defs, 'valuetype', said.type);
    const tags = word ? tagsOf(defs, word) : undefined;
    return !tags || open(tags) ? undefined : tags;
  }
  // A written value with no type named is one of the root value type, and of each value type the
  // writing is wholly a value of (the engine's recogniser says which; without one only the root's
  // tags are known, so nothing is said of the others). A reference inside it is filled when the
  // step runs.
  if (said.written === undefined || hasReference(said.written)) return undefined;
  const types = [defs.roots.value, ...(engine.valueTypesOf?.(said.written) ?? [])];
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
  said: SaidOf,
  opts: { holds?: 'thing' | 'value'; adverb?: string } = {},
): string | undefined {
  const need = needOf(word, opts.holds);
  if (!need.length) return undefined;
  const { defs } = engine;
  const given = opts.adverb ? wordOf(defs, 'adverb', opts.adverb)?.supplies : undefined;
  if (given && need.includes(given)) return undefined;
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

/** The value type the parts after a thing or a value name: the last one's, when it names one. */
function partType(parts: unknown): string | undefined {
  const list =
    isNode(parts) && Array.isArray(parts.items) ? parts.items : Array.isArray(parts) ? parts : [parts];
  const last = list[list.length - 1];
  return isNode(last) && typeof last.type === 'string' ? last.type : undefined;
}

/** What each piece a word may be said of is: a thing by its type, a value by its type or its writing. */
export function saidOf(r: unknown): SaidOf[] {
  if (typeof r === 'number') return [{ is: 'value', written: String(r) }];
  if (typeof r === 'string') {
    if (isReference(r)) return [{ is: 'unknown' }];
    return [{ is: 'value', written: unquote(r) }];
  }
  if (Array.isArray(r)) return r.flatMap(saidOf);
  if (!isNode(r)) return [{ is: 'unknown' }];
  if (Array.isArray(r.items)) return (r.items as unknown[]).flatMap(saidOf);
  switch (base(r)) {
    case 'noun.thing':
      return typeof r.type === 'string' ? [{ is: 'thing', type: r.type }] : [{ is: 'unknown' }];
    case 'noun.part': {
      const type = partType(r.parts);
      const owner = saidOf(r.of).find((s) => s.is === 'thing');
      return [type ? { is: 'value', type, ...(owner ? { owner } : {}) } : { is: 'unknown' }];
    }
    case 'lit.typed':
    case 'ref.typed': {
      const type = partType(r.parts);
      return [type ? { is: 'value', type } : { is: 'unknown' }];
    }
    case 'noun.value':
      return typeof r.type === 'string' ? [{ is: 'value', type: r.type }] : [{ is: 'unknown' }];
    case 'noun.group':
      return saidOf(r.group);
    case 'noun.of':
      return saidOf(r.of);
    case 'lit.within':
    case 'lit.about':
      return saidOf(r.value);
    default:
      return [{ is: 'unknown' }];
  }
}

const named = (said: SaidOf): string =>
  said.is === 'thing'
    ? `the ${said.type} type`
    : said.is === 'value'
      ? said.type
        ? `the value type ${said.type}`
        : `the value ${JSON.stringify(said.written ?? '')}`
      : said.is === 'word'
        ? `the ${said.kind} ${said.key}`
        : 'it';

/** What a word holds on its right: things, or values (a thing among them makes it things). */
function holdsOf(...objs: unknown[]): 'thing' | 'value' | undefined {
  const all = objs.flatMap(saidOf);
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
        of: saidOf(obj).filter((x) => x.is === 'value'),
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
      case '(first)':
        claim(c.what, of);
        return;
      case 'claim.state':
      case 'claim.state.where':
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
        ask('relation', c.word, c.at, of, { holds: holdsOf(c.obj), adverb: c.adverb });
        against('relation', c.word, c.at, [c.obj], { adverb: c.adverb });
        visit(c.obj);
        return;
      case 'span.claim':
      case 'span.filter':
        ask('relation', c.word, c.at, of, { holds: holdsOf(c.from, c.to), bare: true });
        against('relation', c.word, c.at, [c.from, c.to], { bare: true });
        visit(c.from);
        visit(c.to);
        return;
      case 'claimverb.claim':
      case 'claimverb.filter':
      case 'alone.claim':
      case 'alone.claim.where':
      case 'alone.filter':
        ask('claimverb', c.word, c.at, of, { holds: holdsOf(c.obj), adverb: c.adverb });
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
        const things = saidOf(actedOn(engine, r, word)).filter((x) => x.is !== 'value');
        ask('verb', word.key, r.at, things, { holds: 'thing', adverb: r.adverb });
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
    if (id === 'noun.part') {
      // A part read off a thing: the part's own need is asked of the thing.
      const parts =
        isNode(r.parts) && Array.isArray(r.parts.items) ? (r.parts.items as unknown[]) : [r.parts];
      for (const p of parts) if (isNode(p)) ask('valuetype', p.type, p.at, saidOf(r.of));
    }
    for (const [k, v] of Object.entries(r))
      if (k !== 'is' && k !== 'at' && k !== 'filters' && k !== 'states') visit(v);
  }
  visit(reading);
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Every word of a reading that does not fit what it is said of, in the order written. An empty list
 * is the grammar's yes: nothing here is refused later.
 */
export function misfits(engine: Engine, reading: Reading | Reading[]): Misfit[] {
  const { defs } = engine;
  const out: Misfit[] = [];
  for (const { at, kind, key, of, holds, adverb, bare, right } of asked(engine, reading)) {
    const word = wordOf(defs, kind, key);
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
        said.is === 'value' && said.owner && defs.tags?.[lacked[0]]?.of !== 'value' ? said.owner : said,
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
