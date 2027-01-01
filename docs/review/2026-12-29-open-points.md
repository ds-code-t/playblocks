# Open points, in the order to ask Dan

One point at a time. Each has one example and the chat's recommendation, which is a suggestion and no ruling. The numbers under "Check" are those of `2026-12-29-plan-check.md`; parts are those of 0.2 in `2026-12-24-open-items-decisions.md`.

Gone through on 2026-12-29 at Dan's request, after part 49. Of 61 points on 0.2, 38 are answered (section 2), 5 are parked or for the build (section 3), and 18 are left, two of which ask the same. So 17 were to ask, and one of them is answered since. Parts 51 and 52 of 2026-12-30 added 1.19 to 1.21, and part 54 added 1.23 to 1.25. Part 55 of 2026-12-31 added 1.27 and 1.29 to 1.31. 1.19 is answered since, and 1.33 came with part 32. That makes 27 left, of which 12 are core for now, 13 are core for later and 2 are experimental, since 2027-01-01.

Parked by Dan, 2026-12-30: 1.4, and the two tables of the how-many words that the chat drew on 2026-12-29 (with no Checkbox, with five, and in a click with and without `that is checked`). He wants to take a close look at them later.

# 1. Left to ask: the core

Sorted on 2027-01-01 by Dan's direction (the head of Category 0 in the record): here is what would be taken back later, or what a project needs at least. What comes later is in section 1b, and the extras in 1c. The sort is the chat's, for Dan to correct.

**How-many words and what is missing.** Dan wants these looked at as a whole, so that no rule goes against another.

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 1.1 | `every` later in a phrase | `click the 1st Checkbox in every "Contact" Section` | `every` stands first only: `in every "Contact" Section, click the 1st Checkbox` | 16 |
| 1.3 | The place is missing | `click any Checkbox in the "Contact" Section` with no such Section, and `in a "Contact" Section, ensure no "Go" Button exists` | the first passes with a warning, the second fails | 6 |
| 1.4 | Does `a` pass over a disabled Button? | `click a "Save" Button` | either it does, or `a` is a duplicate of no word in an action | 12 |
| 1.5 | Where the other words may stand, and `at most` in an action | `in at least 2 Rows, …`, `in 3 Rows, …`, `click no Checkbox`, `click at most 3 Checkboxes` and `click between 1 and 3 Checkboxes` with 8 | the first may, the second and third may not; the fourth fails | |
| 1.6 | One goes away before its turn, with `every` or a plural | `click every "Pick" Button` | clicks the rest and passes, as on main | |
| 1.7 | In a list of steps, does a hidden thing count as not there? | `(click the "Save" Button, or click the "OK" Button)` | yes, as on main | |

