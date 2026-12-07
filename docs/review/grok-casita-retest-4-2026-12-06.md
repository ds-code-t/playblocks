# Grok: Casita retest, round 4 (2026-12-06)

Tested commit: `c7d8423501ea03a4c187ff76d6ab67c3a8dba898` ("Fix the six findings of Grok's round 3 Casita retest", short `c7d8423`).

Branch: `review/grok-casita-retest-4-2026-12-06`, created from `origin/main` at that commit. No PlayBlocks source was edited. Times are MST (UTC-7). The machine clock is that zone: a UTC stamp `2026-12-06T23:48:12Z` is 16:48:12 local, and the run folder is `20261206-164814`.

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

## 5 and 6 at 125% and 150%

Run as a second pass after this report (see the sections appended below).
