# Step 3f: the second passes of phases 1, 2a, 3b and 6a again, and of step 2e

Chat `pass-3f-1221`, 2026-12-21. This chat built none of what it checks. It proves the removals the lines under "Second pass" in `docs/open-items.md` list, by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `b93ce4a` (step 2e built), on Linux with the installed Chrome, Node 22.24, two cores. `npm run check` passes on it. The 30 e2e files the lines name ran each alone on the built package. The main case of each of findings 1 to 7 was run again on main at `958305e` (steps 2f and 3a built) and holds there. Each put-back was made in a scratch copy, built where the test needs it, run, and taken out again. Sessions and tests on pages of this chat's own ran in scratch projects made as `freshProject` makes one, the demo's tests in a copy of `examples/consumer`, and the Workbench was driven by Playwright scripts kept outside the repository. Nothing ran on Windows.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Phase 1, the words' needs and the state table | Not clean: a state with no meaning holds when it is denied (finding 1); `defs.add` and `defs.copy` lose a type's tags (finding 2); its step 6 is overtaken (finding 12) |
| Phase 2a, the settings table | Not clean: a setting's choices listed again in an operation, and the panel's own map of which part stands for a setting (finding 9) |
| Phase 3b, one reader of a thing | Not clean: `xref` drops what a description says and takes a line that does not read as text (finding 8); the guard has two gaps (finding 10) |
| Phase 6a, step 1, the plan keeps the grammar's names | Not clean: an e2e test on main still expects the action `assert` (finding 4) |
| Phase 6a, step 2, comparing words and adverbs in the plan | Not clean: an adverb with no meaning is dropped without a word (finding 1); an operation describes the removed comparing codes (finding 11) |
| Phase 6a, step 3, the runner's lists as questions to the word | Clean when run; what a word gives back is asked by the text of its explanation (finding 11) |
| Step 2e, refs and the page's window | Clean as written for what stays on the page; Playwright's own script enters the page's world on a page with a frame of another site (finding 6) |
| Step 2e, one master for each fact | Not clean: the guard on the rows' defaults is not there, and half of the one on the first view's choices (finding 10); its step 3 cannot be done as written (finding 12) |
| Step 2e, the guards that read less than their lines | Clean |
| Step 2e, what a line tells | Not clean: one step stops every hint of its test, and `check` does not ask about a misspelt type (finding 5); a soft failure on a live session is not told (finding 7) |

All 30 e2e files pass (`appdialog.e2e.ts` is skipped off Windows). `src/workbench/browserui.e2e.ts`, which no line names, fails (finding 4).


## Findings, most important first

### 1. A word that nothing gives a meaning passes silently

A project adds words in its `grammar.json`. A verb or a mode word with no meaning is refused (`` `nudge` has no meaning in this profile``). An adverb and a state are not:

- **An adverb is dropped, and the check runs without it.** With `blindly` in `grammar.json` (an adverb for comparisons) and no definition of it, `ensure "a" blindly equals "a"`, `ensure the Button text blindly equals "Cafe"` and `click the Button with an identifier that blindly equals "Cafe"` all run as if the word were not there. A blocks file that fails to define its adverb, or misspells it, gives passing tests that compare something else. The cause: `modifierOf` in `src/steps/adverbs.ts` gives nothing for an adverb the lexicon does not know, and the binder takes that as no adverb.
- **A state nobody can tell is "not so".** With `archived` in `grammar.json` and no meaning, `ensure the "Case 7" Row is archived` fails as `Row "Case 7" is not archived`, and `ensure the "Case 7" Row is not archived` passes. The principle is "can't tell yet", never a guess.
- **`parse` drops a project's adverb even when it has a meaning.** `parse` does not load the project's `blocks/`, so for `accent-blindly`, defined there and working in a test, the reply shows a plain `equals` and says nothing. An agent reads a plan that is not the one that runs.

A project's claim verb with no meaning is refused when it runs (`"outweighs" does not compare values`), but `parse` and `check` take it.

### 2. `defs.add` and `defs.copy` lose most parts of an element type, and say ok

`npx playblocks defs.add project --kind type --key "Zed Card" --value '{"query":"css=.b","tags":["checkable"],"variants":{"big":{"query":"css=.big"}}}'` answers ok and writes `Zed Card: css=.b`. Tried one by one, `tags`, `states`, `variants`, `mousePath`, `base` and `about` are each lost; `plural` is kept. A part a variant cannot have (`find`, `zzz`) is taken too, and lost with the rest.

