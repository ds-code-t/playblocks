// The general hint system: a hint is a rule with a condition on a
// block, a sentence or a setting, a short message, and optionally a fix applied with one click.
// Hints live in one registry, like block info, so later ones are added the same way. The
// Workbench shows them on the block they concern (each can be dismissed, and turned off by kind);
// the agents' tools return the same hints with parse and check. Plain test runs never see them.
import {
  categoryNames,
  categoryWord,
  customTagOf,
  getCategory,
  STATE_SLOTS,
  suggestPlural,
} from '../describe/index.ts';
import { closest } from '../lexicon/index.ts';
import { checkItReach } from './itreach.ts';
import { catalogEntry, pathHead } from '../data/index.ts';
import { parseSentence, type StepAction } from './grammar.ts';
import { allActions } from './bind.ts';
import { missingTag, valueTagMissing, verbWord } from './tags.ts';

export interface Hint {
  /** The kind, for turning a kind off. */
  id: string;
  /** Which step (index in the list given) it concerns. */
  step: number;
  message: string;
  /** A fix: a sentence to insert before or after the step, or to put in its place. */
  fix?: { label: string; insert?: 'before' | 'after'; replace?: boolean; sentence: string };
  /** Code that can never run: the step itself (part of it), or the steps nested under it, shaded. */
  shade?: 'this' | 'nested';
}

export interface HintRule {
  id: string;
  /** What it is about, in a few words (for the list of kinds). */
  about: string;
  check(steps: StepInfo[], i: number): Omit<Hint, 'id' | 'step'> | undefined;
}

export interface StepInfo {
  sentence: string;
  actions: StepAction[];
  /** Why the sentence does not read, when it does not. */
  error?: string;
}

const rules = new Map<string, HintRule>();

/** Add a hint rule (later ones: other syntax, steps, configurations). */
export function defineHint(rule: HintRule): void {
  rules.set(rule.id, rule);
}

export function hintKinds(): { id: string; about: string }[] {
  return [...rules.values()].map((r) => ({ id: r.id, about: r.about }));
}

/** The hints for a list of steps in order (one test, flow or block body). */
export function hintsFor(sentences: string[], off: string[] = []): Hint[] {
  const steps: StepInfo[] = sentences.map((sentence) => {
    try {
      return { sentence, actions: parseSentence(sentence).actions };
    } catch (e) {
      return { sentence, actions: [], error: (e as Error).message };
    }
  });
  const out: Hint[] = [];
  for (const r of rules.values()) {
    if (off.includes(r.id)) continue;
    steps.forEach((_, i) => {
      const h = r.check(steps, i);
      if (h) out.push({ id: r.id, step: i, ...h });
    });
  }
  return out.sort((a, b) => a.step - b.step);
}

const cap = (w: string) => w.replace(/\b\w/g, (x) => x.toUpperCase());
const pluralOf = (word: string) => cap(categoryWord(word)?.pluralWord ?? suggestPlural(word));

// A sentence that does not read gets a hint saying why, so no hint is never silent.
defineHint({
  id: 'does-not-read',
  about: 'a step the grammar cannot read',
  check(steps, i) {
    const e = steps[i]!.error;
    return e ? { message: `This step does not read, so nothing else can be checked: ${e}` } : undefined;
  },
});

// A loop over every item on an empty set fails by default (batches 21 and 25: `every` needs at least
// one; the emptyEvery setting can lower it). The hint says so and offers the count check that makes
// the minimum explicit; `any` is the form that allows none.
defineHint({
  id: 'repeat-without-count',
  about: 'a repeat for every item with no count check before it',
  check(steps, i) {
    const rep = allActions(steps[i]!.actions).find((a) => a.verb === 'repeat' && a.each?.need === 'every');
    if (!rep?.each) return undefined;
    const prev = steps[i - 1]?.sentence ?? '';
    if (/\bcount\b/i.test(prev)) return undefined;
    const what = rep.each.what.trim();
    // "Row in the "Orders" Table" -> "Rows in the "Orders" Table"; data ({{orders}}) as it is.
    const m = /^([A-Z][\w ]*?)(\s+(?:in|of|on|below)\b[\s\S]*)?$/.exec(what);
    // The Rows count in the "Orders" Table; data as it is, with its count after it ({{orders}} count).
    const counted =
      m && !what.startsWith('{{') ? `the ${pluralOf(m[1]!)} count${m[2] ?? ''}` : `${what} count`;
    return {
      message:
        'An empty set fails `every` by default (the emptyEvery setting can lower it): this loop fails when there is nothing. Write `for any` to allow none, or check the count first to make the minimum explicit.',
      fix: {
        label: 'Add the count check before it',
        insert: 'before',
        sentence: `ensure ${counted} is at least 1`,
      },
    };
  },
});

/**
 * The pairings a type refuses, named in the hint and greyed in the Workbench's menus: a state the
 * type's accepts part does not list, and a verb needing a tag the type does not carry (`drag` needs
 * `draggable`). Runs are not changed.
 */
