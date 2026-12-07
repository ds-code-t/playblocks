# Grok: Casita retest, round 5 (2026-12-07)

Tested commit: `ff55f8fe207e88698a6eebbcf388b9a15b51094f` ("Board: chat followup-1206 ends", short `ff55f8f`).

Branch: `review/grok-casita-retest-5-2026-12-07`, created from `origin/main` at that commit. Before the first push, `origin/main` had moved by two docs-only commits (`80fb7c0`, `58c1044`). This branch was rebased onto `58c1044`. Before the B5 push, `origin/main` moved again to `e2a28d2` (a board note and research scripts). Replaying the already pushed review commits was not a fast-forward, which the push hook rejects. Commit `56815d5` takes in that main tip. Before the closing push, `origin/main` moved to `6e476f9` (four research commits, only `docs/research/element-type-catalog.md`). The closing commit takes that tip in. Before the host-exit note was pushed, `origin/main` moved to `2b2f07b` (only `docs/research/icon-libraries-and-platforms.md`). That tip is taken in with the host-exit note. The tested code is still `ff55f8f`. No PlayBlocks source was edited. Times are MST (UTC-7). The machine clock is that zone.

Before the 125% push, `origin/main` moved from `2b2f07b` to `cd12cb3` (open-items notes and coverage-report docs). Those files do not overlap this review. Replaying the already pushed review commits onto that tip is not a fast-forward, which the remote rejects, so the tip's three files are taken in as their own docs commit. The tested code is still `ff55f8f`.

Before the 150% push, `origin/main` moved from `cd12cb3` to `8be7378` (open-items notes, board claims for two lock batches, `docs/design.md`, `docs/review/gaps.md`, and `AGENTS.md`). Those files do not overlap this review. Replaying the already pushed review commits onto that tip is not a fast-forward, which the remote rejects, so the tip's six files are taken in as their own docs commit. The tested code is still `ff55f8f`.

The board was read (`docs/board/README.md`, `docs/open-items.md`). `scripts/board.mjs` was not run and nothing was written on `main`, because this review branch may not push `main`.

Display scaling was not changed during the 100% pass. The 125% and 150% passes are under "125% and 150%". The orchestrator set each scale and restores 100%.

Raw output: `docs/review/grok-casita-retest-5-2026-12-07/`. Scratch for the run is `C:\pb\gcc\scratch5` (removed at the end; this clone stays).

## Summary

| # | Check | Verdict |
| --- | --- | --- |
| A1 | Fix line on cover and typo | not fixed |
| A2 | Run-log error line repeats the Fix sentence | not fixed |
| A3 | `playblocks snapshot` with no subcommand | not fixed |
| A4 | `frame.scale` and the system icon | 100%: works (scale 1, icon 6 px right and 2 px bottom). 125%: scale 1 matches the docs; icon mark 8 px right and 2 px bottom. 150%: scale 1 matches the docs (dpi 144, system-aware); icon mark 10 px right and 2 px bottom. With `PLAYBLOCKS_DPI_AWARE=1`, dpiAware is `per-monitor` and scale stays 1 |
| A5 | Timeout, hover File 5 of 5, held-finds line | works |
| B1 | No Playwright defaults, setting labels, single-test export | partly fixed |
| B2 | Part-of-screen pictures and the picture switches | partly fixed |
| B3 | `log cut` | works |
| B4 | Picture library | partly fixed |
| B5 | One timeline per test | works |
| B6 | Workbench flipbook | partly fixed |
| B7 | Clips, completeCopy, frozen pages | partly fixed |
| B8 | Settings blocks and ReportPortal | partly fixed |
| B9 | Remote machines, localhost only | partly fixed |
| B10 | pictureReach | partly fixed |
| B11 | Efficiency trial | works |
| B12 | Windows e2e | new failure |

B rows are filled in as those parts finish.

## Set-up

Node `v22.18.0`, npm `11.4.2`.

| Command | Exit | Time (MST) | Expected | Got | Verdict |
| --- | --- | --- | --- | --- | --- |
| `npm ci` | 0 | finished by 23:17 (log stamp); tool duration 4.10 s | install from the lockfile | `added 238 packages, and audited 239 packages in 4s` | matches |
| `npm run build` | 0 | finished by 23:17 (log stamp); tool duration 6.65 s | `tsc` and asset copy | `tsc -p tsconfig.build.json && node scripts/copy-assets.ts` completed | matches |
| `npx playwright install chromium` | 0 | before 23:19 | Chromium available | exit 0, no download lines | matches |

`npm ci` warnings, quoted:

```
(node:47912) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
npm warn EBADENGINE Unsupported engine {
npm warn EBADENGINE   package: 'lighthouse@13.7.0',
npm warn EBADENGINE   required: { node: '>=22.19' },
npm warn EBADENGINE   current: { node: 'v22.18.0', npm: '11.4.2' }
npm warn EBADENGINE }
npm warn deprecated axios-retry@4.5.0: axios-retry is no longer maintained. See https://github.com/softonic/axios-retry for alternatives.
1 critical severity vulnerability
```

The same `NO_COLOR` warning is on `npm run build` and on every later `node` process. It is the shell's `NO_COLOR` plus `FORCE_COLOR`, not a PlayBlocks message.

Display, `GetDpiForMonitor` effective DPI (`raw/part1/dpi.txt`):

```
screen primary=True device=\\.\DISPLAY5 bounds=0,0 1920x1080 work=0,0 1920x1032 dpi=96x96 rc=0
screen primary=False device=\\.\DISPLAY6 bounds=-1920,3 1920x1080 work=-1920,3 1920x1032 dpi=96x96 rc=0
```

Both monitors are 96 dpi, which is 100%. The scale was not changed.

Fail project: `C:\pb\gcc\scratch5\fail`. `node_modules/playblocks` is a junction to this repo. `node_modules/@playwright/test` is a junction to this repo's Playwright. Specs are the round 4 harness (`harness/`). The VS Code program path in that harness was a local user directory; it is redacted in the committed copy and that spec was not run. Commands are `node C:\pb\gcc\r5\repo\dist\cli\bin.js ...` with stdout and stderr piped to files.

## A1. Fix line on cover and typo

Command, cwd `C:\pb\gcc\scratch5\fail`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test explain.spec.ts
```

Node pid 82596. Exit 1. Wall clock 24713 ms. Started 23:19:21.983, ended 23:19:46.696. Envelope `ms` 24177. Launch `playblocks-results/20261206-231924-9d4b`. Stdout: `raw/a1/stdout.txt`.

The whole stdout:

```
{"ok":false,"op":"test","ms":24177,"err":{"code":"E_ASSERT","msg":"6 failed, 0 passed: explain.spec.ts:34 element under a cover: TimeoutError: locator.click: Timeout 2000ms exceeded.; in \"click the \"Covered\" Button\"; explain.spec.ts:42 element in a closed tab: PbError: the element is not shown yet: a person would first click the \"Two\" Tab; Fix: say it in the test (\"click the \"Two\" Tab\"), or let steps do it: settings({ reveal: { select: true } }); in \"click the \"Inside tab\" Button, then ensure the \"Inside tab\" Button has text \"nope\"\"; explain.spec.ts:60 element with opacity 0.01: PbError: the \"Faint\" Button is transparent (opacity 0.01): a person cannot see it to click it; Fix: wait for it to fade in, or act in full mode if the test means the hidden element; in \"click the \"Faint\" Button, then ensure the \"Faint\" Button has text \"nope\"\"; explain.spec.ts:68 typo in a name: TimeoutError: locator.click: Timeout 1500ms exceeded.; Did you mean \"Save\"? Nothing on the page is named \"Savee\".; in \"click the \"Savee\" Button\"; explain.spec.ts:74 cross-origin iframe with a typed value and a password: TimeoutError: locator.click: Timeout 1500ms exceeded.; in \"click the \"Not there\" Button\"","retry":false,"fix":"full report: C:\\pb\\gcc\\scratch5\\fail\\.playblocks\\last-run.json"}}
```

Closed tab, `errors[0].msg` (`raw/a1/closed-tab-errors0-msg.txt`) and the error-context Error details:

```
PbError: the element is not shown yet: a person would first click the "Two" Tab
Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })
```

Opacity 0.01, `errors[0].msg` and the error-context Error details:

```
PbError: the "Faint" Button is transparent (opacity 0.01): a person cannot see it to click it
Fix: wait for it to fade in, or act in full mode if the test means the hidden element
```

Cover, `errors[0].msg` (942 bytes, `raw/a1/cover-errors0-msg.txt`). The start:

```
TimeoutError: locator.click: Timeout 2000ms exceeded.
The composite: n3 (button "Covered") is covered by n4 (div): a person would wait for it to go, or close it first
```

The error-context Error details are the same two lines, then the Playwright call log. There is no `Fix:` line in the envelope, in `errors[0].msg`, or in `error-context.md`.

Typo, `errors[0].msg` (`raw/a1/typo-errors0-msg.txt`) and the error-context Error details:

```
TimeoutError: locator.click: Timeout 1500ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^\s*Savee\s*$/u, includeHidden: false })...

Did you mean "Save"? Nothing on the page is named "Savee".
```

The envelope has `Did you mean "Save"? Nothing on the page is named "Savee".` There is no `Fix:` line in the envelope, in `errors[0].msg`, or in `error-context.md`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| cover, `Fix:` in envelope, `errors[0].msg`, and error-context | a `Fix:` line in all three | composite sentence only, no `Fix:` | MISMATCH |
| typo, `Fix:` in the same three places | a `Fix:` line in all three | `Did you mean "Save"?` only, no `Fix:` | MISMATCH |
| closed tab and opacity still carry `Fix:` | those two sentences | both present in the envelope, the record, and error-context | matches |

Same shape as round 4. Verdict: not fixed.

## A2. The run log's error line repeats the Fix sentence

### Text Editor, three fresh Notepads

Command, cwd `C:\pb\gcc\scratch5\fail`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/hover-case-5.spec.ts --grep "\([123]\)"
```

Node pid 21240. Exit 1. Wall clock 26018 ms. Started 23:20:45.268, ended 23:21:11.286. Envelope `ms` 25510. Launch `20261206-232046-3d79`. Stdout: `raw/a2/hover-stdout.txt`.

The envelope has the Fix sentence on all three failures:

```
Fix: "Text editor" differs only in letter case: double quotes keep case, so write it as the app shows it, or in single quotes ('Text Editor') to ignore case
```

Each `log.jsonl` error entry does not. Quoted, one per run:

```
{"id":16,"t":7192,"k":"error","lvl":"error","p":3,"msg":"PbError: nothing matches the \"Text Editor\" Textbox","sig":"66f4c270","tpl":"T9"}
{"id":16,"t":6942,"k":"error","lvl":"error","p":3,"msg":"PbError: nothing matches the \"Text Editor\" Textbox","sig":"66f4c270","tpl":"T9"}
{"id":16,"t":6901,"k":"error","lvl":"error","p":3,"msg":"PbError: nothing matches the \"Text Editor\" Textbox","sig":"66f4c270","tpl":"T9"}
```

The three `.playblocks-events/*.jsonl` files for this launch (2,369 bytes each) have a failed phrase and no error message:

```
{"type":"phrase","phrase":"hover over the \"Text Editor\" Textbox","status":"failed","ms":4975,...}
```

`findstr` for `Fix:` and `"type":"error"` in those files exited 1 (no match). Those event files also contain a machine name and a local program path, so they are not committed.

### Closed tab (the A1 run)

`log.jsonl` of `element-in-a-closed-tab-31ed75df-r0`, the only error entry:

```
{"id":12,"t":578,"k":"error","lvl":"error","p":2,"msg":"PbError: the element is not shown yet: a person would first click the \"Two\" Tab","sig":"42616740","tpl":"T11"}
```

The record's `errors[0].msg` for that test is 187 bytes and does contain the `Fix:` line (A1). The log entry does not.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| Text Editor error entry includes the `Fix:` sentence | the case sentence | `msg` is only `PbError: nothing matches the "Text Editor" Textbox` | MISMATCH |
| closed-tab error entry includes the `Fix:` sentence | the tab sentence | `msg` stops at `click the "Two" Tab` | MISMATCH |

`src/records/entries.ts` clips an error message to 160 characters after collapsing whitespace. The closed-tab message is 187 bytes, so a 160-character clip would still have started the `Fix:` sentence. The stored log line is only the first sentence, with no ellipsis, so the log writer is not using the full `errors[0].msg`. Verdict: not fixed.

## A3. `playblocks snapshot` with no subcommand

`host serve` cwd `C:\pb\gcc\scratch5\host`, node pid 57660, listening on `127.0.0.1` port 52872 (from `.playblocks/host.json`; the token is not recorded). Then:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js session start --app notepad.exe
```

Node pid 7956. Exit 0. Wall 1312 ms. 23:22:54.844–23:22:56.156. Envelope `ms` 1080.

```
{"ok":true,"op":"session.start","ms":1080,"items":[{"session":"s1","kind":"desktop"}]}
```

`snapshot` with no subcommand. Node pid 39612. Exit 1. Wall 540 ms. 23:23:02.059–23:23:02.599. Envelope `ms` 0. `raw/a3/snapshot-stdout.txt`:

```
{"ok":false,"op":"snapshot","ms":0,"err":{"code":"E_UNKNOWN_OP","msg":"unknown operation \"snapshot\"","retry":false,"fix":"list operations with: playblocks ops","candidates":["snapshot.viewer","snapshot.query","snapshot.outline","snapshot.at","snapshot.node","snapshot.evidence","snapshot.replay"]}}
```

`snap`. Node pid 72524. Exit 0. Wall 495 ms. 23:23:07.490–23:23:07.985. Envelope `ms` 276. `raw/a3/snap-stdout.txt`:

```
{"ok":true,"op":"snap","ms":276,"items":[{"title":"Untitled - Notepad","file":".playblocks\\snapshots\\s1-1.json","visible":45,"reachable":0},"# Untitled - Notepad","n2 textbox \"Text editor\"", ...]}
```

`playblocks ops --all` (node pid 74508, exit 0, 23:25:52.275–23:25:52.850, 256 operations) lists `snap` and the `snapshot.*` operations, and does not list an operation named `snapshot`. `raw/a3/ops-snap.txt`:

```
snap  Snapshot the session: compact outline (human mode: visible and reachable only)
snapshot.at  What is at a point of a saved snapshot: ...
snapshot.viewer  Write the viewer for a stored snapshot: ...
```

`guide/workbench.md` line 19: `snap` saves each snapshot; `snapshot_query`, `snapshot_outline`, `snapshot_node` and `snapshot_replay` work on saved ones. Line 6: `snapshot viewer <snapshot.json>` writes the picture. The guide does not say that bare `snapshot` is an alias of `snap`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `snapshot` writes the JSON or is an alias of `snap` | a snapshot file, or an accepted alias | `E_UNKNOWN_OP`, same as round 4 | MISMATCH |
| `snap` writes the snapshot JSON | a file path in the envelope | `.playblocks\snapshots\s1-1.json` | matches |

The CLI matches the guide and `playblocks ops`. The prompt's bare `snapshot` is the thing that disagrees. Verdict: not fixed as an alias; the docs and the CLI agree, and the prompt is wrong.

## A4. `frame.scale` and the system icon at 100%

Same session. `screenshot` to `window.png`. Node pid 61596. Exit 0. Wall 234 ms. 23:23:30.939–23:23:31.173. Envelope `ms` 30.

```
{"ok":true,"op":"screenshot","ms":30,"items":[{"file":"window.png","bytes":23146}]}
```

`snapshot viewer .playblocks\snapshots\s1-1.json`. Node pid 30208. Exit 0. Wall 656 ms. 23:24:15.037–23:24:15.693. Envelope `ms` 117.

```
{"ok":true,"op":"snapshot.viewer","ms":117,"items":[{"file":"...\\viewer.html","picture":false}]}
```

The viewer HTML says `No picture was kept with this snapshot.` The desktop `snapshot()` in `src/driver-windows/driver.ts` does not set `file.screenshot`, and `snap` writes that file as-is. The separate `screenshot` file is the window picture (`raw/a4/window.png`).

From `s1-1.json` (12,301 bytes; no user path or machine name), recorded in `raw/a4/fields.txt` before `session stop` deleted the snapshots:

```
meta {"title":"Untitled - Notepad","app":"notepad.exe","capturedAt":"2026-12-07T06:23:07.849Z","dpi":96,"dpiAware":"system"}
frame {"scroll":{"x":0,"y":0},"origin":{"x":-1790,"y":133},"scale":1,"screen":{"x":-1920,"y":3,"w":1920,"h":1032},"treeAt":1796624587699}
viewport {"width":1202,"height":672}
```

`n42` menuitem "System" (the system menu icon) box `8,8,22,22`. The PNG is 1202×672, the same as the viewport. The window origin is on the left monitor (`x=-1790`), and `frame.screen` is that monitor's work area (`-1920,3` 1920×1032), which matches `dpi.txt`.

Blue pixels of the icon mark (B > R+30, B > G+10, B > 80) inside a 30 px pad of that box: 162 pixels, 69 inside the box. Bounds `x=24 y=18 w=12 h=14`. The mark runs 6 px past the right of the box and 2 px past the bottom. A row map of that corner shows the blue block on the right of the 22×22 box and the two rows under it. Picture: `raw/a4/window.png`.

What the docs say `frame.scale` means. `guide/` does not define it. The code comment in `src/driver-windows/driver.ts` (lines 40–42) does:

```
device pixels per box unit is the window's DPI over 96 for an unaware helper (its boxes are scaled), the DPI over the
system DPI for a system-aware one, and 1 for a per-monitor aware one (its boxes are real pixels).
```

Judgment call 115 in `docs/review/judgment-calls-clean-sheet.md`:

```
frame.scale is the window's DPI over 96 for the default (DPI-unaware) helper, over the system DPI for a system-aware one, and 1 for a per-monitor aware one (PLAYBLOCKS_DPI_AWARE=1); meta.dpiAware names which. frame.screen is the work area (no taskbar) of the window's monitor, in the boxes' pixels.
```

This run's helper is system-aware (`meta.dpiAware` is `system`) and `meta.dpi` is 96, so `frame.scale` 1 matches that definition at 100%. The round 4 question (scale 1 at 125% and 150%, where 1.25 and 1.5 were expected) is the same definition: a system-aware helper divides by the system DPI, which follows the monitor, so the scale stays 1. The 100% pass did not change the display scale. The 125% measurements are under "125% and 150%".

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `frame.scale`, `meta.dpi`, `meta.dpiAware`, `frame.screen` at 100% | present; scale 1 and dpi 96 at 100% | scale 1, dpi 96, dpiAware `system`, screen the left work area | matches |
| PNG size equals the viewport | 1202×672 | 1202×672, 23146 bytes | matches |
| system icon mark past its box | measured | 6 px right, 2 px bottom | measured |
| docs say what scale means for a system-aware helper | a definition | the code comment and judgment call 115; the guide does not | matches the code comment and call 115 |

Verdict: works. The icon already runs 6 px past the right and 2 px past the bottom at 100%, which is the baseline for the scale pass. The viewer did not embed the screenshot (`picture: false`).

`session stop --all` (node pid 33884, exit 0, wall 267 ms, 23:26:03.402–23:26:03.669, envelope `ms` 32) returned `{"stopped":1}` and removed the session's snapshot files.

## A5. Quick holds

### Notepad click, timeout 1000, one run

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/notepad-five.spec.ts --grep "\(1\)"
```

