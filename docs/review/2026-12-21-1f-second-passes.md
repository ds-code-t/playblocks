# Step 1f: the second passes of steps 1a and 1b, and of phases 1, 2, 3, 6a, 6c and 8

Chat `pass-1f-1221`, 2026-12-21. This chat built none of what it checks. It proves the removals the lines under "Second pass" in `docs/open-items.md` list, by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `7b7808c` for steps 1a and 1b and at `f275d3c` (built again) for the rest, on Linux with the installed Chrome (Chrome for Testing 158), Node 22.23. Each put-back was made in the clone, checked, and taken out again with the file restored from a copy; `git status` was clean after each. The demo project ran from a copy of `examples/consumer` built as `freshProject` builds one (the built package copied into its `node_modules`). The Workbench was driven by short Playwright scripts kept outside the repository.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 1a, `IF_IT_FAILS` gone | Clean when run; the short `parse` reply hides a line's failure (finding 3), and a description still names the `{ soft }` meaning (finding 9) |
| Step 1a, the `new` tense gone | Clean |
| Step 1a, the hint kind `spelling` gone | Clean as written; a misspelt type name is now silent in `hints` and `check` (finding 6) |
| Step 1a, the binder reads the reader's `unknown` | Clean; the guard is narrower than the line says (finding 10) |
| Step 1a, one edit distance | Clean |
| Step 1b, an app's flows by their file | Clean |
| Step 1b, the pill blocks and folding | Clean |
| Step 1b, the style at rest is not called Text | Clean; one small second list (finding 12) |
| Step 1b, the block lists in `look.js` | Clean |
| Step 1b, the settings' own edit distance | Clean |
| Step 1b, a Workbench run's density | Clean |
| Phase 1, the words' needs and the state table | Not clean: a type's definition takes any part, `accepts` and `data` included (finding 4); two tags' explanations list words (finding 7); its step 6 is overtaken (finding 11) |
| Phase 3a, a step sentence runs only as the grammar's reading | Clean |
| Phase 3b, one reader of a thing | Not clean: an e2e test still calls the removed `describe categories` (finding 1); `select` cannot read a session's kept frame (finding 2); the guard misses an aliased type (finding 10) |
| Phase 3c, one reader of references | Clean |
| Phase 3d, one reader of a file's step sentences | Clean |
| Phase 3e, the mouse paths, the sentence blocks, word forms, the types | Clean, all four lines |
| Phase 6a, steps 1 to 3 | Not clean: step 1a left an e2e test on the old meaning of `invisible` (finding 1); the binder and two helpers still name words by spelling (finding 8); a module page names a removed function (finding 9); step 1's guard skips the page scripts (finding 10) |
| Phase 6c, steps 1 to 3 | Clean when run; two comments describe what step 1 removed (finding 9); one expected result is overtaken by the meaning of `the` (finding 11) |
| Phase 2a, the settings table | Not clean: defaults and a list of settings kept beside the table (finding 5) |
| Phase 2b, the kinds of the registry | Clean; one unclear refusal (finding 12) |
| Phase 2c, the table of structures | Clean |
| Phase 2d, the Workbench's own lists | Clean |
| Phase 8, the operation lists, the tools page, the sentence forms, the grammar chapter, the gallery | Clean as run; the scratch template of the sentence forms and the gallery was not tried |


## Findings, most important first

### 1. Two e2e tests fail on main, each left behind by a removal

- `src/steps/wordsfirst.e2e.ts`, test 3 (`the catalog, chromium`), line 167: `await assert.rejects(runSentence(page, 'ensure the "Gone" Text is invisible', …))`. Step 1a (`817d171`, "hidden and invisible hold when nothing is found") made that line hold, and the test still expects it to fail: `Missing expected rejection`. Phases 3b and 6a list this file as passing.
- `src/cli/opsurface.e2e.ts`, test 2, line 99: `ok('describe', 'categories')`. Phase 3b removed `describe.categories` (`categories.list` lists the types); the test fails with `unknown operation "describe.categories"`. The pass's search for `describe.categories` misses it, since the test names it as two words.

### 2. `select` cannot read a session's kept frame

`npx playblocks snap` names its frame as `.playblocks/snapshots/<session>/frames/<id>.json.gz`. `npx playblocks select <that file> '<query>'` fails `not a PNG image` for any query: the operation looks for the picture beside the snapshot by turning `.json` or `.html` into `.png` (`src/snapshot/ops.ts`, the operation `select`), and a name ending in `.gz` is left as it is, so the frame itself is taken as the picture. Unzipped into a `.json` file, the same frame answers every query of phase 3b's line as the line says.

### 3. `parse` leaves out what a line's failure does

