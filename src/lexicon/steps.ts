// Sentence-level forms of the step grammar (batch 26 and 28). provisional P1: a phrase is one verb
// with its slots or one context (for, repeat, if); a sentence is phrases on one line; a step is a
// sentence with what is nested under its colon and the save-time
// checks that go with them. Parsing only; the runner in the steps module runs what is read here.
import { PbError } from '../registry/index.ts';
import type { Hint, Operand, ParseOptions } from './query.ts';
import { parseQuery } from './query.ts';
import { QUANTITY } from './quantity.ts';
import { singularOf } from './forms.ts';

// ---------- loops and waits (batch 28) ----------

export interface Limits {
  /** A time limit (`or 3 minutes`). */
  ms?: number;
  /** A pass limit (`or 5 times`). */
  times?: number;
}

export type LoopHead =
  /** for every|any|no <what> [as "name"] (batch 21, 28). */
  | { kind: 'for'; need: 'every' | 'any' | 'no' | 'count'; what: string; as?: string }
  /** repeat N times (a number, {{n}}, or anything read as times: `Rows count times`). */
  | { kind: 'times'; times: string }
  /** repeat until|while <claim> [or limits]. */
  | { kind: 'until' | 'while'; claim: string; limits?: Limits };

const DUR = String.raw`(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?)`;

export function durationMs(n: string, unit: string): number {
  const u = unit.toLowerCase();
  const f = /^ms|^milli/.test(u) ? 1 : /^h/.test(u) ? 3_600_000 : /^m/.test(u) ? 60_000 : 1000;
  return Number(n) * f;
}

/**
 * Limits with `or` at the end of a claim (batch 28): `... or 3 minutes or 5 times`. Gives the claim
 * without them. A limit ends the wait or loop quietly with true or false.
 */
export function splitLimits(text: string): { claim: string; limits?: Limits } {
  let rest = text.trim();
  const limits: Limits = {};
  for (;;) {
    const t = new RegExp(`\\s+or\\s+${DUR}$`, 'i').exec(rest);
    if (t && limits.ms === undefined) {
      limits.ms = durationMs(t[1], t[2]);
      rest = rest.slice(0, t.index).trimEnd();
      continue;
    }
    const n = /\s+or\s+(\d+)\s+times$/i.exec(rest);
    if (n && limits.times === undefined) {
      limits.times = Number(n[1]);
      rest = rest.slice(0, n.index).trimEnd();
      continue;
    }
    break;
  }
  return { claim: rest, ...(limits.ms !== undefined || limits.times !== undefined ? { limits } : {}) };
}

/**
 * A loop head: `for every Row as "order"`, `repeat 3 times`, `repeat until <claim> or 5 times`.
 * `repeat for every|any` (2026-12-03, dropped by batch 28) is read as `for` with a hint.
 */
const reWord = (w: string) => w.replace(/\s+/g, '\\s+');
const ACT_WRAPS = QUANTITY.filter((q) => q.shape === 'wrap' && q.act).map((q) => reWord(q.word));
const ACT_COUNTS = QUANTITY.filter(
  (q) => q.shape === 'count' && q.act && q.word !== 'exactly' && q.word !== 'the only',
).map((q) => reWord(q.word));
/** What may follow `for` when the set starts with a count: [count word] number, or the only. */
const COUNT_LEAD = `(?:(?:exactly|${ACT_COUNTS.join('|')})\\s+)?(?:\\d+|\\{\\{[^}]+\\}\\})|the\\s+only`;
/**
 * The start of a loop: `for` and a how-many word an action takes (quantity.ts). A loop is an action's
 * scope stretched over nested steps, so the words are not listed here: they are read from the table.
 */
export const LOOP_START = new RegExp(`^\\s*for\\s+(?:${ACT_WRAPS.join('|')}|${COUNT_LEAD})\\s`, 'i');
const FOR_WRAP = new RegExp(`^for\\s+(${ACT_WRAPS.join('|')})\\s+([\\s\\S]+)$`, 'i');
const FOR_COUNT = new RegExp(`^for\\s+((?:${COUNT_LEAD})\\s+[\\s\\S]+)$`, 'i');