Node pid 32480. Exit 1. Wall 5888 ms. 23:26:25.171–23:26:31.059. Envelope `ms` 5339. Launch `20261206-232626-2857`.

The click phrase in `log.jsonl`:

```
{"id":11,"t":2988,"p":3,"st":2,"k":"phrase","msg":"click the \"Nothing here\" Button","ms":1017,"ok":false,"tpl":"T5"}
```

The step line is `ms` 1022. The outline `attachments/0-app-notepad-outline.txt` has no `w0`. A graft note is on the open step (`"msg":"graft"`), and the click does not wait out a 5 s graft.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| failing step time | about 1.0–1.1 s | phrase 1017 ms, step 1022 ms | matches |
| no `w0` graft node | none in the outline | no match | matches |

Still fine.

### Hover File, 5 of 5

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/hover-file-20.spec.ts --grep "\([1-5]\)"
```

Node pid 45508. Exit 0. Wall 11476 ms. 23:27:00.966–23:27:12.442. Envelope `ms` 10909. Launch `20261206-232702-d13b`.

```
{"ok":true,"op":"test","ms":10909,"items":[{"passed":5,"failed":0,"flaky":0,"skipped":0,"ms":10056,...}]}
```

Hover step `ms`: 76, 75, 64, 63, 68. Phrase `ms`: 73, 72, 61, 60, 66. 5 passed, 0 failed. Still fine.

### Held-finds line, once

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/big-page.spec.ts
```

Node pid 46372. Exit 0. Wall 22447 ms. 23:27:27.798–23:27:50.245. Envelope `ms` 21922. Launch `20261206-232729-9dea`.

The only matching log line:

```
{"id":27,"t":2328,"p":3,"st":2,"k":"log","msg":"finding an element on this page took 638 ms: each element found is held for the rest of its step","tpl":"T12"}
```

No over-budget line. One held-finds line. Still fine.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| hover File | 5 of 5 | passed 5, failed 0 | matches |
| held-finds line once | one line, no over-budget line | one line, 638 ms | matches |

Verdict: works.

## B1. No Playwright defaults, setting labels, single-test export

Commits `19bc33f` and `35bcfbf`. Build report rows G96, G97, G82, G87. Fresh project `C:\pb\gcc\scratch5\b1` (junctions to this repo and its Playwright). `playwright.config.ts` sets `testDir`, `workers`, `fullyParallel` and `timeout` only.

### A fresh run does not set `trace` or `screenshot`

Command, cwd `C:\pb\gcc\scratch5\b1`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/fail-shot.spec.ts
```

Node pid 54064. Exit 1 (the missing-button step is meant to fail). Wall 7396 ms. Start 2026-12-06 23:34:01.414, end 23:34:08.810. Envelope:

```
{"ok":false,"op":"test","ms":6604,"err":{"code":"E_ASSERT","msg":"1 failed, 0 passed: fail-shot.spec.ts:3 click then a missing button: TimeoutError: locator.click: Timeout 1500ms exceeded.; in \"click the \"Missing\" Button\"","retry":false,"fix":"full report: C:\\pb\\gcc\\scratch5\\b1\\.playblocks\\last-run.json"}}
```

The config file after that run still had no `use.trace`, `use.screenshot` or `use.video`.

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js pwconfig options
```

Node pid 61340. Exit 0. Wall 560 ms. Start 2026-12-06 23:34:16.515, end 23:34:17.075. Envelope `ms` 22. Catalog: 79 options, Playwright 1.65.2. The three recording rows (`raw/b1/pwopt-rows.json`):

```
{"path":"use.screenshot","from":"Playwright's default","unset":true}
{"path":"use.trace","from":"Playwright's default","unset":true}
{"path":"use.video","from":"Playwright's default","unset":true}
```

`guide/writing.md` documents `pwconfig_show` and `pwconfig_set`. The full list is `pwconfig options` (G97). Expected: a fresh run leaves trace and screenshot unset, from Playwright's default. Got that. matches.

### Set one option and reset it

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js pwconfig set use.trace on
```

Node pid 18992. Exit 0. Wall 544 ms. Start 2026-12-06 23:34:25.660, end 23:34:26.204. Envelope:

```
{"ok":true,"op":"pwconfig.set","ms":7,"items":[{"file":"C:\\pb\\gcc\\scratch5\\b1\\playwright.config.ts","path":"use.trace","value":"on"}]}
```

`pwconfig options` again (node pid 11284, exit 0, wall 542 ms, 23:34:26.304–23:34:26.846, envelope `ms` 14). `use.trace` row:

```
{"path":"use.trace","from":"your file","value":"on","note":"PlayBlocks keeps its own timeline (pictures, changes, input); Playwright's trace runs as well, is not masked, and PlayBlocks never reads it"}
```

`use.screenshot` and `use.video` stayed unset. matches.

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js pwconfig reset use.trace
```

Node pid 17400. Exit 0. Wall 536 ms. Start 2026-12-06 23:34:27.045, end 23:34:27.581. Envelope:

```
{"ok":true,"op":"pwconfig.reset","ms":7,"items":[{"file":"C:\\pb\\gcc\\scratch5\\b1\\playwright.config.ts","path":"use.trace","reset":true}]}
```

`pwconfig options` again (node pid 52096, exit 0, wall 533 ms, 23:34:27.680–23:34:28.213). `use.trace` is `"from":"Playwright's default","unset":true` again. The file is left with an empty `use` object and no trace line (`raw/b1/playwright.config.ts`). matches.

### Single-test export

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js records list
```

Node pid 74820. Exit 0. Wall 537 ms. Start 2026-12-06 23:34:32.277, end 23:34:32.814. The record id is `20261206-233403-2742/click-then-a-missing-button-23e9a985-r0`, status failed.

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js records export 20261206-233403-2742/click-then-a-missing-button-23e9a985-r0
```

Node pid 65240. Exit 0. Wall 547 ms. Start 2026-12-06 23:34:36.591, end 23:34:37.138. Envelope:

```
{"ok":true,"op":"records.export","ms":11,"items":[{"file":"playblocks-results\\exports\\20261206-233403-2742-click-then-a-missin.zip","files":21,"bytes":20744}]}
```

Opened with `Expand-Archive` into `C:\pb\gcc\scratch5\b1\export-open` (not the results folder). The zip contains `shots\de8aeb6be894.png` (4802 bytes). `record.json` points at one picture:

```
"file": "../shots/de8aeb6be894.png"
```

Resolved from that `record.json` (it sits at `20261206-233403-2742/click-then-a-missing-button-23e9a985-r0/record.json` inside the zip), the path is `20261206-233403-2742/shots/de8aeb6be894.png`. That file is not in the zip. `raw/b1/resolve.json`: `refCount` 1, `missing` 1. The picture bytes are in the zip, at `shots/de8aeb6be894.png`, one directory too high for the `../shots/` link. `flip.json` names the same hash (`"img":"de8aeb6be894"`) and does not use a file path. Expected: every picture path the record points at resolves inside the opened export. MISMATCH.

### Workbench settings panel

`playblocks workbench --open false`, cwd `C:\pb\gcc\scratch5\b1`, so it did not open another browser. Node pid 45448. Exit 0. Wall 31775 ms. Start 2026-12-06 23:36:12.215, end 23:36:43.990. It listened on `127.0.0.1` only (port 59455). Stopped by `POST /stop` with the host token. The token is not recorded here.

A headed Playwright Chromium, launched by this run on the left monitor and closed with `browser.close()`, opened the Workbench page and the Settings button (`#settings`). The dialog is `raw/b1/settings-dialog.png` (163221 bytes) and the Logs and pictures group is `raw/b1/settings-logs.png` (147972 bytes). Both are the Workbench page only.

69 setting rows. Every row has `.setting-name` and `.setting-help` beside the control (`missingBeside` empty, `raw/b1/settings-rows.json`). The six `visual.*` rows show the current `visual` help, the same sentence as `SETTINGS_HELP.visual` in `src/steps/settings.ts`, including `keepPictures: true and score: true`. The short labels beside them match the panel copy, for example "Keep the step pictures (off with scoring on: score only)" on `visual.keepPictures`. The controls themselves say `inherit: unset` and "inherited from nowhere", because the master settings object leaves `visual.*` unset. The help text is what states the behaviour default. Expected: name and description beside each setting, and current visual help. matches.

The same Chromium then opened Master block. The All Playwright options list is inside a closed `<details>`, so the first driver's wait for a visible row timed out (driver exit 1) after the settings pictures were already saved. A second Workbench (node pid 58872, exit 0, wall 10606 ms, 23:37:20.986–23:37:31.592, stopped the same way) with that details element opened shows "79, Playwright 1.65.2". Recording rows (`raw/b1/pw-rows.json`, picture `raw/b1/pw-recording.png`):

```
{"path":"use.screenshot","help":"Whether to automatically capture a screenshot after each test.","from":"Playwright's default"}
{"path":"use.trace","help":"Whether to record trace for each test.","from":"Playwright's default"}
{"path":"use.video","help":"Whether to record video for each test.","from":"Playwright's default"}
```

matches.

Verdict: partly fixed. Defaults, set/reset, and the settings panel match. The single-test export contains the picture and the link does not resolve.

## B2. Part-of-screen pictures and the picture switches

Commit `b936cc0`. Build report rows G85 and G86. Same scratch project as B1. Page tests are headless. The Notepad runs are the only desktop windows, one at a time, closed by `close the App` in the test's `finally`.

### Page: element plus 20 px

Command, cwd `C:\pb\gcc\scratch5\b1`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/part.spec.ts
```

Node pid 69484. Exit 0. Wall 4515 ms. Start 2026-12-06 23:40:37.213, end 23:40:41.728. Envelope `ms` 3983, passed 4, failed 0. Launch `20261206-234038-6b7d`.

The button's box, measured in the page before the shots (`box.json`): `{"x":60,"y":80,"width":120,"height":48}`. At 100%, 20 px around it is 160 by 88.

Both pictures are 160 by 88. The sentence attachment `screenshot: the "Go" Button` is 631 bytes. The log step `log('Go around', { screenshot: { of: 'the "Go" Button', around: 20 } })` is also 160 by 88 and the same image hash `0e622602b407`. Picture `raw/b2/go-around.png`. Pixels (`raw/b2/part-pixels.json`): corner `(0,0)` is `[255,255,255,255]` (the page), pixel `(22,22)` (2 px inside the margin) is `[0,102,204,255]` (`#06c`, the button), and the centre is the button's text. Expected: PNG size equals the box plus the margin, and the content is the element. matches.

### `visual.keepPictures` and `visual.score`

Same run, three more tests. Shot lines from `log.jsonl` (`raw/b2/part-measure.json`).

One pixel, both switches on (the defaults for that test). The second step's shot entry:

```
{"msg":"after: click the \"Mark\" Button","st":2,"ref":["img:c36796e82d54"],"d":{"chg":0,"boxes":[[10,12,1,1]],"ph":"0000000000000000","pal":"bg:777;777:100,222:0,577:0,310:0,025:0"}}
```

The two step pictures differ by exactly one pixel. Measured on the PNGs (1280 by 720): `n` 1, share `0.0000010850694444444444`, box `[10,12,1,1]`. Pixel `(10,12)` goes from `[238,238,238,255]` to `[200,238,238,255]`. The box matches. The logged `chg` is `0`. `src/records/evidence.ts` rounds with `Math.round(s.chg * 100000) / 100000`, and `1/921600` rounds to 0. Expected: a one-pixel change gets a non-zero share with its box. The box is right. The recorded share is 0. MISMATCH.

Score only (`keepPictures: false`, `score: true`). `files.shots` is `{ count: 2, distinct: 0, dropped: 2 }`. Both shot refs are empty. The second entry still has a score:

```
{"msg":"after: click the \"Beta\" Button","ref":[],"d":{"keep":false,"chg":0.00209,"boxes":[[8,8,94,21]]}}
```

The pictures are not in `shots/`. Expected: score kept, pictures dropped. matches.

Scoring off (`keepPictures: true`, `score: false`). Both entries are `"d":{"unscored":true}` and the refs `img:ccc7116f1c6a` and `img:1ecaed9a769b` are files in `shots/` (5466 and 5462 bytes). Expected: pictures kept, no score. matches.

### Notepad

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/notepad-part.spec.ts
```

First, the test did not take a `page` fixture. Node pid 5832. Exit 1. Wall 5029 ms. Start 2026-12-06 23:41:19.289, end 23:41:24.318. Envelope `ms` 4489:

```
{"ok":false,"op":"test","ms":4489,"err":{"code":"E_ASSERT","msg":"1 failed, 0 passed: notepad-part.spec.ts:3 part of the Notepad File menu: PbError: there is no browser to act in; Fix: start with 'open a new Browser' or a navigate step, or use the page fixture ({ page }); in \"take a screenshot of the \"File\" Menu item with 20 px around it\"","retry":false}}
```

Notepad had been opened. The screenshot step never ran against it. `screenshot` is not in `actsInApp` (`src/steps/run.ts`), so it is a browser verb.

Second run, same command, with `{ page }` so a browser existed. Node pid 13768. Exit 1. Wall 8131 ms. Start 2026-12-06 23:41:36.468, end 23:41:44.599. Envelope `ms` 7586:

```
{"ok":false,"op":"test","ms":7586,"err":{"code":"E_ASSERT","msg":"1 failed, 0 passed: notepad-part.spec.ts:3 part of the Notepad File menu: TimeoutError: locator.boundingBox: Timeout 3000ms exceeded.; in \"take a screenshot of the \"File\" Menu item with 20 px around it\"","retry":false}}
```

That timeout is `loc.first().boundingBox({ timeout: 3000 })` in `attachPartScreenshot`, which uses the Playwright page. The File menu is on Notepad. No part picture of it was written. Expected: a picture of the Notepad File menu plus 20 px. MISMATCH.

Verdict: partly fixed. The page part-shot and both picture switches match. The logged one-pixel share is 0, and a desktop target is not pictured.

## B3. `log cut`

Commit `dba4cfb`. Build report rows G88 and G89. `guide/debugging.md` lines 16–22 are the worked example.

### On a failed run

The cover test from A1, record `20261206-231924-9d4b/element-under-a-cover-31ed75df-r0`. Its log has 13 entries. Two are errors: `e9` (`pw`, level error) and `e13` (`error`, "TimeoutError: locator.click: Timeout 2000ms exceeded."). None has a fold count `n`.

Default (`around` defaults to `errors`, `entries` defaults to 5). Command, cwd `C:\pb\gcc\scratch5\fail`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js log cut 20261206-231924-9d4b/element-under-a-cover-31ed75df-r0
```

Node pid 68496. Exit 0. Wall 543 ms. Start 2026-12-06 23:43:30.172, end 23:43:30.715. Envelope `ms` 6:

```
r31ed: kept 10 of 13 entries round 2 anchors (errors)
  cut 3: outside the window
r31ed/e4..e13
```

Two error anchors, five entries each side. They overlap, so the window is `e4..e13` (10 entries). matches.

`--around failure`. Node pid 34548. Exit 0. Wall 533 ms. 23:43:30.825–23:43:31.358. Envelope `ms` 6:

```
r31ed: kept 6 of 13 entries round 1 anchor (failure)
  cut 7: outside the window
r31ed/e8..e13
```

One anchor, the last error `e13`, and the five entries before it (`e8..e12`). Nothing after it. matches.

`--around Timeout --entries 5`. Node pid 51316. Exit 0. Wall 532 ms. 23:43:31.459–23:43:31.991. Envelope `ms` 6: `kept 13 of 13 entries round 3 anchors (Timeout)`. The word is in enough lines that the windows cover the whole log. matches.

### Noise is folded, errors are not

The cover log had nothing folded, so `--drop noise` cut the same 3 outside the window and no repeated noise (node pid 53312, exit 0, 23:43:32.094–23:43:32.635).

A new failing test, eight identical `log('same line again')` lines then a missing button. Command, cwd `C:\pb\gcc\scratch5\b1`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/noise.spec.ts
```

Node pid 8816. Exit 1. Wall 5612 ms. Start 2026-12-06 23:44:08.689, end 23:44:14.301. Record `20261206-234410-a5fe/repeated-log-lines-then-a-missing-button-dc62a31c-r0`, pointer `rdc62`. The log folds the eight lines into one entry, `e7` with `"n":8`. Errors stay separate: `e17` (a `pw` at level error) and `e21` (`error`, the timeout).

`--drop noise` (node pid 10924, exit 0, wall 551 ms, 23:44:30.728–23:44:31.279, envelope `ms` 5):

```
rdc62: kept 9 of 14 entries round 2 anchors (errors)
  cut 4: outside the window
  cut 1: repeated noise
rdc62/e5..e6
rdc62/e15..e21
```

The folded log `e7` is the one cut as repeated noise. Both error entries are inside `e15..e21` and stay. Without `--drop noise` the same window keeps 10, including `e7` (node pid 18924, exit 0, 23:44:31.390–23:44:31.967). `--around failure` keeps one anchor and `e16..e21` (node pid 16156, exit 0, 23:44:49.882–23:44:50.426): the last error, plus five before it. matches.

### The worked example, run as written

Cwd `C:\pb\gcc\scratch5\fail`. The guide's ids (`r1a2b`, `e212`, `st9`, account `4417`) are not records in this project.

| Command | Exit | Time (MST) | Got |
| --- | --- | --- | --- |
| `log cut r1a2b --around errors --drop same-as-pass` | 1 | 23:44:00.268–23:44:00.806, pid 8076 | `E_NOT_FOUND` no record matches "r1a2b" |
| `search text` with the guide's Timeout regex, `--run r1a2b` | 1 | 23:44:00.923–23:44:01.476, pid 53964 | same `E_NOT_FOUND` |
| `log get r1a2b/e212 --around 3` | 1 | 23:44:01.575–23:44:02.117, pid 54164 | same `E_NOT_FOUND` |
| `log tree r1a2b` | 1 | 23:44:02.221–23:44:02.781, pid 56480 | same `E_NOT_FOUND` |
| `search narrow r1a2b/st9 --q account` | 1 | 23:44:02.886–23:44:03.431, pid 47432 | same `E_NOT_FOUND` |
| `records entities account 4417` | 0 | 23:44:03.549–23:44:04.097, pid 79048 | `{"ok":true,"op":"records.entities","ms":5,"items":[]}` |

The same six shapes on `rdc62` all exit 0 (23:44:46.619–23:44:49.784). `log cut rdc62 --around errors --drop same-as-pass` kept 10 of 14 and said `no earlier pass to compare with: nothing cut for it` (there is no earlier pass of this test). `search text` returned `rdc62/e21`. `log get rdc62/e21 --around 3` returned `e18` through `e21`. `log tree rdc62` shows the step and `e7..e14 ×8 log: same line again`. `search narrow rdc62/st1 --q Missing` returned 3 hits. The sample ids fail because they are not this project's records. The commands succeed on a real failed run.

Verdict: works.

## B4. Picture library

Commit `e35ca37`. Build report rows G83 and G84. `shots similar` (`src/dashboard/similar.ts`) calls two pictures alike when their 64-bit dHash is at most `LOOKS_ALIKE` (10) bits apart. Only a picture farther than that is judged by colour (`SAME_COLOURS` 0.8), and only that branch prints `only the colours match (the same app or theme, another screen)`. The index is `cwd/.playblocks/dashboard/index.db`. `shots similar` updates it unless `--index` is passed.

Fresh project, cwd `C:\pb\gcc\scratch5\b4`. Two runs of one page (a Go button), one run of a different page (a Stop button), then a toast page (so a style fingerprint exists), then Notepad with the File menu open.

### Same page and a different page

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/pages.spec.ts
```

