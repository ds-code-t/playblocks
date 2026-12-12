// Definition maps for the words of the grammar (lexicon rows 3, 7 and 8; docs/research/everything-a-
// filter.md section 14; AGENTS.md principle 22): every keyword is a definition with a shipped default
// that a type, a variant or a profile can override, with no exceptions. Kinds:
//
// - comparison modifiers: small flows returning true or false, chosen per comparison (`containing
//   "x" ignoring case`); the global default is whitespace-normalised and case-sensitive (`normal`);
//   PlayBlocks ships `ignoring case` and `as written` (no clean-up of spacing); a profile can define more or change one;
// - coupling words over values (`containing`, `equaling`, `starting with`, ...), definable per what
//   they hold (text, a number, a regex), per type, variant and profile;
// - quantifiers (`every`, `any`, `no`): how the members tally in a check, and what an action acts on;
// - acting words (`ensure`, `verify`): hard or soft.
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

/** What a coupling word holds on its right side (row 8: "the redefinition may depend on what the word holds"). */
export type Holds = 'text' | 'number' | 'regex' | 'element';

/** A comparison modifier: does `have` meet `want` for this comparison word? `base` is the plain test. */
export type Modifier = (
  have: string,
  want: string,
  word: string,
  base: (have: string, want: string) => boolean,
) => boolean;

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

interface Kinds {
  modifier: Modifier;
  coupling: Coupling;
  quantifier: QuantifierDef;
  acting: ActingDef;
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

/** Every modifier name in force (for the parser: `ignoring case` after a value). */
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

/** The global default modifier: whitespace-normalised (done before), case-sensitive. */
ship('modifier', 'normal', (h, w, _word, base) => base(h, w));
/** Shipped: ignoring case. */
ship('modifier', 'ignoring case', (h, w, _word, base) => base(h.toLowerCase(), w.toLowerCase()));
/** Shipped: as written, the text as it comes with no clean-up of spacing (evaluate.ts skips it). */
ship('modifier', 'as written', (h, w, _word, base) => base(h, w));
ship('quantifier', 'every', { check: (p, n) => n > 0 && p === n });
ship('quantifier', 'some', { check: (p) => p > 0 });
ship('quantifier', 'any', { check: (p) => p > 0 });
ship('quantifier', 'no', { check: (p) => p === 0, act: () => [] });
ship('acting', 'ensure', { soft: false });
ship('acting', 'verify', { soft: true });
