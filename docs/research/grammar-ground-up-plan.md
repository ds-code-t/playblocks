# Plan: the grammar from the ground up, with a proof (2026-12-13)

Talked through with Dan by voice, 2026-12-13 11:33 to 13:17 (chat `grammar-review-1213`). **This is the plan only. No research starts until Dan says so.**

The earlier review (`docs/review/grammar-review-2026-12-13.md`) and today's holds are **secondary ideas** (Dan, 12:03): inputs to test the new approach against, not its foundation.

## 1. The goal

A grammar that is **mathematically unambiguous**: every sentence that can be written has exactly one reading, and this is proven, not argued. People may still find a sentence hard to read; the machine never finds two meanings.

Focus on the math only. The Workbench and block look come later and follow from it.

## 2. Principles of the research (Dan, 13:11 and 13:17)

1. **Template first.** This is the main principle. A template says what may legally stand next to what, and in what order. Grammar is what is allowed, not what a word does when it runs.
2. **Templates belong to pairings of kinds, not to words.** A template names the kind on each side. It may tie several kinds together (`if`, an assertion holding a noun, `then`, a step). Each word only says which kind it is.
3. **One template can be shared by many words.** Adding or updating a word never touches the grammar. Changing a template is one edit in one place.
4. **A variant may only be stricter than its parent's template, never wider.** Example: a variant accepts only a Textbox where its parent takes any element. Narrowing removes sentences and never adds any, so it cannot create an ambiguity. The proof still checks it.
5. **No ambiguity, absolutely.** That includes the words and marks that do little by themselves but shape the structure and are needed for proper English: `than`, `that`, `then`, `to` in `set … to`, the comma and the colon.

## 3. The layers

Each layer depends on the one above it.

1. **The template language and the proof.** This is the only locked layer.
2. **Templates.** PlayBlocks ships its own as defaults, written exactly the way a project would write one. A project may add or edit templates, and the same proof checks them (principle 22: everything is definable and overridable). The structure for this is built now, even if the editing comes later.
3. **Words.** Every kind: element types and their variants, value types, verbs, query words, context words, conditionals, marks.

**Grammar and behavior are separate.** The proof sees only the pattern: where a word stands and what slots it has. What a word does when it runs (a wait, logging) can be overridden for any word, conditionals included, as long as its position stays the same.

## 4. What the research has to work out

### 4.1 The template language
- How a template is written: its kinds, its slots, the fixed words inside it, and what each slot accepts.
- How templates nest (a query inside a condition, a condition inside a step).
- Templates that need a partner: `else` stands only after an `if`.
- Tags (already held) as the way to limit what a slot accepts.

### 4.2 The smallest set of templates
Boil everything decided so far down to the fewest templates that cover it: actions, assertions, queries, contexts, conditionals, lists. Sort words by what they act on, how, and what stands on each side. Subcategories come in only if the research finds a need for them.

### 4.3 Kinds and their templates
- **Nouns (element types, value types)** have templates too, several small ones with one meaning each. They belong to the whole category, so a new type gets them all automatically. Examples:
  - `the 2nd Row` (a position before the noun)
  - `the Row "Dan"` (a value after it)
  - `the Row label` (a value type after it)
- **Two nouns side by side** have one fixed meaning: the value type on the right extracts from what is on its left (`the Textbox label`, `the address zip-code`).
- **Every type is a filter.** Every element type and value type has a query form and an assertion form, simply by being defined (held 12:37). `the Cell is an address` is the assertion; `the Cell that is an address` is the query. Case tells which kind of type it is.
- **Relative pseudo types** (proposed): Child, Parent, Descendant, Ancestor. Examples: `a Row with a Child that is a Cell`, `the Parent of the Focused element`. They are resolved from what stands on their left, while the focused element is resolved from the whole page. There would be no `is a parent of`.
- **Verbs.** A verb is defined by giving its key and picking one or more templates. Its forms, aliases, the kinds each slot accepts and its behavior are filled in under it. **Open:** which forms a verb must define (they mostly follow the subject: `click`, `clicks`).
- **Query words** (filters, covering assertions): one category, grouped by meaning (identity, order, inclusion, position; held 11:35). What stands on the right (a state, a type, a value, a thing) is always told apart by how it is written.
- **Context words and conditionals** get new words the same way, as long as each fits a template.

