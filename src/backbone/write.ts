// The one writer: a reading written back as a line, from the grammar's own templates.
//
// A node is written by filling its template's pattern with its children: each fixed word as it
// stands, each slot with the child the reading names there, each word in the form its slot takes,
// and each run (a noun and what describes it) by the same rules of attaching that read it. A node
// the reading kept as read is written as it was read (the line's own text for it), so an unedited
// reading gives its line exactly and an edited one gives the grammar's wording around what was kept.
// Every line it writes is read back, and must give the same reading: a reading the grammar has no
// wording for is said so, never written another way.
import { PbError } from '../registry/index.ts';
import { endAt, type Engine, filledIn, type Reading, type ReadingNode, read, show } from './engine.ts';
import type { TemplateDef } from './language.ts';
import type { Production } from './lr.ts';
import { slotWritten } from './slots.ts';

type N = ReadingNode;
type Value = Reading | Reading[] | string | number;

const isNode = (v: unknown): v is N =>
  !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as N).is === 'string';
const baseOf = (is: string): string => is.split('/')[0];
const tagOf = (is: string): string | undefined => is.split('/')[1];
const isLiteral = (sym: string): boolean => sym.startsWith("'") && sym.endsWith("'") && sym.length > 1;
const JOINER = /^(,?)([a-z]+)~/;
/** Names a reading keeps for itself; a template never fills them. */
const OWN = new Set(['is', 'at']);

/** A reading on one line with its parts in a fixed order: two readings that say the same are equal. */
function canon(r: Value): string {
  if (Array.isArray(r)) return `[${r.map((x) => canon(x as Value)).join(' ')}]`;
  if (!isNode(r)) return String(r);
  const parts = Object.keys(r)
    .filter((k) => !OWN.has(k))
    .sort()
    .map((k) => `${k}=${canon(r[k] as Value)}`);
  return parts.length ? `${r.is}(${parts.join(' ')})` : r.is;
}

/** Where a node's text ends in its line, the nodes inside it included. */
export function readingEnd(n: Value): number | undefined {
  if (Array.isArray(n)) {
    const ends = n.map(readingEnd).filter((e): e is number => e !== undefined);
    return ends.length ? Math.max(...ends) : undefined;
  }
  if (!isNode(n)) return undefined;
  let end = endAt(n);
  for (const [k, v] of Object.entries(n)) {
    if (OWN.has(k)) continue;
    const e = readingEnd(v as Value);
    if (e !== undefined && (end === undefined || e > end)) end = e;
  }
  return end;
}

/** The text a node of a reading stands for in the line it was read from. */
function textOf(node: Reading, line: string): string {
  if (!isNode(node)) return String(node);
  return line.slice(node.at, readingEnd(node) ?? line.length).trim();
}

interface Index {
  byLhs: Map<string, Production[]>;
  meta: Engine['compiled']['meta'];
  templates: Map<string, TemplateDef>;
  /** A word class terminal (`verb.base!`) → a word's key → its written forms, the form itself first. */
  terms: Map<string, Map<string, string[]>>;
  /** A type's key → its written form, by role (`one`, `many`). */
  types: Map<string, Map<string, string>>;
  /** A member's key → its written form, by role. */
  members: Map<string, Map<string, string>>;
  /** The written words that name several things and end in s: a possessive after one is the quote mark alone. */
  plurals: Set<string>;
  /** What a role of a kind adds to the reading of its piece (`number: many`). */
  roleSets: Engine['roleSets'];
  sample: (sym: string) => string;
  /** The left side of every production of a template: what a node of it is written as. */
  lhsOf: Map<string, string[]>;
  /** A word class terminal and a form of it said of several things (`are`, `do`, `them`). */
  many: Set<string>;
  /** A word's form and the other form it takes before a vowel (`a`, `an`). */
  vowel: Map<string, string>;
  /** Whether a template's words agree with what they are said of, by template. */
  agreeing: Map<string, boolean>;
}

const INDEX = new WeakMap<Engine, Index>();

