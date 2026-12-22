# Step 5j: the second passes of steps 3t-3, 6d-1a and 6d-2

Chat `pass-5j-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines under "Second pass" in `docs/open-items.md` for these steps, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `21731343`, on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 1 to 8 was run again on main at `557a7550` (steps 3z, 5e, 5f, 5h and 6c-1a in it) and stands. Each put-back was made alone in a scratch copy, run, and taken out again. Pages and projects are this chat's own, made as `freshProject` makes one, with icons of ten public sets the tests do not use. Nothing ran on Windows. Steps 5e, 5h and 3z joined this step while it ran and are not in it.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 3t-3, what the passes of steps 3e, 3j, 3l, 4c and 5a found | Not clean. (3), (5) and (7) hold, (4) but for a session's own settings (finding 8). (1) fails for an icon with a see-through or white part (finding 2), (2) for `wait for` (finding 3), (6) for a reference inside an expression (finding 4), (8) for a page that loads another one (finding 7) |
| Step 6d-1a, a setting given by a reference | Clean, but for one put-back no test notices (finding 9) |
| Step 6d-2, PlayBlocks' own cost, shown | Not clean. (1), (3) and (5) hold. (2) holds but for the demo's specs, which are flagged for memory, and rightly (finding 1). (4) holds but for the steps inside a flow (finding 6) |

The line of step 6d-1a can be struck. Finding 1 comes first: it is a leak of PlayBlocks' own that grows with every test of a run, and the new signal told it. Findings 2 and 3 press a button nobody named, and pass. None of the findings is in a step of the plan.

## Findings, most important first

### 1. Every test's page stays in memory for as long as its worker lives

What a worker holds after a full collection, in MB, after the 1st and the 40th of the same small test:

| The test | 1st | 40th | 40th, with the entries let go |
| --- | --- | --- | --- |
| Plain Playwright: a click and a check, 50 rows | 64 | 66 | |
| A page, and only `log "x"` | 74 | 78 | |
| One check, 50 rows | 82 | 144 | 88 |
| A click and a check, 50 rows | 84 | 190 (298 after 80) | 92 |
| One check, 500 rows | 88 | 374 | 101 |

147 of the demo's tests in one worker go from 115 to 368 MB with a collection forced every five seconds. In an ordinary run of them, with nothing forced, `playblocks-memory` flags three tests (`98, 218, 238, 261 MB`), and one in a second run.

The cause: `HELD` in `src/steps/pagefind.ts`, one map for the process, keeps up to 5,000 held elements, each with its page. Nothing lets one go when its page closes, and by the page hang its last snapshot, its change feed, its DevTools sessions and the test's own record with all its steps. The last column is a scratch copy with one line more, which takes an entry out when its page closes.

### 2. An icon with a see-through or white part is a Stop button

`<button aria-label="Remove order">` with a bin of the Eva set, the only button of the page:

- `click the Stop Button` presses it.
- `click the Delete Button`, with no label and no name on the icon, finds none.
- `ensure no Stop Button is visible` fails.

Each icon of that set starts with `<rect width="24" height="24" opacity="0"/>`. The same with `fill="transparent"`, `fill="white"`, `fill="#fff0"`, `fill-opacity="0"`, `display="none"` and `style="opacity:0"`; only `fill="none"` is left out. Of 13,940 drawings of ten sets, 486 of Eva's 490 are read as Stop, 17 of Ant Design's two-tone icons (a pale inside), and two of Iconoir's that have white in them. A white box behind an icon is how drawing tools export one.

The cause: `shapesOf` in `src/snapshot/raster.ts` asks a shape's `fill` for `none` alone. White cannot be left out as such, since an icon on a dark button is white: a shape that fills the whole picture under others tells nothing.

Otherwise (1) holds. Of 227 icons asked for by name on pages of seven sets, 84 were found, 136 not, one was told as `could be either "info" or "error"`, four gave another icon of the same drawing or meaning, and two are this finding. Ant Design's circles for info and error are told apart by nothing but where the dot is, and both stop.

### 3. `wait for the …` lets two through, and `click it` presses the first

| Two "Save" Buttons on the page | In a test | On a session |
| --- | --- | --- |
| `wait for the "Save" Button` | passes | passes |
| `wait for the "Save" Button, then click it` | presses the first, and passes | `2 elements match Button "Save"` |
| `wait for the "Save" Button as "w", then click {{w}}` | presses the first | presses the first |

`click the "Save" Button` stops in both. The call says that `the` counts wherever a step or a check says it. The cause: `wait for` in `src/steps/run.ts` waits for one of them to show, and `it` is that one.

### 4. `keys.rename` leaves the references inside expressions behind

`keys.rename ann amy --apply` on a project with a data file `ann.yaml` and five tests that read it: the file is renamed, `{{ann.name}}` is changed, and the reply is `changed: 1`. These four stay as they were, and their tests fail:

- `{{$uppercase(ann.name)}}`
- `{{(ann.name & bo.name)}}`
- `{{$default(nobody, ann.name)}}`
- `` {{`ann`.name}} ``

The list made first shows the one place, `check` says all is well afterwards, and `keys.where ann` knows all five. The operation says it changes each reference. Three more, smaller:

- **Onto a key another file has:** a file named by `$key` takes it, and then two files claim it. One named by its file name is refused (`already exists`).
- **To a name with a dot** (`ann` to `team.amy`): the references change, the file does not, and the reply is `ok`.
- **A `$key` folded over two lines** (`$key: >-`) is written back as `$key: inaname: Ivy`, which is no YAML.

### 5. `track` drops the thing it names

`track the "Order ID" Text under "order"` reads, passes `check`, and tracks an entity whose value is empty, in a test and on a session, whatever the Text says. `save` of the same Text gives its words, and `track "{{n}}"` after it is right. The plan of the line holds only the word and the name (`src/steps/bind.ts`). Either it tracks what the thing says, or the grammar refuses it.

### 6. The steps inside a flow have nothing under them in the log

In a flow run by a line (`run "Bad"`, whose last check fails), no phrase, picture or save stands under a step:

| Asked | Said |
| --- | --- |
| `shots.timeline` | the pictures after its clicks are of `step ?` |
| `runs.cause` | `failing: step 5 run "Bad"`, where the launch's summary says `step 8/8` and the check |
| `runs.own` | 141 of the 602 ms, on the lines that run the two flows, with no word of the rest |

A group (`log 'Part', …`) is right, and so is a line said twice since step 5h.

The cause: an event is put under a step by its titles (`src/records/entries.ts`). A flow's scope is sealed, so the titles an event carries (`currentStepPath` in `src/records/events.ts`) start at the flow, and those of its steps with the line that ran it. Older than step 6d-2, which reads what is there: a run's sum is right, a flow's steps are left out of it.

### 7. A failed run that left for another page is told by its title alone

A form that is sent and answered by a new page, which says "We could not take your payment: card expired" in a paragraph:

- `runs.cause` and the run's summary: `another page since step 2: "Shop"`, which is the title of the page before it too.
- `glance --run`, the call they name next: `page: Shop (loaded again)` and the one link.
- Only `snapshot.outline snap:….failure`, which the launch's summary names third, has the words. With `role="alert"` on them the glance has them too.

On a page with 22 new texts, one of them an error, the error comes first, then three and `18 more`; in a run that kept no page the words come from the log. Both as the line says.

### 8. The settings given to a call or a session are taken, and two of them are read

`step … --profile '{"unresolved":"error"}'` types `{{who}}` with its braces and answers `ok`, and so after `session.profile --profile '{"unresolved":"error"}'`. `{"conditionLook":4000}` looks for a third of a second. Only `timeline` and `glance` are read from there (`src/agent/sessions.ts`, `sessionglance.ts`). The root profile and `PLAYBLOCKS_UNRESOLVED` count. The parameter says "settings for this call alone", and one that is not read is not refused.

### 9. Small points

- **`fillFile` may keep what it could not fill** (`if (file.at)` in `src/settings/settings.ts`) and `settings.test.ts` passes. The line says it fails.
- **The warning about a root profile only a test can fill** comes once, on the session host's own error output. A host started by a command has none that anybody sees, so an agent on the command line is not told; the Workbench and `check` print it.
- **`ensure the "Total" Text or the "Near" Text is visible`**, where two are called "Total", stops after 0.1 s. Every other check looks again until its time is up, `and` too.
- **`switch to the "Solo" Button`** reads, and in a test it passes and does nothing. A session says `"switch to" to a element is not a step inside an app`.
- **A text with `{{` and no `}}`** (`Qm4{{tz9`) is typed as it is. Masked from the menu and saved, its step stops: `a " is not closed`.
- **`{{a b}}` is a name with a space,** not a reference that cannot be read as the call says: it is typed with its braces, and told.
- **`log "x {{who}} y"`** passes and writes the braces under every value of `unresolved`; `log "{{who}}"` fails under every value.
- **A failing `$required` round a reference in quotes** shows PlayBlocks' own code: `$required($__pbtext("", "who", ""))`.
- **Words of a run that kept no page** run together where a text stands beside elements: `"ResultsPayCard declined"`.
- **The kind `runoption` in the slot `options`** of `SAYS` can go and `meaning.test.ts` passes. Every other kind and every slot fails it.
- **The Cost page** draws the fourth line and the fifth in one grey.

## Each line, as run

### Step 3t-3, what the passes of steps 3e, 3j, 3l, 4c and 5a found

- The eight unit files and the nine e2e files pass, each e2e file alone.
- (1) Finding 2.
- (2) A hundred lines on a page with two of each thing, each in a test and on a session, where the second stays and where it goes half a second later. Where it stays, all that name one thing with `the` stop with `2 elements match`, but for `wait for` (finding 3), `track` (finding 5) and `switch to`. Where it goes, a check goes on after 0.5 to 0.7 s; an action, a save and an `if` stop at once or after a quarter of a second, as the call says. `count` gives 2. With one shown and one hidden, `is not visible`, `is hidden`, `is invisible`, `is not displayed` and `does not exist` fail; with none shown they hold.
- (3) Six slots taken out one at a time, and eleven kinds inside them: finding 9.
- (4) Thirty references, typed, checked and logged in a test, typed and checked on a session, under each value of `unresolved`. Nothing with braces is typed without a flag in the log, or `noted` in a session's reply, but under `off`. The side of a choice that is not taken asks for nothing, a default stands in, and a failing `$required` stops under each. Findings 8 and 9.
- (5) Sixteen passwords with `\"`, `\\`, `{{memo}}`, `'`, a backtick, `$`, an accent or an emoji in them, masked from the Workbench's menu, saved and run: typed as before, and in no file of the run but its copy of the spec.
- (6) Eleven data files: a comment beside `$key`, single and double quotes, JSON, a map on one line, an anchor, Windows line ends, a head comment, one with none. The rest of each file stays byte for byte, but for a `$key` folded over two lines. Finding 4.
- (7) Ten of the 112 tests: a button named by its label, the Row Header, the Column by its title, `before`, `left of`, `was`, the loop's round, several things saved, data handed to a step, and the page's clock. Twenty-nine changes of the page or the data, each against one of their checks, and that check fails.
- (8) Seven failing runs: the 49 calls their replies name, and those the answers name in turn, were made as written, and each answers. Finding 7.

### Step 6d-1a, a setting given by a reference

- (1) The two unit files and the two e2e files pass. `keepsOnly` off `timeline` fails the first; the pin not asked and the check of a profile being filled left out fail the second; finding 9.
- (2) No `intrusiveness`, and no `runWide` in `src/settings`.
- (3) Sixteen kinds of value (a number, a duration, a text, true and false, a choice, `level` as a word, a part, an expression, one built on the setting above, words around a reference, an item of a list, an entry of a map) on a test, a line, a group, a named group, a repeat and a flow, and nine of them on the root profile or a named one: each is read there, and what was in force before comes back after the block. A share written `60%` is refused, as its row says. Twelve that do not fit or find nothing stop the block before its body, naming the setting, the block and what was given. A flow does not see its caller's values, so a reference to one finds nothing there. A value saved to the run by the first test (`phrasePause` 5) is read by its retry (30), and those saved later by the second test and the third, in one worker. A secret and a masked value given to `liveReport` stand in no file but the spec's copy, and a failure shows `******`.
- (4) `needs the level isolated, and the level in force here is outside (level.steps, from environment (PLAYBLOCKS_LEVEL))`, at its first step, a check.
- (5) `snap`, `step` and a second `snap` answer; finding 9.

### Step 6d-2, PlayBlocks' own cost, shown

- (1) The three unit files and the three e2e files pass. Each of the three put-backs fails `src/steps/owncost.e2e.ts`. None of the four names is left.
- (2) Pages of 5,000 and 1,200 rows, each at two queries: two hits; none with the signal off on the test; one with 1,500 ms set in the root profile, between the two. Six tests that each keep 30 MB: 115, 145, 177, 205, 264 and 302 MB, the fourth is flagged, and a trigger fires as the first step of the fifth ends. The demo: finding 1.
- (3) Both files stand in that run's folder and the next test has none; Chrome's DevTools opens the one in Performance and the other in Memory; a secret and a masked value typed, logged and saved while it ran are in neither, nor is where the project stands.
- (4) Of 861 runs none has more own time than it took, two flows at once and 3,000 rows with them (4.5 s of 5.5 s). Sums, parts and calls agree with the log, a loop's rounds each by themselves; `--over` leaves out the steps below. Finding 6.
- (5) Seven launches on two machine names at three densities: the line of each of 28 runs, on a site built and on one served, is what `runs.own` says, its steps too. The Cost page draws five lines, and joins only launches of one density on one machine.
