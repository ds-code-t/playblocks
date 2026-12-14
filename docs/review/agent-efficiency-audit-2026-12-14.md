# Agent efficiency audit (2026-12-14)

Windows + Chrome. Measured on this machine while isolating the Notepad close failure with the live session (`step` on the session host). Proposals are for Dan. Nothing in the proposal list was built except the instruction text named under "Built in this pass", which is a small fix inside the locked guide design.

Times are wall clock. Token estimates are reply bytes divided by 4.

## What an agent loads first

| What | Bytes | Tokens (about) | When |
| --- | --- | --- | --- |
| `agents guide` (the first page, one envelope) | 6972 | 1743 | Every new agent, once |
| `guide/README.md` on disk | 6678 | 1670 | Same page, without the envelope |
| `guide/debugging.md` | 5704 | 1426 | Only when isolating a failure |
| `guide/strategies.md` | 2874 | 719 | Only for a wide failure |
| `ops` (the group index, 15 items) | 1996 | 499 | When the tool name is not known |
| `ops --all` (290 operations) | 57216 | 14304 | Do not load this up front |

`ops` is already the layered map: groups first, `ops <group>` for one group, `ops <operation>` for parameters, `ops --all` for everything. The first page already says that. Loading `ops --all` costs about 29 times the index.

`AGENTS.md` in this repository is about 8320 tokens. A consumer project does not get that file. It gets the pointer in `src/cli/agentguide.ts` (under the 1200-character limit the test enforces) and the guide in the package.

## Live session, measured

Notepad was already open. The session attached with `session start --window "Untitled - Notepad"`, so stopping the host does not close it.

| Call | ms | Bytes | Result |
| --- | --- | --- | --- |
| `session start --window "Untitled - Notepad"` | 2500 | 86 | attached |
| `snap` | 346 | 960 | 29 outline lines, title in the head, 42 visible |
| `snap --max 30` (same session, next call) | 46 | 959 | the outline was already under 30 lines |
| `find the "Close" Button --limit 5` | 78 | 64 | one hit |
| `step` maximize the window, `--timeout 8000` | 567 | 75 | ok |
| `step` minimize the window, `--timeout 8000` | 687 | 75 | ok |
| `step` close the window, before the position fix | 8600 | 178 | `E_ASSERT`, the window still open |
| `session start --app calc.exe` | 5752 to 5797 | | a window this session could close |
| `snap` on Calculator | 329 to 332 | | title `Calculator` |

The Notepad outline is already a small reply. `--max` did not shrink it further because the window's outline is 29 lines. `find --limit` is smaller still. A failing `step` is one short envelope: code, message, and the possible cause when the runner has one. That is the right shape.

Calculator's frame is three windows that share the name `Calculator`. `close the "Calculator" Window` is ambiguous in one short error (48 to 175 ms). `close the 1st "Calculator" Window` used to drop the ordinal and raise the same error. That is fixed (C67). Maximize of the 1st window then failed with "element is not on screen" (the ordinal picked an inner window). That was not changed.

## Tools that exist, and what they cost an agent

| Tool | What it is for | Measured here | Useful for one failure |
| --- | --- | --- | --- |
| `session start` / `snap` / `find` / `step` | Live browser or desktop | See the table above | Yes. One sentence, one envelope, session stays open |
| `ops` | Which tools exist | 499 tokens, 629 ms | Yes, as the index. `ops --all` is the thing not to load |
| `agents guide` | First page, then a chapter | 1743 tokens | Yes |
| `runs summary`, `runs diff`, `signals first` | A finished test | Timed below (second pass) | The guide's isolate list points here |
| `search find` / `search narrow` | Logs, snapshots, pictures | Timed below | The first page already starts here |
| `shots diff`, `shots similar`, `shots timeline` | Screenshot change | Timed below | Named in `guide/debugging.md` |
| `log cut`, `log get`, `log tree` | Dense logs through an index | Timed below | The debugging chapter already says to cut first |
| `eval`, `cdp`, `network`, `logs` | Full access | Timed below, on a Chrome page | Available with `--mode full`. Human mode is the default |

## Slowdowns, ranked

