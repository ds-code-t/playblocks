# Build report: Phases 60 to 64 (2026-12-04, unattended)

Dan's instruction (voice, 00:27): build the locked desktop-coverage-trials plan to the end, make the
judgment calls and list them, then Mac, then Linux, then polish the dashboard, the query and how
entities link. Every judgment call is in `docs/review/build-2026-12-04.md`; the gaps and their status
in `docs/review/gaps.md`.

## What was built

| Phase | What | Tested by |
|---|---|---|
| 60 | The gap audit: every written-down gap with a status; a test that every row has one | `src/cli/gaps.test.ts` |
| 61 | Desktop apps as contexts in saved tests (`open the "Calculator" App`, `in the "X" App, ...`, `on the desktop`, `$APPS`); taking turns per machine; drag, tabs and dialogs in apps; app failures attach the app's outline and window; event listeners of a failing element | `src/steps/apps.test.ts`, consumer tests 44 and 45 (Windows CI runs Notepad and a WinForms test app compiled on the spot) |
| 62 | `playblocks coverage`: every phrase form, operation and setting with the tests that use it; a test fails on any untested one; 31 gaps filled | `src/cli/coverage.test.ts`, `src/cli/opsurface.e2e.ts`, consumer test 46 |
| 63 | Agent field trials: the kit, per-call logging, the report, the Trials page, the person side (`--as person`, `mcp --person`); one trial run, its plain bugs fixed | `src/record-tools/trial.test.ts`, `trial.e2e.ts`, `docs/trials/` |
| 64 | Mac (JXA) and Linux (AT-SPI) backends behind the one desktop driver; instructions; the `entities` tool and Entities page; a one-line search | `src/driver-mac/mac.test.ts`, `src/driver-linux/linux.e2e.ts` (CI `linux-desktop`), `src/dashboard/entities.test.ts`, the dashboard e2e |

## For Dan, one at a time

1. "Control" in a sentence is Command on a Mac (so the driver's select-all works); `MacControl` is the Control key. Keep?
2. Desktop input takes turns per input, not per test: workers interleave phrase by phrase. Keep?
3. `accept the next Dialog` in an app waits up to 3 s after the next phrase for a dialog, then answers it with Enter or Escape. Keep?
4. The coverage test fails only when a feature has no test anywhere, not when it lacks one of the two places (consumer, Workbench). Tighten?
5. From the trial, not changed: a shorter default `ops` listing; renaming `exact` in `parse` output; `dashboard build`'s default folder in the project; merging `records open` and `records diagnosis`.
6. The Mac backend has never run on a Mac. Who runs its first check (Grok Bot has Windows only)?
7. Attended Windows checks still open (G5): W02, W06, W13 to W15, round 7; on CI's Windows runner the test app runs without a screen, so typing, dialogs, drag and picture operands there need a real desktop.

## State

CI: Linux (Node 22, 24), the new Linux desktop job and Windows. Local: unit checks and the full e2e suite pass.
