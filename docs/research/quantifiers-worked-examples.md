# Quantifiers: worked examples (working note, not part of the application)

> **Read this before touching quantifiers, `no`, or empty sets.** Dan, 2026-12-08 22:23: "this is important because it's so tricky." A temporary, stronger note kept while the grammar is fleshed out. The rules themselves are in `docs/research/lexicon.md` ("Quantifiers, loops and named references") and `docs/design.md` (batches 21 and 22). This file holds no decisions of its own; if it ever disagrees with them, they win and this file is corrected.

## Held 22:34 (not locked yet): three words, one form each

`every`, `any` and `no`, the same word in every position. No `all`, `a` or `none of`, and no aliases. `no` on an empty set is true and needs no setting; the strict version is `every Cell is not red`. Where the tables below still say `none of`, read `no`.

## The two questions every quantifier answers, in order

1. **Is the set inside the wrapper empty?** `every` assumes things are there: an empty set fails by default (a profile can lower that to a warning or silent). `any` and `none of` assume nothing.
2. **How do the members tally?** `every`: all pass. `any`: at least one passes (as a check) or each one is acted on (as an action). `none of`: none passes.

**A check asks a question, an action does something.** A question needs an answer, so `any` as a check is false on zero. An action on nothing just does nothing, so `any` with an action is fine on zero. `every` is strict in both.

## What sits inside and what pops out

- With an action before the quantifier, everything after it is the set, and the action runs on each member: `click every unchecked Checkbox`.
- With no action, the plain-verb (claim) part sits outside as the test: `every Row is red` (set: Rows; test: is red).
- A filter form stays inside and only narrows the set: `every red Row` (set: red Rows; no test, so just existence).
- Dragging a word in or out switches its form (`red` / `is red`, `containing` / `contains`), which shows which job it does.

## Worked table

| Step | Empty set | Some pass | All pass |
|---|---|---|---|
| `verify every Row is red` | fails (default) | fails | passes |
| `verify any Row is red` | false | true | true |
| `verify none of the Rows is red` | true | false | false |
| `click every unchecked Checkbox` | fails (default) | (all in the set are clicked) | |
| `click any unchecked Checkbox` | does nothing, silent | (all in the set are clicked) | |

For actions the set is already filtered (`unchecked`), so "some pass" and "all pass" are the same: every member is acted on.

## The same words inside a chain (filters, one per candidate)

| Wrapper form | In-chain form | Example | Keeps the candidates where… |
|---|---|---|---|
| `every` | `every` (`all` accepted) | `Row with every Cell checked` | it has at least one Cell, and every Cell inside is checked |
| `any` | `any` (`a` accepted) | `Row with any Cell checked` | at least one Cell inside is checked |
| `none of` | `no` | `Row with no Cells checked` | zero Cells inside are checked |

Batch 23 (22:28): only `none of` switches form; `every` and `any` read naturally in both places. `with` says where to look, the quantifier how many.


## Not yet settled (ask Dan; do not decide here)

- ~~`every` inside a chain on an empty inner set~~: confirmed 22:28, the Row is not kept (overridable).
- ~~`none of` on an empty set~~: settled by the 22:34 hold: `no` is true on an empty set, no setting; strict form `every … is not`.