1. **Closing a minimized window used a stale box** (fixed, C66). The close step then waited out its whole timeout (8.6 s) and reported the window still open. The click had landed in the window and missed Close.
2. **`close the 1st "Name" Window` dropped the ordinal** (fixed, C67). The agent retried with an ordinal and got the same ambiguous error. That costs a round trip and hides the real control.
3. **`session start --app` on a program that is already open still marks the window as launched.** Stopping the session closes it. On Windows 11 Notepad that is one window for every tab. An agent isolating a failure can discard tabs it did not create. The guide now says to attach with `--window` unless the window is the agent's to close.
4. **Opening Calculator took about 6 s.** Notepad attach took 2.5 s. A live loop is fast after that (snap 46 ms when the tree is warm, find 78 ms, a title-bar step under 1 s).
5. **`ops --all` is 14304 tokens.** The index is 499. An agent that lists every operation up front spends the context the index was built to save.
6. **`AGENTS.md` for this repository is about 8320 tokens** before any code is read. The consumer pointer stays short. This file is the build contract, not the consumer guide.

## Built in this pass

- The first page of `guide/README.md` tells an agent to keep a session open and rerun one sentence, with `--mode full`, and not to close a window it did not launch.
- `guide/debugging.md` starts with the isolate questions and the one call that answers each.
- `AGENTS.md` Current state has the same fact for agents working in this repository.
- The consumer pointer (`src/cli/agentguide.ts`) names `step` and `--window` in one sentence. The pointer stays under 1200 characters.

## Proposals (not built)

Each line is a proposal for Dan. The example call is the shape, not a new operation.

1. **Snapshot diff as one call.** `snap diff --from s1-1 --to s1-2 --max 20` returns only lines that appeared, changed, or vanished, with refs. Today an agent snaps twice and compares the outlines itself. The outlines are small on Notepad (about 1000 bytes), so this is a convenience, not the top cost.
2. **Say when the window is minimized in the snap head.** Built (C69). The head now has `window` (`normal`, `minimized`, or `maximized`) and `targets`. A parked or maximized window also gets one outline line. Measured below.
3. **`step` could return the outline line of the element it acted on.** The envelope is 75 bytes on success and does not say which ref was clicked. A failing close would be faster to read if it included the ref and the box. Keep it one line.
4. **Screenshot change as a query.** `shots diff <run> --step 4 --since 3` already exists for a finished run. A live twin, `screenshot diff --session s1`, would say percent changed and whether it is a small shift or a new window, without returning the PNG. Do not put the PNG in the reply.
5. **Failure cascade as a query.** `runs summary --run <r>` then `signals first` is two calls. A proposal: `runs cause <r>` returns the first failing step, the earlier step it diverged from (from `runs diff`), and the first signal, and nothing else.
6. **Do not mark an already-open window as launched.** `open the "Notepad" App` sets `launched` even when the window was already there, so `close the App` closes someone's tabs. Proposal: launched means this session started the process. Attaching sets launched false (C3 already says a found window stays open). This would change `45-windows-apps`, which asserts `launched` is true. Needs Dan's word before a code change.
7. **A second Notepad window for tests.** Windows 11 Notepad is one window. A test that must close a window cannot do that safely while a person has unsaved tabs. Proposal: a test-only way to open a window that is not the person's, or the close check keeps using a clean Untitled and refuses otherwise (what the Notepad title-bar test does now, C65).

## Second pass (2026-12-14, after 08:26Z)

Dan paused the scripted regression. This pass drove a live Chrome page (`https://example.com`) and a Test App window this session launched, then stopped the session and closed that window. Record tools were read from the consumer results already on disk. Wall time is a new CLI process. Host time is the envelope's own `ms`, when it was recorded. Nothing below prints the reply text.

A CLI call pays about 650 ms before the tool runs. The second `snap` on a warm session was 15 ms in the host and 651 ms wall. MCP keeps one process; this pass used the CLI, which forwards session calls to that same host.

### Record tools (consumer results)

| Call | Wall ms | Bytes | Result |
| --- | --- | --- | --- |
| `runs summary --tok 400` | 714 | 433 | ok, 5 items |
| `runs summary --run <r>` | 922 | 189 | ok, 3 items |
| `signals first <r>` | 810 | 83 | ok, 2 items |
| `runs diff <r>` | 1113 | 74 | ok, 2 items |
| `log cut <r> --around errors` | 809 | 208 | ok, 4 items |
| `log tree <r>` | 807 | 73 | ok, 2 items |
| `search find failed --run <r>` | 807 | 90 | ok, 2 items |
| `shots timeline <r>` | 846 | 207 | ok, 3 items. That short run had no picture id |
| `shots similar <r> --step 1` | 1348 | 135 | ok, 3 items |
| `failures groups` | 651 | 200 | ok, 3 items |
| `dashboard query --max 3` | 651 | 892 | ok, 1 item |
| `ops` | 702 | 1997 | ok, 15 groups. Same size as the first pass |
| `ops sessions` | 711 | 6453 | ok, 39 operations. One group, not `--all` |
| `ops records` | 703 | 4779 | ok, 27 operations |
| `shots at <r> --step 1` | 892 | 214 | ok, on a run that kept frames (271 flip files, 697 frames) |
| `shots diff` (two of those frames) | 804 | 140 | ok, 2 items. No image in the reply |
| `shots get` (metadata) | 722 | 112 | ok, 1 item |
| `search narrow <r>` | 896 | 1392 | ok, 30 items |
| `log get <r>/e… --around 1` | 955 | 186 | ok, 3 items. Host 289 ms |
| `log get <r>` (no entry) | 654 | 182 | `E_INPUT`. The pointer is `r1a2b/e212` |

