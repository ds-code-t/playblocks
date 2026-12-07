# Grok: Casita retest, round 4 (2026-12-06)

Tested commit: `c7d8423501ea03a4c187ff76d6ab67c3a8dba898` ("Fix the six findings of Grok's round 3 Casita retest", short `c7d8423`).

Branch: `review/grok-casita-retest-4-2026-12-06`, created from `origin/main` at that commit. No PlayBlocks source was edited. Before the first push, `origin/main` had moved to `d6b21c4` and this branch was rebased onto it once. A diff of `src/steps/capture.ts`, `src/steps/run.ts`, `src/steps/pagequery.ts`, `src/driver-windows/driver.ts`, `src/driver-windows/powershell.ts`, `src/config/runner.ts`, `src/snapshot/viewer.ts`, and `src/snapshot/recipes.ts` from `c7d8423` to `d6b21c4` is empty. `dist` was built before that rebase and was not rebuilt. Times are MST (UTC-7). The machine clock is that zone: a UTC stamp `2026-12-06T23:48:12Z` is 16:48:12 local, and the run folder is `20261206-164814`.

This pass is the 100% display pass. Parts 5 and 6 at 125% and 150% are a later pass.

Raw output: `docs/review/grok-casita-retest-4-2026-12-06/`. Scratch for the run is `C:\pb\gcc\scratch` (removed at the end; this clone stays).

## Set-up

Node from the `npm ci` engine warning: `v22.18.0`, npm `11.4.2`.

| Command | Exit | Time | Expected | Got | Verdict |
| --- | --- | --- | --- | --- | --- |
| `npm ci` | 0 | 4 s (the tool timed the command at 4.57 s) | install from the lockfile | `added 205 packages, and audited 206 packages in 4s`. Warning: lighthouse@13.7.0 wants node `>=22.19`, current is `v22.18.0` | matches |
| `npm run build` | 0 | 5.96 s | `tsc` and asset copy | `tsc -p tsconfig.build.json && node scripts/copy-assets.ts` completed | matches |
| `npx playwright install chromium` | 0 | 1.37 s | Chromium available | exit 0, no download lines (Chromium was already installed) | matches |

Display, from `docs/review/grok-casita-retest-4-2026-12-06/raw/part1/dpi.txt` (`GetDpiForMonitor`, effective DPI):

```
screen primary=True device=\\.\DISPLAY5 bounds=0,0 1920x1080 work=0,0 1920x1032 dpi=96x96 rc=0
screen primary=False device=\\.\DISPLAY6 bounds=-1920,3 1920x1080 work=-1920,3 1920x1032 dpi=96x96 rc=0
```

Both monitors are 96 dpi, which is 100%. The scale was not changed.

## 1. The fix line reaches the CLI's own output

Fail project: `C:\pb\gcc\scratch\proj1`. `node_modules/playblocks` is a junction to this repo, `node_modules/@playwright/test` is a junction to this repo's Playwright, and `dist` is a junction to this repo's `dist`. Spec `tests/explain.spec.ts` is the six tests from `src/steps/explain.e2e.ts`, with the two password literals built from string halves. `diagnosis: 'off'` is set in each test. The spec is copied at `harness/tests/explain.spec.ts`.

The runner spawned Node with stdout and stderr piped to files, so the CLI's stdout was not a terminal.

Command, cwd `C:\pb\gcc\scratch\proj1`:

```
node C:\pb\gcc\r4\repo\dist\cli\bin.js test explain.spec.ts
```

That file is the same as `node dist/cli/bin.js` in the project. Node pid 67568. Exit 1. Wall clock 26478 ms. Started 16:48:12.404 MST, ended 16:48:38.883 MST. The envelope's own `ms` is 25970. Folder `playblocks-results/20261206-164814-31fb`. Log: `raw/part1/stdout.txt`. Timing: `raw/part1/meta.json`.

Stdout, the whole file:

```
{"ok":false,"op":"test","ms":25970,"err":{"code":"E_ASSERT","msg":"6 failed, 0 passed: explain.spec.ts:34 element under a cover: TimeoutError: locator.click: Timeout 2000ms exceeded.; in \"click the \"Covered\" Button\"; explain.spec.ts:42 element in a closed tab: PbError: the element is not shown yet: a person would first click the \"Two\" Tab; Fix: say it in the test (\"click the \"Two\" Tab\"), or let steps do it: settings({ reveal: { select: true } }); in \"click the \"Inside tab\" Button, then ensure the \"Inside tab\" Button has text \"nope\"\"; explain.spec.ts:60 element with opacity 0.01: PbError: the \"Faint\" Button is transparent (opacity 0.01): a person cannot see it to click it; Fix: wait for it to fade in, or act in full mode if the test means the hidden element; in \"click the \"Faint\" Button, then ensure the \"Faint\" Button has text \"nope\"\"; explain.spec.ts:68 typo in a name: TimeoutError: locator.click: Timeout 1500ms exceeded.; Did you mean \"Save\"? Nothing on the page is named \"Savee\".; in \"click the \"Savee\" Button\"; explain.spec.ts:74 cross-origin iframe with a typed value and a password: TimeoutError: locator.click: Timeout 1500ms exceeded.; in \"click the \"Not there\" Button\"","retry":false,"fix":"full report: C:\\pb\\gcc\\scratch\\proj1\\.playblocks\\last-run.json"}}
```

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| JSON envelope `err.msg`, "element in a closed tab" | contains `Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })` | that text is in `err.msg` | matches |
| "typo in a name" | still shows its `Did you mean` line | `Did you mean "Save"? Nothing on the page is named "Savee".` is in `err.msg` | matches |

The same Fix line is the second line of `errors[0].msg` in `raw/part1/closed-tab-record.json`, and it is under Error details in `raw/part1/closed-tab-error-context.md`:

```
PbError: the element is not shown yet: a person would first click the "Two" Tab
Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })
```

### Cover, opacity, typo

Element under a cover. The envelope keeps the first line only (`TimeoutError: locator.click: Timeout 2000ms exceeded.`). The record and `raw/part1/cover-error-context.md` continue:

```
TimeoutError: locator.click: Timeout 2000ms exceeded.
The composite: n3 (button "Covered") is covered by n4 (div): a person would wait for it to go, or close it first
```

No `Fix:` line. Same shape as round 3.

Element with opacity 0.01. The envelope, the record, and `raw/part1/opacity-error-context.md` all have:

```
PbError: the "Faint" Button is transparent (opacity 0.01): a person cannot see it to click it
Fix: wait for it to fade in, or act in full mode if the test means the hidden element
```

Typo in a name. The envelope includes the suggestion. The record and `raw/part1/typo-error-context.md` have:

```
TimeoutError: locator.click: Timeout 1500ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^\s*Savee\s*$/u, includeHidden: false })...

Did you mean "Save"? Nothing on the page is named "Savee".
```

No `Fix:` line. The suggestion is present.

`test-results` has no `hunter22`, `parent-secret`, or `secret-99`. The run record stores the spec source, and that source still has the split literals (`'parent-' + 'secret-99'`, `'hun' + 'ter22-secret'`).

## 2. A failing Notepad step no longer waits 5 s for web content

The prompt's literal `npx playblocks step 'click the "Nothing here" Button' --app notepad.exe --timeout 1000` was not the command run. `--app` is a `session start` flag, and the 5 s graft wait from round 3 is on the `pb()` path (`runInApp`), which is what the round 3 harness drives. The prompt allows that harness. Spec: `harness/tests/notepad-five.spec.ts`. Five tests, each `open the "Notepad" App`, then `click the "Nothing here" Button` with `timeout: 1000`, then `close the App`. No settle of our own.

Command, cwd `C:\pb\gcc\scratch\proj2`:

```
node C:\pb\gcc\r4\repo\dist\cli\bin.js test tests/notepad-five.spec.ts
```

Node pid 29800. Exit 1. Wall clock 23087 ms. Started 16:53:31.061 MST, ended 16:53:54.148 MST. Envelope `ms` 22583. Folder `playblocks-results/20261206-165332-afe0`. Stdout: `raw/part2/stdout.txt`. Timing: `raw/part2/meta.json`.

Stdout:

```
{"ok":false,"op":"test","ms":22583,"err":{"code":"E_ASSERT","msg":"5 failed, 0 passed: notepad-five.spec.ts:6 click Nothing here in Notepad (1): PbError: nothing matches the \"Nothing here\" Button; in \"click the \"Nothing here\" Button\"; notepad-five.spec.ts:6 click Nothing here in Notepad (2): PbError: nothing matches the \"Nothing here\" Button; in \"click the \"Nothing here\" Button\"; notepad-five.spec.ts:6 click Nothing here in Notepad (3): PbError: nothing matches the \"Nothing here\" Button; in \"click the \"Nothing here\" Button\"; notepad-five.spec.ts:6 click Nothing here in Notepad (4): PbError: nothing matches the \"Nothing here\" Button; in \"click the \"Nothing here\" Button\"; notepad-five.spec.ts:6 click Nothing here in Notepad (5): PbError: nothing matches the \"Nothing here\" Button; in \"click the \"Nothing here\" Button\"","retry":false,"fix":"full report: C:\\pb\\gcc\\scratch\\proj2\\.playblocks\\last-run.json"}}
```

