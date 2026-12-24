// The engine: definitions in, a proved grammar out, and a reader that gives a line its one reading.
//
//   build(definitions)  compiles them, builds the LR tables, and lists every problem:
//                       a definition that is not complete, a variant wider than its parent,
//                       a word that could begin two joiner classes, a conflict in the tables.
//                       No problems means: every line has at most one reading.
//   read(engine, text)  the reading of one line, or where it stops and what could stand there.
//
// A reading is made in three steps, each with exactly one result:
//   1. words     the text is cut into words; a joiner is read with the class of the word after it
//   2. parse     the LR tables give the one parse (the proof is that they have no conflict)
//   3. attach    in a run (a noun and what follows it), each link joins the noun its template names;
//                a template that needs a partner (`else`) takes the nearest free one before it
import { isBareNumber, unitFamily } from '../lexicon/index.ts';
import { editDistance } from '../registry/index.ts';
import { hasReference, opensReference, referenceEnd } from '../template/index.ts';
import { type Compiled, compile, type Problem, type Tabled, tabled, wordProblems } from './compile.ts';
import { ADVERB_SITES, type AdverbSite, type Definitions, type TemplateDef } from './language.ts';
import { customProblem, type CustomStep, listedThere } from './customstep.ts';
import { type Asked, type Misfit, misfits, type Unmeant, unmeant } from './fits.ts';
import { customStepAt, type CustomWritten, piecesWritten, quotedEnd, sealedAmong } from './quoted.ts';
import { idleTime } from './times.ts';
import { buildTables, type Node, parse, type Tables, type Token } from './lr.ts';
import {
  beforeReading,
  plainOf,
  readQuoted,
  type Slot,
  type SlotTakes,
  slotsIn,
  slotTakes,
  wordsFor,
} from './slots.ts';

/**
 * The quotes the grammar reads: a text a person sees in double quotes (`"Save"`), any other value
 * or one slot in single quotes (`'5'`, `'Button: {{x}}'`). No other mark quotes anything.
 */
export const QUOTES = { text: '"', value: "'" } as const;

/** Bumped when the engine itself changes what it accepts, so a cached proof is not trusted. */
export const ENGINE_VERSION = 'backbone-8';

export interface Engine {
  defs: Definitions;
  compiled: Compiled;
  tables: Tables;
  templates: Map<string, TemplateDef>;
  /** Terminal -> the joiner class it begins. */
  joinClass: Map<string, string>;
  /** The terminals after which nothing but a member may stand, a name in front of it aside (`'s`, `its`, `whose`). */
  ownsNext: Set<string>;
  /** The marks a joiner looks past (an opening parenthesis), as terminals. */
  joinPast: Set<string>;
  /** What a thing or a value may begin with, as terminals: any other plain word that fills a slot of a custom step is a value. */
  thingStarts: Set<string>;
  /** `kind.role` -> what that form adds to the reading of its piece. */
  roleSets: Map<string, [string, string]>;
  /**
   * A run of capitalised words no definition names is read as a type of its own, marked `open`
   * (the fallback definition `Custom *`): a project
   * reads its own types this way. The proof is the same: a type is one lexeme whatever its name.
   */
  openNames?: boolean;
  /** The tags of that fallback type: what a name no definition has carries. */
  openTags?: string[];
  /** Its members, each with its kind of value. */
  openMembers?: Record<string, string>;
  /**
   * The value types a written value is wholly a value of (`40` is a number, `$40` money), from
   * whoever knows the value types' own readings. Absent: nothing is said of a written value's tags.
   */
  valueTypesOf?: (written: string) => string[];
  /**
   * Whether nothing gives a word a meaning where it stands (a project's adverb nothing defines, a
   * state nothing tells of a Button), from whoever knows what the words mean: why, and what may
   * give it one. Absent: every word of the grammar is taken to mean something.
   */
  meansNothing?: (word: Asked) => Pick<Unmeant, 'message' | 'cause'> | undefined;
  /**
   * The kinds of what a reference gives, where its definition says them (`$fee(total)` gives money),
   * as a slot writes them, from whoever knows the definitions. Undefined: known only when the step runs.
   */
  givesOf?: (ref: string) => string[] | undefined;
  /**
   * The custom steps in force, by their key, from whoever reads the project's definitions. Absent: any
   * words are taken to be one's.
   */
  customSteps?: ReadonlyMap<string, CustomStep>;
  /**
   * Whether a thing of a type, a value of a value type, a written value or a bare number may be of the kinds a
   * slot of a custom step takes, as far as a line tells, from whoever knows the types. Absent: nothing is said.
   */
  mayBe?: (
    said: { thing: string } | { type: string } | { written: string } | { number: string },
    takes: SlotTakes,
  ) => boolean;
  problems: Problem[];
}

/** What is built of a grammar's tables, which every set of definitions that reads alike shares. */
export type Built = Pick<
  Engine,
  'compiled' | 'tables' | 'joinClass' | 'ownsNext' | 'joinPast' | 'thingStarts' | 'roleSets' | 'problems'
>;

const isCapitalTerm = (t: string): boolean => t === 'TYPE' || /^'[A-Z]/.test(t);

/** What a name in front of a type or a member is written as. */
const NAMES = new Set(['TEXT', 'VALUE', 'REF', 'SLOT', 'PATTERN']);
/** Where a possessive starts: a quote mark right after a word, a reference or a group, with `s` or a space next. */
const POSSESSIVE = /^'(?:s(?![\w-])|(?=\s|$))/;

/** The engine of a set of definitions over the tables built for it, or for one that reads alike. */
export const engineOver = (defs: Definitions, built: Built): Engine => ({
  ...built,
  defs,
  templates: new Map(defs.templates.map((t) => [t.id, t])),
  problems: [...wordProblems(defs), ...built.problems],
});

export const build = (defs: Definitions, opts?: { mode?: 'lr1' | 'lalr' }): Engine =>
  engineOver(defs, buildOf(tabled(defs), opts));

