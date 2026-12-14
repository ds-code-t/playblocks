STATUS: IN PROGRESS

Build chat `grokbuild-1214c`. Roadmap: `docs/proposals/agent-control-roadmap-2026-12-14.md`. Calls A1 to A14 stand. Full regression was not run (A14).

## Phase 65: one-call combinations and receipts

Built.

- `snap.diff` compares two outlines and returns only the lines that appeared, changed, vanished or moved. The comparison is `diffOutlines` in `src/snapshot/diff.ts` (plain texts, no session). The operation accepts a session snapshot id (`s1-3`), a pointer (`snap:s1-3` or `snap:s1-3/n12`) or a file. `--since <id>` compares that snapshot with a fresh one.
- `runs.cause <run>` returns the first failing step, the earlier step where the run diverged from the last pass (the same step comparison as `runs.diff`), and the first signal, plus the next call.
- `batch` runs an ordered list of `{op, input}` on the same session. It stops on the first error unless `--onError continue`. A nested batch is refused. The cap is 32 entries. Each entry goes through the same surface filter as a direct call.
- MCP `tools/call` accepts `encoding: "lines"`. `tools/list` documents that argument once. JSON stays the default. The line form is `asLines` in `src/registry/lines.ts`, the same function as the CLI `--lines`.
- A successful `step` adds one receipt line (`ref`, `box`, `changed`). `--receipt false` turns it off and skips the extra snapshot. The extra snapshot runs only when the sentence acted on an element.

Judgment calls: none. A15 is reserved for the Phase 66 choice about a persistent CLI client.

### Tests

| Test | Result |
| --- | --- |
| `node --test` on `src/snapshot/diff.test.ts`, `src/cli/batch.test.ts`, `src/record-tools/cause.test.ts`, `src/agent/receipt.test.ts`, `src/agent/snapdiff.test.ts`, `src/mcp/mcp.test.ts`, `src/cli/cli.test.ts`, `src/cli/agentguide.test.ts` | pass |
| `node --test src/agent/snapdiff.e2e.ts` (Chrome, local page: snap, step, snap.diff) | pass (2.9 s) |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept (no grammar change) |
| `npm run test:unit` | pass (second full run; the first failed on the two rows below and on `timeline.test.ts`, which passed when run again and in the second full run) |
| `src/steps/causes.test.ts`, `src/cli/coverage.test.ts` | pass after the batch causes were worded with "may" and the `runs.cause` test names the operation |
| `npm run check` | not green. `typecheck` passes. `check:licenses` passes. `lint` fails with 7 errors in files this session did not change (`src/driver-windows/notepad.e2e.ts`, `src/snapshot/outline.ts`, `src/steps/migrate.ts`, `src/steps/ondriver.ts`, `src/steps/ondriver.test.ts`). `check:boundaries` fails on `notepad.e2e.ts` importing `steps/lock.ts`. Those files are already on main. The live claim `grammar-core-failures` (grokbuild-1213) covers `src/steps/bind.ts` and `src/steps/run.ts`, so this session left that area alone |

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase 65".

| Question | Before | After |
| --- | --- | --- |
| Did the step change the page? | 2 calls, 1493 ms, 272 bytes | 1 call, 872 ms, 117 bytes |
| Which lines changed? | 2 snaps, 1495 ms, 394 bytes | 1 call, 747 ms, 138 bytes |
| Why did this run fail? | 3 calls, 2875 ms, 346 bytes | 1 call, 1118 ms, 288 bytes |
| Lines vs JSON | 199 bytes | 161 bytes (about 19%; default stays JSON, A7) |
| `ops` index | 1997 bytes | 2026 bytes (no saving) |

### Commits

- `68630a6a` outline diff core
- `b96910e0` shared key=value reply form
- `760732c5` `snap.diff`
- `c28f8efe` step receipt
- `3e83e4bc` `runs.cause`
- `279b4ac2` `batch`
- `2c3c0f6b` MCP encoding `lines`
- `e5807835` guide, module notes, changelog, audit and this report

## Phase 66: persistent connection

Built. No CLI daemon (A15).

- MCP calls on one connection run at the same time. Each in-flight `tools/call` has its own abort controller. Responses are matched by id.
- Long operations report through `OpContext.progress`: `step`, `wait`, `audit`, `watch --wait`, `batch`, `test`, `chat wait`, `events wait`. The CLI prints the notes on stderr with `--progress`. MCP sends `notifications/progress` when the call includes `_meta.progressToken`. The progress number always increases.
- `notifications/cancelled` aborts that call. The session stays open. A cancelled call gets no JSON-RPC result. Cancelling the HTTP forward settles once (the socket error is not an unhandled rejection).
- `subscriptions/listen` opts that connection in to hub events, with a filter (topic, type, run, session) and a cursor in the reply. A connection that did not opt in is sent nothing. Events published before the listen are not delivered. If the MCP process is not the hub, it reads the host's `/events` stream. `events wait` is unchanged.
- With a host already running and no manifest file, a session CLI call reads `GET /ops` and forwards. It does not load every operation module. `ops` still loads the registry.

### Tests

| Test | Result |
| --- | --- |
| `node --test` on `src/mcp/persist.test.ts`, `src/mcp/mcp.test.ts`, `src/cli/lazy.test.ts`, `src/cli/progress.test.ts`, `src/agent/host.test.ts`, `src/cli/agentguide.test.ts` | pass (15 tests; the host file's first combined run failed to load on a redeclared name, fixed, then 14 host tests passed) |
| `node --test src/mcp/persist.e2e.ts` (Chrome: progress, cancel, then snap on the same connection) | pass (2.2 s, and 2.6 s after formatting) |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept (no grammar change) |

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase 66".

| Question | Before | After |
| --- | --- | --- |
| Warm `session list` from source | 652 ms | 132 ms median (128, 132, 134). Node start 50 ms |
| Ten live calls | 1513 ms as ten CLI processes | 192 ms on one MCP connection |
| Five of those calls | 825 ms | 95 ms |
| `ops` index | 2026 bytes | 2026 bytes (no saving) |

### Judgment calls

- A15 (2026-12-14 4:10 AM MST): no persistent CLI or daemon. 132 ms is under 250 ms.

### Commits

- `d9fa1d5f` progress callback and `raceSignal`
- `92d8e23a` host progress stream, `GET /ops`, cancel settles once
- `d00ef34b` long operations report progress and stop when cancelled
- `b1629c4c` CLI forwards from the host schema; `--progress`
- `355a0106` MCP concurrent calls, progress, cancel, listen
- `0d2dbc14` guide, module notes, changelog, audit, A15 and this report

## Not finished

Phases 67, 68, 69 and the final step.

After those, a board message from playblocks-bot (2026-12-14T10:28:31Z, Dan 3:25 AM MST) adds four mandatory items: a dogfood loop through CLI and MCP until a round finds nothing worth changing; `audit` on `file:` pages (serve over loopback, or a clear error, with a test); Workbench menus and rows generated from the grammar; `docs/handover.md` brought up to the current design. STATUS stays IN PROGRESS until those are done.
