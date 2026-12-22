# The bugs audit: every line under "Bugs" and "Waits on a design", run on main

Chat `research-bugs-audit-1221`, 2026-12-21. This chat fixes nothing and changes nothing but this page. It runs each line on the latest main and says whether it is still there, with the shortest way to show it, or fixed, and by which commit.

The tree under test is main at `6824b5d` (17:04), built, on Linux with the installed Chrome, Node 22.24, two cores, beside other work. Tests ran in scratch projects made as `freshProject` makes one; put-backs and a Workbench run in a scratch copy. Nothing ran on Windows. Step 3h's commit `ff340911` landed while this page was written: its lines are being run again on it, and the lines marked 3h below are as they stood before it.

## In short

- **Fixed, to strike: 2.** The board's claim, and the pointer `snap:<run>.failure`.
- **Still there: every other line under "Bugs".** One of them only sometimes (the screen missing at `dense`).
- **In no step: 5**, three of them found here. The first two matter most: a secret that wraps on the page stands in clear in the record, and a loop's kept element can never be found inside its own loop.
- **"Waits on a design":** all six lines are still open as written, and each has its step.
- **Listed twice under "Bugs": 6**, to fold (last table).

## In no step

| Bug | The shortest way to show it | Where it could go |
| --- | --- | --- |
| **New. A secret the page wraps stands in clear in the log and the record.** The space read at a line's break makes it another text, so the mask, which looks for the value, misses it | A field whose text is repeated in a `<p style="width:70px;overflow-wrap:anywhere">`: `ZQ7x- Vault9` stands 3 times in `log.jsonl`, 3 in `record.json`, once in `flip.json` and in the kept `watch.ndjson` | It goes with 3m's joining of text runs. 3o should plant one wrapped secret in its test, since no test has one |
| **New. A loop's kept element is never found inside its own loop** | `for every "Ada" Button as "btn", click {{btn.live}}` fails with "found neither by its identity nor by its description"; so does `.query`, for a Row, a Cell, a Button, with an id or without. The loop's body looks inside the member, so the member is looked for inside itself (`namedByKey` and `findOne` with `ctx.at.scope`, `src/steps/run.ts`); the reason is swallowed by `.catch(() => undefined)`. `src/steps/lexicon.e2e.ts` passes because it uses the name after the loop, with no test around it | 3h or 6a.3 |
| Playwright's own report, `.playblocks/last-run.json`, holds what the record masks (listed, with no step) | `enter {{$mask("Hp5")}} into …`: 3 times; a failing one 8 times; a flow's error naming a `{{secret:…}}` too | 3o |
| **New. A malformed word in `grammar.json` breaks every step without naming the file** | `{"words":[{"word":"blindly","kind":"adverb"}]}` (`word` where `key` is meant): every step of every test fails with `Cannot read properties of undefined (reading 'toLowerCase')` | 3l |
| Lists the page-words check does not count: the whenever codes `['every', 'step time', 'test time']`, twice in `src/workbench/site/blocks.js` (1478, 1489); listed as "phases 2c and 7", which name no step for it | read | 4a or 3j |

## Still there, most serious first

### Secrets in clear text

| Bug | The shortest way to show it | Step |
| --- | --- | --- |
| A kept secret goes to the ledger in clear, and publishing copies the file | `recordInLedger('svc', resolve('{{secret:CARD}}'))`, or a flow with `{ ledger: 'svc' }` whose error names it: the value stands in `.playblocks/ledger/runs/<launch>.jsonl`. (A value saved with `mask` goes as its marker, not in clear) | 3h |
| A value read as a type is typed as written, so `mask` hides nothing | `enter "Hw9-word" mask into the "Note" Textbox`: 22 times in `record.json`, 84 in the project library, and in a picture's file name. `lowercase` and `uppercase` type the text unchanged | 3h |
| A page that answers late leaves a typed secret's beginnings | An `input` listener that shows `found for …` after 150 ms: 9 in `log.jsonl`, 9 in `record.json`, 18 in the library, in a passing test | 3o |
| A masked value whose phrase is never reached stands in clear | `if the "Nope" Button is visible, enter {{$mask("Hs3")}} into …`, a passing test: 8 times in `record.json`, 42 in the library, once in `history.db`. A phrase that fails before it: 14 and 32 | 3o |
| A masked number stays in the resolve event | `enter {{$mask(48151623)}} into …`: once in `record.json`, 3 times in the library | 3o |
| The test's own folder holds the sentence, and pictures are named for it | `enter {{$mask("Hp5")}} into …`: 8 times in `watch.ndjson`, and `after-enter-mask-Hp5-….png`. A heading that shows a `{{secret:…}}` gives `appeared-heading-Hello-<the whole secret>-….png` | 3o |
| `diagnosis.md` of a failing test holds it | `enter {{$mask("Hf6")}} into the "Missing" Textbox`: twice | 3o |
| The performance trace and `ax.json` | A page that asks for `/api/<what is typed>`, a failing test: 28 beginnings in `perf-trace.json.gz`; `ax.json` has `ZQ7x-` and `Vault9` as two lines | 3o |
| `src/steps/typedsecret.e2e.ts` imports `group`, which the library does not export | The file passes, its second test on any failure (line 123) | 3o |

