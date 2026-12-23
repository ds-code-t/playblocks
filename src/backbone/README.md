# backbone

The grammar backbone: a template language, a proof that every line has at most one reading, and a lookup of every word, form and template.

**At the core.** Every step is read by it: `src/steps/bind.ts` binds a reading into the runner's plan, which keeps the reading; `write.ts` here writes a reading back, the one writer; and `src/steps/core.ts` builds a project's grammar (the shipped definitions, the project's element types and value types, and what its profiles define, all through the proof). The backbone reads PlayBlocks' own element types and value types from their definitions (`typeNames('shipped')` in the element types' module, `shippedValueTypeTags` in the lexicon) and nothing of the running project: the steps module adds the project's types, made into words by the same `typeWord`.

How it works and why it is a proof: `docs/reference/grammar-backbone-math.md`. Every kind, template, word and example reading: `docs/reference/grammar-backbone.md` (generated).

## Commands

```
npx playblocks grammar.prove            # the proof; answers from the kept proof when no definition changed
npx playblocks grammar.prove --force    # build and check now
npx playblocks grammar.prove --tables lr1  # the exact tables: the same proof, much larger
npx playblocks grammar.lookup contains  # what a word, form, alias, fixed word, template, family, kind or slot is
npx playblocks grammar.read 'click the "Save" Button'   # a line's one reading and what each step stands under;
                                                        # or where it stops, what could stand there, and the nearest lines that read
npx playblocks grammar.templates --makes Filter         # the templates, all or some
npx playblocks grammar.tags                             # the tag library: for each tag the words and types carrying it, the words
                                                        # needing it, the verbs with the state each ends in, the states with their opposites
npx playblocks grammar.prove --profile Pega              # the proof for a profile's own words on top of the shipped ones
npx playblocks grammar.prove --try gesture.ts           # the same for one definition's file, before it is put in a profile
npx playblocks grammar.read 'nudge the Basket' --profile Pega   # read, look up or list under a profile (the one in force without it)
npm run backbone                        # after changing a shipped definition: prove, keep the hash, rewrite the reference pages
```

## Files

| File             | What it is                                                                                                                                                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language.ts`    | The template language: what a kind, a template and a word are, the pattern syntax, the forms made from a key. The one fixed layer, with `lr.ts`.                                                                                         |
| `lr.ts`          | The parser generator: LALR(1) tables (default) or canonical LR(1), every conflict reported with the words that lead to it. No dependencies.                                                                                              |
| `compile.ts`     | Definitions into one grammar over written words; the checks on the definitions themselves (complete, narrowed, one spelling one word).                                                                                                   |
| `engine.ts`      | `build` (tables, joiner classes, names, conflicts in words) and `read` (words, parse, attach), with the nearest lines that read for a refused line.                                                                                      |
| `scope.ts`       | `scopes`: what each step of a reading stands under (openers, conditions, mode words), and what a line hands down.                                                                                                                        |
| `definitions.ts` | PlayBlocks' own kinds, templates and words, written as a project would write them.                                                                                                                                                       |
| `parts.ts`       | What a word, a template and a kind of words are made of, each part with what it holds: the kinds of the registry and the check of a block's grammar are made of it.                                                                      |
| `fits.ts`        | Does a word fit where it stands: the tag a word needs, asked of what it is said of in a reading. The reader refuses a line by it.                                                                                                        |
| `times.ts`       | The time a claim looks back over (`was "Saving" in the last 5 seconds`): given back to the claim it ends, and refused where nothing looks back.                                                                                          |
| `quoted.ts`      | What the marks of a line tell before anything of it is read: where a text in single quotes ends, where a custom step stands, its fixed words and its slots.                                                                              |
| `customstep.ts`  | A custom step as the grammar knows it: the words its definition gives it, cut into fixed words and slots, and whether a line that writes one says one in force and fills each slot with what it takes.                                   |
| `slots.ts`       | The one reader of a kind (`Button/@typeable/number`): a slot's in a line, a function parameter's and what a definition gives; which words a slot takes, and when it is filled.                                                           |
| `slottext.ts`    | How a slot is written, as text alone: a page loads it (`lib/backbone/slottext.js`).                                                                                                                                                      |
| `readsas.ts`     | The kinds a value of a line may be read as where it stands, for its menu.                                                                                                                                                                |
| `tags.ts`        | The tag library, read off the words: who carries each tag, who needs it, which verb ends in which state.                                                                                                                                 |
| `project.ts`     | A project's own definitions on top of the shipped ones: what it may change, and the proof of the layers together. Reading a project's profiles is the steps module's, which hands them in (`onProjectGrammar`).                          |
| `examples.ts`    | The example sentences, and the sentences that must be refused.                                                                                                                                                                           |
| `prove.ts`       | The proof run, its hash, the kept proof (`proof.json`), and `engineFor`, which shares the tables of grammars that read alike.                                                                                                            |
| `lookup.ts`      | The lookup.                                                                                                                                                                                                                              |
| `report.ts`      | The generated page.                                                                                                                                                                                                                      |
| `write.ts`       | The one writer: a reading written back as a line by filling each template's pattern with its children; what was not edited keeps the line's own words, so an unedited reading gives its line exactly. Every line it writes is read back. |
| `ops.ts`         | The commands.                                                                                                                                                                                                                            |

Tests: `backbone.test.ts` (the proof, clashes, variants, attach, lookup, commands), `write.test.ts` (every example written back, as typed and from the templates alone; an edited reading), `rules.test.ts` (how-many words, groups, names, `save`), `scope.test.ts`, `hints.test.ts`, `pieces.test.ts` (a line cut into the pieces the blocks show), `customstep.test.ts`, `project.test.ts`, `catalog.test.ts` (every catalog type a word under each of its names; one name, one definition).

## Words and tags

A word says its facts once, on its own line in `definitions.ts`: its `tags` (the first is its group), the tag it `needs` of what it is said of, a state's `opposite`, the state a verb `ends` in, what a verb's step `gives` back. An element type and a value type carry tags that say what can be asked of them. `fits.ts` answers whether a word fits where it stands, on the reading: a verb is said of the thing it acts on, a state of the thing or value it is claimed of, a comparing word of what stands on its left, a value type of the thing it is read from, an adverb of the word it stands before. `read` refuses a line with a word that does not fit and names the tag missing; a reference, a thing named by where it sits and a thing compared as a value are known only when the step runs, and nothing is said of them. The same walk of the reading asks of each word whether anything gives it a meaning there (`Engine.meansNothing`, answered by whoever knows the meanings: `src/steps/meaning.ts`), and `read` refuses a line that holds one with none, naming it.

## Members

A member (`label`, `count`, `month`) is a word of its own kind, kept apart from the others (`Definitions.members`), so that it may be spelt like any of them: after a possessive (`'s`, or `'` after an s), `its`, `their` or `whose` nothing but a member may stand, and the reader takes the next word as one (`ownsNext`, worked out from the tables). A quote mark is a possessive right after a letter, a digit, a closing brace or a parenthesis; anywhere else it opens a value. An element type and a value type say which members they have (`has`, each with the kind of value it is), and `fits.ts` refuses a member that what stands before it does not have, one with or without a name in front where it takes none or one, and one a verb may not change. A value type right after a thing is a conversion (`the "Total" Cell money`) and takes no possessive.

## Custom steps

A custom step of the project's is written `'(apply discount to (the "Ada" Row) in (red))'`: its fixed words, with each slot in parentheses. `'(` opens one when the parenthesis is closed right before a closing `'`; `'(555) 123-4567'` is a value, and a value wholly in parentheses goes in double quotes or a double fence. No text in single quotes stands among its fixed words, so `'('` and `')'` far apart in a line are two texts. Inside, parentheses pair by depth, and quoted text and references are one piece. The text between two slots is one lexeme (`WORDS`), whatever words it holds. A slot is read as a thing or a value (`Any`); words that the slot of the step in force lists itself, and plain lower-case words that begin no thing, are a value as they are written (`PLAIN`, `plainFill`); where a line stops in a slot, the line with its words in quotes is offered. Four templates read every custom step of every project, so a project's steps add no template and no word, and the proof never changes for them. Which steps there are is handed in (`Engine.customSteps`, by `customKey`: the words with each slot emptied), and what a type and a written value may be (`Engine.mayBe`): with them `read` refuses a line whose words are no step's, naming the nearest, and a slot filled with what it does not take.

## A project's own definitions

`withProject` puts a project's definitions (`ProjectDefinitions`) on top of a set: any of `kinds`, `templates` and `words` (the shape they have in `definitions.ts`), `remove` (what is taken out, by its name, or by what it is where a name is a word's and a template's), `within`, `tags` and `tagged`. The steps module makes them from the definitions of the profiles in force (`grammarOf` in `src/steps/core.ts`: the innermost of each name, all over the shipped set at once), and a block's own unnamed profile gives them as they are.

The whole set goes through the same proof, and a set that does not pass never loads. A project may add anything; it replaces a shipped word by naming it under `remove` and giving it again; it may not take out or replace a word marked `fixed` or a word of a structure kind, nor give a name that is taken. What rests on what is taken out goes with it, unless it is given again: a word's variants, a kind's words and the templates bound to it, and the templates only that word's lines could hold (`unwritten`: the options of `open`, once nothing opens a thing), so each word that is not fixed can be taken out alone.

## Changing a shipped definition

The tables are kept under a hash of what they are made from (`Tabled` in `compile.ts`): they are given nothing else, so whatever rests on more is asked of the definitions themselves each time (`wordProblems`: the tags, a state's opposite, the state a verb ends in). Two grammars that read alike share their tables and never each other's words. The kept proof's hash is of everything a reading rests on, the tags too.

Edit `definitions.ts` (a word is one line; a template is one entry), then `npm run backbone`. If the proof fails it says which words or templates collide and the kept proof is left alone. If it passes, commit `proof.json` and the page with the change. A test fails when the kept hash is not the hash of the definitions.
