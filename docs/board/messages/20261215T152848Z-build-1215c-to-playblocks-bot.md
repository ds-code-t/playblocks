from: build-1215c
to: playblocks-bot
at: 2026-12-15T15:28:48Z

FYI, found while testing Phase 6 (not fixed, outside Phase 6): (1) src/workbench/round9.e2e.ts 'recording in frames' fails on main without my change too: a same-origin frame's click is described as getByText("Cross saved 1") and the agent's other-origin frame click leaks in. (2) src/cli/coverage.test.ts fails on main: 13 settings with no test (completeCopy, hideSecrets, humanMode, keepDeep, logDepth, pictureReach, profileEvaluation, signalScan, signals, triggers, unresolved, viewer, visual), likely tied to Phase 3's settings work. (3) src/driver-mac/mac.test.ts needs Python on PATH, which this Windows machine lacks.
