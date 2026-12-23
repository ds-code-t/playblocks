# Step 6d-4: the second pass

Chat `pass-5eq-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6d-4 (the settings a live session reads, `humanMode`, a `whenever` line's options, a setting's value at a step) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `3183ada0` (step 6b-9 in it), on Linux with Chrome 159, Node 22.24, two cores. The main case of each finding was run again at `3249f112` (steps 6a.8, 6c-8, 6c-10, 5cu, 5bp and 5eh in it) and stands. "Older" means that the tree before the step (`c3f9e142^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. The projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows, nor in an app.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: the seven unit files and the four browser files pass, and each put-back the line names fails its file. 71 were made, some beside the line; six go unnoticed (small points) |
| (2) each setting on a session, set in three ways, as in a test | holds but for what the reply leaves out: 93 lines under 29 settings, some 370 pairs of a test and a session, go alike but where canvas text is on. Each setting no session reads is told by a line and by `session.profile`, and by neither of the two other ways (finding 7) |
| (3) what the panel shows at each step is what a run has | holds for programs: 40 made at random, 5,502 values, none wrong. **Not clean** for a `whenever` block with settings and for a disabled step (findings 4 and 5) |
| (4) `fallback` and `full` for each verb, check, read, condition, loop and wait | **not clean:** 55 lines on a thing in eleven states. What is let through is let through rightly for one thing named by its words, and no message or file tells a secret (510 files). Findings 1 to 3, 6 and 8 |
| (5) a `whenever` block with each option, fused with a second one, in a test, a flow and a profile's body | holds: 17 options in three places, alone and fused, each as on a group; the other kinds of condition too |

The line can be struck once findings 1, 4 and 5 are placed.

**Findings 1 and 2 are urgent** and were sent to the lead as they were found. 3 and 4 are urgent too: a press on another thing that passes, and a setting lost on save.

Mends of 1 to 6, of half of 7 and of 8 for `fallback` were tried together in a scratch copy; each case is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: under `fallback`, a number a person cannot count to is another thing (new)

Three Go buttons, one of them see-through:

| Under `humanMode: 'fallback'` | |
| --- | --- |
| `click the 3rd "Go" Button` | passes, and presses the see-through one, whichever of the three that is |
| `in the "Box" Section, click the 3rd Button` | the same |
| `save the 3rd Row as "r"`, the 2nd of three rows hidden | keeps the hidden row |
| `if the 3rd "Go" Button exists, …` | takes its branch |

Under strict, and before the step under `fallback`, each fails or takes no branch. The step's own call says so too: "With one of three Buttons out of sight, `click the 3rd "Go" Button` fails as in strict." No test holds it.

The cause: `matchAll` in `src/steps/finder.ts` tells `unseen` of the words with their number in them. The 3rd of two that a person sees is none, and full mode has one, since it counts what a person sees first and the hidden ones after.

Tried, some 15 lines there: a person has to see nothing of what the words name without their number.

### 2. Urgent: under `fallback`, a phrase on several does again what it had done (older, wider since the step)

| Under `humanMode: 'fallback'` | What the page got |
| --- | --- |
| `click the "Go" Button and the "Hid" Button`, Hid out of sight | Go, **Go**, Hid |
| `click the "Go" Button and the "Two" Button and the "Clear" Button` | Go, Two, **Go, Two**, Clear |
| `enter "x" into the "Seen" Textbox and the "Unseen" Textbox` | x twice in the first |

Each passes. For a thing with `display: none` it was so before; what is see-through, and so the 2nd and the 3rd row, came in with the step. Where the second go fails too (a clipped button), the first thing has been pressed twice in a step that failed.

The cause: `inModeInForce` in `src/steps/run.ts` runs the whole phrase anew. Tried, three lines: of a list joined by `and`, each thing falls back by itself (`one` in `listsOn`).

### 3. Urgent: a press on what no pointer reaches lands on another thing, or on none, and passes (older)

- **A Text in a box of no size** (`<div style="width:0;height:0;overflow:hidden"><p>Order 42</p></div>`), with a button drawn at that place: `click the "Order 42" Text` presses the button and passes, under `full` and under `fallback`.
- **`press "Enter" on the "Pay" Button` with `display: none`** passes under both, and nothing hears a key.
- **A button, a link or a checkbox that is clipped or of no size** is let through by the look and then fails with `locator.click: Timeout 350ms exceeded.`, with no word of why. So a link for screen readers alone cannot be pressed under `full`, where one off the page can.

The step gives a press off the page as an event of its own, "since no pointer gets there" (`pageadapter.ts`). None gets to these either. Tried: the same for each thing that is hidden and not see-through, given to the thing itself. Then each of six shapes of the first and the third point is pressed, once. The second was not tried: my recommendation is that a key for a thing that cannot take the focus fails and says so.

### 4. Urgent: the Workbench knows nothing of the settings on a `whenever` block, and loses what is set there (new for the panel, older for the save)

```ts
await pb('whenever a step ends, log "w"', { profile: { stepPause: 146 } }, async () => {
  await pb('log "in"');
});
```

