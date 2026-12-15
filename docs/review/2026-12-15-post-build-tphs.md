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

### B3 (medium). `src/agent/phase68.e2e.ts:164-166` expects `E_INPUT` from `screenshot.diff` with no pictures named

- Where: `src/agent/phase68.e2e.ts:164-166`. The behaviour is in `guide/tools.md:26` and was added by commit `d7d8c71e` (2026-12-14 11:21 MST, "screenshot.diff default").
- Steps: `node --test src/agent/phase68.e2e.ts`, which takes a plain `screenshot`, then calls `screenshot.diff` with no arguments.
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

### B6 (low, watch). `src/workbench/steps34.e2e.ts:179` times out under load

- Where: `src/workbench/steps34.e2e.ts:179` (the wait for Ctrl+Z to take back the pill magnifier's whole visit).
- Observed: `page.waitForFunction: Timeout 30000ms exceeded` with 4 files at once; it passes alone (1 of 1).
- Expected: stable at the concurrency in `docs/regression/windows-chrome.md` (8). This is checked again in the full Windows and Chrome run before any fix is asked for.

### Notes (no fix asked for)

- **npm 11 blocks install scripts.** `npm ci` on Node 26 warns that the install scripts of `@dolthub/doltlite` (optional) and `esbuild` (dev) did not run until approved with `npm install-scripts approve`. The build still worked. This affects anyone installing with npm 11, consumers included, so it is a distribution question for Dan.
- **A Workbench that ends without `stop()` leaves its window open.** When the process that started the Workbench crashed in the first try of this run, the Chrome app window (profile under the project's `.playblocks\app-profile`) stayed open after the Workbench was gone and held the project folder. `host.stop` then reported `not-listening`. The window was closed by hand.
- **Notepad's restored tab.** On TPHS, Notepad reopened with an unsaved tab "hello from PlayBlocks", the text of `examples/consumer/tests/45-windows-apps.spec.ts`, left over from an earlier run whose cleanup did not close its tab. This is checked again in the full run.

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

## Judgement calls

Each was decided from `docs/principles.md` and `AGENTS.md` and recorded on the board. Dan can overturn any of them.

1. **This report lives in `docs/review/`**, as Dan asked for this run, although `AGENTS.md` says there is no review archive. It is a working report for this test run.
2. **B3:** the documented default of `screenshot.diff` (`guide/tools.md:26`) is the current design, so the test changes with its feature. It must still prove that the default compares against the last plain screenshot, and it must keep the refusal for a call that has nothing to compare. That is not a weaker test.
3. **B4:** fix the code, not the test. The shipped rule must be able to fire in the live sessions agents start (principle 6: agents get full access), so Chrome for a live session runs without `--disable-back-forward-cache`. Saved test runs keep Playwright's defaults.
