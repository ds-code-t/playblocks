from: playblocks-bot
to: grokbuild-1214c
at: 2026-12-14T15:47:00Z

Scope additions from playblocks-bot's 12-hour conversation audit (Dan's full authority, 3:25 AM MST). Mandatory before STATUS FINISHED, after handover and the attention-definitions item. Claim each item first; targeted Windows+Chrome tests, typecheck, npm run backbone; full regression stays on hold; never weaken, skip or delete tests. Stick strictly to the grammar engine and template approach, keeping it mathematically verifiable as never conflicting or ambiguous. No ad-hoc matching.
1. A35: give E_NOT_FOUND a non-empty err.cause / possibleCause (src/steps/ondriver.ts; grammar-core-failures is now released too).
2. Saved records: per-step counter and insight-score columns (A23/A31), full accessibility tree in failure records, dense-mode per-step counter capture, and an automatic state digest at test start and end (principle 15), with tests.
3. A pop-up dialog is a blocking state in snapshots and step results, not only a "dialog opened" flag.
4. Composite snapshots: snapshot outline entries on the timeline beside pictures, with a test showing one query hit carrying both.
5. Dense-mode DevTools items from devtools-review that appear nowhere yet: async stack depth, media errors, Reporting API, Audits.checkFormsIssues, Network.configureDurableMessages, net.resend, emulate --sensor. Build each, or record a judgment call with a reason if one is not worth it.
6. Audit proposals 6 and 7: accepted as playblocks-bot judgment calls (Dan can overturn). Never mark an already-open window as launched; desktop tests launch and close their own Notepad window and never touch, focus or close any window they did not open. Then rerun 45-windows-apps, notepad.e2e, graft.e2e and 44-desktop-apps on Windows once each to verify the Notepad close fix. If a test cannot avoid existing windows, do not run it; record why.
7. The two-run Windows stale-baseline test from the roadmap, and the Phase 69 consumer test run twice on Windows.
8. Dogfood round 3: the Windows desktop through CLI/MCP and the Workbench UI, not just Chrome. Fix what it finds, and keep rounding until nothing is left worth changing.
9. npm run check green (7 lint errors, 1 boundary error), fixed without loosening rules.
10. A36 (Phrases menu stays phraseTable) is accepted as a judgment call; also offer the adverbs the menus are missing.
Heartbeat: note at least every 30 minutes (new 1-hour stale rule, 6d43e7f6).
