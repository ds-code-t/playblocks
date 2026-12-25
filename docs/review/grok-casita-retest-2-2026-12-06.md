# Grok: Casita retest, round 3 (2026-12-06)

Tested commit: `7579d526c57def512938570af84104a917bdead8` ("Fix every issue from Grok's Casita retest", short `7579d52`).

Branch: `review/grok-casita-retest-2-2026-12-06`, created from `origin/main` at that commit. No PlayBlocks source was edited. Times are MST (UTC-7). Machine clock matches that zone.

Harness and raw output: `docs/review/grok-casita-retest-2-2026-12-06/`. Scratch for this run was `C:\pb\gcc\scratch` (deleted; this clone stays).

Part 5.125 (125%) and part 5.150 (150%) are appended below.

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

### 5.125 Real OS display scaling at 125%

Second pass on the same commit and branch. No PlayBlocks source was edited. Display scaling, the registry, and Windows Settings were not changed by this pass. `PLAYBLOCKS_DPI_AWARE` was unset, so the desktop helper ran its default path.

The orchestrator's check, from `C:\pb\gcc\scale\verified-125.txt`, in a fresh per-monitor-aware process:

```
perMonitorV2Aware=True
\\.\DISPLAY5 bounds=(0,0,1920x1080) effectiveDpi=120 scale=125% primary=True
\\.\DISPLAY6 bounds=(-1920,3,1920x1080) effectiveDpi=120 scale=125% primary=False
```

`C:\pb\gcc\scale\original-scale.json` records both monitors at `currentPct` 100. Frameworks were reinstalled with `npm i --prefix C:\pb\gcc\scratch\fw` (37 packages). `FW=C:\pb\gcc\scratch\fw\node_modules`. Raw files: `docs/review/grok-casita-retest-2-2026-12-06/raw/scale-125/`.

#### 0.1 Headless, unmodified

`node scripts/visibility-torture.mjs`. Node pid 27412, exit 0. Wall clock 23052 ms.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| tally | `exact 74, level only 0, wrong 0 of 74` | `exact 74, level only 0, wrong 0 of 74; reveals that worked 25 of 25` | matches |
| live state | `live state right 5 of 5` | `live state right 5 of 5` | matches |

```
capture 26 ms; angular: ok; page errors: none
```

Headless Chromium keeps its own viewport (`1280×720`) and does not follow the OS scale. The tally matches the 100% run. matches.

#### 0.1 Headed, OS scale

Copy: `docs/review/grok-casita-retest-2-2026-12-06/visibility-headed.mjs`. Same scoring and the same browser choice as the unmodified script (`channel=chrome`). Launch is `headless: false`, `viewport: null`, `--window-size=1280,800`, and no `deviceScaleFactor`. Every page, including the reveal pages, uses that viewport. Node pid 33120, exit 0. Wall clock 24083 ms. `browser.process()` did not return a pid. `browser.close()` ran, and a check afterwards found no Playwright Chrome.

```
PLACE dpr=1.25 screenX=10 screenY=10 outer=1282x802 inner=1267x707 screen=1536x864 avail=1536x816 availOrigin=0,0
capture 26 ms; angular: ok; page errors: none
exact 74, level only 0, wrong 0 of 74; reveals that worked 25 of 25
live state right 5 of 5
```

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `devicePixelRatio` | 1.25 | 1.25 | matches |
| screen | one of the two 125% monitors | primary `DISPLAY5`. CSS screen `1536×864` is `1920×1080 / 1.25`, origin `0,0`. The window opened at CSS `(10, 10)` | matches |
| tally | `exact 74, level only 0, wrong 0 of 74` | the same line as headless, reveals 25 of 25 | matches |
| rows that changed | report any | none | matches |

No row changed. The headed CSS viewport is `1267×707` inside an outer window of `1282×802`. The headless fixture is `1280×720`. The 13px difference does not cross a visibility boundary: the "below the fold" block is `margin-top: 1600px` (`.far` in the fixture), which is still below a 707px viewport, and the flex row at 1267px keeps the same cells on the first screen.

#### D.1 Notepad dump