export function buildOf(defs: Tabled, opts: { mode?: 'lr1' | 'lalr' } = {}): Built {
  const compiled = compile(defs);
  const problems = [...compiled.problems];
  const tables = buildTables(compiled.start, compiled.productions, { mode: opts.mode ?? 'lalr' });

  // ---- joiner classes: like joins like, and the word after the joiner says which
  const joinClass = new Map<string, string>();
  const skipTerms = new Set([...compiled.lexicon.values()].filter((e) => e.skip).map((e) => e.term));
  const joinPast = new Set((defs.joinPast ?? []).map((m) => `'${m}'`));
  for (const [cls, anchors] of Object.entries(defs.joinClasses)) {
    const own = new Set<string>();
    for (const a of anchors) {
      const first = tables.first.get(a);
      if (first) for (const t of first) own.add(t);
      else own.add(compiled.lexicon.get(a)?.term ?? a);
    }
    for (const t of own) {
      if (skipTerms.has(t) || joinPast.has(t) || /~/.test(t)) continue;
      const have = joinClass.get(t);
      if (have && have !== cls)
        problems.push({
          kind: 'join',
          message: `after "and" or "or", the word "${compiled.sample(t)}" could begin ${have} or ${cls}: a joiner must know what it joins from the word after it`,
          subjects: [compiled.sample(t), have, cls],
          at: compiled.sample(t),
        });
      else joinClass.set(t, cls);
    }
  }

  // ---- names: two capitalised names never stand side by side, so a run of capitals is one name
  const namePairs = new Set<string>();
  tables.action.forEach((row) => {
    for (const [term, act] of row) {
      if (act.type !== 'shift' || !isCapitalTerm(term)) continue;
      for (const next of tables.action[act.to].keys())
        if (isCapitalTerm(next)) namePairs.add(`${compiled.sample(term)} ${compiled.sample(next)}`);
    }
  });
  for (const pair of namePairs)
    problems.push({
      kind: 'names',
      message: `two names can stand side by side ("${pair}"), so a run of capitalised words could be one name or two`,
      subjects: pair.split(' '),
    });

  // ---- members: after a possessive the next word is a member, whatever else it is a word for
  const after = new Map<string, Set<string>>();
  tables.action.forEach((row) => {
    for (const [term, act] of row)
      if (act.type === 'shift')
        for (const next of tables.action[act.to].keys())
          after.set(term, (after.get(term) ?? new Set()).add(next));
  });
  const ownsNext = new Set(
    [...after]
      .filter(([, next]) => next.has('MEMBER') && [...next].every((x) => x === 'MEMBER' || NAMES.has(x)))
      .map(([t]) => t),
  );

  // ---- conflicts, in words
  const seen = new Set<string>();
  for (const c of tables.conflicts) {
    const a = compiled.owner(c.productions[0]);
    const b = compiled.owner(c.productions[1]);
    const key = `${c.on}|${[a, b].sort().join('|')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const before = c.path.map((s) => compiled.sample(s)).join(' ');
    const next = compiled.sample(c.on);
    problems.push({
      kind: 'conflict',
      message:
        c.kind === 'shift-reduce'
          ? `after "${before}", the next word "${next}" can be read two ways: it goes on with ${a}, or ${b} ends before it`
          : `after "${before}", with "${next}" next, what was read is both ${a} and ${b}`,
      subjects: [...new Set([a, b])],
      at: next,
    });
  }
  return {
    compiled,
    tables,
    joinClass,
    ownsNext,
    joinPast,
    thingStarts: new Set(tables.first.get('Any')),
    roleSets: new Map(
      defs.kinds.flatMap((k) =>
        k.roles.flatMap((r) => (r.sets ? [[`${k.id}.${r.id}`, r.sets] as [string, [string, string]]] : [])),
      ),
    ),
    problems,
  };
}

// ---------- step 1: written text to words ----------

/** A slot of a line that is filled before the line is read. */
interface WordSlot {
  at: number;
  end: number;
  slot: Slot;
  takes: SlotTakes;
}

/**
 * What fills each slot of a line that is filled before it is read, in the order written: a word,
 * nothing (an empty text), or, where a thing or a value fills it, undefined.
 */
type Words = readonly (string | undefined)[];

type LexResult =
  /** `slots`: the slots of the line that are filled before it is read. */
  | { ok: true; tokens: Token[]; slots: WordSlot[] }
  /** `unknown`: the written word or name at the stop, when the stop is that the grammar does not know it. */
  | { ok: false; at: number; message: string; unknown?: string; instead?: string[] };

/** Plain lower-case words: a value as they are written, where they fill a slot of a custom step and begin no thing. */
const PLAIN = /^[a-z][\w-]*(?:\s+[a-z][\w-]*)*$/;
const PICK = /^#\d+( from last)?( to #\d+( from last)?)?/;

export function lex(engine: Engine, text: string, words: Words = []): LexResult {
  const cutUp = cut(engine, text, words);
  if (!cutUp.ok) return cutUp;
  const { tokens, skips, slots } = cutUp;
  // A joiner is read with the class of what follows it; a comma right before it belongs to it.
  const out: Token[] = [];
  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k];
    if (!tok.term.endsWith('~')) {
      out.push(tok);
      continue;
    }
    let n = k + 1;
    while (n < tokens.length && (skips[n] || engine.joinPast.has(tokens[n].term))) n++;
    const next = tokens[n];
    const cls = next && engine.joinClass.get(next.term);
    if (!cls)
      return {
        ok: false,
        at: tok.at,
        message: next
          ? `"${tok.text}" cannot join what "${next.text}" begins`
          : `nothing follows "${tok.text}"`,
      };
    const comma = out.length > 0 && out[out.length - 1].term === "','";
    if (comma) {
      const c = out.pop() as Token;
      out.push({
        ...tok,
        term: `,${tok.term}${cls}`,
        text: `${text.slice(c.at, tok.at)}${tok.text}`,
        at: c.at,
        end: tok.end ?? tok.at + tok.text.length,
      });
    } else out.push({ ...tok, term: `${tok.term}${cls}` });
  }
  return { ok: true, tokens: out, slots };
}

/**
 * Whether what fills a slot of a custom step (its piece `k`) is a value as it is written: words the slot lists
 * itself, or plain lower-case words that begin no thing.
 */
export function plainFill(engine: Engine, written: CustomWritten, k: number): boolean {
  const { compiled, thingStarts } = engine;
  const said = written[k].text.slice(1, -1).trim();
  if (listedThere(engine, written, k).includes(said)) return true;
  if (!PLAIN.test(said)) return false;
  const first = compiled.lexicon.get(/^\S+/.exec(said)![0]);
  return !first || !thingStarts.has(first.term);
}

/** The line with what fills a slot of a custom step in quotes, where it is words alone: they may be a value. */
function slotInQuotes(text: string, { at, end }: { at: number; end: number }): string[] {
  const said = text.slice(at + 1, end - 1).trim();
  return /\p{L}/u.test(said) && !/["'{}()[\]]/.test(said)
    ? [`${text.slice(0, at)}(${plainOf(said)})${text.slice(end)}`]
    : [];
}

/** A line cut into its words, a joiner not yet read with what follows it. */
type Cut = { ok: true; tokens: Token[]; skips: boolean[]; slots: WordSlot[] };

/** `after`: a member stands first, as it does where a slot after a possessive is filled. `from`: where in the text to begin. */
function cut(
  engine: Engine,
  text: string,
  words: Words = [],
  after = false,
  from = 0,
): Cut | Extract<LexResult, { ok: false }> {
  const { lexicon, capitals, members } = engine.compiled;
  const tokens: Token[] = [];
  const skips: boolean[] = [];
  const slots: WordSlot[] = [];
  /** A member stands next, with or without a name in front of it. */
  let owned = after;
  const add = (token: Token, skip = false): void => {
    tokens.push(token);
    skips.push(skip);
    owned = engine.ownsNext.has(token.term) || (owned && NAMES.has(token.term));
  };
  const push = (term: string, at: number, end: number, info?: Record<string, unknown>, skip = false): void =>
    add({ term, text: text.slice(at, end), at, info }, skip);
  /** A custom step: its marks, its fixed words a piece each, and each slot read as a thing or a value. */
  const custom = (at: number, step: NonNullable<ReturnType<typeof customStepAt>>) => {
    const no = (where: number, message: string) => ({ ok: false, at: where, message }) as const;
    if (!step.pieces.length) return no(at, 'a custom step says its words between its parentheses');
    push('CUSTOM', at, at + 2);
    const written = piecesWritten(text, step.pieces);
    for (const [k, p] of step.pieces.entries()) {
      if (!p.slot) {
        const loose = sealedAmong(text, p);
        if (loose) {
          const said = text.slice(loose.at, loose.end);
          return {
            ...no(
              loose.at,
              `${said} stands among the words of a custom step: what fills a slot of it stands in parentheses of its own, (${said})`,
            ),
            instead: [`${text.slice(0, loose.at)}(${said})${text.slice(loose.end)}`],
          };
        }
        push('WORDS', p.at, p.end);
        continue;
      }
      const inside = text.slice(p.at + 1, p.end - 1);
      const said = inside.trim();
      if (!said) return no(p.at, 'a slot of a custom step holds a thing or a value, and this one is empty');
      push("'('", p.at, p.at + 1);
      if (!plainFill(engine, written, k)) {
        const held = cut(engine, text.slice(0, p.end - 1), words.slice(slots.length), false, p.at + 1);
        if (!held.ok) {
          const instead = [...(held.instead ?? []), ...slotInQuotes(text, p)];
          return instead.length ? { ...held, instead } : held;
        }
        for (const [k, t] of held.tokens.entries()) add(t, held.skips[k]);
        slots.push(...held.slots);
      } else {
        const start = p.at + 1 + inside.indexOf(said);
        push('PLAIN', start, start + said.length);
      }
      push("')'", p.end - 1, p.end);
    }
    push('CUSTOMEND', step.end - 2, step.end);
    return undefined;
  };
  let i = from;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const rest = text.slice(i);
    if (ch === QUOTES.text) {
      // A quote inside is written with a backslash: `"people[role=\\"admin\\"]"`.
      let end = i + 1;
      while (end < text.length && text[end] !== QUOTES.text) end += text[end] === '\\' ? 2 : 1;
      if (end >= text.length) end = -1;
      if (end < 0) return { ok: false, at: i, message: 'a double quote is never closed' };
      push('TEXT', i, end + 1);
      i = end + 1;
    } else if (i > 0 && /[\w})]/.test(text[i - 1]) && POSSESSIVE.test(rest)) {
      const [mark] = POSSESSIVE.exec(rest) as RegExpExecArray;
      push('POSSESSIVE', i, i + mark.length);
      i += mark.length;
    } else if (ch === QUOTES.value) {
      const step = customStepAt(text, i);
      if (step) {
        const no = custom(i, step);
        if (no) return no;
        i = step.end;
        continue;
      }
      let end = quotedEnd(text, i);
      if (end < 0) return { ok: false, at: i, message: 'a single quote is never closed' };
      const written = text.slice(i, end);
      const slot = readQuoted(engine.defs, written);
      if (slot && 'message' in slot)
        return {
          ok: false,
          at: i,
          message: slot.message,
          ...(slot.instead ? { instead: [`${text.slice(0, i)}${slot.instead}${text.slice(end)}`] } : {}),
        };
      if (slot) {
        const takes = slotTakes(engine.defs, slot);
        const word = beforeReading(takes) ? words[slots.length] : undefined;
        if (beforeReading(takes)) slots.push({ at: i, end, slot, takes });
        if (word === undefined) {
          push('SLOT', i, end);
          // The closing mark is the possessive's too: `'Row: {{r}}'s label`.
          if (/^s(?![\w-])/.test(text.slice(end))) push('POSSESSIVE', end++, end);
        } else {
          // Its words stand where the slot does, and nothing else is read of them.
          const filled = cut(engine, word, [], owned);
          if (!filled.ok) return { ok: false, at: i, message: filled.message };
          for (const [k, t] of filled.tokens.entries())
            add({ ...t, at: i, end, slot: written }, filled.skips[k]);
        }
      } else push('VALUE', i, end);
      i = end;
    } else if (rest.startsWith('[~')) {
      // A tagged literal: `[~raw: …~]`.
      const end = text.indexOf('~]', i);
      if (end < 0) return { ok: false, at: i, message: 'a tagged literal is never closed' };
      push('VALUE', i, end + 2);
      i = end + 2;
    } else if (opensReference(text, i)) {
      // Where a reference ends is the template module's reading (nested references, quotes).
      const end = referenceEnd(text, i);
      if (end < 0)
        return {
          ok: false,
          at: i,
          message: 'a reference is closed on the same line, with no space just inside its braces ({{name}})',
        };
      push('REF', i, end);
      i = end;
    } else if (ch === '/') {
      const m = /^\/(?:[^/\\]|\\.)+\/[a-z]*/.exec(rest);
      if (!m) return { ok: false, at: i, message: 'a pattern is never closed' };
      push('PATTERN', i, i + m[0].length);
      i += m[0].length;
    } else if (rest.startsWith('->')) {
      push("'->'", i, i + 2);
      i += 2;
    } else if ('(),;:'.includes(ch)) {
      push(`'${ch}'`, i, i + 1);
      i++;
    } else if (ch === '.') {
      // Right after a word with no space, a dot reads what is stored under a name; anywhere else it ends a sentence.
      const m = /^\.[A-Za-z0-9][\w-]*/.exec(rest);
      if (m && i > 0 && !/\s/.test(text[i - 1])) {
        push('DOTTED', i, i + m[0].length);
        i += m[0].length;
      } else {
        push("'.'", i, i + 1);
        i++;
      }
    } else if (ch === '@') {
      // A named selector of the project's (under the hood): `the @ui.nameBox`.
      const m = /^@[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*/.exec(rest);
      if (!m) return { ok: false, at: i, message: 'an @ must be followed by a selector name' };
      push('SELECTOR', i, i + m[0].length);
      i += m[0].length;
    } else if (ch === '#') {
      const m = PICK.exec(rest);
      if (!m) return { ok: false, at: i, message: 'a # must be followed by a number' };
      push('PICK', i, i + m[0].length);
      i += m[0].length;
    } else if (/\d/.test(ch) || (/^-\d/.test(rest) && !/\S/.test(text[i - 1] ?? ''))) {
      // One with a decimal point or a sign is written as a value: with its unit, when the word after it is one.
      const quoted = /^(-?\d+(?:\.\d+)+|-\d+)(?:\s+([A-Za-z]+))?/.exec(rest);
      if (quoted) {
        const [all, n, word] = quoted;
        const known = word && lexicon.get(word);
        const unit = word && (!known || known.info?.kind === 'unit' || known.info?.kind === 'measure');
        const [before, after] = [text.slice(0, i), text.slice(i + n.length)];
        // Several points make no number: a version, an address.
        const one = n.split('.').length < 3;
        return {
          ok: false,
          at: i,
          message: one
            ? `a number with a ${n.includes('.') ? 'decimal point' : 'minus sign'} goes in quotes ("${n}" number, or "${n} ${unit ? word : 'MB'}" with its unit)`
            : `${n} goes in quotes ("${n}")`,
          instead: [
            ...(unit && one ? [`${before}"${n} ${word}"${text.slice(i + all.length)}`] : []),
            ...(one ? [`${before}"${n}" number${after}`] : []),
            `${before}"${n}"${after}`,
          ],
        };
      }
      const ord = /^\d+(st|nd|rd|th)\b/.exec(rest);
      const num = /^\d+\b/.exec(rest);
      // A number right before `of` counts out of a set: the two are read as one word.
      const of = /^\d+ of\b/.exec(rest);
      if (of) {
        push('COUNTOF', i, i + of[0].length);
        i += of[0].length;
      } else if (ord) {
        push('ORDINAL', i, i + ord[0].length);
        i += ord[0].length;
      } else if (num) {
        push('NUMBER', i, i + num[0].length);
        i += num[0].length;
      } else
        return {
          ok: false,
          at: i,
          message: 'a number with letters in it goes in quotes',
        };
    } else if (/[A-Z]/.test(ch)) {
      // A run of capitalised words is one name: the longest known name that starts here.
      const run = (/^[A-Z][\w-]*( [A-Z][\w-]*)*/.exec(rest) as RegExpExecArray)[0];
      const words = run.split(' ');
      let found: string | undefined;
      for (let n = words.length; n > 0 && !found; n--) {
        const name = words.slice(0, n).join(' ');
        if (capitals.has(name)) found = name;
      }
      // A word that is a member alone says nothing where a name stands (`the City Card`).
      const word = lexicon.get(words[0].toLowerCase());
      if (!found && engine.openNames && (!word || word.term === 'MEMBER')) {
        // An unknown name: one type, the whole run, singular unless it ends in s.
        const plural = /[^s]s$/.test(run) && capitals.has(run.slice(0, -1));
        push('TYPE', i, i + run.length, {
          key: plural ? run.slice(0, -1) : run,
          kind: 'type',
          role: plural ? 'many' : 'one',
          plural,
          open: true,
        });
        i += run.length;
        continue;
      }
      if (!found)
        return { ok: false, at: i, message: `"${words[0]}" is not a known name`, unknown: words[0] };
      const e = capitals.get(found) as { term: string; info?: Record<string, unknown> };
      push(e.term, i, i + found.length, e.info);
      i += found.length;
    } else {
      const m = /^[a-z][\w-]*/.exec(rest);
      if (!m) return { ok: false, at: i, message: `"${ch}" cannot stand here` };
      const e = (owned ? members : lexicon).get(m[0]);
      if (!e && owned && engine.defs.words.some((w) => w.kind === 'valuetype' && w.key === m[0])) {
        const [before, after] = [text.slice(0, i), text.slice(i + m[0].length)];
        return {
          ok: false,
          at: i,
          message: `"${m[0]}" is a kind of value, and no member: it goes right after what it is read off, with no possessive`,
          // What a thing holds is asked of it (`with a value that is …`), and `it` is its own value.
          instead: [
            `${before.replace(/whose\s+$/, 'with a ')}${m[0]} that${after}`,
            `${before.replace(/['’]s?\s+$/, ' ')}${m[0]}${after}`,
            `${before.replace(/\bits\s+$/, 'it')}${after}`,
          ],
        };
      }
      if (!e && owned)
        return {
          ok: false,
          at: i,
          message: `"${m[0]}" is no member: nothing is read off a thing or a value by that name`,
          unknown: m[0],
        };
      if (!e) return { ok: false, at: i, message: `"${m[0]}" is not a known word`, unknown: m[0] };
      push(e.joiner ? `${m[0]}~` : e.term, i, i + m[0].length, e.info, e.skip);
      i += m[0].length;
    }
  }
  return { ok: true, tokens, skips, slots };
}