`npx playblocks defs.copy PlayBlocks/type/Dropdown --to project` writes the query, the plural and the routes. The project's Dropdown then carries no tag and no variant, so `select "Red" from the "Colour" Dropdown` is refused from then on: `"select" needs the tag choosable, which the Dropdown type does not carry`.

The Workbench's profile panel adds and copies through the same two calls (`src/workbench/site/profiles.js`; read, not clicked). The cause: the type kind's `add` in `src/steps/kinds.ts` hands the parts to `categories.set` as if they were its parameters, where the whole type goes in its `definition`; what is no parameter is dropped. Its `definition` reads back only the query, `where` and the routes.

### 3. A refused type stays in the file, and then nothing in the project reads

`npx playblocks categories.set "W Card" css=.b --words '{"starts":"css=.c"}'` is refused (`unknown comparison word "starts"`), and the type is in `categories.selectors.yaml` all the same. After it every `parse`, `check` and `step` in the project fails with that message until the file is mended by hand. The same with an unknown route and with `--usual` naming no type. `categories.set --definition` puts the file back (`not changed: …`). The cause, in `src/steps/ops.ts`: the file is written, then loaded, and only what `checkCategories` finds is taken back; what the loading itself refuses is not.

### 4. An e2e test fails on main, left behind by phase 6a, step 1

`src/workbench/browserui.e2e.ts`, its first test, line 53: `assert.deepEqual(r.done, ['enter', 'click', 'assert', 'save'])`. The step's reply names the action `ensure`. No line of the passes names this file, so neither this pass's list nor step 1f's met it. By search, no other e2e file or unit test expects a removed name in a step's `done`.

### 5. One step stops every hint of its test, and `check` does not ask about a misspelt type

- `npx playblocks hints 'set "people[role=\"admin\"].status" to "active"' 'click the "Go" Chekbox'` fails: `bad path "people[role="admin"].status"`. In the Workbench, a test holding that step shows no hint on any of its steps, and no error (tried with two misspelt types in it; the same types in another test of the file show theirs). The demo's `S2-saving.spec.ts` holds the step. The cause: the rule `unknown-key` in `src/steps/hints.ts` takes the first part of each saved path with `pathHead`, which refuses a path with a filter; and `hintsFor` lets one rule's error end the whole call.
- The lead's decision on a misspelt type says `hints`, "and with it `check` and the Workbench", asks "is this `Checkbox`?". `hints` and the Workbench do. `npx playblocks check` passes `click the "Go" Chekbox`: `checkSpecText` in `src/workbench/ops.ts` asks for no hint. A test with the line fails after its whole wait, as `no Chekbox is called "Go"`, which does not say that `Chekbox` is no type either.

### 6. On a page with a frame of another site, every look enters the page's own world

The refs leave nothing on the page: no name and no symbol on the window, no attribute, in every place the line lists. But a page that wraps its own `addEventListener` sees thirteen listeners added by Playwright's page script, in two cases:

- **The page holds a frame of another site, whatever the step does.** `ensure the "Go" Button is visible` on the main page is enough; `log "x"` is not. The capture asks Playwright for the frame's element (`frame.frameElement()`, in `src/driver-browser/driver.ts`, `showing.ts` and `refs.ts`), and that call alone, tried in plain Playwright, puts its script into the parent page's world. Payment fields, captchas and adverts are such frames, so many real pages have one. DevTools gives the frame's owner and its box from outside (`DOM.getFrameOwner`, `DOM.getBoxModel`), and each of these calls is a round trip that step 3e counts.
- **The mouse is given in any frame**, of the same site too (`click`, `hover over`). A plain Playwright click there does the same, so this one is Playwright's own.

The guards miss both: the page of `src/watch/feed.e2e.ts` has no frame, and in `refs.e2e.ts` the frame gets no input.

### 7. A soft failure on a live session is not told, and it now reaches actions

`npx playblocks step 'verify click the "Missing" Button'` answers ok with `done: []`; so do `verify the "Email" Textbox value is "x"` and `try click …`. For a check this is listed (step 5b). Since step 2e a live session heeds the mode word of an action too, so a click that did not happen also answers ok. The words exist: `runOnDriver` says `soft failure: …` to its `log`, and its comment says the step's reply lists them, but `src/agent/drivestep.ts` hands it none.

### 8. `xref` drops what a description says

