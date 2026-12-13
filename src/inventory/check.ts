// The check over the word inventory (Dan, 2026-12-13 02:33: "the program would tell us … flags for
// different edge cases … why there's only one category with only one word in it … strict and
// mathematical"). It reports; it changes nothing. A flag is something for Dan to decide, not an error,
// except the few that make the inventory itself unreadable (`broken`).

import type { Category, Dropped, Entry, Uncovered } from './words.ts';

export type FlagKind =
  | 'broken' // the inventory itself is malformed: an unknown category, a key twice, no reason
  | 'single' // a category holds one word and does not say why
  | 'single-explained' // a category holds one word and says why
  | 'empty-category' // a category with no words
  | 'one-spelling-two-words' // the same written form belongs to two words
  | 'similar-alone' // a similar-word group of one
  | 'similar-across' // a similar-word group spanning categories
  | 'opposite' // an opposite that is not a state, or names no word
  | 'dropped-but-live' // a dropped word is also a live form
  | 'open' // a word still asked, not settled
  | 'review-call' // changed by a review's judgment call; waits for Dan's yes
  | 'fixed' // one word fixed inside a category that can be overridden, and why
  | 'code-uncovered' // the code reads it; listed as an older form for phase 1 to sort
  | 'code-lacks' // the inventory has it, the code does not read it (not built)
  | 'code-extra' // the code reads it, the inventory does not have it
  | 'code-dropped'; // the code still reads a dropped word (to build)

export interface Flag {
  kind: FlagKind;
  subject: string;
  detail: string;
}

export interface CodeWords {
  /** Where in the code the words come from. */
  source: string;
  words: string[];
}

/** The categories whose words the code lists (the others are marks, delimiters, names). */
const CODE_LISTED = new Set([
  'action-verb',
  'outcome-verb',
  'data-verb',
  'flow-verb',
  'failure-mode',
  'how-many',
  'position',
  'comparison',
  'relation',
  'state',
  'value-type',
]);

const norm = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * A spelling as the grammar tells words apart: case is meaning for a capitalised type name (the case
 * rule, batch 18: `Data` the element type and `data` the value type are two words; so are `Matches`
 * and the dropped `matches`). Everything else compares without case.
 */
const spelt = (s: string): string => {
  const t = s.trim().replace(/\s+/g, ' ');
  return /^[A-Z][a-z]/.test(t) ? t : t.toLowerCase();
};

/** The spellings a written form also takes in a claim (`in` / `is in`), for matching code lists. */
function variants(text: string): string[] {
  const t = norm(text);
  return [t, `is ${t}`, `are ${t}`, t.replace(/^is /, ''), t.replace(/^are /, '')];
}

