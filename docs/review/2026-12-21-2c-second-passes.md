# Step 2c: the second passes of phases 4a to 4d, 5a to 5c and 6b, frame reads, timeline step 1 and step 1c

Chat `pass-2c-1221`, 2026-12-21. This chat built none of what it checks. It proves the removals the lines under "Second pass" in `docs/open-items.md` list, by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `f264fac`, on Linux with the installed Chrome (Chrome for Testing 158), Node 22.23, two cores. Step 2a's reworded comments and messages (`88c1198`) landed meanwhile and are not in it. The 49 e2e files the lines name ran each alone, on the built package. Each put-back was made in a scratch copy, built where the test needs it, run, and taken out again. Sessions and tests on pages of this chat's own ran in a scratch project made as `freshProject` makes one, and the demo's tests in a copy of `examples/consumer`. Nothing ran on Windows: the desktop halves ran against a recorded window (`RecordedUiaBackend`), or not at all where the line says so below.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| The run timeline, step 1 | Clean |
| Frame reads, a still page's read kept | Clean |
| Phase 6b, step 4, a page's finding from the frame | Not clean: a link or a label beside one that wraps is called covered (finding 1); a click on a big page costs six times what it did (finding 4) |
| Phase 6b, step 4, a page's checks read the frame | Clean |
| Phase 6b, step 4, the table's two rules agree on a page | Not clean: a box the page ticks partly by script reads as unchecked (finding 5) |
| Phase 6b, step 5, a bare reference's need | Clean |
| Phase 6b, step 4, the checks and the outcome verbs as doers | Not clean: a value check ends in an internal error on a live session (finding 3); `options are "Red" and "Blue"` never holds (finding 6); a list of words still routes a desktop app's phrases (finding 8) |
| Phase 6b, step 3, one loop for both adapters | Not clean: `try` in front of a one-phrase line stops on a live session (finding 3) |
| Phase 6b, step 2, the families moved | Not clean: `set` and `select` on a native dropdown, `go back` and a reference on a live session (finding 3); the same list of words (finding 8) |
| Phase 6b, step 1, the surface and the gestures | Not clean: `act select` ends in an internal error on a native dropdown (finding 3) |
| Step 1c, plain runs `onFailure` | Clean |
| Step 1c, the failure recording | Clean as written; the screen is sometimes lost when the page is opened right after the block asks for it (finding 9) |
| Step 1c, the light bell | Clean |
| Phase 4c, the level | Clean |
| Phase 4d, canvas text | Clean; a click with a key held loses the key on canvas text (finding 11) |
| Phase 4b, the change feed | Not clean: a secret's letters stay in the log as it is typed (finding 2); `src/watch/feed.e2e.ts` fails as listed under "Bugs"; `src/steps/bigpage.e2e.ts` fails (finding 4) |
| Phase 5c, the markup at the attempt's end | Clean; the memory is somewhat over the line's number |
| Phase 5c, desktop refs and pointers | Not clean: the refs hold, and the guard the line names passes without them (finding 7) |
| Phase 5c, a ref holds in its document | Clean |
| Phase 5c, frames as changes and refs from the live element | Clean |
| Phase 5b, one "same element" and one "how alike" | Clean |
| Phase 5a, one stored tree | Clean |
| Phase 4a, the one pixel source | Clean |