// ---------- steps 2 and 3: the reading ----------

export interface ReadingNode {
  is: string;
  at: number;
  [part: string]: Reading | Reading[] | string | number;
}
export type Reading = string | ReadingNode;

class ReadError extends Error {
  at: number;
  constructor(at: number, message: string) {
    super(message);
    this.at = at;
  }
}

const startOf = (n: Node | Token): number =>
  'term' in n ? n.at : n.children.length ? startOf(n.children[0]) : 0;
const endOf = (n: Node | Token): number =>
  'term' in n
    ? (n.end ?? n.at + n.text.length)
    : n.children.length
      ? endOf(n.children[n.children.length - 1])
      : 0;
/** Where each node ends in the line, kept apart so that `show` and the tests see the same readings. */
const ENDS = new WeakMap<object, number>();
/** Where a reading node ends in its line (one past its last character). */
export function endAt(node: ReadingNode): number | undefined {
  return ENDS.get(node);
}
/** The words of a node that fill a slot of its line, each with the slot as written. */
const FILLED = new WeakMap<object, Record<string, string>>();
/** For a node of a reading: each word of it that fills a slot, with the slot as the line writes it. */
export function filledIn(node: ReadingNode): Record<string, string> | undefined {
  return FILLED.get(node);
}
/** The slot whose word a piece is, when it is nothing else. */
const slotAt = (n: Node | Token): string | undefined => {
  if ('term' in n) return n.slot;
  const [first, ...more] = n.children.map(slotAt);
  return first !== undefined && more.every((x) => x === first) ? first : undefined;
};
const baseId = (is: string): string => is.split('/')[0];

