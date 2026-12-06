# Grok: Casita retest, round 3 (2026-12-06)

Tested commit: `7579d526c57def512938570af84104a917bdead8` ("Fix every issue from Grok's Casita retest", short `7579d52`).

Branch: `review/grok-casita-retest-2-2026-12-06`, created from `origin/main` at that commit. No PlayBlocks source was edited. Times are MST (UTC-7). Machine clock matches that zone.

Harness and raw output: `docs/review/grok-casita-retest-2-2026-12-06/`. Scratch for this run was `C:\pb\gcc\scratch` (deleted; this clone stays).

Part 5 is a second pass and is not this run.

## Set-up

Set-up step 1 was already done. `HEAD` is `7579d526c57def512938570af84104a917bdead8`. This run did not checkout, switch, merge, or pull.

`npm ci` exited 0 in 4.25 s.

```
npm warn EBADENGINE Unsupported engine {
npm warn EBADENGINE   package: 'lighthouse@13.7.0',
npm warn EBADENGINE   required: { node: '>=22.19' },
npm warn EBADENGINE   current: { node: 'v22.18.0', npm: '11.4.2' }
npm warn EBADENGINE }
added 205 packages, and audited 206 packages in 4s
1 critical severity vulnerability
```

`npm audit fix` was not run. `npm run build` exited 0 in 5.80 s (no `tsc` error). `npx playwright install chromium` exited 0 in 1.35 s. Its log was only the `NO_COLOR` warning below; Chromium was already cached. `git status --short` after those three commands was empty.

Every Node process in this session prints this warning. It comes from the process environment (`NO_COLOR` and `FORCE_COLOR` are both set), not from PlayBlocks:

```
Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
```

Node v22.18.0, npm 11.4.2, Playwright 1.65.2. Frameworks installed with `npm i --prefix C:\pb\gcc\scratch\fw` (37 packages). `FW=C:\pb\gcc\scratch\fw\node_modules`.

## 0. Nothing that held broke

### 0.1 Visibility torture

Command, from the repo, Chromium only: `set FW=C:\pb\gcc\scratch\fw\node_modules` then `node scripts\visibility-torture.mjs`. Exit 0. Wall clock 23.76 s. Node pid 41352 (exited). The start line printed `Sun 12/06/2026 10:15:38.40`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| tally | `exact 74, level only 0, wrong 0 of 74` | `exact 74, level only 0, wrong 0 of 74; reveals that worked 25 of 25` | matches |
| live state | `live state right 5 of 5` | `live state right 5 of 5` | matches |

Capture line:

```
capture 26 ms; angular: ok; page errors: none
```

### 0.2 The three e2e files

Command: `node --test src/steps/explain.e2e.ts src/steps/bigpage.e2e.ts src/driver-browser/copy.e2e.ts`. Exit 0. Wall clock 36.71 s. Log: `raw/part0/e2e.out`. This run overlapped the part 1 fail project, so the big-page time below is not a quiet-machine number. It still passed that file's own assert (ten clicks under 100 s).

| # | Test | duration_ms | Node pid | Expected | Verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | the complete copy (G37) | 452.5459 | 26912 | ok | matches |
| 2 | recipes light/agent (K5) | 532.2977 | 26912 | ok | matches |
| 3 | views of the copy | 1209.8567 | 26912 | ok | matches |
| 4 | a big page | 35765.8465 | 46552 | ok | matches |
| 5 | failures explain themselves | 23727.7683 | 56124 | ok | matches |

Summary lines:

```
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 36426.6132
```

Expected: every test ok. matches.

## 1. The closed tab's fix reaches the record

