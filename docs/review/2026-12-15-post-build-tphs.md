# Post-build test report: Windows and Chrome on TPHS, 2026-12-15

Test chat `pb-test-1215`. Machine: TPHS (Windows 11, build 26300), Chrome 158.0.8127.109, Node 26.15.0. Test clone at commit `e5178a63` (build ended at `1fb2c40a`). All times are MST (America/Phoenix).

This report lists the bugs and inefficiencies found while testing, each with its file and line, the steps, and what was observed against what was expected. Claude fix sessions fix the bugs; the result of each fix is added here as it is verified on `main`.

## Part 1: direct control, the Workbench and the HCR (10:08 to 10:14 MST)

What ran:

- **Direct control by CLI** (69 calls, from a scratch copy of `examples/consumer` with the Workbench as the hub). Headed Chrome on the HCR fixture page: `session.start`, `snap`, `find`, `step` (with `--diff`), `batch`, `snap.diff`, `state.digest` (human and full), `screenshot --marks`, `screenshot.diff`, `watch`, `eval` (full, human, `--pure`), dialogs, `chat.send`, `record.start`/`record.stop`, `ops`, `help`, and the errors for an unknown word, an unknown op and a missing element. Windows apps: Notepad and `TestApp.exe` (`session.start --app`, `snap`, `act type`, `step` on a textbox and buttons, `step --diff`).
- **Workbench by CLI**: `wb.state`, `wb.open`, `wb.snap` (`--since`, `--deep`), `wb.blocks`, `wb.select`, `wb.state --markable`, `wb.mark`/`wb.unmark`, `wb.menu`, `wb.command`, `wb.explorer`, `wb.add`, `wb.highlight`, `chat.read`, then `host.stop`, which closed the Workbench and its window.
- **HCR run by the agent alone**: `node scripts/hcr-run.ts` (PB-HCR-35, 36, 40, 74, 75, 76).
- **Targeted e2e** for the HCR cases 77 to 84 and the direct-control areas, 20 files at concurrency 4: `src/workbench/` testbar, playhead, masterframe, ui2026, pills, steps34, fused, wbsnap, wbmark, workbench, channel, overlay; `src/agent/` agent, phase67, phase68, phase70, snapdiff, counters, attention; `src/mcp/persist.e2e.ts`.

Results:

- Direct control and Workbench calls: everything passed except the two bugs below (B1, B2). Replies stayed small: `snap` 1.8 KB, `wb.snap` 2.7 KB, `wb.snap --deep` 16.7 KB, `wb.snap --since` 71 B. Forwarded calls took about 100 to 200 ms each.
- HCR runner: 5 of 6 passed; PB-HCR-35 failed (B1).
- Targeted e2e: 53 tests, 50 passed, 3 failed: B3 and B4 fail every time; `steps34` failed under load and passed alone (B6).
- Test executables: `%LOCALAPPDATA%\playblocks\test-apps` holds one `TestApp.exe` (built 09:24 MST, not rebuilt since), launched from there. These runs made no new copies. Five copies from older runs (2026-12-13, made before the single-folder fix) are still in TPHS's `%TEMP%\pb-e2e-*\.playblocks\apps`.

### B1 (high). A dialog that is already open cannot be answered with a separate step

- Where: `src/steps/ondriver.ts:866-886` (the browser branch of `case 'dialog'` only arms an answer for a dialog that opens later, unless `h.answeredEarly` is set), and `scripts/hcr-run.ts:154` (PB-HCR-35).
- Steps: `session.start <hcr.html> --headed`; `step 'click the "Alert" Button'` (reply: `blocked: dialog alert "hcr-alert"`); `snap` (reply: `blocked: dialog`); `step 'accept the Dialog'`.
- Observed: after a 5 s wait, `E_NOT_FOUND` "no dialog opened to accept", with the advice to put the answer in the same sentence. PB-HCR-35 fails the same way: P opens the alert, A's `step accept the Dialog` gets `E_NOT_FOUND`.
- Expected: the open dialog is accepted. `guide/tools.md:22` gives `step 'accept the Dialog'` as the next call after `snap` shows `blocked: dialog`, and the comment in `ondriver.ts` says the host answers a dialog that is open before the sentence runs. The same-sentence form (`click the "Alert" Button, then dismiss the Dialog`) works.