Of the 49 e2e files, 45 pass, one is skipped off Windows (`appdialog.e2e.ts`), and three fail: `src/watch/feed.e2e.ts` and `src/steps/wordsfirst.e2e.ts` for the causes already under "Bugs" (step 2e's), and `src/steps/bigpage.e2e.ts` (finding 4), which is not listed.


## Findings, most important first

### 1. A link or a label beside one that wraps onto a second line is "covered", and cannot be clicked

In a paragraph 260 pixels wide, `Read the <a>terms</a>, the <a>privacy notice and the cookie policy</a> first.`, where the second link runs over two lines:

- `click the "terms" Link` waits its whole time and fails: `Link "terms". The composite: n4 (link "terms") is covered by n14 (a "privacy notice and the cookie policy")`. `ensure the "terms" Link is visible` fails too. The page's own `elementFromPoint` at the link's middle gives the link.
- The same with two checkboxes in labels, the second label wrapping: the first box can be neither clicked, checked nor seen. `snap` writes `~dismiss n149` beside it, so an agent is told to dismiss a label.

The cause: the hit test over the outside capture (`topAt` in `src/driver-browser/domsnap.ts`) takes an inline element's one box, which for an element on two lines is the rectangle around both whole lines, and so holds everything between them. The reply also gives the boxes of each line's text (`textBoxes`).

At `5e20f97` the same test clicks the box and finds it visible; at `44efe49` (a page finds in the frame) it fails. None of the 49 files shows it. Wrapped links in running text are on most real pages, so this comes first.

### 2. A secret that the page shows as it is typed stays in the run's log, all but its last letter

A page that repeats a plain field's text (`typed ` and the value, set at each `input` event), and one step, `enter "{{secret:CARD}}" into the "Card secret" Textbox`, in a passing test with no setting. The value has eleven characters. The run keeps a text change for each letter:

`typed Z`, `typed ZQ`, … up to the first ten of the eleven characters.

They are in `log.jsonl`, `record.json`, `watch.ndjson` and its attachment. The full value is masked, since masking looks for the whole value; its beginnings are not it. The stored pages, the step pictures and the demo's S57 (which reads fields, not text that repeats one) are clean. The principle: a masked value stays masked everywhere, and secrets are never stored in clear text.

### 3. A live session does less than a test, and says so badly

Each run with `npx playblocks step '…'` or `act` on a browser session; each works in a test.

- **A native dropdown cannot be chosen.** `act select <ref> --values Blue`, `set the "Color" Dropdown to "Blue"` and `select "Red" from the "Color" Dropdown` fail with `E_INTERNAL: at.locator is not a function`. `giveGesture` (`src/driver-browser/gesture.ts`) asks `at.locator('xpath=self::select')`, and the browser driver gives it an element handle, which has no `locator`; the comment above says a handle and a locator take the same calls. Since `44efe49`. None of the 49 files shows it.
- **A check of a value fails.** `ensure the "Email" Textbox value is "a@b.c"` and `ensure the "Color" Dropdown options are "Red" and "Blue"` fail with `E_INTERNAL: Cannot use 'in' operator to search for 'it' in undefined`. The driver runner (`lexCount` in `src/steps/ondriver.ts`) does the one evaluator check it knows, a count, and hands any other to the check's doer, which has no target to look at. The recorded desktop window fails the same way. The build at `5e20f97` does too.
- **A failure mode in front of a one-phrase line is dropped.** `try click the "Missing" Button` and `verify click the "Missing" Button` stop with `E_NOT_FOUND`. `runOnDriver` runs `parseSentence(line).actions` and leaves the plan's `ifItFails`, where the binder puts the mode of a line of one phrase; with a second phrase the mode sits on the action and holds.
- **A reference is typed as it is written.** `save the "Orders" Heading as "h", then enter "{{h}}" into the "Name" Textbox` answers `ok` and types `{{h}}`. In a test the reference is filled, and one that cannot be is flagged on the step; here nothing says so.
- **`go back` and `go forward` go, and then fail.** On a page Chrome keeps in its back-forward cache, the page changes at once and the step fails 30 seconds later with `page.goBack: Timeout 30000ms exceeded`, though a step's time on a session is 5 seconds. A session runs with that cache on (`src/agent/sessions.ts`), and a page taken from it sends no `load` event, which Playwright waits for by default; plain Playwright with the same one flag does the same, and `waitUntil: 'commit'` returns at once.

### 4. A click on a page of 3,000 rows takes about 6 seconds, and `bigpage.e2e.ts` fails

`src/steps/bigpage.e2e.ts` allows its ten clicks 60 seconds; alone on this machine they take 78 (87 beside other work). The same ten clicks, the test's own page, at earlier commits on the same machine:

| Commit | A click, on average |
| --- | --- |
| `5e20f97` (phase 6c, step 1) | 0.9 s |
| `44efe49` (a page finds in the frame) | 3.9 s |
| `16bcb7f` (a still page's read kept) | 4.0 s |
| `57cc1a8` (the run timeline) | 4.7 s |
| `34e864e` (the light bell) | 6.7 s |
| `f264fac` | 5.9 to 6.6 s |

`light` and `onFailure` cost the same. A profile of the worker, for each click: 1.7 s building the `Snapshot` (it is built five times a click), 1.3 s in the step's `pageFrame`, 0.9 s in the light bell's read of what appeared (`captureAppeared`), 1.2 s collecting garbage. The test is worth its 60 seconds: on a page of 5,000 elements a step takes 1.3 s.

### 5. A box the page ticks partly by script reads as unchecked

`document.querySelector('input').indeterminate = true` is how a page draws the dash in a native checkbox. `ensure the "Native" Checkbox is unchecked` holds, in a test and on a session, and `snap` writes `[unchecked]`; the line says it fails. With `aria-checked="mixed"`, on a native box or a `role`, both `checked` and `unchecked` fail, as they should, and `stateparity.e2e.ts` has only that one. The property is no attribute, so the outside capture (`DOMSnapshot`) does not hold it; Chrome's accessibility tree says `mixed`.

### 6. `options are "Red" and "Blue"` reads, and never holds

`ensure the "Color" Dropdown options are "Red" and "Blue"`, the sentence phase 6b's line names, fails in a test on a dropdown with exactly those two (`it holds for 0 of 1`). `options equal "Red" and "Blue"` holds, and `options are "Red"` is read as `equal`, with its clear message. With two values and `are`, the line goes to the evaluator as `same` as a list instead of to the options check. One word, two readings, and the one with two values says no whatever the page holds.

### 7. The guard of the desktop refs passes without what it guards

The line says `node --test src/driver-windows/refs.test.ts` fails when `uiaToMarkup(tree, this.#ids)` in `src/driver-windows/driver.ts` becomes `uiaToMarkup(tree)`. It passes. Its third test gives the recorded window two states and takes two snapshots; `RecordedUiaBackend` moves to the next state only after an input (`advanceOnInput`), so both snapshots are of the first state and the added row is never there. With an input between them the driver is right (`Row 3` keeps `n5`, the new row is `n6`) and the put-back is caught (`n5` becomes `n6`). The option's explanation says that switched off it moves on at each `tree()`; nothing does that.

### 8. The runner still lists the words a desktop app can do

`actsInApp` in `src/steps/run.ts` is a `switch` of 33 words that decides whether a phrase goes to the app in focus. It is the kind of `case` the lines of steps 2 and 4 say is nowhere in that file, and it has drifted from the doers: `expand`, `collapse`, `minimize`, `maximize`, `dismiss`, `attach` and the mouse words are not in it, and `close` only for a tab. By the code, `expand the "Files" Tree Item` after `open the "…" App`, with no `in the "…" App`, goes on to the browser. Read, not run: it needs a desktop.

### 9. The full-size screen is sometimes missing from a failure

With `profile({ timeline: 'dense' })` in the test's body and `page.goto` right after it, 3 of 8 failing tests kept no `screen.html`; with the page opened first, or `dense` from the launch, all kept it. The pictures seem to start on the blank page and to be lost when it is left. The small pictures and the trace are kept each time, and `diagnosis.md` says nothing of the missing screen.

### 10. The refs left on the window are not the only thing a click leaves in the page

"Bugs" has the cause of `Symbol(playblocks.refs)`: the element's handle is made in the page's own world. The same handle makes Playwright add 13 event listeners there at the first click (`mousemove`, `pointerdown`, `mousedown`, `click` and the rest), which a page that wraps `addEventListener` sees; Playwright adds none for a locator. The first test of `feed.e2e.ts` prints them and does not assert them. The fix of step 2e is proved when both are gone. With that one assertion set aside, the rest of that test passes.

### 11. A click with a key held loses the key on canvas text

`shift-click the "Q3" Text` on a chart, with `canvasText` on, clicks without Shift: the stand-in's `click` in `src/steps/closedfind.ts` takes the button and drops the modifiers. It passes, silently.

### 12. Small points

- A live session's receipt says `changed=false` after `navigate to`, `go back` and `reload the page`: the outline is compared only when an element was acted on (`src/agent/drivestep.ts`), and `--diff` then says `no element was acted on`.
- `verify the "Missing" Text is visible` on a live session answers `ok` with nothing about the soft failure.
- `src/agent/state.ts` opens a DevTools session on the live page and closes it. The guard of phase 5c reads the library's modules only, and an agent session has the same page.
- After `scroll left` on a page already at its left edge, the next turn of the wheel takes the page back in its history. Chrome does it under plain Playwright too. On a live session, whose back-forward cache is on, the wheel's call then hung for over a minute in plain Playwright with the same flag.
- A saved secret or a password typed as a literal stays in the step's own sentence, as in the script. Nothing else of it is kept.

### 13. Steps of the passes that later builds overtook, or that were never so

- Phase 4d, step 2: `profile({ canvasText: true })` alone is refused now, since steps work at `isolated`; it needs `intrusiveness: { steps: 'page' }` beside it. The message says so.
- Phase 4b, step 3: the feed's world holds two `MutationObserver`s, not one: the document's, and one for open shadow roots, both in `src/watch/observer.ts`. No other world of the tab holds any.
- Phase 6b, step 4: `ensure the "Email" Textbox has value "a@b.c"` is no sentence of the grammar; the refusal offers `value has`. `ensure the "Save" Button is editable` is refused as it is read (`settable`), not failed.
- Phase 6b, step 3: `repeat 2 times: …` and `repeat until …: …` are no sentences either (`"repeat" is not a known word`); `click the "Add" Button 2 times` is.
- `in every Row, click the Checkbox` stops at a table's header row, which is a Row with no Checkbox.


## Each line, as run

### The run timeline, step 1

- `diagnosis`, `logDepth`, `keepDeep`, `viewer`, `pictureReach`, `failureDiagnosis`, `completeCopy` and `visual.keepPictures` in `profile(…)` are each refused as unknown. `PLAYBLOCKS_DIAGNOSIS=full` is named as no setting. `session.start --dense` is an unknown parameter; `--profile '{"timeline":"dense"}'` starts a dense session.
- (1) `settings.test.ts` passes; `asMap` returning the word as it is fails its timeline and pin tests, and `joinSettings` ignoring `pin` fails the pin test. (2) `links.e2e.ts` passes, and fails with `requestLinker` giving nothing and with the watch's `keep` doing nothing. (3) `livepage.e2e.ts` 5 of 5. (4) `settingspanel.e2e.ts` 3 of 3.

### Frame reads, a still page's read kept

- (1) `capture.e2e.ts` 2 of 2; its second test fails with `countChanges` doing nothing and with the cap at 750 ms. (2) `feed.e2e.ts`, its second test, passes. (3) `ensure the "Never" Text is visible` for 3 seconds on a still page of 6,000 rows reads the page once (`DOMSnapshot.captureSnapshot` counted in Playwright's protocol log); with a text changing five times a second, 7 times.

### Phase 6b, step 4, a page's finding from the frame

- (1) None of the line's names. `isolated` is the default in `src/settings/table.ts` alone. The word `evaluate` in `src/steps/run.ts` is the isolated world's, or a test that the page has one. `aboutPresence` (`src/steps/checks.ts`) asks for the tag `presence` and names no word.
- (2) `enter "x" into the "Name" Textbox, then click the "Go" Button` drops the focus (the field's `blur` fires) and runs. `set the Clock to "2026-01-01"` is refused naming the level `page`. A page that wraps nine calls of its elements, eight of its document, `getComputedStyle` and others sees none of them from steps that find, click, type and check, and its own observer sees no change; only the refs' symbol (finding 10).
- (3) Two custom elements with the same ids inside: each field is found by its own label. (4) All 16 files but `wordsfirst.e2e.ts` (known) pass.

### Phase 6b, step 4, a page's checks read the frame

- (1) The page adapter's one `evaluate` is a dialog's own `show` or `close`; both adapters and the evaluator read `src/steps/seen.ts`. (2) The six files pass. (3) `ensure the "Password" Textbox is "secret"` holds; the kept page has `******`.

### Phase 6b, step 4, the table's two rules agree on a page

- (1) `stateparity.e2e.ts` passes. (2) `editable`, `unchecked`, the field whose label draws `*` (required, not optional) and the email field typed wrong and left (invalid on the page, marked so in the kept page) are as the line says, but the partly ticked box (finding 5). (3) The seven files pass.

### Phase 6b, step 5, a bare reference's need

- (1) `click the "Name" Textbox, then dismiss it` is refused before it acts on the dismissal, naming `dismissible`, in a test, on a session and on the recorded window. `wait for the Toast, then dismiss it` takes the toast away, and the same with a Dialog. (2) `bareNeed` in `src/steps/doers.ts` is the one place a word's need is asked as a phrase runs. (3) Both files pass. Windows was not run.

### Phase 6b, step 4, the checks and the outcome verbs as doers

- (1) In a test and on a session: `is visible`, `verify … is visible` (a `soft-failure` event in the test's record, and the test goes on), `every Checkbox is checked` (says for how many it holds), `no Dialog is visible`, `the Rows count is 3`, `the title is "Shop"`, `expand` and `collapse the "More" Group`. The value and the options: findings 3 and 6. Windows was not run. (2) None of the names; the `case` words are finding 8. (3) All pass.

### Phase 6b, step 3, one loop for both adapters

- (1) On a session: `click the "Missing" Button or click the "Save" Button`, `if able to click the "Missing" Button then log "yes", else log "no"`, `click the "Add" Button 2 times` and `in every Row, click the Checkbox` (with and without the colon) run; `try` does not (finding 3). In a test all run. (2) One loop, `src/steps/loop.ts`; none of the names. (3) All pass; `appdialog.e2e.ts` is skipped off Windows.

### Phase 6b, step 2, the families moved

- (1) On a session: `enter` twice appends, `press "Control[A B]"`, the clicks, `hover over`, `paste`, `clear`, `set` on a text field and on a checkbox (the second time presses nothing), `scroll`, `save`, `log`, `return`, `call "getPrice"` and `forget` run; `run "Checkout"` and `pass the test` are refused naming a test. On the recorded window `press "Control[A B]"` is refused naming the hold, `press the mouse on` naming the held button, `navigate to` naming a browser page. A type whose way to `click` is `run "Open the thing"` runs that flow and does not click. A way that is a named step's key was not tried. (2) None of the names outside the doers, but finding 8. (3) `doers.test.ts` passes, and fails with a doer for `dblclick`. (4) All pass.

### Phase 6b, step 1, the surface and the gestures

- (1) On a session `dblclick`, `rightclick`, `hover`, `type`, `clear`, `press`, `check` twice, `uncheck`, `scroll` and `click page --x 20 --y 20` run; `fill` is refused in human mode and runs with `--mode full`; `select` fails (finding 3). In a test `navigate to`, `go back`, `go forward` and `reload the page` run. (2) None of the names. Input given outside `giveGesture` is a drag, the driver's `reveal`, the turn of the wheel that brings a thing into view, and the stand-ins for canvas text and closed roots, which `giveGesture` calls. (3) All pass. Windows was not run.

### Step 1c, plain runs `onFailure`

- (1) and (2) pass. (3) A failing test with no setting keeps the small pictures, the trace and the accessibility view, and its record says `onFailure`; one with `profile({ timeline: 'light' })` keeps none of the three. `recording.e2e.ts` and `explain.e2e.ts` pass. (4) Ten passing tests, one worker, three rounds: 32.3 to 32.8 s at `light`, 33.0 to 33.6 s at `onFailure` (2 to 3% more), and as much written.

### Step 1c, the failure recording

- (1) `recording.e2e.ts` 2 of 2. (2) A test that fails after 10 s on a spinner page with the screen asked for keeps 54 to 57 pictures, over about 11 seconds: five a second.

### Step 1c, the light bell

- (1) `toasts.e2e.ts` 2 of 2; both tests fail with `bellListens` doing nothing and with the check of what was shown before taken out. (2) and (3) pass. (4) Four workers, each a test waiting on a spinner page, against the same build with the bell taken out: 71 to 83% of a core against 47 to 50%, 6 to 8% for each page.

### Phase 4c, the level

- (1) The registry's refusal taken out fails `registry.test.ts`; the sources' fails `evidence.test.ts`; a source and a hook item without a level each fail `npx tsc --noEmit -p .`. (2) At `outside`, `click the "Go" Button` is refused with the line's message and `log "x"` passes; `intrusiveness.e2e.ts` 3 of 3. With `PLAYBLOCKS_INTRUSIVENESS_AGENTS=page`, `eval '1'` is refused `E_LEVEL` and `snap` and `act` answer. (3) `level.e2e.ts` 2 of 2. (4) None of the names; each of the 384 operations of `ops` shows a level.

### Phase 4d, canvas text

- (1) `canvastext.e2e.ts` passes; the page's drawing calls are the browser's own and the window holds no symbol for it. A page that wraps its canvas calls sees none from a step's capture. `click the "Q3" Text` fails and names canvas text as a possible cause. (2) With the level `page` beside it, the Text is found and clicked where it is drawn; at `isolated` it is refused and the page holds nothing. (3) The symbol is read in the files the line names, and in no other.

### Phase 4b, the change feed

- (1) A `MutationObserver`, the same under another name, a `PerformanceObserver` and a listener for `input`, put in `src/steps`, `src/snapshot` and `src/driver-browser`, each fail `feed.test.ts`; `Page.createIsolatedWorld` and `Runtime.addBinding` fail `npm run check:boundaries`. (2) The first test of `feed.e2e.ts` fails on the refs' symbol alone (finding 10); the other three pass. A page script's own observer put in by a step was not tried. (3) Counted with DevTools in each world of the tab (finding 13). (4) `feed.e2e.ts`. (5) S52, S57, `itidentity.e2e.ts`, `iframe.e2e.ts`, `recording.e2e.ts` and `frameworld.e2e.ts` pass; `bigpage.e2e.ts` does not (finding 4). (6) No name of the feed on the page.

### Phase 5c, the markup at the attempt's end

- (1) `keptframes.e2e.ts` passes, and fails with `writeHeldFrames` out of the fixture. (2) and (3) pass. (4) Thirty clicks on a page of 5,000 elements that changes at each: 270 MB held after a collection against 135 MB with `keep page` off, level from the sixth click on. That is 135 MB more, where the line says about 100.

### Phase 5c, desktop refs and pointers

- (1) `refs.test.ts` passes, with the put-back too (finding 7). (2) `adapters.test.ts` passes. (3) None of the names; the one `n${n++}` left is the reader in the page.

### Phase 5c, a ref holds in its document

- `refs.e2e.ts` 3 of 3; the third fails with `#liveRefs` giving the refs whatever the document.

### Phase 5c, frames as changes and refs from the live element

- (1) `.detach(` in `src/steps` and in `src/watch`, and `newCDPSession(` in the driver, each fail `session.test.ts`. A stored change made to hold a script or a shadow root is refused by `storeFrame` (tried by hand; no test has it), and one whose base the store lacks (`frames.test.ts`). (2) The demo's S32 and `copy.e2e.ts` pass. (3) Both files pass. (4) `snap`, `act click`, `snap.diff --since` lists the text the click added; after a scroll of 200 pixels on 300 rows, the 11 lines that came into the window or left it. The session's folder holds whole frames and changes, and goes with the session. (5) None of the names.

### Phase 5b, one "same element" and one "how alike"

- (1) `ssim(` in `screen.ts`, `1 - hamming(…) / 64` in `clips.ts` and `was.tag === now.tag` in two modules each fail `alike.test.ts`. The dashboard's likeness of step pictures (`src/dashboard/similar.ts`) compares hashes of its own; the guard reads the library only. (2) `screen.e2e.ts`, `clips.e2e.ts`, S23 and S39 pass; `screens/Open-account/` holds `frames/`, `screen.png` and `elements.json`. A clip on a changed page fails `the page is 70% alike to the clip "Checkout" (structure 75%, picture 57%) …; new: button "Cancel", button "Help"`, a Frozen Page check the same way with what is missing. (3) None of the names.

### Phase 5a, one stored tree

- (1) `items` and `copy` let into a frame, and markup without refs let in, each fail `frames.test.ts`. (2) With `keep page` on and off the page's counts of its own calls are the same (none), and the server is asked the same: each picture once, the style sheet twice (the second is DevTools' style agent, as the judgment call says). The launch folder holds `frames/` and `assets/`; the project gets `frozen/` only from a Frozen Page check. (3) `frames.page` draws a kept page and asks the server for nothing; `frozen.accept` takes the page a failed check saw. `src/workbench/picture.e2e.ts` passes; the Run view was not opened. (4) `diagnosis.md` names its frame and how to draw it; there is no `copy.html`. (5) Nothing.

### Phase 4a, the one pixel source

- (1) `.screenshot(`, `'Page.captureScreenshot'` and `'Page.startScreencast'` put in `src/steps` and in the driver's other files each fail `shot.test.ts`, and in another module `npm run check:boundaries`. (2) A test that types a secret the page shows in a field, a text, an open shadow root and a frame, at a pixel ratio of 1, of 2 and on a screen scaled to 150%, with step pictures, a whole and a part picture: every place is a dark box in the pictures looked at, the page's text is unchanged, and the page notices nothing but the refs' symbol. `shot.e2e.ts` 6 of 6, the live picture on a still page included. (3) One PNG reader, in `src/select`; nothing blanks a page or polls for a picture.


## Calls this chat made

- A line is "not clean" when something it says to prove by running did not hold, even where the build at `5e20f97` had the same gap (the value checks and references on a session).
- A line whose wording a later build overtook, with the behaviour right, is clean, and listed in finding 13.
- The memory line is called clean at 135 MB against "about 100 MB": what is held is bounded and does not grow with the test.