No `notepad.exe` was running. `node scripts/composite-dump.ts --desktop notepad.exe --name notepad125 --out C:\pb\gcc\scratch\desktop`. Node pid 64660, exit 0. Wall clock 3609 ms.

```
C:\pb\gcc\scratch\desktop\desktop-notepad125.uia.json 548 ms (cache), providers loaded, OCR not available here
```

The dump's `close` returned and a Notepad process was still listed (pid 75000). It had no window left by the time the next step looked, and it was not killed. The snapshot was already written.

`new Snapshot(...)` on `desktop-notepad125.snapshot.json`. Viewport `1501×900`. The raw tree's window rect is `-1720, 123, 1501×900` (the left monitor; Notepad opened there by itself). `meta` is `title`, `app`, `capturedAt` only. `frame` is null. A walk of both JSON files found no key matching scale, dpi, or pixel ratio.

| Item | Expected | Got | Verdict |
| --- | --- | --- | --- |
| editor box | 100% was `6,75,1189,607` | `n2` textbox "Text editor" `8,93,1485,759` | MISMATCH against those numbers. `×1.25` is `7.5, 93.75, 1486.25, 758.75`, and the dump is within 1px of that |
| File box | 100% was `10,42,41,32` | `n14` menuitem "File" `13,52,52,40` | MISMATCH against those numbers. `×1.25` is `12.5, 52.5, 51.25, 40`, and the dump is within 1px of that |
| scale or dpi in `meta` / `frame` | the capture says 125% or 1.25 | no such field | MISMATCH |

The window's `1501×900` is `1201×720 × 1.25`, the size the 100% run's Notepad had. The boxes are physical pixels. The dump does not say so.

`evidence()`:

```
[
  {
    "ref": "n2",
    "role": "textbox",
    "name": "Text editor",
    "level": "visible",
    "box": { "x": 8, "y": 93, "w": 1485, "h": 759 },
    "evidence": {
      "ref": "n2",
      "role": "textbox",
      "name": "Text editor",
      "level": "visible",
      "claims": { "role": [{ "s": "uia", "v": "textbox" }], "name": [{ "s": "uia", "v": "Text editor" }] },
      "facts": [{ "fact": "box", "value": { "x": 8, "y": 93, "w": 1485, "h": 759 }, "s": "uia" }],
      "unknown": [
        "whether something covers it: no hit test here",
        "whether it is drawn: no screenshot in this capture (the pixels source can tell)"
      ]
    }
  },
  {
    "ref": "n14",
    "role": "menuitem",
    "name": "File",
    "level": "visible",
    "box": { "x": 13, "y": 52, "w": 52, "h": 40 },
    "evidence": {
      "ref": "n14",
      "role": "menuitem",
      "name": "File",
      "level": "visible",
      "claims": { "role": [{ "s": "uia", "v": "menuitem" }], "name": [{ "s": "uia", "v": "File" }] },
      "facts": [{ "fact": "box", "value": { "x": 13, "y": 52, "w": 52, "h": 40 }, "s": "uia" }],
      "unknown": [
        "whether something covers it: no hit test here",
        "whether it is drawn: no screenshot in this capture (the pixels source can tell)",
        "whether its text has ink: no colours from this source"
      ]
    }
  }
]
```

#### 2.1 Notepad on the left monitor, then the viewer

`notepad-nope.spec.ts` from `C:\pb\gcc\scratch\proj` (junctions as in the first pass). Node pid 51844, exit 1. CLI `ms` 11123. Wall clock 11537 ms. Test `ms` 9221. Record `playblocks-results/20261206-105422-ca23`, started 10:54:23 MST. The failure is the expected missing button:

```
PbError: nothing matches the "Nope" Button
```

| Step | ms | Result |
| --- | --- | --- |
| open the "Notepad" App | 1861 | ok. `appOpened` 375 ms (`a new window of notepad`). Graft `port` 56606 `args` false |
| click the "Nope" Button | 6901 | FAIL. The phrase is 6896 ms |
| close the App | 41 | ok. The phrase is 38 ms |

Expected: the find waits its 1.5 s. The recorded step is 6901 ms, the same 1500 ms find plus `settleGraft(5000)` as the 100% run. MISMATCH on the recorded time. The message matches.