Node pid 53220. Exit 0. Wall 3973 ms. Start 2026-12-06 23:46:09.711, end 23:46:13.684. Envelope `ms` 3434, passed 3. Launch `20261206-234611-ec09`. The three tests share the id prefix `9bb6`, so a short pointer names the newest of them.

Both Go-button runs stored the same picture `img:c0320b17d62b`, `ph` `0080000000000000`, `pal` `bg:012;012:99,050:0,777:0,222:0,555:0,776:0`. The Stop-button page stored `img:3859e829793e`, `ph` `0000000000000000`, `pal` `bg:777;777:99,600:0,000:0,555:0,222:0,146:0`. None of these three records has `files.style`.

`shots similar img:c0320b17d62b`. Node pid 1728. Exit 0. Wall 749 ms. 23:46:27.684–23:46:28.433. Envelope `ms` 192:

```
{"ok":true,"op":"shots.similar","ms":192,"items":["r9bb6 step 1 (same page second, 2026-12-07, passed): a screen like it in 2 other pictures of 2 runs","  looks alike: r9bb6 step 1 (other page, 2026-12-07, passed) img:3859e829793e","  looks alike: r9bb6 step 1 (same page first, 2026-12-07, passed) img:c0320b17d62b","no other screen with the same colours","next: shots.get img:3859e829793e","~83 tok"]}
```

The second Go page is correctly "looks alike" the first (the same `img`). The Stop page is also "looks alike". Hamming distance of `0080000000000000` and `0000000000000000` is 1, which is under 10. Expected: the same page matches, and a different page does not count as the same screen. MISMATCH for the different page.

`shots similar img:3859e829793e`. Node pid 69900. Exit 0. Wall 556 ms. 23:46:28.535–23:46:29.091. Envelope `ms` 4. It names both Go runs as "looks alike" and ends `no other screen with the same colours`. Same mismatch.

### Style fingerprint

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/toast.spec.ts
```

Node pid 28560. Exit 0. Wall 5100 ms. Start 2026-12-06 23:47:02.771, end 23:47:07.871. Envelope `ms` 4564, passed 1. Launch `20261206-234704-a7be`, record `a-toast-between-steps-6d4ec7ef-r0`. Style `{"fp":"4693690fcb5f","parts":{"button":"000/777"}}`. Step picture `img:dd01047c4724` (`ph` all zeros) and notable appearance `img:0cdd2001f192` (`appeared: status status "Saved"`, `ph` all zeros). matches the documented scope: a style row is written from a notable appearance, not from a plain click.

### Notepad against a browser page

An earlier hover of File (launch `20261206-234715-c59d`) stored no picture: hovering does not open the menu. The run that opened it clicks File, then hovers Save, so the next capture sees the menu.

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/notepad-shot.spec.ts
```

Node pid 58228. Exit 0. Wall 5050 ms. Start 2026-12-06 23:48:17.291, end 23:48:22.341. Envelope `ms` 4523, passed 1. Launch `20261206-234818-9674`, record `notepad-file-menu-picture-a41e7c73-r0`. The log's shot entry:

```
{"id":17,"t":2202,"p":4,"st":3,"k":"shot","msg":"appeared: menu","ref":["img:5007ffba18f2"],"tpl":"T10","d":{"chg":1,"ph":"7100000000000000","pal":"bg:667;777:93,667:6,666:1,444:0,000:0,222:0"}}
```

The delta on that step says `30 appeared, 0 changed, 0 went away`. This record's `files.style` is null.

`shots similar img:5007ffba18f2`. Node pid 61416. Exit 0. Wall 582 ms. 23:48:43.187–23:48:43.769. Envelope `ms` 24:

```
{"ok":true,"op":"shots.similar","ms":24,"items":["ra41e step 3 (notepad file menu picture, 2026-12-07, passed): a screen like it in 5 other pictures of 4 runs","  looks alike: r6d4e step 1 (a toast between steps, 2026-12-07, passed) img:dd01047c4724","  looks alike: r6d4e step ? (a toast between steps, 2026-12-07, passed) img:0cdd2001f192","  looks alike: r9bb6 step 1 (other page, 2026-12-07, passed) img:3859e829793e","  looks alike: r9bb6 step 1 (same page second, 2026-12-07, passed) img:c0320b17d62b","  looks alike: r9bb6 step 1 (same page first, 2026-12-07, passed) img:c0320b17d62b","no other screen with the same colours","next: shots.get img:dd01047c4724","~151 tok"]}
```

Repeated `shots similar img:c0320b17d62b` after that index update (node pid 68640, exit 0, wall 569 ms, 23:48:43.873–23:48:44.442, envelope `ms` 6) also calls the Notepad menu "looks alike" the Go page. Expected: a Notepad picture and a browser page are not the same screen, and "same app" comes from the colour fingerprint. Got: every picture is "looks alike", and the line is `no other screen with the same colours`. The same-app sentence never appears. MISMATCH.

Hamming of the three distinct hashes, measured from the stored `ph` values: `0000…` vs `0080…` is 1, `0000…` vs `7100…` is 4, `0080…` vs `7100…` is 5. All are within 10, so the colour branch never runs even though the palettes differ (`bg:012`, `bg:777`, `bg:667`).

### What is in `index.db`

Dumped with `node:sqlite` after the calls above. Tables include `pictures` and `styles`. `pictureCount` 6. Every picture row has `ph` and `pal` (the six `img` values above). `styleCount` 1: run `20261206-234704-a7be/a-toast-between-steps-6d4ec7ef-r0`, `fp` `4693690fcb5f`, `parts` `{"button":"000/777"}`. matches for storage. The plain click records have no style row, which matches where a style fingerprint is taken from.

Verdict: partly fixed. The same page is found, and dHash, palette, and the toast style fingerprint are stored. A different page and a Notepad menu are also called "looks alike", so "same app" does not come out.

## B5. One timeline per test

Commits `781838e`, `34607ca`, `89f7c5b`, `c47db6f`. Build report rows G90, G91, G95, G98. Fresh project, cwd `C:\pb\gcc\scratch5\b5`, `use.trace` set to `on` so the waiting logs are read.

### Browser: dialog, toast, tooltip, click, scroll, type

The page starts with the Go button hidden for 400 ms, then a click adds a tooltip, a dialog 450 ms later, and a status toast 900 ms later, and removes them at 2500 ms. The test moves the pointer, wheels, clicks Go, clicks the Name field, and types `Ada`.

Command:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/timeline.spec.ts
```

Node pid 37384. Exit 0. Wall 7192 ms. Start 2026-12-06 23:55:46.075, end 23:55:53.267. Envelope `ms` 6662, passed 1. Launch `20261206-235547-857b`, record `timeline-of-a-page-b06e5907-r0`. 48 log entries.

Counts: `test` 1, `step` 1, `delta` 1, `pw` 19, `dom` 9, `input` 12, `shot` 3, `save` 1, `phrase` 1.

Delta:

```
{"id":3,"t":355,"k":"delta","msg":"1 appeared, 0 changed, 0 went away"}
```

Notable appearances, each with a picture. The composite is attached for the tooltip only. `src/steps/watching.ts` takes a picture every time and a composite at most once every 2 seconds, and the dialog and the toast are inside that window:

```
{"id":25,"t":930,"k":"shot","msg":"appeared: tooltip tooltip \"Hint\"","ref":["img:a768556f8105"]}
{"id":39,"t":1380,"k":"shot","msg":"appeared: dialog dialog \"Confirm\"","ref":["img:440c48830a93"]}
{"id":44,"t":1844,"k":"shot","msg":"appeared: status status \"Saved\"","ref":["img:ff48abb2f7d6"]}
```

Attachments include `appeared: tooltip tooltip "Hint"`, `composite: appeared tooltip tooltip "Hint"`, `appeared: dialog dialog "Confirm"`, `appeared: status status "Saved"`. Style from that composite: `fp` `fb40243e823f`, parts `button` `000/777` and `textbox` `-/-`. matches.

Input track. The pointer path's times in the log are offsets from the test start, taken in Node (`src/watch/watch.ts` sets `now` on receipt and turns each point's "ms before it was sent" into `now - ago`). Entry id 12, `t` 394, msg `pointer moved (4 points)`, sub `path`. First point `[394, 4, 4]`, last `[554, 80, 60]` (160 ms apart). Then:

```
{"id":15,"t":582,"msg":"wheel at 80,60","sub":"wheel","x":80,"y":60,"dx":0,"dy":300}
{"id":20,"t":896,"msg":"click button \"Go\" #go at 56,50","sub":"click","x":56,"y":50}
{"id":37,"t":1357,"msg":"type input \"Name\" #name (3 characters)","sub":"type"}
```

`flip.json` is `v` 2, 3 frames, 12 pointer points, marks include `delta`, `input`, and `appeared`. matches.

`pw` entries for the spec's calls, with the trace's waiting log. Click is id 14, `t` 570, `ms` 332, msg `Click (tests/timeline.spec.ts:56)`. Its `waited` list:

```
waiting for locator('#go')
  locator resolved to <button id="go">Go</button>
attempting click action
  waiting for element to be visible, enabled and stable
  element is not visible
retrying click action
  waiting for element to be visible, enabled and stable
  element is not visible
retrying click action
  waiting 20ms
  waiting for element to be visible, enabled and stable
  element is not visible
retrying click action
  waiting 100ms
  waiting for element to be visible, enabled and stable
  element is not visible
retrying click action
  waiting 100ms
  waiting for element to be visible, enabled and stable
  element is visible, enabled and stable
  scrolling into view if needed
  done scrolling
  performing click action
  click action done
  waiting for scheduled navigations to finish
  navigations have finished
```

Set content, both mouse moves, mouse wheel, the Name click, `Type "Ada" (tests/timeline.spec.ts:58)`, wait for timeout, and the final evaluate are `pw` entries too (19 in all). `page.addInitScript` has no `pw` entry. PlayBlocks keeps an action call wherever it happens and skips its own reads; this project's junction is not under `node_modules`, so some of those reads (evaluate, screenshot) are in the log as well. matches for the calls the trace waited on.

### R14-1: the page sends no time stamp

The page script (`src/watch/watch.ts`, `PAGE_SCRIPT`) posts a row with no `t`. A pointer path's points are `[ms before it was sent, x, y]`, computed in the page only so the batch can be sent later. Node takes `Date.now()` when the binding runs. The test wrapped `__pbWatchPush` and saved the strings. One path post and the type post:

```
{"kind":"input","sub":"path","pts":[[261,4,4],[208,19,15],[154,50,38],[101,80,60]]}
{"kind":"input","sub":"type","target":"input \"Name\" #name","chars":3}
```

The four "ago" numbers are 261, 208, 154, and 101. None is an epoch. 261 minus 101 is 160, the same gap as the Node times 554 and 394. The click, wheel, down, up, and `appeared` posts have no time field. matches.

### Notepad: open, type, File menu, close

Command, after the browser test had exited:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/notepad-timeline.spec.ts
```

Node pid 40152. Exit 0. Wall 5401 ms. Start 2026-12-06 23:56:11.406, end 23:56:16.807. Envelope `ms` 4867, passed 1. Launch `20261206-235612-ec3c`, record `notepad-timeline-d7af358f-r0`. 28 entries. Counts: `test` 1, `step` 5, `save` 5, `note` 5, `phrase` 5, `input` 3, `delta` 2, `shot` 2. No `pw` entries, because the test has no Playwright page.

```
{"id":13,"t":2001,"k":"input","msg":"type (21 characters)","d":{"sub":"type"}}
{"id":17,"t":2277,"k":"delta","msg":"6 appeared, 0 changed, 7 went away"}
{"id":18,"t":2320,"k":"shot","msg":"appeared: window *hello from PlayBlocks - Notepad","ref":["img:e05759f4ba6b"]}
{"id":22,"t":2437,"k":"delta","msg":"30 appeared, 0 changed, 0 went away"}
{"id":23,"t":2472,"k":"shot","msg":"appeared: menu","ref":["img:f13b010c7f12"]}
{"id":24,"t":2476,"k":"input","msg":"hover at 126,258","sub":"hover","x":126,"y":258}
```

The typed string `hello from PlayBlocks` is 21 characters. The menu picture is on the step after the File click, same as B4: the menu is seen at the next capture. `flip.json` is `v` 2, 2 frames, pointer length 2. The `finally` closed the app. matches.

Verdict: works.

## B6. Workbench flipbook

Commit `f7a0a54`. Build report rows G94 and G95. The Workbench was started on the B5 project with `--open false` (it listens on `127.0.0.1` and does not open a browser). Node pid 33772. Exit 0. Wall 125562 ms. Start 2026-12-07 00:03:41.352, end 00:05:46.914. Stopped with `POST /stop` and the host token (status 200). A headed Playwright Chromium, window on the left monitor, drove the page. Screenshots are of that page only.

### Frames, layers, raw

Opened `tests/timeline.spec.ts`, test "timeline of a page" (launch `20261206-235547-857b`). The dialog title is `Flipbook: timeline of a page`.

Frame 1: `frame 1 of 3 · 0.9 s · step 0: ?`. Four `.flip-layer` nodes. The marks list starts `0.93 s · down at 129,152` and includes the dialog appearance and `type input "Name" #name (3 characters)`. The picture is the test page (the Hint tooltip and the Name field). The step label is `step 0: ?` because those frames have no `st` and no test step had started by 0.9 s (`stepAt` returns -1, and the label prints `k + 1`).

Frame 2: `frame 2 of 3 · 1.4 s · step 0: ?`. Marks: `1.81 s · appeared: status status "Saved"`. The change boxes from `flip.json` are drawn (Confirm, and the Name field). Layers stay.

Raw checked (`#flip-raw` true) on that frame: `.flip-layer` count stayed 4, and the orange boxes were still drawn on the picture. `show()` removes the layers, then sets the image `src` again, and it only replaces `onload` when Raw is unchecked. The previous `onload` draws the layers back. Expected: Raw is the picture with nothing drawn on it. MISMATCH.

### Insert a step

On the timeline run, Insert returned `Could not find the block of step 0 in the editor`. The opened spec is `pb_code` and one `pb_phrase`, not a `pb_step` whose sentence is the frame's step. The Notepad run's first frame is `frame 1 of 2 · 2.3 s · step 3: click the "File" Menu item`, and Insert returned `Could not find the block of step 3 in the editor`. Same cause: the `try`/`finally` spec did not import as step blocks. MISMATCH for those two B5 specs.

A plain spec, the shape in `src/workbench/flipbook.e2e.ts`, does insert. Command, cwd `C:\pb\gcc\scratch5\b5`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/order.spec.ts
```

Node pid 23208. Exit 0. Wall 3889 ms. Start 2026-12-07 00:05:03.588, end 00:05:07.477. Envelope `ms` 3343, passed 1. Frame 2 of that run: `frame 2 of 2 · 0.7 s · step 2: click the "Go" Button`. After typing `ensure the "Name" Textbox has value "Ada"` and Insert, the status was:

```
Added after step 2: ensure the "Name" Textbox has value "Ada"
```

The editor order was the set-content code, the enter phrase, the click phrase, the new sentence, then the ensure phrase. matches.

One `workspace.undo(false)` did not remove that sentence. The in-memory list afterwards still ended with `ensure the "Name" Textbox has value "Ada"` and had dropped the following phrase instead. `tests/order.spec.ts` on disk was byte-for-byte the original (`fileChanged` false), read again after the Workbench had stopped. Nothing was kept.

### Dashboard flip viewer

`src/dashboard/site/flip.js`, served by the Workbench at `/dashboard/flip.html`. The timeline run: `step ? · 0.9 s · changed 100% · 1 of 3`. `#masked` is in the page and `hidden` is true (this run's `flip.json` has no `masked`). One `.cursor` and three `.press` layers. Checking Raw set the stage class to `raw`. `flip.html` hides `.box`, `.cursor`, and `.press` under `#stage.raw`.

The Workbench flip dialog has no masked label. The label is the dashboard's `#masked` ("Secret values were blanked in this picture when it was taken"). A run that saves a value as a secret and then shows it:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/masked.spec.ts
```

Node pid 29720. Exit 0. Wall 3502 ms. Start 2026-12-07 00:02:45.094, end 00:02:48.596. Envelope `ms` 2969, passed 1. Launch `20261207-000246-5f91`, record `masked-label-b3e27578-r0`. `flip.masked` is true, and the secret text is not in `flip.json`. On the dashboard page `#masked` is shown (`hidden` false, text `masked`). The picture is the test page. matches for the dashboard label.

Verdict: partly fixed. Frames, layers, a plain-spec insert, and the dashboard masked label match. The Workbench Raw switch leaves the layers drawn, and Insert cannot find a step block for the B5 timeline and Notepad specs.

## B7. Clips, completeCopy, frozen pages

Commit 4997458. Build report: G93 clips; G37 `completeCopy` failure | steps | never; G92 in part (frozen pages are listed on the timeline, and frozen-page capture is not merged into the composite). Judgment call 11: clip score is 0.7 structure and 0.3 picture. The clip's items are the last frozen page kept inside the stretch (`src/steps/clips.ts`), and a frozen page is taken before the step acts.

### `clip make` and `clip list`

From the B5 order run (launch `20261207-000504-005b`, record `order-85d13572-r0`). Command, cwd `C:\pb\gcc\scratch5\b5`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js clip make 20261207-000504-005b/order-85d13572-r0 --name order --from 1 --to 3
```

Node pid 78168. Exit 0. Wall 557 ms. Start 2026-12-07 00:07:23.704, end 00:07:24.261. Envelope:

```
{"ok":true,"op":"clip.make","ms":6,"items":[{"dir":"clips\\order","frames":2,"items":3,"marks":5,"step":"check the clip \"order\""}]}
```

Expected: a clip folder from that timeline. matches. `clips/order/clip.json` items are label "Name", textbox "Name", button "Go". The last frame is the picture after the click (`ph` `0000000000000000`). The button's name on that picture is "Done", because the page sets the button text on click. The items stay "Go" because the last frozen attachment is `frozen: click the "Go" Button`, taken before the click. Step 3 (`ensure the "Done" Button is visible`) kept no frozen page.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js clip list
```