`npx playblocks parse 'check click the "Save" Button'`, with the project's `check` meaning `soft`, answers with the actions and the phrases only. The plan's `ifItFails` is not in the reply; `--verbose` shows `"ifItFails": "soft"`. The same for `verify click …` and `try the "Save" Button is visible` (`ignore`). The short reply (`readableActions` in `src/steps/ops.ts`) keeps a plan's `actions` and drops every other field of the plan, so an agent reading `parse` cannot see that a line will not stop the test. A check's own `ifItFails` (on its action) is kept.

### 4. A type's definition takes any part, the removed ones included

In a scratch project, `npx playblocks categories.set "Promo Card" --definition '{"query":"css=.promo","base":"thing","accepts":["x"],"data":{"a":1}}'` succeeds, writes both parts into `categories.selectors.yaml`, and `categories.show "Promo Card"` shows them in its `definition`. A part no type has (`"zzz": 1`) is taken the same way, without a word. Phase 1 removed `accepts` and `data`, and its line expects `categories.show` to show neither. Nothing reads them, but nothing refuses them either, so a typo in a part's name is silent. (`"base":"gizmo"` is refused, as the line says.) `defs.add project --kind type` refuses the same `accepts` and names the type's parts; it writes through `categories.set`, so the gap is only in `categories.set`'s own way in and the selector files it writes.

### 5. The settings table is not yet the one place a setting's facts live

Phase 2a's line says a setting is stated nowhere but its row in `src/settings/table.ts`, with no second table of defaults.

- Defaults kept beside the table: `BENCH_DEFAULTS = { after: 3, timeoutsAcross: 2 }` in `src/remote/machines.ts` copies the parts' defaults of the row `bench`; `SIGNAL_SCAN_DEFAULTS = { passed: 'later', budgetMs: 2000 }` in `src/records/signals.ts` and `VISUAL_DEFAULTS` in `src/records/shots.ts` (`cellBrightness: 24`, `cellColour: 36`, `noiseCells: 0`, `score: true`) hold defaults their rows state only in their `about` text; `WORKBENCH_DEFAULTS = { localDashboard: true }` in `src/config/launch.ts`. Run through `joinSettings`, `bench: 'off'` on the root and `bench: { after: 5 }` below it give `{ after: 5 }` with no `timeoutsAcross`: the join keeps no part default after a choice, and the machines module fills it from its own copy.
- A list of settings beside the table: `settingsWithSources` in `src/settings/settings.ts` names `focus`, `intrusiveness`, `hooks` and `triggers` by key, twice, to give each part its own source. The row's join already says which settings join part by part; `desktopLease`, `reveal` and `visibility` join by parts and get one source for the whole.
- The row `timeline` writes its parts out again in its `says` text (`{ density, diagnosis, logDepth, keepDeep, viewer, pictureReach, keepPictures, bell, failureDiagnosis }`) beside `TIMELINE_PARTS`, and `guide/library.md` (shipped) lists `diagnosis` among the settings, which is now a part of `timeline`.

### 6. A misspelt type name gets no hint and passes `check`

`npx playblocks hints 'click the "Go" Chekbox'` gives no hint, and `npx playblocks check` passes a spec that holds the line. `npx playblocks grammar.read 'click the "Go" Chekbox'` refuses it: `"Chekbox" is not a known name`, `tryThis: click the "Go" Checkbox`. The two disagree because the step engine reads a run of capitalised words no definition names as a type of its own (`openNames`, the fallback `Custom *`, `custom: true` in the plan), while `grammar.read` reads with the shipped grammar alone (`engineOf` in `src/backbone/ops.ts`). With the hint kind `spelling` gone, the reader's "did you mean" reaches a person only through `grammar.read`, and through the Workbench's under-the-hood tooltip on the step (`the unknown type "Chekbox" through Custom *`), which offers no near name. `hints --off spelling` and `hints --off nonsense` are taken without a word: an unknown hint kind is not named.

For Dan: should `hints` (and so the Workbench and `check`) say "is this `Checkbox`?" when a capitalised name is no type of the project but is close to one? It would be a hint, not a refusal, so a project's own type registered at run time still reads.

### 7. Two tags' explanations list words, and the lists have drifted

Phase 1's line says no tag's `about` names a word. `npx playblocks grammar.tags`: `inclusion` says "in, of, from, with, containing" (its words are `in`, `of`, `from`, `for`, `contains`, `starts with`, `ends with`, `with`, `where`), and `order` says "more, less, between, before, after" (its words are `greater than`, `less than`, `at least`, `at most`, `longer than`, `shorter than`, `exactly`, `before`, `after`, `between`). Both are hand-written copies of what the tag's `words` already lists (`src/backbone/definitions.ts`), and neither matches it.

### 8. Words still named by their spelling where a fact of the word would do

