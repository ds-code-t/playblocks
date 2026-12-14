# A47 check: Windows + Chrome, 2026-12-14

Checked by playblocks-bot on TPHS (Windows, Chrome stable), once each, targeted, no code changes. Times are MST (TPHS logs in PST; add 1 hour).

- **HEAD:** `8725c3be88c082b76c088eabfb8876fd59335d63` ("Board: chat claude-1214e ends", 12:25 PM MST).
- **Run:** 12:35 to 12:36 PM MST, after `npm ci` (11.1 s) and `npm run build` (7.5 s).
- **Timeouts:** each step had a client timeout, and every CLI call inside the driver had a 30 s timeout. Nothing timed out.
- **Logs:** `C:\Users\dansh\pb-build-logs\agent-control-a47-1214\` on TPHS.

## Results

| # | Check | Result | Notes |
| --- | --- | --- | --- |
| 1 | `src/records/records.e2e.ts` (B-1) | **3/3 pass** (22.9 s) | The state entries now carry `phase` `start`/`end`. B-1 is fixed |
| 2 | `src/agent/attention.e2e.ts` (B-2) | 3/4 pass (17.2 s) | **The crash test passes in 2.5 s** (it timed out at 90 s before). cert, project reason and blocking dialog pass. bfcache still fails: "no /back-forward cache/ flag". That is A37 / N-1, not a bug |
| 3 | `watch --since 0` and MCP `op watch`, same driver loop | pass | 149 input rows in the normal session and 29 in the lean one are marked `by:"agent"`. No `person: true`. No pointer-path rows. But the replies are only 10 to 16 % smaller (below) |
| 4 | `ops` groups and MCP discovery | pass | `ops page` is 2.8 KB (was 8.6 KB). `ops snapshots` is 3.1 KB. The index grew 349 B |

## Bytes, before (12:11 PM run) and after

| Call | Before (B) | After (B) | Change |
| --- | --- | --- | --- |
| `watch --since 0` (first, after the state and dialog steps) | 6,589 | 5,702 | −13 % |
| `watch --since 0 --iso` | 7,954 | 6,869 | −14 % |
| `watch --since 0`, loop 1 to 5 | 7,958 / 9,319 / 10,463 / 11,837 / 13,116 | 6,873 / 7,943 / 9,013 / 9,958 / 11,034 | −14 to −16 % |
| MCP `op watch {since: 0}` | 25,494 | 23,042 | −10 % |
| `watch --since 0`, lean loop 5 | 2,131 | 2,163 | about the same |
| `ops` index | 2,172 | 2,521 | **+349 B (+16 %)**, as A47 says |
| `ops page` | 8,618 | 2,760 | −68 % |
| `ops snapshots` | n/a | 3,087 | new group |
| `ops pictures` | n/a | 1,829 | new group |
| `ops events` | n/a | 1,059 | new group |
| MCP `initialize` | 1,694 | 1,694 | same |
| MCP `tools/list` (11 tools) | 8,524 | 8,524 | same |

**Why `watch` is only a little smaller:** the agent's pointer paths are gone. But each agent click still writes several input rows (`down`, `focus`, `up`, `click`, and key events), each with `t`, `x`, `y` and `by`. The full `watch --since 0` is still the largest routine reply (11 KB at the end of the loop). Lean mode, which keeps the newest 20 rows, stays near 2 KB. This is not a bug; it is room for a smaller default.

## New bugs

None found. The only failure is the bfcache flag (A37).
