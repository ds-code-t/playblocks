# Open points, in the order to ask Dan

One point at a time. Each has one example and the chat's recommendation, which is a suggestion and no ruling. The numbers under "Check" are those of `2026-12-29-plan-check.md`; parts are those of 0.2 in `2026-12-24-open-items-decisions.md`.

# 1. `count` and members of the whole set

Ruled already: `count` works on everything (parts 41, 48), for value types too (part 35), and is compared with `greater than` (part 10).

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 1.1 | Is a static member one that says something of the whole set, and not of each one? (asked, not answered) | `the Rows' count` is 3; `the Rows' label` is one for each Row | yes | |
| 1.2 | What is `count` with none, and a plural's with one? | `every Button's count` with no Button | 0, and 1: the member is asked before the how-many word. Main does so. | 1 |
| 1.3 | `count` or `$COUNT`? | `log the Rows' count` | `count` | 7 |
| 1.4 | A field of the project with that name | an Order with `count: 5`: `the Order's count` | the field, 5, and the workbench warns | |
| 1.5 | Where do the members stand? | `count` and text on the root, `label` on element types, `key` on data types | as in the example; it needs a clear yes for text, which held call 37 has as a conversion | 13, 32 |
| 1.6 | How does a project write one of its own for the whole set? | `total` on `Order`: `the Orders' total` | to be worked out; a definition has no way to say it today | |
| 1.7 | A count inside a filter | `click every Row with a Cells' count greater than {{n}}` | not needed: `with at least {{(n + 1)}} Cells` says it | |
| 1.8 | A count of what is in a text, with none there | `(the emails in "{{note}}")'s count` | 0, by 1.2 | |

# 2. How a profile inherits: `$INHERITS`

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 2.1 | How does Bank say that it inherits from Shop? (asked, not answered) | `define Bank:` with `$INHERITS: Shop` under it | yes; Bank is no variant of Shop, so Shop is still found | 18 |
| 2.2 | From several | `$INHERITS: (Shop, and Slow)` | the last one overrides, as after `using`; what Bank gives itself comes last | |
| 2.3 | For any data, or for profiles only? | `define VIP Alice:` with `$INHERITS: Alice` | any data, one rule | |

A loop, Shop from Bank and Bank from Shop, would be an error on saving.

# 2a. Three contexts, and names in capitals: Dan's direction, under review

By voice, 2026-12-29. **Not decided.** Dan thinks it covers everything and asked for a check of it. Until it is ruled, the parts it would replace stand: 44 and 48 (the `$`), 46 ("everything is data") and what part 47 says of a profile as plain data.

- **Three contexts beside each other:** where to look (on a page, a desktop, a tab), the data that can be read (JSON and the like), and the definitions in effect. Built-ins are no context of their own.
- **A profile is a kind of its own** and no regular data. It holds element types, value types, settings and values of its own, and only `using` puts it into effect.
- **In a step** a name in capitals only is a definition, written bare: `switch to the 2nd TAB`, `set WAIT_TIME to "20 seconds"`, `ensure URL contains "https"`. An element type has a small letter in it (`PDF Viewer`). There is no `$` in a step, and no `$SETTING`.
- **In a reference** anything from a definition has `$_` in front, `{{$_URL}}`, `{{$_Submit_Button}}`, `{{$_address}}`, and plain data has nothing, `{{url}}`.
- **The address of a tab is `TAB_URL`** (Dan agreed, 2026-12-29), in place of `$URL`. With no tab named it is the one of the active tab. So `URL` is free for a value that a profile defines: `using Shop:` / `navigate to URL`.
- **Checked:** JSONata reads `$_TAB.TITLE`, `$_address.city` and `$_Submit_Button.label` as plain variables, beside its own `$count(…)` and `$number(…)` (run). No type that PlayBlocks ships is in capitals only. In the 1,646 lines of the tests and examples that were read, the only such word standing bare is `I`.

| # | Still missing | Example | Recommendation |
|---|---|---|---|
| b | Is Alice data or a definition, and how is she written? Part 48 has users as data types with variants, defined in a profile | `log Alice's role` | ask |
| c | What says that a name cannot be removed, now that the `$` does not | the project's own `$companyId` on `User` (part 48) | what PlayBlocks ships cannot be removed, what the project defines can |