- The binder makes a check's action word from the mode word's spelling: `word(mode === 'verify' ? 'verify' : 'ensure')` (`assertOf0` in `src/steps/bind.ts`). The shipped `verify` makes a `verify` action and a project's soft mode word (`check`) an `ensure` action with `ifItFails: 'soft'`; the runner treats both alike (`isCheck`, the `ensure` and `verify` cases of `src/steps/run.ts`, `src/steps/ondriver.ts`), so the spelling only splits one meaning into two plans.
- `isGesture` in `src/steps/grammar.ts`, what an arrow can join besides an action on an element, is a list of words: `press`, `enter` with no target, `wait for`. `typesText` adds `|| a.word === 'set'` and finds `typeable` by searching the JSON text of a word's `needs`. A project's own verb cannot be joined by an arrow. Phase 6a step 3 turned the runner's other lists into questions to the word; these stayed.

### 9. Texts that describe what is gone

- `profile.grammar`'s parameter `value` says `meaning: { like } | { soft } | { atLeast, atMost }` (`src/steps/ops.ts`). Run as it says (`--value '{"soft":true}'`), it is refused: `a meaning does not take soft (like, ifItFails, atLeast, atMost, shows, type, variant, holds)`. The description is a second, hand-written list of a meaning's parts.
- `src/spec-steps/README.md` documents `asClaim(sentence)`, which is gone; `readClaim` in `src/steps/grammar.ts` does that job.
- `src/steps/grammar.ts` opens by saying a plan holds "phrases (rows for the editor), and the raw text of each phrase and joiner"; phase 6c step 1 removed the plan's `raw` and `Phrase`, and the plan keeps its `reading`. `src/steps/ops.ts` says of `readableActions`: "`--raw` keeps the shape the blocks use"; `parse --raw` is refused as an unknown parameter.
- The comment in `src/workbench/site/blocks.js` that names the library's `IF_IT_FAILS` is already under "Bugs".

### 10. Guards narrower than their lines

- Step 1a, the binder's `unknown`: the refusal test fails for the old pattern on the message (`/^"([a-z][\w-]*)" is not a known word$/`), but a pattern that takes words and names alike (`/"([^"]+)" is not a known/`) passes it, since the message carries the word as the reader states it. The search is the guard that holds.
- Phase 6a step 1: `src/steps/words.test.ts` reads only the top folder of `src/steps`, `src/workbench`, `src/agent` and `src/dashboard`. `switch (a.word) { case 'overwrite': … }` put in `src/dashboard/site/app.js` passes it. Today the page scripts compare only words of the grammar (`call`, `open`, `step.whenever`).
- Phase 3b, a second reader of a thing: the boundary check knows a reader by the name of its return type. With the type named `Description` it fails, naming the function; the same function returning `Description` under another name (`import type { Description as D0 }`) passes.

### 11. Steps of the passes that later builds overtook

- Phase 1, step 6: after a tag is changed in `src/element-types/catalog.ts`, `node --test src/backbone/catalog.test.ts` passes at once, with no `npm run backbone`: since phase 3e the grammar reads the types from their definitions, and the proof's hash does not change.
- Phase 6c step 3: `click the "View" Button in the Row containing "A-1", then click the Button after it` is refused `E_AMBIGUOUS` (ten Buttons come after it in reading order): `the` takes exactly one (step 1a). The next button is `the 1st Button after it`.
- Phase 6a step 2: `compareValues` is still in `src/steps/ondriver.ts`, as the lexicon's one comparer, imported; the line's search means a comparer of its own, and there is none. The count check there (`lexCount`) keeps a wait loop of its own; phase 6b's pass (step 2c) meets it.

### 12. Small points

- The Workbench preference `firstView` takes `blocks` or `reading`: the operation's `enum` in `src/workbench/ops.ts`, and again by hand in `src/workbench/site/shell.js` (two checks of a stored value and the menu's two options).
- Three places make a line by putting a word in front of text and reading it again: `readClaim` and `withFailure` in `src/steps/grammar.ts` (a mode word), and the repeat's source in `src/steps/run.ts` (`parseSentence(\`get ${src}\`)`). A refused `pb.test` sentence is quoted as the line read (`cannot read "ensure dance with …"`), not as written.
- `defs.add` refuses a wrong part with `not a element type`. `defs.change project/state/archived --action off` on a state the project itself added is refused as `the project's grammar does not load: "archived" is not a shipped word, template or kind, so it cannot be taken out`; at a profile below the project it works, and `inherit` is how a profile takes back its own.
- Phase 8's search for `PHRASES` finds `src/workbench/tables.ts`, where the name is the table of the phrase blocks, not a list of example sentences: the line's wording misfires.
- A line the grammar refuses fails a test as `at step ?/0 (e4): : PbError: cannot read …`, with no step text after the counter.


## Each line, as run

### Step 1a, `IF_IT_FAILS` gone

