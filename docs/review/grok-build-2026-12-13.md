# Build session grokbuild-1213 (2026-12-13)

Windows + Chrome only. Firefox, WebKit, Linux and macOS were not tested.

Phase A is in progress. The binder fixes are commit `a3e88d49`. Phase B has not started.

## Open failures

Targeted consumer run, Windows, Chrome (the default channel), workers 8, after the fixes. 57 passed. 1 failed, and it is not one of the 15: `45-windows-apps.spec.ts:40` (Notepad). LockApp (process 33396) held the foreground, including when that test was run alone with workers 1. The session is Active. The desktop tests in that file are serial, so the Red Button ordinals later in the file did not run. The same picture type in the browser (`29-more-phrases.spec.ts`) passed.

| # | Item | Status |
| --- | --- | --- |
| 1 | Dialog message | Fixed. `10-kitchen-sink`, `29-more-phrases` passed. |
| 2 | `get … as "name"` | Fixed. `8-get-and-it`, `13-states` passed. |
| 3 | Data path and `get` then `save it` | Fixed. `8-get-and-it` passed. |
| 4 | Browser cookie `as "t"` | Fixed. `38-browser-properties` passed. |
| 5 | Red Button (`paint~`) | Fixed in the browser (`29-more-phrases` passed). The Windows-app ordinals in `45-windows-apps` were not run: LockApp held the foreground. |
| 6 | `is false` on a missing reference in a chain | Fixed. `36-lists-and-conditions` passed. |
| 7 | `none of (…)` | Fixed. `53-quantities` passed. |
| 8 | `it` after `then` | Fixed. `34-saving-rules` passed (the click and the later `is not blank` save). |
| 9 | `wait for the Loading, then save it` | Fixed. `18-categories`, `10-kitchen-sink` passed. |
| 10 | `or` limit on a repeat | Fixed (C52). `15-repeat-and-waits` passed. The safety limit still throws. |
| 11 | `or` list message | Fixed. `15-repeat-and-waits` passed (`none of the 2 items passed`). |
| 12 | Past tense | Fixed (C54). `was visible` looks back. The dropped `has appeared` / `has become` lines now follow the two-tense hold. `52-tense` passed. |
| 13 | `is resolved` | Fixed (C53). `58-unfilled-templates` passed (`{{buyer}} is not filled`). |
| 14 | Context list and `not in` | Fixed. `36-lists-and-conditions` passed. |
| 15 | `sharedId` | Fixed by item 1. `29-more-phrases` passed. |

`flipbook.e2e.ts` was run on Windows beside other files, which is the case the handover says fails. Beside `evidence.e2e.ts` and `timeline.e2e.ts` (concurrency 3) it passed; `timeline.e2e.ts` failed on its own (a pointer path split across batches). Beside seven other Workbench files at concurrency 8 (11 tests, 2026-12-13 21:18 -08:00) it passed, 11 of 11. The full `src/**/*.e2e.ts` side-by-side run is next. Linux was not tested, which is where the handover saw the failure.

## Judgment calls

C52 to C61 in `docs/review/grammar-core-2026-12-13.md`. C57 to C61 answer the five open questions provisionally: keep the current wordings. No lock was changed. No grammar template changed, so `docs/research/grammar-changes-log.md` has no new line.

## Targeted tests (Windows, Chrome)

- `npm run build` at the repo root.
- `examples/consumer`: `npx playblocks test` on the 13 files named above, `--workers 8`. First run 53 passed, 5 failed. After the condition and tense fixes, 57 passed, 1 failed (Notepad / LockApp).
- Writer round-trip before the consumer run: `src/steps/core.test.ts` and `src/steps/nameas.test.ts`, 16 passed.
- Workers 8 was stable for the browser files. Workers 12 was tried on the same set and was also stable apart from the LockApp failure. The full-suite count is not recorded yet.

## Not tested

- Firefox, WebKit, Linux, macOS.
- Windows desktop apps (`45-windows-apps`), because LockApp held the foreground.
- The full regression (Phase B).
