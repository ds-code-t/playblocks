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