Fail project: `C:\pb\gcc\scratch\proj` (junction `node_modules/playblocks` to this repo, junction `node_modules/@playwright/test` to this repo's Playwright). Spec `tests/explain.spec.ts` is the six tests from `src/steps/explain.e2e.ts`, with the two password literals built from string halves. `diagnosis: 'off'`.

Run 1, no `--stream`: `node dist/cli/bin.js test explain.spec.ts` from that project. Node pid 80680, exit 1, CLI `ms` 23039. Folder `playblocks-results/20261206-101648-65c9` (10:16:48). Envelope: `6 failed, 0 passed`. Log: `raw/part1/fail.out`.

Run 2, `--stream`, so Playwright's list reporter is in the stdout: node pid 29424, exit 1, CLI `ms` 22431 (about 10:22). Log: `raw/part1/fail-stream.out`. Same six failures.

### Element in a closed tab

Run 1 record `element-in-a-closed-tab-31ed75df-r0`. Test 607 ms. The one step, 269 ms, failed: `click the "Inside tab" Button, then ensure the "Inside tab" Button has text "nope"`.

`errors[0].msg` is two lines. There is no third or fourth line.

```
PbError: the element is not shown yet: a person would first click the "Two" Tab
Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })
```

Search for `settings({ reveal: { select: true } })`:

| Place | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `record.json` `errors[0].msg` | a line starting `Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })` | that line, the second line of the message (`raw/part1/closed-tab-record.json`) | matches |
| `error-context.md` | the same line | the same line under Error details (`raw/part1/closed-tab-error-context.md`, and the same text in the streamed run) | matches |
| Playwright list reporter (`playblocks test --stream`) | the same line | `raw/part1/fail-stream.out` line 105, under `element in a closed tab` | matches |
| playblocks JSON envelope `err.msg` (the only stdout when stdout is not a terminal) | the same line, if this envelope is counted as the runner output | the closed-tab piece is only `PbError: the element is not shown yet: a person would first click the "Two" Tab; in "click the "Inside tab" Button, ..."`. `failureText` keeps the first line. The string `settings({ reveal: { select: true } })` is absent from `raw/part1/fail.out` and from the envelope at the end of `fail-stream.out` | MISMATCH |

The full Playwright report `raw/part1/last-run.json` (the file the envelope names) stores the two-line message on `error.message`, including the Fix line.

### Cover, opacity, typo

First lines of `errors[0].msg` from run 1. Same text is in each `error-context.md`.

Element under a cover. Test 2962 ms, step 2599 ms. First three lines, same as the previous round:

```
TimeoutError: locator.click: Timeout 2000ms exceeded.
The composite: n3 (button "Covered") is covered by n4 (div): a person would wait for it to go, or close it first
Call log:
```

No `Fix:` line. The composite sentence is the explanation. matches the previous round.

Element with opacity 0.01. Test 2633 ms, step 2119 ms. The message is two lines:

```
PbError: the "Faint" Button is transparent (opacity 0.01): a person cannot see it to click it
Fix: wait for it to fade in, or act in full mode if the test means the hidden element
```

The first line matches the previous round. The previous round's record was that one line only. This record has the Fix line. matches the expectation that an error with a fix carries a `Fix:` line.

Typo in a name. Test 3116 ms, step 2796 ms. First three lines:

```
TimeoutError: locator.click: Timeout 1500ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^\s*Savee\s*$/u, includeHidden: false }).locator('pb={"op":"operand","o":{"k":"shown","v":"Savee","exact":false,"letters":false,"cs":true},"self":true}').or(getByRole('button', { includeHidden: false }).locator('pb={"op":"operand","o":{"k":"shown","v":"Savee","exact":true,"letters":false,"cs":true},"self":true}')).locator('pb={"op":"operand","o":{"k":"css","v":"*"},"self":true}').first()
```

No `Fix:` line. Later in the same message: `Did you mean "Save"? Nothing on the page is named "Savee".` That suggestion is also in the JSON envelope, because `failureText` keeps a `Did you mean` line. matches the previous shape (a suggestion, not a `Fix:` prefix).

## 2. The desktop viewer and the graft

No `notepad.exe` and no `Code.exe` were running before this part. Only the window this run launched was moved, and only by its pid.

### 2.1 Notepad on the left monitor

`notepad-nope.spec.ts`: `open the "Notepad" App`, move that pid, `click the "Nope" Button in the "Notepad" App` with `timeout: 1500`, then `close the App`. Node pid 8668, worker pid 77640, exit 1. CLI `ms` 11515. Test 9.6 s, record `ms` 9597. Folder `20261206-102836-7071`. Log `raw/part2/notepad-nope.out`.

Screens: primary `0,0 1920x1080`; left `bounds=-1920,3 1920x1080`. Notepad pid 9344, hwnd 17696808, title `Untitled - Notepad`. It opened at `(-1559, 90)`, size `1201x720`. The move put that hwnd at `(-1820, 83)` (left origin plus 100, 80) and left the size alone. `ok=True`. The process was gone after the test.

| Step | ms | Result |
| --- | --- | --- |
| open the "Notepad" App | 2264 | ok. `appOpened` 568 ms (`a new window of notepad`). The open phrase is 2259 ms |
| click the "Nope" Button | 6877 | FAIL. `PbError: nothing matches the "Nope" Button` |
| close the App | 39 | ok |

Expected: the step waits its 1.5 s before failing, instead of failing at once. The find uses the 1500 ms timeout. The recorded step is 6877 ms. The open event is `graft` `port` 62553 `args` false (on Windows every launch gets a port, for `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`, and the driver stores it). The failure capture then calls `settleGraft(5000)`, which returns at once only when there is no graft port. Notepad has a port and no web page, so that wait runs out. 1500 + 5000 + about 370 ms of snapshot is 6872 ms, the phrase time. The find did wait. The recorded step is not 1.5 s. MISMATCH on the step's recorded time.

Viewer `diagnosis/viewer-Notepad.html` (97,139 bytes), copied to `raw/part2/viewer-Notepad.html`. Screenshot `raw/part2/viewer-Notepad.png` (Playwright's own headless Chromium, not Dan's Chrome). Boxes read by `harness/viewer-check.mjs`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| box count | boxes are drawn | 43 | matches |
| editor | about `6,75` | `n2` textbox "Text editor" at `6,75`, `1189x607` | matches |
| File, Edit, View | drawn | `n14` File `10,42 41x32`; `n15` Edit `59,42 44x32`; `n16` View `111,42 50x32` | matches |
| Minimize, Maximize, Close | drawn | `n43` `1056,1 47x30`; `n44` `1103,1 46x30`; `n45` `1149,1 47x30` | matches |
| negative positions | none (window origin is not subtracted) | `negativeCount` 0. Window origin was `-1820,83` | matches |
| boxes on the controls | within a few pixels | the screenshot shows each of those boxes on its control | matches |

Clicking the File box set the panel to:

```
n14  menuitem "File"
level: visible
states: collapsed
```

### 2.2 VS Code

`vscode-nope.spec.ts`, its own process, throwaway `--user-data-dir` `C:\pb\gcc\scratch\vscode-user` and `--extensions-dir` `C:\pb\gcc\scratch\vscode-ext`. The factory passed `--remote-debugging-port` because `chromiumApp` is false for this `Code.exe` (the Electron files sit in a version folder, not beside the exe). No `Code.exe` was running before the launch, and none was running after. Node pid 37264, worker pid 69848, exit 1. CLI `ms` 10963. Test 9.0 s, record `ms` 8997. Folder `20261206-103103-5439`. DevTools port 65247. Log `raw/part2/vscode-nope.out`.

| Step | ms | Result |
| --- | --- | --- |
| open the "Code" App | 5869 | ok. `appOpened` 1798 ms (`its main window`). `chromiumApp false` |
| click the "Nope" Button | 2832 | FAIL |
| close the App | 45 | ok |

The failure:

```
PbError: nothing matches the "Nope" Button
Fix: did you mean "More"?
```

Expected: the failure waits for the web content (up to 5 s), and the outline lists grafted `w0…` nodes. The click phrase is 2827 ms: the 1500 ms find, then `settleGraft` returned as soon as the page was ready (the open had already taken 5.9 s), then the snapshot. The outline starts with grafted nodes (`w0n24` menuitem "File", `w0n27` "Edit", `w0n30` "Selection", `w0n33` "View", `w0n36` "Go"). matches.

Viewer `diagnosis/viewer-Code.html` (234,535 bytes), screenshot `raw/part2/viewer-Code.png`, boxes `raw/part2/viewer-Code.json`. The fresh profile shows the Welcome page in the editor. Image `1216x808`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| box count | boxes are drawn | 343 | matches |
| grafted | `w` refs over the editor | 121 boxes with a `w` ref | matches |
| negative positions | none | `negativeCount` 0 | matches |
| editor box on the editor | sits on the editor | `n85` textbox "Overview of how to get up to speed with your editor." at `56,70`, `852x708`, over the welcome editor. The screenshot shows the `w0` boxes on the welcome controls inside that area | matches |

Clicking the File box set the panel to:

```
w0n24  menuitem "File"
level: reachable
states: none
```

## 3. Desktop finds wait for the window

No settle was added in these specs. The hover timeout is the default 5000 ms. Notepad was not running before each of these runs. A failed test whose `close` never ran left a Notepad; those pids are in Cleanup.

### 3.1 Open, then hover File, five times

`hover-file.spec.ts`. Node pid 80372, worker for the fifth test pid 21784, exit 1. CLI `ms` 22114. Folder `20261206-103234-12f3`. Log `raw/part3/hover-file.out`.

| Run | open ms | hover File ms | close ms | Result |
| --- | --- | --- | --- | --- |
| 1 | 2246 | 59 | 31 | passed |
| 2 | 2369 | 53 | 29 | passed |
| 3 | 1375 | 86 | 34 | passed |
| 4 | 2069 | 54 | 28 | passed |
| 5 | 1262 | 10366 | not reached | FAIL `PbError: nothing matches the "File" Menu item` |

Expected: all five pass. 4 passed, 1 failed. MISMATCH.

The four that passed hovered File in 53 to 86 ms after the open. The fifth open returned in 1262 ms, and the hover then used the whole 5000 ms find. The recorded step is 10366 ms, the same 5000 ms find plus `settleGraft(5000)` seen in part 2.1. The outline at that failure was only the tab strip (`listbox`, the Untitled tab, Close Tab, Add New Tab), with no File menu. The test did not reach `close`. Notepad pid 48604 was still running and was stopped with `taskkill /PID 48604 /T /F`.

### 3.2 Letter case

`hover-case.spec.ts`. Two runs, because the first window never grew the editor.

First run, folder `20261206-103340-3301`. The failure viewer is `1189x33` (the menu strip only) and contains no text editor. The message is one line, with no Fix line:

```
PbError: nothing matches the "Text Editor" Textbox
```

The hover step was 10337 ms. The single-quote hover passed in 56 ms. Notepad pid 63788 was still running afterwards and was stopped with `taskkill /PID 63788 /T /F`. Against the expected Fix line, this run is a MISMATCH: the name was not in that short tree, so there was no case-only candidate.

Second run, after that Notepad was gone. Node pid 29760, exit 1. CLI `ms` from the log's test times: double-quote test 12.5 s, single-quote test 2.2 s. Folder `20261206-103537-843e`. Log `raw/part3/hover-case-2.out`.

| Step | ms | Result |
| --- | --- | --- |
| open, then hover `"Text Editor"` | open 1911, hover 10443 | FAIL |
| close | 39 | ok |
| open, then hover `'Text Editor'` | open 2094, hover 61 | passed |
| close | 32 | ok |

The failure message, also the record's `errors[0].msg`:

```
PbError: nothing matches the "Text Editor" Textbox
Fix: "Text editor" differs only in letter case: double quotes keep case, so write it as the app shows it, or in single quotes ('Text Editor') to ignore case
```

Expected that message, and the single-quote hover passes. matches. The recorded failing step is 10443 ms: the 5000 ms find, then `settleGraft(5000)`, then the snapshot. Notepad was not running after this run.

### 3.3 Cursor path

`hover-path.spec.ts`, no settle. The run with the sampler is folder `20261206-103805-09d3`. Node pid 66352, worker pid 35224, exit 0. CLI `ms` 4339. Test `ms` 2190. Log `raw/part3/hover-path.out`. Notepad was closed by the test.

| Step | ms | Result |
| --- | --- | --- |
| open the "Notepad" App | 1928 | ok |
| hover over the "File" Menu item | 89 | ok |
| hover over the "Edit" Menu item horizontally first | 42 | ok |
| hover over the "Text editor" Textbox vertically first | 40 | ok |
| close the App | 37 | ok |

Cursor sampled with `GetCursorPos` every 8 ms. The sampler that recorded this path was powershell pid 79488, stopped with `taskkill /PID 79488 /T /F`. Log `raw/part3/cursor.csv`. Two earlier samplers (pids 17404 and 35252) exited before a kill and did not keep this path; their buffered lines were lost because the log was not flushed. The script now flushes every point.

Screen pixels, changes only:

| t (ms from sampler start) | x | y | what |
| --- | --- | --- | --- |
| 6 | −958 | 469 | Where the cursor already was, on the editor, from the single-quote hover. |
| 13660 | −1528 | 148 | File. |
| 13706 | −1478 | 148 | Edit. y stayed 148. x increased by 50, along the menu row. |
| 13752 | −958 | 469 | Text editor. |

File and Edit match the previous round's points, including the same y. The editor matches the previous round's last point. The previous round also sampled a vertical-first corner at `(−1478, 469)` between Edit and the editor. This 8 ms log does not contain that corner: the next change after Edit is the editor, 46 ms later, inside the 40 ms hover step. A corner held for less than one sample would not appear.

## 4. The big page

Spec `harness/tests/big-page.spec.ts`: 20,000 rows, clicks of the 100th through the 1000th `Go` button, `test.setTimeout(180000)`, default step budget (800 ms). Each button sets `document.title` to `Row N`, and the spec asserts that title. Nothing else was running.

### 4.1 Default trace (`retain-on-failure`)

`node dist/cli/bin.js test big-page.spec.ts --stream` from `C:\pb\gcc\scratch\proj`. Node pid 36660, worker pid 80528, exit 0. CLI `ms` 33963. Playwright reported the test at 31.8 s and the run at 33.1 s. Record `playblocks-results/20261206-102423-3e4a`, test `ms` 31845. Page `http://127.0.0.1:56510/`. Log `raw/part4/big-page-trace.out`. Record `raw/part4/trace-on-record.json`.

| Step | ms | Title after the click | Verdict |
| --- | --- | --- | --- |
| go to the page | 1044 | | |
| click the 100th "Go" Button | 2919 | HIT Row 100 | matches |
| click the 200th "Go" Button | 2976 | HIT Row 200 | matches |
| click the 300th "Go" Button | 2876 | HIT Row 300 | matches |
| click the 400th "Go" Button | 2895 | HIT Row 400 | matches |
| click the 500th "Go" Button | 2878 | HIT Row 500 | matches |
| click the 600th "Go" Button | 2829 | HIT Row 600 | matches |
| click the 700th "Go" Button | 2856 | HIT Row 700 | matches |
| click the 800th "Go" Button | 2853 | HIT Row 800 | matches |
| click the 900th "Go" Button | 2902 | HIT Row 900 | matches |
| click the 1000th "Go" Button | 2949 | HIT Row 1000 | matches |
| test total | 31845 | | |

Expected: well under the previous round's 22 s per click (Linux about 5 s per click with tracing on). Got about 2.8 to 3.0 s per click. matches. Every click hit the row named in the sentence. matches.

### 4.2 The step-budget line

Expected, exactly once, in `.playblocks-events/*.jsonl`:

```
finding the element took N ms on this page, over the step budget of 800 ms: each element found is held for the rest of its step, and the next captures use the big-page recipe
```

The trace-on log is `test-results/.playblocks-events/364a970a30c78b5af855-2600e4a87c72328db7bd-0.jsonl` (6,804 bytes, copied to `raw/part4/trace-on-events.jsonl`). A search for `finding the element took` finds nothing. The record's `logs` array is `[]`. The same search of the trace-off log is also empty.

The click phrases stored `locator('pb={"pin":"p1"}')` through `p10`. A pin is taken when the find is over 500 ms (`PIN_AFTER_MS`) or the page has already been marked big. The budget line is written only when the find is over 800 ms, and that write is what marks the page. The pins with no budget line mean each find was over 500 ms and at or under 800 ms. The line is absent. MISMATCH. The budget was not lowered to force the line.

### 4.3 Trace off

The scratch project's `playwright.config.ts` was replaced with `harness/playwright.trace-off.config.ts` (`use: { trace: 'off' }`). Same spec, same command. Node pid 68888, worker pid 78744, exit 0. CLI `ms` 17930. Playwright: test 15.9 s, run 17.1 s. Record `20261206-102616-88a6`, test `ms` 15928. Page `http://127.0.0.1:56564/`. Log `raw/part4/big-page-trace-off.out`.

| Step | ms | Title after the click |
| --- | --- | --- |
| go to the page | 394 | |
| click the 100th "Go" Button | 1589 | HIT Row 100 |
| click the 200th "Go" Button | 1369 | HIT Row 200 |
| click the 300th "Go" Button | 1731 | HIT Row 300 |
| click the 400th "Go" Button | 1434 | HIT Row 400 |
| click the 500th "Go" Button | 1555 | HIT Row 500 |
| click the 600th "Go" Button | 1416 | HIT Row 600 |
| click the 700th "Go" Button | 1325 | HIT Row 700 |
| click the 800th "Go" Button | 1721 | HIT Row 800 |
| click the 900th "Go" Button | 1470 | HIT Row 900 |
| click the 1000th "Go" Button | 1543 | HIT Row 1000 |
| test total | 15928 | |

Expected without tracing: about 1.5 s per click. Got 1.3 to 1.7 s. matches. Every click hit the named row. matches.

### 4.4 Recipe snapshot times

`node --experimental-strip-types docs/review/grok-casita-retest-2-2026-12-06/recipe-time.mjs`. Node pid 21020, exit 0. Same 20,000-row page, `BrowserDriver.snapshot`. `htmlChars` 7421372, the same count as last round. Raw: `raw/recipe-time.json`.

| Recipe | Last round (ms) | This round (ms) |
| --- | --- | --- |
| light | 13036 | 979 |
| agent | 1611 | 1568 |
| step | 1333, 1341, 1358 | 1339, 1327, 1278 |
| big-page | 1295, 1361, 1291 | 1316, 1304, 1324 |
| failure | 1480, 1430, 1488 | 1410, 1443, 1423 |
| htmlChars | 7421372 | 7421372 |

`htmlChars` matches. Step, big-page, failure, and agent are within a few hundred milliseconds of last round. Light is 979 ms this round and was 13036 ms last round (that run's first snapshot). The step snapshot is still over its 800 ms budget (1278 to 1339 ms). That number is the whole snapshot. Section 4.2's missing line is the click's find, which stayed at or under 800 ms.

## 5. Real OS display scaling

Run as a second pass after this report (see the section appended below).

## Cleanup

Junctions removed with `rmdir` and no `/S`, so the targets stayed:

| Junction | Target |
| --- | --- |
| `C:\pb\gcc\scratch\proj\node_modules\playblocks` | `C:\pb\gcc\retest2\repo` |
| `C:\pb\gcc\scratch\proj\node_modules\@playwright\test` | `C:\pb\gcc\retest2\repo\node_modules\@playwright\test` |

`C:\pb\gcc\scratch` was then removed with `rd /s /q`. It is gone. `C:\pb\gcc\retest2\repo` is still there. Display scaling, the registry, and Windows Settings were not changed.

Stopped by pid:

| pid | what | how |
| --- | --- | --- |
| 48604 | Notepad left open by hover File run 5 (child of 52400) | `taskkill /PID 48604 /T /F` |
| 63788 | Notepad left open by the first case-hover run (child of 37428) | `taskkill /PID 63788 /T /F` |
| 79488 | cursor sampler (child of 31120) | `taskkill /PID 79488 /T /F` |

Already exited when a stop was tried: cursor samplers 17404 and 35252.

Closed by the test's own `close the App` (tasklist was empty afterwards): Notepad pid 9344 after part 2.1; the Notepads from the passing hover runs; the VS Code window from part 2.2 (its pid was not printed; `Code.exe` was absent after the test).

Every `node.exe` process from this run had already exited. A process list after cleanup shows no `notepad.exe`, no `Code.exe`, and no `node.exe`. Dan's Chrome was not started, moved, or stopped. No Playwright or PlayBlocks session process from this run is still running.