function toReading(engine: Engine, n: Node | Token): Reading | null {
  if ('term' in n) {
    if (/~/.test(n.term)) return n.text.replace(/^,\s*/, '');
    if (n.term.startsWith("'") && !n.info) return null;
    if (n.info?.key) return String(n.info.key);
    return n.term === 'COUNTOF' ? n.text.replace(/ of$/, '') : n.text;
  }
  const meta = engine.compiled.meta.get(n.id);
  if (!meta) return null;
  if (meta.shape === 'word') return (meta.word as { key: string }).key;
  const parts: { label: string; reading: Reading }[] = [];
  /** The words among them that fill a slot of the line. */
  const filled: Record<string, string> = {};
  /** What the forms of the words written here add to this piece (`number: many`). */
  const added: [string, string][] = [];
  n.children.forEach((c, i) => {
    const label = meta.labels[i];
    if (!label) return;
    const r = toReading(engine, c);
    if (r !== null) parts.push({ label, reading: r });
    const slot = typeof r === 'string' ? slotAt(c) : undefined;
    if (slot) filled[r as string] = slot;
    const info = 'term' in c ? c.info : undefined;
    const sets = info && engine.roleSets.get(`${info.kind}.${info.role}`);
    if (sets) added.push(sets);
  });
  if (meta.shape === 'class' || meta.shape === 'pass') return parts[0]?.reading ?? null;
  const is = meta.tag ? `${meta.template}/${meta.tag}` : (meta.template as string);
  const at = startOf(n);
  if (meta.shape === 'list') {
    const items: Reading[] = [];
    let join = '';
    for (const p of parts) {
      if (p.label === 'join') join = p.reading as string;
      else if (typeof p.reading === 'object' && p.reading.is === is && Array.isArray(p.reading.items))
        items.push(...(p.reading.items as Reading[]));
      else items.push(p.reading);
    }
    const node: ReadingNode = { is, at, join, items };
    ENDS.set(node, endOf(n));
    if (Object.keys(filled).length) FILLED.set(node, filled);
    return node;
  }
  if (meta.shape === 'seq') {
    const items: Reading[] = [];
    for (const p of parts) {
      if (typeof p.reading === 'object' && p.reading.is === is && Array.isArray(p.reading.items))
        items.push(...(p.reading.items as Reading[]));
      else items.push(p.reading);
    }
    if (items.length === 1) return items[0];
    const node: ReadingNode = { is, at, items };
    ENDS.set(node, endOf(n));
    if (Object.keys(filled).length) FILLED.set(node, filled);
    return node;
  }
  const out: ReadingNode = { is, at, ...(meta.fixed ?? {}) };
  ENDS.set(out, endOf(n));
  if (Object.keys(filled).length) FILLED.set(out, filled);
  for (const p of parts) {
    if (typeof p.reading === 'object' && engine.templates.get(baseId(p.reading.is))?.inline) {
      const { is: _is, at: _at, ...own } = p.reading;
      Object.assign(out, own);
      const its = FILLED.get(p.reading);
      if (its) FILLED.set(out, { ...its, ...FILLED.get(out) });
      continue;
    }
    const have = out[p.label];
    if (have === undefined) out[p.label] = p.reading;
    else out[p.label] = Array.isArray(have) ? [...have, p.reading] : [have as Reading, p.reading];
  }
  for (const [name, text] of Object.entries(meta.said ?? {})) if (out[name] === undefined) out[name] = text;
  for (const [name, value] of added) if (out[name] === undefined) out[name] = value;
  const t = engine.templates.get(meta.template as string);
  return t?.run ? attach(engine, out, t) : out;
}

