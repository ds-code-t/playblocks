# Step 5bz: the second pass

Chat `pass-5dc-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5bz (what a run keeps beside a phrase in an app, and finding 6 of pass 5bq) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `5eafc419`, whose source is that of the step (`9e22775a`), on Linux with Chrome 159, Node 22.24, two cores. The guard in the browser and the main case of each finding were run again at `0b4c1425` (steps 5ck, 5cf, 6d-5, 6c-7, 5bx, 5ch and 5cm in it) and stand, but for one that step 5ch has mended, which says so. "Older" means that the commit in front of the step (`9e22775a^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy.

Nothing ran on Windows. The apps are two made-up windows of this chat's own, put in the place of the recorded one in a scratch copy: they answer to presses and typing, and their picture has one colour for each text, so a picture says by itself which window it is of and which words stand in it.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: both pass, on both trees, and each of the 14 put-backs fails the file the line names. Eight beside them go unnoticed (small points) |
| (2) frames, pictures and `acted`, by every way a line names an app, and what the tools show | 779 frames and 921 pictures: all but one are of the place they say, and every `acted` is the element pressed. `glance`, `snap:<run>.st<n>` and `shots at` show the right place, or say that none is kept, for each of the 92 steps asked, and `runs.window` for each of 32 failures. **Not clean: presses in the flip book (3), a condition (4), what changed on the screen (5)** |
| (3) each kind of whenever line | 19 lines over the same 28 lines each: each runs where the calls say. **Not a limit on a step's time, which runs on the page behind the app (2).** The test is where it was, unless the line itself says `switch to` (a call to go over) |
| (4) a secret in an app's window | typed there, known before, found later, in a dialog, at a failure, with a page and with none: 26 tests, in no text and in none of 188 pictures. **Not where the window moves while its picture is taken (1)** |

To fix first: 1, a secret in clear, and 2, a press on the wrong surface that passes. Both were sent to the lead as they were found.

Mends of 1 to 5 were tried together in a scratch copy; each case named under them is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: a secret stands in clear in the picture of an app's window that is moving (new after each step; older where a picture is asked for)

An app glides after a scroll: here for 300 ms, with its tree read in 40 ms. The secret is one line of 20 rows of pixels in the window. How many of its rows stand in clear, five pictures of `scroll down by 100` each:

| | The secret is known before | It is found only at the end |
| --- | --- | --- |
| in an app | **14, 12, 12, 12, 12** | **12, 12, 12, 12, 12** |
| the same on a page | 0 | 0 |

`attachWindow` in `src/steps/run.ts` reads the window's tree before the picture and after it, and covers the two places, never the way between them. For a secret found later it keeps the second place alone. A page's picture is taken again until what is covered stands still, else the whole way is covered (`covering` in `src/driver-browser/shot.ts`).

Older, with one read beside the picture and not two: `take a screenshot` in an app shows all 20 rows (`src/steps/ondriver.ts`, by `ofWindow`), and so did the picture of a failure there before the step (`runInApp`). After it that one shows none to 6, since the picture of the step takes the time the window needs to stand still.

Tried: `attachWindow` goes through `covering`, and every look it took is kept for what is found later (`coverOver` over them). No row stands in clear then after a step, nor here at a failure. `take a screenshot` is to go the same way; that was not tried. It costs one more read of the tree for each picture where no secret is known. How much that is belongs to the line under "Waits on a Windows run".

### 2. Urgent: a limit on a step's time does its step on the page behind the app (older)

```ts
await pb('open the "Orders" App');
await pb('whenever a step takes over 5 seconds, click the "Cancel" Button', async () => { … });
```

With a page open behind the app, Cancel is pressed on the page, and the test passes (tried at 100 milliseconds). With none it is pressed in the app. `take a screenshot` and `ensure …` in such a line are of the page too. The step's second call says that a line on a time runs in the app, as `every 5 seconds` does.

The end of `lineStep` in `src/steps/run.ts` gives the clean-up `{ page: ctx.page }`. Tried: no page where `appInFocus(ctx)`.

Beside it, on a page as well: **`whenever the test takes over 5 seconds, <step>` over a block never does its step.** The test fails with `took too long: the "…" trigger stopped it`, where `src/steps/README.md` says that the step runs and the test goes on. The clean-up runs inside the block, whose own watch stops it too (`addWhenever`). Tried: `unwatchStep(block)` in front of it.

### 3. In the flip book a press is taken for the place of the phrase that ended next (new)

`momentsOf` in `src/records/moments.ts` gives a press the tab of whichever phrase is the next to end. Two things break that:

- **Lines side by side.** Of 156 presses in two tests of two lines at once, 12 are drawn on the other browser's picture and 18 are missing from their own.
- **A whenever line at a phrase's end that is done elsewhere** (`whenever a phrase ends, save the "Name" Textbox value in the "Stock" App as "n"`). It ends before the phrase it follows is logged. In the 20 tests of point (3), 10 of 722 presses are drawn on another place's picture and 19 are missing from their own.

A press says its step, and the tools already go by that (`inTabOf` in `src/record-tools/pages.ts`). Tried: the next phrase to end **in the press's own step**, else the next of any. None is wrong in the second case then, and one is in the first. The pointer has no step to go by yet. `moments.test.ts` holds the shape of `tabs`, so its one line changes with it.

### 4. A condition is logged as of the page, whatever it was asked of (older)

With the app in focus and a page behind it, `if the "Paid" Checkbox is checked then click the "Edit" Button`, where it is not: the phrase says `t1`, and `glance`, `snap:<run>.st<n>` and `shots at` show the page. An agent that asks why the branch was not taken is shown another surface. Seven of the ten conditions tried are wrong: those of the app in focus, one that names the app from the page, and one of a kept thing. So is `if the "Paid" Checkbox in the 2nd Tab …`, with no app at all.

