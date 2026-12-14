# Build session grokbuild-1213 (2026-12-13)

Windows + Chrome only. Firefox, WebKit, Linux and macOS were not tested.

STATUS: IN PROGRESS. Regression is paused. Dan said at 2026-12-14 08:26Z to stop the scripted regression and work only on agent live-session control. Phase A is on main. The counts below stand and are not a finished green cycle: `45-windows-apps` and `notepad.e2e.ts` were not rerun after the desktop was cleared, and Dan then said not to rerun them. On 2026-12-14 at 07:59Z, typecheck passed in 0.13 min, the grammar proof passed in 0.01 min (hash `48aca361479a`, no conflict), and unit tests passed in 0.42 min (872 passed, 0 failed). The safe Chrome browser phase later passed: 2.74 min, 205 passed, 0 failed, 4 skipped.

## This continuation (2026-12-14)

Dan's board notes (00:25 to 00:42 MST) say the live step session already exists (`step` on the session host). Use it to isolate failures. Tell agents that in `AGENTS.md` and `guide/`. Then an efficiency audit. Then the regression.

A debug run in the previous part of this chat typed into the focused Notepad editor and closed the window. The tabs came back, including one titled `pb` from that debug. Notepad is open with 12 modified tabs and one unmodified Untitled. The tab titles are not copied here. This session attached with `--window` after that and did not close the window. Older extracted tab-state text, from files that do not hold today's notes, is in `C:\Users\dansh\AppData\Local\Temp\notepad-recovery\` on this machine only.

