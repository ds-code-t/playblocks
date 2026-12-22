# The judgment calls on capture, checked on main

Chat `research-calls-capture-1221`, 2026-12-21. The calls listed in `docs/open-items.md` for phases 4a (the one pixel source), 4b (the change feed), 4c (the level), 4d (canvas text), 5a (one stored tree), 5b (one "same element"), 5c (frames as changes) and for the identity build, checked by running main (`d34fa5b`, whose newest code is `2e5b67e`) on Linux with the installed Chrome. Items 1, 2 and 4 were run again on `10b18c4`, with step 3h in: they stand. Nothing ran on Windows or a scaled screen.

Each call gets one line: **questionable**, with the change to make; **overtaken**, with what by, so the lead can delete it; or **holds**. A call with several parts is split where the parts differ. "Ran" means a small project or live session of this chat's own; a test named is one that passed here, unless said otherwise.

## The answer in short

- **One is urgent (1):** a masked value stands in clear in the picture every failed test keeps, at the default settings, and in four more kinds of picture. `build-3o-1221` has it on the board.
- **Three are bugs behind a call (2, 4 and 8):** a shipped whenever row that can never run; a page told as a change of the page before it; canvas text an agent sees and cannot click.
- **Two go against a lock or a held call (3 and 6), one against principle 19 (5).**
- **Most of what is overtaken** was overtaken by phase 6b, step 4 (a page is found in its frame, at the level `isolated`) and by the run timeline. Fourteen passages can be deleted now, two more with steps 3b and 4a.

## Questionable, most doubtful first