### Steps that do the wrong thing, or pass when they should not

| Bug | The shortest way to show it | Step |
| --- | --- | --- |
| `next` presses every one after | Four buttons, `click the "Two" Button, then click the next Button`: Three and Four are both clicked | 3h |
| Text that wraps inside a word gets a space | A button 70 px wide showing `R-1042-77-ABCD`: `save the Button text as "c"` saves `R- 1042- 77- ABCD`, and `ensure the "2026-12-10" Text is visible` fails on a wrapped date | 3m |
| `before` and `after` go by depth | A button inside three `div`s, then one beside them: `ensure the "Deep" Button is after the "Shallow" Button` passes, and `is before` fails | 3m |
| An adverb with no meaning is dropped | `{"key":"blindly","kind":"adverb","appliesTo":{"comparison":true}}` in `grammar.json`: `ensure "a" blindly equals "a"` passes | 3l |
| `is not <a state nothing tells>` passes | `{"key":"archived","kind":"state"}` in `grammar.json`: `ensure the "One" Button is not archived` passes | 3l |
| `"{{x}}" is resolved` passes when nothing saved `x` | `ensure "{{neverSaved}}" is resolved`; with a word in front of the reference it fails, as it should | 3h |
| Two texts compare as numbers | `ensure "02134" is "2134"` passes | 6a.1 |
| A conversion that fails keeps the text and says nothing | `save "nope" email as "z"`; the same for `zip-code`, `phone`, `url`, `uuid`, `address`, `path`, `number` (`"abc"`) and `date` (`"2026-02-30"`) | 6a.1 |
| Types that do nothing | `save "ABC" lowercase as "z"` saves `ABC`; the same for `uppercase`, `boolean` (`"yes"`), `unmask`, `json`, `yaml`, `xml`, and `resolve`, which gives what the save gives without it | 6a.1 |
| The time functions read `12/10/2026` month first | `{{$formatTime("12/10/2026", "yyyy-MM-dd")}}` gives `2026-12-10` | 6a.1 |
| Saves of a page's things save the wrong thing | `save the "Color" Dropdown options` saves `Red`; `save the title` saves `title`; `save the url` saves `url`; `save the "Agree" Checkbox value` saves nothing; `save the "Addr" Section` saves its name; `save '{{a}}' address zip-code` saves the whole address | 6a.2 |
| A kept element in an expression writes quote marks | `for every Cell containing "$40" as "c", save "{{(c & 'x')}}" as "j"` saves `"$40"x`, and `(c = '$40')` is false | 6a.3 |
| `save every zip-code in "{{a}}" as "z"` | saves the word `zip-code` | 6a.4 |
| A slot's kind is typed into the page, and never checked | `enter 'number: {{word}}' into the "Note" Textbox` types `number: banana` | 6a.5 |
| A box the page ticks partly by script reads as unchecked | `indeterminate = true`, then `ensure the "Mixed" Checkbox is unchecked` passes | 5b |
| `options are "Red" and "Blue"` never holds | on a dropdown with exactly those two: `it holds for 0 of 1`; `options equal …` holds | 5b |
| `shift-click` on canvas text drops the key | `canvasText` on, `shift-click the "Q3" Text`: the page's click has `shiftKey: false` | 5b |
| A live session types a reference as written | `step 'save the "Orders" Heading as "h", then enter "{{h}}" into the "Name" Textbox'` answers ok; the box does not hold `Orders` | 5b |
| A live session waits 30 s after `go back` | `click the "Two" Link`, then `go back`: 30,020 ms, `page.goBack: Timeout 30000ms exceeded`, on the right page | 5b |
| A live session does not tell a soft failure, and its receipt says `changed=false` after a navigation | `step 'verify click the "Missing" Button'` and `step 'verify the "Missing" Text is visible'` answer ok with `done: []`; `navigate to …` answers `changed=false` | 5b (3b takes the receipt away) |
| `ensure the "waitTime" setting equals "waitTime"` passes | as written; `equals "zebra"` fails | 6d-1 |
| A nested block's signal switch does nothing | `log('inner', …, { type: 'container', profile: { signals: { 'page-not-found': 'off' } } })` around a page that says it: the hit is still in `record.json`; on the test's own block it is gone | 6d-1 |
| A pin does not hold on its own block | `profile({ waitTime: 2000, pin: 'waitTime' }); profile({ waitTime: 200 })`: the next step gives up after 0.8 s | 6d-1 |
| `defs.add` and `defs.copy` lose a type's parts and say ok | `defs.add project --kind type --key "Zed Card" --value '{"query":"css=.b","tags":["checkable"]}'` writes `Zed Card: css=.b`; after `defs.copy PlayBlocks/type/Dropdown --to project`, `select "Red" from the "Colour" Dropdown` is refused | 3m |
| A refused `categories.set` leaves the file broken | `categories.set "W Card" css=.b --words '{"starts":"css=.c"}'` is refused, and then `parse 'click the "Go" Button'` is too | 3m |
| A data file's own field `key:` is taken as its key | `data/license.yaml` with `key: ABC-123`: `keys.list` names it `ABC-123`, and `{{key: ABC-123}}` gives the file without the field | 3j |