### Live session, before the snap-head change

Local page, then the Test App.

| Call | Wall ms | Bytes | Result |
| --- | --- | --- | --- |
| `session start` (Chrome, local page) | 1724 | 136 | ok |
| `snap` | 895, then 715 | 325 | 6 lines. Head: title, file, visible, reachable. No window, no targets |
| `find` a button | 662 | 61 | one hit |
| `step` click | 950 | 73 | ok |
| `find.explain` | 747 | 339 | ok |
| `screenshot` | 691 | 115 | png 9998 bytes, not in the reply |
| `cdp Runtime.evaluate` | 652 | 97 | ok |
| `eval` | 655 | 53 | ok |
| `network` | 640 | 178 | ok |
| `logs` | 635 | 42 | empty |
| `vitals` | 713 | 304 | ok |
| `audit` on a `file:` page | 651 | 249 | `E_INPUT`. Lighthouse takes http(s) only |
| `session start --app` Test App | 3199 | 87 | ok |
| `snap` (window normal) | 938 | 784 | 22 lines. No window state |
| `step` minimize | 1064 | 76 | ok |
| `snap` after minimize | 727 | 263 | 5 lines. The word minimized was not in the reply |
| `step` maximize, then `snap` | 1333, then 2378 | 76, then 783 | window back, still no window field |
| `step` close | 2735 | 73 | ok. The Test App process was gone after session stop |

### Live session, after the snap-head change (C69)

`https://example.com` in Chrome, then the same Test App. Host time is in parentheses when recorded.

| Call | Wall ms (host) | Bytes | Result |
| --- | --- | --- | --- |
| `session start` Chrome | 1842 (387) | 98 | ok |
| `snap`, then again | 826 (162), 651 (15) | 984, 983 | head has `targets`. No `window` on a page |
| `snap --max 5` | 681 (14) | 890 | capped |
| `find` the link | 675 (20) | 87 | one hit |
| `step` click | 1305 (634) | 73 | ok |
| `snap` after the click | 723 (41) | 2133 | 46 lines |
| `screenshot` | 720 (55) | 116 | png 87202 bytes, not in the reply |
| `cdp` | 657 (2) | 97 | ok |
| `eval` | 660 (2) | 53 | ok |
| `network` | 648 (0) | 1547 | 12 items |
| `logs` | 660 (0) | 42 | empty |
| `vitals` | 711 (66) | 295 | ok |
| `audit --categories performance` | 7822 (7152) | 674 | ok. Scores and the main metrics, not the HTML |
| `session start --app` Test App | 2120 (1466) | 87 | ok |
| `snap` (normal) | 956 (252) | 815 | 22 lines. Head has `window` and `targets`. 31 bytes more than the 784-byte snap before the change |
| `step` minimize | 1096 (414) | 76 | ok |
| `snap` after minimize | 739 (16) | 344 | `window=minimized` and one window line. Before the change this snap was 263 bytes and did not say minimized |
| `step` maximize, then `snap` | 1390 (653), 2554 (151) | 76, 865 | `window=maximized` and one window line |
| `step` close | 2972 (573) | 73 | ok |

The first page of the guide grew from 6988 bytes to 7204 (about 1801 tokens) to say what `targets` and `window` mean. `guide/debugging.md` grew from 5704 to 5807 bytes.

The same consumer run, and one more Chrome page this session opened and then stopped:

| Call | Wall ms (host) | Bytes | Result |
| --- | --- | --- | --- |
| `log find --run <r> --kind error` | 910 (235) | 99 | ok, 3 items |
| `search text failed --run <r>` | 957 (280) | 118 | ok, 3 items |
| `search first failed --run <r>` | 907 (224) | 98 | ok, 2 items |
| `signals list` | 666 (14) | 97 | ok, 3 items |
| `signals registry` | 698 (1) | 839 | ok, 8 items |
| `shots find <r> --q Button` | 902 (219) | 168 | ok, 2 items |
| `act click` | 1092 (368) | 139 | ok |
| `watch --limit 5` | 700 (0) | 1205 | ok |
| `diagnose` | 718 (0) | 156 | ok |
| `reveal` | 798 (101) | 104 | ok |
| `resize` | 679 (4) | 98 | ok |
| `snap` after resize | 676 (12) | 400 | ok. Head has `targets` |

## Not measured this pass

Firefox, WebKit, Linux, and macOS. An MCP client was not opened separately; the CLI forwards session calls to the same host. A test was not built dynamically in the Workbench. `ops --all` was not loaded again (14304 tokens, first pass). The consumer suite except `45-windows-apps` had already passed (243, 0 failed, 6 skipped, 1.00 min) before Dan paused the regression. `45-windows-apps` and `notepad.e2e.ts` were not rerun.

## Agent control build, phase 65

Measured on this machine on 2026-12-14, the same way as the tables above: a new CLI process per call, wall time, reply bytes, tokens about bytes divided by 4. The live page was a local button (`Go`, which becomes `Clicked`) in Chrome. Record calls used the consumer results already on disk. Nothing below is a full regression.

### Before

| Call | Wall ms | Bytes | Tokens (about) |
| --- | --- | --- | --- |
| `ops` | 728 | 1997 | 499 |
| `step` click, then `snap` | 825 + 668 = 1493 | 73 + 199 = 272 | 68 |
| two snaps an agent would compare | 827 + 668 = 1495 | 195 + 199 = 394 | 99 |
| `snap --lines` against the JSON snap | 667 | 161 vs 199 | 40 vs 50 |
| `runs summary --run`, `runs diff`, `signals first` | 963 + 1107 + 805 = 2875 | 189 + 74 + 83 = 346 | 87 |

That is 2 calls to see whether a step changed the page, and 3 calls to ask why a run failed.

### After

| Call | Wall ms (host) | Bytes | Tokens (about) | Result |
| --- | --- | --- | --- | --- |
| `ops` | 717 | 2026 | 507 | the index grew by 29 bytes (the `batch` row) |
| `step` click, receipt on | 872 (222) | 117 | 29 | `receipt ref=n4 box=8,8,34,21 changed=true` |
| `step --receipt false` | 685 (14) | 73 | 18 | the old 73-byte success reply |
| `snap.diff --since s1-1` | 747 (13) | 138 | 35 | `1 changed`: `n4 button "Clicked"` was `n4 button "Go"` |
| `snap --lines` against JSON | | 161 vs 199 | 40 vs 50 | the same `asLines` MCP `encoding: "lines"` uses |
| `runs.cause` | 1118 (401) | 288 | 72 | one reply. This sample run was skipped, so the three lines were empty |

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| Did the step change the page? | 2 calls, 1493 ms, 272 bytes | 1 call (`step` with the receipt), 872 ms, 117 bytes | yes: 1 call fewer, about 620 ms, 155 bytes |
| Which lines changed? | 2 snaps, 1495 ms, 394 bytes, compared by the agent | 1 call (`snap.diff`), 747 ms, 138 bytes | yes: 1 call fewer, about 750 ms, 256 bytes |
| Why did this run fail? | 3 calls, 2875 ms, 346 bytes | 1 call (`runs.cause`), 1118 ms, 288 bytes | yes: 2 calls fewer, about 1750 ms, 58 bytes |
| Key=value instead of JSON | 199 bytes JSON | 161 bytes lines | yes, about 19% on this small snap. Not enough to change the default (A7) |

`ops` did not get smaller. The receipt's extra line is 44 bytes (117 against 73). It replaces a follow-up snap of 199 bytes on this page, so the default stays on (A3). A saving that is only the receipt's `changed` flag, without the line diff, is the 117-byte reply. The line diff is `snap.diff`.

## Agent control build, phase 66

Measured on this machine on 2026-12-14, the same way: a new CLI process per call, wall time, reply bytes, tokens about bytes divided by 4. The live page was a local button (`Go`) in Chrome. The persistent column is one MCP process already connected to that host, timing from the request to the reply. Nothing below is a full regression.

The ten calls, in order: `session list`, `snap`, `find` the "Go" Button, `snap`, `session list`, `snap`, `snap`, `find button` (that one is `E_INPUT`, the same on both surfaces), `session list`, `snap`.