`src/dashboard/query.ts` reads the element with the one reader and keeps only its name and its type. On the demo's records, `xref 'the "View" Button'`, `… in the Row containing "A-3"`, `… in the "Nowhere" Table` and `the disabled "View" Button` give the same four steps. A description the grammar refuses is looked for as plain text instead: `xref 'the second "View" Button'` answers ok with nothing found, where `find` and `select` give the reader's reason. The test of one reading checks only that `xref` calls the reader. A filter it cannot answer from the records should be refused or said.

### 9. The settings shown are not always the settings in force

- **A setting that is a word or a map** shows two answers. With `bench: 'off'` on the root profile, `settings.show` lists `bench` off, and beside it `bench.after` 3 and `bench.timeoutsAcross` 2 from the defaults. With `PLAYBLOCKS_BENCH='{"after":5}'` over it, the run has `{ after: 5, timeoutsAcross: 2 }`, while `settings.show` still says `bench` is `off`, from the root profile. `launchRows` in `src/settings/settings.ts` takes the last layer for each path, where `settingsWithSources` drops the pieces a whole value replaced. There, the filled-in `bench.timeoutsAcross` has no source at all.
- **The settings panel** draws no row for `bench` itself, so a project with it off sees `3 (default)` and `2 (default)`. For a map set in place of a word it picks the part to show by the setting's name (`audit`, `publish`, `composite`, else `level`, in `src/workbench/site/app.js`): `liveReport: { url, tokenEnv }` on the root profile shows as `off (default)`. Which part stands for the map is a fact for the setting's row.
- **A second list of a setting's choices:** `guide.mode` in `src/workbench/ops.ts` writes `['chat window', 'overlay']`, the choices of the row `desktopGuide`.

### 10. Guards that are not there, or are narrower than their lines

- **The rows' defaults are the scan's and the pictures' own.** The line names `src/settings/table.test.ts` for it. A row's default written by hand (`3000` beside the scan's 2000, `99` beside the pictures' 24) passes that test, `settings.test.ts` and `shots.test.ts`.
- **The shell reads the first view's choices as served.** The test refuses a list and a comparison, but not the two `<option>` elements written by hand; nor does `npm run check:page-words`.
- **A second reader of a thing.** `(q: string) => ({ … }) as unknown as Description`, with no written return type, passes `npm run check:boundaries`; so does a function written inside the call `useThingReader(…)`, which the line of phase 3b says is refused.
- **Nothing of the refs on the window.** With the engine's store made as the engine is made, `refs.e2e.ts` fails as the line says and `feed.e2e.ts` passes: the clean page it compares with is in the same browser, so it carries the name too.
- **A type holds a type's parts only.** `registerCategory('Bad Two', { query: 'css=.b', mousepath: 'straight' })` in a test's code is taken without a word. TypeScript would say so, but Playwright does not check types.

### 11. Texts that describe what is gone, and a fact told by its text

- `categories.set`'s parameter `words` says `{ is, contains, starts, ends, matches }`. Four of the five are refused; the words are `equals`, `contains`, `starts with`, `ends with` and `pattern`.
- "accepts" as a type's part: a comment in `src/workbench/site/sentence.js` (`readLines`) and one in `src/workbench/site/style.css` (the checklist, which is the tags').
- `isGesture`, `movesOnPage` and `actsOnElement` in `src/steps/grammar.ts` compare the text a word's explanation gives for its result: `'nothing: it waits'`, `'the address'`, `'the element'`. The field is plain text, so rewording one explanation in `src/backbone/definitions.ts` changes what an arrow can join, and nothing fails to say so.

### 12. Steps of the passes that cannot be done as written

- Phase 1, step 6: as step 1f found, `src/backbone/catalog.test.ts` passes after a type's tag is changed, with no `npm run backbone`. The guard that fails is `src/steps/tags.test.ts`.
- Step 2e, one master, step 3: a test cannot set `bench`; it is run-wide and refused there. The same join was tried from the launch (finding 9), and with `visual` and `desktopLease` from a test.
- Phase 2a, step 3, says `bench: { after: 5 }` "below" the root, for the same reason.

### 13. Small points

