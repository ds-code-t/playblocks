# Step 5cq: the second pass

Chat `pass-5ef-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cq (where two long values part, what of many decided a check, a page that asks by itself, a secret only a later try tells, words in no colour in a check of the past) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `30b5bdd3` on Linux with the installed Chrome, Node 22.24, two cores. Findings 1 to 5 were run again at `248aeada` (5cu, 5bp and 5eh in it) and stand as they are written here. "New" means that the step brought it, "older" that the tree before the step (`cf2906a2`), built and run beside it, does the same. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: each of the ten put-backs fails its guard, for its own reason. Of 20 of my own, three are noticed by none (small points) |
| (2) pages that ask by themselves | 22 kinds of poll (axios, jQuery, htmx, RxJS, SWR, TanStack Query, React, Vue, long polls), each bundled as it is and minified: **not one request of a poll is told as the step's**, once the page is a second and a half old. **Not so the other way round: on a React page of a dev server, a list loaded again after a click is told as the page's own (finding 4, new), and so is all that RxJS or an animation frame put off, and what a scroll loads (finding 7, older)** |
| (3) secrets that only a later try or test tells | 111 tries on two workers: steps, errors, kept pages, history, `blob`, `json` and `junit` hold none; the HTML report opens, and the one merged from `blob`, each of its 111 tries with its pictures and no dead link; every log, deep log and page that was written again reads as before. **Not clean: findings 1, 2 and 3** |
| (4) long texts, lists of thousands, no spaces | where two texts part is right in each of 12,000 made-up pairs, in Japanese and in Thai too. **But the checks that the evaluator makes do not say it (finding 5),** and where a list holds what it was not to, the place is one nobody can count (finding 6) |

The line cannot be struck yet. **To fix first: 1 and 2, where a part of a secret stands in clear,** then 3. Mends of 1 to 6, but for the trace in 3 and the time in 6, were tried together, some 120 lines: nothing of these is left, and the unit tests of `src/steps`, `lexicon`, `records`, `watch` and `registry`, `links.e2e.ts`, `typedsecret.e2e.ts` and `shownsecret.e2e.ts` pass with them.

## Findings, most important first

### 1. A value typed into a plain field leaves its beginnings, up to all but its last letter (older, urgent; step 5et)

```
enter "Kv7-typed-qZ9x" into the "Note" Textbox
save the "Key" Cell kept secret as "key"          the page shows the same key there
```

`record.json`, `log.jsonl` and the events file hold `Kv7-typed-qZ9`, `Kv7-typed-qZ`, `Kv7-typed-q` and so on, eleven in all. The value itself is masked. It is so in a test that passes, on 8 of 8 kinds of field (a label round it, `for`, a prompt, a textarea, a search field, one a script writes back), and in a try before too.

The cause: the change log means to keep one entry of what is typed. It asks whether the element looked at last is the same one (`typingOn` and `lastEl` in `src/watch/observer.ts`), and after each key it looks at others too, so it keeps one entry a key.

Tried: the last entry of that element is looked for, taken out and written anew at the end (nine lines). None is left on the eight kinds. With the last entry of the log alone, a page that counts the letters beside the field still has them.

### 2. A message cut by hand ends in the middle of a secret (new, urgent)

What a second try tells is masked in the first one's files as the run ends. A text that was cut there in the middle of the secret holds no secret any more, only its beginning:

| Where | What stood there, of a key of 18 or 19 letters |
| --- | --- |
| `launch.json`, `overview.groups[].msg`, cut at 120 letters | `Kv7-104-wombat-`, `Kv7-108-wom` |
| `record.json`, the summary, cut at 80 and 100 letters | `Kv7-85-wombat-q`, `Kv7-95` |

The causes: `g.msg.slice(0, 120)` in `src/records/reporter.ts`, and five more of the kind in `src/records/evidence.ts` (the first two of the summary, the names of slow steps, new templates and unseen pairs). `npm run check:boundaries`, which is there to refuse a cut by hand in what is told, sees none of them.

Tried: `toldShort`, which cuts between two words, in the six places. Then none is left. My recommendation: the check learns these too.

### 3. What a try before leaves in clear (new)

At `30b5bdd3` a text file of a try before stayed as it was where its name ends in none of eight endings (`.csv`, `.log`, `.xml`, `.svg`, `.css`, `.har`, `.env`, none at all). 5eh has mended that. Left at `248aeada`:

| | The same test's second try tells it | A later test tells it |
| --- | --- | --- |
| Chrome's performance trace of a failure, with the page's addresses (`diagnosis/perf-trace.json.gz`, its copies in `test-results` and in the HTML report) | **in clear** | **in clear** |
| a text file the test attached, a `.txt` too | masked | **in clear, everywhere** |
| a business entity, and a line of `log()` | masked | in clear, in the record and the log, an entity in the history too |
| what the page alone showed, asked or said | masked | in clear, as the step's call says |

The guide says that another test is masked where its attached texts hold the secret; a text attached as a file is asked by nobody. The cause: `#maskTry` in `src/records/reporter.ts` looks at what was attached as a text by itself (`a.body`), never at a file, and an entity and a line of the log are not looked at either.

