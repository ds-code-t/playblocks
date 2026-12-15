// Sentence-level forms of the step grammar (batch 26 and 28). provisional P1: a phrase is one verb
// with its slots or one context (for, repeat, if); a sentence is phrases on one line; a step is a
// sentence with what is nested under its colon and the save-time
// checks that go with them. Parsing only; the runner in the steps module runs what is read here.
import { PbError } from '../registry/index.ts';
import type { Hint, Operand, ParseOptions } from './query.ts';
import { parseQuery } from './query.ts';
import { QUANTITY } from './quantity.ts';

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
