// Definition maps for the words of the grammar (AGENTS.md principle 22): every keyword is a
// definition with a shipped default that a type, a variant or a profile can override, with no
// exceptions. Kinds:
//
// - comparison modifiers, keyed by the adverb a step writes: small flows returning true or false,
//   chosen per comparison (`loosely contains "x"`); the default (`numerically`) is
//   whitespace-normalised and case-sensitive, with numbers compared as numbers; PlayBlocks ships
//   `loosely` (case not counted) and `precisely` and `literally` (no clean-up of spacing); a profile
//   can define more or change one;
// - coupling words over values (`containing`, `equaling`, `starting with`, ...), definable per what
//   they hold (text, a number, a regex), per type, variant and profile;
// - quantifiers (`every`, `any`, `no`): how the members tally in a check, and what an action acts on;
// - acting words (`ensure`, `verify`): hard or soft;
// - states (`archived`, `checked`): how a state shows, where a profile or a project says it its own
//   way; the shipped default of each is its row in the state table (src/describe/states.ts).
// An override of a core word (every, any, no, ensure, verify) is reported by `coreOverrides`, so
// the run log and the Workbench note it: it changes every test that uses it.
//
// The core: plain functions and data, no pages (principle 21). The evaluator and the runner ask here.
import { PbError } from '../registry/index.ts';

/** Where a definition applies: a type, one of its variants, a profile; none is the global default. */
export interface DefScope {
  type?: string;
  variant?: string;
  profile?: string;
}

/** What a coupling word holds on its right side (a redefinition may depend on what the word holds). */
export type Holds = 'text' | 'number' | 'regex' | 'element';

/**
 * A comparison modifier: does `have` meet `want` for this comparison word? `base` is the plain test.
 * `raw`: the texts are compared as they come, spacing not tidied. `stored`: the compare mode the
 * runner keeps for it, when it is one of the runner's own (a project's modifier has none).
 */
export type Modifier = ((
  have: string,
  want: string,
  word: string,
  base: (have: string, want: string) => boolean,
) => boolean) & {
  raw?: boolean;
  stored?: 'normal' | 'ignore-case' | 'exact' | 'letters' | 'alphabetical';
};

/** The comparison where a comparison names none and no setting chooses another. */
export const DEFAULT_MODIFIER = 'numerically';

/** A coupling word's own meaning over values. */
export type Coupling = (have: unknown, want: unknown) => boolean;

/** A quantifier's meaning: how a check tallies (`passed` of `members`), and which items an action takes. */
export interface QuantifierDef {
  check?(passed: number, members: number): boolean;
  act?<T>(items: T[]): T[];
}

/** An acting word: `ensure` stops the test when it fails, `verify` notes the failure and goes on. */
export interface ActingDef {
  soft: boolean;
}

/**
 * A state's meaning: how it shows, as a type's `states` part writes it: a CSS selector, a query, or
 * `builtin:<state>` for another state's shipped way.
 */
export interface StateShows {
  shows: string;
}

interface Kinds {
  modifier: Modifier;
  coupling: Coupling;
  quantifier: QuantifierDef;
  acting: ActingDef;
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
const keyOf = (kind: Kind, word: string) => `${kind}:${norm(word)}`;

/** The core words: an override of one is always noted. */
export const CORE_WORDS = ['every', 'any', 'no', 'ensure', 'verify'];

/**
 * Define (or override) a word's meaning. With no scope it replaces the global default; with a type,
 * variant or profile it applies only there. `holds` narrows a coupling word to what it holds.
 */
export function defineDefinition<K extends Kind>(
  kind: K,
  word: string,
  def: Kinds[K],
  opts: DefScope & { holds?: Holds; from?: string } = {},
): void {
  if (!norm(word)) throw new PbError('E_INPUT', `a ${kind} definition needs a word`);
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
    from: opts.from ?? 'the project',
  } as Entry<Kind>);
  table.set(k, list);
}

const same = (a: DefScope, b: DefScope) =>
  a.type === b.type && a.variant === b.variant && a.profile === b.profile;

/** Remove a project's definitions of a word (the shipped default comes back). */
export function resetDefinition(kind: Kind, word: string): void {
  const k = keyOf(kind, word);
  table.set(
    k,
    (table.get(k) ?? []).filter((e) => e.shipped),
  );
}

/** Remove the definitions one source gave (a definitions file read again drops what it no longer says). */
export function resetDefinitionsFrom(from: string): void {
  for (const [k, list] of table)
    table.set(
      k,
      list.filter((e) => e.shipped || e.from !== from),
    );
}