export function parseLoopHead(phrase: string, hints: Hint[] = []): LoopHead | undefined {
  const s = phrase.trim();
  let m = /^repeat\s+for\s+(every|any)\s+([\s\S]+)$/i.exec(s);
  if (m) {
    hints.push({ from: 'repeat for', to: 'for', why: '"repeat for every" is now "for every" (batch 28)' });
    return forHead(m[1].toLowerCase() as 'every' | 'any', m[2]);
  }
  m = FOR_WRAP.exec(s);
  if (m) return forHead(m[1].toLowerCase() as 'every' | 'any' | 'no', m[2]);
  // A loop takes what an action takes (held 2026-12-11 18:25): a count or `the only` leads the set
  // and stays in it (for 3 Buttons, for at least 3 Rows, for the only 3 Rows).
  m = FOR_COUNT.exec(s);
  if (m) return forHead('count', m[1]);
  m = /^repeat\s+(until|while)\s+([\s\S]+)$/i.exec(s);
  if (m) {
    const { claim, limits } = splitLimits(m[2]);
    return { kind: m[1].toLowerCase() as 'until' | 'while', claim, ...(limits ? { limits } : {}) };
  }
  m = /^repeat\s+([\s\S]+?)\s+times$/i.exec(s);
  if (m) {
    const n = m[1].trim();
    if (!/^(\d+|\{\{[\s\S]+\}\}|"[^"]*"|[\s\S]+\s+count|count\s+of\s+[\s\S]+)$/.test(n))
      throw new PbError('E_INPUT', `repeat takes a number: "${n}" is not one`, {
        possibleCause: `this may be because "${n}" is a set, not a number; turn it into one with count (repeat ${n} count times)`,
      });
    return { kind: 'times', times: n };
  }
  m = /^repeat\s+(until|while)\s+([\s\S]+)$/i.exec(s);
  if (m) {
    const { claim, limits } = splitLimits(m[2]);
    return { kind: m[1].toLowerCase() as 'until' | 'while', claim, ...(limits ? { limits } : {}) };
  }
  if (/^repeat\s+/i.test(s) && !/^repeat\s+(for|until|while)\b/i.test(s))
    throw new PbError('E_INPUT', `repeat takes a number of times or a claim: "${s}"`, {
      possibleCause:
        'this may be because repeat does the same thing again by a count (repeat 3 times) or a claim (repeat until ...); going through members is "for every"',
    });
  return undefined;
}

function forHead(need: 'every' | 'any' | 'no' | 'count', rest: string): LoopHead {
  const as = /^([\s\S]+?)\s+as\s+"([^"]+)"$/i.exec(rest.trim());
  const what = (as ? as[1] : rest).trim();
  return { kind: 'for', need, what, ...(as ? { as: as[2] } : {}) };
}

/** Write a loop head back in its locked form. */
export function writeLoopHead(h: LoopHead): string {
  switch (h.kind) {
    case 'for':
      return `for ${h.need === 'count' ? '' : `${h.need} `}${h.what}${h.as ? ` as "${h.as}"` : ''}`;
    case 'times':
      return `repeat ${h.times} times`;
    default:
      return `repeat ${h.kind} ${h.claim}${writeLimits(h.limits)}`;
  }
}

export function writeLimits(l?: Limits): string {
  if (!l) return '';
  const parts: string[] = [];
  if (l.ms !== undefined) {
    const ms = l.ms;
    parts.push(
      ms % 3_600_000 === 0
        ? `${ms / 3_600_000} hour${ms === 3_600_000 ? '' : 's'}`
        : ms % 60_000 === 0
          ? `${ms / 60_000} minute${ms === 60_000 ? '' : 's'}`
          : ms % 1000 === 0
            ? `${ms / 1000} second${ms === 1000 ? '' : 's'}`
            : `${ms} ms`,
    );
  }
  if (l.times !== undefined) parts.push(`${l.times} times`);
  return parts.map((p) => ` or ${p}`).join('');
}

/** `wait until <claim> [or limits]` (batch 28): blocks and checks again and again. */
export function parseWaitUntil(phrase: string): { claim: string; limits?: Limits } | undefined {
  const m = /^wait\s+until\s+([\s\S]+)$/i.exec(phrase.trim());
  if (!m) return undefined;
  // "wait until the "X" step has finished" is the step wait (2026-12-03), not a claim.
  if (/\bstep\s+(has\s+finished|is\s+running|has\s+passed|has\s+failed)$/i.test(m[1])) return undefined;
  return splitLimits(m[1]);
}

// ---------- `no` and `not` with actions (batch 28) ----------

/**
 * An action that does nothing: `click no Button`, `do not click the Button`. Allowed (a templated
 * quantifier may fill in as no); typed literally it gets a quiet hint, and the report a short label.
 */