# 3. What is left of the types, profiles and `$` names

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 3.2 | A `$` name whose definition says it is not inherited, or may be missing | `$QUERY` on `Card` | said once, in its definition | 3 |
| 3.3 | Settings inside a setting: replaced whole, or one by one? | `$TIMELINE:` with only `$DIAGNOSIS` under it | one by one for `$` names | 4 |
| 3.4 | What tells defined data from found data | an empty `define Order:` | `$QUERY` | 10 |
| 3.5 | Does a value type always find its variants? | `the date` and `epoch-seconds` | yes, and `epoch-seconds` stands beside `date` | |
| 3.6 | A field that a server sends without the `$` | `$companyId:` with `$QUERY: "companyId"` under it | as in the example | |
| 3.7 | Which is first across two listed profiles | Shop has Alice, Bank has Bob: `the User` | the order of the list, then the order inside each | |
| 3.8 | The name of the root, and the word `Thing` | `for every Thing in {{orders}}:` | `Thing` is the name of the root, and the line stays | 29 |
| 3.10 | How a definition is saved | held call 86, TypeScript, one file for each | only when Dan brings it up | 34 |
| 3.11 | Whose Alice under `in`? | `in Bank:` / `log Alice's role` | the one in effect; only `using` changes it | |
| 3.12 | A list after `in` or `for` | `in (the "Contact" Section, and the "Address" Section):` | one after the other | |
| 3.13 | A type that is not defined | `ensure no Widget exists` passes on main | always an error | |
| 3.14 | Steps under a profile known only in the run | `using {{which}}:` | a step is fine if one of the profiles can read it; the workbench says which cannot | |
| 3.15 | Settings that a test or a step gives by itself, and pins, under a list | `set $WAIT_TIME to "20 seconds"`, then `using Shop:` | they stay, unless a listed profile gives the same; a pin always stays | 23 |
| 3.16 | A definition that starts afresh | Bank's Alice without anything of Shop's | leave it out: fields are given as `null` | |
| 3.17 | Verbs and states in the tree | `click`, `checked` | with the talk on overriding | |

# 4. The rest of the list of 2026-12-28, 16:07

| # | Question | Example | Recommendation |
|---|---|---|---|
| 4.1 | A list with no profiles | was `using no Profiles:`, and needs another wording now that the word is gone | the project's default stays |
| 4.2 | Reading which profiles are in effect | `{{$PROFILES}}`, `{{$PROFILE}}` | yes: all in the list, and the 1st of it; the default is not counted |
| 4.3 | `$USER` and `$USERS` (Dan leaned to dropping both) | `log Alice's role` | both go |
| 4.4 | Who acts | `Bob clicks the "Go" Button`, now that Bob is a type | keep, only as a note of who did it |
| 4.5 | The active tab in a reference | `{{$TABS[active].$TITLE}}` | yes |
| 4.6 | Small letters in a path | `{{$BROWSER.tab.title}}` | an error that offers the right name |
| 4.7 | Which browser is `$BROWSER`? | two browsers, Alice's in front | the 1st, as for every type; inside `in the "Alice" $BROWSER`, Alice's |
| 4.8 | The address (Check 8) | `the Page's url` beside `$URL` | `the Page's url` goes |
| 4.9 | `Active Element` | `the focused Element` | goes |
| 4.10 | `$TABS[1]` counts from 0 | `{{$TABS[1]}}` is the 2nd | stays |
| 4.11 | Plain `Browser` and `App` | `in the "Alice" $BROWSER, …` | both go, for `$BROWSER` and `$APP` |
| 4.12 | `{{pass}}`, `{{row}}`, `{{rows}}` | `{{$loop}}` says what `{{pass}}` does | `pass` goes; all of them get a `$` |
| 4.13 | PlayBlocks' own small names | `$loop`, `$status` | capitals, as all built-ins |
| 4.14 | `$BROWSERS`: this test's, or the whole run's? | Dan's ruling of 2026-12-06 has the whole run, main this test | ask |
| 4.15 | How long one line took | `{{Pay.$took}}` gives nothing on main | it should work, by Dan's ruling of 2026-12-05 |

# 5. The names table (on hold by Dan)

- The proposals are in `/mnt/project-files/review/built-in-names.md`, the shared folder of this project, not in the repo.
- To ask from it: `$OS_NAME` alone is the machine where the action takes place; `$TITLE` is the tab's and `$APP_TITLE` the app's; the setting `machines` becomes `$KNOWN_MACHINES`.

```
log $OS_NAME
```

# 6. All how-many words together

