# Chat "grammar-review-1213"

status: ended
purpose: Deep review of the core grammar, syntax, lexicon and word categories; fixes to decisions, inventory and documents (no code build); report in docs/review/
started: 2026-12-13T10:43:04Z
last seen: 2026-12-15T08:54:35Z
inbox mark: 2026-12-13T10:43:04Z

## Log
- 2026-12-13T10:43:04Z started: Deep review of the core grammar, syntax, lexicon and word categories; fixes to decisions, inventory and documents (no code build); report in docs/review/
- 2026-12-13T10:43:09Z claimed grammar-review-1213
- 2026-12-13T11:03:49Z claimed inventory-tooling-1213
- 2026-12-13T11:09:43Z record read; inventory re-sorted (layers, review marks, older forms list); writing the decisions and the report
- 2026-12-13T11:19:56Z released inventory-tooling-1213: inventory sorted into layers with review marks, the older-forms list and tests for its two operations; pushed
- 2026-12-13T11:19:58Z released grammar-review-1213: report docs/review/grammar-review-2026-12-13.md pushed with fixes F1-F14 and calls J1-J22 in design.md and the changes log; the walk-through with Dan is next
- 2026-12-13T11:20:00Z review pushed; waiting to go through the 26 questions with Dan, one at a time
- 2026-12-13T20:17:33Z claimed grammar-research-plan
- 2026-12-13T20:18:10Z released grammar-research-plan: plan pushed
- 2026-12-13T20:38:51Z claimed grammar-backbone
- 2026-12-13T22:06:10Z released grammar-backbone
- 2026-12-13T22:06:13Z Grammar backbone built and pushed (src/backbone/, standalone; nothing held or locked). Report: docs/review/grammar-backbone-2026-12-13.md. Waiting to go through it with Dan.
- 2026-12-13T22:51:05Z claimed grammar-backbone
- 2026-12-13T23:56:26Z released grammar-backbone
- 2026-12-13T23:56:28Z Grammar backbone complete and standalone (src/backbone/); report docs/review/grammar-backbone-2026-12-13.md waits for Dan. Integration waits for Dan's word.
- 2026-12-14T00:19:26Z claimed core-grammar
- 2026-12-14T03:38:20Z Grammar core pushed (7c8e034). Checks: unit steps 184/0 plus core tests; step and Workbench browser tests 157/158 (flipbook fails only when run side by side, passes alone); consumer suite not green: touched files 37 pass / 9 fail, Chrome only per Dan 20:28; open failures listed in docs/review/grammar-core-2026-12-13.md (Not finished, 3). Windows not tested.
- 2026-12-14T03:38:23Z released core-grammar: Grammar core integrated; report C1-C51 for review; consumer failures listed as open items
- 2026-12-14T03:58:15Z claimed grammar-cleanup
- 2026-12-14T04:05:00Z released grammar-cleanup: Unworded forms removed and listed as tech debt; open failures in docs/review/grammar-core-open-failures.md
- 2026-12-15T08:54:35Z ended: Stale; ended in the 2026-12-15 cleanup
