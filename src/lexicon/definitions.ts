// Definition maps for the words of the grammar (AGENTS.md principle 22): every keyword is a
// definition with a shipped default that a type, a variant or a profile can override, with no
// exceptions. Kinds:
//
// - comparison modifiers, keyed by the adverb a step writes: small flows returning true or false,
//   chosen per comparison (`loosely contains "x"`); the default (`tidily`) is
//   whitespace-normalised and case-sensitive; PlayBlocks ships `numerically` (both sides read as
//   numbers), `loosely` (case not counted) and `precisely` and `literally` (no clean-up of spacing);
//   a profile can define more or change one;
// - coupling words over values (`containing`, `equaling`, `starting with`, ...), definable per what
//   they hold (text, a number, a regex), per type, variant and profile;
// - quantifiers (`every`, `any`, `no`): how the members tally in a check, and what an action acts on;
// - mode words (`ensure`, `verify`, `try`): what a step's failure does to its test (stop it, keep
//   going marked failed, or ignore it); a project's own mode word says which;
// - states (`archived`, `checked`): how a state shows, where a profile or a project says it its own
//   way; the shipped default of each is its row in the state table (src/element-types/states.ts).
// An override of a core word (every, any, no, ensure, verify, try) is reported by `coreOverrides`, so
// the run log and the Workbench note it: it changes every test that uses it.
//
// The core: plain functions and data, no pages (principle 21). The evaluator and the runner ask here.
import { PbError } from '../registry/index.ts';
import { compare, comparesValues } from './compare.ts';

/** Where a definition applies: a type, one of its variants, a profile; none is the global default. */
interface DefScope {
  type?: string;
  variant?: string;
  profile?: string;
}

/** What a coupling word holds on its right side (a redefinition may depend on what the word holds). */
export type Holds = 'text' | 'number' | 'regex' | 'element';

/** How a comparing adverb sees text: what it does to both sides before they are compared (src/lexicon/text.ts). */
export interface Sees {
  /** `any`: case is not counted. */
  case?: 'any';
  /** `raw`: the text as it comes, spacing not tidied and nothing normalised. */
  spacing?: 'raw';
  /** `letters`: only letters and digits count, in any case. */
  only?: 'letters';
  /** `letters`: text comes in an order, by its letters, as a dictionary orders it (case not counted). */
  order?: 'letters';
}

/**
 * A comparison modifier: does `have` meet `want` for this comparison word? `base` is the plain test.
 * `sees`: how it sees text, when it says so; both sides are seen that way before the function is
 * asked. A modifier with no `sees` (a project's function)
 * is given text tidied and decides by its function alone.
 */
export type Modifier = ((
  have: string,
  want: string,
  word: string,
  base: (have: string, want: string) => boolean,
) => boolean) & {
  sees?: Sees;
  /** The value type it reads both sides as (`numerically`: a number). */
  as?: string;
};

/** The comparison where a comparison names none and no setting chooses another. */
export const DEFAULT_MODIFIER = 'tidily';

/** A coupling word's own meaning over values; `like` the word of PlayBlocks' it means the same as. */
type Coupling = ((have: unknown, want: unknown) => boolean) & { like?: string };

/** A quantifier's meaning: how a check tallies (`passed` of `members`), and which items an action takes. */
interface QuantifierDef {
  check?(passed: number, members: number): boolean;
  act?<T>(items: T[]): T[];
}

/**
 * What a step's failure does to its test, each way in the words the editor shows: stop the test,
 * keep going marked failed, or ignore it (a step tried gives true or false). The runner has these
 * three ways; a mode word picks one.
 */
export const FAILURE_WAYS = {
  stop: 'stop the test',
  soft: 'keep going, marked failed',
  ignore: 'ignore it (true or false)',
} as const;
export type IfItFails = keyof typeof FAILURE_WAYS;

/** A mode word: what the failure of the step it stands in front of does (`verify`: keep going, marked failed). */
interface ModeDef {
  ifItFails: IfItFails;
}

/**
 * A state's meaning: how it shows, as a type's `states` part writes it: a CSS selector, a query, or
 * `builtin:<state>` for another state's shipped way.
 */
interface StateShows {
  shows: string;
}

interface Kinds {
  modifier: Modifier;
  coupling: Coupling;
  quantifier: QuantifierDef;
  mode: ModeDef;
  state: StateShows;
}
type Kind = keyof Kinds;