Live `step` on that window: maximize and minimize succeeded. Close waited out 8 seconds and the window stayed open (C64's check). The Close click used a box from before Minimize (C66). Calculator was launched and closed by this session to look at a window that was not Notepad. `close the 1st "Calculator" Window` dropped the ordinal (C67).

Judgment calls C64 to C67 are in `docs/review/grammar-core-2026-12-13.md`. No grammar rule changed, so `docs/research/grammar-changes-log.md` has no new line. The audit is `docs/review/agent-efficiency-audit-2026-12-14.md`.

Phase A targeted tests are green. LockApp no longer blocks the desktop. The desktop tests that close Notepad are not run while those tabs are open. `45-windows-apps` still calls `close the App` after it closes its own tab, and that closes the whole window.

## Phase B partial, this continuation (2026-12-14 07:59Z)

Windows, on the tree that holds C64, C66 and C67. Wall-clock minutes are for this machine with a warm tree. The close check is `d0368716`. The Notepad test and the Chrome runner are `5d96894e`. The agent instructions are `c24d414d`.

| Suite | Command | Wall clock | Result |
| --- | --- | --- | --- |
| Typecheck | `npm run typecheck` | 0.13 min | Passed (exit 0). |
| Grammar proof | `npm run backbone` | 0.01 min | Passed. 136 templates, 395 words, 2260 states, no conflict. 256 examples read, 37 refused. Hash `48aca361479a` kept. |
| Unit tests | `npm run test:unit` | 0.42 min | Passed (exit 0). The dot reporter recorded 872 passes and 0 failures. The earlier counted run, before these tests, was 860. |
| Browser tests | `node scripts/e2e-windows-chrome.mjs` | | Not started. Phase 2 runs `consumer.e2e.ts` and `notepad.e2e.ts`, which close Notepad. |
| Consumer suite | `npx playblocks test --workers 8` in `examples/consumer` | | Not started. `45-windows-apps` closes the Notepad window. |

Firefox, WebKit, Linux and macOS were not run.

## Phase B browser, safe phase (2026-12-14)

Windows, Chrome, concurrency 8. Command: every `src/**/*.e2e.ts` except `src/config/consumer.e2e.ts` and `src/driver-windows/notepad.e2e.ts`, `--test-skip-pattern firefox`. Those two files close Notepad, so they were not started.

First run: 2.71 min, 204 passed, 1 failed, 4 skipped. The failure was `src/workbench/pills.e2e.ts:93`: unchecking the override layer did not change the checkbox. Alone, that file passed (3 of 3). A slow pill lookup was redrawing the dialog over the click. A refresh that a newer edit has already replaced now stops instead of drawing. The file passed again after that change (3 of 3). The safe phase was run again on that fix (`76b58120`): 2.74 min, 205 passed, 0 failed, 4 skipped. The 4 skips are Firefox tests, skipped by name. WebKit was not run.

After that fix, on the same machine: typecheck 0.11 min (exit 0), grammar proof 0.01 min (exit 0, hash `48aca361479a` kept, no conflict), unit tests 0.43 min (exit 0), and `npm run build` 0.13 min (exit 0).

The consumer suite, from `examples/consumer`, `--workers 8`, every file except `45-windows-apps.spec.ts`: 1.00 min, 243 passed, 0 failed, 6 skipped. The skips are three ordered-suite steps, one row that is switched off, and the Linux gedit test.

`45-windows-apps` Calculator then failed (0.38 min, the Test App test did not run because that file is serial). The session adopted a Notepad save dialog as Calculator's window (`nothing matches the "Seven" Button`; the outline was that dialog). That run was between about 1:15 and 1:23 AM MST, while Dan was at the machine saving and closing Notepad tabs (board messages 2026-12-14 08:21Z to 08:23Z). Dan said failures in that window are not defects. He then paused all regression at 2026-12-14 08:26Z, so those tests were not rerun.

C68 stays: a new window is the launched app only when it is that program or ApplicationFrameHost, and close refuses any other process. A save dialog from another program is not adopted and is not closed. `src/driver-windows/windows.test.ts` passed after that change (exit 0).

## Open failures

Targeted consumer run, Windows, Chrome (the default channel), workers 8, after commit `a3e88d49`. 57 passed. 1 failed, and it is not one of the 15: `45-windows-apps.spec.ts:40` (Notepad). The same failure happens alone with workers 1. The session is Active. The desktop tests in that file are serial, so the Red Button ordinals later in the file did not run. The same picture type in the browser (`29-more-phrases.spec.ts`) passed.

| # | Item | Status |
| --- | --- | --- |
| 1 | Dialog message | Fixed. `10-kitchen-sink`, `29-more-phrases` passed. |
| 2 | `get … as "name"` | Fixed. `8-get-and-it`, `13-states` passed. |
| 3 | Data path and `get` then `save it` | Fixed. `8-get-and-it` passed. |
| 4 | Browser cookie `as "t"` | Fixed. `38-browser-properties` passed. |
| 5 | Red Button (`paint~`) | Fixed in the browser (`29-more-phrases` passed). The Windows-app ordinals in `45-windows-apps` were not run: LockApp held the foreground. |
| 6 | `is false` on a missing reference in a chain | Fixed. `36-lists-and-conditions` passed. |
| 7 | `none of (…)` | Fixed. `53-quantities` passed (workers 8, and again alone on 2026-12-14: 5 passed). |
| 8 | `it` after `then` | Fixed. `34-saving-rules` passed (the click and the later `is not blank` save). |
| 9 | `wait for the Loading, then save it` | Fixed. `18-categories`, `10-kitchen-sink` passed. |
| 10 | `or` limit on a repeat | Fixed (C52). `15-repeat-and-waits` passed. The safety limit still throws. |
| 11 | `or` list message | Fixed. `15-repeat-and-waits` passed (`none of the 2 items passed`). |
| 12 | Past tense | Fixed (C54). `was visible` looks back. The dropped `has appeared` / `has become` lines now follow the two-tense hold. `52-tense` passed. |
| 13 | `is resolved` | Fixed (C53). `58-unfilled-templates` passed (`{{buyer}} is not filled`). |
| 14 | Context list and `not in` | Fixed. `36-lists-and-conditions` passed. |
| 15 | `sharedId` | Fixed by item 1. `29-more-phrases` passed. |

## Other defects from the handover

`flipbook.e2e.ts` does not fail on Windows when it runs beside other files. It passed beside `evidence.e2e.ts` and `timeline.e2e.ts` (concurrency 3), beside seven other Workbench files at concurrency 8 (11 of 11, 2026-12-13 21:18 -08:00), and it was not among the 9 failures in the 213-test run below. Linux was not tested. That is where the handover saw it fail. No flipbook test was changed.

`timeline.e2e.ts` failed beside those files because one gesture's pointer samples arrived in several batches. Commit `fccdca8e` (C63) counts the points of every path batch. The test still requires at least 3 points, and the flipbook pointer still requires length at least 3. In the 213-test run, which included this check, timeline was not a failure.

`pills.e2e.ts` failed for real: saving ignore-case and a margin of 0.01 wrote `loosely equals "12.50"` and dropped `within`. Commit `fccdca8e` (C62) keeps both. Targeted: `src/workbench/pills.e2e.ts` 3 passed; `src/steps/core.test.ts` and `src/steps/nameas.test.ts` 16 passed. The margin-only line `equals "12.5" within '0.01'` still round-trips.

## Side-by-side browser tests (not Phase B)

2026-12-13 about 21:21 -08:00 (a consumer result folder is stamped `20261213-212111`). Windows, Chrome. Command: `npm run build`, then `node --test --test-concurrency=16 --test-force-exit --test-timeout=300000 --test-skip-pattern firefox "src/**/*.e2e.ts"`.

213 tests, 200 passed, 9 failed, 4 skipped, 202081 ms. Firefox tests were skipped by name. WebKit was not run.

The 9 failures:

| Failure | What happened next |
| --- | --- |
| `src/config/consumer.e2e.ts` (2 failed inside, 244 passed) | `45-windows-apps.spec.ts:40` is LockApp. `53-quantities.spec.ts:47` was "too faint or too small" under this load. Alone, after the current build, `53-quantities.spec.ts` passed 5 of 5 (18473 ms, workers 4, Chrome). |
| `src/driver-windows/notepad.e2e.ts` lines 43, 106 and 137 | LockApp, or Notepad never came to the front after it. Not weakened. |
| `src/steps/joiners.e2e.ts:40` | The arrow gesture took 2019 ms; the test allows under 2000. Passed when rerun at concurrency 4. |
| `src/steps/lexicon.e2e.ts:45` and `:402` | A row check and a 400 ms hover timed out under load. Both passed when rerun at concurrency 4. |
| `src/workbench/pills.e2e.ts:175` | Fixed in `fccdca8e`. Targeted rerun: 3 passed. |
| `src/workbench/round8.e2e.ts:332` | The last recording was still there after 200 ms. Passed when rerun at concurrency 4. |

Concurrency 16 is too high for the arrow-joiner budget and the short lexicon and recording waits. The fastest stable count for the full browser run is not known yet. The next full run will try 8.

## Judgment calls

C52 to C63 in `docs/review/grammar-core-2026-12-13.md`. C57 to C61 answer the five open questions provisionally: keep the current wordings. C62 keeps an adverb and a margin on one comparison. C63 counts a pointer path across sample batches. No lock was changed. No grammar template changed, so `docs/research/grammar-changes-log.md` has no new line.

## Targeted tests (Windows, Chrome)

- `npm run build` at the repo root (after `fccdca8e`).
- `examples/consumer`: `npx playblocks test` on the 13 files for items 1 to 15, `--workers 8`. 57 passed, 1 failed (Notepad / LockApp). Workers 12 was also stable apart from that LockApp failure.
- `examples/consumer`: `npx playblocks test tests/53-quantities.spec.ts --workers 4`. 5 passed.
- `node --test src/steps/core.test.ts src/steps/nameas.test.ts`. 16 passed.
- `node --test --test-timeout=180000 --test-force-exit src/workbench/pills.e2e.ts`. 3 passed.
- `npm run backbone` before `fccdca8e`: proved, no conflict, hash `48aca361479a` kept. Templates were not changed in `fccdca8e`.

## Phase B (Windows, Chrome) — in progress

2026-12-14 about 05:40Z. Commit under test: `a935d307` (desktop wait) on top of `fccdca8e` (adverb and margin).

| Suite | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | Passed. |
| Grammar proof | `npm run backbone` | Passed. 136 templates, 395 words, 2260 states, no conflict. 256 examples read, 37 refused. Hash `48aca361479a` kept. |
| Unit tests | `npm run test:unit` | Passed (exit 0), including the temp-folder check. A counted rerun (`node --test` on `src/**/*.test.ts` and `scripts/**/*.test.ts`, JUnit) was 860 tests, 0 failures, 0 skipped. The first suite run failed one test, `ondriver.test.ts` "a window still drawing", because a slow snapshot ended an 800 ms wait before 600 ms. Commit `a935d307` keeps looking until the timeout. The counted rerun passed. |
| Browser tests | `node --test --test-concurrency=8 --test-force-exit --test-timeout=300000 --test-skip-pattern firefox "src/**/*.e2e.ts"` | Finished. 207 passed, 2 failed, 4 skipped. The Notepad tests stepped on each other, and `53-quantities` failed under that load (it passed alone, 5 of 5). Wall-clock minutes were not recorded for this attempt. |
| Consumer suite | `npx playblocks test` in `examples/consumer`, Chrome | Not started. |

`npm run check` also runs lint. Lint on the whole tree still reports older errors in `scripts/` and `src/describe/states.ts`. Those were not introduced by this session, and this regression does not treat lint as a suite. Firefox tests are skipped by name. WebKit is not run.

## Agent control (after 2026-12-14 08:26Z)

Regression stays paused until Dan says to resume. The work is the live session and the efficiency audit (`docs/review/agent-efficiency-audit-2026-12-14.md`).

A live Chrome page and a Test App window this session launched were driven with the CLI (`session start`, `snap`, `find`, `step`, `screenshot`, `cdp`, `eval`, `network`, `logs`, `vitals`, `audit`). The session was stopped and the Test App was closed. C69: the snap head now says `window` (`normal`, `minimized`, or `maximized`) and `targets`. A minimized Test App snap had not said minimized before that change (263 bytes, 5 lines). After it, the same snap said minimized and named the window (344 bytes, 6 lines). The unit test is `agent facts name a parked window and count the controls that can be acted on` in `src/snapshot/snapshot.test.ts` (1 passed).

## Not tested

- Firefox, WebKit, Linux, macOS.
- The full Windows + Chrome regression is paused, not finished. `45-windows-apps` and `notepad.e2e.ts` stay unrerun until Dan says to resume. LockApp no longer holds the foreground.