function indexOf(engine: Engine): Index {
  const have = INDEX.get(engine);
  if (have) return have;
  const { compiled } = engine;
  const byLhs = new Map<string, Production[]>();
  const lhsOf = new Map<string, string[]>();
  for (const p of compiled.productions) {
    byLhs.set(p.lhs, [...(byLhs.get(p.lhs) ?? []), p]);
    const t = compiled.meta.get(p.id)?.template;
    if (t && !(lhsOf.get(t) ?? []).includes(p.lhs)) lhsOf.set(t, [...(lhsOf.get(t) ?? []), p.lhs]);
  }
  const alias = new Set(compiled.forms.filter((f) => f.alias).map((f) => `${f.key}|${f.role}|${f.text}`));
  const terms = new Map<string, Map<string, string[]>>();
  const add = (term: string, key: string, text: string, own: boolean) => {
    const by = terms.get(term) ?? new Map<string, string[]>();
    const list = by.get(key) ?? [];
    if (!list.includes(text)) own ? list.unshift(text) : list.push(text);
    by.set(key, list);
    terms.set(term, by);
  };
  for (const [text, e] of compiled.lexicon)
    if (e.info) add(e.term, e.info.key, text, !alias.has(`${e.info.key}|${e.info.role}|${text}`));
  const manyForm = new Set(
    compiled.forms.filter((f) => f.tags?.includes('many')).map((f) => `${f.key}|${f.role}|${f.text}`),
  );
  const many = new Set<string>();
  for (const [text, e] of compiled.lexicon)
    if (e.info && manyForm.has(`${e.info.key}|${e.info.role}|${text}`)) many.add(`${e.term}|${text}`);
  const types = new Map<string, Map<string, string>>();
  for (const [text, e] of compiled.capitals) {
    if (!e.info) continue;
    if (e.term !== 'TYPE') {
      add(e.term, e.info.key, text, !alias.has(`${e.info.key}|${e.info.role}|${text}`));
      continue;
    }
    const by = types.get(e.info.key) ?? new Map<string, string>();
    const own = !alias.has(`${e.info.key}|${e.info.role}|${text}`);
    if (own || !by.has(e.info.role)) by.set(e.info.role, text);
    types.set(e.info.key, by);
  }
  const members = new Map<string, Map<string, string>>();
  for (const [text, e] of compiled.members)
    if (e.info) members.set(e.info.key, (members.get(e.info.key) ?? new Map()).set(e.info.role, text));
  const idx: Index = {
    byLhs,
    members,
    plurals: new Set(
      compiled.forms
        .filter((f) => f.role === 'many' && f.text.endsWith('s') && f.key !== f.text)
        .map((f) => f.text),
    ),
    meta: compiled.meta,
    templates: engine.templates,
    terms,
    types,
    roleSets: engine.roleSets,
    sample: compiled.sample,
    lhsOf,
    many,
    agreeing: new Map(),
    vowel: new Map(
      compiled.forms
        .filter((f) => f.alias && f.tags?.includes('before a vowel'))
        .flatMap((f) => {
          const own = compiled.forms.find((x) => x.key === f.key && x.role === f.role && !x.alias);
          return own ? [[own.text, f.text] as [string, string]] : [];
        }),
    ),
  };
  INDEX.set(engine, idx);
  return idx;
}