1. **4a "Masking" and 5a "Masking": a masked value shows in clear in pictures a run keeps. Urgent.** Contradicts `AGENTS.md` ("secrets are never stored in clear text"), and the setting `maskScreenshots` ("on every stored picture", on by default). Ran: `save "SECRET-hunter2-zz" mask as "pw"`, then a failing check on a page that shows it. The step's own picture is painted over. These are not:
   - `diagnosis/viewer.html`, and the picture inside `diagnosis/snapshot.json`: every failed test, default settings; both are attached, and publishing copies a run's folder whole;
   - a kept page's pictures of its frames and canvases (`assets/<name>.png`), of passing tests too;
   - `diagnosis/screen/*.jpg` at the density `dense`; the bell's pictures of 160 by 90 pixels are too small to read normal text, but hint at large text;
   - a screen block's `screens/<name>/screen.png`, which goes into Git.

   Cause: `shot` is called with no `cover` (`src/driver-browser/driver.ts`, `src/driver-browser/frame.ts`, `src/steps/screen.ts`; an agent's `screenshot` too, by reading), and the live picture is never painted. **Change:** the cover belongs to storing a picture, so make it a part of `shot` that a caller must fill or refuse with a reason, with a test that plants a value and looks at each kind of stored picture. A canvas cannot be read, so while a masked value is known leave a canvas's own picture out of the kept page.
2. **4c "Hook items", "wait for loading `page`": the shipped row can never run.** Ran: switched on at the default level, each phrase fails with `the hook item "wait for loading" needs the level page`; at `page` it fails with `cannot read "wait for loading to finish"`, since the grammar has no such line (`src/steps/hooks.ts`). **Change:** write its sentence in the grammar's words, let the row take that sentence's own level as any row that runs a sentence does, and test each shipped row switched on at the default level.
3. **5a "Every element step keeps its page", the part on the budget: a time limit decides what a run keeps.** Contradicts the timeline lock (nothing sets the density by itself: "not the machine … not a budget"). Ran: one page of 900 rows, four clicks: 4 pages kept; the same test with the processor slowed 20 times: 1 page kept, and none for the rest of the test after one slow read (`keepStepFrame`, 800 ms). A slow or remote machine so loses the pages an agent reads a failure from. Held call 72, locked as built, says the opposite, so the two locks conflict. **Change:** limit by the page's size (its elements), the same on every machine, and say it in the record; keep the time only as a measured number.
4. **5c "A ref holds in its document", its last sentence: across a navigation, `snap.diff` compares by ref.** Contradicts "Never guess" and the same call's own rule. Ran: from a page on `127.0.0.1` to one on `localhost`: `~ n10 button "Print" (was: n10 button "Pay")`, 0 added, 0 removed. The call says so itself, but it is a wrong answer, and the glance (step 3b) is to be built on it. **Change:** a session's index keeps each snapshot's document; between two documents everything is new or gone.
5. **4c "Operations", "any other one there is `page`": the default is a level too high.** Contradicts principle 19 (each tool tagged with the level it needs). `levelOf` (`src/registry/registry.ts`) gives `page` because that is "the way steps do", and steps need `isolated` since phase 6b, step 4. Ran with `intrusiveness.agents` at `isolated`: `session start`, `open`, `step`, `act`, `find` and `screenshot` are all refused, so an agent cannot do what any test does by default; `snap` is allowed, in a session nobody may start. **Change:** `isolated` as the default for an operation with human input; `outside` for `session start`, `open` and a picture of the window; `page` only for `screenshot --full`, checked by the picture's own source.
6. **4c "The words", `E_TIER` left "for Dan": goes against held call 82, locked as built.** The two meanings of "tier" are level and input. `E_TIER` stands in nine source files, and "human tier" or "control tier" in the summary of `act`, in the agent and Windows module pages and in comments; `docs/principles.md` says a source declares "its tier". **Change:** name the code for what it says (`E_SURFACE`: not allowed on this surface), write "input" or "level" for the rest. The search's tiers 1 to 3 mean something else and could be called steps.
7. **4d "One row", when it starts: a test that switches canvas text on and then opens its page finds nothing.** Ran: `profile({ canvasText: true, … })`, `page.goto(…)`, `click the "Q3" Text`: `no Text is called "Q3"`, with no word on why; after `page.reload()` it works. The call says text drawn before is not known, but this is the ordinary way to write a test, and `src/steps/canvastext.e2e.ts` works around it with a `log` line. **Change:** put the notes in when `profile()` is called with a page open, or at least say in the failure that text drawn before canvas text was on is not known.
8. **4d "A test's extra browsers and agents' sessions": an agent finds canvas text and cannot click it.** Ran with `PLAYBLOCKS_CANVAS_TEXT=true`: `snap` and `find` list `n4c0 text "Q3 sales"`, `ensure the "Q3 sales" Text is visible` passes, and `step 'click the "Q3 sales" Text'` fails with `unknown ref "n4c0"`. The same line in a test clicks it. A live session is to answer as a test does (step 2e's call). **Change:** the session's click uses the stand-in a test uses (`standInFor`, `src/steps/canvasfind.ts`).
9. **4c "Diagnosis", `hideSecrets` needs `page`: read the fields from the frame instead.** Ran: a password in an open shadow root stays in clear in `error-context.md` with `hideSecrets: true`, since `maskFieldSecrets` (`src/steps/failurecopy.ts`) asks `document.querySelectorAll` in the page's own world. The failure recording already reads secret fields from outside (`secretValues`, `src/steps/recording.ts`). **Change:** one reader, from the frame, with the profile's `secretFields`; it needs `outside` and sees shadow roots. The refusal message goes.
10. **5a "Every element step keeps its page", its test: `src/steps/keptframes.e2e.ts` fails on main six times in nine.** The page kept when something appears (`when generic "Saved abc" appeared`) comes in as a fourth frame when the bell catches it. It began with `664111a3`, when the bell began to hear a line beside what a step used: before it, none of eight runs fails. The behaviour is right. **Change:** the test counts only frames that name a sentence. Step 3h lists the failure in `docs/open-items.md`; this is its cause.
11. **5b "How alike", the weights: seven tenths meaning, three tenths picture, fixed in code** (`MEANING_WEIGHT`, `src/snapshot/alike.ts`). Against principle 22 (a default can always be overridden). The rest of the call holds. **Change:** a part of the setting `visual`, 0.7 by default. Small.

## Overtaken

| Call | What | By |
| --- | --- | --- |
| Identity | "named and found alone, its query runs alongside the held element, and the two finding different elements is refused as several" | Phase 6b, step 4: the pin decides, and the query runs only when nothing else finds it. Ran: a Save renamed Saved with a new Save beside it: `it` is the first, nothing is refused |
| Identity | "put as it is into the page for … a slow find …, each item of a web loop" | Phase 6b, step 4: into Playwright's isolated world, as pins (`src/steps/pagequery.ts`). What a member is, and the key book's keeping, hold |
| 4a "The whole page" | Its users: screen blocks, picture queries, part pictures; "whether a picture query should look at the window only is Dan's call" | Phase 5b (a screen block takes the window) and phase 6b, step 4 ("a picture query scores the window's picture"). Only `screenshot --full` takes it. The refusal inside `shot` (its option `reach` with `fullPage`) is reached by no caller: delete it, or use it for item 5 |
| 4a "A part picture" | "one that reaches beyond the window is cut from the whole page's" | Phase 6b, step 4: the wheel brings it into the window. Ran: the page sees no resize |
| 4a "The live picture" | The failure recording at `diagnosis: 'full'` reads it | The lead's call on `onFailure` (step 1c): full size only at `dense` or `screen: true`; else the bell's small pictures. The rest holds (`mirror.e2e.ts`) |
| 4c "The words" | The setting `diagnosis` with its `level` | The run timeline: a part of `timeline` |
| 4c "What the steps' level switches" | Dropping focus needs `page`; below `page` each browser phrase fails | Phase 6b, step 4: `isolated` in both. That the change log and the slow frames need `isolated` holds |
| 4c "The ways of doing a verb" | "the frozen page `page`" | Phase 5a: a Frozen Page check needs `outside` (`browserNeeds`). The rest holds |
| 4c "The capture's parts" | "a step's own reads `page`" | Phase 6b, step 4: there is no such source; a step reads the frame |
| 4d "The tentative cause" | "canvases are counted through Playwright's locator" | Phase 6b, step 4: read from the frame. The cause itself holds |
| 4b "The selector engine and its key book" | "an observer on a document does not see into one" | The calls on a still page's read: the observer counts every open shadow root. The code still reads a shadow root again in each task (`pagequery.ts`), a cost with no reason left; 3e may drop it |
| 4b "Three facts" | Three | A still page's read: four, with `counted` |
| 5a "A failure", the settings | "`failureDiagnosis` is `on` or `off`" as a setting | The run timeline: a part of `timeline`. The rest holds |
| 5a "Names" | `frames.steps`, the Run view's pair of pages | Phase 7's design; delete with step 4a. `frames.page`, `frozen.accept`, and a clip's page hold |
| 5c "What changed is the frames' changes" | "a step's `--diff`" | Phase 7's design; goes with step 3b. `snap.diff` and `snap --since` hold, but for item 4 |
| 5a, 5c, 4a "Housekeeping" | What was deleted, moved or renamed while building | Nothing to decide: the code says it |

## Holds as written

"Ran": this chat's own probe. A file name: that test passed here. "By reading": the code says it, and it was not run.

| Call | Holds | Checked by |
| --- | --- | --- |
| 4a, what a picture of the window is | Yes | `shot.e2e.ts` (the page notices nothing, at a ratio of 1 and 2) |
| 4a, a page given a pixel ratio | Yes | `shot.e2e.ts` |
| 4a, masking on a step's picture and a part's | Yes, there only (item 1) | `maskshot.e2e.ts`; ran |
| 4a, the live picture, but for the recording | Yes | `mirror.e2e.ts`, `shot.e2e.ts`; the stop after 5 seconds by reading |
| 4a, the outside reader on a scaled screen | Yes, at 150% set in Chrome; a real Windows screen is still to run | `shot.e2e.ts` |
| 4a, a frame's border | Yes | `outside.e2e.ts` |
| 4b, DOM events not subscribed | Yes. Its question to Dan: no, a test's page has the observer, and a run from outside alone is bounded by 750 ms | `feed.e2e.ts`; the costs not measured again |
| 4b, Chrome's node counter | Yes | By reading |
| 4b, what the stamp sees | Yes | `feed.e2e.ts`, `capture.e2e.ts` |
| 4b, the engine and its key book ask the feed | Yes, but for its last sentence (above) | `feed.e2e.ts` |
| 4b, a browser without DevTools | Yes | `feed.test.ts`, against a stand-in page; no Firefox run |
| 4b, a field that held a known secret | Yes | `feed.e2e.ts` for a secret field; the marking of any other field by reading |
| 4b, the slow frames come from the observer | Yes | `recording.e2e.ts` |
| 4b, a second DevTools session | Yes | By reading; the cost not measured again |
| 4b, a document that loads | Yes | `feed.e2e.ts` |
| 4b, `watch` as the shared module, and the guard | Yes | `feed.test.ts` |
| 4c, the axes stated once | Yes, but for the names (item 6) | `registry.test.ts` |
| 4c, the size limit of a group of `ops` | Yes: the data group is 7,185 bytes of 7,500 | Ran |
| 4c, the ways of doing a verb | Yes, but for the Frozen Page | Ran: eight phrases; `intrusiveness.e2e.ts` |
| 4c, what is recorded | Yes | Ran: each phrase's entry holds `level` and `needs` |
| 4c, the other hook items | Yes | The accessibility snapshot ran; the rest by reading |
| 4c, a soft failure at `outside` | Yes | `intrusiveness.e2e.ts` |
| 4c, where it was set | Yes: a refusal names the test, the environment or the default | Ran |
| 4d, off, nothing of it is read | Yes | `canvastext.e2e.ts` |
| 4d, the tentative cause | Yes, for the type `Text` only | Ran |
| 5a, a frame and its guard | Yes | `frames.test.ts` |
| 5a, what the tree keeps | Yes | `outside.e2e.ts`; the cut at 500 characters by reading |
| 5a, style sheets | Yes: a sheet the server lets nobody keep is asked for once more, once per document | Ran |
| 5a, pictures and fonts | Yes: never asked for again | Ran |
| 5a, where frames live | Yes | Ran |
| 5a, a failure keeps one read, and a soft failure a frame | Yes, but for the picture in it (item 1) | Ran |
| 5a, no DevTools session closed | Yes | `copy.e2e.ts`, `session.test.ts` |
| 5b, a clip's picture | Yes | `clips.e2e.ts` |
| 5b, a screen block saves the page | Yes, but for its picture (item 1) | `screen.e2e.ts`, `screenblock.e2e.ts` |
| 5b, the guard | Yes | `alike.test.ts` |
| 5c, a ref is the live element's | Yes | `refs.e2e.ts`, `oopif.e2e.ts`; Windows by its unit test only |
| 5c, the form of a ref | Yes | By reading |
| 5c, a session's store, and its snapshots | Yes | Ran: `snap --since` and `snap.diff` by id |
| 5c, a frame kept as changes | Yes | `changes.test.ts`, `framechanges.e2e.ts` |
| 5c, what it costs | Yes, within 0.1 KB on each of the six actions | `framechanges.e2e.ts` |
| 5c, the markup at the attempt's end | Yes; its numbers have moved: the read 144 ms, a whole snapshot 324 ms, the markup later 136 ms (135, 187 and 77 in the call), on a busy machine | `framechanges.e2e.ts` |
| 5c, the cap of 30,000 elements | Yes: a held read is 17 MB at 5,616 elements | `framechanges.e2e.ts`; the cap by reading |
| 5c, a ref holds in its document | Yes, but for the comparison (item 4) | Ran: kept over `pushState`, refused on the next page |
| 5c, no DevTools session is closed | Yes | `session.test.ts` |
| Identity, one check, and what a member is | Yes | `itidentity.e2e.ts`, `every.e2e.ts` |
| Identity, `it` waits for its element | Yes | Ran: drawn again 700 ms later, it is found |

## Tests run

32 files, each alone, after `npm run build`: 18 of the capture, the feed, the driver, the level and canvas text, and 14 of the steps, the Workbench and the watch. All pass but `keptframes.e2e.ts` (item 10).