The move script is not per-monitor aware. It saw the verified layout divided by 1.25, and it placed pid 30216, hwnd 32637356, `Untitled - Notepad`:

```
screen primary=True bounds=0,0 1536x864
screen primary=False bounds=-1536,2 1536x864
place x=-1436 y=82 pid=30216
hwnd=32637356 title=Untitled - Notepad before=-1376,98 1201x720 after=-1436,82 1201x720 ok=True
```

The origin is negative, so the window is on the left monitor. matches. `1201×720` in that process is the same window as the failure picture's `1501×900`.

Viewer `diagnosis/viewer-Notepad.html` opened in headed Chrome, channel `chrome`, `viewport: null`, throwaway profile `C:\pb\gcc\scratch\chrome-viewer`. Node pid 21528, exit 0. Wall clock 1670 ms. Chrome's own `devicePixelRatio` was 1.25, on the primary monitor (`screenX=10`, `screenY=10`, CSS screen `1536×864`). The picture and the stage are both `1501×900`, so a box pixel is an image pixel (`sx=1`). Chrome pids recorded and gone after `context.close()`: 27064, 81580, 68440, 78736, 67100, 13576, 48648, 26556.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| box count | boxes are drawn | 43 | matches |
| negative positions | none | 0 | matches |
| editor | on the editor | white page `8,94,1486×758` against box `8,93,1485×759` | matches, within 1px |
| Minimize, Maximize, Close | on the buttons | the glyphs are in the picture and the boxes frame them. Glyph centers are within 1px of the box centers horizontally (0, 0.1, 0.2) | matches |
| File, Edit, View, the formatting buttons, the status texts | on the controls, within a few pixels | the boxes are on the right strips (menu and toolbar at `y=52`, status at `y=852` to `862`). The picture has no glyph there | MISMATCH |

Clicking the File box set the panel to:

```
n14  menuitem "File"
level: visible
states: collapsed
```

The File box (`13,52,52×40`) has no pixel darker than luma 216.8. Edit and View are the same (minimum luma 217.1 and 216.6). "Line 1, Column 1", "0 characters", and "Plain text" are the same (minimum luma about 217). A scan of the menu band, `x=0–250` and `y=40–95`, found 29 pixels under luma 140, not a word. The labels are absent from the capture, so there is no glyph offset to measure. The tab icon and the caption buttons are in the picture. Screenshots: `raw/scale-125/viewer-stage-boxes.png`, `viewer-stage-plain.png`, `crop-native-top.png`, `crop-native-caption.png`, `crop-box-caption.png`.

#### Not run

| Item | Why |
| --- | --- |
| 150% | This pass is the 125% slice. The orchestrator sets the scale. |
| Part 0.2, parts 1, 2.2, 3, and 4 | Not part of this pass. |
| `PLAYBLOCKS_DPI_AWARE=1` | Left unset, so this is the default helper. |

#### Cleanup

Junctions removed with `rmdir` and no `/S`:

| Junction | Target |
| --- | --- |
| `C:\pb\gcc\scratch\proj\node_modules\playblocks` | `C:\pb\gcc\retest2\repo` |
| `C:\pb\gcc\scratch\proj\node_modules\@playwright\test` | `C:\pb\gcc\retest2\repo\node_modules\@playwright\test` |

`C:\pb\gcc\scratch` was then removed. `C:\pb\gcc\retest2` and `C:\pb\gcc\scale` were left in place. Display scaling was not changed.

| pid | what | how |
| --- | --- | --- |
| 27412 | headless torture | exited 0 |
| 33120 | headed torture | exited 0, after `browser.close()` |
| 64660 | composite dump | exited 0 |
| 75000 | Notepad left by the dump's close | already gone before a stop; no `taskkill` |
| 51844 | Notepad test | exited 1, the expected failure |
| 30216 | that test's Notepad (hwnd 32637356) | `close the App` reported ok. A later `taskkill /PID 30216` found the process already gone |
| 21528 | viewer Chrome | exited 0, after `context.close()` |
| 27064, 81580, 68440, 78736, 67100, 13576, 48648, 26556 | that Chrome's processes | gone after `context.close()` |

### 5.150 Real OS display scaling at 150%