export function refusedPairings(actions: StepAction[]): string[] {
  const out: string[] = [];
  const state = (category: string | undefined, word: string | undefined) => {
    if (!category || !word) return;
    const takes = getCategory(category)?.accepts?.states;
    const w = word
      .replace(/^not\s+/i, '')
      .trim()
      .toLowerCase();
    // A check's claim is a state only when it is one (`contains "x"` is not).
    if (!STATE_SLOTS.includes(w)) return;
    if (takes && !takes.map((x) => x.toLowerCase()).includes(w))
      out.push(`the ${category} does not take ${w}`);
  };
  for (const a of allActions(actions)) {
    const t = a.target as { category?: string; variant?: string; states?: string[] } | undefined;
    for (const st of t?.states ?? []) state(t?.category, st);
    if (a.verb === 'assert' && typeof (a as { expect?: unknown }).expect === 'string')
      state(t?.category, (a as { expect: string }).expect);
    if (a.verb === 'assert' && (a as { expect?: string }).expect === 'compare') {
      const x = a as { op?: string; subject?: unknown; compare?: string };
      const miss = valueTagMissing(x.op, x.subject, x.compare);
      if (miss) out.push(miss);
    } else if (a.verb !== 'assert' && t?.category && getCategory(t.category)) {
      const need = missingTag(a.verb, t.category, t.variant);
      if (need) out.push(`the ${t.category} does not take ${verbWord(a.verb)}: it needs the tag ${need}`);
    }
  }
  return [...new Set(out)];
}

defineHint({
  id: 'type-does-not-take',
  about: 'a state or a verb its type does not take',
  check(steps, i) {
    const refused = refusedPairings(steps[i]!.actions);
    return refused.length
      ? {
          message: `${refused.join('; ')}: its type says what it takes (the states its accepts part lists, the verbs its tags allow), so this pairing is not one it offers`,
        }
      : undefined;
  },
});

// Unused names: a name given with `as` (save … as "total", for every Row as "row") that no step
// after it reads (`{{total}}`, `{{row.name}}`) in this test, flow or block body.
defineHint({
  id: 'unused-name',
  about: 'a name given with "as" that nothing uses',
  check(steps, i) {
    const names = new Set<string>();
    for (const a of allActions(steps[i]!.actions)) {
      if (a.saveAs) names.add(a.saveAs);
      const each = (a as { each?: { as?: string } }).each;
      if (each?.as) names.add(each.as);
    }
    const later = steps
      .slice(i)
      .map((x) => x.sentence)
      .join('\n');
    const unused = [...names].filter((n) => {
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return !new RegExp(`\\{\\{[^}]*\\b${esc}\\b`).test(later);
    });
    return unused.length
      ? {
          message: `${unused.map((n) => `"${n}"`).join(' and ')} ${unused.length > 1 ? 'are' : 'is'} saved here, but nothing after it in this test uses ${unused.length > 1 ? 'them' : 'it'} ({{${unused[0]}}})`,
        }
      : undefined;
  },
});

// Dead code: steps that can never run. "for no Row" runs its steps for each of none (zero
// times); an if comparing two plain values always holds or never does.
defineHint({
  id: 'dead-code',
  about: 'steps that can never run',
  check(steps, i) {
    const flat = (xs: StepAction[]): StepAction[] =>
      xs.flatMap((a) => (a.verb === 'group' ? flat((a as { group?: StepAction[] }).group ?? []) : [a]));
    const acts = flat(steps[i]!.actions);
    for (const [k, a] of acts.entries()) {
      const each = (a as { each?: { need?: string; what?: string; colon?: boolean } }).each;
      if (a.verb === 'repeat' && each?.need === 'no') {
        const rest = acts.slice(k + 1).length > 0;
        if (rest || each.colon)
          return {
            message: `"for no ${each.what}" runs its steps once for each of none, so ${rest ? 'the rest of this line' : 'the steps nested under it'} never run${rest ? 's' : ''}; to check there are none, write "ensure no ${each.what} exists"`,
            shade: rest ? 'this' : 'nested',
          };
      }
      const cond = (a as { cond?: { expect?: string; subject?: unknown; value?: unknown; op?: string } })
        .cond;
      if (a.verb === 'if' && cond?.expect === 'compare' && (cond.op === 'is' || cond.op === 'equals')) {
        const plain = (x: unknown) => typeof x === 'string' && !x.includes('{{');
        if (plain(cond.subject) && plain(cond.value)) {
          const holds = String(cond.subject).trim() === String(cond.value).trim();
          return {
            message: holds
              ? 'this if compares two fixed values that are equal: it always holds, so its else never runs'
              : 'this if compares two fixed values that differ: it never holds, so its steps never run',
            shade: 'this',
          };
        }
      }
    }
    return undefined;
  },
});