Tried: a file the test attached itself is asked too (six lines); its tries are then clean. The trace, unpacked and masked as the other files are, takes too long: 5 MB in three copies, 2 to 4 s each, eleven minutes in this run of 44 failures. Either it is masked once for its three copies, or the trace of such a try goes and the record says so. My recommendation for an entity and `log()`: they count as what the test printed, since the test itself said them.

### 4. On a React page of a dev server, what a click loads again is told as the page's own (new; its second half older)

| React 19, as its dev server builds it | Now | Before the step |
| --- | --- | --- |
| a Refresh button, `onClick: load`, of a list the page loaded as it opened | **background** | step |
| Save, then `load()` | the save step, the load **background** | step, step |
| Save, then SWR's `mutate()` | the save step, the load **background** | step, step |
| the same button three components deep, with axios | **both background** | both background |

The same pages in React's production build are right, and so are Vue, jQuery and plain code. htmx's `hx-trigger="load, saved from:body"` is told wrongly too, where it was right before the step.

The cause: in development React adds to a request's way back who drew the element (`<button>`, `<Row>`, `<List>`, `<App>`), which is nothing that had it run. `PageAsks` in `src/watch/again.ts` takes them for turns of the page's code: the way is longer than the first load's and React's own function stands on it twice, so it is a round of a poll; and the four of the last line, with one turn of axios, are more than the four hops a click's request may have.

Tried: such parts are left out (two lines). Then every line of the table is the step's, and every poll of (2) is still the page's own. For htmx, whose requests all leave from one place: one sent as the answer to another came that an input led to goes on from that (some twenty lines); right with it too.

### 5. The checks that the evaluator makes do not say where two part, nor which of many decided it (older; the step's rule does not reach them)

`src/steps/checks.ts` says it. A check that the evaluator makes goes by `src/steps/lexrun.ts`, which says the value alone. Two replies laid out in two ways are such a check, where they are compared as what they are:

| Line, over two that differ in one of 300 or 9,000 rows | What it says beside the value |
| --- | --- |
| `ensure "{{a}}" is "{{b}}"`, `ensure the "Log" Textarea is "{{b}}"`, `… does not contain "Zebra"` | the letter |
| `ensure "{{a}}" json is "{{b}}" json`, `ensure the "Log" Textarea json is "{{b}}" json` | **nothing** |
| `ensure the "Log" Textarea is loosely "{{b}}"`, `… text is "{{b}}"`, `… text does not contain "Zebra"` | **nothing** |
| `ensure the "Log" Textarea contains all of {{ids}}`, `none of`, `exactly 2 of`, and the same of a Dialog | **nothing** |
| `ensure {{names}} contains all of {{others}}`, 5,000 of each | **`they are "n0", "n1", "n2", "n3", "n4" …`** |

Tried: the evaluator hands on what it compared last, and the failure says it by the same two functions (some 40 lines). Then the first four say `(they differ in "rows", from item 7001 on)` or the letter, and the others `it does not hold for "zed"`.

Left with it: of a set, a failure does not say which one it holds for (`ensure none of {{names}} is "zed": it holds for 1 of 5000`, `ensure every Row contains "there": it holds for 13 of 15 Row`).

### 6. Two of the step's own messages (new)

