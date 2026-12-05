# Project review against the guiding principles, 2026-12-05

Dan asked (02:52) for a review of the whole project against its guiding principles (`AGENTS.md`): decoupled, CLI first, testable parts, blocks distilled to their essence. Safe refinements were to be made; anything larger was to be listed.

## Done

- **Dead code (principle 1).** Six exported helpers were removed; nothing called them, tests included: `currentCapture`, `dropCapture`, `captureStats`, `describeKeys`, `resetApps`, `sandboxSize`.
- **Declared dependencies (principle 1).** Seven module dependencies in `src/modules.json` were declared but never used, and are now removed:
  - `record-tools` on `template`;
  - `agent` on `driver-windows` and on `describe`;
  - `driver-mac`, `driver-linux` and `watch` on `registry`.
  
  The boundary check now holds each module to what it really imports.
- **Composite snapshot (principles 5 and 7).** See `docs/review/composite-deep-test-2026-12-05.md`: nine fixes.

## Checked and sound

- **CLI first (principle 9).** 188 of 193 operations are on the CLI. The other five are the person's side of the chat (`chat.answer`, `chat.person`, `chat.questions`, `chat.seen`, `chat.share`), which an agent reaches through its own chat operations.
- **Workbench only means passive (principle 17).** The hook catalog has two Workbench-only items (`audit snapshot`, `pause`). Both are passive, and a unit test enforces it.
- **Boundaries (principle 8).** Library modules never import Workbench modules (`npm run check:boundaries`).

## Larger, for later (not changed tonight)

- **Two very large files.** `src/steps/run.ts` (4,000 lines) and `src/steps/grammar.ts` (3,500 lines) hold many verbs each. Splitting them by verb family (page, desktop, data, flow) would make each part easier to test on its own. It is a refactor with risk, so it waits for a quiet day and full CI.
- **Strict coverage.** `node scripts/coverage-strict.ts` reports 129 features short of a test on every surface. Most are settings without a consumer or Workbench test. The list is the backlog for that work.
- **The publish block** is built as the CLI operation `dashboard publish`; its block is not built. Publishing belongs to the Workbench side, and a plain run must never depend on it (principle 12), so a run cannot publish by itself. A question for Dan: should `playblocks test` publish after a run when the master block has a `publish` setting, with CI using a workflow step instead?
