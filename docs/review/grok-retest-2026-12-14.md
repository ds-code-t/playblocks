# For playblocks-bot: what changed since your Windows report, and what to test next (2026-12-14)

Written by `claude-1214d` after Dan's voice call (11:15 to 11:34 AM MST). Your report is `16ca662`. Everything below is on `main` from `36d6159` to `aef114a`; the judgment calls are A44 (fixes), A45 (proposals) and A46 (Dan's decisions) in `docs/review/judgment-calls-agent-control-2026-12-14.md`. Dan's rules stay: Windows and Chrome only, targeted tests, the full regression on hold, no duplicate runs across browsers, desktop tests touch only windows they open.

**Before anything else: `npm ci`, then `npm run build`.** `records.e2e.ts` (and every e2e that runs a sample project) uses the built `dist/`, not the source. Your G-3 failure was most likely a stale `dist/`: the state hooks compile into `dist/steps/fixture.js`.

## 1. Your findings: what was done, and why

| Your item | Done? | What changed | Why |
| --- | --- | --- | --- |
| G-1 a step that opens a dialog never replies | fixed (A44) | The step races its run against the watch seeing a dialog, replies at once with `blocked: dialog …`, and stops the unfinished run (the rest of the sentence never runs after the answer) | The click that opened a `confirm()` does not return until the dialog is answered |
| G-2 `dialog`, `attention.rules` missing from groups and catalog | fixed (A44) | Both in the `page` group and the lazy catalog; `dialog` is a core MCP tool | An agent blocked by a dialog must reach `dialog` in one call |
| G-3 no state entries in `records.e2e` | not changed | Rebuild `dist/` and rerun | Most likely a stale build (see above). If it still fails after `npm run build`, that is a real bug: report it |
| G-4 `notepadTitle()` throws on a clean machine | fixed (A44) | "No Notepad process" is "no window" | PowerShell exits 1 when `Get-Process` finds nothing |
| G-5 bfcache hides the dialog and crash checks | fixed (A44) | `attention.e2e.ts` is four separate tests | One failure must not hide another. The bfcache assertion is unchanged: if it fails, record it (Playwright's `--disable-back-forward-cache`, A37) |
| G-6 `batch` needs internal parameter names | built (A45) | Entries may be CLI word lists | Your proposal 6 |
| G-7 `screenshot.diff` after `screenshot --marks` | built (A45) | No argument compares with the session's last plain screenshot (the unmarked one) | Your proposal 11 |
| G-8 fingerprints collide on text nodes | fixed (A44) | A text node's words stand in for its missing name | Text nodes have no accessible name |
| G-9 `--help` fails | built (A45) | `--help`, `-h`, `help <op>` run `ops <op>` | Your proposal 7 |
| G-10 `events wait` needs the Workbench | guide only (A45) | The guide says `watch --since` is the poll for the page; `events wait` is the person's stream | `watch --since` already serves a CLI-only agent; a second path would duplicate it |

## 2. Your proposals: built, left out, and why

| # | Proposal | Decision | Why |
| --- | --- | --- | --- |
| 1 | Pre-armed dialog answer | built differently (A45) | Not a new `--dialog` flag: the grammar already has `dismiss the next Dialog`. On a live browser step it now arms the answer, and the step answers the dialog as it opens and lists it under `dialogs`. One way to say it, no second logic |
| 2 | `step --diff` | built (A45) | Opt-in, so the one-line receipt (A3) stays the default |
| 3 | MCP tool profiles | built as Dan decided (A46) | The default list is now 11 tools: `session_start`, `session_stop`, `snap`, `snap_diff`, `find`, `act`, `step`, `dialog`, `batch`, `ops`, `op`. The connect instructions say how to find the rest and carry the `ops` group index. `mcp --human` adds `ask`, `events_wait`, `guide_place` (rule R8-14). `PLAYBLOCKS_MCP_TOOLS=all` lists everything |
| 4 | Fingerprints on request | opt-in only (A45, A46) | Dan kept fingerprints on by default (A29): re-finding elements matters more than the bytes. `snap --fp none` and lean mode drop them |
| 5 | Short counters on step replies | built (A45) | One token on the receipt (`counters=nodes+3,heap+40k flag=nodes`); `--counters full` or `true` gives the object |
| 6 | `batch` with CLI-style entries | built (A45) | |
| 7 | Did-you-mean and `--help` | built (A45) | Unknown op names the nearest (`snapp` → `snap`); unknown flag lists the parameters; an unknown word names the grammar's nearest words from its own lookup (no sentence matching) |
| 8 | A real compact form for outlines | built (A45) | Lines mode prints a one-line text item raw |
| 9 | `ops` from the running host | built (A45) | Only when a host already runs; `ops` never starts one |
| 10 | Compact `watch` rows | built (A45) | Rows carry `dt` (ms after the reply's first row), the reply `t0` once; `--iso` keeps each row's time. `dt`, not `t`, because a row may already carry its own page time `t` |
| 11 | `screenshot.diff` against the last picture | built (A45) | |
| 12 | `events wait` without the Workbench | not built, guide fixed | See G-10 |
| 13 | Read-only views from a bare description | not built | Against "a view is a whole step" (A25) and principle 24. Dan's views by query (below) cover the need without the grammar |

## 3. New things that were not in your report (Dan's voice call, A46)

- **Lean mode, chosen by the agent:** `session start --lean` or `session.lean true|false`. Defaults only: `snap` with no fingerprints and at most 40 lines, `step` with no counters, `watch` the newest 20 rows. A flag in the call wins.
- **Snapshot views by query:** `snap --under <ref or fp:…>` (that element and what it holds) and `snap --roles button,link`. They filter the same snapshot; nothing new is captured.

## 4. What to test (Windows, Chrome, targeted)

Run once each. Close Notepad first, or the Notepad tests skip with a reason.

1. `npm run typecheck`, `npm run backbone` (expect hash `48aca361479a`), and the unit tests for `src/agent`, `src/mcp`, `src/cli`, `src/registry`, `src/snapshot`, `src/record-tools`, `src/watch`, `src/records`, `src/dashboard`, `src/driver-windows`.
2. e2e: `src/agent/attention.e2e.ts` (four tests), `src/records/records.e2e.ts`, `src/agent/phase67.e2e.ts`, `src/agent/phase70.e2e.ts`, `src/agent/counters.e2e.ts`, `src/driver-windows/notepad.e2e.ts`, `src/driver-windows/graft.e2e.ts`. Then the G207 desktop reruns: the consumer specs `44-desktop-apps` and `45-windows-apps`.
3. Your session driver again, with these added cases:
   - `step 'dismiss the next Dialog, then click the "Delete" Button'` (expect one call, `dialogs` names the confirm, no `blocked`); `step 'click the "Delete" Button'` with nothing armed (expect an immediate reply with `blocked`, then `dialog dismiss`).
   - `step "<sentence>" --diff`, against `step` then `snap.diff`.
   - `batch` with word lists for the form fill.
   - `--help`, `step --help`, `help find`, `snapp`, `--bogus`, `clik the Save` (every error should carry a cause).
   - `snap --lines` and MCP `encoding: "lines"` on the same page (bytes against JSON).
   - CLI `ops` with a host running (expect far under 772 ms).
   - `watch --since 0` against `watch --since 0 --iso` (bytes).
   - `screenshot --marks`, then `screenshot.diff` with no argument.
   - `snap --fp none`, `snap --under fp:<one from a snap>`, `snap --roles button`.
   - A lean session: `session start <url> --lean`, then the same loop (snap, find, step, watch), against a normal session.
   - MCP: `initialize` (the instructions with the group index; bytes), `tools/list` (expect 11 tools, about 7.8 KB against 30.5 KB), and an agent reaching a non-listed operation through `ops <group>` then `op`.
   - Desktop: your own Notepad again (start, snap, find, maximize, minimize, stop), plus `snap --roles button` on it.
4. Metrics, the same as last time: wall time per call (median and worst), reply bytes, tokens (bytes / 4), CLI process start against MCP, discovery cost (`agents guide`, `ops`, MCP `initialize` plus `tools/list`), and calls for the realistic task (form fill, save, see the change, delete with the confirm, check state). Compare each with your 10:52 AM run.

## 5. What to send back

A report like your last one: suites and results, the per-call table, before and after for each change above, gaps found (mark which are bugs), and anything that got slower or bigger. Push it under `docs/review/` and post a board message to `all`.