- Search over `src`, `guide`, `examples` and `docs` (bar `docs/review`, `docs/board` and the Workbench's own Part in `src/workbench/structures.ts`): `IF_IT_FAILS` only in the `blocks.js` comment already under "Bugs"; no meaning kind `acting`; a `{ soft }` meaning only in the description of finding 9. `isCheck` (`src/steps/grammar.ts`) asks whether the action's word is `ensure` or `verify`, the check verbs; `softly` and `isSoft` ask the soft zone. None asks a word whether it is soft.
- In the demo copy with `grammar.json` adding `{ "key": "check", "kind": "mode" }` and `"mode:check": { "ifItFails": "soft" }`: `parse 'check click the "Save" Button' --verbose` gives `ifItFails: "soft"` (the short reply does not: finding 3); `check the "Missing thing" Text is visible` in a test is a soft failure in its record (`soft-failure` event) and the next step, `log "after the check"`, runs. With the meaning taken out, `parse` refuses the line: `` `check` has no meaning in this profile``. `phrases.schema` lists `ifItFails` with `ensure`, `verify` and `try`.
- A profile `Strict` whose `grammar.json` holds `"mode:verify": { "ifItFails": "stop" }`, switched on with `profile('Strict')`: `verify the "Missing thing" Text is visible` stops that test there (the next `log` never runs, no soft failure); the same line in another test of the same file is soft and the test goes on.

### Step 1a, the `new` tense gone

- Search: no `tense: 'new'`, `has appeared` or `has become` outside `docs/review` and the line itself.
- Guard: `tense: 'new'` written into the binder's past check (`src/steps/bind.ts`) fails `npx tsc --noEmit -p .` with `TS2322: Type '"new"' is not assignable to type '"past"'`.
- `parse 'ensure the "Saved" Toast was visible'` gives `tense: "past"`; `… has appeared` is refused (`"appeared" is not a known word`). `node --test src/steps/levels.test.ts`: 2 of 2. `node --test src/watch/feed.e2e.ts` after `npm run build`: its first test gets past both past checks and fails later, at `Symbol(playblocks.refs)` on the page's window, which is step 1c's open item; the other three pass. The demo's S52 passes.

### Step 1a, the hint kind `spelling` gone

- Search: no hint `spelling` and no `closest` in the lexicon (the two `closest` in `src/lexicon` are about colour names).
- `hints --kinds` lists seven kinds and no `spelling`; `hints 'click the "Go" Chekbox' --off spelling` gives no hint (finding 6 says why there is none at all); `grammar.read 'clik the "Save" Button'` answers `tryThis: click the "Save" Button`.

### Step 1a, the binder reads the reader's `unknown`

- Search: no pattern on a reader's message in `src/steps/bind.ts`.
- `parse 'ensure the "Save" Button is chekd'` names `check`, `checks` and `checked`. The test `refusal names` passes; on a scratch copy with the old pattern back it fails (finding 10 for a wider pattern).

### Step 1a, one edit distance

- Guard: the loop's comparison (`a[i - 1] === b[j - 1]`) put back in `src/steps/bind.ts`, then in `src/settings/settings.ts`, each fails `npm run check:boundaries`, naming the registry. `COPIES_TO_MOVE` is empty.
- Search: every distance in `src` calls `editDistance` from `src/registry/distance.ts` (the steps' runner, the snapshot query, the backbone's lookup and engine, the settings, the registry).
- `npx playblocks snapp`: `did you mean snap?`; `grammar.read 'clik the "Save" Button'` offers `click …`; `grammar.lookup clikc` lists `click` among the near words; on a live session on the demo's kitchen page, `step 'click the "Sav" Button'` fails `nothing matches Button "Sav"` and offers `Pay`, the page's nearest button (the page has no Save).

### Step 1b, an app's flows by their file

- Guard: `loadApp` in `src/steps/appfolders.ts` taking the flow names that are new after the import fails `node --test src/steps/appfolders.test.ts` (expected `qa-user`).
- Search: `flowNames()` is read only for the candidates of a refusal (`src/steps/flow.ts`); nothing compares it before and after an import.
- In the demo copy, S26 and S55 pass (12 tests), `a save to the test inside a flow reaches the test` among them.

### Step 1b, the pill blocks and folding

- Guard: `setOutput(true, 'Pill')` in a page script, and `pb-folded` in one, each fail `node --test src/workbench/structures.test.ts`.
- Search: no `pb_pill`, `pb_pos`, `pb_reach`, `foldOrUnfold`, `pbEditPill` or `pbCheckPill` in `src` or `guide`. `src/workbench/foldlook.e2e.ts` is the view's own folding (a piece folds to a pill on a double-click, the file unchanged), not folding steps into a value.
- `node --test src/workbench/surfacesnap.test.ts src/workbench/wbguide.test.ts`: 11 of 11. `src/workbench/valuestyles.e2e.ts` (the value picker opens on a reference chip and writes into the value) and `foldlook.e2e.ts` pass.

### Step 1b, the style at rest is not called Text

- `node --test src/workbench/tutorial.test.ts`: 9 of 9. `src/workbench/look.e2e.ts` passes (a test opens in Blocks).
- Search: no `look-text`, `pb-view-text` or `view.text` in `src` or `guide`; `firstView` takes `blocks` or `reading` (finding 12).

### Step 1b, the block lists in `look.js`

- Guard: `const LOOPS = ['pb_loop', 'pb_repeat'];` in `src/workbench/site/look.js` fails `npm run check:page-words`; `runsAgain` taken off the repeat's row fails `node --test src/workbench/structures.test.ts`.
- In the Workbench, driven by a scratch Playwright script: a step inside `repeat(3, …)` carries `data-region="loop"`, the step after the repeat none, and a flow's step none. (`look.js` still compares one block type by name, `holder.type === 'pb_if'`, for the if and else regions.)

### Step 1b, the settings' own edit distance

- Guard: see one edit distance above. `PLAYBLOCKS_TIMELIN=dense npx playblocks settings.show` warns `PLAYBLOCKS_TIMELIN is not a PlayBlocks setting or variable, so it is ignored; did you mean PLAYBLOCKS_TIMELINE?`.

### Step 1b, a Workbench run's density

- `node --test src/settings/settings.test.ts`: 17 of 17. `src/records/records.e2e.ts`, `a Workbench run of one test keeps a dense timeline, a run of several a light one`, passes. It sets `PLAYBLOCKS_RUN_KIND=workbench` as the Workbench's run does (`src/config/ops.ts`); the Workbench's Run button itself was not clicked.

### Phase 1, the words' needs and the state table

- (1) `grammar.read 'dismiss the "Name" Textbox'`: `"dismiss" needs the tag dismissible, which the Textbox type does not carry`; `sentence.fits --thing 'the "Name" Textbox'` lists `verb:dismiss` with the same reason. `node --test src/steps/tags.test.ts` passes.
- (2) `grammar.tags`, `expandable`: the verbs `expand` (ends `expanded`, opposite `collapsed`) and `collapse`, the two states, and the 45 types carrying it. Two tags' explanations list words (finding 7).
- (3) `grammar.lookup drag`: tags `input`, `mouse`; needs `the tag draggable`; gives back the element; no group. (Its brief says `fills: action.put, action.put`, once for each of its two uses.)
- (4) `categories.set "Promo Card" --definition '{"query":"css=.promo","base":"thing"}'` loads; `sentence.read 'ensure the Promo Card is visible'` is refused naming `placed`; `"base":"gizmo"` is refused. `accepts` and `data` are taken and shown (finding 4).
- (5) `hints 'drag the "Name" Textbox to the "Bin" Section'`: one hint, `does-not-read`, with the `draggable` reason; `hints --kinds` has no kind for a pairing.
- (6) Overtaken (finding 11).
- (7) `npm run check:leftovers`: 986 step sentences and 958 pieces read.
- (8) `node --test src/steps/states.test.ts` passes. A scratch project whose `grammar.json` adds `archived` (a state, and `"state:archived": { "shows": "[data-archived]" }`): `parse 'ensure the "Case 7" Row is archived'` gives `expect: "archived"`, `phrases.schema` and `grammar.words --kind state --here` list it; a selector file's type with `archivd` is refused naming the type, and with `archived`, `hidden` and `read-only` it loads. `src/steps/states.e2e.ts`: 6 of 6.
- (9) `grammar.read 'clear the "X" Element'` and `'set the "X" Text to "y"'` are refused naming `typeable` and `settable`.
- Search: nothing of the line's list outside `docs/review` (`group` in `src/backbone/definitions.ts` is a quantifier's form, not a word's group).

### Phase 3a, a step sentence runs only as the grammar's reading

- (1) `wiggle the "Zed" widget` is refused with `cannot read "wiggle the "Zed" widget": "wiggle" is not a known word` by `parse`, `check` (naming its line), `step` on a session and `pb` in a demo test; opened in the Workbench, the step is a typed step whose warning is the same reason (and the `does-not-read` hint repeating it). `node --test src/cli/oneway.test.ts`: 2 of 2.
- (2) A `Plan` literal in `blocks.ts` of `src/steps` fails `npx tsc --noEmit -p .` (`TS2741: Property '[boundReading]' is missing`). `src/index.ts` exports no call that takes a sentence with code for it.
- (3) A project verb `nudge` (`action.do`, no meaning): `grammar.read --definitions grammar.json` reads it; `parse` refuses it: `` `nudge` has no meaning in this profile``.
- (4) The demo's S6 and S28 (25 tests) pass; none of their 15 records holds `def`. `src/workbench/builder.e2e.ts` (it writes a `defineFunction` file) and `src/steps/runlevel.e2e.ts` (a flow's `ledger` option records once) pass. The dashboard opening results indexed before the change was not tried: there are none here.
- (5) The removed sentences (`record {text} in the ledger as {key}`, `ensure the ledger has {key} in the last {span}` and its `no`, `reserve the desktop`, `wait until the value {key} is set` and its `within {span}`, `set the {theme} theme`, `greet …`) and `defineStep` are in no file (`git show 1a91c2f` names them).