### Before

The before column is the source CLI loading its modules, measured earlier the same morning with a host already up. Node's own start was 37 ms. `ops` was 749 ms. A warm `session list` was 652 ms. The Phase 65 `ops` index was 2026 bytes.

| Call | Wall ms | Bytes |
| --- | --- | --- |
| Node start (`node -e`) | 37 | |
| warm `session list` | 652 | |
| `ops` | 749 | 2026 |

### After

| Call | Wall ms | Bytes | Tokens (about) |
| --- | --- | --- | --- |
| Node start (`node -e`) | 50 | | |
| warm `session list` (three calls) | 128, 132, 134 | 164 | 41 |
| `ops` | 755 | 2026 | 507 |
| ten calls, a new CLI process each | 1513 total | | |
| the same ten calls on one MCP connection | 192 total | | |

A five-call slice of that list (`session list`, `snap`, `find`, `snap`, `session list`) was 825 ms on the CLI and 95 ms on the connection.

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| Warm session CLI call | 652 ms | 132 ms median | yes: about 520 ms, under the 250 ms bar, so no daemon (A15) |
| Ten live calls | 1513 ms as ten processes | 192 ms on one connection | yes: the process start is the cost the connection removes |
| `ops` index | 2026 bytes | 2026 bytes | no saving. `ops` still loads the registry, because it is not a session operation |

### DevTools items in the same phase (measured after)

Same method, after audit snapshot mode, the persistent CDP session, iframe and worker rows, and per-step counters. `ops` is one CLI process through `src/cli/index.ts`. The counter times are the `ms` field on ten `step` replies (the reads, not the click).

| Call | Wall ms | Bytes | Notes |
| --- | --- | --- | --- |
| `ops` (after) | 621 | 2154 | 16 groups. Was 755 ms and 2026 bytes before these operations |
| ten `step` counters | min 2, median 2, max 8 | the counter object on the step reply | grew on 10 of 10. The 8 ms is the first enable |
| `audit` of a `file:` page | 6641 for the whole test | the summary (scores, flagged nodes) | includes session start, the snapshot, a refused navigation, and a refused `agentic-browsing` category. Not a clean audit-only byte count |

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| `ops` index after the new operations | 2026 bytes, 755 ms | 2154 bytes, 621 ms | no saving. The index grew by 128 bytes (the new operations and the devtools group). The faster wall time is one run, not a saving to claim |
| Per-step counters always on | no counters | median 2 ms, max 8 ms | the steady cost is under 5 ms, so the default stays on (A23). A token saving is not shown: the reply is larger by the counter object |
| `file:` audit | `E_INPUT` before snapshot mode | snapshot returns scores; navigation is `E_INPUT` and names snapshot mode | the page is audited. Bytes saved against serving it over loopback: not shown |

## Agent control build, phase 67

Measured on this machine on 2026-12-14, the same way: a new process for `ops` and for Node's own start; reply bytes are the printed JSON. The live page was two buttons on a local page in Chrome. The window comparison is one process that had already loaded the registry, so those milliseconds are the operation, not a fresh CLI start. Nothing below is a full regression.

The before column for `ops` is the Phase 66 DevTools measurement (621 ms, 2154 bytes).

### After

| Call | Wall ms | Bytes | Tokens (about) | Notes |
| --- | --- | --- | --- | --- |
| Node start (`node -e`) | 37, 31, 35 | | | median 35 |
| `ops` (fresh process) | 630 | 2154 | 539 | same byte size as Phase 66. The index is one line per group; page, records and devtools counts grew and stayed the same number of digits |
| `snap` | 179 | 230 | 58 | two buttons, the whole outline |
| `snap --view mine` | 24 | 187 | 47 | the same page, only the Go button. The 24 ms is a second snap, so the time is not claimed |
| `runs.window --at failure` | 3 | 236 | 59 | registry already loaded |
| `runs.cause` plus two `log.find --category` calls | 18 + 2 + 2 | 197 + 123 + 116 = 436 | 109 | the same fixture, same process |

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| `ops` index | 2154 bytes, 621 ms | 2154 bytes, 630 ms | no saving, and no byte growth. The new operations sit on groups that were already one line |
| Bytes of a view's snap | 230 | 187 | yes, 43 bytes (about 11 tokens) on this two-button page. Not enough to make a view the default. A view stays opt-in |
| Isolate a seeded failure | 3 calls, 436 bytes | 1 call (`runs.window`), 236 bytes | yes, 2 fewer calls and about 200 bytes on this fixture, in a process that was already loaded. The same comparison as three fresh CLI processes: not shown |
| Attention on ordinary replies | no flags | a few pointers when something happened | a token saving is not shown. The reply is larger by those pointers when a rule matches |