`whereDone` asks whether the phrase is done in an app (`doneInApp`), which an `if` never is; its check is. Tried in `decided` (`src/steps/run.ts`): the place of the condition's own check, else where the steps are. All ten are right then. One in another tab is not: its place is known only where the check runs.

### 5. What changed on the screen is told against the picture of another place (new for an app, older for a tab)

Ten steps that go from the page to the app and back, where next to nothing changes in either: each picture says `changed 100%`, in `shots at` and as a box over the whole picture in the flip book. The step made a kept **page** go by the one before it in its tab; `processShots` in `src/records/shots.ts` still holds each **picture** against the one before it, whatever its tab. Before the step an app's step had a picture of the page, which had not changed.

Tried: each against the last of its own tab or app. All but the first of each say 0% then. The areas that change by themselves (`learnVolatile`) are learned from the same pairs.

### 6. Small points

- **A call to go over: a whenever line that says `switch to` takes the test with it.** After `whenever a phrase ends, switch to the "Stock" App`, the steps go on in Stock. From a page that is older; from an app it is new, since the line ran on the page behind before. The step's line expects "the test is where it was", and its calls do not say. My recommendation: leave it, as "`switch to` in a step says it does not go back" (step 5ba's call), and say so in the calls.
- **Mended by step 5ch while this pass ran:** after `verify … in the "Orders" App` failed softly, `glance --run` said of a later failure on the page that `it was on no page (it was in the "Orders" App)`. New with this step, on `5eafc419`, in four of 18 pairs of failures (soft, then soft or hard; on the page, in another tab, in the app). At `0b4c1425` all 18 are right. No test of either step holds that pair (`noplace.e2e.ts` ends its soft one in an app there).
- **A phrase is logged as of where its own whenever line went** (older): with that line, `click the "Save" Button` on the page says `a2`. `tabOfPhrase` is asked after the hooks. Tried: asked before them.
- **One frame of 1,183 says `a1` and holds the window of `a2`** (new): `whenever a phrase starts, switch to the "Stock" App`, with Orders in focus. `keepPage` holds the app it was asked in, and the look comes from the one the phrase was done in. `runInApp` knows it.
- **The log names pictures that no tool opens** (older): of `take a screenshot of the "Lines" Group`, on a page too, and of `take a screenshot` in an app, `shots.get` says `no picture img:…`. They stand among the test's attachments alone.
- **No guard notices:** the window not read before its picture (finding 1's); the tab left off the picture of a failure and of what appears; a whenever line on a step, or the hooks of one, asked at the phrase's place and not where the steps are; `click {{k}}` of another page taken for the page in focus; a colon's scope left out for a line in the app; `stepsOnPage` in `src/views/site/marks.js` over every tab.

## What was run

### (1)

The two guards on both trees. The 14 put-backs of the line, each built and run alone. Fourteen beside them: five are noticed, one is refused by the type check (`masked` left out of `readWindow`), eight are the small point above. None of the names the line calls gone is in the code.

### (2)

- 96 lines in three tests: a page and two apps; two tabs, two browsers and an app; two apps with no page. Ways to name the app: in focus, in front, at the end, under a colon with a phrase elsewhere in it, `switch to` within a line, a kept thing alone and three in a row, a loop, `2 times`, a gesture, a key, `if able to` with its `else`, a flow that names the app, one that is in it and one that goes on in another, a dialog, a window that closes itself. Each frame was opened and its title and element read, each picture's colours asked.
- 52 lines of the verbs that act, look, wait and check, once on a page and once in an app (six are refused as they are read): as many frames and pictures are kept beside each phrase, but for what the page's bell adds by itself, and holding the mouse, which an app refuses.
- A failure in 32 tests, 18 ways, hard and soft, with a page and with none: `glance`, `snap:<run>.failure`, its picture and `runs.window` are of the app.

### (3)

- A phrase and a step that start and end, the page that loads, changes and goes to a new address, `every`, a signal of the log and one of the page's words, a step that takes too long; six lines that say `switch to` or run a flow that does; one that reads in a third place; one that takes a picture. Each ran over the same 28 lines, and after each line the test was asked where it is. The same on the tree before the step, for comparison: there each of the first kind ran on the page.
- Under a colon's scope a line looks where the steps look, on a page and in an app alike, for five kinds.
- `accessibility snapshot` is of pages alone, as the call says.

### (4)

Thirteen tests, each with a page open and with none, and again at the density `dense`: a value masked first and shown after, shown first and masked after (in the last line, in a clean-up), kept secret and typed into both apps, typed into a password box before and after it stood in a plain one, shown 60 ms after a press, in a dialog, at a soft and at a hard failure, in the pictures of a whenever line. Every file the run left was searched, and every seventh pixel of each picture for the colour of a text that holds the secret. With the cover taken out the same search finds 60 pictures of 192. At `trace: 'on'` Playwright's own trace says a line's words typed before the secret was known, on a page as in an app.

### The mends

Tried together on `5eafc419`: 1 to 5, the limit on a test's time, the small point on the place a phrase is logged of, and one for what step 5ch has mended since. The type check passes, and so do 629 of the 630 unit tests of `steps`, `records`, `record-tools`, `driver-browser` and `settings` (the one is finding 3's), and on Chrome, each alone, `apphooks`, `failedpage`, `secretpictures`, `maskshot`, `triggers`, `ifstep`, `appdialog`, `otherplace`, `elsewhere`, `noplace`, `evidence`, `logsteps` and the dashboard's `flip`. The 20 tests of point (3) go as before but for what finding 2 and that small point mend. They are not on main.