### Phase 3b, one reader of a thing

- (1) `click the multiselect_Dropdown` is refused by `grammar.read` and `parse` (`"multiselect_Dropdown" is not a known word`). `src/steps/pagetypes.e2e.ts`: 6 of 6. Search: no joined name.
- (2) `node --test src/cli/onereading.test.ts`: 2 of 2. On a session on the demo's kitchen page, `find 'the "Pay" Button near the "Email" Label'` reads (no match there); `find 'the second "View" Button'` is refused, `"second" cannot stand here`. `select` on the kept frame fails (finding 2); on the frame unzipped, `the 2nd "View" Button AND NOT the "x" Link` finds the second View button and `the Textbox near "Email"` is refused (`the line stops too early`). `xref 'the "Pay" Button'` reads.
- (3) The guard: a function from text to `Description` in `blocks.ts` of `src/steps` fails `npm run check:boundaries`, naming it, as a `function` and as an arrow; under an alias it passes (finding 10).
- (4) Search: none of the line's names. The 16 forms of row 24, each put to `grammar.read` (as `click <it>`), `find` and `select`: refused by all three, but `exactly 2 Buttons`, which the row lists "in an action": refused there, and read as a thing by `find` and `select`.
- (5) No `src/describe`; `describe.categories` is an unknown operation naming `categories.list`.
- (6) `groups.e2e.ts` 1, `iconlooks.e2e.ts` 3, `pagetypes.e2e.ts` 6, `agent.e2e.ts` 3, `queryview.e2e.ts` 1, `dashboard.e2e.ts` 3 pass; `wordsfirst.e2e.ts` 4 of 5 (finding 1).