Each click, from `raw/part2/runN-record.json` (step `ms`) and `raw/part2/runN-log.jsonl` (phrase `ms`). The timeout on the click is 1000 ms. Round 3 recorded 6877 ms for the same kind of miss.

| Run | Click step ms | Click phrase ms | Open step ms | Close step ms | Test ms | Graft port |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1069 | 1056 | 2722 | 66 | 4007 | 57738 |
| 2 | 1054 | 1040 | 1883 | 59 | 3152 | 59649 |
| 3 | 1050 | 1036 | 1849 | 58 | 3095 | 59662 |
| 4 | 1069 | 1055 | 1846 | 59 | 3125 | 59673 |
| 5 | 1049 | 1035 | 1879 | 57 | 3134 | 59686 |

Phrase lines, one per run:

```
{"id":11,"t":4047,"p":3,"st":2,"k":"phrase","msg":"click the \"Nothing here\" Button","ms":1056,"ok":false,"tpl":"T5"}
{"id":11,"t":3223,"p":3,"st":2,"k":"phrase","msg":"click the \"Nothing here\" Button","ms":1040,"ok":false,"tpl":"T5"}
{"id":11,"t":3172,"p":3,"st":2,"k":"phrase","msg":"click the \"Nothing here\" Button","ms":1036,"ok":false,"tpl":"T5"}
{"id":11,"t":3184,"p":3,"st":2,"k":"phrase","msg":"click the \"Nothing here\" Button","ms":1055,"ok":false,"tpl":"T5"}
{"id":11,"t":3201,"p":3,"st":2,"k":"phrase","msg":"click the \"Nothing here\" Button","ms":1035,"ok":false,"tpl":"T5"}
```

The graft port is assigned on open. Run 1's record event:

```
"type": "graft",
"app": "notepad.exe",
"port": 57738,
"args": false,
```

The click phrase is 35 to 56 ms past the 1000 ms timeout (1035, 1040, 1036, 1055, 1056). That is the failure plus its capture, not a 5 s wait. Run 1's failure outline (`raw/part2/run1-outline.txt`) is the desktop tree only. It has `n14 menuitem "File"` and no `w0` node. The other four outlines in the scratch results also have no `w0` line.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| each click fails in about 1.5 s (round 3: 6.9 s) | about 1.5 s, not ~6.9 s | phrase ms 1056, 1040, 1036, 1055, 1035 | matches |
| the failure's capture does not wait for a graft | no ~5 s wait; no page, or no answer within about 1 s | 35–56 ms past the 1000 ms timeout; a port was assigned; the outline has no grafted page | matches |

### Control: VS Code still grafts

Throwaway profile `C:\pb\gcc\scratch\vscode-user` and `C:\pb\gcc\scratch\vscode-ext`. Spec `harness/tests/vscode-nope.spec.ts` sets a driver factory that passes `--remote-debugging-port`, `--user-data-dir`, and `--extensions-dir`, then `driver.graft = { port }`. App map: `harness/data/apps/code.yaml`. One test: `open the "Code" App`, then `click the "Nope" Button in the "Code" App` with `timeout: 1500`, then `close the App`.

Command, cwd `C:\pb\gcc\scratch\proj2b`:

```
node C:\pb\gcc\r4\repo\dist\cli\bin.js test tests/vscode-nope.spec.ts
```

Node pid 61220. Exit 1. Wall clock 9911 ms. Started 16:54:36.916 MST, ended 16:54:46.828 MST. Envelope `ms` 9411. Test `ms` 7212. Folder `playblocks-results/20261206-165438-647b`. Stdout: `raw/part2/vscode-stdout.txt`.

Stdout:

```
{"ok":false,"op":"test","ms":9411,"err":{"code":"E_ASSERT","msg":"1 failed, 0 passed: vscode-nope.spec.ts:13 click the Nope button in Code: PbError: nothing matches the \"Nope\" Button; Fix: did you mean \"More\"?; in \"click the \"Nope\" Button in the \"Code\" App\"","retry":false,"fix":"full report: C:\\pb\\gcc\\scratch\\proj2b\\.playblocks\\last-run.json"}}
```

Open phrase 4711 ms. Click step 2089 ms, click phrase 2074 ms. Close step 69 ms. The failure outline (`raw/part2/vscode-outline.txt`) starts:

```
# Welcome - Visual Studio Code
n6 button "Minimize"
n7 button "Maximize"
n8 button "Close"
w0n21 menuitem "File" ~dismiss w0n834
w0n24 menuitem "Edit" ~dismiss w0n834
```

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| an Electron app still grafts its web content into the failure's snapshot | grafted `w0` nodes in the outline | `w0n21 menuitem "File"` and the following `w0` menu items | matches |

A process check after this control found no `Code` and no `notepad`. They were not killed by name.

## 3. Fresh Notepad opens find the File menu

Twenty fresh opens. Spec `harness/tests/hover-file-20.spec.ts` (the round 3 phrase): `open the "Notepad" App`, then `hover over the "File" Menu item`, then `close the App`. No settle of our own. "Menu item" is the role name the round 3 harness used; `Menuitem` is an alias of the same role.

Command, cwd `C:\pb\gcc\scratch\proj3`:

```
node C:\pb\gcc\r4\repo\dist\cli\bin.js test tests/hover-file-20.spec.ts
```

Node pid 79980. Exit 0. Wall clock 37090 ms. Started 16:58:56.256 MST, ended 16:59:33.347 MST. Envelope `ms` 36596. The item is `ms` 35726, `testsMs` 34637. Folder `playblocks-results/20261206-165857-8fa7`. Stdout: `raw/part3/stdout.txt`. Summary file: `raw/part3/summary.txt` (`0 failures, 20 passed`).

Stdout:

```
{"ok":true,"op":"test","ms":36596,"items":[{"passed":20,"failed":0,"flaky":0,"skipped":0,"ms":35726,"failures":[],"report":"C:\\pb\\gcc\\scratch\\proj3\\.playblocks\\last-run.json","timing":{"totalMs":36591,"startMs":845,"toFirstTestMs":943,"firstSetupMs":0,"testsMs":34637,"afterMs":166}}]}
```

Hover step `ms` from `raw/part3/runN-record.json`, in order:

92, 98, 100, 83, 80, 89, 87, 75, 93, 100, 85, 85, 81, 99, 99, 93, 98, 94, 84, 95.

Two runs logged the re-read. Both still found File (hover step 100 ms and 98 ms).

Run 3, `raw/part3/run3-log.jsonl`:

```
{"id":9,"t":1030,"p":2,"st":1,"k":"log","msg":"the window was replaced: reading the program's main window again","tpl":"T9"}
```

Run 17, `raw/part3/run17-log.jsonl`:

```
{"id":9,"t":1024,"p":2,"st":1,"k":"log","msg":"the window was replaced: reading the program's main window again","tpl":"T9"}
```

The other 18 logs have no such line.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| 20 of 20 find the File menu (round 3: 1 of 5 kept only the tab strip) | 20 passed | `passed` 20, `failed` 0. Every hover step is 75–100 ms | matches |
| when the window is read again, the log says so | quote `the window was replaced: reading the program's main window again` | that line is in run 3 and run 17, and both hovers passed | matches |

## Text Editor, five fresh Notepads

Round 3's first double-quoted "Text Editor" hover had no Fix line. This rerun is five fresh Notepads, the double-quoted hover only, no settle of our own. Spec `harness/tests/hover-case-5.spec.ts`: `open the "Notepad" App`, then `hover over the "Text Editor" Textbox`, then `close the App`.

Command, cwd `C:\pb\gcc\scratch\proj3b`:

```
node C:\pb\gcc\r4\repo\dist\cli\bin.js test tests/hover-case-5.spec.ts
```

Node pid 30544. Exit 1. Wall clock 51268 ms. Started 17:00:33.650 MST, ended 17:01:24.919 MST. Envelope `ms` 50775. Folder `playblocks-results/20261206-170034-dd84`. Stdout: `raw/part3b/stdout.txt`.

The envelope's `err.msg` names all five failures, and each one contains this Fix line:

```
Fix: "Text editor" differs only in letter case: double quotes keep case, so write it as the app shows it, or in single quotes ('Text Editor') to ignore case
```

The same two lines are in each record's error `msg` (`raw/part3b/runN-record.json`) and in run 1's `raw/part3b/run1-error-context.md`:

```
PbError: nothing matches the "Text Editor" Textbox
Fix: "Text editor" differs only in letter case: double quotes keep case, so write it as the app shows it, or in single quotes ('Text Editor') to ignore case
```

The run log's error line is the PbError only. Run 1, `raw/part3b/run1-log.jsonl`:

```
{"id":16,"t":7116,"k":"error","lvl":"error","p":3,"msg":"PbError: nothing matches the \"Text Editor\" Textbox","sig":"66f4c270","tpl":"T9"}
```