## Agent control build, phase 68

Measured on this machine on 2026-12-14, the same way. The before column is the Phase 67 after column. A new process for `ops` and for Node's own start; reply bytes are the printed JSON. The live page was two buttons (Go and Stop) on a local page in Chrome. `snap` and the picture calls ran in the process that had already started the session, so those milliseconds are the operation (`ms` on the envelope), not a fresh CLI start. Nothing below is a full regression.

### After

| Call | Wall ms | Bytes | Tokens (about) | Notes |
| --- | --- | --- | --- | --- |
| Node start (`node -e`) | 34, 32, 33 | | | median 33. Before: 37, 31, 35, median 35 |
| `ops` (fresh process) | 708 | 2155 | 539 | before: 630 ms, 2154 bytes. 16 groups, 628 operations. The devtools group is 16 operations |
| `snap` | 195 | 241 | 60 | two buttons, the whole outline, each line ending in `fp:` |
| `snap --view mine` | 18 | 203 | 51 | the Go button only. The 18 ms is a second snap, so the time is not claimed |
| `screenshot` | 24 | 80 | 20 | the reply names the file. The PNG itself is 7252 bytes |
| `screenshot.diff` | 96 | 80 | 20 | `changed 0, kind same` against that PNG. No picture |
| `shots.text` | 1248 | 95 | 24 | words `Go` and `stop` with boxes. The 1248 ms is the OCR |
| `net.get 1` | 0 | 385 | 96 | headers, timing, `bytes: 187`, pointer `body:<hash>`. The HTML is not in the reply |

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| `ops` index | 2154 bytes, 630 ms | 2155 bytes, 708 ms | no saving. One extra byte: the devtools count gained a digit (16 operations in that group). The wall time is one run and is slower; it is not claimed as a cost of the new operations |
| Bytes of a full snap | 230 | 241 | the fingerprint is shown: 11 more bytes on this two-button page. Not a saving. The default stays the full outline |
| Bytes of a view's snap | 187 | 203 | the fingerprint is on that line too (16 more bytes). A view is still smaller than the full snap (241 to 203) and stays opt-in (A8) |
| A visual question | the PNG, 7252 bytes | `screenshot.diff` 80 bytes, or `shots.text` 95 bytes | yes. The diff answers "what changed" without the picture (about 1800 tokens not sent). OCR answers "what words" in 95 bytes and costs 1248 ms on the computer |
| A response body | the text would be in the reply | `net.get` is 385 bytes and the body is a pointer; the stored HTML is 187 bytes | a token saving is not shown on this page. The headers are larger than the body. The body text is not in the reply (A27) |

## Agent control build, phase 69