/** The nouns in a reading, in the order written, without looking inside another noun. */
function findNouns(
  engine: Engine,
  r: Reading | Reading[] | string | number | undefined,
  out: ReadingNode[] = [],
): ReadingNode[] {
  if (r === undefined || typeof r === 'string' || typeof r === 'number') return out;
  if (Array.isArray(r)) {
    for (const x of r) findNouns(engine, x, out);
    return out;
  }
  if (engine.templates.get(baseId(r.is))?.opens) {
    out.push(r);
    return out;
  }
  for (const [k, v] of Object.entries(r))
    if (k !== 'is' && k !== 'at' && k !== 'filters') findNouns(engine, v as Reading, out);
  return out;
}

/**
 * A run: each link after the head joins the noun its template names. The result is the head.
 * `nearest` is the last noun written before the link, `first` the first noun of the run, `like`
 * the noun that the last link of the named templates joined. A run with no head written has an
 * implied one (`anything`): its first filter describes that, and the result keeps the run.
 */
function attach(engine: Engine, run: ReadingNode, t: TemplateDef): Reading {
  const list: Reading[] = [];
  let head = run.head as Reading;
  if (t.implied) {
    head = { is: t.implied.is, at: run.at, word: t.implied.word };
    list.push({ is: '(first)', at: run.at, what: run.first as Reading });
  }
  const links = run.links as Reading | undefined;
  if (links !== undefined) {
    if (
      typeof links === 'object' &&
      Array.isArray(links.items) &&
      !engine.templates.get(baseId(links.is))?.attach
    )
      list.push(...(links.items as Reading[]));
    else list.push(links);
  }
  const nouns = findNouns(engine, head);
  const lastOf = new Map<string, ReadingNode>();
  for (const link of list) {
    if (typeof link !== 'object') continue;
    const lt = engine.templates.get(baseId(link.is));
    let target: ReadingNode | undefined;
    if (lt?.attach === 'first') target = nouns[0];
    else if (lt?.attach === 'like') {
      for (const id of lt.like ?? []) target ??= lastOf.get(id);
      if (!target)
        throw new ReadError(
          link.at,
          lt.miss ?? `this needs ${(lt.like ?? []).join(' or ')} before it, to say what it describes`,
        );
    } else target = nouns[nouns.length - 1];
    if (!target) throw new ReadError(link.at, 'there is no thing before this for it to describe');
    lastOf.set(baseId(link.is), target);
    const what = link.what as Reading;
    // All that describes one noun is one list: one joiner, or none (each of them holds).
    const have = (target.filters as Reading[] | undefined)?.length ?? 0;
    const joiner = typeof link.join === 'string' ? link.join : undefined;
    if (joiner) {
      const before = (target.join as string | undefined) ?? (have > 1 ? 'and' : undefined);
      if (before && before !== joiner)
        throw new ReadError(
          link.at,
          `"${joiner}" here mixes two joiners in what describes one thing: a list uses one (after two descriptions with no word between them, the joiner is "and")`,
        );
      target.join = joiner;
    }
    target.filters = [...((target.filters as Reading[]) ?? []), what];
    nouns.push(...findNouns(engine, what));
  }
  if (!t.implied) return head;
  const { first: _first, links: _links, ...rest } = run;
  return { ...rest, head } as ReadingNode;
}

/** A reading on one line: `template(part=… part=…)`. The same tree, written to be compared. */
export function show(r: Reading | Reading[] | string | number): string {
  if (typeof r === 'string' || typeof r === 'number') return String(r);
  if (Array.isArray(r)) return `[${r.map(show).join(' ')}]`;
  const parts = Object.entries(r)
    .filter(([k]) => k !== 'is' && k !== 'at')
    .map(([k, v]) => `${k}=${show(v as Reading)}`);
  return parts.length ? `${r.is}(${parts.join(' ')})` : r.is;
}

type ReadResult =
  | { ok: true; reading: Reading; needsBefore?: string[] }
  | {
      ok: false;
      at: number;
      message: string;
      /** The word or name at the stop, when the grammar does not know it. */
      unknown?: string;
      expected?: string[];
      /** The line with one small change that makes it read, when there is one. */
      tryThis?: string[];
      /** The word that does not fit what it is said of, and the tag missing, when that is the stop. */
      lacks?: Misfit;
      /** The word nothing gives a meaning where it stands, when that is the stop. */
      unmeant?: Unmeant;
    };

/** Marks that end a piece: putting one in would "fix" almost any line, so no hint offers them. */
const ENDERS = new Set(["'.'", "';'", "'->'", "':'", "','"]);

/**
 * A line in which a unit stands after the number a reference or a quote holds (`"{{x}}" seconds`), with the
 * two as the one value they are, said to be of its kind (`"{{x}} seconds" duration`); undefined for any other.
 */