export function checkInventory(
  categories: Category[],
  entries: Entry[],
  dropped: Dropped[],
  code: CodeWords[] = [],
  uncovered: Uncovered[] = [],
): Flag[] {
  const flags: Flag[] = [];
  const add = (kind: FlagKind, subject: string, detail: string) => flags.push({ kind, subject, detail });

  // The inventory itself.
  const catKeys = new Map<string, Category>();
  for (const c of categories) {
    if (catKeys.has(c.key)) add('broken', c.key, 'category listed twice');
    catKeys.set(c.key, c);
    if (!c.reason.trim() || !c.job.trim()) add('broken', c.key, 'category without a job or a reason');
    if (!['structure', 'grammar', 'vocabulary'].includes(c.layer))
      add('broken', c.key, 'category without a layer (structure, grammar or vocabulary)');
    if (c.review) add('review-call', c.key, `the category: review call ${c.review}`);
  }
  const byKey = new Map<string, Entry>();
  for (const e of entries) {
    if (byKey.has(e.key)) add('broken', e.key, 'word listed twice');
    byKey.set(e.key, e);
    if (!catKeys.has(e.category)) add('broken', e.key, `unknown category "${e.category}"`);
    if (!e.source.trim()) add('broken', e.key, 'no source');
    if (!e.forms.length) add('broken', e.key, 'no written form');
    if (e.status === 'open') add('open', e.key, e.note ?? 'asked, not settled');
    if (e.review) add('review-call', e.key, `review call ${e.review}`);
    if (e.fixed !== undefined) {
      if (!e.fixed.trim()) add('broken', e.key, 'fixed with no reason');
      else add('fixed', e.key, e.fixed);
    }
  }
  for (const d of dropped) if (d.review) add('review-call', d.text, `dropped: review call ${d.review}`);

  // Categories: empty, or one word.
  for (const c of categories) {
    const words = entries.filter((e) => e.category === c.key);
    if (!words.length) add('empty-category', c.key, c.job);
    else if (words.length === 1)
      add(
        c.single ? 'single-explained' : 'single',
        c.key,
        c.single ? `\`${words[0].key}\`: ${c.single}` : `only \`${words[0].key}\`: ${c.job}`,
      );
  }

  // One spelling, two words: a written form shared by two entries that are not similar words.
  const spelling = new Map<string, Entry[]>();
  for (const e of entries)
    for (const form of e.forms) {
      if (!form.text) continue;
      const k = spelt(form.text);
      const list = spelling.get(k) ?? [];
      if (!list.includes(e)) list.push(e);
      spelling.set(k, list);
    }
  for (const [text, list] of spelling) {
    if (list.length < 2) continue;
    const groups = new Set(list.map((e) => e.similar ?? e.key));
    if (groups.size < 2) continue;
    add('one-spelling-two-words', text, list.map((e) => `\`${e.key}\` (${e.category})`).join(', '));
  }

  // Similar-word groups.
  const groups = new Map<string, Entry[]>();
  for (const e of entries) if (e.similar) groups.set(e.similar, [...(groups.get(e.similar) ?? []), e]);
  for (const [g, list] of groups) {
    if (list.length < 2) add('similar-alone', g, `\`${list[0].key}\` names a group no other word joins`);
    const cats = new Set(list.map((e) => e.category));
    if (cats.size > 1) add('similar-across', g, `spans ${[...cats].join(', ')}`);
  }

  // Opposites.
  for (const e of entries) {
    if (!e.opposite) continue;
    const o = byKey.get(e.opposite);
    if (!o) add('opposite', e.key, `names \`${e.opposite}\`, which is not in the inventory`);
    else if (o.category !== 'state' || e.category !== 'state')
      add('opposite', e.key, `\`${e.opposite}\` is not a state; the opposites rule is for states`);
  }

  // Dropped words that are still live forms.
  for (const d of dropped) {
    const live = spelling.get(spelt(d.text));
    if (live)
      add(
        'dropped-but-live',
        d.text,
        `dropped (${d.source}) but a form of ${live.map((e) => `\`${e.key}\``).join(', ')}`,
      );
  }

  // The code.
  if (code.length) {
    const read = new Map<string, string>(); // word -> where the code reads it
    for (const c of code) for (const w of c.words) if (!read.has(norm(w))) read.set(norm(w), c.source);
    const live = new Set<string>();
    // A capitalised type name is not the lowercase word the code lists (the case rule).
    for (const e of entries)
      for (const form of e.forms)
        if (form.text && spelt(form.text) === norm(form.text))
          for (const v of variants(form.text)) live.add(v);
    const droppedSet = new Map(dropped.map((d) => [norm(d.text), d]));
    const uncoveredSet = new Map(uncovered.map((u) => [norm(u.text), u]));
    for (const [w, where] of read) {
      if (live.has(w)) continue;
      // Plain `not` and a live word is no word of its own (the opposites rule, 2026-12-12 14:27).
      if (w.startsWith('not ') && live.has(w.slice(4))) continue;
      const d = droppedSet.get(w) ?? droppedSet.get(w.replace(/^(is|are) /, '')) ?? droppedSet.get(`is ${w}`);
      const u = uncoveredSet.get(w);
      if (u) add('code-uncovered', w, `${u.what} (${where}); ${u.fits}`);
      else if (d)
        add(
          'code-dropped',
          w,
          `still read (${where}); dropped ${d.source}, instead: ${d.instead || 'nothing'}`,
        );
      else add('code-extra', w, `read by ${where}; not in the inventory`);
    }
    for (const e of entries) {
      if (!CODE_LISTED.has(e.category)) continue;
      for (const form of e.forms) {
        if (!form.text || /…|N\b|2nd|1g/.test(form.text)) continue;
        if (variants(form.text).some((v) => read.has(v))) continue;
        add(
          'code-lacks',
          form.text,
          `\`${e.key}\` (${e.category}, ${form.where}): not in the code's word lists`,
        );
      }
    }
  }
  return flags;
}

/** Counts by kind, in a fixed order, for the summary. */
export const FLAG_ORDER: FlagKind[] = [
  'broken',
  'one-spelling-two-words',
  'single',
  'similar-alone',
  'similar-across',
  'opposite',
  'dropped-but-live',
  'empty-category',
  'open',
  'review-call',
  'code-extra',
  'code-dropped',
  'code-uncovered',
  'code-lacks',
  'single-explained',
  'fixed',
];

export const FLAG_TITLES: Record<FlagKind, string> = {
  broken: 'The inventory is malformed',
  'one-spelling-two-words': 'One spelling, two words',
  single: 'A category with one word, no reason given',
  'similar-alone': 'A similar-word group of one',
  'similar-across': 'A similar-word group across categories',
  opposite: 'An opposite that does not fit the opposites rule',
  'dropped-but-live': 'A dropped word that is still a live form',
  'empty-category': 'A category with no words',
  open: 'Asked, not settled',
  'review-call': 'Changed by a review call, waiting for Dan',
  fixed: 'One word fixed where its category can be overridden, and why',
  'code-uncovered': 'The code reads an older form with no entry (phase 1 to sort)',
  'code-dropped': 'The code still reads a dropped word (to build)',
  'code-extra': 'The code reads a word the inventory lacks',
  'code-lacks': 'The inventory has a word the code does not read (not built)',
  'single-explained': 'A category with one word, and why',
};