Dan wants them looked at as a whole, so that no rule goes against another.

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 6.1 | `every` later in a phrase | `click the 1st Checkbox in every "Contact" Section` | `every` stands first only: `in every "Contact" Section, click the 1st Checkbox` | 16 |
| 6.2 | `any` with a place word in a context phrase | `in any 3rd "Contact" Section, click at least 3 Checkboxes` | none is fine; each one found needs its 3 | 15 |
| 6.3 | When an `if` fails and when it is skipped, with none there | `if every Checkbox is checked, …` | words that count, and `a`, skip; the others fail | 5 |
| 6.4 | A missing place in an `if`, and with `a` | `in a "Contact" Section, ensure no "Go" Button exists` | fails with no Section | 6 |
| 6.5 | Is a disabled Button passed over by `a`? | `click a "Save" Button` | no | 12 |
| 6.6 | Before a list without `of` | `ensure at least 3 (Buttons, or Checkboxes) exist` | refused for now | |
| 6.7 | Never asked: `at least`, `at most` in a context phrase; a plain 3 in a context phrase or a filter; `no` in an action | `click no Checkbox` | the first two may, the others may not | |
| 6.8 | `any of` before what is not written out | `"Red" is any of (the "Color" Dropdown's options)` | `the "Color" Dropdown's options contain "Red"` | |
| 6.9 | A plural further along | `click every Section with Checkboxes` | needs two | |
| 6.10 | Fewer done, with `every` or a plural | `click every "Pick" Button`, one goes away | clicks the rest and passes, as on main | |
| 6.11 | `the only` after `in` in a phrase | `click the "Go" Button in the only Row` | `in exactly 1 Row` | |
| 6.12 | A thing named twice in a list | `click (the 1st Checkbox, and the "Terms" Checkbox)` | once | 11 |

# 7. Small ones on the grammar

| # | Question | Example | Recommendation |
|---|---|---|---|
| 7.1 | An adverb in a filter | `the Row immediately containing "A"` | with `containing` |
| 7.2 | Does `does not exist` take `null`? | `ensure '{{x}}' does not exist` | yes |
| 7.3 | Settings given to a step | `open a new Browser having ("Device" set to "iPhone 13", and "Locale" set to "fr-FR")` | a list like every other |
| 7.4 | A reference that brings in the refused form (Check 26) | `{{check}}` holds `contains "A"` where `containing` fits | ask |
| 7.5 | The principle wordings (Check 20 to 28), `AGENTS.md` 20, now that a changed definition is no copy (part 48), and `AGENTS.md` 13, "never by file path", beside the three forms of a reference (part 47) | "A variant … may only be stricter" | all in one go, each shown before and after |
| 7.6 | "Reads, but is not suggested" (Check 17) | `the 3rd 2 Checkboxes` | a mark in the grammar |

# 8. The review of unnecessary forms (part 16)

Once the grammar is settled. Each pair says the same: `every Checkbox` and `all of the Checkboxes`; `at least 2 Rows` and `at least 2 of the Rows`; `("A", and "B")` and `all of ("A", and "B")`; `not ("A", or "B")` and `none of ("A", and "B")`.

- **Recommendation:** the first of each stays, and in the last pair both do.

# 9. What can be overridden

Parked by Dan until 1 and 6 are settled. It covers the failure on none for a plural, `the` and `any`; what counts where no word is written; and what is core grammar logic (Check 24).

```
click the Checkboxes
```

- With one Checkbox it fails. How does a project change that? Only `every` has a setting today.
- Input: https://claude.ai/artifact/GTqGiaeMUQ2eNv5GSWpdrH, the check of the principles.

# 10. The editor investigation

After the grammar (parts 12, 13, 37): the whole editor and the recorder, against "the grammar is the single source".

- Example: a Cell block with "A" and "B" inside a Row block is written as a line that says "B" of the Row.

# 11. Cornerstones 0.3 to 0.8

`docs/review/2026-12-24-open-items-triage.md` has the summary, the options and the lean of each. What 0.1 and 0.2 already answer:

| # | About | Answered already | Still open, by example |
|---|---|---|---|
| 0.3 | what a thing is called, says and holds | `containing` is somewhere in it, `that is` is all of it; a filter and an assertion are one check in two forms | does the "kg" that a style draws count as the Cell's text? Does a row of found data have a text to search for a value type (part 35)? |
| 0.4 | what `{{x}}` stands for | bare, in single and in double quotes (parts 30, 33, 36, 37) | a saved Row: as it was, or as it is now? And `{{name}}` written on purpose in a data file |
| 0.5 | the page redraws | nothing | a kept "Pick" Button is replaced by a new one that looks the same |
| 0.6 | what is shared, how long | nothing; held calls 15, 17, 75, 84 speak of it, not locked | what one run saves to the ledger, read by the next |
| 0.7 | hiding secrets | nothing | `Welcome1` is typed, and `Welcome back` is starred |
| 0.8 | what counts as proved | nothing; held call 57 (locked) and the rule of 2026-12-24 disagree | an urgent fix of a fix: a second pass or not |

# 12. Chats A to O

By the triage page, Quick batches first. A to F, I, K, N and O need the cornerstones recorded.