Node pid 66292. Exit 0. Wall 536 ms. Start 2026-12-07 00:08:05.463, end 00:08:05.999. Envelope `{"ok":true,"op":"clip.list","ms":1,"items":[{"clips":["order"]}]}`. matches.

### Check the order clip

Expected: the same page passes at least 80%, and a changed page fails with the percent, what is missing or new, and a Fix line.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/clip-check.spec.ts
```

Node pid 48336. Exit 1. Wall 6376 ms. Start 2026-12-07 00:08:09.964, end 00:08:16.340. Envelope `ms` 5843. Both tests failed:

```
2 failed, 0 passed: clip-check.spec.ts:6 the same page passes the clip: PbError: the screen is 77% like the clip "order" (structure 67%, picture 100%; made from order, steps 1 to 3), needs 80%; missing: button "Go"; new: button "Done"; Fix: fix the page; if the change is intended, make the clip again from a new run; in "check the clip "order" (at least 80% alike)"; clip-check.spec.ts:14 a changed page fails the clip: PbError: the screen is 66% like the clip "order" (structure 57%, picture 87%; made from order, steps 1 to 3), needs 80%; missing: button "Go"; new: button "Done", button "Cancel"; Fix: fix the page; if the change is intended, make the clip again from a new run; in "check the clip "order" (at least 80% alike)"
```

The changed page fails in the expected direction. The same page does not pass. Picture is 100% (the last frame matches the screen after the click) and structure is 67% (the frozen items still name "Go"). Score 0.67×0.7 + 1.0×0.3 rounds to 77%, under 80%. MISMATCH for "passing on a rerun" of this B5 timeline.

### A page whose button name does not change

The product e2e (`src/steps/clips.e2e.ts`) clicks a button that keeps its name. The same shape, button "Go" left as "Go":

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/stay.spec.ts
```

Node pid 54736. Exit 0. Wall 3778 ms. Start 2026-12-07 00:14:51.844, end 00:14:55.622. Envelope `ms` 3248, passed 1. Launch `20261207-001453-d44d`, record `stay-210409c4-r0`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js clip make 20261207-001453-d44d/stay-210409c4-r0 --name stay
```

Node pid 35608. Exit 0. Wall 546 ms. Start 2026-12-07 00:15:05.551, end 00:15:06.097. Envelope `{"ok":true,"op":"clip.make","ms":9,"items":[{"dir":"clips\\stay","frames":2,"items":3,"marks":5,"step":"check the clip \"stay\""}]}`. Items include button "Go".

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/stay-check.spec.ts
```

Node pid 26720. Exit 0. Wall 4377 ms. Start 2026-12-07 00:15:10.607, end 00:15:14.984. Envelope `ms` 3842, passed 2, failed 0. The log lines:

```
the screen is 100% like the clip "stay" (structure 100%, picture 100%; made from stay, steps 1 to 3)
the screen is 86% like the clip "stay" (structure 86%, picture 87%; made from stay, steps 1 to 3)
```

The same page passes. matches. The changed page (a 200px red banner and a Cancel button) also passes, at 86%. Expected: that change fails. MISMATCH. A larger change, the shape of the e2e (Cancel, Help, and a 300px banner):

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/stay-hard.spec.ts
```

Node pid 19796. Exit 1. Wall 4315 ms. Start 2026-12-07 00:15:54.963, end 00:15:59.278. Envelope `ms` 3775:

```
1 failed, 0 passed: stay-hard.spec.ts:5 a larger change fails the clip: PbError: the screen is 77% like the clip "stay" (structure 75%, picture 80%; made from stay, steps 1 to 3), needs 80%; new: button "Cancel", button "Help"; Fix: fix the page; if the change is intended, make the clip again from a new run; in "check the clip "stay" (at least 80% alike)"
```

That change fails, and the line carries the percent, the new controls, and the Fix sentence. matches for a change of that size.

`clip list` after both clips. Node pid 56756. Exit 0. Wall 543 ms. Start 2026-12-07 00:15:54.963, end 00:15:55.506. Envelope `{"ok":true,"op":"clip.list","ms":1,"items":[{"clips":["order","stay"]}]}`. matches.

### `completeCopy`

Help text: failure (default) keeps the complete copy when a test fails; steps also keeps one with every step picture as `copy: <step>`; never keeps none. `src/steps/run.ts` `keepCompleteCopy` writes that attachment only when the value is `steps`. The failure diagnosis copy (`diagnosis: complete copy`) is gated by `failureDiagnosis`, which stays on.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/copies.spec.ts
```

Node pid 81060. Exit 1. Wall 125258 ms. Start 2026-12-07 00:11:48.277, end 00:13:53.535. Envelope `ms` 124727: `2 failed, 1 passed`. The two failures are `Test timeout of 60000ms exceeded` inside `click the "Missing" Button` (step ms 60008 for failure, 60153 for never). This project's Playwright `timeout` is 60000 and the click is `locator.click` with no shorter timeout, so a missing control waits out the test. That wait is the same for `failure` and `never`.

Attachments, from each `record.json` (names only):

| Test | Status | `copy:` | Diagnosis attachments |
| --- | --- | --- | --- |
| completeCopy failure | timedOut, 60272 ms | none | `diagnosis: complete copy`, `diagnosis: composite`, `diagnosis: viewer` |
| completeCopy steps | passed, 481 ms | `copy: click the "Go" Button` | none (the test passed) |
| completeCopy never | timedOut, 60260 ms | none | `diagnosis: complete copy`, `diagnosis: composite`, `diagnosis: viewer` |

`steps` writes `copy: click the "Go" Button` next to `after: click the "Go" Button`. matches. `failure` keeps the diagnosis copy and no per-step `copy:`. matches that half. `never` keeps the same diagnosis copy as `failure`. Expected: no complete copy. MISMATCH.

### `flip.json` pages

Order run `flip.json` (`w` 1280, `h` 720). Frames are shot pngs. Pages are frozen gzip files, by the step's time:

```
"frames": [
  {"img":"cf7ac0cfcde9","st":1,"t":590,"dur":107,"chg":1},
  {"img":"a47b4a493d76","st":2,"t":697,"dur":0,"chg":0.001,"boxes":[[260,0,20,40]]}
]
"pages": [
  {"t":593,"st":1,"file":"attachments/0-frozen-enter-ada-into-the-name-textbox.gz"},
  {"t":698,"st":2,"file":"attachments/2-frozen-click-the-go-button.gz"}
]
```

Step 3 has no frame and no page. The page files are not the frame pictures. The failure diagnosis composite is a separate attachment (`diagnosis: composite`), not one of these gzip files. G92 stands: frozen-page capture is listed on the timeline and is not merged into the composite. The steps-mode run lists one page, `{"t":571,"st":1,"file":"attachments/0-frozen-click-the-go-button.gz"}`, beside frame img `72b347d4677c`. The two timed-out tests kept a frozen attachment and no `flip.json`, because the click never took an after picture.

Verdict: partly fixed. `clip make`, `clip list`, the percent line, and `copy: <step>` match. A rerun of the B5 timeline fails at 77% because the clip's items are the pre-click frozen page. A one-button change still passes at 86%. `completeCopy: never` still writes the failure diagnosis copy.

## B8. Settings blocks and ReportPortal

Commits 695e40c and c0a75f6. G99: a project block is `pb_settings/blocks/<key>.yaml`; a secret written in a file is refused; a secret comes from `PLAYBLOCKS_<KEY>_<FIELD>` and is masked. The ReportPortal values stay on the key `reportPortal`, not under `services`. The agent is an optional install. There is no ReportPortal server here: a Node HTTP server on 127.0.0.1 answered, and it was stopped afterwards. The token and the API key are not in this report. A scan of the committed files found neither string.

### The project block

`pb_settings/blocks/myReporter.yaml` defines `endpoint` (default `http://127.0.0.1:9`) and `token` (`secret: true`). Command, cwd `C:\pb\gcc\scratch5\b8`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js settings show
```

Node pid 31420. Exit 0. Wall 650 ms. Start 2026-12-07 00:20:39.004, end 00:20:39.654. Envelope `ms` 116. `items[0].blocks` keys are `reportPortal`, `myReporter`. The token field is `secret: true`, `env: "PLAYBLOCKS_MY_REPORTER_TOKEN"`. The built-in ReportPortal `apiKey` field is `secret: true`, `env: "RP_API_KEY"`. matches for the block being listed. The reporter itself reads `PLAYBLOCKS_SECRET_REPORT_PORTAL_API_KEY` (`readSecret('reportPortalApiKey')`). The run below used that variable. `RP_API_KEY` was not set.

A master block that sets `services.myReporter.token` to a value:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/mask.spec.ts
```

Node pid 36812. Exit 1. Wall 1965 ms. Start 2026-12-07 00:20:59.361, end 00:21:01.326. Envelope `ms` 1433:

```
{"ok":false,"op":"test","ms":1433,"err":{"code":"E_CONFIG","msg":"playwright could not load the tests: PbError: services.myReporter.token is secret: it is never written in a file (and 1 more)","retry":false,"fix":"run npx playwright test here to see the whole output"}}
```

`.playblocks/last-run.json` has the same sentence twice (setup and teardown), which is the "and 1 more". The value is not in the message. Expected: a secret written in the file is refused. matches.

### The environment secret, and masking

The master block no longer contains the token. `PLAYBLOCKS_MY_REPORTER_TOKEN` was set only in the scratch launcher. The test calls `serviceSettings('myReporter')` and then `click the "<token>" Button` with timeout 800. The click is meant to fail.

Node pid 43280. Exit 1. Wall 5725 ms. Start 2026-12-07 00:22:11.972, end 00:22:17.697. Envelope `ms` 5190. The launcher's flags: `secretInStdout` true, `secretInStderr` false, `maskedInStdout` false. The envelope `err.msg` is the timeout, and the sentence in it contains the token in clear text. Expected: masked in every printed output. MISMATCH for the CLI envelope.

In the run record (launch `20261207-002213-bfa5`) the same sentence is masked in some places and not in others:

- `log.jsonl` phrase entry: `click the "******" Button`
- `log.jsonl` step entry `msg`: the same sentence with the token in clear text
- `record.json` `errors[0].msg` Playwright call log: the token is inside `getByRole('button', { name: /^\s*<token>\s*$/u` and the `pb=` operand `shown` value is `******`
- frozen attachment file name: `attachments/0-frozen-click-the-<token>-button.gz`
- `watch.ndjson` step title: the token in clear text

Expected: masked in the record. MISMATCH. The phrase line and the `pb=` operand are masked. The step line, the call-log regex, the frozen file name, and the watch log are not.

### ReportPortal

Fake server pid 15700, `127.0.0.1:50556`, then after a restart pid 49096, `127.0.0.1:51663`. Both were stopped. Master `reportPortal` is `{ endpoint: http://127.0.0.1:<port>/api/v1, project: shop, pictures: failure }`. One test sets `pictures: 'every'`. The key is `PLAYBLOCKS_SECRET_REPORT_PORTAL_API_KEY`.

Before `npm i` in scratch, this clone already has `@reportportal/agent-js-playwright` 5.5.0 (`npm ci` installs it; it is a devDependency). `loadAgent` tries the project and then the copy beside PlayBlocks, so the not-installed line was not produced. The tests still ran. Command `test tests/rp.spec.ts`. Node pid 18000. Exit 1. Wall 7522 ms. Start 2026-12-07 00:23:36.271, end 00:23:43.793. Envelope `ms` 6973: `1 failed, 2 passed` (the missing button, timeout 800 ms). `keyInStdout` false, `keyInStderr` false.

The server logged 34 requests. All 34 had `authMatch` true and `keyInBody` false. A scan of that launch's result files found 0 copies of the key. Launch `POST /api/v1/shop/launch` name `pb-r5-b8`, finish `PUT /api/v1/shop/launch/id-1/finish`. Nested items include suite `rp.spec.ts` and STEP items for the three tests and their sentences. PNG posts: `rp-pass_screenshot: Shop`, and `rp-every-picture_after: click the "Press" Button`. The failing test's record has `after: click the "Missing" Button`, and that png was not posted. `pictures: failure` is documented as sending the failure's picture. MISMATCH for that picture. `pictures: every` did send the step picture. matches for that mode. The passing test's `after:` picture was not posted, which is what failure mode says about passing steps.