- **The panel of the step in it** says `0 (default)`. The run has 146, since the step made these settings hold. A line in the block that sets it is then told as in force after the block, where the run lets it go with it.
- **The block's own "Settings…"** shows none set.
- **What a person sets there is lost:** the dialog takes it, and Save says `No changes`. So with disabling the block. The file keeps its text. `docs/principles.md` says that nothing on a canvas is lost on save.

The cause: the settings stand on the last of the block's rows (`rows` in its data), where `stepsAround` in `src/workbench/site/app.js` and the dialog ask the block; and the block is written back from its rows alone (`case 'pb_whenever'` in `site/blocks.js`: no `settings`, no `skip`). Tried for the panel, two lines. The dialog and the save were not tried.

### 5. A disabled step counts, in the panel and in the hint (the guard for it is new, and never holds)

With `set the "stepPause" setting to 8` disabled (`{ skip: true }`), the panel of the next step says `8 (the line "set the "stepPause" setting to 8")`, and the hint on the disabled line says from where it holds. The run has 0. So with a disabled container and the lines in it.

`stepsAround` means to leave them out, and asks `getData(b).skip`, which no block has: the canvas keeps it as the block's own state. Tried: `b.isEnabled?.() === false`, as the tag beside a block's name asks already.

### 6. `full` is not full mode throughout (older)

| Under `humanMode: 'full'`, and with `{ mode: 'full' }` on the line | |
| --- | --- |
| `click the "Nope" Button or the "Pay" Button`, Pay out of sight | `none of the 2 items passed` |
| `click the "Clear" Button or the "Go" Button`, Clear see-through | presses Go |
| `wait for the "Pay" Button`, out of sight | runs out of time |
| `double-click`, `right-click`, `hover over`, on what is off the page or not drawn | Playwright's timeout |
| `enter`, `set`, `clear`, `select` on a field that is not drawn, `paste` on one off the page | the same, or "the field took none of the text" |

A check, a read and `get` with `or` do reach it. The first three have one cause: `first` in `listsOn` (`src/steps/run.ts`) always looks as a person. The step's call that `wait for` never falls back is about `fallback`; the setting's words for `full` are "full mode throughout". Tried: it looks in the mode in force. Then `or` finds it, under `fallback` as well, and so does `wait for` with `{ mode: 'full' }` on its line. Under the setting `wait for` has to be among what `looksFor` names too; that was not tried.

**A call to go over:** whether `wait for` under `full` ends with a thing no one sees. My recommendation: yes, as a loop under `full` goes over it.

### 7. What a session does not say (new words, older gaps)

- **`session.start --profile` and one call's `--profile` tell nothing** of a setting that no line there reads: `step 'click the "Clear" Button' --profile '{"humanMode":"full"}'` answers `nothing matches Button "Clear"`. The line of point (2) names this way too.
- **Nor does `session.profile` of what a named profile sets:** `{"profile":"Shop"}`, where Shop sets `stepPause`, answers with no `unread`.
- **A profile's body does not run on a session,** and nothing says so. `Shop`'s `profile({ phrasePause: 88 })` in its body, and a value it saves, are not there; so with the root profile's body. In a test both are.
- **Canvas text reaches further on a session than in a test.** `canvasText: true` at the usual level finds the words there, and in a test each line is refused: it `needs the level page`. So a line that an agent has tried fails once it is saved.
- **`canvasText` given with `session.start`** misses what the page draws as it loads: the page is prepared before the session has its settings.
- **`wait for` with nothing set** waits 5 seconds on a session and 30 in a test.

Tried: `unread` with what a named profile sets, and the settings given before the page is prepared. Both are a few lines (`src/agent/ops.ts`, `sessions.ts`).

### 8. `it` and a kept name under `fallback` (new for a kept name), and in strict

- **They do not fall back.** `ensure the "Pay" Button exists, then click it` on a button off the page: the check falls back and warns, and `click it` fails with `locator.click: Timeout 350ms exceeded.`, where `click the "Pay" Button` presses it. **New:** a kept button that has gone out of sight since (`display: none`) was pressed through `{{p}}` before the step, and is not now. Tried, one line: a kept thing that is hidden counts as one a person sees nothing of.
- **In strict, a kept button that has turned see-through is pressed** (older): `save the "Pay" Button as "p"`, the page sets `opacity: 0`, and `click {{p}}` passes. `click the "Pay" Button` says that a person cannot see it. Not tried.

### 9. A name nobody has is taken in three places (against the call)

The call says that such a name is refused "in a block, a profile and a line".

| | in a block | in the root profile or a named one |
| --- | --- | --- |
| `comparison: 'losely'` | taken; the first check stops with `no comparison modifier "losely"` | taken, the same |
| `signals: { 'page-not-fond': 'off' }` | refused | **taken, and never told** |

`npx playblocks check` names neither, and no wrong recipe. A row of `whenever`, a built-in profile, a recipe and a user are refused in all of them. `session.profile` takes a signal, a comparison and a profile that nobody has, and the next line fails by the last two.

