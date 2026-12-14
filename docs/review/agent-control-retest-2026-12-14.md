# PlayBlocks agent direct control: Windows + Chrome retest, 2026-12-14

Retest by playblocks-bot of the changes listed in `docs/review/grok-retest-2026-12-14.md` (calls A44 to A46), compared with the first test (`docs/review/agent-control-test-2026-12-14.md`, commit `16ca662`, the 10:52 AM MST run).

- **Machine:** Dan's laptop TPHS: Windows, Chrome stable, Node v26.15.0.
- **Rules:** only Windows and Chrome, targeted tests, the full regression still on hold, every case run once (no reruns). No code was changed.
- **Times:** MST. TPHS logs in PST; add 1 hour.
- **HEAD tested:** `f6e4dc9bbe922a0ba67346285ab13a305010b7c2` ("Board: chat claude-1214d ends", 11:38 AM MST). Before the pull TPHS was at `130c0434`.
- **Order:** `npm ci`, then `npm run build` (so `dist/` is current), then the suites. Run from 12:11 to 12:16 PM MST.
- **Notepad:** no Notepad window was open before the run, so nothing had to be closed. A graceful `CloseMainWindow` was ready, with no force. The desktop cases opened and closed only their own windows. No Notepad or Calculator window was left afterwards.
- **Logs:** `C:\Users\dansh\pb-build-logs\agent-control-retest-1214\` on TPHS. The per-call rows are in `metrics.json` there; they are not in the repo.

## 1. Verdict

**Agent control is more effective.** The realistic task takes about half the calls, the routine replies are 14 to 52 % smaller, MCP discovery costs 69 % fewer bytes, and the old dialog hang is gone. Unlike the first run, this one covered the Notepad e2e (now 3/3) and the consumer desktop specs 44 and 45 (now 6/6).

Three failures remain:
- **`records.e2e`:** the state entries are recorded now, but their `at` field holds a timestamp instead of `start` or `end`. This is a bug.
- **`attention.e2e` "a crash is flagged":** the test times out at 90 s. This is a new bug; the old combined test never reached this check.
- **The bfcache flag:** it does not fire, as A37 foresaw. Not a bug.

What got bigger: `watch --since 0` replies (pointer-path input rows), `agents guide` (+4 %) and `ops page` (8.6 KB).

## 2. Suites (Windows, Chrome)

| Suite | 10:52 AM run | This run | Time |
| --- | --- | --- | --- |
| `npm ci` / `npm run build` | ok / not run | ok / ok | 18.4 s / 7.5 s |
| `npm run typecheck` | pass | pass | 6.7 s |
| `npm run backbone` | pass, `48aca361479a` | pass: 136 templates, 395 words, 2260 states, no conflict, `48aca361479a` kept | 0.6 s |
| Unit (`agent`, `mcp`, `cli`, `registry`, `snapshot`, `record-tools`, `watch`, `records`, `dashboard`, `driver-windows`) | 118/120 (narrower set) | **301/301** | 20.7 s |
| e2e `agent/attention` (now four tests) | 0/1 | 2/4: cert and project reason pass, blocking dialog passes; **crash times out (bug)**; bfcache fails (A37, not a bug) | 105.8 s |
| e2e `records/records` | 2/3 | 2/3: **state entries present but `at` is a timestamp (bug)** | 17.5 s |
| e2e `agent/phase67` | 1/1 | 1/1 | 2.8 s |
| e2e `agent/phase70` | 4/4 | 4/4 | 10.8 s |
| e2e `agent/counters` | 1/1 | 1/1 | 3.2 s |
| e2e `driver-windows/graft` | 1/1 | 1/1 | 1.3 s |
| e2e `driver-windows/notepad` | 0/3 (helper threw) | **3/3** | 47.4 s |
| Consumer `44-desktop-apps` and `45-windows-apps` (G207) | not run | **6/6** (Notepad, Calculator, the Windows Forms test app) | 31.7 s |
| Agent session driver (190 calls: browser, lean, MCP, desktop) | 126 calls, first attempt hung | all ran; **no call hit the 30 s client timeout** | 20.9 s |

## 3. Each change, before and after

| Change (call) | Case | 10:52 AM run | This run | Result |
| --- | --- | --- | --- | --- |
| G-1 dialog hang (A44) | `step 'click the "Delete" Button'`, nothing armed | no reply (>10 min, then the 30 s client limit) | **32 ms, 237 B**: `blocked: dialog confirm "Delete order?" [blocking]`, then `dialog dismiss` 5 ms | fixed |
| Pre-armed answer (A45) | `step 'dismiss the next Dialog, then click the "Delete" Button'` | 3 calls (step hang, snap, dialog) | **1 call, 114 ms, 228 B**, `dialogs: ["dismissed confirm \"Delete order?\""]`, no `blocked`; `accept the next Dialog` gives status "Deleted" | works |
| MCP, unarmed dialog | `step` then `dialog` tool | `dialog` only through `op` | 88 ms, then `dialog` (core tool) 3 ms | works |
| `step --diff` (A45) | `step click --diff` against `step` + `snap.diff` | 58 + 23 ms, 238 + 385 B, 2 calls | **67 ms, 181 B (no change) to 274 B (one changed line), 1 call** | works; 1 call fewer |
| Short counters (A45) | `step` click reply | 238 B (counters object) | **168 B** (`counters=nodes+2,heap+248k,layouts+1 flag=nodes`); `--counters full` 225 B | −29 % |
| `batch` word lists (A45) | form fill + save `--diff` in one batch | 4 to 5 calls; `{op,input}` needed `q` | **1 call, 203 ms, 672 B**; mixed `{op,input}` + word list works | works |
| `--help` and did-you-mean (A45) | `--help` | E_INPUT, no cause | 2172 B (the `ops` index) | works |
| | `step --help` / `help find` | n/a | 1026 B / 517 B | works |
| | `snapp` | cause without a suggestion | "did you mean snap?" | works |
| | `snap --bogus` | no cause | lists the 9 parameters | works |
| | `clik the Save` | no cause | "may be a misspelling of \"click\"" (144 ms) | works |
| Lines mode (A45) | CLI `snap --lines` | 2667 B against 2704 (−1.4 %) | **2448 B against 2719 (−10 %)** | works |
| | MCP `encoding: "lines"` | 3150 B against 3154 (−0.1 %) | **2726 B against 3174 (−14 %)** | works |
| `ops` from the host (A45) | CLI process `ops` with a host running | 772 ms | **121 ms** (median of 3); `--help` 128 ms | −84 % |
| Compact watch (A45) | `watch --since 0` against `--iso`, same rows | ISO on every row | **6589 B against 7954 B (−17 %)** | works; see I-1 |
| `screenshot.diff` (A45) | `screenshot`, `screenshot --marks`, `screenshot.diff` | E_INPUT | **96 ms, 80 B** `{changed:0, kind:"same"}` | works |
| Fingerprint collisions (A44) | duplicate `fp:` in one snap | 3 text nodes shared `fp:d4332a544d3a` | **0 duplicates of 54** | fixed |
| `snap --fp none` (A45) | full outline | 2704 B | **1840 B (−32 %)** | works |
| `snap --under` / `--roles` (A46) | `--under n8` / `--roles button` / `--roles button,link` | n/a | 369 B / 258 B / 299 B (−86 to −90 % against the full snap), about 20 ms | works |
| Lean session (A46) | `snap` / `step` / `watch` in a lean session | 2702 B / 238 B / 3109 B+ | **1316 B / 120 B / 1828 B** (newest 20 rows); `--fp all` in lean wins, 1956 B | works |
| MCP tools (A46) | `tools/list` | 30,482 B, 59 tools | **8,524 B, 11 tools** (−72 %) | works |
| | `initialize` | 760 ms, 2,839 B | 892 ms, **1,694 B**; instructions carry the group index | smaller, a little slower (one sample) |
| | reach a non-listed operation | n/a | `op {name:"state.digest"}` 3 ms, 336 B | works |
| | `PLAYBLOCKS_MCP_TOOLS=all` | n/a | `tools/list` 144,471 B | opt-in only |
| G-2 groups (A44) | `dialog`, `attention.rules` in `ops` | missing (2 unit failures) | unit 301/301 | fixed |
| G-4 Notepad helper (A44) | `notepad.e2e` on a clean machine | 0/3 | **3/3** | fixed |

## 4. Per-call table (warm session, in-process unless named)

| Op | n | Median ms | Worst ms | Bytes | About tokens | 10:52 AM (ms / B) |
| --- | --- | --- | --- | --- | --- | --- |
| `session start <url>` | 1 | 1242 | 1242 | 162 | 41 | 1050 / 162 |
| `session start <url> --lean` (host warm) | 1 | 250 | 250 | 174 | 44 | n/a |
| `snap` (55 nodes) | 6 | 19 | 248 (first) | 2719 | 680 | 21 / 2702 |
| `snap`, lean | 5 | 20 | 26 | 1316 | 329 | n/a |
| `snap --max 15` | 1 | 19 | 19 | 892 | 223 | 25 / 891 |
| `find the "Save" Button` | 6 | 20 | 21 | 63 | 16 | 21 / 63 |
| `step` click | 6 | 58 | 59 | 168 | 42 | 58 / 238 |
| `step` click, lean | 5 | 55 | 224 | 120 | 30 | n/a |
| `step --receipt false` | 5 | 34 | 36 | 122 | 31 | 34 / 174 |
| `step --diff` (no change / one change) | 6 | 67 | 81 | 181 / 274 | 45 / 69 | n/a |
| `step` enter text / select | 2 | 47 to 105 | 105 | 167 to 191 | 42 to 48 | 50 to 205 / 223 to 263 |
| `snap.diff --since` | 1 | 24 | 24 | 385 | 96 | 23 / 385 |
| `watch --since 0` | 6 | 4 | 5 | 6589 to 13116 (grows) | 1650 to 3280 | 4 / 3109 |
| `watch`, lean | 5 | 4 | 5 | 1828 | 457 | n/a |
| `state.digest` / `state.clear` | 3 | 6 to 10 | 10 | 118 to 208 | 30 to 52 | 5 to 10 / 118 to 208 |
| `screenshot --marks` | 1 | 100 | 100 | 368 | 92 | 145 / 369 |
| `attention.rules` | 1 | 3 | 3 | 1327 | 332 | 3 / 1327 |
| CLI process: `session list` / `snap --max 15` / `find` | 3 each | 126 / 135 / 137 | 147 | 164 / 897 / 64 | | 119 / 138 / 138 |
| MCP: `snap` / `snap` lines / `find` / `step` / `step` diff | 5 each | 18 / 17 / 17 / 50 / 49 | 61 | 3174 / 2726 / 169 / 276 / 292 | | 19 / 17 / 18 / 60 ms; 3154 / 3150 / 169 / 350 B |
| MCP: 10 parallel `snap --max 5` | 10 | 77 | 88 (88 ms total) | 623 | | 89 ms total |

**Desktop (own Notepad):** compared with the 10:52 AM run:
- `session start --app notepad.exe`: 1613 ms (was 3451).
- `snap`: 267 ms, 1460 B (was 175 ms, 1423 B).
- `snap --max 15`: 51 ms.
- `snap --roles button`: 70 ms, 820 B.
- `snap --fp none`: 64 ms, 990 B.
- `find Close`: 78 ms.
- maximize: 568 ms (was 589). Minimize: 618 ms (was 637).
- `session stop`: 41 ms, and it closed its own window.

## 5. Discovery cost

| What | 10:52 AM | This run | Change |
| --- | --- | --- | --- |
| `agents guide` | 8558 B | 8916 B (655 ms) | **+4 %** |
| `ops` index | 2172 B; CLI process 772 ms | 2172 B; CLI process with host 121 ms | same bytes, −84 % time |
| `ops <group>` (`page`, 47 operations) | n/a | 8618 B | large for one group (I-2) |
| `ops --all` | 64,911 B | 65,110 B | about the same |
| MCP `initialize` + `tools/list` | 2,839 + 30,482 = 33,321 B (about 8,330 tokens) | 1,694 + 8,524 = **10,218 B (about 2,550 tokens)** | **−69 %** |

## 6. Realistic task: fill the form, save, see the change, delete with the confirm, check state

Each column includes `session start` as its first call.

| Style | Calls | Wall time (task only) | Reply bytes | About tokens |
| --- | --- | --- | --- | --- |
| 10:52 AM run (`snap`, 3 × `step`, `snap.diff`, `step` Delete, `snap`, `dialog`, `state.digest`) | 10 | **never finished** (hang); without it, about 1.2 s of CLI-process overhead | about 4,370 + the hung call | about 1,090 |
| Same calls on this build (Delete now replies `blocked`, so no extra `snap`) | 9 | 370 ms | 4,128 | 1,032 |
| New features (`snap`, one `batch` of 3 word lists with `--diff` on Save, `step 'dismiss the next Dialog, then click …' --diff`, `state.digest`) | **5** | **288 ms** | 3,901 | 975 |
| The same in a lean session | **5** | 338 ms | **2,360** | **590** |

So the task takes half the calls (10 to 5) and 46 % fewer tokens in lean mode. On the CLI-process path, each call saved is about 130 ms.

## 7. Gaps and findings

- **B-1 (bug):** `records.e2e` fails at `src/records/records.e2e.ts:134`: expected `['start','end']`, got `[1797275655074, 1797275655154]`. The build is current, so this is not the stale `dist/` the retest note suspected.
  - The state events are written now: `src/steps/teststate.ts` calls `recordEvent({ type: 'state', at: 'end', ... })`.
  - But `at` comes back as a millisecond timestamp. The record writer most likely stamps its own `at` time over the event's `at`. The field name collides.
  - The fix belongs in code (another field name, or the writer must not overwrite it), not in the test.
- **B-2 (bug):** `attention.e2e` "a crash is flagged" times out at 90 s (`src/agent/attention.e2e.ts:111`).
  - The test sends `cdp Page.crash --mode full` and waits for a `crashed` flag. Either the `cdp` call never returns on a page that crashes, or the crash row never reaches `watch`.
  - This check was never reached in the first run (G-5). It surfaced once the test was split.
  - It needs a look at whether `cdp` waits for a reply Chrome never sends after `Page.crash`.
- **N-1 (not a bug, A37):** the bfcache flag still does not fire: `[{"ptr":"watch:3","reason":"the page navigated"}]`. Playwright launches Chrome with `--disable-back-forward-cache`. Recorded, and the assertion is not weakened.
- **I-1 (inefficiency, possible bug):** `watch --since 0` grew from 3,109 B to 6,589 B in the first test, for a session of about the same length.
  - It grows to 13 KB in the loop. MCP `op watch` returned 25,494 B.
  - The new size comes from `input` rows (`sub: "path"`, `down`, with `pts` arrays and `person: true`) recorded for the agent's own clicks.
  - Two questions: whether the agent's synthetic clicks should be marked `person: true`, and whether pointer paths belong on `watch` by default.
  - Compact `dt` saves 17 %, and lean caps the reply at 20 rows (1.8 KB). The default is still the largest routine reply.
- **I-2 (inefficiency, not a bug):** `ops page` is 8.6 KB for 47 operations, larger than the whole `ops` index. A blocked agent following the instructions (`ops <group>`) pays about 2,150 tokens. Splitting `page` into smaller groups would cut that.
- **I-3 (not a bug):** MCP `initialize` took 892 ms against 760 ms; it is one sample and loads the `ops` index. Its reply is 40 % smaller.
- **I-4 (not a bug):** `agents guide` is +4 % (8,916 B), from the new tools text.
- **Driver note:** my MCP call to `ops` passed no group (the tool has no required parameter), so it returned the index. Reaching a non-listed operation through `op` worked.

## 8. What got slower, bigger or broke

- **Broke:** nothing that worked before. B-1 and B-2 are checks that never ran before or never passed.
- **Bigger:**
  - `watch` default replies (I-1);
  - `agents guide` +4 %;
  - `ops page` 8.6 KB (new);
  - `PLAYBLOCKS_MCP_TOOLS=all` `tools/list` 144 KB (opt-in);
  - `step --diff` replies are 13 to 106 B bigger than a plain `step` (by design).
- **Slower:**
  - `step --diff` is 67 ms against 58 ms, but it replaces a 24 ms call and a round trip;
  - MCP `initialize` +132 ms (one sample);
  - browser `session start` 1242 ms against 1050 ms (one sample);
  - desktop `snap` 267 ms against 175 ms (one sample, the first snap of the window).