Hover step `ms` (the name does not match, so the step uses its timeout, then the Fix is attached): 5031, 5078, 5060, 5035, 5098.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| how many of 5 show the Fix line | count them | 5 of 5 in the CLI envelope, 5 of 5 in the record error `msg`, 5 of 5 would be the count. The log line itself has no Fix sentence | matches (5 of 5) |

## 4. Held finds say so

The 20,000-row page from the round 3 harness (`harness/tests/big-page.spec.ts`). Default step budget is 800 ms (`recipe` `step`). A second run (`harness/tests/big-page-budget.spec.ts`) sets `settings({ composite: { recipe: 'step', budgetMs: 300 } })`, which the recipe names `step+`.

### 4.1 Default budget

Command, cwd `C:\pb\gcc\scratch\proj4`:

```
node C:\pb\gcc\r4\repo\dist\cli\bin.js test tests/big-page.spec.ts
```

Node pid 48720. Exit 0. Wall clock 39566 ms. Started 16:49:31.397 MST, ended 16:50:10.964 MST. Envelope `ms` 39087. The test itself is `ms` 38216, `testsMs` 32580. Folder `playblocks-results/20261206-164932-8f6a`. Stdout: `raw/part4/stdout.txt`. Run log: `raw/part4/log.jsonl`.

Stdout:

```
{"ok":true,"op":"test","ms":39087,"items":[{"passed":1,"failed":0,"flaky":0,"skipped":0,"ms":38216,"failures":[],"report":"C:\\pb\\gcc\\scratch\\proj4\\.playblocks\\last-run.json","timing":{"totalMs":39073,"startMs":797,"toFirstTestMs":909,"firstSetupMs":0,"testsMs":32580,"afterMs":4787}}]}
```

The run log has one held-finds line and no over-budget line:

```
{"id":63,"t":3649,"p":3,"st":2,"k":"log","msg":"finding an element on this page took 758 ms: each element found is held for the rest of its step","tpl":"T12"}
```

758 ms is under the 800 ms step budget. Recorded click steps (`raw/part4/record.json`), in ms: go to 1095; 100th 2903; 200th 2934; 300th 2944; 400th 2933; 500th 2978; 600th 2969; 700th 2964; 800th 2926; 900th 2927; 1000th 2933.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| one held line per page, including a find under 800 ms | `finding an element on this page took N ms: each element found is held for the rest of its step` | one line, N = 758 | matches |
| over-budget line only when a find goes over the budget | absent on this run | absent. A search of `log.jsonl` and `record.json` finds no `over the` line | matches |

### 4.2 Budget 300 ms

Same page, budget set to 300 ms so a find of this size is over budget.

Command, same cwd:

```
node C:\pb\gcc\r4\repo\dist\cli\bin.js test tests/big-page-budget.spec.ts
```

Node pid 24136. Exit 0. Wall clock 37432 ms. Started 16:51:07.821 MST, ended 16:51:45.254 MST. Envelope `ms` 36937. The test is `ms` 36103, `testsMs` 30897. Folder `playblocks-results/20261206-165109-eff9`. Stdout: `raw/part4/budget-stdout.txt`. Run log: `raw/part4/budget-log.jsonl`.

Stdout:

```
{"ok":true,"op":"test","ms":36937,"items":[{"passed":1,"failed":0,"flaky":0,"skipped":0,"ms":36103,"failures":[],"report":"C:\\pb\\gcc\\scratch\\proj4\\.playblocks\\last-run.json","timing":{"totalMs":36925,"startMs":761,"toFirstTestMs":946,"firstSetupMs":0,"testsMs":30897,"afterMs":4321}}]}
```

The run log has both lines, once each, at the same 764 ms find:

```
{"id":63,"t":3803,"p":3,"st":2,"k":"log","msg":"finding the element took 764 ms on this page, over the step+ budget of 300 ms: each element found is held for the rest of its step","tpl":"T12"}
{"id":64,"t":3803,"p":3,"st":2,"k":"log","msg":"finding an element on this page took 764 ms: each element found is held for the rest of its step","tpl":"T13"}
```

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| over-budget line when a find goes over the budget | the over-budget line | `finding the element took 764 ms on this page, over the step+ budget of 300 ms: ...` | matches |
| held line still one per page | the held line, once | the 764 ms held line, once | matches |

## 5. The desktop snapshot says its scale (100%)

`PLAYBLOCKS_DPI_AWARE` was not set. The scale was left at 100% (both monitors 96 dpi, from `raw/part1/dpi.txt`).