Third pass on the same commit and branch. No PlayBlocks source was edited. Display scaling, the registry, and Windows Settings were not changed by this pass. `PLAYBLOCKS_DPI_AWARE` was unset, so the desktop helper ran its default path.

The orchestrator's check, from `C:\pb\gcc\scale\verified-150.txt`, in a fresh per-monitor-aware process:

```
perMonitorV2Aware=True
\\.\DISPLAY5 bounds=(0,0,1920x1080) effectiveDpi=144 scale=150% primary=True
\\.\DISPLAY6 bounds=(-1920,3,1920x1080) effectiveDpi=144 scale=150% primary=False
```

`C:\pb\gcc\scale\original-scale.json` still records both monitors at `currentPct` 100. Frameworks were reinstalled with `npm i --prefix C:\pb\gcc\scratch\fw` (37 packages, about 5 s). `FW=C:\pb\gcc\scratch\fw\node_modules`. Raw files: `docs/review/grok-casita-retest-2-2026-12-06/raw/scale-150/`. Every Node stderr in this pass was only the `NO_COLOR` / `FORCE_COLOR` warning from the setup section.

#### 0.1 Headless, unmodified

`node scripts/visibility-torture.mjs`. Node pid 8784, exit 0. Wall clock 24283 ms. Started 11:06:02 MST.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| tally | `exact 74, level only 0, wrong 0 of 74` | `exact 74, level only 0, wrong 0 of 74; reveals that worked 25 of 25` | matches |
| live state | `live state right 5 of 5` | `live state right 5 of 5` | matches |

```
capture 26 ms; angular: ok; page errors: none
```

Headless Chromium keeps its own viewport (`1280×720`) and does not follow the OS scale. The tally matches the 100% run and the 125% run. matches.

#### 0.1 Headed, OS scale

Same copy as the 125% pass: `docs/review/grok-casita-retest-2-2026-12-06/visibility-headed.mjs`. Launch is `headless: false`, `viewport: null`, `--window-size=1280,800`, and no `deviceScaleFactor`. Node pid 70640, exit 0. Wall clock 27344 ms. Started 11:06:37 MST. `browser.process()` did not return a pid (`BROWSER_PID=unknown`, `channel=chrome`). `browser.close()` ran. A chrome pid list taken before the launch and again after it was the same list, so no Chrome from this run remained. Dan's Chrome was not stopped.

```
PLACE dpr=1.5 screenX=10 screenY=10 outer=1280x740 inner=1266x645 screen=1280x720 avail=1280x672 availOrigin=0,0
capture 25 ms; angular: ok; page errors: none
exact 74, level only 0, wrong 0 of 74; reveals that worked 25 of 25
live state right 5 of 5
```

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `devicePixelRatio` | 1.5 | 1.5 | matches |
| screen | one of the two 150% monitors | primary `DISPLAY5`. CSS screen `1280×720` is `1920×1080 / 1.5`, origin `0,0`. The window opened at CSS `(10, 10)` | matches |
| tally | `exact 74, level only 0, wrong 0 of 74` | the same line as headless, reveals 25 of 25 | matches |
| rows that changed | report any | none. Every expect/got row is still `exact` | matches |

No visibility row changed. The headed CSS viewport is `1266×645` inside an outer window of `1280×740`. The request was `--window-size=1280,800`. The CSS screen is only `1280×720` (work area `1280×672`), so 800 does not fit. Chrome kept the width and used an outer height of 740, which is still 20px taller than the CSS screen (`screenY` 10 + 740 = 750). The page's inner height is 645, 75px shorter than the headless `720`, and the inner width is 14px narrower than `1280`.

That difference does not cross a visibility boundary. The "below the fold" block is `margin-top: 1600px` (`.far` in the fixture), which is still below a 645px viewport, and the flex rows that are classified `visible` still fit at 1266px wide. The three controls that needed a second reveal round (V42 React height-0, V52 Angular expansion panel, V53 Angular tab) are still classified `exact` with the same step (`expand`, `expand`, `tab`). Headless finished each of those in one round. The extra round is the reveal loop, not a different row.

#### D.1 Notepad dump