export function noAction(phrase: string): { phrase: string; why: 'no' | 'not' } | undefined {
  const s = phrase.trim();
  const not = /^(?:do\s+not|don't)\s+([\s\S]+)$/i.exec(s);
  if (not) return { phrase: not[1], why: 'not' };
  if (
    /^[a-z]+(?:\s+[a-z]+)?\s+no\s+(?=["'{A-Z\d])/i.test(s) &&
    !/^(ensure|verify|if|wait|for|repeat)\b/i.test(s)
  )
    return { phrase: s, why: 'no' };
  return undefined;
}

// ---------- one quantified slot per step (batch 28) ----------

/**
 * Quantifiers in two slots of one verb (`drag every Card to every Panel`) are a save-time error
 * unless the verb's definition says what they mean.
 */
export function checkQuantifiedSlots(slots: (Operand | undefined)[], verb: string, verbAllows = false): void {
  const q = slots.filter((s) => s?.kind === 'thing' && s.quant !== undefined && s.quant !== 'no');
  if (q.length > 1 && !verbAllows)
    throw new PbError('E_INPUT', `"${verb}" has a quantifier in two slots`, {
      possibleCause:
        'this may be because each to each or paired in order is not said; one quantified slot per step (batch 28), or a verb whose definition says what two mean',
    });
}

// ---------- `it` reach (batch 26) ----------

export interface StepNode {
  sentence: string;
  children?: StepNode[];
}

const IT = /(^|[\s,(])(it|them)(?=$|[\s,.)])/i;

/** Does a sentence end with a colon and have a subject that `it` can point at (batch 26)? */
export function subjectOfHeader(sentence: string): boolean {
  const s = sentence.trim();
  if (!s.endsWith(':')) return false;
  const body = s.slice(0, -1).trim();
  if (/^repeat\s+(\d+|\{\{[\s\S]+\}\}|[\s\S]+\s+count)\s+times$/i.test(body)) return false;
  if (/^repeat\s+(until|while)\b/i.test(body)) return false;
  if (/^(else|otherwise|try)$/i.test(body)) return false;
  return /["'A-Z{]/.test(body.replace(/^\w+\s+/, ''));
}

/**
 * The save check for `it` (batch 26): `it` looks first within its own step, at something named
 * before it; it reaches the parent only when the parent ends with a colon and has a subject. With a
 * subjectless parent (`repeat 3 times:`) it is an error, not a guess. Gives the problems found.
 */
export function checkItReach(
  steps: StepNode[],
  parentHasSubject = false,
): { sentence: string; message: string }[] {
  const out: { sentence: string; message: string }[] = [];
  for (const st of steps) {
    const m = IT.exec(st.sentence);
    if (m) {
      const before = st.sentence.slice(0, m.index);
      const namedBefore = /["A-Z{]|'[^']+'/.test(before.replace(/^\s*\w+/, ''));
      if (!namedBefore && !parentHasSubject)
        out.push({
          sentence: st.sentence,
          message: `"${m[2]}" has nothing to point at: nothing is named before it in its step, and the step it is nested in has no subject`,
        });
    }
    if (st.children?.length) out.push(...checkItReach(st.children, subjectOfHeader(st.sentence)));
  }
  return out;
}

// ---------- the sentence normaliser (batch 26; judgment call 5) ----------

/**
 * The normaliser's table: forms built before batch 17 that still parse, rewritten to the locked
 * form with a quiet hint. Each entry rewrites only where the result reads the same.
 */
const TABLE: {
  re: RegExp;
  to: string | ((...m: string[]) => string);
  toText?: string;
  why: string;
  from: string;
}[] = [
  {
    re: /^(\s*)repeat\s+for\s+(every|any)\b/i,
    to: (_m, sp, q) => `${sp}for ${q.toLowerCase()}`,
    from: 'repeat for every',
    why: '"repeat for every|any" is now "for every|any" (batch 28)',
  },
  {
    re: /\b(that|which)\s+(contains|contain)\b/g,
    to: 'containing',
    from: 'that contains',
    why: '"that" carries no meaning; the -ing form filters (batch 19)',
  },
  {
    re: /\b(that|which)\s+(?:is|are)\s+containing\b/g,
    to: 'containing',
    from: 'that is containing',
    why: '"that" carries no meaning; the -ing form filters (batch 19, 20)',
  },
  {
    // all is every (batch 25; round 2 finding 3: rewritten, not only hinted); `all of (…)` lists stay.
    re: /(^|\s)all\s+(?:the\s+)?(?=[A-Z])/g,
    to: (_m, sp) => `${sp}every `,
    toText: 'every',
    from: 'all',
    why: 'the quantifiers are every, any and no (batch 25)',
  },
  {
    re: /\bnone\s+of\s+the\s+/gi,
    to: 'no ',
    from: 'none of the',
    why: 'the quantifiers are every, any and no (batch 25)',
  },
];

/** Hints only: forms that still parse as they are, with what they would be written as. */
const HINT_ONLY: { re: RegExp; from: string; to: string; why: string }[] = [
  {
    re: /\bwithout\b/i,
    from: 'without',
    to: 'not with',
    why: 'no "without" keyword: it is "not with" (lexicon, negation)',
  },
  {
    re: /\bwhose\b/i,
    from: 'whose',
    to: 'with',
    why: '"whose" is not a built-in word: Row with a red Cell (lexicon, "No whose")',
  },
  {
    re: /(^|\s)[a-z][a-z0-9]*_[A-Z]/,
    from: 'variant_Type',
    to: "the type's own name",
    why: 'no variant syntax (batch 15, G161): a variant is a type of its own that builds on another (Searchable-Dropdown)',
  },
  {
    re: /$^/,
    from: 'is "…"',
    to: 'equals "…"',
    why: '"is" couples a state or a type; "equals" compares a value (batch 17)',
  },
];

/** Run fn on the parts of text outside double quotes and {{ }}. */
function outsideQuotes(text: string, fn: (part: string) => string): string {
  return text
    .split(/("(?:\\.|[^"\\])*"|\{\{[\s\S]*?\}\})/)
    .map((part, k) => (k % 2 ? part : fn(part)))
    .join('');
}

/**
 * Normalise a typed sentence (batch 26, judgment call 5): old forms rewritten to the locked ones
 * where the result reads the same, the rest only hinted. Words with meaning are kept; an unknown
 * word is never erased.
 */
export function normaliseSentence(sentence: string): { text: string; hints: Hint[] } {
  const hints: Hint[] = [];
  let text = sentence;
  for (const row of TABLE) {
    const next = outsideQuotes(text, (p) =>
      p.replace(row.re, (...m) => (typeof row.to === 'string' ? row.to : row.to(...(m as string[])))),
    );
    if (next !== text) {
      hints.push({
        from: row.from,
        to: typeof row.to === 'string' ? row.to : (row.toText ?? 'for'),
        why: row.why,
      });
      text = next;
    }
  }
  // After every, any and no the type is singular and the claim agrees (batch 25): `no Rows are` is
  // `no Row is`.
  text = outsideQuotes(text, (p) =>
    p.replace(
      /(?<!\b(?:with|has|have|containing|contains|contain|in|of|without)\s+)\b(every|any|no)\s+((?:[A-Z][\w-]*\s+)*)([A-Z][\w-]*)/g,
      (m, q: string, lead: string, last: string) => {
        const one = singularOf(last);
        if (!one || one.unsure || one.word === last) return m;
        return `${q} ${lead}${one.word}`;
      },
    ),
  );
  text = outsideQuotes(text, (p) =>
    p.replace(
      /(?<!\b(?:with|has|have|containing|contains|contain|in|of|without)\s+)\b((?:every|any|no)\s+(?:[A-Z][\w-]*\s+)*[A-Z][\w-]*)\s+are\b/g,
      '$1 is',
    ),
  );
  const parts = text.split(/("(?:\\.|[^"\\])*"|\{\{[\s\S]*?\}\})/);
  for (const h of HINT_ONLY) {
    const hit =
      h.from === 'is "…"'
        ? parts.some(
            (p, k) => k % 2 === 0 && /\b(?:is|are)\s+(?:not\s+)?$/.test(p) && parts[k + 1]?.startsWith('"'),
          )
        : parts.some((p, k) => k % 2 === 0 && h.re.test(p));
    if (hit) hints.push({ from: h.from, to: h.to, why: h.why });
  }
  const noop = noAction(text);
  if (noop && !/\{\{/.test(text))
    hints.push({
      from: noop.why === 'not' ? 'do not' : 'no',
      to: '',
      why: 'this action runs on nothing, so nothing is done (batch 28)',
    });
  return { text, hints };
}

/** The query of an action's object, read with filter forms only (a claim form there is read as its filter). */
export function actionQuery(src: string, opts: ParseOptions = {}): { query: Operand; hints: Hint[] } {
  const r = parseQuery(src, { ...opts, filterOnly: true });
  // `some` is a word for tests (quantity.ts): "at least one of them" does not say which to act on.
  if (r.query.kind === 'thing' && r.query.quant === 'some')
    throw new PbError('E_INPUT', `"some" does not say which to act on in "${src.trim()}"`, {
      possibleCause:
        'this may be because some is the word for checks (at least one passes); an action takes "any" (each one that exists) or "every"',
    });
  return r;
}