- **A flag of the command line hides an operation's own parameter of that name.** `categories.set`'s own example, `--where anywhere`, fails with `bad where clause "anywhere"`, after writing the type without it. It is the fault of `shots.get --as` that step 3d fixes; its chat has the list of the others (`watch`, `project.search`, `machine.log`, `grammar.suggest`, `batch`, `ask`, `sentence.read`).
- `defs.add`'s refusal still says `not a element type` and `no part of a element type`, and its list of a type's parts holds a variant's (`usual`, `ref`, `when`, `unless`).
- A state misspelt in a selector file (`archivd`) is refused with all 42 states as candidates and the near one last.
- `"appliesTo": ["comparison"]` for an adverb is refused as `applies to "0"`; it takes a map.
- The kind of word is `adverb` in `grammar.json` and `modifier` in `defineDefinition`.
- `runs.cause` names the failing step and not why it failed (two failures tried); `records open` says it.
- `runs diff` and the search over pictures compare with the shipped `visual` values, not the project's (read in `src/record-tools/logtools.ts` and `src/search/ops.ts`, not run).


## Each line, as run

### Phase 1, the words' needs and the state table

- (1) `grammar.read 'dismiss the "Name" Textbox'` is refused naming `dismissible`; `sentence.fits` lists `verb:dismiss` with the same reason; `tags.test.ts` passes.
- (2) `grammar.tags`, `expandable`: `expand` and `collapse` with the state each ends in and its opposite, the two states, 45 types. No tag's explanation lists words; `order` made to list two fails `backbone.test.ts`.
- (3) `grammar.lookup drag`: `input`, `mouse`, the need, what it gives back, no group.
- (4) `"base":"thing"` loads and `sentence.read 'ensure the Promo Card is visible'` is refused naming `placed`; `"base":"gizmo"`, `accepts`, `data`, `zzz` and a variant's `find` are refused by `categories.set --definition`, by a selector file of the project and, when a test runs, by a profile's. The definition editor offers no such part. The other ways in: findings 2 and 10.
- (5) The `drag` hint is `does-not-read` with the reason; `hints --kinds` has eight kinds and none for a pairing.
- (6) Finding 12. (7) `npm run check` holds it.
- (8) `states.test.ts` passes and `states.e2e.ts` 6 of 6. In a scratch project `archived`, a word and a meaning, reads with `parse`, is in `phrases.schema` and `grammar.words --here`, holds for one row of a live page and not the other, and `find 'the archived Row'` finds it. A selector file's `archivd` is refused naming the type. Without a meaning: finding 1.
- (9) `clear the "X" Element` and `set the "X" Text to "y"` are refused naming `typeable` and `settable`.
- Search: nothing of the line's list, bar the two comments of finding 11.

### Phase 2a, the settings table

- (1) A row `zestLevel` added to `src/settings/table.ts` and nothing else, built: `settings.show` has its default and help; the panel draws it in its group with its label and help; `profile({ zestLevel: 'mid' })` is refused, `low or high`; `PLAYBLOCKS_ZEST_LEVEL` is read and `PLAYBLOCKS_ZEST_LEVL` is named with the near one; `grammar.words --kind setting` and `docs/reference/settings.md` list it; it is typed. Marked `runWide`, a test's profile refuses it.
- (2) A script over `src` for each of the 34 lists of choices the table holds finds, TypeScript's types aside, one second list (finding 9). No check names a setting but `profile`. The guide has no list of the run-wide settings.
- (3) `desktopLease` and `visual` with one part from the root and one from a test: each piece names its own layer. `bench`: finding 9.

### Phase 3b, one reader of a thing

- (1) `click the multiselect_Dropdown` is refused by `grammar.read`, `parse` and `step`; `pagetypes.e2e.ts` 6 of 6; no joined name by search.
- (2) `onereading.test.ts` passes. On a session on the demo's kitchen page, `find` and `select` on the session's kept frame read `the 2nd "View" Button AND NOT the "x" Link` and refuse `the second "View" Button` and `the Textbox near "Email"` with the reader's reason. `xref`: finding 8.
- (3) A function from a text to `Description`, under an alias, a type of its own, an interface that extends it, in a promise, to `Operand` and to `Plan`, and one handed to `useThingReader` by name: each fails `check:boundaries`, naming it. The gaps: finding 10.
- (4) None of the names. The 16 forms are refused by `grammar.read`, `find` and `select`, but `exactly 2 Buttons`, which `find` and `select` read as a thing (the row lists it "in an action").
- (5) No `src/describe`, no `describe.categories`.
- (6) `groups` 1, `wordsfirst` 5, `iconlooks` 3, `pagetypes` 6, `agent` 3, `queryview` 1, `dashboard` 3 pass.

### Phase 6a, step 1, the plan keeps the grammar's names