No `notepad.exe` was running. `node scripts/composite-dump.ts --desktop notepad.exe --name notepad150 --out C:\pb\gcc\scratch\desktop`. Node pid 61248, exit 0. Wall clock 4139 ms. Started 11:07:41 MST.

```
C:\pb\gcc\scratch\desktop\desktop-notepad150.uia.json 366 ms (cache), providers loaded, OCR not available here
```

A process list after the dump showed no `notepad.exe`. The dump's `close` had already removed it. No `taskkill`. The snapshot was written. `capturedAt` is `2026-12-06T18:07:45.788Z` (11:07:45 MST).

`new Snapshot(...)` on `desktop-notepad150.snapshot.json` (node pid 82160, exit 0). Viewport `1802×1008`. The raw tree's window rect is `-1801, 3, 1802×1008` (the left monitor, top at the monitor's y=3; Notepad opened there by itself). `meta` is `title`, `app`, `capturedAt` only. `frame` is null. A walk of both JSON files found no key matching scale, dpi, or pixel ratio.

| Item | Expected | Got | Verdict |
| --- | --- | --- | --- |
| editor box | 100% was `6,75,1189,607` | `n2` textbox "Text editor" `9,112,1784,839` | MISMATCH against those numbers. `×1.5` is `9, 112.5, 1783.5, 910.5`. x, y, and w are within 1px. h is 71.5px short of that |
| File box | 100% was `10,42,41,32` | `n14` menuitem "File" `15,62,62,48` | MISMATCH against those numbers. `×1.5` is `15, 63, 61.5, 48`, and the dump is within 1px of that |
| scale or dpi in `meta` / `frame` | the capture says 150% or 1.5 | no such field | MISMATCH |

The window's `1802×1008` is not `1201×720 × 1.5` (`1801.5×1080`). The width is within 1px. The height is 72px short. 72px is the taskbar at this scale: the primary work area in the headed page was `672` CSS pixels, and `48 × 1.5 = 72`. The window opened at the top of the left monitor and was shortened to the work area instead of growing to `1080`. The editor then fills that shorter window. At 100% the non-editor chrome was `720 − 607 = 113` px. `113 × 1.5 = 169.5`, and `1008 − 839 = 169`. The editor height matches that, within 1px. It does not match a pure `×1.5` of the 100% editor height. The File menu is in the chrome and is not affected by the shorter window. The boxes are physical pixels. The dump does not say so.

`evidence()`:

```
[
  {
    "ref": "n2",
    "role": "textbox",
    "name": "Text editor",
    "level": "visible",
    "box": { "x": 9, "y": 112, "w": 1784, "h": 839 },
    "evidence": {
      "ref": "n2",
      "role": "textbox",
      "name": "Text editor",
      "level": "visible",
      "claims": { "role": [{ "s": "uia", "v": "textbox" }], "name": [{ "s": "uia", "v": "Text editor" }] },
      "facts": [{ "fact": "box", "value": { "x": 9, "y": 112, "w": 1784, "h": 839 }, "s": "uia" }],
      "unknown": [
        "whether something covers it: no hit test here",
        "whether it is drawn: no screenshot in this capture (the pixels source can tell)"
      ]
    }
  },
  {
    "ref": "n14",
    "role": "menuitem",
    "name": "File",
    "level": "visible",
    "box": { "x": 15, "y": 62, "w": 62, "h": 48 },
    "evidence": {
      "ref": "n14",
      "role": "menuitem",
      "name": "File",
      "level": "visible",
      "claims": { "role": [{ "s": "uia", "v": "menuitem" }], "name": [{ "s": "uia", "v": "File" }] },
      "facts": [{ "fact": "box", "value": { "x": 15, "y": 62, "w": 62, "h": 48 }, "s": "uia" }],
      "unknown": [
        "whether something covers it: no hit test here",
        "whether it is drawn: no screenshot in this capture (the pixels source can tell)",
        "whether its text has ink: no colours from this source"
      ]
    }
  }
]
```

#### 2.1 Notepad on the left monitor, then the viewer

`notepad-nope.spec.ts` from `C:\pb\gcc\scratch\proj` (junctions as in the first pass). Node pid 82516, exit 1. CLI `ms` 11213. Wall clock 12223 ms. Started 11:08:21 MST. Test `ms` 9364. Record `playblocks-results/20261206-110823-1cf5`, started 11:08:23 MST (`2026-12-06T18:08:23.944Z`). The failure is the expected missing button:

```
PbError: nothing matches the "Nope" Button
```

| Step | ms | Result |
| --- | --- | --- |
| open the "Notepad" App | 2286 | ok. `appOpened` 257 ms (`a new window of notepad`). The phrase is 2281 ms. Graft `port` 62457 `args` false |
| click the "Nope" Button | 6623 | FAIL. The phrase is 6620 ms |
| close the App | 38 | ok. The phrase is 37 ms |

Expected: the find waits its 1.5 s. The recorded step is 6623 ms, the same 1500 ms find plus `settleGraft(5000)` as the 100% run (here the snapshot after the graft wait is about 120 ms, so the phrase is 6620 rather than about 6870). MISMATCH on the recorded time. The message matches.

The move script is not per-monitor aware. It saw the verified layout divided by 1.5, and it placed pid 58036, hwnd 15336862, `Untitled - Notepad`:

```
screen primary=True bounds=0,0 1280x720
screen primary=False bounds=-1280,2 1280x720
place x=-1180 y=82 pid=58036
hwnd=15336862 title=Untitled - Notepad before=-1201,2 1202x672 after=-1180,82 1202x672 ok=True
```

The origin is negative, so the window is on the left monitor. matches. `1202×672` in that process times 1.5 is `1803×1008`, the failure picture's size. The same conversion puts the window at about `(-1770, 123)`. The left monitor runs from y=3 to y=1083, so a 1008px window starting at y=123 ends at y=1131, 48px past the screen. The picture's last 48 rows (y=960–1007) are black. That lines up.

Viewer `diagnosis/viewer-Notepad.html` opened in headed Chrome, channel `chrome`, `viewport: null`, throwaway profile `C:\pb\gcc\scratch\chrome-viewer`. Node pid 71540, exit 0. Wall clock 2102 ms. Started 11:09:53 MST. Chrome's own `devicePixelRatio` was 1.5, on the primary monitor (`screenX=10`, `screenY=10`, CSS screen `1280×720`). The picture and the stage are both `1803×1008`, so a box pixel is an image pixel (`sx=1`). Chrome pids recorded and gone after `context.close()`: 12604, 19024, 56184, 47784, 4152, 37664, 71636, 31004.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| box count | boxes are drawn | 43 | matches |
| negative positions | none | 0 | matches |
| editor, top and left | on the light page | light page (pixels above 248 on each channel) `10,112,1784×834` against box `9,112,1785×839` | matches, within 1px on x, y, and w, and about 7px on the bottom of that light region |
| editor, bottom | on the editor | the box continues to y=951. Taskbar icons occupy y=894–953, so the last 57px of the box is the taskbar in the picture | MISMATCH, about 57px of the box is covered |
| Minimize, Maximize, Close | on the buttons | the glyphs are in the picture and inside the boxes. Centers are within 1px (minimize dx about 0.5, maximize and close within 1px) | matches |
| system icon | on the icon | dark glyph (luma under 140, 126 pixels) is `16×24` at `36,26`. The box is `11,11,33×33`. The glyph center is 16px right and 10px below the box center, and the glyph runs 8px past the box's right edge and 6px past its bottom | MISMATCH |
| File, Edit, View, the formatting buttons, the tab title, the status texts | on the controls, within a few pixels | menu and toolbar boxes are on the y=62 strip, and the "Untitled" text box is at `94,26`. Those rectangles are flat (minimum luma 216.0 to 217.4, no pixel under 200). The status text boxes start at y=963, and every pixel in them is luma 0 | MISMATCH |

Clicking the File box set the panel to:

```
n14  menuitem "File"
level: visible
states: collapsed
```

