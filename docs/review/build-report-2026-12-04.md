# PlayBlocks build report, 4 December 2026 (night of 3 to 4 December)

**Status: done.** Phases 56 to 59 (`docs/proposals/diagnosis-hooks-audit.md`, sections 7 and 8) are
built and on main. CI passes on Linux (Node 22 and 24) and Windows.

## Verified

- The project check (types, lint, module boundaries, licences, unit tests) passes.
- The demo project passes all 193 of its tests, including the new 42 (hooks) and 43 (health test).
- Every end-to-end test passes locally: 76 passed, 4 skipped (Windows only), none failed.

## What was built

1. **Hooks** (Phase 56). Before and after each phrase and each step, set like the waits at any level,
   by name (add, change, switch off, start empty). Every item has two flags: where it can run, and
   whether it affects the test. Screenshots and saved pages are now the two default hooks. The
   settings panel has a Hooks section; blocks with hooks get a dashed amber edge.
2. **The failure recording** (Phase 57). Off by default everywhere. Light keeps slow frames, layout
   shifts and the accessibility view; full adds the screen's last seconds and Chrome's performance
   trace. Saved only when a test fails. `records diagnosis <id> --perf` reads the trace with the
   DevTools engine; the Run view has a Diagnosis button. Measured on the demo project: off 99 s,
   light 96 s, full 114 s.
3. **The audit toggle** (Phase 58). The trial worked: Lighthouse attaches to the test's own browser.
   A block with the audit on is audited from its start to its end, nested blocks included, with a
   look at the page at its end. A nested block that switches it off pauses it. Workbench runs only.
   The old "audit the page" step is gone.
4. **The agents' guide, triage and services** (Phase 59). The guide ships in the package (a first
   page with a task-to-tool table, and chapters). `playblocks init` puts a one-line pointer in a
   project's AGENTS.md and CLAUDE.md and connects the MCP tools. New: `triage`, `machine`, the
   services list (`data/services.yaml`) with harvest, check and the standard health test, and the
   dashboard's Services page.

## For Dan to review

Every judgment call is listed in `docs/review/build-2026-12-03.md`, one section per phase (56 to 59).
