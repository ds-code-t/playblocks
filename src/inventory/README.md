# inventory

The word inventory (asked by Dan, 2026-12-13 02:33): every reserved word of the grammar that has a meaning, each in exactly one category, with its written forms by position, its similar words, its opposite, its status (locked, held, open) and where it was decided. It records the decisions in `docs/design.md`; it does not drive the reader. Library side; depends on `registry`, `lexicon` and `steps` (to read the words the code knows).

- `words.ts`: the data. `CATEGORIES` (each with its job, the reason it is a category, where its words stand, and, for a category of one word by nature, why), `ENTRIES`, `DROPPED` (spellings gone with no hint, and what is written instead), `OPEN` (asked, not settled). A change to the grammar changes this file in the same commit.
- `check.ts`: `checkInventory` reports flags for Dan: a category with one word, one spelling for two words, a similar-word group of one or across categories, an opposite that is not a state, a dropped word that is still a live form, and, against the code, the words the code reads that the inventory lacks, the dropped words the code still reads, and the inventory's words the code does not read yet. `broken` flags mean the inventory itself is malformed (the test fails on them).
- `code.ts`: `codeWords` gathers the words the code keeps as data (the lexicon's word table, the older reader's verbs and comparison words).
- `report.ts`: `inventoryReport` writes the page `docs/review/word-inventory.md` (`npm run inventory`); the test fails when the page is out of date.
- Operations: `grammar.inventory [--category] [--word]`, `grammar.check [--code false]`.

Adding a word is adding a line to a category that exists; a new category needs a job and a reason.