- (1) `parse` gives `double-click`, `ensure` with `"ifItFails":"soft"`, `dismiss`, `enter`, and `group` holding `if` and `click`; no `verb` or `check`. In a test, `dismiss the Own Toast` runs the way its type's `verbs` gives for `dismiss`; a type that gives only `close` is not dismissed that way, and `close` runs it.
- (2) `a.word === 'dblclick'` and `case 'overwrite':` each fail `words.test.ts` in a file of `src/steps`, `src/workbench`, `src/agent`, `src/dashboard` and in both `site/app.js`; `word('dblclick')` throws.
- (3) None of the names in the code; one in a test (finding 4).
- (4) `outcomeverbs` 3, `tagway` 1, `ifstep` 2, `inert` 1, `clips` 1, `joiners` 2, `agent` 3, `dashboard` 3 pass; `appdialog` is skipped.

### Phase 6a, step 2, comparing words and adverbs in the plan

- (1) `loosely starts with` gives `op: "starts with"` and `compare: "loosely"`; `alphabetically` is kept. `accent-blindly`, a function in `blocks/`, compares `"Café"` with `"Cafe"` in a test, and naming a Button by it is refused, saying why. Without its definition: finding 1.
- (2) None of the names in the code; the removed codes stand in one operation's description (finding 11).
- (3) `lexicon` 8, `order` 1, `pageforms` 8, `relations` 5, `wordsfirst` 5, `agent` 3, `phraseoptions` 1 pass.

### Phase 6a, step 3, the runner's lists as questions to the word

- (1) `grammar.tags` lists 15 words that `operates` and 3 that `runs`; `parse` shows `ifItFails` for `verify click …` and `try … is visible`, in the short reply too. A spec holding them, opened in the Workbench and saved untouched, is byte for byte the same. `pb.test` runs in the demo's S29. `remote.test.ts` passes.
- (2) None of the names; no pattern on `verify`, `try` or a coupling word. Finding 11 has what is left.
- (3) `inert` 1, `ifstep` 2, `humanmode` 2, `joiners` 2, `named` 1, `groups` 1, `reveal` 1 pass.

### Step 2e, refs and the page's window

- (1) `feed.e2e.ts` 4 and `refs.e2e.ts` 4 pass. With `handOver` resolving the element through `page.evaluateHandle`, both fail; with the store made as the engine is made, `refs.e2e.ts` fails (finding 10).
- (2) `closedroot.e2e.ts` 2 pass; its second fails when `withEngines` asks only once.
- (3) A page that watches its names, its symbols, its calls and every change of its document, with a frame, a frame of another site, an open and a closed shadow root: `click`, `enter`, `select` and `drag` in each work and leave no name, symbol or attribute. The calls: finding 6.
- (4) `canvastext.e2e.ts` 1 passes.

### Step 2e, one master for each fact

- (1) As phase 6a, step 1, and phase 1, step 4.
- (2) `budgetMs`, `passed` and `cellBrightness` changed in `src/records` show in `settings.show` and, after `npm run backbone`, in `docs/reference/settings.md`.
- (3) Findings 9 and 12.
- The guards: a Workbench value taken off its row fails `table.test.ts`; a stray part let through fails `typedefinition.test.ts`; a tag that lists words fails `backbone.test.ts`; a list or a comparison of the first view's choices fails `tables.test.ts`. The rest: finding 10.

### Step 2e, the guards that read less than their lines

- Each fails alone on the scratch copy: the four shapes of (1) and a second text `is not a known`; `case 'overwrite':` in the page script; a tag's explanation naming two of its words.

### Step 2e, what a line tells

- (1) `hints` asks for `Chekbox`, `Buton`, `Chekboxes`, `Txt`, `Radoi`, `Drop Down`, for a place, a loop and a condition, and offers the line; two slips in one line are both named and the fix mends the first. `Red Button` gets none. Over the 737 step lines of the demo it says nothing. The Workbench shows it on the block. What it misses: finding 5.
- (2) `clik the "Submit" Button` in a demo test: `records open` ends its steps with `FAIL clik the "Submit" Button (0ms): PbError: cannot read …: "clik" is not a known word`.
- (3) `livesession.e2e.ts` 1 passes; its lines through `npx playblocks step` act and refuse the same way. What the reply leaves out: finding 7.
- (4) `audit the page` is refused; `upgrade.check` in a new project names no change.
- (5) `selection.e2e.ts` 2 pass.