### B2 (high). `record.stop` returns the agent's own typing from before the recording, with a garbled value

- Where: `src/workbench/collab.ts:890-905` (`stopRecording` flushes every frame's pending field text), `src/workbench/collab.ts:1067-1075` (the agent's input is filtered out only for child frames), and the page recorder's flush in `src/workbench/overlay.ts:302` and `src/workbench/overlay.ts:1398`.
- Steps: with the Workbench as the hub and the overlay open, the agent runs `step 'enter "ada@x.io" into the "Email" Textbox'`, a `batch` that enters "bob@x.io" into the same textbox, and `step 'enter "cy@x.io" into the "Email" Textbox' --surface agent-human`. Then `record.start` and, with nothing done on the page, `record.stop`.
- Observed: `record.stop` returns one step, `enter "ada@x.iobobcy@x.io@x.io" into the "Email" Textbox`. The agent made that input before the recording started, and the value is not what the field ever held (it held "cy@x.io").
- Expected: an empty list. A recording holds only what the person does between `record.start` and `record.stop`, never the agent's own input, and never text typed before the start.

### B3 (medium). `src/agent/pagetools.e2e.ts:164-166` expects `E_INPUT` from `screenshot.diff` with no pictures named

- Where: `src/agent/pagetools.e2e.ts:164-166`. The behaviour is in `guide/tools.md:26` and was added by commit `d7d8c71e` (2026-12-14 11:21 MST, "screenshot.diff default").
- Steps: `node --test src/agent/pagetools.e2e.ts`, which takes a plain `screenshot`, then calls `screenshot.diff` with no arguments.
- Observed: the call succeeds (it compares the screen now with the last screenshot), so `assert.equal(both.ok, false)` fails. It fails every time, alone or with other files.
- Expected: the test matches the documented feature. The default was added after this test was written, and the test was not changed with its feature.

### B4 (medium). The back-forward cache attention rule never fires in a live session

- Where: the rule is `src/agent/attention.ts:91`; the test is `src/agent/attention.e2e.ts:124-130`. The comment at `src/agent/attention.e2e.ts:121` says why: Playwright launches Chrome with `--disable-back-forward-cache`, so Chrome never sends `Page.backForwardCacheNotUsed`.
- Steps: `node --test src/agent/attention.e2e.ts` (navigate, then `history.back()`).
- Observed: the only pointer is `the page navigated`; there is no back-forward cache flag. It fails every time, and no open item covers it.
- Expected: the shipped rule can fire on a live session, and the test passes unchanged.

### B5 (low, inefficiency). `ops` loads every module when the package is built, even with a host running

- Where: `src/cli/main.ts:105`: `ops` is forwarded only when the op list came from the host (`fromHost`), which happens only when running from source. The built package has a manifest, so `fromHost` is false and the whole registry loads.
- Steps: with the Workbench running in the project folder, run `ops`.
- Observed: 650 ms wall time, against about 100 ms for forwarded calls (`help step` 717 ms, `grammar.read` 775 ms and `wb.blocks` 779 ms also load the registry).
- Expected: `guide/tools.md:75` says that with a session host running, `ops` is answered by the host without loading every module.

### B6 (low, watch). `src/workbench/stepblocks.e2e.ts:179` times out under load