Measured on this machine on 2026-12-14, the same way. The before column is the Phase 68 after column. A new process for `ops` and for Node's own start; reply bytes are the printed JSON. `runs.diff` and `runs.trend` were also timed on the consumer project's existing records (399 records, the Calculator test's later fail against an earlier pass). The index rebuild is those same 399 records, after the `script` column. Nothing below is a full regression. No new browser was started.

### After

| Call | Wall ms | Bytes | Tokens (about) | Notes |
| --- | --- | --- | --- | --- |
| Node start (`node -e`) | 41, 33, 30 | | | median 33. Before: 34, 32, 33, median 33 |
| `ops` (fresh process) | 793 | 2156 | 539 | before: 708 ms, 2155 bytes. 16 groups. The records group is 33 operations. The devtools group is still 16 |
| `runs.diff --baseline golden` (fixture, registry already loaded) | 9 | 179 | 45 | says the baseline is of another definition. The operation's own `ms` is 9 |
| `runs.diff --baseline golden` (fresh process, same fixture) | 786 | 181 | 45 | the fresh process is the CLI start, not the compare |
| `runs.trend` (fixture, registry already loaded) | 5 | 352 | 88 | three runs and the between line |
| `runs.diff --baseline last-pass` (consumer Calculator records) | 379 | 1342 | 336 | the operation's own `ms`. The first call in that process was 690 ms, which includes loading the registry |
| `runs.trend` (same consumer test) | 185 | 1235 | 309 | several runs of that test, with script version and commit |
| index rebuild (399 consumer records) | 733 | | | schema 6, including `script`. No before time: the column landed with this phase |

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| `ops` index | 2155 bytes, 708 ms | 2156 bytes, 793 ms | no saving. One extra byte. The wall time is one run and is slower; it is not claimed as a cost of the new operations |
| A diff against a known-good run | no such call | 179 bytes on the fixture, 1342 bytes on the consumer Calculator records | the reply is the result. A saving against reading the two records is not shown, because that reading was not timed |
| A test over time | no such call | 352 bytes on the fixture, 1235 bytes on the consumer test | the table is small. It does not become a default attached to other calls (A7, A8): nothing here says an ordinary reply should carry it |
| Index rebuild | not measured before the column | 733 ms for 399 records | a saving is not shown. The new column is one 12-hex value per run |

## Agent control build, phase 70

Measured on this machine on 2026-12-14, the same way. The before column is the Phase 69 after column. A new process for `ops`, for Node's own start, and for `mem.diff`. Reply bytes are the printed JSON. Nothing below is a full regression. A separate spawned CLI session for the live heap and route calls did not return within two minutes and was stopped. The in-process Chrome e2e that makes those calls is the timing that was captured.

### After

| Call | Wall ms | Bytes | Tokens (about) | Notes |
| --- | --- | --- | --- | --- |
| Node start (`node -e`) | 39, 31, 34 | | | median 34. Before: 41, 33, 30, median 33 |
| `ops` (fresh process) | 730 | 2173 | 543 | before: 793 ms, 2156 bytes. 15 groups plus the how-to line, the same set as before (the earlier "16 groups" counted that line). The devtools group is 27 operations. It was 16. The index lists 329 operations |
| `mem.diff` (fresh process, two class lists) | 666 | 108 | 27 | the operation's own `ms` is 0. One growth row |

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| `ops` index | 2156 bytes, 793 ms | 2173 bytes, 730 ms | no saving. 17 more bytes, from the longer devtools summary and the higher count. The wall time is one run and is faster; it is not claimed as a saving |
| A class-list diff | no such call | 108 bytes | the reply is the result. It does not become a default attached to other calls (A7, A8) |
| A live heap summary and a route rule | not separated | the e2e that takes a snapshot, reads counters, mocks a route, sets a logpoint and reads with `eval --pure` finished in 3595 ms | a saving is not shown. The snapshot file stays on disk. The reply-byte count of that live snapshot was not captured |

## Agent control build, summary

The phase sections above hold the calls. This table is the headline of each one. A saving that does not show in those numbers is not claimed.

| Phase | `ops` bytes | Headline | Saving |
| --- | --- | --- | --- |
| 65 | 1997 → 2026 | one receipt (117 bytes) instead of a second snap (199); `runs.cause` is one call instead of three | shown for those questions. The index grew by 29 bytes |
| 66 | 2026 → 2154 | ten live calls: 1513 ms as ten processes, 192 ms on one connection. A warm `session list` went from 652 ms to 132 ms | shown. No daemon (A15). The index grew by 128 bytes |
| 67 | 2154 → 2154 | a view's snap was 187 bytes against a full snap of 230. One window was 236 bytes against three calls of 436 | shown, and small. A view stays opt-in |
| 68 | 2154 → 2155 | `screenshot.diff` was 80 bytes against a PNG of 7252. `shots.text` was 95 bytes | shown for a visual question. The fingerprint adds bytes. A view stays opt-in |
| 69 | 2155 → 2156 | `runs.diff` was 179 bytes on the fixture and 1342 on the consumer records. `runs.trend` was 352 and 1235 | the replies are the result. A saving against reading the records is not shown. They do not become defaults on other calls |
| 70 | 2156 → 2173 | `mem.diff` was 108 bytes. The live snapshot's reply bytes were not captured | a saving is not shown |

Node's own start stayed about 30 to 35 ms in every phase. The `ops` index did not get smaller.

## Agent control build, final step

Measured on this machine on 2026-12-14, the same way. The final step adds no operation. The before column is the Phase 70 after column, remeasured at the start of this step. Reply bytes are the printed JSON. The first page is `guide/README.md`.

### Before

| Call | Wall ms | Bytes | Tokens (about) |
| --- | --- | --- | --- |
| Node start (`node -e`) | 33, 30, 30 | | |
| `ops` (fresh process) | 733 | 2173 | 543 |
| `guide/README.md` | | 8161 | 2040 |

### After

| Call | Wall ms | Bytes | Tokens (about) | Notes |
| --- | --- | --- | --- | --- |
| `ops` (fresh process) | 734 | 2173 | 543 | the same index. A guide chapter does not change it |
| `guide/README.md` | | 8253 | 2063 | 92 bytes more: the `tools` chapter is named, and the task table points at it |

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| `ops` index | 2173 bytes, 733 ms | 2173 bytes, 734 ms | no saving, and no growth. The wall time is one run |
| First page | 8161 bytes | 8253 bytes | the page grew by 92 bytes so an agent can find `tools`. It stays one short page |

## Agent control build, dogfood

Measured on this machine on 2026-12-14, the same way. No operation was added, so the index cannot shrink. The before column is the final step's after column. Round 2 is the clean loop (the server stayed on the event loop). Round 1's file rerun is not in the table: `spawnSync` blocked that server, the page never got a response, and that is the harness.

### Before

| Call | Wall ms | Bytes | Tokens (about) |
| --- | --- | --- | --- |
| `ops` (fresh process, final step) | 734 | 2173 | 543 |
| `guide/README.md` | | 8253 | 2063 |

### After

| Call | Wall ms | Bytes | Tokens (about) | Notes |
| --- | --- | --- | --- | --- |
| Node start (`node -e`) | 44, 45, 41 | | | one process each. The final step's starts were 33, 30, 30 |
| `ops` (fresh process) | 771 | 2173 | 543 | same index. The wall time is one run |

### Round 2, one Chrome session, then the saved file

| Call | Wall ms | Bytes | Tokens (about) | Result |
| --- | --- | --- | --- | --- |
| `session start` (CLI, `--channel chrome`) | 415 | 163 | 41 | ok |
| `step` navigate | 254 | 256 | 64 | ok |
| `step` click the missing button (`--timeout 4000`) | 4153 | 125 | 31 | `E_NOT_FOUND`, cause empty (A35) |
| `find` the Go button | 156 | 61 | 15 | ok |
| `step` click Go | 214 | 260 | 65 | ok |
| `step` ensure Clicked | 134 | 157 | 39 | ok |
| MCP `make.into` | 2 | 82 | 21 | wrote `dogfood-round-two.spec.ts` |
| MCP `spec.open` | 13 | 1939 | 485 | ok |
| MCP `spec.save` (unchanged model) | 20 | 111 | 28 | changed false |
| `test` of that file | 4942 | 304 | 76 | 1 passed, 0 failed |

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| `ops` index | 2173 bytes, 734 ms | 2173 bytes, 771 ms | no saving. No new operation |
| A live step after the session is up | | 134 to 254 ms, 157 to 260 bytes | the missing-button call is the timeout it was given, not a second cost |
| The saved spec, rerun as a file | the blocked-server run never reached the page | 4942 ms, 1 passed | the file run works. A saving against the live session is not the question, and is not shown |

## Agent control build, menus

Measured on this machine on 2026-12-14, the same way, before and after the Workbench row and menu change. No operation was added. `phrases.schema` now also returns `compare` (three pairs). That list is not part of the `ops` index, and this table does not have a before size for that one reply.

### Before

| Call | Wall ms | Bytes | Tokens (about) |
| --- | --- | --- | --- |
| Node start (`node -e`) | 45, 40, 39 | | |
| `ops` (fresh process) | 774 | 2173 | 543 |
| `guide/README.md` | | 8253 | 2063 |

### After

| Call | Wall ms | Bytes | Tokens (about) | Notes |
| --- | --- | --- | --- | --- |
| Node start (`node -e`) | 44, 40, 39 | | | one process each |
| `ops` (fresh process) | 745 | 2173 | 543 | same index. The wall time is one run |
| `guide/README.md` | | 8253 | 2063 | the first page was not edited |

### What the numbers show

| Question | Before | After | Shown |
| --- | --- | --- | --- |
| `ops` index | 2173 bytes, 774 ms | 2173 bytes, 745 ms | no saving, and no growth. The wall time is one run |
| First page | 8253 bytes | 8253 bytes | unchanged |

## Agent control build, open items (`claude-1214`)

Method as above, where it could run. The `ops` index is 2,173 bytes at `b927e0f` and at `daa9001` (unchanged); the operations grew from 329 to 334 (`attention.rules`, `dialog`, `state.clear`, `net.resend`, `audit.forms`), which the grouped index does not list one by one. No live call was timed: this session runs on Linux and Dan's rule is Windows and Chrome only. What changes the reply on a live call, to time on Windows: an `E_NOT_FOUND` now carries a cause (one line naming what the page has of that type), and an open page dialog turns a call that would wait until its timeout into an immediate `E_STATE` reply.
