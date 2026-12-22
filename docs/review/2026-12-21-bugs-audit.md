# The bugs audit: every line under "Bugs" and "Waits on a design", run on main

Chat `research-bugs-audit-1221`, 2026-12-21. This chat fixes nothing and changes nothing but this page. It runs each line on the latest main and says whether it is still there, with the shortest way to show it, or fixed, and by which commit.

The first tree under test was main at `6824b5d` (17:04). Step 3h landed while the page was written (`ff34091`), so the lines of steps, values, secrets, definitions and live sessions were run again on `70a318e`, which holds it; the page says what stands there. The others (the e2e files' times, the guards, the texts) are from the first tree. Each on the built package, on Linux with the installed Chrome, Node 22.24, two cores, beside other work. Tests ran in scratch projects made as `freshProject` makes one; put-backs and a Workbench run in a scratch copy. Nothing ran on Windows. The builders of 3b, 3e, 3m, 3o, 4c and 6a.1 are at work now, so their lines may go soon.

## In short

- **Fixed, to strike: 2 pieces still written as open** (under "Fixed"): the pointer `snap:<run>.failure`, and one of the live-session lines of step 3q. Steps 3h and 3p struck their own lines themselves, and what they say holds.
- **Still there: every other line under "Bugs"**, three of them only sometimes.
- **In no step: 6**, three of them found here. The first two matter most: a secret that wraps on the page stands in clear in the record, and a loop's kept element can never be found inside its own loop.
- **"Waits on a design":** all six lines are still open as written, and each has its step.

## In no step

| Bug | The shortest way to show it | Where it could go |
| --- | --- | --- |
| **New. A secret the page wraps stands in clear in the log and the record.** The space read at a line's break makes it another text, so the mask, which looks for the value, misses it | A field whose text is repeated in a `<p style="width:70px;overflow-wrap:anywhere">`: `ZQ7x- Vault9` stands 3 times in `log.jsonl`, 3 in `record.json`, once in `flip.json` and in the kept `watch.ndjson` | It goes when 3m joins text runs right; 3o should plant a wrapped secret in its test, since no test has one |
| **New. A loop's kept element is never found inside its own loop** | `for every "Ada" Button as "btn", click {{btn.live}}` fails with "found neither by its identity nor by its description"; so does `.query`, for a Row, a Cell, a Button, with an id or without. The loop's body looks inside the member, so the member is looked for inside itself (`namedByKey` and `findOne` with `ctx.at.scope`, `src/steps/run.ts`); the reason is swallowed by `.catch(() => undefined)`. `src/steps/lexicon.e2e.ts` passes because it uses the name after the loop, with no test around it | 6a.3 has kept elements; small enough to take sooner |
| `S15-settings.spec.ts` fails at line 48 in the demo project (listed by 3h, "not looked into") | `playblocks test S15` in a copy of `examples/consumer`: 3 of 3 fail, and 3 of 3 on the build from before 3h. `src/config/consumer.e2e.ts` passed whole on that earlier build, so beside other tests it goes either way. The cause: the bell's picture (`appeared: generic "Extra details"`) and the step's (`after: …`) share `lastShot` in `attachScreenshot` (`src/steps/run.ts`), and a step's picture with the same bytes as the last one is not attached; step 3d's bell hears that line of text, so the step's own picture is dropped. With only the step's pictures counted there, in a scratch copy, all 5 tests pass | 3o, which has the pictures' part of `bell.ts` |
| `src/steps/keptframes.e2e.ts` fails sometimes (listed by 3h) | 2 of 6 runs: the frame of `when generic "Saved abc" appeared` is kept beside the click's | the same |
| **New. A malformed word in `grammar.json` breaks every step without naming the file** | `{"words":[{"word":"blindly","kind":"adverb"}]}` (`word` where `key` is meant): every step of every test fails with `Cannot read properties of undefined (reading 'toLowerCase')` | 3l |
| Lists the page-words check does not count, in `src/workbench/site/blocks.js`; listed for "phases 2c and 7", which name no step for it | read: the whenever codes `['every', 'step time', 'test time']` twice (1478, 1489), and the repeat block's example values (from 613) | 3j, which has that check |

## Still there, most serious first

### Secrets in clear text

| Bug | The shortest way to show it | Step |
| --- | --- | --- |
| A page that answers late leaves a typed secret's beginnings | An `input` listener that shows `found for …` after 150 ms: 9 in `log.jsonl`, 9 in `record.json`, 18 in the library, in a passing test | 3o |
| The performance trace and `ax.json` | A page that asks for `/api/<what is typed>`, a failing test: 28 beginnings in `perf-trace.json.gz`; `ax.json` has `ZQ7x-` and `Vault9` as two lines | 3o |

### Steps that do the wrong thing, or pass when they should not

| Bug | The shortest way to show it | Step |
| --- | --- | --- |
| Text that wraps inside a word gets a space | A button 70 px wide showing `R-1042-77-ABCD`: `save the Button text as "c"` saves `R- 1042- 77- ABCD`, and `ensure the "2026-12-10" Text is visible` fails on a wrapped date | 3m |
| An adverb with no meaning is dropped | `{"key":"blindly","kind":"adverb","appliesTo":{"comparison":true}}` in `grammar.json`: `ensure "a" blindly equals "a"` passes | 3l |
| `is not <a state nothing tells>` passes | `{"key":"archived","kind":"state"}` in `grammar.json`: `ensure the "One" Button is not archived` passes | 3l |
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
| A live session saves and logs an empty text, and answers ok | `step 'save the "Email" Textbox value as "e"'` answers `"saved":{"e":""}` on a box that holds `a@b.c`; `log the "Email" Textbox value` logs nothing | 3q |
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
| A live session cannot take an identifier | `step 'click the Textbox with an identifier containing "email"'`: `"it" has nothing to refer to` | 3q |
| With a desktop app in focus, the evaluator's lines look at the web page | cannot tell here: it needs a desktop. By reading, `runAction` in `src/steps/run.ts` still asks the evaluator first | 3q |
| `get every email Match in "{{a}}"` looks in `data/patterns` only | `no pattern named "email" in the pattern library` | 6a.1 |
| A covered element's error names its cover by its tag | A `div` saying "We use cookies" over a button: `covered by n4 (div)` | 3m |
| One save to a path with a filter stops every hint of its test, and `check` asks nothing of a misspelt type | `hints 'set "people[role=\"admin\"].status" to "active"' 'click the "Go" Chekbox'`: `bad path`. `check` on a test with `Chekbox` gives no line; `hints` alone does | 3m |
| `use the "Ada" Row` asks the browser for a passkey | as written, and `use the "Pega" Profile`: `the browser would not take a passkey` | 5b |
| Triggers read in the page's own world at the level `isolated` | A page that counts reads of `performance.timeOrigin`: 6 after `whenever the page loads, log "x"` and two steps; of `innerText`: 2 after `whenever the "page-not-found" signal shows, …` and two clicks | 5b |
| The screen is sometimes missing when `dense` is set in the test's body | 12 failing tests, `profile({ timeline: 'dense' })` then `page.goto`: 2 keep no `diagnosis/screen.html` | 5b |
| `actsInApp` is a list of words that has drifted from the doers | Read: no `expand`, `collapse`, `minimize`, `maximize`, `dismiss` or `attach` in it | 3q |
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
| A saved element in a map arrives in a flow as its text | `save the "Ada" Button as "sv"`, then `run "Show" passing {{({"cell": sv})}}`: the flow gets a string. A loop's member passed the same way is an element to a reference there (`{{cell.live}}`) and a text to the flow's code | 6b-2 |

## "Waits on a design"

Nothing here is a fault; each says what is not built, and each is as written.

| Line | What main does today | Step |
| --- | --- | --- |
| Placeholders beyond values | `{{v}} the "Ada B" Button` with `v` = `click` clicks; an empty bare `{{empty}}` vanishes, and `enter {{empty}} into …` passes. `enter '@typeable: {{x}}' into …` types the words `@typeable: …`; `click the 'Button: {{x}}'` and `'~verb: {{v}}' the "Go" Button` are refused | 6a.5 |
| What a definition gives back, declared | Not there: a word's explanation is the only place that says it. `above`, `below`, `left of` and `right of` have no way of a type's own, as decided | 6a.5 |
| Get-and-save chaining | `get every number in "a 1 b 2", then save it as "n"` works. `get the "Total" Textbox, then save it as "t"` reads, and is refused when it runs: "say where to save the elements" | 6b-3 |
| The ledger from a test's steps | No sentence: `save "down" to the ledger as "svc"` and `ensure the "svc" Ledger …` are refused. The library's calls and the flow's option work | 6b-3 |
| Waiting for a shared value | No sentence: `wait for {{run: sharedX}} to be saved` is refused, "be" is not a known word | 6b-3 |
| A project's own one-off step, and a verb with no meaning | A verb added in `grammar.json` is refused by `parse`: "`nudge` has no meaning in this profile" | 6c-3 |

## Fixed

Still in the list, to strike:

| Bug | By | Shown by |
| --- | --- | --- |
| `snapshot.outline` refuses the pointer `snap:<run>.failure` (under "Found by step 3d") | `c7a4c6a` (step 3b) | `snapshot.outline snap:<launch>/<test>.failure` gives the page's outline |
| `save "2026-03-01" date as "s"` saves an empty text on a live session (3q, in the plan) | `ff34091` (step 3h) | `step 'save "2026-03-01" date as "s"'` answers `"s":""` on the build before it, and the date on the build with it |

Struck already by the steps that fixed them, and run here before and after:

| Bug | By | Before, and now |
| --- | --- | --- |
| A kept secret in the ledger, by the call and by a flow's option | `ff34091` (3h) | in clear; now `refused token ******` |
| `enter "…" mask into …` hides nothing | `ff34091` | 22 times in `record.json`; now in no file and no file's name |
| `{{$mask("…")}}` whose phrase is never reached, or fails first; a masked number; the sentence in `watch.ndjson`, `diagnosis.md`, the pictures' names and `.playblocks/last-run.json` | `ff34091` | up to 84 times in one file; now nowhere, eight secrets tried |
| `next` presses every one after | `ff34091` | Three and Four; now Three |
| `before` and `after` by depth | `ff34091` | turned round; now by the page's order |
| `"{{x}}" is resolved`, `{{run: x}}`, a named selector (`src/data/datamodel.e2e.ts` passes), a ledger entry over 2,000 characters | `ff34091` | each as 3h's calls say |
| A check on a named step looks on the page | `ff34091` | a step named with `{ name: … }` and a flow are found. `step('saver', …)`, by its title alone, still is not: "nothing named "saver" has run", and the message says how a step is named |
| `src/steps/typedsecret.e2e.ts` imports `group` | `ff34091` | the file passes, with `step` |
| The board lets a chat claim an item already held | `f1f60c5` (3p) | `scripts/board.test.ts`, 7 of 7 |

## Listed twice under "Bugs"

One line can go in each case: a covered element's name (a line of its own, and 3d's); the passkey and the triggers (6d's line and 5b's text in the plan); `src/steps/README.md` on users (3j's, and 6c's); `lowercase` and the other types that do nothing (6a's line, and 3h's calls say it again).