### Refused, slow, or told badly

| Bug | The shortest way to show it | Step |
| --- | --- | --- |
| A click on 3,000 rows takes about 7 s | `node --test src/steps/bigpage.e2e.ts` fails: ten clicks took 69.6 s (60 allowed) | 3e |
| `frameElement()` puts Playwright's script into the page's world | A page that counts its own `addEventListener` and holds a frame of another site: `ensure the "Go" Button is visible` adds 13 listeners; without the frame, 0 | 3e |
| `src/config/consumer.e2e.ts` is near the limit of 300 s | It passes in 254 s | 3e |
| A named selector that is no picture is never found | `ensure the @ui.nameBox is visible`: `"@ui.nameBox" cannot stand here`; `src/data/datamodel.e2e.ts` fails on it | 3h |
| `{{run: x}}` throws when nothing saved `x` | `if "{{run: neverSaved}}" is resolved, click the "One" Button` ends in an error | 3h |
| A check on a named step looks on the page | `ensure the "saver" Step is passed`, after `step('saver', …)`: `no Step is called "saver"` | 3h |
| A ledger entry over 2,000 characters is cut without a word | `recordInLedger('long', 'x'.repeat(3000))`, then `ledger({ key: 'long' })[0].text.length` is 2000 | 3h |
| `get every email Match in "{{a}}"` looks in `data/patterns` only | `no pattern named "email" in the pattern library` | 6a.1 |
| A covered element's error names its cover by its tag | A `div` saying "We use cookies" over a button: `covered by n4 (div)` | 3m |
| One save to a path with a filter stops every hint of its test, and `check` asks nothing of a misspelt type | `hints 'set "people[role=\"admin\"].status" to "active"' 'click the "Go" Chekbox'`: `bad path`. `check` on a test with `Chekbox` gives no line; `hints` alone does | 3m |
| `use the "Ada" Row` asks the browser for a passkey | as written, and `use the "Pega" Profile`: `the browser would not take a passkey` | 5b |
| Triggers read in the page's own world at the level `isolated` | A page that counts reads of `performance.timeOrigin`: 6 after `whenever the page loads, log "x"` and two steps; of `innerText`: 2 after `whenever the "page-not-found" signal shows, …` and two clicks | 5b |
| The screen is sometimes missing when `dense` is set in the test's body | 12 failing tests, `profile({ timeline: 'dense' })` then `page.goto`: 2 keep no `diagnosis/screen.html` | 5b |
| `actsInApp` is a list of words that has drifted from the doers | Read: no `expand`, `collapse`, `minimize`, `maximize`, `dismiss` or `attach` in it | 5b |
| `src/driver-windows/refs.test.ts` passes with the refs taken out | `uiaToMarkup(tree)` for `uiaToMarkup(tree, this.#ids)`: 3 of 3 pass | 5b |
| The state operation opens a DevTools session on the live page | Read: `newCDPSession` in `src/agent/state.ts`, 225 | 5b |
| A pipe after `env:`, `secret:` or `file:` is told to use a pipe | `{{env:HOME \| upper}}`: `expected the end, or "\|" and a function`. The advice `(name \| upper)` is refused too, and `hints` reads the name before the pipe | 3j |
| The mask menu | "Mask this value" is offered on the name in `save … as "login"`, and still there 0.8 s later; opened again it is greyed. Masked, `"A {{login}} b"` has no item to show it again | 3j |

### Copies, tests and texts