- Where: `src/workbench/stepblocks.e2e.ts:179` (the wait for Ctrl+Z to take back the pill magnifier's whole visit).
- Observed: `page.waitForFunction: Timeout 30000ms exceeded` with 4 files at once; it passes alone (1 of 1).
- Expected: stable at the concurrency in `docs/regression/windows-chrome.md` (8). This is checked again in the full Windows and Chrome run before any fix is asked for.

### Notes (no fix asked for)

- **npm 11 blocks install scripts.** `npm ci` on Node 26 warns that the install scripts of `@dolthub/doltlite` (optional) and `esbuild` (dev) did not run until approved with `npm install-scripts approve`. The build still worked. This affects anyone installing with npm 11, consumers included, so it is a distribution question for Dan.
- **A Workbench that ends without `stop()` leaves its window open.** When the process that started the Workbench crashed in the first try of this run, the Chrome app window (profile under the project's `.playblocks\app-profile`) stayed open after the Workbench was gone and held the project folder. `host.stop` then reported `not-listening`. The window was closed by hand.
- **Notepad's restored tab.** On TPHS, Notepad reopened with an unsaved tab "hello from PlayBlocks", the text of `examples/consumer/tests/playblocks-self-tests/S45-windows-apps.spec.ts`, left over from an earlier run whose cleanup did not close its tab. This is checked again in the full run.

## Fixes from part 1, verified

Claude fix session `fix-1215a` ran on TPHS from 10:16 to 10:35 MST. Each commit below was read on `main` and checked against its bug. Each was then retested in the test clone after `git pull` and `npm run build` (10:37 MST): the CLI and Workbench script (73 calls, all as expected), the HCR runner (6 of 6 passed) and the touched e2e files alone (`attention`, `phase68`, `channel`, `src/cli/lazy.e2e.ts`: 20 of 20 passed).

| Bug | Commit (MST) | Change | Retest |
|---|---|---|---|
| B1 | `dcd7cd0d` (10:19) | `src/agent/drivestep.ts` passes the host's `answeredEarly` through to the runner; new test "a dialog already open is answered by a separate step" in `src/agent/attention.e2e.ts` | `step 'accept the Dialog'` after `snap` shows the dialog: accepted in 107 ms; PB-HCR-35 passes |
| B2 | `287b3702` (10:25) | the page recorder keeps only the person's text typed since `record.start` (`src/workbench/overlay.ts`, `src/workbench/collab.ts`); new test in `src/workbench/channel.e2e.ts` | `record.stop` after the agent's typing returns `[]`; PB-HCR-75 passes |
| B3 | `0acc5dac` (10:27) | the test checks the refusal when nothing was taken yet, that the default equals naming the last plain screenshot, that marks are never a change, and that a page change is seen | `phase68` passes |
| B4 | `900534d1` (10:31) | live agent sessions launch Chrome without `--disable-back-forward-cache`, and the watch enables the Page domain for the miss (`src/agent/sessions.ts`, `src/watch/watch.ts`); saved runs keep Playwright's defaults; the test's assertions are unchanged | `attention` passes |
| B5 | `09382a8e` (10:35) | a built CLI forwards `ops` and `help` to a host already running in the folder and starts none for them (`src/cli/main.ts`); new `src/cli/lazy.e2e.ts` | `ops` 94 ms and `help step` 93 ms, down from 650 ms and 717 ms |

B6 is left for the full run.

## Part 2: the full Windows and Chrome run (10:38 to 10:53 MST)

Run in the test clone at `d6bd213e` (every fix above included), after `npm ci` and `npm run build`:

| Suite | Result |
|---|---|
| `npm run check` (type check, lint, boundaries, licences, pack, leftovers, unit tests) | passed (lint: 170 warnings, no errors) |
| `npm run backbone` | passed: 147 templates, 398 words, 2312 states, no conflict; nothing changed |
| `node scripts/e2e-windows-chrome.mjs`, part 1 (every e2e file at concurrency 8) | 255 tests: 249 passed, 2 failed (B7, B8), 4 skipped. `steps34` (B6) passed, so it is not followed up |
| Part 2, `src/config/consumer.e2e.ts` | passed (68 s), and again when run alone |
| Part 2, `src/driver-windows/notepad.e2e.ts` | 1 passed, 2 skipped: "a Notepad window is already open" (see the note on Notepad below) |
| `npm run regression:coverage` (the strict list, run on request) | 230 features short of a test in both the demo and the Workbench. This is the open tech-debt item, so no fix is asked for |

The script stops after part 1 when part 1 fails, so part 2 was run by hand with the same flags.

Test executables: `PbConfirmApp.exe` was built once into `%LOCALAPPDATA%\playblocks\test-apps` (10:40 MST, its first build on TPHS). `TestApp.exe` was not rebuilt. No new copies anywhere under `%TEMP%`.

### B7 (medium). `src/steps/recording.e2e.ts:66` does not expect `ax.json` in a failed test's diagnosis

- Where: `src/steps/recording.e2e.ts:62-70`. The file is written by `src/steps/failurecopy.ts:86`, added by commit `3455fd75` (2026-12-14 10:11 MST, "full ax tree on failure").
- Observed: the diagnosis folder holds `ax.json`, `copy.html`, `snapshot.json` and `viewer.html`; the test expects the last three only. It fails every time.
- Expected: the test matches the feature, which writes the accessibility tree on failure.

### B8 (medium). `src/workbench/valuestyles.e2e.ts:62` still expects `SYSTEM`

- Where: `src/workbench/valuestyles.e2e.ts:62`. The fixture at line 29 uses `$INITIATOR`, and the reserved name `$SYSTEM` was removed (commit `9b4a2197`, 2026-12-15 01:24 MST), but the expectation was not changed.
- Observed: the pill reads `run-constant: ◆ INITIATOR › user`; the test looks for `run-constant: ◆ SYSTEM › user`.
- Expected: the expectation names `INITIATOR`, as the fixture does.

### B9 (medium). E2e tests leave session hosts running and temp folders behind on Windows

- Where: `scripts/testkit.ts:107` reported "stopped a Workbench host left running" for 14 folders in one run: `src/agent/agent.e2e.ts`, every test in `src/agent/attention.e2e.ts` (lines 65, 90, 113, 133, 145), `src/agent/statedigest.e2e.ts`, `src/agent/pagetools.e2e.ts:72` and `:215`, `src/agent/livepage.e2e.ts:57`, `:147` and `:184`, `src/agent/snapdiff.e2e.ts:16` and `src/mcp/persist.e2e.ts:18`.
- Observed: after each run, two `host serve` processes per `phase68` run (folders `pb-p68a-*` and `pb-p68b-*`) were still running, after testkit said it had stopped them. Seven such hosts from today's runs were found and stopped with `host.stop`. The folders of every file above are left in `%TEMP%` after each run. `scripts/e2e-windows-chrome.mjs` does not run `scripts/check-leaks.ts` (`npm run test:e2e` does), so the Windows run does not report it.
- Expected: each e2e test stops what it started and its folders are removed when it ends (the working rules in `AGENTS.md`), and the Windows run catches a leak as `test:e2e` does.

### Notepad residue (no fix asked for)

Windows 11 Notepad brings back the last session's unsaved tabs. On TPHS it held two unsaved tabs reading exactly "hello from PlayBlocks", the text of `examples/consumer/tests/playblocks-self-tests/S45-windows-apps.spec.ts`, left by earlier runs. A test that launches Notepad then gets those tabs in its window. It closes only its own tab, so the window stays open, and the next Notepad tests skip as designed. One tab was discarded at 10:52 MST, after its text was checked to be exactly the test string. One tab remains, so the two Notepad tests that need their own window still skip on TPHS until it is closed with "Don't save".

## Fixes from part 2, and the second full run (11:19 to 11:25 MST)

Claude fix session `fix-1215b` ran from 10:55 to 11:17 MST. Each commit was read on `main` and checked against its bug:

| Bug | Commit (MST) | Change |
|---|---|---|
| B7 | `99c62de5` (10:58) | the test expects `ax.json` in every mode and checks it holds the page's accessibility tree (root, button, textbox, parents) |
| B8 | `aed07479` (10:58) | the expectation names `INITIATOR`, as the fixture does |
| B9 | `c7568b08` and `583f43da` (11:17) | stopping a session whose page crashed closes first and detaches after, so `session stop` and `host stop` return (`src/agent/sessions.ts`). `tempDir` runs its cleanup after every cleanup the test registers later, so a test's own `session stop` runs before the folder is removed and starts no new host there (`scripts/testkit.ts`, checked by `scripts/testkit.test.ts`). `scripts/e2e-windows-chrome.mjs` runs `scripts/check-leaks.ts` at the end, after a failed part too |

Before the second run, the last Notepad tab holding exactly "hello from PlayBlocks" was discarded (11:19 MST), so Notepad starts clean on TPHS.

Second full run, test clone at `9bb71d1d`, after `npm ci` and `npm run build`:

| Suite | Result |
|---|---|
| `npm run check` | 1 failure (B10) |
| `npm run backbone` | proof unchanged, but it rewrites `docs/reference/operations.md` on Windows (B10) |
| `node scripts/e2e-windows-chrome.mjs`, part 1 | 255 tests: 249 passed, 2 failed (B6, B11), 4 skipped. B7 and B8 pass. "no leaked hosts" (B9 fixed) |
| `npm run regression:coverage` | the same 230 features short (tech debt) |

### B10 (medium). The generated `docs/reference/operations.md` depends on the operating system

- Where: `src/calls/services.ts:24` (`SERVICES_FILE = join('data', 'services.yaml')`), used in the summaries of `services.harvest`, `services.init` and `services.list`. The check is `src/steps/reference.test.ts:11`.
- Observed: on Windows, `npm run backbone` writes `data\services.yaml` into those three summaries, so `git status` shows the page changed. On `main` (written on POSIX) the page says `data/services.yaml`, so "every reference page is generated from the registry and current" fails in `npm run check` on Windows. `fix-1215b` reported the same on the board.
- Expected: the generated pages are the same on every operating system, and `npm run check` passes on Windows and POSIX.

### B6 and B11 (medium). Two pill magnifier tests fail intermittently, also when run alone

- Where: `src/workbench/stepblocks.e2e.ts:179` (B6: the wait for one Ctrl+Z to take back the magnifier's whole visit times out after 30 s) and the `pills` e2e test (line 92) (B11: `locator.uncheck` on `#pill-layers li[data-layer="override"] input` reports "Clicking the checkbox did not change its state").
- Observed: `steps34` failed at concurrency 4 (part 1) and 8 (second full run) and passed in the first full run. Run alone, both failed once (11:25 MST) and then passed (11:26 MST).
- Expected: both pass every time. A person's Ctrl+Z after Esc always takes the visit back, and a click on the layer checkbox always changes it.

## Fixes from the second run, verified (11:45 MST)

Claude fix session `fix-1215c` ran from 11:27 to about 11:45 MST. Each commit was read on `main` and checked against its bug. Dan asked for no third full run, so each fix was retested on its own in the test clone at `6a8a4dbf`, after `git pull` and `npm run build`:

| Bug | Commit (MST) | Change | Retest |
|---|---|---|---|
| B10 | `cedf6cd3` (11:30) | `SERVICES_FILE` is `data/services.yaml` as written; file access joins it onto the project folder (`src/calls/services.ts`, `src/dashboard/services.ts`) | `npm run backbone` leaves `git status` clean on Windows; `npm run check` passes |
| B11 | `22515a52` (11:42) | the magnifier's layer rows are keyed by layer, so the clicked box stays its layer's box (`src/workbench/site/app.js`) | `pills.e2e.ts` passed 3 runs of 3 |
| B6 | `46cb0f99` (11:42) | undo runs after Blockly flushes its event queue, and a pill visit is one undo group. `steps34` gains a check that two changes in one visit are both taken back; `pills` awaits the undo's promise | `stepblocks.e2e.ts` passed 3 runs of 3, run alongside `pills` |

Also passed: `npm run typecheck`; `npm run backbone` (proof unchanged, hash `f5d3d6a61cc1`); and `npm run check` once at the end (leftover check clean, unit tests passed).

## Result

All 11 bugs found are fixed on `main` and verified: B1 to B5 (part 1), B7 to B9 (first full run), and B10, B6 and B11 (second full run). Still open:

- the strict coverage list (230 features short, tech debt);
- the npm 11 install-script question (a distribution decision for Dan);
- the Windows HCR section (W01 to W08), which needs Dan at the PC and was not run.

## Judgement calls

Each was decided from `docs/principles.md` and `AGENTS.md` and recorded on the board. Dan can overturn any of them.

1. **This report lives in `docs/review/`**, as Dan asked for this run, although `AGENTS.md` says there is no review archive. It is a working report for this test run.
2. **B3:** the documented default of `screenshot.diff` (`guide/tools.md:26`) is the current design, so the test changes with its feature. It must still prove that the default compares against the last plain screenshot, and it must keep the refusal for a call that has nothing to compare. That is not a weaker test.
3. **B4:** fix the code, not the test. The shipped rule must be able to fire in the live sessions agents start (principle 6: agents get full access), so Chrome for a live session runs without `--disable-back-forward-cache`. Saved test runs keep Playwright's defaults.
4. **B7 and B8:** the tests change with their features (the accessibility tree written on failure; the reserved name `$INITIATOR`). Nothing is taken out of either test.
5. **B9:** `scripts/e2e-windows-chrome.mjs` also runs `scripts/check-leaks.ts` at the end, as `npm run test:e2e` does. The Windows run is the final check, so it must catch a leak too.