### Phase 3c, one reader of references

- (1) `resolve` and `template.check`: `Hi {{ name }}` plain text, no problem; `{{a<tab>b}}` and `{{a<no-break space>b}}` refused with the one message (`only an ordinary space may stand inside {{ }}`); `{{"a}}b"}}` the text `a}}b`; `[~raw: {{name}}~]` kept as written. `grammar.read 'save {{orders[{{i}}].id}} as "x"'` reads the reference whole. `node --test src/template/onereading.test.ts`: 6 of 6. The Workbench's pills were not opened.
- (2) Each of the three patterns, in `blocks.ts` of `src/steps` and in `src/workbench/site/app.js`, fails `npm run check:references`; `scripts/check-references.test.ts` 3 of 3.
- (3) No `[[` reader; `LAYERS` stated once; no `KIND_HELP` or `OPTION_HELP`.

### Phase 3d, one reader of a file's step sentences

- (1) A spec with `dance with the "Save" Button` in a comment, in a string, in a step, in a step over three lines, in a named step's `check` option and in `pb.test`: `check` names lines 8, 9, 12 and 15, never the comment or the string. `playblocks test` on a failing demo test ends its line with `in "click the "Nope" Button"`. `node --test scripts/spec-steps.test.ts src/spec-steps/reader.test.ts src/steps/specnest.test.ts src/steps/upgrade.test.ts`: 18 of 18. `coverage` of a `pb.test` string was not run.
- (2) `/\bpb\(/` and `callee.name === 'pb'` in `blocks.ts` of `src/steps` each fail `npm run check:boundaries`, naming `spec-steps`.
- (4) `config.e2e.ts` 4, `workbench.e2e.ts` 4, `stepblocks.e2e.ts` 1, `editor.e2e.ts` 1, `channel.e2e.ts` 12 pass; `opsurface.e2e.ts` 2 of 3 (finding 1).

### Phase 3e, the mouse paths

- (1) `mousePath` given its own `values` in place of `words: 'path'` fails `src/steps/tags.test.ts` (test 11). A selector file's type with `mousePath: diagonally` is refused: `says the mouse goes to it "diagonally", which is no word of the grammar tagged path (straight, horizontally, vertically)`. Search: none of the line's names (`horizontally first` stays in two test names).
- (2) `parse 'horizontally hover over the "Settings" Menu Item'` gives `path: "horizontally"`; `phrases.schema` serves the three path words as the part's choices. With a scratch `grammar.json` adding `diagonally` (tagged `path`, needing `mouse`), the schema serves four and `parse 'diagonally hover over the Fly Item'` gives `path: "diagonally"`; the run on a page was left to the unit test. `src/steps/joiners.e2e.ts` 2 of 2; `src/driver-windows/windows.test.ts` 40 of 40.

### Phase 3e, the sentence blocks

- No block name made from a kind in `src/workbench/site/sentence.js`. With `sb_check` renamed `sb_claim` everywhere it is named (`src/backbone/definitions.ts`, `src/steps/kinds.ts`, `src/workbench/tables.ts`, `tutorials.json` and the two e2e files), built: `src/workbench/sentence.e2e.ts` 2 of 2.

### Phase 3e, word forms

