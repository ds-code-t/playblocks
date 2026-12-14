# backbone

The grammar backbone (asked by Dan, 2026-12-13; brief: `docs/research/grammar-ground-up-plan.md`): a template language, a proof that every line has at most one reading, and a lookup of every word, form and template.

**At the core (2026-12-13, Dan, 17:18).** Every step is read by it: `src/steps/bind.ts` binds a reading into the runner's plan, `src/steps/write.ts` writes a plan back, and `src/steps/core.ts` builds a project's grammar (the shipped definitions, the project's element types and pattern names, and `grammar.json` at its root, all through the proof). The backbone itself still reads nothing of the running project: the steps module puts the two together. Report: `docs/review/grammar-core-2026-12-13.md`.

How it works and why it is a proof: `docs/research/grammar-backbone-math.md`. Every kind, template, word and example reading: `docs/research/grammar-backbone.md` (generated).

## Commands

```
npx playblocks grammar.prove            # the proof; answers from the kept proof when no definition changed
npx playblocks grammar.prove --force    # build and check now
npx playblocks grammar.prove --tables lr1  # the exact tables: the same proof, much larger
npx playblocks grammar.lookup contains  # what a word, form, alias, fixed word, template, family, kind or slot is
npx playblocks grammar.read 'click the "Save" Button'   # a line's one reading and what each step stands under;
                                                        # or where it stops, what could stand there, and the nearest lines that read
npx playblocks grammar.templates --makes Filter         # the templates, all or some
npx playblocks grammar.prove --definitions shop.json    # the proof for a project's own words on top of the shipped ones
npx playblocks grammar.keep shop.json                   # the same, and keep the passing proof beside the file (shop.proof.json)
npx playblocks grammar.read 'nudge the Basket' --definitions shop.json   # read, look up or list with a project's words
npm run backbone                        # after changing a shipped definition: prove, keep the hash, rewrite the page
```

## Files

| File               | What it is                                                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language.ts`      | The template language: what a kind, a template and a word are, the pattern syntax, the forms made from a key. The one locked layer, with `lr.ts`.   |
| `lr.ts`            | The parser generator: LALR(1) tables (default) or canonical LR(1), every conflict reported with the words that lead to it. No dependencies.         |
| `compile.ts`       | Definitions into one grammar over written words; the checks on the definitions themselves (complete, narrowed, one spelling one word).              |
| `engine.ts`        | `build` (tables, joiner classes, names, conflicts in words) and `read` (words, parse, attach), with the nearest lines that read for a refused line. |
| `scope.ts`         | `scopes`: what each step of a reading stands under (openers, conditions, mode words), and what a line hands down.                                   |
| `definitions.ts`   | PlayBlocks' own kinds, templates and words, written as a project would write them.                                                                  |
| `types.ts`         | The names of the catalog's element types: a copy, kept in step by `catalog.test.ts`.                                                                |
| `project.ts`       | A project's own definitions on top of the shipped ones: what it may change, the merged proof, the proof kept beside its file.                       |
| `examples.ts`      | The example sentences, and the sentences that must be refused.                                                                                      |
| `prove.ts`         | The proof run, its hash, and the kept proof (`proof.json`).                                                                                         |
| `lookup.ts`        | The lookup.                                                                                                                                         |
| `inventory-map.ts` | How the word inventory (`src/inventory`) is carried here, and how each older step form is sorted. Data; `inventory.test.ts` checks every line.      |
| `report.ts`        | The generated page.                                                                                                                                 |
| `ops.ts`           | The five commands.                                                                                                                                  |

Tests: `backbone.test.ts` (the proof, clashes, variants, attach, lookup, commands), `rules.test.ts` (how-many words, groups, names, `save`), `scope.test.ts`, `hints.test.ts`, `project.test.ts`, `inventory.test.ts`, `catalog.test.ts`.

## A project's own definitions

A JSON file with any of `kinds`, `templates`, `words` (the same shape as in `definitions.ts`), `remove` (keys of shipped words to take out), `within`, `examples` (lines that must read) and `refused` (lines that must not):

```json
{
  "words": [
    { "key": "Basket", "kind": "type" },
    {
      "key": "nudge",
      "kind": "verb",
      "uses": [{ "template": "action.do", "accepts": { "Obj": "ActThing" } }]
    },
    {
      "key": "outweighs",
      "kind": "claimverb",
      "uses": [{ "template": "claimverb", "accepts": { "Obj": "Thing" } }]
    }
  ],
  "examples": ["nudge the Basket", "click the Basket outweighing the Row"],
  "refused": ["nudge"]
}
```

The whole set goes through the same proof, and a set that does not pass never loads. A project may add anything; it replaces a shipped word by naming it under `remove` and giving it again; it may not take out or replace a word marked `fixed` or a word of a structure kind, nor reuse the name of a shipped kind or template.

## Changing a shipped definition

Edit `definitions.ts` (a word is one line; a template is one entry), then `npm run backbone`. If the proof fails it says which words or templates collide and the kept proof is left alone. If it passes, commit `proof.json` and the page with the change. A test fails when the kept hash is not the hash of the definitions.