- **A list that was not to hold something** says a letter of its JSON, which nobody is shown: `[ "n0", … (5000 items) not to contain "zed" (it is there from letter 24573 on)`. Tried: the item (`it is there in item 3211`; seven lines in `src/lexicon/parted.ts`).
- **The place takes twenty times the comparison:** 1.7 s for two texts of 1 MB laid out in two ways, 18 s for 10 MB, where the comparison takes 0.1 and 0.8 s. `endOf` reads the text from its start at each of its twenty halvings. Not tried: going on from the last word that is known, each halving reads only what is new.

### 7. Three more ways a step's request is told as the page's own (older)

- **RxJS sets every timer with `setInterval`,** a search that waits (`debounceTime`) and a `delay` too, so what one types into such a page, and what such a click asks, is told as the background's, each time. Angular's pages are written with it.
- **An animation frame once** (`requestAnimationFrame(() => fetch(…))`), as some libraries put a load off: the same.
- **What a scroll loads.** `scroll to the last List Item` on a list that loads as one scrolls, by its scroll event or by an observer: 32 of 32 are the background's. A scroll is not told to the watch as an input (`stepInput` in `src/steps/watching.ts`).

My recommendation for the first two: a timer that repeats, or a frame, tells a poll where the same was asked before by the same way, as for any other round.

## Small points

- **Guards.** Noticed by none: that a person's input ends the quiet (`#quietSince` in `src/watch/watch.ts`), that an earlier try of the same test is written again where its steps and errors hold nothing (`last.get(o.test)!.known > o.known` in `reporter.ts`), and which letter of the words decides that a message shows them (`last` in `thereSaid`). That a Dialog's failure says where is noticed by `notso.e2e.ts` alone, two minutes long.
- **A page a moment old:** clicked 0.15 s after it opened, 18 of 22 polls are right from the first round; a loop that waits, one whose address changes by letters, a long poll that says `?since=…` and one through React's effects are told as the step's for one to three rounds, as the step's calls say for the first two.
- **Two requests to one address at the same time** share one cause, the later one's (`netMeta` in `watch.ts` is kept by address; older): of a click that asks what a poll asks, one of two was told as the poll's, and the poll's as the click's.
- **A login that is renewed on the way** (axios, an answer of 401, a new token, the same request again): the request that brings the data is the background's, by the step's call on what is tried again. Written with `fetch` by hand it is the step's.
- **Between the shards of a run nothing is told:** a secret that a test of shard 2 tells stands in what `merge-reports` makes of shard 1. The guide does not say so.
- **Two that part in an item say the item and stop,** though a row has keys: `(they differ in "rows", from item 7001 on)` could go on `, in "name"`.
- **Of ten or fewer, the one that decided it is not named,** by the step's call: `[ "n0", … (5000 items) to contain none of ("zed", "x")` leaves the reader to look for both.

## What was run

- The seven unit files and the four browser files of the line as they are; the ten put-backs it names, and 20 of my own, each alone.
- 12,000 pairs of texts made of words, signs, accents in both writings, emoji, Korean and Japanese, with spaces and line breaks changed, by four adverbs, each place held against one found letter by letter; and 3,000 texts with words they were not to hold.
- 56 lines over values (replies of 1 and 1.6 MB in five layouts, keys turned round, lists of 5,000, Japanese, Thai, markup, a million spaces) and 52 on a page (a field, a section, rows, cells, lists, a Dialog), on both trees and with the mends.
- 44 pages, each with a library or a way of its own (22 that poll, 22 whose requests come of a click, of typing or of a scroll), and 14 more that load a list again, in two builds, at `dense`, with an input after 1.5 s and again 3 s later, on both trees and with the mends; four of React's in its production build.
- A run of 70 tests in three files on two workers, 35 ways to leave a secret in a try before, told by the second try or by a later test: 111 tries, every file of the run unpacked and looked through; the same ways with the secret told in the same try; eight messages with the secret at eight places. The 70 tries of the tests that are tried twice were each opened with `records.open`, `log.tree`, `log.find` and, where it has a step, `glance --run`.
- The time the masking at the run's end takes: 50 to 75 ms for 80 tests, where one test or each of them tells a secret.
