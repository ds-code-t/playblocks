# Field trials

Reports from AI agents trying PlayBlocks in a consumer project (Phase 63; how they run:
`guide/trials.md`). Each folder is one trial as `trial stop` wrote it: `report.json` (the fixed shape),
`report.html`, the call log and the agent's own answers.

## 2026-12-04, claude-cloud, real-work (cold start, Linux, browser only)

39 calls, 7 errors, 12 dead ends, first useful action after 10.5 s (2 calls, 591 characters read).
Its score: 4 of 5; orientation 2 (1 is easy). What it found, and what was done:

| Finding | Done |
|---|---|
| A failed run hid the expected and actual values | The run's reply now gives `Expected: ...; Received: ...` (runner `failureText`) |
| A misspelt name failed only as "toBeDisabled() failed" | Close names on the page are added: `Did you mean "Archive"?`; the snapshot tools' "nothing matches" gives them as candidates |
| The reply named neither the sentence nor where | The innermost failed step (the sentence) is in the reply, and the spec's line when the stack has it |
| `dashboard query` (with a space) ran the `dashboard` op | The longest op name wins on the CLI's fast path |
| `--lines` refused by some ops | It is a global flag now |
| The guide lists `operations` with no file | The guide says it is generated (`agents guide operations`) |
| Triage's "the test changed" named no line | The changed lines are listed (`-` and `+`) |
| Diagnosis: a favicon 404 in every run; "the person did last" in a run with no person | Favicon misses are left out; the line is "the last input on the page" |
| `ops` is 29 KB | Not changed yet: for Dan (a shorter default changes what every agent reads first) |
| `parse` shows `"exact": true` for a double-quoted name | Not changed: `exact` there means the whole text (not "containing"); the match mode is separate. For Dan: rename the field in the parse output |
| `dashboard build` writes `playblocks-dashboard/` into the project | Not changed: it is the documented default `--out`; listed for Dan |
| Merge `records open` and `records diagnosis` | Not changed: for Dan |
