# PlayBlocks agent direct control: Windows + Chrome test, 2026-12-14

Tested by playblocks-bot on Dan's laptop TPHS (Windows, Chrome stable, Node from C:\Program Files\nodejs). Only Windows and Chrome, with targeted tests (Dan, 8:47 AM MST). Full regression is on hold. No code was changed. All times are MST (America/Phoenix). TPHS logs its own times in PST, so add 1 hour to the times in the raw logs.

- **HEAD tested:** `130c043485ef6b7a11ce14627d17ddfe3ebc2355` ("Board: chat claude-1214 ends", 10:23 AM MST). Before the pull TPHS was at `31093880`.
- **Run times:** suites ran 10:37 to 10:41 AM MST. The agent session driver ran at 10:52 AM MST (47 s); its first attempt hung (see G-1).
- **TPHS tree:** the superseded `docs/handover.md` edit is stashed as `stash@{0}: superseded pre-Claude handover edit`, not dropped. The untracked `.dogfood/`, `examples/consumer/package-lock.json` and `examples/consumer/screens/` were not touched.
- **Logs:** `C:\Users\dansh\pb-build-logs\agent-control-test-1214\` on TPHS. The per-call rows (`metrics.json`, 126 rows, and `metrics-run1-hung.jsonl`), the driver (`drive.mjs`, which lives outside the repo) and the runner (`run.ps1`) are there too. They are not in the repo.

## 1. Summary

The agent loop is fast and the replies are small. On a warm session, `snap`, `find` and `step` take 20 to 60 ms in-process and over MCP. As separate CLI processes they take about 135 ms each. One real bug blocks the documented dialog flow:

1. **A `step` that opens a `confirm()` never replies** (G-1).
   - It ignores `--timeout 8000`.
   - On the first attempt the driver hung for over 10 minutes. On the second it was cut off at the client's 30 s limit.
   - Once the client gave up, the rest of the dialog design worked: `snap` said `blocked`, `find` failed at once with `E_STATE` and a clear cause, and `dialog dismiss` cleared it in 9 ms.
2. **Four targeted suites fail**, the same way on a rerun, so none of them is flaky:
   - 2 unit tests: `attention.rules` and `dialog` have no `ops` group or catalog owner.
   - `attention.e2e`: the bfcache flag never fires (A37 predicted this).
   - `records.e2e`: no state entries are recorded at test start and end.
   - `notepad.e2e`: the test helper throws when no Notepad is running, so the desktop tests never got to run.
3. **The desktop step works.** The driver opened its own Notepad (no Notepad window was open beforehand), then snapped it, found a control, maximized and minimized it, and closed it. No Notepad window was left afterwards, and no other window was touched.

## 2. Suites (Windows, Chrome)

| Suite | Result | Wall time | Rerun |
| --- | --- | --- | --- |
| `npm ci` | ok | 11.6 s | |
| `npm run typecheck` | pass | 6.6 s | |
| `npm run backbone` | pass: 136 templates, 395 words, 2260 states, no conflict, hash `48aca361479a` kept | 0.6 s | |
| Unit: `src/agent`, `src/mcp`, `src/cli` *.test.ts, `snapshot/diff`, `record-tools` | 118 pass / 2 fail of 120 | 6.5 s | real (deterministic) |
| e2e `agent/snapdiff` | 1/1 | 3.3 s | |
| e2e `agent/agent` | 3/3 | 8.9 s | |
| e2e `agent/attention` (new, first run) | 0/1 | 9.0 s | fails again: real |
| e2e `agent/phase67` (with `state.clear`, first run) | 1/1 | 2.6 s | |
| e2e `agent/phase68` | 2/2 | 8.8 s | |
| e2e `agent/phase70` (dense items, first run) | 4/4 | 9.8 s | |
| e2e `agent/cdp` | 1/1 | 2.9 s | |
| e2e `agent/counters` | 1/1 | 3.0 s | |
| e2e `agent/audit` | 3/3 | 18.6 s | |
| e2e `mcp/persist` | 1/1 | 3.3 s | |
| e2e `cli/opsurface` | 3/3 | 14.8 s | |
| e2e `records/records` (state digest, first run) | 2 pass / 1 fail | 16.6 s | fails again: real |
| e2e `records/timeline` | 1/1 | 5.6 s | |
| e2e `driver-windows/graft` | 1/1 | 1.2 s | |
| e2e `driver-windows/notepad` | 0/3 | 4.3 s | fails again: real (test helper) |
| Agent session driver (126 calls, browser + MCP + desktop) | see section 3 | 47.2 s | |

The e2e files total 30 pass / 5 fail across 15 files. Not run (outside this job's scope or on hold): the consumer specs `44-desktop-apps` and `45-windows-apps`, the Phase 69 two-run tests, and the full regression.

### Failures, with evidence

- **Unit `src/cli/cli.test.ts:76`:** "operations on agent without a group in OP_GROUPS: ['attention.rules', 'dialog']".
- **Unit `src/mcp/mcp.test.ts:7`:** "every op has a catalog owner for lazy loading", fails on `attention.rules`.

  Both come from the `claude-1214` commits (`d2fcc20`, `cc9bcc5`), which ran only the unit tests of the files they changed. As a result, `ops` does not list `dialog` under any group. That is the operation an agent needs when it is blocked.
- **`src/agent/attention.e2e.ts`:** "no /back-forward cache/ flag: [{ptr:'watch:3', reason:'the page navigated'}, {ptr:'watch:6', reason:'the test cert'}]".
  - The `cert` flag and the project's reason from `attention.json` work.
  - The bfcache flag does not fire. This is the case A37 foresaw (Playwright launches Chrome with `--disable-back-forward-cache`).
  - Because the test stops there, its crash and blocking-confirm assertions never ran. Per the handover, record this and do not weaken the test.
- **`src/records/records.e2e.ts:134`:** expected `['start','end']`, actual `[]`. A saved test writes no `k: state` entries at its start and end, so A40's state digest on records is not working on Windows.
- **`src/driver-windows/notepad.e2e.ts:25`:** all 3 tests fail in `notepadTitle()` with "Command failed: powershell.exe ... Get-Process -Name Notepad -ErrorAction SilentlyContinue | ...".
  - When no Notepad process exists, PowerShell exits with code 1, and `execFileSync` throws.
  - So the "own window or skip" guard (A42) fails exactly on a clean machine, the case where the test should run.
  - G207's Notepad reruns are therefore still not done.

## 3. Agent direct control, measured

The driver called PlayBlocks' CLI entry (`main`) in-process, the way the e2e tests do. It also measured real CLI processes and one persistent MCP stdio connection.

- **The page:** a local page with a text box, a dropdown, a checkbox, Save and Delete buttons (Delete opens a `confirm`), a link, and a 40-item list.
- **Size:** bytes are the reply as printed. Tokens are about bytes divided by 4.

### Latency and size per operation (browser, warm session)

| Op | n | ok | Median ms | Worst ms | Reply bytes (median) |
| --- | --- | --- | --- | --- | --- |
| `session start <url>` | 1 | 1 | 1050 | 1050 | 162 |
| `snap` (full outline, 55 nodes) | 6 | 6 | 21 (first 233) | 233 | 2702 |
| `snap --max 15` | 1 | 1 | 25 | 25 | 891 |
| `snap --lines` | 1 | 1 | 27 | 27 | 2667 (−1.4 %) |
| `find the "Save" Button` | 7 | 7 | 21 | 27 | 63 |
| `step` click, with receipt | 6 | 6 | 58 | 95 | 238 |
| `step` click, `--receipt false` | 5 | 5 | 34 | 66 | 174 |
| `step` enter text / select option | 2 | 2 | 50 to 205 | 205 | 223 to 263 |
| `snap.diff --since s1-1` | 1 | 1 | 23 | 23 | 385 |
| `step` that opens a confirm | 2 | **0** | **no reply** | >10 min (run 1), 30 s client limit (run 2) | 0 |
| `snap` while a dialog is open | 1 | 1 | 9 | 9 | 220 (`blocked: dialog`) |
| `find` while a dialog is open | 1 | 1 (expected E_STATE) | 4 | 4 | 253 |
| `dialog dismiss` | 1 | 1 | 9 | 9 | 126 |
| `state.digest` / `state.clear` | 3 | 3 | 5 to 10 | 10 | 118 to 208 |
| `watch --since 0` | 1 | 1 | 4 | 4 | 3109 |
| `screenshot --marks` | 1 | 1 | 145 | 145 | 369 (6 marks, picture stays on disk) |
| `batch` (snap + find) | 1 | 1 (find entry failed, see G-6) | 22 | 22 | 637 |
| `attention.rules` | 1 | 1 | 3 | 3 | 1327 |
| `eval --pure` / `mem.counters` | 2 | 2 | 4 to 6 | 6 | 53 to 123 |
| `session stop` / `host stop` | 2 | 2 | 112 to 221 | 221 | 67 to 81 |

### Transport comparison (same warm session)

| Path | snap | find | step click | Notes |
| --- | --- | --- | --- | --- |
| In-process `main()` | 21 ms | 21 ms | 58 ms | the same code as the CLI |
| CLI process (`node src/cli/bin.ts`) | 138 ms (`--max 15`) | 138 ms | | `session list` 119 ms; **`ops` 772 ms**, because it loads the registry |
| MCP stdio, one connection | 19 ms, 3154 B | 18 ms, 169 B | 60 ms, 350 B | `initialize` 760 ms; **`tools/list` 30,482 B (about 7,600 tokens, 59 tools)**; 10 parallel snaps in 89 ms |
| MCP `encoding: "lines"` | 17 ms, 3150 B | | | **0.1 % smaller**: the outline lines stay JSON-quoted and escaped |

### Desktop (its own Notepad, launched by the session)

| Op | ms | Bytes |
| --- | --- | --- |
| `session start --app notepad.exe` | 3451 | 86 |
| `snap` | 175 | 1423 |
| `snap --max 15` | 68 | 969 |
| `find the "Close" Button --limit 3` | 74 | 64 |
| `step maximize the "Untitled - Notepad" Window` | 589 | 122 |
| `step minimize ...` | 637 | 123 |
| `session stop` (closes the window it launched) | 56 | 66 |

Before and after the run, no Notepad window was open (`notepadWin` was 0 both times), and no other window was touched.

### Discoverability (what an agent loads first)

| Call | Bytes | About tokens | Note |
| --- | --- | --- | --- |
| `agents guide` | 8558 | 2140 | up from 6972 in the morning audit |
| `ops` (group index) | 2172 | 543 | does not list `dialog` or `attention.rules` (unit failure above) |
| `ops session` / `ops step` | 421 / 755 | 105 / 189 | good |
| `ops --all` | 64,911 | 16,230 | up from 57,216 |
| MCP `tools/list` | 30,482 | 7,620 | paid by every MCP agent at connect |
| `--help` | 140 | | **fails**: `E_INPUT unknown parameter "help"`, with no cause |

### Errors (are they actionable?)

| Case | Code | Cause given | Verdict |
| --- | --- | --- | --- |
| Unknown op `snapp` | `E_UNKNOWN_OP` | "the name may be misspelt (playblocks ops lists the operations)" | good, but no did-you-mean (`snap`) |
| Missing control | `E_NOT_FOUND` (2036 ms, waits its timeout) | "the page has \"Name\", close to it but not the same" | good (A38 fix works) |
| Unknown verb `check` | `E_INPUT` | suggests `click the "Gift wrap" Checkbox` | good |
| Ungrammatical `clik the Save` | `E_INPUT` | **none** | needs a cause or a nearest word |
| Unknown flag `--bogus` | `E_INPUT` | **none** | should list the valid parameters |
| Page blocked by a dialog | `E_STATE` | names `dialog accept` or `dialog dismiss` | good |
| `events wait` with no Workbench | `E_STATE` | "the Workbench may not be running" | works as coded, but the guide calls it the poll fallback |
| `screenshot.diff` right after `screenshot --marks` | `E_INPUT` "needs one stored picture" | vague | see G-7 |
| `view.set status 'the "Kept" Text'` | `E_INPUT` | says a whole step is needed | as designed (A25), but awkward for a read-only view |

### Round trips for a realistic task

The task: fill a form (text, dropdown), save, check what changed, press Delete, answer the confirm, then check the state.

- **Today:** about 9 calls. They are `session start`, `snap`, 3 × `step`, `snap.diff`, the dialog `step` (which hangs), `snap` and `dialog dismiss`, plus `state.digest`.
- **Discovery:** a cold agent adds 3 more calls first (guide, `ops`, `ops step`), about 2,900 tokens. An MCP agent adds about 7,600 tokens for `tools/list` at connect.
- **Time:** without the dialog hang, the CLI-process path costs about 1.2 s of process overhead, against about 0.3 s on MCP.

## 4. Gaps (missing or broken compared with the docs and roadmap)

- **G-1 (high, a bug): a step that opens a page dialog never replies.**
  - `guide/tools.md` says "a `step` that opened it says so in its reply". Instead the call hangs and ignores `--timeout`.
  - The first driver run hung for over 10 minutes (`logs/metrics-run1-hung.jsonl` ends at row 20).
  - `attention.e2e` would catch this, but it fails earlier on the bfcache assertion, so the bug went unseen.
- **G-2 (medium):** `dialog` and `attention.rules` are missing from `OP_GROUPS` and the lazy catalog (2 unit failures). They are not in the `ops` index, and the session's CLI forward may not reach `attention.rules` lazily. `dialog` is not one of the 59 core MCP tools either; an agent must call it through `op`.
- **G-3 (medium):** `records.e2e` shows no state digest at a saved test's start and end (A40), so G204's "built" status is not true on Windows.
- **G-4 (medium, a test bug):** `notepad.e2e`'s `notepadTitle()` throws when Notepad is not running. The G207 Notepad reruns cannot pass on a clean machine. Desktop control itself works (section 3).
- **G-5 (as A37 foresaw):** the bfcache attention flag never fires under Playwright's launch flags. Because that assertion comes first, the crash and blocking-confirm checks in the same test are never reached.
- **G-6 (low, ergonomics):** `batch` entries need the operation's internal parameter names. `find` takes `q`, while the CLI form is positional, so `{op:'find', input:{query:...}}` failed with "unknown parameter query". `ops find` tells you, but that costs a round trip.
- **G-7 (low):** `screenshot.diff` on a live session did not use the screenshot just taken, and its error does not say which argument to pass.
- **G-8 (low):** fingerprints collide on text nodes. `text "Name"`, `text "Color"` and `text "Gift wrap"` all end in `fp:d4332a544d3a`. A29 says the fingerprint includes the name, so either text nodes leave the name out or the hash does.
- **G-9 (low):** `--help` is not accepted (E_INPUT, no cause). An agent's first instinct fails.
- **G-10 (info):** `events wait` needs the Workbench. A CLI-only agent has `watch --since`, but the guide presents `events wait` as the general poll fallback.

## 5. Inefficiencies

1. **MCP `tools/list` is 30.5 KB (about 7,600 tokens)** for 59 tools, paid on every MCP connect. `ops --all` grew to 64.9 KB.
2. **About a third of every outline is fingerprints.** `snap` is 2.7 KB for 55 nodes, and each line ends in a 16-byte `fp:…`, about 900 B per snap. Some of those fingerprints collide (G-8).
3. **`encoding: "lines"` saves nothing on snapshots** (3150 B against 3154 B) because the outline lines stay JSON-escaped strings. On the CLI, `--lines` saves 1.4 %.
4. **Every `step` reply carries a counters object** (about 110 to 130 B, roughly half of a 238 B reply). The receipt costs 24 ms and 64 B; it is worth it, since it saves a `snap`.
5. **Act, then see, is two calls.** `step` says `changed=true` and then `snap.diff` must be called (58 + 23 ms, 238 + 385 B). Each action in an isolate loop pays an extra round trip, and about 135 ms more on the CLI-process path.
6. **The CLI `ops` takes 772 ms** against about 135 ms for session calls, because it still loads the registry even when a host is running.
7. **`watch --since 0` is about 150 B per row**, with a full ISO timestamp on each row (3.1 KB for about 20 rows).
8. **Desktop `session start` is 3.45 s and browser `session start` is 1.05 s.** After that the loop is fast.
9. **Error replies without a cause** (ungrammatical text, an unknown flag, `--help`) cost the agent a discovery round trip.

## 6. Recommendations (ranked)

1. **Fix G-1.** A `step` that opens a dialog must return within its timeout, with the `dialog … [blocking]` line as documented. Then split `attention.e2e` so a bfcache failure (G-5) cannot hide the dialog check. Do not weaken the bfcache assertion.
2. **Fix G-2:** add `dialog` and `attention.rules` to `OP_GROUPS` and the catalog, and consider `dialog` as a core MCP tool.
3. **Fix G-3:** the state entries on saved records, then rerun `records.e2e`.
4. **Fix G-4:** `notepadTitle()` should treat "no process" as "" (for example, append `; exit 0` or catch the error), then do the G207 desktop reruns.
5. **Fix G-8:** the fingerprint collision on text nodes.
6. Build the MCP and CLI proposals below, in this order.

## 7. Proposed new calls and functionality to cut speed, round-trip and token waste

These respect AGENTS.md and the judgment calls. Not proposed, because they were rejected or declined: a tool per operation, the MCP SDK, a CLI daemon, BiDi, chrome-devtools-mcp, binary encodings and per-OS binaries. Each proposal is Node only and CLI first (a CLI flag or operation, with MCP as a thin layer). The savings are estimates from the measurements above.

| Rank | Proposal | Bottleneck it fixes (measured) | Call shape | Expected saving | Conflict with a lock or call |
| --- | --- | --- | --- | --- | --- |
| 1 | **Pre-armed dialog answer on `step`** (and the G-1 fix) | A dialog step hangs (>30 s, >10 min); even fixed, it is 3 calls (step, snap, dialog), 9 to 30 ms each | `step "click the \"Delete\" Button" --dialog dismiss` (`accept`, `--dialog-text "…"`); the receipt names the dialog that was answered | 2 round trips and about 350 B per dialog; no hang | Fits A38 (blocking state stays the default when no answer is armed). No grammar change: it is an operation flag, not a sentence |
| 2 | **`step --diff`: act and see in one call** | `step` (58 ms, 238 B) then `snap.diff` (23 ms, 385 B) on every action in the isolate loop; about 135 ms more on the CLI path | `step "<sentence>" --diff [--max 20]` puts `snap.diff` lines in the receipt (it already takes the after-snapshot) | 1 round trip per action (about 135 ms CLI, about 20 ms MCP); bytes about the same | A3 (receipt is one line by default): keep it opt-in. A8 (delta opt-in): consistent |
| 3 | **MCP tool profiles** | `tools/list` 30,482 B, about 7,600 tokens per connect, 59 tools | `npx playblocks mcp --tools core` (or `.mcp.json` arg): `session_start`, `session_stop`, `snap`, `snap_diff`, `find`, `step`, `act`, `dialog`, `batch`, `ops`, `op`; shorter descriptions; the rest through `op` | About 75 to 85 % of the connect cost (about 6,000 tokens) | Fits A13 (core tools plus generic `op`); it narrows the core set further. Not "every op as a tool" (G201) |
| 4 | **Fingerprints on request** | About 900 B (a third) of each 2.7 KB snap; some collide (G-8) | `snap --fp none|changed|all`; default `changed` (fingerprints only on lines whose ref differs from the last snap), or keep `all` and add `--fp none`. `act`/`find` keep accepting `fp:` | 25 to 33 % of every snap with `none`; about 20 % with `changed` | **A29** says every outline line ends with its fingerprint: changing the default needs Dan or a new call. An opt-in `--fp none` does not conflict |
| 5 | **Short counters on step replies** | Counters object is about 110 to 130 B of a 238 B reply on every step | Default `counters=nodes+2 flag=nodes` as one receipt token; `--counters full` for the object; `--counters false` already exists | About 40 % of each step reply | A23 (counters stay on): reads stay on and only the print shrinks, so no conflict |
| 6 | **`batch` with CLI-style entries** | `batch` needs internal parameter names (`q`, not positional); one failed entry; 1 extra `ops <op>` call to learn them | `batch --argv '[["step","enter \"Dan\" into the \"Name\" Textbox"],["step","click the \"Save\" Button"],["snap.diff","--since","s1-1"]]'`; the same parser as the CLI | 4 to 5 calls become 1 for a form fill (about 0.5 s on the CLI path); no learning round trip | Fits the batch design (32-entry cap, same surface filter). No grammar change |
| 7 | **Did-you-mean causes and `--help`** | `--help`, unknown flag, ungrammatical text: E_INPUT with no cause, so 1 extra discovery call each | `--help` and `help <op>` alias `ops <op>`; an unknown flag's cause lists the valid ones; an unknown op names the nearest (`snap`); an ungrammatical sentence names the nearest known word from the grammar's word list | 1 round trip per misuse | Causes are worded neutrally ("may"), as the cause rules ask. A nearest-word hint is a lookup in the grammar's own vocabulary, not ad-hoc sentence matching |
| 8 | **A real compact form for outlines** | `encoding: "lines"` saves 0.1 % on snap (escaped JSON strings) | In lines mode, print outline lines raw (one per line, no JSON quotes or backslash escapes) | About 10 to 15 % on outlines; more on pages with quoted names | A7 (opt-in): still opt-in; JSON default unchanged |
| 9 | **Serve the `ops` index from the running host** | CLI `ops` is 772 ms against about 135 ms for session calls | When a host runs, `ops`, `ops <group>` and `ops <op>` read `GET /ops` (already served) | About 640 ms per `ops` call on the CLI path | Fits A15 (no daemon; uses the existing host) |
| 10 | **Compact `watch` rows** | `watch --since 0` about 150 B per row with ISO times | Relative ms from the first row by default (`t=+12`), `--kind net,nav` filter, absolute time with `--iso` | About 25 to 35 % per watch read | None found (if `--fields` already filters, make the compact time the default) |
| 11 | **`screenshot.diff` against the last picture** | Errors right after `screenshot --marks`; 1 extra call to learn the argument | `screenshot.diff` with no argument compares now with the session's last screenshot | 1 round trip | None |
| 12 | **`events wait` without the Workbench** | E_STATE "collaboration tools need the Workbench" for a CLI-only agent | When no Workbench runs, `events wait` reads the host's `/events` stream (as MCP listen already does) | Removes a dead end for CLI agents | A22 keeps `events.wait` on the person topic: falling back to the host stream needs a new call |
| 13 | **Read-only views from an element description** | `view.set name 'the "Kept" Text'` is refused; a view on a status text needs an action sentence | `view.set <name> --element 'the "Kept" Text'`, read through the existing `query()` | Fewer refused calls when watching one element | **A25** (a view is a whole step) and principle 24: needs Dan, or a grammar-level reading of a bare description through the backbone. Lowest rank |

Not proposed: warming sessions in advance. Browser `session start` at 1.05 s and desktop at 3.45 s are one-off costs per task, and a pool would amount to a daemon (A15).