| Bug | The shortest way to show it | Step |
| --- | --- | --- |
| `src/workbench/defsops.e2e.ts` fails | its fourth test, line 166 | 3j |
| `src/workbench/browserui.e2e.ts` fails | expects `assert`, gets `ensure` | 4c |
| 43 of 149 templates and 228 of 435 words are in no test | `npx playblocks coverage`: the same two counts today | 4c |
| `HUE` through a variable passes `check:page-words` | `const HUE = { do: 140 }; b.setColour(HUE[kind])` added to `blocks.js`: the check says ok | 3j |
| Build labels the rule does not read | `G-1` in `src/agent/drivestep.ts`, `B-2` in `src/agent/ops.ts`, `new call 2` in `app.js` and `blocks.js`; a search finds 30 lines | 3j |
| Pages that say what the program does not do | `src/steps/README.md` (Alice's own browser context, `.auth`, JPEG, the pill editor), `docs/reference/grammar-backbone-math.md`, `src/backbone/README.md`; two broken comments (`src/backbone/definitions.ts` 2 and 4, `src/records/shots.ts` 345) | 3j (the user lines also 6c-2) |
| The reader in the page leaves out `data-pb-border` | in `src/driver-browser/domsnap.ts`, not in `src/driver/capture.ts` | 3j |
| `look` in `src/template/reference.ts` | only `src/workbench/pills.test.ts` and `repeatlists.e2e.ts` read it, through `pills.js` 96 | 3j |
| `src/workbench/site/picture.js`: a sentence composed by hand (224), `STEP_TYPES` (33), colours (327 to 329, 582, 590) | the check still lists it in `COLOURS_TO_MOVE` and `BLOCK_LISTS_TO_MOVE` | 4a |
| Files that are no more are still looked for: `profile.yaml` in `src/steps/profiles.ts` (352), `catalog-map.yaml` in `src/steps/upgrade.ts` (223) and in `profile.map`'s summary | read | 6c-1 |
| `.auth` cleared by `src/records/reporter.ts` (190); `ACTOR_KEYWORD` in `src/steps/grammar.ts` (566) | read | 6c-2 |
| The guide's loop example types the current user's name | `guide/blocks.md` 372, `for (const user of users)`: with `user` saved as `{ name: 'Zoe' }`, `enter "{{user.name}}" into …` types `I` | 6c-2 |
| A saved element in a map arrives in a flow as its text | `save the "Ada" Button as "sv"`, then `run "Show" passing {{({"cell": sv})}}`: the flow gets a string. A loop's member passed the same way is an element there: `{{cell.live}}` knows it | 6b-2 |

## "Waits on a design"

Nothing here is a fault; each says what is not built, and each is as written.

| Line | What main does today | Step |
| --- | --- | --- |
| Placeholders beyond values | `{{v}} the "Ada B" Button` with `v` = `click` clicks; an empty bare `{{empty}}` vanishes, and `enter {{empty}} into …` passes. `enter '@typeable: {{x}}' into …` types the words `@typeable: …`; `click the 'Button: {{x}}'` and `'~verb: {{v}}' the "Go" Button` are refused | 6a.5 |
| What a definition gives back, declared | Not there: a word's explanation is the only place that says it. `above`, `below`, `left of` and `right of` have no way of a type's own, as decided | 6a.5 |
| Get-and-save chaining | `get every number in "a 1 b 2", then save it as "n"` works. `get the "Total" Textbox, then save it as "t"` reads, and is refused when it runs: "say where to save the elements" | 6b-3 |
| The ledger from a test's steps | No sentence: `save "down" to the ledger as "svc"` and `ensure the "svc" Ledger …` are refused. The library's calls and the flow's option work | 6b-3 |
| Waiting for a shared value | No sentence. `wait for {{run: sharedX}} to be saved` reads and stops at once, since `{{run: x}}` throws when nothing saved it (3h's) | 6b-3 |
| A project's own one-off step, and a verb with no meaning | A verb added in `grammar.json` is refused by `parse`: "`nudge` has no meaning in this profile" | 6c-3 |

## Fixed

| Bug | By | Shown by |
| --- | --- | --- |
| `scripts/board.mjs` lets a chat claim an item already held (under "Step 3j's") | `f1f60c57` (step 3p) | its test, `scripts/board.test.ts` |
| `snapshot.outline` refuses the pointer `snap:<run>.failure` (under "Found by step 3d") | `c7a4c6ae` (step 3b) | `snapshot.outline snap:<launch>/<test>.failure` gives the page's outline |

## Listed twice under "Bugs"

One line can go in each case: a value read as a type typed as written (its own line and 3h's; its own says "with step 6a", the plan says 3h); a covered element's name (its own line, 3d's); `datamodel.e2e.ts` and the named selector (its own line, 3h's); the signal and page-load triggers and the passkey (6d's line names them for 5b, the plan has them in 5b); the README on users (3j's, 6c's); `resolve` and the other types that do nothing (6a's line holds what the first line says of `lowercase`).