/** Remove every project definition (tests, a new run). */
export function resetDefinitions(): void {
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
 * level, one for what the word holds wins over one for anything.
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
  const rank = (e: Entry<K>): number => {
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

/** Overrides of the core words in force here, as notes for the run log and the Workbench. */
export function coreOverrides(at: UseContext = {}): string[] {
  const out: string[] = [];
  for (const w of CORE_WORDS)
    for (const kind of ['quantifier', 'acting'] as Kind[]) {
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

/** The compare mode the runner keeps for a comparing adverb, when it is one of the runner's own. */
export function storedMode(adverb: string | undefined): Modifier['stored'] {
  return definitionOf('modifier', adverb ?? DEFAULT_MODIFIER)?.def.stored;
}

function ship<K extends Kind>(kind: K, word: string, def: Kinds[K]): void {
  const k = keyOf(kind, word);
  table.set(k, [
    ...(table.get(k) ?? []),
    { def, scope: {}, from: 'PlayBlocks', shipped: true } as Entry<Kind>,
  ]);
}

// ---------- the shipped defaults ----------

const modifier = (f: Modifier, extra: { raw?: boolean; stored?: Modifier['stored'] }): Modifier =>
  Object.assign(f, extra);
/** Loosely: case is not counted. */
ship(
  'modifier',
  'loosely',
  modifier((h, w, _word, base) => base(h.toLowerCase(), w.toLowerCase()), { stored: 'ignore-case' }),
);
/** Precisely and literally: the text as it comes, spacing not tidied (evaluate.ts skips the clean-up). */
ship(
  'modifier',
  'precisely',
  modifier((h, w, _word, base) => base(h, w), { raw: true, stored: 'exact' }),
);
ship(
  'modifier',
  'literally',
  modifier((h, w, _word, base) => base(h, w), { raw: true, stored: 'exact' }),
);
/** The default: whitespace-normalised (done before), case-sensitive. */
ship(
  'modifier',
  'numerically',
  modifier((h, w, _word, base) => base(h, w), { stored: 'normal' }),
);
/**
 * Alphanumerically: only the letters and digits count, in any case. The runner compares it as the
 * `letters` mode (describe's match modes); this is the lexicon's own reading of the same rule.
 */
const lettersOnly = (t: string) =>
  t
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();
ship(
  'modifier',
  'alphanumerically',
  modifier((h, w, _word, base) => base(lettersOnly(h), lettersOnly(w)), { stored: 'letters' }),
);
/**
 * Alphabetically: text compared as it is for equals and the text words, and ordered by its letters
 * for the order words (`greater than`), as a dictionary orders it (case not counted).
 */
ship(
  'modifier',
  'alphabetically',
  modifier((h, w, _word, base) => base(h, w), { stored: 'alphabetical' }),
);
ship('quantifier', 'every', { check: (p, n) => n > 0 && p === n });
ship('quantifier', 'some', { check: (p) => p > 0 });
ship('quantifier', 'any', { check: (p) => p > 0 });
ship('quantifier', 'no', { check: (p) => p === 0, act: () => [] });
ship('acting', 'ensure', { soft: false });
ship('acting', 'verify', { soft: true });

/** The kinds of meaning a definitions file may give (principle 22). */
export const MEANING_KINDS: Kind[] = ['modifier', 'coupling', 'quantifier', 'acting', 'state'];

/**
 * A word's meaning given as data, as a profile's or the project's grammar.json writes it under
 * `meanings` (one profile and inheritance system for every word):
 *
 * - `{ like: "<word>" }`: mean what that word of the same kind means (any kind);
 * - `{ soft: true | false }`: an acting word that notes and goes on, or stops the test;
 * - `{ atLeast: n, atMost: n }`: a quantifier that passes when that many members pass;
 * - `{ shows: "<selector or query>" }`: a state, told by what an element matches (a state may also
 *   be `like` another state: it then shows as that one does).
 *
 * `type`, `variant` and `holds` narrow where it applies, as with defineDefinition. Nothing else is
 * read, and a meaning that cannot be made is an error naming its key: a file never half-loads.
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
  const known = ['like', 'soft', 'atLeast', 'atMost', 'shows', 'type', 'variant', 'holds'];
  const extra = Object.keys(data).filter((k) => !known.includes(k));
  if (extra.length) fail(`has ${extra.join(', ')}, which a meaning does not take (${known.join(', ')})`);
  const scope = { type: data.type as string | undefined, variant: data.variant as string | undefined };
  const holds = data.holds as Holds | undefined;
  if (holds !== undefined && !['text', 'number', 'regex', 'element'].includes(holds))
    fail('holds text, number, regex or element only');
  const ways = ['like', 'soft', 'atLeast', 'shows'].filter(
    (k) => k in data || (k === 'atLeast' && 'atMost' in data),
  );
  if (ways.length !== 1) fail('gives exactly one of like, soft, shows, or atLeast and atMost');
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
    if (!src) fail(`is like "${data.like}", which is no ${kind} word`);
    def = src!.def;
  } else if ('soft' in data) {
    if (kind !== 'acting' || typeof data.soft !== 'boolean')
      fail('gives soft (true or false) to an acting word only');
    def = { soft: data.soft as boolean };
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
  defineDefinition(kind, word, def!, {
    ...(scope.type ? { type: scope.type } : {}),
    ...(scope.variant ? { variant: scope.variant } : {}),
    ...(opts.profile ? { profile: opts.profile } : {}),
    ...(holds ? { holds } : {}),
    from: opts.from,
  });
}