The first `session start` (node pid 77140, exit 0, wall 1830 ms, 17:03:36.799–17:03:38.630 MST, envelope `ms` 1059) launched Notepad pid 25836, and `host.json` named host pid 16276. That host was gone before the next command. `snap` then returned `no session is running`. Notepad 25836 was still open; it was closed with `taskkill /PID 25836 /T /F`. The measurements below are from a host that was left running: `host serve` in `C:\pb\gcc\scratch\desk`, node pid 64052, parent pid 54344.

Command, cwd `C:\pb\gcc\scratch\desk`:

```
node C:\pb\gcc\r4\repo\dist\cli\bin.js session start --app notepad.exe
```

Node pid 6164. Exit 0. Wall clock 1306 ms. Started 17:05:10.272 MST, ended 17:05:11.579 MST. Envelope `ms` 1059. Notepad pid 43724. Stdout: `raw/part5/start-stdout.txt`.

```
{"ok":true,"op":"session.start","ms":1059,"items":[{"session":"s1","kind":"desktop"}]}
```

`snapshot` with no subcommand is not the writer. Node pid 55980. Exit 1. Wall 496 ms. 17:05:11.699–17:05:12.196 MST.

```
{"ok":false,"op":"snapshot","ms":0,"err":{"code":"E_UNKNOWN_OP","msg":"unknown operation \"snapshot\"","retry":false,"fix":"list operations with: playblocks ops","candidates":["snapshot.viewer","snapshot.query","snapshot.outline","snapshot.at","snapshot.node","snapshot.evidence","snapshot.replay"]}}
```

`snap` writes the JSON. Node pid 77516. Exit 0. Wall 487 ms. 17:05:12.297–17:05:12.785 MST. Envelope `ms` 273. File `.playblocks/snapshots/s1-1.json`, copied to `raw/part5/s1-1.json`.

The head of the envelope, then the fields from the JSON:

```
{"ok":true,"op":"snap","ms":273,"items":[{"title":"Untitled - Notepad","file":".playblocks\\snapshots\\s1-1.json","visible":45,"reachable":0},
```

```
viewport {"width":1202,"height":672}
meta {"title":"Untitled - Notepad","app":"notepad.exe","capturedAt":"2026-12-07T00:05:12.652Z","dpi":96,"dpiAware":"system"}
frame {"scroll":{"x":0,"y":0},"origin":{"x":-1868,"y":55},"scale":1,"screen":{"x":-1920,"y":3,"w":1920,"h":1032},"treeAt":1796601912501}
```

There is no `screenshot` field. `capturedAt` `2026-12-07T00:05:12.652Z` is 17:05:12.652 MST. The window is on the left monitor. `frame.screen` is that monitor's work area from `dpi.txt` (`work=-1920,3 1920x1032`), not the full bounds (`1920x1080`).

| Check | Expected at 100% | Got | Verdict |
| --- | --- | --- | --- |
| `frame.scale` | 1 | 1 | matches |
| `meta.dpi` | 96 | 96 | matches |
| `meta.dpiAware` | `unaware` or `system` | `system` | matches |
| `frame.screen` | the visible work area, no taskbar, in the same pixels as the boxes | `x=-1920, y=3, w=1920, h=1032` | matches |

The session was stopped after part 6: `session stop --all` (node pid 34832, exit 0, wall 265 ms, 17:07:54.149–17:07:54.414 MST, `{"stopped":1}`) and `host stop` (node pid 4316, exit 0, wall 638 ms, 17:07:58.987–17:07:59.626 MST, `{"stopped":64052,"graceful":true}`). Notepad 43724 was gone after the session stop.

## 6. The window picture matches the boxes (100%)

Same session. `screenshot` writes a PNG. `snapshot viewer` writes HTML and does not touch the app.

Screenshot command, node pid 2480, exit 0, wall 246 ms, 17:05:12.886–17:05:13.133 MST, envelope `ms` 32:

```
{"ok":true,"op":"screenshot","ms":32,"items":[{"file":"..\\part5\\window.png","bytes":24964}]}
```

The PNG is `raw/part6/window.png`. It is 1202 by 672, the same as `viewport`.

Viewer on the snap JSON, node pid 32176, exit 0, wall 636 ms, 17:06:09.199–17:06:09.835 MST, envelope `ms` 128:

```
{"ok":true,"op":"snapshot.viewer","ms":128,"items":[{"file":"C:\\pb\\gcc\\scratch\\part5\\viewer.html","picture":false}]}
```

`picture` is false. The HTML says `No picture was kept with this snapshot.` The boxes are still placed on the stage at the snapshot coordinates. File is `left:10px;top:42px;width:41px;height:32px`. A review copy, `raw/part6/review-s1-1.json`, is the same JSON with `screenshot` set to `window.png`. Its viewer (node pid 40964, exit 0, wall 633 ms, envelope `ms` 127) returned `picture` true and the HTML contains `<img alt="screenshot" src="window.png">`.