### 4.4 Words, forms and aliases
- **Each definition has one key, the word itself.** The engine generates every form (plural, tenses) and alias from it, and all of them go into the conflict check.
- **Completeness rule for filters.** A filter is not complete until it has its query form, its assertion form and its tenses. Other kinds list their own required forms.
- **A phrase with fixed words is one token** (`greater than`), so only whole phrases need to be unique.
- **Aliases may carry tags** saying where they fit. The editor swaps them in by context, as it swaps a verb's tense. The meaning underneath is identical.
- **One word may have several patterns.** An optional slot with a default is shorthand for two patterns: `enter "A"` means `enter "A" into` the Focused element. `contains "Dan"` and `contains a Cell` are two patterns of one word. Each pattern is its own rule to the proof.
- A rule for people, which the proof cannot check: two patterns that do very different things probably deserve different words.

## 5. The proof

- Write the core so that an LR-style parser generator can read it. The generator reporting **no conflicts** is the proof that every sentence has one reading. Proving a grammar unambiguous is impossible in general but guaranteed in this class.
- The check reruns **on every update** to the definitions (a word or template added, overridden or removed). It is cached by a **hash** of the full set of definitions.
- The passing hash is kept in Git as a record. The build still rechecks it on any change rather than trusting the file.
- An ambiguous definition can be written, but it never loads and never merges. The error names the words or templates that collide.

## 6. Order of work

1. **Part 1, on paper:** the mathematical patterns and how the system works, so that ambiguity is ruled out with a proof (Dan, 12:47).
2. **Part 2, on top of it:** the engines, in this repo beside the word inventory, as `npx playblocks grammar …` commands:
   - one that runs the proof;
   - one that looks up any word, form or template instantly.
   The record is the authority, not anyone's memory. Claude must be able to run both during a talk, for itself and for Dan.
3. **Afterwards:** editor block templates that show a consumer project how to define a new word by filling in its slots (Dan, 11:49). Each definition says where it fits, so the editor menus follow from it.

## 7. What counts as done (part 1)

- The template language is written down.
- The smallest set of templates covers every sentence locked so far.
- Every locked example sentence parses to exactly one reading, or has a cleaner wording proposed as a question for Dan (section 10).
- The proof passes, run by a parser generator over the templates.
- Example cases for each kind, including `before` and `after` on the page, in a Data list and in a list written in the text.

## 8. Inputs to test against (secondary ideas, held today, not locked)

- Comparisons and relations are one category of predicate words, grouped by meaning (11:35).
- The square of inverse pairs: `with` / `of` and `contains` / `in`; `contains` is similar to `with`, and `in` to `of` (11:35).
- `before` and `after` mean earlier or later in the order of what they compare: on the page for things, and in the list's own order for a Data list or a written list (11:33).
- Every element type and value type is a filter with both forms (12:37).
- The review's fixes F1 to F14 and calls J1 to J22, and its 26 questions (`docs/review/grammar-review-2026-12-13.md`).

## 9. After the research

- Rename Active Element to Focused Element ("active" also means pressed in browsers); cosmetic, after the research (12:38).
- Let projects add their own templates through the Workbench.

## 10. How the work is scoped (Dan, voice, 13:23)

- **A standalone backbone.** The engines are built and tested on their own: run from the command line and covered by unit tests. They are not integrated into PlayBlocks. They are designed so the project can be integrated into them later. No time goes on cosmetics, the Workbench or today's definition structure; that structure may be redesigned.
- **The locked sentences are a guide, not a constraint.** Aim to cover them. Where one would force a tweak or an ambiguity, don't bend the engine: propose a cleaner wording and list it as a question for Dan. Elegance wins over backward compatibility.