### 10. Small points

- **Six put-backs go unnoticed** by the step's guards, none of them named in the line: a pin of the project or the launch (`this.above.settings.pin` in `settingplaces.ts`); a value's truth and `in …` left out of the modes (`listedIn` in `truth`, `looksFor`); a step tried in a condition (`if able to click …`, `attempt`); the corrections in force at a session's look (`applyOverrides` in `sessions.ts`); and `dialogWait`, which `src/steps/apps.test.ts` does notice.
- **Two warnings for one press:** `full mode: click on Button "Pay", which a person cannot see` and `full mode: a person could not do …`. Point (4) says once. `click the "Pay" Button 2 times` has them twice.
- **A row of a `whenever` block that sets a setting is told for certain,** from the block's first step on. The run has it once the row has run: `log "in"` has 0 where the panel says 77. Tried: `may be set to`.
- **"(this step)"** is what the panel calls a block around the step that is no container: `7000 (this step)`, on the panel of another step. The step's own test holds these words.
- **Not known to the panel, beside the two the step lists:** a line in a `test.beforeEach` of the file, the lines in a piece kept as code (a `try`), and a container with `profile: 'Slow'` that is not called `using the "Slow" Profile`.
- **The other options of a `whenever` line with no steps are dropped in silence:** `name`, `tags`, `with`, `defines` and `table`, on one that stands alone and on the upper of two. Its settings are refused, for the reason that holds for these as well.
- **A pin on a session** is told as `pinned by the test "s3"`, where all else says "the session".
- **What `full` finds two of, it refuses:** with one Pay in sight and one hidden, `ensure the "Pay" Button is enabled` says `2 elements match`, and `click the "Pay" Button` takes the one in sight. It follows from full mode; the setting's words could say it.

## What was run

### (1)

The eleven files, and 71 put-backs, each alone, with the file the line names: the settings (7), the line that sets one (3, and each row's `session`, 14), the `whenever` line (6), the places (6), the pictures (2), `check` (1), the session (15), the modes (12) and the effects (5).

### (2)

- 93 lines in a test and on a session, each with nothing set, with the setting by a line, on the block and for one call: whether it passes, what the page got, what a field holds, and how long it took where that is what the setting changes. Not told apart by what I tried: `visibility.text` and `.sliver`, `reveal.open` and `.resize`, `identity.rows`, `names.prefixes` and `.noise`, `decimalMark`, `maskShortValues`, and `dialogWait`, which only an app reads: there both sides went alike, set or not.
- Every setting of `settings.show` but `hooks`, `triggers` and `cleanUp`, in each of the three ways on a session, with what the reply says. Pins, a reference, names nobody has, a named profile, and three calls at once, each with its own.

### (3)

- Programs of `try:`, containers, loops in code and by a line, `repeat`, `if` and `else` in both, `whenever` blocks, `using` blocks (`Slow` and `Slow/Night`), lines that set, clear, set two, set in a condition, twice or as a `try`; with settings, pins and both on a block; three deep, eight of the 40 as flows. The panel was opened on each step in the Workbench, and each program run with its conditions true and false. Of 5,502 values 1,064 steps were told for certain and 834 with what may have changed them. After 177 the panel says that a line may have cleared it, and names no value.
- Sixteen shapes by hand, where 4, 5 and the small points come from.

### (4)

- 55 lines (click in its many ways, enter, set, clear, paste, select, press, scroll to, get, save, checks, conditions, `until`, `if able to`, `verify`, `try`, waits) on a Button, a Textbox, a Checkbox, a Dropdown, a Link and a Text that is in sight, see-through, clipped, of no size, off the page, covered, disabled, in a shut part, not drawn, inert, or one of two of which one shows; under strict, `fallback` and `full`: 1,739 answers, with the warnings counted. Where a thing is covered, disabled, inert or in a shut part, `fallback` answers as strict does.
- 24 lines on several things and 21 with a number, on this tree and the one before the step.
- 16 lines with a secret in the words, in a field and on the page, in each mode: it stands in none of the files left, the html and json reports with them.

### (5)

`name`, `id`, `tags`, `kind`, `box`, `table`, `with`, `defines`, settings, a named profile with a body, a pin, `skip`, `ifItFails` soft and ignore, `timeout` and `mode` (`page` and `reuse` were not tried), beside a group with the same: what is in force inside and after, what each name gives, what it gives back, how often each row fires. Settings of the block reach the rows' own steps.

### The mends

Tried together on `3183ada0`: 1, 2, 3 (but the key), 4 (the panel), 5, 6 (`or`, and `wait for` by its line), 7 (two of the six) and 8 (`fallback`). The type check passes, and so do the unit tests of `settings`, `steps`, `lexicon`, `agent`, `workbench`, `records` and `snapshot`. On Chrome: `modefallback`, `sessionsettings`, `settingmenu`, `settingspanel`, `humanmode`, `several`, `severalthings`, `them`, `every`, `waits` and `level`. They are not on main.