Ink inside each box, from `raw/part6/pixels.txt`. `dark` is pixels with luma under 100. `dark20pxDown` is the same count in the box shifted down 20 px. The picture is not flat when `dark` is above 0 for a label.

| Box | Box | dark | dark 20 px down | avg luma |
| --- | --- | --- | --- | --- |
| File | 10,42 41x32 | 43 | 8 | 234 |
| Edit | 59,42 44x32 | 54 | 15 | 233 |
| View | 111,42 50x32 | 54 | 13 | 233.3 |
| tab title "Untitled" | 63,18 44x15 | 102 | 0 | 199.7 |
| text area | 6,75 1190x559 | 0 | 157 | 249 |
| status "Line 1, Column 1" | 22,642 59x16 | 22 | 0 | 229.7 |
| system icon | 8,8 22x22 | 16 | 6 | 208.8 |

The text area is the empty white editor (average luma 249, no dark pixels). The 157 dark pixels 20 px below it are the status text, which sits under the editor, not inside it. The top 8 rows average luma 218 (min 217.5, max 218.4). The bottom 8 rows average 224.3 (min 217.5, max 244.3). Neither band is black.

The move used only Notepad pid 43724. Before: `rect=-1868,55,-666,727 size=1202x672`, the same origin as the first snapshot. After: `rect=-1868,551,-666,1223`, bottom 1223. The left monitor's screen bottom is y=1083 (`bounds=-1920,3` and height 1080). The window runs 140 px past that edge. Log: `raw/part6/move.txt`.

Second snap, node pid 71000, exit 0, wall 253 ms, 17:06:54.213–17:06:54.466 MST, envelope `ms` 38. JSON `raw/part6/s1-2.json`:

```
viewport {"width":1202,"height":672}
meta {"title":"Untitled - Notepad","app":"notepad.exe","capturedAt":"2026-12-07T00:06:54.448Z","dpi":96,"dpiAware":"system"}
frame {"scroll":{"x":0,"y":0},"origin":{"x":-1868,"y":551},"scale":1,"screen":{"x":-1920,"y":3,"w":1920,"h":1032},"treeAt":1796602014418}
```

`frame.origin.y` is 551, the moved top. Screenshot node pid 76748, exit 0, wall 240 ms, envelope `ms` 21, 25027 bytes, still 1202 by 672. Ink counts in `raw/part6/pixels-off.txt` match the on-screen picture: File 43, Edit 54, View 54, title 102, status 22, text area average luma 249. The bottom 8 rows average 224.4 (min 217.5, max 244.3). The status text is still in the picture, 140 px past the screen edge. There is no black band and no taskbar strip.

Viewer for that JSON, node pid 60780, exit 0, wall 648 ms, envelope `ms` 129, `picture` false. `raw/part6/viewer-off.html`. Boxes that cross the work-area edge (`y` 3, height 1032, so the bottom is y=1035) have class `off` and `data-i` `"screen":"off screen"`. The status text does: its screen bottom is 551+642+16 = 1209. The text area does too, because its screen bottom is 551+75+559 = 1185, so the whole box is marked even though its top is on screen. File, Edit, View, the tab title, and the system icon do not have class `off` and their `data-i` has no `screen` field. File's screen bottom is 551+42+32 = 625, inside the work area. The stylesheet for `off` is a dashed border. The click panel's script does not append `i.screen` to the panel text; the words are in the box's `data-i`.

| Check | Expected | Got | Verdict |
| --- | --- | --- | --- |
| picture is the window, same pixels as the boxes | menu labels, tab title, and status text are present; image size equals the viewport | 1202x672. File, Edit, View, the tab title, and the status text have dark pixels inside their boxes | matches |
| every checked box lines up at 100% | File, Edit, View, tab title, text area, status bar, system icon | each label's dark pixels sit in its box (the text area is the white editor; the status ink is below it) | matches |
| window past the bottom of the screen | no black or taskbar rows | bottom 8 rows min luma 217.5; status text still 22 dark pixels | matches |
| boxes past the edge are marked off screen | dashed, with "off screen" in their details | class `off` and `data-i` `"screen":"off screen"` on the status texts and on the text area; File, Edit, View, the title, and the icon are not marked. The panel script does not print `i.screen` | matches |

## 5 and 6 at 125% and 150%

Run as a second pass after this report (see the sections appended below).

## Round 3 mismatches