// A plural means two or more, as in plain English: say "any" when one is enough.
defineHint({
  id: 'plural-means-two',
  about: 'a plain plural, which needs at least two',
  check(steps, i) {
    for (const a of steps[i]!.actions) {
      // "the number of Rows" counts: the plural there is how people say it.
      if (a.verb === 'assert' && (a.expect === 'count' || a.expect === 'none')) continue;
      for (const t of [a.target, a.to]) {
        if (!t || 'it' in t) continue;
        if (t.plural && t.quantity === undefined && !t.every && t.category)
          return {
            message: `"${t.category}" in the plural means two or more. If one is enough, say "any ${cap(categoryWord(t.category)?.singular ?? t.category)}"; for each of them, "every".`,
          };
      }
    }
    return undefined;
  },
});

// A key read but never saved or checked (unfilled templates): a typo there quietly
// reads as null, or stays unfilled in text. Saved earlier in the same list, a data file's key, a
// named step, a reserved $ value, a source (env:, data:, ...) or a check (has a value, $default,
// is fully resolved) all count as known.
defineHint({
  id: 'unknown-key',
  about: 'a {{key}} that nothing saves, and nothing checks',
  check(steps, i) {
    const s = steps[i]!;
    if (s.error) return undefined;
    const saved = new Set<string>();
    const checked = new Set<string>();
    for (const [k, st] of steps.entries()) {
      for (const a of st.actions) {
        if (k < i && a.saveAs) saved.add(pathHead(a.saveAs));
      }
      for (const m of st.sentence.matchAll(
        /\{\{\s*([A-Za-z_][\w-]*)[^}]*\}\}\s+(?:has\s+a\s+value|has\s+no\s+value|is\s+fully\s+resolved)/gi,
      ))
        checked.add(m[1]!);
      for (const m of st.sentence.matchAll(
        /\$(?:default|hasValue|hasNoValue|ifEmpty|required)\(\s*([A-Za-z_][\w-]*)/g,
      ))
        checked.add(m[1]!);
    }
    const unknown: string[] = [];
    for (const m of s.sentence.matchAll(/\{\{\s*([A-Za-z_][\w-]*)(?=[\s.[}])/g)) {
      const head = m[1]!;
      if (saved.has(head) || checked.has(head) || unknown.includes(head)) continue;
      if (['it', 'true', 'false', 'null', 'parent'].includes(head)) continue;
      if (catalogEntry(head) || catalogEntry(head, 'call') || catalogEntry(head, 'flow')) continue;
      unknown.push(head);
    }
    // Only names this list could have saved: a list that saves nothing may read values saved by
    // its caller or an earlier test, so it gets no hint.
    if (!unknown.length || !steps.some((st) => st.actions.some((a) => a.saveAs))) return undefined;
    return {
      message: `${unknown.map((u) => `{{${u}}}`).join(', ')} ${unknown.length > 1 ? 'are' : 'is'} not saved before this step and not checked: a typo reads as nothing`,
    };
  },
});

// ---------- the locked grammar ----------

// Spell check from the same word list: an unknown type name is flagged with the closest
// known one; quoted values and template slots are never checked.
defineHint({
  id: 'spelling',
  about: 'an unknown type name, with the closest known one',
  check(steps, i) {
    const s = steps[i];
    // A name the Custom * fallback took is flagged too, so a typo never passes.
    const custom = s.actions
      .flatMap((a) => [a.target, a.to])
      .find((t) => t && !('it' in t) && (t as { custom?: boolean }).custom) as
      | { category?: string }
      | undefined;
    if (custom?.category) {
      const near = closest(
        custom.category,
        categoryNames()
          .filter((n) => n !== 'custom *')
          .map(cap),
      );
      return {
        message: near
          ? `"${custom.category}" is not a known type; it goes to Custom * (the <${customTagOf(custom.category)}> tag). Did you mean "${near}"?`
          : `"${custom.category}" is not a known type; it goes to Custom * (the <${customTagOf(custom.category)}> tag)`,
      };
    }
    if (!s.error || !/unknown element category "([^"]+)"/.test(s.error)) return undefined;
    const typed = /unknown element category "([^"]+)"/.exec(s.error)![1];
    const near = closest(typed, categoryNames().map(cap));
    return near ? { message: `"${typed}" is not a known type; did you mean "${near}"?` } : undefined;
  },
});

// `it` reaches the step it is nested in only through a colon with a subject: under a
// subjectless header (repeat 3 times:) it has nothing to point at, a save-time error.
defineHint({
  id: 'it-reach',
  about: '"it" under a header with no subject',
  check(steps, i) {
    if (!i) return undefined;
    const bad = checkItReach([
      { sentence: steps[i - 1].sentence, children: [{ sentence: steps[i].sentence }] },
    ]);
    return bad.length && steps[i - 1].sentence.trim().endsWith(':') ? { message: bad[0].message } : undefined;
  },
});