/** The marks that stand against what comes before or after them, with no space. */
function joinTokens(tokens: string[], { vowel, plurals }: Index): string {
  const before = new Map([...vowel].map(([own, other]) => [other, own]));
  let out = '';
  for (const [i, given] of tokens.entries()) {
    let t = given;
    // A word with a form before a vowel takes the form the next word asks for (`an "is required" error`).
    const next = tokens[i + 1]?.replace(/^["'/]+/, '') ?? '';
    if (vowel.has(t) && /^[aeiou]/i.test(next)) t = vowel.get(t) as string;
    else if (before.has(t) && !/^[aeiou]/i.test(next)) t = before.get(t) as string;
    if (!t) continue;
    if (!out) out = t;
    // The mark that closes a slot is the possessive's too.
    else if (t === "'s") out += slotWritten(tokens[i - 1]) ? 's' : plurals.has(tokens[i - 1]) ? "'" : t;
    else if (/^[,.:;)]/.test(t) || out.endsWith('(')) out += t;
    else out += ` ${t}`;
  }
  return out;
}

/** A noun whose filters wait to be written as links of the run that holds it. */
interface Deferred {
  noun: N;
  filters: Reading[];
  join?: string;
  /** How many of the noun's filters stand before these. */
  after?: number;
}

/** What one fill of a node used up, so that the node is written whole and nothing twice. */
interface Fill {
  tokens: string[];
  used: Set<string>;
}

class Writer {
  readonly ix: Index;
  readonly kept: Map<string, string>;
  /** The words that fill a slot of the line a node was read from, each with the slot (`slotKey`). */
  readonly slots: Map<string, string>;
  /** The productions tried for one symbol and value, so that a path that leads back to itself stops. */
  readonly active = new Set<string>();
  /** For each run being written, the nouns whose filters wait to be written after them. */
  readonly frames: Deferred[][] = [];
  /** The noun the last `that` described. */
  thatOf: N | undefined;
  /** What the words being written are said of: several things, a number other than 1. */
  many = false;
  /** A named actor does the step: its verb takes the form after a name. */
  named = false;
  constructor(engine: Engine, kept = new Map<string, string>(), slots = new Map<string, string>()) {
    this.ix = indexOf(engine);
    this.kept = kept;
    this.slots = slots;
  }

  /**
   * A node kept as it was read: its own text. Not a node whose words agree with what they are said
   * of (`is`, `contains`, `clicks`): what it is said of may have changed, so it is written again.
   */
  keptText(v: Value): string | undefined {
    if (!isNode(v) || this.agrees_(v)) return undefined;
    return this.kept.get(`${canon(v)}@${v.at}`);
  }

  /** Whether a node holds words that agree with what they are said of, itself or inside it. */
  agrees_(v: Value): boolean {
    if (Array.isArray(v)) return v.some((x) => this.agrees_(x as Value));
    if (!isNode(v)) return false;
    if (this.agreeing(baseOf(v.is))) return true;
    return Object.entries(v).some(([k, x]) => !OWN.has(k) && this.agrees_(x as Value));
  }

  /** Whether a template's words take a form by what they are said of. */
  agreeing(template: string): boolean {
    const have = this.ix.agreeing.get(template);
    if (have !== undefined) return have;
    let out = false;
    for (const ps of this.ix.byLhs.values())
      for (const p of ps) {
        const m = this.ix.meta.get(p.id);
        if (m?.template !== template) continue;
        for (const [i, sym] of p.rhs.entries()) {
          if (/^[a-z]+\.(one|many|s|base)\b/.test(sym)) out = true;
          // A word the reading leaves out that has a form for several things (`is`, `are`).
          const term =
            !m.labels[i] &&
            this.ix.byLhs.get(sym)?.find((x) => this.ix.meta.get(x.id)?.shape === 'class')?.rhs[0];
          if (term && [...this.ix.many].some((k) => k.startsWith(`${term}|`))) out = true;
        }
      }
    this.ix.agreeing.set(template, out);
    return out;
  }

  /** The words a symbol stands for, written for a value of the reading. */
  gen(sym: string, v: Value | undefined, owner?: N): string[] | undefined {
    if (isLiteral(sym)) return [sym.slice(1, -1)];
    const j = JOINER.exec(sym);
    if (j) {
      if (v !== undefined && v !== j[2]) return undefined;
      return j[1] ? [',', j[2]] : [j[2]];
    }
    if (v === undefined) return undefined;
    if (sym === 'TYPE') {
      if (typeof v !== 'string') return undefined;
      const role = owner?.number === 'many' ? 'many' : 'one';
      const t = this.ix.types.get(v)?.get(role);
      return t === undefined ? undefined : [t];
    }
    if (sym === 'MEMBER') {
      if (typeof v !== 'string') return undefined;
      const by = this.ix.members.get(v);
      const t = by?.get(owner?.number === 'many' ? 'many' : 'one') ?? by?.values().next().value;
      return t === undefined ? undefined : [t];
    }
    if (sym === 'COUNTOF') return typeof v === 'string' ? [`${v} of`] : undefined;
    if (/^[A-Z]+$/.test(sym) && !this.ix.byLhs.has(sym)) return typeof v === 'string' ? [v] : undefined;
    if (sym.endsWith('!')) {
      if (typeof v !== 'string') return undefined;
      const t = this.ix.terms.get(sym)?.get(v)?.[0];
      return t === undefined ? undefined : [t];
    }
    const kept = this.keptText(v);
    // The forms that agree with what they are said of come first (`are` after `Rows`, `clicks` after
    // a named actor, `seconds` after 5); any order reads the same.
    const ps = [...(this.ix.byLhs.get(sym) ?? [])].sort((a, b) => this.agrees(b, v) - this.agrees(a, v));
    for (const p of ps) {
      const key = `${p.id}|${isNode(v) ? `${canon(v)}@${v.at}` : JSON.stringify(v)}`;
      if (this.active.has(key)) continue;
      this.active.add(key);
      const frame = this.frames.at(-1);
      const mark = frame?.length ?? 0;
      try {
        const out = this.production(p, v, owner);
        if (out) return kept !== undefined && isNode(v) && this.ownsWhole(p, v) ? [kept] : out;
        if (frame) frame.length = mark;
      } finally {
        this.active.delete(key);
      }
    }
    return undefined;
  }

  /** A production that builds the node itself, not one that passes it on to a part. */
  ownsWhole(p: Production, v: N): boolean {
    const m = this.ix.meta.get(p.id);
    if (!m) return false;
    if (m.shape === 'pass' || m.shape === 'class') return false;
    const t = m.template ? this.ix.templates.get(m.template) : undefined;
    if (t?.run) return true;
    return !!m.template && baseOf(v.is) === m.template;
  }

  production(p: Production, v: Value, owner?: N): string[] | undefined {
    const m = this.ix.meta.get(p.id);
    if (!m) return undefined;
    const t = m.template ? this.ix.templates.get(m.template) : undefined;
    switch (m.shape) {
      case 'word':
        return m.word?.key === v ? p.rhs.map((s) => s.slice(1, -1)) : undefined;
      case 'class':
        return this.gen(p.rhs[0], v, owner);
      case 'pass':
        return this.pass(p, m.labels, v, owner);
      case 'list':
        return this.list(p, v);
      case 'seq':
        return this.seq(p, m.labels, v, t);
      default:
        if (t?.run) return this.run(p, m.labels, v, t);
        if (!isNode(v) || baseOf(v.is) !== m.template || tagOf(v.is) !== m.tag) return undefined;
        return this.plain(p, v);
    }
  }

  /** A production that passes its one part's reading on. */
  pass(p: Production, labels: (string | null)[], v: Value, owner?: N): string[] | undefined {
    const out: string[] = [];
    let passed = false;
    for (const [i, sym] of p.rhs.entries()) {
      if (isLiteral(sym)) out.push(sym.slice(1, -1));
      else if (labels[i] && !passed) {
        const got = this.gen(sym, v, owner);
        if (!got) return undefined;
        out.push(...got);
        passed = true;
      } else out.push(...this.sample(sym));
    }
    return passed ? out : undefined;
  }

  /** A part the reading leaves out: any words that stand there read the same. */
  sample(sym: string): string[] {
    // A word the reading leaves out (`is`, `does`): the form that agrees.
    const term = (this.ix.byLhs.get(sym) ?? []).find((p) => this.ix.meta.get(p.id)?.shape === 'class')
      ?.rhs[0];
    if (term) {
      const forms = [...(this.ix.terms.get(term)?.values() ?? [])].flat();
      const many = forms.find((f) => this.ix.many.has(`${term}|${f}`));
      if (this.many && many) return [many];
      const one = forms.find((f) => !this.ix.many.has(`${term}|${f}`));
      if (one) return [one];
    }
    const s = this.ix.sample(sym);
    return s ? [s] : [];
  }

  /** How well a production's words agree with the number and the actor written before it. */
  agrees(p: Production, v: Value): number {
    let score = 0;
    let many = this.many;
    let named = this.named;
    // A number or an actor written in the same piece decides for what follows it (`5 seconds`,
    // `User "Bob" verifies`).
    const labels = this.ix.meta.get(p.id)?.labels ?? [];
    for (const [i, sym] of p.rhs.entries()) {
      const l = labels[i];
      if (!l || !isNode(v)) continue;
      const x = v[l];
      if (sym === 'NUMBER' && typeof x === 'string') many = x !== '1';
      // A count inside a part written before (`the last 5 seconds`).
      if (isNode(x) && typeof x.count === 'string') many = x.count !== '1';
      if (l === 'actor' && isNode(x)) named = baseOf((x as N).is) !== 'actor.self';
    }
    for (const sym of p.rhs) {
      const role = /^[a-z]+\.([a-z]+)/.exec(sym)?.[1];
      if (role === 'many') score += many ? 2 : -1;
      else if (role === 'one') score += many ? -1 : 0;
      else if (role === 's') score += named ? 2 : -1;
      else if (role === 'base') score += named ? -1 : 0;
    }
    return score;
  }

  /** A list: `A and B and C`, its items joined by its one joiner. */
  list(p: Production, v: Value): string[] | undefined {
    if (!isNode(v) || !Array.isArray(v.items) || typeof v.join !== 'string') return undefined;
    const m = this.ix.meta.get(p.id);
    if (!m || (m.template && baseOf(v.is) !== m.template)) return undefined;
    const items = v.items as Reading[];
    const [first, join, last] = p.rhs;
    let head: string[] | undefined;
    if (first === p.lhs) {
      if (items.length < 3) return undefined;
      head = this.gen(p.lhs, { ...v, items: items.slice(0, -1) } as N);
    } else {
      if (items.length !== 2) return undefined;
      head = this.gen(first, items[0]);
    }
    const mid = head && this.gen(join, v.join);
    const tail = mid && this.gen(last, items[items.length - 1]);
    return tail ? [...(head as string[]), ...(mid as string[]), ...tail] : undefined;
  }

  /** A sequence: its parts in order, the earlier ones read as the sequence itself. */
  seq(p: Production, labels: (string | null)[], v: Value, t?: TemplateDef): string[] | undefined {
    const takes = p.rhs.filter((s, i) => !isLiteral(s) && labels[i] && !(i === 0 && s === p.lhs));
    const items =
      isNode(v) && t && baseOf(v.is) === t.id && Array.isArray(v.items) ? (v.items as Reading[]) : [v];
    if (p.rhs[0] !== p.lhs) {
      if (items.length !== 1) return undefined;
      return this.pass(p, labels, items[0]);
    }
    if (items.length <= takes.length) return undefined;
    const prefix = items.slice(0, items.length - takes.length);
    const out = this.gen(p.lhs, prefix.length === 1 ? prefix[0] : ({ ...(v as N), items: prefix } as N));
    if (!out) return undefined;
    let k = prefix.length;
    for (const [i, sym] of p.rhs.entries()) {
      if (i === 0) continue;
      if (isLiteral(sym)) out.push(sym.slice(1, -1));
      else if (labels[i]) {
        const got = this.gen(sym, items[k++]);
        if (!got) return undefined;
        out.push(...got);
      } else out.push(...this.sample(sym));
    }
    return out;
  }

  /** A template's own production: each part filled with the child the reading names there. */
  plain(p: Production, v: N): string[] | undefined {
    const used = new Set(['is', 'at']);
    // What describes a noun is written by the run that holds it, after the noun's own words.
    const frame = this.frames.at(-1);
    const filters = v.filters as Reading[] | undefined;
    if (filters?.length) {
      if (!frame) return undefined;
      used.add('filters').add('join');
    }
    const mark = frame?.length ?? 0;
    const f = this.fill(p, v, used);
    if (!f) return undefined;
    for (const k of Object.keys(v)) if (!f.used.has(k)) return undefined;
    if (filters?.length && frame)
      frame.splice(mark, 0, { noun: v, filters, ...(typeof v.join === 'string' ? { join: v.join } : {}) });
    return f.tokens;
  }

  fill(p: Production, v: N, used: Set<string>): Fill | undefined {
    const m = this.ix.meta.get(p.id);
    if (!m) return undefined;
    for (const [k, x] of Object.entries({ ...m.fixed, ...m.said })) {
      if (v[k] !== x) return undefined;
      used.add(k);
    }
    const at = new Map<string, number>();
    const tokens: string[] = [];
    const was = { many: this.many, named: this.named };
    try {
      return this.fillParts(p, m.labels, v, used, at, tokens);
    } finally {
      this.many = was.many;
      this.named = was.named;
    }
  }

  fillParts(
    p: Production,
    labels: (string | null)[],
    v: N,
    used: Set<string>,
    at: Map<string, number>,
    tokens: string[],
  ): Fill | undefined {
    for (const [i, sym] of p.rhs.entries()) {
      const label = labels[i];
      if (isLiteral(sym)) {
        tokens.push(sym.slice(1, -1));
        continue;
      }
      if (!label) {
        tokens.push(...this.sample(sym));
        continue;
      }
      const raw = v[label] as Value | undefined;
      const n = at.get(label) ?? 0;
      at.set(label, n + 1);
      const value = Array.isArray(raw) ? raw[n] : n === 0 ? raw : undefined;
      if (value === undefined) {
        // A part whose template is inline: its parts are this node's own.
        const inline = this.inline(sym, v, used);
        if (!inline) return undefined;
        tokens.push(...inline);
        continue;
      }
      const got = this.gen(sym, value, v);
      if (!got) return undefined;
      const slot = typeof value === 'string' ? this.slots.get(slotKey(v, value)) : undefined;
      tokens.push(...(slot === undefined ? got : [slot]));
      used.add(label);
      if ((sym === 'TYPE' || sym === 'MEMBER') && v.number === 'many') used.add('number');
      // What follows agrees with what was just written.
      if (label === 'subject') this.many = this.plural(value);
      if (sym === 'NUMBER' && typeof value === 'string') this.many = value !== '1';
      if (label === 'actor') this.named = isNode(value) && baseOf(value.is) !== 'actor.self';
    }
    for (const [label, n] of at)
      if (Array.isArray(v[label]) && (v[label] as Reading[]).length !== n) return undefined;
    return { tokens, used };
  }

  /** Whether a subject is several things: a noun written in its plural, or things joined by `and`. */
  plural(v: Value): boolean {
    if (!isNode(v)) return false;
    // A part read in its plural (`the Dropdown's options`, `their labels`) is several, and any other is
    // one (`their count`).
    const its = baseOf(v.is) === 'noun.its';
    if (its && !isNode(v.parts)) return v.number === 'many';
    if (!its && (v.number === 'many' || tagOf(v.is) === 'many')) return true;
    if (isNode(v.parts)) return (v.parts as N).number === 'many' || tagOf((v.parts as N).is) === 'many';
    // So many of a set (`none of the Rows`): as many as the set.
    if (baseOf(v.is) === 'noun.of') return this.plural(v.of as Value);
    return v.join === 'and' && Array.isArray(v.items) && v.items.length > 1;
  }

  /** The parts of an inline template, written from the node that holds them. */
  inline(sym: string, v: N, used: Set<string>): string[] | undefined {
    for (const p of this.ix.byLhs.get(sym) ?? []) {
      const m = this.ix.meta.get(p.id);
      const t = m?.template ? this.ix.templates.get(m.template) : undefined;
      if (!t?.inline) continue;
      const mine = new Set(used);
      const f = this.fill(p, v, mine);
      if (!f) continue;
      // Every part of the node the inline template could name is one this production wrote.
      if ([...this.labelsOf(t.id)].some((k) => v[k] !== undefined && !mine.has(k))) continue;
      for (const k of mine) used.add(k);
      return f.tokens;
    }
    return undefined;
  }

  /**
   * A run: a noun, then what describes it. Everything a noun inside the run is described by is a
   * link of the run, written right after what holds that noun, and attached by the rules that read
   * it: a link with nothing in front describes the nearest noun before it, one after `and` (or the
   * noun's own joiner) the first noun of the run, `and that` the noun of the `that` before it.
   */
  run(p: Production, labels: (string | null)[], v: Value, t: TemplateDef): string[] | undefined {
    const has = (l: string) => labels.includes(l);
    // A value or a word: the head alone.
    if (!isNode(v)) return t.implied || has('links') ? undefined : this.pass(p, labels, v);
    if (t.implied && (baseOf(v.is) !== t.id || !isNode(v.head))) return undefined;
    const head = (t.implied ? v.head : v) as N;
    const frame: Deferred[] = [];
    this.frames.push(frame);
    try {
      const out: string[] = [];
      const used = new Set(['is', 'at', 'head']);
      const nouns: N[] = [];
      let rest: Deferred | undefined;
      for (const [i, sym] of p.rhs.entries()) {
        const l = labels[i];
        if (isLiteral(sym)) out.push(sym.slice(1, -1));
        else if (l === 'head') {
          const got = this.gen(sym, v);
          if (!got) return undefined;
          out.push(...got);
          nouns.push(...this.nounsOf(v));
        } else if (l === 'first') {
          // An implied noun: its first filter stands with nothing before it, and describes it.
          const filters = (head.filters as Reading[] | undefined) ?? [];
          if (!filters.length) return undefined;
          nouns.push(head);
          const got = this.gen(sym, filters[0]);
          if (!got) return undefined;
          out.push(...got);
          nouns.push(...this.nounsOf(filters[0]));
          rest = {
            noun: head,
            filters: filters.slice(1),
            after: 1,
            ...(typeof head.join === 'string' ? { join: head.join } : {}),
          };
        } else if (l === 'links') {
          const queue = rest ? [rest, ...frame.splice(0)] : frame.splice(0);
          if (!queue.length) return undefined;
          const got = this.emit(queue, nouns, frame);
          if (!got) return undefined;
          out.push(...got);
        } else if (l) {
          if (v[l] === undefined) return undefined;
          const got = this.gen(sym, v[l] as Value);
          if (!got) return undefined;
          out.push(...got);
          used.add(l);
        }
      }
      // What describes a noun of this run is written by this run, or the run is not this production.
      if (frame.length || (rest?.filters.length && !has('links'))) return undefined;
      if (t.implied) for (const k of Object.keys(v)) if (!used.has(k)) return undefined;
      return out;
    } finally {
      this.frames.pop();
    }
  }

  /** The links for nouns whose filters wait to be written, each right after the noun's own words. */
  emit(queue: Deferred[], nouns: N[], frame: Deferred[]): string[] | undefined {
    const out: string[] = [];
    for (const d of queue) {
      for (const [i, f] of d.filters.entries()) {
        const nearest = nouns[nouns.length - 1];
        const ways: { id: string; join?: string }[] = [];
        // A noun's joiner stands before each of its filters but the first.
        const joined = !!d.join && i + (d.after ?? 0) > 0;
        if (nearest === d.noun && !joined) ways.push({ id: 'link.next' }, { id: 'link.that' });
        if (nouns[0] === d.noun && i + (d.after ?? 0) > 0)
          ways.push({ id: 'link.and', join: d.join ?? 'and' });
        if (this.thatOf === d.noun && i + (d.after ?? 0) > 0)
          ways.push({ id: 'link.andthat', join: d.join ?? 'and' });
        let got: string[] | undefined;
        let way: { id: string; join?: string } | undefined;
        for (const w of ways) {
          const mark = frame.length;
          const node = { is: w.id, at: 0, what: f, ...(w.join ? { join: w.join } : {}) } as N;
          got = this.gen(this.lhsOf(w.id) ?? 'Link', node);
          if (got) {
            way = w;
            break;
          }
          frame.length = mark;
        }
        if (!got || !way) return undefined;
        out.push(...got);
        if (way.id === 'link.that' || way.id === 'link.andthat') this.thatOf = d.noun;
        nouns.push(...this.nounsOf(f));
        // The nouns this link holds, described in turn, right after it.
        const inner = frame.splice(0);
        if (inner.length) {
          const more = this.emit(inner, nouns, frame);
          if (!more) return undefined;
          out.push(...more);
        }
      }
    }
    return out;
  }

  /** The nouns a reading holds, in the order written, without looking inside a noun. */
  nounsOf(r: Value): N[] {
    if (Array.isArray(r)) return r.flatMap((x) => this.nounsOf(x as Value));
    if (!isNode(r)) return [];
    if (this.ix.templates.get(baseOf(r.is))?.opens) return [r];
    return Object.entries(r)
      .filter(([k]) => !OWN.has(k) && k !== 'filters')
      .flatMap(([, x]) => this.nounsOf(x as Value));
  }

  /** Every part a template's productions name. */
  labelsOf(template: string): Set<string> {
    const out = new Set<string>();
    for (const ps of this.ix.byLhs.values())
      for (const p of ps) {
        const m = this.ix.meta.get(p.id);
        if (m?.template === template) for (const l of m.labels) if (l) out.add(l);
      }
    return out;
  }

  lhsOf(template: string): string | undefined {
    return this.ix.lhsOf.get(template)?.[0];
  }

  /** Whether a reading holds a noun (a node a filter after it would attach to). */
  hasNoun(r: Value): boolean {
    if (Array.isArray(r)) return r.some((x) => this.hasNoun(x as Value));
    if (!isNode(r)) return false;
    if (this.ix.templates.get(baseOf(r.is))?.opens) return true;
    return Object.entries(r).some(([k, x]) => !OWN.has(k) && this.hasNoun(x as Value));
  }
}

/** A word of a node, as the slot it fills is looked up by. */
const slotKey = (n: N, word: string): string => `${baseOf(n.is)}@${n.at}|${word}`;

/** Every node of a reading, with the text it stood for in its line, and its words that fill a slot. */
function keptNodes(
  reading: Reading,
  line: string,
  into: Map<string, string>,
  slots: Map<string, string>,
): void {
  const visit = (v: Value): void => {
    if (Array.isArray(v)) {
      for (const x of v) visit(x as Value);
      return;
    }
    if (!isNode(v)) return;
    into.set(`${canon(v)}@${v.at}`, textOf(v, line));
    for (const [word, slot] of Object.entries(filledIn(v) ?? {})) slots.set(slotKey(v, word), slot);
    for (const [k, x] of Object.entries(v)) if (!OWN.has(k)) visit(x as Value);
  };
  visit(reading);
}

/** What a reading's template makes: the symbols a node of it is written as. */
function makesOf(engine: Engine, node: Reading): string[] {
  if (!isNode(node)) return [engine.compiled.start];
  const ix = indexOf(engine);
  const own = ix.lhsOf.get(baseOf(node.is)) ?? [];
  // A noun with filters is written by a run that holds it, its filters as the run's links.
  if (!node.filters) return own;
  const runs = [...engine.templates.values()].filter((t) => t.run).flatMap((t) => ix.lhsOf.get(t.id) ?? []);
  return [...own, ...runs.filter((s) => !own.includes(s))];
}

/** A reading and the line it was read from: what a writer keeps of it is the line's own text. */
export interface Source {
  line: string;
  reading: Reading;
}

/**
 * A reading written back as a line. Given the readings it was made from and their lines, every node
 * still as read is written as its line had it, so an unedited reading gives its line exactly, and an
 * edited one keeps the words of each part that was not edited. The line is read back and must give
 * the same reading.
 */
export function writeReading(engine: Engine, reading: Reading, from: Source[] = []): string {
  const want = canon(reading);
  for (const f of from) if (canon(f.reading) === want) return f.line;
  const kept = new Map<string, string>();
  const slots = new Map<string, string>();
  for (const f of from) keptNodes(f.reading, f.line, kept, slots);
  for (const keep of from.length ? [kept, new Map<string, string>()] : [kept]) {
    const tokens = new Writer(engine, keep, slots).gen(engine.compiled.start, reading);
    if (!tokens) continue;
    const line = joinTokens(tokens, indexOf(engine));
    const back = read(engine, line, { hints: false });
    if (back.ok && canon(back.reading) === want) return line;
  }
  throw new PbError('E_UNSUPPORTED', `${show(reading)} has no wording in the grammar`, {
    possibleCause: 'this may be because the reading was edited into a shape no line reads as',
  });
}

/**
 * One piece of a reading written in the grammar's wording, filled from its template (what a step's
 * message quotes). Not read back: a piece reads only in its place.
 */
export function writeNode(engine: Engine, node: Reading): string {
  const w = new Writer(engine);
  for (const sym of makesOf(engine, node)) {
    const tokens = w.gen(sym, node);
    if (tokens) return joinTokens(tokens, indexOf(engine));
  }
  throw new PbError('E_UNSUPPORTED', `${show(node)} has no wording in the grammar`);
}