| # | Round 3 | Now | Evidence |
| --- | --- | --- | --- |
| 1 | The closed-tab Fix line was missing from the JSON envelope. Cover had the composite sentence and no Fix line. Typo had `Did you mean` and no Fix line. | Fixed in the envelope. Cover and typo are unchanged. | Section 1. `err.msg` contains `Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })`. Typo still has `Did you mean "Save"? Nothing on the page is named "Savee".` Cover's record has the composite sentence and no `Fix:` line. |
| 2 | A failing Notepad step waited about 6.9 s (6877 ms) while the graft settled. | Fixed. | Section 2. Five click phrases: 1056, 1040, 1036, 1055, 1035 ms, on a 1000 ms timeout. A graft port was assigned. The outlines have no `w0` node. The VS Code control's outline has `w0n21 menuitem "File"`. |
| 3 | Hover File found the menu 4 of 5. One run kept only the tab strip for the whole 5 s. | Fixed. | Section 3. 20 passed, 0 failed. Hover steps 75–100 ms. Runs 3 and 17 logged `the window was replaced: reading the program's main window again` and still found File. |
| 4 | The first double-quoted "Text Editor" hover had no Fix line. | Fixed. 5 of 5 show it. | Section "Text Editor, five fresh Notepads". Each envelope failure and each record `msg` contains `Fix: "Text editor" differs only in letter case: double quotes keep case, so write it as the app shows it, or in single quotes ('Text Editor') to ignore case`. The run log's error line does not repeat that sentence. |
| 5 | The big page did not log the step-budget line. | Fixed. The line is now the held-finds line, including a find under the budget. | Section 4. Default budget: one line, `finding an element on this page took 758 ms: each element found is held for the rest of its step`, and no over-budget line. Budget 300 ms: both that held line and `finding the element took 764 ms on this page, over the step+ budget of 300 ms`. |
| 6 | At 125% and 150% the picture was flat and misaligned, and the dump had no scale or dpi field. | At 100% the fields are present and the boxes line up. 125% and 150% were not run. | Sections 5 and 6. `frame.scale` 1, `meta.dpi` 96, `meta.dpiAware` `system`, `frame.screen` `{"x":-1920,"y":3,"w":1920,"h":1032}`. The PNG is 1202x672, the same as the viewport. File, Edit, View, the tab title, and the status text have dark pixels inside their boxes. |

## Cleanup

`C:\pb\gcc\scratch` was deleted after the junctions were removed with `rmdir` and no `/S`. A following `dir /AL /S` found no reparse points. `Test-Path C:\pb\gcc\scratch` is false. `C:\pb\gcc\r4\repo\src` and `C:\pb\gcc\r4\repo\dist\cli\bin.js` are still there. `C:\pb\scratch`, `C:\pb\playblocks`, and `C:\pb\old` were not touched.

No `node.exe`, `notepad.exe`, or `Code.exe` was running at the end. A scan of process command lines found none containing `playblocks`, `playwright`, or `pb\gcc\scratch`. Nothing was killed by image name.

Pids started for this retest, and how each stopped:

| Pid | What | Stop |
| --- | --- | --- |
| 67568 | part 1 test | the test exited |
| 48720 | part 4 default | the test exited |
| 24136 | part 4 budget 300 | the test exited |
| 29800 | part 2 Notepad | the test exited |
| 61220 | part 2 VS Code control | the test exited |
| 79980 | part 3, 20 hovers | the test exited |
| 30544 | Text Editor, five hovers | the test exited |
| 77140 | first `session start` | the CLI exited |
| 16276 | host for that first start | gone before the next command |
| 25836 | Notepad from that first start | `taskkill /PID 25836 /T /F` |
| 54344 | shell for `host serve` | exited when the host exited |
| 64052 | `host serve` | `host stop`, graceful, `{"stopped":64052}` |
| 6164 | second `session start` | the CLI exited; the session stayed in the host |
| 43724 | Notepad for parts 5 and 6 | `session stop --all`, `{"stopped":1}` |
| 55980 | `snapshot` | the CLI exited |
| 77516 | `snap` | the CLI exited |
| 2480 | `screenshot` | the CLI exited |
| 32176 | `snapshot viewer` | the CLI exited |
| 40964 | review-copy viewer | the CLI exited |
| 71000 | second `snap` | the CLI exited |
| 76748 | second `screenshot` | the CLI exited |
| 60780 | off-screen viewer | the CLI exited |
| 34832 | `session stop --all` | the CLI exited |
| 4316 | `host stop` | the CLI exited |

The background `host serve` task ended with exit 0 after `host stop`. Short `node` commands used to read JSON also exited; none was left running.
