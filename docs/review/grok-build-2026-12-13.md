# Build session grokbuild-1213 (2026-12-13)

Windows + Chrome only. Firefox, WebKit, Linux and macOS were not tested.

Phase A targeted tests are green, except the Windows desktop tests. LockApp (process 33396, window class `Windows.UI.Core.CoreWindow`) holds the foreground, so those tests cannot run. Phase B is in progress on Windows + Chrome.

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
| Browser tests | `node --test --test-concurrency=8 --test-force-exit --test-timeout=300000 --test-skip-pattern firefox "src/**/*.e2e.ts"` | Running. |
| Consumer suite | `npx playblocks test` in `examples/consumer`, Chrome | Not started. |

`npm run check` also runs lint. Lint on the whole tree still reports older errors in `scripts/` and `src/describe/states.ts`. Those were not introduced by this session, and this regression does not treat lint as a suite. Firefox tests are skipped by name. WebKit is not run.

## Not tested

- Firefox, WebKit, Linux, macOS.
- Windows desktop apps (`45-windows-apps`, `notepad.e2e.ts`), because LockApp held the foreground.
- The full regression (Phase B): typecheck, backbone, every unit test, the browser tests, and the whole consumer suite as one cycle.
