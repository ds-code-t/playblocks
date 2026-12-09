/* Autocomplete and spell check for typed steps (batch 20, G169): from the word list in force (the
   lexicon's words, the element types with their plurals, the verbs and actors), never from a
   general dictionary. Quoted values, slots, templates, patterns and numbers are never checked.
   Plain browser script; the unit tests load it in Node. */
(() => {
  /** The spans that are never checked: "text", 'slot', {{template}}, /regex/, [~tag: …~]. */
  const SKIP =
    /"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|\{\{[\s\S]*?(?:\}\}|$)|\[(~+)[\s\S]*?(?:\1\]|$)|\/(?:[^/\\\n]|\\.)+\//g;

  /** The words of a typed step, each with where it sits; skipped spans are left out. */
  function words(text) {
    const out = [];
    const t = String(text);
    let at = 0;
    const take = (part, base) => {
      for (const m of part.matchAll(/[A-Za-z][A-Za-z'-]*/g))
        out.push({ word: m[0], start: base + m.index, end: base + m.index + m[0].length });
    };
    for (const m of t.matchAll(SKIP)) {
      take(t.slice(at, m.index), at);
      at = m.index + m[0].length;
    }
    take(t.slice(at), at);
    return out;
  }

  /**
   * The vocabulary: every word the list in force knows, by its single words (multi-word forms such
   * as `starting with` split up), lowercase; types keep their capitals (case is a rule, batch 18).
   */
  function vocabulary({ words: list = [], types = [], verbs = [], actors = [] }) {
    const lower = new Set();
    const add = (w) => {
      for (const x of String(w).toLowerCase().split(/\s+/)) if (x) lower.add(x);
    };
    for (const w of [...list, ...verbs]) add(w);
    // Words every step may hold that are not query words: articles, the phrase joiners, keyboard and
    // place words the verbs take.
    for (const w of [
      'the',
      'a',
      'an',
      'then',
      'into',
      'from',
      'to',
      'on',
      'at',
      'it',
      'them',
      'is',
      'are',
      'has',
      'have',
      'do',
      'does',
      'times',
      'seconds',
      'second',
      'minutes',
      'minute',
      'hours',
      'hour',
      'ms',
      'until',
      'while',
      'repeat',
      'for',
      'if',
      'else',
      'try',
      'wait',
      'nd',
      'rd',
      'st',
      'th',
      'i',
      'my',
      'me',
      'user',
      'browser',
      'tab',
      'app',
      'page',
      'service',
      'dialog',
      'window',
      'desktop',
      'softly',
      'only',
      'by',
      'of',
      'when',
      'unless',
      'exist',
      'exists',
      'ensure',
      'verify',
      'way',
    ])
      lower.add(w);
    const typeWords = new Set();
    for (const t of types) for (const x of String(t).split(/\s+/)) if (x) typeWords.add(x);
    for (const a of actors) for (const x of String(a).split(/\s+/)) if (x) typeWords.add(x);
    return { lower, typeWords, all: [...lower, ...typeWords] };
  }

  /** Is a typed word known? Capitalised words are types (or a sentence's first word). */
  function known(vocab, w, first) {
    if (vocab.typeWords.has(w)) return true;
    const l = w.toLowerCase();
    if (vocab.lower.has(l)) return /^[a-z]/.test(w) || first || vocab.typeWords.has(w);
    // Ordinals and -ing/-s forms the list does not spell out are left to the parser.
    if (/^\d/.test(w)) return true;
    return false;
  }

  /**
   * Check a typed step: unknown words with the closest known one (from the lexicon's `closest`),
   * and completions for the word being typed at the end.
   */
  function check(text, vocab, closest, limit = 8) {
    const ws = words(text);
    const trailing = /[A-Za-z'-]$/.test(String(text));
    const unknown = [];
    ws.forEach((w, k) => {
      // The word being typed at the end is completed, not checked.
      if (trailing && k === ws.length - 1) return;
      if (known(vocab, w.word, k === 0)) return;
      const pool = /^[A-Z]/.test(w.word) && k ? [...vocab.typeWords] : [...vocab.lower];
      unknown.push({
        ...w,
        suggestion: closest(/^[A-Z]/.test(w.word) && k ? w.word : w.word.toLowerCase(), pool),
      });
    });
    let completions = [];
    const last = trailing ? ws.at(-1) : undefined;
    if (last) {
      const pre = last.word;
      const pool = /^[A-Z]/.test(pre) && ws.length > 1 ? [...vocab.typeWords] : [...vocab.lower];
      const lp = pre.toLowerCase();
      completions = pool
        .filter((x) => x.toLowerCase().startsWith(lp) && x.toLowerCase() !== lp)
        .sort((a, b) => a.length - b.length || a.localeCompare(b))
        .slice(0, limit);
    }
    return { unknown, partial: last, completions };
  }

  /** The text with one word replaced (a completion or a spelling fix). */
  function replace(text, w, by) {
    return `${text.slice(0, w.start)}${by}${text.slice(w.end)}`;
  }

  globalThis.pbWordCheck = { words, vocabulary, known, check, replace };
})();