**Members and names**

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 1.10a | Is `value` a member, so that a filter can name it? (Dan's question, 2026-12-29, not to be lost) | `click every Cell with a value between 9 and 20`, beside `every Cell that is between 9 and 20` | a conversion, as text is (part 53). On main `with a value between 9 and 20` and `with a value that is between 9 and 20` both read; by part 50 only the second stays | 32 |
| 1.10 | Where do the members stand? | `count` and `text` on everything (ruled: part 53), `label` on element types, `key` on data types | as in the example | 13, 32 |
| 1.27 | The name of the value that leaves a property out (part 55) | `{{$_OMIT}}` | with the names table | |

**Keys** (part 52, 2026-12-30)

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 1.21 | Does `using Shop.Checkout:` go by keys? | Checkout deep inside Shop | yes, as a key path | |

**Browsers and settings** (part 54, 2026-12-30)

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 1.23 | The names of the groups of settings | PlayBlocks, Playwright Test, ReportPortal | with the names table | |

**At the end**

| # | Question | Example | Recommendation | Check |
|---|---|---|---|---|
| 1.17 | The principle wordings, also of `AGENTS.md` 13 and 20 and "displayed" | "A variant … may only be stricter" | all in one go, each shown before and after | 20 to 28 |

# 1b. Core, later

It belongs to the core, adds work, and breaks nothing when it comes later.

| # | Question | Example | Recommendation | Check | Why it can wait |
|---|---|---|---|---|---|
| 1.8 | From the 2nd to the one before the last | `click the 2nd through 2nd to last Checkboxes` | leave it, it is rare | | adds a wording |
| 1.9 | How does a project write a member of its own for the whole set? | `total` on `Order`: `log the Orders' total` | a mark in the definition, as the `!` is | | adds a mark |
| 1.11 | A word for any one thing, now that the level `Thing` is gone | `for every Thing in {{orders}}:` | `Thing` stays as that word | 29 | adds a word |
| 1.12 | How is the round of a loop read? (`{{pass}}` and `{{$LOOP}}` on main; talked about on 2026-12-30, not decided) | `if LOOP's round is greater than 5, click the "Stop" Button` | `LOOP`, a defined type that can only be read, is the nearest loop, and `round` a member of it. The current row needs no name of its own: it is the data context, and `it` (Dan) | | adds a name |
| 1.25 | How is a map with keys of one's own written and opened? (parts 49 and 55) | `a` for Alice and `b` for Bob, then `{{a.companyId}}` | as any data kept in the test; elements in it after 0.4 | | adds to the data of a test, and needs 0.4 |
| 1.30 | Does a setting show its variable in a column beside the value? (part 55) | `DIALOG_WAIT`, 8000, `PLAYBLOCKS_DIALOG_WAIT` | yes | | only how the editor looks |
| 1.31 | A definition file for one run: beside that of the root block, or in its place? (parked by Dan with 1.30) | Shop in the root block, Slow for one run | a list in the table that takes one more from outside | | adds a way to start a run |
| 1.24 | A name with a `!` that several have a value for, on its own (Dan wants to come back to it) | `log companyId`, with Alice and Bob | refused on saving: it stands alone only with one value | | an error for now |
| 1.20 | How is what a keyed step saved read? | `{{key: createOrder#id}}` | as any other key, with the `#` | | adds a reference |
| 1.13 | A `using` with nothing in it | a block with every pill taken out | allowed; the project's default stays | | refused for now |
| 1.14 | Reading which profiles are on | `{{$_PROFILES}}` | yes, in the order of the list | | adds a built-in |
| 1.15 | Who acts | `Bob clicks the "Go" Button`, now that Bob is a definition | keep, only as a note of who did it | | changes nothing in what a step does |
| 1.16 | `BROWSERS`: this test's, or the whole run's? | Dan's ruling of 2026-12-06 has the whole run, main this test | ask | | a built-in that few need |

# 1c. Experimental

Extras, out of the docs and the consumer projects until they are taken up.

| # | Question | Example | Recommendation | Check | Why it can wait |
|---|---|---|---|---|---|
| 1.33 | How is a key rule written in a definition, and which one has a key that names none? (part 32) | `nickname` keeps its old value on a `null` | | | adds a kind of definition |
| 1.29 | How long is a result kept, and what makes it run again? (Dan's question, 2026-12-31, part 55) | a login that runs once in the whole run | one choice for a definition and a step alike, with a block for it | | the caching block (Dan) |

**The sections below, by the same sort**

| Section | | Why |
|---|---|---|
| 3: how a definition is saved in its file (held call 86) | core | it is the form of a project's files |
| 3: the rest | core, later | |
| 4, the names table | core | a new name breaks each test that has the old one |
| 5, unnecessary forms | core | a form can be added later, and not taken away |
| 6, what can be overridden | core | Dan, 2027-01-01. When it is talked through is his to say (parked) |
| 7, the editor | core | it can write a line that means something else |
| 0.3, 0.4 and 0.5 | core | they decide what a line finds and compares |
| 0.6 | half | what a flow sees of its test is core; the ledger is experimental |
| 0.7 | core, later | main hides rather too much than too little, and no step is written otherwise for it; a secret that can be read is a bug, and does not wait |
| 0.8 | before the build | it is about how the work is proved, and no project sees it |

# 2. Answered

"Ruled" is what Dan has said. "Follows" is read from his rulings by the chat, for Dan to correct.

| Question | Example | Answer | By |
|---|---|---|---|
| What is a static member? | `log the Rows' count` | it says something of all together, `label` of each one | ruled: Dan's own words of 2026-12-28 |
| `count` with none, and a plural's with one | `log the Users' count` | 0, and 1 | ruled for a plural: parts 35 and 48; follows for `every` |
| A count of what is in a text, with none there | `(the emails in "{{note}}")'s count` | 0 | follows: part 35 |
| A field of the project's own called `count` | `log the Order's count` | its own counts | follows: part 41, any type can give its own |
| A count inside a filter | `with at least {{(n + 1)}} Cells` | needs no wording of its own | follows: part 10 |
| Can any definition inherit, or only a profile? | VIP Alice from Alice | any | ruled: part 46 |
| The title of a tab | `log the active Browser Tab's title` | a member, as `url` | follows: part 54 |
| Settings inside a setting | `TIMELINE` with only `DIAGNOSIS` given | the others stay | follows: part 49, a built-in is never removed |
| A setting inside another, in a step | `set DIAGNOSIS to "full"` | by its own name, which is unique | follows: part 44 |
| Does a value type find its variants? | `the date` | yes, and `epoch-seconds` stands beside it | follows: parts 48 and 49, one form for all |
| Which is first across two profiles | `using (Shop, and Bank):` / `log the User's role` | the order of the list, then the order inside each | follows: part 45 |
| Whose Alice under `in Bank:`? | `log Alice's role` | the line is gone: only `using` takes a profile | ruled: part 49 |
| A type that is not defined | `ensure no Widget exists` | an error | follows: part 49, no such type is on |
| Steps under a profile known only in the run | `using {{which}}:` | can be built, with a warning, and is checked when it runs | follows: part 30 |
| A setting that a step has set, under `using` | `set WAIT_TIME to "20 seconds"`, then `using Shop:` | it stays, unless Shop gives one; what is pinned always stays | follows: part 49, built-ins come through; `AGENTS.md` 18 |
| A definition that starts afresh | Bank's Alice without Shop's | Bank does not inherit from Shop | follows: part 49 |
| `$USER` and `$USERS` | `log Alice's role` | both go | follows: part 49, Alice is a definition; Dan leaned to it |
| Small letters in a built-in | `{{$_wait_time}}` | an error that offers `WAIT_TIME` | follows: part 49, reserved names |
| Which one is `the Browser`? | `log the Browser's name` | the 1st, or the one of the context | follows: part 43, as for a tab |
| `Active Element` | `the focused Element` | goes | follows: part 43 |
| `TABS[1]` counts from 0 | `{{$_TABS[1]}}` is the 2nd | stays, as in every list there | follows: it is JSONata |
| Plain `Browser` and `App` | `in the "Alice" Browser, …` | stay | ruled for `Browser`: part 54; follows for `App` |
| PlayBlocks' small names | `{{$_LOOP}}`, `{{$_STATUS}}` | capitals; functions keep theirs, `$count(…)` | follows: part 49 |
| How long one line took | `{{Pay.$took}}` | is to work | ruled: 2026-12-05 |
| `any` with a place word in a context phrase | `in any 3rd "Contact" Section, click at least 3 Checkboxes` | none is fine; each one found needs its 3 | follows: parts 9 and 27, and Dan's first yes |
| A how-many word before a list | `click every (Button, and Checkbox)` | one flat list | ruled for a context phrase: part 49; follows for the rest |
| `any of` before what is not written out | `the "Color" Dropdown's options contain "Red"` | refused, written so | follows: part 27 |
| A plural in a filter | `click every Section with Checkboxes` | needs two | follows: part 8 |
| `the only` after `in` in a phrase | `click the "Go" Button in exactly 1 Row` | refused, written so | follows: part 26 |
| A thing named twice in a list | `click (the 1st Checkbox, and the "Terms" Checkbox)` | once | follows: parts 3 and 4 |
| An adverb in a filter | `the Row immediately containing "A"` | with `containing` | follows: part 17 |
| Does `does not exist` take `null`? | `ensure '{{x}}' does not exist` | yes | follows: part 6 |
| Settings given to a step | `open a new Browser having ("Device" set to "iPhone 13", and "Locale" set to "fr-FR")` | a list like every other | follows: parts 14 and 3 |
| A reference that brings in the refused form | `{{check}}` holds `contains "A"` where `containing` fits | it stops, and says what does not fit | follows: part 30 |
| "Reads, but is not suggested" | `the 3rd 2 Checkboxes` | a mark in the grammar | follows: part 12 |
| A reference inside a number | `"22{{x}}" number` | that wording; `'number: 22{{x}}'` stays refused | follows: held call 27 |
| With none there, when does an `if` fail and when is it skipped? | `if every Checkbox is checked, …` | `every` fails, `at least` is a no, `at most` a yes | ruled: part 7, 2026-12-29 |
| The word for the fourth kind of definition | `Alice`, `URL`, `WAIT_TIME` | defined types | ruled: part 51, 2026-12-30 |
| Does everything have a text? | `log the 2nd Row's text` | yes, from the root, and any type can give its own | ruled: part 53, 2026-12-30 |
| The active tab's address in a reference | `log "Opened {{$_Page.url}}"` | the Page's, and `url` is a member of both | ruled: part 54, 2026-12-30 |
| How a step, a test or a flow gets its key | `pb('click the "Pay" Button', { key: 'pay' })` | a block at the front, and beside its text in the file | ruled: part 52, 2026-12-30 |
| A name that two have, after `for` with a list | `for (Alice, and Bob):`, `{{companyId}}` | the last one, Bob's | ruled: part 49, 2026-12-30 |
| A map for one test, with no file for it | a table or JSON in the test's own file | the same editors, and the usual choice when data is changed from a step | ruled: part 55, 2026-12-31 |
| A test changes something of a data file: all of it, or only the change? | Alice's role in a file of 50 users | only the change; a full copy on purpose | ruled: part 55, 2026-12-31 |
| A file changes: who follows? | Alice's role goes from "admin" to "owner" | all by default; one with a change of its own keeps it, one that is unticked keeps the old value | ruled: part 55, 2026-12-31 |
| A reference written on purpose in a data file | `"role": { "__value__": "{{users.alice.role}}" }` | an object with one property, which holds the value as in a step | ruled: part 55, 2026-12-31 |
| A property that is to be left out where nothing is found | `{{$default(users.alice.nickname, $_OMIT)}}` | a value that means "not written", in data only; the name `OMIT` is a placeholder | ruled: part 55, 2026-12-31 |
| Can a reference in data run a step? | `{{step: run "Log in"}}` | yes, as in a step; a defined type is what is suggested | ruled: part 55, 2026-12-31 |
| Has the prefix `PLAYBLOCKS_` a meaning? | `PLAYBLOCKS_DIALOG_WAIT=5000` | no, a habit; each setting reads its variable through a reference, and there is no warning | ruled: part 55, 2026-12-31 |
| The root block and the launch block: what works in a way of its own with no good reason | references refused in the launch block; `HEADED` in no block | becomes ordinary; 5000 from outside counts over 8000 in the root block | ruled: part 55, 2026-12-31 |
| How is something changed for one run? | `PLAYBLOCKS_HEADED` set in the workbench | in the table of variables in the root block, as a copy with only the change; saved to the repo only on purpose | ruled: part 55, 2026-12-31 |
| The name in a reference inside data | `{ "__value__": "{{users.alice.role}}" }` | two underscores on each side, the same in JSON, YAML and XML | ruled: part 55, 2026-12-31 |
| How are a key and a table marked in a data file? | `__key__: shop` | `__key__` and `__table__`, the same pattern as `__value__` | ruled: part 52, 2026-12-31 |
| A step that finds and gives back | `get every Checkbox that is checked` | `get`, as on main; no word `find` | ruled: part 32, 2026-12-31 |
| `$default` and the other functions for what is missing or empty | `{{step: get ('{{env: DIALOG_WAIT}}', or 8000) that is not null}}` | they go, `get` with a list takes their place | ruled: part 32, 2026-12-31 |
| What a key does when something is saved to it | nickname is "Al", and a `null` is saved | a key rule, with any code, shipped ones to be overridden: keep the old value, remove itself, or an error | ruled: part 32, 2026-12-31 |
| What a filter can't say | `if Alice's middleName has a value, return it, else return "NMN"` | `if` and `else`, with `it` for what the `if` asked about; nothing found is a no, an empty list or map too | ruled: part 32, 2026-12-31 |
| A value of the wrong kind for a key that has a limit | a name for numbers, and then "abc" | an error, to be changed for one name too; nothing found leaves the old value | ruled: part 32, 2026-12-31 |

# 3. Parked, or for the build

- How a definition is saved in its file (held call 86).
- Step words inside a reference, `{{$_(Page's url)}}` beside `{{$_Page.url}}` (Dan's idea of 2026-12-30, part 54): for a later build.
- Verbs and states in the tree of types: with the talk on overriding.
- A list of things looks for all at once, a list of steps for one after the other (part 32): after the next build.
- What `active` and `selected` mean by default for the types not named in part 43: as each type is defined.
- The words for what is called inheritance: a variant, a profile that inherits, a setting that holds for nested steps.

# 4. The names table (on hold by Dan)

- The proposals are in `/mnt/project-files/review/built-in-names.md`, the shared folder of this project, not in the repo.
- To ask from it: `$OS_NAME` alone is the machine where the action takes place; `$TITLE` is the tab's and `$APP_TITLE` the app's; the setting `machines` becomes `$KNOWN_MACHINES`.
- "Key" has two meanings since 2026-12-31: what a step, a file or data is given in part 52 (`{{key: shop.orders}}`), and the property a key rule is about (part 32).

```
log $OS_NAME
```

# 5. The review of unnecessary forms (part 16)

Once the grammar is settled. Each pair says the same: `every Checkbox` and `all of the Checkboxes`; `at least 2 Rows` and `at least 2 of the Rows`; `("A", and "B")` and `all of ("A", and "B")`; `not ("A", or "B")` and `none of ("A", and "B")`.

- **Recommendation:** the first of each stays, and in the last pair both do.

# 6. What can be overridden

Parked by Dan until the how-many words are settled. It covers the failure on none for a plural, `the` and `any`; what counts where no word is written; and what is core grammar logic (Check 24).

```
click the Checkboxes
```

- With one Checkbox it fails. How does a project change that? Only `every` has a setting today.
- Input: https://claude.ai/artifact/GTqGiaeMUQ2eNv5GSWpdrH, the check of the principles.

# 7. The editor investigation

After the grammar (parts 12, 13, 37): the whole editor and the recorder, against "the grammar is the single source".

- Example: a Cell block with "A" and "B" inside a Row block is written as a line that says "B" of the Row.

# 8. Cornerstones 0.3 to 0.8

`docs/review/2026-12-24-open-items-triage.md` has the summary, the options and the lean of each. What 0.1 and 0.2 already answer:

| # | About | Answered already | Still open, by example |
|---|---|---|---|
| 0.3 | what a thing is called, says and holds | `containing` is somewhere in it, `that is` is all of it; a filter and an assertion are one check in two forms | does the "kg" that a style draws count as the Cell's text? Does a row of found data have a text to search for a value type (part 35)? |
| 0.4 | what `{{x}}` stands for | bare, in single and in double quotes (parts 30, 33, 36, 37) | a saved Row: as it was, or as it is now? And `{{name}}` written on purpose in a data file |
| 0.5 | the page redraws | nothing | a kept "Pick" Button is replaced by a new one that looks the same |
| 0.6 | what is shared, how long | nothing; held calls 15, 17, 75, 84 speak of it, not locked | what one run saves to the ledger, read by the next |
| 0.7 | hiding secrets | nothing | `Welcome1` is typed, and `Welcome back` is starred |
| 0.8 | what counts as proved | nothing; held call 57 (locked) and the rule of 2026-12-24 disagree | an urgent fix of a fix: a second pass or not |

# 9. Chats A to O

By the triage page, Quick batches first. A to F, I, K, N and O need the cornerstones recorded.
