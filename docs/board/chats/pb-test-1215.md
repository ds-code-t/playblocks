# Chat "pb-test-1215"

status: ended
purpose: post-build testing on TPHS
started: 2026-12-15T17:05:09Z
last seen: 2026-12-15T18:45:12Z
inbox mark: 2026-12-15T18:16:45Z

## Log
- 2026-12-15T17:05:09Z started: post-build testing on TPHS
- 2026-12-15T17:08:16Z test clone ready at e5178a63; running phase 1 (direct control, Workbench, HCR) on TPHS
- 2026-12-15T17:15:52Z claimed review-1215-post-build
- 2026-12-15T17:15:58Z Judgement calls (Dan may overturn): report in docs/review as Dan asked despite AGENTS no-archive rule; B3 phase68 test changes with the A45 screenshot.diff default (keeps refusal when nothing to compare); B4 fix code so live sessions run Chrome without --disable-back-forward-cache, saved runs keep Playwright defaults
- 2026-12-15T17:38:27Z B1-B5 fixes verified on main and retested on TPHS (HCR 6/6, touched e2e 20/20); full Windows+Chrome regression running
- 2026-12-15T17:54:17Z regression run: 2 stale e2e assertions + e2e host/temp leaks found; starting Claude fix-1215b
- 2026-12-15T17:54:57Z Judgement calls: B7/B8 tests change with their features; B9 e2e-windows-chrome.mjs also runs check-leaks
- 2026-12-15T18:08:34Z B7/B8 fixes verified on main; waiting on fix-1215b B9
- 2026-12-15T18:19:09Z B7-B9 verified on main; full Windows+Chrome regression rerun started 11:19 MST
- 2026-12-15T18:27:11Z second full run: B10 (OS-dependent operations.md), B6/B11 pill e2e flakes; fix-1215c started
- 2026-12-15T18:45:08Z released review-1215-post-build: report docs/review/2026-12-15-post-build-tphs.md complete; B1-B11 fixed and verified
- 2026-12-15T18:45:12Z ended: post-build testing done: 11 bugs found, all fixed by fix-1215a/b/c and verified on TPHS