interface Entry<K extends Kind> {
  def: Kinds[K];
  scope: DefScope;
  holds?: Holds;
  from: string;
  shipped?: boolean;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const table = new Map<string, Entry<Kind>[]>();
/** The words a profile says anew, by what said so: nothing further out than that profile counts there. */
const anew = new Map<string, { profile: string; from: string }[]>();
const keyOf = (kind: Kind, word: string) => `${kind}:${norm(word)}`;

/** The core words: an override of one is always noted. */
const CORE_WORDS = ['every', 'any', 'no', 'ensure', 'verify', 'try'];

/**
 * Put a word's meaning in force over the shipped one. With no scope it replaces the global default;
 * with a type, variant or profile it applies only there. `holds` narrows a coupling word to what it
 * holds. A meaning comes from a word's definition (`defineMeaning`), never from a call of its own.
 */
function give<K extends Kind>(
  kind: K,
  word: string,
  def: Kinds[K],
  opts: DefScope & { holds?: Holds; from: string },
): void {
  const k = keyOf(kind, word);
  const scope: DefScope = {
    ...(opts.type ? { type: norm(opts.type) } : {}),
    ...(opts.variant ? { variant: norm(opts.variant) } : {}),
    ...(opts.profile ? { profile: norm(opts.profile) } : {}),
  };
  // A new definition at the same place replaces the project's earlier one; the shipped one stays.
  const list = (table.get(k) ?? []).filter(
    (e) => e.shipped || !(same(e.scope, scope) && e.holds === opts.holds),
  );
  list.push({
    def,
    scope,
    ...(opts.holds ? { holds: opts.holds } : {}),
    from: opts.from,
  } as Entry<Kind>);
  table.set(k, list);
}

const same = (a: DefScope, b: DefScope) =>
  a.type === b.type && a.variant === b.variant && a.profile === b.profile;

/**
 * A profile's definition of a word stands in the place of the ones outside it, whole: where the profile
 * is in force, what the project and the profiles further out say the word means does not count, whatever
 * type they say it for. What is left is what the profile itself says (`defineMeaning`), then PlayBlocks'.
 */
export function meansAnew(key: string, at: { profile: string; from: string }): void {
  const [kind, word] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  const k = keyOf(kind as Kind, word);
  anew.set(k, [...(anew.get(k) ?? []), { profile: norm(at.profile), from: at.from }]);
}

/** Remove the definitions one source gave (a definitions file read again drops what it no longer says). */
export function resetDefinitionsFrom(from: string): void {
  for (const [k, list] of anew)
    anew.set(
      k,
      list.filter((a) => a.from !== from),
    );
  for (const [k, list] of table)
    table.set(
      k,
      list.filter((e) => e.shipped || e.from !== from),
    );
}

/** Remove every project definition (tests, a new run). */
export function resetDefinitions(): void {
  anew.clear();
  for (const [k, list] of table)
    table.set(
      k,
      list.filter((e) => e.shipped),
    );
}

/** Where a word is being used: its type and variant, the profiles in force (outermost first), what it holds. */
export interface UseContext {
  type?: string;
  variant?: string;
  profiles?: string[];
  holds?: Holds;
}

/**
 * The definition in force for a word here: the matched variant's, then the type's, then the innermost
 * profile's, then the global one (a project's global override before the shipped default). Within a
 * level, one for what the word holds wins over one for anything. Where a profile in force says the word
 * anew (`meansAnew`), only what that profile and those inside it say counts, and PlayBlocks' own.
 */
export function definitionOf<K extends Kind>(
  kind: K,
  word: string,
  at: UseContext = {},
): { def: Kinds[K]; from: string; shipped: boolean } | undefined {
  const list = (table.get(keyOf(kind, word)) ?? []) as Entry<K>[];
  if (!list.length) return undefined;
  const type = at.type ? norm(at.type) : undefined;
  const variant = at.variant ? norm(at.variant) : undefined;
  const profiles = (at.profiles ?? []).map(norm);
  const from = Math.max(-1, ...(anew.get(keyOf(kind, word)) ?? []).map((a) => profiles.indexOf(a.profile)));
  const rank = (e: Entry<K>): number => {
    if (!e.shipped && from >= 0 && (!e.scope.profile || profiles.indexOf(e.scope.profile) < from)) return -1;
    if (e.holds && e.holds !== at.holds) return -1;
    const h = e.holds ? 0.5 : 0;
    const s = e.scope;
    if (s.type && s.type !== type) return -1;
    if (s.variant && s.variant !== variant) return -1;
    if (s.profile && !profiles.includes(s.profile)) return -1;
    if (s.variant) return 40 + h;
    if (s.type) return 30 + h;
    if (s.profile) return 10 + profiles.indexOf(s.profile) + h;
    return (e.shipped ? 0 : 5) + h;
  };
  let best: Entry<K> | undefined;
  let bestRank = -1;
  for (const e of list) {
    const r = rank(e);
    if (r > bestRank) {
      best = e;
      bestRank = r;
    }
  }
  return best ? { def: best.def, from: best.from, shipped: !!best.shipped } : undefined;
}

/** The types a project or a profile in force says a comparing word for, in a way of its own. */
export function typesSaying(word: string, profiles: string[] = []): string[] {
  const types = (table.get(keyOf('coupling', word)) ?? []).flatMap((e) => e.scope.type ?? []);
  return [...new Set(types)].filter((type) => definitionOf('coupling', word, { type, profiles }));
}

/** Overrides of the core words in force here, as notes for the run log and the Workbench. */
export function coreOverrides(at: UseContext = {}): string[] {
  const out: string[] = [];
  for (const w of CORE_WORDS)
    for (const kind of ['quantifier', 'mode'] as Kind[]) {
      const d = definitionOf(kind, w, at);
      if (d && !d.shipped)
        out.push(`the core word "${w}" is overridden by ${d.from}; it changes every test that uses it`);
    }
  return out;
}

/** The meanings PlayBlocks ships, by kind and word: each word is a word of the grammar's registry. */
export function shippedMeanings(): { kind: string; word: string }[] {
  const out: { kind: string; word: string }[] = [];
  for (const [k, list] of table)
    if (list.some((e) => e.shipped)) {
      const [kind, word] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
      out.push({ kind, word });
    }
  return out;
}

/** Every modifier name in force: the adverbs that compare. */
export function modifierNames(): string[] {
  return [...table.keys()].filter((k) => k.startsWith('modifier:')).map((k) => k.slice('modifier:'.length));
}

function ship<K extends Kind>(kind: K, word: string, def: Kinds[K]): void {
  const k = keyOf(kind, word);
  table.set(k, [
    ...(table.get(k) ?? []),
    { def, scope: {}, from: 'PlayBlocks', shipped: true } as Entry<Kind>,
  ]);
}

// ---------- the shipped defaults ----------

/** A shipped adverb: how it sees text says everything; what is left is the plain test. */
const seeing = (sees: Sees, as?: string): Modifier =>
  Object.assign(
    (h: string, w: string, _word: string, base: (a: string, b: string) => boolean) => base(h, w),
    { sees, ...(as ? { as } : {}) },
  );
/** Loosely: case is not counted. */
ship('modifier', 'loosely', seeing({ case: 'any' }));
/** Precisely and literally: the text as it comes, spacing not tidied. */
ship('modifier', 'precisely', seeing({ spacing: 'raw' }));
ship('modifier', 'literally', seeing({ spacing: 'raw' }));
/** Tidily, the default: whitespace tidied, case counted. */
ship('modifier', 'tidily', seeing({}));
/** Numerically: both sides are read as numbers. */
ship('modifier', 'numerically', seeing({}, 'number'));
/** Alphanumerically: only the letters and digits count, in any case. */
ship('modifier', 'alphanumerically', seeing({ only: 'letters' }));
/**
 * Alphabetically: text compared as it is for equals and the text words, and ordered by its letters
 * for the order words (`greater than`), as a dictionary orders it (case not counted).
 */
ship('modifier', 'alphabetically', seeing({ order: 'letters' }));
ship('quantifier', 'every', { check: (p, n) => n > 0 && p === n });
ship('quantifier', 'some', { check: (p) => p > 0 });
ship('quantifier', 'any', { check: (p) => p > 0 });
ship('quantifier', 'no', { check: (p) => p === 0, act: () => [] });
ship('mode', 'ensure', { ifItFails: 'stop' });
ship('mode', 'verify', { ifItFails: 'soft' });
ship('mode', 'try', { ifItFails: 'ignore' });

/** The kinds of meaning a definition may give (principle 22). */
const MEANING_KINDS: Kind[] = ['modifier', 'coupling', 'quantifier', 'mode', 'state'];

/** What a meaning gives, one of these ways; the rest of its parts say where it applies. */
const WAYS = ['like', 'ifItFails', 'atLeast', 'shows', 'compare', 'check'] as const;

/**
 * A word's meaning as its parts, as the word's definition gives them (one profile and inheritance
 * system for every word):
 *
 * - `{ like: "<word>" }`: mean what that word of the same kind means (any kind);
 * - `{ ifItFails: "stop" | "soft" | "ignore" }`: a mode word, what a step's failure does to its test;
 * - `{ atLeast: n, atMost: n }`: a quantifier that passes when that many members pass;
 * - `{ shows: "<selector or query>" }`: a state, told by what an element matches (a state may also
 *   be `like` another state: it then shows as that one does);
 * - `{ compare }`, code: an adverb's, given both sides as text, the comparing word and the plain
 *   test; a comparing word's, given both sides;
 * - `{ check, act }`, code: a how-many word's, given how many members passed of how many, and the
 *   items an action takes.
 *
 * `type`, `variant` and `holds` narrow where it applies. Nothing else is read, and a meaning that
 * cannot be made is an error naming its key: a file never half-loads.
 */
export function defineMeaning(
  key: string,
  data: Record<string, unknown>,
  opts: { profile?: string; from: string },
): void {
  const m = /^([a-z]+):(.+)$/.exec(key);
  const fail = (why: string) => {
    throw new PbError('E_INPUT', `${opts.from}: the meaning "${key}" ${why}`);
  };
  if (!m || !MEANING_KINDS.includes(m[1] as Kind))
    fail(`is not "<kind>:<word>" with a kind of ${MEANING_KINDS.join(', ')}`);
  const kind = m![1] as Kind;
  const word = m![2];
  const known = [...WAYS, 'atMost', 'act', 'type', 'variant', 'holds'];
  const extra = Object.keys(data).filter((k) => !known.includes(k));
  if (extra.length) fail(`has ${extra.join(', ')}, which a meaning does not take (${known.join(', ')})`);
  const scope = { type: data.type as string | undefined, variant: data.variant as string | undefined };
  const holds = data.holds as Holds | undefined;
  if (holds !== undefined && !['text', 'number', 'regex', 'element'].includes(holds))
    fail('holds text, number, regex or element only');
  if (holds !== undefined && kind !== 'coupling')
    fail('says what it `holds`, which narrows a comparing word alone');
  const ways = WAYS.filter(
    (k) => k in data || (k === 'atLeast' && 'atMost' in data) || (k === 'check' && 'act' in data),
  );
  if (ways.length !== 1)
    fail('gives exactly one of like, ifItFails, shows, compare, atLeast and atMost, or check and act');
  let def: Kinds[Kind];
  if (kind === 'state') {
    // A state like another shows as that one does: its shipped way, by name.
    const shows = 'like' in data ? `builtin:${String(data.like)}` : data.shows;
    if (typeof shows !== 'string' || !shows.trim() || !('like' in data || 'shows' in data))
      fail('gives a state shows (a selector or a query), or like another state');
    def = { shows: (shows as string).trim() };
  } else if ('shows' in data) {
    fail('gives shows to a state only');
    return;
  } else if ('like' in data) {
    if (typeof data.like !== 'string') fail('names the word it is like as text');
    const src = definitionOf(kind, data.like as string, {
      ...scope,
      ...(opts.profile ? { profiles: [opts.profile] } : {}),
      ...(holds ? { holds } : {}),
    });
    if (src) def = src.def;
    else if (kind === 'coupling' && comparesValues(data.like as string)) {
      const like = data.like as string;
      if (like === word) fail('is like itself');
      def = Object.assign((have: unknown, want: unknown) => compare(like, have, want), { like });
    } else {
      fail(
        kind === 'coupling'
          ? `is like "${data.like}", which compares no two values (another spelling of a word is an alias of its own definition)`
          : `is like "${data.like}", which is no ${kind} word`,
      );
      return;
    }
  } else if ('compare' in data) {
    if (kind !== 'modifier' && kind !== 'coupling')
      fail('gives compare to an adverb or a comparing word only');
    if (typeof data.compare !== 'function') fail('gives compare as code: (have, want) => true or false');
    def = data.compare as Modifier;
  } else if (ways[0] === 'check') {
    if (kind !== 'quantifier') fail('gives check and act to a how-many word only');
    for (const k of ['check', 'act'])
      if (data[k] !== undefined && typeof data[k] !== 'function') fail(`gives ${k} as code`);
    const { check, act } = data as QuantifierDef;
    def = { ...(check ? { check } : {}), ...(act ? { act } : {}) };
  } else if ('ifItFails' in data) {
    if (kind !== 'mode' || !Object.hasOwn(FAILURE_WAYS, String(data.ifItFails)))
      fail(`gives ifItFails (${Object.keys(FAILURE_WAYS).join(', ')}) to a mode word only`);
    def = { ifItFails: data.ifItFails as IfItFails };
  } else {
    if (kind !== 'quantifier') fail('gives atLeast and atMost to a quantifier only');
    const lo = data.atLeast ?? 0;
    const hi = data.atMost;
    if (typeof lo !== 'number' || lo < 0 || (hi !== undefined && (typeof hi !== 'number' || hi < lo)))
      fail('gives atLeast and atMost as counts, atLeast no more than atMost');
    const was = definitionOf('quantifier', word, opts.profile ? { profiles: [opts.profile] } : {});
    def = {
      check: (passed: number, members: number) =>
        passed >= (lo as number) && passed <= ((hi as number | undefined) ?? members),
      ...(was?.def.act ? { act: was.def.act } : {}),
    };
  }
  give(kind, word, def!, {
    ...(scope.type ? { type: scope.type } : {}),
    ...(scope.variant ? { variant: scope.variant } : {}),
    ...(opts.profile ? { profile: opts.profile } : {}),
    ...(holds ? { holds } : {}),
    from: opts.from,
  });
}
