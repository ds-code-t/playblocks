# Review of the word inventory, 2026-12-13

Asked by Dan, voice, 2026-12-13 02:33 to 02:34: an inventory of every reserved word with a meaning, sorted into categories, and a mechanism in the program that flags what breaks the pattern, "so it's easy … not that every time we talk about it we have to check what did we do", and so that extending the grammar is "just plugging in a new special word in an existing category type". Chat `hold-1212b`, board claim `word-inventory-1213`. Separate from the phases of the core redesign; nothing in the grammar is changed.

## What was built

- **The inventory** (`src/inventory/words.ts`): 24 categories, each with its job, the reason it is a category, and where its words stand; 156 words, each in exactly one category, with its written forms by position, its similar words, its opposite, its status and where it was decided; 58 dropped spellings with what is written instead; 8 open questions.
- **The check** (`src/inventory/check.ts`, operation `grammar.check`): flags a category of one word, one spelling for two words, a similar-word group of one or across categories, an opposite that is not a state, a dropped word that is still a live form, and, against the code, the dropped words the code still reads, the words the code reads that the inventory lacks, and the inventory's words the code does not read yet.
- **The page** (`docs/review/word-inventory.md`, `npm run inventory`): the flags first, then every word by category. A unit test fails when the page is out of date, so the page cannot drift from the data.
- **Lookup** (operation `grammar.inventory --word <w>` or `--category <c>`): what a word is, its forms and where it was decided, without searching the record.

Checks: type check clean; boundary check ok; `src/inventory/inventory.test.ts` and the gaps and agent-guide tests pass (9). No browser tests (nothing in a page changed).

## Judgment calls made while sorting (for Dan)

1. **`then` is filed as a condition word**, beside `if`, `else` and `until`, since it ends their conditions. It could equally be a mark, beside the comma and the colon.
2. **`return` is filed as a flow verb.** The 13:45 to 14:22 hold calls it structure. Structure is fixed and not overridable; a verb can be overridden. Which is it?
3. **`not in` is listed as a relation** because the code keeps it as a word. By the opposites rule it is `in` with plain `not`, the same reason `without` and `while` were dropped.
4. **`has a value` is listed as a state.** Since `with` takes parts (01:09), `with a value` also reads as the part `value` after `with`; the two may be one thing.
5. **`count` is listed as a value type used as a part** (`the Rows count`).
6. **The adverb `numerically`** appears in the 13:08 hold only as an example; it is listed as open.

## Findings: where the pattern is not yet strict

In the order I would take them. Each is a decision, not a change made.

1. ~~**`is` is two words today.**~~ **Withdrawn (Dan, voice, 03:15):** this was settled already. `is` is one word, the similar word of `equals` (2026-12-11 23:08), and what follows it picks the check: a value compares (`is "Dan"`), a type checks the kind (`is a Row`), a state or a relation makes the claim; `was` is its past. The flag came from Claude filing the tense as a second word; the inventory now files `is`, `are`, `was`, `were` and `is a` as forms of one entry, and the category `tense` is gone.
2. **A claim is `is` plus the filter form, with three exceptions.** `is checked`, `is in`, `is greater than` all follow one rule, so the registry needs only the filter form and the rule. The exceptions: `exists` (no `is`), `has` (the claim form of `with`) and `has a value`. Keep them as named exceptions, or bring them under the rule (`is present` already is).
3. **Three categories hold one word**, each with a reason recorded: `opener` (`for`), `negation` (`not`), `naming` (`as`). `opener` could disappear: since 20:57 the same marks govern `for`, `if`, `until` and a relation in front, so `if`, `else` and `until` could join `for` as openers, and the category `condition` would go. Then `then` is a mark.
4. **`Matches`, the plural of the element type `Match`, has the spelling of the dropped comparison word `matches`.** The capital tells them apart, as with `data` and `Data`, which Dan accepted at 02:16.
5. **`that`** is read by the code as a structure word and has no category. Since 23:27 `the` and `a` are written forms of the default how-many word with no meaning; `that` is the same kind of thing: the written form of a state's filter after a pick (`Checkbox #2 that is checked`). It could be listed as that form of every state, not as a word.
6. **The default adverb has a name in the code, `normal`.** The 12:56 hold says each word names its default adverb, so the default has a name a reference can choose. Is it `normal`?
7. **The value type's name:** the record says `colour` and `pattern`; the code says `color` and `regex`. One spelling each to choose.
8. **Older verbs still built on dropped words:** `check the clip` and `check the frozen page` use `check`, dropped as a verb at 02:18; `set the browser's …`, `save the browser's …` and `clear the browser's …` are `set`, `save` and `clear` on a browser thing (cookies, storage) and could fold into those verbs.
9. **`to`** is read as a position word (`2nd to last`?) and is not in the record; `loose-address` is a value type with no decision behind it.
10. **`wait` with a time:** the 02:26 example writes `wait 1 second`, the 02:24 hold `wait for 2 seconds`. One form.

## Not built (from the code comparison)

Expected, since nothing of the last two locks is built: `set`, `present`, `from`, `pattern`, `query`, `data` and its variants, the group forms (`all of`, `any of`, `some of`, `none of`), `Match` and `Data`, and the rest listed under "not in the code's word lists" on the page. The code still reads 13 dropped spellings (`reload`, `click on`, `overwrite`, `red`, `as written` …), listed on the page under "to build".

## How to use it from now on

- Before a grammar question: `npx playblocks grammar.inventory --word <word>` (or read `docs/review/word-inventory.md`).
- When a decision changes the grammar: change `src/inventory/words.ts` in the same commit, run `npm run inventory`, and read the new flags.