`npm install @reportportal/agent-js-playwright --prefix C:\pb\gcc\scratch5\b8` added 37 packages in the scratch project (the junctions had to be put back afterwards; the repo's git status stayed clean). The same tests again, node pid 61516, exit 1, wall 7463 ms, start 2026-12-07 00:25:36.088, end 00:25:43.551. Again 34 requests, 2 pngs, key absent from stdout, stderr, and request bodies. The not-installed error was still not seen, because the agent was now installed in both places.

The reporter's `PlayBlocks ReportPortal: N distinct pictures sent` line was not in stdout or stderr of either run.

Verdict: partly fixed. The block is listed, a secret in the file is refused, and ReportPortal on 127.0.0.1 sends a launch, nested steps, and the `every` picture, with the key out of the body and the saved results. The environment token is not masked in the CLI envelope or in every record field. `pictures: failure` did not send the failing step's picture. The not-installed error did not run, because this clone already contains the agent.

## B9. Remote machines, localhost only

Commits `88b1aa5`, `ff2323a`, `fb3b959`. The server stayed on `127.0.0.1`. The default bind `0.0.0.0` was not tested. No firewall window appeared (`wins-fw.exe` printed `NONE` before the share server listened, after it listened, and after it stopped). `machines.run` was not called: it dispatches a GitHub Actions workflow and needs `GITHUB_TOKEN`. The map the initiator would serve was exercised locally instead.

### Serve, status, pause, resume, log

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js machine serve --port 4471 --host 127.0.0.1 --allow 127.0.0.1 --name loop-vdi --state-dir C:\pb\gcc\scratch5\b9\state --slots 2
```

Node pid 54504. Still running at the end of this section (stopped in Cleanup). stderr:

```
PlayBlocks machine server "loop-vdi" on port 4471, PlayBlocks 0.0.0; certificate 28:6E:49:38:79:65:90:D8:76:32:D8:F5:07:8B:3F:31:79:28:92:73:5B:E6:3D:C1:AF:B2:BB:9D:14:55:62:EC
```

`netstat -ano -p tcp` showed `TCP 127.0.0.1:4471 0.0.0.0:0 LISTENING 54504`. matches loopback. The state directory is scratch. Its key and certificate were not committed.

`machine status --port 4471 --state-dir C:\pb\gcc\scratch5\b9\state`. Node pid 60536. Exit 0. Wall 555 ms. Start 2026-12-07 00:28:26.539, end 00:28:27.094. Envelope `ms` 28:

```
{"ok":true,"op":"machine.status","ms":28,"items":[{"running":true,"fingerprint":"28:6E:49:38:79:65:90:D8:76:32:D8:F5:07:8B:3F:31:79:28:92:73:5B:E6:3D:C1:AF:B2:BB:9D:14:55:62:EC","name":"loop-vdi","playblocks":"0.0.0","playwright":"1.65.2","tags":[],"queue":{"slots":2,"inUse":0,"waiting":0,"tickets":[]},"sessions":[],"grid":null}]}
```

Expected: running, name loop-vdi, empty queue. matches.

`machine pause --state-dir C:\pb\gcc\scratch5\b9\state "review pause"`. Node pid 19228. Exit 0. Wall 521 ms. Start 00:28:27.096, end 00:28:27.617. Envelope `ms` 2:

```
{"ok":true,"op":"machine.pause","ms":2,"items":[{"paused":{"by":"local","at":1796628507601,"reason":"review pause","where":"local"}}]}
```

matches. Status while paused, node pid 80448, exit 0, wall 538 ms, start 00:28:27.618, end 00:28:28.156, envelope `ms` 26, includes `"paused":{"by":"local","at":1796628507601,"reason":"review pause","where":"local"}`. matches.

`machine resume --state-dir C:\pb\gcc\scratch5\b9\state`. Node pid 11184. Exit 0. Wall 522 ms. Start 00:28:28.157, end 00:28:28.679. Envelope `ms` 1: `{"ok":true,"op":"machine.resume","ms":1,"items":[{}]}`. matches. Status after resume, node pid 19808, exit 0, wall 554 ms, start 00:28:28.680, end 00:28:29.234, envelope `ms` 26, same shape as the first status and no `paused` field. matches.

`machine log --state-dir C:\pb\gcc\scratch5\b9\state` before the tests. Node pid 35108. Exit 0. Wall 528 ms. Start 00:28:29.235, end 00:28:29.763. Envelope `ms` 1:

```
{"ok":true,"op":"machine.log","ms":1,"items":[{"at":"2026-12-07T07:28:14.618Z","type":"server.start","name":"loop-vdi","port":4471,"relay":null,"playblocks":"0.0.0"}]}
```

UTC 07:28 is MST 00:28. matches a start line. Later log lines are quoted redacted below (`<user>`, `<host>`). The raw log was not committed.

### runOn: browser and Notepad

Project `C:\pb\gcc\scratch5\b9\proj`. Master `runOn` is `loop-vdi` at `127.0.0.1:4471` with that fingerprint. No `--org`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/remote.spec.ts
```

Node pid 76480. Exit 1. Wall 14443 ms. Start 00:28:49.177, end 00:29:03.620. Envelope `ms` 13905: `1 failed, 1 passed`. The failure is the Notepad test. The browser test passed: Save visible, `$MACHINE.name` is `loop-vdi`, `$MACHINE.here` is `false`. matches remote mode for the browser step.

The Notepad failure on that run was case: `nothing matches the "Text Editor" Textbox` with Fix `"Text editor" differs only in letter case`. The spec used double quotes. That is the spec, not the machine. The spec was changed to single quotes and rerun.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/remote.spec.ts --grep notepad
```

Node pid 77496. Exit 1. Wall 14288 ms. Start 00:29:13.750, end 00:29:28.038. Envelope `ms` 13763:

```
expected the 'Text Editor' Textbox to be value "hello", but it has value "hello from PlayBlockshello"
```

The step did type. Windows Notepad restored this review's earlier unsaved text `hello from PlayBlocks` and the five characters were appended. The machine log for run `20261207-002915-a9c1` has `queue.enter` kind `desktop`, `desktop.attach` target `notepad.exe`, and:

```
{"at":"2026-12-07T07:29:20.735Z","type":"cmd","login":"loopback:<user>","run":"20261207-002915-a9c1","ip":"127.0.0.1","op":"desktop.call","args":{"fn":"type","args":["<5 characters>",{"slow":0}]}}
```

Typed text is masked. matches. The window was closed afterwards (a title list showed no Notepad).

A third run selected the text first (`press "Control+A"`, then enter `pb-r5-note`). Node pid 76652. Exit 1. Wall 12078 ms. Start 00:30:26.023, end 00:30:38.101. Envelope `ms` 11544:

```
loop-vdi: Cannot read properties of null (reading 'button'); in "enter \"pb-r5-note\" into the 'Text Editor' Textbox"
```

Log, redacted:

```
{"at":"2026-12-07T07:30:35.539Z","op":"desktop.call","args":{"fn":"keys","args":["Control+A"]}}
{"at":"2026-12-07T07:30:36.189Z","op":"desktop.call","args":{"fn":"click","args":[-1189,488,null]}}
{"at":"2026-12-07T07:30:36.190Z","type":"cmd.error","op":"desktop.call","msg":"Cannot read properties of null (reading 'button')"}
```

The click x is -1189, which is on the left monitor (that monitor starts at x = -1920). The third argument is null, and the helper reads `.button` on it. Expected: select-all then type. MISMATCH. The window was closed. No further Notepad retry.

### desktop.scan

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js desktop scan
```

cwd `C:\pb\gcc\scratch5\b9\proj`. Node pid 47824. Exit 0. Wall 547 ms. Start 00:36:21.379, end 00:36:21.926. Envelope `ms` 2:

```
{"ok":true,"op":"desktop.scan","ms":2,"items":[{"file":"tests/remote.spec.ts","test":"browser on the machine","desktop":false,"may":[]},{"file":"tests/remote.spec.ts","test":"notepad on the machine","desktop":true,"may":[]}]}
```

Expected: the Notepad test takes the desktop lease, the browser test does not. matches.

### Relay

Key: 24 random bytes, hex, held only in the process environment. Not written to a file.

```
machine relay --port 4472 --host 127.0.0.1
machine serve --host 127.0.0.1 --allow 127.0.0.1 --name behind-nat --state-dir C:\pb\gcc\scratch5\b9\relay-state --slots 1 --relay 127.0.0.1:4472 --relay-only
```

Relay pid 37500, behind-nat pid 30960. Started 2026-12-07 00:36:21.416 MST. Both stopped with `taskkill /PID <pid> /T /F` at 00:36:23.307.

```
PlayBlocks relay on port 4472
PlayBlocks machine server "behind-nat" through the relay, PlayBlocks 0.0.0; certificate E2:DC:0C:B7:E3:88:CB:36:73:C8:FE:CA:E9:20:DE:64:5E:98:10:88:22:98:B0:04:96:EA:ED:10:58:E7:28:1E
```

A client dialed `127.0.0.1:4472` only. Connect 31 ms. `machine.name` `behind-nat`, PlayBlocks `0.0.0`, Playwright `1.65.2`, slots 1. Screens reported by the machine: 1920x1080 at 0,0 scale 1 primary, and 1920x1080 at -1920,3 scale 1. matches. A second client with a different key failed in 3 ms: `the relay 127.0.0.1:4472: bad key`. matches.

### Whole-run stream-back

No initiator polling. `POST https://127.0.0.1:4471/pb/map` with the local key and `{ op: results, run: r5-kept-1 }`. HTTP 200 in 22 ms at 00:36:21.400 MST:

```
{"ok":true,"result":{"kept":"machine"}}
```

Expected when nobody is serving the run. matches. The handler does not write those bytes on the initiator.

Then an initiator polled `map.serve` for run `r5-stream-1` and answered with the product's `answerMap`, writing into `C:\pb\gcc\scratch5\b9\raw\stream-results`. A passing browser test ran with `PLAYBLOCKS_MACHINE_LOCAL=1`, `PLAYBLOCKS_MACHINE_DIR` the scratch state dir, `PLAYBLOCKS_MACHINE_PORT=4471`, `PLAYBLOCKS_MACHINE_NAME=loop-vdi`, `PLAYBLOCKS_RUN_ID=r5-stream-1`. Test pid 18500. Exit 0. About 3367 ms. 2026-12-07 00:36:27.942 to 00:36:31.190 MST.

The initiator received `op: results` at 07:36:31.040Z and `answerMap` returned `{"written":6}`. Paths:

```
stream-a-passing-browser-step-ae0e203c-r0/analysis.json
stream-a-passing-browser-step-ae0e203c-r0/attachments/0-watch-ndjson-741bfca5aee1a067781ee5699b8dd9d3b56482d7.ndjson
stream-a-passing-browser-step-ae0e203c-r0/log.jsonl
stream-a-passing-browser-step-ae0e203c-r0/record.json
stream-a-passing-browser-step-ae0e203c-r0/spec.ts
launch.json
```

All six are under the results directory. A second post sent `inside.txt` and `../escape.txt`. HTTP 200 `{"ok":true,"result":{"written":1}}`. `inside.txt` exists in the results directory. `escape.txt` does not exist beside the results directory or beside its parent. matches: records arrive, and a path that leaves the folder is not written. The results folder itself contains host and user fields, so it was not committed.

### Screen share

Off, on the server that was started without `--screen-share`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js machines screen loop-vdi
```

cwd the proj. Node pid 13268. Exit 1. Wall 588 ms. Start 00:36:21.397, end 00:36:21.985. Envelope `ms` 40:

```
{"ok":false,"op":"machines.screen","ms":40,"err":{"code":"E_DENIED","msg":"loop-vdi: screen sharing is off on this machine","retry":false,"fix":"its owner turns it on in the machine's own configuration (screenShare)"}}
```

Expected. matches.

On, a second server, pid 49336, port 4473, `--host 127.0.0.1 --allow 127.0.0.1 --screen-share --share-minutes 1`. `netstat` showed `TCP 127.0.0.1:4473 0.0.0.0:0 LISTENING 49336`. Workbench `--open false --port 4475`, pid 5540, cwd a scratch project whose master lists only `share-vdi`. Headless Chromium opened `http://127.0.0.1:4475/`, clicked `#machines`, and the popup's Watch button was clicked at 07:39:16Z. No page screenshot was taken. The machine log:

```
{"at":"2026-12-07T07:39:16.355Z","type":"screen.share.start","login":"loopback:"}
{"at":"2026-12-07T07:39:16.911Z","type":"cmd.error","op":"screen.frame","msg":"UI Automation: no window is attached (the desktop helper restarted); start the session again"}
{"at":"2026-12-07T07:39:16.917Z","type":"screen.share.end","why":"bye"}
```

No `desktop.call` in that log. The Watch button only calls `machines.screen`. The picture never arrived (`naturalWidth` stayed 0 for 30 s), so there is no byte count, hash, or pixel size, and no frame file to delete.

The same call from the CLI, server pid 73308 then again pid 2796, both on `127.0.0.1:4473`, `--share-minutes 1`. Second call: client pid 52096, exit 1, wall 1115 ms, envelope `ms` 584:

```
{"ok":false,"op":"machines.screen","ms":584,"err":{"code":"E_STATE","msg":"share-vdi: UI Automation: no window is attached (the desktop helper restarted); start the session again","retry":false}}
```

Server stdout in that same second:

```
PlayBlocks machine: screen being shared with loopback:
```

There is no "no longer shared" line. The log ends the share with `why: bye` when the client disconnects, not `why: time limit`. Expected: a view-only frame, then stop at 1 minute. The view-only guard holds (no input command). The frame and the time limit do not. MISMATCH.

`screen.frame` calls `backend.screenshot`, and the PowerShell `screenshot` command calls `Front`, which calls `Need`. `Need` throws when `RootH` is zero. Each `screen.frame` builds a new helper that has never attached a window, so the first frame always throws. The time limit is checked only after a frame has started, and this frame never finishes.

The stuck headless browser from the Workbench drive (node pid 79004, chrome-headless-shell pids 46684, 62408, 42900, 71104, 66844) was stopped with `taskkill /PID 79004 /T /F`. Share servers 49336, 73308, and 2796 were stopped the same way.

### machine install, files only

cwd `C:\pb\gcc\scratch5\b9\setup` (not the repo):

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js machine install --repo example/example --allow 127.0.0.1 --org example --name loop-vdi --port 4471 --out machine-setup
```

Node pid 1932. Exit 0. Wall 524 ms. Start 00:36:27.110, end 00:36:27.634. Envelope `ms` 2. Files written only under that scratch directory: `machine-setup/install-machine.ps1`, `machine-setup/install-machine.sh`, `.github/workflows/playblocks-machine.yml`. The script was not executed. It does not call `netsh` or `New-NetFirewallRule`. It would, if someone ran it:

- `npm install playblocks@0.0.0` and `npx playwright install` under the user profile
- register scheduled task `PlayBlocks machine server` at logon, `RunLevel Limited`, and start it
- the server command is `npx --no-install playblocks machine.serve --port 4471 --allow 127.0.0.1 --org example --name loop-vdi` with no `--host`, so the code default `0.0.0.0` would apply
- if `-RunnerToken` is passed, download the GitHub actions runner, `config.cmd` against `https://github.com/example/example`, register scheduled task `PlayBlocks runner` at logon, and start it

The workflow sets `PLAYBLOCKS_MACHINE_LOCAL=1`, checks out the ref, runs `npx playblocks test`, and uploads `playblocks-results`.

Verdict: partly fixed. Loopback serve, status, pause, resume, log, the browser `runOn` test, the desktop lease, masked typing, `desktop.scan`, the relay, and stream-back behave as documented. The Notepad select-all path throws on a null button. A screen share announces and logs, then the first frame throws, so the 1 minute limit was not reached and no frame was measured.

## B10. pictureReach

Commit `ff2323a`. Five separate processes, cwd `C:\pb\gcc\scratch5\b10\proj`, spec `tests/reach.spec.ts`. Headed runs set `PLAYBLOCKS_HEADED=1`. No picture was wider than the page, so nothing was deleted as a screen capture.

| Run | pid | Exit | Wall | Start–end (MST) | Envelope ms | Passed |
| --- | --- | --- | --- | --- | --- | --- |
| headed page | 35724 | 0 | 3499 | 00:46:40.817–00:46:44.316 | 2963 | 1 |
| headed window | 67892 | 0 | 3865 | 00:46:44.318–00:46:48.183 | 3351 | 1 |
| headed screen | 37276 | 0 | 4385 | 00:46:48.183–00:46:52.568 | 3880 | 1 |
| headless screen | 21344 | 0 | 3564 | 00:46:52.569–00:46:56.133 | 3033 | 1 |
| headless window | 47076 | 0 | 3362 | 00:46:56.134–00:46:59.496 | 2843 | 1 |

Command shape: `node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/reach.spec.ts --grep "reach <which>"`.

PNG measurements (IHDR, sha256 of the file):

| Launch | Which | px | bytes | sha256 |
| --- | --- | --- | --- | --- |
| 20261207-004642-5a00 | headed page | 1280×720 | 7751 | `82158c5baaeeb72c600181a7055bdeddb32de6332f7bf25ae92454813b76d163` |
| 20261207-004645-c4d6 | headed window | 1280×720 | 8316 | `75f1b5b467b11d70f186706315066dc1d8e99bebb25799ffff4a2743a1f2069c` |
| 20261207-004649-82f9 | headed screen | 1280×720 | 8083 | `9368d9c998ec8252a610ef6c4c227d8f6255edabe5e2cde9bcbbd795862153b4` |
| 20261207-004653-fc52 | headless screen | 1280×720 | 8083 | same as headed screen |
| 20261207-004657-5493 | headless window | 1280×720 | 8316 | same as headed window |

The two monitors are 1920×1080 at x=0 and 1920×1080 at x=-1920, so a `screen` picture would be 3840×1083. None of the files is that size. They are the page viewport.

Headed `page`: the log has a shot and no fallback note. 1280×720. matches.

Headed `window`: expected the browser window this run launched. The file is 1280×720 and the same bytes as the headless window run's page picture. The log has no `pictureReach` note. MISMATCH.

Headed `screen`: expected a picture of both monitors. The file is 1280×720, the same bytes as the headless screen run, and the log has no fallback note. It does not cover both monitors. MISMATCH. No screen file was written, so none was deleted.

Headless `screen`, log of launch `20261207-004653-fc52` (two clicks):

```
{"id":16,"t":469,"k":"log","msg":"pictureReach screen: no desktop here (headless, or no screen helper), so pictures show the page"}
{"id":17,"k":"shot","msg":"after: click the \"Go\" Button","ref":["img:9368d9c998ec"]}
{"id":26,"k":"shot","msg":"after: click the \"Go\" Button","ref":["img:9368d9c998ec"],"d":{"same":true}}
```

The note is one line. matches.

Headless `window`, launch `20261207-004657-5493`:

```
{"id":15,"k":"log","msg":"pictureReach window: no desktop here (headless, or no screen helper), so pictures show the page"}
```

One note, then a page shot. matches.

Why the headed wide shots became page shots: `pictureAtReach` asks the PowerShell helper to screenshot, and that command calls `Front` then `Need`. A new helper has no attached window, so `Need` throws. `attachScreenshot` catches that and takes the page picture, and the fallback note is only written when the rectangle or the helper is missing, not when the screenshot throws.

Verdict: partly fixed. Headless falls back to the page and says so once. Headed `page` is the page. Headed `window` and `screen` are also the page, with no note.

## B11. Efficiency trial

Commit `a407acf`. No other agent was started. cwd `C:\pb\gcc\scratch5\b11\proj`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js trial start --agent grok --script efficiency --variant plain
```

Node pid 7848. Exit 0. Wall 533 ms. Start 2026-12-07 00:48:34.494, end 00:48:35.027. Envelope `ms` 2. It wrote `trials/efficiency-demo` and returned four tasks: `why-failed`, `find-value`, `brief-message`, `fix-selector`. matches.

The demo tests, cwd `trials\efficiency-demo`:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test
```

Node pid 47552. Exit 1. Wall 12277 ms. Start 00:48:35.028, end 00:48:47.305. Envelope `ms` 11765: `2 failed, 2 passed`. checkout timed out at 2000 ms on `click the "Pay" Button`. search timed out at 1500 ms on `click the "Search" Button`. transfer and save passed. Expected for this demo. matches.

What the records showed, which is what the answers used:

- checkout `error-context.md`: `The composite: n3 (button "Pay") is covered by n4 (div)` and the text `We use cookies`.
- transfer log: `enter "4417" into the "Account" Textbox`.
- save log: `appeared: status status "Saved for later"`.
- search screen: the button's name is `Find`.

Answers, each exit 0, envelope `ms` 1:

| Task | pid | Wall | Start–end | Answer | next |
| --- | --- | --- | --- | --- | --- |
| why-failed | 81596 | 539 | 00:49:11.576–00:49:12.115 | a cookie banner covers the Pay button | find-value |
| find-value | 11656 | 525 | 00:49:12.116–00:49:12.641 | 4417 | brief-message |
| brief-message | 50532 | 528 | 00:49:12.642–00:49:13.170 | Saved for later | fix-selector |
| fix-selector | 13500 | 521 | 00:49:13.171–00:49:13.692 | click the "Find" Button | trial stop |

`trial stop`, pid 75340, exit 0, wall 537 ms, start 00:49:13.693, end 00:49:14.230, envelope `ms` 6. `report.json` tasks:

```
why-failed     right true   calls 0  tok 0  ms 37090
find-value     right true   calls 0  tok 0  ms 526
brief-message  right true   calls 0  tok 0  ms 528
fix-selector   right true   calls 0  tok 0  ms 524
```

`variant` is `plain`. Each task has its own right, calls, tok, and ms. matches. calls and tok are 0 because the demo run used the demo folder as its cwd, so those calls were not in this trial's log, and `trial.answer` is excluded from the task's call count. The 37090 ms on the first task is the clock from the trial start through the demo run to the first answer.

The efficiency script has no desktop task. Its four tasks are browser tests, and they ran on this machine. The guide's "every tool" script is the one that says to open Notepad; that script was not this check.

Verdict: works.

## B12. Windows e2e

`npm run test:e2e` (every `*.e2e.ts`, then the leak check) was not run. This section is `npm run check` and `node --test` on the e2e files for the areas this round touched, plus `src/driver-windows/notepad.e2e.ts` alone afterwards. Tests were not edited.

### `npm run check`

```
npm run check
```

cwd `C:\pb\gcc\r5\repo`. The saved run is pid 53788. Exit 1. Wall 32917 ms. Start 2026-12-07 00:54:46.722, end 00:55:19.639. Expected: exit 0.

`typecheck` (`tsc -p tsconfig.json`) printed no error. `lint` (`biome check src scripts`) printed `Checked 566 files in 164ms. No fixes applied.` and `Found 109 warnings.` The warnings did not stop the chain. `check:boundaries` printed `boundary check ok`. `check:licenses` printed `license check ok`. `test:unit` then failed.

The saved log is 29204 bytes. Counted in it: 492 green `.` marks and 1 red `X`. The file ends at the assertion object. It has no `# tests` line, so this report does not quote a runner total beyond those marks.

The one failure, `src/driver-mac/mac.test.ts:119`, 116.5659 ms:

```
AssertionError [ERR_ASSERTION]: Python was not found; run without arguments to install from the Microsoft Store, or disable this shortcut from Settings > Apps > Advanced app settings > App execution aliases.

9009 !== 0
```

The test runs `python3 -c` to parse the Linux helper. If spawn sets `py.error` it returns. Here `python3` is the Windows Store alias: it starts, exits 9009, and `py.error` is empty, so the status check fails. Expected: the unit suite passes on this machine, or this test skips when Python cannot compile the script. MISMATCH.

An earlier `npm run check` in this same session also exited 1 on the same assertion (that run's failure duration was 165.4095 ms). The numbers above are the saved re-run.

### Touched-area e2e

```
node --test --test-concurrency=1 --test-force-exit --test-timeout=180000 src/remote/screenshare.e2e.ts src/steps/remote.e2e.ts src/steps/clips.e2e.ts src/steps/reach.e2e.ts src/steps/partshot.e2e.ts src/steps/frozen.e2e.ts src/steps/reportportal.e2e.ts src/records/timeline.e2e.ts src/records/evidence.e2e.ts src/records/tracelog.e2e.ts src/records/records.e2e.ts src/watch/watch.e2e.ts src/workbench/machines.e2e.ts src/workbench/flipbook.e2e.ts src/workbench/settings44.e2e.ts src/record-tools/trialefficiency.e2e.ts
```

cwd the repo. Runner pid 66348. Exit 1. The log file was created 2026-12-07 00:50:10 and last written 00:51:57. The tool's wall time was 107.17 s. Expected: pass.

```
# tests 21
# suites 0
# pass 20
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 106905.968
```

The failure is `not ok 13`, `src/steps/remote.e2e.ts:39`, duration_ms 7863.2385. The suite assertion at line 98 expected the generated project to pass 3 tests. The third test expects `run` of the saved flow to reject with `/no desktop reserved/`. The message received was `Cannot read properties of undefined (reading 'exports')` at `flows/notes.ts:7:19`. MISMATCH.

The same file alone, after the batch, pid 15088. Exit 1. Wall 10429 ms. Start 00:57:24.783, end 00:57:35.212. `duration_ms` 10247.5801. `# tests 2`, `# pass 1`, `# fail 1`, `# skipped 0`. The guards test passed (1737.0936 ms). The remote-mode test failed again with the same `exports` TypeError (7944.4756 ms). The loopback machine server from B9 was still listening on 127.0.0.1:4471 during both runs; this file starts its own server on a free port and sets `PLAYBLOCKS_UIA_FIXTURE`. No `PLAYBLOCKS_*` variable was set in the shell.

### Notepad e2e

Run alone, after the batch. Nothing else of this review was driving the desktop.

```
node --test --test-concurrency=1 --test-force-exit --test-timeout=300000 src/driver-windows/notepad.e2e.ts
```

pid 47996. Exit 0. Wall 60770 ms. Start 2026-12-07 00:56:03.325, end 00:57:04.095.

```
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 60076.0018
```

`ok 1` duration_ms 57100.5222. `ok 2` (Caps Lock toggled and put back) duration_ms 2740.5224. Expected: both pass on this desktop. matches.

Verdict: new failure. The Notepad e2e passes. `npm run check` and `src/steps/remote.e2e.ts` do not.

## 125% and 150%

### 125%

The orchestrator set Windows display scaling to 125% on both monitors, live, with no sign-out. This pass did not change the scale, the registry, or Windows Settings, and did not run `dpi.ps1`. A fresh per-monitor-aware process recorded `C:\pb\gcc\r5\scale\verified-125.txt`:

```
perMonitorV2Aware=True
\\.\DISPLAY5 bounds=(0,0,1920x1080) effectiveDpi=120 scale=125% primary=True
\\.\DISPLAY6 bounds=(-1920,3,1920x1080) effectiveDpi=120 scale=125% primary=False
```

Physical bounds stay 1920×1080. Effective DPI is 120, which is 125% of 96. The Notepad this pass launched sat on the left monitor. Raw files are in `docs/review/grok-casita-retest-5-2026-12-07/scale-125/`. The first pass's scratch was already gone, so its timeline run could not be reopened. The flipbook below is this pass's 125% run.

What `frame.scale` means here. `guide/` does not define it. `scaleFacts` in `src/driver-windows/driver.ts` (lines 40–42) does:

```
device pixels per box unit is the window's DPI over 96 for an unaware helper (its boxes are scaled), the DPI over the
system DPI for a system-aware one, and 1 for a per-monitor aware one (its boxes are real pixels).
```

Judgment call 115 says the same thing, and names `meta.dpiAware`. Call 116 says the window picture is PrintWindow (full content, per-monitor aware), then scaled to the boxes' pixels. `PLAYBLOCKS_DPI_AWARE` was empty, so the helper stays system-aware (`aware === 1`). For that helper `scale = dpi / systemDpi`. This pass judges against that definition. The round 4 prompt expected scale 1.25 and dpi 120, which is the unaware formula (dpi / 96).

#### `frame.scale`, the icon mark, and the on-screen boxes

`host serve` stayed up for the desktop session. Node pid 79488, cwd `C:\pb\gcc\scratch5\host`, listen 127.0.0.1 port 64044. Stopped in the cleanup below.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js session start --app notepad.exe
```

Node pid 52452. Exit 0. Wall 1292 ms. Start 2026-12-07 01:26:35.017, end 01:26:36.309. Envelope `ms` 1065. Session `s1`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snapshot
```

Node pid 27016. Exit 1. Wall 531 ms. Start 01:26:36.410, end 01:26:36.941. Envelope:

```
{"ok":false,"op":"snapshot","ms":0,"err":{"code":"E_UNKNOWN_OP","msg":"unknown operation \"snapshot\"","retry":false,"fix":"list operations with: playblocks ops","candidates":["snapshot.viewer","snapshot.query","snapshot.outline","snapshot.at","snapshot.node","snapshot.evidence","snapshot.replay"]}}
```

Same result as A3. `snap` is the verb that writes the file. This is not a scale failure.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snap
```

Node pid 37624. Exit 0. Wall 523 ms. Start 01:26:37.046, end 01:26:37.569. Envelope `ms` 302. File `.playblocks\snapshots\s1-1.json`, title `Untitled - Notepad`, 45 visible.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot window.png
```

Node pid 14700. Exit 0. Wall 260 ms. Start 01:27:50.518, end 01:27:50.778. Envelope `ms` 41, 34325 bytes. Picture: `scale-125/window.png`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snapshot viewer .playblocks\snapshots\s1-1.json --out viewer-cli.html
```

Node pid 10376. Exit 0. Wall 657 ms. Start 01:28:25.161, end 01:28:25.818. Envelope `ms` 114, `picture` false. The desktop snapshot still does not set `file.screenshot`, same as A4. A viewer built beside `window.png` (`scale-125/viewer-on.html`) draws 43 boxes and 0 off-screen boxes.

From `s1-1.json`, saved in `scale-125/measure-on.json` before `session stop` removed the snapshot:

```
meta {"title":"Untitled - Notepad","app":"notepad.exe","capturedAt":"2026-12-07T08:26:37.431Z","dpi":120,"dpiAware":"system"}
frame {"scroll":{"x":0,"y":0},"origin":{"x":-1840,"y":83},"scale":1,"screen":{"x":-1920,"y":3,"w":1920,"h":1020}}
viewport {"width":1503,"height":840}
```

`frame.screen` is the left monitor's work area (no taskbar): x=-1920, y=3, 1920×1020. At 100% that height was 1032. The window origin is on that monitor. The PNG is 1503×840, the same as the viewport. 1503 / 1202 = 1.25 and 840 / 672 = 1.25, against the 100% viewport in A4. `frame.scale` stays 1 because the helper is system-aware and `meta.dpi` is 120, the same as the system DPI on this monitor (`scale = 120 / 120`).

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `frame.scale`, `meta.dpi`, `meta.dpiAware`, `frame.screen` | the docs: scale 1 for a system-aware helper when the window DPI equals the system DPI; dpi 120 | scale 1, dpi 120, dpiAware `system`, screen the left work area 1920×1020 | matches the code comment and call 115 |
| the round 4 prompt's scale | scale 1.25 and dpi 120 | scale 1 and dpi 120 | dpi matches; scale matches the docs, and the round 4 prompt's 1.25 is the unaware formula |
| PNG size equals the viewport | 1503×840 | 1503×840, 34325 bytes | matches |
| CLI `snapshot` with no subcommand | a file, or an alias of `snap` | `E_UNKNOWN_OP` | same as A3; `snap` wrote the file |
| CLI viewer embeds the screenshot | a picture | `picture: false` | same as A4 |

The system icon is menuitem `n42` "System", box `9,9,28,28`. Blue pixels (B > R+30, B > G+10, B > 80) inside a 30 px pad: 245 pixels, 102 inside the box. Bounds `x=30 y=22 w=15 h=17`, so the mark's right edge is x=45 and its bottom is y=39. The box ends at x=37 and y=37. The mark runs 8 px past the right and 2 px past the bottom. Round 4 recorded 8 px right and 2 px bottom at 125%. At 100% (A4) the same mark was 6 px right and 2 px bottom on a 22×22 box. Picture: `scale-125/window.png`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| system icon mark past its box at 125% | 8 px right, 2 px bottom | 8 px right, 2 px bottom | matches |

File, Edit, and View were measured again with a 4 px pad and luma under 80. A 12 px pad on File reaches a line above the word and reports `pastTop` 12; that is not the glyph. With the 4 px pad every glyph of those three words is inside its box (`scale-125/pad4-typed.json`, on `window-typed.png`, after the word Scale was typed). The empty text editor on the first picture had no ink. The tab title and the word Scale use luma under 80. Status-bar text is gray (luma under 80 finds nothing); luma under 140 finds the glyphs.

| Control | Box | Glyph bounds | pastRight | pastBottom | Verdict |
| --- | --- | --- | --- | --- | --- |
| File | 13,52 52×40 | 27,67 23×13 | -15 | -12 | inside |
| Edit | 75,52 55×40 | 90,67 27×13 | -13 | -12 | inside |
| View | 140,52 62×40 | 153,67 36×13 | -13 | -12 | inside |
| tab "Scale. Modified." | 63,12 307×40 | dark 80,27 33×11; gray text to 263 px wide | -27 | -14 | inside |
| text editor, the word Scale | 8,93 1487×699 | 29,117 48×13 (115 px) | -1418 | -662 | inside |
| Line 1, Column 6 | 28,802 76×20 | 38,807 65×11 | -1 | -4 | inside |
| 5 characters | 139,802 82×20 | 141,807 79×11 | -1 | -4 | inside |
| Plain text | 392,792 78×40 | 401,807 60×11 | -9 | -14 | inside |
| Zoom | 1032,802 39×20 | 1037,807 33×11 | -1 | -4 | inside |
| Windows (CRLF) | 1117,802 114×20 | 1122,807 107×13 | -2 | -2 | inside |
| UTF-8 | 1327,802 45×20 | 1332,807 38×11 | -2 | -4 | inside |

Negative `past*` means the ink stops inside the box. The closest status glyphs are 1 px inside the right edge. No black rows (a row was counted when 98% of its pixels were under RGB 12): `blackRowCount` 0. Glyphs are visible. matches.

The typed picture's snap, after clicking the text editor and typing Scale:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js act click "the \"Text editor\" Textbox"
```

Node pid 80204. Exit 0. Wall 303 ms. Start 01:34:13.825, end 01:34:14.128. Envelope `ms` 78, ref `n2`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js act type "the \"Text editor\" Textbox" --text Scale
```

Node pid 28284. Exit 0. Wall 367 ms. Start 01:36:51.262, end 01:36:51.629. Envelope `ms` 133, ref `n2`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snap
```

Node pid 34752. Exit 0. Wall 285 ms. Start 01:36:59.589, end 01:36:59.874. Envelope `ms` 66. Title `*Scale - Notepad`, file `s1-5.json`. Scale 1, dpi 120, dpiAware `system`, origin still -1840,83, screen unchanged, viewport 1503×840.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot window-typed.png
```

Node pid 36604. Exit 0. Wall 241 ms. Start 01:36:59.979, end 01:37:00.220. Envelope `ms` 23, 34714 bytes. Picture: `scale-125/window-typed.png`.

#### Off the bottom of the screen

This run's Notepad (the session's process) was moved with `MoveWindow` from a per-monitor v2 process, keeping the physical size 1503×840. The snap after the move has origin y=833. The work-area bottom is y=1023, and the window extends to y=1673, so the text editor and the status bar fall outside `frame.screen`. No other window was moved.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snap
```

Node pid 50328. Exit 0. Wall 275 ms. Start 01:37:21.987, end 01:37:22.262. Envelope `ms` 33. File `s1-6.json`.

```
meta {"title":"*Scale - Notepad","app":"notepad.exe","capturedAt":"2026-12-07T08:37:22.248Z","dpi":120,"dpiAware":"system"}
frame {"origin":{"x":-1840,"y":833},"scale":1,"screen":{"x":-1920,"y":3,"w":1920,"h":1020}}
viewport {"width":1503,"height":840}
```

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot window-off.png
```

Node pid 14108. Exit 0. Wall 257 ms. Start 01:37:22.360, end 01:37:22.617. Envelope `ms` 25, 33849 bytes. The PNG is 1503×840. `blackRowCount` is 0. The picture is still the whole window (the word Scale, the menus, the status bar), which is PrintWindow of the window, not a grab of the pixels on the monitor. Picture: `scale-125/window-off.png`.

The viewer built beside that PNG (`scale-125/viewer-off.html`) draws 42 boxes, 11 of them `off` (dashed): the window, the text editor and its group, the status-bar group, and the status texts "Line 1, Column 6", "5 characters", "Plain text", "Zoom", "Windows (CRLF)", and "UTF-8". The other 31 boxes stay on the work area. The CLI viewer (`snapshot viewer` of `s1-6.json`, node pid 39456, exit 0, wall 657 ms, 01:37:30.648–01:37:31.305, envelope `ms` 113) again reports `picture: false`. The icon mark is still 8 px past the right and 2 px past the bottom. File, Edit, View, the tab, the word Scale, and the status glyphs have the same bounds as the on-screen picture (`scale-125/pad4-off.json`).

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| off-screen boxes | dashed | 11 boxes class `off`, 31 not | matches |
| picture past the screen edge | no black rows; the window's own picture | 0 black rows; full window, glyphs visible | matches |
| `frame.scale` after the move | still 1, dpi 120 | scale 1, dpi 120, dpiAware `system` | matches |

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js session stop --all
```

Node pid 70912. Exit 0. Wall 257 ms. Start 01:38:04.677, end 01:38:04.934. Envelope `ms` 31, `{"stopped":1}`. No Notepad was left.

#### Part of the screen, the File item, 20 px around it

The test sentence, cwd `C:\pb\gcc\scratch5\tl`. The page fixture is what lets the sentence reach `boundingBox`. The spec closed the app in `finally`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/part.spec.ts
```

Node pid 3448. Exit 1. Wall 8431 ms. Start 01:38:46.260, end 01:38:54.691. Envelope `ms` 7906.

```
{"ok":false,"op":"test","ms":7906,"err":{"code":"E_ASSERT","msg":"1 failed, 0 passed: part.spec.ts:5 part of the Notepad File menu: TimeoutError: locator.boundingBox: Timeout 3000ms exceeded.; in \"take a screenshot of the \"File\" Menu item with 20 px around it\""}}
```

`actsInApp` in `src/steps/run.ts` does not include `screenshot`, so the sentence takes `attachPartScreenshot` on the page. Notepad has no page box. This is the same failure as B2. MISMATCH for the sentence. It is not a 125% scale failure. No Notepad was left after the test.

The desktop verb does crop the window picture. During the session above:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot --of "the \"File\" Menu item" --around 20 part-file.png
```

Node pid 55832. Exit 0. Wall 352 ms. Start 01:31:50.023, end 01:31:50.375. Envelope `ms` 134, 1119 bytes. Picture: `scale-125/part-file.png`.

File's box is `13,52,52×40`. `--around 20` asks for 92×80. `crop` in `src/select/pixels.ts` clamps to the picture. The box starts at x=13, so 7 px of the left margin fall outside the window picture, and the file is 85×80. The height is 80, with the 20 px margin above and below. The picture shows the word File. That is the clamped crop of the window picture, in the boxes' pixels.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| the sentence `take a screenshot of the "File" Menu item with 20 px around it` | a picture of that item | `locator.boundingBox` timeout on the page | MISMATCH, same cause as B2 |
| CLI `--of` picture size | box 52×40 plus 20 px each side, in box pixels (92×80), clamped to the picture | 85×80; 7 px of the left margin clamped off; height exact | matches |
| content | the File item | the word File | matches |

#### Desktop timeline

A short test opens Notepad, clicks File, hovers Save so the next capture still sees the menu (the same shape as the 100% pass's Notepad timeline), and closes the app. The first-pass run is not on disk. This run is launch `20261207-014526-9f70`, record `notepad-menu-timeline-b06e5907-r0`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/timeline.spec.ts
```

Node pid 82408. Exit 0. Wall 5141 ms. Start 01:45:24.952, end 01:45:30.093. Envelope `ms` 4615, passed 1. The app was closed in `finally`.

Log lines (`scale-125/quote-log.json`):

```
{"id":12,"t":2027,"k":"input","msg":"click at 39,72"}
{"id":16,"t":2139,"k":"delta","msg":"30 appeared, 0 changed, 0 went away"}
{"id":17,"t":2180,"k":"shot","msg":"appeared: menu","ref":["img:aff1b9db6f63"]}
{"id":18,"t":2187,"k":"input","msg":"hover at 158,319"}
```

`flip.json` is `v` 2, one frame, `w` 1503, `h` 840, image `aff1b9db6f63`, `t` 2180, `st` 3, `chg` 1, and no `boxes`. `chg` 1 with no boxes is the path in `src/records/shots.ts` when there is no previous picture to compare. The appeared picture (`scale-125/appeared-menu.png`) is 1503×840, the same grid as the viewport.

The menu's box was read from a snap taken while the menu was still open, after the hover (`scale-125/menu-snap.json`, capturedAt `2026-12-07T08:45:29.809Z`): dpi 120, dpiAware `system`, scale 1, origin -1840,83, viewport 1503×840. Menu `n4` box `13,92,290×547`. Save `n15` box `19,301,278×36`, whose center is 158,319, the hover point. File `n43` box `13,52,52×40`.

Inside that menu box the appeared PNG has 158100 near-white pixels, 415 other light pixels, and 115 dark pixels. The dark pixels are the word Scale in the editor (the same 115 px as the text-editor ink). The non-white pixels occupy only the top 38 px of the box (a light edge at y=92 plus that word) and do not run down the menu. The pixel at the Save center, 158,319, is RGB 249,249,249. The File menu is not drawn in the picture. A later PrintWindow of the main window (`menu-window.png`, not committed; it is the same kind of picture) also shows no popup. `driver.screenshot` tries `windowShot` first (`src/driver-windows/driver.ts` lines 721–727), which is the main window. The popup is a separate window, so the appeared picture cannot line up with the menu's box: the box is in the tree, and the pixels of the menu are not in the picture.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `appeared: menu` picture vs the menu box | the drawn menu lines up with box 13,92 290×547 on the 1503×840 picture | picture is 1503×840; that rectangle is the editor (the word Scale, and 249,249,249 at the Save center) | MISMATCH |
| picture size vs the frame | 1503×840, the boxes' pixels | 1503×840, `flip.w` 1503, `flip.h` 840 | matches |

#### Workbench flipbook

`workbench --open false`, cwd `C:\pb\gcc\scratch5\tl`, so it did not open a browser of its own. Node pid 83044. Listen 127.0.0.1 port 59676. The token is not recorded here. A headed Chromium, launched by this pass with no Playwright viewport (so the page uses the monitor scale), was placed on the left monitor.

```
node C:\pb\gcc\scratch5\flipbook.mjs
```

Node pid 57184. Exit 0. Wall 1593 ms. Start 01:53:08.013, end 01:53:09.606. The script closed the browser. `devicePixelRatio` was 1.25. `screenX` -1450, `screenY` 40, inner size 1087×666. The monitor's CSS size was 1536×865, which is the left monitor's 1920×1080 at 125%. The window's right edge stays left of the primary monitor.

Opened `tests/timeline.spec.ts`, test "notepad menu timeline" (launch `20261207-014526-9f70`). The dialog title is `Flipbook: notepad menu timeline`. The label is `frame 1 of 1 · 2.2 s · step 3: hover over the "Save" Menu item`. The marks list is `2.19 s · hover at 158,319`. The picture's natural size is 1503×840. Its CSS size was 868×485, so `k = clientWidth / flip.w` is 0.5775. There is no `.flip-box`: the frame has no change boxes. Two layers are drawn.

| Layer | Recorded point | `style.left` / `style.top` | Center on the picture | Delta |
| --- | --- | --- | --- | --- |
| `.flip-press` "hover at 158,319" | 158, 319 | 91.2468px, 184.226px | 91.24, 184.22 | under 0.01 CSS px from `158*k`, `319*k` |
| `.flip-cursor` "the pointer" | 158, 319 | 91.2468px, 184.226px | 91.24, 184.22 | under 0.01 CSS px |

The press ring is 22×22 with a -11 px margin, and the cursor is 12×12 with a -6 px margin, so both centers sit on the recorded point. That point is the center of the Save box. On the picture it sits in the empty editor, because the menu is not in the frame. The layers line up with the flip coordinates. The page screenshot is `scale-125/wb-flip.png` (72104 bytes), the Workbench page only. Numbers: `scale-125/flip-measure.json`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| flipbook of this 125% run, headed, at the monitor scale | the run open, `devicePixelRatio` 1.25, window on the left monitor | frame 1 of 1, dpr 1.25, window at -1450,40 on the 1536×865 CSS screen | matches |
| layers over the frame | press and cursor on the flip point, scaled by `clientWidth / flip.w` | both centers within 0.01 CSS px of 158×k, 319×k | matches |
| change boxes | drawn where `flip.json` has boxes | the frame has no `boxes` (`chg` 1, no previous picture), so no `.flip-box` | matches that file |
| the first pass's run | reopen it | scratch from that pass is gone; this pass's run was opened instead | said here |

#### Cleanup

These are the processes this pass started. The desktop session was already stopped before the flipbook. The browser was closed by the flipbook script. Both servers were stopped with `host stop` from their own directory (127.0.0.1 only).

| pid | what | how it stopped |
| --- | --- | --- |
| 79488 | `host serve` on 127.0.0.1:64044 | `host stop` from `C:\pb\gcc\scratch5\host`, node pid 79816, exit 0, wall 674 ms, 01:56:41.460–01:56:42.134, envelope `ms` 120, `{"stopped":79488,"graceful":true}` |
| 83044 | Workbench on 127.0.0.1:59676 | `host stop` from `C:\pb\gcc\scratch5\tl`, node pid 64496, exit 0, wall 673 ms, 01:56:41.460–01:56:42.133, envelope `ms` 123, `{"stopped":83044,"graceful":true}`. The Workbench process then exited 1 |
| 52452 | `session start` | exited 0; the session was `s1` |
| 70912 | `session stop --all` | exited 0; stopped 1 |
| 3448 | part-shot test | exited 1 |
| 82408 | timeline test | exited 0; `finally` closed Notepad |
| 57184 | headed flipbook driver | exited 0; the script closed Chromium |

`C:\pb\gcc\scratch5` was removed after those stops. The two junctions (`tl\node_modules\playblocks` and `tl\node_modules\@playwright\test`) were removed with `cmd /c rmdir` and no `/S` before the tree was deleted. `C:\pb\gcc\r5` was not deleted.

### 150%

The orchestrator set Windows display scaling to 150% on both monitors, live, with no sign-out. This pass did not change the scale, the registry, or Windows Settings, and did not run `dpi.ps1`. A fresh per-monitor-aware process recorded `C:\pb\gcc\r5\scale\verified-150.txt`:

```
perMonitorV2Aware=True
\\.\DISPLAY5 bounds=(0,0,1920x1080) effectiveDpi=144 scale=150% primary=True
\\.\DISPLAY6 bounds=(-1920,3,1920x1080) effectiveDpi=144 scale=150% primary=False
```

Physical bounds stay 1920×1080. Effective DPI is 144, which is 150% of 96. The Notepad this pass launched sat on the left monitor. Raw files are in `docs/review/grok-casita-retest-5-2026-12-07/scale-150/`. The first pass's scratch was already gone, so its timeline run could not be reopened. The flipbook below is this pass's 150% run.

What `frame.scale` means here is the same definition as the 125% section. `guide/` does not define it. `scaleFacts` in `src/driver-windows/driver.ts` (lines 40–42) does:

```
device pixels per box unit is the window's DPI over 96 for an unaware helper (its boxes are scaled), the DPI over the
system DPI for a system-aware one, and 1 for a per-monitor aware one (its boxes are real pixels).
```

`frame.scale` is `Math.round((dpi / base) * 1000) / 1000`, where `base` is 96, the system DPI, or the window DPI for those three helpers (`driver.ts` lines 49–50). Judgment call 115 says the same thing and names `meta.dpiAware`. Call 116 says the window picture is PrintWindow (full content, per-monitor aware), then scaled to the boxes' pixels. This pass judges against that definition. The round 4 prompt expected scale 1.5 and dpi 144, which is the unaware formula (dpi / 96).

#### `frame.scale`, the icon mark, and the on-screen boxes

`host serve` stayed up for the desktop session. Node pid 43424, cwd `C:\pb\gcc\scratch5\host`, listen 127.0.0.1 port 64242. `PLAYBLOCKS_DPI_AWARE` was empty, so the helper stays system-aware. Stopped in the cleanup below.

Notepad restored the unsaved tab left by the 125% pass. The title was `*Scale - Notepad`, the editor already said Scale, and the status said 5 characters, Line 1, Column 6. One tab, so it is that buffer. This session did not type again.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js session start --app notepad.exe
```

Node pid 32128. Exit 0. Wall 1312 ms. Start 2026-12-07 02:11:27.195, end 02:11:28.507. Envelope `ms` 1086. Session `s1`. Notepad pid 41556.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snapshot
```

Node pid 44500. Exit 1. Wall 528 ms. Start 02:11:38.778, end 02:11:39.306. Envelope:

```
{"ok":false,"op":"snapshot","ms":0,"err":{"code":"E_UNKNOWN_OP","msg":"unknown operation \"snapshot\"","retry":false,"fix":"list operations with: playblocks ops","candidates":["snapshot.viewer","snapshot.query","snapshot.outline","snapshot.at","snapshot.node","snapshot.evidence","snapshot.replay"]}}
```

Same result as A3. `snap` is the verb that writes the file. This is not a scale failure.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snap
```

Node pid 30512. Exit 0. Wall 548 ms. Start 02:11:42.116, end 02:11:42.664. Envelope `ms` 298. File `.playblocks\snapshots\s1-1.json`, title `*Scale - Notepad`, 44 visible. Captured at `2026-12-07T09:11:42.535Z`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot window.png
```

Node pid 80452. Exit 0. Wall 268 ms. Start 02:11:57.686, end 02:11:57.954. Envelope `ms` 48, 44018 bytes. Picture: `scale-150/window.png`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snapshot viewer .playblocks\snapshots\s1-1.json --out C:\pb\gcc\scratch5\viewer-cli.html
```

Node pid 57380. Exit 0. Wall 623 ms. Start 02:12:02.711, end 02:12:03.334. Envelope `ms` 111, `picture` false. The desktop snapshot still does not set `file.screenshot`, same as A4. A viewer built beside `window.png` (`scale-150/viewer-on.html`) draws 42 boxes and 0 off-screen boxes.

From `s1-1.json`, saved in `scale-150/measure-on.json`:

```
meta {"title":"*Scale - Notepad","app":"notepad.exe","capturedAt":"2026-12-07T09:11:42.535Z","dpi":144,"dpiAware":"system"}
frame {"scroll":{"x":0,"y":0},"origin":{"x":-1803,"y":3},"scale":1,"screen":{"x":-1920,"y":3,"w":1920,"h":1008}}
viewport {"width":1803,"height":1008}
```

`frame.screen` is the left monitor's work area (no taskbar): x=-1920, y=3, 1920×1008. At 100% that height was 1032, and at 125% it was 1020. The window origin is on that monitor. The PNG is 1803×1008, the same as the viewport. 1803 / 1202 = 1.5 and 1008 / 672 = 1.5, against the 100% viewport in A4. `frame.scale` stays 1 because the helper is system-aware and `meta.dpi` is 144, the same as the system DPI on this monitor (`scale = 144 / 144`).

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `frame.scale`, `meta.dpi`, `meta.dpiAware`, `frame.screen` | the docs: scale 1 for a system-aware helper when the window DPI equals the system DPI; dpi 144 | scale 1, dpi 144, dpiAware `system`, screen the left work area 1920×1008 | matches the code comment and call 115 |
| the round 4 prompt's scale | scale 1.5 and dpi 144 | scale 1 and dpi 144 | dpi matches; scale matches the docs, and the round 4 prompt's 1.5 is the unaware formula |
| PNG size equals the viewport | 1803×1008 | 1803×1008, 44018 bytes | matches |
| CLI `snapshot` with no subcommand | a file, or an alias of `snap` | `E_UNKNOWN_OP` | same as A3; `snap` wrote the file |
| CLI viewer embeds the screenshot | a picture | `picture: false` | same as A4 |

The system icon is menuitem `n41` "System", box `11,11,33×33`. Blue pixels (B > R+30, B > G+10, B > 80) inside a 30 px pad: 350 pixels, 140 inside the box. Bounds `x=36 y=26 w=18 h=20`, so the mark's right edge is x=54 and its bottom is y=46. The box ends at x=44 and y=44. The mark runs 10 px past the right and 2 px past the bottom. Round 4 recorded 10 px right and 2 px bottom at 150%. At 125% the same mark was 8 px right and 2 px bottom on a 28×28 box, and at 100% (A4) 6 px right and 2 px bottom on a 22×22 box. Picture: `scale-150/window.png`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| system icon mark past its box at 150% | 10 px right, 2 px bottom | 10 px right, 2 px bottom | matches |

File, Edit, and View were measured with a 4 px pad and luma under 80. The tab title and the word Scale use luma under 80. Status-bar text is gray (luma under 80 finds nothing); luma under 140 finds the glyphs. Numbers: `scale-150/measure-on.json`.

| Control | Box | Glyph bounds | pastRight | pastBottom | Verdict |
| --- | --- | --- | --- | --- | --- |
| File | 15,62 62×48 | 32,79 28×16 | -17 | -15 | inside |
| Edit | 89,62 66×48 | 106,79 32×16 | -17 | -15 | inside |
| View | 167,62 75×48 | 183,79 43×16 | -16 | -15 | inside |
| tab "Scale. Modified." | 75,14 369×48 | dark 95,32 41×13; gray text 316 px wide | -33 | -17 | inside |
| text editor, the word Scale | 9,112 1785×839 | 34,141 58×15 | -1702 | -795 | inside |
| Line 1, Column 6 | 33,963 91×24 | 45,969 78×14 | -1 | -4 | inside |
| 5 characters | 167,963 98×24 | 168,969 96×13 | -1 | -5 | inside |
| Plain text | 470,951 93×48 | 481,969 72×13 | -10 | -17 | inside |
| Zoom (the picture says 100%) | 1238,963 47×24 | 1244,969 40×13 | -1 | -5 | inside |
| Windows (CRLF) | 1340,963 136×24 | 1346,969 128×15 | -2 | -3 | inside |
| UTF-8 | 1592,963 54×24 | 1599,969 45×13 | -2 | -5 | inside |

Negative `past*` means the ink stops inside the box. The closest status glyphs are 1 px inside the right edge. No black rows (a row was counted when 98% of its pixels were under RGB 12): `blackRowCount` 0. Glyphs are visible. matches.

#### Off the bottom of the screen

This run's Notepad (pid 41556, and the process name was checked before the move) was moved with `MoveWindow` from a per-monitor v2 process, keeping the physical size 1803×1008. No other window was moved. The first off-screen picture still had the keyboard focus ring on File, left by the click that opened the menu. That ring is not the glyph: File's dark count jumped to 605 and the ink filled the box (`scale-150/measure-off-focus.json`, picture `scale-150/window-off-focus.png`). The window was moved back to y=3, the text editor was clicked, and the window was moved off again. The numbers below are that second picture.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js act click "the \"Text editor\" Textbox"
```

Node pid 77936. Exit 0. Wall 263 ms. Start 02:14:58.822, end 02:14:59.085. Envelope `ms` 41, ref `n2`. The click was on screen, before the second move.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snap
```

Node pid 54344. Exit 0. Wall 266 ms. Start 02:15:07.243, end 02:15:07.509. Envelope `ms` 44. File `s1-8.json`.

```
meta {"title":"*Scale - Notepad","app":"notepad.exe","capturedAt":"2026-12-07T09:15:07.495Z","dpi":144,"dpiAware":"system"}
frame {"origin":{"x":-1803,"y":870},"scale":1,"screen":{"x":-1920,"y":3,"w":1920,"h":1008}}
viewport {"width":1803,"height":1008}
```

The work-area bottom is y=1011. The window runs from y=870 to y=1878. File, Edit, View, and the tab stay on the work area. The text editor and the status bar extend past it.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot window-off.png
```

Node pid 11464. Exit 0. Wall 239 ms. Start 02:15:07.513, end 02:15:07.752. Envelope `ms` 30, 44151 bytes. The PNG is 1803×1008. `blackRowCount` is 0. The picture is still the whole window (the word Scale, the menus, the status bar), which is PrintWindow of the window, not a grab of the pixels on the monitor. Picture: `scale-150/window-off.png`.

The viewer built beside that PNG (`scale-150/viewer-off.html`) draws 42 boxes, 11 of them `off` (dashed): the window, the text editor and its group, the status-bar group (two boxes), and the status texts "Line 1, Column 6", "5 characters", "Plain text", "Zoom", "Windows (CRLF)", and "UTF-8". The other 31 boxes stay on the work area. The icon mark is still 10 px past the right and 2 px past the bottom (349 blue pixels, same bounds `36,26 18×20`). File, Edit, View, the tab, the word Scale, and the status glyphs have the same bounds as the on-screen picture (`scale-150/measure-off.json`). File's dark count is 90 again, not the focus ring's 605.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| off-screen boxes | dashed | 11 boxes class `off`, 31 not | matches |
| picture past the screen edge | no black rows; the window's own picture | 0 black rows; full window, glyphs visible | matches |
| `frame.scale` after the move | still 1, dpi 144 | scale 1, dpi 144, dpiAware `system` | matches |
| icon mark after the move | 10 px right, 2 px bottom | 10 px right, 2 px bottom | matches |

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js session stop --all
```

Node pid 47356. Exit 0. Wall 242 ms. Start 02:16:38.966, end 02:16:39.208. Envelope `ms` 34, `{"stopped":1}`. No Notepad was left.

#### Part of the screen, the File item, 20 px around it

The test sentence, cwd `C:\pb\gcc\scratch5\tl`. The page fixture is what lets the sentence reach `boundingBox`. The spec closed the app in `finally`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/part.spec.ts
```

Node pid 25280. Exit 1. Wall 8152 ms. Start 02:16:58.647, end 02:17:06.799. Envelope `ms` 7620.

```
{"ok":false,"op":"test","ms":7620,"err":{"code":"E_ASSERT","msg":"1 failed, 0 passed: part.spec.ts:3 part of the Notepad File menu: TimeoutError: locator.boundingBox: Timeout 3000ms exceeded.; in \"take a screenshot of the \"File\" Menu item with 20 px around it\""}}
```

`actsInApp` in `src/steps/run.ts` does not include `screenshot`, so the sentence takes `attachPartScreenshot` on the page. Notepad has no page box. This is the same failure as B2. MISMATCH for the sentence. It is not a 150% scale failure. No Notepad was left after the test.

The desktop verb does crop the window picture. During the session above:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot --of "the \"File\" Menu item" --around 20 part-file.png
```

Node pid 24084. Exit 0. Wall 399 ms. Start 02:12:45.055, end 02:12:45.454. Envelope `ms` 177, 1050 bytes. Picture: `scale-150/part-file.png`.

File's box is `15,62,62×48`. `--around 20` asks for 102×88. `crop` in `src/select/pixels.ts` clamps to the picture. The box starts at x=15, so 5 px of the left margin fall outside the window picture, and the file is 97×88 (15 + 62 + 20 by 48 + 40). The height is 88, with the 20 px margin above and below. The picture shows the word File. That is the clamped crop of the window picture, in the boxes' pixels.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| the sentence `take a screenshot of the "File" Menu item with 20 px around it` | a picture of that item | `locator.boundingBox` timeout on the page | MISMATCH, same cause as B2 |
| CLI `--of` picture size | box 62×48 plus 20 px each side, in box pixels (102×88), clamped to the picture | 97×88; 5 px of the left margin clamped off; height exact | matches |
| content | the File item | the word File | matches |

#### Desktop timeline

A short test opens Notepad, enters Scale, clicks File, hovers Save so the next capture still sees the menu, and closes the app. The first-pass run is not on disk. This run is launch `20261207-021718-560e`, record `notepad-menu-timeline-b06e5907-r0`. Notepad restored the unsaved Scale tab, and the test then entered Scale, so the title became `*ScaleScale - Notepad` and the editor said ScaleScale. The menu geometry does not depend on that word.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/timeline.spec.ts
```

Node pid 35488. Exit 0. Wall 5344 ms. Start 02:17:17.653, end 02:17:22.997. Envelope `ms` 4820, passed 1. The app was closed in `finally`.

Log lines (`scale-150/quote-log.json`):

```
{"id":19,"t":2228,"k":"input","msg":"click at 46,86"}
{"id":22,"t":2352,"k":"delta","msg":"30 appeared, 0 changed, 0 went away"}
{"id":23,"t":2387,"k":"shot","msg":"appeared: menu","ref":["img:202440f53421"],"chg":0.00164,"boxes":[[15,62,139,99]]}
{"id":24,"t":2390,"k":"input","msg":"hover at 190,387"}
```

`flip.json` is `v` 2, `w` 1803, `h` 1008, two frames. The first is the window after the typed word (`img` `8f30bf99eeba`, `t` 2221, `st` 3, `chg` 1, no boxes). The second is the menu shot (`img` `202440f53421`, `t` 2387, `st` 4, `chg` 0.00164, one box `15,62,139×99`). Click 46,86 is the center of File's box `15,62,62×48`. Hover 190,387 is the center of Save's box from the open menu in the desktop session (`23,365,333×44`: 23 + 333/2 = 189.5, recorded as 190; 365 + 22 = 387).

The appeared menu picture (`scale-150/appeared-menu.png`) is 1803×1008, the same grid as the viewport. The menu's box was read from a snap taken while the menu was still open in the desktop session (`scale-150/menu-snap.json`, capturedAt `2026-12-07T09:13:22.460Z`): dpi 144, dpiAware `system`, scale 1, origin -1803,3, viewport 1803×1008. Menu `n4` box `15,110,349×667`. Save `n15` box `23,365,333×44`. File `n43` was still `15,62,62×48`.

That snap:

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js act click "the \"File\" Menu item"
```

Node pid 60128. Exit 0. Wall 298 ms. Start 02:13:21.913, end 02:13:22.211. Envelope `ms` 65, ref `n13`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snap
```

Node pid 45396. Exit 0. Wall 264 ms. Start 02:13:22.213, end 02:13:22.477. Envelope `ms` 65. File `s1-5.json`, 72 visible. The tree lists the menu items (New tab through Exit) and File is expanded.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot menu-window.png
```

Node pid 83608. Exit 0. Wall 232 ms. Start 02:13:22.481, end 02:13:22.713. Envelope `ms` 33, 44450 bytes. Picture: `scale-150/menu-window.png`. It does not contain the popup.

Inside the menu box `15,110,349×667` the appeared PNG has 231353 near-white pixels, 974 other light pixels, and 456 dark pixels (`scale-150/appeared-region.json`). The dark pixels are the word ScaleScale in the editor, bounds `34,141 118×15` (the on-screen word Scale was 58 px wide). They do not run down the menu. The pixel at the Save center, 190,387, is RGB 249,249,249. The change box on the flip frame, `15,62,139×99`, sits on File and on that word, not on the menu. `driver.screenshot` tries `windowShot` first (`src/driver-windows/driver.ts` lines 721–727), which is the main window. The popup is a separate window, so the appeared picture cannot line up with the menu's box: the box is in the tree, and the pixels of the menu are not in the picture. Same cause as the 125% pass.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `appeared: menu` picture vs the menu box | the drawn menu lines up with box 15,110 349×667 on the 1803×1008 picture | picture is 1803×1008; that rectangle is the editor (the word ScaleScale, and 249,249,249 at the Save center) | MISMATCH |
| picture size vs the frame | 1803×1008, the boxes' pixels | 1803×1008, `flip.w` 1803, `flip.h` 1008 | matches |

#### Workbench flipbook

`workbench --open false`, cwd `C:\pb\gcc\scratch5\tl`, so it did not open a browser of its own. Node pid 53412. Listen 127.0.0.1 port 49989 (`TCP 127.0.0.1:49989 0.0.0.0:0 LISTENING 53412`). The token is not recorded here. A headed Chromium, launched by this pass with no Playwright viewport (so the page uses the monitor scale), was placed on the left monitor. The flipbook opens on frame 1. This run has two frames, so the script stepped once, to the menu frame, before the screenshot.

```
node C:\pb\gcc\scratch5\tl\flipbook.mjs
```

Node pid 52972. Exit 0. Wall 2387 ms. Start 02:19:09.963, end 02:19:12.350. The script closed the browser. `devicePixelRatio` was 1.5. `screenX` -1200, `screenY` 30, outer width 1000, so the right edge is at -200, on the left monitor. The monitor's CSS size was 1280×720, which is the left monitor's 1920×1080 at 150%. The work-area CSS height was 672, which is 1008 / 1.5.

Opened `tests/timeline.spec.ts`, test "notepad menu timeline" (launch `20261207-021718-560e`). The dialog title is `Flipbook: notepad menu timeline`. The label is `frame 2 of 2 · 2.4 s · step 4: hover over the "Save" Menu item`. The marks list is `2.39 s · hover at 190,387`. The picture's natural size is 1803×1008. Its CSS size was 787×440, so `k = clientWidth / flip.w` is 0.436494731. Numbers: `scale-150/flip-measure.json`.

| Layer | Recorded point or box | `style.left` / `style.top` (and size) | On the picture | Delta |
| --- | --- | --- | --- | --- |
| `.flip-box` | 15,62 139×99 | 6.54742px, 27.0627px, 60.6728×43.213 | 15×k, 62×k, 139×k, 99×k | the recorded style matches those products |
| `.flip-press` "hover at 190,387" | 190, 387 | 82.934px, 168.923px | center 82.927, 168.917 | under 0.01 CSS px from `190*k`, `387*k` |
| `.flip-cursor` "the pointer" | 190, 387 | 82.934px, 168.923px | center 82.927, 168.917 | under 0.01 CSS px |

The press ring is 22×22 with a -11 px margin, and the cursor is 12×12 with a -6 px margin, so both centers sit on the recorded point. That point is the center of the Save box. On the picture it sits in the empty editor, because the menu is not in the frame. The change box sits on File and the word ScaleScale, which is the box `flip.json` records. The layers line up with the flip coordinates. The page screenshot is `scale-150/wb-flip.png`, the Workbench page only.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| flipbook of this 150% run, headed, at the monitor scale | the run open, `devicePixelRatio` 1.5, window on the left monitor | frame 2 of 2, dpr 1.5, window at -1200,30 on the 1280×720 CSS screen | matches |
| layers over the frame | press, cursor, and the change box on the flip coordinates, scaled by `clientWidth / flip.w` | centers within 0.01 CSS px of 190×k, 387×k; the box style matches 15,62 139×99 times k | matches |
| change boxes | drawn where `flip.json` has boxes | one `.flip-box`, the frame's only box | matches that file |
| the first pass's run | reopen it | scratch from that pass is gone; this pass's run was opened instead | said here |

#### `PLAYBLOCKS_DPI_AWARE=1`

The first host was stopped before this host was started. The new host is cwd `C:\pb\gcc\scratch5\aware`, node pid 78088, listen 127.0.0.1 port 50088 (`TCP 127.0.0.1:50088 0.0.0.0:0 LISTENING 78088`). Its environment has `PLAYBLOCKS_DPI_AWARE=1`. The helper inherits that and calls `SetProcessDpiAwarenessContext(-4)` (`src/driver-windows/powershell.ts` lines 281–283), which is per-monitor v2. For that helper `scaleFacts` sets the base to the window DPI, so `frame.scale` is 1.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js session start --app notepad.exe
```

Node pid 18872. Exit 0. Wall 1299 ms. Start 02:19:58.788, end 02:20:00.087. Envelope `ms` 1061. Session `s1`. Notepad again restored the unsaved buffer, now `*ScaleScale - Notepad`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snapshot
```

Node pid 22664. Exit 1. Wall 518 ms. Start 02:20:10.226, end 02:20:10.744. Same `E_UNKNOWN_OP` as A3.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js snap
```

Node pid 51028. Exit 0. Wall 509 ms. Start 02:20:10.840, end 02:20:11.349. Envelope `ms` 269. File `s1-1.json`, 44 visible. Captured at `2026-12-07T09:20:11.220Z`.

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js screenshot aware-window.png
```

Node pid 34112. Exit 0. Wall 294 ms. Start 02:20:11.448, end 02:20:11.742. Envelope `ms` 57, 44460 bytes. Picture: `scale-150/aware-window.png`.

```
meta {"title":"*ScaleScale - Notepad","app":"notepad.exe","capturedAt":"2026-12-07T09:20:11.220Z","dpi":144,"dpiAware":"per-monitor"}
frame {"origin":{"x":-1803,"y":3},"scale":1,"screen":{"x":-1920,"y":3,"w":1920,"h":1008}}
viewport {"width":1803,"height":1008}
```

The PNG is 1803×1008, the same as the viewport. The system icon is the same box `11,11,33×33`. Blue pixels: 350, bounds `36,26 18×20`, 10 px past the right and 2 px past the bottom. File, Edit, and View have the same boxes and the same glyph bounds as the system-aware picture. The tab and the editor are wider because the word is ScaleScale (dark bounds 95,32 84×13 on the tab, and 33,141 119×18 in the editor). Both are inside. Status glyphs (luma under 140) stay inside; the closest is 1 px ("10 characters", pastRight -1). `blackRowCount` is 0. Numbers: `scale-150/measure-aware.json`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| `meta.dpiAware` and `frame.scale` | `per-monitor`, scale 1 | `per-monitor`, scale 1, dpi 144, screen the left work area 1920×1008 | matches |
| system icon mark | the drawn mark against its box | 10 px right, 2 px bottom, same 33×33 box | matches the system-aware 150% picture |
| File, Edit, View, tab, editor, status | glyphs inside their boxes, within a few px | all inside; closest status glyph 1 px from the right edge | matches |

```
node C:\pb\gcc\r5\repo\dist\cli\bin.js session stop --all
```

Node pid 59112. Exit 0. Wall 250 ms. Start 02:20:49.249, end 02:20:49.499. Envelope `ms` 34, `{"stopped":1}`. No Notepad was left.

#### Cleanup

These are the processes this pass started. Both servers from the system-aware half were already stopped before the aware host. The browser was closed by the flipbook script. Every server was stopped with `host stop` from its own directory (127.0.0.1 only). Each of those processes then exited 0.

| pid | what | how it stopped |
| --- | --- | --- |
| 43424 | `host serve` on 127.0.0.1:64242, `PLAYBLOCKS_DPI_AWARE` empty | `host stop` from `C:\pb\gcc\scratch5\host`, node pid 41456, exit 0, wall 672 ms, 02:19:31.790–02:19:32.462, envelope `ms` 117, `{"stopped":43424,"graceful":true}` |
| 32128 | `session start` | exited 0; the session was `s1` |
| 47356 | `session stop --all` | exited 0; stopped 1 |
| 25280 | part-shot test | exited 1 |
| 35488 | timeline test | exited 0; `finally` closed Notepad |
| 53412 | Workbench on 127.0.0.1:49989 | `host stop` from `C:\pb\gcc\scratch5\tl`, node pid 5616, exit 0, wall 669 ms, 02:19:31.790–02:19:32.459, envelope `ms` 117, `{"stopped":53412,"graceful":true}` |
| 52972 | headed flipbook driver | exited 0; the script closed Chromium |
| 78088 | `host serve` on 127.0.0.1:50088, `PLAYBLOCKS_DPI_AWARE=1` | `host stop` from `C:\pb\gcc\scratch5\aware`, node pid 26012, exit 0, wall 665 ms, 02:20:58.938–02:20:59.603, envelope `ms` 120, `{"stopped":78088,"graceful":true}` |
| 18872 | aware `session start` | exited 0; the session was `s1` |
| 59112 | aware `session stop --all` | exited 0; stopped 1 |

`C:\pb\gcc\scratch5` was removed after those stops. The two junctions (`tl\node_modules\playblocks` and `tl\node_modules\@playwright\test`) were removed with `cmd /c rmdir` and no `/S` before the tree was deleted. `C:\pb\gcc\r5` was not deleted.

## Security notes

These are the defaults and the guards. The open bind was not tested.

`machine serve` defaults `host` to `0.0.0.0` and `port` to 4460 (`src/remote/ops.ts`, `DEFAULT_MACHINE_PORT` in `src/remote/server.ts`). `machine relay` defaults `host` to `0.0.0.0` and `port` to 4461. `startMachineServer` and `startRelay` listen on `o.host ?? '0.0.0.0'` when host is omitted. Every server this review started passed `--host 127.0.0.1`. `netstat` showed `127.0.0.1` only. No Windows Firewall window appeared for those processes.

`machine install` was generated into scratch and not executed. `serveArgs` in `src/remote/install.ts` has no `--host`. The generated logon task would run `npx --no-install playblocks machine.serve` with `--allow` and `--org` and no `--host`, so the `0.0.0.0` default would apply. The script registers scheduled task `PlayBlocks machine server` at logon (`RunLevel Limited`) and starts it. If `-RunnerToken` is passed it downloads the GitHub Actions runner, runs `config.cmd` against the given repo, registers scheduled task `PlayBlocks runner` at logon, and starts it. The script contains no `netsh` and no `New-NetFirewallRule`. The workflow file is `playblocks-machine.yml`. This run's cwd was scratch, so that file was not written into the repo. No runner, task, or service was registered.

Screen sharing is off unless `screenShare` is set. The off path throws `E_DENIED` (`screen sharing is off on this machine`). When it is on, `screen.frame` logs `screen.share.start`, prints `PlayBlocks machine: screen being shared with <login>`, and returns a picture. It does not take a click or a key. The time limit is `shareMinutes` (default 10) and the end reason in code is `why: time limit`, with `no longer shared with` on that path and on `screen.stop`. On this desktop the first `backend.screenshot` threw before a frame (the helper's `Front`/`Need` requires an attached window). The client then disconnected, and the log ended the share with `why: bye`. No frame was committed. The B9 section has the redacted log lines.

Local status uses `x-pb-local-key` from the state directory's `local.key` against 127.0.0.1. That file, the certificate, and the machine log were not committed. `--allow 127.0.0.1` was set on every server. An address outside the list is dropped before TLS (the guards e2e passed).

Secrets, from B8. A secret written in a settings file is refused and the value is not in the error. A secret taken from `PLAYBLOCKS_MY_REPORTER_TOKEN` is masked on the phrase line and the `pb=` operand. It is still in clear text in the CLI envelope `err.msg`, the step `msg`, the Playwright call-log regex, the frozen attachment file name, and `watch.ndjson`. The ReportPortal key from `PLAYBLOCKS_SECRET_REPORT_PORTAL_API_KEY` was not in stdout, stderr, request bodies, or the result files that were scanned (34 requests, `authMatch` true, `keyInBody` false). The key itself is not in this report.

Stream-back wrote only inside the results directory (`../escape.txt` was skipped). Those result files were not committed: they contained a host name and an address that is not 127.0.0.1.

## Failures for Claude

Each item is a MISMATCH from the section named. Commands were run from the scratch project for that part unless noted. Times and quotes are in that section.

A1. `node C:\pb\gcc\r5\repo\dist\cli\bin.js test explain.spec.ts` in the fail project. Expected a `Fix:` line for "element under a cover" and for "typo in a name" in the JSON envelope `err.msg`, in `record.json` `errors[0].msg`, and in `error-context.md`. Cover has the composite sentence only. Typo has `Did you mean "Save"?` only. Closed tab and opacity still have `Fix:`.

A2. The Text Editor run (`tests/hover-case-5.spec.ts`) and the closed-tab run. Expected the `.playblocks-events` / `log.jsonl` error entry to include the `Fix:` sentence. The Text Editor `msg` is only `PbError: nothing matches the "Text Editor" Textbox`. The closed-tab `msg` stops at `click the "Two" Tab`.

A3. During a desktop session, `npx playblocks snapshot` with no subcommand. Expected a snapshot file or an accepted alias of `snap`. Got `E_UNKNOWN_OP`. `playblocks ops` and the guides do not list bare `snapshot` as an op. `snap` writes the file. The CLI matches the guides. The prompt's expected alias does not.

B1. Single-test export of the failed click. Expected every picture path in the opened export to resolve. `record.json` points at `20261206-233403-2742/shots/de8aeb6be894.png`. That path is not in the zip. The bytes are at `shots/de8aeb6be894.png`, one directory too high for the `../shots/` link.

B2. One-pixel change on the page. Expected a non-zero share and its box. The box is `[10,12,1,1]` and the pixel changed. The logged `chg` is `0` because `Math.round(s.chg * 100000) / 100000` rounds `1/921600` to 0. The Notepad part shot (`take a screenshot of the "File" Menu item with 20 px around it`, and the log step's `screenshot: { of, around }`) timed out in `boundingBox` on the page. No desktop part picture was written.

B4. `shots similar` after two Go-page runs and one Stop-page run, then a Notepad picture. Expected the same page to match and a different page not to count as the same screen, with "same app" from the colour fingerprint. Hamming distance 1 is under `LOOKS_ALIKE` (10), so the Stop page and the Notepad menu are both "looks alike". The same-app sentence did not appear.

B6. Workbench flipbook on the B5 runs. Expected Raw to be the picture with nothing drawn on it. With `#flip-raw` checked, `.flip-layer` stayed 4 because `show()` puts the previous `onload` back. Insert on the browser spec returned `Could not find the block of step 0 in the editor`. Insert on the Notepad spec returned `Could not find the block of step 3 in the editor`. The opened spec is `pb_code` and one `pb_phrase`, not a `pb_step`.

B7. `check the clip` on a rerun of the B5 timeline. Expected at least 80% alike. Picture 100%, structure 67%, score 77%. A page with a 200px red banner and a Cancel button scored 86% and passed. Expected that change to fail. `completeCopy: never` still writes the diagnosis copy. Expected no complete copy. `failure` and `steps` match the section.

B8. Env secret, scratch launcher, `test` of the mask spec (pid 43280). Expected the token masked in every printed output and in the record. It is in clear text in the CLI envelope, the step `msg`, the call-log regex, the frozen file name, and `watch.ndjson`. ReportPortal `pictures: failure` (pid 18000, `test tests/rp.spec.ts`): the failing test's `after: click the "Missing" Button` png was not posted. `pictures: every` did post its step picture. The not-installed error was not reached: `@reportportal/agent-js-playwright` is already a devDependency of this clone.

B9. `node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/remote.spec.ts --grep notepad` after the spec pressed `Control+A` and then entered text (pid 76652). Expected select-all, then type. The machine log has `desktop.call` `click` args `[-1189, 488, null]` and `Cannot read properties of null (reading 'button')`. Screen share `--screen-share --share-minutes 1` on 127.0.0.1: the console line `PlayBlocks machine: screen being shared with loopback:` appeared and `screen.share.start` was logged. The first frame threw. No picture was measured. The share ended `why: bye` when the client disconnected, not `why: time limit`. `machines.run` was not run (it needs `GITHUB_TOKEN`).

B10. `node C:\pb\gcc\r5\repo\dist\cli\bin.js test tests/reach.spec.ts --grep "reach <which>"` with `PLAYBLOCKS_HEADED=1` for the headed runs. Expected headed `window` to be the browser window this run launched, and headed `screen` to cover both monitors (3840×1083). Both files are 1280×720 and the same bytes as the headless page pictures. The log has no fallback note. `attachScreenshot` catches the desktop screenshot throw and uses `page.screenshot` without the note that `pictureAtReach` adds only when the rect or the grabber is missing.

B12. `npm run check` (pid 53788, exit 1, 32917 ms). Expected exit 0. `src/driver-mac/mac.test.ts:119` fails `9009 !== 0` because `python3` is the Windows Store alias. `node --test src/steps/remote.e2e.ts` (pid 15088, exit 1, 10429 ms). Expected 3 passed tests inside the generated project. The flow file throws `Cannot read properties of undefined (reading 'exports')` at `flows/notes.ts:7:19` instead of `/no desktop reserved/`.

## Cleanup

A process scan after B12 (command lines containing `scratch5`, `playblocks`, `machine serve`, `host serve`, `pb-e2e`, `chrome-headless`, or `ms-playwright`) found only the B9 machine server and the shell that launched it.

| pid | what | how it stopped |
| --- | --- | --- |
| 54504 | `machine serve` on 127.0.0.1:4471 | `taskkill /PID 54504 /T /F` |
| 33712 | child of 54504 | same `taskkill /T` |
| 21440 | child of 33712 | same `taskkill /T` |
| 70224 | PowerShell parent of 54504 | exited with that kill; `tasklist` then had no match |
| 53788 | `npm run check` | exited 1 |
| 66348 | touched-area `node --test` | exited 1 |
| 47996 | Notepad e2e | exited 0; the test called `session stop` and `host stop` |
| 15088 | `src/steps/remote.e2e.ts` alone | exited 1; the test's `after` hook killed its own server |

The `host serve` launcher (pid 57660, child node 17352) had already exited 0 at 2026-12-06 23:56:13.113 (start 23:22:31.021, wall 2022092 ms). `tasklist` for 57660 had no match before the Notepad e2e, so it was not killed again. A scan after this note still found no `host.serve`. Earlier parts had already stopped their own relay, share, and Workbench processes. A second scan after the kill printed nothing. No Notepad, VS Code, Playwright, or Chromium process from this review was still running.

Eighteen junctions under `C:\pb\gcc\scratch5` (the `playblocks` and `@playwright\test` links in fail, b1, b4, b5, b8, b9\proj, b9\localproj, b10\proj, and b11\proj) were removed with `cmd /c rmdir` and no `/S`. The scratch tree was then deleted. `C:\pb\gcc\scratch5` is gone. `C:\pb\gcc\r5` was not deleted. The report file was still in the clone after that.