The File box (`15,62,62×48`) has no pixel darker than luma 217.1. Edit is 216.6 and View is 216.5. Headings, Bold, and Italic are about 216.3. "Untitled" is 216.6. A scan of the menu band, `x=0–260` and `y=40–115`, found 59 pixels under luma 140, and the darkest of those is luma 87.6 at `(38, 48)`, which is the bottom of the system icon, not a word. The labels are absent from the capture, so there is no glyph offset to measure for File, Edit, or View. "Line 1, Column 1", "0 characters", "Zoom", "Windows (CRLF)", and "UTF-8" are entirely inside the black band that starts at y=960 (their boxes start at y=963, 3px into that band). "Plain text" (`470,951,93×48`) spans the last of the light rows and the black. The status text is not in the picture. The caption glyphs and the system icon are in the picture. The icon is the one that is shifted, by the amounts above. Screenshots: `raw/scale-150/viewer-stage-boxes.png`, `viewer-stage-plain.png`, `notepad-capture.png`, `crop-top.png`, `crop-caption.png`, `crop-status.png`, `crop-editor.png`.

#### Not run

| Item | Why |
| --- | --- |
| 125% | Already recorded in part 5.125. The orchestrator had moved the scale to 150% before this pass. |
| Part 0.2, parts 1, 2.2, 3, and 4 | Not part of this pass. |
| `PLAYBLOCKS_DPI_AWARE=1` | Left unset, so this is the default helper. |

#### Cleanup

Junctions removed with `rmdir` and no `/S`:

| Junction | Target |
| --- | --- |
| `C:\pb\gcc\scratch\proj\node_modules\playblocks` | `C:\pb\gcc\retest2\repo` |
| `C:\pb\gcc\scratch\proj\node_modules\@playwright\test` | `C:\pb\gcc\retest2\repo\node_modules\@playwright\test` |

Both targets were still present after the `rmdir`. `C:\pb\gcc\scratch` was then removed. `C:\pb\gcc\retest2` and `C:\pb\gcc\scale` were left in place. Display scaling was not changed.

| pid | what | how |
| --- | --- | --- |
| 33004, 66104 | npm installing the frameworks | exited with the install (exit 0) |
| 8784 | headless torture | exited 0 |
| 70640 | headed torture | exited 0, after `browser.close()`. No Chrome pid was added by the run |
| 61248 | composite dump | exited 0 |
| not printed | Notepad launched by the dump | already gone before a process list; no `taskkill` |
| 82160 | `evidence()` reader | exited 0 |
| 82516 | Notepad test | exited 1, the expected failure |
| 58036 | that test's Notepad (hwnd 15336862) | `close the App` reported ok. A later process list had no `notepad.exe` |
| 71540 | viewer Chrome | exited 0, after `context.close()` |
| 12604, 19024, 56184, 47784, 4152, 37664, 71636, 31004 | that Chrome's processes | gone after `context.close()` |


## Cleanup

Junctions removed with `rmdir` and no `/S`, so the targets stayed:

| Junction | Target |
| --- | --- |
| `C:\pb\gcc\scratch\proj\node_modules\playblocks` | `C:\pb\gcc\retest2\repo` |
| `C:\pb\gcc\scratch\proj\node_modules\@playwright\test` | `C:\pb\gcc\retest2\repo\node_modules\@playwright\test` |

`C:\pb\gcc\scratch` was then removed with `rd /s /q`. It is gone. `C:\pb\gcc\retest2\repo` is still there. Display scaling, the registry, and Windows Settings were not changed. Parts 5.125 and 5.150 each recreated that scratch folder and removed it again; their process lists are in those sections.

Stopped by pid:

| pid | what | how |
| --- | --- | --- |
| 48604 | Notepad left open by hover File run 5 (child of 52400) | `taskkill /PID 48604 /T /F` |
| 63788 | Notepad left open by the first case-hover run (child of 37428) | `taskkill /PID 63788 /T /F` |
| 79488 | cursor sampler (child of 31120) | `taskkill /PID 79488 /T /F` |

Already exited when a stop was tried: cursor samplers 17404 and 35252.

Closed by the test's own `close the App` (tasklist was empty afterwards): Notepad pid 9344 after part 2.1; the Notepads from the passing hover runs; the VS Code window from part 2.2 (its pid was not printed; `Code.exe` was absent after the test).

Every `node.exe` process from this run had already exited. A process list after cleanup shows no `notepad.exe`, no `Code.exe`, and no `node.exe`. Dan's Chrome was not started, moved, or stopped. No Playwright or PlayBlocks session process from this run is still running.