function amountWhole(text: string, count: Token | undefined, unit: Token): string | undefined {
  const family = /^(?:unit|measure)$/.test(String(unit.info?.kind)) ? unitFamily(unit.text) : undefined;
  const number = count && (/^(["'])(.*)\1$/s.exec(count.text)?.[2] ?? count.text);
  if (!family || !number || !(hasReference(number) || isBareNumber(number))) return undefined;
  const rest = text.slice(unit.at + unit.text.length);
  return `${text.slice(0, count.at)}"${number} ${unit.text}" ${family.vtype}${rest}`;
}

/**
 * One small change near the place a line stops, for each change that makes the whole line read:
 * a comma put before a joiner or taken away, `that` after it, parentheses round what another joiner
 * joined, two words swapped, a grammar word put in at the stop or one word before it, or the word at the
 * stop taken out.
 */
function repairs(
  engine: Engine,
  text: string,
  tokens: Token[],
  got: Token | undefined,
  expected: string[],
  words?: Words,
): string[] {
  const { defs, compiled, tables } = engine;
  const idx = got ? tokens.indexOf(got) : tokens.length;
  const fillers = new Set(defs.hints?.kinds ?? []);
  const never = new Set(defs.hints?.never ?? []);
  /** The joiner class of a step: what begins it, begins a new step. */
  const stepClass = Object.entries(defs.joinClasses).find(([, anchors]) =>
    anchors.some((a) => /^(Step|Phrase)$/.test(a)),
  )?.[0];
  const aliases = new Set(compiled.forms.filter((f) => f.alias).map((f) => f.text));
  const order = [
    ...defs.words.filter((w) => fillers.has(w.kind)).map((w) => w.key),
    ...(defs.marks ?? []).map(([m]) => m),
  ];
  const first = new Set(order);
  /** Words that carry a meaning of their own: a hint puts one in only to finish a word of several. */
  const meaning = new Set(compiled.forms.filter((f) => !fillers.has(f.kind)).map((f) => f.text));
  const multi = compiled.forms.map((f) => f.text).filter((f) => f.includes(' '));
  const finishes = (before: string | undefined, word: string): boolean =>
    before !== undefined &&
    multi.some((f) => f === `${before} ${word}` || f.startsWith(`${before} ${word} `));
  /** The grammar words that could stand where these terminals are expected: plain ones, then joiners. */
  const wordsFor = (terms: string[], before?: string): { plain: string[]; joiners: string[] } => {
    const plain: string[] = [];
    const joiners: string[] = [];
    for (const e of terms) {
      if (ENDERS.has(e)) continue;
      if (e.startsWith("'")) {
        const word = e.slice(1, -1);
        if (!never.has(word) && (!meaning.has(word) || finishes(before, word))) plain.push(word);
      } else if (/^,?[a-z]+~/.test(e)) joiners.push(e.replace(/~.*$/, '').replace(/^,/, ', '));
      else if (e.endsWith('!')) {
        // One word stands for its class: the first that is no alias, of a kind a hint may put in.
        for (const [w, entry] of compiled.lexicon)
          if (entry.term === e && entry.info && fillers.has(entry.info.kind) && !aliases.has(w)) {
            plain.push(w);
            break;
          }
      }
    }
    // Grammar words first, in the grammar's own order (the article `the` before `a`), never in the
    // order the templates happen to name them.
    const rank = (w: string) => {
      const k = order.indexOf(w);
      return k < 0 ? order.length : k;
    };
    const tidy = (ws: string[]): string[] =>
      [...new Set(ws)]
        .filter((w) => !aliases.has(w))
        .sort((a, b) => Number(first.has(b)) - Number(first.has(a)) || rank(a) - rank(b));
    return { plain: tidy(plain), joiners: [...new Set(joiners)] };
  };
  const insertInto = (line: string, at: number, word: string): string =>
    at < line.length
      ? `${line.slice(0, at)}${word} ${line.slice(at)}`.replace(/ ,/g, ',')
      : `${line.trimEnd()} ${word}`;
  const startOfToken = (k: number): number => (k < tokens.length ? tokens[k].at : text.length);
  const keep = (lines: string[]): string[] => {
    const out: string[] = [];
    for (const t of [...new Set(lines)].slice(0, 400)) {
      if (out.length === 3) break;
      if (t !== text && read(engine, t, { hints: false, words }).ok) out.push(t);
    }
    return out;
  };
  const amount = got && amountWhole(text, tokens[idx - 1], got);
  if (amount !== undefined) return keep([amount]);
  // A comma that another member of a list stands after: its joiner belongs there, and no verb.
  const comma = got && tokens[idx - 1];
  if (got && comma?.text === ',') {
    const joined = defs.joiners.map((j) => `${text.slice(0, comma.at).trimEnd()} ${j} ${text.slice(got.at)}`);
    const lists = keep(joined);
    if (lists.length) return lists;
  }
  const tries: string[] = [];
  // A reference takes no how-many word in front of it: that stands in its form before `of` (`none of {{rows}}`),
  // and an article goes.
  const ref = got?.term === 'REF' ? idx : idx - 1;
  const many = tokens[ref - 1];
  if (many && tokens[ref]?.term === 'REF') {
    const is = compiled.forms.filter((f) => f.text === many.text);
    const forms = compiled.forms.filter((f) => is.some((w) => w.kind === f.kind && w.key === f.key));
    const put = (words: string) => `${text.slice(0, many.at)}${words}${text.slice(tokens[ref].at)}`;
    tries.push(...[many.text, ...forms.map((f) => f.text)].map((w) => put(`${w} of `)));
    if (is.some((w) => fillers.has(w.kind))) tries.push(put(''));
  }
  if (got) {
    const before = text.slice(0, got.at);
    const rest = text.slice(got.at + got.text.length);
    if (/^,?[a-z]+~/.test(got.term)) {
      // A joiner: with its comma, without it, or with `that`.
      const word = got.text.replace(/^,\s*/, '');
      if (got.term.startsWith(',')) tries.push(`${before.trimEnd()} ${word}${rest}`);
      else tries.push(`${before.trimEnd()}, ${word}${rest}`);
      tries.push(`${before}${got.text} that${rest}`);
      // A list uses one joiner: what the other one joined so far, as a group.
      const other = tokens.findLastIndex(
        (t, k) => k < idx && defs.joiners.includes(t.text) && t.text !== word && defs.joiners.includes(word),
      );
      for (let k = other - 1; k > 0; k--)
        tries.push(
          `${text.slice(0, tokens[k]!.at)}(${text.slice(tokens[k]!.at, got.at).trimEnd()}) ${text.slice(got.at)}`,
        );
    }
    // A comma where a joiner belongs.
    if (got.term === "','") for (const j of defs.joiners) tries.push(`${before.trimEnd()} ${j}${rest}`);
    const prev = tokens[idx - 1];
    // A member with no possessive (`the "Email" Textbox label`).
    if (prev && engine.compiled.members.has(got.text))
      tries.push(
        `${text.slice(0, prev.at + prev.text.length)}${prev.info?.role === 'many' && prev.text.endsWith('s') ? "'" : "'s"} ${text.slice(got.at)}`,
      );
    // The word before and this one, the other way round (a name after its type).
    if (prev) tries.push(`${text.slice(0, prev.at)}${got.text} ${prev.text}${rest}`);
  }
  const here = wordsFor(expected, tokens[idx - 1]?.text);
  for (const w of here.plain) tries.push(insertInto(text, startOfToken(idx), w));
  if (idx > 0) {
    // One word earlier: what could have stood there is what the line up to it expects next.
    const head = parse(tables, tokens.slice(0, idx - 1));
    if (!head.ok && head.at < 0)
      for (const w of wordsFor(head.expected, tokens[idx - 2]?.text).plain)
        tries.push(insertInto(text, startOfToken(idx - 1), w));
  }
  // Two words: a mark and what it needs after it (`that is`).
  for (const w of here.plain.filter((x) => first.has(x))) {
    const line = insertInto(text, startOfToken(idx), w);
    const lexed = lex(engine, line, words);
    if (!lexed.ok) continue;
    const p = parse(tables, lexed.tokens);
    if (p.ok || !p.got || p.at !== startOfToken(idx) + w.length + 1) continue;
    // Not where a new step could begin: that would be a second step, not a repair of this one.
    if (p.expected.some((t) => engine.joinClass.get(t) === stepClass)) continue;
    for (const w2 of wordsFor(p.expected, w).plain) tries.push(insertInto(line, p.at, w2));
  }
  const found = keep(tries);
  if (found.length) return found;
  // What stands in a place of its own where only a bare thing may (`between the Cell in the 2nd Row and 5`),
  // as a group: up to the next joiner, the next mark, or the end.
  const after = (is: (t: Token) => boolean) => tokens.findIndex((t, k) => k > idx && is(t));
  const ends = [
    after((t) => defs.joiners.includes(t.text)),
    after((t) => ENDERS.has(t.term) || /^,/.test(t.term)),
    tokens.length,
  ];
  const groups: string[] = [];
  for (let k = idx - 1; got && k > Math.max(0, idx - 9); k--)
    for (const end of ends.filter((e) => e > idx))
      groups.push(
        `${text.slice(0, tokens[k]!.at)}(${text.slice(tokens[k]!.at, startOfToken(end)).trimEnd()}) ${text.slice(startOfToken(end))}`.trimEnd(),
      );
  const grouped = keep(groups);
  if (grouped.length) return grouped.slice(0, 1);
  // Nothing so far: a joiner put in, or the word at the stop taken out. Both change more.
  const last = here.joiners.map((w) => insertInto(text, startOfToken(idx), w));
  if (got)
    last.push(`${text.slice(0, got.at)}${text.slice(got.at + got.text.length)}`.replace(/\s+/g, ' ').trim());
  return keep(last);
}

/** A word that is not known: the known words spelt nearly like it that make the line read. */
function respell(engine: Engine, text: string, at: number, words?: Words): string[] {
  const word = /^[\w-]+/.exec(text.slice(at))?.[0];
  if (!word) return [];
  const known = [...new Set(engine.compiled.forms.map((f) => f.text))].filter((f) => !f.includes(' '));
  const off = (f: string) => editDistance(f.toLowerCase(), word.toLowerCase(), 2);
  return respelt(engine, text, at, word, known, off, words).map((r) => r.line);
}

/** A known word in a line's place of another, how far off it is spelt, and the line with it. */
interface Respelt {
  word: string;
  off: number;
  line: string;
}

/** The known words at most two letters off that make the line read in place of a word, the nearest first. */
function respelt(
  engine: Engine,
  text: string,
  at: number,
  word: string,
  known: string[],
  off: (known: string) => number,
  words?: Words,
): Respelt[] {
  const near = known
    .map((w) => ({ word: w, off: off(w) }))
    .filter((x) => x.off <= 2)
    .sort((a, b) => a.off - b.off);
  const out: Respelt[] = [];
  for (const n of near.slice(0, 12)) {
    if (out.length === 3) break;
    const line = `${text.slice(0, at)}${n.word}${text.slice(at + word.length)}`;
    if (read(engine, line, { hints: false, words }).ok) out.push({ ...n, line });
  }
  return out;
}

const letters = (w: string): string => [...w].sort().join('');

/**
 * How far off a name is spelt from a type's, word by word, so that `Red Button` is no slip for `Add
 * Button`: letters that only changed places are the smallest slip, and two letters off is another word
 * where the word is short. A space more or less is a slip too.
 */
function slip(type: string, name: string): number {
  const [is, said] = [type, name].map((x) => x.toLowerCase().split(' '));
  if (is.length !== said.length) return is.join('') === said.join('') ? 1 : Infinity;
  return is.reduce((sum, word, i) => {
    if (letters(word) === letters(said[i])) return sum;
    const off = editDistance(word, said[i], 2);
    return sum + (off <= (said[i].length > 6 ? 2 : 1) ? off : Infinity);
  }, 0);
}

/**
 * The names in a line that no definition has, which read as types of their own (`openNames`), each with
 * the types' names spelt nearly like it and the line with each in its place. A project's type may be
 * known only when its tests run, so such a name is never refused; a near one is worth asking about.
 */
export function unknownNames(engine: Engine, text: string): { name: string; at: number; near: Respelt[] }[] {
  const lexed = lex(engine, text);
  if (!lexed.ok) return [];
  const forms = engine.compiled.forms.filter((f) => f.kind === 'type' && /^[A-Z]/.test(f.text));
  const types = [...new Set(forms.map((f) => f.text))];
  const typeOf = (word: string) => engine.compiled.capitals.get(word)?.info?.key ?? word;
  return lexed.tokens
    .filter((t) => t.info?.open)
    .map(({ text: name, at }) => {
      const near = respelt(engine, text, at, name, types, (type) => slip(type, name));
      // The nearest only, each type once (its singular or its plural).
      const seen = new Set<unknown>();
      return {
        name,
        at,
        near: near.filter(
          (n) => n.off === near[0].off && !seen.has(typeOf(n.word)) && seen.add(typeOf(n.word)),
        ),
      };
    });
}

/** Every template node of a reading, in the order written. */
function walk(r: Reading | Reading[] | string | number, visit: (n: ReadingNode) => void): void {
  if (Array.isArray(r)) for (const x of r) walk(x, visit);
  else if (typeof r === 'object') {
    visit(r);
    for (const [k, v] of Object.entries(r)) if (k !== 'is' && k !== 'at') walk(v as Reading, visit);
  }
}

const startedAt = new WeakMap<Compiled, Map<string, Tables>>();

/**
 * Read a piece of a line as the piece it is (a thing, a claim, a filter): the engine's own words
 * and rules, started at what a template makes instead of at a line.
 */
function readAs(engine: Engine, text: string, makes: string, opts: ReadOptions = {}): ReadResult {
  const by = startedAt.get(engine.compiled) ?? new Map<string, Tables>();
  startedAt.set(engine.compiled, by);
  let tables = by.get(makes);
  if (!tables) by.set(makes, (tables = buildTables(makes, engine.compiled.productions, { mode: 'lalr' })));
  return read({ ...engine, tables }, text, { hints: false, ...opts });
}

/**
 * Read a text as a thing: the one reading of a description, wherever one comes in (a step's slot, an
 * agent's find, a query, the dashboard's search, the Workbench's menus). It reads what stands where
 * a step names a thing or a value (`the "Save" Button`, `every Row in the "Orders" Table`,
 * `exactly 2 Buttons`) or where an action takes one (`3 checked "Agree" Checkboxes`, the first three
 * found), with the engine's own words and rules. The two places differ only in how many they take,
 * so a text reads in at most one of them, or the same in both.
 */
export function readThing(engine: Engine, text: string, opts: ReadOptions = {}): ReadResult {
  const named = readAs(engine, text.trim(), 'Any', opts);
  if (named.ok) return named;
  const acted = readAs(engine, text.trim(), 'ActAny', opts);
  return acted.ok ? acted : named;
}

interface ReadOptions {
  /** Offer small changes that make a refused line read (on by default). */
  hints?: boolean;
  /** Ask whether each word fits what it is said of (on by default): off gives the reading alone. */
  fits?: boolean;
  /**
   * What fills the line's slots for words. With none given, nothing is filled: the line is read once
   * with each word a slot lists, and each must read; of the words of a kind one at least must.
   */
  words?: Words;
}

/** What a slot for words may be filled with: each of these must read, and one at least of those. */
const choicesOf = (engine: Engine, { takes }: WordSlot): { each: Words; any: string[] } => ({
  each: [
    ...takes.listed,
    ...(takes.things.length || takes.values.length ? [undefined] : []),
    ...(takes.none ? [''] : []),
  ],
  any: wordsFor(engine.compiled.forms, takes).filter((w) => !takes.listed.includes(w)),
});

/** A line read with its slots for words filled in one way, and that way; `at` the slot still to say. */
function readWith(
  engine: Engine,
  text: string,
  slots: WordSlot[],
  opts: ReadOptions,
  words: Words = [],
): { got: ReadResult; words: Words } {
  const slot = slots[words.length];
  if (!slot) return { got: read(engine, text, { ...opts, hints: false, words }), words };
  const { each, any } = choicesOf(engine, slot);
  const go = (w: string | undefined) => readWith(engine, text, slots, opts, [...words, w]);
  const saying = (r: ReturnType<typeof go>, w: string | undefined, none = ''): ReturnType<typeof go> => {
    if (r.got.ok) return r;
    const what = w === undefined ? 'a thing or a value' : w ? `"${w}"` : 'nothing';
    return {
      ...r,
      got: { ...r.got, message: `${none}with ${what} in ${slot.slot.written}, ${r.got.message}` },
    };
  };
  let first: ReturnType<typeof go> | undefined;
  let empty: typeof first;
  for (const w of each) {
    const r = go(w);
    if (!r.got.ok) return saying(r, w);
    // Read as with a word where it can be: the reading holds the slot then, and is written back with it.
    if (w !== '') first ??= r;
    else empty = r;
  }
  if (!any.length) return (first ?? empty) as ReturnType<typeof go>;
  let furthest: { r: ReturnType<typeof go>; w: string } | undefined;
  for (const w of any) {
    const r = go(w);
    if (r.got.ok) return first ?? r;
    if (!furthest || r.got.at > (furthest.r.got as { at: number }).at) furthest = { r, w };
  }
  const { r, w } = furthest as NonNullable<typeof furthest>;
  return saying(r, w, 'the line reads with no word of its slot: ');
}

/** A line whose slots for words are not filled: read with what may fill them. */
function readUnfilled(engine: Engine, text: string, slots: WordSlot[], opts: ReadOptions): ReadResult {
  const { got, words } = readWith(engine, text, slots, opts);
  if (got.ok || opts.hints === false) return got;
  const hinted = read(engine, text, { ...opts, words });
  return { ...got, ...(!hinted.ok && hinted.tryThis ? { tryThis: hinted.tryThis } : {}) };
}

/** The slots of a line that are filled before it is read. */
export function wordSlots(engine: Engine, text: string): WordSlot[] {
  return slotsIn(text).flatMap(({ at, end, slot }) => {
    const takes = slotTakes(engine.defs, slot);
    return beforeReading(takes) ? [{ at, end, slot, takes }] : [];
  });
}

/**
 * For each slot of a line that takes words: the words of it the line reads with, as its menu offers
 * them. A word is offered once, in its own form where the line reads with that one.
 */
export function wordsThatRead(
  engine: Engine,
  text: string,
): { at: number; end: number; written: string; words: string[] }[] {
  const slots = wordSlots(engine, text);
  const base = readWith(engine, text, slots, {});
  return slots.map(({ at, end, slot, ...x }, k) => {
    const { each, any } = choicesOf(engine, { at, end, slot, ...x });
    const may = new Set(any);
    const byWord = new Map<string, string[]>();
    for (const f of engine.compiled.forms) {
      if (!may.has(f.text) || !x.takes.words.includes(f.kind)) continue;
      const forms = byWord.get(`${f.kind} ${f.key}`) ?? [];
      byWord.set(`${f.kind} ${f.key}`, f.text === f.key ? [f.text, ...forms] : [...forms, f.text]);
    }
    const reads = (w: string): boolean =>
      read(engine, text, { hints: false, words: base.words.map((b, j) => (j === k ? w : b)) }).ok;
    return {
      at,
      end,
      written: slot.written,
      words: [
        ...each.filter((w): w is string => !!w && reads(w)),
        ...new Set([...byWord.values()].flatMap((forms) => forms.find(reads) ?? [])),
      ],
    };
  });
}

export function read(engine: Engine, text: string, opts: ReadOptions = {}): ReadResult {
  const hints = opts.hints !== false;
  const { words } = opts;
  const lexed = lex(engine, text, words);
  if (!lexed.ok) {
    const { instead, ...no } = lexed;
    const reads = hints && instead?.find((line) => read(engine, line, { hints: false, words }).ok);
    const tryThis = !hints ? [] : reads ? [reads] : no.unknown ? respell(engine, text, no.at, words) : [];
    return tryThis.length ? { ...no, tryThis } : no;
  }
  if (!words && lexed.slots.length) return readUnfilled(engine, text, lexed.slots, opts);
  const parsed = parse(engine.tables, lexed.tokens);
  if (!parsed.ok) {
    const expected = [...new Set(parsed.expected.map((t) => engine.compiled.sample(t)))].sort();
    const at = parsed.at < 0 ? text.length : parsed.at;
    // A custom step where a line has a value: what is written so was meant as a text, or as what the step gives.
    const step = parsed.got?.term === 'CUSTOM' && customStepAt(text, at);
    if (step) {
      const said = text.slice(at, step.end);
      const quoted = `${text.slice(0, at)}${plainOf(said.slice(1, -1))}${text.slice(step.end)}`;
      const then = hints ? read(engine, quoted, { words }) : undefined;
      return {
        ok: false,
        at,
        message: `${said} is a custom step, and none stands here: it is an action, what it gives is \`it\` to the step after it, and a value in parentheses goes in double quotes`,
        // Another one after it goes in double quotes too.
        ...(then?.ok ? { tryThis: [quoted] } : then?.tryThis ? { tryThis: then.tryThis } : {}),
      };
    }
    if (parsed.got && lexed.tokens[lexed.tokens.indexOf(parsed.got) - 1]?.term === 'CUSTOMEND')
      return {
        ok: false,
        at,
        message: `"${parsed.got.text}" cannot stand after a custom step: it is an action, and what it gives is \`it\` to the step after it`,
        expected,
      };
    // Where it stops in a slot of a custom step, the words there may be a value.
    const begun = lexed.tokens.findLast((t) => t.term === 'CUSTOM' && t.at < at);
    const slot = begun && customStepAt(text, begun.at)?.pieces.find((p) => p.slot && p.at < at && at < p.end);
    const quoted = (hints && slot ? slotInQuotes(text, slot) : []).filter(
      (line) => read(engine, line, { hints: false, words }).ok,
    );
    const tryThis = !hints
      ? []
      : [...quoted, ...repairs(engine, text, lexed.tokens, parsed.got, parsed.expected, words)];
    return {
      ok: false,
      at,
      message: parsed.got ? `"${parsed.got.text}" cannot stand here` : 'the line stops too early',
      expected,
      ...(tryThis.length ? { tryThis } : {}),
    };
  }
  let reading: Reading;
  try {
    reading = toReading(engine, parsed.tree) as Reading;
  } catch (e) {
    if (e instanceof ReadError) return { ok: false, at: e.at, message: e.message };
    throw e;
  }
  // Partners: a template that needs one (`else` needs an `if`) takes the nearest earlier one that
  // is still free; at the very start of a line it may be on the line before.
  const free: ReadingNode[] = [];
  let needsBefore: string[] | undefined;
  let orphan: ReadingNode | undefined;
  walk(reading, (n) => {
    const needs = engine.templates.get(baseId(n.is))?.partner;
    if (needs) {
      let i = free.length - 1;
      while (i >= 0 && !needs.includes(baseId(free[i].is))) i--;
      if (i >= 0) free.splice(i, 1);
      else if (n.at === 0) needsBefore = needs;
      else orphan ??= n;
    }
    free.push(n);
  });
  // An adverb stands only where it applies: the template says what its adverb is on, the word what
  // it applies to (`loosely` compares; it says nothing of how to click).
  let misplaced: { at: number; message: string } | undefined;
  walk(reading, (n) => {
    if (misplaced || typeof n.adverb !== 'string') return;
    const site = engine.templates.get(baseId(n.is))?.adverbOn;
    const w = engine.defs.words.find((x) => x.key === n.adverb && x.kind === 'adverb');
    if (!site || !w?.appliesTo || site in w.appliesTo) return;
    const where = Object.keys(w.appliesTo)
      .map((k) => ADVERB_SITES[k as AdverbSite].split(' (')[0])
      .join(' or ');
    misplaced = {
      at: n.at,
      message: `"${n.adverb}" says ${where}; it does not go here, where it would say ${ADVERB_SITES[site].split(' (')[0]}`,
    };
  });
  if (misplaced) return { ok: false, ...misplaced };
  const idle = idleTime(reading);
  if (idle) return { ok: false, ...idle };
  // A custom step is one of those in force, each slot filled with what it takes.
  const other = opts.fits === false ? undefined : customProblem(engine, text, reading);
  if (other) {
    const { instead = [], ...no } = other;
    const tryThis = hints ? instead.filter((line) => read(engine, line, { hints: false, words }).ok) : [];
    return { ok: false, ...no, ...(tryThis.length ? { tryThis } : {}) };
  }
  // A word fits only what carries the tag it needs: a line that pairs one with a thing or a value
  // that lacks it is no line of the grammar, whoever wrote it.
  const misfit = opts.fits === false ? undefined : misfits(engine, reading)[0];
  if (misfit) return { ok: false, at: misfit.at, message: misfit.message, lacks: misfit };
  // A word nothing gives a meaning says nothing, and a line is never read as if it were not there.
  const nothing = opts.fits === false ? undefined : unmeant(engine, reading);
  if (nothing) return { ok: false, at: nothing.at, message: nothing.message, unmeant: nothing };
  if (orphan) {
    const t = engine.templates.get(baseId(orphan.is)) as TemplateDef;
    return {
      ok: false,
      at: orphan.at,
      message: t.miss ?? `this needs ${(t.partner ?? []).join(' or ')} before it on the line`,
    };
  }
  return needsBefore ? { ok: true, reading, needsBefore } : { ok: true, reading };
}
