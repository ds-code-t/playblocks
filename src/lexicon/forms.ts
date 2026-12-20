// How English words change form. The usual rules (`formByRule`) are the one place a form is made
// when a definition gives none: the grammar makes every word's forms by them, and a word whose form
// they would get wrong gives it by hand in its definition. A short dictionary of irregular nouns is
// only the editor's guess for a type a project has not confirmed (`pluralOf`): a guess the rules
// made is marked unsure until the definition confirms it, and runs never read the dictionary.

/** Irregular plurals (singular -> plural), lowercase. */
const PLURALS: Record<string, string> = {
  child: 'children',
  person: 'people',
  man: 'men',
  woman: 'women',
  mouse: 'mice',
  foot: 'feet',
  tooth: 'teeth',
  goose: 'geese',
  datum: 'data',
  matrix: 'matrices',
  vertex: 'vertices',
  axis: 'axes',
  criterion: 'criteria',
  analysis: 'analyses',
  leaf: 'leaves',
  half: 'halves',
  shelf: 'shelves',
  knife: 'knives',
  life: 'lives',
  wife: 'wives',
  // Words that look plural-able but keep one form.
  loading: 'loading',
  info: 'info',
  information: 'information',
  media: 'media',
  series: 'series',
  species: 'species',
  news: 'news',
};

/** A form the usual rules make: a noun's plural, a verb's form after a named actor, its -ing and its past. */
export type RuleForm = 'plural' | 's' | 'ing' | 'past';

/** Its last consonant doubles before -ing and -ed: one syllable, one vowel, then one of these. */
const doubles = (w: string): boolean =>
  (w.match(/[aeiouy]+/g) ?? []).length === 1 && /[^aeiou][aeiou][bdgmnprt]$/.test(w);

/**
 * One written word in a form by the usual English rules: `box` boxes, `entry` entries, `go` goes,
 * `type` typing, `drag` dragging and dragged, `carry` carried. A word the rules get wrong (`overlap`,
 * `have`) gives its form by hand where it is defined.
 */
export function formByRule(w: string, form: RuleForm): string {
  if (form === 'plural' || form === 's') {
    if (/(s|x|z|ch|sh)$/i.test(w) || (form === 's' && /[^aeiou]o$/i.test(w))) return `${w}es`;
    if (/[^aeiou]y$/i.test(w)) return `${w.slice(0, -1)}ies`;
    return `${w}s`;
  }
  if (form === 'ing') {
    if (/[^aeiou]e$/.test(w) && w.length > 2) return `${w.slice(0, -1)}ing`;
    return `${doubles(w) ? w + w[w.length - 1] : w}ing`;
  }
  if (w.endsWith('e')) return `${w}d`;
  if (/[^aeiou]y$/.test(w)) return `${w.slice(0, -1)}ied`;
  return `${doubles(w) ? w + w[w.length - 1] : w}ed`;
}

/** Keep the capitals as typed: each word of the result starts as the typed word did. */
function keepCase(typed: string, word: string): string {
  if (!/^[A-Z]/.test(typed)) return word;
  if (typed === typed.toUpperCase() && typed.length > 1 && /[A-Z]{2}/.test(typed)) return word.toUpperCase();
  return word[0].toUpperCase() + word.slice(1);
}

/**
 * The editor's guess at the plural of a type name a project has not confirmed: only the last word
 * changes (`Column Header Cell` -> `Column Header Cells`). `unsure` when the last word is not in the
 * dictionary, so the rules made it.
 */
export function pluralOf(name: string): { word: string; unsure?: boolean } {
  const parts = name.trim().split(/\s+/);
  const last = parts.pop() ?? '';
  const lw = last.toLowerCase();
  if (/^[A-Z0-9]{2,}$/.test(last)) return { word: [...parts, `${last}s`].join(' ') }; // IDs
  const known = PLURALS[lw];
  const word = known ?? formByRule(lw, 'plural');
  return { word: [...parts, keepCase(last, word)].join(' '), ...(known ? {} : { unsure: true }) };
}

/** Levenshtein distance, for "did you mean" (spell check from the same word list). */
export function distance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** The closest of the known words to a typed one, when it is close enough to be a slip. */
export function closest(typed: string, known: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestD = Number.POSITIVE_INFINITY;
  for (const k of known) {
    const d = distance(typed.toLowerCase(), k.toLowerCase());
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  const limit = Math.max(1, Math.floor(typed.length / 4));
  return best !== undefined && bestD <= limit && bestD > 0 ? best : undefined;
}