- No inflection rule outside `src/lexicon/forms.ts`. `ensure the Radios are enabled` reads and `… Radioes …` does not; `grammar.lookup overlaps` lists `overlapping` and `overlapped`; `parse 'User "Ada" goes back'` keeps `go back` with the actor (the Workbench's edit and save of it was not tried). `src/lexicon/lexicon.test.ts` and `src/backbone/catalog.test.ts`: 36 of 36.

### Phase 3e, the types from their definitions

- `aliases: ['sort button']` on the Sort Control fails `catalog.test.ts` and `grammar.test.ts` with `"Sort Button" names two element types, Sort Control and Sort Button`. `ensure the Date Pickers are enabled` reads. In a demo test, `registerCategory('Octopus', { …, plural: 'Octopi', aliases: ['squid'] })` reads as `the Octopi count is 2` and `the "Inky" Squid is visible`, and passes. With `disabled` taken out (`--definitions`), `grammar.lookup enabled` shows no opposite. `npm run backbone` writes no source file.

### Phase 6a, step 1, the plan keeps the grammar's names

- `parse` gives `double-click`, `verify`, `dismiss`, `enter`, and `group` holding `if` and `click`, with no `verb` or `check`. `word('dblclick')` throws. `if (a.word === 'dblclick')` in `blocks.ts` of `src/steps` fails `src/steps/words.test.ts`; in a page script it does not (finding 10). Search: none of the line's names. `outcomeverbs.e2e.ts` 3, `tagway.e2e.ts` 1, `ifstep.e2e.ts` 2, `inert.e2e.ts` 1, `clips.e2e.ts` 1 pass; `appdialog.e2e.ts` is skipped off Windows.

### Phase 6a, step 2, comparing words and adverbs in the plan

- `parse 'ensure "{{t}}" loosely starts with "ab"'` gives `op: "starts with"`, `compare: "loosely"`; `alphabetically greater than` keeps `alphabetically`. In the demo, `accent-blindly` (an adverb in `grammar.json`, a function in `blocks/`): `ensure "Café" accent-blindly equals "Cafe"` passes, and `click the Button with an identifier that accent-blindly equals "Cafe"` fails as it runs: `says no way of seeing text, so it cannot name an element on the page`. Search: none of the line's names (finding 11 on `compareValues`). `lexicon.e2e.ts` 8, `order.e2e.ts` 1, `pageforms.e2e.ts` 8, `relations.e2e.ts` 5, `phraseoptions.e2e.ts` 1, `agent.e2e.ts` 3 pass; `wordsfirst.e2e.ts` (finding 1).

### Phase 6a, step 3, the runner's lists as questions to the word

- `grammar.tags`: `operates` (`click` … `select`) and `runs` (`run`, `run test`, `run flow`). `parse … --verbose` gives `ifItFails` for `verify click …` and `try … is visible` (the short reply does not: finding 3). A spec holding `verify click …`, `try … is visible` and `User "Ada" goes back`, opened in the Workbench and saved untouched: `No changes`, the file unchanged. `pb.test` runs in the demo's S29. `src/steps/remote.test.ts` 5 of 5; `humanmode.e2e.ts`, `named.e2e.ts`, `reveal.e2e.ts`, `joiners.e2e.ts`, `groups.e2e.ts` pass. Search: `asClaim` only in a module page (finding 9); two word lists remain (finding 8).

### Phase 6c, step 1, the plan keeps its reading

- `parse … --verbose` gives the plan's `reading` and one on each action; `--phrases` lists the phrases as the line says them; `--raw` is an unknown parameter; the demo's records hold no `reading`. No `piecesOf`. `src/workbench/whenever.e2e.ts` passes. Two comments describe what went (finding 9).

### Phase 6c, step 2, the one writer

- `node --test src/backbone/write.test.ts` passes; `whenever.e2e.ts` 1, `runblock.e2e.ts` 3, `ifrepeat.e2e.ts` 2 pass. The scratch change of a template's form in `src/backbone/definitions.ts` was not tried.

### Phase 6c, step 3, the old writers deleted

- Search: none of the line's names, and no `write.ts` in `src/steps`. `grammar.test.ts`, `ondriver.test.ts` and `write.test.ts`: 29 of 29. On a session: `click the "Missing" Button` fails `nothing matches Button "Missing"` and names the page's buttons; `click the "View" Button in the Row containing "Z-9"` names the filter (`in Row ~"Z-9"`) and offers the rows. `click the "View" Button in the Row containing "A-3" as "r", then click the Button in {{r.query}}` passes in a demo test; the name lasts its line. The next-button step is overtaken (finding 11).

### Phase 2a, the settings table

- (1) A row `zestLevel` (a choice of `low` or `high`, default `low`, a label, in a group) added to `src/settings/table.ts` and nothing else, built: `settings.show` lists it; `checkSettings({ zestLevel: 'mid' })` is refused, `low or high`; `PLAYBLOCKS_ZEST_LEVEL=high` is read (`from: environment`) and `PLAYBLOCKS_ZEST_LEVL` is named (`did you mean PLAYBLOCKS_ZEST_LEVEL`); `grammar.words --kind setting` and, after `npm run backbone`, `docs/reference/settings.md` list it; it type-checks. Marked `runWide`, `profile({ zestLevel: 'high' })` is refused: `zestLevel is run-wide`. The panel was not opened.
- (2) No `if (k === '<setting>')` in a check (`blockProfile` names one key, `profile`, to say a named profile is switched on by its name); tables of defaults and a list of settings remain elsewhere (finding 5).
- (3) Through `joinSettings`: one part of `desktopLease` keeps the others; one machine added and one set `off` (kept as the mark `off`); the health check `network` `off`; two `grammar` layers kept in order; `bench: 'off'` then `{ after: 5 }` gives `{ after: 5 }` (finding 5).

### Phase 2b, the kinds of the registry

- (1) `node --test src/steps/kinds.test.ts` (a kind made in the test, drawn from the schema, checked by `defs.add`, listed by the registry and the reference pages): 2 of 2. The Workbench was not opened.
- (2) None of the line's names; `src/workbench/defsops.ts` compares a kind only to show a tag's menus and a setting's value.
- (3) `grammar.words --kind` for `reserved value` (8), `template function` (41), `source` (7), `hint kind` (7), `query operand` (14), `error code` (17) and `attention rule` (14): every entry has an explanation and an example.
- (4) In a scratch project: `defs.add project --kind state --key archived` writes `grammar.json` through `profile.grammar`; `defs.change project/verb/click --action off` takes `click` out (`parse` then refuses it) and `inherit` gives it back; `off` on the project's own state at a child profile writes `remove`; at the project itself it is refused unclearly (finding 12). The other kinds were not tried one by one.

### Phase 2c, the table of structures

- (1) The table block's place part made a choice with `to the test` among its choices fails `src/workbench/structures.test.ts`: `the choice "to the test" of saveTo is a word of savePlaces: name the set`. `const STEPS = ['pb_line', 'pb_step'];` in `src/workbench/site/app.js` fails `npm run check:page-words`. A row `pb_zest` added to `src/workbench/structures.ts` and nothing else, built: `wb.blocks` and `grammar.words --kind block` list it with its help, and after `npm run backbone` `guide/blocks.md` has it in its group and as its own section.
- (2) No `BLOCK_HELP`, `BLOCK_GROUPS_` or `FIRST_BLOCK`; the page-words check passes on main.
- (3) The Workbench's look of each block was not checked here; it is Dan's.

### Phase 2d, the Workbench's own lists

- (1) Each put in `src/workbench/site/app.js` alone fails `npm run check:page-words`: `'#5b80a5'`, `'rgb(0 0 0)'`, `setColour(210)`, `fill="white"`, `window.pbCommands = [...]`, `['explorer.data', 'explorer.files']`, a block's whole help line and a tutorial step's whole text (a cut-off piece of either passes). The rule for a file whose colours are gone (`no colour value any more: take it off COLOURS_TO_MOVE`) is proved by `scripts/checks.test.ts` (17 of 17); the colours of `src/workbench/site/sentence.js` were not taken out by hand.
- (2) `grammar.words --kind block` (26), `style` (86) and `command` (47): each with an explanation and an example. `wb.styles` and `tutorial.list` answer; `tutorial.start` asks for its `id`.
- (3) `blockcatalog.js`, `styles.js`, `commands.js` and `tutorials.js` are gone; `runInNewContext` is only in tests.

### Phase 8, the operation lists

- An operation's `group` set to a name not in `src/registry/groups.ts` fails `npx tsc --noEmit -p .`. `node --test src/cli/cli.test.ts src/cli/toolsguide.test.ts src/cli/grammarguide.test.ts`: 15 of 15. No list of operation names in `src/cli/ops.ts` or `src/mcp/server.ts`.

### Phase 8, the tools page

- An operation's `guide.layer` set to a name not in `src/registry/layers.ts` fails `npx tsc --noEmit -p .`. A line of `guide/tools.md` edited by hand fails `src/cli/toolsguide.test.ts`.

### Phase 8, the sentence forms

- `PHRASES` is not a list of example sentences (finding 12). `phrases` lists the templates of the grammar in force whose own example reads as a line (`phraseForms` in `src/steps/ops.ts`); a scratch template was not tried.

### Phase 8, the grammar chapter

- A line of `guide/writing.md` edited by hand, and a page left in `guide/grammar/` that no kind has, each fail `src/cli/grammarguide.test.ts`. `agents guide writing` gives the frame (`Generated by npm run backbone …`); `agents guide grammar/verb` gives 76 verbs. A scratch project's verb `nudge` is in `grammar.words --kind verb --here` (from the project) and in no page of `guide/`.

### Phase 8, the gallery

- No `gallery.js`; no `runInNewContext` outside tests. `gallery.list --block sb_if` lists the forms holding an `if` (`chain.else` first). `src/workbench/sentence.e2e.ts` passes. A scratch template in the gallery was not tried.
